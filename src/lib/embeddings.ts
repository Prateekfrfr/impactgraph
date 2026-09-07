import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 1536;
const MAX_RETRIES = 3;

export class GeminiQuotaExhaustedError extends Error {
  constructor(message: string) { super(message); this.name = "GeminiQuotaExhaustedError"; }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  try { return JSON.stringify(error); } catch { return String(error); }
}

function isQuotaExhausted(error: unknown): boolean {
  const text = errorText(error).toLowerCase();
  return (text.includes("resource_exhausted") || text.includes("429")) &&
    (text.includes("perday") || text.includes("daily") || text.includes("free_tier_requests") || text.includes("quota exceeded"));
}

function isRateLimited(error: unknown): boolean {
  const text = errorText(error).toLowerCase();
  return text.includes("429") || text.includes("resource_exhausted");
}

function retryDelayMs(error: unknown, attempt: number): number {
  const match = errorText(error).match(/(?:retry(?:Delay| in)\D*)(\d+(?:\.\d+)?)\s*s/i);
  if (match) return Math.min(Number(match[1]) * 1000, 60_000);
  return Math.min(1000 * 2 ** attempt, 30_000) + Math.floor(Math.random() * 500);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Lazily creates the Gemini client on the server.
 *
 * We intentionally validate the API key when the function is called
 * rather than when the module is imported, which keeps module loading
 * predictable during builds.
 */
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  return new GoogleGenAI({ apiKey });
}

/**
 * Generate embeddings for a batch of chunk contents.
 *
 * The returned array preserves the same order as the input array.
 */
export async function generateEmbeddings(
  texts: string[]
): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  const cleanedTexts = texts.map((text) =>
    text.trim()
  );

  if (cleanedTexts.some((text) => text.length === 0)) {
    throw new Error(
      "Cannot generate embeddings for empty text"
    );
  }

  const gemini = getGeminiClient();

  let response;
  for (let attempt = 0; ; attempt++) {
    try {
      response = await gemini.models.embedContent({
        model: MODEL,
        contents: cleanedTexts,
        config: { outputDimensionality: EMBEDDING_DIMENSIONS },
      });
      break;
    } catch (error) {
      if (isQuotaExhausted(error)) throw new GeminiQuotaExhaustedError(errorText(error));
      if (!isRateLimited(error) || attempt >= MAX_RETRIES) throw error;
      const delay = retryDelayMs(error, attempt);
      console.warn(`Gemini embedding rate limited; retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_RETRIES})`);
      await sleep(delay);
    }
  }

  const embeddings = (response.embeddings ?? []).map(
    (item) => item.values ?? []
  );

  if (embeddings.length !== cleanedTexts.length) {
    throw new Error(
      `Expected ${cleanedTexts.length} embeddings, received ${embeddings.length}`
    );
  }

  return embeddings;
}


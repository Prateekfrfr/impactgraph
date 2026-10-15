import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 1536;

export class GeminiQuotaExhaustedError extends Error {}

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

  const response = await gemini.models.embedContent({
    model: MODEL,
    contents: cleanedTexts,
    config: {
      outputDimensionality: EMBEDDING_DIMENSIONS,
    },
  });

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


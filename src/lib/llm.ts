import { GoogleGenAI } from "@google/genai";

const DEFAULT_MODEL = "gemini-3.6-flash";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  return new GoogleGenAI({ apiKey });
}

function parseJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error("LLM returned invalid JSON");
  }
}

/** Generate a structured JSON response from Gemini. */
export async function generate(
  systemInstruction: string,
  prompt: string
): Promise<unknown> {
  const response = await getGeminiClient().models.generateContent({
    model: process.env.GEMINI_ANALYSIS_MODEL ?? DEFAULT_MODEL,
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      temperature: 0.1,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("LLM returned an empty response");
  }

  return parseJson(text);
}

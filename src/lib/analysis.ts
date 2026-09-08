import { generate } from "@/lib/llm";
import { buildImpactAnalysisPrompt } from "@/prompts/impact-analysis";

export type AnalysisEvidence = {
  id: string;
  content: string;
  path: string | null;
  chunkType: string;
};

export type LLMFinding = {
  component: string;
  file_path: string;
  impact_type: string;
  confidence: number;
  reason: string;
  evidence_ids: string[];
};

export type LLMAnalysis = {
  risk_score: number;
  findings: LLMFinding[];
};

export async function analyzeChange(
  change: string,
  evidence: AnalysisEvidence[]
): Promise<LLMAnalysis> {
  const prompt = buildImpactAnalysisPrompt(
    change,
    evidence
  );

  const result = await generate(
    "You are a precise software impact-analysis engine.",
    prompt
  );

  return result as LLMAnalysis;
}
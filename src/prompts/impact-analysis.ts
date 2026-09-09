type PromptEvidence = {
  id: string;
  content: string;
  path: string | null;
  chunkType: string;
};

/** Builds the only prompt used by the analysis route. */
export function buildImpactAnalysisPrompt(
  change: string,
  evidence: PromptEvidence[]
) {
  const evidenceText = evidence
    .map(
      (item) =>
        [
          `EVIDENCE_ID: ${item.id}`,
          `PATH: ${item.path ?? "unknown"}`,
          `CHUNK_TYPE: ${item.chunkType}`,
          "CONTENT:",
          item.content,
        ].join("\n")
    )
    .join("\n\n---\n\n");

  return `Analyze the proposed software change using only the supplied evidence chunks.

Proposed change:
${change}

Evidence chunks:
${evidenceText}

Rules:
- Return JSON only. Do not use Markdown or code fences.
- Every evidence_ids value must be copied exactly from an EVIDENCE_ID above.
- Do not invent evidence IDs. Use an empty evidence_ids array when the evidence does not support a finding.
- Inspect the changed-file context carefully. Identify concrete compatibility, dependency, side-effect, performance, or API risks supported by the evidence.
- Do not return an empty findings array merely because certainty is imperfect. Report plausible risks with lower confidence when the retrieved evidence supports them.
- Use risk_score 0 only when the change is genuinely trivial and no meaningful impact is supported. Otherwise score the likely blast radius from 1 to 100.

Return exactly this shape:
{
  "risk_score": 0,
  "findings": [
    {
      "component": "string",
      "file_path": "string",
      "impact_type": "string",
      "confidence": 0.0,
      "reason": "string",
      "evidence_ids": ["exact-evidence-id"]
    }
  ]
}

risk_score must be an integer from 0 to 100. confidence must be between 0 and 1.`;
}

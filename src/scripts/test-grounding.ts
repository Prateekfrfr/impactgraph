import assert from "node:assert/strict";
import { verifyFinding } from "@/lib/grounding";

const retrieved = new Set(["chunk-a", "chunk-b"]);

assert.deepEqual(
  verifyFinding({ evidence_ids: ["chunk-a"] }, retrieved),
  { verified: true, validEvidenceIds: ["chunk-a"], invalidEvidenceIds: [] },
);
assert.deepEqual(
  verifyFinding({ evidence_ids: ["chunk-a", "made-up"] }, retrieved),
  { verified: false, validEvidenceIds: ["chunk-a"], invalidEvidenceIds: ["made-up"] },
);
assert.deepEqual(
  verifyFinding({ evidence_ids: [] }, retrieved),
  { verified: false, validEvidenceIds: [], invalidEvidenceIds: [] },
);

console.log("Grounding checks passed.");

import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { analyses, documents, evidence, findings, chunks, repositories } from "@/db/schema";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [analysis] = await db.select().from(analyses).where(eq(analyses.id, id)).limit(1);
  if (!analysis) return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
  const [repository] = await db.select({ owner: repositories.owner, name: repositories.name, defaultBranch: repositories.defaultBranch }).from(repositories).where(eq(repositories.id, analysis.repositoryId)).limit(1);

  const rows = await db.select({
    finding: findings,
    evidence: evidence,
    document: { path: documents.path, title: documents.title, sha: documents.sha, metadata: documents.metadata },
    chunk: { content: chunks.content, startLine: chunks.startLine, endLine: chunks.endLine, chunkType: chunks.chunkType, symbolName: chunks.symbolName },
  })
    .from(findings)
    .leftJoin(evidence, eq(evidence.findingId, findings.id))
    .leftJoin(documents, eq(documents.id, evidence.documentId))
    .leftJoin(chunks, eq(chunks.id, evidence.chunkId))
    .where(eq(findings.analysisId, id));

  const grouped = new Map<string, { finding: typeof rows[number]["finding"]; evidence: unknown[] }>();
  for (const row of rows) {
    const existing = grouped.get(row.finding.id) ?? { finding: row.finding, evidence: [] };
    if (row.evidence) existing.evidence.push({ ...row.evidence, document: row.document, chunk: row.chunk });
    grouped.set(row.finding.id, existing);
  }

  return NextResponse.json({ analysis, repository, findings: [...grouped.values()] });
}

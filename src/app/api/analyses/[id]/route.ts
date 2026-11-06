import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { analyses, documents, evidence, findings, chunks, repositories, fileDependencies } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let user;
  try { user = await requireUser(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  const [analysis] = await db.select({ analysis: analyses }).from(analyses).innerJoin(repositories, eq(repositories.id, analyses.repositoryId)).where(and(eq(analyses.id, id), eq(repositories.userId, user.id))).limit(1);
  if (!analysis) return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
  const analysisRow = analysis.analysis;
  const [repository] = await db.select({ owner: repositories.owner, name: repositories.name, defaultBranch: repositories.defaultBranch }).from(repositories).where(eq(repositories.id, analysisRow.repositoryId)).limit(1);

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

  const paths = [...new Set([...grouped.values()].map((item) => item.finding.filePath).filter((path): path is string => Boolean(path)))];
  const dependencies = paths.length > 0 ? await db.select({ sourcePath: fileDependencies.sourcePath, importedPath: fileDependencies.importedPath }).from(fileDependencies).where(eq(fileDependencies.repositoryId, analysisRow.repositoryId)) : [];
  const relevantDependencies = dependencies.filter((edge) => paths.includes(edge.sourcePath) || paths.includes(edge.importedPath));
  const changedPaths = analysisRow.inputType === "pr" && analysisRow.inputText?.includes("Changed files:")
    ? analysisRow.inputText.split("Changed files:")[1].split(/\r?\n/).map((path) => path.trim()).filter(Boolean)
    : [];

  return NextResponse.json({ analysis: analysisRow, repository, findings: [...grouped.values()], dependencies: relevantDependencies, changedPaths });
}

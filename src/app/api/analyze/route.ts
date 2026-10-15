
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  analyses,
  evidence,
  findings,
  repositories,
} from "@/db/schema";

import { retrieveRelevantChunks } from "@/lib/retrieval";
import { analyzeChange } from "@/lib/analysis";
import { requireUser } from "@/lib/auth";
import { getPullRequest, getPullRequestFiles } from "@/lib/github";
import { verifyFinding } from "@/lib/grounding";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
    }

    const repositoryId = body?.repositoryId;
    const inputType = body?.inputType;
    const description = body?.description;
    const requestedPrNumber = body?.prNumber;

    if (
      typeof repositoryId !== "string" ||
      !repositoryId.trim()
    ) {
      return NextResponse.json(
        { error: "repositoryId is required" },
        { status: 400 }
      );
    }

    if (
      inputType !== "description" &&
      inputType !== "pr"
    ) {
      return NextResponse.json(
        { error: "inputType must be 'description' or 'pr'" },
        { status: 400 }
      );
    }

    if (inputType === "description" && (typeof description !== "string" || !description.trim())) {
      return NextResponse.json(
        { error: "description is required" },
        { status: 400 }
      );
    }

    const prNumber = inputType === "pr" && Number.isInteger(Number(requestedPrNumber)) && Number(requestedPrNumber) >= 1 ? Number(requestedPrNumber) : null;
    if (inputType === "pr" && prNumber === null) {
      return NextResponse.json({ error: "A valid pull request number is required" }, { status: 400 });
    }

    const [repository] = await db
      .select()
      .from(repositories)
      .where(and(eq(repositories.id, repositoryId), eq(repositories.userId, user.id)))
      .limit(1);

    if (!repository) {
      return NextResponse.json(
        { error: "Repository not found" },
        { status: 404 }
      );
    }

    if (repository.indexingStatus !== "ready") {
      return NextResponse.json(
        {
          error:
            "Repository must finish indexing before analysis",
        },
        { status: 409 }
      );
    }

    let changeText = typeof description === "string" ? description.trim() : "";
    let changedPaths: string[] = [];
    if (inputType === "pr" && prNumber !== null) {
      const [pullRequest, files] = await Promise.all([
        getPullRequest(repository.owner, repository.name, prNumber),
        getPullRequestFiles(repository.owner, repository.name, prNumber),
      ]);
      changedPaths = files.map((file) => file.filename).filter(Boolean);
      changeText = [pullRequest.title, pullRequest.body, `Changed files:\n${changedPaths.join("\n")}`].filter(Boolean).join("\n\n");
    }
    if (!changeText) return NextResponse.json({ error: "The change description is empty" }, { status: 400 });

    const retrievedChunks = await retrieveRelevantChunks({
      repositoryId,
      query: changeText,
      paths: changedPaths,
    });

    if (retrievedChunks.length === 0) {
      return NextResponse.json(
        {
          error:
            "No relevant evidence was found for this change",
        },
        { status: 422 }
      );
    }

    const llmEvidence = retrievedChunks.map((chunk) => ({
      id: chunk.chunkId,
      content: chunk.content,
      path: chunk.path,
      chunkType: chunk.chunkType,
    }));

    const result = await analyzeChange(
      changeText,
      llmEvidence
    );

    const [analysis] = await db
      .insert(analyses)
      .values({
        repositoryId,
        inputType,
        inputText: changeText,
        prNumber,
        riskScore: result.risk_score,
        summary:
          result.findings.length > 0
            ? `${result.findings.length} finding${result.findings.length === 1 ? "" : "s"} were generated from the retrieved repository context.`
            : "No actionable findings were generated from the retrieved repository context. This is not proof that the change is risk-free; inspect the coverage and evidence before merging.",
      })
      .returning();

    const retrievedById = new Map(
      retrievedChunks.map((chunk) => [
        chunk.chunkId,
        chunk,
      ])
    );

    const createdFindings = [];

    for (const finding of result.findings) {
      const grounding = verifyFinding(finding, new Set(retrievedById.keys()));
      const validEvidenceIds = grounding.validEvidenceIds;

      const [savedFinding] = await db
        .insert(findings)
        .values({
          analysisId: analysis.id,
          component: finding.component,
          filePath: finding.file_path,
          impactType: finding.impact_type,
          confidence: finding.confidence,
          reason: finding.reason,
          verified: grounding.verified,
        })
        .returning();

      for (const evidenceId of validEvidenceIds) {
        const chunk = retrievedById.get(evidenceId)!;

        await db.insert(evidence).values({
          findingId: savedFinding.id,
          documentId: chunk.documentId,
          chunkId: chunk.chunkId,
          relevanceScore: chunk.score,
          snippet: chunk.content.slice(0, 500),
        });
      }

      createdFindings.push({
        ...savedFinding,
        evidenceIds: validEvidenceIds,
      });
    }

    return NextResponse.json(
      {
        analysisId: analysis.id,
        analysis,
        findings: createdFindings,
        retrievedEvidence: retrievedChunks,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("POST /api/analyze failed:", error);

    return NextResponse.json(
      { error: "Failed to analyze change" },
      { status: 500 }
    );
  }
}

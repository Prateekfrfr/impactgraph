import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  analyses,
  documents,
  evidence,
  findings,
  repositories,
} from "@/db/schema";

import { retrieveRelevantChunks } from "@/lib/retrieval";
import { analyzeChange } from "@/lib/analysis";
import { verifyFinding } from "@/lib/grounding";
import { getPullRequest, getPullRequestFiles } from "@/lib/github";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const repositoryId = body?.repositoryId;
    const inputType = body?.inputType;
    const description = body?.description;
    const prNumber = body?.prNumber;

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

    if (
      inputType === "description" &&
      (typeof description !== "string" ||
        !description.trim())
    ) {
      return NextResponse.json(
        { error: "description is required" },
        { status: 400 }
      );
    }

    if (inputType === "pr" && !Number.isInteger(Number(prNumber))) {
      return NextResponse.json(
        { error: "prNumber is required for PR analysis" },
        { status: 400 }
      );
    }

    const [repository] = await db
      .select()
      .from(repositories)
      .where(eq(repositories.id, repositoryId))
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
    if (inputType === "pr") {
      const [pullRequest] = await db
        .select({ title: documents.title, content: documents.content })
        .from(documents)
        .where(
          and(
            eq(documents.repositoryId, repositoryId),
            eq(documents.type, "pull_request"),
            eq(documents.externalId, String(prNumber))
          )
        )
        .limit(1);

      const githubPullRequest = await getPullRequest(repository.owner, repository.name, Number(prNumber));
      const changedFiles = await getPullRequestFiles(repository.owner, repository.name, Number(prNumber));
      changedPaths = changedFiles.map((file) => file.filename);
      const patchContext = changedFiles
        .slice(0, 50)
        .map((file) => [
          `FILE: ${file.filename}`,
          file.status ? `STATUS: ${file.status}` : null,
          file.patch ? `PATCH:\n${file.patch.slice(0, 3000)}` : null,
        ].filter(Boolean).join("\n"))
        .join("\n\n---\n\n")
        .slice(0, 20000);

      changeText = [
        githubPullRequest.title ?? pullRequest?.title,
        githubPullRequest.body ?? pullRequest?.content,
        changedFiles.length > 0 ? `Changed files:\n${patchContext}` : null,
      ].filter(Boolean).join("\n\n").trim();
    }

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
        prNumber: inputType === "pr" ? Number(prNumber) : null,
        riskScore: result.risk_score,
        summary:
          result.findings.length > 0
            ? result.findings
                .map((finding) => finding.reason)
                .slice(0, 3)
                .join(" ")
            : "No significant impact findings were identified.",
      })
      .returning();

    const retrievedById = new Map(
      retrievedChunks.map((chunk) => [
        chunk.chunkId,
        chunk,
      ])
    );
    const retrievedChunkIds = new Set(retrievedById.keys());

    const createdFindings = [];

    for (const finding of result.findings) {
      const grounding = verifyFinding(
        finding,
        retrievedChunkIds
      );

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

      for (const evidenceId of grounding.validEvidenceIds) {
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
        evidenceIds: grounding.validEvidenceIds,
        invalidEvidenceIds:
          grounding.invalidEvidenceIds,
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
    console.error("POST /api/analyze failed:", error);

    return NextResponse.json(
      { error: "Failed to analyze change" },
      { status: 500 }
    );
  }
}

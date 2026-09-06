import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { fileDependencies } from "@/db/schema";
import { analyzeSourceFile } from "@/lib/static-analysis";

import { db } from "@/db";
import { documents, repositories } from "@/db/schema";
import {
  getRepositoryTree,
  getFileContent,
  getMergedPullRequests,
  getIssues,
} from "@/lib/github";
import { classifyFile, isAllowedFile } from "@/lib/ingestion";

const FILE_BATCH_SIZE = 25;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const [repository] = await db
      .select()
      .from(repositories)
      .where(eq(repositories.id, id))
      .limit(1);

    if (!repository) {
      return NextResponse.json(
        { error: "Repository not found" },
        { status: 404 }
      );
    }

    if (repository.indexingStatus === "ready") {
      return NextResponse.json({
        done: true,
        progress: 100,
      });
    }

    const owner = repository.owner;
    const repo = repository.name;
    const branch = repository.defaultBranch ?? "main";

    await db
      .update(repositories)
      .set({
        indexingStatus: "indexing",
      })
      .where(eq(repositories.id, id));

    const tree = await getRepositoryTree(owner, repo, branch);

    const files = tree
      .filter((item) => item.type === "blob")
      .filter((item) => item.path)
      .filter((item) => isAllowedFile(item.path!))
      .slice(0, 3000);

    const cursor = Number(repository.indexingCursor ?? "0");

    const batch = files.slice(
      cursor,
      cursor + FILE_BATCH_SIZE
    );

    for (const file of batch) {
      if (!file.path || !file.sha) {
        continue;
      }

      const contentData = await getFileContent(
        owner,
        repo,
        file.path,
        branch
      );

      if (
        !Array.isArray(contentData) &&
        contentData.type === "file" &&
        contentData.encoding === "base64" &&
        contentData.content
      ) {
        const content = Buffer.from(
          contentData.content,
          "base64"
        ).toString("utf-8");

        await db.insert(documents).values({
          repositoryId: id,
          type: classifyFile(file.path),
          externalId: file.path,
          path: file.path,
          title: file.path.split("/").pop() ?? file.path,
          content,
          sha: file.sha,
          metadata: {
            language: file.path.split(".").pop() ?? null,
          },
        });
      }
    }

    const nextCursor = cursor + batch.length;
    const done = nextCursor >= files.length;

    if (done) {
      const [existingPr] = await db
        .select({ id: documents.id })
        .from(documents)
        .where(eq(documents.repositoryId, id))
        .limit(1);

      if (!existingPr) {
        const pullRequests = await getMergedPullRequests(
          owner,
          repo
        );

        for (const pr of pullRequests) {
          await db.insert(documents).values({
            repositoryId: id,
            type: "pull_request",
            externalId: String(pr.number),
            path: null,
            title: pr.title ?? null,
            content: pr.body ?? "",
            sha: null,
            metadata: {
            //   changedFiles: pr.changed_files,
              htmlUrl: pr.html_url,
            },
          });
        }

        const issues = await getIssues(owner, repo);

        for (const issue of issues) {
          await db.insert(documents).values({
            repositoryId: id,
            type: "issue",
            externalId: String(issue.number),
            path: null,
            title: issue.title ?? null,
            content: issue.body ?? "",
            sha: null,
            metadata: {
              labels: issue.labels,
              htmlUrl: issue.html_url,
            },
          });
        }
      }
    }

    await db
      .update(repositories)
      .set({
        indexingCursor: String(nextCursor),
        indexedFileCount: nextCursor,
        indexingStatus: done ? "ready" : "indexing",
        lastIndexedAt: done ? new Date() : null,
      })
      .where(eq(repositories.id, id));

    return NextResponse.json({
      done,
      progress:
        files.length === 0
          ? 100
          : Math.round((nextCursor / files.length) * 100),
      indexedFiles: nextCursor,
      totalFiles: files.length,
    });
  } catch (error) {
    console.error("Indexing failed:", error);

    return NextResponse.json(
      { error: "Failed to index repository" },
      { status: 500 }
    );
  }
}
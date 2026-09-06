import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import {
  chunks,
  documents,
  fileDependencies,
  repositories,
} from "@/db/schema";

import { analyzeSourceFile } from "@/lib/static-analysis";
import { generateChunks } from "@/lib/chunking";
import { generateEmbeddings } from "@/lib/embeddings";

import {
  getRepositoryTree,
  getFileContent,
  getMergedPullRequests,
  getIssues,
} from "@/lib/github";

import {
  classifyFile,
  isAllowedFile,
} from "@/lib/ingestion";

const FILE_BATCH_SIZE = 25;
const EMBEDDING_BATCH_SIZE = 50;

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
    const branch =
      repository.defaultBranch ?? "main";

    await db
      .update(repositories)
      .set({
        indexingStatus: "indexing",
      })
      .where(eq(repositories.id, id));

    const tree = await getRepositoryTree(
      owner,
      repo,
      branch
    );

    const files = tree
      .filter((item) => item.type === "blob")
      .filter((item) => item.path)
      .filter((item) =>
        isAllowedFile(item.path!)
      )
      .slice(0, 3000);

    const knownPaths = new Set(
      files
        .map((file) => file.path)
        .filter(
          (path): path is string =>
            Boolean(path)
        )
    );

    const chunksToEmbed: Array<{
      id: string;
      content: string;
    }> = [];

    const cursor = Number(
      repository.indexingCursor ?? "0"
    );

    const batch = files.slice(
      cursor,
      cursor + FILE_BATCH_SIZE
    );

    for (const file of batch) {
      if (!file.path || !file.sha) {
        continue;
      }

      const contentData =
        await getFileContent(
          owner,
          repo,
          file.path,
          branch
        );

      if (
        !Array.isArray(contentData) &&
        contentData.type === "file" &&
        contentData.encoding === "base64" &&
        contentData.content !== undefined
      ) {
        const content = Buffer.from(
          contentData.content,
          "base64"
        ).toString("utf-8");

        const staticAnalysis =
          analyzeSourceFile(
            file.path,
            content,
            knownPaths
          );

        for (const dependency of staticAnalysis.imports) {
          await db
            .insert(fileDependencies)
            .values({
              repositoryId: id,
              sourcePath:
                dependency.sourcePath,
              importedPath:
                dependency.importedPath,
            });
        }

        const documentType =
          classifyFile(file.path);

        const [document] = await db
          .insert(documents)
          .values({
            repositoryId: id,
            type: documentType,
            externalId: file.path,
            path: file.path,
            title:
              file.path.split("/").pop() ??
              file.path,
            content,
            sha: file.sha,
            metadata: {
              language:
                file.path.split(".").pop() ??
                null,
            },
          })
          .returning();

        const generatedChunks =
          generateChunks({
            documentType,
            path: file.path,
            title:
              file.path.split("/").pop() ??
              file.path,
            content,
            analysis: staticAnalysis,
          });

        if (generatedChunks.length > 0) {
          const insertedChunks =
            await db
              .insert(chunks)
              .values(
                generatedChunks.map(
                  (chunk) => ({
                    documentId:
                      document.id,
                    content: chunk.content,
                    chunkType:
                      chunk.chunkType,
                    symbolName:
                      chunk.symbolName ??
                      null,
                    startLine:
                      chunk.startLine ??
                      null,
                    endLine:
                      chunk.endLine ??
                      null,
                    metadata:
                      chunk.metadata ??
                      null,
                  })
                )
              )
              .returning({
                id: chunks.id,
                content: chunks.content,
              });

          chunksToEmbed.push(
            ...insertedChunks
          );
        }
      }
    }

    /*
     * Generate embeddings for the chunks
     * created during this indexing batch.
     */
    for (
      let start = 0;
      start < chunksToEmbed.length;
      start += EMBEDDING_BATCH_SIZE
    ) {
      const embeddingBatch =
        chunksToEmbed.slice(
          start,
          start + EMBEDDING_BATCH_SIZE
        );

      const embeddings =
        await generateEmbeddings(
          embeddingBatch.map(
            (chunk) => chunk.content
          )
        );

      for (
        let index = 0;
        index < embeddingBatch.length;
        index++
      ) {
        await db
          .update(chunks)
          .set({
            embedding:
              embeddings[index],
          })
          .where(
            eq(
              chunks.id,
              embeddingBatch[index].id
            )
          );
      }
    }

    const nextCursor =
      cursor + batch.length;

    const done =
      nextCursor >= files.length;

    if (done) {
      const [existingPullRequest] =
        await db
          .select({
            id: documents.id,
          })
          .from(documents)
          .where(
            and(
              eq(
                documents.repositoryId,
                id
              ),
              eq(
                documents.type,
                "pull_request"
              )
            )
          )
          .limit(1);

      if (!existingPullRequest) {
        const pullRequests =
          await getMergedPullRequests(
            owner,
            repo
          );

        for (const pr of pullRequests) {
          await db
            .insert(documents)
            .values({
              repositoryId: id,
              type: "pull_request",
              externalId:
                String(pr.number),
              path: null,
              title: pr.title ?? null,
              content: pr.body ?? "",
              sha: null,
              metadata: {
                htmlUrl: pr.html_url,
              },
            });
        }
      }

      const [existingIssue] =
        await db
          .select({
            id: documents.id,
          })
          .from(documents)
          .where(
            and(
              eq(
                documents.repositoryId,
                id
              ),
              eq(
                documents.type,
                "issue"
              )
            )
          )
          .limit(1);

      if (!existingIssue) {
        const issues =
          await getIssues(
            owner,
            repo
          );

        for (const issue of issues) {
          await db
            .insert(documents)
            .values({
              repositoryId: id,
              type: "issue",
              externalId:
                String(issue.number),
              path: null,
              title:
                issue.title ?? null,
              content:
                issue.body ?? "",
              sha: null,
              metadata: {
                labels: issue.labels,
                htmlUrl:
                  issue.html_url,
              },
            });
        }
      }
    }

    await db
      .update(repositories)
      .set({
        indexingCursor:
          String(nextCursor),
        indexedFileCount:
          nextCursor,
        indexingStatus:
          done
            ? "ready"
            : "indexing",
        lastIndexedAt:
          done
            ? new Date()
            : null,
      })
      .where(eq(repositories.id, id));

    return NextResponse.json({
      done,
      progress:
        files.length === 0
          ? 100
          : Math.round(
              (nextCursor /
                files.length) *
                100
            ),
      indexedFiles: nextCursor,
      totalFiles: files.length,
    });
  } catch (error) {
    console.error(
      "Indexing failed:",
      error
    );

    const { id } = await params;

    await db
      .update(repositories)
      .set({
        indexingStatus: "pending",
      })
      .where(eq(repositories.id, id));

    return NextResponse.json(
      {
        error:
          "Failed to index repository",
      },
      { status: 500 }
    );
  }
}


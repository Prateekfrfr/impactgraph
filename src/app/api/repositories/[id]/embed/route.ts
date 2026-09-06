import { NextResponse } from "next/server";
import { and, eq, isNull, count } from "drizzle-orm";

import { db } from "@/db";
import { chunks, documents, repositories } from "@/db/schema";
import { generateEmbeddings } from "@/lib/embeddings";

const EMBEDDING_BATCH_SIZE = 50;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const [repository] = await db
      .select({
        id: repositories.id,
      })
      .from(repositories)
      .where(eq(repositories.id, id))
      .limit(1);

    if (!repository) {
      return NextResponse.json(
        { error: "Repository not found" },
        { status: 404 }
      );
    }

    const [{ total }] = await db
      .select({
        total: count(chunks.id),
      })
      .from(chunks)
      .innerJoin(
        documents,
        eq(chunks.documentId, documents.id)
      )
      .where(eq(documents.repositoryId, id));

    const totalChunks = Number(total);

    const pendingChunks = await db
      .select({
        id: chunks.id,
        content: chunks.content,
      })
      .from(chunks)
      .innerJoin(
        documents,
        eq(chunks.documentId, documents.id)
      )
      .where(
        and(
          eq(documents.repositoryId, id),
          isNull(chunks.embedding)
        )
      )
      .limit(EMBEDDING_BATCH_SIZE);

    if (pendingChunks.length === 0) {
      return NextResponse.json({
        done: true,
        processed: 0,
        remaining: 0,
        progress: 100,
      });
    }

    const embeddings = await generateEmbeddings(
      pendingChunks.map((chunk) => chunk.content)
    );

    for (let index = 0; index < pendingChunks.length; index++) {
      await db
        .update(chunks)
        .set({
          embedding: embeddings[index],
        })
        .where(eq(chunks.id, pendingChunks[index].id));
    }

    const [{ remaining }] = await db
      .select({
        remaining: count(chunks.id),
      })
      .from(chunks)
      .innerJoin(
        documents,
        eq(chunks.documentId, documents.id)
      )
      .where(
        and(
          eq(documents.repositoryId, id),
          isNull(chunks.embedding)
        )
      );

    const remainingChunks = Number(remaining);
    const done = remainingChunks === 0;

    const embeddedChunks =
      totalChunks - remainingChunks;

    const progress =
      totalChunks === 0
        ? 100
        : Math.round(
            (embeddedChunks / totalChunks) * 100
          );

    return NextResponse.json({
      done,
      processed: pendingChunks.length,
      remaining: remainingChunks,
      progress,
    });
  } catch (error) {
    console.error("Embedding backfill failed:", error);

    return NextResponse.json(
      { error: "Failed to generate embeddings" },
      { status: 500 }
    );
  }
}
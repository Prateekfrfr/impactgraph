import { NextResponse } from "next/server";
import { retrieveRelevantChunks } from "@/lib/retrieval";
import { requireUser } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    await requireUser();
    const body = await request.json();

    const repositoryId = body.repositoryId;
    const query = body.query;

    if (
      typeof repositoryId !== "string" ||
      typeof query !== "string"
    ) {
      return NextResponse.json(
        {
          error:
            "repositoryId and query are required",
        },
        { status: 400 }
      );
    }

    const results = await retrieveRelevantChunks({
      repositoryId,
      query,
    });

    return NextResponse.json({
      count: results.length,
      results: results.map((result, index) => ({
        rank: index + 1,
        path: result.path,
        chunkType: result.chunkType,
        symbolName: result.symbolName,
        startLine: result.startLine,
        endLine: result.endLine,
        semanticScore: Number(
          result.semanticScore.toFixed(4)
        ),
        lexicalScore: Number(
          result.lexicalScore.toFixed(4)
        ),
        structuralScore: Number(
          result.structuralScore.toFixed(4)
        ),
        recencyScore: Number(
          result.recencyScore.toFixed(4)
        ),
        finalScore: Number(
          result.score.toFixed(4)
        ),
        content: result.content,
      })),
    });
  } catch (error) {
    console.error(
      "Retrieval test failed:",
      error
    );

    return NextResponse.json(
      {
        error: "Retrieval test failed",
      },
      { status: 500 }
    );
  }
}

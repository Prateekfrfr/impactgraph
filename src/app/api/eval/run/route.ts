import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import { evalRuns } from "@/db/schema";
import { createEvaluationRun, processEvaluationBatch } from "@/lib/evaluation";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.repositoryId !== "string") return NextResponse.json({ error: "repositoryId is required" }, { status: 400 });
    let runId = typeof body.evalRunId === "string" ? body.evalRunId : null;
    if (!runId) runId = (await createEvaluationRun(body.repositoryId)).id;
    return NextResponse.json(await processEvaluationBatch(runId));
  } catch (error) {
    console.error("POST /api/eval/run failed:", error);
    return NextResponse.json({ error: "Evaluation batch failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const repositoryId = new URL(request.url).searchParams.get("repositoryId");
  const rows = repositoryId ? await db.select().from(evalRuns).where(eq(evalRuns.repositoryId, repositoryId)) : await db.select().from(evalRuns);
  return NextResponse.json(rows);
}

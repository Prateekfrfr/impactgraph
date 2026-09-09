import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { evalCases, evalRuns } from "@/db/schema";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [run] = await db.select().from(evalRuns).where(eq(evalRuns.id, id)).limit(1);
  if (!run) return NextResponse.json({ error: "Evaluation run not found" }, { status: 404 });
  const cases = await db.select().from(evalCases).where(eq(evalCases.evalRunId, id)).orderBy(asc(evalCases.prNumber));
  return NextResponse.json({ run, cases });
}

"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";

type Repository = { id: string; owner: string; name: string };
type Run = { id: string; repositoryId: string; status: string; progress?: number; recallAt5: number | null; recallAt10: number | null; mrr: number | null; groundingRate: number | null; totalCases: number; cursor: number; createdAt: string };

function formatMetric(value: number | null) { return typeof value === "number" ? value.toFixed(2) : "—"; }

function TrendChart({ runs }: { runs: Run[] }) {
  const completed = runs.filter((run) => run.status === "complete").slice().sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  if (completed.length < 2) return <div className="surface-raised p-5 text-sm text-muted">The trend appears after at least two completed runs for this account. No sample values are shown.</div>;
  const width = 720;
  const height = 190;
  const x = (index: number) => 36 + (index * (width - 60)) / Math.max(1, completed.length - 1);
  const y = (value: number | null) => height - 28 - (value ?? 0) * (height - 55);
  const series = [{ label: "Recall@5", color: "var(--interactive)", key: "recallAt5" as const }, { label: "Recall@10", color: "var(--medium)", key: "recallAt10" as const }, { label: "MRR", color: "var(--high)", key: "mrr" as const }, { label: "Grounding", color: "var(--low)", key: "groundingRate" as const }];
  return <div className="surface-raised overflow-x-auto p-4"><div className="mb-2 flex flex-wrap gap-4 text-xs text-muted">{series.map((item) => <span key={item.key}><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: item.color }} />{item.label}</span>)}</div><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Completed evaluation metrics trend" className="min-w-[620px] w-full">{[0, .5, 1].map((value) => <g key={value}><line x1="36" x2={width - 24} y1={y(value)} y2={y(value)} stroke="var(--hairline)" /><text x="0" y={y(value) + 4} fill="var(--muted)" fontSize="10">{value.toFixed(1)}</text></g>)}{series.map((item) => <polyline key={item.key} fill="none" stroke={item.color} strokeWidth="2" points={completed.map((run, index) => `${x(index)},${y(run[item.key])}`).join(" ")} />)}{completed.map((run, index) => <text key={run.id} x={x(index)} y={height - 6} textAnchor="middle" fill="var(--muted)" fontSize="9">#{index + 1}</text>)}</svg></div>;
}

export default function EvaluationPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [repositoryId, setRepositoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const [repoResponse, runResponse] = await Promise.all([fetch("/api/repositories"), fetch("/api/eval/run")]);
    const repoData = await repoResponse.json();
    const runData = await runResponse.json();
    if (!repoResponse.ok || !runResponse.ok) throw new Error(repoData.error ?? runData.error ?? "Could not load evaluation data");
    setRepos(repoData); setRuns(runData);
  }
  useEffect(() => { load().catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load evaluation data")); }, []);

  async function run() {
    if (!repositoryId) return;
    setBusy(true); setError("");
    try {
      let response = await fetch("/api/eval/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repositoryId }) });
      let data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Evaluation failed");
      let batches = 0;
      while (data.run.status === "running" && batches < 100) {
        response = await fetch("/api/eval/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repositoryId, evalRunId: data.run.id }) });
        data = await response.json(); batches += 1;
        if (!response.ok) throw new Error(data.error ?? "Evaluation failed");
      }
      if (data.run.status !== "complete") throw new Error("Evaluation did not complete within the allowed batch limit.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Evaluation failed"); } finally { setBusy(false); }
  }

  const selectedRuns = useMemo(() => repositoryId ? runs.filter((run) => run.repositoryId === repositoryId) : runs, [repositoryId, runs]);
  return <AppShell><main className="page-shell px-6 py-10"><div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-end justify-between gap-5 border-b hairline pb-7"><div><p className="font-mono text-xs text-interactive">ImpactGraph / evaluation</p><h1 className="editorial-title mt-3 text-5xl font-semibold">Measure retrieval honestly.</h1><p className="mt-3 max-w-2xl text-muted">Historical merged PRs provide a held-out check on whether retrieved files match what actually changed.</p></div><div className="flex gap-2"><select value={repositoryId} onChange={(event) => setRepositoryId(event.target.value)} className="surface px-3 py-2 text-sm"><option value="">All repositories</option>{repos.map((repo) => <option key={repo.id} value={repo.id}>{repo.owner}/{repo.name}</option>)}</select><button onClick={run} disabled={busy || !repositoryId} className="bg-[var(--interactive)] px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Running…" : "Start new run"}</button></div></div>{error && <p role="alert" className="mt-5 border-l-2 p-3 text-sm" style={{ borderColor: "var(--high)", color: "var(--high)" }}>{error}</p>}<section className="mt-8"><div className="flex items-baseline justify-between gap-3"><h2 className="text-2xl font-semibold">Trends</h2><span className="text-xs text-muted">Completed runs only</span></div><div className="mt-3"><TrendChart runs={selectedRuns} /></div></section><section className="mt-10"><h2 className="text-2xl font-semibold">Evaluation runs</h2><div className="mt-4 overflow-x-auto border hairline"><table className="w-full min-w-[760px] text-left text-sm"><thead className="surface-raised text-xs text-muted"><tr><th className="p-4">Run</th><th className="p-4">Repository</th><th className="p-4">Recall@5</th><th className="p-4">Recall@10</th><th className="p-4">MRR</th><th className="p-4">Grounding</th><th className="p-4">Status</th></tr></thead><tbody>{selectedRuns.length === 0 ? <tr><td colSpan={7} className="p-6 text-muted">No stored evaluation runs yet.</td></tr> : selectedRuns.map((runItem) => <tr key={runItem.id} className="border-t hairline"><td className="p-4"><Link href={`/eval/${runItem.id}`} className="text-interactive hover:underline">Open run →</Link><span className="mt-1 block font-mono text-[10px] text-muted">{new Date(runItem.createdAt).toLocaleDateString()}</span></td><td className="p-4 font-mono text-xs">{repos.find((repo) => repo.id === runItem.repositoryId)?.name ?? runItem.repositoryId.slice(0, 8)}</td><td className="p-4 metric">{formatMetric(runItem.recallAt5)}</td><td className="p-4 metric">{formatMetric(runItem.recallAt10)}</td><td className="p-4 metric">{formatMetric(runItem.mrr)}</td><td className="p-4 metric">{formatMetric(runItem.groundingRate)}</td><td className="p-4 text-muted">{runItem.status} · {runItem.cursor}/{runItem.totalCases}</td></tr>)}</tbody></table></div></section><section className="mt-8 grid gap-3 text-sm text-muted md:grid-cols-4"><p><strong className="text-foreground">Recall@5</strong><br />Share of expected changed files found in the first five results.</p><p><strong className="text-foreground">Recall@10</strong><br />The same coverage measured across the first ten results.</p><p><strong className="text-foreground">MRR</strong><br />How early the first expected file appears, averaged across cases.</p><p><strong className="text-foreground">Grounding</strong><br />Share of generated findings whose cited evidence IDs were valid.</p></section></div></main></AppShell>;
}

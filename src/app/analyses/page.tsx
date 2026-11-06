"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";

type Analysis = { id: string; repository: { owner: string; name: string }; prNumber: number | null; riskScore: number | null; summary: string | null; createdAt: string };
function risk(score: number | null) { return score === null ? { label: "Pending", color: "var(--muted)" } : score >= 70 ? { label: "High", color: "var(--high)" } : score >= 30 ? { label: "Medium", color: "var(--medium)" } : { label: "Low", color: "var(--low)" }; }

export default function AnalysesPage() {
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { fetch("/api/analyses").then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Could not load reports"); setAnalyses(data); }).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load reports")); }, []);
  return <AppShell><main className="page-shell px-6 py-10"><div className="mx-auto max-w-6xl"><div className="border-b hairline pb-7"><p className="font-mono text-xs text-interactive">ImpactGraph / reports</p><h1 className="editorial-title mt-3 text-5xl font-semibold">Saved impact reports.</h1><p className="mt-3 max-w-2xl text-muted">Every completed analysis stays traceable to its repository, change request, risk assessment, and evidence coverage.</p></div>{error && <p role="alert" className="mt-6 text-sm" style={{ color: "var(--high)" }}>{error}</p>}<div className="mt-8 overflow-x-auto border hairline"><table className="w-full min-w-[760px] text-left text-sm"><thead className="surface-raised text-xs text-muted"><tr><th className="p-4">Report</th><th className="p-4">Repository</th><th className="p-4">Assessment</th><th className="p-4">Created</th></tr></thead><tbody>{analyses.length === 0 && !error ? <tr><td colSpan={4} className="p-6 text-muted">No reports yet. Analyze a description or pull request to create one.</td></tr> : analyses.map((analysis) => { const status = risk(analysis.riskScore); return <tr key={analysis.id} className="border-t hairline"><td className="p-4"><Link href={`/analyses/${analysis.id}`} className="text-interactive hover:underline">{analysis.prNumber ? `PR #${analysis.prNumber}` : "Change description"} →</Link><p className="mt-1 max-w-md truncate text-xs text-muted">{analysis.summary || "No summary stored"}</p></td><td className="p-4 font-mono text-xs">{analysis.repository.owner}/{analysis.repository.name}</td><td className="p-4"><span style={{ color: status.color }}>{analysis.riskScore ?? "—"}</span><span className="ml-2 text-xs text-muted">{status.label}</span></td><td className="p-4 text-muted">{new Date(analysis.createdAt).toLocaleString()}</td></tr>; })}</tbody></table></div></div></main></AppShell>;
}

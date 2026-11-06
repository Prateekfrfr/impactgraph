"use client";
import { useEffect, useMemo, useState } from "react";
import { ImpactMap } from "@/components/impact-map";
import { AppShell } from "@/components/app-shell";

type Evidence = {
  relevanceScore: number | null;
  snippet: string | null;
  document: { path: string | null; sha: string | null } | null;
  chunk: { startLine: number | null; endLine: number | null } | null;
};
type Finding = {
  finding: { id: string; component: string | null; filePath: string | null; impactType: string | null; confidence: number | null; reason: string | null; verified: boolean };
  evidence: Evidence[];
};
type Report = {
  analysis: { id: string; inputType: string; inputText: string | null; prNumber: number | null; riskScore: number | null; summary: string | null; reviewDetails: { assessment?: string; strengths?: string[]; recommendations?: string[]; limitations?: string[] } | null };
  repository?: { owner: string; name: string; defaultBranch: string | null };
  findings: Finding[];
  dependencies: { sourcePath: string; importedPath: string }[];
  changedPaths: string[];
};

function riskLabel(score: number) {
  return score >= 70 ? { label: "High risk", color: "var(--high)" } : score >= 30 ? { label: "Moderate risk", color: "var(--medium)" } : { label: "Lower risk", color: "var(--low)" };
}

export default function AnalysisReportPage({ params }: { params: Promise<{ id: string }> }) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [groundedOnly, setGroundedOnly] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    params.then(({ id }) => fetch(`/api/analyses/${id}`).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load report");
      setReport(data);
    }).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load report")));
  }, [params]);

  const visibleFindings = useMemo(() => report?.findings.filter((item) => !groundedOnly || item.finding.verified) ?? [], [report, groundedOnly]);
  if (error) return <main className="page-shell p-8"><div className="surface mx-auto max-w-xl p-6"><p className="text-[var(--high)]">{error}</p><a href="/analyze" className="mt-5 inline-block text-interactive hover:underline">Return to analysis</a></div></main>;
  if (!report) return <main className="page-shell p-8 text-muted">Loading impact report…</main>;

  const score = report.analysis.riskScore ?? 0;
  const risk = riskLabel(score);
  const verifiedCount = report.findings.filter((item) => item.finding.verified).length;
  const summary = report.analysis.summary ?? "No summary was stored. Review the evidence and repository coverage before making a merge decision.";
  async function copyReportUrl() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return <AppShell><main className="page-shell px-6 py-12"><div className="mx-auto max-w-6xl">
    <a href="/analyze" className="text-sm text-interactive hover:underline">← New analysis</a>
    <header className="mt-10 grid gap-8 border-b hairline pb-8 lg:grid-cols-[1fr_220px]"><div>
      <p className="font-mono text-xs text-muted">Impact review {report.analysis.prNumber ? `· PR #${report.analysis.prNumber}` : "· change description"}</p>
      <h1 className="editorial-title mt-3 max-w-3xl text-5xl font-semibold">{report.repository ? `${report.repository.owner}/${report.repository.name}` : "Repository review"}</h1>
      <p className="mt-4 max-w-3xl leading-7 text-muted">{summary}</p>
      <div className="mt-5 flex flex-wrap gap-3 text-sm"><span>{report.findings.length} finding{report.findings.length === 1 ? "" : "s"}</span><span className="text-muted">{verifiedCount} with verified evidence</span><span className="text-muted">{report.dependencies.length} stored dependency edge{report.dependencies.length === 1 ? "" : "s"}</span></div>
    </div><div className="lg:text-right"><p className="text-sm text-muted">Risk score</p><p className="editorial-title metric mt-1 text-7xl" style={{ color: risk.color }}>{score}</p><p className="font-medium" style={{ color: risk.color }}>{risk.label}</p><button type="button" onClick={copyReportUrl} className="mt-5 border hairline px-3 py-2 text-sm text-muted hover:border-[var(--interactive)] hover:text-interactive">{copied ? "Copied report URL" : "Copy report URL"}</button></div></header>
    {report.analysis.reviewDetails && <section className="mt-8 grid gap-px border hairline bg-[var(--hairline)] md:grid-cols-3"><div className="surface p-5"><h2 className="text-sm font-semibold">What was assessed</h2><p className="mt-2 text-sm leading-6 text-muted">{report.analysis.reviewDetails.assessment || summary}</p></div><div className="surface p-5"><h2 className="text-sm font-semibold">Supported strengths</h2>{report.analysis.reviewDetails.strengths?.length ? <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6 text-muted">{report.analysis.reviewDetails.strengths.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-muted">No positive observation was supported by the retrieved context.</p>}</div><div className="surface p-5"><h2 className="text-sm font-semibold">Limits and follow-up</h2>{[...(report.analysis.reviewDetails.recommendations ?? []), ...(report.analysis.reviewDetails.limitations ?? [])].length ? <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6 text-muted">{[...(report.analysis.reviewDetails.recommendations ?? []), ...(report.analysis.reviewDetails.limitations ?? [])].map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-muted">No additional limitations were recorded.</p>}</div></section>}
    <section className="mt-8"><ImpactMap edges={report.dependencies} changedPaths={report.changedPaths} findings={report.findings.map(({ finding }) => ({ id: finding.id, filePath: finding.filePath, verified: finding.verified }))} /></section>
    <section className="mt-10 flex flex-wrap items-center justify-between gap-4 border-b hairline pb-4"><div><h2 className="text-2xl font-semibold">Review findings</h2><p className="mt-1 text-sm text-muted">A zero score still produces a review. Unsupported claims remain visibly unverified.</p></div><label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={groundedOnly} onChange={(event) => setGroundedOnly(event.target.checked)} /> Grounded only</label></section>
    <div className="mt-6 space-y-6">{visibleFindings.length === 0 ? <div className="surface-raised p-6 text-muted">{groundedOnly ? "No findings have fully verified evidence." : "No actionable findings were generated. This is an honest clean review, not proof of zero defects."}</div> : visibleFindings.slice().sort((a, b) => (b.finding.confidence ?? 0) - (a.finding.confidence ?? 0)).map(({ finding, evidence }) => <article id={finding.filePath ? `finding-${finding.filePath}` : finding.id} key={finding.id} className="grid gap-6 border-b hairline pb-7 lg:grid-cols-[minmax(0,1fr)_300px]"><div>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl font-semibold">{finding.component || "Repository impact"}</h3><code className="mt-1 block font-mono text-xs text-interactive">{finding.filePath || "File not verified"}</code></div><span className="border px-2 py-1 text-xs" style={{ borderColor: finding.verified ? "var(--low)" : "var(--medium)", color: finding.verified ? "var(--low)" : "var(--medium)" }}>{finding.verified ? "Verified evidence" : "Unverified claim"}</span></div>
      <p className="mt-4 max-w-3xl leading-7">{finding.reason || "No explanation was generated."}</p><details className="mt-5 border-t hairline pt-4"><summary className="cursor-pointer text-sm font-medium text-interactive">Why this matters</summary><p className="mt-3 max-w-3xl text-sm leading-6 text-muted">{finding.verified ? "The model cited stored chunks supplied to the review and every cited ID matched retrieved context." : "No stored source chunk fully supports this claim. Treat it as a lead for further inspection, not as a verified defect."}</p></details><p className="mt-4 text-xs text-muted">Impact type: {finding.impactType || "unspecified"} · Model confidence: {Math.round((finding.confidence ?? 0) * 100)}%</p>
    </div><aside className="space-y-3">{evidence.length === 0 ? <div className="surface-raised p-4 text-sm text-muted">No stored evidence is attached to this finding.</div> : evidence.map((item, index) => { const href = report.repository && item.document?.path ? `https://github.com/${report.repository.owner}/${report.repository.name}/blob/${item.document.sha || report.repository.defaultBranch || "main"}/${item.document.path}#L${item.chunk?.startLine ?? 1}-L${item.chunk?.endLine ?? item.chunk?.startLine ?? 1}` : null; return <div key={index} className="code-surface border hairline p-4"><div className="flex justify-between gap-3 font-mono text-xs text-muted">{href ? <a href={href} target="_blank" rel="noreferrer" className="text-interactive hover:underline">{item.document?.path}</a> : <span>{item.document?.path || "Source unavailable"}</span>}<span>{item.relevanceScore?.toFixed(3) ?? "—"}</span></div><pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs leading-6">{item.snippet || "No excerpt stored."}</pre></div>; })}</aside></article>)}</div>
  </div></main></AppShell>;
}

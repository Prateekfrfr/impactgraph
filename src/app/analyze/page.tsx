"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";

type Repository = { id: string; owner: string; name: string };
type PullRequest = { number: string | null; title: string | null; content: string | null; metadata?: { state?: string; author?: string | null; changedFiles?: number | null; htmlUrl?: string } };

export default function AnalyzePage() {
  const router = useRouter();
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [pullRequests, setPullRequests] = useState<PullRequest[]>([]);
  const [repositoryId, setRepositoryId] = useState("");
  const [inputType, setInputType] = useState<"description" | "pr">("description");
  const [prState, setPrState] = useState<"open" | "merged">("open");
  const [prNumber, setPrNumber] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => { const preset = new URLSearchParams(window.location.search).get("repositoryId"); if (preset) setRepositoryId(preset); fetch("/api/repositories").then((res) => res.json()).then(setRepositories).catch(() => setError("Could not load repositories.")); }, []);
  const visiblePullRequests = useMemo(() => pullRequests.filter((pr) => (pr.metadata?.state ?? "merged") === prState), [pullRequests, prState]);
  const selectedPullRequest = pullRequests.find((pr) => pr.number === prNumber);

  useEffect(() => {
    if (!repositoryId) return;
    fetch(`/api/repositories/${repositoryId}/prs?q=${encodeURIComponent(search)}`).then((res) => res.json()).then(setPullRequests).catch(() => setError("Could not load pull requests."));
  }, [repositoryId, search]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    try {
      const response = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repositoryId, inputType, prNumber: inputType === "pr" ? Number(prNumber) : undefined, description: inputType === "description" ? description : undefined }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Analysis failed");
      router.push(`/analyses/${data.analysisId}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Analysis failed"); } finally { window.clearInterval(timer); setBusy(false); }
  }

  return <AppShell><main className="page-shell px-6 py-12"><div className="mx-auto max-w-4xl">
    <a href="/dashboard" className="font-mono text-xs uppercase tracking-[0.25em] text-interactive">ImpactGraph / Analyze</a>
    <div className="mt-8 border-b hairline pb-8"><p className="font-mono text-xs text-muted">Analyze a change</p><h1 className="editorial-title mt-3 text-5xl font-semibold tracking-tight">Predict the blast radius before merge.</h1><p className="mt-3 max-w-2xl text-muted">ImpactGraph retrieves repository context, asks for a structured review, then marks which claims can be traced back to stored source chunks.</p></div>
    <form onSubmit={submit} className="mt-8 space-y-6">
      <label className="block"><span className="font-mono text-xs uppercase tracking-widest text-muted">Repository</span><select required value={repositoryId} onChange={(e) => setRepositoryId(e.target.value)} className="surface mt-2 w-full px-4 py-3 outline-none focus:border-[var(--interactive)]"><option value="">Select an indexed repository</option>{repositories.map((repo) => <option key={repo.id} value={repo.id}>{repo.owner}/{repo.name}</option>)}</select></label>
      <div className="flex flex-wrap gap-2 border-b hairline"><button type="button" onClick={() => setInputType("description")} className={`border-b-2 px-3 py-2 text-sm ${inputType === "description" ? "border-[var(--interactive)] text-interactive" : "border-transparent text-muted"}`}>Describe a change</button><button type="button" onClick={() => { setInputType("pr"); setPrState("open"); }} className={`border-b-2 px-3 py-2 text-sm ${inputType === "pr" && prState === "open" ? "border-[var(--interactive)] text-interactive" : "border-transparent text-muted"}`}>Open PRs</button><button type="button" onClick={() => { setInputType("pr"); setPrState("merged"); }} className={`border-b-2 px-3 py-2 text-sm ${inputType === "pr" && prState === "merged" ? "border-[var(--interactive)] text-interactive" : "border-transparent text-muted"}`}>Merged PRs</button></div>
      {inputType === "description" ? <textarea required value={description} onChange={(e) => setDescription(e.target.value)} rows={8} placeholder="Describe the proposed change or paste a diff summary…" className="surface w-full p-4 font-mono text-sm outline-none focus:border-[var(--interactive)]" /> : <div className="space-y-3"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Filter ${prState} pull requests…`} className="surface w-full px-4 py-3 outline-none focus:border-[var(--interactive)]" /><select required value={prNumber} onChange={(e) => setPrNumber(e.target.value)} className="surface w-full px-4 py-3 outline-none focus:border-[var(--interactive)]"><option value="">Select a {prState} PR</option>{visiblePullRequests.map((pr) => <option key={`${pr.metadata?.state}-${pr.number}`} value={pr.number ?? ""}>#{pr.number} — {pr.title}</option>)}</select>{selectedPullRequest && <div className="surface-raised p-4 text-sm"><div className="flex flex-wrap justify-between gap-3"><strong>{selectedPullRequest.title}</strong><span className="font-mono text-xs text-muted">{selectedPullRequest.metadata?.author ? `@${selectedPullRequest.metadata.author}` : "Author unavailable"} · {selectedPullRequest.metadata?.changedFiles ?? "?"} changed files</span></div><p className="mt-3 whitespace-pre-wrap text-muted">{selectedPullRequest.content || "No PR description was stored."}</p></div>}</div>}
      {busy && <div className="surface-raised px-4 py-3 text-sm text-muted" role="status">Building the report · {elapsed}s elapsed. Retrieval, model generation, and grounding run on the server.</div>}
      {error && <div role="alert" className="surface-raised border-l-2 px-4 py-3 text-sm" style={{ borderColor: "var(--high)", color: "var(--high)" }}>{error}</div>}
      <button disabled={busy} className="bg-[var(--interactive)] px-5 py-3 font-medium text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-50">{busy ? "Building report…" : "Analyze change"}</button>
    </form>
  </div></main></AppShell>;
}

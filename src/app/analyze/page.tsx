"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Repository = { id: string; owner: string; name: string };
type PullRequest = { number: string | null; title: string | null; content: string | null; metadata?: { state?: string } };

export default function AnalyzePage() {
  const router = useRouter();
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [pullRequests, setPullRequests] = useState<PullRequest[]>([]);
  const [repositoryId, setRepositoryId] = useState("");
  const [inputType, setInputType] = useState<"description" | "pr">("description");
  const [prNumber, setPrNumber] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { const preset = new URLSearchParams(window.location.search).get("repositoryId"); if (preset) setRepositoryId(preset); fetch("/api/repositories").then((res) => res.json()).then(setRepositories).catch(() => setError("Could not load repositories.")); }, []);
  useEffect(() => {
    if (!repositoryId) return;
    fetch(`/api/repositories/${repositoryId}/prs?q=${encodeURIComponent(search)}`).then((res) => res.json()).then(setPullRequests).catch(() => setError("Could not load pull requests."));
  }, [repositoryId, search]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const steps = ["Retrieving semantic chunks", "Querying AST dependency graph", "Generating impact analysis", "Running grounding verification"];
    let index = 0; setStep(steps[index]);
    const timer = window.setInterval(() => { index = Math.min(index + 1, steps.length - 1); setStep(steps[index]); }, 1500);
    try {
      const response = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repositoryId, inputType, prNumber: inputType === "pr" ? Number(prNumber) : undefined, description: inputType === "description" ? description : undefined }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Analysis failed");
      router.push(`/analyses/${data.analysisId}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Analysis failed"); } finally { window.clearInterval(timer); setBusy(false); setStep(""); }
  }

  return <main className="min-h-screen bg-zinc-950 px-6 py-12 text-slate-100"><div className="mx-auto max-w-4xl">
    <a href="/" className="font-mono text-xs uppercase tracking-[0.25em] text-indigo-300">ImpactGraph / Analyze</a>
    <div className="mt-8 border-b border-slate-800 pb-8"><p className="font-mono text-xs uppercase tracking-[0.22em] text-slate-500">Phase 9 / impact report</p><h1 className="mt-3 text-4xl font-semibold tracking-tight">Predict the blast radius before merge.</h1><p className="mt-3 max-w-2xl text-slate-400">Grounded retrieval, dependency context, and evidence-backed findings in one pass.</p></div>
    <form onSubmit={submit} className="mt-8 space-y-6">
      <label className="block"><span className="font-mono text-xs uppercase tracking-widest text-slate-400">Repository</span><select required value={repositoryId} onChange={(e) => setRepositoryId(e.target.value)} className="mt-2 w-full border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 outline-none focus:border-indigo-400"><option value="">Select an indexed repository</option>{repositories.map((repo) => <option key={repo.id} value={repo.id}>{repo.owner}/{repo.name}</option>)}</select></label>
      <div className="flex gap-2 border-b border-slate-800"><button type="button" onClick={() => setInputType("description")} className={`border-b-2 px-3 py-2 font-mono text-xs uppercase tracking-widest ${inputType === "description" ? "border-indigo-400 text-indigo-300" : "border-transparent text-slate-500"}`}>Change description</button><button type="button" onClick={() => setInputType("pr")} className={`border-b-2 px-3 py-2 font-mono text-xs uppercase tracking-widest ${inputType === "pr" ? "border-indigo-400 text-indigo-300" : "border-transparent text-slate-500"}`}>Historical PR</button></div>
      {inputType === "description" ? <textarea required value={description} onChange={(e) => setDescription(e.target.value)} rows={8} placeholder="Describe the proposed change or paste a diff summary…" className="w-full border border-slate-700 bg-slate-900 p-4 font-mono text-sm text-slate-100 outline-none focus:border-indigo-400" /> : <div className="space-y-3"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter open and merged PRs…" className="w-full border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 outline-none" /><select required value={prNumber} onChange={(e) => setPrNumber(e.target.value)} className="w-full border border-slate-700 bg-slate-900 px-4 py-3 text-slate-100 outline-none"><option value="">Select an open or merged PR</option>{pullRequests.map((pr) => <option key={`${pr.metadata?.state}-${pr.number}`} value={pr.number ?? ""}>[{pr.metadata?.state ?? "merged"}] #{pr.number} — {pr.title}</option>)}</select></div>}
      {step && <div className="border border-indigo-500/30 bg-indigo-950/30 px-4 py-3 font-mono text-sm text-indigo-300">{step}…</div>}
      {error && <div className="border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-300">{error}</div>}
      <button disabled={busy} className="bg-indigo-500 px-5 py-3 font-medium text-white transition hover:bg-indigo-400 disabled:cursor-wait disabled:opacity-50">{busy ? "Building report…" : "Run impact analysis"}</button>
    </form>
  </div></main>;
}

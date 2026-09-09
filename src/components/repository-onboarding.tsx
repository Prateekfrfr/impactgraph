"use client";

import { useEffect, useState } from "react";

type Repository = {
  id: string;
  owner: string;
  name: string;
  indexingStatus: string;
  indexedFileCount: number;
  indexingCursor: string | null;
  embeddingStatus: string;
};

type JobState = { phase: string; progress: number; message?: string };

export function RepositoryOnboarding() {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [job, setJob] = useState<JobState | null>(null);
  const [error, setError] = useState("");

  async function loadRepositories() {
    const response = await fetch("/api/repositories");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load repositories");
    setRepositories(data);
  }

  useEffect(() => {
    loadRepositories().catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load repositories")).finally(() => setLoading(false));
  }, []);

  async function connectRepository() {
    setConnecting(true); setError("");
    try {
      const response = await fetch("/api/repositories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await response.json();
      if (!response.ok && response.status !== 409) throw new Error(data.error ?? "Could not connect repository");
      const repository = data.repository ?? data;
      setUrl("");
      await loadRepositories();
      await runPipeline(repository);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not connect repository"); } finally { setConnecting(false); }
  }

  async function runPipeline(repository: Repository) {
    setActiveId(repository.id); setError("");
    try {
      if (repository.indexingStatus !== "ready") {
        let done = false;
        while (!done) {
          setJob({ phase: "Indexing source, test, and documentation files", progress: 0 });
          const response = await fetch(`/api/repositories/${repository.id}/index`, { method: "POST" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Indexing failed");
          done = Boolean(data.done);
          setJob({ phase: done ? "Indexing complete" : "Indexing source files", progress: data.progress ?? 0 });
        }
      }

      setJob({ phase: "Generating embeddings for retrieved chunks", progress: 0 });
      const embeddingResponse = await fetch(`/api/repositories/${repository.id}/embed`, { method: "POST" });
      const embeddingData = await embeddingResponse.json();
      if (!embeddingResponse.ok && embeddingResponse.status !== 409) throw new Error(embeddingData.error ?? "Embedding failed");
      if (embeddingData.status === "quota_exhausted") throw new Error(embeddingData.message);
      setJob({ phase: "Repository ready for prediction", progress: 100 });
      await loadRepositories();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Repository pipeline failed"); } finally { setActiveId(null); }
  }

  return <section className="mt-16 border border-slate-800 bg-slate-900/50 p-6 md:p-8">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-mono text-xs uppercase tracking-widest text-indigo-300">Repository workspace</p><h2 className="mt-2 text-2xl font-semibold">Connect your own codebase.</h2><p className="mt-2 text-sm text-slate-400">Public GitHub repositories are indexed resumably. Existing files, chunks, and embeddings are preserved.</p></div><a href="/analyze" className="font-mono text-xs uppercase tracking-widest text-indigo-300 hover:text-indigo-200">Open predictor →</a></div>
    <div className="mt-6 flex flex-col gap-3 sm:flex-row"><input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/repository" className="min-w-0 flex-1 border border-slate-700 bg-zinc-950 px-4 py-3 font-mono text-sm text-slate-100 outline-none focus:border-indigo-400" /><button onClick={connectRepository} disabled={connecting || !url.trim()} className="bg-indigo-500 px-5 py-3 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">{connecting ? "Connecting…" : "Connect repository"}</button></div>
    {error && <div className="mt-4 border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-300">{error}</div>}
    {job && <div className="mt-4 border border-indigo-500/30 bg-indigo-950/20 p-4"><div className="flex justify-between font-mono text-xs text-indigo-300"><span>{job.phase}</span><span>{job.progress}%</span></div><div className="mt-3 h-1 bg-slate-800"><div className="h-1 bg-indigo-400 transition-all" style={{ width: `${job.progress}%` }} /></div></div>}
    <div className="mt-8 space-y-3">{loading ? <p className="text-sm text-slate-500">Loading connected repositories…</p> : repositories.length === 0 ? <p className="border border-dashed border-slate-700 p-5 text-sm text-slate-500">No repositories connected yet. Paste a public GitHub URL above to begin.</p> : repositories.map((repository) => <div key={repository.id} className="flex flex-wrap items-center justify-between gap-4 border border-slate-800 bg-zinc-950 p-4"><div><p className="font-mono text-sm text-slate-200">{repository.owner}/{repository.name}</p><p className="mt-1 text-xs text-slate-500">Index: {repository.indexingStatus} · Embeddings: {repository.embeddingStatus}</p></div><div className="flex items-center gap-3">{activeId === repository.id && <span className="font-mono text-xs text-indigo-300">Working…</span>}{activeId !== repository.id && <button onClick={() => runPipeline(repository)} className="border border-slate-700 px-3 py-2 font-mono text-xs text-slate-300 hover:border-indigo-400 hover:text-indigo-300">{repository.indexingStatus === "ready" ? "Finish embeddings" : "Resume indexing"}</button>}<a href={`/analyze?repositoryId=${repository.id}`} className="bg-emerald-600 px-3 py-2 font-mono text-xs text-white hover:bg-emerald-500">Predict impact</a></div></div>)}</div>
  </section>;
}

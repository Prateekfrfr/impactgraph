"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useState } from "react";
import Link from "next/link";

type Repository = {
  id: string;
  owner: string;
  name: string;
  indexingStatus: string;
  indexedFileCount: number;
  indexingCursor: string | null;
  embeddingStatus: string;
  chunkCount: number;
  embeddingPendingCount: number;
  lastIndexedAt: string | null;
};

type JobState = { phase: string; progress: number; message?: string };

function formatLastIndexed(dateStr: string | null): string {
  if (!dateStr) return "Not indexed";
  try {
    const d = new Date(dateStr);
    const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day}, ${time}`;
  } catch {
    return dateStr;
  }
}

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
    loadRepositories()
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load repositories"))
      .finally(() => setLoading(false));
  }, []);

  async function connectRepository(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!url.trim()) return;
    setConnecting(true);
    setError("");
    try {
      const response = await fetch("/api/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      if (!response.ok && response.status !== 409) {
        throw new Error(data.error ?? "Could not connect repository");
      }
      const repository = data.repository ?? data;
      setUrl("");
      await loadRepositories();
      await runPipeline(repository);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect repository");
    } finally {
      setConnecting(false);
    }
  }

  async function runPipeline(repository: Repository) {
    setActiveId(repository.id);
    setError("");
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
      if (!embeddingResponse.ok && embeddingResponse.status !== 409) {
        throw new Error(embeddingData.error ?? "Embedding failed");
      }
      if (embeddingData.status === "quota_exhausted") {
        throw new Error(embeddingData.message || "Embedding quota reached. Use Finish embeddings to resume.");
      }
      setJob({ phase: "Repository ready for prediction", progress: 100 });
      await loadRepositories();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Repository pipeline failed");
    } finally {
      setActiveId(null);
      setJob(null);
    }
  }

  return (
    <div>
      {/* Header */}
      <div>
        <h1 className="page-title">Connect a repository</h1>
        <p className="page-sub">
          Paste a public GitHub URL. Indexing resumes where it stopped, and files, chunks and embeddings already stored are kept.
        </p>
      </div>

      {/* URL Input & Primary Action */}
      <form onSubmit={connectRepository} className="mt-6 flex flex-col gap-3 sm:flex-row items-stretch">
        <input
          type="url"
          required
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://github.com/owner/repository"
          className="input-base flex-1 min-w-0 font-sans"
        />
        <button
          type="submit"
          disabled={connecting || !url.trim()}
          className="btn-primary"
        >
          {connecting ? "Connecting…" : "Connect repository"}
        </button>
      </form>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="mt-4 border border-[var(--risk)] bg-[#FDF3F2] p-4 text-[14px] text-[var(--risk)] rounded-[4px]"
        >
          <p className="font-semibold">{error}</p>
          {error.toLowerCase().includes("quota") || error.toLowerCase().includes("rate limit") ? (
            <p className="mt-1 text-[13px] text-[var(--ink)]">
              API quota exceeded. Indexing state is saved. Click Finish embeddings to resume when quota resets.
            </p>
          ) : null}
        </div>
      )}

      {/* Progress Notification */}
      {job && (
        <div className="surface-panel mt-4 p-4">
          <div className="flex justify-between text-[12px] text-[var(--muted)]">
            <span>{job.phase}</span>
            <span className="font-mono tabular-nums">{job.progress}%</span>
          </div>
          <div className="mt-2 h-1 bg-[var(--line)] rounded-[2px] overflow-hidden">
            <div
              className="h-full bg-[var(--action)] transition-all duration-200 ease-out"
              style={{ width: `${job.progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Repositories Section */}
      <div className="mt-10">
        <h2 className="text-[16px] font-bold text-[var(--ink)]">Your repositories</h2>

        <div className="mt-4 surface-panel overflow-x-auto">
          {loading ? (
            <div className="divide-y divide-[var(--line)] p-2">
              {[1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between p-4">
                  <div className="space-y-2">
                    <div className="h-4 w-36 bg-[var(--line)] rounded-[2px] opacity-40 animate-pulse" />
                    <div className="h-3 w-28 bg-[var(--line)] rounded-[2px] opacity-30 animate-pulse" />
                  </div>
                  <div className="w-48 space-y-1.5">
                    <div className="h-1 w-full bg-[var(--line)] rounded-[2px] opacity-40 animate-pulse" />
                    <div className="h-3 w-20 bg-[var(--line)] rounded-[2px] opacity-30 animate-pulse" />
                  </div>
                  <div className="h-4 w-28 bg-[var(--line)] rounded-[2px] opacity-30 animate-pulse" />
                  <div className="h-8 w-24 bg-[var(--line)] rounded-[4px] opacity-30 animate-pulse" />
                </div>
              ))}
            </div>
          ) : repositories.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-[var(--muted)]">
              No repositories connected yet. Paste a public GitHub URL above to begin.
            </div>
          ) : (
            <table className="w-full min-w-[700px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--canvas)] text-[12px] font-medium text-[var(--muted)]">
                  <th className="py-2.5 px-4 font-medium">Repository</th>
                  <th className="py-2.5 px-4 font-medium">Embeddings</th>
                  <th className="py-2.5 px-4 font-medium">Last indexed</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] bg-[var(--surface)]">
                {repositories.map((repo) => {
                  const working = activeId === repo.id;
                  const isComplete = repo.indexingStatus === "ready" && repo.embeddingPendingCount === 0;
                  const embeddedCount = Math.max(0, repo.chunkCount - repo.embeddingPendingCount);
                  const progressPct =
                    repo.chunkCount > 0 ? Math.min(100, Math.round((embeddedCount / repo.chunkCount) * 100)) : isComplete ? 100 : 0;

                  return (
                    <tr key={repo.id} className="hover:bg-[var(--canvas)] transition-colors duration-150">
                      <td className="py-3.5 px-4 align-middle">
                        <p className="font-mono text-[14px] font-bold text-[var(--ink)]" title={`${repo.owner}/${repo.name}`}>
                          {repo.owner}/{repo.name}
                        </p>
                        <p className="text-[12px] text-[var(--muted)] mt-0.5">
                          {repo.indexedFileCount} files, {repo.chunkCount} chunks
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <div className="w-48">
                          <div className="h-1 w-full bg-[var(--line)] rounded-[2px] overflow-hidden">
                            <div
                              className={`h-full rounded-[2px] transition-all duration-200 ${
                                isComplete ? "bg-[var(--ok)]" : "bg-[var(--action)]"
                              }`}
                              style={{ width: `${isComplete ? 100 : progressPct}%` }}
                            />
                          </div>
                          <p className="text-[12px] text-[var(--muted)] mt-1.5">
                            {isComplete ? "All embedded" : `${embeddedCount} of ${repo.chunkCount} embedded`}
                          </p>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-middle">
                        <span className="font-mono text-[13px] text-[var(--ink)] tabular-nums">
                          {formatLastIndexed(repo.lastIndexedAt)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-middle text-right">
                        {working ? (
                          <span className="text-[13px] text-[var(--muted)] font-medium">Processing…</span>
                        ) : isComplete ? (
                          <Link
                            href={`/analyze?repositoryId=${repo.id}`}
                            className="btn-secondary"
                          >
                            Analyze
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => runPipeline(repo)}
                            className="btn-primary"
                          >
                            {repo.indexingStatus !== "ready" ? "Finish embeddings" : "Finish embeddings"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

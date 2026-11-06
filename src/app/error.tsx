"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="page-shell min-h-screen p-10"><div className="surface mx-auto max-w-xl p-6"><p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--high)" }}>ImpactGraph / request failed</p><h1 className="mt-3 text-2xl font-semibold">The report could not be completed.</h1><p className="mt-3 text-muted">Retry the request. If this persists, check repository indexing, GitHub rate limits, or model quota.</p><button onClick={reset} className="mt-6 bg-[var(--interactive)] px-4 py-2 text-sm text-white">Try again</button></div></main>;
}

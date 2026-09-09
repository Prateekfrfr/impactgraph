"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="min-h-screen bg-zinc-950 p-10 text-slate-100"><div className="mx-auto max-w-xl border border-rose-500/40 bg-rose-950/20 p-6"><p className="font-mono text-xs uppercase tracking-widest text-rose-400">ImpactGraph / request failed</p><h1 className="mt-3 text-2xl font-semibold">The report could not be completed.</h1><p className="mt-3 text-slate-400">Retry the request. If this persists, check repository indexing, GitHub rate limits, or model quota.</p><button onClick={reset} className="mt-6 bg-rose-600 px-4 py-2 text-sm text-white">Try again</button></div></main>;
}

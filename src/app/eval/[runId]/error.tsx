"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <main className="min-h-screen bg-zinc-950 p-10 text-rose-300"><p>Evaluation report failed to load.</p><button onClick={reset} className="mt-4 border border-rose-500/50 px-4 py-2">Retry</button></main>; }

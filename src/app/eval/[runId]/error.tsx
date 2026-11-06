"use client";

import { AppShell } from "@/components/app-shell";
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) { return <AppShell><main className="page-shell min-h-screen p-10" style={{ color: "var(--high)" }}><p>Evaluation report failed to load.</p><button onClick={reset} className="mt-4 border hairline px-4 py-2">Retry</button></main></AppShell>; }

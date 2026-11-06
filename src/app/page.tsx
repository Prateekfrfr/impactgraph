import Link from "next/link";
import { redirect } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { getCurrentUser } from "@/lib/auth";

const steps = [
  {
    number: "01",
    title: "Index repository structure",
    description: "Connect a public GitHub repository. ImpactGraph stores supported source files and their import relationships.",
  },
  {
    number: "02",
    title: "Analyze a pull request",
    description: "Choose an open or merged pull request, or describe a proposed change against the indexed code.",
  },
  {
    number: "03",
    title: "Inspect grounded findings",
    description: "Review affected files, dependency paths, and code evidence linked to the retrieved source chunks.",
  },
];

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect("/dashboard");

  return (
    <main className="min-h-screen bg-[var(--g)] text-[var(--t)]">
      <header className="border-b border-[var(--l)] bg-[var(--p)]">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="text-[17px] font-extrabold tracking-tight text-[var(--t)] no-underline">
            ImpactGraph<span className="text-[var(--a)]">.</span>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <a href="/api/auth/google" className="btn-primary text-[13px] sm:px-4">
              Sign in with Google
            </a>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-5 pb-20 sm:px-8">
        {params.auth && params.auth !== "required" && (
          <div role="alert" className="mt-6 rounded-lg border border-[var(--danger)] bg-[var(--p)] p-4 text-[13px] text-[var(--danger)]">
            Google sign-in could not be completed. Check the OAuth callback and app origin configuration, then try again.
          </div>
        )}
        {params.auth === "required" && (
          <div role="status" className="mt-6 rounded-lg border border-[var(--l)] bg-[var(--p)] p-4 text-[13px] text-[var(--m)]">
            Sign in with Google to access your workspace.
          </div>
        )}
        <section className="grid min-h-[min(700px,calc(100vh-64px))] grid-cols-1 items-center gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
          <div className="max-w-[680px]">
            <p className="mb-5 font-mono text-[12px] uppercase tracking-[0.18em] text-[var(--a)]">
              Developer impact analysis
            </p>
            <h1 className="text-[clamp(2.5rem,3.2vw,3rem)] font-extrabold leading-[1.06] tracking-[-0.045em] text-[var(--t)]">
              Find what a PR could break, with the code to prove it.
            </h1>
            <p className="mt-7 max-w-[580px] text-[17px] leading-8 text-[var(--m)]">
              Understand the impact of code changes through dependency analysis, affected files, and grounded code references.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <a href="/api/auth/google" className="btn-primary px-5 py-3 text-[14px]">
                Start with Google sign-in
              </a>
              <span className="text-[13px] text-[var(--m)]">Public GitHub repositories</span>
            </div>
          </div>

          <div className="panel overflow-hidden p-5 sm:p-7">
            <div className="flex items-center justify-between border-b border-[var(--l)] pb-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--m)]">Analysis workflow</p>
                <h2 className="mt-1 text-[17px] font-bold text-[var(--t)]">From change to evidence</h2>
              </div>
              <span className="rounded-md border border-[var(--l)] bg-[var(--q)] px-2 py-1 font-mono text-[11px] text-[var(--m)]">3 steps</span>
            </div>
            <ol className="divide-y divide-[var(--l)]">
              {steps.map((step) => (
                <li key={step.number} className="grid grid-cols-[44px_1fr] gap-3 py-5 first:pt-6 last:pb-1">
                  <span className="font-mono text-[12px] text-[var(--a)]">{step.number}</span>
                  <div>
                    <h3 className="text-[14px] font-bold text-[var(--t)]">{step.title}</h3>
                    <p className="mt-1.5 text-[13px] leading-6 text-[var(--m)]">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--l)] bg-[var(--l)] md:grid-cols-3">
          <div className="bg-[var(--p)] p-5 sm:p-6">
            <p className="font-mono text-[11px] text-[var(--a)]">INPUT</p>
            <p className="mt-2 text-[14px] font-bold">Pull requests or change descriptions</p>
          </div>
          <div className="bg-[var(--p)] p-5 sm:p-6">
            <p className="font-mono text-[11px] text-[var(--a)]">CONTEXT</p>
            <p className="mt-2 text-[14px] font-bold">Indexed code and import relationships</p>
          </div>
          <div className="bg-[var(--p)] p-5 sm:p-6">
            <p className="font-mono text-[11px] text-[var(--a)]">OUTPUT</p>
            <p className="mt-2 text-[14px] font-bold">Persisted findings with source evidence</p>
          </div>
        </section>
      </div>
    </main>
  );
}

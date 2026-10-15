import { redirect } from "next/navigation";
import { RepositoryOnboarding } from "@/components/repository-onboarding";
import { getCurrentUser } from "@/lib/auth";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=required");
  return <main className="page-shell px-6 py-12"><div className="mx-auto max-w-6xl"><p className="font-mono text-xs text-interactive">ImpactGraph / workspace</p><div className="mt-10 border-b hairline pb-8"><p className="font-mono text-xs text-muted">Dashboard</p><h1 className="editorial-title mt-3 text-5xl font-semibold">Welcome back, {user.name.split(" ")[0]}.</h1><p className="mt-3 max-w-2xl text-muted">Connect a repository, let ImpactGraph build its code map, then generate a grounded impact report before you merge.</p></div><RepositoryOnboarding /></div></main>;
}

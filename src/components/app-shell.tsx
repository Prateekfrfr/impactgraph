"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type User = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
};

const navItems = [
  { href: "/dashboard", label: "Repositories" },
  { href: "/analyze", label: "Analyze" },
  { href: "/analyses", label: "Reports" },
  { href: "/eval", label: "Evaluation" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => undefined);
  }, []);

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/";
    } catch {
      window.location.href = "/";
    }
  }

  const initial = user?.name ? user.name.trim().charAt(0).toUpperCase() : "U";
  const displayName = user?.name ? user.name.split(" ")[0] : "Account";

  return (
    <div className="app-frame">
      <aside className="app-sidebar">
        <div className="app-sidebar-header flex items-center justify-between px-2">
          <Link
            href="/dashboard"
            className="text-[16px] font-bold tracking-tight text-[var(--ink)] no-underline"
          >
            ImpactGraph
          </Link>
          {user && (
            <div className="md:hidden flex items-center gap-2">
              <span className="text-[13px] text-[var(--ink)] font-medium">{displayName}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-[12px] text-[var(--muted)] hover:underline"
              >
                Log out
              </button>
            </div>
          )}
        </div>

        <nav className="mt-8 flex flex-col gap-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard" || pathname === "/"
                : item.href === "/analyses"
                ? pathname.startsWith("/analyses")
                : item.href === "/eval"
                ? pathname.startsWith("/eval")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                className="nav-link"
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="app-sidebar-footer mt-auto pt-6 border-t border-[var(--line)]">
          {user ? (
            <div className="flex items-center gap-3 px-2">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="w-8 h-8 rounded-full object-cover border border-[var(--line)]"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[var(--ink)] text-white text-[13px] font-medium flex items-center justify-center shrink-0">
                  {initial}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-[var(--ink)] truncate leading-tight">
                  {displayName}
                </p>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer bg-transparent border-none p-0 mt-0.5 block"
                >
                  Log out
                </button>
              </div>
            </div>
          ) : (
            <div className="px-2">
              <a
                href="/api/auth/google"
                className="text-[13px] font-medium text-[var(--action)] hover:underline"
              >
                Sign in with Google
              </a>
            </div>
          )}
        </div>
      </aside>

      <div className="app-main">
        {children}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

type User = { name: string; email: string; avatarUrl: string | null };

export function AuthControl() {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => { fetch("/api/auth/me").then((response) => response.json()).then((data) => setUser(data.user)).catch(() => undefined); }, []);
  if (!user) return <a href="/api/auth/google" className="theme-toggle">Sign in with Google</a>;
  return <div className="flex items-center gap-3"><a href="/dashboard" className="theme-toggle hidden sm:inline">Dashboard</a><span className="hidden text-sm text-muted md:inline">{user.name}</span><button onClick={() => fetch("/api/auth/logout", { method: "POST" }).then(() => window.location.reload())} className="theme-toggle">Log out</button></div>;
}

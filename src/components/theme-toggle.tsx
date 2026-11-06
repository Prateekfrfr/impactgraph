"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

function getClientTheme(): Theme {
  const saved = window.localStorage.getItem("impactgraph-theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeToTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    media.removeEventListener("change", onChange);
  };
}

export function ThemeToggle() {
  const systemTheme = useSyncExternalStore(subscribeToTheme, getClientTheme, () => "light");
  const [manualTheme, setManualTheme] = useState<Theme | null>(null);
  const theme = manualTheme ?? systemTheme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "dark");
    if (manualTheme) window.localStorage.setItem("impactgraph-theme", theme);
  }, [manualTheme, theme]);

  return <button type="button" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} aria-pressed={theme === "dark"} onClick={() => setManualTheme((current) => (current ?? theme) === "dark" ? "light" : "dark")} className="theme-toggle"><span aria-hidden="true">{theme === "dark" ? "☼" : "◐"}</span><span>{theme === "dark" ? "Light" : "Dark"}</span></button>;
}

import type { Metadata } from "next";
import "./globals.css";
import { AuthControl } from "@/components/auth-control";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "ImpactGraph",
  description: "Predict breakages before you merge.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <head><script dangerouslySetInnerHTML={{ __html: `(()=>{try{const s=localStorage.getItem('impactgraph-theme');const t=s==='light'||s==='dark'?s:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t;document.documentElement.classList.toggle('dark',t==='dark')}catch{}})()` }} /></head>
      <body className="min-h-full flex flex-col"><div className="shell-controls"><ThemeToggle /><AuthControl /></div>{children}</body>
    </html>
  );
}

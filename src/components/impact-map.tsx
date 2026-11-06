"use client";

import { useMemo, useState } from "react";

type Edge = { sourcePath: string; importedPath: string };
type FindingNode = { id: string; filePath: string | null; verified: boolean };

function scrollToFinding(path: string) {
  document.getElementById(`finding-${path}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function ImpactMap({ edges, findings, changedPaths = [] }: { edges: Edge[]; findings: FindingNode[]; changedPaths?: string[] }) {
  const [focusedPath, setFocusedPath] = useState<string | null>(null);
  const paths = useMemo(() => [...new Set([...changedPaths, ...findings.map((item) => item.filePath).filter((path): path is string => Boolean(path)), ...edges.flatMap((edge) => [edge.sourcePath, edge.importedPath])])], [changedPaths, edges, findings]);
  if (edges.length === 0) return <div className="surface-raised p-5"><div className="flex items-baseline justify-between gap-3"><p className="text-sm font-medium">Reviewed files</p><span className="font-mono text-[10px] text-muted">No stored edges</span></div><p className="mt-1 text-sm text-muted">No stored dependency edges connect the reviewed files, so the report shows the files available in the review instead of inferring a graph.</p><ol className="mt-4 space-y-2">{paths.slice(0, 10).map((path, index) => <li key={path} className="flex gap-3 font-mono text-xs"><span className="text-muted">{String(index + 1).padStart(2, "0")}</span><button className="text-interactive hover:underline" onClick={() => scrollToFinding(path)}>{path}</button></li>)}</ol></div>;

  const width = 760;
  const height = 360;
  const centerPath = changedPaths[0] ?? paths[0];
  const center = { x: width / 2, y: height / 2 };
  const positions = new Map(paths.map((path) => {
    if (path === centerPath) return [path, center] as const;
    const outer = paths.filter((item) => item !== centerPath);
    const slot = outer.indexOf(path);
    const angle = (slot / Math.max(1, outer.length)) * Math.PI * 2 - Math.PI / 2;
    return [path, { x: center.x + Math.cos(angle) * 245, y: center.y + Math.sin(angle) * 130 }] as const;
  }));
  const findingByPath = new Map(findings.filter((item) => item.filePath).map((item) => [item.filePath!, item]));
  const selectedEdges = focusedPath ? edges.filter((edge) => edge.sourcePath === focusedPath || edge.importedPath === focusedPath) : edges;
  return <div className="surface-raised overflow-x-auto p-3"><div className="flex flex-wrap items-baseline justify-between gap-3 px-2 pb-2"><p className="text-sm font-medium">Stored dependency impact map</p><div className="flex gap-3 text-[10px] text-muted"><span><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: "var(--interactive)" }} />Changed file</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: "var(--low)" }} />Verified</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: "var(--medium)" }} />Unverified</span></div></div><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Stored dependency impact map" className="min-w-[620px] w-full">{edges.map((edge) => { const source = positions.get(edge.sourcePath); const target = positions.get(edge.importedPath); if (!source || !target) return null; const active = !focusedPath || selectedEdges.includes(edge); return <line key={`${edge.sourcePath}-${edge.importedPath}`} x1={source.x} y1={source.y} x2={target.x} y2={target.y} stroke="var(--hairline)" strokeWidth={active ? 2 : 1} opacity={active ? 1 : .28} />; })}{paths.map((path) => { const position = positions.get(path); if (!position) return null; const finding = findingByPath.get(path); const changed = changedPaths.includes(path); const active = !focusedPath || focusedPath === path || edges.some((edge) => (edge.sourcePath === focusedPath || edge.importedPath === focusedPath) && (edge.sourcePath === path || edge.importedPath === path)); return <g key={path} tabIndex={0} role="button" aria-label={`Open finding for ${path}`} onMouseEnter={() => setFocusedPath(path)} onMouseLeave={() => setFocusedPath(null)} onFocus={() => setFocusedPath(path)} onBlur={() => setFocusedPath(null)} onClick={() => scrollToFinding(path)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); scrollToFinding(path); } }} opacity={active ? 1 : .35}><circle cx={position.x} cy={position.y} r={changed ? 27 : 21} fill={changed ? "var(--interactive)" : finding?.verified ? "var(--low)" : "var(--surface)"} stroke={changed ? "var(--interactive)" : finding?.verified ? "var(--low)" : "var(--medium)"} strokeWidth="3" /><text x={position.x} y={position.y + 4} textAnchor="middle" fill={changed ? "#fff" : "var(--foreground)"} fontSize="10">{path.split("/").pop()?.slice(0, 12)}</text><text x={position.x} y={position.y + (changed ? 45 : 38)} textAnchor="middle" fill="var(--muted)" fontSize="9">{path.length > 30 ? `${path.slice(0, 27)}…` : path}</text></g>; })}</svg></div>;
}

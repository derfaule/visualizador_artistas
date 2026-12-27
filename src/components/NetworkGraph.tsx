"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DATA, normalizeBandName } from "@/lib/data";
import { bandColor } from "@/lib/colors";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3";

export type SelectedNode = { type: "band" | "member"; id: string };

interface Props {
  highlight?: string;
  selected?: SelectedNode | null;
  onSelect?: (node: SelectedNode | null) => void;
}

interface NodeDatum {
  id: string;
  type: "band" | "member";
  name: string;
  bands: string[];
  x: number;
  y: number;
}

interface LinkDatum {
  source: NodeDatum;
  target: NodeDatum;
  bandId: string;
}

function wrapLabel(name: string): string[] {
  if (name.length <= 14) return [name];
  const words = name.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= 14) {
      cur = next;
    } else {
      if (cur) lines.push(cur);
      else lines.push(w.slice(0, 14));
      cur = cur ? w : "";
      if (lines.length >= 2) { cur = ""; break; }
    }
  }
  if (cur && lines.length < 2) lines.push(cur);
  return lines;
}

function buildGraphData() {
  const bands = [...new Set(DATA.map((d) => normalizeBandName(d.band).name))];

  const memberBandsMap = new Map<string, Set<string>>();
  DATA.forEach(({ band, member }) => {
    const { name } = normalizeBandName(band);
    if (!memberBandsMap.has(member)) memberBandsMap.set(member, new Set());
    memberBandsMap.get(member)!.add(name);
  });

  const nodes: NodeDatum[] = [
    ...bands.map((b) => ({
      id: `band::${b}`,
      type: "band" as const,
      name: b,
      bands: [b],
      x: 0,
      y: 0,
    })),
    ...[...memberBandsMap.entries()].map(([m, mBands]) => ({
      id: `member::${m}`,
      type: "member" as const,
      name: m,
      bands: [...mBands],
      x: 0,
      y: 0,
    })),
  ];

  const links: LinkDatum[] = [];
  memberBandsMap.forEach((mBands, member) => {
    const memberNode = nodes.find((n) => n.id === `member::${member}`);
    mBands.forEach((band) => {
      const bandNode = nodes.find((n) => n.id === `band::${band}`);
      if (memberNode && bandNode) {
        links.push({ source: memberNode, target: bandNode, bandId: band });
      }
    });
  });

  // Force layout, run to completion up front so the graph is still. Each band
  // pulls its members into a cluster; shared musicians sit between clusters.
  // Forces work on copies of the links, because d3 rewrites their endpoints.
  forceSimulation(nodes)
    .force("link", forceLink<NodeDatum, LinkDatum>(links.map((l) => ({ ...l }))).distance(55).strength(0.7))
    .force("charge", forceManyBody().strength(-160).distanceMax(260))
    .force("collide", forceCollide<NodeDatum>((n) => (n.type === "band" ? 52 : 11)))
    .force("x", forceX(0).strength(0.11))
    .force("y", forceY(0).strength(0.18))
    .stop()
    .tick(400);

  return { nodes, links };
}

export default function NetworkGraph({ highlight, selected, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const draggedRef = useRef(false);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [hovered, setHovered] = useState<string | null>(null);
  const { nodes, links } = useMemo(() => buildGraphData(), []);

  // Fit the graph on screen, then handle pan and zoom.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const { width, height } = svg.getBoundingClientRect();
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const [minX, maxX] = [Math.min(...xs) - 60, Math.max(...xs) + 60];
    const [minY, maxY] = [Math.min(...ys) - 60, Math.max(...ys) + 80];
    const fit = Math.min(1, width / (maxX - minX), height / (maxY - minY));
    setView({
      k: fit,
      x: width / 2 - ((minX + maxX) / 2) * fit,
      y: height / 2 - ((minY + maxY) / 2) * fit,
    });

    let last: { x: number; y: number } | null = null;
    let travelled = 0;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setView((v) => {
        const k = Math.max(0.04, Math.min(4, v.k * (e.deltaY > 0 ? 0.9 : 1.1)));
        return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
      });
    };
    const onDown = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      travelled = 0;
      draggedRef.current = false;
    };
    const onMove = (e: PointerEvent) => {
      if (!last) return;
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      travelled += Math.abs(dx) + Math.abs(dy);
      if (travelled > 4) draggedRef.current = true;
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    };
    const onUp = () => { last = null; };

    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [nodes]);

  // Nodes to keep lit for the current search or selection; null means all of them.
  const lit = useMemo(() => {
    const hl = highlight?.toLowerCase();
    if (hl) return new Set(nodes.filter((n) => n.name.toLowerCase().includes(hl)).map((n) => n.id));
    const id = selected ? `${selected.type}::${selected.id}` : hovered;
    if (!id) return null;
    const set = new Set([id]);
    links.forEach(({ source, target }) => {
      if (source.id === id) set.add(target.id);
      if (target.id === id) set.add(source.id);
    });
    return set;
  }, [highlight, selected, hovered, nodes, links]);

  const select = (node: NodeDatum) => {
    if (draggedRef.current) return;
    const same = selected?.type === node.type && selected.id === node.name;
    onSelect?.(same ? null : { type: node.type, id: node.name });
  };

  const nodeProps = (node: NodeDatum) => ({
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); select(node); },
    onPointerEnter: () => setHovered(node.id),
    onPointerLeave: () => setHovered(null),
    opacity: !lit || lit.has(node.id) ? 1 : 0.12,
    className: "cursor-pointer transition-opacity duration-300",
  });

  return (
    <div className="w-full h-full relative overflow-hidden">
      <svg
        ref={svgRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
        onClick={() => { if (!draggedRef.current) onSelect?.(null); }}
      >
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {links.map(({ source, target, bandId }) => {
            const mid = (source.x + target.x) / 2;
            const on = lit ? lit.has(source.id) && lit.has(target.id) : false;
            return (
              <path
                key={`${source.id}->${target.id}`}
                d={`M${source.x},${source.y} C${mid},${source.y} ${mid},${target.y} ${target.x},${target.y}`}
                fill="none"
                stroke={bandColor(bandId)}
                strokeWidth={on ? 2 : 1}
                opacity={!lit ? 0.3 : on ? 0.9 : 0.05}
                className="transition-opacity duration-300"
              />
            );
          })}

          {nodes.filter((n) => n.type === "member").map((node) => {
            const multi = node.bands.length > 1;
            return (
              <g key={node.id} {...nodeProps(node)}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={multi ? 7 : 5}
                  fill={multi ? "#fdf6e3" : bandColor(node.bands[0], 0.55)}
                  stroke={multi ? "#f0b45a" : bandColor(node.bands[0])}
                  strokeWidth={1.5}
                />
                <title>{node.name}</title>
                {lit?.has(node.id) && (
                  <text x={node.x} y={node.y - 11} textAnchor="middle" fontSize={11} fill="#f5efe4">
                    {node.name}
                  </text>
                )}
              </g>
            );
          })}

          {nodes.filter((n) => n.type === "band").map((node) => (
            <g key={node.id} {...nodeProps(node)}>
              <circle cx={node.x} cy={node.y} r={34} fill={bandColor(node.name, 0.18)} />
              <circle cx={node.x} cy={node.y} r={22} fill={bandColor(node.name)} />
              {wrapLabel(node.name).map((line, i) => (
                <text
                  key={i}
                  x={node.x}
                  y={node.y + 45 + i * 14}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill="#f5efe4"
                >
                  {line}
                </text>
              ))}
            </g>
          ))}
        </g>
      </svg>
      <div className="absolute bottom-4 left-4 flex gap-4 text-xs text-muted-foreground bg-card/70 backdrop-blur px-3 py-2 rounded-lg border z-10 pointer-events-none">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-full bg-amber-400 inline-block" /> Band
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-50 inline-block border border-amber-400" /> Multi-band
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400/50 inline-block border border-amber-400" /> Member
        </span>
      </div>
    </div>
  );
}

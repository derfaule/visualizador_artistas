"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DATA, normalizeBandName } from "@/lib/data";
import {
  CATEGORY_COLORS,
  categoryOfMember,
  litNodes,
  membersOf,
  type Category,
  type SelectedNode,
} from "@/lib/graph";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3";

export type { SelectedNode };

interface Props {
  highlight?: string;
  /** Lights up every node of one category when nothing else is selected. */
  category?: Category | null;
  /** Lights up the musicians with this role. */
  role?: string | null;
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

const categoryOf = (n: NodeDatum): Category =>
  n.type === "band" ? "band" : categoryOfMember(n.name);

/** Size carries importance: large bands first, then musicians who connect bands. */
const radiusOf = (n: NodeDatum) =>
  n.type === "band"
    ? 4 + Math.sqrt(membersOf.get(n.name)?.length ?? 1) * 2.2
    : n.bands.length > 1 ? 3 + n.bands.length * 0.7 : 2.8;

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
    .force("link", forceLink<NodeDatum, LinkDatum>(links.map((l) => ({ ...l }))).distance(34).strength(0.7))
    .force("charge", forceManyBody().strength(-110).distanceMax(320))
    .force("collide", forceCollide<NodeDatum>((n) => radiusOf(n) + 3))
    .force("x", forceX(0).strength(0.07))
    .force("y", forceY(0).strength(0.11))
    .stop()
    .tick(400);

  return { nodes, links };
}

export default function NetworkGraph({ highlight, category, role, selected, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const draggedRef = useRef(false);
  const zoomRef = useRef<(factor: number) => void>(() => {});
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
    const [minX, maxX] = [Math.min(...xs) - 40, Math.max(...xs) + 40];
    const [minY, maxY] = [Math.min(...ys) - 40, Math.max(...ys) + 40];
    const fit = Math.min(1.6, width / (maxX - minX), height / (maxY - minY));
    setView({
      k: fit,
      x: width / 2 - ((minX + maxX) / 2) * fit,
      y: height / 2 - ((minY + maxY) / 2) * fit,
    });

    const zoom = (factor: number, px: number, py: number) =>
      setView((v) => {
        const k = Math.max(0.2, Math.min(6, v.k * factor));
        return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
      });
    zoomRef.current = (factor) => zoom(factor, svg.clientWidth / 2, svg.clientHeight / 2);

    let last: { x: number; y: number } | null = null;
    let travelled = 0;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      zoom(e.deltaY > 0 ? 0.9 : 1.1, e.clientX - rect.left, e.clientY - rect.top);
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

  // Hovering previews a node's connections when nothing else is focused.
  const lit = useMemo(() => {
    const focused = litNodes({ search: highlight, selected, category, role });
    if (focused || !hovered) return focused;
    const [type, name] = hovered.split("::");
    return litNodes({ selected: { type: type as SelectedNode["type"], id: name } });
  }, [highlight, category, role, selected, hovered]);

  const select = (node: NodeDatum) => {
    if (draggedRef.current) return;
    const same = selected?.type === node.type && selected.id === node.name;
    onSelect?.(same ? null : { type: node.type, id: node.name });
  };

  const nodeProps = (node: NodeDatum) => ({
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); select(node); },
    onPointerEnter: () => setHovered(node.id),
    onPointerLeave: () => setHovered(null),
    opacity: !lit || lit.has(node.id) ? 1 : 0.14,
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
          <g className="graph-intro">
            {links.map(({ source, target }) => {
              const on = lit ? lit.has(source.id) && lit.has(target.id) : false;
              return (
                <line
                  key={`${source.id}->${target.id}`}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={on ? "#e5e5e5" : "#2c2c2c"}
                  strokeWidth={on ? 1 : 0.7}
                  opacity={lit && !on ? 0.2 : 1}
                />
              );
            })}

            {nodes.map((node) => {
              const isBand = node.type === "band";
              const r = radiusOf(node);
              const active = lit?.has(node.id);
              const chosen = selected?.type === node.type && selected.id === node.name;
              // At rest only the larger bands are named; zooming in names the rest.
              const showName = lit
                ? active && (isBand || lit.size < 30)
                : isBand && ((membersOf.get(node.name)?.length ?? 0) >= 9 || view.k > 1.6);
              return (
                <g key={node.id} {...nodeProps(node)}>
                  <circle cx={node.x} cy={node.y} r={r + 4} fill="transparent" />
                  {chosen && <circle cx={node.x} cy={node.y} r={r + 5} fill={CATEGORY_COLORS[categoryOf(node)]} opacity={0.3} />}
                  <circle cx={node.x} cy={node.y} r={r} fill={CATEGORY_COLORS[categoryOf(node)]} />
                  <title>{node.name}</title>
                  {showName && (
                    <text
                      x={node.x}
                      y={node.y - r - 4}
                      textAnchor="middle"
                      fontSize={(chosen ? 13 : isBand ? 10 : 8) / Math.max(1, view.k * 0.7)}
                      fontWeight={isBand ? 600 : 400}
                      fill={active ? "#ffffff" : "#d4d4d4"}
                      stroke="#0a0a0a"
                      strokeWidth={2.5}
                      paintOrder="stroke"
                    >
                      {node.name}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>
      <div className="absolute bottom-6 right-6 flex gap-1">
        {([["−", 0.75, "Zoom out"], ["+", 1.33, "Zoom in"]] as const).map(([label, factor, name]) => (
          <button
            key={name}
            aria-label={name}
            onClick={() => zoomRef.current(factor)}
            className="h-8 w-8 rounded-full bg-white text-lg leading-none text-black hover:bg-neutral-300"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

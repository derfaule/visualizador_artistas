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

const PER_RING = 14;

/** Where the focused node's connections go: rings around the place it already has. */
function focusLayout(nodes: NodeDatum[], selected: SelectedNode | null | undefined) {
  const center = selected && nodes.find((n) => n.type === selected.type && n.name === selected.id);
  if (!center) return null;
  const near = nodes.filter((n) =>
    center.type === "band" ? n.type === "member" && n.bands.includes(center.name) : n.type === "band" && center.bands.includes(n.name)
  );
  const places = new Map([[center.id, { x: center.x, y: center.y }]]);
  near.forEach((node, i) => {
    const ring = Math.floor(i / PER_RING);
    const inRing = Math.min(PER_RING, near.length - ring * PER_RING);
    const angle = ((i % PER_RING) / inRing) * Math.PI * 2 - Math.PI / 2 + ring * 0.22;
    const radius = 90 + ring * 55;
    places.set(node.id, {
      x: center.x + Math.cos(angle) * radius * 1.35,
      y: center.y + Math.sin(angle) * radius,
    });
  });
  const radius = 90 + Math.floor(Math.max(0, near.length - 1) / PER_RING) * 55;
  return { center, places, halfWidth: radius * 1.35 + 70, halfHeight: radius + 35 };
}

export default function NetworkGraph({ highlight, category, role, selected, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const draggedRef = useRef(false);
  const zoomRef = useRef<(factor: number) => void>(() => {});
  // `smooth` animates the camera into and out of focus, but not while panning or zooming.
  const [view, setView] = useState({ x: 0, y: 0, k: 1, smooth: false });
  const homeView = useRef<{ x: number; y: number; k: number } | null>(null);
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
      smooth: false,
      k: fit,
      x: width / 2 - ((minX + maxX) / 2) * fit,
      y: height / 2 - ((minY + maxY) / 2) * fit,
    });

    const zoom = (factor: number, px: number, py: number) =>
      setView((v) => {
        const k = Math.max(0.2, Math.min(6, v.k * factor));
        return { smooth: false, k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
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
      setView((v) => ({ ...v, smooth: false, x: v.x + dx, y: v.y + dy }));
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

  const focus = useMemo(() => focusLayout(nodes, selected), [nodes, selected]);

  // Move the camera to the focused node, clear of the side columns, and back again.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const frame = requestAnimationFrame(() => {
      if (!focus) {
        const home = homeView.current;
        homeView.current = null;
        if (home) setView({ ...home, smooth: true });
        return;
      }
      const { width, height } = svg.getBoundingClientRect();
      const wide = width > 900;
      const left = wide ? 250 : 0;
      const free = width - left - (wide ? 470 : 0);
      const k = Math.min(2.4, free / (focus.halfWidth * 2), (height - 130) / (focus.halfHeight * 2));
      setView((v) => {
        homeView.current ??= { x: v.x, y: v.y, k: v.k };
        return { smooth: true, k, x: left + free / 2 - focus.center.x * k, y: height / 2 - focus.center.y * k };
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);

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
    opacity: !lit || lit.has(node.id) ? 1 : focus ? 0.07 : 0.14,
    className: "cursor-pointer transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
  });

  return (
    <div className="w-full h-full relative overflow-hidden">
      <svg
        ref={svgRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
        onClick={() => { if (!draggedRef.current) onSelect?.(null); }}
      >
        <g
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
          className={view.smooth ? "transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none" : ""}
        >
          <g className="graph-intro">
            {links.map(({ source, target }) => {
              const on = !focus && lit ? lit.has(source.id) && lit.has(target.id) : false;
              return (
                <line
                  key={`${source.id}->${target.id}`}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={on ? "#e5e5e5" : "#2c2c2c"}
                  strokeWidth={on ? 1 : 0.7}
                  opacity={focus ? 0.08 : lit && !on ? 0.2 : 1}
                />
              );
            })}

            {focus && (
              <g key={focus.center.id} className="focus-links">
                {[...focus.places].slice(1).map(([id, { x, y }]) => (
                  <line key={id} x1={focus.center.x} y1={focus.center.y} x2={x} y2={y} stroke="#737373" strokeWidth={0.8} />
                ))}
              </g>
            )}

            {nodes.map((node) => {
              const isBand = node.type === "band";
              const place = focus?.places.get(node.id);
              const chosen = node === focus?.center;
              const r = chosen ? 16 : place ? Math.max(5, radiusOf(node)) : radiusOf(node);
              const active = lit?.has(node.id);
              // In focus, name what is in the ring. At rest, only the larger bands.
              const showName = focus
                ? !!place
                : lit
                  ? active && (isBand || lit.size < 30)
                  : isBand && ((membersOf.get(node.name)?.length ?? 0) >= 9 || view.k > 1.6);
              // Text keeps the same size on screen while focused.
              const fontSize = focus
                ? (chosen ? 18 : 12) / view.k
                : (isBand ? 10 : 8) / Math.max(1, view.k * 0.7);
              return (
                <g
                  key={node.id}
                  {...nodeProps(node)}
                  style={{ transform: `translate(${place?.x ?? node.x}px, ${place?.y ?? node.y}px)` }}
                >
                  <circle r={r + 4} fill="transparent" />
                  <circle r={r} fill={CATEGORY_COLORS[categoryOf(node)]} />
                  <title>{node.name}</title>
                  {showName && (
                    <text
                      y={chosen ? r + fontSize + 2 : place ? r + fontSize : -r - 4}
                      textAnchor="middle"
                      fontSize={fontSize}
                      fontWeight={chosen || (isBand && !focus) ? 600 : 400}
                      fill={active ? "#ffffff" : "#d4d4d4"}
                      stroke="#0a0a0a"
                      strokeWidth={fontSize / 4}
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

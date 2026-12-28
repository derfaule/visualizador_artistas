"use client";

import { useMemo, useState } from "react";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3";
import DetailPanel from "@/components/DetailPanel";
import {
  BANDS, CATEGORY_COLORS, MEMBERS, bandsOf, categoryOfMember, membersOf, nodeId,
  type SelectedNode,
} from "@/lib/graph";

type Node = SimulationNodeDatum & SelectedNode & { key: string };

const colorOf = (n: SelectedNode) => CATEGORY_COLORS[n.type === "band" ? "band" : categoryOfMember(n.id)];

const neighbours = (n: SelectedNode): string[] =>
  n.type === "band"
    ? (membersOf.get(n.id) ?? []).map((m) => nodeId("member", m))
    : (bandsOf.get(n.id) ?? []).map((b) => nodeId("band", b));

/** Overview positions, scaled to fit a box of 1100 by 700 around the origin. */
function layout(): Node[] {
  const nodes: Node[] = [
    ...BANDS.map((id) => ({ type: "band" as const, id, key: nodeId("band", id) })),
    ...MEMBERS.map((id) => ({ type: "member" as const, id, key: nodeId("member", id) })),
  ];
  const links = BANDS.flatMap((b) =>
    (membersOf.get(b) ?? []).map((m) => ({ source: nodeId("band", b), target: nodeId("member", m) }))
  );
  forceSimulation(nodes)
    .force("link", forceLink<Node, { source: string; target: string }>(links).id((n) => n.key).distance(34))
    .force("charge", forceManyBody().strength(-110).distanceMax(320))
    .force("collide", forceCollide(8))
    .force("x", forceX(0).strength(0.07))
    .force("y", forceY(0).strength(0.11))
    .stop()
    .tick(400);
  const k = Math.min(
    550 / Math.max(...nodes.map((n) => Math.abs(n.x!))),
    350 / Math.max(...nodes.map((n) => Math.abs(n.y!)))
  );
  nodes.forEach((n) => { n.x! *= k; n.y! *= k; });
  return nodes;
}

export default function Spotlight() {
  const nodes = useMemo(() => layout(), []);
  const [selected, setSelected] = useState<SelectedNode | null>(null);
  const [query, setQuery] = useState("");

  const focusKey = selected && nodeId(selected.type, selected.id);
  const ring = selected ? neighbours(selected) : [];
  const perRing = 14;

  /** Where a node sits now: the centre, a ring around it, or its overview place. */
  const place = (n: Node) => {
    if (n.key === focusKey) return { x: 0, y: 0 };
    const i = ring.indexOf(n.key);
    if (i < 0) return { x: n.x!, y: n.y! };
    const outer = Math.floor(i / perRing);
    const inThisRing = Math.min(perRing, ring.length - outer * perRing);
    const angle = (i % perRing) / inThisRing * Math.PI * 2 - Math.PI / 2 + outer * 0.22;
    const radius = 190 + outer * 110;
    return { x: Math.cos(angle) * radius * 1.35, y: Math.sin(angle) * radius };
  };

  const search = (value: string) => {
    setQuery(value);
    const hit = nodes.find((n) => n.id === value);
    if (hit) { setSelected({ type: hit.type, id: hit.id }); setQuery(""); }
  };

  return (
    <main className="relative h-screen overflow-hidden bg-background">
      <div className="absolute left-4 top-4 z-20 flex w-64 flex-col items-start gap-2">
        <h1 className="text-lg font-medium">Visualizador de Artistas</h1>
        <input
          list="spotlight-names"
          value={query}
          onChange={(e) => search(e.target.value)}
          aria-label="Find a band or musician"
          placeholder="Find a band or musician…"
          className="h-9 w-full rounded-md border bg-card px-3 text-sm"
        />
        <datalist id="spotlight-names">
          {nodes.map((n) => <option key={n.key} value={n.id} />)}
        </datalist>
        {selected && (
          <button onClick={() => setSelected(null)} className="rounded-full bg-white px-3 py-1 text-sm text-black">
            ← Whole map
          </button>
        )}
      </div>

      <svg
        viewBox="-600 -400 1200 800"
        className={`h-full transition-[width] duration-200 ${selected ? "w-[calc(100%-30rem)]" : "w-full"}`}
        onClick={() => setSelected(null)}
      >
        {selected &&
          ring.map((key) => {
            const node = nodes.find((n) => n.key === key)!;
            const { x, y } = place(node);
            return <line key={key} x1={0} y1={0} x2={x} y2={y} stroke="#525252" />;
          })}
        {nodes.map((n) => {
          const { x, y } = place(n);
          const centre = n.key === focusKey;
          const near = ring.includes(n.key);
          const faded = selected && !centre && !near;
          const r = centre ? 34 : near ? 10 : n.type === "band" ? 8 : 3.5;
          const named = centre || near || (!selected && n.type === "band" && (membersOf.get(n.id)?.length ?? 0) >= 11);
          return (
            <g
              key={n.key}
              style={{ transform: `translate(${x}px, ${y}px)`, opacity: faded ? 0.06 : 1 }}
              className="cursor-pointer transition-[transform,opacity] duration-[280ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              onClick={(e) => { e.stopPropagation(); setSelected({ type: n.type, id: n.id }); }}
            >
              <circle r={r + 5} fill="transparent" />
              <circle r={r} fill={colorOf(n)} />
              <title>{n.id}</title>
              {named && (
                <text
                  y={r + (centre ? 28 : 16)}
                  textAnchor="middle"
                  fontSize={centre ? 24 : 13}
                  fontWeight={centre ? 600 : 400}
                  fill="#fafafa"
                  stroke="#0a0a0a"
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  {n.id}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {selected && <DetailPanel selected={selected} onClose={() => setSelected(null)} onSelect={setSelected} />}
    </main>
  );
}

"use client";

import { useState, lazy, Suspense } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, Waypoints } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DATA, normalizeBandName } from "@/lib/data";
import {
  BANDS,
  CATEGORY_COLORS,
  MEMBERS,
  ROLES,
  categoryOfMember,
  litNodes,
  splitRoles,
  type Category,
  type SelectedNode,
} from "@/lib/graph";
import CablesBackground from "@/components/CablesBackground";
import { bandColor, bandHue } from "@/lib/colors";

import NetworkGraph from "@/components/NetworkGraph";
const DetailPanel = lazy(() => import("@/components/DetailPanel"));

type View = "graph" | "cards";

export default function Home() {
  const [search, setSearch] = useState("");
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [view, setView] = useState<View>("graph");
  const [graphSelected, setGraphSelected] = useState<SelectedNode | null>(null);
  const [openFilter, setOpenFilter] = useState<"name" | "role" | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [category, setCategory] = useState<Category | null>(null);

  const bands = BANDS;

  const filtered = DATA.filter((d) => {
    const canonicalBand = normalizeBandName(d.band).name;
    const matchesBand = selectedBand ? canonicalBand === selectedBand : true;
    const matchesSearch =
      search === "" ||
      d.member.toLowerCase().includes(search.toLowerCase()) ||
      d.role.toLowerCase().includes(search.toLowerCase()) ||
      canonicalBand.toLowerCase().includes(search.toLowerCase());
    const matchesRole = role ? splitRoles(d.role).includes(role) : true;
    return matchesBand && matchesSearch && matchesRole;
  });

  const groupedByBand = bands
    .filter((b) => !selectedBand || b === selectedBand)
    .map((band) => {
      const bandRows = filtered.filter((d) => normalizeBandName(d.band).name === band);
      const memberMap = new Map<string, { role: string; note: string | null }>();
      bandRows.forEach(({ member, role, band: rawBand }) => {
        const { note } = normalizeBandName(rawBand);
        if (!memberMap.has(member)) {
          memberMap.set(member, { role, note });
        } else {
          const e = memberMap.get(member)!;
          if (!e.role.includes(role)) e.role += ` / ${role}`;
          if (note && !e.note?.includes(note)) e.note = e.note ? `${e.note} · ${note}` : note;
        }
      });
      return { band, memberMap, context: bandRows[0]?.context };
    })
    .filter((g) => g.memberMap.size > 0);

  const handleBandFilter = (band: string | null) => {
    setSelectedBand(band === selectedBand ? null : band);
    setGraphSelected(band && band !== selectedBand ? { type: "band", id: band } : null);
  };

  const multiCount = MEMBERS.filter((m) => categoryOfMember(m) === "multi").length;

  const chips: { id: Category; label: string; total: number; filter?: "name" | "role"; filterLabel?: string }[] = [
    { id: "band", label: "Bands", total: BANDS.length, filter: "name", filterLabel: "Name" },
    { id: "member", label: "Musicians", total: MEMBERS.length - multiCount, filter: "role", filterLabel: "Instrument / role" },
    { id: "multi", label: "In several bands", total: multiCount },
  ];

  const lit = litNodes({ search, selected: graphSelected, category, role });
  const litCount = (id: Category) =>
    [...(lit ?? [])].filter((node) => {
      const [type, name] = node.split("::");
      return (type === "band" ? "band" : categoryOfMember(name)) === id;
    }).length;

  const clearFocus = () => {
    setCategory(null);
    setRole(null);
    setSelectedBand(null);
    setGraphSelected(null);
  };

  const toggleCategory = (id: Category) => {
    const next = category === id ? null : id;
    clearFocus();
    setCategory(next);
    setOpenFilter(null);
  };

  const options =
    openFilter === "name"
      ? bands.map((b) => ({ value: b, count: null, active: selectedBand === b, pick: () => { setRole(null); handleBandFilter(b); } }))
      : openFilter === "role"
        ? ROLES.map(([r, who]) => ({
            value: r,
            count: who.size,
            active: role === r,
            pick: () => { const next = role === r ? null : r; clearFocus(); setRole(next); },
          }))
        : [];

  return (
    <main className="h-screen relative overflow-hidden bg-background">
      <CablesBackground
        hue={selectedBand ? bandHue(selectedBand) / 360 : 0.6}
        energy={selectedBand || graphSelected ? 1 : 0}
      />

      {/* ── Title, categories and search ────────────────────────────────── */}
      <div className="absolute left-3 top-3 z-20 flex max-h-[calc(100%-1.5rem)] w-60 flex-col items-start gap-1">
        <h1 className="whitespace-nowrap rounded-sm bg-white px-1.5 py-0.5 text-base font-medium text-black">
          Visualizador de Artistas
        </h1>
        {chips.map(({ id, label, total, filter, filterLabel }) => {
          const count = litCount(id);
          const dimmed = lit !== null && count === 0;
          const open = filter && (category === id || openFilter === filter);
          return (
            <div key={id} className="ml-4 flex flex-col items-start gap-1">
              <button
                aria-pressed={category === id}
                onClick={() => toggleCategory(id)}
                className="flex items-center gap-2"
              >
                <span
                  className={`rounded-sm px-1.5 py-0.5 text-base text-black transition-opacity ${dimmed ? "opacity-30" : ""}`}
                  style={{ background: CATEGORY_COLORS[id] }}
                >
                  {label}
                </span>
                <span className="text-sm text-muted-foreground">
                  [ {lit ? `${count} / ${total}` : total} ]
                </span>
              </button>
              {open && (
                <button
                  aria-expanded={openFilter === filter}
                  onClick={() => setOpenFilter(openFilter === filter ? null : filter)}
                  className={`ml-4 rounded-sm px-1.5 py-0.5 ${openFilter === filter ? "bg-white text-black" : "bg-neutral-600 text-white"}`}
                >
                  {filterLabel}
                </button>
              )}
            </div>
          );
        })}
        <Input
          placeholder="Search…"
          aria-label="Search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setGraphSelected(null); }}
          className="ml-4 mt-2 h-8 w-48 shrink-0 bg-card text-sm"
        />
        {options.length > 0 && (
          <ul className="ml-8 min-h-0 space-y-1 overflow-y-auto pr-2">
            {options.map(({ value, count, active, pick }) => (
              <li key={value}>
                <button
                  onClick={pick}
                  aria-pressed={active}
                  title={value}
                  className={`max-w-48 truncate rounded-sm px-1.5 py-0.5 text-left text-sm ${active ? "bg-white text-black" : "bg-neutral-800 text-neutral-200 hover:bg-neutral-600"}`}
                >
                  {value}
                  {count !== null && <span className="ml-2 opacity-60">{count}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ── View switch ─────────────────────────────────────────────────── */}
      <div className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 rounded-full bg-neutral-600/80 text-sm">
        {([["graph", "Graph", Waypoints], ["cards", "Cards", Eye]] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${view === id ? "bg-white text-black" : "text-white"}`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* ── Main content ──────────────────────────────────────────────────── */}
          <AnimatePresence mode="wait">
            {view === "graph" ? (
              <motion.div
                key="graph"
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <NetworkGraph
                  highlight={search || undefined}
                  category={category}
                  role={role}
                  selected={graphSelected}
                  onSelect={(node) => {
                    setGraphSelected(node);
                    if (node?.type === "band") setSelectedBand(node.id);
                    else if (!node) setSelectedBand(null);
                  }}
                />

                <AnimatePresence>
                  {graphSelected && (
                    <Suspense fallback={null}>
                      <DetailPanel
                        selected={graphSelected}
                        onClose={() => { setGraphSelected(null); setSelectedBand(null); }}
                        onSelect={(node) => {
                          setGraphSelected(node);
                          if (node.type === "band") setSelectedBand(node.id);
                        }}
                      />
                    </Suspense>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div
                key="cards"
                className="absolute inset-0 overflow-y-auto p-6 pt-16 pl-64"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto">
                  {groupedByBand.map(({ band, memberMap, context }) => (
                    <Card
                      key={band}
                      className="cursor-pointer bg-card/70 backdrop-blur border-t-2 transition-transform hover:-translate-y-1 hover:shadow-xl"
                      style={{ borderTopColor: bandColor(band) }}
                      onClick={() => handleBandFilter(band)}
                    >
                      <CardHeader className="pb-3">
                        <CardTitle className="text-lg">{band}</CardTitle>
                        <CardDescription className="text-xs">{context}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-1.5">
                        {[...memberMap.entries()].map(([member, { role, note }]) => (
                          <div key={member} className="flex items-start justify-between gap-2">
                            <div className="flex flex-col min-w-0">
                              <span className="text-sm font-medium leading-snug truncate">{member}</span>
                              {note && <span className="text-xs text-muted-foreground italic">{note}</span>}
                            </div>
                            <Badge
                              className="text-xs shrink-0"
                              style={{ color: bandColor(band), borderColor: bandColor(band, 0.35), background: bandColor(band, 0.12) }}
                              variant="outline"
                            >
                              {role}
                            </Badge>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                  {groupedByBand.length === 0 && (
                    <p className="col-span-full text-center text-muted-foreground py-12">
                      No results found.
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
    </main>
  );
}

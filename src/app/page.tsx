"use client";

import { useState, lazy, Suspense } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DATA, normalizeBandName } from "@/lib/data";
import type { SelectedNode } from "@/components/NetworkGraph";
import CablesBackground from "@/components/CablesBackground";
import { bandColor, bandHue } from "@/lib/colors";

const NetworkGraph = lazy(() => import("@/components/NetworkGraph"));
const DetailPanel = lazy(() => import("@/components/DetailPanel"));

type View = "graph" | "cards";

export default function Home() {
  const [search, setSearch] = useState("");
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [view, setView] = useState<View>("graph");
  const [graphSelected, setGraphSelected] = useState<SelectedNode | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const bands = [...new Set(DATA.map((d) => normalizeBandName(d.band).name))];

  const filtered = DATA.filter((d) => {
    const canonicalBand = normalizeBandName(d.band).name;
    const matchesBand = selectedBand ? canonicalBand === selectedBand : true;
    const matchesSearch =
      search === "" ||
      d.member.toLowerCase().includes(search.toLowerCase()) ||
      d.role.toLowerCase().includes(search.toLowerCase()) ||
      canonicalBand.toLowerCase().includes(search.toLowerCase());
    return matchesBand && matchesSearch;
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

  return (
    <main className="h-screen bg-background flex flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b px-6 py-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between shrink-0">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-primary">Visualizador de Artistas</h1>
          <p className="text-muted-foreground text-sm">Colombian music bands · members · instruments</p>
        </div>
        <div className="flex gap-2">
          <Button variant={view === "graph" ? "default" : "outline"} size="sm" onClick={() => setView("graph")}>
            Network Graph
          </Button>
          <Button variant={view === "cards" ? "default" : "outline"} size="sm" onClick={() => setView("cards")}>
            Cards
          </Button>
        </div>
      </div>

      {/* Body row */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* ── Left sidebar ─────────────────────────────────────────────────── */}
        <aside className="w-52 shrink-0 border-r flex flex-col bg-card/50">
          {/* Search – always visible */}
          <div className="p-3 border-b">
            <Input
              placeholder="Search…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setGraphSelected(null); }}
              className="h-8 text-sm"
            />
          </div>

          {/* Bands toggle */}
          <button
            className="flex items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground hover:bg-accent transition-colors border-b"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            Bands
            <ChevronDown
              className="w-3.5 h-3.5 transition-transform duration-200"
              style={{ transform: filtersOpen ? "rotate(180deg)" : "rotate(0deg)" }}
            />
          </button>

          {/* Band list – collapsed by default */}
          {filtersOpen && (
            <div className="overflow-y-auto flex-1 py-1">
              <button
                className={`w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors ${selectedBand === null ? "font-semibold text-primary" : "text-foreground"}`}
                onClick={() => { setSelectedBand(null); setGraphSelected(null); }}
              >
                All bands
              </button>
              {bands.map((band) => (
                <button
                  key={band}
                  className={`w-full text-left px-3 py-1.5 text-sm hover:bg-accent transition-colors truncate ${selectedBand === band ? "font-semibold text-primary bg-accent/50" : "text-foreground"}`}
                  onClick={() => handleBandFilter(band)}
                  title={band}
                >
                  {band}
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* ── Main content ──────────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0 overflow-hidden relative">
          <CablesBackground
            hue={selectedBand ? bandHue(selectedBand) / 360 : 0.1}
            energy={selectedBand || graphSelected ? 1 : 0}
          />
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
                <Suspense fallback={
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    Loading graph…
                  </div>
                }>
                  <NetworkGraph
                    highlight={search || undefined}
                    selected={graphSelected}
                    onSelect={(node) => {
                      setGraphSelected(node);
                      if (node?.type === "band") setSelectedBand(node.id);
                      else if (!node) setSelectedBand(null);
                    }}
                  />
                </Suspense>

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
                className="absolute inset-0 overflow-y-auto p-6"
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
                        <CardTitle className="font-display text-lg">{band}</CardTitle>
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
        </div>
      </div>
    </main>
  );
}

"use client";

import { useState } from "react";
import DetailPanel from "@/components/DetailPanel";
import { DATA, normalizeBandName } from "@/lib/data";
import { BANDS, bandsOf, membersOf, type SelectedNode } from "@/lib/graph";

/** The earliest year mentioned in a band's notes, or null. Not necessarily its founding year. */
function yearOf(band: string): number | null {
  const text = DATA.filter((d) => normalizeBandName(d.band).name === band).map((d) => d.context).join(" ");
  const years = (text.match(/19\d\d/g) ?? []).map(Number);
  const decade = text.match(/(?:Década del|Música del) (\d\d)/);
  if (decade) years.push(1900 + Number(decade[1]));
  return years.length ? Math.min(...years) : null;
}

const YEARS = new Map(BANDS.map((b) => [b, yearOf(b)]));
const DECADES = [...new Set([...YEARS.values()].filter((y): y is number => y !== null).map((y) => Math.floor(y / 10) * 10))].sort();
const COLUMNS: (number | null)[] = [...DECADES, null];

const sharedWith = (a: string, b: string) =>
  (membersOf.get(a) ?? []).filter((m) => bandsOf.get(m)?.includes(b)).length;

export default function Eras() {
  const [selected, setSelected] = useState<SelectedNode | null>(null);

  const related = (band: string) => {
    if (!selected) return 0;
    if (selected.type === "member") return bandsOf.get(selected.id)?.includes(band) ? 1 : 0;
    return sharedWith(selected.id, band);
  };

  return (
    <main className="relative h-screen overflow-hidden bg-background">
      <header className="flex items-baseline gap-4 px-6 pt-5">
        <h1 className="text-lg font-medium">Visualizador de Artistas</h1>
        <p className="text-sm text-muted-foreground">
          Bands by the earliest year in their notes. Pick one to see who shares its musicians.
        </p>
      </header>

      <div className={`flex h-[calc(100%-4rem)] gap-3 overflow-x-auto px-6 pb-20 pt-4 ${selected ? "mr-[29rem]" : ""}`}>
        {COLUMNS.map((decade) => {
          const bands = BANDS
            .filter((b) => {
              const year = YEARS.get(b)!;
              return decade === null ? year === null : year !== null && Math.floor(year / 10) * 10 === decade;
            })
            .sort((a, b) => (YEARS.get(a) ?? 0) - (YEARS.get(b) ?? 0));
          return (
            <section key={decade ?? "none"} className="flex w-52 shrink-0 flex-col">
              <h2 className="border-b pb-2 text-3xl font-semibold">
                {decade === null ? "?" : `${decade}s`}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  {bands.length}{decade === null && " undated"}
                </span>
              </h2>
              <ul className="space-y-1.5 overflow-y-auto pt-3">
                {bands.map((band) => {
                  const chosen = selected?.type === "band" && selected.id === band;
                  const count = related(band);
                  const faded = selected && !chosen && !count;
                  return (
                    <li key={band}>
                      <button
                        onClick={() => setSelected({ type: "band", id: band })}
                        aria-pressed={chosen}
                        className={`w-full rounded-md border px-2.5 py-2 text-left text-sm transition-opacity duration-200 ${faded ? "opacity-20" : ""} ${chosen ? "border-transparent bg-[#2f7bff] text-black" : count ? "border-[#ffd43b]" : "bg-card"}`}
                      >
                        <span className="block leading-snug">{band}</span>
                        <span className={`text-xs ${chosen ? "" : "text-muted-foreground"}`}>
                          {YEARS.get(band) ?? "no year"} · {membersOf.get(band)?.length} musician{membersOf.get(band)?.length === 1 ? "" : "s"}
                          {!chosen && count > 0 && selected?.type === "band" && ` · ${count} shared`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {selected && <DetailPanel selected={selected} onClose={() => setSelected(null)} onSelect={setSelected} />}
    </main>
  );
}

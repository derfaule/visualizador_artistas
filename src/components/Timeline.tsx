"use client";

import { BAND_YEARS, BANDS, bandsOf, membersOf, nodeId, type SelectedNode } from "@/lib/graph";

interface Props {
  selected: SelectedNode | null;
  /** Node ids matched by the search or filters, or null when nothing narrows them. */
  lit: Set<string> | null;
  onSelect: (node: SelectedNode | null) => void;
}

const decadeOf = (band: string) => {
  const year = BAND_YEARS.get(band);
  return year ? Math.floor(year / 10) * 10 : null;
};

const DECADES = [...new Set(BANDS.map(decadeOf).filter((d): d is number => d !== null))].sort();
const COLUMNS: (number | null)[] = [...DECADES, null];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function Timeline({ selected, lit, onSelect }: Props) {
  /** How a band relates to the selection or the filters; an empty note means it simply matches. */
  const match = (band: string): { on: boolean; note: string } => {
    const members = membersOf.get(band) ?? [];
    if (selected?.type === "band") {
      const shared = (membersOf.get(selected.id) ?? []).filter((m) => bandsOf.get(m)?.includes(band)).length;
      return { on: shared > 0, note: shared ? `${shared} shared` : "" };
    }
    if (selected) return { on: !!bandsOf.get(selected.id)?.includes(band), note: "" };
    if (!lit) return { on: true, note: "" };
    const found = members.filter((m) => lit.has(nodeId("member", m))).length;
    return { on: lit.has(nodeId("band", band)) || found > 0, note: found ? `${found} match` : "" };
  };

  return (
    <div className="flex h-full gap-3">
      {COLUMNS.map((decade) => {
        const bands = BANDS.filter((b) => decadeOf(b) === decade).sort(
          (a, b) => (BAND_YEARS.get(a) ?? 0) - (BAND_YEARS.get(b) ?? 0)
        );
        return (
          <section key={decade ?? "none"} className="flex w-52 shrink-0 flex-col">
            <h2 className="border-b pb-2 text-3xl font-semibold">
              {decade === null ? "?" : `${decade}s`}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {bands.length}{decade === null && " undated"}
              </span>
            </h2>
            <ul className="space-y-1.5 overflow-y-auto pb-6 pt-3">
              {bands.map((band) => {
                const chosen = selected?.type === "band" && selected.id === band;
                const { on, note } = match(band);
                const marked = !chosen && on && (selected || lit);
                return (
                  <li key={band}>
                    <button
                      onClick={() => onSelect(chosen ? null : { type: "band", id: band })}
                      aria-pressed={chosen}
                      className={`w-full rounded-md border px-2.5 py-2 text-left text-sm transition-opacity duration-150 ${!chosen && !on ? "opacity-20" : ""} ${chosen ? "border-transparent bg-[#2f7bff] text-black" : marked ? "border-[#ffd43b]" : "bg-card"}`}
                    >
                      <span className="block leading-snug">{band}</span>
                      <span className={`text-xs ${chosen ? "" : "text-muted-foreground"}`}>
                        {BAND_YEARS.get(band) ?? "no year"} · {plural(membersOf.get(band)!.length, "musician")}
                        {!chosen && note && ` · ${note}`}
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
  );
}

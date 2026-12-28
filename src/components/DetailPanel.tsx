"use client";

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { DATA, normalizeBandName } from "@/lib/data";
import { getEnriched } from "@/lib/enriched";
import {
  CATEGORY_COLORS,
  categoryOfMember,
  membersOf,
  bandsOf,
  splitRoles,
  type SelectedNode,
} from "@/lib/graph";

interface Props {
  selected: SelectedNode;
  onClose: () => void;
  onSelect: (node: SelectedNode) => void;
}

const unique = (list: (string | null | undefined)[]) => [...new Set(list.filter((v): v is string => !!v))];

/** A white label followed by its values as gray chips. */
function Fact({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className="rounded-sm bg-white px-2 py-1 text-black">{label}</span>
      {values.map((v) => (
        <span key={v} className="rounded-sm bg-neutral-600 px-2 py-1 text-white">{v}</span>
      ))}
    </div>
  );
}

export default function DetailPanel({ selected, onClose, onSelect }: Props) {
  const isBand = selected.type === "band";
  const color = CATEGORY_COLORS[isBand ? "band" : categoryOfMember(selected.id)];

  const rows = DATA.filter((d) =>
    isBand ? normalizeBandName(d.band).name === selected.id : d.member === selected.id
  );
  const sources = unique(rows.flatMap((r) => r.citations.match(/\d+/g) ?? [])).sort((a, b) => Number(a) - Number(b));

  const enriched = getEnriched(selected.id);
  const mb = enriched?.musicbrainz;
  const years = unique([mb?.beginDate?.slice(0, 4), mb?.endDate?.slice(0, 4)]).join("–");

  const connections: SelectedNode[] = isBand
    ? (membersOf.get(selected.id) ?? []).map((id) => ({ type: "member", id }))
    : (bandsOf.get(selected.id) ?? []).map((id) => ({ type: "band", id }));

  const rolesWith = (other: SelectedNode) => {
    const member = isBand ? other.id : selected.id;
    const band = isBand ? selected.id : other.id;
    return unique(
      DATA.filter((d) => d.member === member && normalizeBandName(d.band).name === band)
        .flatMap((d) => splitRoles(d.role))
    ).join(", ");
  };

  return (
    <motion.aside
      initial={{ x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 40, opacity: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 30 }}
      aria-label={`About ${selected.id}`}
      className="absolute bottom-20 right-3 top-16 z-30 flex w-[min(28rem,calc(100%-1.5rem))] flex-col gap-5 overflow-y-auto text-base"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="rounded-sm px-2 py-1 text-black" style={{ background: color }}>{selected.id}</h2>
        <button
          aria-label="Close"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-black"
          style={{ background: color }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2">
        <Fact label="Life" values={unique([mb?.area, years])} />
        {isBand ? (
          <Fact label="Formation" values={unique(rows.flatMap((r) => [normalizeBandName(r.band).note, r.context]))} />
        ) : (
          <Fact label="Roles" values={unique(rows.flatMap((r) => splitRoles(r.role)))} />
        )}
        <Fact label="Genres" values={unique([...(mb?.genres ?? []), ...(mb?.tags ?? [])]).slice(0, 6)} />
      </div>

      <section>
        <h3 className="mb-2 text-muted-foreground">Information</h3>
        <div className="overflow-hidden rounded-lg bg-neutral-800">
          <p className="p-3 leading-snug">
            {enriched?.wikipedia_summary ?? "No description yet."}
          </p>
          {sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-600 p-3 text-sm">
              <span className="mr-1 text-muted-foreground">Sources</span>
              {sources.map((n) => (
                <span key={n} className="rounded-full border border-neutral-500 px-2.5 py-0.5">{n}</span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-muted-foreground">Connections [ {connections.length} ]</h3>
        <ul className="space-y-1.5">
          {connections.map((other) => (
            <li key={other.id} className="flex items-baseline gap-2">
              <button
                onClick={() => onSelect(other)}
                className="rounded-sm px-2 py-0.5 text-left text-black hover:brightness-125"
                style={{
                  background: CATEGORY_COLORS[other.type === "band" ? "band" : categoryOfMember(other.id)],
                }}
              >
                {other.id}
              </button>
              <span className="text-sm text-muted-foreground">{rolesWith(other)}</span>
            </li>
          ))}
        </ul>
      </section>
    </motion.aside>
  );
}

import { DATA, normalizeBandName } from "@/lib/data";

export type SelectedNode = { type: "band" | "member"; id: string };
export type Category = "band" | "member" | "multi";

export const CATEGORY_COLORS: Record<Category, string> = {
  band: "#2f7bff",
  member: "#c84bf7",
  multi: "#ffd43b",
};

const unique = <T,>(list: T[]) => [...new Set(list)];

/** A role such as "Mandolina, Director" counts once for each of its parts. */
export const splitRoles = (role: string) => role.split(/,| \/ /).map((r) => r.trim()).filter(Boolean);

const rows = DATA.map((d) => ({ ...d, band: normalizeBandName(d.band).name }));

export const BANDS = unique(rows.map((r) => r.band));
export const MEMBERS = unique(rows.map((r) => r.member));

export const bandsOf = new Map(MEMBERS.map((m) => [m, unique(rows.filter((r) => r.member === m).map((r) => r.band))]));
export const membersOf = new Map(BANDS.map((b) => [b, unique(rows.filter((r) => r.band === b).map((r) => r.member))]));

export const categoryOfMember = (name: string): Category =>
  (bandsOf.get(name)?.length ?? 0) > 1 ? "multi" : "member";

/** Roles with the musicians who hold them, most common first. */
export const ROLES: [string, Set<string>][] = (() => {
  const map = new Map<string, Set<string>>();
  rows.forEach(({ member, role }) =>
    splitRoles(role).forEach((r) => map.set(r, (map.get(r) ?? new Set()).add(member)))
  );
  return [...map].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0], "es"));
})();

export const nodeId = (type: SelectedNode["type"], name: string) => `${type}::${name}`;

interface Focus {
  search?: string;
  selected?: SelectedNode | null;
  category?: Category | null;
  role?: string | null;
}

/** Ids of the nodes to keep lit, or null when everything is. */
export function litNodes({ search, selected, category, role }: Focus): Set<string> | null {
  const query = search?.toLowerCase();
  if (query) {
    return new Set([
      ...BANDS.filter((b) => b.toLowerCase().includes(query)).map((b) => nodeId("band", b)),
      ...MEMBERS.filter((m) => m.toLowerCase().includes(query)).map((m) => nodeId("member", m)),
    ]);
  }
  if (selected) {
    const linked =
      selected.type === "band"
        ? (membersOf.get(selected.id) ?? []).map((m) => nodeId("member", m))
        : (bandsOf.get(selected.id) ?? []).map((b) => nodeId("band", b));
    return new Set([nodeId(selected.type, selected.id), ...linked]);
  }
  if (role) {
    return new Set([...(ROLES.find(([r]) => r === role)?.[1] ?? [])].map((m) => nodeId("member", m)));
  }
  if (category === "band") return new Set(BANDS.map((b) => nodeId("band", b)));
  if (category) {
    return new Set(MEMBERS.filter((m) => categoryOfMember(m) === category).map((m) => nodeId("member", m)));
  }
  return null;
}

/** The earliest year mentioned in a band's notes, or null. Not necessarily its founding year. */
export const BAND_YEARS = new Map(
  BANDS.map((band) => {
    const text = rows.filter((r) => r.band === band).map((r) => r.context).join(" ");
    const years = (text.match(/19\d\d/g) ?? []).map(Number);
    const decade = text.match(/(?:Década del|Música del) (\d\d)/);
    if (decade) years.push(1900 + Number(decade[1]));
    return [band, years.length ? Math.min(...years) : null];
  })
);

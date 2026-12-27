import { DATA, normalizeBandName } from "@/lib/data";

/** Hues (0–360) chosen to stay readable on the dark background. */
const BAND_HUES = [38, 12, 168, 340, 262, 196, 84, 22, 218, 312, 52, 146, 0, 236];

const BANDS = [...new Set(DATA.map((d) => normalizeBandName(d.band).name))];

export function bandHue(band: string): number {
  const i = BANDS.indexOf(band);
  return BAND_HUES[(i < 0 ? 0 : i) % BAND_HUES.length];
}

export function bandColor(band: string, alpha = 1): string {
  return `hsl(${bandHue(band)} 78% 64% / ${alpha})`;
}

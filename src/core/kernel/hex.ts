/** Axial pointy-top hexes. Even storage uses odd-r offset rows. */
export interface Hex { q: number; r: number }
export type HexKey = string;
export const keyOf = (q: number, r: number): HexKey => `${q},${r}`;
export const parseKey = (k: HexKey): Hex => { const [q, r] = k.split(',').map(Number); return { q: q as number, r: r as number }; };
export const DIRS: readonly Hex[] = [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }];
export const neighbours = (h: Hex): Hex[] => DIRS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));
export function distance(a: Hex, b: Hex): number {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
export const toOffset = (h: Hex): { col: number; row: number } => ({ col: h.q + (h.r - (h.r & 1)) / 2, row: h.r });
export const fromOffset = (col: number, row: number): Hex => ({ q: col - (row - (row & 1)) / 2, r: row });
export const same = (a: Hex, b: Hex): boolean => a.q === b.q && a.r === b.r;
/** Every hex within `n` steps. */
export function disc(c: Hex, n: number): Hex[] {
  const out: Hex[] = [];
  for (let dq = -n; dq <= n; dq++)
    for (let dr = Math.max(-n, -dq - n); dr <= Math.min(n, -dq + n); dr++) out.push({ q: c.q + dq, r: c.r + dr });
  return out;
}
const COMPASS = ['east', 'north-east', 'north-west', 'west', 'south-west', 'south-east'] as const;
export function bearing(a: Hex, b: Hex): string {
  const x = b.q - a.q + (b.r - a.r) / 2, y = (b.r - a.r) * 0.866;
  if (Math.abs(x) < Math.abs(y) * 0.4) return y < 0 ? 'north' : 'south';
  if (Math.abs(y) < Math.abs(x) * 0.4) return x > 0 ? 'east' : 'west';
  return (y < 0 ? COMPASS[x > 0 ? 1 : 2] : COMPASS[x > 0 ? 5 : 4]) as string;
}

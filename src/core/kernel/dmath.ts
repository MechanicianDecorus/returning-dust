/** Maths that gives the same bits on every engine: only + - * / sqrt floor, which IEEE 754 fixes. */

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
export const round = (x: number, places = 0): number => {
  let m = 1;
  for (let i = 0; i < places; i++) m *= 10;
  return Math.round(x * m) / m;
};
export const sum = (xs: readonly number[]): number => { let s = 0; for (const x of xs) s += x; return s; };

/** Odds of a beating b, from 0 to 1, with `slope` setting how much a gap matters. No exp: x/(1+|x|). */
export function odds(a: number, b: number, slope = 1): number {
  const gap = ((a - b) / (Math.abs(a) + Math.abs(b) + 1e-9)) * 4 * slope;
  return 0.5 + 0.5 * (gap / (1 + Math.abs(gap)));
}
/** base^n for whole n. */
export function powInt(base: number, n: number): number {
  let out = 1;
  for (let i = 0; i < n; i++) out *= base;
  return out;
}

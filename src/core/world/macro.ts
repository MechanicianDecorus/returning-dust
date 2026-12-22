import { NoiseField } from '../kernel/noise.ts';
import { rngOf } from '../kernel/rng.ts';
import { clamp, smooth } from '../kernel/dmath.ts';
import { peakName, provinceName, riverName } from '../data/names.ts';
import { Heap } from './heap.ts';

/** The realm at 40 km per cell. Built whole at load, never saved. */
export const CELL = 4;
export const MW = 104, MH = 120;
export const REALM_COLS = MW * CELL, REALM_ROWS = MH * CELL;
export const HEX_KM2 = 86.6;

export interface Province { id: number; name: string; seat: { x: number; y: number }; cells: number }
export interface Peak { x: number; y: number; name: string; height: number }
export interface River { name: string; points: { x: number; y: number; flow: number }[] }
export interface Ley { a: number; b: number; points: { x: number; y: number }[]; strength: number }
export interface DragonNode { x: number; y: number; province: number }

export interface Macro {
  /** Land height as a rank from 0 (shore) to 1 (highest). Sea is negative. */
  elev: Float64Array;
  temp: Float64Array;
  rain: Float64Array;
  flow: Float64Array;
  down: Int32Array;
  ley: Float64Array;
  province: Int16Array;
  provinces: Province[];
  peaks: Peak[];
  rivers: River[];
  leys: Ley[];
  wells: { x: number; y: number }[];
  dragons: DragonNode[];
  landKm2: number;
  capital: number;
}
export const cell = (x: number, y: number): number => y * MW + x;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;
const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MW && y < MH;

export function buildMacro(seed: string): Macro {
  const size = MW * MH;
  const g = rngOf(seed, 'macro');
  const base = new NoiseField(seed, 'base'), crest = new NoiseField(seed, 'crest'), damp = new NoiseField(seed, 'damp');

  // Plates: where neighbours drive into each other, spines rise.
  const plates = Array.from({ length: 15 }, () => ({ x: g.float(-6, MW + 6), y: g.float(-6, MH + 6), dx: g.float(-1, 1), dy: g.float(-1, 1) }));
  const sea = g.pick([[1, 0.35], [1, 0.8], [0.7, 1], [1, -0.3]] as const);
  const raw = new Float64Array(size);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    let d1 = 1e9, d2 = 1e9, p1 = plates[0], p2 = plates[1];
    for (const p of plates) {
      const wx = x + (base.value(x / 11, y / 11) - 0.5) * 18, wy = y + (base.value(x / 11 + 40, y / 11) - 0.5) * 18;
      const d = Math.sqrt((p.x - wx) * (p.x - wx) + (p.y - wy) * (p.y - wy));
      if (d < d1) { d2 = d1; p2 = p1; d1 = d; p1 = p; } else if (d < d2) { d2 = d; p2 = p; }
    }
    let uplift = 0;
    if (p1 && p2) {
      const nx = p2.x - p1.x, ny = p2.y - p1.y, len = Math.sqrt(nx * nx + ny * ny) + 1e-6;
      const push = ((p1.dx - p2.dx) * nx + (p1.dy - p2.dy) * ny) / len;
      uplift = clamp(1 - (d2 - d1) / 9, 0, 1) * clamp(push * 0.8 + 0.35, 0, 1.2);
    }
    const u = x / MW - 0.5, v = y / MH - 0.5;
    const seaward = (u * sea[0] + v * sea[1]) / (Math.abs(sea[0]) + Math.abs(sea[1]));
    const inland = smooth(0.62 - seaward * 1.7 + (base.fbm(x / 26, y / 26, 3) - 0.5) * 0.75);
    raw[cell(x, y)] = inland * 1.25 + base.fbm(x / 15 + 9, y / 15, 4) * 0.4 + uplift * (0.25 + 0.75 * crest.ridge(x / 13, y / 13, 3)) * inland;
  }

  // Sea level is set so that the land is about 13 million square kilometres.
  const order = Array.from({ length: size }, (_, i) => i).sort((a, b) => (raw[a] as number) - (raw[b] as number) || a - b);
  const seaCells = Math.round(size * 0.25);
  const elev = new Float64Array(size);
  order.forEach((i, rank) => { elev[i] = rank < seaCells ? -(1 - rank / seaCells) - 0.001 : (rank - seaCells) / (size - seaCells); });

  // Fill basins from the rim inward, remembering which way each cell drains.
  const filled = new Float64Array(size).fill(Infinity);
  const down = new Int32Array(size).fill(-1);
  const heap = new Heap<number>();
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = cell(x, y);
    if ((elev[i] as number) < 0) { filled[i] = elev[i] as number; heap.push(elev[i] as number, i); }
  }
  if (heap.size === 0) { filled[0] = 0; heap.push(0, 0); }
  const drained: number[] = [];
  for (let top = heap.pop(); top; top = heap.pop()) {
    const i = top.v, x = i % MW, y = Math.floor(i / MW);
    if ((elev[i] as number) >= 0) drained.push(i);
    for (const [dx, dy] of N8) {
      if (!inside(x + dx, y + dy)) continue;
      const j = cell(x + dx, y + dy);
      if (filled[j] !== Infinity) continue;
      filled[j] = Math.max(elev[j] as number, (filled[i] as number) + 1e-6);
      down[j] = i;
      heap.push(filled[j] as number, j);
    }
  }

  // Rain comes off the sea and is wrung out by the first ranges it meets.
  const temp = new Float64Array(size), rain = new Float64Array(size), flow = new Float64Array(size);
  const step = Math.max(Math.abs(sea[0]), Math.abs(sea[1]));
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = cell(x, y), e = Math.max(0, elev[i] as number);
    temp[i] = clamp(0.12 + (y / MH) * 0.95 - e * e * 0.45 + (base.value(x / 20, y / 20) - 0.5) * 0.12, 0, 1);
    let wet = 0.35, shadow = 0;
    for (let k = 1; k <= 34; k++) {
      const sx = Math.round(x + (sea[0] / step) * k), sy = Math.round(y + (sea[1] / step) * k);
      if (!inside(sx, sy)) break;
      const se = elev[cell(sx, sy)] as number;
      if (se < 0) { wet += (1 - k / 34) * 0.6; break; }
      shadow = Math.max(shadow, se - e);
    }
    rain[i] = clamp(wet - shadow * 0.45 + (damp.fbm(x / 14, y / 14, 3) - 0.5) * 0.7 + (temp[i] as number) * 0.15, 0.02, 1);
  }
  for (let k = drained.length - 1; k >= 0; k--) {
    const i = drained[k] as number;
    flow[i] = (flow[i] as number) + (rain[i] as number);
    const d = down[i] as number;
    if (d >= 0) flow[d] = (flow[d] as number) + (flow[i] as number);
  }

  // Trunk rivers, longest first, each claiming the cells it runs through.
  const claimed = new Uint8Array(size);
  const rivers: River[] = [];
  const mouths = drained.filter((i) => (flow[i] as number) > 24 && (elev[down[i] as number] ?? 0) < 0).sort((a, b) => (flow[b] as number) - (flow[a] as number) || a - b);
  const ups = new Map<number, number[]>();
  for (const i of drained) { const d = down[i] as number; const l = ups.get(d); if (l) l.push(i); else ups.set(d, [i]); }
  const queue = mouths.slice(0, 26);
  while (queue.length && rivers.length < 70) {
    let i = queue.shift() as number;
    if (claimed[i]) continue;
    const points: River['points'] = [];
    const start = down[i] as number;
    if (start >= 0) points.push({ x: start % MW, y: Math.floor(start / MW), flow: flow[i] as number });
    while ((flow[i] as number) > 7) {
      claimed[i] = 1;
      points.push({ x: i % MW, y: Math.floor(i / MW), flow: flow[i] as number });
      const feeders = (ups.get(i) ?? []).filter((u) => !claimed[u]).sort((a, b) => (flow[b] as number) - (flow[a] as number) || a - b);
      const main = feeders[0];
      if (main === undefined) break;
      for (const f of feeders.slice(1)) if ((flow[f] as number) > 14) queue.push(f);
      i = main;
    }
    if (points.length > 4) rivers.push({ name: riverName(rngOf(seed, 'river', points[1]?.x ?? 0, points[1]?.y ?? 0)), points: points.reverse() });
  }

  // Peaks double as qi wells; ley-lines are the cheapest tree between wells, plus a few loops.
  const peaks: Peak[] = [];
  for (const i of [...order].reverse()) {
    if (peaks.length >= 46) break;
    const x = i % MW, y = Math.floor(i / MW);
    if (x < 3 || y < 3 || x > MW - 4 || y > MH - 4) continue;
    if (peaks.some((p) => (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < 64)) continue;
    if ((elev[i] as number) < 0.45) break;
    peaks.push({ x, y, name: peakName(rngOf(seed, 'peak', x, y)), height: elev[i] as number });
  }
  const wells = peaks.filter((_, k) => k % 2 === 0).map(({ x, y }) => ({ x, y }));
  for (let k = 0; k < 8; k++) { const r = rivers[k]; const p = r?.points[Math.floor(r.points.length * 0.6)]; if (p) wells.push({ x: p.x, y: p.y }); }
  const leys: Ley[] = [];
  const joined = new Set<number>([0]);
  const d2 = (a: { x: number; y: number }, b: { x: number; y: number }): number => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
  const link = (a: number, b: number): void => {
    const A = wells[a], B = wells[b];
    if (!A || !B) return;
    const n = Math.max(3, Math.round(Math.sqrt(d2(A, B)) / 2));
    const points = Array.from({ length: n + 1 }, (_, k) => {
      const t = k / n, sway = t * (1 - t) * 26;
      return {
        x: A.x + (B.x - A.x) * t + (crest.value((A.x + B.y + k * 2) / 5, a + 3) - 0.5) * sway,
        y: A.y + (B.y - A.y) * t + (crest.value((A.y + B.x + k * 2) / 5, b + 90) - 0.5) * sway,
      };
    });
    leys.push({ a, b, points, strength: 0.55 + 0.45 * rngOf(seed, 'ley', a, b).next() });
  };
  while (joined.size < wells.length) {
    let best = Infinity, from = -1, to = -1;
    for (const a of joined) wells.forEach((w, b) => {
      if (joined.has(b)) return;
      const d = d2(wells[a] as { x: number; y: number }, w);
      if (d < best) { best = d; from = a; to = b; }
    });
    if (to < 0) break;
    joined.add(to); link(from, to);
  }
  for (let k = 0; k < 7; k++) { const a = g.int(wells.length), b = g.int(wells.length); if (a !== b) link(a, b); }

  const ley = new Float64Array(size);
  for (const l of leys) for (const p of l.points) {
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const x = Math.round(p.x) + dx, y = Math.round(p.y) + dy;
      if (!inside(x, y)) continue;
      const d = Math.sqrt((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y));
      const v = clamp(1 - d / 5.5, 0, 1) * l.strength;
      if (v > (ley[cell(x, y)] as number)) ley[cell(x, y)] = v;
    }
  }

  // Provinces grow outward from fertile seats; mountains slow them, so borders settle on ridges.
  const fertile = drained.filter((i) => (elev[i] as number) < 0.55).sort((a, b) =>
    ((flow[b] as number) + (rain[b] as number) * 30) - ((flow[a] as number) + (rain[a] as number) * 30) || a - b);
  const provinces: Province[] = [];
  const used = new Set<string>();
  for (const i of fertile) {
    if (provinces.length >= 16) break;
    const x = i % MW, y = Math.floor(i / MW);
    if (provinces.some((p) => d2(p.seat, { x, y }) < 300)) continue;
    provinces.push({ id: provinces.length, name: provinceName(rngOf(seed, 'province', provinces.length), used), seat: { x, y }, cells: 0 });
  }
  const province = new Int16Array(size).fill(-1);
  const spread = new Heap<{ i: number; p: number }>();
  for (const p of provinces) spread.push(0, { i: cell(p.seat.x, p.seat.y), p: p.id });
  for (let top = spread.pop(); top; top = spread.pop()) {
    const { i, p } = top.v;
    if ((province[i] as number) >= 0 || (elev[i] as number) < 0) continue;
    province[i] = p;
    const own = provinces[p]; if (own) own.cells++;
    const x = i % MW, y = Math.floor(i / MW);
    for (const [dx, dy] of N8) if (inside(x + dx, y + dy)) {
      const j = cell(x + dx, y + dy);
      if ((province[j] as number) < 0 && (elev[j] as number) >= 0) {
        const climb = Math.max(0, (elev[j] as number) - 0.5) * 9;
        spread.push(top.cost + 1 + climb + ((flow[j] as number) > 60 ? 2.5 : 0), { i: j, p });
      }
    }
  }
  const capital = provinces.reduce((best, p) => (p.cells > (provinces[best]?.cells ?? 0) ? p.id : best), 0);
  const dragons: DragonNode[] = provinces.slice(0, 9).map((p) => {
    let best = p.seat, score = -1;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const x = p.seat.x + dx, y = p.seat.y + dy;
      if (inside(x, y) && (ley[cell(x, y)] as number) > score) { score = ley[cell(x, y)] as number; best = { x, y }; }
    }
    return { x: best.x, y: best.y, province: p.id };
  });

  return { elev, temp, rain, flow, down, ley, province, provinces, peaks, rivers, leys, wells, dragons, landKm2: (size - seaCells) * CELL * CELL * HEX_KM2, capital };
}

/** Bilinear read of a macro field at fractional cell coordinates. */
export function sample(f: Float64Array, x: number, y: number): number {
  const cx = clamp(x, 0, MW - 1.001), cy = clamp(y, 0, MH - 1.001);
  const x0 = Math.floor(cx), y0 = Math.floor(cy), fx = cx - x0, fy = cy - y0;
  const a = f[cell(x0, y0)] as number, b = f[cell(x0 + 1, y0)] as number, c = f[cell(x0, y0 + 1)] as number, d = f[cell(x0 + 1, y0 + 1)] as number;
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

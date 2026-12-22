import { NoiseField } from '../kernel/noise.ts';
import { rngOf } from '../kernel/rng.ts';
import { clamp } from '../kernel/dmath.ts';
import type { Hex, HexKey } from '../kernel/hex.ts';
import { distance, fromOffset, keyOf, neighbours, toOffset } from '../kernel/hex.ts';
import { hallName, peakName, riverName, sectName, settlementName } from '../data/names.ts';
import { Heap } from './heap.ts';
import type { Macro } from './macro.ts';
import { CELL, MH, MW, REALM_COLS, REALM_ROWS, buildMacro, cell, sample } from './macro.ts';

export const TERRAINS = ['sea', 'lake', 'plain', 'farmland', 'forest', 'bamboo', 'hills', 'mountain', 'peak', 'marsh', 'steppe', 'desert'] as const;
export type Terrain = (typeof TERRAINS)[number];
export interface HexInfo {
  q: number; r: number; terrain: Terrain; elev: number; moist: number; temp: number; qi: number;
  /** The hex this one drains into, when a river runs here. */
  river: HexKey | null; flow: number; road: boolean;
}
export type SettlementKind = 'city' | 'town' | 'village' | 'outpost' | 'hall' | 'sect';
export interface SettlementSeed { id: string; kind: SettlementKind; name: string; q: number; r: number; pop: number }
export type SiteKind = 'den' | 'cave' | 'spring' | 'battlefield' | 'tomb' | 'shrine' | 'ruin' | 'camp' | 'lair' | 'grove' | 'cliff' | 'valley';
export interface SiteSeed { id: string; kind: SiteKind; name: string; q: number; r: number; hidden: number }
export interface RoadSeed { a: string; b: string; path: HexKey[]; grade: 'highway' | 'road' | 'trail'; watches: number }
export interface Region {
  col0: number; row0: number; w: number; h: number; name: string; province: number; river: string;
  hexes: Map<HexKey, HexInfo>; settlements: SettlementSeed[]; sites: SiteSeed[]; roads: RoadSeed[]; maxQi: number;
}
export interface World { seed: string; macro: Macro; region: Region; hex(q: number, r: number): HexInfo; inRegion(h: Hex): boolean }

export const RW = 40, RH = 30;
/** Watches to cross one hex on foot, before roads. */
export const CROSSING: Record<Terrain, number> = { sea: 99, lake: 99, plain: 2, farmland: 2, forest: 3, bamboo: 3, hills: 3, mountain: 5, peak: 8, marsh: 5, steppe: 2, desert: 4 };
export const TERRAIN_NAMES: Record<Terrain, string> = { sea: 'open sea', lake: 'lake', plain: 'plain', farmland: 'farmland', forest: 'forest', bamboo: 'bamboo forest', hills: 'hill country', mountain: 'mountain', peak: 'high peak', marsh: 'marsh', steppe: 'grassland', desert: 'waste' };

/** Any hex in the realm, from its coordinates alone. */
function baseHex(m: Macro, f: { rough: NoiseField; leaf: NoiseField; spirit: NoiseField }, q: number, r: number): HexInfo {
  const { col, row } = toOffset({ q, r });
  const x = col / CELL, y = row / CELL;
  if (col < 0 || row < 0 || col >= REALM_COLS || row >= REALM_ROWS) return { q, r, terrain: 'sea', elev: -1, moist: 1, temp: 0.5, qi: 0, river: null, flow: 0, road: false };
  const coarse = sample(m.elev, x, y);
  const elev = coarse < -0.12 ? coarse : coarse + (f.rough.fbm(col / 5, row / 5, 3) - 0.5) * 0.4;
  const moist = clamp(sample(m.rain, x, y) + (f.leaf.fbm(col / 6, row / 6, 3) - 0.5) * 0.5, 0, 1);
  const temp = sample(m.temp, x, y);
  const leafy = f.leaf.value(col / 3 + 70, row / 3);
  let terrain: Terrain;
  if (elev < 0) terrain = 'sea';
  else if (elev > 0.93) terrain = 'peak';
  else if (elev > 0.76) terrain = 'mountain';
  else if (elev > 0.58) terrain = leafy > 0.62 && moist > 0.4 ? 'forest' : 'hills';
  else if (moist < 0.13) terrain = temp > 0.45 ? 'desert' : 'steppe';
  else if (moist < 0.27) terrain = 'steppe';
  else if (moist > 0.78 && elev < 0.4 && leafy < 0.55) terrain = 'marsh';
  else if (leafy > 0.66 && moist > 0.42 && temp > 0.42) terrain = 'bamboo';
  else if (leafy > 0.5 && moist > 0.36) terrain = 'forest';
  else terrain = 'plain';
  const height = terrain === 'peak' ? 12 : terrain === 'mountain' ? 7 : terrain === 'forest' || terrain === 'bamboo' ? 3 : 0;
  const qi = elev < 0 ? 0 : clamp(3 + sample(m.ley, x, y) * 58 + height + (f.spirit.fbm(col / 4, row / 4, 3) - 0.5) * 26, 0, 78);
  return { q, r, terrain, elev, moist, temp, qi: Math.round(qi), river: null, flow: 0, road: false };
}

function chooseRegion(seed: string, m: Macro): { cx: number; cy: number } {
  const cw = RW / CELL, ch = Math.ceil(RH / CELL);
  let best = { cx: 40, cy: 50 }, top = -Infinity;
  for (let cy = 4; cy < MH - ch - 4; cy += 2) for (let cx = 4; cx < MW - cw - 4; cx += 2) {
    let high = 0, low = 0, water = 0, ley = 0, rain = 0, temp = 0, sea = 0, n = 0;
    for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) {
      const i = cell(x, y), e = m.elev[i] as number;
      n++;
      if (e < 0) sea++;
      if (e > 0.78) high++;
      if (e > 0 && e < 0.5) low++;
      if ((m.flow[i] as number) > 20) water++;
      ley = Math.max(ley, m.ley[i] as number); rain += m.rain[i] as number; temp += m.temp[i] as number;
    }
    rain /= n; temp /= n;
    if (sea > 0) continue;
    const s = -Math.abs(high / n - 0.2) * 5 - Math.abs(low / n - 0.5) * 3 + Math.min(water, 6) * 0.25 + ley * 1.6 - Math.abs(rain - 0.55) * 3 - Math.abs(temp - 0.55) * 2 + rngOf(seed, 'home', cx, cy).next() * 0.7;
    if (s > top) { top = s; best = { cx, cy }; }
  }
  return best;
}

export function buildWorld(seed: string): World {
  const macro = buildMacro(seed);
  const fields = { rough: new NoiseField(seed, 'rough'), leaf: new NoiseField(seed, 'leaf'), spirit: new NoiseField(seed, 'spirit') };
  const { cx, cy } = chooseRegion(seed, macro);
  const col0 = cx * CELL, row0 = cy * CELL;
  const hexes = new Map<HexKey, HexInfo>();
  const inRegion = (h: Hex): boolean => { const { col, row } = toOffset(h); return col >= col0 && row >= row0 && col < col0 + RW && row < row0 + RH; };
  const list: HexInfo[] = [];
  for (let row = row0; row < row0 + RH; row++) for (let col = col0; col < col0 + RW; col++) {
    const { q, r } = fromOffset(col, row);
    const h = baseHex(macro, fields, q, r);
    hexes.set(keyOf(q, r), h); list.push(h);
  }

  // Relief is relative at home: the highest ground is mountain, whatever the continent thinks of it.
  const byHeight = [...list].sort((a, b) => b.elev - a.elev || a.q - b.q || a.r - b.r);
  byHeight.forEach((h, i) => {
    const rank = i / byHeight.length, lift = rank < 0.03 ? 'peak' : rank < 0.12 ? 'mountain' : rank < 0.3 && h.terrain !== 'forest' ? 'hills' : null;
    if (lift && h.elev > 0.3) { h.terrain = lift; if (rank < 0.12) h.qi = Math.min(78, h.qi + 8); }
  });

  // Rivers: fill from the lowest rim hexes inward, then let rain run back out.
  const drain = new Map<HexKey, HexKey>();
  const level = new Map<HexKey, number>();
  const heap = new Heap<HexInfo>();
  const rim = list.filter((h) => neighbours(h).some((n) => !inRegion(n))).sort((a, b) => a.elev - b.elev || a.q - b.q || a.r - b.r);
  for (const h of rim.slice(0, 3)) { level.set(keyOf(h.q, h.r), h.elev); heap.push(h.elev, h); }
  const order: HexInfo[] = [];
  for (let top = heap.pop(); top; top = heap.pop()) {
    const h = top.v; order.push(h);
    for (const n of neighbours(h)) {
      const k = keyOf(n.q, n.r), nh = hexes.get(k);
      if (!nh || level.has(k)) continue;
      const e = Math.max(nh.elev, top.cost + 1e-5);
      level.set(k, e); drain.set(k, keyOf(h.q, h.r)); heap.push(e, nh);
    }
  }
  for (const h of rim) {
    const { col, row } = toOffset(h);
    const f = sample(macro.flow, col / CELL, row / CELL);
    if (f > 40 && h.elev > 0.2) h.flow += Math.min(30, f * 0.12);
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const h = order[i] as HexInfo;
    h.flow += h.moist;
    const d = drain.get(keyOf(h.q, h.r)), dh = d ? hexes.get(d) : undefined;
    if (dh) dh.flow += h.flow;
  }
  for (const h of order) if (h.flow > 26) {
    h.river = drain.get(keyOf(h.q, h.r)) ?? keyOf(h.q, h.r);
    if (h.terrain === 'peak' || h.terrain === 'mountain') h.terrain = 'hills';
    if (h.terrain === 'steppe' || h.terrain === 'desert') h.terrain = 'plain';
  }

  // Settlements want water, flat ground and room.
  const g = rngOf(seed, 'settle');
  const used = new Set<string>();
  const settlements: SettlementSeed[] = [];
  const near = (h: Hex, n: number): HexInfo[] => list.filter((x) => distance(h, x) <= n);
  const margin = (h: Hex): number => { const { col, row } = toOffset(h); return Math.min(col - col0, row - row0, col0 + RW - 1 - col, row0 + RH - 1 - row); };
  const homely = list.map((h) => ({
    h, score: (h.terrain === 'plain' ? 3 : h.terrain === 'forest' || h.terrain === 'bamboo' || h.terrain === 'hills' ? 1.1 : h.terrain === 'steppe' ? 1 : -9)
      + (h.river ? 2.4 : neighbours(h).some((n) => hexes.get(keyOf(n.q, n.r))?.river) ? 1.4 : 0) + g.next() * 1.6 - (margin(h) < 2 ? 5 : 0),
  })).sort((a, b) => b.score - a.score || a.h.q - b.h.q || a.h.r - b.h.r);
  const place = (kind: SettlementKind, gap: number, pop: number, name: string, pool = homely): SettlementSeed | undefined => {
    for (const { h } of pool) {
      if (settlements.some((s) => distance(s, h) < gap)) continue;
      const s: SettlementSeed = { id: `s${settlements.length + 1}`, kind, name, q: h.q, r: h.r, pop };
      settlements.push(s);
      if (kind !== 'hall' && kind !== 'sect') for (const n of near(h, kind === 'city' ? 2 : 1)) if (n.terrain === 'plain' || n.terrain === 'forest' && g.chance(0.3)) n.terrain = 'farmland';
      return s;
    }
    return undefined;
  };
  const central = homely.filter(({ h }) => margin(h) > 6);
  place('city', 0, 42000, settlementName(g, 'city', used), central);
  for (let i = 0; i < 4; i++) place('town', 8, g.range(5200, 11000), settlementName(g, 'town', used));
  for (let i = 0; i < 8; i++) place('village', 4, g.range(320, 1500), settlementName(g, 'village', used));
  const passes = homely.filter(({ h }) => margin(h) >= 1 && margin(h) <= 4 && h.terrain !== 'peak' && h.terrain !== 'marsh');
  place('outpost', 5, 900, settlementName(g, 'outpost', used), passes);
  const quiet = list.filter((h) => ['bamboo', 'hills', 'forest'].includes(h.terrain) && margin(h) > 1)
    .map((h) => ({ h, score: -Math.abs(Math.min(...settlements.filter((s) => s.kind === 'town').map((s) => distance(s, h))) - 3) + g.next() })).sort((a, b) => b.score - a.score || a.h.q - b.h.q);
  place('hall', 2, 180, hallName(g), quiet);
  const lofty = list.filter((h) => (h.terrain === 'mountain' || h.terrain === 'peak') && margin(h) > 1)
    .map((h) => ({ h, score: h.qi + (h.terrain === 'peak' ? 6 : 0) })).sort((a, b) => b.score - a.score || a.h.q - b.h.q);
  const seat = place('sect', 3, 130, sectName(g), lofty.length ? lofty : [...list].sort((a, b) => b.qi - a.qi || a.q - b.q).map((h) => ({ h, score: h.qi })));

  // A sect is where it is because of what runs beneath it.
  if (seat) for (const h of near(seat, 3)) h.qi = Math.max(h.qi, 66 - distance(seat, h) * 9);

  // Roads: a tree of cheapest routes, then short cuts where the tree makes fools of travellers.
  const roads: RoadSeed[] = [];
  const passable = (h: HexInfo): number => CROSSING[h.terrain] * (h.road ? 0.45 : 1) + (h.river ? 0.6 : 0);
  const connect = (a: SettlementSeed, b: SettlementSeed): void => {
    const path = findPath((k) => { const h = hexes.get(k); return h ? passable(h) : Infinity; }, a, b);
    if (!path) return;
    const big = (s: SettlementSeed): boolean => s.kind === 'city' || s.kind === 'outpost' || s.kind === 'town';
    const grade = a.kind === 'sect' || b.kind === 'sect' ? 'trail' : big(a) && big(b) ? 'highway' : 'road';
    if (grade !== 'trail') for (const k of path) { const h = hexes.get(k); if (h) h.road = true; }
    let watches = 0;
    for (const k of path.slice(1)) watches += travelCost(hexes.get(k) as HexInfo);
    roads.push({ a: a.id, b: b.id, path, grade, watches: Math.max(1, watches) });
  };
  const joined: SettlementSeed[] = settlements.slice(0, 1);
  const left = settlements.slice(1);
  while (left.length) {
    let bi = 0, bj = 0, bd = Infinity;
    left.forEach((s, i) => joined.forEach((t, j) => {
      const d = distance(s, t) * (s.kind === 'village' ? 1.15 : 1) * (t.kind === 'sect' ? 9 : t.kind === 'hall' ? 2 : 1);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }));
    const s = left.splice(bi, 1)[0] as SettlementSeed;
    connect(joined[bj] as SettlementSeed, s); joined.push(s);
  }
  for (const a of settlements) for (const b of settlements) {
    if (a.id >= b.id || a.kind === 'sect' || b.kind === 'sect' || roads.some((r) => (r.a === a.id && r.b === b.id) || (r.b === a.id && r.a === b.id))) continue;
    const d = distance(a, b);
    if (d <= 9 && settlements.filter((c) => distance(c, a) < d && distance(c, b) < d).length === 0 && g.chance(0.6)) connect(a, b);
  }

  // Places with a story. Hidden ones must be searched for, bought, or remembered.
  const sites: SiteSeed[] = [];
  const free = (h: Hex): boolean => !settlements.some((s) => distance(s, h) < 1) && !sites.some((s) => distance(s, h) < 2);
  const put = (kind: SiteKind, n: number, hidden: number, name: (h: HexInfo, k: number) => string, fit: (h: HexInfo) => number): void => {
    const pool = list.filter((h) => free(h) && margin(h) > 0).map((h) => ({ h, s: fit(h) + g.next() * 1.5 })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.h.q - b.h.q);
    let k = 0;
    for (const { h } of pool) {
      if (k >= n) break;
      if (!free(h)) continue;
      sites.push({ id: `x${sites.length + 1}`, kind, name: name(h, k), q: h.q, r: h.r, hidden }); k++;
    }
  };
  const isT = (h: HexInfo, ...t: Terrain[]): number => (t.includes(h.terrain) ? 1 : -9);
  const toTown = (h: Hex): number => Math.min(...settlements.map((s) => distance(s, h)));
  put('cave', 2, 0.75, (_, k) => (k ? 'The Sealed Grotto' : `Cave below ${peakName(g)}`), (h) => isT(h, 'mountain', 'peak') + h.qi / 30);
  put('spring', 2, 0.5, (_, k) => (k ? 'Moon-Basin Spring' : 'Jade-Dew Spring'), (h) => isT(h, 'hills', 'mountain', 'forest', 'bamboo') + h.qi / 25);
  put('battlefield', 1, 0.1, () => 'Field of Four Thousand', (h) => isT(h, 'plain', 'steppe', 'hills', 'marsh') + Math.min(3, toTown(h) / 2));
  put('tomb', 1, 0.6, () => 'Tomb of the Unnamed Duke', (h) => isT(h, 'hills', 'plain', 'forest'));
  put('den', 2, 0.55, (_, k) => (k ? 'Den under the Fallen Pine' : 'Earth among the Reeds'), (h) => isT(h, 'forest', 'hills', 'bamboo', 'marsh') + (toTown(h) <= 5 ? 1 : 0));
  put('shrine', 2, 0.05, (_, k) => (k ? 'Shrine of the Listening Horse' : 'Roadside Earth-God Shrine'), (h) => (h.road ? 2 : -9));
  put('ruin', 2, 0.25, (_, k) => (k ? 'Temple without a Roof' : 'Old Beacon Tower'), (h) => isT(h, 'hills', 'mountain', 'forest', 'plain'));
  put('camp', 2, 0.4, (_, k) => (k ? 'Crow’s Stockade' : 'Camp at the Split Rock'), (h) => isT(h, 'hills', 'forest', 'mountain', 'marsh') + (toTown(h) > 3 ? 1 : -1));
  put('lair', 2, 0.35, (_, k) => (k ? 'The Clawed Defile' : 'White-Forehead’s Ledge'), (h) => isT(h, 'mountain', 'forest', 'hills') + (toTown(h) > 3 ? 1 : -2) + h.qi / 50);
  put('valley', 2, 0.45, (_, k) => (k ? 'Hundred-Herb Hollow' : 'Valley That Keeps Its Mist'), (h) => isT(h, 'hills', 'forest', 'bamboo') + h.qi / 25);
  put('grove', 1, 0.3, () => 'The Old Grove', (h) => isT(h, 'forest', 'bamboo') + h.qi / 40);
  put('cliff', 1, 0.2, () => 'One-Pine Cliff', (h) => isT(h, 'mountain', 'peak', 'hills') + h.qi / 40);

  const c = fromOffset(col0 + RW / 2, row0 + RH / 2), cc = toOffset(c);
  const city = settlements[0] as SettlementSeed;
  const region: Region = {
    col0, row0, w: RW, h: RH, name: `${city.name}`, province: Math.max(0, macro.province[cell(Math.floor(cc.col / CELL), Math.floor(cc.row / CELL))] as number),
    river: riverName(rngOf(seed, 'home-river')), hexes, settlements, sites, roads, maxQi: Math.max(...list.map((h) => h.qi)),
  };
  return {
    seed, macro, region, inRegion,
    hex: (q, r) => hexes.get(keyOf(q, r)) ?? baseHex(macro, fields, q, r),
  };
}
/** Watches to enter this hex, roads considered. */
export const travelCost = (h: HexInfo): number => (h.road ? 1 : CROSSING[h.terrain]);

export function findPath(cost: (k: HexKey) => number, from: Hex, to: Hex): HexKey[] | null {
  const start = keyOf(from.q, from.r), goal = keyOf(to.q, to.r);
  const best = new Map<HexKey, number>([[start, 0]]), came = new Map<HexKey, HexKey>();
  const heap = new Heap<Hex>();
  heap.push(0, from);
  let steps = 0;
  for (let top = heap.pop(); top && steps < 6000; top = heap.pop(), steps++) {
    const k = keyOf(top.v.q, top.v.r);
    if (k === goal) {
      const path = [k];
      for (let c = came.get(k); c; c = came.get(c)) path.push(c);
      return path.reverse();
    }
    const here = best.get(k) as number;
    for (const n of neighbours(top.v)) {
      const nk = keyOf(n.q, n.r), step = cost(nk);
      if (step >= 90) continue;
      const total = here + step;
      if (total < (best.get(nk) ?? Infinity)) { best.set(nk, total); came.set(nk, k); heap.push(total + distance(n, to), n); }
    }
  }
  return null;
}

const cache = new Map<string, World>();
/** Worlds are pure functions of their seed, so one copy serves everyone. */
export function worldOf(seed: string): World {
  let w = cache.get(seed);
  if (!w) {
    if (cache.size > 6) cache.delete(cache.keys().next().value as string);
    w = buildWorld(seed); cache.set(seed, w);
  }
  return w;
}

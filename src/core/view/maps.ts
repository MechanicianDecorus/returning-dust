/**
 * Ink maps as path strings. A sheet is a few dozen elements however much land it shows: hexes of one kind share one path,
 * anything outside the box is never drawn, and the realm is drawn from contours, not hexes.
 * Everything here reads `mind`. The bare earth (`Macro`) is used only for the realm sheet, and only as far as a bought map goes.
 */
import { clamp } from '../kernel/dmath.ts';
import { fromOffset, keyOf, parseKey } from '../kernel/hex.ts';
import { NoiseField } from '../kernel/noise.ts';
import { rngOf } from '../kernel/rng.ts';
import { DAY } from '../kernel/time.ts';
import type { CharacterKnowledge, KnownHex } from '../sim/state.ts';
import { CELL, MH, MW, type Macro, cell, sample } from '../world/macro.ts';
import { CROSSING, RH, RW, TERRAIN_NAMES, type Terrain } from '../world/region.ts';

export type Scale = 'realm' | 'region' | 'local';
export interface Box { x: number; y: number; w: number; h: number }
export interface Layer { id: string; d: string }
export interface Mark { id: string; kind: string; name: string; x: number; y: number; q: number; r: number; seen: boolean; big: boolean }
export interface Label { text: string; x: number; y: number; kind: 'province' | 'peak' | 'home' | 'sea' }
export interface Sheet { scale: Scale; box: Box; full: Box; layers: Layer[]; marks: Mark[]; labels: Label[]; you: { x: number; y: number } | null; note: string | null }
export interface Ground { name: string; col0: number; row0: number }

const S3 = 1.7320508, n1 = (x: number): string => String(Math.round(x * 100) / 100);
export const hexXY = (q: number, r: number): { x: number; y: number } => ({ x: S3 * (q + r / 2), y: 1.5 * r });
export function xyHex(x: number, y: number): { q: number; r: number } {
  const r0 = y / 1.5, q0 = x / S3 - r0 / 2, s0 = -q0 - r0; let q = Math.round(q0), r = Math.round(r0); const s = Math.round(s0);
  const dq = Math.abs(q - q0), dr = Math.abs(r - r0), ds = Math.abs(s - s0); if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s; return { q, r };
}
const CORNERS = [[0, -1], [S3 / 2, -0.5], [S3 / 2, 0.5], [0, 1], [-S3 / 2, 0.5], [-S3 / 2, -0.5]] as const;
export const hexPath = (q: number, r: number, k = 1): string => { const { x, y } = hexXY(q, r); return `M${CORNERS.map(([a, b]) => `${n1(x + a * k)} ${n1(y + b * k)}`).join('L')}Z`; };
const hits = (b: Box, x: number, y: number, pad = 2): boolean => x > b.x - pad && y > b.y - pad && x < b.x + b.w + pad && y < b.y + b.h + pad;
export const regionBox = (g: Ground): Box => { const a = fromOffset(g.col0, g.row0), z = fromOffset(g.col0 + RW - 1, g.row0 + RH - 1), p = hexXY(a.q, a.r), e = hexXY(z.q, z.r); return { x: p.x - 1.6, y: p.y - 1.8, w: e.x - p.x + 4, h: e.y - p.y + 3.6 }; };

const WASH: Record<Terrain, string> = { sea: 'water', lake: 'water', marsh: 'marsh', plain: 'open', farmland: 'field', steppe: 'dry', desert: 'dry', forest: 'wood', bamboo: 'wood', hills: 'hill', mountain: 'high', peak: 'high' };
type Pen = { stroke: string[]; fill: string[] };

/** Brush marks for one hex. Same hex, same marks, at any zoom. */
function glyph(h: KnownHex, seed: string, close: boolean, pen: Record<'ridge' | 'tree' | 'reed' | 'furrow' | 'wave', Pen>): void {
  const { x, y } = hexXY(h.q, h.r), g = rngOf(seed, 'brush', h.q, h.r), n = (v: number): string => n1(v);
  const ridge = (cx: number, cy: number, w: number, t: number): void => {
    const lean = g.float(-0.12, 0.12) * w;
    pen.ridge.fill.push(`M${n(cx - w)} ${n(cy)}Q${n(cx - w * 0.45)} ${n(cy - t * 0.45)} ${n(cx + lean)} ${n(cy - t)}Q${n(cx + w * 0.5)} ${n(cy - t * 0.5)} ${n(cx + w)} ${n(cy)}Z`);
    pen.ridge.stroke.push(`M${n(cx - w)} ${n(cy)}Q${n(cx - w * 0.45)} ${n(cy - t * 0.45)} ${n(cx + lean)} ${n(cy - t)}Q${n(cx + w * 0.5)} ${n(cy - t * 0.5)} ${n(cx + w)} ${n(cy)}M${n(cx + lean)} ${n(cy - t * 0.94)}Q${n(cx + lean + w * 0.12)} ${n(cy - t * 0.6)} ${n(cx + lean - w * 0.04)} ${n(cy - t * 0.3)}`);
    if (close) for (let i = 0; i < 3; i++) { const s = 0.25 + i * 0.2; pen.ridge.stroke.push(`M${n(cx + lean + w * s * 0.5)} ${n(cy - t * (0.8 - s * 0.6))}l${n(w * 0.1)} ${n(t * 0.17)}`); }
  };
  switch (h.terrain) {
    case 'peak': ridge(x + g.float(-0.1, 0.1), y + 0.55, 0.62, 1.35); ridge(x - 0.5, y + 0.62, 0.36, 0.7); break;
    case 'mountain': ridge(x + g.float(-0.15, 0.15), y + 0.5, 0.58, 0.95); if (close || g.chance(0.5)) ridge(x + 0.46, y + 0.6, 0.34, 0.52); break;
    case 'hills': for (let i = 0; i < (close ? 3 : 1 + g.int(2)); i++) { const cx = x + g.float(-0.4, 0.4), cy = y + g.float(-0.15, 0.5), w = g.float(0.28, 0.42); pen.ridge.stroke.push(`M${n(cx - w)} ${n(cy)}Q${n(cx)} ${n(cy - w * 1.1)} ${n(cx + w)} ${n(cy)}`); } break;
    case 'forest': case 'bamboo': for (let i = 0; i < (close ? 7 : 3); i++) { const cx = x + g.float(-0.6, 0.6), cy = y + g.float(-0.45, 0.6), t = g.float(0.2, 0.32); if (h.terrain === 'bamboo') pen.tree.stroke.push(`M${n(cx)} ${n(cy)}q${n(0.04)} ${n(-t)} ${n(0.1)} ${n(-t * 1.5)}m${n(-0.05)} ${n(t * 0.7)}l${n(0.12)} ${n(0.04)}`); else { pen.tree.fill.push(`M${n(cx)} ${n(cy - t)}q${n(t * 0.55)} ${n(t * 0.3)} ${n(t * 0.42)} ${n(t * 0.72)}h${n(-t * 0.84)}q${n(-t * 0.13)} ${n(-t * 0.42)} ${n(t * 0.42)} ${n(-t * 0.72)}Z`); pen.tree.stroke.push(`M${n(cx)} ${n(cy - t * 0.3)}v${n(t * 0.42)}`); } } break;
    case 'marsh': for (let i = 0; i < (close ? 5 : 2); i++) { const cx = x + g.float(-0.5, 0.5), cy = y + g.float(-0.3, 0.5); pen.reed.stroke.push(`M${n(cx - 0.12)} ${n(cy)}h0.24M${n(cx - 0.06)} ${n(cy)}l-0.05 -0.22M${n(cx)} ${n(cy)}v-0.28M${n(cx + 0.06)} ${n(cy)}l0.05 -0.2`); } break;
    case 'farmland': { const a = g.float(-0.12, 0.12); for (let i = 0; i < (close ? 5 : 2); i++) { const cy = y - 0.4 + i * (close ? 0.2 : 0.42); pen.furrow.stroke.push(`M${n(x - 0.5)} ${n(cy + a)}L${n(x + 0.5)} ${n(cy - a)}`); } break; }
    case 'sea': case 'lake': if (close || g.chance(0.45)) for (let i = 0; i < (close ? 3 : 1); i++) { const cx = x + g.float(-0.4, 0.2), cy = y + g.float(-0.45, 0.45); pen.wave.stroke.push(`M${n(cx - 0.25)} ${n(cy)}q0.13 -0.12 0.25 0t0.25 0`); } break;
    case 'steppe': case 'desert': if (close || g.chance(0.4)) for (let i = 0; i < (close ? 4 : 1); i++) { const cx = x + g.float(-0.5, 0.5), cy = y + g.float(-0.4, 0.5); pen.reed.stroke.push(`M${n(cx)} ${n(cy)}h0.02M${n(cx + 0.2)} ${n(cy + 0.08)}h0.02`); } break;
    case 'plain': if (close) for (let i = 0; i < 2; i++) { const cx = x + g.float(-0.5, 0.5), cy = y + g.float(-0.4, 0.5); pen.reed.stroke.push(`M${n(cx)} ${n(cy)}l0.04 -0.1M${n(cx + 0.05)} ${n(cy)}l0.05 -0.07`); } break;
  }
}

/** The prefecture, or the ground underfoot: only hexes that somebody has seen or told you about. */
export function landSheet(mind: CharacterKnowledge, seed: string, ground: Ground, scale: 'region' | 'local', box: Box): Sheet {
  const close = scale === 'local', full = regionBox(ground), wash: Record<string, string[]> = {}, told: string[] = [], grid: string[] = [], qi: string[] = [], rivers: string[] = [];
  const pen = { ridge: { stroke: [], fill: [] }, tree: { stroke: [], fill: [] }, reed: { stroke: [], fill: [] }, furrow: { stroke: [], fill: [] }, wave: { stroke: [], fill: [] } } as Record<'ridge' | 'tree' | 'reed' | 'furrow' | 'wave', Pen>;
  const seen = Object.values(mind.hexes).filter((h) => { const p = hexXY(h.q, h.r); return hits(box, p.x, p.y); }).sort((a, b) => a.r - b.r || a.q - b.q);
  for (const h of seen) {
    const { x, y } = hexXY(h.q, h.r); (wash[WASH[h.terrain]] ??= []).push(hexPath(h.q, h.r, 1.02)); if (h.s === 1) told.push(hexPath(h.q, h.r, 1.02));
    glyph(h, seed, close, pen); if (close) grid.push(hexPath(h.q, h.r));
    if (h.river) { const d = parseKey(h.river), e = hexXY(d.q, d.r), g = rngOf(seed, 'bend', h.q, h.r), mx = (x + e.x) / 2 + g.float(-0.28, 0.28), my = (y + e.y) / 2 + g.float(-0.28, 0.28); rivers.push(`M${n1(x)} ${n1(y)}Q${n1(mx)} ${n1(my)} ${n1(e.x)} ${n1(e.y)}`); }
    if (h.qi !== null && h.qi >= 14) { const g = rngOf(seed, 'mote', h.q, h.r); for (let i = 0; i < Math.min(close ? 7 : 3, Math.floor(h.qi / 11)); i++) qi.push(`M${n1(x + g.float(-0.62, 0.62))} ${n1(y + g.float(-0.62, 0.62))}h0.01`); }
  }
  const roads: Record<string, string[]> = {};
  for (const r of mind.roads) {
    let d = '', pen0 = false; for (const k of r.path) { const { q, r: rr } = parseKey(k), p = hexXY(q, rr); if (hits(box, p.x, p.y, 3)) { d += `${pen0 ? 'L' : 'M'}${n1(p.x)} ${n1(p.y)}`; pen0 = true; } else pen0 = false; }
    if (d) (roads[r.s === 'seen' ? (r.grade === 'highway' ? 'highway' : 'road') : 'road-told'] ??= []).push(d);
  }
  const layers: Layer[] = [], put = (id: string, d: string[] | undefined): void => { if (d?.length) layers.push({ id, d: d.join('') }); };
  for (const k of ['open', 'field', 'dry', 'marsh', 'wood', 'hill', 'high', 'water']) put(`wash-${k}`, wash[k]);
  put('told', told); put('grid', grid); put('river', rivers); put('furrow', pen.furrow.stroke); put('wave', pen.wave.stroke); put('reed', pen.reed.stroke);
  for (const k of ['highway', 'road', 'road-told']) put(k, roads[k]);
  put('tree-fill', pen.tree.fill); put('tree', pen.tree.stroke); put('ridge-fill', pen.ridge.fill); put('ridge', pen.ridge.stroke); put('qi', qi);
  put('edge', [`M${n1(full.x)} ${n1(full.y)}h${n1(full.w)}v${n1(full.h)}h${n1(-full.w)}Z`]);
  const marks = Object.values(mind.places).flatMap((k): Mark[] => { const p = hexXY(k.q, k.r); return hits(box, p.x, p.y) ? [{ id: k.id, kind: k.kind, name: k.name, ...p, q: k.q, r: k.r, seen: k.s === 'seen', big: ['city', 'town', 'outpost', 'hall', 'sect'].includes(k.kind) }] : []; }).sort((a, b) => Number(a.big) - Number(b.big) || a.y - b.y);
  return { scale, box, full, layers, marks, labels: [], you: mind.here ? hexXY(mind.here.q, mind.here.r) : null, note: null };
}

/** Follow a level through a field and join the pieces into long brush lines. */
function contour(f: (x: number, y: number) => number, level: number, box: Box, step: number, close: boolean, keep: (x: number, y: number) => boolean = () => true): string {
  const nx = Math.ceil(box.w / step), ny = Math.ceil(box.h / step), at: number[] = [];
  const edge = (i: number, j: number): boolean => close && (i === 0 || j === 0 || i === nx || j === ny);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) at.push(edge(i, j) ? level - 1 : f(box.x + i * step, box.y + j * step));
  const v = (i: number, j: number): number => at[j * (nx + 1) + i] as number, next = new Map<string, [number, number][]>(), starts: [number, number][] = [];
  const cut = (i: number, j: number, k: number, l: number): [number, number] => { const a = v(i, j), b = v(k, l), t = clamp((level - a) / (b - a || 1), 0, 1); return [Math.round((box.x + (i + (k - i) * t) * step) * 1000) / 1000, Math.round((box.y + (j + (l - j) * t) * step) * 1000) / 1000]; };
  const add = (a: [number, number], b: [number, number]): void => { if (!keep(a[0], a[1])) return; const k = `${a[0]},${a[1]}`, l = next.get(k); if (l) l.push(b); else next.set(k, [b]); starts.push(a); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const tl = v(i, j) > level, tr = v(i + 1, j) > level, br = v(i + 1, j + 1) > level, bl = v(i, j + 1) > level, code = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
    if (code === 0 || code === 15) continue;
    const T = (): [number, number] => cut(i, j, i + 1, j), R = (): [number, number] => cut(i + 1, j, i + 1, j + 1), B = (): [number, number] => cut(i, j + 1, i + 1, j + 1), L = (): [number, number] => cut(i, j, i, j + 1);
    // Land is always kept on the right of the brush.
    switch (code) { case 1: add(B(), L()); break; case 2: add(R(), B()); break; case 3: add(R(), L()); break; case 4: add(T(), R()); break; case 5: add(T(), L()); add(B(), R()); break; case 6: add(T(), B()); break; case 7: add(T(), L()); break; case 8: add(L(), T()); break; case 9: add(B(), T()); break; case 10: add(L(), B()); add(R(), T()); break; case 11: add(R(), T()); break; case 12: add(L(), R()); break; case 13: add(B(), R()); break; case 14: add(L(), B()); break; }
  }
  // Lines that were broken off must be picked up at their real beginning, or they come out as crumbs.
  const entered = new Set<string>(); for (const l of next.values()) for (const p of l) entered.add(`${p[0]},${p[1]}`);
  const heads = starts.filter((p) => !entered.has(`${p[0]},${p[1]}`)), out: string[] = [];
  for (const s of [...heads, ...starts]) {
    let here = s, list = next.get(`${here[0]},${here[1]}`); if (!list?.length) continue;
    const pts: [number, number][] = [here];
    while (list?.length) { here = list.pop() as [number, number]; pts.push(here); list = next.get(`${here[0]},${here[1]}`); }
    if (pts.length < 4) continue;
    let d = `M${n1(pts[0]![0])} ${n1(pts[0]![1])}`; for (let i = 1; i < pts.length - 1; i++) { const a = pts[i]!, b = pts[i + 1]!; d += `Q${n1(a[0])} ${n1(a[1])} ${n1((a[0] + b[0]) / 2)} ${n1((a[1] + b[1]) / 2)}`; }
    const z = pts[pts.length - 1]!; out.push(`${d}L${n1(z[0])} ${n1(z[1])}${close ? 'Z' : ''}`);
  }
  return out.join('');
}

export const REALM_BOX: Box = { x: -2, y: -2, w: MW + 4, h: MH + 4 };
/** The whole realm as a bought map shows it: right about the mountains, vaguer about everything that moves. */
export function realmSheet(mind: CharacterKnowledge, seed: string, m: Macro, ground: Ground, box: Box): Sheet {
  const home = { x: (ground.col0 + RW / 2) / CELL, y: (ground.row0 + RH / 2) / CELL }, level = mind.realmMap, base = { scale: 'realm' as const, box, full: REALM_BOX, marks: [] as Mark[] };
  const homeRect = `M${n1(ground.col0 / CELL)} ${n1(ground.row0 / CELL)}h${n1(RW / CELL)}v${n1(RH / CELL)}h${n1(-RW / CELL)}Z`, at = mind.here ? hexXY(mind.here.q, mind.here.r) : null;
  const you = at ? { x: at.x / S3 / CELL, y: at.y / 1.5 / CELL } : null, homeLabel: Label = { text: ground.name, x: home.x, y: ground.row0 / CELL - 1.2, kind: 'home' };
  if (level === 0) return { ...base, layers: [{ id: 'home', d: homeRect }], labels: [homeLabel], you, note: 'You have never seen a map of the realm. Merchants sell route maps in towns, and the prefecture has an old gazetteer. For now, this is everything: one square, and the rest is what people say.' };
  // Coasts drift by some tens of li: somebody paced them, once.
  const drift = new NoiseField(seed, 'cartographer'), k = level === 2 ? 1.1 : 2.6, warp = (x: number, y: number): [number, number] => [x + (drift.fbm(x / 14, y / 14, 2) - 0.5) * k * 2, y + (drift.fbm(x / 14 + 50, y / 14, 2) - 0.5) * k * 2];
  // Past the last row of the survey the land simply goes on; the paper ends, not the country.
  const elev = (x: number, y: number): number => { const [a, b] = warp(clamp(x, 0, MW - 1), clamp(y, 0, MH - 1)); return sample(m.elev, clamp(a, 0, MW - 1.01), clamp(b, 0, MH - 1.01)); };
  const step = clamp(box.w / 110, 0.35, 1), inBox = (x: number, y: number): boolean => hits(box, x, y, 1.5), layers: Layer[] = [], labels: Label[] = [], put = (id: string, d: string): void => { if (d) layers.push({ id, d }); };
  const reach = (x: number, y: number): number => { const r = 27 + drift.fbm(x / 9 + 90, y / 9, 3) * 16, dx = x - home.x, dy = y - home.y; return r * r - dx * dx - dy * dy; }, known = (x: number, y: number): boolean => level === 2 || reach(x, y) > 0;
  const surveyed = (x: number, y: number): boolean => x > 0.5 && y > 0.5 && x < MW - 1.5 && y < MH - 1.5 && known(x, y), lit = (x: number, y: number): number => (known(x, y) ? elev(x, y) : -1);
  put('land', contour(lit, 0, box, step, true)); put('coast', contour(elev, 0, box, step, false, surveyed)); put('upland', contour(lit, 0.62, box, step, true));
  const rivers: Record<string, string> = { big: '', mid: '', small: '' };
  for (const r of m.rivers) {
    const wide = Math.max(...r.points.map((p) => p.flow)), key = wide > 420 ? 'big' : wide > 170 ? 'mid' : 'small'; let on = false, prev: { x: number; y: number } | null = null, d = '';
    for (const p of r.points) { if (inBox(p.x, p.y) && surveyed(p.x, p.y)) { const g = p; if (!on) d += `M${n1(g.x)} ${n1(g.y)}`; else if (prev) d += `Q${n1(prev.x)} ${n1(prev.y)} ${n1((prev.x + g.x) / 2)} ${n1((prev.y + g.y) / 2)}`; on = true; prev = g; } else { on = false; prev = null; } }
    rivers[key] += d;
  }
  put('stream', rivers.small as string); put('river', rivers.mid as string); put('great-river', rivers.big as string);
  // Mountains: one brush mark every couple of cells of high ground.
  let ridge = '', ridgeFill = ''; const gap = box.w > 60 ? 2.4 : box.w > 30 ? 1.7 : 1.2;
  for (let y = Math.max(0, Math.floor(box.y / gap)) * gap; y < Math.min(MH, box.y + box.h); y += gap) for (let x = Math.max(0, Math.floor(box.x / gap)) * gap; x < Math.min(MW, box.x + box.w); x += gap) {
    const g = rngOf(seed, 'realm-ridge', Math.round(x / gap), Math.round(y / gap), Math.round(gap * 10)), cx = x + g.float(-0.4, 0.4) * gap, cy = y + g.float(-0.35, 0.35) * gap, e = elev(cx, cy); if (e < 0.72 || !known(cx, cy)) continue;
    const w = gap * (0.3 + (e - 0.72) * 0.9), t = w * (1.1 + (e - 0.72) * 2.2), lean = g.float(-0.15, 0.15) * w, arc = `M${n1(cx - w)} ${n1(cy)}Q${n1(cx - w * 0.4)} ${n1(cy - t * 0.5)} ${n1(cx + lean)} ${n1(cy - t)}Q${n1(cx + w * 0.5)} ${n1(cy - t * 0.45)} ${n1(cx + w)} ${n1(cy)}`;
    ridge += arc; ridgeFill += `${arc}Z`;
  }
  put('ridge-fill', ridgeFill); put('ridge', ridge);
  if (level === 2) {
    // Cut the corners off the survey squares, so that a border is walked and not stepped.
    let border = ''; const own = (x: number, y: number): number => m.province[cell(x, y)] as number;
    for (let y = Math.max(0, Math.floor(box.y)); y < Math.min(MH - 1, box.y + box.h); y++) for (let x = Math.max(0, Math.floor(box.x)); x < Math.min(MW - 1, box.x + box.w); x++) {
      const a = own(x, y), b = own(x + 1, y), c = own(x + 1, y + 1), d = own(x, y + 1), cut = (p: number, q: number): boolean => p >= 0 && q >= 0 && p !== q;
      const on = [cut(a, b) ? [x + 0.5, y] : null, cut(b, c) ? [x + 1, y + 0.5] : null, cut(c, d) ? [x + 0.5, y + 1] : null, cut(d, a) ? [x, y + 0.5] : null].filter((p): p is number[] => !!p);
      if (on.length === 2) border += `M${on[0]!.join(' ')}L${on[1]!.join(' ')}`; else for (const p of on) border += `M${p.join(' ')}L${x + 0.5} ${y + 0.5}`;
    }
    put('border', border);
    for (const p of m.provinces) if (inBox(p.seat.x, p.seat.y)) labels.push({ text: p.name, x: p.seat.x, y: p.seat.y, kind: 'province' });
    if (box.w < 70) for (const p of m.peaks) if (inBox(p.x, p.y)) labels.push({ text: p.name, x: p.x, y: p.y + 1.1, kind: 'peak' });
  }
  put('home', homeRect); labels.push(homeLabel);
  return { ...base, layers, labels, you, note: level === 1 ? 'A merchant’s map. It is careful about roads near home, and after that it is mostly decoration. The prefecture sells a gazetteer of the whole realm.' : 'The old gazetteer. Forty years out of date: the mountains can be trusted, the borders cannot.' };
}

export interface HexNote { q: number; r: number; known: 0 | 1 | 2; ground: string; lines: string[]; place: string | null; route: { d: string; watches: number; text: string } | null }
/** What you could say about one hex, if somebody asked. */
export function hexNote(mind: CharacterKnowledge, q: number, r: number, route: { path: string[]; watches: number } | null, now: number): HexNote {
  const h = mind.hexes[keyOf(q, r)], lines: string[] = [], place = Object.values(mind.places).find((p) => p.q === q && p.r === r) ?? null;
  if (!h) lines.push('Nobody has told you anything about this. It is blank paper.');
  else {
    lines.push(h.s === 1 ? 'You have only been told, or seen it from a long way off.' : now - h.t < DAY * 60 ? 'You have stood here, or near enough.' : 'You stood here once. It may have changed.');
    if (h.road) lines.push('A road runs through it.'); if (h.river) lines.push('There is water, going somewhere.');
    if (h.qi !== null) lines.push(`The [[term:qi|qi]] is ${h.qi < 12 ? 'dead' : h.qi < 24 ? 'thin' : h.qi < 40 ? 'steady' : h.qi < 58 ? 'rich' : 'dense enough to taste'} (${h.qi}).`);
    if (CROSSING[h.terrain] >= 90) lines.push('You cannot walk on it.');
  }
  if (place && place.s !== 'seen') lines.push(`You know of it from ${place.source}.`);
  const days = route ? route.watches / DAY : 0, text = !route ? '' : days < 1 ? 'less than a day' : days < 1.6 ? 'about a day' : `about ${Math.round(days)} days`;
  return { q, r, known: h?.s ?? 0, ground: h ? TERRAIN_NAMES[h.terrain] : 'blank paper', lines, place: place?.id ?? null, route: route ? { d: route.path.map((k, i) => { const x = parseKey(k), p = hexXY(x.q, x.r); return `${i ? 'L' : 'M'}${n1(p.x)} ${n1(p.y)}`; }).join(''), watches: route.watches, text } : null };
}

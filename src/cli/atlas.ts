import { keyOf, toOffset, fromOffset } from '../core/kernel/hex.ts';
import { MH, MW, cell } from '../core/world/macro.ts';
import type { Terrain } from '../core/world/region.ts';
import { worldOf } from '../core/world/region.ts';

const arg = (name: string, fallback: string): string => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] ?? fallback : fallback; };
const seed = arg('seed', 'returning-dust');
const t0 = performance.now();
const w = worldOf(seed);
const ms = performance.now() - t0;
const { macro: m, region: r } = w;
const GLYPH: Record<Terrain, string> = { sea: '~', lake: 'o', plain: '.', farmland: ':', forest: 't', bamboo: '|', hills: 'n', mountain: '^', peak: 'A', marsh: '%', steppe: ',', desert: '_' };

for (let y = 0; y < MH; y += 3) {
  let line = '';
  for (let x = 0; x < MW; x++) {
    const e = m.elev[cell(x, y)] as number;
    const home = x * 4 >= r.col0 && x * 4 < r.col0 + r.w && y * 4 >= r.row0 - 8 && y * 4 < r.row0 + r.h;
    line += home ? '#' : e < 0 ? ' ' : (m.flow[cell(x, y)] as number) > 24 ? '~' : e > 0.88 ? 'A' : e > 0.7 ? '^' : e > 0.5 ? 'n' : (m.rain[cell(x, y)] as number) < 0.2 ? '_' : '.';
  }
  console.log(line);
}
console.log(`\n${Math.round(m.landKm2 / 1e5) / 10} million km2 of land, ${m.provinces.length} provinces, ${m.rivers.length} rivers, ${m.leys.length} ley-lines, built in ${Math.round(ms)} ms`);
console.log(`Home: ${r.name}, ${m.provinces[r.province]?.name} province, on the ${r.river}. Highest qi ${r.maxQi}\n`);
const at = new Map([...r.settlements.map((s) => [keyOf(s.q, s.r), s.kind === 'hall' ? 'H' : s.kind === 'sect' ? 'S' : s.kind[0]?.toUpperCase() ?? '?'] as const), ...r.sites.map((s) => [keyOf(s.q, s.r), '*'] as const)]);
for (let row = r.row0; row < r.row0 + r.h; row++) {
  let line = row % 2 ? ' ' : '';
  for (let col = r.col0; col < r.col0 + r.w; col++) {
    const { q, r: rr } = fromOffset(col, row);
    const h = w.hex(q, rr);
    line += `${at.get(keyOf(q, rr)) ?? (h.river ? '~' : h.road ? '-' : GLYPH[h.terrain])} `;
  }
  console.log(line);
}
for (const s of r.settlements) { const o = toOffset(s); console.log(`${s.id.padEnd(4)}${s.kind.padEnd(9)}${s.name.padEnd(28)}${s.pop} people, qi ${w.hex(s.q, s.r).qi}, at ${o.col - r.col0},${o.row - r.row0}`); }
for (const s of r.sites) console.log(`${s.id.padEnd(4)}${s.kind.padEnd(12)}${s.name}, qi ${w.hex(s.q, s.r).qi}`);

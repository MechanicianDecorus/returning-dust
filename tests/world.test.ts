import { describe, expect, it } from 'vitest';
import { DOCTRINES } from '../src/core/data/doctrines.ts';
import { distance, keyOf, neighbours, parseKey } from '../src/core/kernel/hex.ts';
import { hashText } from '../src/core/kernel/rng.ts';
import { MONTH } from '../src/core/kernel/time.ts';
import { factionMight, members, weighPolicies } from '../src/core/sim/faction.ts';
import { genesis } from '../src/core/sim/genesis.ts';
import { checkInvariants } from '../src/core/sim/invariants.ts';
import { worldMonth } from '../src/core/sim/tick.ts';
import { MH, MW, REALM_COLS, REALM_ROWS, buildMacro } from '../src/core/world/macro.ts';
import { CROSSING, RH, RW, buildWorld } from '../src/core/world/region.ts';

const SEEDS = ['one', 'two', 'cold-lamp-7', 'plum'];
describe('the realm', () => {
  it('is the size it claims, and only the coarse sheet of it is ever built', () => { expect(REALM_COLS * REALM_ROWS).toBeGreaterThan(190000); const m = buildMacro('one'); expect(m.elev.length).toBe(MW * MH); expect(m.provinces.length).toBeGreaterThan(8); expect(m.rivers.length).toBeGreaterThan(10); });
  it('is the same for the same word', () => { const h = (s: string): string => hashText(JSON.stringify([[...buildMacro(s).elev], buildMacro(s).provinces])); expect(h('one')).toBe(h('one')); expect(h('one')).not.toBe(h('two')); });
});
describe.each(SEEDS)('the prefecture of %s', (seed) => {
  const w = buildWorld(seed), r = w.region, kinds = (k: string): number => r.settlements.filter((s) => s.kind === k).length;
  it('has a seat, towns, villages, soldiers, a hall and a sect', () => { expect(r.hexes.size).toBe(RW * RH); expect(kinds('city')).toBe(1); expect(kinds('outpost')).toBe(1); expect(kinds('town')).toBeGreaterThanOrEqual(2); expect(kinds('village')).toBeGreaterThanOrEqual(4); expect(kinds('hall')).toBeGreaterThanOrEqual(1); expect(kinds('sect')).toBe(1); expect(r.sites.length).toBeGreaterThan(12); });
  it('puts nothing in the water and no two things in one place', () => { const at = new Set<string>(); for (const p of [...r.settlements, ...r.sites]) { const h = r.hexes.get(keyOf(p.q, p.r))!; expect(CROSSING[h.terrain]).toBeLessThan(90); expect(at.has(keyOf(p.q, p.r))).toBe(false); at.add(keyOf(p.q, p.r)); } });
  it('joins its settlements by unbroken roads', () => {
    const near = new Map<string, Set<string>>(), join = (a: string, b: string): void => { (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b); };
    for (const x of r.roads) { join(x.a, x.b); join(x.b, x.a); for (let i = 1; i < x.path.length; i++) expect(distance(parseKey(x.path[i - 1]!), parseKey(x.path[i]!))).toBe(1); }
    const seen = new Set<string>([r.settlements.find((s) => s.kind === 'city')!.id]); for (const a of seen) for (const b of near.get(a) ?? []) seen.add(b); expect(seen.size).toBeGreaterThanOrEqual(r.settlements.length - 1);
  });
  it('has rivers that go somewhere and never come back', () => { for (const h of r.hexes.values()) { let k: string | null = keyOf(h.q, h.r), n = 0; const seen = new Set<string>(); while (k) { expect(seen.has(k)).toBe(false); seen.add(k); const x = r.hexes.get(k); const next: string | null = x?.river && x.river !== k ? x.river : null; if (next) expect(neighbours(x!).some((y) => keyOf(y.q, y.r) === next)).toBe(true); k = next; if (++n > 2000) throw new Error('a river without end'); } } });
});
describe('the living world', () => {
  it('begins the same way every time', () => { expect(hashText(JSON.stringify(genesis('one', 'free', 3).s))).toBe(hashText(JSON.stringify(genesis('one', 'free', 3).s))); });
  it('has houses that want different things for reasons that can be read', () => {
    const c = genesis('two', 'free', 4), fs = Object.values(c.s.truth.factions).filter((f) => f.ended === null); expect(new Set(fs.map((f) => f.doctrine)).size).toBe(fs.length); for (const f of fs) { expect(DOCTRINES[f.doctrine]).toBeDefined(); expect(members(c, f).length).toBeGreaterThan(3); expect(factionMight(c, f)).toBeGreaterThan(0); }
    const f = fs[0]!, before = weighPolicies(c, f, 60); expect(before[0]!.why).toMatchObject({ creed: expect.any(Number), people: expect.any(Number), need: expect.any(Number) });
    // Change nothing but the people, and the house changes its mind.
    for (const n of members(c, f)) Object.assign(n.nature, { mercy: -1, honour: -1, greed: 1, ambition: 1, wrath: 1 }); const cruel = weighPolicies(c, f, 60).find((x) => x.policy === 'raid')!.score;
    for (const n of members(c, f)) Object.assign(n.nature, { mercy: 1, honour: 1, greed: -1, ambition: -1, wrath: -1 }); const kind = weighPolicies(c, f, 60).find((x) => x.policy === 'raid')!.score; expect(cruel).toBeGreaterThan(kind + 0.3);
  });
  it.each(['a', 'b', 'c'])('holds together for fifty years without anybody watching (%s)', (seed) => { const c = genesis(`soak-test-${seed}`), m0 = c.s.t / MONTH, size0 = JSON.stringify(c.s).length; for (let m = m0 + 1; m <= m0 + 600; m++) { c.s.t = m * MONTH; worldMonth(c, m); if (m % 24 === 0) expect(checkInvariants(c)).toEqual([]); } expect(JSON.stringify(c.s).length).toBeLessThan(Math.max(500_000, size0 * 4)); });
});

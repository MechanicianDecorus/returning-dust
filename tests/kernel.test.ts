import { describe, expect, it } from 'vitest';
import { distance, fromOffset, neighbours, toOffset } from '../src/core/kernel/hex.ts';
import { Rng, rngOf } from '../src/core/kernel/rng.ts';
import { DAY, MONTH, YEAR, moment, ordinal, words } from '../src/core/kernel/time.ts';
import { weave } from '../src/core/prose/grammar.ts';
import { hexXY, xyHex } from '../src/core/view/maps.ts';

describe('addressed chance', () => {
  it('gives the same roll at the same address, whoever asks and whenever', () => { const a = rngOf('s', 'x', 1).next(); rngOf('s', 'y', 9).next(); expect(rngOf('s', 'x', 1).next()).toBe(a); expect(rngOf('s', 'x', 2).next()).not.toBe(a); });
  it('does not confuse neighbouring addresses', () => { const seen = new Set<number>(); for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) seen.add(rngOf('s', i, j).next()); expect(seen.size).toBe(1600); expect(rngOf('a', 'bc').next()).not.toBe(rngOf('ab', 'c').next()); });
  it('is even', () => { const g: Rng = rngOf('even'), bins = Array<number>(10).fill(0); for (let i = 0; i < 20000; i++) { const k = Math.floor(g.next() * 10); bins[k] = bins[k]! + 1; } for (const b of bins) expect(Math.abs(b - 2000)).toBeLessThan(220); });
});
describe('hexes', () => {
  it('survive every conversion', () => { for (let q = -20; q < 20; q += 3) for (let r = -20; r < 20; r += 3) { const o = toOffset({ q, r }); expect(fromOffset(o.col, o.row)).toEqual({ q, r }); const p = hexXY(q, r); expect(xyHex(p.x + 0.3, p.y - 0.3)).toEqual({ q, r }); } });
  it('have six neighbours at distance one', () => { const n = neighbours({ q: 3, r: -2 }); expect(n).toHaveLength(6); for (const x of n) expect(distance(x, { q: 3, r: -2 })).toBe(1); });
});
describe('time', () => {
  it('counts watches', () => { expect(MONTH).toBe(30 * DAY); expect(YEAR).toBe(12 * MONTH); const m = moment(YEAR * 3 + MONTH * 4 + DAY * 9 + 2); expect(m).toMatchObject({ month: 5, day: 10, watch: 'dusk', season: 'summer' }); });
  it('can say numbers', () => { expect(words(21)).toBe('twenty-one'); expect(ordinal(12)).toBe('twelfth'); });
});
it('prose is woven the same way twice, and completely', () => { const t = '{a|b{c|d}} $who {e|f}', one = weave(rngOf('p'), t, { who: 'you' }); expect(weave(rngOf('p'), t, { who: 'you' })).toBe(one); expect(one).not.toMatch(/[{}|$]/); });

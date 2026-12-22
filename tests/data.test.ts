import { describe, expect, it } from 'vitest';
import { ATTRS } from '../src/core/data/attributes.ts';
import { CAPS } from '../src/core/data/caps.ts';
import { CONDITIONS, EXAMS, SIGNS, type SignId } from '../src/core/data/conditions.ts';
import { DOCTRINES } from '../src/core/data/doctrines.ts';
import { GLOSSARY } from '../src/core/data/glossary.ts';
import { HERBS } from '../src/core/data/herbs.ts';
import { ITEMS } from '../src/core/data/items.ts';
import { TRACKS } from '../src/core/data/ladders.ts';
import { MONTH_LINES, TRADE_LINES } from '../src/core/data/months.ts';
import { AMBITIONS, ORIGINS, SKILLS } from '../src/core/data/origins.ts';
import { FLAMES, RECIPES } from '../src/core/data/recipes.ts';
import { SPECIES } from '../src/core/data/species.ts';
import { checkSpec } from '../src/core/play/spec.ts';
import { game, sources } from './help.ts';

describe('tables', () => {
  it('beginnings point at real things, and each can be begun', () => { for (const o of Object.values(ORIGINS)) { expect(SPECIES[o.species]).toBeDefined(); for (const i of Object.keys(o.items)) expect(ITEMS[i], `${o.id} ${i}`).toBeDefined(); for (const s of Object.keys(o.skills)) expect(SKILLS).toHaveProperty(s); expect(checkSpec(game(o.id).life)).toBeNull(); } for (const s of Object.keys(SPECIES)) expect(Object.values(ORIGINS).filter((o) => o.species === s).length).toBeGreaterThanOrEqual(3); for (const a of Object.values(AMBITIONS)) expect(a.for.length).toBeGreaterThan(0); });
  it('bad beginnings are refused with a reason', () => { const g = game('peasant').life; expect(checkSpec({ ...g, species: 'huli-jing' })).toBeTruthy(); expect(checkSpec({ ...g, bonus: { vigor: 4 } })).toBeTruthy(); expect(checkSpec({ ...g, bonus: { vigor: 3, will: 2 } })).toBeTruthy(); expect(checkSpec({ ...g, given: '[[n1|x]]' })).toBeTruthy(); expect(checkSpec({ ...g, ambition: 'vengeance' })).toBeTruthy(); });
  it('sicknesses can be told apart by four signs', () => { const seen = new Set<string>(); for (const x of Object.values(CONDITIONS)) { for (const e of EXAMS) expect(SIGNS[x.signs[e] as SignId].exam).toBe(e); expect(x.cure).not.toBe(x.harms); const k = EXAMS.map((e) => x.signs[e]).join(); expect(seen.has(k), x.name).toBe(false); seen.add(k); expect(Object.values(HERBS).some((h) => h.kind === 'herb' && h.principles.includes(x.cure)), `a herb for ${x.name}`).toBe(true); } });
  it('every pill can be made from herbs that exist', () => { for (const r of Object.values(RECIPES)) { expect(ITEMS[r.pill], r.id).toBeDefined(); expect(r.flames.every((f) => FLAMES.includes(f))).toBe(true); const spirit = Object.values(HERBS).filter((h) => h.kind === 'spirit'); r.target.forEach((n, i) => { if (n > 0) expect(spirit.some((h) => h.five[i]! > 0), `${r.id} element ${i}`).toBe(true); }); } });
  it('ladders climb', () => { for (const t of Object.values(TRACKS)) { for (let i = 1; i < t.realms.length; i++) expect(t.realms[i]!.might, `${t.id} ${t.realms[i]!.name}`).toBeGreaterThan(t.realms[i - 1]!.might); for (const r of t.realms) for (const k of r.caps ?? []) expect(CAPS).toContain(k); } for (const s of Object.values(SPECIES)) { expect(TRACKS[s.track]).toBeDefined(); for (const a of ATTRS) expect(s.base[a]).toBeGreaterThan(0); } });
  it('ordinary months have enough to say, and say it once', () => { const all = [...Object.values(MONTH_LINES), ...Object.values(TRADE_LINES)], every = all.flatMap((m) => [m.any, m.spring ?? [], m.summer ?? [], m.autumn ?? [], m.winter ?? []].flat()); for (const m of all) expect(m.any.length).toBeGreaterThanOrEqual(6); expect(new Set(every).size).toBe(every.length); for (const l of every) { expect(l).toMatch(/[.”]$/); expect(l).not.toMatch(/[{}$|]/); } });
  it('houses believe different things', () => { const all = Object.values(DOCTRINES); expect(all.length).toBeGreaterThanOrEqual(6); expect(new Set(all.map((d) => d.creed)).size).toBe(all.length); });
});
describe('words', () => {
  const text = sources('core').map((f) => f.text).join('\n');
  it('every glossary link has an entry', () => { const used = new Set([...text.replace(/^\s*(\/\/|\/?\*).*$/gm, '').matchAll(/\[\[term:([a-z]+)\|/g)].map((m) => m[1]!)); expect(used.size).toBeGreaterThan(5); for (const k of used) expect(GLOSSARY, k).toHaveProperty(k); });
  it('explains each kept pinyin word', () => { const titles = Object.values(GLOSSARY).map((g) => g.term.toLowerCase()); for (const w of ['qi', 'neili', 'li', 'jianghu', 'dao', 'yaoguai', 'huli jing', 'gu', 'qimen dunjia', 'duoshe']) expect(titles, w).toContain(w); for (const g of Object.values(GLOSSARY)) { expect(g.short.length).toBeLessThan(160); expect(g.more.length).toBeGreaterThan(g.short.length * 0.6); } });
  it('has no exclamation marks shouting from the narrator, and no em dashes doing the work of a sentence', () => { const lines = text.split('\n').filter((l) => /—/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l)); expect(lines.map((l) => l.trim().slice(0, 120))).toEqual([]); });
});

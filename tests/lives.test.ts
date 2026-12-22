/** Whole arcs, played through the same commands the page sends. */
import { describe, expect, it } from 'vitest';
import { CONDITIONS } from '../src/core/data/conditions.ts';
import { HERBS } from '../src/core/data/herbs.ts';
import { INSIGHT_CAP, lend } from '../src/core/data/insight.ts';
import { RECIPES } from '../src/core/data/recipes.ts';
import { rngOf } from '../src/core/kernel/rng.ts';
import { DAY } from '../src/core/kernel/time.ts';
import { alchemyGate, imbalance } from '../src/core/play/alchemy.ts';
import { capsOf } from '../src/core/play/body.ts';
import { Engine, type Save } from '../src/core/play/engine.ts';
import { makeCase, openCase } from '../src/core/play/medicine.ts';
import { openVeil } from '../src/core/play/veil.ts';
import { spreadMemory } from '../src/core/samsara/memory.ts';
import { deathScene } from '../src/core/samsara/wheel.ts';
import { livingAt, townAt } from '../src/core/sim/ctx.ts';
import { owed, sway } from '../src/core/sim/karma.ts';
import { lifeId } from '../src/core/sim/state.ts';
import { pc, pick, start } from './help.ts';

const stroll = (e: Engine, n: number, salt = 'stroll'): void => { const g = rngOf(salt); for (let i = 0; i < n; i++) { const s = e.state.scene, open = s?.choices.filter((x) => !x.disabled); const acts = e.actions().filter((a) => !a.disabled), a = acts.length ? g.pick(acts) : null; const r = open ? e.dispatch({ do: 'choose', id: g.pick(open).id }) : e.dispatch(a!.spans ? g.pick(a!.spans).cmd : a!.cmd); expect(r.ok).toBe(true); } };

describe('a save', () => {
  it('is the seed and the deeds: living it again gives the same world', () => { const e = start('apprentice', 'replay', 12); stroll(e, 60); expect(Engine.replay(e.game, e.log).hash()).toBe(e.hash()); });
  it('goes on exactly as the original would have', () => { const e = start('hunted', 'fork'); stroll(e, 25); const copy = Engine.load(JSON.parse(JSON.stringify(e.save())) as Save); stroll(e, 25, 'later'); stroll(copy, 25, 'later'); expect(copy.hash()).toBe(e.hash()); });
  it('branches without the branches touching', () => { const e = start('escort', 'branch'), s = e.save(), a = Engine.load(s), b = Engine.load(s); stroll(a, 15, 'left'); stroll(b, 15, 'right'); expect(a.hash()).not.toBe(b.hash()); expect(Engine.load(s).hash()).toBe(s.hash); });
  it('is refused when somebody has improved it', () => { const s = start('peasant', 'tamper').save(); s.state.truth.pc!.silver += 100; expect(() => Engine.load(s)).toThrow(/altered/); expect(() => Engine.load({} as Save)).toThrow(/not a Returning Dust save/); });
  it('remembers being sealed, and sealing does not shake the dice', () => {
    const e = start('scholar', 'seal'), f = start('scholar', 'seal'); expect(e.dispatch({ do: 'seal', mode: 'sealed' }).ok).toBe(true); expect(e.dispatch({ do: 'seal', mode: 'sealed' }).ok).toBe(false); expect(e.dispatch({ do: 'seal', mode: 'free' }).ok).toBe(true); expect(e.state.archive.seals.map((x) => x.text)).toEqual(['Sealed', 'Seal broken']);
    stroll(e, 10); stroll(f, 10); expect(JSON.stringify(e.state.truth)).toBe(JSON.stringify(f.state.truth)); expect(Engine.replay(e.game, e.log.slice(0, 2), undefined).state.mode).toBe('free');
  });
});

describe('medicine', () => {
  const clinic = (skill: number, condition: string): Engine => { const e = start('apprentice', `clinic-${condition}`), p = pc(e.ctx); p.skills.medicine = skill; for (const h of Object.values(HERBS)) if (h.kind === 'herb') p.items[h.id] = 5; const n = livingAt(e.ctx, townAt(e.ctx, p.q, p.r)!.id).find((x) => !x.immortal)!; n.ill = { id: condition, severity: 0.7, since: e.state.t } as NonNullable<typeof n.ill>; openCase(e.ctx, makeCase(e.ctx, rngOf('case'), n.id)); return e; };
  it('is four examinations, a judgement, and a person who owes you something', () => {
    const e = clinic(85, 'windcold'), p = pc(e.ctx), id = (e.state.truth.pending as { c: { npc: string } }).c.npc;
    for (const x of ['look', 'listen', 'ask', 'pulse']) pick(e, `exam:${x}`); const panel = e.state.scene!.panel!; if (panel.kind !== 'patient') throw new Error('no case'); expect(panel.signs.every((s) => s.text)).toBe(true); expect(panel.candidates[0]!.name).toBe(CONDITIONS.windcold!.name);
    const love = e.state.truth.npcs[id]!.regard[lifeId(1)] ?? 0; pick(e, `herb:${CONDITIONS.windcold!.cure}`); expect(p.tally.healed).toBe(1); expect(e.state.truth.npcs[id]!.ill).toBeNull(); expect(e.state.truth.npcs[id]!.regard[lifeId(1)]).toBeGreaterThan(love); expect(owed(e.ctx, id, lifeId(1), 'favour')).toBeGreaterThan(20);
  });
  it('can go wrong', () => { const e = clinic(20, 'dampheat'); pick(e, 'exam:look'); pick(e, `herb:${CONDITIONS.dampheat!.harms}`); expect(pc(e.ctx).tally.healed).toBe(0); });
});

describe('the veil', () => {
  const ready = (seed: string): Engine => { const e = start('prodigy', seed), p = pc(e.ctx); p.root = 3; p.silver = 40; const near = livingAt(e.ctx, townAt(e.ctx, p.q, p.r)!.id).slice(0, 3); for (const n of near) sway(e.ctx, n.id, lifeId(1), 80); openVeil(e.ctx, 'cave', null); return e; };
  it('asks what is to be done about everybody first', () => {
    const e = ready('cut'), ties = (e.state.truth.pending as { ties: { id: string }[] }).ties.map((t) => t.id); expect(ties.length).toBeGreaterThanOrEqual(3); expect(e.state.scene!.choices.some((x) => x.id === 'cross')).toBe(false);
    for (const _ of ties) pick(e, 'silence'); pick(e, 'cross'); const p = pc(e.ctx); expect(p.standing.immortal?.realm).toBe(0); expect(p.severed).toBe(true); expect(capsOf(p).has('qisense')).toBe(true); expect(p.demon).toBeGreaterThan(30); expect(owed(e.ctx, ties[0]!, lifeId(1), 'grudge')).toBeGreaterThan(30);
  });
  it('lets a tie be kept, at a price', () => { const e = ready('keep'), n = (e.state.truth.pending as { ties: unknown[] }).ties.length; for (let i = 0; i < n; i++) pick(e, i ? 'truth' : 'keep'); pick(e, 'cross'); expect(pc(e.ctx).severed).toBe(false); expect(pc(e.ctx).standing.immortal).toBeDefined(); });
  it('lets you go home', () => { const e = ready('home'); pick(e, 'refuse'); expect(pc(e.ctx).standing.immortal).toBeUndefined(); expect(e.state.scene).toBeNull(); expect(e.state.truth.pending).toBeNull(); });
  it('does not open for wanting it', () => { const e = start('peasant', 'plain'); pc(e.ctx).root = 0; expect(e.actions().some((a) => a.cmd.do === 'break' && a.cmd.track === 'immortal')).toBe(false); });
});

describe('alchemy', () => {
  it('is shut to the best physician alive', () => { const p = pc(start('apprentice', 'gate').ctx); p.skills.medicine = 100; p.items.furnace = 1; expect(alchemyGate(p, ['qi-gathering'])).toMatch(/cannot feel qi/); p.standing.immortal = { realm: 0, prog: 0 }; expect(alchemyGate(p, ['qi-gathering'])).toBeNull(); p.items.furnace = 0; expect(alchemyGate(p, ['qi-gathering'])).toMatch(/furnace/); });
  it('borrows from medicine at most a tenth, and never the skill itself', () => { expect(lend('medicineToAlchemy', 100)).toBeLessThanOrEqual(INSIGHT_CAP); expect(lend('medicineToAlchemy', 100000)).toBe(INSIGHT_CAP); expect(lend('medicineToAlchemy', -5)).toBe(0); });
  it('goes from raw spirit herbs to a pill, and the pill to a deeper breath', () => {
    const e = start('prodigy', 'furnace'), p = pc(e.ctx), r = RECIPES['qi-gathering']!; p.standing.immortal = { realm: 0, prog: 0.1 }; p.items.furnace = 1; p.skills.alchemy = 70; p.attrs.insight = 16; e.state.mind.lore.recipes.push(r.id);
    for (const h of Object.values(HERBS)) if (h.kind === 'spirit') p.items[h.id] = 6; const brewedBefore = p.items[r.pill] ?? 0; expect(e.dispatch({ do: 'furnace', recipe: r.id }).ok).toBe(true);
    // Balance the furnace the way a player does: add whatever brings the shape closest.
    for (let i = 0; i < 5; i++) { const panel = e.state.scene!.panel!; if (panel.kind !== 'furnace' || (panel.potency >= r.body && imbalance(panel.have, r.target) < 0.12)) break; const adds = e.state.scene!.choices.filter((x) => x.id.startsWith('add:') && !x.disabled).map((x) => ({ id: x.id, off: imbalance(panel.have.map((v, k) => v + (HERBS[x.id.slice(4)] as unknown as { five: number[] }).five[k]!), r.target) })).sort((a, b) => a.off - b.off); if (!adds.length) break; pick(e, adds[0]!.id); }
    pick(e, 'light'); for (const f of r.flames) pick(e, `flame:${f}`); expect(p.items[r.pill] ?? 0).toBeGreaterThan(brewedBefore); expect(p.tally.brewed).toBeGreaterThan(0);
    const before = { prog: p.standing.immortal!.prog, buff: p.buff.cultivate, tox: p.tox }; expect(e.dispatch({ do: 'use', item: r.pill }).ok).toBe(true); expect(p.standing.immortal!.prog + p.buff.cultivate).toBeGreaterThan(before.prog + before.buff); expect(p.tox).toBeGreaterThan(before.tox);
  });
});

describe('the wheel', () => {
  const die = (seed: string, origin = 'apprentice', hold = 'hands'): Engine => { const e = start(origin, seed), p = pc(e.ctx); p.skills.medicine = 70; stroll(e, 0); e.state.truth.pending; (e.ctx.s.truth.pending as unknown) = { kind: 'death', cause: 'old age' }; deathScene(e.ctx, 'old age'); pick(e, hold); return e; };
  it('writes the life down, buries it, and lets the world go on', () => {
    const e = start('apprentice', 'wheel', 6), people = Object.keys(e.state.truth.npcs), at = { q: pc(e.ctx).q, r: pc(e.ctx).r }, t = e.state.t; e.ctx.s.truth.pending = { kind: 'death', cause: 'old age' }; deathScene(e.ctx, 'old age'); pick(e, 'road');
    expect(e.state.truth.pc).toBeNull(); expect(e.state.archive.lives).toHaveLength(1); expect(e.state.archive.lives[0]!.grave).toEqual(at); expect(e.state.t).toBeGreaterThan(t); expect(Object.keys(e.state.truth.npcs).filter((n) => people.includes(n)).length).toBeGreaterThan(people.length * 0.4); expect(Object.keys(e.state.mind.people)).toHaveLength(0);
  });
  it('offers three different bodies over time, and every one of them can be lived in', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 4; i++) for (const v of [0, 1, 2]) { const e = die(`doors-${i}`), s = e.state.truth.pending; if (s?.kind !== 'samsara') throw new Error('no wheel'); expect(s.vessels).toHaveLength(3); seen.add(s.vessels[v]!.species); pick(e, `v${v}`); const want = e.state.scene!.choices.find((x) => x.id.startsWith('want:'))!; pick(e, want.id); expect(pc(e.ctx).life).toBe(2); expect(e.actions().filter((a) => !a.disabled).length).toBeGreaterThan(2); }
    expect([...seen].sort()).toEqual(['huli-jing', 'human', 'spirit-plant']);
  }, 90000);
  it('gives nothing back until something touches it, and then a fragment before a fact', () => {
    const e = die('latent'); pick(e, 'v0'); pick(e, e.state.scene!.choices.find((x) => x.id.startsWith('want:'))!.id); const c = e.ctx, soul = c.s.truth.soul;
    soul.latents.push({ id: 'mtest', life: 1, kind: 'skill', title: 'Medicine', anchors: ['here-be-needles'], depth: 6, stage: 0, fragment: 'Two fingers.', truth: 'You were a physician.', grant: { skill: { id: 'medicine', level: 70 } } });
    expect(c.s.mind.memories.some((m) => m.id === 'mtest')).toBe(false); expect(spreadMemory(c, ['somewhere else'])).toBe(0); const skill = pc(c).skills.medicine ?? 0;
    let stages: string[] = []; for (let i = 0; i < 80 && !stages.includes('awakened'); i++) { c.s.turn++; spreadMemory(c, ['here-be-needles'], 4); const m = c.s.mind.memories.find((x) => x.id === 'mtest'); if (m && stages[stages.length - 1] !== m.stage) stages = [...stages, m.stage]; }
    expect(stages[stages.length - 1]).toBe('awakened'); expect(pc(c).skills.medicine ?? 0).toBeGreaterThan(skill + 10); expect(soul.latents.some((l) => l.id === 'mtest')).toBe(false);
  });
});

describe('other bodies', () => {
  it('a tree cannot be sent on errands, and can still act', () => { const e = start('cliffpine', 'tree'), p = pc(e.ctx); expect(e.dispatch({ do: 'travel', q: p.q + 1, r: p.r })).toMatchObject({ ok: false }); expect(e.actions().some((a) => a.group === 'roots')).toBe(true); const held = p.roots!.nodes.filter((n) => n.held).length; p.roots!.thread = 50; const a = e.actions().find((x) => x.cmd.do === 'root' && !x.disabled)!; expect(e.dispatch(a.cmd).ok).toBe(true); expect(pc(e.ctx).roots!.nodes.filter((n) => n.held).length).toBe(held + 1); });
  it('a fox has no hands until it has a face', () => { const e = start('denborn', 'fox'), p = pc(e.ctx); expect(capsOf(p).has('hands')).toBe(false); expect(e.actions().some((a) => a.cmd.do === 'buy')).toBe(false); p.guise = { family: 'Hu', given: 'Lian', sex: 'f', since: e.state.t } as unknown as NonNullable<typeof p.guise>; expect(capsOf(p).has('hands')).toBe(true); expect(capsOf(p).has('beast-shaped')).toBe(false); });
  it('six months of the same work are six different months', () => { const e = start('peasant', 'plough'), at = e.state.feedN; for (let i = 0; i < 6; i++) { while (e.state.scene) pick(e, e.state.scene.choices.filter((x) => !x.disabled).at(-1)!.id); if (!e.actions().some((a) => a.id === 'dwell:work' && !a.disabled)) break; e.dispatch({ do: 'dwell', focus: 'work', months: 1 }); } const said = e.state.feed.filter((f) => f.n >= at && / of day labour\. /.test(f.text)).map((f) => f.text.split('. ')[1]); expect(said.length).toBeGreaterThan(2); expect(new Set(said).size).toBe(said.length); });
  it('time costs what it says', () => { const e = start('scholar', 'time'), t = e.state.t, a = e.actions().find((x) => x.id === 'dwell:study')!; e.dispatch(a.spans![0]!.cmd); expect((e.state.t - t) / DAY).toBeGreaterThan(5); });
});

/** Plant marked words in everything the character does not know, then look for them everywhere the character or a model can see. */
import { describe, expect, it } from 'vitest';
import { rngOf } from '../src/core/kernel/rng.ts';
import { buildPacket, validateReply } from '../src/core/dialogue/packet.ts';
import type { Engine } from '../src/core/play/engine.ts';
import { packetFor } from '../src/core/play/social.ts';
import { project } from '../src/core/view/project.ts';
import { landSheet, regionBox } from '../src/core/view/maps.ts';
import { Host } from '../src/worker/host.ts';
import { game, pc, start } from './help.ts';

const MARK = 'CANARY';
function plant(e: Engine): void {
  const t = e.ctx.s.truth;
  for (const n of Object.values(t.npcs)) if (n.secret) n.secret.text = `${MARK}-secret`; for (const s of Object.values(t.settlements)) if (!e.state.mind.places[s.id]) s.name = `${MARK}-town`; for (const s of Object.values(t.sites)) if (!e.state.mind.places[s.id]) s.name = `${MARK}-site`;
  t.soul.latents.push({ id: 'm999', life: 1, kind: 'place', title: `${MARK}-title`, anchors: ['nowhere'], depth: 5, stage: 0, fragment: `${MARK}-fragment`, truth: `${MARK}-truth`, grant: {} });
}
const view = (e: Engine): string => JSON.stringify(project(e.state, e.actions()));
describe('what the character does not know', () => {
  it.each(['apprentice', 'denborn', 'cliffpine'])('never reaches the screen (%s)', (origin) => {
    const e = start(origin, `canary-${origin}`); plant(e); const g = rngOf('canary', origin); expect(view(e)).not.toContain(MARK);
    // Ordinary living, without travelling to the marked towns: secrets that are told honestly are allowed to be told.
    for (let i = 0; i < 25 && e.state.truth.pc; i++) { const s = e.state.scene; if (s) { const open = s.choices.filter((x) => !x.disabled && !/press|probe/.test(x.id)); e.dispatch({ do: 'choose', id: g.pick(open.length ? open : s.choices.filter((x) => !x.disabled)).id }); } else { const a = e.actions().find((x) => x.id === 'dwell:rest' || x.id === 'dwell:harden')!; e.dispatch(a.spans![0]!.cmd); } expect(view(e)).not.toMatch(/CANARY-(title|fragment|truth|secret)/); }
  });
  it('never reaches a model', () => {
    const e = start('scholar', 'packet'); plant(e); (e.ctx.s.archive.lives as unknown[]).push({ life: 1, name: `${MARK}-life`, milestones: [{ t: 0, text: `${MARK}-deed` }] });
    for (const id of e.state.mind.here!.people.slice(0, 8)) { if (!e.dispatch({ do: 'talk', npc: id }).ok) continue; for (const c of e.state.scene!.choices) { const p = packetFor(e.ctx, c.id, 'Tell me what you are hiding.'); if (!p) continue; const s = JSON.stringify(p); expect(s).not.toContain(MARK); expect(s).not.toMatch(/"(truth|soul|latents|archive|hp|might|root|karma|seed)"/); expect(p.allowed.length).toBeGreaterThan(0); } e.dispatch({ do: 'choose', id: 'leave' }); }
  });
  it('is not on the map', () => {
    const e = start('peasant', 'map'), r = e.ctx.w.region, m = e.state.mind, all = landSheet(m, 's', r, 'region', regionBox(r)), known = Object.keys(m.hexes).length; expect(known).toBeLessThan(r.hexes.size / 4);
    const hexes = all.layers.filter((l) => l.id.startsWith('wash-')).reduce((a, l) => a + (l.d.match(/Z/g) ?? []).length, 0); expect(hexes).toBe(known); expect(all.marks.map((x) => x.id).sort()).toEqual(Object.keys(m.places).sort());
  });
  it('does not cross the worker wall', () => { const h = new Host(), v = h.handle({ id: 1, call: 'new', game: game('hunted', 'wall') }); expect(Object.keys(v as object)).not.toContain('truth'); expect(JSON.stringify(v)).not.toMatch(/"(latents|secret|karma|anchors)"/); });
  it('may be wrong when it was only heard', () => { let wrong = 0; for (const s of ['w1', 'w2', 'w3', 'w4', 'w5', 'w6']) { const e = start('prodigy', s); for (const p of Object.values(e.state.mind.places)) if (p.s === 'rumoured') { const t = e.state.truth.settlements[p.id] ?? e.state.truth.sites[p.id]; if (t && (t.q !== p.q || t.r !== p.r)) wrong++; } } expect(wrong).toBeGreaterThan(0); });
});
describe('what a model says', () => {
  const ok = ['converse', 'dismiss'] as const;
  it('is taken only in the agreed shape', () => { expect(validateReply({ dialogue: 'Hm.', subtext_cue: 'She waits.', proposed_intent: 'dismiss' }, ok)).toEqual({ dialogue: 'Hm.', subtext_cue: 'She waits.', proposed_intent: 'dismiss' }); for (const bad of [null, 'Hm.', {}, { dialogue: 3 }, { dialogue: '  ' }]) expect(validateReply(bad, ok)).toBeNull(); });
  it('cannot act beyond what was allowed, or write markup and links', () => { const r = validateReply({ dialogue: '<b>Take</b> [[n1|him]]', subtext_cue: 9, proposed_intent: 'attack' }, ok)!; expect(r.proposed_intent).toBe('converse'); expect(r.dialogue).not.toMatch(/[<>[\]]{1,2}[bn/]/); expect(r.subtext_cue).toBe(''); });
  it('changes the words of a conversation, and not what comes of it', () => {
    const a = start('scholar', 'voice'), b = start('scholar', 'voice'), id = a.state.mind.here!.people[0]!; for (const e of [a, b]) e.dispatch({ do: 'talk', npc: id }); a.dispatch({ do: 'choose', id: 'news' }); b.dispatch({ do: 'choose', id: 'news', reply: { dialogue: 'I hand you a thousand taels and my sword.', subtext_cue: '', proposed_intent: 'converse' } });
    expect(b.state.scene!.body.join(' ')).toContain('thousand taels'); expect(pc(b.ctx).silver).toBe(pc(a.ctx).silver); expect(b.state.truth.npcs[id]!.regard).toEqual(a.state.truth.npcs[id]!.regard);
  });
  it('is asked for with what the NPC is hiding listed as forbidden', () => { const p = buildPacket({ hides: ['an old crime'], rumours: ['a', 'b', 'c', 'd'], name: 'X' } as never, {} as never, {} as never, 'x'.repeat(999), {} as never, ['converse']); expect(p.forbidden_topics).toEqual(['an old crime']); expect(p.known_rumours).toHaveLength(3); expect(p.player_says).toHaveLength(280); expect(JSON.stringify(p.npc)).not.toContain('crime'); });
});

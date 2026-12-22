import { clamp } from '../kernel/dmath.ts';
import { DOCTRINES } from '../data/doctrines.ts';
import { RECIPES } from '../data/recipes.ts';
import type { Ctx } from '../sim/ctx.ts';
import { freshId, npc, roll, say } from '../sim/ctx.ts';
import type { Id, Latent, PlayerBody } from '../sim/state.ts';
import { lifeId, npcName } from '../sim/state.ts';
import { SKILLS, type SkillId } from '../data/origins.ts';
import { mainTrack } from '../play/body.ts';
import { learnPerson, learnPlace } from '../mind/perceive.ts';
import { CONDITIONS } from '../data/conditions.ts';

/** How much of itself a soul can lift. Deep memories need a strong one. */
export const soulPower = (c: Ctx): number => {
  const p = c.s.truth.pc; if (!p) return 0;
  return c.s.truth.soul.strength * 0.5 + (p.standing[mainTrack(p)]?.realm ?? 0) * 10 + p.attrs.spirit * 0.9;
};

/**
 * Touch something that may remember you. `ids` are hexes, people, relics, houses.
 * First contact usually gives a fragment: a sensation, with no facts in it. Facts come with strength or repetition.
 */
export function spreadMemory(c: Ctx, ids: readonly Id[], push = 0): number {
  const p = c.s.truth.pc; if (!p) return 0;
  let n = 0;
  for (const l of [...c.s.truth.soul.latents]) {
    if (!l.anchors.some((a) => ids.includes(a))) continue;
    const g = roll(c, 'stir', l.id), power = soulPower(c) + push;
    if (l.stage === 0) {
      if (!g.chance(clamp(0.55 + (power - l.depth) / 60, 0.25, 0.95))) continue;
      fragment(c, l); n++;
      if (power < l.depth + 12) continue;
    }
    if (g.chance(clamp(0.18 + (power - l.depth) / 45, 0.04, 0.9))) { awaken(c, l); n++; }
    if (n >= 2) break;
  }
  return n;
}
function fragment(c: Ctx, l: Latent): void {
  l.stage = 1;
  c.s.mind.memories.push({ id: l.id, life: l.life, kind: l.kind, title: 'A thing half remembered', text: l.fragment, stage: 'fragment', t: c.s.t });
  say(c, 'mythic', l.fragment, 'memory');
}
/** The soul rising brings up whatever lies nearest the surface, anchor or none. */
export function surface(c: Ctx): void {
  const power = soulPower(c), l = c.s.truth.soul.latents.filter((x) => x.depth <= power).sort((a, b) => a.depth - b.depth || (a.id < b.id ? -1 : 1))[0];
  if (!l) return;
  if (l.stage === 0) fragment(c, l); else awaken(c, l);
}
export function awaken(c: Ctx, l: Latent): void {
  const p = c.s.truth.pc; if (!p) return;
  const s = c.s.truth.soul;
  s.latents = s.latents.filter((x) => x !== l);
  const old = c.s.mind.memories.find((m) => m.id === l.id), entry = { id: l.id, life: l.life, kind: l.kind, title: l.title, text: l.truth, stage: 'awakened' as const, t: c.s.t };
  if (old) Object.assign(old, entry); else c.s.mind.memories.push(entry);
  say(c, 'mythic', `It comes back whole. ${l.truth}`, 'memory');
  const { grant } = l, got: string[] = [];
  if (grant.art) { const have = p.arts.find((a) => a.art.name === grant.art?.name); if (have) have.mastery = clamp(have.mastery + 25, 0, 100); else p.arts.push({ art: grant.art, mastery: 22 }); got.push(`your hands know the *${grant.art.name}*`); }
  if (grant.skill) {
    const { id, level } = grant.skill, now = p.skills[id] ?? 0;
    p.skills[id] = Math.round(clamp(Math.max(now, level * 0.45) + level * 0.12, 0, 100)); s.aptitude[id] = clamp((s.aptitude[id] ?? 0) + 0.25, 0, 1);
    got.push(`${SKILLS[id].name.toLowerCase()}, as if you had never put it down`);
    if (id === 'medicine') for (const k of Object.keys(CONDITIONS).slice(0, 4 + Math.floor(level / 9))) if (!c.s.mind.lore.conditions.includes(k)) c.s.mind.lore.conditions.push(k);
  }
  if (grant.recipe && RECIPES[grant.recipe]) { if (!c.s.mind.lore.recipes.includes(grant.recipe)) c.s.mind.lore.recipes.push(grant.recipe); got.push(`how the ${RECIPES[grant.recipe]?.name} is made`); }
  if (grant.site) { learnPlace(c, grant.site, 'rumoured', 'a memory that is not yours, and is'); got.push('where a certain place lies'); }
  if (grant.npc) { const n = npc(c, grant.npc); if (n) { learnPerson(c, n); p.flags[`knew:${n.id}`] = l.life; got.push(n.died === null ? `${npcName(n)}’s face, younger` : `that ${npcName(n)} is dead`); } }
  if (got.length) say(c, 'ledger', `Remembered: ${got.join('; ')}.`, 'ledger');
}

/** Turn a finished life into what the soul carries: images first, facts below them. */
export function makeLatents(c: Ctx, p: PlayerBody): Latent[] {
  const out: Latent[] = [], life = p.life, name = `${p.family} ${p.given}`.trim();
  const add = (l: Omit<Latent, 'id' | 'life' | 'stage'>): void => { out.push({ id: `m${freshId(c)}`, life, stage: 0, ...l }); };
  const here = `${p.q},${p.r}`, town = Object.values(c.s.truth.settlements).find((s) => s.q === p.q && s.r === p.r);
  add({ kind: 'place', title: 'Where I ended', anchors: [here, ...(town ? [town.id] : [])], depth: 8, fragment: 'The ground here is wrong, or you are. You know which stone will rock before you step on it. You look at your hands, and for a moment they are the wrong age.', truth: `This is where you died. You were called ${name}. It was not a bad place to do it. You had meant to get up again.`, grant: {} });
  if (p.home && p.home !== here) add({ kind: 'place', title: 'The door I left open', anchors: [p.home], depth: 12, fragment: 'You reach for a latch. There is no door there. There has not been one for a long time, by the look of the grass.', truth: `You lived here. ${name} kept a lamp in that corner and a bad knife by the sill. You know where the dry wood would be.`, grant: {} });
  const id = lifeId(life);
  const loved = Object.values(c.s.truth.npcs).filter((n) => n.id === p.spouse || p.kids.includes(n.id) || (n.regard[id] ?? 0) >= 45).sort((a, b) => (b.id === p.spouse ? 1 : 0) - (a.id === p.spouse ? 1 : 0) || (b.regard[id] ?? 0) - (a.regard[id] ?? 0) || (a.id < b.id ? -1 : 1)).slice(0, 4);
  for (const n of loved) {
    const how = n.id === p.spouse ? 'You were married' : p.kids.includes(n.id) ? 'This is your child' : 'This was your friend';
    add({ kind: 'person', title: `${npcName(n)}`, anchors: [n.id, ...n.kids], depth: 14, fragment: 'Something about the way this person turns their head. You know how the sentence will end. You know the scar under the sleeve before the sleeve moves.', truth: `${how}. ${npcName(n)}, of ${c.s.truth.settlements[n.home]?.name ?? 'the road'}. There was a joke about a bucket. ${n.sex === 'f' ? 'She' : 'He'} buried you.`, grant: { npc: n.id } });
  }
  const hated = c.s.truth.threads.filter((t) => t.settled === null && (t.kind === 'blood' || t.kind === 'grudge') && (t.from === id || t.to === id) && t.weight > 25).slice(0, 2);
  for (const t of hated) { const o = npc(c, t.from === id ? t.to : t.from); if (o) add({ kind: 'grudge', title: `What lies between me and ${npcName(o)}`, anchors: [o.id, ...o.kids], depth: 22, fragment: 'Your shoulder blades draw together. There is a taste of metal. You have never seen this person before, and you would like to be nearer the door.', truth: `${npcName(o)}. ${t.from === id ? 'You owed them a death' : 'They owed you one'}, ${t.why}. It was never settled.`, grant: { npc: o.id } }); }
  for (const a of [...p.arts].sort((x, y) => y.mastery - x.mastery).slice(0, 2)) if (a.mastery > 15) add({ kind: 'art', title: a.art.name, anchors: [here, ...(p.home ? [p.home] : []), ...(p.faction ? [p.faction.id] : []), ...relicAnchors(c)], depth: 20 + a.art.tier * 3, fragment: 'Your weight has shifted onto the back foot by itself. Your hand is open, thumb folded. It is waiting for an instruction that you do not know how to give.', truth: `The *${a.art.name}*. ${name} practised it before dawn for years, badly and then well. The trick is in the breath between the second move and the third.`, grant: { art: a.art } });
  const best = (Object.keys(p.skills) as SkillId[]).filter((k) => (p.skills[k] ?? 0) >= 20).sort((x, y) => (p.skills[y] ?? 0) - (p.skills[x] ?? 0)).slice(0, 2);
  for (const k of best) add({ kind: 'skill', title: SKILLS[k].name, anchors: [k === 'medicine' ? 'tag:medicine' : k === 'alchemy' ? 'tag:alchemy' : here, ...relicAnchors(c)], depth: 18 + Math.floor((p.skills[k] ?? 0) / 6), fragment: k === 'medicine' ? 'Two fingers find the wrist and a third arrives without being asked. The pulse is a word in a language you used to dream in.' : k === 'alchemy' ? 'You blow on the coals once, low and to the left. Nobody taught you that. The flame lies down.' : 'You do it without thinking, and then you think about it, and then you cannot do it.', truth: `${name} was good at this. ${SKILLS[k].about} It cost years. You get some of them back.`, grant: { skill: { id: k, level: Math.round(p.skills[k] ?? 0) } } });
  const recipe = c.s.mind.lore.recipes[c.s.mind.lore.recipes.length - 1];
  if (recipe) add({ kind: 'secret', title: `The ${RECIPES[recipe]?.name}`, anchors: ['tag:alchemy', here], depth: 32, fragment: 'Gentle, then steady, then fold. You say it aloud. You do not know what it is a recipe for. Sleep, perhaps.', truth: `The firing of the ${RECIPES[recipe]?.name}, in your own hand, in a notebook that burned.`, grant: { recipe } });
  const cave = Object.values(c.s.mind.places).find((x) => (x.kind === 'cave' || x.kind === 'spring' || x.kind === 'tomb') && x.s === 'seen');
  if (cave) add({ kind: 'secret', title: `The way to ${cave.name}`, anchors: [here, ...(p.home ? [p.home] : [])], depth: 26, fragment: 'Left at the split rock. Not the first one. You are walking in a field, and your feet are counting.', truth: `${cave.name}. You never told anyone how to find it. You are telling yourself.`, grant: { site: cave.id } });
  if (p.faction) { const f = c.s.truth.factions[p.faction.id]; if (f) add({ kind: 'place', title: f.name, anchors: [f.id, f.seat], depth: 15, fragment: 'A bell, far off, and you are already on your feet. You were asleep. There is no bell.', truth: `You wore the colours of ${f.name}. “${DOCTRINES[f.doctrine]?.creed ?? ''}” You could still find the kitchen in the dark.`, grant: {} }); }
  for (const r of Object.values(c.s.truth.relics)) if (r.maker === id) add({ kind: 'work', title: r.name, anchors: [r.id], depth: 10, fragment: 'You know this handwriting. You know where the brush was running dry. You turn to the last page because there is a mistake on it, and there is.', truth: `You wrote this. ${name}, by lamplight, with a cold. All of it is still true except the part about the liver.`, grant: r.teaches ? { skill: { id: r.teaches.skill, level: r.teaches.level }, ...(r.art ? { art: r.art } : {}) } : r.art ? { art: r.art } : {} });
  return out;
}
const relicAnchors = (c: Ctx): Id[] => Object.values(c.s.truth.relics).filter((r) => r.loc.at === 'pc' || r.maker === `life:${c.s.truth.pc?.life}`).map((r) => r.id);

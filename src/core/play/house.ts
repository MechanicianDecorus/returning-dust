/** Belonging to something larger than a family, and what it wants for it. */
import { clamp, odds } from '../kernel/dmath.ts';
import { rngOf } from '../kernel/rng.ts';
import { DAY, YEAR } from '../kernel/time.ts';
import type { Policy } from '../data/doctrines.ts';
import { DOCTRINES, POLICIES, POLICY_INFO } from '../data/doctrines.ts';
import { RECIPES } from '../data/recipes.ts';
import type { Ctx } from '../sim/ctx.ts';
import { npc, npcMight, roll, say, townAt } from '../sim/ctx.ts';
import { activeFactions, chronicle, members } from '../sim/faction.ts';
import { bind, sway } from '../sim/karma.ts';
import { rankName } from '../sim/npc.ts';
import { spread } from '../sim/rumour.ts';
import type { AfterBattle, Faction, Id, Npc } from '../sim/state.ts';
import { lifeId, link, npcName } from '../sim/state.ts';
import type { Outcome } from '../combat/battle.ts';
import { foeFromNpc, onBattleEnd, openBattle } from '../combat/battle.ts';
import { learnFaction, promotionNeed } from '../mind/perceive.ts';
import { weave } from '../prose/grammar.ts';
import { composeArt } from './arts.ts';
import { capsOf, coin, me, merit, mightOf, milestone, pcAge } from './body.ts';
import { clearedSite } from './sites.ts';
import { isDying, pass } from './time.ts';
import { openVeil } from './veil.ts';

export interface HouseDeed { id: 'petition' | 'promote' | 'challenge' | 'resign' | `order:${string}` | `library:${string}`; label: string; hint: string; blocked: string | null }
export const seatHere = (c: Ctx): Faction | null => { const p = me(c), t = townAt(c, p.q, p.r); return activeFactions(c).find((f) => f.seat === t?.id) ?? null; };
const sworn = (f: Faction): boolean => DOCTRINES[f.doctrine]?.leaning === 'demonic';

export function houseDeeds(c: Ctx): HouseDeed[] {
  const p = me(c), caps = capsOf(p), f = seatHere(c), out: HouseDeed[] = [];
  const add = (id: HouseDeed['id'], label: string, hint: string, blocked: string | null = null): void => { out.push({ id, label, hint, blocked }); };
  if (p.faction && f?.id === p.faction.id) {
    const { rank, merit: have } = p.faction, need = promotionNeed(rank);
    if (rank < 3) add('promote', `Ask to be raised to ${rankName(f, rank + 1)}`, rank < 2 ? 'There will be a bout.' : 'There will be a vote. They will talk about you while you wait outside.', have < need ? `It takes ${need} merit. You have ${Math.round(have)}.` : null);
    if (rank === 3 && f.leader && f.leader !== lifeId(p.life)) { const l = npc(c, f.leader); if (l) add('challenge', `Challenge ${npcName(l)} for the seat`, sworn(f) ? 'In this house that is done once, and one of you walks out.' : 'Before the whole hall. Losing is remembered.', have < 260 ? `You have not earned the right to ask. It takes 260 merit, and you have ${Math.round(have)}.` : null); }
    if (rank === 4) for (const k of POLICIES) add(`order:${k}`, POLICY_INFO[k].name, POLICY_INFO[k].about, f.orders === k ? 'This is already your order.' : null);
    if (rank >= 1 && rank < 5) for (const x of library(c, f)) add(`library:${x.id}`, x.label, x.hint, have < x.cost ? `It costs ${x.cost} merit. You have ${Math.round(have)}.` : null);
    add('resign', `Leave ${f.name}`, 'Hand back the belt. Some of them will not forgive it.');
  } else if (f && caps.has('passes-human') && caps.has('speech')) {
    const cool = p.flags[`asked:${f.id}`], wait = cool !== undefined && c.s.t - cool < YEAR ? 'They told you to come back in a year. It has not been a year.' : null, held = p.faction ? `You wear the colours of ${c.s.truth.factions[p.faction.id]?.name}.` : null;
    const beast = !capsOf(p).has('mortal-frame') && f.kind === 'sect' ? 'The gate array hums a low note when you come near it. It knows what you are.' : null;
    const old = capsOf(p).has('mortal-frame') && !p.standing.immortal && pcAge(c, p) > (f.kind === 'garrison' ? 45 : 50) ? 'They are kind about it. “Uncle,” they say. “Aunt,” they say.' : null;
    add('petition', f.kind === 'garrison' ? 'Enlist' : f.kind === 'hall' ? `Ask to be let into ${f.name}` : p.standing.immortal ? `Ask for a place at ${f.name}` : `Kneel at the gate of ${f.name}`, f.kind === 'garrison' ? 'A coat, a spear, and porridge.' : f.kind === 'hall' ? 'Someone will come out and try you.' : p.standing.immortal ? 'You have crossed the veil. They will want to know with what.' : 'Three days on stone. Then they will look for a spirit root, and tell you.', held ?? beast ?? old ?? wait);
  }
  return out;
}
/** What a house will let its own people copy. Fixed by who the house is. */
function library(c: Ctx, f: Faction): { id: string; label: string; hint: string; cost: number }[] {
  const p = me(c), out: { id: string; label: string; hint: string; cost: number }[] = [], rank = p.faction?.rank ?? 0;
  for (let k = 0; k < Math.min(3, rank + 1); k++) { const a = houseArt(c, f, k); if (!p.arts.some((x) => x.art.name === a.name)) { out.push({ id: `art${k}`, label: `Copy the ${a.name}`, hint: `A ${a.medium === 'breath' ? 'inner method' : `${a.medium} art`} of the house.`, cost: 18 + k * 26 }); break; } }
  if (f.kind === 'sect' && p.standing.immortal) { const next = Object.values(RECIPES).filter((r) => !c.s.mind.lore.recipes.includes(r.id)).sort((a, b) => a.difficulty - b.difficulty)[0]; if (next) out.push({ id: `recipe:${next.id}`, label: `Copy the recipe for the ${next.name}`, hint: 'One evening, one brush, an elder watching your hands.', cost: Math.round(20 + next.difficulty * 90) }); }
  return out;
}
const houseArt = (c: Ctx, f: Faction, k: number) => composeArt(rngOf(c.s.seed, 'house-art', f.id, k), f.kind === 'sect' ? (['spell', 'step', 'spell'] as const)[k] ?? 'spell' : (['fist', 'breath', 'sword'] as const)[k] ?? 'fist', 2 + k + (f.kind === 'sect' ? 1 : 0));

export function houseDeed(c: Ctx, id: string): void {
  const p = me(c), f = seatHere(c), g = roll(c, 'house', id), me0 = lifeId(p.life); if (!f) return;
  if (id === 'petition') { petition(c, f); return; }
  if (!p.faction || p.faction.id !== f.id) return;
  if (id === 'resign') {
    if (f.leader === me0) f.leader = null;
    for (const n of members(c, f)) sway(c, n.id, me0, n.nature.honour > 0.2 ? -14 : -4);
    p.faction = null; milestone(c, `Left ${f.name}`); say(c, 'classical', weave(g, `You fold the coat, and put the belt on top of it. {The gatekeeper counts the buttons.|Someone whom you had never much liked walks with you as far as the road.}`)); return;
  }
  if (id === 'promote') {
    const peers = members(c, f).filter((n) => n.rank === p.faction!.rank + 1 || n.rank === p.faction!.rank);
    if (p.faction.rank < 2 && peers.length) { openBattle(c, foeFromNpc(g.pick(peers)), 'spar', 'The whole court, in rows. $foe {gives you a small nod|has clearly been told to win}.', { kind: 'trial', faction: f.id }); return; }
    const judges = members(c, f).filter((n) => n.rank >= 3), warm = judges.reduce((a, n) => a + (n.regard[me0] ?? 0), 0) / Math.max(1, judges.length);
    pass(c, DAY, 0.5); if (isDying(c)) return;
    if (g.chance(clamp(odds(p.attrs.presence + p.fame * 0.25 + warm * 0.2 + 6, 17), 0.1, 0.95))) raise(c, f); else { p.faction.merit -= 40; say(c, 'classical', 'The door opens. “It was thought,” says someone, “that another year…” They do not finish. You bow at the angle provided for this.'); }
    return;
  }
  if (id === 'challenge') {
    const l = npc(c, f.leader); if (!l) return;
    openBattle(c, foeFromNpc(l), sworn(f) ? 'blood' : 'spar', sworn(f) ? 'They have bolted the doors. $foe {takes off one ring at a time|says, quite fondly, that you were always the one}.' : 'Sand, freshly raked. $foe {hands someone a teacup|looks tired, and then does not}.', { kind: 'challenge', faction: f.id, target: l.id }); return;
  }
  if (id.startsWith('order:')) {
    const k = id.slice(6) as Policy; f.orders = k; f.policySince = c.s.t; chronicle(c, f, `the master ordered: ${POLICY_INFO[k].name.toLowerCase()}`);
    const grumble = members(c, f).filter((n) => { const t = POLICY_INFO[k].temperament; return (Object.keys(t) as (keyof typeof t)[]).reduce((a, x) => a + (t[x] ?? 0) * n.nature[x], 0) < -0.6; }); for (const n of grumble) sway(c, n.id, me0, -7);
    merit(c, k === 'relief' ? 5 : k === 'raid' || k === 'purge' ? -4 : 0); pass(c, 1, 0.5);
    if (isDying(c)) return;
    say(c, 'ledger', `“${POLICY_INFO[k].name},” you say. It is written down. ${grumble.length ? `${grumble[0] ? link(grumble[0].id, npcName(grumble[0])) : 'Someone'} looks at the floor${grumble.length > 1 ? `, and so do ${grumble.length - 1} others` : ''}.` : 'Everyone seems to think that it was their idea.'}`); return;
  }
  if (id.startsWith('library:')) {
    const x = library(c, f).find((z) => `library:${z.id}` === id); if (!x) return;
    p.faction.merit -= x.cost; pass(c, 3 * DAY, 0.6); if (isDying(c)) return;
    if (x.id.startsWith('recipe:')) { const r = RECIPES[x.id.slice(7)]; if (r) { c.s.mind.lore.recipes.push(r.id); say(c, 'ledger', `The ${r.name}. You copy it twice, once on paper. The elder counts the brushes before you go.`); } return; }
    const a = houseArt(c, f, Number(x.id.slice(3))); p.arts.push({ art: a, mastery: 12 }); milestone(c, `Was given the ${a.name}`); say(c, 'classical', `Third shelf, behind the accounts. The *${a.name}*. Somebody’s grandmaster has written in the margin: *no, the other left.*`);
  }
}
function petition(c: Ctx, f: Faction): void {
  const p = me(c), g = roll(c, 'petition'), town = c.s.truth.settlements[f.seat]; p.flags[`asked:${f.id}`] = c.s.t;
  if (f.kind === 'garrison') { join(c, f, 0); say(c, 'ledger', 'Height, trade, next of kin. You are given a coat that has been mended by someone good at it. There is a small hole over the heart, and it has been mended too.'); return; }
  if (f.kind === 'hall') {
    const foe = members(c, f).filter((n) => n.rank <= 1 || npcMight(n) < mightOf(p) * 1.4).sort((a, b) => Math.abs(npcMight(a) - mightOf(p)) - Math.abs(npcMight(b) - mightOf(p)) || (a.id < b.id ? -1 : 1))[0] ?? members(c, f)[0];
    if (!foe) { join(c, f, 0); return; }
    openBattle(c, foeFromNpc(foe), 'spar', `“{Another one,” says the gatekeeper over a shoulder.|They come in spring,” says the gatekeeper, “like toads.}” $foe comes out, wiping both hands.`, { kind: 'trial', faction: f.id }); return;
  }
  if (p.standing.immortal) { join(c, f, p.root >= 3 ? 2 : 1); say(c, 'ledger', 'They test you with a cup of water, a candle and a very long silence. You are given a grey robe, a number, and a room with a view of nothing at all, which goes down for a mile.'); if (town) p.home = `${town.q},${town.r}`; return; }
  pass(c, 3 * DAY, 0.1); if (isDying(c)) return; p.hp = Math.max(4, p.hp - 10);
  if (!g.chance(clamp(odds(p.attrs.will * 1.3, 11), 0.15, 0.95))) { say(c, 'noir', 'Rain, the second night. Somewhere in the third you find that you are lying down. A boy with a broom sweeps round you. “Next year,” he says, not looking.'); return; }
  p.rootKnown = true;
  if (p.root > 0) { const l = f.leader?.startsWith('n') ? f.leader : null; openVeil(c, 'sect', l); return; }
  p.attrs.will = clamp(p.attrs.will + 0.6, 1, 24); milestone(c, `Knelt three days at the gate of ${f.name}`);
  say(c, 'classical', weave(g, 'On the fourth morning someone comes out and puts two fingers on your forehead. {It does not take long.|They leave them there a little longer than they need to.} “No,” they say. “I am sorry. There is nothing there for it to hold.” They give you a bowl of rice, and it is the best rice that you have ever eaten, and you walk down.'), 'fate');
}
function join(c: Ctx, f: Faction, rank: number): void {
  const p = me(c); p.faction = { id: f.id, rank, merit: 0, joined: c.s.t }; learnFaction(c, f); milestone(c, `Joined ${f.name}`);
  for (const n of members(c, f)) sway(c, n.id, lifeId(p.life), 5);
}
function raise(c: Ctx, f: Faction): void {
  const p = me(c); if (!p.faction) return; p.faction.merit = Math.max(0, p.faction.merit - promotionNeed(p.faction.rank)); p.faction.rank++; p.fame += 4 * p.faction.rank; const name = rankName(f, p.faction.rank);
  milestone(c, `Became ${name} of ${f.name}`); say(c, 'classical', `A new belt, and an older disciple to show you how it is tied. ${name.replace(/^./, (s) => s.toUpperCase())}. ${p.faction.rank === 3 ? 'You may now be asked for your opinion. It is explained that this is not the same as being listened to.' : 'People whom you ate with yesterday stand up when you come in. It is horrible for about a week.'}`, 'fate');
}
function enthrone(c: Ctx, f: Faction, old: Npc | undefined): void {
  const p = me(c), id = lifeId(p.life); if (!p.faction) return;
  f.leader = id; f.orders = null; p.faction.rank = 4; p.faction.merit = 0; p.flags['became-master'] = c.s.t - 1; p.fame += 20; f.discipline = clamp(f.discipline - 0.08, 0.05, 0.95);
  if (old && old.died === null) { old.rank = 3; bind(c, old.id, id, 'grudge', 30 + old.nature.ambition * 20, 'for a chair'); }
  chronicle(c, f, `${`${p.family} ${p.given}`.trim()} took the seat`); milestone(c, `Became master of ${f.name}`);
  spread(c, { kind: 'succession', subject: id, place: f.seat, tone: 'plain', weight: 3, text: `${link(f.id, f.name)} has a new master, ${link(id, `${(p.guise ?? p).family} ${(p.guise ?? p).given}`)}. The old one ${old && old.died === null ? 'poured the tea' : 'is not taking visitors'}` });
  say(c, 'classical', 'The chair is lower than it looked from the floor. There is a dip in it, the shape of someone else. The first thing that you are brought is a bill for roof tiles.', 'fate');
}

/** Everything a finished fight was for. */
function settleBattle(c: Ctx, after: AfterBattle | null, _stakes: string, outcome: Outcome, foe: Id | null): void {
  const p = me(c); if (!after) return;
  const f = 'faction' in after ? c.s.truth.factions[after.faction] : undefined;
  switch (after.kind) {
    case 'site': if (outcome === 'won') clearedSite(c, after.id); return;
    case 'duty': if (p.faction) { if (outcome === 'won') { p.faction.merit += 14; p.fame += 2; coin(p, 1.5); const fac = c.s.truth.factions[p.faction.id]; if (fac) { fac.prestige = clamp(fac.prestige + 1.5, 0, 100); } say(c, 'ledger', 'It is written up in the house book in one line, with your name spelled right. Fourteen merit.'); } else if (outcome === 'lost') p.faction.merit = Math.max(0, p.faction.merit - 5); } return;
    case 'trial': {
      if (!f) return;
      if (p.faction?.id === f.id) { if (outcome === 'won') raise(c, f); else { p.faction.merit = Math.max(0, p.faction.merit - 15); say(c, 'classical', '“Next season,” says the elder with the list, and draws a small neat line.'); } return; }
      const n = npc(c, foe), g = roll(c, 'trial');
      if (outcome === 'won') { join(c, f, 1); say(c, 'classical', `“Inner court,” says somebody at the back. There is a mattress, and a peg, and on the peg a coat with ${link(f.id, f.name)} on the collar.`); }
      else if (g.chance(clamp(odds(p.attrs.will + 3, 11), 0.2, 0.9))) { join(c, f, 0); say(c, 'classical', `“Gets up,” says ${n ? npcName(n) : 'the other'}, to no one in particular. It appears that this was the examination. You are given a broom.`); }
      else say(c, 'classical', '“Go home and eat something,” says the gatekeeper, and shuts the gate, and then opens it again to give you back your hat.');
      return;
    }
    case 'challenge': { if (!f || !p.faction) return; if (outcome === 'won') enthrone(c, f, npc(c, after.target)); else { p.faction.merit = Math.max(0, p.faction.merit - 160); p.fame = Math.max(0, p.fame - 5); say(c, 'classical', 'Nobody mentions it at supper. It is the loudest thing in the room.'); } return; }
    case 'vengeance': return;
  }
}
onBattleEnd(settleBattle);

/** The whole of what can be done now. If it is not in this list or among a scene's choices, it cannot be done. */
import { MONTH, YEAR, words } from '../kernel/time.ts';
import { same } from '../kernel/hex.ts';
import type { TrackId } from '../data/ladders.ts';
import { TRACKS } from '../data/ladders.ts';
import { ITEMS } from '../data/items.ts';
import { RECIPES } from '../data/recipes.ts';
import type { Ctx } from '../sim/ctx.ts';
import { npc, townAt } from '../sim/ctx.ts';
import { lifeId } from '../sim/state.ts';
import { alchemyGate } from './alchemy.ts';
import { capsOf, has, me, skill, wallOdds } from './body.ts';
import type { Action, Command, Group } from './commands.ts';
import { focuses } from './dwell.ts';
import { houseDeeds } from './house.ts';
import { NODE_INFO, reachable, threadCost } from './roots.ts';
import { looseRelic, siteDeeds } from './sites.ts';

const spanLabel = (m: number): string => (m === 1 ? 'A month' : m < 12 ? `${words(m).replace(/^./, (s) => s.toUpperCase())} months` : m === 12 ? 'A year' : `${words(m / 12).replace(/^./, (s) => s.toUpperCase())} years`);
export const sellPrice = (c: Ctx, id: string): { price: number; coin: 'silver' | 'stones' } | null => {
  const here = c.s.mind.here, p = me(c), town = townAt(c, p.q, p.r), it = ITEMS[id]; if (!here || !town || !it) return null;
  if (town.kind === 'sect') return it.kind === 'spirit' || it.kind === 'pill' ? { price: Math.max(0.2, Math.round(it.price * 0.09 * 10) / 10), coin: 'stones' } : null;
  return { price: Math.max(0.05, Math.round(it.price * here.sellMul * 100) / 100), coin: 'silver' };
};
export const buyPrice = (c: Ctx, id: string): { price: number; coin: 'silver' | 'stones' } | null => {
  const p = me(c), town = townAt(c, p.q, p.r), m = c.s.mind.here?.market.find((x) => x.id === id); if (!m || !town) return null;
  const deal = p.flags[`deal:${town.id}`]; return { price: Math.round(m.price * (deal !== undefined && c.s.t - deal < MONTH ? 0.9 : 1) * 100) / 100, coin: m.coin };
};
export const canWrite = (c: Ctx): string | null => { const p = me(c); if (skill(p, 'letters') < 20) return 'Your letters are not up to it.'; if (skill(p, 'medicine') < 40 && (p.standing.martial?.realm ?? 0) < 2 && !p.standing.immortal) return 'You do not yet know anything worth writing down.'; return p.flags['wrote-manual'] ? 'You have written yours. The rest would be commentary.' : null; };

export function availableActions(c: Ctx): Action[] {
  const out: Action[] = [], p = c.s.truth.pc;
  if (!p || c.s.scene) return out;
  const caps = capsOf(p), town = townAt(c, p.q, p.r), here = c.s.mind.here, id = lifeId(p.life);
  const add = (group: Group, key: string, label: string, cmd: Command, x: { hint?: string | undefined; off?: string | null | undefined; mood?: Action['mood']; about?: string; spans?: Action['spans'] } = {}): void => {
    out.push({ id: key, group, label, cmd, ...(x.hint ? { hint: x.hint } : {}), ...(x.off ? { disabled: x.off } : {}), ...(x.mood ? { mood: x.mood } : {}), ...(x.about ? { about: x.about } : {}), ...(x.spans ? { spans: x.spans } : {}) });
  };

  for (const f of focuses(c)) add('time', `dwell:${f.id}`, f.name, { do: 'dwell', focus: f.id, months: f.spans[0]! }, { hint: f.about, off: f.blocked, spans: f.spans.map((m) => ({ label: spanLabel(m), cmd: { do: 'dwell', focus: f.id, months: m } })) });
  add('time', 'wait', caps.has('nightsight') ? 'Wait for the next watch' : 'Wait until morning', { do: 'wait' });

  for (const d of siteDeeds(c)) add('here', `site:${d.id}`, d.label, { do: 'site', deed: d.id }, { hint: d.hint, off: d.blocked });
  const loose = looseRelic(c); if (loose) add('here', `take:${loose.id}`, `Pick up ${loose.name}`, { do: 'take', relic: loose.id }, { hint: loose.about, mood: 'grave' });
  if (!caps.has('rooted')) {
    if (!town) add('here', 'search', 'Search the area', { do: 'search' }, { hint: 'A day of looking for what is not on the road.' });
    if (!town || town.kind === 'village') add('here', 'forage', 'Look for herbs', { do: 'forage' }, { hint: caps.has('hands') ? 'A day on your knees.' : 'A day with your nose down. You carry things home in your mouth.' });
  }
  if (town && caps.has('passes-human') && caps.has('speech')) add('here', 'gossip', 'Sit in the wine shop and listen', { do: 'gossip' }, { hint: '0.1 taels, one evening, whatever people are saying.', off: p.silver < 0.1 ? 'You cannot pay for the cup.' : null });
  if (town && skill(p, 'medicine') >= 1 && caps.has('hands') && caps.has('passes-human')) add('here', 'patient', 'Take the next patient yourself', { do: 'patient' }, { hint: 'One person, four examinations, and what you make of them.', mood: 'warm' });
  if (!caps.has('rooted')) { const at = `${p.q},${p.r}`; if (p.home !== at) add('here', 'home', caps.has('beast-shaped') ? 'Make your den here' : 'Make this your home', { do: 'home' }, { hint: 'Rest comes easier at home. Souls remember homes.' }); }
  for (const g of c.s.truth.graves.filter((x) => same(x, p)).slice(-4)) {
    const last = p.flags[`swept:${g.id}`];
    add('here', `grave:${g.id}`, `Tend the grave of ${g.name}`, { do: 'grave', id: g.id }, { hint: caps.has('hands') ? 'Pull the weeds. Pour something out.' : 'Lie down next to it.', off: last !== undefined && c.s.t - last < YEAR ? 'You have done this year’s.' : null, mood: 'grave' });
  }

  if (here) for (const k of here.people) {
    const n = npc(c, k), known = c.s.mind.people[k]; if (!n || !known) continue;
    if (caps.has('speech')) add('people', `talk:${k}`, `Talk to ${known.name}`, { do: 'talk', npc: k }, { about: k, off: p.flags[`talked:${k}`] === Math.floor(c.s.t / 4) ? 'You have only just spoken. Give it a day.' : null });
    else if (caps.has('dreamspeech')) add('people', `talk:${k}`, `Lean into ${known.name}’s sleep`, { do: 'talk', npc: k }, { about: k, hint: 'Costs 8 sap.', off: p.force < 8 ? 'You have not the sap for it.' : p.flags[`talked:${k}`] === Math.floor(c.s.t / 4) ? 'They are awake now.' : null });
    if (!caps.has('speech')) add('people', `watch:${k}`, `Watch ${known.name}`, { do: 'watch', npc: k }, { about: k, hint: 'A day. People are easiest to read when they think that they are alone.' });
  }

  for (const d of houseDeeds(c)) add('house', `house:${d.id}`, d.label, { do: 'house', deed: d.id }, { hint: d.hint, off: d.blocked, ...(d.id === 'challenge' ? { mood: 'sharp' as const } : {}) });

  if (here) for (const m of here.market) { const x = buyPrice(c, m.id); if (x) add('market', `buy:${m.id}`, `Buy ${m.name}`, { do: 'buy', item: m.id }, { about: m.id, hint: m.about, off: (x.coin === 'silver' ? p.silver : p.stones) < x.price ? `It costs ${x.price} ${x.coin === 'silver' ? 'taels' : 'spirit stones'}.` : null }); }
  if (town && caps.has('passes-human') && caps.has('hands')) for (const r of Object.values(c.s.truth.relics)) if (r.loc.at === 'town' && r.loc.id === town.id && town.kind !== 'village') { const cost = 8 + r.might * 2 + (r.art ? 6 : 0) + (r.maker === id ? 0 : 2); add('market', `redeem:${r.id}`, `Redeem ${r.name} from the pawnshop`, { do: 'redeem', relic: r.id }, { about: r.id, hint: r.about, off: p.silver < cost ? `The pawnbroker wants ${cost} taels.` : null }); }
  const trade = town && caps.has('passes-human') && caps.has('hands') && town.kind !== 'hall';
  for (const k of Object.keys(p.items)) {
    const it = ITEMS[k]; if (!it) continue;
    if (trade) { const x = sellPrice(c, k); if (x) add('satchel', `sell:${k}`, `Sell for ${x.price} ${x.coin === 'silver' ? 'taels' : 'stones'}`, { do: 'sell', item: k, n: 1 }, { about: k, ...((p.items[k] ?? 0) > 1 ? { spans: [{ label: 'One', cmd: { do: 'sell', item: k, n: 1 } }, { label: `All ${p.items[k]}`, cmd: { do: 'sell', item: k, n: p.items[k]! } }] } : {}) }); }
    if (it.kind === 'pill') add('satchel', `use:${k}`, 'Swallow it', { do: 'use', item: k }, { about: k, off: p.tox > 80 ? 'There is too much residue in you already. It would be poison.' : null });
    if (it.kind === 'map') add('satchel', `use:${k}`, 'Study it', { do: 'use', item: k }, { about: k, off: caps.has('hands') || caps.has('jaws') ? null : 'You would need hands to unroll it.' });
    if (k === 'wine') add('satchel', `use:${k}`, 'Drink it yourself', { do: 'use', item: k }, { about: k });
  }
  for (const r of Object.values(c.s.truth.relics)) if (r.loc.at === 'pc' && (r.art || r.teaches)) add('satchel', `read:${r.id}`, r.kind === 'manual' ? 'Study it for a month' : 'Practise with it for a month', { do: 'read', relic: r.id }, { about: r.id, off: r.kind === 'manual' && !caps.has('literate') ? 'You cannot read well enough.' : !caps.has('hands') ? 'You would need hands.' : null });

  for (const track of Object.keys(p.standing) as TrackId[]) {
    const s = p.standing[track]!; if (s.prog < 1) continue;
    const next = TRACKS[track].realms[s.realm + 1]; if (!next) continue;
    const w = wallOdds(c, p, track);
    add('self', `break:${track}`, `Break through to ${next.name}`, { do: 'break', track }, { mood: 'grave', off: w.blocked, hint: `The wall feels like ${w.word}.${next.tribulation ? ` There will be a ${next.tribulation === 'heart' ? 'trial of the heart' : 'tribulation'} first.` : ''} Failure hurts, and takes a while to mend.` });
  }
  if (caps.has('guise')) add('self', 'guise', p.guise ? 'Let the face go' : 'Put on a human face', { do: 'guise' }, { hint: p.guise ? 'Four feet again. It is a relief every time.' : 'Hands, a voice, a name. Mirrors and dogs are the difficulty.', off: town && p.guise && town.kind === 'city' ? 'Not here. There are people on every side of you.' : null });
  const deep = p.arts.filter((a) => a.mastery >= 50).slice(0, 4);
  for (let i = 0; i < deep.length; i++) for (let j = i + 1; j < deep.length; j++) { const a = deep[i]!.art, b = deep[j]!.art; if (a.medium !== 'breath' && b.medium !== 'breath') add('self', `fuse:${a.id}:${b.id}`, `Fold the ${a.name} into the ${b.name}`, { do: 'fuse', a: a.id, b: b.id }, { hint: 'A month. Both are gone afterwards, and there is something new, which you will have to learn.', mood: 'grave' }); }
  if (caps.has('literate') || skill(p, 'letters') >= 8) if (caps.has('hands')) add('self', 'write', 'Write down what you know', { do: 'write' }, { hint: 'Three months and a good deal of ink. It will outlast you, and may find you again.', off: canWrite(c) });

  if (c.s.mind.lore.recipes.length || has(p, 'furnace') || p.standing.immortal) {
    const gate = alchemyGate(p, c.s.mind.lore.recipes);
    if (!c.s.mind.lore.recipes.length) add('craft', 'furnace:none', 'Light the furnace', { do: 'furnace', recipe: 'none' }, { off: gate ?? 'You do not know a single recipe.' });
    for (const r of c.s.mind.lore.recipes) if (RECIPES[r]) add('craft', `furnace:${r}`, `Fire the ${RECIPES[r]!.name}`, { do: 'furnace', recipe: r }, { hint: ITEMS[RECIPES[r]!.pill]?.about, off: gate });
  }
  if (p.roots) { const near = reachable(p.roots); for (const n of near) { const cost = Math.round(threadCost(n) * 10) / 10; add('roots', `root:${n.id}`, NODE_INFO[n.kind].name, { do: 'root', node: n.id }, { about: String(n.id), hint: `${NODE_INFO[n.kind].about} Costs ${cost} lengths of thread.`, off: p.roots.thread < threadCost(n) ? `It takes ${cost} lengths of thread. You have ${Math.floor(p.roots.thread * 10) / 10}.` : null }); } }
  return out;
}

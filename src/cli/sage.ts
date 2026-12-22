// `--saves dir` writes an importable page at the first scene of each kind, which is how screens are looked at without playing to them.
/** A player with modest good sense, one life per origin. Used to see whether lives are survivable, varied and worth having. */
import { rngOf } from '../core/kernel/rng.ts';
import { distance } from '../core/kernel/hex.ts';
import { TRACKS, type TrackId } from '../core/data/ladders.ts';
import { ITEMS } from '../core/data/items.ts';
import { ORIGINS } from '../core/data/origins.ts';
import { suggestName } from '../core/play/birth.ts';
import { ambitionsFor } from '../core/play/spec.ts';
import { hpMax } from '../core/play/body.ts';
import type { Action, Command } from '../core/play/commands.ts';
import { Engine } from '../core/play/engine.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fanOut, flag } from './parallel.ts';

const only = flag('only', -1), seedBase = flag('seed', 0), cap = flag('steps', 900), all = Object.values(ORIGINS), copies = flag('copies', 1), at = process.argv.indexOf('--saves'), dir = at > 0 ? process.argv[at + 1] : undefined;
function live(k: number): void {
  const o = all[k % all.length]!, seed = `sage-${seedBase}-${k}`, g = rngOf('sage', seedBase, k), sex = g.chance(0.5) ? 'f' as const : 'm' as const, want = ambitionsFor(o.id);
  const e = Engine.create({ seed, mode: 'free', life: { species: o.species, origin: o.id, ...suggestName(seed, o.species, sex, 0), sex, ambition: g.pick(want).id, bonus: { insight: 2, will: 2 } } });
  const log: string[] = [], seen = new Set<string>(); let steps = 0, lastFocus = '';
  const mark = (): void => { const p = e.state.truth.pc; if (!p) return; for (const m of p.milestones) { const key = `${m.t}${m.text}`; if (!seen.has(key)) { seen.add(key); log.push(`${Math.floor((m.t - p.born) / 1440)}:${m.text}@${steps}`); } } };
  const kept = new Set<string>(), keep = (tag: string): void => { if (!dir || kept.has(tag)) return; kept.add(tag); mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${o.id}-${tag}.json`, JSON.stringify({ returningDust: 1, save: e.save() })); };
  while (steps < cap && e.state.scene?.kind !== 'death') {
    const s = e.state, p = s.truth.pc; if (!p) break; if (s.scene) keep(s.scene.kind); else if (steps > 60) keep('mid'); let cmd: Command | null = null;
    if (s.scene) {
      const open = s.scene.choices.filter((x) => !x.disabled), has = (id: string) => open.find((x) => x.id === id), pick = (...ids: string[]): string | undefined => ids.find((x) => has(x));
      let id: string | undefined;
      if (s.scene.kind === 'battle' && p.hp < hpMax(p) * 0.4) id = pick('yield', 'flee', 'talk', 'smoke');
      if (s.scene.kind === 'patient') { const exam = open.find((x) => /^(look|listen|ask|pulse|exam)/.test(x.id)); id = exam?.id ?? open[0]?.id; }
      if (s.scene.kind === 'veil') id = open.find((x) => x.id !== 'home' && x.id !== 'refuse' && x.id !== 'back')?.id;
      if (s.scene.kind === 'talk') id = pick('patron', 'teach', 'treat', 'marry', 'court', 'oath', 'gift:wine', 'self', 'news', 'leave');
      if (s.scene.kind === 'furnace') id = open.filter((x) => x.id.startsWith('add:')).length && g.chance(0.7) ? g.pick(open.filter((x) => x.id.startsWith('add:'))).id : pick('light') ?? undefined;
      cmd = { do: 'choose', id: id ?? g.pick(open.filter((x) => x.mood !== 'sharp').length ? open.filter((x) => x.mood !== 'sharp') : open).id };
    } else {
      const acts = e.actions().filter((a) => !a.disabled), act = (id: string): Action | undefined => acts.find((a) => a.id === id), focus = (id: string, i = 1): Command | null => { const a = act(`dwell:${id}`); return a ? a.spans?.[Math.min(i, a.spans.length - 1)]?.cmd ?? a.cmd : null; };
      const score: [number, Command | null][] = [], put = (w: number, c: Command | null | undefined): void => { if (c) score.push([w * g.float(0.6, 1.4), c]); };
      for (const a of acts) {
        if (a.group === 'self' && a.cmd.do === 'break') put(p.hp > hpMax(p) * 0.8 && !p.injuries.length ? 60 : 4, a.cmd);
        if (a.group === 'house') put(a.id.startsWith('house:petition') ? (o.id === 'prodigy' || p.fame > 3 || (p.standing.martial?.realm ?? 0) >= 1 ? 14 : 3) : a.id === 'house:resign' ? 0 : 8, a.cmd);
        if (a.id.startsWith('talk:')) put(1.1, a.cmd); if (a.group === 'here' && a.cmd.do === 'site') put(6, a.cmd); if (a.cmd.do === 'take') put(50, a.cmd); if (a.cmd.do === 'read') put(5, a.cmd); if (a.cmd.do === 'use') put(3, a.cmd); if (a.cmd.do === 'root') { const n = p.roots?.nodes[a.cmd.node]; put(n?.kind === 'water' && p.fed < 70 ? 70 : 12, a.cmd); } if (a.id === 'search') put(1.5, a.cmd); if (a.id === 'forage') put((p.skills.herbs ?? 0) > 5 ? 2.5 : 0.8, a.cmd); if (a.id === 'gossip') put(1.2, a.cmd); if (a.id === 'patient') put(5, a.cmd); if (a.cmd.do === 'sell' && a.about && !['sword', 'needles', 'furnace', 'wine'].includes(a.about)) put(p.silver < 3 ? 6 : 1, a.cmd); if (a.id === 'guise') put(p.guise ? (p.fed < 40 && p.silver < 1 ? 90 : 0.4) : 7, a.cmd); if (a.id === 'write') put(4, a.cmd); if (a.id === 'buy:furnace') put(p.items.furnace ? 0 : 40, a.cmd); if (a.cmd.do === 'buy' && p.items.furnace && ['spirit'].includes(ITEMS[a.about ?? '']?.kind ?? '')) put(4, a.cmd); if (a.cmd.do === 'furnace') put(6, a.cmd);
      }
      const poor = (p.species === 'human' || !!p.guise) && p.silver < 4, hurt = p.hp < hpMax(p) * 0.6 || p.injuries.some((i) => i.severity > 0.3), hungry = p.fed < 55, adept = !!p.standing.immortal || (p.standing.yaoguai?.realm ?? 0) >= 2 || (p.standing.flora?.realm ?? 0) >= 2, L = adept ? 2 : 1;
      put(hurt ? 20 : 0.1, focus('rest')); put(poor ? 25 : 3, focus('work', 2)); put(o.id === 'apprentice' ? 14 : poor ? 10 : 5, focus('practise', 2)); put(p.silver > 2 ? 6 : 0, focus('train', 2)); put(p.silver > 3 ? 3 : 0, focus('study')); put(9, focus('cultivate', 3)); put(6, focus('duty', 2)); put(3, focus('family', 2)); put(hungry ? 40 : 1, focus('hunt', 1)); put(hungry ? 1 : 12, focus('moon', L)); put(2, focus('eaves')); put(9, focus('drink', L)); put(9, focus('reach', L)); put(4, focus('harden', L)); put(2, focus('listen', L)); put(2, focus('bloom', L)); put(3, focus('feed', L));
      const places = Object.values(s.mind.places).filter((x) => distance(x, p) > 0 && (distance(x, p) < 14 || (o.id === 'prodigy' && x.kind === 'sect')));
      if (places.length) { const x = g.pick(places); put(poor && x.s !== 'seen' && !['town', 'city'].includes(x.kind) ? 0.5 : (o.id === 'prodigy' && x.kind === 'sect' && !p.faction ? 90 : 4), { do: 'travel', q: x.q, r: x.r }); }
      if (acts.some((a) => a.cmd.do === 'break') === false && e.actions().some((a) => a.cmd.do === 'break' && a.disabled)) { const rich = Object.values(s.mind.hexes).filter((h) => (h.qi ?? 0) > 44).sort((a, b) => (b.qi ?? 0) - (a.qi ?? 0))[0]; if (rich) put(30, { do: 'travel', q: rich.q, r: rich.r }); }
      const sect = places.find((x) => x.kind === 'sect'); if (o.id === 'prodigy' && sect && !p.faction && !p.standing.immortal && !poor) put(30, { do: 'travel', q: sect.q, r: sect.r });
      const town = places.filter((x) => ['town', 'city', 'village'].includes(x.kind)).sort((a, b) => distance(a, p) - distance(b, p))[0]; if (poor && !act('dwell:work') && town) put(40, { do: 'travel', q: town.q, r: town.r });
      const ok = score.filter(([, c]) => c && !e.refuse(c)).sort((a, b) => b[0] - a[0]); cmd = ok[0]?.[1] ?? { do: 'wait' };
      lastFocus = JSON.stringify(cmd);
    }
    const r = e.dispatch(cmd!); if (!r.ok) { console.log(`refused ${JSON.stringify(cmd)} ${r.why}`); break; } steps++; mark();
  }
  if (dir) { keep('death'); if (e.state.scene?.kind === 'death') { e.dispatch({ do: 'choose', id: e.state.scene.choices.find((x) => !x.disabled)!.id }); if ((e.state.scene as { kind: string } | null)?.kind !== 'samsara') e.dispatch({ do: 'choose', id: e.state.scene!.choices.find((x) => !x.disabled)!.id }); keep('samsara'); } return; }
  const p = e.state.truth.pc!, d = e.state.truth.pending; const realms = (Object.keys(p.standing) as TrackId[]).map((t) => `${TRACKS[t].realms[p.standing[t]!.realm]?.name} ${Math.round(p.standing[t]!.prog * 100)}%`).join(' / ');
  console.log(`\n${o.id} (${o.species}) ${d?.kind === 'death' ? `died of ${d.cause}` : 'still alive'} at ${Math.floor((e.state.t - p.born) / 1440)} of ${p.span}, ${steps} commands. ${realms}. root ${p.root}. silver ${Math.round(p.silver)} stones ${p.stones} recipes ${e.state.mind.lore.recipes.length}, fame ${Math.round(p.fame)}/${Math.round(p.infamy)}, kids ${p.kids.length}, healed ${p.tally.healed}, brewed ${p.tally.brewed}, medicine ${Math.round(p.skills.medicine ?? 0)}, ${p.faction ? `rank ${p.faction.rank} merit ${Math.round(p.faction.merit)}` : 'no house'}, ambition ${p.ambition} ${p.ambitionDone ? 'done' : 'not done'}`);
  if (!process.argv.includes('--brief')) console.log(`  ${log.join('; ')}`); if (d?.kind === 'death') console.log(`  last: ${lastFocus}, fed ${Math.round(p.fed)}, tox ${Math.round(p.tox)}`);
}
if (only >= 0) live(only); else await fanOut(import.meta.url, all.length * copies);

import { clamp, powInt } from '../kernel/dmath.ts';
import { YEAR } from '../kernel/time.ts';
import type { AttrId } from '../data/attributes.ts';
import type { Cap } from '../data/caps.ts';
import type { Realm, TrackId } from '../data/ladders.ts';
import { TRACKS, realmOf, standingMight } from '../data/ladders.ts';
import type { SkillId } from '../data/origins.ts';
import { SKILLS } from '../data/origins.ts';
import { SPECIES } from '../data/species.ts';
import type { Ctx } from '../sim/ctx.ts';
import { ageOf, freshId, qiAt, say } from '../sim/ctx.ts';
import type { Injury, PlayerBody } from '../sim/state.ts';
import { barehanded } from './arts.ts';
import type { Art } from '../data/arts.ts';

export const me = (c: Ctx): PlayerBody => { const p = c.s.truth.pc; if (!p) throw new Error('no living character'); return p; };
export const pcAge = (c: Ctx, p: PlayerBody): number => ageOf(p, c.s.t);

export function capsOf(p: PlayerBody): Set<Cap> {
  const caps = new Set<Cap>(SPECIES[p.species].caps);
  for (const track of Object.keys(p.standing) as TrackId[]) {
    const s = p.standing[track];
    if (s) for (let i = 0; i <= s.realm; i++) for (const k of realmOf(track, i).caps ?? []) caps.add(k);
  }
  if (p.guise) for (const k of ['hands', 'speech', 'passes-human', 'needs-coin', 'marry'] as const) caps.add(k);
  if (p.guise) caps.delete('beast-shaped');
  if ((p.skills.letters ?? 0) >= 12 && caps.has('hands')) caps.add('literate');
  // A body without words is not made eloquent by a mouth: beasts keep the jaws they have.
  if (caps.has('avatar')) caps.add('passes-human');
  return caps;
}
export const mainTrack = (p: PlayerBody): TrackId => (p.standing.immortal ? 'immortal' : SPECIES[p.species].track);
export const forceName = (p: PlayerBody): string => ({ martial: 'Neili', immortal: 'Qi', yaoguai: 'Moon essence', flora: 'Sap', yin: 'Yin', body: 'Blood' })[mainTrack(p)];

export function baseMight(p: PlayerBody): number {
  let m = 0;
  for (const track of Object.keys(p.standing) as TrackId[]) { const s = p.standing[track]; if (s) m = Math.max(m, standingMight(track, s)); }
  return m;
}
export function mightOf(p: PlayerBody, relicMight = 0): number {
  const wound = p.injuries.reduce((a, i) => a + i.severity * (i.part === 'foundation' || i.part === 'meridian' ? 0.2 : 0.12), 0);
  const steel = (p.items.sword ?? 0) > 0 && capsOf(p).has('hands') ? 2 : 0;
  return Math.max(1, (baseMight(p) + steel + relicMight) * (0.7 + (p.attrs.vigor + p.attrs.grace + p.attrs.will) / 80) * clamp(1 - wound, 0.35, 1) * (p.fed < 15 ? 0.75 : 1));
}
export const hpMax = (p: PlayerBody): number => Math.round(30 + p.attrs.vigor * 4 + baseMight(p) * 0.9);
export const forceMax = (p: PlayerBody): number => Math.round(10 + p.attrs.spirit * 2 + baseMight(p) * 1.4);
export const bestArt = (p: PlayerBody): Art => {
  const armed = (p.items.sword ?? 0) > 0;
  const usable = p.arts.filter((a) => a.art.medium !== 'breath' && a.art.medium !== 'step' && (a.art.medium !== 'sword' || armed));
  return usable.sort((a, b) => b.art.force * (0.6 + b.mastery / 200) - a.art.force * (0.6 + a.mastery / 200))[0]?.art ?? barehanded(!capsOf(p).has('hands'));
};

export const skill = (p: PlayerBody, k: SkillId): number => p.skills[k] ?? 0;
/** Skills slow as they rise; insight and a past life’s aptitude hurry them. */
export function learn(c: Ctx, p: PlayerBody, k: SkillId, amount: number): number {
  const now = skill(p, k), talent = 0.6 + p.attrs.insight / 20 + (c.s.truth.soul.aptitude[k] ?? 0);
  const gain = (amount * talent) / (1 + now / 28);
  p.skills[k] = Math.round(clamp(now + gain, 0, 100) * 100) / 100;
  return gain;
}
export const skillWord = (n: number): string => (n < 5 ? 'untaught' : n < 18 ? 'fumbling' : n < 34 ? 'practised' : n < 52 ? 'capable' : n < 70 ? 'accomplished' : n < 86 ? 'renowned' : 'without equal here');
export const skillName = (k: SkillId): string => SKILLS[k].name;

const INJURY_WORDS: Record<Injury['part'], readonly string[]> = {
  meridian: ['Strained meridian', 'Torn meridian', 'Severed meridian'], bone: ['Cracked rib', 'Broken arm', 'Shattered leg'], flesh: ['Shallow cut', 'Deep wound', 'Wound that will not close'],
  foundation: ['Shaken foundation', 'Cracked dantian', 'Ruined dantian'], poison: ['Trace of poison', 'Lingering poison', 'Poison in the marrow'], heart: ['Bad dreams', 'Heart demon’s whisper', 'Heart demon'],
};
export const injuryName = (i: Injury): string => INJURY_WORDS[i.part][i.severity < 0.34 ? 0 : i.severity < 0.67 ? 1 : 2] as string;
export function injure(c: Ctx, p: PlayerBody, part: Injury['part'], severity: number): Injury {
  const old = p.injuries.find((i) => i.part === part);
  if (old) { old.severity = clamp(old.severity + severity * 0.6, 0, 1); old.name = injuryName(old); return old; }
  const i: Injury = { id: freshId(c), name: '', part, severity: clamp(severity, 0.05, 1), t: c.s.t };
  i.name = injuryName(i); p.injuries.push(i); return i;
}
export function mend(p: PlayerBody, amount: number, parts?: readonly Injury['part'][]): void {
  for (const i of p.injuries) if (!parts || parts.includes(i.part)) { i.severity = Math.round((i.severity - amount * (i.part === 'foundation' ? 0.3 : i.part === 'meridian' ? 0.6 : 1)) * 1000) / 1000; i.name = injuryName(i); }
  p.injuries = p.injuries.filter((i) => i.severity > 0.02);
}
export const give = (p: PlayerBody, id: string, n = 1): void => { p.items[id] = (p.items[id] ?? 0) + n; if ((p.items[id] ?? 0) <= 0) delete p.items[id]; };
export const has = (p: PlayerBody, id: string, n = 1): boolean => (p.items[id] ?? 0) >= n;
export const coin = (p: PlayerBody, n: number): void => { p.silver = Math.round((p.silver + n) * 100) / 100; };
export const milestone = (c: Ctx, text: string): void => { const p = c.s.truth.pc; if (p) { p.milestones.push({ t: c.s.t, text }); if (p.milestones.length > 90) p.milestones.splice(4, 1); } };
export const merit = (c: Ctx, n: number): void => { if (n >= 0) c.s.truth.soul.merit += n; else c.s.truth.soul.sin -= n; };

export function talent(p: PlayerBody, track: TrackId): number {
  const a = p.attrs, raw = (x: AttrId, y: AttrId): number => (a[x] + a[y]) / 16;
  if (track === 'martial') return raw('vigor', 'insight') * (p.flags['knotted-meridian'] ? 0.45 : 1);
  if (track === 'immortal') return raw('insight', 'spirit') * (0.4 + p.root * 0.22);
  if (track === 'yaoguai') return raw('spirit', 'insight');
  return raw('spirit', 'vigor');
}
/** Qi available to someone sitting here. Roots that hold a vein bring it up. */
export function ambient(c: Ctx, p: PlayerBody): number {
  const base = qiAt(c, c.w.hex(p.q, p.r)), veins = p.roots?.nodes.filter((n) => n.held && n.kind === 'vein').length ?? 0;
  const site = Object.values(c.s.truth.sites).find((x) => x.q === p.q && x.r === p.r);
  return clamp(base + veins * 7 + (site?.kind === 'spring' ? 8 : 0), 0, 100);
}
export interface Progress { track: TrackId; realm: Realm; gained: number; full: boolean; blocked: string | null }
/** `months` of practice at an intensity. Never crosses a wall by itself. */
export function practise(c: Ctx, p: PlayerBody, track: TrackId, months: number, intensity = 1): Progress {
  const s = p.standing[track] ?? (p.standing[track] = { realm: 0, prog: 0 });
  const realm = realmOf(track, s.realm);
  let rate = intensity * talent(p, track) * clamp(1 - p.tox / 140, 0.3, 1) * (p.fed < 20 ? 0.5 : 1) * (1 + p.buff.cultivate);
  let blocked: string | null = null;
  if (track !== 'martial') {
    const qi = ambient(c, p);
    if (qi < realm.qi) { rate = 0; blocked = `The land here is too thin. ${realm.name} wants more [[term:qi|qi]] than this place has to give.`; }
    else rate *= clamp(0.55 + (qi - realm.qi) / 45, 0.4, 1.9);
  } else {
    const method = p.arts.find((a) => a.art.medium === 'breath');
    rate *= 1 + (method ? 0.15 + method.mastery / 400 : 0);
  }
  for (const i of p.injuries) if (i.part === 'meridian' || i.part === 'foundation') rate *= 1 - i.severity * 0.5;
  const before = s.prog;
  if (TRACKS[track].realms[s.realm + 1]) s.prog = clamp(s.prog + (rate * months) / realm.need, 0, 1); else s.prog = Math.min(0.99, s.prog + (rate * months) / realm.need);
  s.prog = Math.round(s.prog * 1e5) / 1e5;
  return { track, realm, gained: s.prog - before, full: s.prog >= 1, blocked };
}
export function wallOdds(c: Ctx, p: PlayerBody, track: TrackId): { odds: number; word: string; blocked: string | null } {
  const s = p.standing[track];
  if (!s) return { odds: 0, word: 'none', blocked: 'No path begun.' };
  const r = realmOf(track, s.realm), next = TRACKS[track].realms[s.realm + 1];
  if (!next) return { odds: 0, word: 'none', blocked: 'There is no further step on this road.' };
  let blocked: string | null = null;
  if (ambient(c, p) < next.qi) blocked = `This land cannot bear a ${next.name}. Somewhere with denser qi might.`;
  const hurt = p.injuries.reduce((a, i) => a + i.severity, 0);
  const odds = clamp(1.02 - r.wall + (p.attrs.will - 8) * 0.018 + (p.mood - 50) / 420 + p.buff.breakthrough - p.demon / 220 - p.tox / 260 - hurt * 0.08 - (p.flags[`scar:${track}:${s.realm}`] ?? 0) * 0.07 - (track === 'martial' && p.flags['knotted-meridian'] ? 0.18 : 0), 0.03, 0.97);
  return { odds, word: odds > 0.8 ? 'a paper screen' : odds > 0.55 ? 'a wooden door' : odds > 0.35 ? 'a locked gate' : odds > 0.18 ? 'a city wall' : 'a cliff', blocked };
}
export function attemptWall(c: Ctx, p: PlayerBody, track: TrackId, u: number, v: number): { ok: boolean; next: Realm } {
  const s = p.standing[track] as { realm: number; prog: number };
  const { odds } = wallOdds(c, p, track), next = realmOf(track, s.realm + 1);
  const ok = u < odds;
  p.buff.breakthrough = 0;
  if (ok) {
    const old = realmOf(track, s.realm);
    s.realm++; s.prog = 0;
    p.span += next.years - old.years;
    if (next.lifespan) p.span = Math.max(p.span, Math.round(next.lifespan * (0.88 + v * 0.24)));
    p.attrs.spirit = clamp(p.attrs.spirit + (track === 'martial' ? 0.4 : 1), 1, 40); p.attrs.vigor = clamp(p.attrs.vigor + 0.6, 1, 40); p.attrs.will = clamp(p.attrs.will + 0.4, 1, 40);
    if (p.flags['knotted-meridian'] && track === 'martial' && s.realm >= 2) { delete p.flags['knotted-meridian']; say(c, 'classical', 'Something in your left side that has been a knot since childhood comes undone, all at once, like a purse string. You sit very still in case it is a mistake.'); milestone(c, 'The knotted meridian opened'); }
    c.s.truth.soul.strength += track === 'martial' ? 1.5 * s.realm : 4 * powInt(1.6, s.realm);
    p.hp = hpMax(p); p.force = forceMax(p);
  } else {
    s.prog = 0.84; const scar = `scar:${track}:${s.realm}`; p.flags[scar] = (p.flags[scar] ?? 0) + 1;
    injure(c, p, 'meridian', 0.2 + v * 0.35); p.hp = Math.max(1, Math.round(p.hp * 0.45)); p.mood = clamp(p.mood - 12, 0, 100);
  }
  return { ok, next };
}
export const naturalSpan = (years: readonly [number, number], u: number, vigor: number): number => Math.round(years[0] + (years[1] - years[0]) * u + (vigor - 8) * 0.8);
export const YEARS = YEAR;

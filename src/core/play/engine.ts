/** The one door into the game. State is a fold of commands over a seed; nothing else may change it. */
import { hashText } from '../kernel/rng.ts';
import { DAY } from '../kernel/time.ts';
import { TRACKS } from '../data/ladders.ts';
import type { Reply } from '../dialogue/packet.ts';
import { INTENTS, validateReply } from '../dialogue/packet.ts';
import { readIntent } from '../dialogue/intents.ts';
import type { Ctx } from '../sim/ctx.ts';
import { npc, say } from '../sim/ctx.ts';
import { genesis } from '../sim/genesis.ts';
import type { GameState } from '../sim/state.ts';
import { lifeId } from '../sim/state.ts';
import { worldOf } from '../world/region.ts';
import { fight } from '../combat/battle.ts';
import { perceive } from '../mind/perceive.ts';
import { choose, deathScene, passOver } from '../samsara/wheel.ts';
import { availableActions, buyPrice, sellPrice } from './actions.ts';
import { openFurnace, tend } from './alchemy.ts';
import { newLife } from './birth.ts';
import { checkSpec } from './spec.ts';
import { capsOf, me } from './body.ts';
import { breakthrough } from './breakthrough.ts';
import type { Action, Command, NewGame } from './commands.ts';
import * as deeds from './deeds.ts';
import { dwell } from './dwell.ts';
import { houseDeed } from './house.ts';
import { treat } from './medicine.ts';
import { extendRoot } from './roots.ts';
import { converse, openTalk } from './social.ts';
import { doSite, readManual, take } from './sites.ts';
import { TRACK_CODES, openStorylet, resolveStorylet } from './storylets/index.ts';
import { isDying, pass } from './time.ts';
import { forage, planRoute, search, travel } from './travel.ts';
import { sever } from './veil.ts';

export interface Save { v: 1; game: NewGame; log: Command[]; state: GameState; hash: string }
export type Outcome = { ok: true } | { ok: false; why: string };
export type Progress = (done: number) => void;
export const SAVE_VERSION = 1;
export const stateHash = (s: GameState): string => hashText(JSON.stringify(s));

export class Engine {
  private constructor(readonly game: NewGame, private c: Ctx, readonly log: Command[]) {}

  static create(game: NewGame, prelude?: number): Engine {
    const bad = checkSpec(game.life); if (bad) throw new Error(bad);
    const c = genesis(game.seed, game.mode, prelude); newLife(c, game.life); perceive(c);
    return new Engine(structuredCopy(game), c, []);
  }
  static load(save: Save): Engine {
    if (save?.v !== SAVE_VERSION || !save.state || !Array.isArray(save.log) || !save.game) throw new Error('This file is not a Returning Dust save, or it is from a version that this one cannot read.');
    if (stateHash(save.state) !== save.hash) throw new Error('This save has been altered or cut short. Its seal does not match.');
    return new Engine(structuredCopy(save.game), { s: structuredCopy(save.state), w: worldOf(save.game.seed) }, structuredCopy(save.log));
  }
  /** Live the whole of it again from the seed. The hash must come out the same. */
  static replay(game: NewGame, log: readonly Command[], progress?: Progress): Engine {
    const e = Engine.create(game);
    log.forEach((cmd, i) => { const r = e.dispatch(cmd); if (!r.ok) throw new Error(`Command ${i} (${cmd.do}) was refused on replay: ${r.why}`); if (i % 20 === 0) progress?.(i / log.length); });
    return e;
  }
  save(): Save { const state = structuredCopy(this.c.s); return { v: SAVE_VERSION, game: structuredCopy(this.game), log: structuredCopy(this.log), state, hash: stateHash(state) }; }
  hash(): string { return stateHash(this.c.s); }
  get state(): Readonly<GameState> { return this.c.s; }
  /** For tests and tools. The app talks to views. */
  get ctx(): Ctx { return this.c; }
  actions(): Action[] { return availableActions(this.c); }

  /** Why a command cannot be done now, or null. */
  refuse(cmd: Command): string | null {
    const { s } = this.c;
    if (cmd.do === 'seal') return cmd.mode === s.mode ? 'It is so already.' : null;
    if (cmd.do === 'choose' || cmd.do === 'say') {
      if (!s.scene) return 'There is nothing to answer.';
      if (cmd.do === 'say') return s.scene.kind !== 'talk' ? 'Nobody is listening.' : !cmd.text.trim() ? 'You have not said anything.' : null;
      const x = s.scene.choices.find((k) => k.id === cmd.id); return !x ? 'That is not one of the choices.' : x.disabled ?? null;
    }
    if (s.scene) return 'Something is waiting for your answer first.';
    if (!s.truth.pc) return 'You are nobody, for the moment.';
    if (cmd.do === 'travel') {
      const p = s.truth.pc, caps = capsOf(p);
      if (caps.has('rooted') && !caps.has('walk')) return 'You are a tree. It is one of the first things about you.';
      if (cmd.q === p.q && cmd.r === p.r) return 'You are already there.';
      return planRoute(s.mind, caps.has('trailwise'), p, { q: cmd.q, r: cmd.r }) ? null : 'You do not know a way there.';
    }
    const want = JSON.stringify(cmd), a = this.actions().find((k) => JSON.stringify(k.cmd) === want || k.spans?.some((x) => JSON.stringify(x.cmd) === want));
    return !a ? 'That cannot be done here.' : a.disabled ?? null;
  }
  dispatch(cmd: Command, progress?: Progress): Outcome {
    const why = this.refuse(cmd); if (why) return { ok: false, why };
    const c = this.c;
    // A seal is about the scroll, not the world: it takes no turn, so it cannot be used to shake the dice again.
    if (cmd.do === 'seal') { c.s.mode = cmd.mode; c.s.archive.seals.push({ t: c.s.t, text: cmd.mode === 'sealed' ? 'Sealed' : 'Seal broken' }); this.log.push(structuredCopy(cmd)); return { ok: true }; }
    perform(c, cmd, progress); settle(c); this.log.push(structuredCopy(cmd)); c.s.turn++; return { ok: true };
  }
}
const structuredCopy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** After every command: the dead are met, the living look round. */
function settle(c: Ctx): void {
  const x = c.s.truth.pending;
  if (x?.kind === 'death') { if (c.s.scene?.kind !== 'death') deathScene(c, x.cause); }
  else if (!x && c.s.scene) c.s.scene = null;
  const p = c.s.truth.pc; if (p) { const day = Math.floor(c.s.t / DAY); for (const k of Object.keys(p.flags)) if (k.startsWith('talked:') && p.flags[k] !== day) delete p.flags[k]; }
  perceive(c);
}
function perform(c: Ctx, cmd: Command, progress?: Progress): void {
  const s = c.s;
  switch (cmd.do) {
    case 'seal': return;
    case 'choose': answer(c, cmd.id, cmd.reply ?? null, progress); return;
    case 'say': { const stance = readIntent(cmd.text, s.scene?.choices.filter((x) => !x.disabled).map((x) => x.id) ?? []); talkTurn(c, stance, cmd.text, cmd.reply ?? null); return; }
    case 'travel': travel(c, cmd); return;
    case 'dwell': dwell(c, cmd.focus, cmd.months); return;
    case 'wait': deeds.waitABit(c); return;
    case 'forage': forage(c); return;
    case 'search': search(c); return;
    case 'gossip': deeds.gossip(c); return;
    case 'buy': { const x = buyPrice(c, cmd.item); if (x) deeds.buy(c, cmd.item, x); return; }
    case 'sell': { const x = sellPrice(c, cmd.item); if (x) deeds.sell(c, cmd.item, cmd.n, x); return; }
    case 'use': deeds.useItem(c, cmd.item); return;
    case 'home': deeds.makeHome(c); return;
    case 'break': {
      const p = me(c), next = TRACKS[cmd.track].realms[(p.standing[cmd.track]?.realm ?? 0) + 1];
      if (next?.tribulation && openStorylet(c, next.tribulation === 'heart' ? 'heart-trial' : 'thunder-trial', TRACK_CODES.indexOf(cmd.track))) return;
      const text = breakthrough(c, cmd.track); if (text && !isDying(c)) say(c, 'mythic', text, 'fate'); return;
    }
    case 'fuse': deeds.foldArts(c, cmd.a, cmd.b); return;
    case 'write': deeds.writeManual(c); return;
    case 'read': { const r = s.truth.relics[cmd.relic]; if (r) readManual(c, r); return; }
    case 'take': { const r = s.truth.relics[cmd.relic]; if (r) take(c, r, 'You bend down.'); return; }
    case 'redeem': { const r = s.truth.relics[cmd.relic]; if (r) deeds.redeem(c, r, 8 + r.might * 2 + (r.art ? 6 : 0) + (r.maker === lifeId(me(c).life) ? 0 : 2)); return; }
    case 'site': doSite(c, cmd.deed); return;
    case 'guise': deeds.toggleGuise(c); return;
    case 'root': extendRoot(c, cmd.node); return;
    case 'talk': { const n = npc(c, cmd.npc), p = me(c); if (!n) return; p.flags[`talked:${n.id}`] = Math.floor(s.t / DAY); if (!capsOf(p).has('speech')) p.force = Math.max(0, p.force - 8); openTalk(c, n); return; }
    case 'watch': deeds.watch(c, cmd.npc); return;
    case 'house': houseDeed(c, cmd.deed); return;
    case 'furnace': openFurnace(c, cmd.recipe); return;
    case 'patient': deeds.nextPatient(c); return;
    case 'grave': deeds.tendGrave(c, cmd.id); return;
  }
}
function answer(c: Ctx, id: string, reply: Reply | null, progress?: Progress): void {
  const x = c.s.truth.pending; if (!x) { c.s.scene = null; return; }
  switch (x.kind) {
    case 'story': resolveStorylet(c, x, id); return;
    case 'patient': treat(c, x.c, id); return;
    case 'furnace': tend(c, x.f, id); return;
    case 'battle': fight(c, x.b, id); return;
    case 'talk': talkTurn(c, id, '', reply); return;
    case 'veil': sever(c, x, id); return;
    case 'death': passOver(c, x.cause, id, progress); return;
    case 'samsara': choose(c, x, id, progress); return;
  }
}
function talkTurn(c: Ctx, stance: string, text: string, reply: Reply | null): void {
  const before = c.s.truth.pending; converse(c, stance, text, reply && validateReply(reply, INTENTS) ? reply : null);
  const now = c.s.truth.pending;
  // Tea goes cold: every third exchange is a watch of the day.
  if (now && now === before && now.kind === 'talk' && now.turns % 3 === 0) pass(c, 1, 0.5);
}

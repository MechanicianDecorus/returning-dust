/** Agents with no judgement play every beginning, die, and are born again. They find what a careful player would not. */
import { rngOf } from '../core/kernel/rng.ts';
import { ORIGINS } from '../core/data/origins.ts';
import { checkInvariants } from '../core/sim/invariants.ts';
import { suggestName } from '../core/play/birth.ts';
import { ambitionsFor } from '../core/play/spec.ts';
import type { Action, Command, NewGame } from '../core/play/commands.ts';
import { Engine, stateHash } from '../core/play/engine.ts';
import { fanOut, flag } from './parallel.ts';

const runs = flag('runs', 6), steps = flag('steps', 700), only = flag('only', -1), seedBase = flag('seed', 0);
const RAW = /[{}]|\$[a-zA-Z]|undefined|\bNaN\b|\[object/;

function newGame(k: number): NewGame {
  const g = rngOf('bot', seedBase, k), all = Object.values(ORIGINS), o = all[(k * 5 + seedBase) % all.length]!, sex = g.chance(0.5) ? 'f' as const : 'm' as const, seed = `bot-${seedBase}-${k}`;
  const wants = ambitionsFor(o.id);
  return { seed, mode: 'free', life: { species: o.species, origin: o.id, ...suggestName(seed, o.species, sex, 0), sex, ambition: g.pick(wants).id, bonus: { vigor: 2, insight: 2 } } };
}
function play(k: number): number {
  const game = newGame(k), e = Engine.create(game), g = rngOf('bot-hands', seedBase, k), faults: string[] = [], did = new Map<string, number>(), stories = new Set<string>(), t0 = Date.now();
  const fault = (s: string): void => { if (faults.length < 12) faults.push(s); };
  let last = e.hash(), lives = 0, seenFeed = 0, slow = 0, slowName = '';
  for (let i = 0; i < steps; i++) {
    const s = e.state; let cmd: Command | null = null;
    if (s.scene) {
      const open = s.scene.choices.filter((x) => !x.disabled); if (!open.length) { fault(`#${i} scene ${s.scene.kind} “${s.scene.title}” has no way out`); break; }
      cmd = s.scene.kind === 'talk' && g.chance(0.15) ? { do: 'say', text: g.pick(['What have you heard lately?', 'Teach me something', 'I like your eyes', 'It is a fine evening', 'Goodbye']) } : { do: 'choose', id: g.pick(open).id };
    } else {
      const acts = e.actions().filter((a) => !a.disabled), hint: Record<string, number> = { time: 5, here: 4, people: 2, house: 3, market: 0.8, satchel: 1.4, self: 8, craft: 5, roots: 4 };
      const groups = [...new Set(acts.map((a) => a.group))], pg = g.weighted([...groups, 'road' as const], (x) => (x === 'road' ? 4 : hint[x] ?? 1));
      if (pg === 'road') { const places = Object.values(s.mind.places); if (places.length) { const p = g.pick(places); const c: Command = { do: 'travel', q: p.q, r: p.r }; if (!e.refuse(c)) cmd = c; } }
      if (!cmd) { const pool = acts.filter((a) => a.group === pg), a: Action | undefined = pool.length ? g.pick(pool) : g.pick(acts); if (!a) { fault(`#${i} nothing to do`); break; } cmd = a.spans ? g.pick(a.spans).cmd : a.cmd; }
    }
    const name = cmd.do === 'choose' ? `${s.scene?.kind}` : cmd.do; did.set(name, (did.get(name) ?? 0) + 1);
    if (s.truth.pending?.kind === 'story') stories.add(s.truth.pending.id);
    const where = `#${i} ${JSON.stringify(cmd)} in ${s.scene ? `“${s.scene.title}”` : 'the open'}`, t1 = Date.now();
    let r; try { r = e.dispatch(cmd); } catch (x) { fault(`${where} threw ${(x as Error).stack?.split('\n').slice(0, 4).join(' | ')}`); break; }
    const ms = Date.now() - t1; if (ms > slow) { slow = ms; slowName = JSON.stringify(cmd); }
    if (!r.ok) fault(`${where} was offered and refused: ${r.why}`);
    const now = stateHash({ ...e.state, turn: 0 }); if (now === last) fault(`${where} changed nothing`); last = now;
    if (i % 10 === 0 || e.state.scene?.kind === 'samsara') for (const x of checkInvariants(e.ctx)) fault(`${where} broke: ${x}`);
    for (const f of e.state.feed) if (f.n > seenFeed) { seenFeed = f.n; if (RAW.test(f.text) || !f.text.trim()) fault(`${where} said: ${f.text.slice(0, 200)}`); }
    const sc = e.state.scene; if (sc) { const bad = [sc.title, ...sc.body, ...sc.choices.flatMap((x) => [x.label, x.hint ?? '', x.disabled ?? ''])].find((x) => RAW.test(x)); if (bad) fault(`scene ${sc.kind} “${sc.title}”: ${bad.slice(0, 200)}`); if (!sc.choices.some((x) => !x.disabled)) fault(`scene ${sc.kind} “${sc.title}” is a dead end`); }
    lives = Math.max(lives, e.state.archive.lives.length);
  }
  const save = e.save(), hash = save.hash, years = Math.round((e.state.t / 1440 - 12) * 10) / 10;
  let replayed = 'skipped'; if (k % 3 === 0 && !faults.length) { try { replayed = Engine.replay(game, save.log).hash() === hash ? 'same' : 'DIFFERENT'; } catch (x) { replayed = (x as Error).message; } if (replayed !== 'same') faults.push(`replay: ${replayed}`); }
  const past = e.state.archive.lives.map((l) => `${l.species[0]}:${l.age}:${l.cause}`).join(', ');
  console.log(`\nrun ${k} ${game.life.origin}: ${years} years, ${lives} deaths [${past}], ${Math.round(JSON.stringify(e.state).length / 1024)} KB, ${Date.now() - t0} ms, slowest ${slow} ms ${slowName}, replay ${replayed}`);
  if (process.argv.includes('--verbose')) console.log(`  did ${[...did].sort((a, b) => b[1] - a[1]).map(([x, n]) => `${x} ${n}`).join(', ')}\n  stories ${[...stories].join(', ')}`);
  for (const f of faults) console.log(`  FAULT ${f}`);
  return faults.length;
}
if (only >= 0) process.exit(play(only) ? 1 : 0);
else fanOut(import.meta.url, runs).then((bad) => { console.log(bad ? `\n${bad} of ${runs} runs had faults` : `\nall ${runs} runs clean`); process.exit(bad ? 1 : 0); });

import { MONTH, YEAR } from '../core/kernel/time.ts';
import { hashText } from '../core/kernel/rng.ts';
import { genesis } from '../core/sim/genesis.ts';
import { worldMonth } from '../core/sim/tick.ts';
import { fanOut, flag } from './parallel.ts';
import { checkInvariants, census } from '../core/sim/invariants.ts';

const years = flag('years', 50), seeds = flag('seeds', 3), only = flag('only', -1);

function run(k: number): boolean {
  const seed = `soak-${k + 1}`, t0 = performance.now();
  const c = genesis(seed);
  const start = c.s.t / MONTH;
  const rows: ReturnType<typeof census>[] = [];
  const problems = new Set<string>();
  for (let m = start + 1; m <= start + years * 12; m++) {
    c.s.t = m * MONTH; worldMonth(c, m);
    if (m % 12 === 0) { rows.push(census(c)); for (const p of checkInvariants(c)) problems.add(`${p} (year ${c.s.t / YEAR})`); }
  }
  const ms = Math.round(performance.now() - t0), last = rows[rows.length - 1];
  const band = (f: (r: (typeof rows)[number]) => number): string => { const xs = rows.map(f); return `${Math.round(Math.min(...xs))}..${Math.round(Math.max(...xs))}`; };
  console.log(`\n${seed}: ${years} years in ${ms} ms, state ${Math.round(JSON.stringify(c.s).length / 1024)} KB, hash ${hashText(JSON.stringify(c.s))}`);
  console.log(`  people ${band((r) => r.pop)}, named living ${band((r) => r.named)}, grain ${band((r) => r.grain)} months, order ${band((r) => r.order * 100)}%, wealth ${band((r) => r.wealth * 100)}%`);
  console.log(`  treasuries ${band((r) => r.minTreasury)} low, ${band((r) => r.maxTreasury)} high; factions ${band((r) => r.factions)}; deepest generation ${last?.generations}`);
  console.log(`  ${c.s.truth.realm.changes.length} court events, ${Object.values(c.s.truth.factions).filter((f) => f.ended !== null).length} houses fallen, ${c.s.truth.annals.filter((a) => /master|seat|seized/.test(a.text)).length} changes of master`);
  if (process.argv.includes('--annals')) for (const a of c.s.truth.annals.slice(-40)) console.log(`    y${Math.floor(a.t / YEAR)}: ${a.text}`);
  if (process.argv.includes('--rumours')) for (const r of c.s.truth.rumours.slice(-30)) console.log(`    y${Math.floor(r.t / YEAR)}: ${r.text.replace(/\[\[[^|]+\|([^\]]+)\]\]/g, '$1')}`);
  for (const f of Object.values(c.s.truth.factions)) console.log(`  ${f.name} (${f.doctrine}) ${f.ended ? 'fell' : `${f.policy}, treasury ${Math.round(f.treasury)}, strength ${Math.round(f.strength)}, discipline ${f.discipline.toFixed(2)}, prestige ${Math.round(f.prestige)}, relations ${Object.values(f.relations).map(Math.round).join('/')}`}`);
  for (const p of [...problems].slice(0, 20)) console.log(`  BROKEN: ${p}`);
  if (!problems.size) console.log('  all invariants held');
  return problems.size === 0;
}
const failures = only >= 0 ? (run(only) ? 0 : 1) : await fanOut(import.meta.url, seeds);
process.exitCode = failures ? 1 : 0;

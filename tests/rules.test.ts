/** The architecture, as things a machine can refuse. Numbers refer to the invariants in CLAUDE.md. */
import { describe, expect, it } from 'vitest';
import { code, sources } from './help.ts';

const core = sources('core'), imports = (s: string): { typeOnly: boolean; from: string }[] => [...s.matchAll(/^import\s+(type\s+)?[^;]*?from\s+'([^']+)'/gms)].map((m) => ({ typeOnly: !!m[1], from: m[2]! }));
describe('core', () => {
  it('1. does not reach outside itself', () => { for (const f of core) for (const i of imports(f.text)) expect(i.from, f.path).toMatch(/^\.\.?\//); for (const f of core) for (const i of imports(f.text)) expect(i.from, f.path).not.toMatch(/\/(app|worker|cli)\//); });
  it('2. has no clocks, no chance of its own, and no maths that engines disagree about', () => {
    for (const f of core) { const s = code(f.text); expect(s, f.path).not.toMatch(/Math\.(random|sin|cos|tan|exp|log\w*|pow|atan2?|cbrt|hypot)\b/); expect(s, f.path).not.toMatch(/\b(Date|performance|setTimeout|setInterval|fetch|crypto|localStorage|indexedDB|process)\s*[.(]/); expect(s, f.path).not.toMatch(/[\w)\]] \*\*=? [\w(]/); expect(s, f.path).not.toMatch(/\.localeCompare|toLocale/); }
  });
  it('4. keeps the truth away from views and packets', () => {
    const guarded = core.filter((f) => f.path.startsWith('core/view') || f.path === 'core/dialogue/packet.ts' || f.path === 'core/dialogue/procedural.ts'); expect(guarded.length).toBeGreaterThanOrEqual(4);
    for (const f of guarded) { for (const i of imports(f.text)) if (/\/(sim|play|samsara|mind)\//.test(i.from)) expect(i.typeOnly, `${f.path} imports ${i.from}`).toBe(true); expect(code(f.text), f.path).not.toMatch(/\btruth\s*[.\]]/); }
  });
  it('6. asks what a body can do, not what it is', () => { for (const f of core) if (!/core\/data\/|play\/(birth|spec)|samsara\/wheel/.test(f.path)) expect(code(f.text), f.path).not.toMatch(/species\s*[!=]==/); });
  it('writes no markup', () => { for (const f of core) expect(f.text, f.path).not.toMatch(/<\/?(p|b|i|em|strong|span|div|br)\s*\/?>/); });
});
describe('the page', () => {
  it('4, 5. takes only data, views and types from core', () => { for (const f of sources('app')) for (const i of imports(f.text)) { const m = /core\/(\w+)\/(\w+)/.exec(i.from); if (m && !i.typeOnly) expect(['data', 'view', 'kernel', 'dialogue/packet', 'play/spec'].some((ok) => `${m[1]}/${m[2]}`.startsWith(ok)), `${f.path} imports ${i.from}`).toBe(true); } });
  it('has no placeholder controls', () => { for (const f of sources('app')) expect(f.text, f.path).not.toMatch(/coming soon|not implemented|TODO|FIXME|lorem/i); });
  it('says things in sentence case, without arrows', () => { for (const f of sources('app')) expect(f.text, f.path).not.toMatch(/→|text-transform:\s*uppercase/); });
});

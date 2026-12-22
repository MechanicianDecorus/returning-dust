import type { Rng } from '../kernel/rng.ts';

export type Slots = Record<string, string | number | null | undefined>;

/** Expand {one|other|{nested|too}} and $slots. Bars inside [[links|like this]] are left alone. */
export function weave(g: Rng, text: string, slots: Slots = {}): string {
  let i = 0;
  const parse = (stop: boolean): string[] => {
    const options: string[] = [];
    let cur = '';
    while (i < text.length) {
      if (text.startsWith('[[', i)) { const end = text.indexOf(']]', i); const to = end < 0 ? text.length : end + 2; cur += text.slice(i, to); i = to; continue; }
      const ch = text[i] as string;
      if (ch === '{') { i++; cur += g.pick(parse(true)); continue; }
      if (stop && ch === '|') { options.push(cur); cur = ''; i++; continue; }
      if (stop && ch === '}') { i++; options.push(cur); return options; }
      cur += ch; i++;
    }
    options.push(cur);
    return options;
  };
  const out = parse(false)[0] ?? '';
  const filled = out.replace(/\$([a-zA-Z]+)/g, (m, k: string) => (slots[k] === undefined || slots[k] === null ? m : String(slots[k])));
  // Capitalise sentence openings that a slot or an alternative left in lower case.
  return filled.replace(/(^|[.!?]\s+|^“|[.!?]”\s+)(\[\[[^|\]]+\|)?([a-z])/g, (_m, lead: string, l: string | undefined, ch: string) => `${lead}${l ?? ''}${ch.toUpperCase()}`);
}
export const pickWeave = (g: Rng, list: readonly string[], slots?: Slots): string => weave(g, g.pick(list), slots);
export const plain = (s: string): string => s.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1');
export const listing = (xs: readonly string[]): string => (xs.length <= 1 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

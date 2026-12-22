/** Turns core prose into elements: links, emphasis, and quiet glossary underlines on words that have earned one. */
import type { ComponentChildren, TargetedEvent } from 'preact';
import { createContext } from 'preact';
import { useContext, useRef } from 'preact/hooks';
import { GLOSSARY } from '../core/data/glossary.ts';
import { TRACKS } from '../core/data/ladders.ts';

export interface Pointer { key: string; at: DOMRect; pinned: boolean }
export const Point = createContext<(p: Pointer | null) => void>(() => undefined);

const WORDS = new Map<string, string>();
for (const k of ['qi', 'neili', 'jianghu', 'dao', 'yaoguai', 'dantian', 'duoshe'] as const) WORDS.set(k, `term:${k}`);
WORDS.set('huli jing', 'term:hulijing');
for (const t of Object.values(TRACKS)) for (const r of t.realms) WORDS.set(r.name, `realm:${t.id}:${r.id}`);
const AUTO = new RegExp(`\\b(${[...WORDS.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[-]/g, '\\-')).join('|')})\\b`);
const TOKEN = /\[\[([^|\]]+)\|([^\]]+)\]\]|\*\*(.+?)\*\*|\*(.+?)\*/;

export function Link({ to, children, plain }: { to: string; children: ComponentChildren; plain?: boolean }) {
  const point = useContext(Point), timer = useRef(0), kind = to.startsWith('term:') || to.startsWith('realm:') ? 'term' : 'thing';
  const show = (e: TargetedEvent<HTMLElement>, pinned: boolean): void => point({ key: to, at: e.currentTarget.getBoundingClientRect(), pinned });
  return (
    <button type="button" class={`link ${kind}${plain ? ' plain' : ''}`} aria-haspopup="dialog" onClick={(e) => { e.stopPropagation(); clearTimeout(timer.current); show(e, true); }}
      onMouseEnter={(e) => { const el = e.currentTarget; timer.current = window.setTimeout(() => point({ key: to, at: el.getBoundingClientRect(), pinned: false }), 320); }} onMouseLeave={() => { clearTimeout(timer.current); point(null); }}>{children}</button>
  );
}
function words(s: string, used: Set<string>): ComponentChildren[] {
  const m = AUTO.exec(s); if (!m) return [s];
  const word = m[1] as string, to = WORDS.get(word) as string, head = s.slice(0, m.index), tail = s.slice(m.index + word.length);
  if (used.has(to)) return [head, word, ...words(tail, used)];
  used.add(to); return [head, <Link to={to}>{word}</Link>, ...words(tail, used)];
}
export function inline(s: string, used: Set<string> = new Set()): ComponentChildren[] {
  const m = TOKEN.exec(s); if (!m) return words(s, used);
  const head = words(s.slice(0, m.index), used), tail = (): ComponentChildren[] => inline(s.slice(m.index + m[0].length), used);
  if (m[1] && m[2]) { used.add(m[1]); return [...head, <Link to={m[1]}>{m[2]}</Link>, ...tail()]; }
  if (m[3]) return [...head, <strong>{inline(m[3], used)}</strong>, ...tail()];
  return [...head, <em>{inline(m[4] as string, used)}</em>, ...tail()];
}
export function Prose({ text, class: cls }: { text: string; class?: string }) {
  const used = new Set<string>();
  return <>{text.split('\n\n').map((p, i) => <p key={i} class={cls}>{inline(p, used)}</p>)}</>;
}
export const bare = (s: string): string => s.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1').replace(/\*+/g, '');
export function lookup(key: string): { title: string; short: string; more: string } | null {
  if (key.startsWith('term:')) { const g = GLOSSARY[key.slice(5) as keyof typeof GLOSSARY]; return g ? { title: g.term, short: g.short, more: g.more } : null; }
  if (key.startsWith('realm:')) { const [, t, r] = key.split(':') as [string, keyof typeof TRACKS, string], track = TRACKS[t], i = track.realms.findIndex((x) => x.id === r), realm = track.realms[i]; return realm ? { title: realm.name, short: realm.gloss, more: `${track.name}, step ${i + 1} of ${track.realms.length}.${realm.lifespan ? ` Those who reach it may live ${realm.lifespan.toLocaleString('en-US')} years.` : ''}` } : null; }
  return null;
}

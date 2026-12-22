import { useEffect, useState } from 'preact/hooks';
import type { Action, Command, Group } from '../core/play/commands.ts';
import type { View } from '../core/view/project.ts';
import { inline } from './prose.tsx';

const TABS: { id: string; name: string; groups: Group[] }[] = [
  { id: 'days', name: 'Days', groups: ['time'] }, { id: 'here', name: 'Here', groups: ['here'] }, { id: 'people', name: 'People', groups: ['people'] },
  { id: 'house', name: 'The house', groups: ['house'] }, { id: 'craft', name: 'Furnace', groups: ['craft'] }, { id: 'roots', name: 'Roots', groups: ['roots'] }, { id: 'self', name: 'Thresholds', groups: ['self'] },
];
/** Everything that can be done now, one kind at a time. */
export function Tray({ view, busy, act, show }: { view: View; busy: boolean; act(c: Command): void; show(tab: string): void }) {
  const [tab, setTab] = useState('days'), tabs = TABS.map((t) => ({ ...t, list: view.actions.filter((a) => t.groups.includes(a.group)) })).filter((t) => t.list.length), open = tabs.find((t) => t.id === tab) ?? tabs[0];
  const ready = view.actions.some((a) => a.cmd.do === 'break' && !a.disabled);
  useEffect(() => { if (ready) setTab('self'); }, [ready]);
  if (!open) return null;
  return (
    <section class="tray" aria-label="What you can do">
      <div class="tray-tabs" role="tablist">{tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t === open} onClick={() => setTab(t.id)}>{t.name}{t.id === 'people' && <small>{new Set(t.list.map((a) => a.about)).size}</small>}{t.id === 'self' && ready && <i class="dot" aria-label="a wall is ready to be tried" />}</button>)}</div>
      <div class="tray-list" role="tabpanel">
        {open.id === 'people' ? <People view={view} list={open.list} busy={busy} act={act} /> : open.id === 'roots' ? <p class="quiet">Your roots are drawn on the right. Choose where they go next. <button type="button" class="act" onClick={() => show('roots')}>Look at your roots</button></p> : <ul class="deeds">{open.list.map((a) => <Deed key={a.id} a={a} busy={busy} act={act} />)}</ul>}
      </div>
    </section>
  );
}
export function Deed({ a, busy, act, label }: { a: Action; busy: boolean; act(c: Command): void; label?: string }) {
  const off = !!a.disabled;
  return (
    <li class={`deed${off ? ' off' : ''}${a.mood ? ` ${a.mood}` : ''}`}>
      <div class="deed-head">
        {a.spans && !off ? <><strong>{label ?? a.label}</strong><span class="spans">{a.spans.map((s) => <button key={s.label} type="button" class="span" disabled={busy} onClick={() => act(s.cmd)}>{s.label}</button>)}</span></>
          : <button type="button" class="act" aria-disabled={off} disabled={busy} onClick={() => { if (!off) act(a.cmd); }}>{label ?? a.label}</button>}
      </div>
      {(a.disabled || a.hint) && <p>{off ? <span class="why">{a.disabled}</span> : inline(a.hint ?? '')}</p>}
    </li>
  );
}
function People({ view, list, busy, act }: { view: View; list: Action[]; busy: boolean; act(c: Command): void }) {
  const ids = [...new Set(list.map((a) => a.about as string))];
  return <ul class="faces">{ids.map((id) => { const k = view.people[id], mine = list.filter((a) => a.about === id); if (!k) return null; return <li key={id}><div><strong>{k.name}</strong>{k.epithet && <em>, {k.epithet}</em>}<small>{k.kin ? `${k.kin}, ` : ''}{k.rank && k.faction ? `${k.rank}, ${k.faction}` : k.job}, {k.age}. {cap(k.regardWord)}.</small></div><div class="face-acts">{mine.map((a) => <button key={a.id} type="button" class="act" aria-disabled={!!a.disabled} disabled={busy} title={a.disabled ?? a.hint ?? ''} aria-label={`${a.label}${a.disabled ? `. ${a.disabled}` : ''}`} onClick={() => { if (!a.disabled) act(a.cmd); }}>{{ talk: view.self?.caps.includes('speech') ? 'Talk' : 'Dream', watch: 'Watch' }[a.cmd.do as 'talk' | 'watch'] ?? a.label}</button>)}</div></li>; })}</ul>;
}
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

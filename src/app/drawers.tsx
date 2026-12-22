import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Save } from '../core/play/engine.ts';
import type { View } from '../core/view/project.ts';
import type { Gemini } from './gemini.ts';
import { framed } from './housing.ts';
import { Seal } from './seal.tsx';
import { branches, type Entry, type Prefs } from './store.ts';

export function Drawer({ title, close, children }: { title: string; close(): void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return <dialog class="drawer" ref={ref} aria-label={title} onClose={close} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}><div class="drawer-in"><header><h2>{title}</h2><button type="button" class="act" onClick={() => ref.current?.close()}>Close</button></header>{children}</div></dialog>;
}
/** A button that asks once more, in place, before it does something that cannot be undone. */
export function Twice({ label, sure, act, disabled }: { label: string; sure: string; act(): void; disabled?: boolean }) {
  const [asked, setAsked] = useState(false);
  return asked ? <span class="twice"><button type="button" class="act grave" onClick={() => { setAsked(false); act(); }}>{sure}</button><button type="button" class="act" onClick={() => setAsked(false)}>No</button></span> : <button type="button" class="act" disabled={disabled} onClick={() => setAsked(true)}>{label}</button>;
}

export interface SavesProps { view: View | null; list: Entry[]; page: string | null; busy: boolean; durable: boolean; keep(name: string): Promise<void>; open(id: string): Promise<void>; remove(id: string): Promise<void>; exportOne(id: string | null): Promise<string>; importOne(f: File): Promise<string | null>; verify(): Promise<string> }
export function Saves({ view, list, page, busy, durable, keep, open, remove, exportOne, importOne, verify }: SavesProps) {
  const [name, setName] = useState(''), [word, setWord] = useState<string | null>(null), file = useRef<HTMLInputElement>(null), sealed = view?.mode === 'sealed', runs = [...new Set(list.map((e) => e.run))];
  return (
    <div class="saves">
      {view && (sealed ? <p class="sealed-note"><Seal name="fate sealed" size={34} count={4} /><span>This scroll is Fate-Sealed. It keeps one page, always the latest, and writes it after everything you do.</span></p>
        : <form class="fields" onSubmit={(e) => { e.preventDefault(); void keep(name.trim() || view.line).then(() => { setName(''); setWord('Page kept.'); }); }}><label>Keep this page as<input value={name} maxLength={60} placeholder={`${view.line}, ${view.here?.title ?? ''}`} onInput={(e) => setName(e.currentTarget.value)} /></label><button type="submit" class="act primary" disabled={busy}>Keep page</button></form>)}
      <div class="inline">{view && <button type="button" class="act" disabled={busy} onClick={() => void exportOne(null).then(setWord)}>Export current page to a file</button>}<button type="button" class="act" onClick={() => file.current?.click()}>Import a file</button><input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void importOne(f).then((w) => setWord(w ?? 'Imported. It is in the list below.')); e.currentTarget.value = ''; }} />{view && <button type="button" class="act" disabled={busy} onClick={() => { setWord('Living it again from the first day…'); void verify().then(setWord); }}>Check this scroll</button>}</div>
      {word && <p role="status">{word}</p>}
      {!durable && <p class="why">This browser will not store anything. Pages last until the tab is closed; export the ones you care about.</p>}
      {runs.length === 0 && <p class="quiet">No pages yet. The game keeps your latest one by itself; anything you keep here is a place you can come back to.</p>}
      {runs.map((run) => { const mine = branches(list.filter((e) => e.run === run)); return <section key={run} class="run"><h3>The world of “{mine[0]!.entry.seed}”</h3><ul>{mine.map(({ entry: e, depth }) => <li key={e.id} style={{ '--depth': Math.min(depth, 6) }} class={`${e.id === page ? 'now ' : ''}${e.kind}`}><div><strong>{e.kind === 'auto' ? 'Latest page' : e.kind === 'sealed' ? 'The sealed page' : e.name}</strong><small>{e.line}. {e.when}, {e.place}. {e.lives > 1 ? `Life ${e.lives}. ` : ''}Written {new Date(e.at).toLocaleString()}.</small></div><span class="face-acts"><button type="button" class="act" disabled={busy} onClick={() => void open(e.id)}>Open</button><button type="button" class="act" onClick={() => void exportOne(e.id).then(setWord)}>Export</button><Twice label="Burn" sure="Burn it for good" act={() => void remove(e.id)} /></span></li>)}</ul></section>; })}
    </div>
  );
}

export function Settings({ prefs, set, view, seal, gemini, busy }: { prefs: Prefs; set(p: Prefs): void; view: View | null; seal(mode: 'free' | 'sealed'): void; gemini: Gemini; busy: boolean }) {
  const g = prefs.gemini, [word, setWord] = useState<string | null>(null), [models, setModels] = useState<string[]>([]), [trying, setTrying] = useState(false), tune = (x: Partial<Prefs['gemini']>): void => set({ ...prefs, gemini: { ...g, ...x } });
  const Pick = <K extends 'theme' | 'size' | 'motion'>({ k, label, of }: { k: K; label: string; of: [Prefs[K], string][] }) => <div class="set"><span>{label}</span><span class="segments" role="group" aria-label={label}>{of.map(([v, t]) => <button key={v} type="button" aria-pressed={prefs[k] === v} onClick={() => set({ ...prefs, [k]: v })}>{t}</button>)}</span></div>;
  return (
    <div class="settings">
      <section><h3>Paper</h3><Pick k="theme" label="Colour" of={[['parchment', 'Archive parchment'], ['sumi', 'Dark sumi-e']]} /><Pick k="size" label="Text" of={[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]} /><Pick k="motion" label="Movement" of={[['full', 'Some'], ['less', 'None']]} /></section>
      {view && <section><h3>Fate</h3><p class="sealed-note"><Seal name={view.mode === 'sealed' ? 'fate sealed' : 'open scroll'} hollow={view.mode !== 'sealed'} size={40} count={4} /><span>{view.mode === 'sealed' ? 'Fate-Sealed. One page, always the latest.' : 'Open scroll. You may keep pages and return to them.'}</span></p>
        {view.mode === 'sealed' ? <Twice label="Break the seal" sure="Break it. The scroll will remember" disabled={busy} act={() => seal('free')} /> : <Twice label="Seal this scroll" sure="Seal it, and give up going back" disabled={busy} act={() => seal('sealed')} />}
        {view.seals.length > 0 && <p class="quiet">{view.seals.join('. ')}.</p>}</section>}
      <section>
        <h3>Voices</h3>
        <p>The game writes all its own dialogue and needs no network. If you have a Google Gemini key, people can answer you in freer words. The game still decides what they agree to.</p>
        {framed ? <p class="why">This copy is running inside another site, which does not let it reach Google. Run the game from its own files to use a key.</p> : <>
        <div class="set"><span>Use Gemini for conversations</span><span class="segments" role="group" aria-label="Use Gemini"><button type="button" aria-pressed={!g.on} onClick={() => tune({ on: false })}>No</button><button type="button" aria-pressed={g.on} onClick={() => tune({ on: true })}>Yes</button></span></div>
        <div class="fields"><label>API key<input type="password" value={g.key} autocomplete="off" spellcheck={false} onInput={(e) => tune({ key: e.currentTarget.value.trim() })} /></label><label>Model<input value={g.model} list="models" spellcheck={false} onInput={(e) => tune({ model: e.currentTarget.value.trim() })} /><datalist id="models">{models.map((m) => <option key={m} value={m} />)}</datalist></label><label>Requests a minute, at most<input type="number" min={1} max={60} value={g.perMinute} onInput={(e) => { const n = e.currentTarget.valueAsNumber; if (n >= 1 && n <= 60) tune({ perMinute: Math.floor(n) }); }} /></label></div>
        <div class="inline"><button type="button" class="act" disabled={!g.key || trying} onClick={() => { setTrying(true); setWord('Asking Google…'); void gemini.models().then((r) => { setTrying(false); if (r.ok) { setModels(r.names); setWord(`The key works. It can use ${r.names.length} models${r.names.includes(g.model) || g.model.endsWith('-latest') ? '' : `, but not ${g.model}`}.`); } else setWord(r.why); }); }}>Test the key</button>{g.key && <button type="button" class="act" onClick={() => tune({ key: '', on: false })}>Forget the key</button>}</div>
        {word && <p role="status">{word}</p>}
        <p class="quiet">The key stays in this browser and is sent only to Google. It is never written into a save. What goes with it: the person you are speaking to, what they know of you, the place, and your words. On Google’s free tier, that text may be used to improve their products.</p>
        </>}
      </section>
    </div>
  );
}
/** Read a file somebody gave us. It has to be a save, and it has to be one the engine can open. */
export function readSave(text: string): Save | null {
  try { const x = JSON.parse(text) as { returningDust?: number; save?: Save } & Partial<Save>, s = (x.save ?? x) as Save; return s.v === 1 && typeof s.game?.seed === 'string' && Array.isArray(s.log) && typeof s.state === 'object' && typeof s.hash === 'string' ? s : null; } catch { return null; }
}

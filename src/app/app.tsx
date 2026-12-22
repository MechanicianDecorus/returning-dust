import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Command, NewGame } from '../core/play/commands.ts';
import type { View } from '../core/view/project.ts';
import { Create } from './create.tsx';
import { Drawer, Saves, Settings, readSave } from './drawers.tsx';
import { LivesPage, MemoryPage, NewsPage, PeoplePage, PowersPage, RootsPage, SatchelPage, SelfPage, tabsFor, type TabId } from './folio.tsx';
import { Gemini } from './gemini.ts';
import { giveFile } from './housing.ts';
import { InkMap } from './map.tsx';
import { Point, Prose, bare, inline, lookup, type Pointer } from './prose.tsx';
import { Bar, SceneCard } from './scene.tsx';
import { Seal } from './seal.tsx';
import { type Entry, type Kept, type Prefs, type Shelf, memoryShelf, openShelf, readPrefs, writePrefs } from './store.ts';
import { Hills, Title } from './title.tsx';
import { Tray, cap } from './tray.tsx';
import { World } from './world.ts';

type Screen = 'title' | 'create' | 'play';
interface Book { run: string; page: string | null }
const message = (x: unknown): string => (x instanceof Error ? x.message : String(x));

export function App() {
  const world = useMemo(() => new World(), []), [prefs, setPrefs] = useState<Prefs>(readPrefs), gemini = useMemo(() => new Gemini(prefs.gemini), []);
  const [screen, setScreen] = useState<Screen>('title'), [view, setView] = useState<View | null>(null), [busy, setBusy] = useState(false), [progress, setProgress] = useState<number | null>(null), [waiting, setWaiting] = useState(false);
  const [drawer, setDrawer] = useState<'saves' | 'settings' | null>(null), [error, setError] = useState<string | null>(null), [point, setPoint] = useState<Pointer | null>(null), [list, setList] = useState<Entry[]>([]), [shelf, setShelf] = useState<Shelf>(memoryShelf), [tab, setTab] = useState<TabId>('map'), [side, setSide] = useState(false), [focus, setFocus] = useState<{ q: number; r: number; n: number } | null>(null);
  const book = useRef<Book>({ run: '', page: null }), skip = useRef<AbortController | null>(null), busyNow = useRef(false), leave = useRef(0);

  useEffect(() => { void openShelf().then(async (s) => { setShelf(s); setList(await s.list()); }); }, []);
  useEffect(() => { document.documentElement.dataset.paper = prefs.theme; document.documentElement.dataset.size = prefs.size; document.documentElement.dataset.motion = prefs.motion; writePrefs(prefs); gemini.configure(prefs.gemini); }, [prefs]);
  useEffect(() => { const esc = (e: KeyboardEvent): void => { if (e.key === 'Escape') setPoint(null); }; const off = (): void => setPoint(null); addEventListener('keydown', esc); addEventListener('click', off); return () => { removeEventListener('keydown', esc); removeEventListener('click', off); }; }, []);

  /** Write the page down. Sealed scrolls have one record; open ones have a latest page and whatever the reader keeps. */
  const write = async (v: View, kind: Entry['kind'], name = ''): Promise<void> => {
    const save = await world.call('save', {}), run = book.current.run, id = kind === 'kept' ? `${run}:${Date.now().toString(36)}` : `${run}:${kind}`;
    const entry: Kept = { id, run, parent: kind === 'sealed' ? null : book.current.page, kind, name, line: v.line, when: `${v.date.text.split(',')[0]}, ${v.date.year.charAt(0).toLowerCase()}${v.date.year.slice(1)}`, place: v.here?.title ?? 'between lives', at: Date.now(), commands: save.log.length, seed: v.seed, lives: v.lives.length + (v.self ? 1 : 0), save };
    try {
      await shelf.put(entry); if (kind === 'kept') book.current.page = id;
      // Sealing gives up the way back, so the other pages of this scroll go with it.
      if (kind === 'sealed') for (const e of await shelf.list()) if (e.run === run && e.id !== id) await shelf.remove(e.id);
      // Breaking the seal leaves no sealed page behind to go back to and pretend.
      if (kind === 'auto') await shelf.remove(`${run}:sealed`);
      setList(await shelf.list());
    } catch (x) { setError(`The page could not be kept: ${message(x)} Export it to a file to be safe.`); }
  };
  const guard = async (job: () => Promise<void>): Promise<void> => {
    if (busyNow.current) return; busyNow.current = true; setBusy(true); setError(null); setPoint(null);
    try { await job(); } catch (x) { setError(message(x)); } finally { busyNow.current = false; setBusy(false); setProgress(null); }
  };
  const lived = useRef(0);
  const settle = async (v: View): Promise<void> => { if (v.lives.length !== lived.current) { lived.current = v.lives.length; gemini.forget(); } setView(v); await write(v, v.mode === 'sealed' ? 'sealed' : 'auto'); };
  const act = useCallback((cmd: Command) => guard(async () => { setSide(false); await settle(await world.call('do', { cmd }, setProgress)); }), [shelf]);
  /** Talk goes past the optional voice first. If it is off, slow, refused or odd, the engine has its own lines. */
  const speak = (cmd: Extract<Command, { do: 'choose' | 'say' }>, stance: string, text: string): Promise<void> => guard(async () => {
    let out: Command = cmd;
    if (prefs.gemini.on && prefs.gemini.key && view?.scene?.kind === 'talk') {
      const p = await world.call('packet', { stance, text });
      if (p) { skip.current = new AbortController(); setWaiting(true); const reply = await gemini.speak(p.packet, p.allowed, skip.current.signal).finally(() => setWaiting(false)); if (reply) out = { ...cmd, reply }; }
    }
    await settle(await world.call('do', { cmd: out }, setProgress));
  });
  const begin = (game: NewGame): Promise<void> => guard(async () => { const v = await world.call('new', { game }); gemini.forget(); book.current = { run: `${game.seed}~${Date.now().toString(36)}`, page: null }; setTab('map'); setScreen('play'); await settle(v); });
  const open = (id: string): Promise<void> => guard(async () => {
    const k = await shelf.get(id); if (!k) throw new Error('That page is gone.');
    const v = await world.call('load', { save: k.save }); gemini.forget(); lived.current = v.lives.length; book.current = { run: k.run, page: k.kind === 'kept' ? k.id : k.parent }; setDrawer(null); setTab('map'); setView(v); setScreen('play');
  });
  const download = async (id: string | null): Promise<string> => {
    const save = id ? (await shelf.get(id))?.save : await world.call('save', {}); if (!save) return 'That page is gone.';
    return giveFile(`returning-dust-${save.game.seed.replace(/[^\w-]+/g, '-')}-${save.log.length}.json`, JSON.stringify({ returningDust: 1, save }));
  };
  const bring = async (f: File): Promise<string | null> => {
    const save = readSave(await f.text()); if (!save) return 'That file is not a page from this game.';
    let failed: string | null = null;
    await guard(async () => {
      let v: View; try { v = await world.call('load', { save }); gemini.forget(); } catch (x) { failed = message(x); return; }
      book.current = { run: `${save.game.seed}~${Date.now().toString(36)}`, page: null }; setTab('map'); setScreen('play'); await settle(v);
    });
    return failed;
  };
  const verify = async (): Promise<string> => { let out = 'Something else is going on. Try again in a moment.'; await guard(async () => { const r = await world.call('verify', {}, setProgress); out = r.same ? `Lived again from the first day, ${r.commands} deeds in ${(r.ms / 1000).toFixed(1)} seconds, and it came out the same.` : 'Lived again, it came out differently. This page was changed by hand, or by another version of the game.'; }); return out; };

  const showPoint = useCallback((p: Pointer | null) => { clearTimeout(leave.current); if (p) setPoint((was) => (was?.pinned && !p.pinned ? was : p)); else leave.current = window.setTimeout(() => setPoint((was) => (was?.pinned ? was : null)), 220); }, []);
  const find = (q: number, r: number): void => { setTab('map'); setSide(true); setFocus({ q, r, n: Date.now() }); };
  const tabs = view ? tabsFor(view) : [], shown = tabs.find((t) => t.id === tab)?.id ?? tabs[tabs.length - 1]?.id ?? 'map', last = list[0] ?? null;
  const page = { view: view as View, busy, act: (c: Command) => void act(c), find };
  const voice = prefs.gemini.on ? (gemini.status.kind === 'trouble' ? `${gemini.status.why} The game is speaking for them.` : gemini.status.kind === 'resting' ? `${gemini.status.why} The game is speaking for them meanwhile.` : null) : null;
  return (
    <Point.Provider value={showPoint}>
      {screen === 'title' && <Title last={last} durable={shelf.durable} error={error} onContinue={() => last && void open(last.id)} onNew={() => setScreen('create')} onSaves={() => setDrawer('saves')} onSettings={() => setDrawer('settings')} />}
      {screen === 'create' && <Create world={world} busy={busy} error={error} begin={(g) => void begin(g)} back={() => setScreen('title')} />}
      {screen === 'play' && view && (
        <div class={`desk${side ? ' side-open' : ''}`}>
          <header class="top">
            <button type="button" class="mast" onClick={() => setScreen('title')} aria-label="Returning Dust. Back to the title page"><Seal name="returning dust" count={4} size={30} /></button>
            <p class="when"><strong>{view.date.text}</strong><span>{view.date.year}</span></p>
            {view.self && <Vitals view={view} />}
            <div class="top-acts"><button type="button" class="mode" onClick={() => setDrawer('settings')} title={view.mode === 'sealed' ? 'Fate-Sealed: one page, always the latest' : 'Open scroll: pages can be kept and returned to'}><Seal name={view.mode === 'sealed' ? 'fate sealed' : 'open scroll'} hollow={view.mode !== 'sealed'} count={4} size={24} /><span>{view.mode === 'sealed' ? 'Fate-Sealed' : 'Open scroll'}</span></button><button type="button" class="act" onClick={() => setDrawer('saves')}>Pages</button><button type="button" class="act" onClick={() => setDrawer('settings')}>Settings</button></div>
          </header>
          {(busy || waiting) && <div class="passing" role="progressbar" aria-label="Time is passing"><i style={progress !== null ? { width: `${Math.round(progress * 100)}%`, animation: 'none' } : undefined} /></div>}
          <main class={`read${view.scene && ['death', 'samsara', 'veil'].includes(view.scene.kind) ? ' still' : ''}`}>
            {view.scene && ['death', 'samsara', 'veil'].includes(view.scene.kind) && <Hills seed={`${view.seed}${view.scene.kind}`} />}
            <Chronicle view={view} />
            <div class="foot">
              {error && <p class="why" role="alert">{error}</p>}
              {view.scene ? <SceneCard view={view} busy={busy} waiting={waiting} voice={voice} onSkip={() => skip.current?.abort()} onChoose={(id) => void speak({ do: 'choose', id }, id, '')} onSay={(text) => void speak({ do: 'say', text }, 'say', text)} /> : <Tray view={view} busy={busy} act={(c) => void act(c)} show={(t) => { setTab(t as TabId); setSide(true); }} />}
            </div>
          </main>
          <aside class="folio" aria-label="What you know">
            <div class="folio-tabs" role="tablist">{tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === shown} onClick={() => { setTab(t.id); setSide(true); }}>{t.name}</button>)}</div>
            <div class="folio-page" role="tabpanel" key={shown}>
              {shown === 'map' && <InkMap world={world} view={view} busy={busy} focus={focus} onTravel={(q, r) => void act({ do: 'travel', q, r })} open={(key, at) => setPoint({ key, at, pinned: true })} />}
              {shown === 'self' && <SelfPage {...page} />}{shown === 'satchel' && <SatchelPage {...page} />}{shown === 'people' && <PeoplePage {...page} />}{shown === 'powers' && <PowersPage {...page} />}{shown === 'news' && <NewsPage {...page} />}{shown === 'memory' && <MemoryPage {...page} />}{shown === 'lives' && <LivesPage {...page} />}{shown === 'roots' && <RootsPage {...page} />}
            </div>
          </aside>
          <nav class="switch" aria-label="Page"><button type="button" aria-pressed={!side} onClick={() => setSide(false)}>Scroll</button><button type="button" aria-pressed={side} onClick={() => setSide(true)}>{shown === 'map' ? 'Map' : tabs.find((t) => t.id === shown)?.name}</button></nav>
        </div>
      )}
      {drawer === 'saves' && <Drawer title="Pages" close={() => setDrawer(null)}><Saves view={screen === 'play' ? view : null} list={list} page={book.current.page} busy={busy} durable={shelf.durable} keep={(n) => guard(async () => { if (view) await write(view, 'kept', n); })} open={open} remove={async (id) => { await shelf.remove(id); setList(await shelf.list()); }} exportOne={download} importOne={bring} verify={verify} /></Drawer>}
      {drawer === 'settings' && <Drawer title="Settings" close={() => setDrawer(null)}><Settings prefs={prefs} set={setPrefs} view={screen === 'play' ? view : null} busy={busy} gemini={gemini} seal={(mode) => void act({ do: 'seal', mode })} /></Drawer>}
      {point && <Popover p={point} view={view} find={find} close={() => setPoint(null)} stay={() => clearTimeout(leave.current)} go={() => showPoint(null)} />}
    </Point.Provider>
  );
}

function Vitals({ view }: { view: View }) {
  const s = view.self!, main = s.tracks[s.tracks.length - 1];
  return (
    <div class="vitals">
      <strong>{s.name || 'A young fox'}</strong><span class="rank">{main ? inline(main.standing) : ''}</span>
      <span class="gauge" title={`Health ${s.hp} of ${s.hpMax}`}>Health<Bar at={s.hp / s.hpMax} label={`Health, ${s.hp} of ${s.hpMax}`} tone="cinnabar" /></span>
      <span class="gauge" title={`${cap(s.forceName)} ${s.force} of ${s.forceMax}`}>{cap(s.forceName)}<Bar at={s.force / Math.max(1, s.forceMax)} label={`${s.forceName}, ${s.force} of ${s.forceMax}`} tone="jade" /></span>
      <span class="gauge" title={`${s.fedName} ${s.fed} of 100`}>{s.fedName}<Bar at={s.fed / 100} label={s.fedName} tone="ink" /></span>
      <span class="gauge" title={`Mood ${s.mood} of 100`}>Mood<Bar at={s.mood / 100} label="Mood" tone="indigo" /></span>
    </div>
  );
}
/** The scroll itself: where you are, and everything that has been written since. */
function Chronicle({ view }: { view: View }) {
  const end = useRef<HTMLDivElement>(null), first = useRef(true), here = view.here, fresh = useRef(view.feed[view.feed.length - 1]?.n ?? 0), was = useRef(view.turn === 0 ? 0 : fresh.current);
  const newest = view.feed[view.feed.length - 1]?.n ?? 0; if (newest !== fresh.current) { was.current = fresh.current; fresh.current = newest; }
  useEffect(() => { const box = end.current?.parentElement; if (!box) return; const calm = first.current || document.documentElement.dataset.motion === 'less' || matchMedia('(prefers-reduced-motion: reduce)').matches; first.current = false; const at = box.querySelector<HTMLElement>('.fresh') ?? end.current; const top = at ? at.offsetTop - box.clientHeight * 0.32 : box.scrollHeight; box.scrollTo({ top: Math.max(top, 0), behavior: calm ? 'auto' : 'smooth' }); }, [newest, view.turn, !!view.scene]);
  return (
    <div class="chronicle" tabIndex={0} aria-label="What has happened">
      <ol aria-live="polite">{view.feed.map((f) => <li key={f.n} class={`entry ${f.kind} reg-${f.reg}${f.n > was.current ? ' fresh' : ''}`}>{f.kind === 'fate' && <Seal name={bare(f.text).slice(0, 30)} size={34} count={2} />}<Prose text={f.text} /></li>)}</ol>
      {here && !view.scene && <section class="place"><h2>{here.title}</h2><Prose text={here.text} />{(here.qiWord || here.suspicion) && <p class="quiet">{here.qiWord && inline(`The [[term:qi|qi]] is ${here.qiWord}.`)} {here.suspicion && <span class="why">{here.suspicion}.</span>}</p>}</section>}
      <div ref={end} />
    </div>
  );
}
function Popover({ p, view, find, close, stay, go }: { p: Pointer; view: View | null; find(q: number, r: number): void; close(): void; stay(): void; go(): void }) {
  const ref = useRef<HTMLDivElement>(null), [more, setMore] = useState(false), [pos, setPos] = useState({ left: -9999, top: 0 });
  useEffect(() => { setMore(false); }, [p.key]);
  useEffect(() => { const el = ref.current; if (!el) return; const w = el.offsetWidth, h = el.offsetHeight, left = Math.max(10, Math.min(innerWidth - w - 10, p.at.left + p.at.width / 2 - w / 2)), above = p.at.top - h - 8; setPos({ left, top: above > 8 ? above : Math.min(innerHeight - h - 10, p.at.bottom + 8) }); }, [p, more]);
  useEffect(() => { if (!p.pinned) return; const was = document.activeElement as HTMLElement | null; ref.current?.focus(); return () => { if (was?.isConnected) was.focus(); }; }, [p.key, p.pinned]);
  const term = lookup(p.key), body = term ? null : entity(p.key, view);
  if (!term && !body) return null;
  return (
    <div class="popover" ref={ref} role="dialog" aria-label={term?.title ?? body?.title} tabIndex={-1} style={{ left: `${pos.left}px`, top: `${pos.top}px` }} onClick={(e) => e.stopPropagation()} onMouseEnter={stay} onMouseLeave={go}>
      {term ? <><h3>{term.title}</h3><p>{term.short}</p>{more ? <p>{term.more}</p> : <button type="button" class="act" onClick={() => setMore(true)}>More about this</button>}</> : body && <><h3>{body.title}</h3>{body.lines.map((l, i) => <p key={i}>{l}</p>)}{body.at && <button type="button" class="act" onClick={() => { find(body.at!.q, body.at!.r); close(); }}>Show on the map</button>}</>}
    </div>
  );
}
/** What you know about a person, a place or a house. Nothing here was looked up in the world itself. */
function entity(key: string, view: View | null): { title: string; lines: string[]; at?: { q: number; r: number } } | null {
  if (!view) return null;
  const k = view.people[key]; if (k) return { title: k.epithet ? `${k.name}, ${k.epithet}` : k.name, lines: [k.dead ? k.dead : `${cap([k.rank && k.faction ? `${k.rank}, ${k.faction}` : k.job, `about ${k.age}`, k.place].filter(Boolean).join(', '))}.${k.kin ? ` ${cap(k.kin)}.` : ''}`, `${cap(k.regardWord)}. ${cap(k.strength)}.`, ...(k.nature.length ? [`You would say: ${k.nature.join(', ')}.`] : []), ...k.notes.slice(-4)] };
  const p = view.places.find((x) => x.id === key); if (p) return { title: p.name, lines: [`${p.away ? `${p.away * 20} li from here` : 'You are here'}.`, p.s === 'seen' ? 'You have been there.' : `You know of it from ${p.source}.`], at: { q: p.q, r: p.r } };
  const f = view.factions.find((x) => x.id === key); if (f) return { title: f.name, lines: [`“${f.creed}”`, `${f.leader ? `Led by ${f.leader}. ` : ''}${cap(f.might)}. You: ${f.standing.toLowerCase()}.`] };
  const r = view.self?.relics.find((x) => x.id === key); if (r) return { title: r.name, lines: [r.about, ...r.history] };
  const l = view.lives.find((x) => `life:${x.life}` === key); if (l) return { title: l.name, lines: [`${l.origin}. Died of ${l.cause}, aged ${l.age}.`, ...l.epitaph] };
  return null;
}

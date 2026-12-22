import type { ComponentChildren } from 'preact';
import { ATTRS, ATTR_INFO } from '../core/data/attributes.ts';
import type { Command } from '../core/play/commands.ts';
import type { View } from '../core/view/project.ts';
import { inline, Prose } from './prose.tsx';
import { Seal } from './seal.tsx';
import { Deed, cap } from './tray.tsx';

export type TabId = 'map' | 'self' | 'satchel' | 'people' | 'powers' | 'news' | 'memory' | 'lives' | 'roots';
export function tabsFor(v: View): { id: TabId; name: string }[] {
  const t: { id: TabId; name: string; when?: boolean }[] = [{ id: 'map', name: 'Map', when: !!v.self }, { id: 'roots', name: 'Roots', when: !!v.self?.roots }, { id: 'self', name: 'Self', when: !!v.self }, { id: 'satchel', name: 'Satchel', when: !!v.self && (v.self.caps.includes('hands') || v.self.items.length > 0 || v.self.relics.length > 0) }, { id: 'people', name: 'People', when: Object.keys(v.people).length > 0 }, { id: 'powers', name: 'Powers', when: v.factions.length > 0 }, { id: 'news', name: 'News', when: v.rumours.length > 0 }, { id: 'memory', name: 'Memories', when: v.memories.length > 0 || v.lives.length > 0 }, { id: 'lives', name: 'Past lives', when: v.lives.length > 0 }];
  return t.filter((x) => x.when !== false);
}
interface Props { view: View; busy: boolean; act(c: Command): void; find(q: number, r: number): void }
const Row = ({ name, children }: { name: string; children: ComponentChildren }) => <div class="row"><dt>{name}</dt><dd>{children}</dd></div>;

export function SelfPage({ view, busy, act }: Props) {
  const s = view.self!, own = view.actions.filter((a) => a.group === 'self');
  return (
    <div class="page">
      <header class="who"><Seal name={s.name || 'fox'} size={52} /><div><h2>{s.name || 'You have no name yet'}</h2><p>{s.guise ? `Going by ${s.guise}. ` : ''}{s.speciesName}, {s.age}, {s.ageWord}. {s.origin}.{s.epithet ? ` Known as ${s.epithet}.` : ''}</p></div></header>
      {s.tracks.map((t) => <section key={t.id}><h3>{t.name}</h3><p class="standing">{inline(t.standing)}</p><span class="bar jade tall" role="meter" aria-label={`Progress through ${t.realm}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t.prog * 100)}><i style={{ width: `${t.prog * 100}%` }} /></span><p class="quiet">{t.gloss}{t.next ? ` After it, ${t.next}.` : ''}{t.note ? ` ${t.note}` : ''}</p></section>)}
      {own.length > 0 && <section><h3>Thresholds</h3><ul class="deeds">{own.map((a) => <Deed key={a.id} a={a} busy={busy} act={act} />)}</ul></section>}
      <section><h3>What you want</h3><p><strong>{s.ambition.name}.</strong> {s.ambition.about} <em>{s.ambition.progress}</em></p></section>
      <section><h3>Body and temper</h3><dl class="attrs">{ATTRS.map((a) => <div key={a} title={ATTR_INFO[a].about}><dt>{ATTR_INFO[a].name}</dt><dd>{s.attrs[a]}</dd></div>)}</dl>
        <dl class="rows"><Row name="Might">{s.might}</Row>{s.root && <Row name="Spirit root">{s.root}</Row>}{s.home && <Row name="Home">{s.home}</Row>}{s.spouse && <Row name="Married to">{s.spouse}</Row>}{s.kids.length > 0 && <Row name="Children">{s.kids.join(', ')}</Row>}{s.faction && <Row name="House">{cap(s.faction.rank)} of {s.faction.name}, {s.faction.merit} merit{s.faction.need ? `, ${s.faction.need} for the next belt` : ''}</Row>}{(s.fame > 0 || s.infamy > 0) && <Row name="Name">{s.fame} praised, {s.infamy} feared</Row>}{s.tox > 0 && <Row name="Pill residue">{s.tox}</Row>}{s.demon > 0 && <Row name="Heart-demon">{s.demon}</Row>}</dl></section>
      {s.injuries.length > 0 && <section><h3>Hurts</h3><ul class="plain">{s.injuries.map((i, k) => <li key={k}><strong>{i.name}</strong><small>{i.about}</small></li>)}</ul></section>}
      {s.arts.length > 0 && <section><h3>Arts</h3><ul class="plain">{s.arts.map((a) => <li key={a.id}><strong>{a.name}</strong><span class="bar ink" role="meter" aria-label={`Mastery of ${a.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.mastery}><i style={{ width: `${a.mastery}%` }} /></span><small>{a.about}</small></li>)}</ul></section>}
      {s.skills.length > 0 && <section><h3>Skills</h3><ul class="plain">{s.skills.map((k) => <li key={k.id}><strong>{k.name}</strong>, {k.word}<small>{k.level}. {k.about}{k.world === 'mortal' ? ' A mortal craft.' : k.world === 'immortal' ? ' A craft from above the veil.' : ''}</small></li>)}</ul></section>}
      {view.sicknesses.length > 0 && s.skills.some((k) => k.id === 'medicine') && <section><h3>Casebook</h3><ul class="plain">{view.sicknesses.map((k) => <li key={k.name}><strong>{k.name}</strong><small>{k.about}</small></li>)}</ul></section>}
      {view.recipes.length > 0 && <section><h3>Recipes</h3><ul class="plain">{view.recipes.map((k) => <li key={k.id}><strong>{k.name}</strong><small>{k.about}{k.notes.length ? ` Your notes: ${k.notes.join('; ')}.` : ''}</small></li>)}</ul></section>}
      <section><h3>This life so far</h3><dl class="rows">{Object.entries(s.tally).filter(([, n]) => n > 0).map(([k, n]) => <Row key={k} name={TALLY[k] ?? k}>{n}</Row>)}</dl></section>
    </div>
  );
}
const TALLY: Record<string, string> = { healed: 'Healed', lost: 'Lost in your care', killed: 'Killed', spared: 'Spared', brewed: 'Pills brewed', duels: 'Fights', taught: 'Taught', sheltered: 'Sheltered', worship: 'Prayers received', preyed: 'Nights of hunting' };

export function SatchelPage({ view, busy, act }: Props) {
  const s = view.self!, by = (id: string) => view.actions.filter((a) => a.group === 'satchel' && a.about === id), market = view.actions.filter((a) => a.group === 'market');
  return (
    <div class="page">
      <p class="purse"><strong>{s.silver}</strong> taels{s.stones > 0 && <>, <strong>{s.stones}</strong> spirit stones</>}</p>
      {s.relics.length > 0 && <section><h3>Things with a history</h3><ul class="goods">{s.relics.map((r) => <li key={r.id}><div><strong>{r.name}</strong><small>{r.about} {r.history.join(' ')}</small></div><Acts list={by(r.id)} busy={busy} act={act} /></li>)}</ul></section>}
      <section><h3>Carried</h3>{s.items.length ? <ul class="goods">{s.items.map((i) => <li key={i.id}><div><strong>{i.name}</strong>{i.n > 1 && <span class="count">{i.n}</span>}<small>{i.about}</small></div><Acts list={by(i.id)} busy={busy} act={act} /></li>)}</ul> : <p class="quiet">Nothing but what you stand in.</p>}</section>
      {market.length > 0 ? <section><h3>For sale in {view.here?.title}</h3><ul class="goods">{market.map((a) => { const m = view.here?.market.find((x) => x.id === a.about); return <li key={a.id}><div><strong>{m?.name ?? a.label}</strong><small>{m?.about ?? a.hint}</small></div><span class="price">{m ? `${m.price} ${m.coin === 'silver' ? 'taels' : 'stones'}` : ''}</span><button type="button" class="act" disabled={busy} aria-disabled={!!a.disabled} title={a.disabled ?? ''} aria-label={`${a.label}${a.disabled ? `. ${a.disabled}` : ''}`} onClick={() => { if (!a.disabled) act(a.cmd); }}>{a.cmd.do === 'redeem' ? 'Redeem' : 'Buy'}</button></li>; })}</ul></section> : <p class="quiet">Nobody is selling anything here. Towns and villages have stalls.</p>}
    </div>
  );
}
function Acts({ list, busy, act }: { list: View['actions']; busy: boolean; act(c: Command): void }) {
  return <span class="face-acts">{list.flatMap((a) => (a.spans ?? [{ label: a.label, cmd: a.cmd }]).map((s, i) => <button key={a.id + i} type="button" class="act" disabled={busy} aria-disabled={!!a.disabled} title={a.disabled ?? ''} onClick={() => { if (!a.disabled) act(s.cmd); }}>{a.spans ? (i === 0 ? a.label : `Sell all ${s.label.replace('All ', '')}`) : a.label}</button>))}</span>;
}
export function PeoplePage({ view }: Props) {
  const all = Object.values(view.people), here = new Set(view.here?.people ?? []), sort = [...all].sort((a, b) => Number(!!b.kin) - Number(!!a.kin) || Number(here.has(b.id)) - Number(here.has(a.id)) || Math.abs(b.regard) - Math.abs(a.regard) || (a.name < b.name ? -1 : 1)), alive = sort.filter((p) => !p.dead), dead = sort.filter((p) => p.dead);
  return (
    <div class="page">
      {view.threads.length > 0 && <section><h3>What is owed</h3><ul class="plain">{view.threads.map((t, i) => <li key={i} class={`thread ${t.kind}`}><span>{t.mine ? 'You owe' : 'Owed to you by'} {inline(`[[${t.with}|${t.name}]]`)}: {THREAD[t.kind] ?? t.kind}</span><small>{t.why}</small></li>)}</ul></section>}
      <section><h3>People you know</h3><ul class="plain folk">{alive.slice(0, 60).map((p) => <li key={p.id}>{inline(`[[${p.id}|${p.name}]]`)}<small>{cap([p.kin, p.rank && p.faction ? `${p.rank}, ${p.faction}` : p.job, p.place].filter(Boolean).join(', '))}. {cap(p.regardWord)}.{here.has(p.id) ? ' Here now.' : ''}</small></li>)}</ul></section>
      {dead.length > 0 && <section><h3>The dead</h3><ul class="plain folk">{dead.slice(0, 30).map((p) => <li key={p.id}>{inline(`[[${p.id}|${p.name}]]`)}<small>{p.dead}</small></li>)}</ul></section>}
    </div>
  );
}
const THREAD: Record<string, string> = { love: 'love', favour: 'a favour', grudge: 'a grudge', blood: 'blood', oath: 'an oath', teaching: 'a teacher’s debt' };
export function PowersPage({ view }: Props) {
  return <div class="page">{view.factions.map((f) => <section key={f.id} class={`power${f.gone ? ' gone' : ''}`}><header class="who"><Seal name={f.name} size={40} count={1} hollow={f.kind === 'garrison'} /><div><h3>{f.name}</h3><p>{{ hall: 'A martial hall', sect: 'An immortal sect', garrison: 'The emperor’s soldiers' }[f.kind] ?? f.kind}. {f.gone ? 'Its gate is shut.' : cap(f.standing)}</p></div></header><p><em>“{f.creed}”</em></p><p>{f.leader ? `Led by ${f.leader}. ` : 'Nobody sits in the chair. '}{f.might ? `${cap(f.might)}. ` : ''}{f.policy ? `Lately: ${f.policy.toLowerCase()}.` : ''}</p>{f.relations.length > 0 && <ul class="plain">{f.relations.map((r) => <li key={r.name}>{r.word} {r.name}</li>)}</ul>}</section>)}</div>;
}
export function NewsPage({ view }: Props) { return <div class="page"><p class="quiet">As it was told to you. Some of it will have changed on the road.</p><ul class="plain news">{view.rumours.map((r) => <li key={r.id} class={`tone-${r.tone}`}><Prose text={`${cap(r.text)}.`} /><small>{r.place}, {r.ago}</small></li>)}</ul></div>; }
export function MemoryPage({ view }: Props) {
  return <div class="page"><p class="quiet">Pieces of other lives, as far as this one can feel them. Old homes, graves, relics and faces bring up more; so does a stronger soul.</p>{view.memories.length === 0 && <p>Nothing yet. Sometimes you hum something, and do not know where you learned it.</p>}<ul class="plain memories">{view.memories.map((m) => <li key={m.id} class={m.stage}><h3>{m.title}</h3><Prose text={m.text} /><small>{m.stage === 'fragment' ? 'A fragment. It may come back whole.' : `Life ${m.life}`}</small></li>)}</ul></div>;
}
export function LivesPage({ view, find }: Props) {
  return <div class="page"><p class="quiet">This is for you, who are holding the scroll. Whoever you are down there does not know any of it.</p>{[...view.lives].reverse().map((l) => <article key={l.life} class="life"><header class="who"><Seal name={l.name} size={48} /><div><h2>{l.name}</h2><p>{l.origin}. {l.species === 'human' ? 'Human' : l.species === 'huli-jing' ? 'Huli jing' : 'Spirit plant'}. Died of {l.cause}, aged {l.age}.</p></div></header>{l.epitaph.map((e) => <p key={e} class="epitaph">{e}</p>)}<p>{l.summit}. Wanted: {l.ambition.name.toLowerCase()} ({l.ambition.done ? 'and had it' : 'and did not get it'}).{l.mourners.length ? ` Mourned by ${l.mourners.join(', ')}.` : ' Nobody came.'}{l.heirlooms.length ? ` Left: ${l.heirlooms.join('; ')}.` : ''}</p><dl class="rows">{l.ledger.map((r) => <Row key={r.label} name={r.label}>{r.value}</Row>)}</dl><details><summary>The whole of it</summary><ol class="milestones">{l.milestones.map((m, i) => <li key={i}><span>{Math.max(0, Math.floor((m.t - l.born) / 1440))}</span>{inline(m.text)}</li>)}</ol></details>{l.grave && view.self && <button type="button" class="act" onClick={() => find(l.grave!.q, l.grave!.r)}>Show the grave on the map</button>}</article>)}</div>;
}
const NODE: Record<string, string> = { soil: 'M-4 2q4-5 8 0', water: 'M-5 0q2.5-3 5 0t5 0M-5 3q2.5-3 5 0t5 0', stone: 'M-4 3l1-6 5-1 3 5-2 3z', corpse: 'M0-4a2 2 0 1 0 .1 0M0 0v4M-3 1h6', vein: 'M-1-5l-3 6h4l-2 5 5-7H0l2-4z', rival: 'M0 5v-7M0-2l-3-3M0-2l3-3M0 1l-3-2M0 1l3-2', mycelium: 'M-5 3Q-2-4 0 0T5-3M-2 4Q0 0 4 3', relic: 'M0-5L4 0 0 5-4 0z', footing: 'M-3-4v5q0 3-1 3M3-4v5q0 3 1 3' };
export function RootsPage({ view, busy, act }: Props) {
  const net = view.self!.roots!, by = new Map(net.nodes.map((n) => [n.id, n])), can = view.actions.filter((a) => a.group === 'roots'), S = 24;
  return (
    <div class="page">
      <p>You have <strong>{net.thread}</strong> lengths of root-thread. “Send roots down” spins more.</p>
      <svg class="roots" viewBox="-108 -108 216 216" role="img" aria-label="What your roots hold, and what they can reach. The list below offers the same choices.">
        {net.links.map(([a, b]) => { const p = by.get(a), q = by.get(b); return p && q ? <path key={`${a}-${b}`} class={p.held && q.held ? 'held' : 'dark'} d={`M${p.x * S} ${p.y * S}Q${(p.x + q.x) * S * 0.5 + (p.y - q.y) * 5} ${(p.y + q.y) * S * 0.5 + (q.x - p.x) * 5} ${q.x * S} ${q.y * S}`} /> : null; })}
        {net.nodes.map((n) => { const a = can.find((x) => x.about === String(n.id)); return <g key={n.id} class={`node ${n.kind}${n.held ? ' held' : ''}${a && !a.disabled ? ' ready' : ''}`} transform={`translate(${n.x * S} ${n.y * S})`} onClick={() => { if (a && !a.disabled && !busy) act(a.cmd); }}><title>{a ? `${a.label}. ${a.disabled ?? a.hint}` : n.kind}</title><circle r={n.id === 0 ? 10 : 8} /><path d={n.id === 0 ? 'M0 5V-5M0-1L-4-5M0 1L4-3' : NODE[n.kind] ?? ''} /></g>; })}
      </svg>
      <ul class="deeds">{can.map((a) => <Deed key={a.id} a={a} busy={busy} act={act} />)}</ul>
    </div>
  );
}

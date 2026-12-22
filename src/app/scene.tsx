import { useEffect, useRef, useState } from 'preact/hooks';
import type { ScenePanel } from '../core/sim/state.ts';
import type { View } from '../core/view/project.ts';
import { Prose, inline } from './prose.tsx';
import { Seal } from './seal.tsx';

const ELEMENT = ['Wood', 'Fire', 'Earth', 'Metal', 'Water'] as const, EXAM = { look: 'Looking', listen: 'Listening', ask: 'Asking', pulse: 'The pulse' } as const;
export function SceneCard({ view, busy, waiting, onChoose, onSay, onSkip, voice }: { view: View; busy: boolean; waiting: boolean; onChoose(id: string): void; onSay(text: string): void; onSkip(): void; voice: string | null }) {
  const s = view.scene!, top = useRef<HTMLHeadingElement>(null), [text, setText] = useState(''), key = `${view.turn}`;
  useEffect(() => { top.current?.focus({ preventScroll: true }); top.current?.closest('.foot')?.scrollTo({ top: 0 }); }, [key]);
  useEffect(() => { const press = (e: KeyboardEvent): void => { if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, [role=dialog]')) return; const n = Number(e.key), c = Number.isInteger(n) && n > 0 ? s.choices[n - 1] : undefined; if (c && !c.disabled && !busy) { e.preventDefault(); onChoose(c.id); } }; addEventListener('keydown', press); return () => removeEventListener('keydown', press); });
  return (
    <section class={`scene reg-${s.register} kind-${s.kind}`} aria-labelledby="scene-title">
      <h2 id="scene-title" tabIndex={-1} ref={top}>{inline(s.title)}</h2>
      <div class="scene-body">{s.body.map((b, i) => <Prose key={`${key}${i}`} text={b} />)}</div>
      {s.panel && <Panel p={s.panel} pick={onChoose} />}
      {s.kind === 'talk' && !busy && (
        <form class="say" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onSay(text.trim()); setText(''); } }}>
          <label for="say">In your own words</label><input id="say" value={text} maxLength={280} autocomplete="off" onInput={(e) => setText(e.currentTarget.value)} /><button type="submit" class="act" disabled={!text.trim()}>Say it</button>
        </form>
      )}
      {waiting ? <p class="thinking" role="status">They are finding the words. <button type="button" class="act" onClick={onSkip}>Let the game speak for them</button></p> : (
        <ol class={`choices${s.kind === 'samsara' && s.panel?.kind === 'samsara' && s.panel.picked === null ? ' hidden-list' : ''}`}>{s.choices.map((c, i) => <li key={c.id}><button type="button" class={`choice ${c.mood ?? ''}`} aria-disabled={!!c.disabled} disabled={busy} onClick={() => { if (!c.disabled) onChoose(c.id); }}><span>{c.label}{i < 9 && <kbd aria-hidden="true">{i + 1}</kbd>}</span>{(c.disabled || c.hint) && <small>{c.disabled ?? c.hint}</small>}</button></li>)}</ol>
      )}
      {voice && s.kind === 'talk' && <p class="quiet">{voice}</p>}
    </section>
  );
}
function Panel({ p, pick }: { p: ScenePanel; pick(id: string): void }) {
  switch (p.kind) {
    case 'battle': return (
      <div class="duel" aria-label="The fight">
        <div><strong>{p.you.name}</strong><Bar at={p.you.hp} label="Your health" tone="cinnabar" /><Bar at={p.you.force} label="Your strength in reserve" tone="jade" /></div>
        <div class="duel-mid"><span>{p.phase}</span><Edge at={p.edge} /></div>
        <div class="them"><strong>{inline(p.foe.name)}</strong><Bar at={p.foe.hp} label="Their health" tone="ink" /><small>{p.foe.word}. {inline(p.foe.art)}</small></div>
      </div>
    );
    case 'patient': return (
      <div class="case">
        <dl>{p.signs.map((x) => <div key={x.exam}><dt>{EXAM[x.exam]}</dt><dd class={x.text ? '' : 'none'}>{x.text ? inline(x.text) : 'Not yet examined'}{x.text && !x.sure && <small> You are not certain of it.</small>}</dd></div>)}</dl>
        {p.candidates.length > 0 && <div class="leads"><h3>What it might be</h3><ul>{p.candidates.map((x) => <li key={x.name}><strong>{x.name}</strong><span class="pips" aria-label={`Fits what you have seen ${x.fit >= 0.95 ? 'exactly' : x.fit >= 0.7 ? 'well' : x.fit >= 0.45 ? 'partly' : 'poorly'}`}>{[0, 1, 2, 3].map((i) => <i key={i} class={i < Math.round(x.fit * 4) ? 'on' : ''} />)}</span><small>{inline(x.about)}</small></li>)}</ul></div>}
      </div>
    );
    case 'furnace': return (
      <div class="furnace">
        <Pentagon target={p.target} have={p.have} />
        <div><p>Strength {p.potency} of the {p.body} it needs. {p.herbs.length ? `In the furnace: ${p.herbs.join(', ')}.` : 'The furnace is empty.'}</p><p class="quiet">The dashed shape is what the pill wants. The solid one is what you have put in.</p>
          {p.trail.length > 0 && <ol class="trail">{p.trail.map((t, i) => <li key={i}><strong>{t.flame}.</strong> {inline(t.note)}</li>)}</ol>}
          {p.notes.length > 0 && <div><h3>Your notes on this recipe</h3><ul>{p.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}</div>
      </div>
    );
    case 'talk': return null;
    case 'samsara': return p.picked !== null ? null : (
      <ul class="doors">{p.vessels.map((v, i) => <li key={v.name}><button type="button" onClick={() => pick(`v${i}`)}><Seal name={`${v.name}${v.origin}`} size={54} count={2} /><strong>{v.origin}</strong><em>{v.omen}</em><span>{v.text}</span><small>{{ human: 'A person', 'huli-jing': 'A fox', 'spirit-plant': 'A growing thing' }[v.species]}, to be called {v.name}</small></button></li>)}</ul>
    );
  }
}
export function Bar({ at, label, tone }: { at: number; label: string; tone: string }) { const n = Math.max(0, Math.min(1, at)); return <span class={`bar ${tone}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(n * 100)}><i style={{ width: `${n * 100}%` }} /></span>; }
function Edge({ at }: { at: number }) { const n = Math.max(-1, Math.min(1, at)); return <span class="edge" role="img" aria-label={n > 0.15 ? 'You have the advantage' : n < -0.15 ? 'They have the advantage' : 'Even'}><i style={{ left: `${50 + n * 46}%` }} /></span>; }
function Pentagon({ target, have }: { target: number[]; have: number[] }) {
  const pt = (i: number, r: number): string => { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; };
  const shape = (v: number[]): string => { const sum = v.reduce((a, b) => a + b, 0) || 1; return v.map((x, i) => pt(i, 8 + (x / sum) * 96)).join(' '); };
  return <svg class="pentagon" viewBox="-78 -74 156 146" role="img" aria-label={`The pill wants ${ELEMENT.map((e, i) => `${e} ${target[i]}`).join(', ')}. You have ${ELEMENT.map((e, i) => `${e} ${have[i]}`).join(', ')}.`}>{[26, 52].map((r) => <polygon key={r} class="ring" points={[0, 1, 2, 3, 4].map((i) => pt(i, r)).join(' ')} />)}{have.some((v) => v > 0) && <polygon class="have" points={shape(have)} />}<polygon class="target" points={shape(target)} />{ELEMENT.map((e, i) => { const [x, y] = pt(i, 65).split(','); return <text key={e} x={x} y={Number(y) + 4}>{e}</text>; })}</svg>;
}

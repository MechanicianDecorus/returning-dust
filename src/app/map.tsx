import type { TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Box, HexNote, Mark, Scale, Sheet } from '../core/view/maps.ts';
import { hexPath, hexXY, xyHex } from '../core/view/maps.ts';
import type { View } from '../core/view/project.ts';
import type { World } from './world.ts';
import { inline } from './prose.tsx';

const LIMIT: Record<Scale, [min: number, max: number]> = { realm: [14, 118], region: [15, 84], local: [7, 22] };
/** Small brush drawings, 20 units square, for things worth walking to. */
const GLYPH: Record<string, string> = {
  city: 'M3 16V7l3-3 3 3 1-2 1 2 3-3 3 3v9zM8 16v-4h4v4', town: 'M4 16v-5l6-5 6 5v5zM2 11l8-6.5L18 11', village: 'M5 15v-4l5-4 5 4v4z', outpost: 'M4 16V8h2V6h2v2h4V6h2v2h2v8zM8 16v-4h4v4', hall: 'M2 9q8-1 8-6 0 5 8 6M4 9v7h12V9M8 16v-4h4v4', sect: 'M3 8q7 0 7-5 0 5 7 5M5 8v3M15 8v3M3 13q7 0 7-3 0 3 7 3M5 13v4h10v-4',
  den: 'M4 15q0-9 6-9t6 9zM8 15q0-4 2-4t2 4', cave: 'M3 16L8 5l3 4 2-3 4 10zM8 16q0-5 2-5t2 5', spring: 'M4 13q3-3 6 0t6 0M4 16q3-3 6 0t6 0M8 9q-2-2 0-4M12 9q-2-2 0-4', battlefield: 'M5 5l10 10M15 5L5 15M4 12l4 4M16 12l-4 4', tomb: 'M3 15q0-8 7-8t7 8zM10 7V3', shrine: 'M4 8q6-1 6-4 0 3 6 4M6 8v8M14 8v8M6 12h8', ruin: 'M4 16V9l3-2v3l3-1v7M13 16v-6M16 16v-3', camp: 'M3 16L10 5l7 11zM10 5l3-2M10 16v-5', lair: 'M4 15q0-9 6-9t6 9zM7 11l1.5 2L10 11l1.5 2L13 11', grove: 'M10 16V9M6 9q0-5 4-5t4 5q0 2-4 2T6 9', cliff: 'M5 16V5h4l1 4h3l1 7z', valley: 'M3 6l5 9h4l5-9M8 11h4', grave: 'M6 16V8q0-4 4-4t4 4v8zM8.5 9h3', abode: 'M5 15v-4l5-4 5 4v4z',
};
const KIND: Record<string, string> = { city: 'Prefecture seat', town: 'Town', village: 'Village', outpost: 'Imperial outpost', hall: 'Martial hall', sect: 'Immortal sect', den: 'Den', cave: 'Cave', spring: 'Spring', battlefield: 'Old battlefield', tomb: 'Tomb', shrine: 'Shrine', ruin: 'Ruin', camp: 'Camp', lair: 'Lair', grove: 'Grove', cliff: 'Cliff', valley: 'Hidden valley' };
export const kindName = (k: string): string => KIND[k] ?? 'Place';

export function InkMap({ world, view, busy, onTravel, focus, open }: { world: World; view: View; busy: boolean; onTravel(q: number, r: number): void; focus: { q: number; r: number; n: number } | null; open(key: string, at: DOMRect): void }) {
  const [scale, setScale] = useState<Scale>('local'), [sheet, setSheet] = useState<Sheet | null>(null), [box, setBox] = useState<Box | null>(null), [note, setNote] = useState<(HexNote & { refuse: string | null }) | null>(null), [size, setSize] = useState({ w: 600, h: 420 });
  const frame = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; box: Box; moved: boolean; id: number } | null>(null), pinch = useRef(new Map<number, { x: number; y: number }>()), ask = useRef(0), want = useRef<Box | null>(null);
  const here = view.here;
  useEffect(() => { const el = frame.current; if (!el) return; const ro = new ResizeObserver(() => setSize({ w: Math.max(200, el.clientWidth), h: Math.max(180, el.clientHeight) })); ro.observe(el); return () => ro.disconnect(); }, []);

  // The frame took a new shape: keep the middle where it was.
  useEffect(() => { if (!box) return; const h = box.w * (size.h / size.w), b = { ...box, y: box.y + (box.h - h) / 2, h }; if (Math.abs(h - box.h) > 0.01) { setBox(b); settle(b); } }, [size.w, size.h, !!box]);

  const fetchSheet = async (s: Scale, b: Box | null): Promise<void> => {
    const n = ++ask.current, pad = b ? { x: b.x - b.w * 0.3, y: b.y - b.h * 0.3, w: b.w * 1.6, h: b.h * 1.6 } : null;
    try { const got = await world.call('map', { scale: s, box: pad }); if (n !== ask.current) return; setSheet(got); if (!b) setBox(got.scale === 'region' ? cover(got, size) : fit(got.scale === 'local' ? got.box : got.full, size)); } catch { /* The scroll was closed while the map was being drawn. */ }
  };
  // A new place underfoot, or new knowledge, redraws. The view stays where the reader left it unless the body has moved.
  useEffect(() => { void fetchSheet(scale, scale === 'local' ? null : box); }, [scale, here?.q, here?.r, view.mapRev, view.realmMap]);
  useEffect(() => { setNote(null); }, [view.turn]);
  useEffect(() => { if (!focus) return; const p = hexXY(focus.q, focus.r), s = 'region'; if (scale === 'realm') setScale(s); const w = scale === 'local' ? 14 : 34, b = fit({ x: p.x - w / 2, y: p.y - w * 0.36, w, h: w * 0.72 }, size); setBox(b); void fetchSheet(scale === 'realm' ? s : scale, b); void pick(focus.q, focus.r); }, [focus?.n]);
  const settle = (b: Box): void => { want.current = b; window.setTimeout(() => { if (want.current === b) void fetchSheet(scale, b); }, 140); };
  const move = (b: Box): void => { const [lo, hi] = LIMIT[scale], w = Math.max(lo, Math.min(hi, b.w)), h = w * (size.h / size.w), full = sheet?.full ?? b, cx = Math.max(full.x, Math.min(full.x + full.w, b.x + b.w / 2)), cy = Math.max(full.y, Math.min(full.y + full.h, b.y + b.h / 2)), n = { x: cx - w / 2, y: cy - h / 2, w, h }; setBox(n); settle(n); };
  const zoom = (k: number, px = 0.5, py = 0.5): void => {
    if (!box) return; const [lo, hi] = LIMIT[scale];
    if (k > 1 && box.w >= hi * 0.98 && scale !== 'realm') { setBox(null); setScale(scale === 'local' ? 'region' : 'realm'); return; }
    if (k < 1 && box.w <= lo * 1.02 && scale !== 'local') { setBox(null); setScale(scale === 'realm' ? 'region' : 'local'); return; }
    const w = Math.max(lo, Math.min(hi, box.w * k)), f = w / box.w; move({ x: box.x + box.w * px * (1 - f), y: box.y + box.h * py * (1 - f), w, h: box.h * f });
  };
  const pick = async (q: number, r: number): Promise<void> => { try { setNote(await world.call('hex', { q, r })); } catch { setNote(null); } };
  const at = (e: { clientX: number; clientY: number }): { x: number; y: number } | null => { const el = frame.current; if (!el || !box) return null; const b = el.getBoundingClientRect(); return { x: box.x + ((e.clientX - b.left) / b.width) * box.w, y: box.y + ((e.clientY - b.top) / b.height) * box.h }; };

  const down = (e: TargetedPointerEvent<HTMLDivElement>): void => { if (!box) return; pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag.current = { x: e.clientX, y: e.clientY, box, moved: false, id: e.pointerId }; };
  const go = (e: TargetedPointerEvent<HTMLDivElement>): void => {
    const d = drag.current, was = pinch.current.get(e.pointerId); if (!d || !box || !was) return;
    if (pinch.current.size === 2) { const o = [...pinch.current].find(([id]) => id !== e.pointerId)![1], a = Math.hypot(was.x - o.x, was.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (Math.abs(a - b) > 6) { pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); d.moved = true; zoom(a / b); } return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 5) return; if (!d.moved) { d.moved = true; try { frame.current?.setPointerCapture(d.id); } catch { /* The finger has already gone. */ } }
    move({ ...d.box, x: d.box.x - (dx / size.w) * d.box.w, y: d.box.y - (dy / size.h) * d.box.h });
  };
  const upp = (e: TargetedPointerEvent<HTMLDivElement>): void => { pinch.current.delete(e.pointerId); const d = drag.current; if (pinch.current.size === 0) drag.current = null; if (!d || d.moved || scale === 'realm') return; const p = at(e); if (p) { const h = xyHex(p.x, p.y); void pick(h.q, h.r); } };
  useEffect(() => { const el = frame.current; if (!el) return; const wheel = (e: WheelEvent): void => { e.preventDefault(); const b = el.getBoundingClientRect(); zoom(e.deltaY > 0 ? 1.18 : 0.85, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); }; el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel); });

  const k = box ? box.w / size.w : 0.03, labels = useMemo(() => (sheet && box ? placeLabels(sheet, box, k) : []), [sheet, box, k]), place = note?.place ? view.places.find((p) => p.id === note.place) : null;
  const keys = (e: TargetedKeyboardEvent<HTMLDivElement>): void => { if (!box || e.target !== e.currentTarget) return; const s = box.w * 0.15, m: Record<string, () => void> = { ArrowLeft: () => move({ ...box, x: box.x - s }), ArrowRight: () => move({ ...box, x: box.x + s }), ArrowUp: () => move({ ...box, y: box.y - s }), ArrowDown: () => move({ ...box, y: box.y + s }), '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25) }; const f = m[e.key]; if (f) { e.preventDefault(); f(); } };
  return (
    <section class="atlas" aria-label="Map">
      <div class="atlas-bar">
        <div class="segments" role="group" aria-label="Scale">{(['local', 'region', 'realm'] as const).map((s) => <button key={s} type="button" aria-pressed={scale === s} onClick={() => { if (s !== scale) { setBox(null); setNote(null); setScale(s); } }}>{{ local: 'Underfoot', region: 'Prefecture', realm: 'Realm' }[s]}</button>)}</div>
        <div class="atlas-tools"><button type="button" onClick={() => zoom(0.75)} aria-label="Zoom in">+</button><button type="button" onClick={() => zoom(1.33)} aria-label="Zoom out">−</button><button type="button" onClick={() => void fetchSheet(scale, null)}>Find me</button></div>
      </div>
      <div class={`atlas-frame scale-${scale}`} ref={frame} tabIndex={0} role="application" aria-label="Ink map. Arrow keys move it, plus and minus zoom. The list below the map holds the same places." onKeyDown={keys} onPointerDown={down} onPointerMove={go} onPointerUp={upp} onPointerCancel={(e) => { pinch.current.delete(e.pointerId); drag.current = null; }}>
        {box && sheet && sheet.scale === scale && (
          <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet" style={{ '--k': k }}>
            <defs>
              <filter id="bleed" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="9" /><feGaussianBlur stdDeviation="1.1" /></filter>
            </defs>
            {sheet.layers.map((l) => <path key={l.id} class={`l-${l.id}`} d={l.d} />)}
            {note && scale !== 'realm' && <path class="pick" d={hexPath(note.q, note.r, 0.94)} />}
            {note?.route && <path class="route" d={note.route.d} />}
            {scale !== 'realm' && sheet.marks.map((m) => <MarkGlyph key={m.id} m={m} k={k} on={note?.place === m.id} pick={() => void pick(m.q, m.r)} />)}
            {labels.map((l) => <text key={l.key} class={`t-${l.cls}`} x={l.x} y={l.y} style={{ fontSize: `${l.size}px` }}>{l.text}</text>)}
            {sheet.you && <g class="you" transform={`translate(${sheet.you.x} ${sheet.you.y}) scale(${k})`}><circle r="13" class="halo" /><circle r="4.5" /><title>You are here</title></g>}
          </svg>
        )}
        {sheet?.note && scale === 'realm' && <p class="atlas-note">{sheet.note}</p>}
      </div>
      {note && scale !== 'realm' ? (
        <div class="ground" role="status">
          <h3>{place ? <button type="button" class="link thing" onClick={(e) => { e.stopPropagation(); open(place.id, e.currentTarget.getBoundingClientRect()); }}>{place.name}</button> : cap(note.ground)}{place && <small>{kindName(place.kind)}, {note.ground}</small>}</h3>
          <p>{note.lines.map((l, i) => <span key={i}>{inline(l)} </span>)}</p>
          {note.refuse ? <p class="why">{note.refuse}</p> : <button type="button" class="act primary" disabled={busy || !!view.scene} onClick={() => onTravel(note.q, note.r)}>Go there{note.route ? `, ${note.route.text}` : ''}</button>}
          {!note.refuse && view.scene && <p class="why">Something is waiting for your answer first.</p>}
        </div>
      ) : (
        <Places view={view} busy={busy} choose={(q, r) => void pick(q, r)} />
      )}
    </section>
  );
}
function Places({ view, choose }: { view: View; busy: boolean; choose(q: number, r: number): void }) {
  const near = view.places.filter((p) => p.away > 0).slice(0, 14);
  if (!near.length) return <p class="quiet">You know of nowhere else yet. Click the map to look at a piece of ground, or ask somebody where the roads go.</p>;
  return <div class="ground"><h3>Places you know of</h3><ul class="chips">{near.map((p) => <li key={p.id}><button type="button" class={`chip${p.s === 'seen' ? '' : ' told'}`} onClick={() => choose(p.q, p.r)}>{p.name}<small>{p.away * 20} li{p.s === 'seen' ? '' : ', by report'}</small></button></li>)}</ul></div>;
}
function MarkGlyph({ m, k, on, pick }: { m: Mark; k: number; on: boolean; pick(): void }) {
  const s = k * (m.big ? 1.15 : 0.85);
  return <g class={`mark${m.seen ? '' : ' told'}${on ? ' on' : ''}${m.big ? ' big' : ''}`} transform={`translate(${m.x} ${m.y}) scale(${s})`} onPointerUp={(e) => { if (e.button === 0) { e.stopPropagation(); pick(); } }}><title>{`${m.name}${m.seen ? '' : ' (by report)'}`}</title><circle r="13" class="mark-ground" /><path d={GLYPH[m.kind] ?? GLYPH.village} transform="translate(-10 -10)" /></g>;
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const fit = (b: Box, size: { w: number; h: number }): Box => { const r = size.h / size.w, w = Math.max(b.w, b.h / r); return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - w * r) / 2, w, h: w * r }; };
/** As much of the prefecture as fills the frame, with the walker near the middle of it. */
const cover = (s: Sheet, size: { w: number; h: number }): Box => { const f = s.full, h = Math.min(f.h, f.w * (size.h / size.w)), w = h * (size.w / size.h), at = s.you ?? { x: f.x + f.w / 2, y: f.y + f.h / 2 }, hold = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v)); return { x: hold(at.x - w / 2, f.x, f.x + f.w - w), y: hold(at.y - h / 2, f.y, f.y + f.h - h), w, h }; };
interface Placed { key: string; text: string; x: number; y: number; size: number; cls: string }
/** Big names first; a small name that would sit on another is left for the reader to hover. */
function placeLabels(sheet: Sheet, box: Box, k: number): Placed[] {
  const out: Placed[] = [], taken: [number, number, number, number][] = [], shown = (x: number, y: number): boolean => x > box.x && y > box.y && x < box.x + box.w && y < box.y + box.h;
  const put = (key: string, text: string, x: number, y: number, px: number, cls: string, must = false): void => { const w = text.length * px * 0.48 * k, h = px * 1.1 * k, r: [number, number, number, number] = [x - w / 2, y - h, x + w / 2, y + h * 0.2]; if (!shown(x, y) || (!must && taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]))) return; taken.push(r); out.push({ key, text, x, y, size: px * k, cls }); };
  if (sheet.you) taken.push([sheet.you.x - 9 * k, sheet.you.y - 9 * k, sheet.you.x + 9 * k, sheet.you.y + 9 * k]);
  for (const l of sheet.labels) put(`${l.kind}${l.text}`, l.text, l.x, l.y, l.kind === 'province' ? 15 : l.kind === 'home' ? 14 : 11.5, l.kind, l.kind === 'home');
  const dy = 24 * k; for (const m of [...sheet.marks].sort((a, b) => Number(b.big) - Number(a.big) || Number(b.seen) - Number(a.seen))) put(m.id, m.name, m.x, m.y + dy + (m.big ? 3 * k : 0), m.big ? 14.5 : 12.5, m.big ? 'big' : m.seen ? 'small' : 'told');
  return out;
}

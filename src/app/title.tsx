import { useMemo } from 'preact/hooks';
import { NoiseField } from '../core/kernel/noise.ts';
import type { Entry } from './store.ts';
import { Seal } from './seal.tsx';

/** A strip of hills, washed in from the back. The same hills for the same word. */
export function Hills({ seed, class: cls }: { seed: string; class?: string }) {
  const rows = useMemo(() => {
    const f = new NoiseField(seed, 'title-hills');
    return [0, 1, 2, 3, 4].map((k) => {
      const base = 120 + k * 46, tall = 150 - k * 20, pts: string[] = []; for (let x = -10; x <= 1610; x += 14) { const n = f.ridge(x / (330 - k * 34) + k * 9, k * 3.3, 4), y = base + 60 - n * n * tall - f.value(x / 700, k + 20) * 40; pts.push(`${x} ${Math.round(y * 10) / 10}`); }
      return `M-10 420L${pts.join('L')}L1610 420Z`;
    });
  }, [seed]);
  return (
    <svg class={`hills ${cls ?? ''}`} viewBox="0 0 1600 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="mist" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--ink)" /><stop offset="1" stop-color="var(--ink)" stop-opacity="0" /></linearGradient>
        <filter id="brush" x="-2%" y="-10%" width="104%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="3" seed="8" /><feDisplacementMap in="SourceGraphic" scale="16" /></filter>
      </defs>
      {rows.map((d, i) => <path key={i} d={d} fill="url(#mist)" opacity={0.13 + i * 0.11} filter="url(#brush)" />)}
      <g class="boat" transform="translate(1130 338)"><path d="M-34 0q34 13 70 -1q-10 11 -36 11t-34 -10z" /><path d="M1 3q2 -14 6 -16h5q5 3 6 16zM-1 -13l10 -8 11 8q-10 3 -21 0z" /><path d="M24 -30L-20 20" fill="none" /></g>
    </svg>
  );
}
export function Title({ last, durable, error, onContinue, onNew, onSaves, onSettings }: { last: Entry | null; durable: boolean; error: string | null; onContinue(): void; onNew(): void; onSaves(): void; onSettings(): void }) {
  return (
    <main class="title">
      <Hills seed="returning dust" />
      <div class="title-text">
        <Seal name="returning dust" count={4} size={76} title="Seal of Returning Dust" />
        <h1>Returning Dust</h1>
        <p class="lede">One prefecture, some of it kind. You will be born into it as a person, a fox or a tree, and you will die in it. Then you will come back, and somebody will still be angry.</p>
        <nav class="title-acts" aria-label="Start">
          {last && <button type="button" class="act primary" onClick={onContinue}>Go on as {last.line.split(',')[0]}<small>{last.when}, {last.place}</small></button>}
          <button type="button" class={`act${last ? '' : ' primary'}`} onClick={onNew}>Begin a new life</button>
          <button type="button" class="act" onClick={onSaves}>Kept pages</button>
          <button type="button" class="act" onClick={onSettings}>Settings</button>
        </nav>
        {error && <p class="why" role="alert">{error}</p>}
        {!durable && <p class="why">This browser will not let the game store anything, so your story lasts until the tab is closed. You can still export it to a file.</p>}
      </div>
    </main>
  );
}

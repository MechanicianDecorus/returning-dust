/** Carved seals in a folded, maze-like script that says nothing and is always the same for the same name. */
import { rngOf, type Rng } from '../core/kernel/rng.ts';

/** One character: mirrored bars and posts on a 6 by 8 lattice, the way nine-fold script fills a square. */
function character(g: Rng, x: number, y: number, w: number, h: number): string {
  const rows = 5, step = h / (rows - 1), mid = x + w / 2; let d = '';
  const kinds = Array.from({ length: rows }, (_, i) => (i === 0 ? g.pick(['full', 'full', 'roof'] as const) : i === rows - 1 ? g.pick(['full', 'full', 'feet'] as const) : g.pick(['full', 'split', 'inner', 'full'] as const)));
  kinds.forEach((k, i) => {
    const yy = y + i * step;
    if (k === 'full') d += `M${x} ${yy}H${x + w}`; else if (k === 'split') d += `M${x} ${yy}H${mid - w * 0.17}M${mid + w * 0.17} ${yy}H${x + w}`; else if (k === 'inner') d += `M${x + w * 0.2} ${yy}H${x + w * 0.8}`;
    else if (k === 'roof') d += `M${mid} ${yy}V${yy + step}M${x} ${yy + step * 0.5}H${x + w}`; else d += `M${x} ${yy}V${yy - step}M${x + w} ${yy}V${yy - step}M${mid} ${yy}V${yy - step}`;
    if (i < rows - 1) { const post = g.pick(['spine', 'sides', 'left', 'right', 'spine'] as const); if (post === 'spine') d += `M${mid} ${yy}v${step}`; if (post === 'sides' || post === 'left') d += `M${x} ${yy}v${step}`; if (post === 'sides' || post === 'right') d += `M${x + w} ${yy}v${step}`; }
  });
  return d;
}
export function sealPath(name: string, count: 1 | 2 | 4): string {
  const g = rngOf('seal', name), cells = count === 1 ? [[3, 3, 14, 14]] : count === 2 ? [[4, 2.6, 12, 6.2], [4, 11.2, 12, 6.2]] : [[2.8, 2.8, 6, 6], [11.2, 2.8, 6, 6], [2.8, 11.2, 6, 6], [11.2, 11.2, 6, 6]];
  return cells.map(([x, y, w, h]) => character(g, x!, y!, w!, h!)).join('');
}
export function Seal({ name, size = 28, count = 2, hollow = false, broken = false, title }: { name: string; size?: number; count?: 1 | 2 | 4; hollow?: boolean; broken?: boolean; title?: string }) {
  return (
    <svg class={`seal${hollow ? ' hollow' : ''}`} viewBox="0 0 20 20" width={size} height={size} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : 'true'}>
      <rect class="seal-face" x="0.7" y="0.7" width="18.6" height="18.6" rx="1.6" />
      <path class="seal-cut" d={sealPath(name, count)} stroke-width={count === 4 ? 0.85 : 1.05} />
      {broken && <path class="seal-crack" d="M12.5 0L10.8 5.2L13 8.6L9.2 12.4L10.6 16L8.4 20" />}
    </svg>
  );
}

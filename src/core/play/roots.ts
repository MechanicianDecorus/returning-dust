import { clamp, odds } from '../kernel/dmath.ts';
import { rngOf } from '../kernel/rng.ts';
import type { Ctx } from '../sim/ctx.ts';
import { deltaAt, mutateHex, roll, say } from '../sim/ctx.ts';
import type { RootNet, RootNode } from '../sim/state.ts';
import { baseMight, coin, hpMax, injure, me, merit, milestone } from './body.ts';
import { spreadMemory } from '../samsara/memory.ts';

export const NODE_INFO: Record<RootNode['kind'], { name: string; about: string }> = {
  soil: { name: 'Good soil', about: 'Feeds growth.' }, water: { name: 'Water', about: 'Keeps the drought off.' }, stone: { name: 'Bedrock', about: 'Something to hold on to. Steadies the will.' },
  corpse: { name: 'Something buried', about: 'Rich, and it remembers being alive.' }, vein: { name: 'Spirit vein', about: 'Qi, thin as a hair, going somewhere in the dark.' }, rival: { name: 'Another’s roots', about: 'Occupied. Not for sale.' },
  mycelium: { name: 'Pale threads', about: 'A fungus that touches everything and gossips.' }, relic: { name: 'Something hard', about: 'Not stone. Made.' }, footing: { name: 'Trodden earth', about: 'People walk here. You will feel each of them.' },
};
/** A soil graph around the trunk: rings of pockets, each joined to its nearest neighbours. */
export function growNet(c: Ctx, life: number, setting: 'village' | 'grave' | 'wild'): RootNet {
  const g = rngOf(c.s.seed, 'roots', life), nodes: RootNode[] = [];
  nodes.push({ id: 0, x: 0, y: 0, kind: 'soil', depth: 0, held: true, known: true, links: [], left: 1 });
  const SPOKES = [[1, 0], [0.81, 0.59], [0.31, 0.95], [-0.31, 0.95], [-0.81, 0.59], [-1, 0], [-0.81, -0.59], [-0.31, -0.95], [0.31, -0.95], [0.81, -0.59]] as const;
  const bag: RootNode['kind'][] = ['soil', 'soil', 'soil', 'soil', 'water', 'water', 'stone', 'stone', 'mycelium', 'mycelium', 'vein', 'vein', 'rival', 'relic', 'corpse',
    ...(setting === 'grave' ? ['corpse', 'corpse', 'corpse', 'corpse', 'relic'] as const : setting === 'village' ? ['footing', 'footing', 'footing', 'water', 'soil'] as const : ['stone', 'vein', 'footing', 'soil', 'rival'] as const), 'soil', 'mycelium', 'water', 'stone', 'soil'];
  const inner = g.shuffle(bag.filter((k) => k !== 'vein' && k !== 'relic' && k !== 'rival')), outer = g.shuffle([...inner.splice(8), ...bag.filter((k) => k === 'vein' || k === 'relic' || k === 'rival')]);
  const place = (kind: RootNode['kind'], ring: number, k: number, n: number): void => {
    const s = SPOKES[Math.floor((k / n) * 10) % 10] as readonly [number, number], r = ring * 1.25 + g.float(-0.22, 0.22), twist = g.float(-0.3, 0.3);
    nodes.push({ id: nodes.length, x: Math.round((s[0] * r - s[1] * twist * ring) * 100) / 100, y: Math.round((s[1] * r + s[0] * twist * ring) * 100) / 100, kind, depth: ring, held: false, known: ring === 1, links: [], left: 1 });
  };
  inner.forEach((k, i) => place(k, 1, i, inner.length));
  const mid = Math.ceil(outer.length * 0.42);
  outer.forEach((k, i) => (i < mid ? place(k, 2, i, mid) : place(k, 3, i - mid, outer.length - mid)));
  for (const n of nodes) {
    const near = nodes.filter((m) => m.id !== n.id && Math.abs(m.depth - n.depth) <= 1).sort((a, b) => gap(a, n) - gap(b, n) || a.id - b.id);
    const inward = near.find((m) => m.depth < n.depth);
    for (const m of [inward, near[0], near[1]]) if (m && !n.links.includes(m.id)) { n.links.push(m.id); if (!m.links.includes(n.id)) m.links.push(n.id); }
  }
  return { nodes, thread: 2 };
}
const gap = (a: RootNode, b: RootNode): number => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
export const reachable = (net: RootNet): RootNode[] => net.nodes.filter((n) => !n.held && n.known && n.links.some((l) => net.nodes[l]?.held));
export const threadCost = (n: RootNode): number => 1 + n.depth * 0.8 + (n.kind === 'stone' ? 0.6 : n.kind === 'rival' ? 1.5 : 0);

export function extendRoot(c: Ctx, id: number): void {
  const p = me(c), net = p.roots, n = net?.nodes[id], g = roll(c, 'root', id);
  if (!net || !n || !reachable(net).includes(n) || net.thread < threadCost(n)) return;
  net.thread -= threadCost(n);
  if (n.kind === 'rival' && !g.chance(odds(baseMight(p) + p.attrs.will, 9 + n.depth * 4) + 0.1)) {
    p.hp = Math.max(1, p.hp - hpMax(p) * 0.25);
    say(c, 'noir', 'The other tree has been here longer. It does not fight you, exactly. It goes on drinking, and there is nothing left where you are. You pull back a root with no tip on it.'); return;
  }
  n.held = true; for (const l of n.links) { const m = net.nodes[l]; if (m) m.known = true; }
  c.s.mind.mapRev++;
  switch (n.kind) {
    case 'soil': p.attrs.vigor += 0.5; say(c, 'classical', 'Black earth, crumbly, full of last year. You move in.'); break;
    case 'water': say(c, 'classical', 'Cold, moving, and in no hurry. You put a root in it and feel the whole hill’s arithmetic change.'); break;
    case 'stone': p.attrs.will += 1; say(c, 'classical', 'You go round it, and then you go into it, one hair at a time. It takes most of a season. You will never fall over in a wind again.'); break;
    case 'corpse': p.attrs.spirit += 0.8; p.force += 30; mutateHex(c, p.q, p.r, (d) => { d.corpse = Math.max(0, (d.corpse ?? 0) - 1); }); say(c, 'mythic', g.pick(['It had a buckle and a letter. The letter is soft now. You learn the taste of someone who was going home.', 'He is curled on his side. You are gentle. He has been waiting for somebody to need him.'])); spreadMemory(c, [`${p.q},${p.r}`]); break;
    case 'vein': p.attrs.spirit += 1; say(c, 'mythic', 'A thread of [[term:qi|qi]], thinner than hair, bright as a shout. You wrap one root round it and hold your breath, though you have no breath. It does not stop. It bends, slightly, toward you.'); milestone(c, 'Touched the spirit vein'); break;
    case 'rival': p.attrs.vigor += 1; merit(c, -1); say(c, 'noir', 'You take its water first, and wait a year. In the spring, half its crown does not come out. By the next, you have its place.'); break;
    case 'mycelium': p.attrs.insight += 0.6; say(c, 'classical', 'Pale threads, everywhere, talking. *Rain to the west. A deer is down. Someone is digging near the shrine and does not want to be seen.* You had thought that you were alone in here.'); break;
    case 'relic': {
      const found = Object.values(c.s.truth.relics).find((r) => r.loc.at === 'hex' && r.loc.q === p.q && r.loc.r === p.r);
      if (found) { found.loc = { at: 'pc' }; found.history.push('Wrapped in the roots of a tree for some years.'); say(c, 'mythic', `Metal. You close a root around it. [[${found.id}|${found.name}]]. It is cold in a way that has an opinion.`); spreadMemory(c, [found.id]); }
      else { coin(p, 0); p.stones += 2; say(c, 'classical', 'A jar, broken, with two bright stones in it. Someone meant to come back. The stones are warm; you keep them close.'); }
      break;
    }
    case 'footing': p.attrs.presence += 0.8; say(c, 'classical', 'The path runs over you now. Straw sandals, hooves, a child who skips every third step. By autumn you know them all.'); break;
  }
}
export const heldOf = (net: RootNet | null, k: RootNode['kind']): number => net?.nodes.filter((n) => n.held && n.kind === k).length ?? 0;
export { clamp, deltaAt, injure };

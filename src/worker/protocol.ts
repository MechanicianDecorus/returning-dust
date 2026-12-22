import type { Command, NewGame } from '../core/play/commands.ts';
import type { Save } from '../core/play/engine.ts';
import type { Intent, Packet } from '../core/dialogue/packet.ts';
import type { SpeciesId } from '../core/data/species.ts';
import type { View } from '../core/view/project.ts';
import type { Box, HexNote, Scale, Sheet } from '../core/view/maps.ts';

/** What the page may ask of the world. The world answers with views; it never hands over its state except as a sealed save. */
export interface Calls {
  new: { ask: { game: NewGame }; get: View };
  load: { ask: { save: Save }; get: View };
  do: { ask: { cmd: Command }; get: View };
  save: { ask: Record<never, never>; get: Save };
  verify: { ask: Record<never, never>; get: { same: boolean; commands: number; ms: number } };
  packet: { ask: { stance: string; text: string }; get: { packet: Packet; allowed: Intent[] } | null };
  map: { ask: { scale: Scale; box: Box | null }; get: Sheet };
  hex: { ask: { q: number; r: number }; get: HexNote & { refuse: string | null } };
  names: { ask: { seed: string; species: SpeciesId; sex: 'f' | 'm'; n: number }; get: { family: string; given: string } };
}
export type CallName = keyof Calls;
export type Ask = { [K in CallName]: { id: number; call: K } & Calls[K]['ask'] }[CallName];
export type Answer = { id: number; ok: true; value: unknown } | { id: number; ok: false; why: string } | { id: number; progress: number };

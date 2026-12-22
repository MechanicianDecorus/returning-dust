import type { Attributes } from '../data/attributes.ts';
import type { TrackId } from '../data/ladders.ts';
import type { Reply } from '../dialogue/packet.ts';
import type { FocusId } from './dwell.ts';

/** Everything a player can do. A save is a seed, a first life, and a list of these. */
export type Command =
  | { do: 'travel'; q: number; r: number }
  | { do: 'dwell'; focus: FocusId; months: number }
  | { do: 'wait' }
  | { do: 'forage' } | { do: 'search' } | { do: 'gossip' }
  | { do: 'buy'; item: string } | { do: 'sell'; item: string; n: number } | { do: 'use'; item: string }
  | { do: 'home' }
  | { do: 'break'; track: TrackId }
  | { do: 'fuse'; a: string; b: string }
  | { do: 'write' }
  | { do: 'read'; relic: string } | { do: 'take'; relic: string } | { do: 'redeem'; relic: string }
  | { do: 'site'; deed: string }
  | { do: 'guise' }
  | { do: 'root'; node: number }
  | { do: 'talk'; npc: string } | { do: 'watch'; npc: string }
  | { do: 'house'; deed: string }
  | { do: 'furnace'; recipe: string }
  | { do: 'patient' }
  | { do: 'grave'; id: string }
  | { do: 'seal'; mode: 'free' | 'sealed' }
  | { do: 'choose'; id: string; reply?: Reply }
  | { do: 'say'; text: string; reply?: Reply };

export interface FirstLife { species: import('../data/species.ts').SpeciesId; origin: string; family: string; given: string; sex: 'f' | 'm'; ambition: string; bonus: Partial<Attributes> }
export interface NewGame { seed: string; mode: 'free' | 'sealed'; life: FirstLife }

export type Group = 'time' | 'here' | 'road' | 'people' | 'house' | 'market' | 'satchel' | 'self' | 'craft' | 'roots';
export interface Action {
  id: string; group: Group; label: string; hint?: string; disabled?: string; mood?: 'grave' | 'warm' | 'sharp';
  /** What this is about, for screens that hang actions on people, goods or roots. */
  about?: string;
  /** One command, or the same command in several lengths. */
  cmd: Command; spans?: { label: string; cmd: Command }[];
}

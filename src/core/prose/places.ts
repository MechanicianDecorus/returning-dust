import { rngOf } from '../kernel/rng.ts';
import { moment } from '../kernel/time.ts';
import type { Season, Watch } from '../kernel/time.ts';
import type { Terrain } from '../world/region.ts';
import type { Ctx } from '../sim/ctx.ts';
import { deltaAt } from '../sim/ctx.ts';
import type { Settlement, Site } from '../sim/state.ts';
import { capsOf } from '../play/body.ts';
import { weave } from './grammar.ts';

const LAND: Record<Terrain, readonly string[]> = {
  sea: ['Grey water to the edge of everything.'], lake: ['Reeds, then water, then the far shore pretending to be cloud.'],
  plain: ['Open ground, wide enough that weather arrives by appointment.', 'Grass to the knee and a cart track that has forgotten where it was going.', 'Flat country. You can see {a crow|a rider|smoke} long before it matters.'],
  farmland: ['Fields cut small and mended often. {A scarecrow wears a better coat than most.|Someone’s ox watches you go by.}', 'Paddies, dikes, a line of mulberries. {Every furrow has an owner and every owner has a stick.|The mud holds the prints of the whole village.}'],
  forest: ['Pine and oak, close together. {Sound stops a few steps in.|The path is a suggestion made by deer.}', 'Old trees. {Someone has carved a date on one, from a reign nobody uses.|Fungus climbs them like steps.}'],
  bamboo: ['Bamboo on every side, ticking {as it grows|in no wind}. {The light comes down green.|You keep hearing one more footstep than you take.}'],
  hills: ['Hill country, terraced where it can be and thorny where it cannot.', 'One rise after another, each hiding {a shrine|a grave|a goat|nothing}. {The road prefers the long way.|There is always one more.}'],
  mountain: ['Bare rock and stunted pine. {Your breath goes ahead of you.|Stones shift and think better of it.}', 'The mountain does not have a path. It has places where people did not fall.'],
  peak: ['The top of the prefecture. {Cloud passes below, busy with something else.|The wind has nothing to say to you and says it.}'],
  marsh: ['Black water between tussocks. {Something breathes out bubbles.|A heron stands in it like a reproach.}', 'Marsh. {Every step is negotiated.|Lights move at the far side, and it is too early for fishermen.}'],
  steppe: ['Dry grass, moving all together. {A hawk has the whole sky.|Bones of a horse, picked and tidy.}'], desert: ['Cracked ground and salt. {A cairn, with nothing under it.|The horizon shakes its head.}'],
};
const SKY: Record<Season, Record<Watch, readonly string[]>> = {
  spring: { dawn: ['Mist lies in the low places.', 'Cuckoos have started early.'], midday: ['The air smells of turned earth.', 'Willow fluff drifts across everything.'], dusk: ['Rain is coming, not in a hurry.', 'Kites come down one by one.'], night: ['Frogs, in their thousands.', 'A soft night with no edges.'] },
  summer: { dawn: ['It is already warm.', 'Cicadas start all at once, as if signed for.'], midday: ['The heat has weight.', 'Even the dogs have gone in.'], dusk: ['Thunderheads stand to the south.', 'Swifts hunt low.'], night: ['Heat lightning, no sound.', 'The night sweats.'] },
  autumn: { dawn: ['First frost, gone by the time you look twice.', 'Geese, very high.'], midday: ['The light is the colour of tea.', 'Everything is dry enough to hear.'], dusk: ['Smoke stands straight up from someone’s stubble.', 'The hills go blue in layers.'], night: ['The moon is sharp enough to cut thread.', 'Crickets, slower than last month.'] },
  winter: { dawn: ['Snow squeaks underfoot.', 'The sun comes up small.'], midday: ['A white sky, close to the ground.', 'Icicles let go, one by one.'], dusk: ['It is dark before anyone is finished.', 'Crows settle an argument in a bare tree.'], night: ['So cold that the stars creak.', 'Snow, and the quiet that comes with it.'] },
};
const TOWN: Record<Settlement['kind'], readonly string[]> = {
  city: ['Walls the colour of old teeth, four gates, and a drum tower that is always a little late. {Sedan chairs argue at the crossroads.|A storyteller has the corner by the salt office; two men in good shoes are pretending not to listen.}'],
  town: ['One long street and the market it exists for. {Steam from the bun-seller, hammering from the smith.|Mules, notices, a dentist with a string of proof.}', 'A market town. {Every second door sells something and every third sells wine.|Boatmen shout prices at people who already know them.}'],
  village: ['A dozen roofs and a well. {Hens hold the road.|An old man on a stool is keeping track of who goes by. You go by.}', 'Mud walls, drying peppers, {a loom going somewhere|a baby being sung at}. {Everyone here is somebody’s cousin.|News takes about as long as a pot of rice.}'],
  outpost: ['A gate, a wall on either side of it, and soldiers who have run out of things to say to each other. {The tax board is freshly painted.|A cage hangs over the arch. It is empty today.}'],
  hall: ['Flagstones hollowed by feet. {Forty people breathe out together, and a flock of sparrows leaves the roof.|Someone is being corrected, loudly, about their elbow.}'],
  sect: ['Stone stairs go up into cloud, and there is somewhere at the top of them. {A bell rings without being struck.|A boy with a broom looks at you as if through water.}'],
};
const SITE: Record<Site['kind'], string> = {
  den: 'An earth, dug under roots, dry inside. It has been used by something tidy.', cave: 'A cave mouth with a sill worn smooth. Air moves out of it, warm, at the pace of breath.', spring: 'A spring fills a stone basin and never spills. The moss around it has not been told about winter.',
  battlefield: 'Low mounds in rows. Rust in the grass. {Nothing sings here.|The carters whip their mules past it and do not say why.}', tomb: 'A hill too regular to be a hill. The stone at its foot has had a name cut out of it.', shrine: 'A shrine the size of a cupboard. {Cold incense, one persimmon.|The god’s face has been repainted by someone fond of him.}',
  ruin: 'Walls without a roof. {Ivy has moved in.|A stair goes up to a floor that is gone.}', camp: 'A palisade of sharpened logs, and smoke, and somebody laughing at the wrong moment.', lair: 'Bones at the mouth of it, some old. The smell reaches you before the sight does.',
  grove: 'Trees older than the dynasty before last. They stand at a polite distance from one another.', cliff: 'One pine on a cliff, leaning out. There is room beside it for one person to sit.', valley: 'Mist that stays all day. Under it, everything that has leaves has them.',
};
const ROOTS: readonly string[] = ['Soil, grain by grain, and the slow news in it. {Something with hooves passed at dawn.|A beetle has died to the north of you, and is being shared out.}', 'You hold on. {Water climbs you.|The light moves, and you lean after it.}', 'Under you, stone; over you, weather. {A bird has decided you are furniture.|Ants cross you on business.}'];
const SCENT: readonly string[] = ['{Mouse, two of them, under the third stone.|Rabbit, this morning, unhurried.|Dog, but old.}', '{Woodsmoke, and the people who go with it.|Iron, a long way off.|Rain in the next valley.}'];

export function describeHere(c: Ctx, town: Settlement | null, site: Site | null): string {
  const p = c.s.truth.pc; if (!p) return '';
  const g = rngOf(c.s.seed, 'here', p.q, p.r, Math.floor(c.s.t / 2)), m = moment(c.s.t), hex = c.w.hex(p.q, p.r), caps = capsOf(p);
  const out: string[] = [];
  if (caps.has('rooted') && !p.flags['walking']) out.push(g.pick(ROOTS));
  else if (town) out.push(g.pick(TOWN[town.kind]));
  else if (site) out.push(SITE[site.kind]);
  else out.push(g.pick(LAND[hex.terrain]));
  if (town?.plague) out.push('{Vinegar pots smoke on the doorsteps.|A rope across the lane, a strip of red cloth on it.}');
  else if (town && town.grain < 1.5) out.push('{The elms have been stripped of bark as high as a man can reach.|There is a queue at the granary, and nobody in it is talking.}');
  else if (town && town.order < 0.35) out.push('{Shutters close as you pass.|Three men sit on a cart that is not for sale.}');
  else out.push(g.pick(SKY[m.season][m.watch]));
  if (caps.has('scent') && !town) out.push(g.pick(SCENT));
  if ((deltaAt(c, p.q, p.r)?.corpse ?? 0) > 6) out.push('The ground here has been fed lately, and not with seed.');
  if (hex.river && !town && !site) out.push('{The river goes by, brown and busy.|You can hear the river before you see it.}');
  return weave(g, out.join(' '));
}

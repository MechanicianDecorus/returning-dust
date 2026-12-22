import { useEffect, useMemo, useState } from 'preact/hooks';
import { ATTRS, ATTR_INFO, type AttrId } from '../core/data/attributes.ts';
import { ORIGINS, type Origin } from '../core/data/origins.ts';
import { SPECIES, type SpeciesId } from '../core/data/species.ts';
import type { NewGame } from '../core/play/commands.ts';
import { BONUS_POINTS, ambitionsFor, checkSpec } from '../core/play/spec.ts';
import type { World } from './world.ts';
import { Seal } from './seal.tsx';

const WORDS = ['cold', 'lamp', 'river', 'salt', 'crane', 'ash', 'plum', 'iron', 'moss', 'thunder', 'paper', 'bell', 'frost', 'ferry', 'jade', 'smoke'];
/** The one place where chance is allowed in from outside. After this the word decides everything. */
export const freshSeed = (): string => { const r = crypto.getRandomValues(new Uint32Array(3)); return `${WORDS[r[0]! % 16]}-${WORDS[r[1]! % 16]}-${r[2]! % 1000}`; };
const START: Record<Origin['start'], string> = { village: 'a village', town: 'a market town', city: 'the prefecture seat', hall: 'a hall town', wild: 'the wild', grave: 'an old battlefield', shrine: 'a ruined shrine' };
type Step = 0 | 1 | 2;

export function Create({ world, busy, error, begin, back }: { world: World; busy: boolean; error: string | null; begin(g: NewGame): void; back(): void }) {
  const [step, setStep] = useState<Step>(0), [species, setSpecies] = useState<SpeciesId>('human'), [origin, setOrigin] = useState('apprentice'), [sex, setSex] = useState<'f' | 'm'>('f'), [name, setName] = useState({ family: '', given: '' }), [n, setN] = useState(0), [own, setOwn] = useState(false);
  const [bonus, setBonus] = useState<Partial<Record<AttrId, number>>>({}), [ambition, setAmbition] = useState('healer'), [seed, setSeed] = useState(freshSeed), [sealed, setSealed] = useState(false), [trouble, setTrouble] = useState<string | null>(null);
  const list = useMemo(() => Object.values(ORIGINS).filter((o) => o.species === species), [species]), wants = ambitionsFor(origin), spent = ATTRS.reduce((a, k) => a + (bonus[k] ?? 0), 0), o = ORIGINS[origin]!;
  useEffect(() => { if (!list.some((x) => x.id === origin)) setOrigin(list[0]!.id); }, [list]);
  useEffect(() => { if (!wants.some((a) => a.id === ambition)) setAmbition(wants[0]!.id); }, [origin]);
  useEffect(() => { if (own) return; let on = true; void world.call('names', { seed, species, sex, n }).then((x) => { if (on) setName(x); }, (x: Error) => { if (on) setTrouble(x.message); }); return () => { on = false; }; }, [seed, species, sex, n, own]);
  useEffect(() => { document.querySelector<HTMLElement>('.create h1')?.focus(); scrollTo({ top: 0 }); }, [step]);
  const life = { species, origin, family: name.family, given: name.given, sex, ambition, bonus }, why = checkSpec(life) ?? (seed.trim() ? null : 'The world needs a word to grow from.');
  const names = ['Body', 'Beginning', 'Particulars'] as const, plant = SPECIES[species].caps.includes('rooted');
  return (
    <main class="create">
      <nav class="steps" aria-label="Steps">{names.map((x, i) => <button key={x} type="button" aria-current={step === i ? 'step' : undefined} disabled={i > step} onClick={() => setStep(i as Step)}>{x}</button>)}</nav>
      {step === 0 && <>
        <h1 tabIndex={-1}>What will you be born as?</h1>
        <div class="bodies" role="radiogroup" aria-label="Body">{Object.values(SPECIES).map((s) => <button key={s.id} type="button" role="radio" aria-checked={species === s.id} class="body" onClick={() => setSpecies(s.id)}><Figure id={s.id} /><strong>{s.name}</strong><span>{s.about}</span><small>{s.playsLike}</small></button>)}</div>
      </>}
      {step === 1 && <>
        <h1 tabIndex={-1}>Where does it start?</h1>
        <div class="origins" role="radiogroup" aria-label="Beginning">{list.map((x) => <button key={x.id} type="button" role="radio" aria-checked={origin === x.id} class="origin" onClick={() => setOrigin(x.id)}><strong>{x.name}</strong><span>{x.blurb}</span><small>Starts in {START[x.start]}. {ATTRS.filter((a) => x.attrs[a]).map((a) => `${ATTR_INFO[a].name} ${x.attrs[a]! > 0 ? 'up' : 'down'} ${Math.abs(x.attrs[a]!)}`).join(', ')}.</small></button>)}</div>
      </>}
      {step === 2 && <>
        <h1 tabIndex={-1}>Who, exactly?</h1>
        <div class="who-form">
          <div class="col">
          <section>
            <h2>Name</h2>
            <div class="fields"><label>{plant ? 'What people call it first' : 'Family name'}<input value={name.family} maxLength={24} onInput={(e) => { setOwn(true); setName({ ...name, family: e.currentTarget.value }); }} /></label><label>{plant ? 'And then' : 'Given name'}<input value={name.given} maxLength={24} onInput={(e) => { setOwn(true); setName({ ...name, given: e.currentTarget.value }); }} /></label></div>
            <div class="inline"><button type="button" class="act" onClick={() => { setOwn(false); setN(n + 1); }}>Another name</button>{!plant && <span class="segments" role="group" aria-label="Sex">{(['f', 'm'] as const).map((x) => <button key={x} type="button" aria-pressed={sex === x} onClick={() => setSex(x)}>{x === 'f' ? 'Woman' : 'Man'}</button>)}</span>}</div>
            {species === 'huli-jing' && <p class="quiet">Nobody will call you this for some years. You will have to learn to speak first.</p>}
          </section>
          <section>
            <h2>What do you want?</h2>
            <div class="wants" role="radiogroup" aria-label="Ambition">{wants.map((a) => <button key={a.id} type="button" role="radio" aria-checked={ambition === a.id} onClick={() => setAmbition(a.id)}><strong>{a.name}</strong><small>{a.about}</small></button>)}</div>
          </section>
          </div>
          <div class="col">
          <section>
            <h2>Four points to place</h2>
            <p class="quiet">{spent === BONUS_POINTS ? 'All placed.' : `${BONUS_POINTS - spent} left.`} No more than three in one place.</p>
            <ul class="points">{ATTRS.map((a) => { const v = SPECIES[species].base[a] + (o.attrs[a] ?? 0), b = bonus[a] ?? 0; return <li key={a}><span><strong>{ATTR_INFO[a].name}</strong><small>{ATTR_INFO[a].about}</small></span><span class="stepper"><button type="button" aria-label={`Less ${ATTR_INFO[a].name}`} disabled={b === 0} onClick={() => setBonus({ ...bonus, [a]: b - 1 })}>−</button><output>{v + b}</output><button type="button" aria-label={`More ${ATTR_INFO[a].name}`} disabled={b === 3 || spent === BONUS_POINTS} onClick={() => setBonus({ ...bonus, [a]: b + 1 })}>+</button></span></li>; })}</ul>
          </section>
          <section>
            <h2>The world</h2>
            <div class="fields"><label>Word it grows from<input value={seed} maxLength={48} onInput={(e) => setSeed(e.currentTarget.value)} /></label></div>
            <div class="inline"><button type="button" class="act" onClick={() => setSeed(freshSeed())}>Another word</button></div>
            <p class="quiet">The same word and the same choices always give the same world.</p>
            <div class="oath" role="radiogroup" aria-label="Saving">
              <button type="button" role="radio" aria-checked={!sealed} onClick={() => setSealed(false)}><Seal name="open scroll" size={38} hollow count={4} /><span><strong>Open scroll</strong><small>Keep as many pages as you like, go back to any of them, and branch.</small></span></button>
              <button type="button" role="radio" aria-checked={sealed} onClick={() => setSealed(true)}><Seal name="fate sealed" size={38} count={4} /><span><strong>Fate-Sealed</strong><small>One page, always the latest. What happens has happened. You can break the seal in Settings, and the scroll will remember that you did.</small></span></button>
            </div>
          </section>
          </div>
        </div>
        {(error ?? trouble ?? why) && <p class="why" role="alert">{error ?? trouble ?? why}</p>}
      </>}
      <footer class="create-foot"><button type="button" class="act" onClick={() => (step === 0 ? back() : setStep((step - 1) as Step))}>{step === 0 ? 'Back to the title' : 'Back'}</button>{step < 2 ? <button type="button" class="act primary" onClick={() => setStep((step + 1) as Step)}>{step === 0 ? `Be born ${species === 'human' ? 'human' : species === 'huli-jing' ? 'a fox' : 'a growing thing'}` : `Start as ${AN(o.name)}`}</button> : <button type="button" class="act primary" disabled={busy || !!why} onClick={() => begin({ seed: seed.trim(), mode: sealed ? 'sealed' : 'free', life: { ...life, family: name.family.trim(), given: name.given.trim() } })}>Begin</button>}</footer>
    </main>
  );
}
const AN = (s: string): string => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
/** Three brush figures. */
function Figure({ id }: { id: SpeciesId }) {
  const d = { human: ['M50 22a8 9 0 1 0 .1 0M44 20q6-9 13 0', 'M50 41q-15 4-18 24t-7 31q24 9 52 0-4-15-7-31T52 41M50 41v44M35 62q9 6 15 5M66 62q-7 6-16 5M40 95l-3 11M61 95l3 11'], 'huli-jing': ['M27 52l-3-15 9 8q6-3 12 0l9-8-2 15q-3 13-13 17-9-4-12-17zM35 55h.2M44 55h.2', 'M46 66q17-7 25 8 5 12 1 30H43q4-10-3-20M72 92q24 5 22-18-1-17-14-25 5 14-1 25-4 7-11 5M50 104v-9'], 'spirit-plant': ['M49 106q3-23-3-39-4-13 7-25M48 74q-13-2-19-13M48 82q14-3 21-15M37 106q12-6 28 0', 'M26 61q-12-3-9-13 3-9 14-6 1-15 17-14 9-13 23-3 13 0 11 13 11 6 3 16-9 8-19 3-8 8-19 3-11 8-21 1z'] }[id];
  return <svg class="figure" viewBox="0 0 110 116" aria-hidden="true"><path class="wash" d={d[1]} /><path d={d[0]} /><path d={d[1]} /></svg>;
}

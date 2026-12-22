import type { Rng } from '../kernel/rng.ts';
import { weave } from '../prose/grammar.ts';
import type { Intent, Packet, Reply } from './packet.ts';

type Reg = Packet['npc']['register'];
type Mood = 'cold' | 'neutral' | 'warm';
/** How each kind of person opens and closes a sentence. */
const VOICE: Record<Reg, { you: string; warmYou: string; tags: readonly string[]; cue: readonly string[] }> = {
  rustic: { you: 'stranger', warmYou: 'friend', tags: ['Mind the step.', 'That’s all I know, and it’s more than I’m paid for.', 'My mother used to say so, and she buried three.'], cue: ['wipes both hands on an apron that was not clean to begin with', 'looks at the sky before answering', 'goes on shelling beans'] },
  market: { you: 'honoured guest', warmYou: 'old friend', tags: ['Free, that one. The next is a copper.', 'You did not hear it here.', 'Sit, sit, standing makes the prices go up.'], cue: ['counts something under the counter without looking down', 'smiles with the lower half of the face', 'moves the lamp so that it is on you'] },
  scholar: { you: 'sir or madam', warmYou: 'my friend', tags: ['There is a line about this. There is always a line.', 'But I am boring you.', 'I write it down, and then it happens again.'], cue: ['straightens a brush that was already straight', 'quotes something under the breath and does not explain it', 'pours tea to the exact same height in both cups'] },
  jianghu: { you: 'friend', warmYou: 'you old villain', tags: ['That is the road for you.', 'Drink. It is worse sober.', 'Ask me again when there are fewer ears.'], cue: ['has not taken a hand off the table since you came in', 'sits where the door can be seen', 'laughs, a little after the joke'] },
  official: { you: 'petitioner', warmYou: 'my good friend', tags: ['It will be noted.', 'I say this unofficially, which is to say, I did not.', 'There is a form.'], cue: ['closes a ledger, not quickly', 'glances at the seal box', 'speaks to a point just above your head'] },
  sect: { you: 'mortal', warmYou: 'little friend', tags: ['It passes. Everything here passes.', 'You will not understand this for thirty years. Then you will be annoyed that you did.', 'The bell is about to ring.'], cue: ['has not blinked for some time', 'stands where dust does not settle', 'looks at you as one looks at a season'] },
};
type Lines = Partial<Record<Mood, readonly string[]>> & { neutral: readonly string[] };
const L: Record<string, { yes: Lines; no: Lines }> = {
  greet: {
    yes: {
      cold: ['“{You again.|Well.|Say it quickly.}” $They $cue. “{I have work.|There are other people to stand near.}”', '“{I know who you are|I heard you were about}.” It is not a welcome.'],
      neutral: ['“{A dry year for it|Mud to the ankles, and they call it a road|You’ve walked far, by the look of you}, $you.” $They $cue.', '“{Yes?|Can I help you, $you?|You have the look of somebody about to ask something.}”'],
      warm: ['“{There you are|I was just saying your name, and not even badly|Come in out of that}, $warmYou.” $They $cue.', '“{Eat something first|Sit. You are making the room look untidy|I kept you some}.”'],
    }, no: { neutral: ['$They {looks through you|turns a shoulder}.'] },
  },
  self: {
    yes: { neutral: ['“{Me? I am a $job. It is written all over my hands.|There is not much. A $job, from here, like the last one.}” A pause. “$creed”', '“What do I want? {$wants. Is that so strange?|$wants. Laugh if you like; people do.}”', '“{People think a $job sees nothing|You learn things, being a $job}. $creed”'], warm: ['“{I will tell you, since it is you|Nobody asks me that}. $wants.” $They $cue. “$creed”'] },
    no: { neutral: ['“{I am a $job. That will do.|Why do you ask?|That is a long story and you have a short face.}”'] },
  },
  news: {
    yes: { neutral: ['“{Have you not heard?|Well, since you ask.|This is only what they say.}” $They {leans in|lowers $their voice, which makes everyone listen}. “$rumour.”', '“$rumour.” $They $cue. “{So.|Make of it what you like.|$tag}”'] },
    no: { neutral: ['“{Nothing. The hens are laying.|Nothing happens here; that is what it is for.|If there were news I should be the last to know it.}”'], cold: ['“{Buy a drink if you want talk.|Ask the well.}”'] },
  },
  teach: {
    yes: { neutral: ['“{Stand there. No. There.|Show me your hands. Hm.|Do it wrong first, so I know what we are up against.}” $They {walks round you twice|says nothing for a long time}. “{Again.|Better. Again.}”'], warm: ['“{I have been waiting for you to ask|I was beginning to think you never would}. {Take off the coat.|Bring water. A lot of water.}”'] },
    no: { neutral: ['“{I do not teach by the hour|What I know took me my knees to learn. You have known me a week.|Come back when you have done something for me that I did not ask for.}”'], cold: ['“{No.|I would sooner teach the dog.}”'] },
  },
  gift: {
    yes: { neutral: ['“{You should not have.|What is it for?}” $They {turns it over|holds it a moment too long}. “{Thank you. I mean it, annoyingly.|I will have to think what this costs me.}”'], warm: ['“{You remembered.|For me?}” $They $cue. “{Idiot,” $they adds, fondly. “|Now I shall have to be nice all week.}”'], cold: ['$They {looks at the gift and then at you|leaves it where you put it down}. “{That does not make us level.|It is a start.}”'] },
    no: { neutral: ['“{I cannot take this.|Put it away before someone sees.}”'] },
  },
  court: {
    yes: { neutral: ['$They {laughs, and looks surprised at having done so|goes a little pink, and blames the lamp}. “{Do you say that to every $job?|Walk with me as far as the bridge. Only as far as the bridge.}”'], warm: ['“{You are late|You took the long way}.” $They {has put something in $their hair|has been standing there a while, by the snow on $their shoulders}. You walk {to the bridge and back|past the bridge}. {Nobody mentions the bridge.|It is a good night for not saying things.}'] },
    no: { neutral: ['“{You are kind. It is no.|I think you had better go home.|Is that what this is?}” $They {is gentle about it|$cue}.'], cold: ['“{Do my hands look idle?|I would marry the well first.}”'] },
  },
  marry: {
    yes: { neutral: ['$They does not answer at once. “{Yes,” $they says. “Before you explain it.|You know that I snore. You know about the aunt. All right, then. Yes.|I decided that some time ago. I was waiting for you to arrive at it.}”'] },
    no: { neutral: ['“{Not yet. Do not look like that. I said not yet.|Ask me when you can feed two.|I like you. That is not the same thing, and I will not pretend.}”'] },
  },
  oath: {
    yes: { neutral: ['Two cups, a cut thumb, {a crooked moon|a peach tree that is not doing its best}. “{Not the same day born,” $they says.|If I am rich, you are rich.} {And the rest of it.” You both know the rest of it.|If I am poor, you may still have the coat.”}'] },
    no: { neutral: ['“{That is a heavy word. Put it down for now.|I had a sworn brother. No. Another drink, though.|I do not swear. I just turn up.}”'] },
  },
  probe: {
    yes: { neutral: ['You let the silence do it. $They {fills it|looks at the door, then at $their own hands}. “{All right. All right.|You did not hear this from me.}” And $they tells you: $secret.'] },
    no: { neutral: ['“{You ask like someone who has been told what to ask.|What an odd question.}” $They $cue. {The subject is closed so politely that it takes you a moment to notice.|You have learned one thing: there is something.}'], cold: ['“{Careful.|People have gone into the river for that tone.}”'] },
  },
  threaten: {
    yes: { neutral: ['$They {goes the colour of paper|takes one step back, and hates it}. “{There is no need for that.|Take it. Take it and go.}”'] },
    no: { neutral: ['“{Is that a threat? I only ask because it was not very good.|Do it, then.|I have been frightened by experts.}” $They $cue.'], cold: ['“{Good,” $they says. “Now I do not have to be polite.|I shall remember that you said that. Word for word.}”'] },
  },
  duel: {
    yes: { neutral: ['“{I thought you would never ask.|Outside. Mind the peonies.|First touch, or shall we be stupid about it?}” $They is already {rolling up a sleeve|moving the furniture}.'] },
    no: { neutral: ['“{I do not fight for the pleasure of it.|With you? It would not teach either of us anything.|My knee. The weather. Pick one.}”'] },
  },
  treat: { yes: { neutral: ['“{It is nothing,” $they says, and then sits down suddenly. “It is probably nothing.|You had better look, then. Do not tell the family.}”'] }, no: { neutral: ['“{I am quite well.|Do I look ill?} {Do not answer that.}”'] } },
  patron: {
    yes: { neutral: ['$They is quiet so long that the tea goes cold. “{I saw it on you the first day. I hoped I was wrong. It is not a kindness, what I am about to do.|You could die here at seventy with people round the bed. You understand that this is what I am offering to take away?} {Very well.|Come up the mountain when you have said your goodbyes.}”'] },
    no: { neutral: ['“{There is nothing in you for me to teach. I am not being cruel. I looked twice.|A mortal life is not a small thing. Go and have it.|Ask me in ten years. If you still want it then, I shall be sorry for you, and say yes.}”'] },
  },
  amends: {
    yes: { neutral: ['$They looks at what you have brought, and at you, kneeling. “{Get up. You look ridiculous.|It does not bring anything back.|I have been angry for so long. It is heavy, you know.} {Go on. Go home. We are done.|I will not say that it is forgotten. I will say that it is finished.}”'] },
    no: { neutral: ['“{You think it has a price.|Keep it. Buy yourself a good coffin.}” $They {shuts the door|does not raise $their voice, which is worse}.'] },
  },
  reveal: {
    yes: { neutral: ['You say the thing nobody else could know. {The bucket. The song with the wrong words.|What was said at the well, that night, and who laughed.} $They {puts a hand on the wall|sits down on the floor like a child}. “{You are too young,” $they says. “You are far too young.|Say it again.|I buried you.}” And then $they {is holding your sleeve and will not let go of it|laughs, and it turns into something else halfway}.'] },
    no: { neutral: ['You say it badly. How would one say it well? $They {looks at you with pity, which is the last thing you wanted|calls for someone to fetch you some water}. “{Who told you that? That is a private thing.|You are not the first to try that. The others were better dressed.}”'] },
  },
  accuse: {
    yes: { neutral: ['You say the name of the place, and the year. $They does not ask what you mean. “{I hear them,” $they says. “When it rains.|I had children to feed,” $they says. “That is not a reason. I know that it is not a reason.}”'] },
    no: { neutral: ['“{What pass?” $they says, too quickly. You had not said that it was a pass.|You have mistaken me for someone else,” $they says, and looks at the door, and then at your hands.}'] },
  },
  absolve: { yes: { neutral: ['You say all of it, in order, without raising your voice. Then you say that you are done with it. {A cart goes by outside.|Somewhere a kettle is boiling dry, and neither of you gets up.}'] }, no: { neutral: ['$They does not seem to have heard.'] } },
  talk: { yes: { neutral: ['“{Is that so.|Hm.|You think about odd things, $you.}” $They $cue. “{$creed|$tag}”', '“{I knew a man who said that|People do say so}. {He is doing well.|He is dead now, but not of that.}”'], warm: ['“{Go on, $warmYou.|Only you would say that out loud.}” $They $cue. “$creed”'], cold: ['“{Are you finished?|Fascinating.}” $They $cue.'] }, no: { neutral: ['$They lets it go by like a cart.'] } },
  leave: { yes: { neutral: ['“{Go carefully.|Until next time, then.|Mind the dog.}”'], warm: ['“{Come back sooner.|Take the umbrella. Take it.}”'], cold: ['$They has already turned away.'] }, no: { neutral: ['“Go, then.”'] } },
};
const DREAM: readonly string[] = ['$They {is standing under you in a dream, in the clothes $they wore at seven|is looking for a shoe among your roots}. You say it in leaves. {$They nods, as people do in dreams, at something slightly different.|In the morning $they will tell someone, and get it nearly right.}', 'You lean into $their sleep. $They {was dreaming of stairs. Now the stairs have blossom on them.|turns over, and answers aloud, and wakes the dog.}'];

export function speak(g: Rng, k: Packet, extra: { rumour?: string; secret?: string } = {}): Reply {
  const n = k.npc, v = VOICE[n.register], mood: Mood = n.mood === 'hostile' || n.mood === 'cold' ? 'cold' : n.mood === 'neutral' ? 'neutral' : 'warm';
  const cell = (L[k.engine_ruling.stance] ?? L.talk!)[k.engine_ruling.ok ? 'yes' : 'no'];
  const cue = g.pick(v.cue), they = n.sex === 'f' ? 'she' : 'he';
  const lines = cell[mood] ?? cell.neutral;
  const text = k.listener.dream && k.engine_ruling.stance !== 'leave' ? g.pick(DREAM) + (extra.rumour ? ` What you get back is a scrap: ${extra.rumour}.` : '') : g.pick(lines);
  const dialogue = weave(g, text, { They: they.charAt(0).toUpperCase() + they.slice(1), they, their: n.sex === 'f' ? 'her' : 'his', them: n.sex === 'f' ? 'her' : 'him', you: n.register === 'sect' && k.listener.standing === 'cultivator' ? 'fellow traveller' : v.you, warmYou: v.warmYou, cue, job: n.job, creed: n.creed, wants: n.wants, tag: g.pick(v.tags), rumour: extra.rumour ?? k.known_rumours[0] ?? 'nothing worth repeating', secret: extra.secret ?? 'less than you hoped' });
  return { dialogue, subtext_cue: `${they === 'she' ? 'She' : 'He'} ${cue}.`, proposed_intent: chooseIntent(g, k) };
}
function chooseIntent(g: Rng, k: Packet): Intent {
  const w: Partial<Record<Intent, number>> = { converse: 5, dismiss: k.npc.mood === 'hostile' ? 3 : k.npc.mood === 'cold' ? 1.2 : 0, threaten: k.npc.mood === 'hostile' ? 2 : 0, attack: 0.7, share_rumor: 0.8, offer_trade: 0.6, propose_oath: 1.2, mentor_guide: 1, probe_identity: 1.4, deceive: 0.6, negotiate: 0.5 };
  return g.weighted(k.allowed_intents, (i) => w[i] ?? 0) ?? 'converse';
}

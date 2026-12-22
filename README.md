# Returning Dust

A text-first wuxia / xianxia life-sim and hexcrawl. You are born into one prefecture as a person, a
*huli jing* or a spirit plant. You live, you probably die, and you come back into the same world with
an empty mind and a soul that is not quite empty.

Everything runs in the browser. There is no server, no account and nothing to download at runtime.

## Play

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. To make one html file that opens from disk, run `npm run build:single`
and open `dist-single/index.html`.

## First hour

- **Pick a beginning, not a build.** The physician’s apprentice starts with patients. The child of odd weather has
  the best odds of ever feeling *qi*. A fox has to eat before it can think. A tree cannot leave.
- **Days** holds the slow things: work, training, study, a month or a decade at a time. **Here** and
  **People** are what this place and its people offer. **Thresholds** opens when you are ready to break
  through to something.
- **The map shows what you know.** Dotted places are hearsay. Maps can be bought, and some of them are
  wrong.
- **Underlined words explain themselves.** Click any name or term.
- **Medicine:** examine first, then choose a principle. **Alchemy:** needs someone who can feel *qi*, a
  furnace, a recipe and spirit herbs. Being good at one does very little for the other.
- **Fate-Sealed** keeps a single page. You can choose it at birth, or seal and unseal later in Settings;
  the scroll remembers.

## Optional: Gemini for conversations

Settings, Voices. Paste a Google AI key and people may answer you in freer words. The key stays in
your browser and is sent only to Google. The game still decides what anyone agrees to, and if the
network fails it goes on speaking for them. What you send on Google's free tier may be used to improve
their products.

## Work on it

`CLAUDE.md` holds the rules and commands, `docs/ARCHITECTURE.md` the design, `docs/ROADMAP.md` the phases.

```bash
npm run verify
```

## Licence

The code is under the [MIT License](LICENSE). The bundled typeface, Alegreya, is under the
[SIL Open Font License](https://openfontlicense.org).

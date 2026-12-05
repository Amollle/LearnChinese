# LearnChinese

A Mandarin learning app for English speakers: lessons in short parts, spaced
repetition, handwriting, pronunciation scoring, graded stories, an AI
conversation partner, and a panda that has to be fed.

**One repository, two things built from it.** The phone app and the website are
the same code — the same lessons, the same artwork, the same screens. Change a
lesson once and both get it.

## Running it

Install everything first:

```bash
npm install
```

**On a phone** — starts the dev server, then open it in Expo Go:

```bash
npm start
```

**In a browser:**

```bash
npm run web
```

## Settings it needs

Both the app and the website read two values from a `.env` file in this folder:

```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

That file is deliberately not in git. Without it the app still runs, but
accounts, cloud sync and the AI partner are switched off — so **anywhere that
builds this project needs those two values supplied separately**, including
Vercel and EAS Build. Forgetting this produces an app that looks fine and
silently cannot log anyone in.

The AI's own key is never in this project. It lives in Supabase as a secret,
and the app only ever talks to the `talk` function in `supabase/functions/`.

## Building the website

```bash
npm run build:web
```

The finished site lands in `dist/`, which is not committed.

**Deploying to Vercel:** point Vercel at this repository and it reads
`vercel.json` for the rest — build command, output folder, and the rewrite that
keeps a refresh from 404ing. The only manual step is adding the two
`EXPO_PUBLIC_` values above in the Vercel project's Environment Variables.

**Deploying to GitHub Pages instead:** `./scripts/publish-web.sh` builds the
site and pushes it to the separate
[LearnChineseWeb](https://github.com/Amollle/LearnChineseWeb) repository, which
holds built files only. It is an alternative to Vercel, not a companion — pick
one, or the two will disagree about which is current.

## Building the phone app

See `eas build` in the [Expo docs](https://docs.expo.dev/build/setup/). The
project needs a bundle identifier and an `eas.json` before that will work.

## What differs between the two

Everything works in a browser except **speaking practice**. The tone scoring
reads raw 16 kHz audio, and browsers hand back compressed WebM instead, so the
microphone is iPhone-only and says so where it appears.

## Layout

| | |
|---|---|
| `src/screens/` | one file per screen |
| `src/lesson/` | the step player a lesson is made of |
| `src/data/` | lessons, stories, conversations, badges, audio |
| `src/speech/` | pitch tracking and the tone classifier, all on-device |
| `src/pet/` | the panda, its moods and its shop |
| `supabase/functions/talk/` | the AI, running on a server so the key stays off the phone |

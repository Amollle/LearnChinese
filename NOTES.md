# Notes

## The AI connection

The AI connects through `getKey()` in
[`supabase/functions/_shared/getKey.ts`](supabase/functions/_shared/getKey.ts).
It fetches a short-lived OpenAI key from the MindDo key service, reuses it
until it expires, and asks for a new one if OpenAI refuses it.

Only the server calls `getKey()`. The phone app and the website receive the
AI's answers and never the key, because anything they can read, a user can
read too.

Settings: `KEYGEN_URL` and `KEYGEN_TOKEN`, in `.env` locally and as Supabase
secrets on the server. `KEYGEN_TOKEN` is a password and belongs in neither
git nor a chat message.

**Status: connected.** `supabase/functions/talk/` calls OpenAI through
`withKey()`. All four of its jobs — the conversation turn, the end-of-chat
coach, the written weekly report and the coach-built quiz — go through one
`ask()` function, so the AI is swapped in exactly one place. Google Gemini was
removed on 13 December 2026; `git show ai-gemini-working` is the last version
that used it.

## The model

`gpt-5.6-luna`

Found by listing the models the MindDo key can reach, on 12 December 2026.
The full list was: gpt-4o, gpt-4o-2024-08-06, gpt-4o-2024-11-20, gpt-4o-mini,
gpt-4o-mini-2024-07-18, gpt-5.6-luna.

**What this model will and will not accept.** Checked against the live API on
13 December 2026, because getting these wrong is a 400 and no answer at all:

| setting | what works |
|---|---|
| token limit | `max_completion_tokens`. `max_tokens` is refused outright. |
| `temperature` | only the default. Any value, 0.8 included, is refused — so none is sent. |
| `reasoning_effort` | `none`, `low`, `medium`, `high`, `xhigh`. Not `minimal`. |
| JSON | `response_format: { type: 'json_object' }`, and the prompt must contain the word "JSON" — all four prompts say "Answer with JSON". |

It is a reasoning model, so its thinking is paid for out of the same allowance
as its answer. `ask()` therefore asks for six times the tokens it expects, or
6000, whichever is larger — too tight an allowance gets spent thinking and
comes back empty. `reasoning_effort` is `none`, which answered a conversation
turn in 2.0s against 2.9s for `low`.

Three settings can be changed without touching code: `OPENAI_MODEL`,
`OPENAI_REASONING_EFFORT` and `OPENAI_BASE_URL`, all Supabase secrets.

## Maybe Later

From [BRIEF.md](BRIEF.md). Not part of the MVP — deliberately left out for now.

- ~~Repeat pronunciation exercises until the learner feels confident.~~ **Built**
  — see [Practicing until you have it](#practicing-until-you-have-it).
- Choose specific topics or themes for vocabulary quizzes.
- Ask for explanations of pronunciation rules or character meanings.
- ~~Earn badges or rewards for completing practice sessions.~~ **Built** — 15
  badges, in `src/data/badges.ts`.
- ~~Give feedback on the AI's responses, to improve their quality.~~ **Built** —
  thumbs up and down in Free Talk, fed back into later turns.
- Set daily reminders for practice. Needs `expo-notifications`, not installed.

## Putting the website online with Vercel

The website and the phone app are the same code. `vercel.json` holds the
whole setup, following Expo's own guide:

- build: `expo export -p web`
- output: `dist`
- every unknown address falls back to the app, so a refresh does not 404
- `cleanUrls`, so the privacy policy is at `/privacy`

Expo copies everything in `public/` into `dist` by itself — checked, not
assumed — so the privacy page ships with the site and needs no extra step.

**To deploy:** point Vercel at this repository and accept what `vercel.json`
says. Or run `npx vercel` from this folder.

**Settings Vercel needs.** Two environment variables, in the Vercel project
under Settings → Environment Variables:

| name | why |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | the app cannot log anyone in without it |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | same |

These are the two in `.env`, which is deliberately not in git. Forgetting
them produces a site that looks perfect and silently cannot log anyone in.

`KEYGEN_URL` and `KEYGEN_TOKEN` are **not** needed by Vercel. The AI runs on
Supabase, not on Vercel, and those two are already Supabase secrets.

**After deploying,** the privacy policy moves to
`https://<your-project>.vercel.app/privacy`. Update `PRIVACY_URL` in
`src/links.ts` to match, or the link inside the app points at the old
address.

## Speaking practice on the web

It works in a browser now. The old reasoning here was wrong: tone scoring does
need raw 16 kHz audio and `MediaRecorder` does hand back compressed WebM, but
the browser can decode its own recording. `AudioContext.decodeAudioData` turns
that WebM back into raw samples, `resampleTo16k` brings them to 16 kHz, and
from there it is the same scoring the phone uses — same tone classifier, same
feedback.

Where it lives: `src/speech/webAudio.ts` decodes, `src/speech/useVoiceRecorder.ts`
records on both platforms, and `src/screens/PronunciationScreen.tsx` is the
screen, reached from the first card in the Talk tab.

Anyone without a microphone — a locked-down browser, a desktop without one, a
judge who would rather not speak — can upload a recording instead, and it goes
through exactly the same scoring.

Android still records through a path the analysis cannot read, so it points
people at the website.

### When there is no microphone

A desktop without a microphone, or a browser that refuses to hand one over,
used to leave the whole feature looking broken. The app already ships a real
recording of every word, so "Score the model recording" feeds that recording
through exactly the same scoring a live voice goes through. Nothing is faked:
the tone-by-tone feedback underneath is the real scorer's real verdict.

Lives in `src/speech/modelClip.ts`, shown by `src/screens/PronunciationScreen.tsx`.

Known limit: four single-syllable third-tone words (请, 你, 五, 我) report on
sounds only. Their recordings do not read as a clear third tone — 你 rises
steadily, 请 falls — so the app says nothing about the tone rather than
telling a learner who said it correctly that they were wrong. Re-recording
those words would bring the tone score back on its own.

Checking this: do it in a browser, not in Node. A browser strips the mp3
encoder padding and Node tools like afconvert keep it, so the same file
decodes to a different length and borderline words score differently. The
browser is the path real users take, so it is the one that counts.

## Practicing until you have it

Speaking practice lets you say a word as many times as you like and decide
yourself when you have it. The brief asks for "until the learner feels
confident", so the learner makes that call, not a score — the app never
declares someone finished with a word.

- Each go is counted, and the best one is kept, so a worse try does not look
  like going backwards.
- "I have this one" marks the word and moves on. "Keep practicing this one"
  takes it back, and stays on the word so you can go again straight away.
- "Next" skips words already marked, so the ones still being worked on keep
  coming round. When all of them are marked, a short note says so, and
  practicing any of them again is still allowed.
- "Go back a word" steps back through every word, marked ones included. Next
  skips the marked ones, so without it a word marked by accident could not be
  reached again to undo it.
- Marking a word earns no XP, so there is nothing to be gained by claiming a
  word you do not have. XP still comes only from a perfect attempt in your
  own voice.

Saved as `confidentWords` on the progress record, so it survives a reload and
follows the account. It is an optional field, so older saved progress loads
unchanged.

## How the website differs from the phone app

On a computer the app is drawn in a 400px phone-shaped frame in the middle
of a plain grey page. On a phone browser it fills the screen. The phone
build is untouched by any of this.

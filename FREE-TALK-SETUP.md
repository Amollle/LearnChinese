# Turning on the AI parts of the app

Free talk is the ✨ card at the top of the **Talk** tab. Until you finish these
steps it shows "Not connected yet" and does nothing — the six scripted
conversations keep working exactly as before, online or off.

The same setup switches on two more things:

- the written part of **Your week**, the report card on Home — its numbers are
  worked out on the phone and show either way, so only the coach's write-up
  needs these steps;
- **Made for you** at the top of the **Quiz** tab, where the coach picks the
  words you keep getting wrong.

It uses OpenAI's `gpt-5.6-luna` through the MindDo key service, and Supabase's
free tier for the server part. You only do this once.

---

## 1. Get your key-service details

The AI key is not typed in by hand. The server fetches a short-lived one from
the MindDo key service every time it needs one, using two settings:

| name | what it is |
|---|---|
| `KEYGEN_URL` | the address of the key service |
| `KEYGEN_TOKEN` | the password that lets this app ask it for a key |

Keep both handy for step 4.

**Never put `KEYGEN_TOKEN` in the app, in git, or in a chat message.** Anything
inside the app can be read by anyone who downloads it, and this token fetches
working AI keys. It only ever goes on the server, in step 4.

## 2. Connect the app to your Supabase project

Your app saves everything on the phone only until it has an address for your
Supabase project.

1. Open your project at **supabase.com** → **Project Settings** → **API**.
2. Copy the **Project URL** and the **publishable** (anon) key.
3. In this folder, make a file called `.env` containing exactly:

```
EXPO_PUBLIC_SUPABASE_URL=https://yourproject.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

These two are safe in the app — they are designed to be public. `.env` is in
`.gitignore`, so it never reaches GitHub.

Then set up the tables: in the Supabase dashboard open **SQL Editor**, paste
in everything from `supabase/migrations/0001_init.sql`, and press Run. Skip
this if you have already done it.

## 3. Install the Supabase tool and point it at your project

```bash
cd ~/Desktop/apps/TeChinese && npm install --save-dev supabase
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

Your project ref is the part of your dashboard address between
`supabase.com/dashboard/project/` and the next `/`.

## 4. Give the server your key-service details

```bash
npx supabase secrets set KEYGEN_URL=the-address KEYGEN_TOKEN=the-token
```

No spaces around the `=`, no quote marks. This stores them on Supabase — not
in the app, not in this repo. Put the same two lines in your local `.env` as
well, so scripts on your own machine can reach the service.

## 5. Upload the AI

```bash
npx supabase functions deploy talk
```

## 6. Restart the app

```bash
npx expo start --clear
```

The `--clear` matters — without it the app keeps the old settings and Free
talk still looks disconnected.

Open **Talk**. The ✨ card should now be tappable.

---

## If something goes wrong

**The card still says "Not connected yet."** The app cannot see your `.env`.
Check the file is in this folder, both lines are spelled exactly as above, and
you restarted with `--clear`.

**"Please log in again to use free talk."** Free talk needs a real account.
Log out and sign up again — now that Supabase is connected, your account is
created on the server rather than on the phone.

**"Free talk has had a lot of use today."** You hit the daily limit. It
resets; come back later.

**"The AI is having trouble right now."** Something on the server side went
wrong. The learner never sees the technical reason — it is in the Supabase
logs, below.

**A "model not found" error.** Model names change over time. To see what the
key can reach, run this in the Terminal (it prints the list and nothing
secret):

```bash
curl -s https://api.openai.com/v1/models -H "Authorization: Bearer YOUR_KEY" | grep '"id"'
```

Then point the server at one of those names and redeploy:

```bash
npx supabase secrets set OPENAI_MODEL=the-name-you-saw
npx supabase functions deploy talk
```

**Anything else.** Look at the real error in the Supabase dashboard under
**Edge Functions** → **talk** → **Logs**.

**It is slow the first time.** The server sleeps when unused and takes a few
seconds to wake. After that, replies come in a second or two.

---

## Worth knowing about the free tier

Free AI tiers come with a daily cap on how many messages you can send. That
is plenty for your own practice, but it is not enough to hand the app to a
lot of people at once. If that day comes, adding billing to the same Google
key raises the limits without any code change.

Free tiers also tend to allow the provider to look at what is sent, to improve
their products — paid tiers usually do not. Nothing identifying is sent here:
just the situation, the conversation itself, and the learner's word list. But
it is worth knowing if other people start using the app.

## How to change how the AI behaves

Everything the AI is told lives in `supabase/functions/talk/index.ts`, in
plain English near the top:

- `PERSONA` — its personality and the safety rules
- `VOCAB_RULE` — how closely it sticks to words the learner knows
- the JSON blocks inside `handleTurn`, `handleCoach`, `handleReport` and
  `handleQuiz` — what each one sends back

Edit the wording, run `npx supabase functions deploy talk` again, and the
change is live. No need to rebuild the app.

## Using a different AI

`supabase/functions/talk/index.ts` is the only file that knows which AI
answers. Swap the `ask()` function for another provider's and everything else
— the app, the coach, the review words — keeps working untouched. Groq is
another no-card option worth knowing about.

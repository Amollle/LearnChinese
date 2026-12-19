# TeChinese competition entry — fixes to apply

Work top to bottom. If a fix is already in your document, skip it.

**A = accuracy (must fix). C = cut (only if you're over length). + = worth adding.**

---

## Summary

### A1 — Model wording (also appears in Solution)

**Find:** a generative SI model from Google's Gemini called gemini-3.7-flash

**Replace:** a generative SI model from Google called Gemini 3.7 Flash

### +2 — Optional: clear up "phone app" vs "live site"

You call it a phone app but every test says "on the live site." Add after
"I built a phone app called TeChinese to help with this.":

> I built it with Expo, so the same code runs as a website today and can be
> built into an iPhone and Android app.

---

## Objective

### A3 — Remove the wrong year

**Find:** at the State Department in 2023, Mandarin takes

**Replace:** at the State Department, Mandarin takes

### A4 — The Open University claim (most important fix in the whole entry)

The paper does not say learners face those three challenges. Leaving this in
is a made-up citation.

**Find:** Research published in 2023 by Pleines and Kan at The Open University
explains that learners face three major challenges: pronunciation, especially
tones, recognizing and remembering characters, and connecting written
characters with their spoken sounds [2]. The researchers also explain that
beginners often struggle because Chinese characters do not always give clear
clues about how words are pronounced [2].

**Replace:** Research published in 2023 by Pleines and Kan at The Open
University found that beginners learning Chinese online often study "without
immediate feedback, for example, on their pronunciation" [2]. They also explain
that Chinese is difficult for English speakers because it has "very different
pronunciation, script and language structure" [2].

### C5 — Delete filler (12 words)

**Delete:** That is a big difference, and it shows how much effort Chinese needs.

### C6 — Shorten the closing paragraph (saves ~3 lines)

This repeats your Summary almost word for word.

**Delete:** This is my motivation. I want to make an app that gives quick, kind
feedback and also gives learners a reason to practice every day. If it works,
beginners can build a strong base, heritage learners can improve their reading
and writing, and more people can speak Chinese with confidence.

**Replace:** This is my motivation: an app that gives quick, kind feedback and
a reason to practice every day.

### C7 — Delete the opening repeat

**Delete:** The people who are impacted are people learning Chinese.

---

## Solution

### A8 — Model wording

Same change as A1.

### A9 — What your instructions actually say

Your instructions contain no "never criticize" rule. Here is what they really
say, word for word: a *warm, patient Mandarin conversation partner inside a
Chinese-learning app used by children and beginners*; keep everything *gentle,
encouraging and age-appropriate: no violence, romance, politics or anything
frightening*; *stay in your role and keep the conversation about the
situation*; *reply in Simplified Chinese, at most two short sentences per
turn*. Plus a separate rule that corrections stay encouraging and don't nitpick.

**Find:** The instructions tell the model to be polite and to the point, to
stay on topic, to keep answers short, to never criticize the learner directly,
and to follow the Chinese language so it corrects the learner correctly.

**Replace:** The instructions tell the model that it is talking to children and
beginners, so it must be warm and patient and keep everything gentle and
age-appropriate, with no violence, romance, politics or anything frightening.
They also tell it to stay in its role and keep to the situation, to reply in
Simplified Chinese in at most two short sentences, and to keep its corrections
encouraging rather than nitpicking.

### +10 — Add your backup models

After the sentence naming the model, add:

> If that model is busy, the app automatically tries two backup models, so a
> learner is not left without an answer.

### C11 — Delete a throwaway opener

**Delete:** Other tools already exist.

### C12 — Delete the obvious half of a sentence

**Find:** A textbook or a set of flashcards cannot answer back or notice a
learner's mistakes, and practicing alone gives no feedback at all.

**Replace:** A textbook or a set of flashcards cannot answer back or notice a
learner's mistakes.

---

## Safety

### A13 — The "never criticize" claim

**Find:** So my instructions tell the SI to use kind, encouraging language and
never to criticize the learner directly.

**Replace:** So my instructions tell the SI that it is talking to children and
beginners, that it must be warm and patient, and that it must keep its
corrections encouraging rather than nitpicking.

### +14 — Voice recordings never leave the phone

This is true and it is a real strength. Right now you only say you *want* to
protect recordings.

**Find:** For data security, I want to collect as little personal information
as possible, protect voice recordings, limit who can see user data, and clearly
explain what is collected.

**Replace:** For data security, I collect as little personal information as
possible. Voice recordings never leave the phone: when a learner records
themselves in Say it out loud, the app works out the tones on the device itself
and never uploads or stores the recording. I also limit who can see user data
and explain clearly what is collected.

---

## Learning Achievements

### A15 — The "never criticize" claim, second place

**Find:** I worked on this by writing a rule that the SI should never directly
criticize the user, and by testing it with harsh requests.

**Replace:** I worked on this by writing a rule that corrections must stay
encouraging and must not nitpick, and by testing it with harsh requests.

### A16 — Credit your coding tools

Your reference list credits Claude Code but the body doesn't mention it. Make
them agree. Add after "I am the only member of my team.":

> I used SI coding tools to help me write the code, but I decided what to build
> and checked the results myself.

### C17 — Delete the research recap (saves ~1 line)

All three sources are already cited in Objective and listed in References.

**Delete:** My research came from the Open University study on what makes
Chinese hard [2], the Foreign Service Institute's numbers on how long Chinese
takes to learn [1], and my conversation with a learner [3].

### C18 — Merge two sentences

**Find:** I did every part of this project myself, from planning the idea and
researching the problem to writing the SI instructions, building the app and
testing it. I am the only member of my team.

**Replace:** I am the only member of my team and did every part myself, from
planning and research to writing the SI instructions, building the app and
testing it.

### C19 — You say "8 tests" twice

**Find:** I ran 8 tests in total, and the table above shows 6 of them. Across
all 8, 6 were right, 1 was partly right and 1 was wrong.

**Replace:** The table shows 6 of the 8. Across all 8, 6 were right, 1 was
partly right and 1 was wrong.

---

## Next Steps

### A20 — Features you have already built

Your original Next Steps lists five features as "not done yet". Three of them
are finished and two are half done. Saying you'll build what you already built
undersells the project badly.

Look for the paragraph beginning **"Next I would build the features that are
not done yet."** and replace the whole paragraph with:

> Since I wrote my plan I have already built three of the extra features.
> Learners can now repeat pronunciation exercises until they feel confident,
> which matters because practice with quick feedback is what the learner I
> asked wanted [3]. They can earn badges for practising, and they can give a
> thumbs up or thumbs down on the SI's answers. Two more are partly done:
> learners can already choose one of eight topics for a quiz, and 31 characters
> have a written explanation of what they mean. Next I would finish those two
> properly and add daily reminders, which would help learners come back every
> day.

Checked in the code on 13 December 2026:

| Feature | Status |
|---|---|
| Repeat pronunciation until confident | Built |
| Badges for practising | Built — 15 of them |
| Thumbs up / down on SI answers | Built |
| Choose a topic for a quiz | Partly — 8 topics exist |
| Explanations of characters | Partly — 31 characters have one |
| Daily reminders | Not started |

### C21 — Delete the third telling of the failed test

**Delete:** The SI asked me where I live and what school I go to.

The sentence after it already explains what went wrong.

### A22 — "Deployable app" means the App Store

**Find:** To turn TeChinese into a deployable app, I would need an SI key that
does not expire and a place online to run it that can handle many users.

**Replace:** TeChinese already works today as a website, so anyone can try it
in a browser. To release it on the App Store I would need three more things.
First, a paid Apple Developer account, which costs $99 a year. Second, I would
build the app with EAS, Expo's cloud build service, which turns my code into a
real iPhone app — I have already set up the build file and the app's icons,
microphone permission and iPhone ID, so this step is ready to run. Third, Apple
reviews every new app before it goes live, which usually takes a few days. I
would also need a higher SI usage limit, because the free one has a daily cap.

---

## References

### A23 — Replace these three entries

**1.** U.S. Foreign Service Institute, U.S. Department of State. *Foreign
Language Training.* I used it to show how long Chinese takes to learn compared
with Spanish or French. https://www.state.gov/foreign-language-training/

**2.** Pleines, C. and Kan, Q. (2023). *Exploring the use of tutorial
recordings for beginner distance learners of Chinese.* Journal of China
Computer-Assisted Language Learning, 3(1), pp. 70–100. I used it to show that
beginners often learn without immediate feedback on pronunciation.
https://oro.open.ac.uk/88310/

**6.** Anthropic. Claude Code (SI coding tool). I used it to help write and
test the code for my project.

**8.** (Only if you used it) OpenAI. Codex (SI coding tool). I used it to help
write the code for my project.

---

## Verified correct — do not change

| Claim | Checked |
|---|---|
| "phrases that were hard go to Review" | True |
| Guest mode | True |
| Quizzes with 10 questions | True |
| Three levels; Greetings, Numbers, Family, Food | True |
| Coins earned from XP, panda shop | True |
| gemini-3.7-flash | True |
| Pleines & Kan, 2023 — authors, year, journal | Correct |
| FSI: 88 weeks vs 24–30 weeks | Correct |
| No rule about personal information in the SI instructions | Confirmed still missing, so your admission and fix plan are both honest |

---

## Deadlines

- Register: **18 December 2026**
- Entry: **23 December 2026**

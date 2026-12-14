// Free-talk conversations and the end-of-chat coach.
//
// This runs on Supabase, not on the phone, so the AI key stays secret.
//
// It uses OpenAI, with a short-lived key fetched by `getKey()` next door. There
// is no API key to set here: `KEYGEN_URL` and `KEYGEN_TOKEN` are the secrets,
// and `withKey()` fetches, caches and refreshes the key on its own. If you ever
// want a different AI, this file is the only one that changes — the app itself
// does not care which AI answers.
//
// The app calls this with the learner's Supabase login token; Supabase checks
// that token before this code runs, so only signed-in learners get through.

import { KeyServiceError, withKey } from '../_shared/getKey.ts';

const OPENAI_BASE = (Deno.env.get('OPENAI_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/+$/, '');

/**
 * Which model to use. Set OPENAI_MODEL as a secret to change it without
 * touching this code — handy if the name changes or it stops being offered.
 * To see what the key can reach:
 *   curl https://api.openai.com/v1/models -H "Authorization: Bearer YOUR_KEY"
 */
const MODEL = Deno.env.get('OPENAI_MODEL') ?? 'gpt-5.6-luna';

/**
 * How hard the model should think first. Everything here is short, structured
 * and formulaic, so 'none' is plenty — and it answered a conversation turn in
 * 2.0s against 2.9s for 'low' when measured on 13 December 2026.
 * Accepted values on gpt-5.6: none, low, medium, high, xhigh.
 */
const REASONING_EFFORT = Deno.env.get('OPENAI_REASONING_EFFORT') ?? 'none';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Line = { role: 'partner' | 'me'; zh: string };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

/** Stop retrying after this long, so the phone's own 30s limit wins first. */
const RETRY_BUDGET_MS = 20_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long to wait on any one model before trying the next. */
const CALL_TIMEOUT_MS = 10_000;

/**
 * An HTTP error carrying its status, so `withKey()` can recognise a refused
 * key (401/403), fetch a fresh one and run the call again.
 */
class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** One call to OpenAI, given up on if it does not answer promptly. */
async function callOpenAI(key: string, body: unknown) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CALL_TIMEOUT_MS);
  try {
    return await fetch(`${OPENAI_BASE}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Pull the answer out of a reply, or say usefully why there isn't one. */
function parseAnswer(data: {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: { completion_tokens_details?: { reasoning_tokens?: number } };
}, cap: number) {
  const choice = data.choices?.[0];
  const text = choice?.message?.content ?? '';
  // enough to tell "thought itself out of budget" from "refused to answer"
  const why =
    `finish: ${choice?.finish_reason ?? 'unknown'}, ` +
    `thought tokens: ${data.usage?.completion_tokens_details?.reasoning_tokens ?? 0}, cap: ${cap}`;

  if (!text.trim()) throw new Error(`The AI returned no text (${why})`);

  const cleaned = text.trim().replace(/^```(?:json)?/, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`The AI did not return JSON (${why}): ${cleaned.slice(0, 200)}`);
  }
}

/** Ask the AI for JSON and parse it. */
async function ask(system: string, prompt: string, maxTokens: number) {
  // A reasoning model's thinking is paid for out of the same allowance as its
  // answer, so leave plenty of room on top of the answer we actually expect.
  // Too tight an allowance is spent thinking and comes back with no text at all.
  const cap = Math.max(maxTokens * 6, 6000);

  // Checked against gpt-5.6-luna on 13 December 2026: it rejects `max_tokens`
  // (renamed `max_completion_tokens`) and any `temperature` but the default, so
  // neither is sent. A model that has never heard of `reasoning_effort` answers
  // 400, so that one is dropped and retried rather than failing the whole turn.
  const body = (withEffort: boolean) => ({
    model: MODEL,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ],
    // Every prompt below says "Answer with JSON", which this mode requires.
    response_format: { type: 'json_object' },
    max_completion_tokens: cap,
    ...(withEffort ? { reasoning_effort: REASONING_EFFORT } : {}),
  });

  // withKey fetches the key, and if OpenAI turns it down as stale it fetches a
  // fresh one and runs all of this once more.
  return await withKey(async (key) => {
    const until = Date.now() + RETRY_BUDGET_MS;
    let withEffort = true;
    let last = '';

    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await sleep(600);
      if (Date.now() > until) break;

      let res: Response;
      try {
        res = await callOpenAI(key, body(withEffort));
      } catch {
        last = `${MODEL} did not answer within ${CALL_TIMEOUT_MS / 1000}s`;
        continue;
      }

      if (res.ok) return parseAnswer(await res.json(), cap);

      const detail = await res.text();
      last = `OpenAI ${res.status} on ${MODEL}: ${detail.slice(0, 200)}`;

      // A refused key is withKey's business, not ours: hand it back so it can
      // fetch a fresh one and try again.
      if (res.status === 401 || res.status === 403) throw new HttpError(res.status, last);

      // The allowance is spent. The handler at the bottom of this file turns
      // this into a kind message for the learner.
      if (res.status === 429) throw new Error('RATE_LIMIT');

      // One 400 may just be `reasoning_effort`; drop it and ask again. A second
      // 400, or a 404, is a real problem and asking again will not fix it.
      if (res.status === 400 && withEffort) {
        withEffort = false;
        continue;
      }
      if (res.status === 400 || res.status === 404) break;

      // 5xx: OpenAI is busy. Worth asking again inside the budget.
    }

    throw new Error(last || 'The AI could not be reached');
  });
}

const VOCAB_RULE = (known: string[]) =>
  known.length
    ? `The learner has studied these words, so prefer them: ${known.slice(0, 400).join(' ')}. ` +
      `You may introduce at most one or two new words per turn, and only easy ones.`
    : `The learner is a complete beginner. Use only very common beginner words (HSK 1).`;

const PERSONA =
  `You are a warm, patient Mandarin conversation partner inside a Chinese-learning app used by children and beginners. ` +
  `Keep everything gentle, encouraging and age-appropriate: no violence, romance, politics or anything frightening. ` +
  `Stay in your role and keep the conversation about the situation. ` +
  `Reply in Simplified Chinese, at most two short sentences per turn — usually one.`;

/** The learner's thumbs up and down on earlier replies, as a nudge to the model. */
function verdictRule(avoid: string[], liked: string[]) {
  let out = '';
  if (avoid.length) {
    out +=
      `\n\nThe learner gave these earlier replies of yours a thumbs down. ` +
      `Do not say them again, and move away from that kind of reply — try different wording, ` +
      `a different question, or a shorter and simpler sentence:\n` +
      avoid.map((a) => `- ${a}`).join('\n');
  }
  if (liked.length) {
    out +=
      `\n\nThe learner gave these a thumbs up, so this is the kind of reply to keep making:\n` +
      liked.map((a) => `- ${a}`).join('\n');
  }
  return out;
}

async function handleTurn(body: {
  situation?: string;
  known?: string[];
  history?: Line[];
  said?: string;
  avoid?: string[];
  liked?: string[];
}) {
  const situation = String(body.situation ?? 'a friendly everyday chat');
  const known = Array.isArray(body.known) ? body.known.map(String) : [];
  const history = Array.isArray(body.history) ? body.history.slice(-20) : [];
  const said = body.said ? String(body.said).slice(0, 500) : '';
  const avoid = Array.isArray(body.avoid) ? body.avoid.slice(-6).map((a) => String(a).slice(0, 200)) : [];
  const liked = Array.isArray(body.liked) ? body.liked.slice(-6).map((a) => String(a).slice(0, 200)) : [];

  const transcript = history.map((l) => `${l.role === 'me' ? 'Learner' : 'You'}: ${l.zh}`).join('\n');

  const system =
    `${PERSONA}\n\n${VOCAB_RULE(known)}\n\n` +
    `The situation: ${situation}\n\n` +
    `Answer with JSON in this exact shape:\n` +
    `{\n` +
    `  "partner": { "zh": "your reply in Chinese", "py": "pinyin with tone marks", "en": "English meaning" },\n` +
    `  "understood": "a short plain-English summary of what you think the learner just said, or null if they have not said anything yet",\n` +
    `  "note": "one short, kind correction of the learner's Chinese if it was wrong or unnatural, otherwise null",\n` +
    `  "suggestions": [ { "zh": "...", "py": "...", "en": "..." } ],\n` +
    `  "ended": false\n` +
    `}\n\n` +
    `"suggestions" holds two or three things the learner could say next, each one short and using words they know. ` +
    `Set "ended" to true only when the situation has reached a natural finish. ` +
    `"understood" matters: the learner is dictating with their phone, so their words may have come out wrong. ` +
    `Say what you think they meant so they can correct you. ` +
    `Keep "note" encouraging and leave it null when their Chinese was fine — do not nitpick.` +
    verdictRule(avoid, liked);

  const prompt = said
    ? `Conversation so far:\n${transcript || '(nothing yet)'}\n\nThe learner just said: ${said}\n\nReply.`
    : `Start the conversation. Greet the learner in character and ask them something simple.`;

  const out = await ask(system, prompt, 900);
  return json({
    partner: out.partner ?? { zh: '…', py: '', en: '' },
    understood: out.understood ?? null,
    note: out.note ?? null,
    suggestions: Array.isArray(out.suggestions) ? out.suggestions.slice(0, 3) : [],
    ended: Boolean(out.ended),
  });
}

async function handleCoach(body: { situation?: string; known?: string[]; history?: Line[] }) {
  const situation = String(body.situation ?? 'a conversation');
  const known = Array.isArray(body.known) ? body.known.map(String) : [];
  const history = Array.isArray(body.history) ? body.history.slice(-40) : [];
  const transcript = history.map((l) => `${l.role === 'me' ? 'Learner' : 'Partner'}: ${l.zh}`).join('\n');

  const system =
    `You are a kind Mandarin teacher reviewing a conversation a beginner just finished in a learning app. ` +
    `Speak directly to the learner, warmly and in plain English a child could read. Be specific about their actual ` +
    `sentences rather than generic. Never invent mistakes — if they did well, say so.\n\n` +
    `${VOCAB_RULE(known)}\n\n` +
    `Answer with JSON in this shape:\n` +
    `{\n` +
    `  "summary": "two or three sentences in your own words about how the conversation went",\n` +
    `  "didWell": ["short specific things they got right"],\n` +
    `  "workOn": ["short specific things to improve"],\n` +
    `  "phrases": [ { "zh": "...", "py": "...", "en": "...", "why": "one short line on why this is worth practicing" } ]\n` +
    `}\n\n` +
    `"phrases" is the important part: pick the three to six words or short phrases from THIS conversation that the ` +
    `learner struggled with, got wrong, avoided, or needed but did not know. They go straight into the learner's ` +
    `review list, so choose things that are genuinely worth practicing. Return an empty list only if there is ` +
    `honestly nothing to practice.`;

  const out = await ask(
    system,
    `The situation was: ${situation}\n\nThe conversation:\n${transcript || '(empty)'}\n\nReview it.`,
    1600,
  );
  return json({
    summary: String(out.summary ?? ''),
    didWell: Array.isArray(out.didWell) ? out.didWell.map(String) : [],
    workOn: Array.isArray(out.workOn) ? out.workOn.map(String) : [],
    phrases: Array.isArray(out.phrases) ? out.phrases.slice(0, 6) : [],
  });
}

/**
 * The weekly report. The app has already done the counting; this only turns
 * those numbers into something a learner wants to read. The numbers are
 * passed through untouched, so nothing here can get them wrong.
 */
async function handleReport(body: { stats?: unknown; known?: string[] }) {
  const stats = JSON.stringify(body.stats ?? {});
  const known = Array.isArray(body.known) ? body.known.map(String) : [];

  const system =
    `You are a kind Mandarin teacher writing a short week-in-review for a beginner, often a child, ` +
    `in a learning app. Speak directly to them in warm, plain English a ten-year-old could read. ` +
    `Be encouraging but honest: if the week was quiet, say so gently and make it easy to start again. ` +
    `Never invent numbers or facts — use only what you are given, and do not repeat every figure back ` +
    `at them, since the app already shows the numbers on screen. Your job is to say what they mean.\n\n` +
    `${VOCAB_RULE(known)}\n\n` +
    `Answer with JSON in this shape:\n` +
    `{\n` +
    `  "headline": "four to six warm words summing up the week",\n` +
    `  "summary": "two or three sentences on how the week went and what it adds up to",\n` +
    `  "wins": ["two or three specific things that went well"],\n` +
    `  "focus": ["one or two specific things to put time into next week"],\n` +
    `  "tip": "one concrete thing to try this week, in a single sentence",\n` +
    `  "practice": [ { "zh": "...", "py": "...", "en": "...", "why": "one short line on why" } ]\n` +
    `}\n\n` +
    `"practice" holds up to four words from the shaky list that are worth the most attention, with a ` +
    `real reason each — a tone that is easy to slip on, a character that looks like another one, a word ` +
    `that keeps coming back. They go into the learner's review list, so only pick ones that help. ` +
    `Return an empty list when the shaky list is empty.`;

  const out = await ask(
    system,
    `Here is the learner's week as numbers:\n${stats}\n\nWrite the report.`,
    1400,
  );
  return json({
    headline: String(out.headline ?? 'Your week'),
    summary: String(out.summary ?? ''),
    wins: Array.isArray(out.wins) ? out.wins.map(String).slice(0, 4) : [],
    focus: Array.isArray(out.focus) ? out.focus.map(String).slice(0, 3) : [],
    tip: String(out.tip ?? ''),
    practice: Array.isArray(out.practice) ? out.practice.slice(0, 4) : [],
  });
}

/**
 * A quiz aimed at what the learner keeps getting wrong.
 *
 * This only ever returns ids that the app sent in, never Chinese of its own,
 * so a confident mistake cannot end up being marked as the right answer. The
 * app looks every id back up in its own word list and throws away anything it
 * does not recognise.
 */
async function handleQuiz(body: { candidates?: unknown; count?: number }) {
  const candidates = JSON.stringify(body.candidates ?? []);
  const count = Math.max(4, Math.min(10, Number(body.count) || 10));

  const system =
    `You are a Mandarin teacher building a short quiz for a beginner in a learning app. ` +
    `You are given the words the learner has studied. Each has a "box" from 0 to 6: 0 means it keeps ` +
    `being forgotten, 6 means it has really stuck.\n\n` +
    `Choose ${count} words to test, favouring low boxes but leaving room for a couple they know, so the ` +
    `quiz is winnable. For each, choose three wrong answers from the same list that are genuinely easy to ` +
    `confuse with it — the same sound with a different tone, a character that looks alike, a word from the ` +
    `same situation. Never pick a wrong answer that means the same thing as the right one.\n\n` +
    `Use only ids from the list. Do not invent words, and do not write any Chinese yourself.\n\n` +
    `Answer with JSON in this shape:\n` +
    `{\n` +
    `  "note": "one sentence to the learner on what this quiz is focusing on",\n` +
    `  "questions": [\n` +
    `    { "id": "the word being tested", "kind": "en2zh" | "zh2en" | "listen",\n` +
    `      "distractors": ["id", "id", "id"],\n` +
    `      "why": "one short line, shown after they answer, on why these were easy to mix up" }\n` +
    `  ]\n` +
    `}\n\n` +
    `Mix the three kinds roughly evenly. "listen" plays the word aloud, so use it for words whose sound is ` +
    `the hard part. Keep every "why" short, kind and specific.`;

  const out = await ask(system, `The learner's words:\n${candidates}\n\nBuild the quiz.`, 2000);
  return json({
    note: String(out.note ?? ''),
    questions: Array.isArray(out.questions) ? out.questions.slice(0, count) : [],
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  try {
    const body = await req.json();
    if (body.action === 'coach') return await handleCoach(body);
    if (body.action === 'report') return await handleReport(body);
    if (body.action === 'quiz') return await handleQuiz(body);
    return await handleTurn(body);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('talk function failed:', message);
    // There is a daily cap; say so in words the learner understands.
    if (message === 'RATE_LIMIT') {
      return json({ error: 'Free talk has had a lot of use today. Please try again later.' }, 429);
    }
    // The key service could not hand us a working key. Its message is already
    // written for the learner, so pass that on instead of a raw server error.
    if (e instanceof KeyServiceError) {
      return json({ error: message }, 503);
    }
    // Anything else — a bad model name, OpenAI having a bad day, a bug in here
    // — is nothing the learner can act on, and "Server error 500" on screen
    // during a lesson helps nobody. The real reason is in the log above; what
    // they see stays kind, as BRIEF.md's safety plan asks.
    return json({ error: 'The AI is having trouble right now. Please try again in a moment.' }, 503);
  }
});

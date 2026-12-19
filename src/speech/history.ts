/**
 * A record of how the learner's speaking is going.
 *
 * `evaluateAttempt` works out, for every syllable, the tone the learner should
 * have said and the tone they actually said — and until now the app threw all
 * of that away the moment the screen closed. This file keeps it, so Records
 * can show whether someone is actually getting better.
 *
 * Nothing here touches audio. The recording itself never leaves the phone;
 * only these few numbers are kept.
 *
 * Two shapes, because they answer different questions:
 *   toneHistory — recent attempts in full, for "which tone do you say instead"
 *   toneDays    — a few counts per day, small enough to keep for months, for
 *                 the graph
 */

import { Attempt } from './evaluate';

/** One attempt. Keys are short because this is saved as JSON to the cloud. */
export type ToneAttempt = {
  /** When, as a timestamp. */
  t: number;
  /** Which word (an id from speechWords / convoWords). */
  w: string;
  /** Per syllable: expected tone, the tone heard, and the verdict. */
  s: { e: number; h: number | null; v: string }[];
};

/** Right-and-total for one tone. */
export type ToneCount = { ok: number; n: number };

/** Per-tone counts for a single day, keyed by tone number as a string. */
export type ToneDay = Record<string, ToneCount>;

/** How many full attempts to keep. Matches the spirit of KEEP_VERDICTS. */
export const KEEP_ATTEMPTS = 300;

/** How many days of counts to keep. Small enough that months is fine. */
export const KEEP_TONE_DAYS = 180;

/** Only these verdicts mean the tone was actually judged. The others mean the
 *  recording could not be read, or the syllable is neutral and has no tone. */
const JUDGED = ['ok', 'wrong'];

export function dayKey(when: number) {
  const d = new Date(when);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

type Store = { toneHistory?: ToneAttempt[]; toneDays?: Record<string, ToneDay> };

/**
 * Fold one attempt into the stored history. Pure — it returns the new values
 * rather than changing what it was given.
 *
 * An attempt the scorer could not judge at all (too quiet, no pitch found) is
 * ignored: counting it would drag the learner's accuracy down for a microphone
 * problem that was not their fault.
 */
export function recordAttempt(prev: Store, wordId: string, attempt: Attempt, now = Date.now()): Store {
  const judged = attempt.syllables.filter((s) => JUDGED.includes(s.verdict));
  if (judged.length === 0) return prev;

  const entry: ToneAttempt = {
    t: now,
    w: wordId,
    s: attempt.syllables.map((s) => ({ e: s.expected, h: s.heard, v: s.verdict })),
  };
  const toneHistory = [...(prev.toneHistory ?? []), entry].slice(-KEEP_ATTEMPTS);

  const key = dayKey(now);
  const today: ToneDay = { ...(prev.toneDays?.[key] ?? {}) };
  for (const s of judged) {
    const k = String(s.expected);
    const was = today[k] ?? { ok: 0, n: 0 };
    today[k] = { ok: was.ok + (s.verdict === 'ok' ? 1 : 0), n: was.n + 1 };
  }

  const days = { ...(prev.toneDays ?? {}), [key]: today };
  const toneDays = Object.fromEntries(
    Object.entries(days)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .slice(-KEEP_TONE_DAYS),
  );

  return { toneHistory, toneDays };
}

/** Dates that have any recorded speaking, newest first. */
export function recordedDays(toneDays?: Record<string, ToneDay>): string[] {
  return Object.keys(toneDays ?? {}).sort((a, b) => (a < b ? 1 : -1));
}

/** Add up one day's counts across all tones. */
export function dayTotal(day?: ToneDay): ToneCount {
  return Object.values(day ?? {}).reduce((acc, c) => ({ ok: acc.ok + c.ok, n: acc.n + c.n }), { ok: 0, n: 0 });
}

/** Totals per tone across every day kept. */
export function toneTotals(toneDays?: Record<string, ToneDay>): Record<string, ToneCount> {
  const out: Record<string, ToneCount> = {};
  for (const day of Object.values(toneDays ?? {})) {
    for (const [tone, c] of Object.entries(day)) {
      const was = out[tone] ?? { ok: 0, n: 0 };
      out[tone] = { ok: was.ok + c.ok, n: was.n + c.n };
    }
  }
  return out;
}

/** How many tones have been judged in total — used to decide whether there is
 *  enough to analyse yet. */
export function attemptsJudged(toneDays?: Record<string, ToneDay>): number {
  return dayTotal(toneTotals(toneDays)).n;
}

/** The tone the learner gets right least often, ignoring tones barely tried. */
export function weakestTone(toneDays?: Record<string, ToneDay>, minTries = 3): string | null {
  const totals = toneTotals(toneDays);
  let worst: string | null = null;
  let worstRate = 2;
  for (const [tone, c] of Object.entries(totals)) {
    if (c.n < minTries) continue;
    const rate = c.ok / c.n;
    if (rate < worstRate) {
      worstRate = rate;
      worst = tone;
    }
  }
  return worst;
}

/**
 * What the learner says instead, as "expected → heard" counts. This is the
 * most useful thing you can tell a tone learner, and it only exists because
 * the full attempts are kept.
 */
export function confusions(toneHistory?: ToneAttempt[]): { from: number; to: number; count: number }[] {
  const tally = new Map<string, number>();
  for (const a of toneHistory ?? []) {
    for (const s of a.s) {
      if (s.v !== 'wrong' || s.h == null) continue;
      const k = `${s.e}>${s.h}`;
      tally.set(k, (tally.get(k) ?? 0) + 1);
    }
  }
  return [...tally.entries()]
    .map(([k, count]) => {
      const [from, to] = k.split('>').map(Number);
      return { from, to, count };
    })
    .sort((a, b) => b.count - a.count);
}

/** Words practised on a given day, most attempted first. */
export function wordsOnDay(toneHistory: ToneAttempt[] | undefined, date: string): string[] {
  const tally = new Map<string, number>();
  for (const a of toneHistory ?? []) {
    if (dayKey(a.t) !== date) continue;
    tally.set(a.w, (tally.get(a.w) ?? 0) + 1);
  }
  return [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
}

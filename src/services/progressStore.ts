import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PetState } from '../pet/petLogic';
import type { ToneAttempt, ToneDay } from '../speech/history';

/**
 * Where the learner's progress is saved.
 *
 * Right now everything is stored on the phone (AsyncStorage).
 * When the backend/database is added later, create another object that
 * implements `ProgressStore` (e.g. `apiProgressStore`) and swap it in
 * `ProgressContext.tsx` — no screens need to change.
 */
/** A word or phrase the AI coach picked out after a free-talk conversation. */
export type CoachWord = {
  zh: string;
  py: string;
  en: string;
  /** The coach's one-line reason it is worth practicing. */
  why?: string;
  /** When it was added (ms), so the newest come first. */
  addedAt: number;
};

/** The learner's verdict on one thing the AI said in free talk. */
export type AiVerdict = {
  /** The reply itself, which is what gets fed back to the AI as an example. */
  zh: string;
  /** True for a thumbs up, false for a thumbs down. */
  good: boolean;
  /** When it was given (ms). */
  at: number;
};

/** One day's activity, so the weekly report can talk about trends. */
export type DayLog = {
  /** XP earned that day. */
  xp: number;
  /** Words met for the first time that day. */
  learned: number;
  /** Review/quiz answers that were right. */
  correct: number;
  /** Review/quiz answers that were wrong. */
  wrong: number;
};

/** The AI coach's written report on a week of learning. */
export type WeeklyReport = {
  headline: string;
  summary: string;
  wins: string[];
  focus: string[];
  tip: string;
  practice: { zh: string; py: string; en: string; why?: string }[];
  /** The day it was written (YYYY-MM-DD), so it is only rewritten once a week. */
  madeOn: string;
};

/** The AI's reading of how the learner's tones are going. The numbers and the
 *  graph are worked out by the app — this is only the words around them. */
export type ToneAnalysis = {
  headline: string;
  summary: string;
  strongest: string;
  weakest: string;
  /** Why this particular tone mix-up is a common one, in plain English. */
  whyItHappens: string;
  drill: { zh: string; py: string; en: string }[];
  encouragement: string;
  /** The day it was written, and how many tones had been judged by then, so
   *  it is only rebuilt once there is meaningfully more to read. */
  madeOn: string;
  madeAt: number;
};

export type Progress = {
  learned: string[];
  xp: number;
  xpToday: number;
  lastActiveDate: string | null; // YYYY-MM-DD
  streak: number;
  bestQuizScore: number; // percent
  /** Spaced repetition: per word, a "box" (how well it's known) and the date it's next due for review. */
  srs: Record<string, { box: number; due: string }>;
  completedLessons: string[];
  /** Lessons skipped by the placement test. */
  placedOut: string[];
  /** How much XP the learner wants to earn each day. */
  dailyGoal?: number;
  /** The virtual panda (missing until the learner adopts it). */
  pet?: PetState;
  /** Characters the learner has written from memory. */
  written?: string[];
  /** Lessons whose checkpoint quiz has been passed and paid out. */
  checkpoints?: string[];
  /** Lessons whose end-of-lesson checkpoint coins have been paid out. */
  checkpointsPaid?: string[];
  /** Coins earned before a panda was adopted, handed over when one is. */
  coinsPending?: number;
  /** Stories the learner has finished. */
  storiesRead?: string[];
  /** Words the AI coach saved to review after a free-talk conversation. */
  coachWords?: CoachWord[];
  /** The last sixty days of activity, keyed by date, for the weekly report. */
  days?: Record<string, DayLog>;
  /** Badges already earned and celebrated, so none is shown twice or lost. */
  badges?: string[];
  /** The learner's thumbs up and down on AI replies, newest last. */
  aiFeedback?: AiVerdict[];
  /** The most recent weekly report, kept so it is not rewritten on every visit. */
  weeklyReport?: WeeklyReport;
  /** Words the learner has said they feel confident saying out loud. Their own
   *  judgement, not a score — speaking practice keeps offering the rest. */
  confidentWords?: string[];
  /** Recent speaking attempts in full, for the Records page. Audio is never
   *  kept — only which tone was expected and which one was heard. */
  toneHistory?: ToneAttempt[];
  /** Per-day, per-tone right-and-total counts. Small, so months can be kept,
   *  and it is what the tone graph is drawn from. */
  toneDays?: Record<string, ToneDay>;
  /** The last AI reading of the tone history, kept so it is not rebuilt (and
   *  re-billed) on every visit, the same way weeklyReport is. */
  toneAnalysis?: ToneAnalysis;
  /** When this copy was last saved (used to pick the newest copy between phone and cloud). */
  savedAt?: number;
};

export const emptyProgress: Progress = {
  learned: [],
  xp: 0,
  xpToday: 0,
  lastActiveDate: null,
  streak: 0,
  bestQuizScore: 0,
  srs: {},
  completedLessons: [],
  placedOut: [],
};

export interface ProgressStore {
  load(userId: string): Promise<Progress>;
  save(userId: string, progress: Progress): Promise<void>;
  reset(userId: string): Promise<void>;
}

const key = (userId: string) => `learnchinese.progress.v1.${userId}`;

export const localProgressStore: ProgressStore = {
  async load(userId) {
    try {
      const raw = await AsyncStorage.getItem(key(userId));
      return raw ? { ...emptyProgress, ...JSON.parse(raw) } : emptyProgress;
    } catch {
      return emptyProgress;
    }
  },
  async save(userId, progress) {
    try {
      await AsyncStorage.setItem(key(userId), JSON.stringify(progress));
    } catch {
      // ignore — progress just won't persist this time
    }
  },
  async reset(userId) {
    try {
      await AsyncStorage.removeItem(key(userId));
    } catch {
      // ignore
    }
  },
};

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabaseConfigured } from '../lib/supabase';
import { AiVerdict, CoachWord, DayLog, emptyProgress, localProgressStore, Progress, ProgressStore, ToneAnalysis, WeeklyReport } from '../services/progressStore';
import type { Attempt } from '../speech/evaluate';
import { recordAttempt as recordToneAttempt } from '../speech/history';
import { supabaseProgressStore } from '../services/supabaseProgressStore';
import { current as currentPet, PetState } from '../pet/petLogic';

// Use Supabase (with an offline copy on the phone) when configured, otherwise phone only.
const store: ProgressStore = supabaseConfigured ? supabaseProgressStore : localProgressStore;

export const DAILY_GOAL_XP = 50; // default
export const MIN_DAILY_GOAL = 10;
export const MAX_DAILY_GOAL = 500;

function dateKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayKey() {
  return dateKey(new Date());
}

function addDays(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

/** Days until the next review, by box. Each correct answer moves a word up a box. */
const REVIEW_INTERVALS = [0, 1, 2, 4, 7, 15, 30];

function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dateKey(d);
}

/** How many verdicts on AI replies to keep. Only the recent ones steer it. */
const KEEP_VERDICTS = 30;

/** How many days of the activity log to keep, so saved progress stays small. */
const KEEP_DAYS = 60;

const EMPTY_DAY: DayLog = { xp: 0, learned: 0, correct: 0, wrong: 0 };

/** Add today's activity to the day-by-day log the weekly report reads. */
function logDay(p: Progress, patch: Partial<DayLog>): Record<string, DayLog> {
  const today = todayKey();
  const day = p.days?.[today] ?? EMPTY_DAY;
  return {
    ...(p.days ?? {}),
    [today]: {
      xp: day.xp + (patch.xp ?? 0),
      learned: day.learned + (patch.learned ?? 0),
      correct: day.correct + (patch.correct ?? 0),
      wrong: day.wrong + (patch.wrong ?? 0),
    },
  };
}

/** Drop log entries older than KEEP_DAYS. Returns the same object when nothing goes. */
function prune(days: Progress['days']): Progress['days'] {
  if (!days) return days;
  const cutoff = addDays(-KEEP_DAYS);
  const kept = Object.entries(days).filter(([date]) => date >= cutoff);
  return kept.length === Object.keys(days).length ? days : Object.fromEntries(kept);
}

/** Adjust daily numbers when the app is opened on a new day. */
function normalize(p: Progress): Progress {
  const today = todayKey();
  const days = prune(p.days);
  if (p.lastActiveDate === today) return days === p.days ? p : { ...p, days };
  const streakAlive = p.lastActiveDate === yesterdayKey();
  return { ...p, xpToday: 0, streak: streakAlive ? p.streak : 0, days };
}

/** Register activity today: updates streak, daily XP and the day log. */
function touch(p: Progress, xp: number, extra: Partial<DayLog> = {}): Progress {
  const today = todayKey();
  const days = logDay(p, { xp, ...extra });
  if (p.lastActiveDate === today) {
    return { ...p, xp: p.xp + xp, xpToday: p.xpToday + xp, days };
  }
  const streak = p.lastActiveDate === yesterdayKey() ? p.streak + 1 : 1;
  return { ...p, xp: p.xp + xp, xpToday: xp, streak, lastActiveDate: today, days };
}

type ProgressContextValue = {
  progress: Progress;
  ready: boolean;
  isLearned: (wordId: string) => boolean;
  markLearned: (wordId: string) => void;
  addXp: (amount: number) => void;
  recordQuiz: (percent: number) => void;
  recordAnswer: (wordId: string, correct: boolean) => void;
  /** A lesson part is finished. `finished` marks the whole lesson done. */
  completeLesson: (lessonId: string, wordIds: string[], xp: number, finished?: boolean) => void;
  dueWordIds: string[];
  placeOut: (lessons: { id: string; wordIds: string[] }[]) => void;
  dailyGoal: number;
  setDailyGoal: (xp: number) => void;
  /** Change the virtual pet (gets the pet as it is right now, after time has passed). */
  updatePet: (fn: (pet: PetState | undefined) => PetState | undefined) => void;
  /** A character was written from memory (earns XP). */
  markWritten: (char: string, xp: number) => void;
  /** Pay the learner coins for the pet. Held safely until a panda is adopted. */
  awardCoins: (coins: number) => void;
  awardCheckpoint: (lessonId: string, coins: number) => void;
  /** Adopt a panda, handing it any coins earned before it arrived. */
  adoptPet: (pet: PetState) => void;
  /** This lesson's checkpoint quiz has been passed — its bonus is paid once. */
  passCheckpoint: (lessonId: string) => void;
  markBadgesSeen: (ids: string[]) => void;
  rateAiReply: (zh: string, good: boolean) => void;
  /** A story was finished (XP only the first time). */
  markStoryRead: (id: string, xp: number) => void;
  /** Words the learner says they feel confident saying out loud. */
  confidentWords: string[];
  /** The learner's own call on whether they have a word yet. */
  setWordConfident: (wordId: string, confident: boolean) => void;
  /** Words the AI coach saved after a free-talk conversation, newest first. */
  coachWords: CoachWord[];
  /** Save the coach's picks for review, ignoring ones already saved. */
  addCoachWords: (words: CoachWord[]) => void;
  /** The learner says they know this one now. */
  removeCoachWord: (zh: string) => void;
  /** Keep the coach's written week-in-review, so it is not rewritten on every visit. */
  saveWeeklyReport: (report: WeeklyReport) => void;
  /** Keep how one spoken attempt went. Audio is never stored. */
  recordAttempt: (wordId: string, attempt: Attempt) => void;
  saveToneAnalysis: (analysis: ToneAnalysis) => void;
  resetAll: () => void;
};

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [ready, setReady] = useState(false);
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadedFor.current = null;
    setReady(false);
    store.load(userId).then((p) => {
      if (cancelled) return;
      setProgress(normalize(p));
      loadedFor.current = userId;
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (loadedFor.current === userId) store.save(userId, progress);
  }, [progress, userId]);

  const isLearned = useCallback((id: string) => progress.learned.includes(id), [progress.learned]);

  const markLearned = useCallback((id: string) => {
    setProgress((p) => {
      if (p.learned.includes(id)) return p;
      return touch({ ...p, learned: [...p.learned, id] }, 5, { learned: 1 });
    });
  }, []);

  const addXp = useCallback((amount: number) => {
    setProgress((p) => touch(p, amount));
  }, []);

  const recordQuiz = useCallback((percent: number) => {
    setProgress((p) => ({ ...p, bestQuizScore: Math.max(p.bestQuizScore, percent) }));
  }, []);

  const recordAnswer = useCallback((wordId: string, correct: boolean) => {
    setProgress((p) => {
      const current = p.srs[wordId] ?? { box: 0, due: todayKey() };
      const box = correct ? Math.min(current.box + 1, REVIEW_INTERVALS.length - 1) : 0;
      return {
        ...p,
        srs: { ...p.srs, [wordId]: { box, due: addDays(REVIEW_INTERVALS[box]) } },
        days: logDay(p, correct ? { correct: 1 } : { wrong: 1 }),
      };
    });
  }, []);

  const completeLesson = useCallback((lessonId: string, wordIds: string[], xp: number, finished = true) => {
    setProgress((p) => {
      const fresh = wordIds.filter((id) => !p.learned.includes(id)).length;
      const learned = Array.from(new Set([...p.learned, ...wordIds]));
      const srs = { ...p.srs };
      for (const id of wordIds) {
        if (!srs[id] || srs[id].box === 0) srs[id] = { box: 1, due: addDays(REVIEW_INTERVALS[1]) };
      }
      // a lesson only counts as done once its last part is
      const completedLessons =
        !finished || p.completedLessons.includes(lessonId)
          ? p.completedLessons
          : [...p.completedLessons, lessonId];
      return touch({ ...p, learned, srs, completedLessons }, xp, { learned: fresh });
    });
  }, []);

  /** Mark lessons as skipped by the placement test: words count as learned and go into review. */
  const placeOut = useCallback((placed: { id: string; wordIds: string[] }[]) => {
    setProgress((p) => {
      const ids = placed.flatMap((l) => l.wordIds);
      const learned = Array.from(new Set([...p.learned, ...ids]));
      const srs = { ...p.srs };
      for (const id of ids) if (!srs[id]) srs[id] = { box: 2, due: addDays(REVIEW_INTERVALS[1]) };
      const lessonIds = placed.map((l) => l.id);
      return {
        ...p,
        learned,
        srs,
        completedLessons: Array.from(new Set([...p.completedLessons, ...lessonIds])),
        placedOut: Array.from(new Set([...(p.placedOut ?? []), ...lessonIds])),
      };
    });
  }, []);

  const dailyGoal = progress.dailyGoal ?? DAILY_GOAL_XP;
  const setDailyGoal = useCallback((xp: number) => {
    const goal = Math.max(MIN_DAILY_GOAL, Math.min(MAX_DAILY_GOAL, Math.round(xp)));
    setProgress((p) => ({ ...p, dailyGoal: goal }));
  }, []);

  const updatePet = useCallback((fn: (pet: PetState | undefined) => PetState | undefined) => {
    setProgress((p) => {
      const next = fn(p.pet ? currentPet(p.pet) : undefined);
      return next === undefined && p.pet === undefined ? p : { ...p, pet: next };
    });
  }, []);

  const awardCoins = useCallback((coins: number) => {
    if (coins <= 0) return;
    setProgress((p) =>
      p.pet
        ? { ...p, pet: { ...currentPet(p.pet), coins: p.pet.coins + coins } }
        : { ...p, coinsPending: (p.coinsPending ?? 0) + coins },
    );
  }, []);

  /**
   * Pay the coins for reaching the end of a lesson. Recorded against the
   * lesson, so it pays the first time you get there and never again —
   * including for lessons that were already finished before checkpoints
   * existed. Both halves happen in one update, so it cannot double-pay.
   */
  const awardCheckpoint = useCallback((lessonId: string, coins: number) => {
    setProgress((p) => {
      if ((p.checkpointsPaid ?? []).includes(lessonId)) return p;
      const paid = { ...p, checkpointsPaid: [...(p.checkpointsPaid ?? []), lessonId] };
      return p.pet
        ? { ...paid, pet: { ...currentPet(p.pet), coins: p.pet.coins + coins } }
        : { ...paid, coinsPending: (p.coinsPending ?? 0) + coins };
    });
  }, []);

  const adoptPet = useCallback((pet: PetState) => {
    setProgress((p) => ({
      ...p,
      pet: { ...pet, coins: pet.coins + (p.coinsPending ?? 0) },
      coinsPending: 0,
    }));
  }, []);

  /** Write badges down as earned, so they are celebrated once and never lost. */
  const markBadgesSeen = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setProgress((p) => {
      const add = ids.filter((id) => !(p.badges ?? []).includes(id));
      return add.length ? { ...p, badges: [...(p.badges ?? []), ...add] } : p;
    });
  }, []);

  /**
   * Record what the learner thought of something the AI said. The newest
   * verdicts are what free talk sends back to the AI as examples, so only the
   * last few are worth keeping.
   */
  const rateAiReply = useCallback((zh: string, good: boolean) => {
    const said = zh.trim();
    if (!said) return;
    setProgress((p) => {
      const rest = (p.aiFeedback ?? []).filter((f) => f.zh !== said);
      const next: AiVerdict[] = [...rest, { zh: said, good, at: Date.now() }];
      return { ...p, aiFeedback: next.slice(-KEEP_VERDICTS) };
    });
  }, []);

  const passCheckpoint = useCallback((lessonId: string) => {
    setProgress((p) =>
      (p.checkpoints ?? []).includes(lessonId)
        ? p
        : { ...p, checkpoints: [...(p.checkpoints ?? []), lessonId] },
    );
  }, []);

  const markWritten = useCallback((char: string, xp: number) => {
    setProgress((p) => {
      const written = p.written ?? [];
      return touch({ ...p, written: written.includes(char) ? written : [...written, char] }, xp);
    });
  }, []);

  const markStoryRead = useCallback((id: string, xp: number) => {
    setProgress((p) => {
      const read = p.storiesRead ?? [];
      if (read.includes(id)) return p;
      return touch({ ...p, storiesRead: [...read, id] }, xp);
    });
  }, []);

  const confidentWords = useMemo(() => progress.confidentWords ?? [], [progress.confidentWords]);

  const setWordConfident = useCallback((wordId: string, confident: boolean) => {
    setProgress((p) => {
      const have = p.confidentWords ?? [];
      // Nothing to do when it already says what we want — saving an identical
      // copy would upload progress on every tap.
      if (have.includes(wordId) === confident) return p;
      return {
        ...p,
        confidentWords: confident ? [...have, wordId] : have.filter((id) => id !== wordId),
      };
    });
  }, []);

  const addCoachWords = useCallback((words: CoachWord[]) => {
    setProgress((p) => {
      const saved = p.coachWords ?? [];
      const have = new Set(saved.map((w) => w.zh));
      const fresh = words.filter((w) => w.zh && !have.has(w.zh));
      if (fresh.length === 0) return p;
      return { ...p, coachWords: [...fresh, ...saved].slice(0, 60) };
    });
  }, []);

  const removeCoachWord = useCallback((zh: string) => {
    setProgress((p) => ({ ...p, coachWords: (p.coachWords ?? []).filter((w) => w.zh !== zh) }));
  }, []);

  const saveWeeklyReport = useCallback((report: WeeklyReport) => {
    setProgress((p) => ({ ...p, weeklyReport: report }));
  }, []);

  /** Keep how a spoken attempt went, so Records can show whether the learner
   *  is improving. The audio itself is never stored or sent anywhere. */
  const recordAttempt = useCallback((wordId: string, attempt: Attempt) => {
    setProgress((p) => ({ ...p, ...recordToneAttempt(p, wordId, attempt) }));
  }, []);

  const saveToneAnalysis = useCallback((analysis: ToneAnalysis) => {
    setProgress((p) => ({ ...p, toneAnalysis: analysis }));
  }, []);

  const coachWords = progress.coachWords ?? [];

  const today = todayKey();
  const dueWordIds = useMemo(
    () => progress.learned.filter((id) => (progress.srs[id]?.due ?? today) <= today),
    [progress.learned, progress.srs, today],
  );

  const resetAll = useCallback(() => {
    store.reset(userId);
    // keep the learner's chosen daily goal and their panda when progress is reset
    setProgress((p) => ({ ...emptyProgress, dailyGoal: p.dailyGoal, pet: p.pet }));
  }, [userId]);

  return (
    <ProgressContext.Provider value={{ progress, ready, isLearned, markLearned, addXp, recordQuiz, recordAnswer, completeLesson, dueWordIds, placeOut, dailyGoal, setDailyGoal, updatePet, markWritten, awardCoins, awardCheckpoint, adoptPet, passCheckpoint, markBadgesSeen, rateAiReply, markStoryRead, confidentWords, setWordConfident, coachWords, addCoachWords, removeCoachWord, saveWeeklyReport, recordAttempt, saveToneAnalysis, resetAll }}>
      {children}
    </ProgressContext.Provider>
  );
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}

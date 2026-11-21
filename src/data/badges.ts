import type { Progress } from '../services/progressStore';
import { allWords, lessons } from './lessons';
import { stories } from './stories';

/**
 * Badges the learner earns by practicing.
 *
 * Every badge is worked out from progress the app already keeps, so nothing
 * extra has to be recorded as you learn — a badge is simply a number reaching
 * a goal. The one thing that *is* recorded is which badges have been earned
 * (`progress.badges`), for two reasons: so a badge can be celebrated once when
 * it arrives, and so it is never taken away again. That second part matters,
 * because some of these numbers go down — a streak resets if you miss a day,
 * and the activity log only keeps the last sixty days. Once earned, earned.
 */

export type BadgeTier = 'start' | 'good' | 'great';

export type Badge = {
  id: string;
  /** The badge's name, shown under the medal. */
  name: string;
  /** What earns it, written to the learner. */
  how: string;
  emoji: string;
  tier: BadgeTier;
  /** How many of the thing are needed. */
  goal: number;
  /** How many the learner has so far. */
  count: (p: Progress) => number;
  /** What the number counts, for the "4 of 7 days" line. Plural. */
  unit: string;
};

/** Days with any activity at all. Pruned to the last sixty, hence the rule above. */
function practiceDays(p: Progress) {
  return Object.values(p.days ?? {}).filter((d) => d.xp > 0).length;
}

export const badges: Badge[] = [
  {
    id: 'first-practice',
    name: 'First steps',
    how: 'Practice for the first time',
    emoji: '🌱',
    tier: 'start',
    goal: 1,
    unit: 'days',
    count: practiceDays,
  },
  {
    id: 'first-lesson',
    name: 'Off the mark',
    how: 'Finish your first lesson',
    emoji: '🎓',
    tier: 'start',
    goal: 1,
    unit: 'lessons',
    count: (p) => p.completedLessons.length,
  },
  {
    id: 'words-10',
    name: 'Ten words',
    how: 'Learn 10 words',
    emoji: '📖',
    tier: 'start',
    goal: 10,
    unit: 'words',
    count: (p) => p.learned.length,
  },
  {
    id: 'first-story',
    name: 'Story time',
    how: 'Read a story all the way through',
    emoji: '🧧',
    tier: 'start',
    goal: 1,
    unit: 'stories',
    count: (p) => (p.storiesRead ?? []).length,
  },
  {
    id: 'streak-3',
    name: 'Three in a row',
    how: 'Practice three days running',
    emoji: '🔥',
    tier: 'good',
    goal: 3,
    unit: 'days',
    count: (p) => p.streak,
  },
  {
    id: 'practice-5',
    name: 'Getting regular',
    how: 'Practice on 5 different days',
    emoji: '📅',
    tier: 'good',
    goal: 5,
    unit: 'days',
    count: practiceDays,
  },
  {
    id: 'words-40',
    name: 'Forty words',
    how: 'Learn 40 words',
    emoji: '📚',
    tier: 'good',
    goal: 40,
    unit: 'words',
    count: (p) => p.learned.length,
  },
  {
    id: 'checkpoint-1',
    name: 'Checkpoint cleared',
    how: 'Pass a checkpoint quiz at the end of a lesson',
    emoji: '🎯',
    tier: 'good',
    goal: 1,
    unit: 'checkpoints',
    count: (p) => (p.checkpoints ?? []).length,
  },
  {
    id: 'written-10',
    name: 'By hand',
    how: 'Write 10 characters from memory',
    emoji: '✍️',
    tier: 'good',
    goal: 10,
    unit: 'characters',
    count: (p) => (p.written ?? []).length,
  },
  {
    id: 'quiz-perfect',
    name: 'Full marks',
    how: 'Get every question right in a quiz',
    emoji: '💯',
    tier: 'good',
    goal: 100,
    unit: 'percent',
    count: (p) => p.bestQuizScore,
  },
  {
    id: 'streak-7',
    name: 'A whole week',
    how: 'Practice seven days running',
    emoji: '🏮',
    tier: 'great',
    goal: 7,
    unit: 'days',
    count: (p) => p.streak,
  },
  {
    id: 'practice-20',
    name: 'Part of the day',
    how: 'Practice on 20 different days',
    emoji: '🗓️',
    tier: 'great',
    goal: 20,
    unit: 'days',
    count: practiceDays,
  },
  {
    id: 'stories-all',
    name: 'Well read',
    how: 'Read every story',
    emoji: '📜',
    tier: 'great',
    goal: stories.length,
    unit: 'stories',
    count: (p) => (p.storiesRead ?? []).length,
  },
  {
    id: 'lessons-all',
    name: 'Every lesson',
    how: 'Finish all the lessons',
    emoji: '🏆',
    tier: 'great',
    goal: lessons.length,
    unit: 'lessons',
    count: (p) => p.completedLessons.length,
  },
  {
    id: 'words-all',
    name: 'The whole book',
    how: 'Learn every word in the app',
    emoji: '🧠',
    tier: 'great',
    goal: allWords.length,
    unit: 'words',
    count: (p) => p.learned.length,
  },
];

/** True once the goal has been reached, or once it ever was. */
export function isEarned(badge: Badge, p: Progress) {
  return (p.badges ?? []).includes(badge.id) || badge.count(p) >= badge.goal;
}

/** Badges whose goal has just been reached but which have not been celebrated yet. */
export function freshlyEarned(p: Progress) {
  const seen = p.badges ?? [];
  return badges.filter((b) => !seen.includes(b.id) && b.count(p) >= b.goal);
}

export function earnedCount(p: Progress) {
  return badges.filter((b) => isEarned(b, p)).length;
}

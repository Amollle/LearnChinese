import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import ToneTrend from '../components/ToneTrend';
import { Button, Card } from '../components/ui';
import { todayKey, useProgress } from '../context/ProgressContext';
import { allWords } from '../data/lessons';
import { speechWords } from '../data/speechRefs';
import { aiConfigured, AiUnavailable, getToneAnalysis, ToneStats } from '../services/ai';
import { playChinese } from '../services/audio';
import {
  attemptsJudged,
  confusions,
  dayTotal,
  recordedDays,
  toneTotals,
  wordsOnDay,
} from '../speech/history';
import { colors } from '../theme';

/** Below this there isn't enough practice to read anything into, so the AI
 *  isn't offered — it would only be guessing at a trend. */
const ENOUGH_TO_ANALYSE = 10;

const TONE_NAMES: Record<string, string> = {
  '1': '1st tone',
  '2': '2nd tone',
  '3': '3rd tone',
  '4': '4th tone',
  '5': 'neutral tone',
};

function prettyDate(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = todayKey();
  if (key === today) return 'Today';
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Words come from three places: lesson words, the speaking list, and
 *  conversation replies (whose id is already the Chinese). Fall back to the
 *  id so a word from a list we don't know still shows something. */
const hanziFor = (id: string) =>
  allWords.find((w) => w.id === id)?.hanzi ?? speechWords.find((w) => w.id === id)?.hanzi ?? id;

/**
 * Records — every day the learner practised speaking, what their tones did,
 * and where their learning stood that day.
 *
 * The numbers and the graph are worked out here on the phone from what the
 * scorer recorded. The AI button only adds words around them, so nothing on
 * this page can be invented.
 */
export default function RecordsScreen({ onClose }: { onClose?: () => void }) {
  const { progress, saveToneAnalysis } = useProgress();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(() => recordedDays(progress.toneDays), [progress.toneDays]);
  const totals = useMemo(() => toneTotals(progress.toneDays), [progress.toneDays]);
  const overall = dayTotal(totals);
  const judged = attemptsJudged(progress.toneDays);
  const analysis = progress.toneAnalysis;
  const canAnalyse = aiConfigured && judged >= ENOUGH_TO_ANALYSE;
  // Re-offer it once there is meaningfully more practice than last time.
  const stale = !!analysis && judged >= Math.round(analysis.madeAt * 1.5);

  const analyse = async () => {
    setBusy(true);
    setError(null);
    try {
      const stats: ToneStats = {
        perTone: totals,
        byDay: [...days].reverse().map((date) => {
          const t = dayTotal(progress.toneDays?.[date]);
          return { date, pct: t.n ? Math.round((t.ok / t.n) * 100) : 0, n: t.n };
        }),
        confusions: confusions(progress.toneHistory).slice(0, 6),
        words: [...new Set((progress.toneHistory ?? []).map((a) => hanziFor(a.w)))].slice(0, 30),
        totalJudged: judged,
      };
      const known = progress.learned
        .map((id) => allWords.find((w) => w.id === id)?.hanzi)
        .filter((h): h is string => Boolean(h));
      const r = await getToneAnalysis({ stats, known });
      saveToneAnalysis({ ...r, madeOn: todayKey(), madeAt: judged });
    } catch (e) {
      setError(e instanceof AiUnavailable ? e.message : 'Something went wrong reading your records.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        {onClose ? (
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back to home">
            <Text style={styles.back}>‹ Home</Text>
          </Pressable>
        ) : (
          <View style={{ width: 60 }} />
        )}
        <Text style={styles.headerTitle}>Records</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {days.length === 0 ? (
          <Card style={styles.block}>
            <Text style={styles.cardTitle}>Nothing recorded yet</Text>
            <Text style={styles.body}>
              Every time you say a word out loud, TeChinese scores your tones. This page keeps those
              scores so you can see yourself getting better.
            </Text>
            <Text style={[styles.body, { marginTop: 8 }]}>
              Go to Talk → “Say it out loud” and record a word to start your first record.
            </Text>
          </Card>
        ) : (
          <>
            <View style={styles.statsRow}>
              <Stat value={`${days.length}`} label={days.length === 1 ? 'day' : 'days'} emoji="📅" />
              <Stat value={`${overall.n}`} label="tones scored" emoji="🎙️" />
              <Stat
                value={`${overall.n ? Math.round((overall.ok / overall.n) * 100) : 0}%`}
                label="right"
                emoji="🎯"
              />
            </View>

            <Card style={styles.block}>
              <ToneTrend toneDays={progress.toneDays} />
            </Card>

            <Card style={styles.block}>
              <Text style={styles.cardTitle}>What does this mean?</Text>
              {!canAnalyse && !analysis && (
                <Text style={styles.body}>
                  {aiConfigured
                    ? `Practise a few more words and I can read your records properly — ${judged} of ${ENOUGH_TO_ANALYSE} tones scored so far.`
                    : 'This needs free talk to be set up on this app.'}
                </Text>
              )}

              {analysis && (
                <View style={{ marginTop: 4 }}>
                  <Text style={styles.headline}>{analysis.headline}</Text>
                  <Text style={styles.body}>{analysis.summary}</Text>
                  {!!analysis.strongest && <Text style={styles.line}>💪 {analysis.strongest}</Text>}
                  {!!analysis.weakest && <Text style={styles.line}>🎯 {analysis.weakest}</Text>}
                  {!!analysis.whyItHappens && (
                    <View style={styles.why}>
                      <Text style={styles.whyTitle}>Why this happens</Text>
                      <Text style={styles.body}>{analysis.whyItHappens}</Text>
                    </View>
                  )}
                  {analysis.drill.length > 0 && (
                    <>
                      <Text style={styles.whyTitle}>Worth practising</Text>
                      {analysis.drill.map((w) => (
                        <Pressable
                          key={w.zh}
                          onPress={() => playChinese(w.zh)}
                          style={styles.drill}
                          accessibilityRole="button"
                          accessibilityLabel={`Play ${w.zh}, ${w.py}, ${w.en}`}
                        >
                          <Text style={styles.drillZh}>{w.zh}</Text>
                          <Text style={styles.drillEn}>
                            {w.py} · {w.en}
                          </Text>
                        </Pressable>
                      ))}
                    </>
                  )}
                  {!!analysis.encouragement && (
                    <Text style={[styles.line, { marginTop: 10 }]}>✨ {analysis.encouragement}</Text>
                  )}
                  <Text style={styles.madeOn}>Written on {prettyDate(analysis.madeOn)}</Text>
                </View>
              )}

              {!!error && <Text style={styles.error}>{error}</Text>}

              {busy ? (
                <View style={styles.busy}>
                  <ActivityIndicator color={colors.jade} />
                  <Text style={styles.body}>Reading your records…</Text>
                </View>
              ) : (
                canAnalyse &&
                (!analysis || stale) && (
                  <Button
                    title={analysis ? '🔄 Update this' : '✨ Explain my progress'}
                    onPress={analyse}
                    style={{ marginTop: 12 }}
                  />
                )
              )}
            </Card>

            <Text style={styles.sectionTitle}>Day by day</Text>
            {days.map((date) => {
              const t = dayTotal(progress.toneDays?.[date]);
              const log = progress.days?.[date];
              const words = wordsOnDay(progress.toneHistory, date);
              const isOpen = open === date;
              return (
                <Pressable
                  key={date}
                  onPress={() => setOpen(isOpen ? null : date)}
                  accessibilityRole="button"
                  accessibilityLabel={`${prettyDate(date)}, ${t.ok} of ${t.n} tones right`}
                >
                  <Card style={styles.row}>
                    <View style={styles.rowTop}>
                      <Text style={styles.rowDate}>{prettyDate(date)}</Text>
                      <Text style={styles.rowScore}>
                        {t.ok}/{t.n} tones
                      </Text>
                    </View>
                    <Text style={styles.rowMeta}>
                      {words.length} {words.length === 1 ? 'word' : 'words'}
                      {log ? ` · ${log.xp} XP${log.learned ? ` · ${log.learned} new` : ''}` : ''}
                    </Text>

                    {isOpen && (
                      <View style={styles.detail}>
                        {words.length > 0 && (
                          <Text style={styles.body}>{words.map(hanziFor).join('  ')}</Text>
                        )}
                        {Object.entries(progress.toneDays?.[date] ?? {})
                          .sort(([a], [b]) => Number(a) - Number(b))
                          .map(([tone, c]) => (
                            <Text key={tone} style={styles.detailLine}>
                              {TONE_NAMES[tone] ?? `tone ${tone}`}: {c.ok} of {c.n} right
                            </Text>
                          ))}
                        {log && (
                          <Text style={styles.detailLine}>
                            That day: {log.xp} XP, {log.learned} new{' '}
                            {log.learned === 1 ? 'word' : 'words'}, {log.correct} right and {log.wrong} wrong
                            in review
                          </Text>
                        )}
                      </View>
                    )}
                  </Card>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ value, label, emoji }: { value: string; label: string; emoji: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statEmoji}>{emoji}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  back: { fontSize: 16, color: colors.red, fontWeight: '700', width: 60 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  container: { padding: 16, paddingBottom: 40 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, alignItems: 'center' },
  statEmoji: { fontSize: 18 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 2 },
  statLabel: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  block: { marginTop: 14 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  headline: { fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: 6 },
  body: { fontSize: 14, color: colors.ink, lineHeight: 21, marginTop: 6 },
  line: { fontSize: 14, color: colors.ink, lineHeight: 21, marginTop: 8 },
  why: { backgroundColor: colors.jadeSoft, borderRadius: 12, padding: 12, marginTop: 12 },
  whyTitle: { fontSize: 12, fontWeight: '800', color: colors.muted, marginTop: 12 },
  drill: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10, marginTop: 6 },
  drillZh: { fontSize: 18, color: colors.ink },
  drillEn: { fontSize: 12, color: colors.muted },
  madeOn: { fontSize: 11, color: colors.muted, marginTop: 12 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  error: { fontSize: 13, color: colors.red, fontWeight: '600', marginTop: 10 },
  sectionTitle: { fontSize: 12, fontWeight: '800', color: colors.muted, marginTop: 20, marginBottom: 4 },
  row: { marginTop: 8 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowDate: { fontSize: 15, fontWeight: '700', color: colors.ink },
  rowScore: { fontSize: 14, color: colors.jade, fontWeight: '700' },
  rowMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  detail: { borderTopWidth: 1, borderTopColor: colors.line, marginTop: 10, paddingTop: 8 },
  detailLine: { fontSize: 13, color: colors.muted, lineHeight: 20, marginTop: 2 },
});

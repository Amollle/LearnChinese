import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import BadgeMedal from '../components/BadgeMedal';
import { Card, ProgressBar } from '../components/ui';
import { useProgress } from '../context/ProgressContext';
import { Badge, BadgeTier, badges, earnedCount, isEarned } from '../data/badges';
import { colors, radius } from '../theme';

/**
 * The badge shelf: every badge in the app, the earned ones in colour and the
 * rest greyed out with how far along you are.
 *
 * Locked badges are shown rather than hidden on purpose — seeing "4 of 7
 * days" on a badge you nearly have is the part that makes you come back.
 */

const SECTIONS: { tier: BadgeTier; label: string; blurb: string }[] = [
  { tier: 'start', label: 'GETTING STARTED', blurb: 'The first of everything' },
  { tier: 'good', label: 'KEEPING IT UP', blurb: 'For practicing regularly' },
  { tier: 'great', label: 'THE LONG RUN', blurb: 'These take a while — that’s the point' },
];

export default function AwardsScreen({ onClose }: { onClose?: () => void }) {
  const { progress } = useProgress();
  const earned = earnedCount(progress);

  return (
    <View style={{ flex: 1 }}>
      {!!onClose && (
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back to home">
            <Text style={styles.back}>‹ Home</Text>
          </Pressable>
        </View>
      )}
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Badges</Text>

        <Card style={styles.summary}>
          <Text style={styles.summaryBig}>
            {earned} of {badges.length} earned
          </Text>
          <ProgressBar value={earned / badges.length} color={colors.gold} height={8} />
          <Text style={styles.summaryNote}>
            {earned === badges.length
              ? 'Every badge in the app. There is nothing left to win — 厉害!'
              : 'Badges are never taken away once you have them, even if a streak breaks.'}
          </Text>
        </Card>

        {SECTIONS.map((s) => (
          <View key={s.tier}>
            <Text style={styles.sectionLabel}>{s.label}</Text>
            <Text style={styles.sectionBlurb}>{s.blurb}</Text>
            <View style={styles.grid}>
              {badges.filter((b) => b.tier === s.tier).map((b) => (
                <BadgeCell key={b.id} badge={b} />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function BadgeCell({ badge }: { badge: Badge }) {
  const { progress } = useProgress();
  const done = isEarned(badge, progress);
  const count = Math.min(badge.count(progress), badge.goal);
  return (
    <View style={[styles.cell, done && styles.cellOn]}>
      <BadgeMedal emoji={badge.emoji} tier={badge.tier} earned={done} size={66} />
      <Text style={[styles.cellName, !done && styles.cellNameOff]} numberOfLines={2}>
        {badge.name}
      </Text>
      {done ? (
        <Text style={styles.cellDone}>✓ earned</Text>
      ) : (
        <Text style={styles.cellCount}>
          {count} / {badge.goal} {badge.unit}
        </Text>
      )}
      <Text style={styles.cellHow} numberOfLines={3}>
        {badge.how}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingVertical: 12 },
  back: { fontSize: 17, color: colors.red, fontWeight: '700' },
  body: { padding: 20, paddingTop: 0, paddingBottom: 40 },
  title: { fontSize: 30, fontWeight: '800', color: colors.ink, marginBottom: 12 },

  summary: { marginBottom: 6, backgroundColor: colors.goldSoft, borderWidth: 2, borderColor: colors.gold },
  summaryBig: { fontSize: 21, fontWeight: '800', color: colors.ink, marginBottom: 10 },
  summaryNote: { fontSize: 13, color: '#9A6B00', marginTop: 8, lineHeight: 18 },

  sectionLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 1, marginTop: 22 },
  sectionBlurb: { fontSize: 13, color: colors.muted, marginTop: 3, marginBottom: 10 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: {
    width: '31%',
    minWidth: 100,
    flexGrow: 1,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingHorizontal: 8,
    gap: 4,
  },
  cellOn: { borderColor: colors.gold, borderWidth: 2 },
  cellName: { fontSize: 13, fontWeight: '800', color: colors.ink, textAlign: 'center', marginTop: 4 },
  cellNameOff: { color: colors.muted },
  cellDone: { fontSize: 11, fontWeight: '800', color: colors.jade },
  cellCount: { fontSize: 11, fontWeight: '800', color: colors.muted },
  cellHow: { fontSize: 11, color: colors.muted, textAlign: 'center', lineHeight: 15, marginTop: 2 },
});

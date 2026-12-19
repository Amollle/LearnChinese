import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { ToneCount, ToneDay, dayTotal, toneTotals } from '../speech/history';
import { colors, radius } from '../theme';

/**
 * How the learner's tones are going over time.
 *
 * Drawn by the app from the recorded counts — never by the AI. The AI writes
 * the words around this graph, but the shape of the line is always the real
 * numbers.
 */

/** The colour used for each tone elsewhere in the app (StepPlayer's TONE_COLORS). */
const TONE_COLORS = ['#7A6E64', '#C8312B', '#E0A526', '#2E8B6E', '#3B6FB6', '#7A6E64'];
const TONE_LABELS: Record<string, string> = {
  '1': '1st',
  '2': '2nd',
  '3': '3rd',
  '4': '4th',
  '5': 'neutral',
};

const pct = (c: ToneCount) => (c.n === 0 ? 0 : Math.round((c.ok / c.n) * 100));

function shortDate(key: string) {
  const [, m, d] = key.split('-');
  return `${Number(d)}/${Number(m)}`;
}

export default function ToneTrend({
  toneDays,
  width = 300,
  height = 120,
}: {
  toneDays?: Record<string, ToneDay>;
  width?: number;
  height?: number;
}) {
  const days = Object.keys(toneDays ?? {}).sort();
  const points = days.map((key) => ({ key, value: pct(dayTotal(toneDays?.[key])) }));
  const totals = toneTotals(toneDays);

  if (points.length === 0) {
    return <Text style={styles.empty}>No speaking practice recorded yet.</Text>;
  }

  // One day can't make a line, so show it as a single dot on its own.
  const padY = 10;
  const plotH = height - padY * 2;
  const x = (i: number) => (points.length === 1 ? width / 2 : (i / (points.length - 1)) * (width - 16) + 8);
  const y = (v: number) => padY + (1 - v / 100) * plotH;

  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');

  return (
    <View>
      <Text style={styles.caption}>Tones right, by day</Text>
      <Svg width={width} height={height}>
        {[0, 50, 100].map((v) => (
          <Line key={v} x1={0} y1={y(v)} x2={width} y2={y(v)} stroke={colors.line} strokeWidth={1} />
        ))}
        {points.length > 1 && <Path d={path} stroke={colors.jade} strokeWidth={2.5} fill="none" />}
        {points.map((p, i) => (
          <Circle key={p.key} cx={x(i)} cy={y(p.value)} r={3.5} fill={colors.jade} />
        ))}
      </Svg>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{shortDate(points[0].key)}</Text>
        <Text style={styles.axisText}>
          {points.length === 1 ? '' : shortDate(points[points.length - 1].key)}
        </Text>
      </View>

      <Text style={[styles.caption, { marginTop: 14 }]}>Each tone, all time</Text>
      {['1', '2', '3', '4', '5'].map((tone) => {
        const c = totals[tone];
        if (!c || c.n === 0) return null;
        const value = pct(c);
        return (
          <View key={tone} style={styles.barRow}>
            <Text style={styles.barLabel}>{TONE_LABELS[tone]}</Text>
            <Svg width={width - 110} height={12}>
              <Rect x={0} y={2} width={width - 110} height={8} rx={4} fill={colors.line} />
              <Rect
                x={0}
                y={2}
                width={Math.max(2, ((width - 110) * value) / 100)}
                height={8}
                rx={4}
                fill={TONE_COLORS[Number(tone)]}
              />
            </Svg>
            <Text style={styles.barValue}>
              {value}% · {c.ok}/{c.n}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  caption: { fontSize: 12, color: colors.muted, fontWeight: '700', marginBottom: 6 },
  empty: { fontSize: 14, color: colors.muted },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  axisText: { fontSize: 11, color: colors.muted },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  barLabel: { fontSize: 12, color: colors.ink, width: 48 },
  barValue: { fontSize: 11, color: colors.muted, width: 62, textAlign: 'right' },
  // kept for callers that frame the graph in a card
  card: { borderRadius: radius.sm },
});

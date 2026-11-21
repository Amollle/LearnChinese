import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { BadgeTier } from '../data/badges';
import { colors } from '../theme';

/**
 * A medal: a ribbon with a disc on top, drawn in the app's house style —
 * flat colour inside a dark ink outline. The badge's emoji sits in the middle.
 *
 * Locked badges are drawn in the same shape in grey with the emoji faded, so
 * the shelf reads as a set you are filling in rather than a list of things
 * you don't have.
 */

const INK = '#2B2118';

const TIERS: Record<BadgeTier, { face: string; ribbon: string }> = {
  start: { face: colors.jadeSoft, ribbon: colors.jade },
  good: { face: colors.goldSoft, ribbon: colors.gold },
  great: { face: colors.redSoft, ribbon: colors.red },
};

const LOCKED = { face: '#F0EAE1', ribbon: '#D8CDBF' };

export default function BadgeMedal({
  emoji,
  tier,
  earned,
  size = 72,
}: {
  emoji: string;
  tier: BadgeTier;
  earned: boolean;
  size?: number;
}) {
  const { face, ribbon } = earned ? TIERS[tier] : LOCKED;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 60 60">
        {/* ribbon tails, behind the disc */}
        <Path d="M20 36 L13 57 L26 50 Z" fill={ribbon} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <Path d="M40 36 L47 57 L34 50 Z" fill={ribbon} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <Circle cx={30} cy={26} r={21} fill={ribbon} stroke={INK} strokeWidth={3} />
        <Circle cx={30} cy={26} r={15.5} fill={face} stroke={INK} strokeWidth={2} />
      </Svg>
      {/* the emoji, centred on the disc rather than on the whole medal */}
      <View style={[styles.face, { height: size * (52 / 60) }]} pointerEvents="none">
        <Text style={{ fontSize: Math.round(size * 0.3), opacity: earned ? 1 : 0.3 }}>{emoji}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', left: 0, right: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
});

import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import BadgeMedal from './BadgeMedal';
import { Button } from './ui';
import { useProgress } from '../context/ProgressContext';
import { Badge, freshlyEarned } from '../data/badges';
import { colors, radius } from '../theme';

/**
 * Pops up when a badge is earned. Mounted once, near the top of the app, so
 * it can appear whatever the learner happens to be doing at the time.
 *
 * The badges are only written down as seen when this is dismissed, so closing
 * the app mid-celebration shows it again rather than losing it. Several can
 * arrive together — on the first run after badges were added, every badge the
 * learner has already earned arrives at once — so this shows a list.
 */
export default function BadgeAlert() {
  const { progress, ready, markBadgesSeen } = useProgress();
  const [showing, setShowing] = useState<Badge[]>([]);

  const fresh = ready ? freshlyEarned(progress) : [];
  const ids = fresh.map((b) => b.id).join(',');

  useEffect(() => {
    if (!ids) return;
    // a beat, so the medal does not land on top of whatever just finished
    const t = setTimeout(() => setShowing(fresh), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  const close = () => {
    markBadgesSeen(showing.map((b) => b.id));
    setShowing([]);
  };

  if (!showing.length) return null;
  const many = showing.length > 1;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>{many ? `${showing.length} BADGES EARNED` : 'BADGE EARNED'}</Text>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {showing.map((b) => (
              <View key={b.id} style={[styles.row, !many && styles.rowSingle]}>
                <BadgeMedal emoji={b.emoji} tier={b.tier} earned size={many ? 64 : 104} />
                <View style={many ? { flex: 1 } : styles.middle}>
                  <Text style={[styles.name, !many && styles.nameBig]}>{b.name}</Text>
                  <Text style={[styles.how, !many && { textAlign: 'center' }]}>{b.how}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <Button title={many ? 'Nice!' : 'Thanks!'} onPress={close} style={{ alignSelf: 'stretch', marginTop: 16 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(43,33,24,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: {
    alignSelf: 'stretch',
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.gold,
    padding: 22,
    alignItems: 'center',
  },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5, color: '#9A6B00', marginBottom: 14 },
  list: { gap: 16, alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowSingle: { flexDirection: 'column', gap: 4 },
  middle: { flex: 1, alignItems: 'center' },
  name: { fontSize: 17, fontWeight: '800', color: colors.ink },
  nameBig: { fontSize: 24, textAlign: 'center', marginTop: 6 },
  how: { fontSize: 13, color: colors.muted, marginTop: 3, lineHeight: 18 },
});

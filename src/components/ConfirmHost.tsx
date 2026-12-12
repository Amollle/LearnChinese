import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow } from '../theme';
import { setConfirmHandler, ConfirmRequest } from '../lib/ask';

/**
 * The app's own "are you sure?" box.
 *
 * Neither of the obvious ways of asking works everywhere. React Native's
 * Alert is an empty function on react-native-web, so on the website it did
 * nothing at all. The browser's own window.confirm does nothing either in
 * plenty of places — inside an embedded or sandboxed frame, in some in-app
 * browsers, and once someone ticks "stop this page creating more dialogs".
 * Both failures are silent, which is the worst kind: the button looks alive
 * and throws the action away.
 *
 * So the app draws the box itself. It is ordinary app content on every
 * platform, so nothing outside the app can suppress it.
 *
 * Mounted once, near the root, in App.tsx.
 */
export default function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    // Hand `confirm()` somewhere to draw. Taking it back on unmount means a
    // later call falls back rather than talking to a box that has gone.
    setConfirmHandler((req) => setRequest(req));
    return () => setConfirmHandler(null);
  }, []);

  const answer = useCallback(
    (agreed: boolean) => {
      setRequest((open) => {
        open?.resolve(agreed);
        return null;
      });
    },
    [],
  );

  if (!request) return null;

  const { title, message, confirmText, cancelText, destructive } = request;

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      // Android's back button, and Escape on the web, mean "no".
      onRequestClose={() => answer(false)}
    >
      <View style={styles.backdrop}>
        <View style={styles.box} accessibilityViewIsModal accessibilityLabel={title}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.buttons}>
            <Pressable
              onPress={() => answer(false)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}
            >
              <Text style={styles.cancelText}>{cancelText}</Text>
            </Pressable>

            <Pressable
              onPress={() => answer(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                destructive ? styles.danger : styles.goAhead,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.goAheadText}>{confirmText}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(43, 33, 24, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  box: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 22,
    ...shadow,
  },
  title: { fontSize: 19, fontWeight: '800', color: colors.ink, marginBottom: 8 },
  message: { fontSize: 15, lineHeight: 21, color: colors.muted },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 20 },
  button: { flex: 1, paddingVertical: 13, borderRadius: radius.md, alignItems: 'center' },
  cancel: { backgroundColor: colors.line },
  cancelText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  goAhead: { backgroundColor: colors.jade },
  danger: { backgroundColor: colors.red },
  goAheadText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  pressed: { opacity: 0.75 },
});

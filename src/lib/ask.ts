import { Alert, Platform } from 'react-native';

/**
 * Asking the person something, the same way on a phone and in a browser.
 *
 * Neither built-in way of asking is reliable. React Native's Alert is an
 * empty function on react-native-web, so on the website every confirmation
 * silently did nothing and the action behind it never ran. The browser's own
 * window.confirm is no better: it is ignored inside embedded and sandboxed
 * frames, in some in-app browsers, and once someone ticks "stop this page
 * creating more dialogs". Both fail silently, so the button looks alive and
 * quietly throws the action away.
 *
 * So the app draws the box itself, in ConfirmHost, which is mounted once in
 * App.tsx. The two fall-backs below only matter if something calls this
 * before that has mounted.
 */

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  destructive: boolean;
  resolve: (agreed: boolean) => void;
};

type Handler = (request: ConfirmRequest) => void;

let handler: Handler | null = null;

/** ConfirmHost calls this when it mounts, and with null when it goes. */
export function setConfirmHandler(next: Handler | null) {
  handler = next;
}

type ConfirmOptions = {
  /** The button that goes ahead. */
  confirmText?: string;
  /** The button that backs out. */
  cancelText?: string;
  /** The damaging choice, which is shown in red. */
  destructive?: boolean;
};

/** Ask a yes/no question. True only if the person said yes. */
export function confirm(title: string, message: string, options: ConfirmOptions = {}): Promise<boolean> {
  const { confirmText = 'OK', cancelText = 'Cancel', destructive = false } = options;

  if (handler) {
    return new Promise<boolean>((resolve) => {
      handler?.({ title, message, confirmText, cancelText, destructive, resolve });
    });
  }

  // Nothing is mounted to draw the box. Fall back rather than drop the
  // question, and never return true on a guess: saying yes for somebody is
  // far worse than making them tap again.
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') return Promise.resolve(false);
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }

  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
        { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Tell the person something, with nothing to decide.
 *
 * Built on the same box, with one button, so it cannot be suppressed either.
 */
export function notify(title: string, message = ''): Promise<void> {
  if (handler) {
    return new Promise<void>((done) => {
      handler?.({
        title,
        message,
        confirmText: 'OK',
        cancelText: 'Close',
        destructive: false,
        resolve: () => done(),
      });
    });
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return Promise.resolve();
  }

  Alert.alert(title, message);
  return Promise.resolve();
}

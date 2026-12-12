import { Alert, Platform } from 'react-native';

/**
 * Asking the person something, on a phone and in a browser.
 *
 * React Native's own Alert does nothing at all on the web: react-native-web
 * ships it as an empty function. So every "are you sure?" in the app looked
 * like it was working and quietly did nothing — the buttons behind them, such
 * as Log out and Delete my account, never ran. These two use the browser's own
 * dialogs on the web and the native ones on a phone.
 */

type ConfirmOptions = {
  /** The button that goes ahead. Shown on a phone; the browser names its own. */
  confirmText?: string;
  /** The button that backs out. */
  cancelText?: string;
  /** The damaging choice, which iOS colours red. */
  destructive?: boolean;
};

/** Ask a yes/no question. True only if the person said yes. */
export function confirm(title: string, message: string, options: ConfirmOptions = {}): Promise<boolean> {
  const { confirmText = 'OK', cancelText = 'Cancel', destructive = false } = options;

  if (Platform.OS === 'web') {
    // The browser labels its own two buttons, so confirmText cannot be shown.
    // The question has to read clearly against a plain OK / Cancel.
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') {
      return Promise.resolve(false);
    }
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
      // Backing out any other way counts as no, so the promise always settles.
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Tell the person something, with nothing to decide. */
export function notify(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}

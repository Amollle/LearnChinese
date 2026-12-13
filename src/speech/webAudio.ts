import { Platform } from 'react-native';
import { SR, resampleTo16k } from './analysis';

/**
 * Turning browser audio into the samples the scoring reads.
 *
 * The analysis wants raw 16 kHz samples. A browser records compressed WebM,
 * which looks like a dead end — but the browser can decode its own audio:
 * decodeAudioData hands back the raw samples, whatever the container was.
 * That is what makes speaking practice work on the web, and it works just as
 * well on a file somebody recorded elsewhere.
 */

function audioContext(sampleRate?: number): AudioContext {
  const Ctx = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('This browser cannot decode audio.');
  // Ask for the rate the analysis actually wants. Browsers default to 48 kHz,
  // and dragging that down to 16 kHz with our own resampler blurred the pitch
  // track enough to mis-hear a third tone. The browser's resampler is far
  // better than ours, so let it do the work. Not every browser honours the
  // option, hence the fallback — resampleTo16k still catches those.
  if (sampleRate) {
    try {
      return new Ctx({ sampleRate });
    } catch {
      // older browser: fall through to the default rate
    }
  }
  return new Ctx();
}

/** Decode any audio the browser understands into 16 kHz mono samples. */
export async function decodeBrowserAudio(blob: Blob): Promise<Float32Array> {
  const ctx = audioContext(SR);
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    // Copy: these samples must outlive the context that owns them.
    const mono = new Float32Array(decoded.getChannelData(0));
    return resampleTo16k(mono, decoded.sampleRate);
  } finally {
    ctx.close().catch(() => {});
  }
}

/** Whether this platform can offer "score a recording I already have". */
export function canPickAudioFile() {
  return Platform.OS === 'web' && typeof document !== 'undefined';
}

export type PickedAudio = { samples: Float32Array; uri: string };

/**
 * Ask for an audio file and decode it.
 *
 * This is the way in when there is no microphone — a locked-down browser, a
 * desktop without one, or anyone reviewing the app who would rather not
 * speak. They record on their phone's voice recorder and upload that instead,
 * and it goes through exactly the same scoring as a live recording.
 *
 * Callback style on purpose: a cancelled file dialog fires no event at all,
 * so a promise here could hang the button in a "working…" state for ever.
 */
export function pickAudioFile(
  onPicked: (audio: PickedAudio) => void,
  onProblem: (message: string) => void,
  onStart?: () => void,
) {
  if (!canPickAudioFile()) {
    onProblem('Uploading a recording only works in a web browser.');
    return;
  }

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*';
  input.style.display = 'none';
  document.body.appendChild(input);

  const cleanUp = () => {
    if (input.parentNode) input.parentNode.removeChild(input);
  };

  input.onchange = async () => {
    const file = input.files?.[0];
    cleanUp();
    if (!file) return;
    onStart?.();
    try {
      const samples = await decodeBrowserAudio(file);
      if (samples.length < 1600) {
        onProblem('That clip is too short to score. Try one about a second long.');
        return;
      }
      onPicked({ samples, uri: URL.createObjectURL(file) });
    } catch {
      onProblem('That file could not be read as audio. Try an m4a, mp3, wav or webm recording.');
    }
  };

  input.click();
}

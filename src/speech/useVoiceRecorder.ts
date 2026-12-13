import {
  AudioQuality,
  IOSOutputFormat,
  RecordingOptions,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { decodePcm, resampleTo16k } from './analysis';
import { decodeBrowserAudio } from './webAudio';

// Uncompressed 16 kHz mono recording, so the app can analyse the voice itself.
const RECORDING: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  ios: {
    extension: '.wav',
    sampleRate: 16000,
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.MAX,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  android: { extension: '.m4a', sampleRate: 16000, outputFormat: 'mpeg4', audioEncoder: 'aac' },
  web: {},
};

export type RecorderState = 'idle' | 'recording' | 'processing';

/** Whether this browser can record at all. Decoding lives in webAudio.ts. */
function browserCanRecord() {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined' &&
    typeof (window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) !==
      'undefined'
  );
}

/** What to say when the browser will not hand over the microphone. */
function micProblem(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone blocked. Allow it for this site — on a computer, click the padlock in the address bar — or use the “Score the model recording” button below to see how the scoring works.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone found. Plug one in or open this page on your phone — or use the “Score the model recording” button below to see how the scoring works.';
  }
  if (name === 'NotReadableError') {
    return 'Another app is using the microphone. Close it and try again.';
  }
  return 'Could not reach the microphone. Check your browser’s microphone permission and try again.';
}

/**
 * Tap-to-record helper. `start()` begins recording (auto-stops after maxSeconds);
 * `stop()` ends it and calls onAudio with 16 kHz samples.
 *
 * Works in a browser and on an iPhone. Android still records compressed audio
 * through a path the analysis cannot read, so it says so rather than scoring
 * something wrong.
 */
export function useVoiceRecorder(onAudio: (samples: Float32Array, uri: string) => void, maxSeconds = 5) {
  const recorder = useAudioRecorder(RECORDING);
  const [state, setState] = useState<RecorderState>('idle');
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cb = useRef(onAudio);
  cb.current = onAudio;

  // Browser recording keeps its own bits and pieces.
  const media = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      // Leaving the step while still recording would otherwise keep the phone in
      // recording mode, which sends every later sound to the earpiece instead of
      // the speaker and makes the app seem silent.
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => {});
      // And on the web it would leave the browser's recording dot lit.
      media.current?.state === 'recording' && media.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopWeb = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (media.current?.state === 'recording') media.current.stop();
  };

  const startWeb = async () => {
    if (!browserCanRecord()) {
      setError('This browser cannot record audio. Try Chrome, Edge or Safari, or open the app on your phone.');
      return;
    }

    let got: MediaStream;
    try {
      got = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      setError(micProblem(e));
      return;
    }
    if (!alive.current) {
      got.getTracks().forEach((t) => t.stop());
      return;
    }

    stream.current = got;
    chunks.current = [];
    const mr = new MediaRecorder(got);
    media.current = mr;

    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data);
    };

    mr.onstop = async () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      media.current = null;

      const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' });
      chunks.current = [];
      if (!alive.current) return;

      if (blob.size === 0) {
        setError('Nothing was recorded. Try again and speak just after you tap.');
        setState('idle');
        return;
      }

      setState('processing');
      try {
        const samples = await decodeBrowserAudio(blob);
        if (!alive.current) return;
        cb.current(samples, URL.createObjectURL(blob));
      } catch {
        if (alive.current) setError('Something went wrong reading the recording. Please try again.');
      }
      if (alive.current) setState('idle');
    };

    mr.start();
    setState('recording');
    timer.current = setTimeout(stopWeb, maxSeconds * 1000);
  };

  const stopNative = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    try {
      await recorder.stop();
    } catch {
      // already stopped
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => {});
    const uri = recorder.uri;
    if (!uri) {
      setState('idle');
      return;
    }
    setState('processing');
    setTimeout(async () => {
      try {
        const bytes = new Uint8Array(await new File(uri).arrayBuffer());
        const { samples, sampleRate } = decodePcm(bytes);
        cb.current(resampleTo16k(samples, sampleRate), uri);
      } catch {
        setError('Something went wrong reading the recording. Please try again.');
      }
      setState('idle');
    }, 60);
  };

  const startNative = async () => {
    if (Platform.OS !== 'ios') {
      setError('Speaking practice works on iPhone and in a web browser. On Android, open the website instead.');
      return;
    }
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError('Please allow microphone access for Expo Go in your iPhone Settings, then try again.');
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setState('recording');
    timer.current = setTimeout(() => stopNative(), maxSeconds * 1000);
  };

  const start = async () => {
    setError(null);
    if (Platform.OS === 'web') return startWeb();
    return startNative();
  };

  const stop = async () => {
    if (Platform.OS === 'web') return stopWeb();
    return stopNative();
  };

  return {
    state,
    error,
    setError,
    start,
    stop,
    toggle: () => (state === 'recording' ? stop() : state === 'idle' ? start() : undefined),
  };
}

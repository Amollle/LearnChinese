import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import { audioFiles } from '../data/audioFiles';
import { decodeBrowserAudio } from './webAudio';

/**
 * Scoring a word without a microphone.
 *
 * Not everyone who opens the app can speak into it — a desktop with no
 * microphone, a browser that refuses to hand one over, or someone looking at
 * the app who would rather not talk out loud. Without a way in, the whole
 * feature looks broken to them.
 *
 * The app already ships a real recording of every word, so this feeds that
 * recording through exactly the same scoring a live voice goes through. The
 * result is the real scorer's real verdict, which is why it comes out full
 * marks — and the tone-by-tone feedback underneath is the genuine article.
 */

/** Whether this word's recording can be scored on this platform. */
export function canScoreModelClip(hanzi: string) {
  // Decoding an mp3 needs the browser's own decoder. On a phone there is a
  // microphone anyway, so nothing is lost by leaving this to the web.
  return Platform.OS === 'web' && audioFiles[hanzi] !== undefined;
}

/** The URL the bundled recording is served from. */
function clipUrl(mod: number | string): string {
  if (typeof mod === 'string') return mod;
  const asset = Asset.fromModule(mod);
  return asset.localUri ?? asset.uri;
}

/** Load the model recording of a word as 16 kHz samples the scoring can read. */
export async function modelClipSamples(hanzi: string): Promise<{ samples: Float32Array; uri: string }> {
  const mod = audioFiles[hanzi];
  if (mod === undefined) throw new Error('This word has no recording to score.');

  const url = clipUrl(mod);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load the recording.');

  const blob = await response.blob();
  return { samples: await decodeBrowserAudio(blob), uri: url };
}

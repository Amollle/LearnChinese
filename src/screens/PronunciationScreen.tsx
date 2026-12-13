import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { Card, SpeakButton } from '../components/ui';
import { PracticeResult } from '../components/HelpSheet';
import { petReact } from '../pet/PetBuddy';
import { useProgress } from '../context/ProgressContext';
import { allWords } from '../data/lessons';
import { speechRefs, speechWords } from '../data/speechRefs';
import { Attempt, evaluateAttempt, pickCompetitors } from '../speech/evaluate';
import { useVoiceRecorder } from '../speech/useVoiceRecorder';
import { canScoreModelClip, modelClipSamples } from '../speech/modelClip';
import { canPickAudioFile, pickAudioFile } from '../speech/webAudio';
import { colors, radius } from '../theme';

/** Tone 1-4, then neutral. Index 0 is unused so a tone number indexes directly. */
const TONE_COLORS = ['#7A6E64', '#C8312B', '#E0A526', '#2E8B6E', '#3B6FB6', '#7A6E64'];

/**
 * Pronunciation practice: say a word, and the app scores your tones and sounds.
 *
 * The scoring itself lives in src/speech. This screen exists so that the
 * feature has a front door of its own — it used to be reachable only partway
 * through a lesson, where nobody trying the app would find it.
 */
export default function PronunciationScreen({ onClose }: { onClose: () => void }) {
  const { addXp } = useProgress();
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [clipUri, setClipUri] = useState<string | null>(null);
  const [scored, setScored] = useState(false);
  const [source, setSource] = useState<'voice' | 'model' | 'file'>('voice');
  const [modelBusy, setModelBusy] = useState(false);

  // Only words with a reference recording can be scored.
  const words = useMemo(
    () => speechWords.filter((w) => speechRefs[w.id]).slice(0, 24),
    [],
  );
  const word = words[index];
  // Match on the word itself, not the id: the speech data numbers its words
  // separately from the lessons, so the two drift apart wherever a lesson word
  // has no recording (greetings-8 is 请 here and 晚安 there).
  const english = useMemo(() => allWords.find((w) => w.hanzi === word?.hanzi)?.english ?? '', [word]);

  const [reading, setReading] = useState(false);

  const score = (samples: Float32Array, uri: string, from: 'voice' | 'model' | 'file' = 'voice') => {
    if (!word) return;
    setSource(from);
    const result = evaluateAttempt(samples, word, speechRefs[word.id], pickCompetitors(word, speechWords, speechRefs));
    setAttempt(result);
    setClipUri(uri);
    const perfect = result.ok && result.tonesJudged > 0 && result.tonesRight === result.tonesJudged;
    petReact(perfect ? 'right' : 'wrong');
    if (perfect && !scored && from === 'voice') {
      addXp(5);
      setScored(true);
    }
  };

  const rec = useVoiceRecorder(score, 4);

  // The way in when there is no microphone: score the word's own recording.
  const scoreModel = async () => {
    if (!word || modelBusy) return;
    rec.setError(null);
    setModelBusy(true);
    try {
      const { samples, uri } = await modelClipSamples(word.hanzi);
      score(samples, uri, 'model');
    } catch {
      rec.setError('Could not load the recording for this word. Check your connection and try again.');
    }
    setModelBusy(false);
  };

  // Or score a recording made somewhere else, such as a phone's voice recorder.
  const uploadInstead = () => {
    rec.setError(null);
    pickAudioFile(
      ({ samples, uri }) => {
        score(samples, uri, 'file');
        setReading(false);
      },
      (message) => {
        rec.setError(message);
        setReading(false);
      },
      () => setReading(true),
    );
  };

  const nextWord = () => {
    setIndex((i) => (i + 1) % words.length);
    setAttempt(null);
    setClipUri(null);
    setScored(false);
    setSource('voice');
    rec.setError(null);
  };

  const playMine = () => {
    if (!clipUri) return;
    const player = createAudioPlayer({ uri: clipUri });
    player.play();
    setTimeout(() => player.remove(), 6000);
  };

  if (!word) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No words with reference audio are available.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={12}>
          <Text style={styles.back}>‹ Talk</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Say it out loud</Text>
        <Text style={styles.counter}>
          {index + 1}/{words.length}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.lead}>
          Listen to the word, then say it. The app listens to your tones and tells you which ones landed.
        </Text>

        <Card style={styles.wordCard}>
          <Text style={styles.hanzi} adjustsFontSizeToFit numberOfLines={1}>
            {word.hanzi}
          </Text>
          <Text style={styles.pinyin}>
            {word.syllables.map((s, i) => (
              <Text key={i} style={{ color: TONE_COLORS[s.spoken] }}>
                {s.py}
                {i < word.syllables.length - 1 ? ' ' : ''}
              </Text>
            ))}
          </Text>
          {!!english && <Text style={styles.english}>{english}</Text>}

          <View style={styles.listenRow}>
            <SpeakButton text={word.hanzi} size={46} />
            <Text style={styles.listenHint}>Hear it first</Text>
          </View>
        </Card>

        <View style={styles.micWrap}>
          <Pressable
            onPress={rec.toggle}
            accessibilityRole="button"
            accessibilityLabel={rec.state === 'recording' ? 'Stop recording' : 'Record your pronunciation'}
            style={({ pressed }) => [styles.mic, rec.state === 'recording' && styles.micOn, pressed && { opacity: 0.8 }]}
          >
            {rec.state === 'processing' ? (
              <ActivityIndicator color="#fff" size="large" />
            ) : (
              <Text style={styles.micIcon}>{rec.state === 'recording' ? '■' : '🎙️'}</Text>
            )}
          </Pressable>
          <Text style={styles.micText}>
            {rec.state === 'recording'
              ? 'Listening… tap to stop'
              : rec.state === 'processing' || reading
                ? 'Scoring your tones…'
                : attempt
                  ? 'Tap to try again'
                  : 'Tap and say it'}
          </Text>
          {rec.error && <Text style={styles.micError}>{rec.error}</Text>}

        </View>

        {(canScoreModelClip(word.hanzi) || canPickAudioFile()) && (
          <View style={styles.noMic}>
            <Text style={styles.noMicTitle}>No microphone?</Text>
            <Text style={styles.noMicText}>
              You can still see the scoring. This runs the recording of this word through exactly the same check a
              live voice goes through, and shows you the feedback it gives.
            </Text>

            {canScoreModelClip(word.hanzi) && (
              <Pressable
                onPress={scoreModel}
                disabled={modelBusy}
                accessibilityRole="button"
                accessibilityLabel="Score the model recording of this word"
                style={({ pressed }) => [styles.demo, pressed && { opacity: 0.85 }, modelBusy && { opacity: 0.6 }]}
              >
                <Text style={styles.demoText}>
                  {modelBusy ? 'Scoring…' : 'Score the model recording'}
                </Text>
              </Pressable>
            )}

            {canPickAudioFile() && (
              <Pressable onPress={uploadInstead} hitSlop={8} style={styles.upload}>
                <Text style={styles.uploadText}>Or pick an audio file from this computer</Text>
              </Pressable>
            )}
          </View>
        )}

        {attempt && rec.state === 'idle' && (
          <View style={styles.resultWrap}>
            {source !== 'voice' && (
              <Text style={styles.resultFrom}>
                {source === 'model' ? 'Scored the model recording' : 'Scored the file you picked'}
              </Text>
            )}
            <PracticeResult a={attempt} />
            {clipUri && (
              <Pressable onPress={playMine} hitSlop={8} style={styles.hearMine}>
                <Text style={styles.link}>▶ {source === 'voice' ? 'Hear my voice' : 'Hear that clip'}</Text>
              </Pressable>
            )}
          </View>
        )}

        <Pressable onPress={nextWord} style={({ pressed }) => [styles.next, pressed && { opacity: 0.8 }]}>
          <Text style={styles.nextText}>Next word →</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
  },
  back: { fontSize: 16, fontWeight: '700', color: colors.red },
  headerTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  counter: { fontSize: 13, fontWeight: '700', color: colors.muted, minWidth: 40, textAlign: 'right' },

  container: { padding: 20, paddingTop: 4, paddingBottom: 40 },
  lead: { fontSize: 14, lineHeight: 20, color: colors.muted, marginBottom: 14 },

  wordCard: { alignItems: 'center', paddingVertical: 22 },
  hanzi: { fontSize: 56, fontWeight: '700', color: colors.ink },
  pinyin: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  english: { fontSize: 15, color: colors.muted, marginTop: 6 },
  listenRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  listenHint: { fontSize: 14, color: colors.muted, fontWeight: '600' },

  micWrap: { alignItems: 'center', marginTop: 22 },
  mic: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micOn: { backgroundColor: colors.ink },
  micIcon: { fontSize: 34, color: '#fff' },
  micText: { fontSize: 14, fontWeight: '700', color: colors.muted, marginTop: 10, textAlign: 'center' },
  micError: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.wrong,
    marginTop: 10,
    textAlign: 'center',
    fontWeight: '600',
  },

  noMic: {
    marginTop: 22,
    padding: 16,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
  },
  noMicTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  noMicText: { fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: 5, textAlign: 'center' },
  demo: {
    marginTop: 13,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: radius.md,
    backgroundColor: colors.jade,
  },
  demoText: { fontSize: 15, fontWeight: '800', color: '#fff' },

  upload: { marginTop: 12 },
  uploadText: { fontSize: 13, fontWeight: '700', color: colors.red, textDecorationLine: 'underline' },

  resultFrom: { fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.6, marginBottom: 6 },

  resultWrap: { marginTop: 16 },
  hearMine: { alignSelf: 'center', marginTop: 10 },
  link: { fontSize: 15, fontWeight: '700', color: colors.red },

  next: {
    marginTop: 26,
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.line,
  },
  nextText: { fontSize: 15, fontWeight: '800', color: colors.ink },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  emptyText: { fontSize: 15, color: colors.muted, textAlign: 'center' },
});

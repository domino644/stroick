import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { midiToFrequency } from '@/audio/pitch';
import { usePitchDetector } from '@/hooks/use-pitch-detector';
import { useTheme } from '@/hooks/use-theme';
import { useTuningPresets } from '@/hooks/use-tuning-presets';

/** Within this many cents the note counts as in tune. */
const IN_TUNE_CENTS = 5;
const GREEN = '#2EAD5B';
const ORANGE = '#E8890C';
const GRID_GAP = Spacing.two;
const MIN_SOUND_WIDTH = 92;
const MAX_COLUMNS = 5;
const PITCH_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export default function TunerScreen() {
  const theme = useTheme();
  const { status, error, note, level, start, stop } = usePitchDetector();
  const { catalog, error: presetError, isSaving, activatePreset, activateSound } = useTuningPresets();
  const [gridWidth, setGridWidth] = useState(0);

  useEffect(() => {
    void start();
  }, [start]);

  const activePreset = catalog?.presets.find((preset) => preset.id === catalog.activePresetId);
  const activeSound = activePreset?.sounds.find((sound) => sound.id === catalog?.activeSoundId);
  const activeInstrument = catalog?.instruments.find(
    (instrument) => instrument.id === activePreset?.instrumentId
  );
  const targetFrequency = activeSound ? midiToFrequency(activeSound.midiNumber) : null;
  const centsFromTarget =
    note && targetFrequency
      ? 1200 * Math.log2(note.frequency / targetFrequency)
      : note?.cents ?? null;
  const columns = Math.max(
    1,
    Math.min(MAX_COLUMNS, Math.floor((gridWidth + GRID_GAP) / (MIN_SOUND_WIDTH + GRID_GAP)))
  );
  const soundWidth =
    gridWidth > 0 ? (gridWidth - GRID_GAP * (columns - 1)) / columns : undefined;
  const inTune = centsFromTarget !== null && Math.abs(centsFromTarget) <= IN_TUNE_CENTS;
  const accent = note === null ? theme.textSecondary : inTune ? GREEN : ORANGE;
  // Needle position: -50..50 cents → 0..100 %.
  const needle =
    centsFromTarget === null ? 50 : 50 + Math.max(-50, Math.min(50, centsFromTarget));

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <ThemedText type="code" style={styles.appName}>
            stroick
          </ThemedText>

          <View style={styles.presetSection}>
            {catalog ? (
              <>
                <ThemedText type="smallBold">Instrument</ThemedText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetList}>
                  {catalog.instruments.map((instrument) => {
                    const selected = instrument.id === activeInstrument?.id;
                    const firstPreset = catalog.presets.find(
                      (preset) => preset.instrumentId === instrument.id
                    );
                    return (
                      <Pressable
                        key={instrument.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        disabled={isSaving || !firstPreset}
                        onPress={() => {
                          if (firstPreset) void activatePreset(firstPreset.id);
                        }}
                        style={({ pressed }) => [
                          styles.presetButton,
                          {
                            backgroundColor: selected
                              ? theme.backgroundSelected
                              : theme.backgroundElement,
                            borderColor: selected ? theme.text : 'transparent',
                            opacity: pressed || isSaving ? 0.65 : 1,
                          },
                        ]}>
                        <ThemedText type="smallBold">{instrument.name}</ThemedText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <ThemedText type="smallBold">Tuning preset</ThemedText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetList}>
                  {catalog.presets
                    .filter((preset) => preset.instrumentId === activeInstrument?.id)
                    .map((preset) => {
                      const selected = preset.id === catalog.activePresetId;
                      return (
                        <Pressable
                          key={preset.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          disabled={isSaving}
                          onPress={() => void activatePreset(preset.id)}
                          style={({ pressed }) => [
                            styles.presetButton,
                            {
                              backgroundColor: selected
                                ? theme.backgroundSelected
                                : theme.backgroundElement,
                              borderColor: selected ? theme.text : 'transparent',
                              opacity: pressed || isSaving ? 0.65 : 1,
                            },
                          ]}>
                          <ThemedText type="smallBold">{preset.name}</ThemedText>
                        </Pressable>
                      );
                    })}
                </ScrollView>
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Loading tuning presets…
              </ThemedText>
            )}
            {presetError && (
              <ThemedText type="small" style={styles.error}>
                Could not load or save presets: {presetError}
              </ThemedText>
            )}
          </View>

          <View style={styles.noteArea}>
            <View style={styles.noteRow}>
              <ThemedText style={[styles.noteName, { color: accent }]}>
                {note?.name ?? '–'}
              </ThemedText>
              {note && (
                <ThemedText style={[styles.octave, { color: accent }]}>{note.octave}</ThemedText>
              )}
            </View>

            <ThemedText type="default" themeColor="textSecondary">
              {note
                ? `${note.frequency.toFixed(1)} Hz · target ${formatMidi(activeSound?.midiNumber ?? note.midi)} (${(targetFrequency ?? note.targetFrequency).toFixed(1)} Hz)`
                : statusMessage(status)}
            </ThemedText>
          </View>

          <View style={styles.meter}>
            <View style={[styles.scale, { backgroundColor: theme.backgroundElement }]}>
              <View style={[styles.centerMark, { backgroundColor: theme.textSecondary }]} />
              <View
                style={[
                  styles.needle,
                  { left: `${needle}%`, backgroundColor: accent, opacity: note ? 1 : 0.3 },
                ]}
              />
            </View>
            <View style={styles.scaleLabels}>
              <ThemedText type="small" themeColor="textSecondary">
                ♭ −50
              </ThemedText>
              <ThemedText type="smallBold" style={{ color: accent }}>
                {centsFromTarget !== null
                  ? `${centsFromTarget >= 0 ? '+' : '−'}${Math.abs(centsFromTarget).toFixed(1)} cents`
                  : ' '}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                +50 ♯
              </ThemedText>
            </View>
          </View>

          <View style={[styles.levelTrack, { backgroundColor: theme.backgroundElement }]}>
            <View
              style={[
                styles.levelFill,
                { width: `${Math.min(100, level * 400)}%`, backgroundColor: theme.textSecondary },
              ]}
            />
          </View>

          {activePreset && (
            <View style={styles.soundSection}>
              <View style={styles.soundHeading}>
                <ThemedText type="smallBold">
                  {activeInstrument?.name ?? 'Instrument'} strings
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Active: {activeSound ? formatMidi(activeSound.midiNumber) : 'none'}
                </ThemedText>
              </View>
              {activePreset.sounds.length > 0 ? (
                <View
                  style={styles.soundGrid}
                  onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
                  {[...activePreset.sounds].reverse().map((sound) => {
                    const selected = sound.id === catalog?.activeSoundId;
                    const stringNumber = activePreset.sounds.length - sound.order;
                    return (
                      <Pressable
                        key={sound.id}
                        accessibilityRole="button"
                        accessibilityLabel={`String ${stringNumber}, ${formatMidi(sound.midiNumber)}${selected ? ', active tuner reference' : ''}`}
                        accessibilityState={{ selected }}
                        disabled={isSaving}
                        onPress={() => void activateSound(activePreset.id, sound.id)}
                        style={({ pressed }) => [
                          styles.soundButton,
                          soundWidth ? { width: soundWidth } : null,
                          {
                            backgroundColor: selected
                              ? theme.backgroundSelected
                              : theme.backgroundElement,
                            borderColor: selected ? theme.text : 'transparent',
                            opacity: pressed || isSaving ? 0.65 : 1,
                          },
                        ]}>
                        <ThemedText style={styles.soundNumber}>#{stringNumber}</ThemedText>
                        <ThemedText type="smallBold">{formatMidi(sound.midiNumber)}</ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  This preset has no sounds.
                </ThemedText>
              )}
            </View>
          )}

          {error && (
            <ThemedText type="small" style={styles.error}>
              {error}
            </ThemedText>
          )}

          <Pressable
            onPress={() => {
              if (status === 'denied') void Linking.openSettings();
              else if (status === 'listening') void stop();
              else void start();
            }}
            disabled={status === 'starting'}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.6 : 1 },
            ]}>
            <ThemedText type="smallBold">{buttonLabel(status)}</ThemedText>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function formatMidi(midiNumber: number) {
  const noteName = PITCH_NAMES[((midiNumber % 12) + 12) % 12];
  const octave = Math.floor(midiNumber / 12) - 1;
  return `${noteName}${octave}`;
}

function statusMessage(status: ReturnType<typeof usePitchDetector>['status']) {
  switch (status) {
    case 'listening':
      return 'Play a note…';
    case 'starting':
      return 'Starting microphone…';
    case 'denied':
      return 'Microphone access is needed to hear your notes.';
    case 'error':
      return 'Could not start the microphone.';
    default:
      return 'Paused';
  }
}

function buttonLabel(status: ReturnType<typeof usePitchDetector>['status']) {
  switch (status) {
    case 'listening':
      return 'Stop';
    case 'denied':
      return 'Open settings';
    case 'starting':
      return 'Starting…';
    default:
      return 'Start listening';
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    width: '100%',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingVertical: Spacing.four,
    gap: Spacing.four,
    alignItems: 'stretch',
  },
  appName: {
    alignSelf: 'center',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  presetSection: {
    gap: Spacing.two,
  },
  presetList: {
    gap: Spacing.two,
  },
  presetButton: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  soundSection: {
    gap: Spacing.two,
  },
  soundHeading: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: Spacing.one,
  },
  soundGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  soundButton: {
    minHeight: 76,
    flexShrink: 0,
    borderWidth: 1,
    borderRadius: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  soundNumber: {
    fontSize: 12,
    opacity: 0.65,
  },
  noteArea: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.four,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  noteName: {
    fontSize: 140,
    lineHeight: 150,
    fontWeight: 700,
    fontVariant: ['tabular-nums'],
  },
  octave: {
    fontSize: 40,
    lineHeight: 70,
    fontWeight: 600,
  },
  meter: {
    alignSelf: 'stretch',
    gap: Spacing.two,
  },
  scale: {
    height: 48,
    borderRadius: Spacing.three,
    overflow: 'hidden',
  },
  centerMark: {
    position: 'absolute',
    left: '50%',
    top: 8,
    bottom: 8,
    width: 2,
    marginLeft: -1,
    opacity: 0.5,
  },
  needle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 6,
    marginLeft: -3,
    borderRadius: 3,
  },
  scaleLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  levelTrack: {
    alignSelf: 'stretch',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  levelFill: {
    height: '100%',
  },
  error: {
    color: '#D93F3F',
    textAlign: 'center',
  },
  button: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
  },
});

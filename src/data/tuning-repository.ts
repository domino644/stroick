import * as SQLite from 'expo-sqlite';

export type Instrument = {
  id: string;
  name: string;
};

export type PresetSound = {
  id: string;
  order: number;
  midiNumber: number;
};

export type TuningPreset = {
  id: string;
  instrumentId: string;
  name: string;
  order: number;
  sounds: PresetSound[];
};

export type TuningCatalog = {
  instruments: Instrument[];
  presets: TuningPreset[];
  activePresetId: string;
  activeSoundId: string | null;
};

const INSTRUMENTS: Instrument[] = [
  { id: 'guitar', name: 'Guitar' },
  { id: 'ukulele', name: 'Ukulele' },
  { id: 'sitar', name: 'Sitar' },
];

type PresetSeed = {
  id: string;
  instrumentId: string;
  name: string;
  order: number;
  midiNumbers: number[];
};

const GUITAR_PRESETS: PresetSeed[] = [
  { id: 'guitar-standard', instrumentId: 'guitar', name: 'Standard E', order: 0, midiNumbers: [40, 45, 50, 55, 59, 64] },
  { id: 'guitar-drop-d', instrumentId: 'guitar', name: 'Drop D', order: 1, midiNumbers: [38, 45, 50, 55, 59, 64] },
  { id: 'guitar-open-g', instrumentId: 'guitar', name: 'Open G', order: 2, midiNumbers: [38, 43, 50, 55, 59, 62] },
  { id: 'guitar-dadgad', instrumentId: 'guitar', name: 'DADGAD', order: 3, midiNumbers: [38, 45, 50, 55, 57, 62] },
];

const UKULELE_PRESETS: PresetSeed[] = [
  { id: 'ukulele-standard-high-g', instrumentId: 'ukulele', name: 'High G', order: 0, midiNumbers: [67, 60, 64, 69] },
  { id: 'ukulele-standard-low-g', instrumentId: 'ukulele', name: 'Low G', order: 1, midiNumbers: [55, 60, 64, 69] },
];

const SITAR_PRESETS: PresetSeed[] = [
  {
    id: 'sitar-c-tonic-example',
    instrumentId: 'sitar',
    name: 'C tonic (20 strings)',
    order: 0,
    midiNumbers: [
      65, 60, 55, 48, 67, 72, 84,
      72, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 89,
    ],
  },
];

async function insertInstrument(db: SQLite.SQLiteDatabase, instrument: Instrument) {
  await db.runAsync('INSERT INTO instruments (id, name) VALUES (?, ?)', instrument.id, instrument.name);
}

async function insertPresets(db: SQLite.SQLiteDatabase, presets: PresetSeed[]) {
  for (const preset of presets) {
    await db.runAsync(
      'INSERT INTO tuning_presets (id, instrument_id, name, sort_order) VALUES (?, ?, ?, ?)',
      preset.id,
      preset.instrumentId,
      preset.name,
      preset.order
    );

    for (const [order, midiNumber] of preset.midiNumbers.entries()) {
      await db.runAsync(
        'INSERT INTO preset_sounds (id, preset_id, sort_order, midi_number) VALUES (?, ?, ?, ?)',
        `${preset.id}-sound-${order + 1}`,
        preset.id,
        order,
        midiNumber
      );
    }
  }
}

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

async function initializeDatabase() {
  const db = await SQLite.openDatabaseAsync('stroick.db');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if ((version?.user_version ?? 0) < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE instruments (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL
        );
        CREATE TABLE tuning_presets (
          id TEXT PRIMARY KEY NOT NULL,
          instrument_id TEXT NOT NULL REFERENCES instruments(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          sort_order INTEGER NOT NULL
        );
        CREATE TABLE preset_sounds (
          id TEXT PRIMARY KEY NOT NULL,
          preset_id TEXT NOT NULL REFERENCES tuning_presets(id) ON DELETE CASCADE,
          sort_order INTEGER NOT NULL,
          midi_number INTEGER NOT NULL,
          UNIQUE (preset_id, sort_order)
        );
        CREATE TABLE active_selection (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          preset_id TEXT NOT NULL REFERENCES tuning_presets(id),
          sound_id TEXT REFERENCES preset_sounds(id)
        );
      `);

      for (const instrument of INSTRUMENTS) {
        await insertInstrument(db, instrument);
      }
      await insertPresets(db, [...GUITAR_PRESETS, ...UKULELE_PRESETS, ...SITAR_PRESETS]);

      await db.runAsync(
        'INSERT INTO active_selection (id, preset_id, sound_id) VALUES (1, ?, ?)',
        GUITAR_PRESETS[0].id,
        `${GUITAR_PRESETS[0].id}-sound-1`
      );
      await db.execAsync('PRAGMA user_version = 1;');
    });
  }

  return db;
}

async function getDatabase() {
  if (!databasePromise) {
    databasePromise = initializeDatabase().catch((error: unknown) => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

export async function getTuningCatalog(): Promise<TuningCatalog> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    instrument_id: string;
    instrument_name: string;
    preset_id: string;
    preset_name: string;
    preset_order: number;
    sound_id: string | null;
    sound_order: number | null;
    midi_number: number | null;
  }>(`
    SELECT
      instruments.id AS instrument_id,
      instruments.name AS instrument_name,
      tuning_presets.id AS preset_id,
      tuning_presets.name AS preset_name,
      tuning_presets.sort_order AS preset_order,
      preset_sounds.id AS sound_id,
      preset_sounds.sort_order AS sound_order,
      preset_sounds.midi_number AS midi_number
    FROM instruments
    JOIN tuning_presets ON tuning_presets.instrument_id = instruments.id
    LEFT JOIN preset_sounds ON preset_sounds.preset_id = tuning_presets.id
    ORDER BY instruments.name, tuning_presets.sort_order, preset_sounds.sort_order
  `);

  const instruments = new Map<string, Instrument>();
  const presets = new Map<string, TuningPreset>();

  for (const row of rows) {
    if (!instruments.has(row.instrument_id)) {
      instruments.set(row.instrument_id, { id: row.instrument_id, name: row.instrument_name });
    }

    if (!presets.has(row.preset_id)) {
      presets.set(row.preset_id, {
        id: row.preset_id,
        instrumentId: row.instrument_id,
        name: row.preset_name,
        order: row.preset_order,
        sounds: [],
      });
    }

    if (row.sound_id !== null && row.sound_order !== null && row.midi_number !== null) {
      presets.get(row.preset_id)?.sounds.push({
        id: row.sound_id,
        order: row.sound_order,
        midiNumber: row.midi_number,
      });
    }
  }

  const presetList = [...presets.values()];
  const activeSelection = await db.getFirstAsync<{ preset_id: string; sound_id: string | null }>(
    'SELECT preset_id, sound_id FROM active_selection WHERE id = 1'
  );
  const activePreset = presetList.find((preset) => preset.id === activeSelection?.preset_id);
  const activeSound = activePreset?.sounds.find((sound) => sound.id === activeSelection?.sound_id);

  if (!activePreset || (activeSelection?.sound_id && !activeSound)) {
    throw new Error('The saved active preset or sound does not exist in the tuning presets.');
  }

  return {
    instruments: [...instruments.values()],
    presets: presetList,
    activePresetId: activePreset.id,
    activeSoundId: activeSound?.id ?? null,
  };
}

export async function activatePreset(presetId: string) {
  const db = await getDatabase();
  const firstSound = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM preset_sounds WHERE preset_id = ? ORDER BY sort_order LIMIT 1',
    presetId
  );

  if (!firstSound) {
    throw new Error('This preset does not contain any sounds.');
  }

  await db.runAsync(
    'UPDATE active_selection SET preset_id = ?, sound_id = ? WHERE id = 1',
    presetId,
    firstSound.id
  );
  return getTuningCatalog();
}

export async function activateSound(presetId: string, soundId: string) {
  const db = await getDatabase();
  const result = await db.runAsync(
    `UPDATE active_selection
     SET sound_id = CASE WHEN sound_id = ? THEN NULL ELSE ? END
     WHERE id = 1
       AND preset_id = ?
       AND EXISTS (
         SELECT 1 FROM preset_sounds WHERE id = ? AND preset_id = ?
       )`,
    soundId,
    soundId,
    presetId,
    soundId,
    presetId
  );

  if (result.changes !== 1) {
    throw new Error('The selected sound does not belong to this preset.');
  }

  return getTuningCatalog();
}

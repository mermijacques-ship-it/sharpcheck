import type { CheckInData, DeviceType, SessionRecord, StoreData } from '../types';

export const STORAGE_KEY = 'sharpcheck_store_v1';
export const PATCH_2026_12_12_13_ID = 'patch_2026_12_12_13_caffeine_mph';

const EMPTY_STORE: StoreData = {
  version: 1,
  sessions: [],
};

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') return 'desktop';
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const touchCapable =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && window.innerWidth <= 900;
  return coarsePointer || touchCapable ? 'mobile' : 'desktop';
}

export function applyStoreMigrations(store: StoreData): {
  store: StoreData;
  changed: boolean;
} {
  const applied = store.appliedMigrations ?? [];
  if (applied.includes(PATCH_2026_12_12_13_ID)) {
    return { store, changed: false };
  }

  let anyPatched = false;
  const sessions = store.sessions.map((s) => {
    if (s.mode !== 'official' || !s.checkIn) return s;
    if (s.checkIn.methylphenidateMg !== undefined) return s;

    if (s.dateKey === '2026-12-12') {
      anyPatched = true;
      return {
        ...s,
        checkIn: {
          ...s.checkIn,
          caffeine: 0 as const,
          methylphenidateMg: 54,
          methylphenidateHoursAgo: 3.5,
        },
      };
    }

    if (s.dateKey === '2026-12-13') {
      anyPatched = true;
      return {
        ...s,
        checkIn: {
          ...s.checkIn,
          caffeine: 0 as const,
          methylphenidateMg: 54,
          methylphenidateHoursAgo: 2.5,
        },
      };
    }

    return s;
  });

  if (!anyPatched) {
    return { store, changed: false };
  }

  return {
    store: {
      ...store,
      sessions,
      appliedMigrations: [...applied, PATCH_2026_12_12_13_ID],
    },
    changed: true,
  };
}

export function loadStore(): StoreData {
  if (typeof window === 'undefined') return EMPTY_STORE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STORE;
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.sessions)) {
      const base: StoreData = {
        version: 1,
        sessions: parsed.sessions.filter(isValidSessionRecord),
        appliedMigrations: Array.isArray(parsed.appliedMigrations)
          ? parsed.appliedMigrations.filter((m): m is string => typeof m === 'string')
          : undefined,
      };
      const migrated = applyStoreMigrations(base);
      if (migrated.changed) {
        saveStore(migrated.store);
      }
      return migrated.store;
    }
    return EMPTY_STORE;
  } catch {
    return EMPTY_STORE;
  }
}

export function saveStore(store: StoreData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Stockage plein ou bloqué en navigation privée
  }
}

export function clearStore(): StoreData {
  saveStore(EMPTY_STORE);
  return EMPTY_STORE;
}

export function getTodayOfficialSession(
  sessions: readonly SessionRecord[],
  date: Date = new Date(),
): SessionRecord | undefined {
  const key = getLocalDateKey(date);
  return sessions.find((s) => s.mode === 'official' && s.dateKey === key);
}

export function hasOfficialSessionToday(
  sessions: readonly SessionRecord[],
  date: Date = new Date(),
): boolean {
  return Boolean(getTodayOfficialSession(sessions, date));
}

export function computeStreak(
  sessions: readonly SessionRecord[],
  today: Date = new Date(),
): number {
  const officialDates = new Set(
    sessions.filter((s) => s.mode === 'official').map((s) => s.dateKey),
  );
  if (officialDates.size === 0) return 0;

  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!officialDates.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!officialDates.has(getLocalDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (officialDates.has(getLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function addSessionToStore(
  store: StoreData,
  session: SessionRecord,
): StoreData {
  if (session.mode === 'official') {
    const existingSameDay = store.sessions.some(
      (s) => s.mode === 'official' && s.dateKey === session.dateKey,
    );
    if (existingSameDay) {
      return store;
    }
  }
  const next: StoreData = {
    version: 1,
    sessions: [session, ...store.sessions].sort((a, b) => b.timestamp - a.timestamp),
    appliedMigrations: store.appliedMigrations,
  };
  saveStore(next);
  return next;
}

export function updateSessionCheckIn(
  store: StoreData,
  sessionId: string,
  checkIn: CheckInData,
): StoreData {
  const sessions = store.sessions.map((s) =>
    s.id === sessionId ? { ...s, checkIn } : s,
  );
  const next: StoreData = {
    ...store,
    sessions,
  };
  saveStore(next);
  return next;
}

function isValidSessionRecord(candidate: unknown): candidate is SessionRecord {
  if (!candidate || typeof candidate !== 'object') return false;
  const c = candidate as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.dateKey === 'string' &&
    typeof c.timestamp === 'number' &&
    (c.mode === 'official' || c.mode === 'practice') &&
    (c.device === 'desktop' || c.device === 'mobile') &&
    typeof c.globalScore === 'number' &&
    typeof c.scores === 'object' &&
    c.scores !== null &&
    typeof c.raw === 'object' &&
    c.raw !== null
  );
}

export function exportStoreJson(store: StoreData): string {
  return JSON.stringify(store, null, 2);
}

export interface ImportResult {
  store: StoreData;
  addedCount: number;
  skippedCount: number;
}

export function parseAndMergeImportJson(
  rawText: string,
  existingStore: StoreData,
): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Fichier JSON invalide : impossible de lire les données.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format SharpCheck non reconnu.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || !Array.isArray(obj.sessions)) {
    throw new Error('Version de sauvegarde incompatible ou sessions manquantes.');
  }

  const existingIds = new Set(existingStore.sessions.map((s) => s.id));
  const officialDateKeys = new Set(
    existingStore.sessions.filter((s) => s.mode === 'official').map((s) => s.dateKey),
  );

  const merged = [...existingStore.sessions];
  let addedCount = 0;
  let skippedCount = 0;

  for (const item of obj.sessions) {
    if (!isValidSessionRecord(item)) {
      skippedCount++;
      continue;
    }
    if (existingIds.has(item.id)) {
      skippedCount++;
      continue;
    }
    if (item.mode === 'official' && officialDateKeys.has(item.dateKey)) {
      skippedCount++;
      continue;
    }
    existingIds.add(item.id);
    if (item.mode === 'official') {
      officialDateKeys.add(item.dateKey);
    }
    merged.push(item);
    addedCount++;
  }

  merged.sort((a, b) => b.timestamp - a.timestamp);
  const nextStore: StoreData = {
    version: 1,
    sessions: merged,
    appliedMigrations: existingStore.appliedMigrations,
  };
  return { store: nextStore, addedCount, skippedCount };
}

export function exportSessionsCsv(sessions: readonly SessionRecord[]): string {
  const headers = [
    'date',
    'heure',
    'mode',
    'appareil',
    'score_global',
    'pvt',
    'gonogo',
    'nback',
    'stroop',
    'calcul',
    'sommeil_h',
    'cafeine',
    'methylphenidate_mg',
    'methylphenidate_h_ago',
    'ressenti_1_5',
    'pvt_median_ms',
    'pvt_lapses',
    'gonogo_commissions',
    'nback_hits',
    'nback_fa',
    'stroop_effet_ms',
    'calcul_correct',
  ];

  const rows = [...sessions]
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((s) => {
      const dt = new Date(s.timestamp);
      const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(
        dt.getMinutes(),
      ).padStart(2, '0')}`;
      return [
        s.dateKey,
        timeStr,
        s.mode,
        s.device,
        s.globalScore,
        s.scores.pvt ?? '',
        s.scores.gonogo ?? '',
        s.scores.nback ?? '',
        s.scores.stroop ?? '',
        s.scores.math ?? '',
        s.checkIn?.sleepHours ?? '',
        s.checkIn?.caffeine ?? '',
        s.checkIn?.methylphenidateMg ?? '',
        s.checkIn?.methylphenidateHoursAgo ?? '',
        s.checkIn?.subjectiveSharpness ?? '',
        s.raw.pvt ? Math.round(s.raw.pvt.medianRtMs) : '',
        s.raw.pvt ? s.raw.pvt.lapses : '',
        s.raw.gonogo ? s.raw.gonogo.noGoCommissions : '',
        s.raw.nback ? s.raw.nback.hits : '',
        s.raw.nback ? s.raw.nback.falseAlarms : '',
        s.raw.stroop ? Math.round(s.raw.stroop.stroopEffectMs) : '',
        s.raw.math ? s.raw.math.correct : '',
      ].join(',');
    });

  return [headers.join(','), ...rows].join('\n');
}

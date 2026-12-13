import { describe, expect, it } from 'vitest';
import {
  generateGoNoGoTrials,
  generateMathProblem,
  generateNBackSequence,
  generateStroopTrial,
} from './generators';
import {
  computeBaseline,
  computeCorrelations,
  computeGlobalScore,
  formatHoursFrench,
  getSharpnessVerdict,
  scoreGoNoGo,
  scoreMath,
  scoreNBack,
  scorePvt,
  scoreStroop,
} from './scoring';
import {
  PATCH_2026_12_12_13_ID,
  addSessionToStore,
  applyStoreMigrations,
  computeStreak,
  exportSessionsCsv,
  exportStoreJson,
  getLocalDateKey,
  hasOfficialSessionToday,
  parseAndMergeImportJson,
  updateSessionCheckIn,
} from './storage';
import type { SessionRecord, StoreData } from '../types';

function makeSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: `sess-${Math.random().toString(36).slice(2, 8)}`,
    dateKey: '2026-12-10',
    timestamp: new Date(2026, 11, 10, 8, 30).getTime(),
    mode: 'official',
    device: 'desktop',
    raw: {},
    scores: { pvt: 80, gonogo: 80, nback: 80, stroop: 80, math: 80 },
    globalScore: 80,
    durationTotalSec: 600,
    ...overrides,
  };
}

describe('Générateurs psychométriques', () => {
  it('generateGoNoGoTrials respecte ~80% Go, premier essai Go et max 2 No-Go consécutifs', () => {
    const trials = generateGoNoGoTrials(40);
    expect(trials).toHaveLength(40);
    expect(trials[0].isGo).toBe(true);
    const noGoCount = trials.filter((t) => !t.isGo).length;
    expect(noGoCount).toBe(8);
    let streak = 0;
    for (const t of trials) {
      streak = t.isGo ? 0 : streak + 1;
      expect(streak).toBeLessThanOrEqual(2);
      expect(t.isiMs).toBeGreaterThanOrEqual(900);
      expect(t.isiMs).toBeLessThanOrEqual(1350);
    }
  });

  it('generateNBackSequence marque correctement les cibles i === i-2', () => {
    const steps = generateNBackSequence(30);
    expect(steps).toHaveLength(30);
    expect(steps[0].isTarget).toBe(false);
    expect(steps[1].isTarget).toBe(false);
    for (let i = 2; i < steps.length; i++) {
      expect(steps[i].cell).toBeGreaterThanOrEqual(0);
      expect(steps[i].cell).toBeLessThanOrEqual(8);
      if (steps[i].isTarget) {
        expect(steps[i].cell).toBe(steps[i - 2].cell);
      } else {
        expect(steps[i].cell).not.toBe(steps[i - 2].cell);
      }
    }
  });

  it('generateStroopTrial évite la répétition immédiate de couleur et produit des cas valides', () => {
    for (let i = 0; i < 20; i++) {
      const trial = generateStroopTrial(Math.random, 'rouge');
      expect(trial.ink.id).not.toBe('rouge');
      if (trial.isCongruent) {
        expect(trial.word.id).toBe(trial.ink.id);
      } else {
        expect(trial.word.id).not.toBe(trial.ink.id);
      }
    }
  });

  it('generateMathProblem génère 4 choix distincts incluant la réponse exacte', () => {
    for (let i = 0; i < 40; i++) {
      const problem = generateMathProblem();
      expect(problem.choices).toHaveLength(4);
      expect(new Set(problem.choices).size).toBe(4);
      expect(problem.choices).toContain(problem.answer);
      expect(problem.answer).toBeGreaterThan(0);
      for (const c of problem.choices) {
        expect(c).toBeGreaterThan(0);
      }
    }
  });
});

describe('Calcul des scores (desktop vs mobile & cas limites)', () => {
  it('scorePvt compense la latence tactile mobile (+45 ms) sans pénaliser le score', () => {
    const desktopScore = scorePvt(
      {
        trialCount: 15,
        validRtsMs: Array(15).fill(245),
        medianRtMs: 245,
        meanRtMs: 245,
        slowest10PctRtMs: 270,
        lapses: 0,
        falseStarts: 0,
        durationSec: 120,
      },
      'desktop',
    );
    const mobileScore = scorePvt(
      {
        trialCount: 15,
        validRtsMs: Array(15).fill(290),
        medianRtMs: 290,
        meanRtMs: 290,
        slowest10PctRtMs: 315,
        lapses: 0,
        falseStarts: 0,
        durationSec: 120,
      },
      'mobile',
    );
    expect(desktopScore).toBeGreaterThan(85);
    expect(Math.abs(desktopScore - mobileScore)).toBeLessThanOrEqual(1);
  });

  it('scoreGoNoGo pénalise fortement les erreurs de commission (impulsivité)', () => {
    const controlled = scoreGoNoGo(
      {
        goTotal: 32,
        goHits: 32,
        goOmissions: 0,
        noGoTotal: 8,
        noGoCorrectRejects: 8,
        noGoCommissions: 0,
        goRtsMs: Array(32).fill(310),
        medianGoRtMs: 310,
        durationSec: 105,
      },
      'desktop',
    );
    const impulsive = scoreGoNoGo(
      {
        goTotal: 32,
        goHits: 32,
        goOmissions: 0,
        noGoTotal: 8,
        noGoCorrectRejects: 3,
        noGoCommissions: 5,
        goRtsMs: Array(32).fill(270),
        medianGoRtMs: 270,
        durationSec: 105,
      },
      'desktop',
    );
    expect(controlled).toBeGreaterThan(85);
    expect(impulsive).toBeLessThan(55);
  });

  it('scoreNBack empêche les stratégies passives ou compulsives', () => {
    const silent = scoreNBack({
      totalSteps: 30,
      scoredSteps: 28,
      targetsTotal: 8,
      hits: 0,
      misses: 8,
      falseAlarms: 0,
      correctRejections: 20,
      hitRtsMs: [],
      medianHitRtMs: 0,
      durationSec: 120,
    });
    const spammer = scoreNBack({
      totalSteps: 30,
      scoredSteps: 28,
      targetsTotal: 8,
      hits: 8,
      misses: 0,
      falseAlarms: 19,
      correctRejections: 1,
      hitRtsMs: Array(8).fill(700),
      medianHitRtMs: 700,
      durationSec: 120,
    });
    const sharp = scoreNBack({
      totalSteps: 30,
      scoredSteps: 28,
      targetsTotal: 8,
      hits: 7,
      misses: 1,
      falseAlarms: 1,
      correctRejections: 19,
      hitRtsMs: Array(7).fill(780),
      medianHitRtMs: 780,
      durationSec: 120,
    });
    expect(silent).toBe(0);
    expect(spammer).toBeLessThanOrEqual(15);
    expect(sharp).toBeGreaterThan(75);
  });

  it('scoreStroop et scoreMath donnent des scores cohérents', () => {
    const stroopHigh = scoreStroop(
      {
        totalTrials: 40,
        correctTrials: 39,
        congruentTotal: 12,
        congruentCorrect: 12,
        incongruentTotal: 28,
        incongruentCorrect: 27,
        medianCongruentRtMs: 560,
        medianIncongruentRtMs: 630,
        stroopEffectMs: 70,
        durationSec: 105,
      },
      'desktop',
    );
    const mathHigh = scoreMath({
      attempted: 36,
      correct: 35,
      wrong: 1,
      timeouts: 0,
      medianRtMs: 2200,
      durationSec: 120,
    });
    expect(stroopHigh).toBeGreaterThan(80);
    expect(mathHigh).toBeGreaterThan(85);
    expect(
      computeGlobalScore({
        pvt: 80,
        gonogo: 90,
        nback: 70,
        stroop: 85,
        math: 75,
      }),
    ).toBe(80);
  });
});

describe('Baseline, verdicts, verrouillage quotidien et import/export', () => {
  it('computeBaseline calibre à partir de 3 sessions et privilégie le même appareil', () => {
    const s1 = makeSession({ id: '1', dateKey: '2026-12-08', globalScore: 70, device: 'desktop' });
    const s2 = makeSession({ id: '2', dateKey: '2026-12-09', globalScore: 76, device: 'desktop' });
    expect(computeBaseline([s1, s2], 'desktop').isCalibrating).toBe(true);

    const s3 = makeSession({ id: '3', dateKey: '2026-12-10', globalScore: 82, device: 'desktop' });
    const sMobile = makeSession({ id: '4', dateKey: '2026-12-11', globalScore: 50, device: 'mobile' });

    const desktopBase = computeBaseline([s1, s2, s3, sMobile], 'desktop');
    expect(desktopBase.isCalibrating).toBe(false);
    expect(desktopBase.averageGlobal).toBe(76);
    expect(desktopBase.deviceUsed).toBe('desktop');

    const mobileBase = computeBaseline([s1, s2, s3, sMobile], 'mobile');
    expect(mobileBase.isCalibrating).toBe(false);
    expect(mobileBase.isMixedDevice).toBe(true);
  });

  it('getSharpnessVerdict détecte une baisse de lucidité et les alertes d’impulsivité', () => {
    const baseline = computeBaseline(
      [
        makeSession({ id: '1', globalScore: 82, scores: { pvt: 82, gonogo: 85, nback: 80, stroop: 82, math: 80 } }),
        makeSession({ id: '2', globalScore: 80, scores: { pvt: 80, gonogo: 85, nback: 80, stroop: 80, math: 75 } }),
        makeSession({ id: '3', globalScore: 84, scores: { pvt: 84, gonogo: 85, nback: 82, stroop: 84, math: 85 } }),
      ],
      'desktop',
    );
    const badDay = makeSession({
      id: '4',
      globalScore: 68,
      scores: { pvt: 70, gonogo: 60, nback: 68, stroop: 72, math: 70 },
      raw: {
        gonogo: {
          goTotal: 32,
          goHits: 31,
          goOmissions: 1,
          noGoTotal: 8,
          noGoCorrectRejects: 4,
          noGoCommissions: 4,
          goRtsMs: [],
          medianGoRtMs: 290,
          durationSec: 105,
        },
      },
    });
    const verdict = getSharpnessVerdict(badDay, baseline);
    expect(verdict.level).toBe('brouillard');
    expect(verdict.deltaFromBaseline).toBe(-14);
    expect(verdict.alerts.length).toBeGreaterThanOrEqual(1);
  });

  it('verrouille 1 test officiel par jour mais autorise plusieurs entraînements', () => {
    const today = new Date(2026, 11, 12, 9, 0);
    const dateKey = getLocalDateKey(today);
    let store: StoreData = { version: 1, sessions: [] };

    const official1 = makeSession({ id: 'off-1', dateKey, mode: 'official', globalScore: 80 });
    const official2 = makeSession({ id: 'off-2', dateKey, mode: 'official', globalScore: 95 });
    const practice1 = makeSession({ id: 'prac-1', dateKey, mode: 'practice', globalScore: 60 });

    store = addSessionToStore(store, official1);
    store = addSessionToStore(store, official2);
    store = addSessionToStore(store, practice1);

    expect(hasOfficialSessionToday(store.sessions, today)).toBe(true);
    expect(store.sessions.filter((s) => s.mode === 'official')).toHaveLength(1);
    expect(store.sessions.find((s) => s.mode === 'official')?.id).toBe('off-1');
    expect(store.sessions).toHaveLength(2);
  });

  it('calcule les corrélations, le streak et fusionne proprement un export JSON + CSV', () => {
    const today = new Date(2026, 11, 12, 10, 0);
    const s1 = makeSession({
      id: 'a',
      dateKey: '2026-12-10',
      timestamp: new Date(2026, 11, 10, 8, 0).getTime(),
      globalScore: 70,
      checkIn: { sleepHours: 5.5, caffeine: 0, subjectiveSharpness: 2 },
    });
    const s2 = makeSession({
      id: 'b',
      dateKey: '2026-12-11',
      timestamp: new Date(2026, 11, 11, 8, 0).getTime(),
      globalScore: 82,
      checkIn: { sleepHours: 7.5, caffeine: 1, subjectiveSharpness: 4 },
    });
    const s3 = makeSession({
      id: 'c',
      dateKey: '2026-12-12',
      timestamp: today.getTime(),
      globalScore: 88,
      checkIn: { sleepHours: 8, caffeine: 1, subjectiveSharpness: 5 },
    });

    expect(computeStreak([s1, s2, s3], today)).toBe(3);

    const corr = computeCorrelations([s1, s2, s3]);
    expect(corr.sleep[0].avgScore).toBe(70);
    expect(corr.sleep[1].avgScore).toBe(85);

    const json = exportStoreJson({ version: 1, sessions: [s1, s2] });
    const merged = parseAndMergeImportJson(json, { version: 1, sessions: [s2, s3] });
    expect(merged.addedCount).toBe(1);
    expect(merged.skippedCount).toBe(1);
    expect(merged.store.sessions).toHaveLength(3);

    const csv = exportSessionsCsv([s1, s2]);
    expect(csv.split('\n')).toHaveLength(3);
  });

  it('applique la migration 12/12 et 13/12 de manière idempotente, édite un check-in et calcule les corrélations méthylphénidate', () => {
    expect(formatHoursFrench(2.5)).toBe('2h30');
    expect(formatHoursFrench(3)).toBe('3h');

    const dec12 = makeSession({
      id: 'dec12',
      dateKey: '2026-12-12',
      globalScore: 84,
      checkIn: { sleepHours: 7.5, caffeine: 1, subjectiveSharpness: 4 },
    });
    const dec13 = makeSession({
      id: 'dec13',
      dateKey: '2026-12-13',
      globalScore: 86,
      checkIn: { sleepHours: 8, caffeine: 1, subjectiveSharpness: 4 },
    });

    const firstPass = applyStoreMigrations({ version: 1, sessions: [dec12, dec13] });
    expect(firstPass.changed).toBe(true);
    expect(firstPass.store.appliedMigrations).toContain(PATCH_2026_12_12_13_ID);

    const patched12 = firstPass.store.sessions.find((s) => s.id === 'dec12')!;
    const patched13 = firstPass.store.sessions.find((s) => s.id === 'dec13')!;
    expect(patched12.checkIn).toMatchObject({
      caffeine: 0,
      methylphenidateMg: 54,
      methylphenidateHoursAgo: 3.5,
    });
    expect(patched13.checkIn).toMatchObject({
      caffeine: 0,
      methylphenidateMg: 54,
      methylphenidateHoursAgo: 2.5,
    });

    const secondPass = applyStoreMigrations(firstPass.store);
    expect(secondPass.changed).toBe(false);

    const edited = updateSessionCheckIn(firstPass.store, 'dec12', {
      sleepHours: 7,
      caffeine: 0,
      methylphenidateMg: 36,
      methylphenidateHoursAgo: 4,
      subjectiveSharpness: 3,
    });
    expect(edited.sessions.find((s) => s.id === 'dec12')?.globalScore).toBe(84);
    expect(edited.sessions.find((s) => s.id === 'dec12')?.checkIn?.methylphenidateMg).toBe(36);

    const corr = computeCorrelations(edited.sessions);
    expect(corr.methylphenidateDose[1].avgScore).toBe(84); // 18-36 mg
    expect(corr.methylphenidateDose[2].avgScore).toBe(86); // 54 mg
    expect(corr.methylphenidateTiming[1].count).toBe(2); // <= 4h

    const csv = exportSessionsCsv(edited.sessions);
    expect(csv).toContain('methylphenidate_mg,methylphenidate_h_ago');
    expect(csv).toContain(',54,2.5,');
  });
});

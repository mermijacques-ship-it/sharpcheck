import type {
  BaselineSummary,
  CorrelationBucket,
  CorrelationReport,
  DeviceType,
  DomainScores,
  GoNoGoMetrics,
  MathMetrics,
  NBackMetrics,
  PvtMetrics,
  SessionRecord,
  SharpnessVerdict,
  StroopMetrics,
} from '../types';

export const MOBILE_LATENCY_OFFSET_MS = 45;

export const DOMAIN_WEIGHTS: Record<keyof DomainScores, number> = {
  pvt: 0.22,
  gonogo: 0.2,
  nback: 0.22,
  stroop: 0.18,
  math: 0.18,
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Interpole linéairement entre anchorHigh (score 100) et anchorLow (score 20),
 * avec décroissance douce en dessous de 20 jusqu'à 0.
 */
function mapSpeedToScore(rtMs: number, fastAnchorMs: number, slowAnchorMs: number): number {
  if (rtMs <= 0) return 0;
  if (rtMs <= fastAnchorMs) return 100;
  if (rtMs <= slowAnchorMs) {
    const ratio = (rtMs - fastAnchorMs) / (slowAnchorMs - fastAnchorMs);
    return clamp(100 - ratio * 80, 20, 100);
  }
  const extraSpan = slowAnchorMs - fastAnchorMs;
  const extraRatio = (rtMs - slowAnchorMs) / Math.max(1, extraSpan);
  return clamp(20 - extraRatio * 20, 0, 20);
}

function deviceOffset(device: DeviceType): number {
  return device === 'mobile' ? MOBILE_LATENCY_OFFSET_MS : 0;
}

export function scorePvt(metrics: PvtMetrics, device: DeviceType): number {
  if (metrics.validRtsMs.length === 0) return 0;
  const offset = deviceOffset(device);
  const effectiveRt = metrics.medianRtMs * 0.75 + metrics.slowest10PctRtMs * 0.25;
  const speedScore = mapSpeedToScore(effectiveRt, 225 + offset, 490 + offset);

  const lapsePenalty = metrics.lapses * 14;
  const falseStartPenalty = metrics.falseStarts * 10;
  const vigilanceScore = clamp(100 - lapsePenalty - falseStartPenalty, 0, 100);

  return Math.round(clamp(speedScore * 0.65 + vigilanceScore * 0.35, 0, 100));
}

export function scoreGoNoGo(metrics: GoNoGoMetrics, device: DeviceType): number {
  if (metrics.goTotal === 0) return 0;
  const offset = deviceOffset(device);

  const commissionRate =
    metrics.noGoTotal > 0 ? metrics.noGoCommissions / metrics.noGoTotal : 0;
  const inhibitionScore = clamp(100 - commissionRate * 145, 0, 100);

  const goAccuracyScore = clamp((metrics.goHits / metrics.goTotal) * 100, 0, 100);

  const speedScore =
    metrics.goHits > 0 && metrics.medianGoRtMs > 0
      ? mapSpeedToScore(metrics.medianGoRtMs, 260 + offset, 560 + offset)
      : 0;

  return Math.round(
    clamp(inhibitionScore * 0.5 + speedScore * 0.3 + goAccuracyScore * 0.2, 0, 100),
  );
}

export function scoreNBack(metrics: NBackMetrics): number {
  const nonTargets = Math.max(1, metrics.scoredSteps - metrics.targetsTotal);
  if (metrics.targetsTotal === 0 || metrics.scoredSteps === 0) return 0;

  const hitRate = metrics.hits / metrics.targetsTotal;
  const falseAlarmRate = metrics.falseAlarms / nonTargets;

  // Garde-fou : aucune réponse utile ou clics compulsifs sur presque toutes les cases
  if (metrics.hits === 0 && metrics.falseAlarms === 0) return 0;
  if (falseAlarmRate > 0.75 && hitRate - falseAlarmRate < 0.15) return 10;

  const netDiscrimination = clamp(hitRate - falseAlarmRate, -0.5, 1);
  const discScore = clamp(((netDiscrimination + 0.1) / 1.1) * 100, 0, 100);

  const speedBonus =
    metrics.hits > 0 && metrics.medianHitRtMs > 0
      ? mapSpeedToScore(metrics.medianHitRtMs, 550, 1750)
      : 0;

  const raw = discScore * 0.8 + speedBonus * 0.2;
  // Si hitRate très bas, plafonner pour éviter un faux score moyen
  const capped = hitRate < 0.2 ? Math.min(raw, 25) : raw;
  return Math.round(clamp(capped, 0, 100));
}

export function scoreStroop(metrics: StroopMetrics, device: DeviceType): number {
  if (metrics.totalTrials === 0) return 0;
  const offset = deviceOffset(device);

  const accuracy = metrics.correctTrials / metrics.totalTrials;
  const accuracyScore =
    accuracy >= 0.85
      ? 65 + ((accuracy - 0.85) / 0.15) * 35
      : clamp((accuracy / 0.85) * 65, 0, 65);

  const incRt =
    metrics.incongruentCorrect > 0 && metrics.medianIncongruentRtMs > 0
      ? metrics.medianIncongruentRtMs
      : 1600;
  const speedScore = mapSpeedToScore(incRt, 520 + offset, 1300 + offset);

  const interference = Math.max(0, metrics.stroopEffectMs);
  const resistanceScore = clamp(100 - (interference / 360) * 80, 15, 100);

  const raw = accuracyScore * 0.45 + speedScore * 0.4 + resistanceScore * 0.15;
  return Math.round(clamp(accuracy < 0.45 ? Math.min(raw, 25) : raw, 0, 100));
}

export function scoreMath(metrics: MathMetrics): number {
  if (metrics.attempted === 0 || metrics.durationSec <= 0) return 0;

  const minutes = metrics.durationSec / 60;
  const netCorrect = metrics.correct - 0.35 * metrics.wrong;
  const ratePerMin = netCorrect / minutes;

  let throughputScore = 0;
  if (ratePerMin >= 20) {
    throughputScore = 100;
  } else if (ratePerMin >= 4) {
    throughputScore = 20 + ((ratePerMin - 4) / 16) * 80;
  } else if (ratePerMin > 0) {
    throughputScore = (ratePerMin / 4) * 20;
  }

  const accuracy = metrics.correct / metrics.attempted;
  const accuracyScore = clamp(accuracy * 100, 0, 100);

  return Math.round(clamp(throughputScore * 0.7 + accuracyScore * 0.3, 0, 100));
}

export function computeGlobalScore(scores: DomainScores): number {
  let weightedSum = 0;
  let weightTotal = 0;

  (Object.keys(DOMAIN_WEIGHTS) as Array<keyof DomainScores>).forEach((key) => {
    const val = scores[key];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      weightedSum += val * DOMAIN_WEIGHTS[key];
      weightTotal += DOMAIN_WEIGHTS[key];
    }
  });

  if (weightTotal === 0) return 0;
  return Math.round(clamp(weightedSum / weightTotal, 0, 100));
}

export function computeBaseline(
  officialSessions: readonly SessionRecord[],
  currentDevice: DeviceType,
  excludeSessionId?: string,
): BaselineSummary {
  const CALIBRATION_TARGET = 3;
  const eligible = officialSessions
    .filter((s) => s.mode === 'official' && s.id !== excludeSessionId)
    .sort((a, b) => b.timestamp - a.timestamp);

  const sameDevice = eligible.filter((s) => s.device === currentDevice);
  const useSameDevice = sameDevice.length >= CALIBRATION_TARGET;
  const pool = useSameDevice ? sameDevice.slice(0, 14) : eligible.slice(0, 14);

  if (pool.length < CALIBRATION_TARGET) {
    return {
      averageGlobal: null,
      domainAverages: null,
      sampleSize: pool.length,
      isCalibrating: true,
      calibrationCount: pool.length,
      calibrationTarget: CALIBRATION_TARGET,
      deviceUsed: useSameDevice ? currentDevice : 'mixed',
      isMixedDevice: !useSameDevice && pool.some((s) => s.device !== currentDevice),
    };
  }

  const avgDomain = (key: keyof DomainScores): number => {
    const vals = pool
      .map((s) => s.scores[key])
      .filter((v): v is number => typeof v === 'number');
    return vals.length > 0 ? Math.round(mean(vals)) : 0;
  };

  return {
    averageGlobal: Math.round(mean(pool.map((s) => s.globalScore))),
    domainAverages: {
      pvt: avgDomain('pvt'),
      gonogo: avgDomain('gonogo'),
      nback: avgDomain('nback'),
      stroop: avgDomain('stroop'),
      math: avgDomain('math'),
    },
    sampleSize: pool.length,
    isCalibrating: false,
    calibrationCount: pool.length,
    calibrationTarget: CALIBRATION_TARGET,
    deviceUsed: useSameDevice ? currentDevice : 'mixed',
    isMixedDevice: !useSameDevice && pool.some((s) => s.device !== currentDevice),
  };
}

export function getSharpnessVerdict(
  session: SessionRecord,
  baseline: BaselineSummary,
): SharpnessVerdict {
  const alerts: string[] = [];
  const goNoGo = session.raw.gonogo;
  const pvt = session.raw.pvt;

  const baseGoNoGo = baseline.domainAverages?.gonogo;
  if (
    (goNoGo && goNoGo.noGoCommissions >= 3) ||
    (typeof session.scores.gonogo === 'number' &&
      typeof baseGoNoGo === 'number' &&
      session.scores.gonogo - baseGoNoGo <= -10)
  ) {
    alerts.push(
      'Impulsivité élevée détectée : risque de coups joués trop vite ou de blunders tactiques.',
    );
  }

  if (pvt && pvt.lapses >= 3) {
    alerts.push(
      `${pvt.lapses} micro-absences (> 500 ms) : ta concentration décroche par intermittence.`,
    );
  }

  if (baseline.isCalibrating || baseline.averageGlobal === null) {
    const score = session.globalScore;
    if (score >= 78) {
      return {
        level: 'rasoir',
        label: 'Très sharp (calibrage en cours)',
        deltaFromBaseline: null,
        chessAdvice:
          'Excellente vitesse et précision brute. Idéal pour des parties sérieuses ou du calcul profond.',
        alerts,
      };
    }
    if (score >= 60) {
      return {
        level: 'nominal',
        label: 'Lucidité solide (calibrage en cours)',
        deltaFromBaseline: null,
        chessAdvice:
          'Niveau de base sain. Continue 2-3 matinées pour fixer ta moyenne personnelle.',
        alerts,
      };
    }
    return {
      level: 'vigilance_reduite',
      label: 'Journée en demi-teinte (calibrage)',
      deltaFromBaseline: null,
      chessAdvice:
        'Un peu de lenteur ou d’erreurs aujourd’hui : privilégie des cadences confortables et vérifie tes coups candidats.',
      alerts,
    };
  }

  const delta = session.globalScore - baseline.averageGlobal;

  if (delta >= 5 || (session.globalScore >= 85 && delta >= 0)) {
    return {
      level: 'rasoir',
      label: 'Esprit rasoir',
      deltaFromBaseline: delta,
      chessAdvice:
        'Au-dessus de ta moyenne habituelle. Feu vert pour les parties classées exigeantes et le calcul complexe.',
      alerts,
    };
  }

  if (delta >= -4) {
    return {
      level: 'nominal',
      label: 'Lucidité nominale',
      deltaFromBaseline: delta,
      chessAdvice:
        'Dans ta zone normale. Tu peux jouer normalement tout en gardant un double-check avant les coups tactiques.',
      alerts,
    };
  }

  if (delta >= -11) {
    return {
      level: 'vigilance_reduite',
      label: 'Vigilance réduite',
      deltaFromBaseline: delta,
      chessAdvice:
        'Légère baisse par rapport à ta norme : évite le blitz impulsif et impose-toi une vérification sécurité avant de lâcher la pièce.',
      alerts,
    };
  }

  return {
    level: 'brouillard',
    label: 'Journée brouillard',
    deltaFromBaseline: delta,
    chessAdvice:
      'Baisse nette de lucidité aujourd’hui. Préfère les parties non classées, l’analyse tranquille ou le repos.',
    alerts,
  };
}

export function formatHoursFrench(hours: number): string {
  const wholeHours = Math.floor(hours);
  const mins = Math.round((hours - wholeHours) * 60);
  if (mins === 0) return `${wholeHours}h`;
  return `${wholeHours}h${String(mins).padStart(2, '0')}`;
}

export function computeCorrelations(
  officialSessions: readonly SessionRecord[],
): CorrelationReport {
  const withCheckIn = officialSessions.filter(
    (s) => s.mode === 'official' && s.checkIn !== undefined,
  );
  const withMph = withCheckIn.filter(
    (s) => typeof s.checkIn?.methylphenidateMg === 'number',
  );

  const avgBucket = (label: string, items: SessionRecord[]): CorrelationBucket => ({
    label,
    count: items.length,
    avgScore: items.length > 0 ? Math.round(mean(items.map((i) => i.globalScore))) : null,
  });

  return {
    subjective: [
      avgBucket(
        'Ressenti bas (1–2)',
        withCheckIn.filter((s) => (s.checkIn?.subjectiveSharpness ?? 3) <= 2),
      ),
      avgBucket(
        'Ressenti moyen (3)',
        withCheckIn.filter((s) => s.checkIn?.subjectiveSharpness === 3),
      ),
      avgBucket(
        'Ressenti élevé (4–5)',
        withCheckIn.filter((s) => (s.checkIn?.subjectiveSharpness ?? 3) >= 4),
      ),
    ],
    sleep: [
      avgBucket(
        '< 6h30 de sommeil',
        withCheckIn.filter((s) => (s.checkIn?.sleepHours ?? 7) < 6.5),
      ),
      avgBucket(
        '6h30 – 8h',
        withCheckIn.filter((s) => {
          const h = s.checkIn?.sleepHours ?? 7;
          return h >= 6.5 && h <= 8;
        }),
      ),
      avgBucket(
        '> 8h de sommeil',
        withCheckIn.filter((s) => (s.checkIn?.sleepHours ?? 7) > 8),
      ),
    ],
    caffeine: [
      avgBucket(
        '0 café / thé',
        withCheckIn.filter((s) => s.checkIn?.caffeine === 0),
      ),
      avgBucket(
        '1 café / thé',
        withCheckIn.filter((s) => s.checkIn?.caffeine === 1),
      ),
      avgBucket(
        '2+ cafés / thés',
        withCheckIn.filter((s) => (s.checkIn?.caffeine ?? 0) >= 2),
      ),
    ],
    methylphenidateDose: [
      avgBucket(
        '0 mg (sans)',
        withMph.filter((s) => s.checkIn?.methylphenidateMg === 0),
      ),
      avgBucket(
        '18–36 mg',
        withMph.filter((s) => {
          const mg = s.checkIn?.methylphenidateMg ?? 0;
          return mg >= 18 && mg <= 36;
        }),
      ),
      avgBucket(
        '54 mg (3×18)',
        withMph.filter((s) => s.checkIn?.methylphenidateMg === 54),
      ),
      avgBucket(
        '72+ mg',
        withMph.filter((s) => (s.checkIn?.methylphenidateMg ?? 0) >= 72),
      ),
    ],
    methylphenidateTiming: [
      avgBucket(
        '0 mg (sans)',
        withMph.filter((s) => s.checkIn?.methylphenidateMg === 0),
      ),
      avgBucket(
        'Prise ≤ 4h',
        withMph.filter((s) => {
          const mg = s.checkIn?.methylphenidateMg ?? 0;
          const h = s.checkIn?.methylphenidateHoursAgo;
          return mg > 0 && typeof h === 'number' && h <= 4;
        }),
      ),
      avgBucket(
        'Prise > 4h',
        withMph.filter((s) => {
          const mg = s.checkIn?.methylphenidateMg ?? 0;
          const h = s.checkIn?.methylphenidateHoursAgo;
          return mg > 0 && typeof h === 'number' && h > 4;
        }),
      ),
    ],
  };
}

export type DeviceType = 'desktop' | 'mobile';

export type SessionMode = 'official' | 'practice';

export type TaskId = 'pvt' | 'gonogo' | 'nback' | 'stroop' | 'math';

export type PracticeDuration = 'short' | 'full';

export interface CheckInData {
  sleepHours: number;
  caffeine: 0 | 1 | 2;
  methylphenidateMg?: number;
  methylphenidateHoursAgo?: number;
  subjectiveSharpness: 1 | 2 | 3 | 4 | 5;
  note?: string;
}

export interface PvtMetrics {
  trialCount: number;
  validRtsMs: number[];
  medianRtMs: number;
  meanRtMs: number;
  slowest10PctRtMs: number;
  lapses: number;
  falseStarts: number;
  durationSec: number;
}

export interface GoNoGoMetrics {
  goTotal: number;
  goHits: number;
  goOmissions: number;
  noGoTotal: number;
  noGoCorrectRejects: number;
  noGoCommissions: number;
  goRtsMs: number[];
  medianGoRtMs: number;
  durationSec: number;
}

export interface NBackMetrics {
  totalSteps: number;
  scoredSteps: number;
  targetsTotal: number;
  hits: number;
  misses: number;
  falseAlarms: number;
  correctRejections: number;
  hitRtsMs: number[];
  medianHitRtMs: number;
  durationSec: number;
}

export interface StroopMetrics {
  totalTrials: number;
  correctTrials: number;
  congruentTotal: number;
  congruentCorrect: number;
  incongruentTotal: number;
  incongruentCorrect: number;
  medianCongruentRtMs: number;
  medianIncongruentRtMs: number;
  stroopEffectMs: number;
  durationSec: number;
}

export interface MathMetrics {
  attempted: number;
  correct: number;
  wrong: number;
  timeouts: number;
  medianRtMs: number;
  durationSec: number;
}

export interface RawTaskMetrics {
  pvt?: PvtMetrics;
  gonogo?: GoNoGoMetrics;
  nback?: NBackMetrics;
  stroop?: StroopMetrics;
  math?: MathMetrics;
}

export interface DomainScores {
  pvt?: number;
  gonogo?: number;
  nback?: number;
  stroop?: number;
  math?: number;
}

export interface SessionRecord {
  id: string;
  dateKey: string;
  timestamp: number;
  mode: SessionMode;
  device: DeviceType;
  singleTask?: TaskId;
  practiceDuration?: PracticeDuration;
  checkIn?: CheckInData;
  raw: RawTaskMetrics;
  scores: DomainScores;
  globalScore: number;
  durationTotalSec: number;
}

export interface BaselineSummary {
  averageGlobal: number | null;
  domainAverages: Required<DomainScores> | null;
  sampleSize: number;
  isCalibrating: boolean;
  calibrationCount: number;
  calibrationTarget: number;
  deviceUsed: DeviceType | 'mixed';
  isMixedDevice: boolean;
}

export type SharpnessLevel = 'rasoir' | 'nominal' | 'vigilance_reduite' | 'brouillard';

export interface SharpnessVerdict {
  level: SharpnessLevel;
  label: string;
  deltaFromBaseline: number | null;
  chessAdvice: string;
  alerts: string[];
}

export interface CorrelationBucket {
  label: string;
  count: number;
  avgScore: number | null;
}

export interface CorrelationReport {
  subjective: CorrelationBucket[];
  sleep: CorrelationBucket[];
  caffeine: CorrelationBucket[];
  methylphenidateDose: CorrelationBucket[];
  methylphenidateTiming: CorrelationBucket[];
}

export interface StoreData {
  version: 1;
  sessions: SessionRecord[];
  appliedMigrations?: string[];
}

import { useState } from 'react';
import {
  computeGlobalScore,
  scoreGoNoGo,
  scoreMath,
  scoreNBack,
  scorePvt,
  scoreStroop,
} from '../engine/scoring';
import { getLocalDateKey } from '../engine/storage';
import type {
  CheckInData,
  DeviceType,
  DomainScores,
  PracticeDuration,
  RawTaskMetrics,
  SessionMode,
  SessionRecord,
  TaskId,
} from '../types';
import { GoNoGoTask } from './tasks/GoNoGoTask';
import { MathTask } from './tasks/MathTask';
import { NBackTask } from './tasks/NBackTask';
import { PvtTask } from './tasks/PvtTask';
import { StroopTask } from './tasks/StroopTask';

export const TASK_CATALOG: Record<
  TaskId,
  {
    title: string;
    subtitle: string;
    instruction: string;
    fullDurationSec: number;
    shortDurationSec: number;
  }
> = {
  pvt: {
    title: 'Vigilance pure (PVT)',
    subtitle: 'Temps de réaction et micro-absences',
    instruction:
      'Dès que l’écran devient vert, touche la zone ou appuie sur Espace le plus vite possible. Ne clique pas avant le signal.',
    fullDurationSec: 120,
    shortDurationSec: 45,
  },
  gonogo: {
    title: 'Go / No-Go',
    subtitle: 'Contrôle de l’impulsivité',
    instruction:
      'Rond vert : appuie vite. Carré rouge ✕ : retiens ton geste et ne clique surtout pas.',
    fullDurationSec: 105,
    shortDurationSec: 45,
  },
  nback: {
    title: 'Spatial 2-Back',
    subtitle: 'Mémoire de travail visuelle',
    instruction:
      'Une case s’allume sur la grille 3×3. Appuie sur « Même position » si la case actuelle est identique à celle d’il y a exactement 2 coups.',
    fullDurationSec: 120,
    shortDurationSec: 50,
  },
  stroop: {
    title: 'Stroop',
    subtitle: 'Contrôle exécutif & résistance à l’effet tunnel',
    instruction:
      'Ignore le mot écrit et sélectionne la couleur de l’encre avec laquelle il est affiché (boutons ou touches 1 à 4).',
    fullDurationSec: 105,
    shortDurationSec: 45,
  },
  math: {
    title: 'Calcul rapide',
    subtitle: 'Vitesse de traitement et précision mentale',
    instruction:
      'Enchaîne les calculs mentaux en choisissant la bonne réponse parmi 4 propositions (boutons ou touches 1 à 4).',
    fullDurationSec: 120,
    shortDurationSec: 45,
  },
};

const FULL_SEQUENCE: TaskId[] = ['pvt', 'gonogo', 'nback', 'stroop', 'math'];

interface TestRunnerProps {
  mode: SessionMode;
  device: DeviceType;
  checkIn?: CheckInData;
  singleTask?: TaskId;
  practiceDuration?: PracticeDuration;
  onFinishSession: (session: SessionRecord) => void;
  onAbort: () => void;
}

export function TestRunner({
  mode,
  device,
  checkIn,
  singleTask,
  practiceDuration = 'full',
  onFinishSession,
  onAbort,
}: TestRunnerProps) {
  const sequence = singleTask ? [singleTask] : FULL_SEQUENCE;
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [phase, setPhase] = useState<'brief' | 'running'>('brief');
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [confirmExit, setConfirmExit] = useState<boolean>(false);

  const [rawAcc, setRawAcc] = useState<RawTaskMetrics>({});
  const [scoresAcc, setScoresAcc] = useState<DomainScores>({});
  const [startedAt] = useState<number>(() => Date.now());

  const currentTaskId = sequence[stepIndex];
  const meta = TASK_CATALOG[currentTaskId];
  const taskDurationSec =
    mode === 'practice' && practiceDuration === 'short'
      ? meta.shortDurationSec
      : meta.fullDurationSec;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const handleTaskComplete = (taskRaw: RawTaskMetrics[keyof RawTaskMetrics], taskScore: number) => {
    const nextRaw: RawTaskMetrics = { ...rawAcc, [currentTaskId]: taskRaw };
    const nextScores: DomainScores = { ...scoresAcc, [currentTaskId]: taskScore };

    if (stepIndex + 1 < sequence.length) {
      setRawAcc(nextRaw);
      setScoresAcc(nextScores);
      setStepIndex(stepIndex + 1);
      setPhase('brief');
      return;
    }

    const now = Date.now();
    const session: SessionRecord = {
      id: `sc-${now}-${Math.random().toString(36).slice(2, 7)}`,
      dateKey: getLocalDateKey(new Date(now)),
      timestamp: now,
      mode,
      device,
      singleTask,
      practiceDuration: mode === 'practice' ? practiceDuration : undefined,
      checkIn,
      raw: nextRaw,
      scores: nextScores,
      globalScore: computeGlobalScore(nextScores),
      durationTotalSec: Math.max(1, Math.round((now - startedAt) / 1000)),
    };
    onFinishSession(session);
  };

  return (
    <div className="runner-shell">
      <header className="runner-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span className={`badge ${mode === 'official' ? 'badge-emerald' : 'badge-sky'}`}>
            {mode === 'official' ? 'Officiel' : 'Entraînement'}
          </span>
          <span className="muted-sm mono">
            Épreuve {stepIndex + 1}/{sequence.length}
          </span>
        </div>

        <div className="mono" style={{ fontWeight: 750, fontSize: '1.05rem' }}>
          {phase === 'running' ? formatTimer(remainingSec) : formatTimer(taskDurationSec)}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setConfirmExit(true)}
        >
          Quitter
        </button>
      </header>

      {confirmExit && (
        <div
          style={{
            background: 'var(--bg-elevated)',
            borderBottom: '1px solid var(--border-strong)',
            padding: '0.85rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>
            Abandonner la session en cours ? Aucun score ne sera enregistré.
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setConfirmExit(false)}>
              Continuer
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={onAbort}>
              Abandonner
            </button>
          </div>
        </div>
      )}

      <main className="runner-stage">
        {phase === 'brief' ? (
          <div className="task-card" style={{ textAlign: 'center' }}>
            <span className="badge badge-sky">
              Épreuve {stepIndex + 1} sur {sequence.length} · {formatTimer(taskDurationSec)}
            </span>
            <div>
              <h2 className="page-title" style={{ marginBottom: '0.4rem' }}>
                {meta.title}
              </h2>
              <p className="muted" style={{ margin: 0 }}>
                {meta.subtitle}
              </p>
            </div>
            <p
              style={{
                margin: 0,
                maxWidth: '52ch',
                background: 'var(--bg-base)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.9rem 1rem',
                fontSize: '0.94rem',
              }}
            >
              {meta.instruction}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minWidth: '220px' }}
              onClick={() => {
                setRemainingSec(taskDurationSec);
                setPhase('running');
              }}
            >
              Prêt · Démarrer
            </button>
          </div>
        ) : (
          <>
            {currentTaskId === 'pvt' && (
              <PvtTask
                key={`${currentTaskId}-${stepIndex}`}
                durationSec={taskDurationSec}
                onTickRemaining={setRemainingSec}
                onComplete={(m) => handleTaskComplete(m, scorePvt(m, device))}
              />
            )}
            {currentTaskId === 'gonogo' && (
              <GoNoGoTask
                key={`${currentTaskId}-${stepIndex}`}
                durationSec={taskDurationSec}
                onTickRemaining={setRemainingSec}
                onComplete={(m) => handleTaskComplete(m, scoreGoNoGo(m, device))}
              />
            )}
            {currentTaskId === 'nback' && (
              <NBackTask
                key={`${currentTaskId}-${stepIndex}`}
                durationSec={taskDurationSec}
                onTickRemaining={setRemainingSec}
                onComplete={(m) => handleTaskComplete(m, scoreNBack(m))}
              />
            )}
            {currentTaskId === 'stroop' && (
              <StroopTask
                key={`${currentTaskId}-${stepIndex}`}
                durationSec={taskDurationSec}
                onTickRemaining={setRemainingSec}
                onComplete={(m) => handleTaskComplete(m, scoreStroop(m, device))}
              />
            )}
            {currentTaskId === 'math' && (
              <MathTask
                key={`${currentTaskId}-${stepIndex}`}
                durationSec={taskDurationSec}
                onTickRemaining={setRemainingSec}
                onComplete={(m) => handleTaskComplete(m, scoreMath(m))}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

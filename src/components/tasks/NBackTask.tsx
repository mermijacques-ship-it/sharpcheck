import { useCallback, useEffect, useRef, useState } from 'react';
import { generateNBackSequence, type NBackStepSpec } from '../../engine/generators';
import { median } from '../../engine/scoring';
import type { NBackMetrics } from '../../types';

interface NBackTaskProps {
  durationSec: number;
  onComplete: (metrics: NBackMetrics) => void;
  onTickRemaining: (remainingSec: number) => void;
}

const ON_MS = 850;
const OFF_MS = 1750;

export function NBackTask({ durationSec, onComplete, onTickRemaining }: NBackTaskProps) {
  const [litCell, setLitCell] = useState<number | null>(null);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [totalSteps, setTotalSteps] = useState<number>(0);
  const [respondedThisStep, setRespondedThisStep] = useState<boolean>(false);
  const [statusHint, setStatusHint] = useState<string>('Mémorise les 2 premières positions');

  const mountedRef = useRef(true);
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onTickRemainingRef = useRef(onTickRemaining);
  onTickRemainingRef.current = onTickRemaining;
  const stepsRef = useRef<NBackStepSpec[]>([]);
  const currentIndexRef = useRef<number>(0);
  const stepShownAtRef = useRef<number>(0);
  const stepRespondedRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const startAtRef = useRef<number>(performance.now());

  const statsRef = useRef({
    targetsTotal: 0,
    hits: 0,
    misses: 0,
    falseAlarms: 0,
    correctRejections: 0,
    hitRtsMs: [] as number[],
  });

  const clearAllTimers = () => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
  };

  const finishTask = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearAllTimers();
    const total = stepsRef.current.length;
    const s = statsRef.current;
    onCompleteRef.current({
      totalSteps: total,
      scoredSteps: Math.max(0, total - 2),
      targetsTotal: s.targetsTotal,
      hits: s.hits,
      misses: s.misses,
      falseAlarms: s.falseAlarms,
      correctRejections: s.correctRejections,
      hitRtsMs: s.hitRtsMs,
      medianHitRtMs: median(s.hitRtsMs),
      durationSec,
    });
  }, [durationSec]);

  const runStep = useCallback(
    (idx: number) => {
      if (!mountedRef.current || finishedRef.current) return;
      if (idx >= stepsRef.current.length) {
        finishTask();
        return;
      }

      const step = stepsRef.current[idx];
      currentIndexRef.current = idx;
      stepRespondedRef.current = false;
      stepShownAtRef.current = performance.now();
      setStepIdx(idx);
      setRespondedThisStep(false);
      setLitCell(step.cell);

      if (idx < 2) {
        setStatusHint(`Amorçage ${idx + 1}/2 — observe simplement`);
      } else {
        setStatusHint('Identique à il y a 2 coups ?');
        if (step.isTarget) {
          statsRef.current.targetsTotal += 1;
        }
      }

      const offTimer = window.setTimeout(() => {
        if (!mountedRef.current || finishedRef.current) return;
        setLitCell(null);
      }, ON_MS);

      const nextTimer = window.setTimeout(() => {
        if (!mountedRef.current || finishedRef.current) return;
        if (idx >= 2 && !stepRespondedRef.current) {
          if (step.isTarget) {
            statsRef.current.misses += 1;
          } else {
            statsRef.current.correctRejections += 1;
          }
        }
        runStep(idx + 1);
      }, ON_MS + OFF_MS);

      timersRef.current.push(offTimer, nextTimer);
    },
    [finishTask],
  );

  const handleMatchTap = useCallback(() => {
    if (finishedRef.current) return;
    const idx = currentIndexRef.current;
    if (idx < 2 || stepRespondedRef.current) return;

    const step = stepsRef.current[idx];
    stepRespondedRef.current = true;
    setRespondedThisStep(true);
    const rt = Math.round(performance.now() - stepShownAtRef.current);

    if (step.isTarget) {
      statsRef.current.hits += 1;
      statsRef.current.hitRtsMs.push(rt);
      setStatusHint(`Exact (${rt} ms)`);
    } else {
      statsRef.current.falseAlarms += 1;
      setStatusHint('Fausse alerte (pas la même case qu’il y a 2 coups)');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    startAtRef.current = performance.now();
    const stepCount = Math.max(16, Math.round((durationSec * 1000) / (ON_MS + OFF_MS)));
    stepsRef.current = generateNBackSequence(stepCount);
    setTotalSteps(stepCount);
    onTickRemainingRef.current(durationSec);
    runStep(0);

    const interval = window.setInterval(() => {
      const elapsedSec = (performance.now() - startAtRef.current) / 1000;
      onTickRemainingRef.current(Math.max(0, Math.ceil(durationSec - elapsedSec)));
    }, 250);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleMatchTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
      clearAllTimers();
    };
  }, [durationSec, handleMatchTap, runStep]);

  return (
    <div className="task-card">
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="badge badge-sky">Spatial 2-Back · Mémoire</span>
        <span className="muted-sm mono">
          Coup {Math.min(stepIdx + 1, totalSteps)} / {totalSteps}
        </span>
      </div>

      <div className="nback-grid" aria-label="Grille 3 sur 3">
        {Array.from({ length: 9 }, (_, cell) => (
          <div key={cell} className={`nback-cell ${litCell === cell ? 'is-lit' : ''}`} />
        ))}
      </div>

      <div className="muted-sm" style={{ minHeight: '1.3rem', textAlign: 'center' }}>
        {statusHint}
      </div>

      <button
        type="button"
        className={`btn nback-action-btn ${respondedThisStep ? 'btn-secondary' : 'btn-primary'}`}
        disabled={stepIdx < 2 || respondedThisStep}
        onPointerDown={(e) => {
          e.preventDefault();
          handleMatchTap();
        }}
      >
        Même position (2 coups avant) <span className="key-cap">Espace</span>
      </button>
    </div>
  );
}

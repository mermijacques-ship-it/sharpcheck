import { useCallback, useEffect, useRef, useState } from 'react';
import { generateGoNoGoTrials, type GoNoGoTrialSpec } from '../../engine/generators';
import { median } from '../../engine/scoring';
import type { GoNoGoMetrics } from '../../types';

interface GoNoGoTaskProps {
  durationSec: number;
  onComplete: (metrics: GoNoGoMetrics) => void;
  onTickRemaining: (remainingSec: number) => void;
}

const STIMULUS_WINDOW_MS = 1050;

export function GoNoGoTask({ durationSec, onComplete, onTickRemaining }: GoNoGoTaskProps) {
  const [activeTrial, setActiveTrial] = useState<GoNoGoTrialSpec | null>(null);
  const [feedback, setFeedback] = useState<string>('');
  const [progress, setProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  const mountedRef = useRef(true);
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onTickRemainingRef = useRef(onTickRemaining);
  onTickRemainingRef.current = onTickRemaining;
  const trialsRef = useRef<GoNoGoTrialSpec[]>([]);
  const indexRef = useRef<number>(0);
  const respondedRef = useRef<boolean>(false);
  const stimShownAtRef = useRef<number>(0);
  const startAtRef = useRef<number>(performance.now());
  const timerRef = useRef<number | null>(null);
  const stimActiveRef = useRef<GoNoGoTrialSpec | null>(null);

  const statsRef = useRef({
    goTotal: 0,
    goHits: 0,
    goOmissions: 0,
    noGoTotal: 0,
    noGoCorrectRejects: 0,
    noGoCommissions: 0,
    goRtsMs: [] as number[],
  });

  const clearStepTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const finishTask = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearStepTimer();
    const s = statsRef.current;
    onCompleteRef.current({
      goTotal: s.goTotal,
      goHits: s.goHits,
      goOmissions: s.goOmissions,
      noGoTotal: s.noGoTotal,
      noGoCorrectRejects: s.noGoCorrectRejects,
      noGoCommissions: s.noGoCommissions,
      goRtsMs: s.goRtsMs,
      medianGoRtMs: median(s.goRtsMs),
      durationSec,
    });
  }, [durationSec]);

  const advanceTrial = useCallback(() => {
    if (!mountedRef.current || finishedRef.current) return;
    const elapsedSec = (performance.now() - startAtRef.current) / 1000;
    const idx = indexRef.current;

    if (idx >= trialsRef.current.length || elapsedSec >= durationSec) {
      finishTask();
      return;
    }

    const trial = trialsRef.current[idx];
    stimActiveRef.current = null;
    setActiveTrial(null);
    setFeedback('');

    timerRef.current = window.setTimeout(() => {
      if (!mountedRef.current || finishedRef.current) return;
      respondedRef.current = false;
      stimActiveRef.current = trial;
      stimShownAtRef.current = performance.now();
      setActiveTrial(trial);
      if (trial.isGo) {
        statsRef.current.goTotal += 1;
      } else {
        statsRef.current.noGoTotal += 1;
      }

      timerRef.current = window.setTimeout(() => {
        if (!mountedRef.current || finishedRef.current) return;
        if (!respondedRef.current) {
          if (trial.isGo) {
            statsRef.current.goOmissions += 1;
            setFeedback('Manqué');
          } else {
            statsRef.current.noGoCorrectRejects += 1;
          }
        }
        stimActiveRef.current = null;
        setActiveTrial(null);
        indexRef.current += 1;
        setProgress({ done: indexRef.current, total: trialsRef.current.length });
        advanceTrial();
      }, STIMULUS_WINDOW_MS);
    }, trial.isiMs);
  }, [durationSec, finishTask]);

  const handleAction = useCallback(() => {
    if (finishedRef.current) return;
    const current = stimActiveRef.current;
    if (!current || respondedRef.current) return;

    respondedRef.current = true;
    const rt = Math.round(performance.now() - stimShownAtRef.current);

    if (current.isGo) {
      statsRef.current.goHits += 1;
      statsRef.current.goRtsMs.push(rt);
      setFeedback(`${rt} ms`);
    } else {
      statsRef.current.noGoCommissions += 1;
      setFeedback('Erreur : signal STOP !');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    startAtRef.current = performance.now();
    const estimatedCount = Math.max(18, Math.round(durationSec / 2.2));
    trialsRef.current = generateGoNoGoTrials(estimatedCount);
    setProgress({ done: 0, total: estimatedCount });
    onTickRemainingRef.current(durationSec);
    advanceTrial();

    const interval = window.setInterval(() => {
      const elapsedSec = (performance.now() - startAtRef.current) / 1000;
      onTickRemainingRef.current(Math.max(0, Math.ceil(durationSec - elapsedSec)));
      if ((elapsedSec >= durationSec && !stimActiveRef.current) || elapsedSec >= durationSec + 1.2) {
        finishTask();
      }
    }, 250);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
      clearStepTimer();
    };
  }, [advanceTrial, durationSec, finishTask, handleAction]);

  return (
    <div className="task-card">
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="badge badge-sky">Go / No-Go · Impulsivité</span>
        <span className="muted-sm mono">
          {progress.done} / {progress.total}
        </span>
      </div>

      <button
        type="button"
        className="gonogo-zone"
        onPointerDown={(e) => {
          e.preventDefault();
          handleAction();
        }}
      >
        {activeTrial ? (
          activeTrial.isGo ? (
            <div className="stimulus-go" aria-label="GO — Appuyer" />
          ) : (
            <div className="stimulus-nogo" aria-label="STOP — Ne pas appuyer">
              <svg width="48" height="48" viewBox="0 0 24 24" stroke="#0B0F17" strokeWidth="3.2" strokeLinecap="round">
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </div>
          )
        ) : (
          <span style={{ fontSize: '1.8rem', color: 'var(--text-muted)' }}>+</span>
        )}

        <span className="muted-sm mono" style={{ minHeight: '1.3rem' }}>
          {feedback || (activeTrial ? (activeTrial.isGo ? 'GO !' : 'STOP') : 'Fixe la croix')}
        </span>
      </button>

      <div className="muted-sm" style={{ textAlign: 'center' }}>
        Rond vert : touche ou <span className="key-cap">Espace</span> · Carré rouge ✕ : retiens ton geste
      </div>
    </div>
  );
}

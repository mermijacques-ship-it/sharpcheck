import { useCallback, useEffect, useRef, useState } from 'react';
import { randomInt } from '../../engine/generators';
import { mean, median } from '../../engine/scoring';
import type { PvtMetrics } from '../../types';

interface PvtTaskProps {
  durationSec: number;
  onComplete: (metrics: PvtMetrics) => void;
  onTickRemaining: (remainingSec: number) => void;
}

type Phase = 'waiting' | 'stimulus' | 'feedback' | 'false_start';

export function PvtTask({ durationSec, onComplete, onTickRemaining }: PvtTaskProps) {
  const [phase, setPhase] = useState<Phase>('waiting');
  const [liveMs, setLiveMs] = useState<number>(0);
  const [lastFeedback, setLastFeedback] = useState<string>('');
  const [trialDoneCount, setTrialDoneCount] = useState<number>(0);

  const mountedRef = useRef(true);
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onTickRemainingRef = useRef(onTickRemaining);
  onTickRemainingRef.current = onTickRemaining;
  const phaseRef = useRef<Phase>('waiting');
  const stimStartRef = useRef<number>(0);
  const taskStartRef = useRef<number>(performance.now());
  const waitTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const validRtsRef = useRef<number[]>([]);
  const lapsesRef = useRef<number>(0);
  const falseStartsRef = useRef<number>(0);
  const trialCountRef = useRef<number>(0);

  const clearWaitAndRaf = () => {
    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const finishTask = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearWaitAndRaf();
    const rts = validRtsRef.current;
    const sorted = [...rts].sort((a, b) => b - a);
    const slowestCount = Math.max(1, Math.ceil(sorted.length * 0.1));
    const slowest10PctRtMs =
      sorted.length > 0 ? mean(sorted.slice(0, slowestCount)) : 0;

    onCompleteRef.current({
      trialCount: trialCountRef.current,
      validRtsMs: rts,
      medianRtMs: median(rts),
      meanRtMs: mean(rts),
      slowest10PctRtMs,
      lapses: lapsesRef.current,
      falseStarts: falseStartsRef.current,
      durationSec,
    });
  }, [durationSec]);

  const scheduleNextStimulus = useCallback(() => {
    if (!mountedRef.current || finishedRef.current) return;
    clearWaitAndRaf();
    phaseRef.current = 'waiting';
    setPhase('waiting');
    setLiveMs(0);

    const remainingMs = durationSec * 1000 - (performance.now() - taskStartRef.current);
    if (remainingMs <= 1200) {
      finishTask();
      return;
    }

    const delay = Math.min(randomInt(1900, 5800), Math.max(800, remainingMs - 900));
    waitTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current || finishedRef.current) return;
      phaseRef.current = 'stimulus';
      setPhase('stimulus');
      stimStartRef.current = performance.now();

      const updateCounter = () => {
        if (!mountedRef.current || finishedRef.current || phaseRef.current !== 'stimulus') return;
        const elapsed = performance.now() - stimStartRef.current;
        setLiveMs(Math.round(elapsed));
        if (elapsed >= 3500) {
          // Expiration automatique d'un essai manqué
          trialCountRef.current += 1;
          lapsesRef.current += 1;
          setTrialDoneCount(trialCountRef.current);
          phaseRef.current = 'feedback';
          setPhase('feedback');
          setLastFeedback('Trop tard (> 3500 ms)');
          feedbackTimerRef.current = window.setTimeout(scheduleNextStimulus, 700);
          return;
        }
        rafRef.current = window.requestAnimationFrame(updateCounter);
      };
      rafRef.current = window.requestAnimationFrame(updateCounter);
    }, delay);
  }, [durationSec, finishTask]);

  const handleTap = useCallback(() => {
    if (finishedRef.current) return;
    const current = phaseRef.current;

    if (current === 'stimulus') {
      const rt = Math.round(performance.now() - stimStartRef.current);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (rt < 100) {
        falseStartsRef.current += 1;
        phaseRef.current = 'false_start';
        setPhase('false_start');
        setLastFeedback('Anticipation (< 100 ms)');
        feedbackTimerRef.current = window.setTimeout(scheduleNextStimulus, 750);
        return;
      }
      trialCountRef.current += 1;
      validRtsRef.current.push(rt);
      if (rt > 500) {
        lapsesRef.current += 1;
      }
      setTrialDoneCount(trialCountRef.current);
      setLiveMs(rt);
      phaseRef.current = 'feedback';
      setPhase('feedback');
      setLastFeedback(rt > 500 ? `${rt} ms · Micro-absence` : `${rt} ms`);
      feedbackTimerRef.current = window.setTimeout(scheduleNextStimulus, 700);
    } else if (current === 'waiting') {
      clearWaitAndRaf();
      falseStartsRef.current += 1;
      phaseRef.current = 'false_start';
      setPhase('false_start');
      setLastFeedback('Faux départ — attends le signal vert');
      feedbackTimerRef.current = window.setTimeout(scheduleNextStimulus, 850);
    }
  }, [scheduleNextStimulus]);

  useEffect(() => {
    mountedRef.current = true;
    taskStartRef.current = performance.now();
    onTickRemainingRef.current(durationSec);
    scheduleNextStimulus();

    const interval = window.setInterval(() => {
      const elapsedSec = (performance.now() - taskStartRef.current) / 1000;
      const rem = Math.max(0, Math.ceil(durationSec - elapsedSec));
      onTickRemainingRef.current(rem);
      if (elapsedSec >= durationSec) {
        finishTask();
      }
    }, 250);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
      clearWaitAndRaf();
    };
  }, [durationSec, finishTask, handleTap, scheduleNextStimulus]);

  return (
    <div className="task-card">
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="badge badge-emerald">PVT · Vigilance</span>
        <span className="muted-sm mono">Essais : {trialDoneCount}</span>
      </div>

      <button
        type="button"
        className={`pvt-pad ${phase === 'stimulus' ? 'is-ready' : ''} ${
          phase === 'false_start' ? 'is-false' : ''
        }`}
        onPointerDown={(e) => {
          e.preventDefault();
          handleTap();
        }}
      >
        {phase === 'waiting' && (
          <>
            <span style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
              Attends le signal vert…
            </span>
            <span className="muted-sm">Touche la zone ou appuie sur Espace</span>
          </>
        )}

        {phase === 'stimulus' && (
          <>
            <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#04130D' }}>
              MAINTENANT !
            </span>
            <span className="pvt-timer-readout mono" style={{ color: '#04130D' }}>
              {liveMs} ms
            </span>
          </>
        )}

        {phase === 'feedback' && (
          <>
            <span className="pvt-timer-readout mono" style={{ color: 'var(--accent-sky)' }}>
              {lastFeedback}
            </span>
            <span className="muted-sm">Prépare-toi pour le prochain signal</span>
          </>
        )}

        {phase === 'false_start' && (
          <>
            <span style={{ fontSize: '1.25rem', fontWeight: 750, color: '#FDA4AF' }}>
              {lastFeedback}
            </span>
            <span className="muted-sm">Ne clique pas avant que la zone devienne verte</span>
          </>
        )}
      </button>
    </div>
  );
}

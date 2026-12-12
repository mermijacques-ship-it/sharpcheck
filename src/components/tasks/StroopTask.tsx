import { useCallback, useEffect, useRef, useState } from 'react';
import {
  generateStroopTrial,
  STROOP_COLORS,
  type StroopColorId,
  type StroopTrialSpec,
} from '../../engine/generators';
import { median } from '../../engine/scoring';
import type { StroopMetrics } from '../../types';

interface StroopTaskProps {
  durationSec: number;
  onComplete: (metrics: StroopMetrics) => void;
  onTickRemaining: (remainingSec: number) => void;
}

export function StroopTask({ durationSec, onComplete, onTickRemaining }: StroopTaskProps) {
  const [trial, setTrial] = useState<StroopTrialSpec>(() => generateStroopTrial());
  const [answeredCount, setAnsweredCount] = useState<number>(0);
  const [feedback, setFeedback] = useState<string>('');

  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onTickRemainingRef = useRef(onTickRemaining);
  onTickRemainingRef.current = onTickRemaining;
  const trialRef = useRef<StroopTrialSpec>(trial);
  const shownAtRef = useRef<number>(performance.now());
  const startAtRef = useRef<number>(performance.now());

  const statsRef = useRef({
    totalTrials: 0,
    correctTrials: 0,
    congruentTotal: 0,
    congruentCorrect: 0,
    incongruentTotal: 0,
    incongruentCorrect: 0,
    congruentRts: [] as number[],
    incongruentRts: [] as number[],
  });

  const finishTask = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const s = statsRef.current;
    const medCong = median(s.congruentRts);
    const medIncong = median(s.incongruentRts);
    const stroopEffectMs =
      medCong > 0 && medIncong > 0 ? Math.max(0, medIncong - medCong) : 0;

    onCompleteRef.current({
      totalTrials: s.totalTrials,
      correctTrials: s.correctTrials,
      congruentTotal: s.congruentTotal,
      congruentCorrect: s.congruentCorrect,
      incongruentTotal: s.incongruentTotal,
      incongruentCorrect: s.incongruentCorrect,
      medianCongruentRtMs: medCong,
      medianIncongruentRtMs: medIncong,
      stroopEffectMs,
      durationSec,
    });
  }, [durationSec]);

  const handleAnswer = useCallback((choiceId: StroopColorId) => {
    if (finishedRef.current) return;
    const current = trialRef.current;
    const rt = Math.round(performance.now() - shownAtRef.current);
    const isCorrect = choiceId === current.ink.id;

    const s = statsRef.current;
    s.totalTrials += 1;
    if (isCorrect) s.correctTrials += 1;

    if (current.isCongruent) {
      s.congruentTotal += 1;
      if (isCorrect) {
        s.congruentCorrect += 1;
        s.congruentRts.push(rt);
      }
    } else {
      s.incongruentTotal += 1;
      if (isCorrect) {
        s.incongruentCorrect += 1;
        s.incongruentRts.push(rt);
      }
    }

    setAnsweredCount(s.totalTrials);
    setFeedback(isCorrect ? `${rt} ms` : `Erreur (encre : ${current.ink.label})`);

    const next = generateStroopTrial(Math.random, current.ink.id);
    trialRef.current = next;
    shownAtRef.current = performance.now();
    setTrial(next);
  }, []);

  useEffect(() => {
    startAtRef.current = performance.now();
    shownAtRef.current = performance.now();
    onTickRemainingRef.current(durationSec);

    const interval = window.setInterval(() => {
      const elapsedSec = (performance.now() - startAtRef.current) / 1000;
      const rem = Math.max(0, Math.ceil(durationSec - elapsedSec));
      onTickRemainingRef.current(rem);
      if (elapsedSec >= durationSec) {
        finishTask();
      }
    }, 200);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      const numIdx = ['1', '2', '3', '4'].indexOf(e.key);
      const chosen = idx !== -1 ? idx : numIdx;
      if (chosen >= 0 && chosen < STROOP_COLORS.length) {
        e.preventDefault();
        handleAnswer(STROOP_COLORS[chosen].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [durationSec, finishTask, handleAnswer]);

  return (
    <div className="task-card">
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="badge badge-amber">Stroop · Focus</span>
        <span className="muted-sm mono">Réponses : {answeredCount}</span>
      </div>

      <div className="muted-sm">Choisis la <strong>couleur de l’encre</strong> (pas le mot écrit)</div>

      <div className="stimulus-word" style={{ color: trial.ink.hex }}>
        {trial.word.label}
      </div>

      <div className="muted-sm mono" style={{ minHeight: '1.25rem' }}>
        {feedback}
      </div>

      <div className="choice-grid-4">
        {STROOP_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="choice-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              handleAnswer(c.id);
            }}
          >
            <span
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                backgroundColor: c.hex,
                display: 'inline-block',
              }}
            />
            <span>{c.label}</span>
            <span className="key-cap">{c.keyHint}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

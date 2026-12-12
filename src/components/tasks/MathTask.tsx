import { useCallback, useEffect, useRef, useState } from 'react';
import { generateMathProblem, type MathProblemSpec } from '../../engine/generators';
import { median } from '../../engine/scoring';
import type { MathMetrics } from '../../types';

interface MathTaskProps {
  durationSec: number;
  onComplete: (metrics: MathMetrics) => void;
  onTickRemaining: (remainingSec: number) => void;
}

export function MathTask({ durationSec, onComplete, onTickRemaining }: MathTaskProps) {
  const [problem, setProblem] = useState<MathProblemSpec>(() => generateMathProblem());
  const [count, setCount] = useState<number>(0);
  const [feedback, setFeedback] = useState<string>('');

  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onTickRemainingRef = useRef(onTickRemaining);
  onTickRemainingRef.current = onTickRemaining;
  const problemRef = useRef<MathProblemSpec>(problem);
  const shownAtRef = useRef<number>(performance.now());
  const startAtRef = useRef<number>(performance.now());

  const statsRef = useRef({
    attempted: 0,
    correct: 0,
    wrong: 0,
    timeouts: 0,
    rtsMs: [] as number[],
  });

  const finishTask = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const s = statsRef.current;
    onCompleteRef.current({
      attempted: s.attempted,
      correct: s.correct,
      wrong: s.wrong,
      timeouts: s.timeouts,
      medianRtMs: median(s.rtsMs),
      durationSec,
    });
  }, [durationSec]);

  const handleChoice = useCallback((choiceValue: number) => {
    if (finishedRef.current) return;
    const current = problemRef.current;
    const rt = Math.round(performance.now() - shownAtRef.current);
    const isCorrect = choiceValue === current.answer;

    const s = statsRef.current;
    s.attempted += 1;
    if (isCorrect) {
      s.correct += 1;
      s.rtsMs.push(rt);
      setFeedback(`Juste (${rt} ms)`);
    } else {
      s.wrong += 1;
      setFeedback(`Faux (réponse : ${current.answer})`);
    }
    setCount(s.attempted);

    const next = generateMathProblem();
    problemRef.current = next;
    shownAtRef.current = performance.now();
    setProblem(next);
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
      if (chosen >= 0 && chosen < 4) {
        e.preventDefault();
        const val = problemRef.current.choices[chosen];
        if (typeof val === 'number') {
          handleChoice(val);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [durationSec, finishTask, handleChoice]);

  return (
    <div className="task-card">
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="badge badge-emerald">Calcul rapide · Fluidité</span>
        <span className="muted-sm mono">Résolus : {count}</span>
      </div>

      <div className="stimulus-word mono">{problem.prompt} = ?</div>

      <div className="muted-sm mono" style={{ minHeight: '1.25rem' }}>
        {feedback}
      </div>

      <div className="choice-grid-4">
        {problem.choices.map((val, idx) => (
          <button
            key={`${problem.prompt}-${val}-${idx}`}
            type="button"
            className="choice-btn mono"
            onPointerDown={(e) => {
              e.preventDefault();
              handleChoice(val);
            }}
          >
            <span>{val}</span>
            <span className="key-cap">{idx + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

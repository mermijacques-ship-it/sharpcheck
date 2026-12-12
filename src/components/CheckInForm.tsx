import { useState } from 'react';
import type { CheckInData } from '../types';

interface CheckInFormProps {
  onSubmit: (data: CheckInData) => void;
  onCancel: () => void;
}

const SUBJECTIVE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: '1 · Brouillard',
  2: '2 · Mou',
  3: '3 · Normal',
  4: '4 · Alerte',
  5: '5 · Rasoir',
};

export function CheckInForm({ onSubmit, onCancel }: CheckInFormProps) {
  const [sleepHours, setSleepHours] = useState<number>(7.5);
  const [caffeine, setCaffeine] = useState<0 | 1 | 2>(1);
  const [subjectiveSharpness, setSubjectiveSharpness] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [note, setNote] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      sleepHours,
      caffeine,
      subjectiveSharpness,
      note: note.trim() ? note.trim() : undefined,
    });
  };

  return (
    <div className="panel-elevated">
      <div className="panel-header" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 className="section-title">Check-in express (15 s)</h2>
          <p className="muted-sm" style={{ margin: '0.25rem 0 0' }}>
            Note ton ressenti avant de voir ton score réel pour repérer ce qui influence ta lucidité.
          </p>
        </div>
      </div>

      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field-group">
          <label className="field-label" htmlFor="sleep-range">
            <span>Sommeil cette nuit</span>
            <span className="mono badge badge-sky">{sleepHours.toFixed(1)} h</span>
          </label>
          <input
            id="sleep-range"
            className="range-input"
            type="range"
            min={3}
            max={11}
            step={0.5}
            value={sleepHours}
            onChange={(e) => setSleepHours(parseFloat(e.target.value))}
          />
          <div className="muted-sm" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>3h</span>
            <span>7h</span>
            <span>11h</span>
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Caféine prise avant le test</span>
          <div className="segmented" role="group" aria-label="Caféine">
            {(
              [
                { value: 0, label: 'Aucune' },
                { value: 1, label: '1 café / thé' },
                { value: 2, label: '2+ cafés / thés' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`seg-btn ${caffeine === opt.value ? 'is-selected' : ''}`}
                onClick={() => setCaffeine(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">À quel point te sens-tu sharp maintenant ?</span>
          <div className="segmented" role="group" aria-label="Ressenti subjectif">
            {([1, 2, 3, 4, 5] as const).map((level) => (
              <button
                key={level}
                type="button"
                className={`seg-btn ${subjectiveSharpness === level ? 'is-selected' : ''}`}
                onClick={() => setSubjectiveSharpness(level)}
              >
                {SUBJECTIVE_LABELS[level]}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="checkin-note">
            <span>Note rapide (optionnel)</span>
          </label>
          <input
            id="checkin-note"
            className="text-input"
            type="text"
            maxLength={120}
            placeholder="Ex. réveil difficile, séance sport hier, stress..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary">
            Commencer la batterie (~10 min)
          </button>
        </div>
      </form>
    </div>
  );
}

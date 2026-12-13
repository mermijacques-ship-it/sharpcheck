import { useState } from 'react';
import { formatHoursFrench } from '../engine/scoring';
import type { CheckInData } from '../types';

interface CheckInFormProps {
  initialData?: CheckInData;
  title?: string;
  subtitle?: string;
  submitLabel?: string;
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

const MPH_DOSES = [0, 18, 36, 54, 72, 90] as const;

export function CheckInForm({
  initialData,
  title = 'Check-in express (15 s)',
  subtitle = 'Note ton ressenti avant de voir ton score réel pour repérer ce qui influence ta lucidité.',
  submitLabel = 'Commencer la batterie (~10 min)',
  onSubmit,
  onCancel,
}: CheckInFormProps) {
  const [sleepHours, setSleepHours] = useState<number>(initialData?.sleepHours ?? 7.5);
  const [caffeine, setCaffeine] = useState<0 | 1 | 2>(initialData?.caffeine ?? 0);
  const [methylphenidateMg, setMethylphenidateMg] = useState<number>(
    initialData?.methylphenidateMg ?? 0,
  );
  const [methylphenidateHoursAgo, setMethylphenidateHoursAgo] = useState<number>(
    initialData?.methylphenidateHoursAgo ?? 2.5,
  );
  const [subjectiveSharpness, setSubjectiveSharpness] = useState<1 | 2 | 3 | 4 | 5>(
    initialData?.subjectiveSharpness ?? 3,
  );
  const [note, setNote] = useState<string>(initialData?.note ?? '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      sleepHours,
      caffeine,
      methylphenidateMg,
      methylphenidateHoursAgo:
        methylphenidateMg > 0 ? methylphenidateHoursAgo : undefined,
      subjectiveSharpness,
      note: note.trim() ? note.trim() : undefined,
    });
  };

  const pillCount = Math.round(methylphenidateMg / 18);

  return (
    <div className="panel-elevated">
      <div className="panel-header" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 className="section-title">{title}</h2>
          <p className="muted-sm" style={{ margin: '0.25rem 0 0' }}>
            {subtitle}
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
          <span className="field-label">
            <span>Méthylphénidate (comprimés de 18 mg)</span>
            <span className="mono badge badge-sky">
              {methylphenidateMg === 0
                ? '0 mg'
                : `${methylphenidateMg} mg · ${pillCount}×18 mg`}
            </span>
          </span>
          <div className="segmented" role="group" aria-label="Dose de méthylphénidate">
            {MPH_DOSES.map((mg) => (
              <button
                key={mg}
                type="button"
                className={`seg-btn ${methylphenidateMg === mg ? 'is-selected' : ''}`}
                onClick={() => setMethylphenidateMg(mg)}
              >
                {mg === 0 ? '0 mg' : `${mg} mg`}
              </button>
            ))}
          </div>
        </div>

        {methylphenidateMg > 0 && (
          <div className="field-group">
            <label className="field-label" htmlFor="mph-hours-range">
              <span>Pris il y a combien de temps ?</span>
              <span className="mono badge badge-emerald">
                {formatHoursFrench(methylphenidateHoursAgo)}
              </span>
            </label>
            <input
              id="mph-hours-range"
              className="range-input"
              type="range"
              min={0.5}
              max={12}
              step={0.5}
              value={methylphenidateHoursAgo}
              onChange={(e) => setMethylphenidateHoursAgo(parseFloat(e.target.value))}
            />
            <div className="muted-sm" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>0h30</span>
              <span>4h</span>
              <span>8h</span>
              <span>12h</span>
            </div>
          </div>
        )}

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
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

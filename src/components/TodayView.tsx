import { useState } from 'react';
import type {
  BaselineSummary,
  CheckInData,
  PracticeDuration,
  SessionRecord,
  TaskId,
} from '../types';
import { SessionSummary } from './SessionSummary';
import { TASK_CATALOG } from './TestRunner';

interface TodayViewProps {
  todayOfficial?: SessionRecord;
  recentAverage7d: number | null;
  streak: number;
  baseline: BaselineSummary;
  onStartOfficial: () => void;
  onStartPracticeFull: (duration: PracticeDuration) => void;
  onStartPracticeSingle: (taskId: TaskId, duration: PracticeDuration) => void;
  onUpdateCheckIn: (sessionId: string, checkIn: CheckInData) => void;
}

export function TodayView({
  todayOfficial,
  recentAverage7d,
  streak,
  baseline,
  onStartOfficial,
  onStartPracticeFull,
  onStartPracticeSingle,
  onUpdateCheckIn,
}: TodayViewProps) {
  const [practiceDuration, setPracticeDuration] = useState<PracticeDuration>('short');
  const [showOfficialDetail, setShowOfficialDetail] = useState<boolean>(false);

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">Tableau du jour</h1>
        <p className="page-subtitle">
          Une mesure quotidienne d’environ 10 minutes pour savoir si tu es dans un bon jour avant de jouer ou travailler.
        </p>
      </div>

      {todayOfficial ? (
        showOfficialDetail ? (
          <SessionSummary
            session={todayOfficial}
            baseline={baseline}
            onUpdateCheckIn={onUpdateCheckIn}
            onClose={() => setShowOfficialDetail(false)}
            closeLabel="Replier le détail"
          />
        ) : (
          <div className="panel-elevated page-stack">
            <div className="panel-header">
              <div>
                <span className="badge badge-emerald" style={{ marginBottom: '0.5rem' }}>
                  Test officiel validé aujourd’hui
                </span>
                <h2 className="page-title">
                  Score du jour : <span className="mono">{todayOfficial.globalScore}</span> / 100
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowOfficialDetail(true)}
              >
                Voir l’analyse complète
              </button>
            </div>
            <p className="muted-sm" style={{ margin: 0 }}>
              Le test officiel est verrouillé jusqu’à demain (minuit heure locale) pour garder une courbe propre sans biais de répétition.
            </p>
          </div>
        )
      ) : (
        <div className="panel-elevated page-stack">
          <div className="panel-header">
            <div>
              <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
                Test officiel quotidien (~10 min)
              </h2>
              <p className="muted" style={{ margin: '0.35rem 0 0', maxWidth: '58ch' }}>
                Check-in de 15 s puis 5 épreuves : Vigilance PVT, Go/No-Go, Spatial 2-Back, Stroop et Calcul rapide.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={onStartOfficial}>
              Lancer le test officiel
            </button>
            <span className="muted-sm">
              1 seul essai officiel par jour · résultats enregistrés localement
            </span>
          </div>
        </div>
      )}

      <div className="kpi-strip">
        <div className="kpi-cell">
          <span className="kpi-label">Série en cours</span>
          <span className="kpi-value mono">{streak} j</span>
          <span className="kpi-sub">jours officiels consécutifs</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Moyenne 7 jours</span>
          <span className="kpi-value mono">
            {recentAverage7d !== null ? `${recentAverage7d} / 100` : '—'}
          </span>
          <span className="kpi-sub">tests officiels récents</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Baseline personnelle</span>
          <span className="kpi-value mono">
            {baseline.isCalibrating || baseline.averageGlobal === null
              ? `${baseline.calibrationCount} / ${baseline.calibrationTarget}`
              : `${baseline.averageGlobal} / 100`}
          </span>
          <span className="kpi-sub">
            {baseline.isCalibrating
              ? 'sessions requises pour calibrer'
              : baseline.isMixedDevice
              ? 'moyenne mixte PC + Mobile'
              : `calibrée sur ${baseline.sampleSize} sessions (${baseline.deviceUsed === 'mobile' ? 'Mobile' : 'PC'})`}
          </span>
        </div>
      </div>

      <div className="panel page-stack">
        <div className="panel-header">
          <div>
            <h2 className="section-title">Mode entraînement libre</h2>
            <p className="muted-sm" style={{ margin: '0.25rem 0 0' }}>
              Non comptabilisé dans ta courbe officielle. Utile pour découvrir les épreuves ou t’échauffer avant une partie.
            </p>
          </div>

          <div className="segmented" style={{ minWidth: '220px' }} role="group" aria-label="Durée entraînement">
            <button
              type="button"
              className={`seg-btn ${practiceDuration === 'short' ? 'is-selected' : ''}`}
              onClick={() => setPracticeDuration('short')}
            >
              Express (~45 s)
            </button>
            <button
              type="button"
              className={`seg-btn ${practiceDuration === 'full' ? 'is-selected' : ''}`}
              onClick={() => setPracticeDuration('full')}
            >
              Complet (2 min)
            </button>
          </div>
        </div>

        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onStartPracticeFull(practiceDuration)}
          >
            Batterie complète d’entraînement ({practiceDuration === 'short' ? '~4 min' : '~10 min'})
          </button>
        </div>

        <div className="practice-grid">
          {(Object.keys(TASK_CATALOG) as TaskId[]).map((taskId) => {
            const meta = TASK_CATALOG[taskId];
            const sec =
              practiceDuration === 'short' ? meta.shortDurationSec : meta.fullDurationSec;
            return (
              <button
                key={taskId}
                type="button"
                className="module-btn"
                onClick={() => onStartPracticeSingle(taskId, practiceDuration)}
              >
                <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{meta.title}</span>
                <span className="muted-sm">{meta.subtitle}</span>
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-sky)' }}>
                  {sec} s
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

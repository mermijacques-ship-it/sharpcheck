import { useState } from 'react';
import { getSharpnessVerdict } from '../engine/scoring';
import type { BaselineSummary, DomainScores, SessionRecord } from '../types';

interface SessionSummaryProps {
  session: SessionRecord;
  baseline: BaselineSummary;
  onClose?: () => void;
  closeLabel?: string;
}

const DOMAIN_META: Array<{
  key: keyof DomainScores;
  label: string;
  color: string;
}> = [
  { key: 'pvt', label: 'Vigilance pure (PVT)', color: '#10B981' },
  { key: 'gonogo', label: 'Contrôle impulsivité (Go/No-Go)', color: '#38BDF8' },
  { key: 'nback', label: 'Mémoire de travail (2-Back)', color: '#818CF8' },
  { key: 'stroop', label: 'Focus & inhibition (Stroop)', color: '#F59E0B' },
  { key: 'math', label: 'Fluidité de calcul', color: '#34D399' },
];

export function SessionSummary({
  session,
  baseline,
  onClose,
  closeLabel = 'Fermer',
}: SessionSummaryProps) {
  const [showRaw, setShowRaw] = useState(false);
  const verdict = getSharpnessVerdict(session, baseline);

  const badgeClass =
    verdict.level === 'rasoir'
      ? 'badge-emerald'
      : verdict.level === 'nominal'
      ? 'badge-sky'
      : verdict.level === 'vigilance_reduite'
      ? 'badge-amber'
      : 'badge-coral';

  const dateObj = new Date(session.timestamp);
  const dateText = dateObj.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const timeText = dateObj.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="panel-elevated page-stack">
      <div className="panel-header">
        <div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
            <span className={`badge ${session.mode === 'official' ? 'badge-emerald' : 'badge-sky'}`}>
              {session.mode === 'official' ? 'Score officiel du jour' : 'Session d’entraînement'}
            </span>
            <span className="badge">
              {session.device === 'mobile' ? 'Mobile' : 'PC'} · {dateText} à {timeText}
            </span>
          </div>
          <h2 className="page-title">
            <span className="mono" style={{ fontSize: '2.3rem', marginRight: '0.5rem' }}>
              {session.globalScore}
            </span>
            <span className="muted" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              / 100
            </span>
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem' }}>
          <span className={`badge ${badgeClass}`}>{verdict.label}</span>
          {verdict.deltaFromBaseline !== null && (
            <span className="mono muted-sm">
              {verdict.deltaFromBaseline >= 0 ? `+${verdict.deltaFromBaseline}` : verdict.deltaFromBaseline} pts vs baseline ({baseline.averageGlobal})
            </span>
          )}
          {baseline.isCalibrating && session.mode === 'official' && (
            <span className="muted-sm">
              Calibrage baseline : {baseline.calibrationCount} / {baseline.calibrationTarget} jours
            </span>
          )}
        </div>
      </div>

      <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.55 }}>{verdict.chessAdvice}</p>

      {verdict.alerts.length > 0 && (
        <div className="alert-list">
          {verdict.alerts.map((alert, i) => (
            <div key={i} className="alert-box">
              {alert}
            </div>
          ))}
        </div>
      )}

      {session.checkIn && (
        <div
          style={{
            display: 'flex',
            gap: '0.6rem',
            flexWrap: 'wrap',
            fontSize: '0.84rem',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="badge">Sommeil : {session.checkIn.sleepHours.toFixed(1)} h</span>
          <span className="badge">
            Caféine : {session.checkIn.caffeine === 0 ? 'Aucune' : session.checkIn.caffeine === 1 ? '1 prise' : '2+ prises'}
          </span>
          <span className="badge">Ressenti : {session.checkIn.subjectiveSharpness} / 5</span>
          {session.checkIn.note && <span className="badge">Note : « {session.checkIn.note} »</span>}
        </div>
      )}

      <div className="domain-list">
        {DOMAIN_META.map((dom) => {
          const score = session.scores[dom.key];
          if (typeof score !== 'number') return null;
          const baseAvg = baseline.domainAverages?.[dom.key];
          const delta =
            typeof baseAvg === 'number' && !baseline.isCalibrating ? score - baseAvg : null;

          return (
            <div key={dom.key} className="domain-row">
              <div className="domain-row-top">
                <span>{dom.label}</span>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {score}/100
                  {delta !== null && (
                    <span
                      style={{
                        marginLeft: '0.45rem',
                        fontSize: '0.78rem',
                        color: delta >= 0 ? '#6EE7B7' : '#FDA4AF',
                      }}
                    >
                      ({delta >= 0 ? `+${delta}` : delta})
                    </span>
                  )}
                </span>
              </div>
              <div className="domain-bar-track">
                <div
                  className="domain-bar-fill"
                  style={{ width: `${score}%`, backgroundColor: dom.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={() => setShowRaw((v) => !v)}
        >
          {showRaw ? 'Masquer les métriques brutes' : 'Voir les métriques brutes (ms, erreurs)'}
        </button>

        {onClose && (
          <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
            {closeLabel}
          </button>
        )}
      </div>

      {showRaw && (
        <div
          className="mono"
          style={{
            background: 'var(--bg-base)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '0.9rem',
            fontSize: '0.82rem',
            display: 'grid',
            gap: '0.45rem',
          }}
        >
          {session.raw.pvt && (
            <div>
              PVT : médiane {Math.round(session.raw.pvt.medianRtMs)} ms · moyenne{' '}
              {Math.round(session.raw.pvt.meanRtMs)} ms · lapses (&gt;500 ms) :{' '}
              {session.raw.pvt.lapses} · faux départs : {session.raw.pvt.falseStarts}
            </div>
          )}
          {session.raw.gonogo && (
            <div>
              Go/No-Go : Go réussis {session.raw.gonogo.goHits}/{session.raw.gonogo.goTotal} (médiane{' '}
              {Math.round(session.raw.gonogo.medianGoRtMs)} ms) · erreurs d’impulsivité :{' '}
              {session.raw.gonogo.noGoCommissions}/{session.raw.gonogo.noGoTotal}
            </div>
          )}
          {session.raw.nback && (
            <div>
              Spatial 2-Back : touches justes {session.raw.nback.hits}/
              {session.raw.nback.targetsTotal} · fausses alertes :{' '}
              {session.raw.nback.falseAlarms} · médiane :{' '}
              {Math.round(session.raw.nback.medianHitRtMs)} ms
            </div>
          )}
          {session.raw.stroop && (
            <div>
              Stroop : précision {session.raw.stroop.correctTrials}/
              {session.raw.stroop.totalTrials} · incongruent{' '}
              {Math.round(session.raw.stroop.medianIncongruentRtMs)} ms · effet Stroop : +
              {Math.round(session.raw.stroop.stroopEffectMs)} ms
            </div>
          )}
          {session.raw.math && (
            <div>
              Calcul : {session.raw.math.correct} justes / {session.raw.math.attempted} tentés (
              {session.raw.math.wrong} erreurs) · médiane {Math.round(session.raw.math.medianRtMs)} ms
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { computeBaseline, computeCorrelations, formatHoursFrench } from '../engine/scoring';
import type { BaselineSummary, CheckInData, SessionRecord } from '../types';
import { SessionSummary } from './SessionSummary';

interface HistoryViewProps {
  sessions: readonly SessionRecord[];
  baseline: BaselineSummary;
  onUpdateCheckIn: (sessionId: string, checkIn: CheckInData) => void;
}

type RangeFilter = '7' | '30' | 'all';

export function HistoryView({ sessions, baseline, onUpdateCheckIn }: HistoryViewProps) {
  const [range, setRange] = useState<RangeFilter>('30');
  const [includePractice, setIncludePractice] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const officialSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.mode === 'official')
        .sort((a, b) => a.timestamp - b.timestamp),
    [sessions],
  );

  const chartSessions = useMemo(() => {
    if (range === 'all') return officialSessions;
    const days = range === '7' ? 7 : 30;
    const cutoff = Date.now() - days * 86_400_000;
    return officialSessions.filter((s) => s.timestamp >= cutoff);
  }, [officialSessions, range]);

  const listSessions = useMemo(
    () =>
      sessions
        .filter((s) => (includePractice ? true : s.mode === 'official'))
        .sort((a, b) => b.timestamp - a.timestamp),
    [sessions, includePractice],
  );

  const correlations = useMemo(
    () => computeCorrelations(officialSessions),
    [officialSessions],
  );

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedId) ?? null,
    [sessions, selectedId],
  );

  const selectedBaseline = useMemo(() => {
    if (!selectedSession) return baseline;
    return computeBaseline(officialSessions, selectedSession.device, selectedSession.id);
  }, [baseline, officialSessions, selectedSession]);

  return (
    <div className="page-stack">
      <div className="panel-header">
        <div>
          <h1 className="page-title">Évolution & corrélations</h1>
          <p className="page-subtitle">
            Courbe de lucidité officielle, comparaison à ta baseline et impact du sommeil ou du café.
          </p>
        </div>

        <div className="segmented" style={{ minWidth: '210px' }} role="group" aria-label="Période du graphique">
          {(
            [
              { id: '7', label: '7 j' },
              { id: '30', label: '30 j' },
              { id: 'all', label: 'Tout' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`seg-btn ${range === opt.id ? 'is-selected' : ''}`}
              onClick={() => setRange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel page-stack">
        <div className="panel-header">
          <h2 className="section-title">Score officiel dans le temps</h2>
          {baseline.averageGlobal !== null && (
            <span className="badge badge-sky mono">Baseline : {baseline.averageGlobal}/100</span>
          )}
        </div>

        {chartSessions.length === 0 ? (
          <p className="muted-sm" style={{ margin: 0 }}>
            Aucune session officielle sur cette période. Passe ton premier test officiel dans l’onglet Aujourd’hui pour démarrer la courbe.
          </p>
        ) : (
          <ScoreLineChart
            sessions={chartSessions}
            baselineValue={baseline.averageGlobal}
            selectedId={selectedId}
            onSelect={(id) => setSelectedId(id)}
          />
        )}
      </div>

      {selectedSession && (
        <SessionSummary
          session={selectedSession}
          baseline={selectedBaseline}
          onUpdateCheckIn={onUpdateCheckIn}
          onClose={() => setSelectedId(null)}
          closeLabel="Fermer ce bilan"
        />
      )}

      <div className="panel page-stack">
        <div>
          <h2 className="section-title">Corrélations avec ton check-in</h2>
          <p className="muted-sm" style={{ margin: '0.25rem 0 0' }}>
            {officialSessions.length < 3
              ? `Encore ${3 - officialSessions.length} session(s) officielle(s) pour faire ressortir des tendances fiables.`
              : 'Moyennes calculées sur tes sessions officielles avec check-in.'}
          </p>
        </div>

        <div className="corr-grid">
          <CorrelationCard title="Ressenti vs Score réel" buckets={correlations.subjective} />
          <CorrelationCard title="Sommeil vs Score réel" buckets={correlations.sleep} />
          <CorrelationCard title="Caféine vs Score réel" buckets={correlations.caffeine} />
          <CorrelationCard title="Méthylphénidate (dose)" buckets={correlations.methylphenidateDose} />
          <CorrelationCard title="Méthylphénidate (délai)" buckets={correlations.methylphenidateTiming} />
        </div>
      </div>

      <div className="panel page-stack">
        <div className="panel-header">
          <h2 className="section-title">Historique des sessions ({listSessions.length})</h2>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setIncludePractice((v) => !v)}
          >
            {includePractice ? 'Masquer entraînements' : 'Afficher entraînements'}
          </button>
        </div>

        {listSessions.length === 0 ? (
          <p className="muted-sm" style={{ margin: 0 }}>
            Aucune session enregistrée pour l’instant.
          </p>
        ) : (
          <div className="history-list">
            {listSessions.map((s) => (
              <button
                key={s.id}
                type="button"
                className="history-item"
                onClick={() => setSelectedId(s.id)}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                  <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700 }}>{s.dateKey}</span>
                    <span className={`badge ${s.mode === 'official' ? 'badge-emerald' : 'badge-sky'}`}>
                      {s.mode === 'official' ? 'Officiel' : s.singleTask ? `Pratique · ${s.singleTask}` : 'Pratique'}
                    </span>
                    <span className="muted-sm">{s.device === 'mobile' ? 'Mobile' : 'PC'}</span>
                  </div>
                  {s.checkIn && (
                    <span className="muted-sm">
                      Sommeil {s.checkIn.sleepHours.toFixed(1)}h · Ressenti {s.checkIn.subjectiveSharpness}/5
                      {typeof s.checkIn.methylphenidateMg === 'number' && s.checkIn.methylphenidateMg > 0
                        ? ` · ${s.checkIn.methylphenidateMg} mg${
                            typeof s.checkIn.methylphenidateHoursAgo === 'number'
                              ? ` (${formatHoursFrench(s.checkIn.methylphenidateHoursAgo)})`
                              : ''
                          }`
                        : ''}
                    </span>
                  )}
                </div>

                <span className="mono" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                  {s.globalScore}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CorrelationCard({
  title,
  buckets,
}: {
  title: string;
  buckets: Array<{ label: string; count: number; avgScore: number | null }>;
}) {
  return (
    <div className="corr-card">
      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{title}</div>
      {buckets.map((b) => (
        <div key={b.label} className="corr-row">
          <span className="muted-sm">{b.label}</span>
          <span className="mono" style={{ fontWeight: 700 }}>
            {b.avgScore !== null ? `${b.avgScore}/100` : '—'}{' '}
            <span className="muted-sm" style={{ fontWeight: 400 }}>
              ({b.count})
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

function ScoreLineChart({
  sessions,
  baselineValue,
  selectedId,
  onSelect,
}: {
  sessions: readonly SessionRecord[];
  baselineValue: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const width = 680;
  const height = 220;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yForScore = (score: number) => padT + ((100 - score) / 100) * plotH;
  const xForIndex = (idx: number) =>
    sessions.length === 1 ? padL + plotW / 2 : padL + (idx / (sessions.length - 1)) * plotW;

  const pointsAttr = sessions
    .map((s, idx) => `${xForIndex(idx).toFixed(1)},${yForScore(s.globalScore).toFixed(1)}`)
    .join(' ');

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', minWidth: '320px', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Graphique de l'évolution du score quotidien"
      >
        {[20, 40, 60, 80, 100].map((tick) => {
          const y = yForScore(tick);
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E293B" strokeWidth="1" />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fill="#64748B"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {baselineValue !== null && (
          <line
            x1={padL}
            y1={yForScore(baselineValue)}
            x2={width - padR}
            y2={yForScore(baselineValue)}
            stroke="#38BDF8"
            strokeWidth="1.5"
            strokeDasharray="5 5"
          />
        )}

        {sessions.length > 1 && (
          <polyline
            fill="none"
            stroke="#10B981"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={pointsAttr}
          />
        )}

        {sessions.map((s, idx) => {
          const cx = xForIndex(idx);
          const cy = yForScore(s.globalScore);
          const isSelected = s.id === selectedId;
          return (
            <g
              key={s.id}
              style={{ cursor: 'pointer' }}
              onClick={() => onSelect(s.id)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 7 : 5}
                fill={s.device === 'mobile' ? '#38BDF8' : '#10B981'}
                stroke="#0B0F17"
                strokeWidth="2"
              />
              <title>{`${s.dateKey} : ${s.globalScore}/100 (${s.device === 'mobile' ? 'Mobile' : 'PC'})`}</title>
              {(idx === 0 || idx === sessions.length - 1 || sessions.length <= 8) && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill="#94A3B8"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {s.dateKey.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="muted-sm" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
        <span>Point vert : PC · Point bleu : Mobile · Clique sur un point pour ouvrir son bilan</span>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { computeBaseline, mean } from './engine/scoring';
import {
  addSessionToStore,
  clearStore,
  computeStreak,
  detectDeviceType,
  getTodayOfficialSession,
  loadStore,
  saveStore,
  updateSessionCheckIn,
} from './engine/storage';
import type {
  CheckInData,
  PracticeDuration,
  SessionMode,
  SessionRecord,
  StoreData,
  TaskId,
} from './types';
import { CheckInForm } from './components/CheckInForm';
import { DataView } from './components/DataView';
import { HistoryView } from './components/HistoryView';
import { NavBar, type AppTab } from './components/NavBar';
import { SessionSummary } from './components/SessionSummary';
import { TestRunner } from './components/TestRunner';
import { TodayView } from './components/TodayView';

type FlowState =
  | { kind: 'idle' }
  | { kind: 'checkin' }
  | {
      kind: 'running';
      mode: SessionMode;
      checkIn?: CheckInData;
      singleTask?: TaskId;
      practiceDuration: PracticeDuration;
    }
  | { kind: 'result'; session: SessionRecord };

export function App() {
  const [store, setStore] = useState<StoreData>(() => loadStore());
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [flow, setFlow] = useState<FlowState>({ kind: 'idle' });
  const device = useMemo(() => detectDeviceType(), []);

  const officialSessions = useMemo(
    () => store.sessions.filter((s) => s.mode === 'official'),
    [store.sessions],
  );

  const todayOfficial = useMemo(
    () => getTodayOfficialSession(store.sessions),
    [store.sessions],
  );

  const baseline = useMemo(
    () => computeBaseline(officialSessions, device),
    [officialSessions, device],
  );

  const streak = useMemo(() => computeStreak(store.sessions), [store.sessions]);

  const recentAverage7d = useMemo(() => {
    const cutoff = Date.now() - 7 * 86_400_000;
    const recent = officialSessions.filter((s) => s.timestamp >= cutoff);
    if (recent.length === 0) return null;
    return Math.round(mean(recent.map((s) => s.globalScore)));
  }, [officialSessions]);

  const handleUpdateCheckIn = (sessionId: string, checkIn: CheckInData) => {
    const next = updateSessionCheckIn(store, sessionId, checkIn);
    setStore(next);
    if (flow.kind === 'result' && flow.session.id === sessionId) {
      setFlow({ kind: 'result', session: { ...flow.session, checkIn } });
    }
  };

  if (flow.kind === 'running') {
    return (
      <TestRunner
        mode={flow.mode}
        device={device}
        checkIn={flow.checkIn}
        singleTask={flow.singleTask}
        practiceDuration={flow.practiceDuration}
        onFinishSession={(session) => {
          const next = addSessionToStore(store, session);
          setStore(next);
          setFlow({ kind: 'result', session });
        }}
        onAbort={() => setFlow({ kind: 'idle' })}
      />
    );
  }

  return (
    <div className="app-shell">
      <NavBar
        activeTab={activeTab}
        device={device}
        onChangeTab={(tab) => {
          setFlow({ kind: 'idle' });
          setActiveTab(tab);
        }}
      />

      <main className="main-content">
        {flow.kind === 'checkin' && (
          <CheckInForm
            onCancel={() => setFlow({ kind: 'idle' })}
            onSubmit={(checkIn) =>
              setFlow({
                kind: 'running',
                mode: 'official',
                checkIn,
                practiceDuration: 'full',
              })
            }
          />
        )}

        {flow.kind === 'result' && (
          <SessionSummary
            session={flow.session}
            baseline={computeBaseline(officialSessions, flow.session.device, flow.session.id)}
            onUpdateCheckIn={handleUpdateCheckIn}
            onClose={() => {
              setFlow({ kind: 'idle' });
              setActiveTab('today');
            }}
            closeLabel="Retour au tableau du jour"
          />
        )}

        {flow.kind === 'idle' && activeTab === 'today' && (
          <TodayView
            todayOfficial={todayOfficial}
            recentAverage7d={recentAverage7d}
            streak={streak}
            baseline={baseline}
            onUpdateCheckIn={handleUpdateCheckIn}
            onStartOfficial={() => {
              if (!todayOfficial) {
                setFlow({ kind: 'checkin' });
              }
            }}
            onStartPracticeFull={(duration) =>
              setFlow({
                kind: 'running',
                mode: 'practice',
                practiceDuration: duration,
              })
            }
            onStartPracticeSingle={(taskId, duration) =>
              setFlow({
                kind: 'running',
                mode: 'practice',
                singleTask: taskId,
                practiceDuration: duration,
              })
            }
          />
        )}

        {flow.kind === 'idle' && activeTab === 'history' && (
          <HistoryView
            sessions={store.sessions}
            baseline={baseline}
            onUpdateCheckIn={handleUpdateCheckIn}
          />
        )}

        {flow.kind === 'idle' && activeTab === 'data' && (
          <DataView
            store={store}
            onReplaceStore={(next) => {
              saveStore(next);
              setStore(next);
            }}
            onResetAll={() => {
              const cleared = clearStore();
              setStore(cleared);
            }}
          />
        )}
      </main>
    </div>
  );
}

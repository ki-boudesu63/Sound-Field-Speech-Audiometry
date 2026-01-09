import React, { useState } from 'react';
import type { PatientRow, SessionRow } from '../shared/types';
import PatientsPage from './pages/PatientsPage';
import SessionsPage from './pages/SessionsPage';
import WorkspacePage from './pages/WorkspacePage';
import SummaryPage from './pages/SummaryPage';

export type FocusTarget = {
  set_no: number;
  list_no: number;
  item_index: number;
};

type View = 'patients' | 'sessions' | 'workspace' | 'summary';

export default function App(): JSX.Element {
  const [view, setView] = useState<View>('patients');
  const [patient, setPatient] = useState<PatientRow | null>(null);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);

  return (
    <div className="app">
      <header className="app-header">
        <h1>語音聴力検査</h1>
        <div className="nav-buttons">
          <button onClick={() => setView('patients')}>患者一覧</button>
          <button
            onClick={() => setView('sessions')}
            disabled={!patient}
          >
            セッション一覧
          </button>
          <button
            onClick={() => setView('workspace')}
            disabled={!session}
          >
            Session Workspace
          </button>
          <button
            onClick={() => setView('summary')}
            disabled={!session}
          >
            Summary
          </button>
        </div>
      </header>
      <main className="app-main">
        {view === 'patients' && (
          <PatientsPage
            onSelect={(selected) => {
              setPatient(selected);
              setSession(null);
              setView('sessions');
            }}
          />
        )}
        {view === 'sessions' && patient && (
          <SessionsPage
            patient={patient}
            onSelect={(selected) => {
              setSession(selected);
              setView('workspace');
            }}
          />
        )}
        {view === 'workspace' && patient && session && (
          <WorkspacePage
            patient={patient}
            session={session}
            focusTarget={focusTarget}
            onFocusConsumed={() => setFocusTarget(null)}
          />
        )}
        {view === 'summary' && patient && session && (
          <SummaryPage
            patient={patient}
            session={session}
            onRequestFix={(target) => {
              setFocusTarget(target);
              setView('workspace');
            }}
            onFinish={() => {
              setSession(null);
              setView('patients');
            }}
          />
        )}
      </main>
    </div>
  );
}

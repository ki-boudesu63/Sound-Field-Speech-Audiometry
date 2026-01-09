import React, { useEffect, useState } from 'react';
import type { PatientRow, SessionRow } from '../../shared/types';

export default function SessionsPage({
  patient,
  onSelect
}: {
  patient: PatientRow;
  onSelect: (session: SessionRow) => void;
}): JSX.Element {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [testDate, setTestDate] = useState('');
  const [note, setNote] = useState('');

  const load = async () => {
    const result = await window.api.sessions.listByPatient(patient.id);
    setSessions(result);
  };

  useEffect(() => {
    load();
  }, [patient.id]);

  const handleCreate = async () => {
    if (!testDate) return;
    const created = await window.api.sessions.create(patient.id, testDate, note.trim() || null);
    setNote('');
    setTestDate('');
    load();
    onSelect(created);
  };

  return (
    <section className="panel">
      <h2>セッション一覧</h2>
      <div className="muted">患者ID: {patient.patient_id} / {patient.name ?? '-'}</div>
      <div className="list">
        {sessions.map((session) => (
          <button
            key={session.id}
            className="list-item"
            onClick={() => onSelect(session)}
          >
            <div>{session.test_date}</div>
            <div className="muted">{session.note ?? '-'}</div>
          </button>
        ))}
      </div>
      <h3>新規セッション</h3>
      <div className="form-row">
        <input type="date" value={testDate} onChange={(event) => setTestDate(event.target.value)} />
        <input
          type="text"
          placeholder="メモ (任意)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <button onClick={handleCreate}>作成</button>
      </div>
    </section>
  );
}

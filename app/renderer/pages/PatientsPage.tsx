import React, { useEffect, useState } from 'react';
import type { PatientRow } from '../../shared/types';

export default function PatientsPage({
  onSelect
}: {
  onSelect: (patient: PatientRow) => void;
}): JSX.Element {
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [patientId, setPatientId] = useState('');
  const [name, setName] = useState('');

  const load = async (q: string) => {
    if (!window?.api?.patients) {
      console.warn('API (patients) is not yet available');
      return;
    }
    const result = await window.api.patients.search(q);
    setPatients(result);
  };

  useEffect(() => {
    load(query);
  }, [query]);

  const handleCreate = async () => {
    if (!patientId.trim()) return;
    if (!window?.api?.patients) {
      window.alert('システムがまだ準備できていません。しばらくお待ちください。');
      return;
    }
    try {
      const created = await window.api.patients.create(patientId.trim(), name.trim() || null);
      setPatientId('');
      setName('');
      load('');
      onSelect(created);
    } catch (error) {
      console.error('Failed to create patient', error);
      window.alert(`患者の作成に失敗しました: ${String(error)}`);
    }
  };

  return (
    <section className="panel">
      <h2>患者一覧</h2>
      <div className="patient-grid">
        <div className="panel-card">
          <h3>新規患者</h3>
          <div className="form-row">
            <input
              type="text"
              placeholder="患者ID"
              value={patientId}
              onChange={(event) => setPatientId(event.target.value)}
            />
            <input
              type="text"
              placeholder="氏名 (任意)"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button onClick={handleCreate}>作成</button>
          </div>
        </div>
        <div className="panel-card">
          <h3>患者一覧・検索</h3>
          <div className="form-row">
            <input
              type="text"
              placeholder="検索 (患者ID/氏名)"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="list">
            {patients.map((patient) => (
              <button
                key={patient.id}
                className="list-item"
                onClick={() => onSelect(patient)}
              >
                <div>{patient.patient_id}</div>
                <div className="muted">{patient.name ?? '-'}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

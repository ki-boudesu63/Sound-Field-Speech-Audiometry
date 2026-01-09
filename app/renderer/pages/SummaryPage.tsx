import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import type { PatientRow, PdfPayload, PdfListBlock, PdfSetBlock, SessionRow, TestWithResponses } from '../../shared/types';
import { getCorrectCount, getPercent, getTestStatus } from '../../shared/status';
import type { FocusTarget } from '../App';

export default function SummaryPage({
  patient,
  session,
  onRequestFix,
  onFinish
}: {
  patient: PatientRow;
  session: SessionRow;
  onRequestFix: (target: FocusTarget) => void;
  onFinish: () => void;
}): JSX.Element {
  const [tests, setTests] = useState<TestWithResponses[]>([]);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    window.api.summary.getBySession(session.id).then((data) => {
      setTests(data);
      setReady(true);
    });
  }, [session.id]);

  const summaryRows = useMemo(() =>
    tests.map((entry) => {
      const status = getTestStatus(entry.responses);
      const correctCount = getCorrectCount(entry.responses);
      const percent = getPercent(entry.responses);
      return { entry, status, correctCount, percent };
    }), [tests]
  );

  const chartPoints = useMemo(() => {
    return summaryRows
      .filter((row) => row.status === 'complete')
      .filter((row) => row.entry.test.db_level !== null)
      .filter((row) => row.entry.test.aided !== null)
      .map((row) => ({
        x: row.entry.test.db_level as number,
        y: row.percent,
        aided: row.entry.test.aided as 0 | 1,
        set_no: row.entry.test.set_no,
        list_no: row.entry.test.list_no
      }));
  }, [summaryRows]);

  const sortedByDb = (points: typeof chartPoints) =>
    [...points].sort((a, b) => (a.x === b.x ? a.set_no - b.set_no : a.x - b.x));

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) chartRef.current.destroy();

    const aidedPoints = sortedByDb(chartPoints.filter((point) => point.aided === 1));
    const unaidedPoints = sortedByDb(chartPoints.filter((point) => point.aided === 0));

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        datasets: [
          {
            label: '装用',
            data: aidedPoints,
            pointStyle: 'triangle',
            pointRotation: 0,
            pointRadius: 6,
            backgroundColor: '#111',
            borderColor: '#111',
            borderWidth: 3,
            showLine: true
          },
          {
            label: '非装用',
            data: unaidedPoints,
            pointStyle: 'triangle',
            pointRotation: 0,
            pointRadius: 6,
            backgroundColor: '#fff',
            borderColor: '#111',
            borderWidth: 1,
            showLine: true
          }
        ]
      },
      options: {
        scales: {
          x: {
            type: 'linear',
            min: -10,
            max: 100,
            ticks: {
              stepSize: 5
            },
            title: { display: true, text: 'dB' }
          },
          y: {
            min: 0,
            max: 100,
            ticks: {
              stepSize: 10
            },
            title: { display: true, text: '正答率 (%)' }
          }
        },
        plugins: {
          legend: {
            position: 'top'
          }
        }
      }
    });
  }, [chartPoints]);

  const findFirstIncomplete = () => {
    const incomplete = summaryRows.filter((row) => row.status === 'incomplete');
    if (incomplete.length === 0) return null;
    const first = incomplete.sort((a, b) =>
      a.entry.test.set_no === b.entry.test.set_no
        ? a.entry.test.list_no - b.entry.test.list_no
        : a.entry.test.set_no - b.entry.test.set_no
    )[0];
    const missing = first.entry.responses.find((resp) => resp.is_correct === null);
    return {
      set_no: first.entry.test.set_no,
      list_no: first.entry.test.list_no,
      item_index: missing?.item_index ?? 1
    } as FocusTarget;
  };

  const handlePdf = async () => {
    const target = findFirstIncomplete();
    if (target) {
      const proceed = window.confirm('不完全な表があります。そのままPDFに含めますか？');
      if (!proceed) {
        onRequestFix(target);
        return;
      }
    }

    if (!chartRef.current) return;

    const setMap = new Map<number, PdfSetBlock>();
    summaryRows.forEach((row) => {
      const listBlock: PdfListBlock = {
        set_no: row.entry.test.set_no,
        list_no: row.entry.test.list_no,
        db_level: row.entry.test.db_level,
        aided: row.entry.test.aided,
        status: row.status,
        correct_count: row.correctCount,
        percent: row.percent,
        responses: row.entry.responses.map((resp) => ({
          item_index: resp.item_index,
          correct_word: resp.correct_word,
          is_correct: resp.is_correct
        }))
      };
      const existing = setMap.get(row.entry.test.set_no);
      if (existing) {
        existing.lists.push(listBlock);
      } else {
        setMap.set(row.entry.test.set_no, { set_no: row.entry.test.set_no, lists: [listBlock] });
      }
    });

    const sets = Array.from(setMap.values()).map((setBlock) => ({
      ...setBlock,
      lists: [...setBlock.lists].sort((a, b) => a.list_no - b.list_no)
    }));

    const payload: PdfPayload = {
      patient,
      session,
      chartImageBase64: chartRef.current.toBase64Image(),
      sets
    };

    await window.api.pdf.generate(payload);
  };

  return (
    <section className="panel">
      <div className="summary-header">
        <div>
          <h2>Summary</h2>
          <div className="muted">患者ID: {patient.patient_id} / {session.test_date}</div>
        </div>
        <div className="actions">
          <button onClick={handlePdf} disabled={!ready}>PDF出力</button>
          <button onClick={onFinish}>検査終了</button>
        </div>
      </div>
      <div className="chart-wrap">
        <canvas ref={canvasRef} width={900} height={400}></canvas>
      </div>
      <div className="summary-list">
        {summaryRows.map((row) => (
          <div key={`${row.entry.test.set_no}-${row.entry.test.list_no}`} className="summary-item">
            <div>
              Set {row.entry.test.set_no} / 表{row.entry.test.list_no}
            </div>
            <div className="muted">
              dB: {row.entry.test.db_level ?? '-'} / {row.entry.test.aided === 1
                ? '装用'
                : row.entry.test.aided === 0
                ? '非装用'
                : '未設定'}
            </div>
            <div className={`badge ${row.status}`}>
              {row.status === 'unused' && '未使用'}
              {row.status === 'complete' && '完了'}
              {row.status === 'incomplete' && '不完全'}
            </div>
            <div>正答率 {row.percent}%</div>
          </div>
        ))}
      </div>
    </section>
  );
}

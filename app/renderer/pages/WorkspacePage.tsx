import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PatientRow, ResponseRow, SessionRow, TestWithResponses } from '../../shared/types';
import { getCorrectCount, getPercent, getTestStatus } from '../../shared/status';
import type { FocusTarget } from '../App';

const DEBOUNCE_MS = 300;

export default function WorkspacePage({
  patient,
  session,
  focusTarget,
  onFocusConsumed
}: {
  patient: PatientRow;
  session: SessionRow;
  focusTarget: FocusTarget | null;
  onFocusConsumed: () => void;
}): JSX.Element {
  const [lists, setLists] = useState<Record<string, string[]>>({});
  const [sets, setSets] = useState<number[]>([]);
  const [activeSet, setActiveSet] = useState<number | null>(null);
  const [tests, setTests] = useState<TestWithResponses[]>([]);
  const [activeCell, setActiveCell] = useState<FocusTarget | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const normalizeDbInput = (value: string): string => {
    return value
      .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 65248))
      .replace(/[‐‑‒–—―ー]/g, '-')
      .replace(/[．。]/g, '.')
      .replace(/[　\s]/g, '');
  };

  const normalizeDbStep = (value: string): string => {
    if (!value) return '';
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return '';
    const clamped = Math.min(100, Math.max(-10, parsed));
    const snapped = Math.round(clamped / 5) * 5;
    return String(snapped);
  };

  useEffect(() => {
    window.api.lists.get67s().then(setLists);
  }, []);

  useEffect(() => {
    const loadSets = async () => {
      const setNos = await window.api.tests.listSets(session.id);
      if (setNos.length === 0) {
        await window.api.tests.addSet(session.id, 1);
        setSets([1]);
        setActiveSet(1);
        return;
      }
      setSets(setNos);
      setActiveSet((prev) => prev ?? setNos[0]);
    };
    loadSets();
  }, [session.id]);

  useEffect(() => {
    if (!activeSet) return;
    window.api.tests.getBySessionSet(session.id, activeSet).then(setTests);
  }, [session.id, activeSet]);

  useEffect(() => {
    if (!activeSet) return;
    setActiveCell((prev) => prev ?? { set_no: activeSet, list_no: 1, item_index: 1 });
  }, [activeSet]);

  useEffect(() => {
    if (!focusTarget) return;
    if (activeSet !== focusTarget.set_no) {
      setActiveSet(focusTarget.set_no);
      return;
    }
    setActiveCell(focusTarget);
    const selector = `[data-test-card="${focusTarget.set_no}-${focusTarget.list_no}"]`;
    const card = document.querySelector(selector);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onFocusConsumed();
  }, [focusTarget, activeSet, onFocusConsumed]);

  useEffect(() => {
    if (!activeCell) return;
    const selector = `[data-pos="${activeCell.set_no}-${activeCell.list_no}-${activeCell.item_index}"]`;
    const element = document.querySelector(selector) as HTMLElement | null;
    element?.focus();
  }, [activeCell]);

  const scheduleSave = (key: string, action: () => void) => {
    const existing = saveTimers.current.get(key);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      action();
      saveTimers.current.delete(key);
    }, DEBOUNCE_MS);
    saveTimers.current.set(key, timer);
  };

  const handleResponseChange = (
    testId: number,
    listNo: number,
    itemIndex: number,
    correctWord: string,
    value: 0 | 1 | null
  ) => {
    setTests((prev) =>
      prev.map((entry) => {
        if (entry.test.id !== testId) return entry;
        const responses = entry.responses.map((response) =>
          response.item_index === itemIndex
            ? { ...response, is_correct: value }
            : response
        );
        return { ...entry, responses };
      })
    );
    scheduleSave(`${testId}-${itemIndex}`, () => {
      window.api.responses.upsert(testId, itemIndex, correctWord, value);
    });
    setActiveCell({ set_no: activeSet ?? 1, list_no: listNo, item_index: itemIndex });
  };

  const handleTestMetaChange = (testId: number, dbLevel: string, aided: 0 | 1 | null) => {
    const parsedDb = dbLevel === '' ? null : Number(dbLevel);
    setTests((prev) =>
      prev.map((entry) =>
        entry.test.id === testId
          ? { ...entry, test: { ...entry.test, db_level: parsedDb, aided } }
          : entry
      )
    );
    scheduleSave(`test-${testId}`, () => {
      window.api.tests.update(testId, parsedDb, aided);
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!activeCell || !activeSet) return;
    const { list_no, item_index } = activeCell;
    const move = (nextList: number, nextIndex: number) => {
      if (nextList < 1 || nextList > 8 || nextIndex < 1 || nextIndex > 20) return;
      setActiveCell({ set_no: activeSet, list_no: nextList, item_index: nextIndex });
    };
    const moveToNextListFirst = () => {
      if (list_no >= 8) return;
      const currentEntry = tests.find((test) => test.test.list_no === list_no);
      const nextEntry = tests.find((test) => test.test.list_no === list_no + 1);
      if (currentEntry && nextEntry) {
        const nextDb =
          currentEntry.test.db_level === null ? null : currentEntry.test.db_level + 5;
        const nextAided = currentEntry.test.aided;
        setTests((prev) =>
          prev.map((entry) =>
            entry.test.id === nextEntry.test.id
              ? { ...entry, test: { ...entry.test, db_level: nextDb, aided: nextAided } }
              : entry
          )
        );
        scheduleSave(`test-${nextEntry.test.id}`, () => {
          window.api.tests.update(nextEntry.test.id, nextDb, nextAided);
        });
      }
      move(list_no + 1, 1);
    };

    if (event.key === '1' || event.key === '2' || event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      const entry = tests.find((test) => test.test.list_no === list_no);
      if (!entry) return;
      const response = entry.responses.find((resp) => resp.item_index === item_index);
      if (!response) return;
      const value = event.key === '1' ? 1 : event.key === '2' ? 0 : null;
      handleResponseChange(entry.test.id, list_no, item_index, response.correct_word, value);
      if (event.key === '1' || event.key === '2') {
        move(list_no, Math.min(20, item_index + 1));
      }
      return;
    }

    switch (event.key) {
      case 'ArrowRight':
      case 'Enter':
        event.preventDefault();
        if (item_index === 20) {
          moveToNextListFirst();
        } else {
          move(list_no, Math.min(20, item_index + 1));
        }
        break;
      case 'ArrowLeft':
        event.preventDefault();
        move(list_no, Math.max(1, item_index - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(Math.max(1, list_no - 1), item_index);
        break;
      case 'ArrowDown':
        event.preventDefault();
        move(Math.min(8, list_no + 1), item_index);
        break;
      default:
        break;
    }
  };

  const handleAddSet = async () => {
    const nextSet = sets.length === 0 ? 1 : Math.max(...sets) + 1;
    await window.api.tests.addSet(session.id, nextSet);
    setSets((prev) => [...prev, nextSet]);
    setActiveSet(nextSet);
  };

  const testsByList = useMemo(() => {
    const map = new Map<number, TestWithResponses>();
    tests.forEach((entry) => map.set(entry.test.list_no, entry));
    return map;
  }, [tests]);

  return (
    <section className="workspace" ref={containerRef} tabIndex={0} onKeyDown={handleKeyDown}>
      <div className="workspace-header">
        <div>
          <strong>{patient.patient_id}</strong> / {session.test_date}
          <div className="muted">入力: 1=○ / 2=× / Backspace=未入力</div>
        </div>
        <div className="tabs">
          {sets.map((setNo) => (
            <button
              key={setNo}
              className={setNo === activeSet ? 'active' : ''}
              onClick={() => setActiveSet(setNo)}
            >
              Set {setNo}
            </button>
          ))}
          <button onClick={handleAddSet}>＋セット追加</button>
        </div>
      </div>
      <div className="lists">
        {Array.from({ length: 8 }, (_, index) => index + 1).map((listNo) => {
          const entry = testsByList.get(listNo);
          const responses = entry?.responses ?? [];
          const status = entry ? getTestStatus(responses) : 'unused';
          const correctCount = entry ? getCorrectCount(responses) : 0;
          const percent = entry ? getPercent(responses) : 0;
          const words = lists[String(listNo)] ?? [];
          return (
            <div className="list-card" key={listNo} data-test-card={`${activeSet ?? 1}-${listNo}`}>
              <div className="card-header">
                <div className="title">表{listNo}</div>
                <div className={`badge ${status}`}>
                  {status === 'unused' && '未使用'}
                  {status === 'complete' && '完了'}
                  {status === 'incomplete' && '不完全 ⚠'}
                </div>
                <div className="meta">
                  <label>
                    dB
                    <input
                      type="number"
                      value={entry?.test.db_level ?? ''}
                      inputMode="numeric"
                      min={-10}
                      max={100}
                      step={5}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) =>
                        entry &&
                        handleTestMetaChange(
                          entry.test.id,
                          normalizeDbInput(event.target.value),
                          entry.test.aided
                        )
                      }
                      onBlur={(event) =>
                        entry &&
                        handleTestMetaChange(
                          entry.test.id,
                          normalizeDbStep(normalizeDbInput(event.target.value)),
                          entry.test.aided
                        )
                      }
                    />
                  </label>
                  <label>
                    装用状態
                    <select
                      value={entry?.test.aided ?? ''}
                      onChange={(event) => {
                        if (!entry) return;
                        const value = event.target.value;
                        const aided = value === '' ? null : value === '1' ? 1 : 0;
                        handleTestMetaChange(entry.test.id, String(entry.test.db_level ?? ''), aided);
                      }}
                    >
                      <option value="">未設定</option>
                      <option value="1">装用</option>
                      <option value="0">非装用</option>
                    </select>
                  </label>
                </div>
              </div>
              <div className="card-body">
                <div className="word-grid">
                  {words.map((word, idx) => {
                    const itemIndex = idx + 1;
                    return (
                      <div className="word-cell" key={`word-${itemIndex}`}>
                        {word}
                      </div>
                    );
                  })}
                </div>
                <div className="answer-grid">
                  {words.map((_, idx) => {
                    const itemIndex = idx + 1;
                    const response = responses.find(
                      (resp) => resp.item_index === itemIndex
                    ) as ResponseRow | undefined;
                    const value = response?.is_correct ?? null;
                    return (
                      <button
                        key={`answer-${itemIndex}`}
                        type="button"
                        className={`cell ${value === 1 ? 'correct' : value === 0 ? 'incorrect' : ''}`}
                        data-pos={`${activeSet ?? 1}-${listNo}-${itemIndex}`}
                        tabIndex={0}
                        onClick={() =>
                          setActiveCell({
                            set_no: activeSet ?? 1,
                            list_no: listNo,
                            item_index: itemIndex
                          })
                        }
                      >
                        {value === 1 ? '○' : value === 0 ? '×' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="card-footer">
                正答数 {correctCount} / 20　正答率 {percent}%
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type {
  List67S,
  PatientRow,
  ResponseRow,
  SessionRow,
  TestRow,
  TestWithResponses
} from '../shared/types.js';

let db: Database.Database | null = null;
let listCache: List67S | null = null;

function getDbPath(): string {
  return path.join(app.getPath('userData'), 'hearing-test.db');
}

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(getDbPath());
    db.pragma('journal_mode = WAL');
  }
  return db;
}

function loadLists(): List67S {
  if (listCache) return listCache;
  const filePath = path.join(app.getAppPath(), 'app', 'assets', '67s_lists.json');
  const raw = fs.readFileSync(filePath, 'utf-8');
  listCache = JSON.parse(raw) as List67S;
  return listCache;
}

function tableHasColumn(table: string, column: string): boolean {
  const rows = getDb().prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((row) => row.name === column);
}

export function ensureDatabase(): void {
  const dbInstance = getDb();
  dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id TEXT UNIQUE NOT NULL,
      name TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL,
      test_date TEXT NOT NULL,
      note TEXT,
      FOREIGN KEY(patient_id) REFERENCES patients(id)
    );
    CREATE TABLE IF NOT EXISTS tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      set_no INTEGER NOT NULL DEFAULT 1,
      list_no INTEGER NOT NULL,
      db_level INTEGER,
      aided INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY(session_id) REFERENCES sessions(id)
    );
    CREATE TABLE IF NOT EXISTS responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      test_id INTEGER NOT NULL,
      item_index INTEGER NOT NULL,
      correct_word TEXT NOT NULL,
      is_correct INTEGER,
      note TEXT,
      FOREIGN KEY(test_id) REFERENCES tests(id)
    );
  `);

  if (!tableHasColumn('tests', 'set_no')) {
    dbInstance.exec('ALTER TABLE tests ADD COLUMN set_no INTEGER NOT NULL DEFAULT 1');
    dbInstance.exec('UPDATE tests SET set_no = 1 WHERE set_no IS NULL');
  }

  dbInstance.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_tests_unique ON tests(session_id, set_no, list_no)');
  dbInstance.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_responses_unique ON responses(test_id, item_index)');
}

function ensureResponsesForTest(test: TestRow): ResponseRow[] {
  const lists = loadLists();
  const words = lists[String(test.list_no)];
  const insert = getDb().prepare(`
    INSERT OR IGNORE INTO responses (test_id, item_index, correct_word, is_correct, note)
    VALUES (@test_id, @item_index, @correct_word, NULL, NULL)
  `);
  const insertMany = getDb().transaction(() => {
    words.forEach((word, index) => {
      insert.run({
        test_id: test.id,
        item_index: index + 1,
        correct_word: word
      });
    });
  });
  insertMany();
  return getResponsesByTest(test.id);
}

export function getLists(): List67S {
  return loadLists();
}

export function createPatient(patientId: string, name: string | null): PatientRow {
  const existing = getDb().prepare('SELECT * FROM patients WHERE patient_id = ?').get(patientId);
  if (existing) {
    throw new Error(`患者ID「${patientId}」は既に登録されています。`);
  }
  const stmt = getDb().prepare(
    'INSERT INTO patients (patient_id, name) VALUES (@patient_id, @name)'
  );
  const info = stmt.run({ patient_id: patientId, name });
  return getDb().prepare('SELECT * FROM patients WHERE id = ?').get(info.lastInsertRowid) as PatientRow;
}

export function searchPatients(query: string): PatientRow[] {
  const q = `%${query}%`;
  return getDb()
    .prepare('SELECT * FROM patients WHERE patient_id LIKE ? OR name LIKE ? ORDER BY created_at DESC')
    .all(q, q) as PatientRow[];
}

export function getPatient(id: number): PatientRow | null {
  return (getDb().prepare('SELECT * FROM patients WHERE id = ?').get(id) as PatientRow) || null;
}

export function createSession(patientId: number, testDate: string, note: string | null): SessionRow {
  const stmt = getDb().prepare(
    'INSERT INTO sessions (patient_id, test_date, note) VALUES (@patient_id, @test_date, @note)'
  );
  const info = stmt.run({ patient_id: patientId, test_date: testDate, note });
  return getDb().prepare('SELECT * FROM sessions WHERE id = ?').get(info.lastInsertRowid) as SessionRow;
}

export function getSessionsByPatient(patientId: number): SessionRow[] {
  return getDb()
    .prepare('SELECT * FROM sessions WHERE patient_id = ? ORDER BY test_date DESC')
    .all(patientId) as SessionRow[];
}

export function getSession(sessionId: number): SessionRow | null {
  return (getDb().prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId) as SessionRow) || null;
}

export function listSets(sessionId: number): number[] {
  const rows = getDb()
    .prepare('SELECT DISTINCT set_no FROM tests WHERE session_id = ? ORDER BY set_no')
    .all(sessionId) as Array<{ set_no: number }>;
  return rows.map((row) => row.set_no);
}

export function addSet(sessionId: number, setNo: number): void {
  const lists = loadLists();
  const insertTest = getDb().prepare(
    'INSERT OR IGNORE INTO tests (session_id, set_no, list_no) VALUES (@session_id, @set_no, @list_no)'
  );
  const insertMany = getDb().transaction(() => {
    for (let listNo = 1; listNo <= 8; listNo += 1) {
      insertTest.run({ session_id: sessionId, set_no: setNo, list_no: listNo });
    }
  });
  insertMany();

  const tests = getDb()
    .prepare('SELECT * FROM tests WHERE session_id = ? AND set_no = ? ORDER BY list_no')
    .all(sessionId, setNo) as TestRow[];

  tests.forEach((test) => {
    const words = lists[String(test.list_no)];
    const insertResponse = getDb().prepare(`
      INSERT OR IGNORE INTO responses (test_id, item_index, correct_word, is_correct, note)
      VALUES (@test_id, @item_index, @correct_word, NULL, NULL)
    `);
    const tx = getDb().transaction(() => {
      words.forEach((word, index) => {
        insertResponse.run({ test_id: test.id, item_index: index + 1, correct_word: word });
      });
    });
    tx();
  });
}

export function getTestsBySessionSet(sessionId: number, setNo: number): TestWithResponses[] {
  const tests = getDb()
    .prepare('SELECT * FROM tests WHERE session_id = ? AND set_no = ? ORDER BY list_no')
    .all(sessionId, setNo) as TestRow[];

  return tests.map((test) => ({
    test,
    responses: ensureResponsesForTest(test)
  }));
}

export function getSessionSummary(sessionId: number): TestWithResponses[] {
  const tests = getDb()
    .prepare('SELECT * FROM tests WHERE session_id = ? ORDER BY set_no, list_no')
    .all(sessionId) as TestRow[];

  return tests.map((test) => ({
    test,
    responses: ensureResponsesForTest(test)
  }));
}

export function updateTest(testId: number, dbLevel: number | null, aided: 0 | 1 | null): void {
  getDb()
    .prepare('UPDATE tests SET db_level = @db_level, aided = @aided WHERE id = @id')
    .run({ id: testId, db_level: dbLevel, aided });
}

export function getResponsesByTest(testId: number): ResponseRow[] {
  return getDb()
    .prepare('SELECT * FROM responses WHERE test_id = ? ORDER BY item_index')
    .all(testId) as ResponseRow[];
}

export function upsertResponse(
  testId: number,
  itemIndex: number,
  correctWord: string,
  isCorrect: 0 | 1 | null
): void {
  getDb()
    .prepare(`
      INSERT INTO responses (test_id, item_index, correct_word, is_correct, note)
      VALUES (@test_id, @item_index, @correct_word, @is_correct, NULL)
      ON CONFLICT(test_id, item_index)
      DO UPDATE SET correct_word = excluded.correct_word, is_correct = excluded.is_correct
    `)
    .run({
      test_id: testId,
      item_index: itemIndex,
      correct_word: correctWord,
      is_correct: isCorrect
    });
}

export type PatientRow = {
  id: number;
  patient_id: string;
  name: string | null;
  created_at: string;
};

export type SessionRow = {
  id: number;
  patient_id: number;
  test_date: string;
  note: string | null;
};

export type TestRow = {
  id: number;
  session_id: number;
  set_no: number;
  list_no: number;
  db_level: number | null;
  aided: 0 | 1 | null;
  created_at: string;
};

export type ResponseRow = {
  id: number;
  test_id: number;
  item_index: number;
  correct_word: string;
  is_correct: 0 | 1 | null;
  note: string | null;
};

export type TestWithResponses = {
  test: TestRow;
  responses: ResponseRow[];
};

export type TestStatus = 'unused' | 'complete' | 'incomplete';

export type List67S = Record<string, string[]>;

export type PdfListBlock = {
  set_no: number;
  list_no: number;
  db_level: number | null;
  aided: 0 | 1 | null;
  status: TestStatus;
  correct_count: number;
  percent: number;
  responses: Array<{ item_index: number; correct_word: string; is_correct: 0 | 1 | null }>;
};

export type PdfSetBlock = {
  set_no: number;
  lists: PdfListBlock[];
};

export type PdfPayload = {
  patient: PatientRow;
  session: SessionRow;
  chartImageBase64: string;
  sets: PdfSetBlock[];
};

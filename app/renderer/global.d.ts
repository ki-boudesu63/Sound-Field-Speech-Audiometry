import type { List67S, PatientRow, ResponseRow, SessionRow, TestWithResponses, PdfPayload } from '../shared/types';

declare global {
  interface Window {
    api: {
      lists: {
        get67s: () => Promise<List67S>;
      };
      patients: {
        create: (patientId: string, name: string | null) => Promise<PatientRow>;
        search: (query: string) => Promise<PatientRow[]>;
        get: (id: number) => Promise<PatientRow | null>;
      };
      sessions: {
        create: (patientId: number, testDate: string, note: string | null) => Promise<SessionRow>;
        listByPatient: (patientId: number) => Promise<SessionRow[]>;
        get: (sessionId: number) => Promise<SessionRow | null>;
      };
      tests: {
        listSets: (sessionId: number) => Promise<number[]>;
        addSet: (sessionId: number, setNo: number) => Promise<void>;
        getBySessionSet: (sessionId: number, setNo: number) => Promise<TestWithResponses[]>;
        update: (testId: number, dbLevel: number | null, aided: 0 | 1 | null) => Promise<void>;
      };
      responses: {
        getByTest: (testId: number) => Promise<ResponseRow[]>;
        upsert: (testId: number, itemIndex: number, correctWord: string, isCorrect: 0 | 1 | null) => Promise<void>;
      };
      summary: {
        getBySession: (sessionId: number) => Promise<TestWithResponses[]>;
      };
      pdf: {
        generate: (payload: PdfPayload) => Promise<string | null>;
      };
    };
  }
}

export {};

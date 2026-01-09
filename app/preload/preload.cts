import { contextBridge, ipcRenderer } from 'electron';
import type { List67S, PatientRow, SessionRow, TestWithResponses, PdfPayload, ResponseRow } from '../shared/types.js';

type Api = {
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

const api: Api = {
  lists: {
    get67s: () => ipcRenderer.invoke('lists:get67s')
  },
  patients: {
    create: (patientId, name) => ipcRenderer.invoke('patients:create', patientId, name),
    search: (query) => ipcRenderer.invoke('patients:search', query),
    get: (id) => ipcRenderer.invoke('patients:get', id)
  },
  sessions: {
    create: (patientId, testDate, note) => ipcRenderer.invoke('sessions:create', patientId, testDate, note),
    listByPatient: (patientId) => ipcRenderer.invoke('sessions:listByPatient', patientId),
    get: (sessionId) => ipcRenderer.invoke('sessions:get', sessionId)
  },
  tests: {
    listSets: (sessionId) => ipcRenderer.invoke('tests:listSets', sessionId),
    addSet: (sessionId, setNo) => ipcRenderer.invoke('tests:addSet', sessionId, setNo),
    getBySessionSet: (sessionId, setNo) => ipcRenderer.invoke('tests:getBySessionSet', sessionId, setNo),
    update: (testId, dbLevel, aided) => ipcRenderer.invoke('tests:update', testId, dbLevel, aided)
  },
  responses: {
    getByTest: (testId) => ipcRenderer.invoke('responses:getByTest', testId),
    upsert: (testId, itemIndex, correctWord, isCorrect) =>
      ipcRenderer.invoke('responses:upsert', testId, itemIndex, correctWord, isCorrect)
  },
  summary: {
    getBySession: (sessionId) => ipcRenderer.invoke('summary:getBySession', sessionId)
  },
  pdf: {
    generate: (payload) => ipcRenderer.invoke('pdf:generate', payload)
  }
};

contextBridge.exposeInMainWorld('api', api);

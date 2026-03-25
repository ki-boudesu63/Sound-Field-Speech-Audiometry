import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import {
  addSet,
  createPatient,
  createSession,
  ensureDatabase,
  getLists,
  getPatient,
  getResponsesByTest,
  getSession,
  getSessionSummary,
  getSessionsByPatient,
  getTestsBySessionSet,
  listSets,
  searchPatients,
  updateTest,
  upsertResponse
} from './db.js';
import { buildPdf } from './pdf.js';
import type { PdfPayload } from '../shared/types.js';

const isDev = !!process.env.VITE_DEV_SERVER_URL;
let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: path.join(app.getAppPath(), 'dist/preload/preload.cjs')
    }
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL as string);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), 'dist/renderer/index.html'));
  }
}

app.whenReady().then(() => {
  ensureDatabase();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('lists:get67s', () => getLists());

ipcMain.handle('patients:create', (_event, patientId: string, name: string | null) =>
  createPatient(patientId, name)
);
ipcMain.handle('patients:search', (_event, query: string) => searchPatients(query));
ipcMain.handle('patients:get', (_event, id: number) => getPatient(id));

ipcMain.handle('sessions:create', (_event, patientId: number, testDate: string, note: string | null) =>
  createSession(patientId, testDate, note)
);
ipcMain.handle('sessions:listByPatient', (_event, patientId: number) => getSessionsByPatient(patientId));
ipcMain.handle('sessions:get', (_event, sessionId: number) => getSession(sessionId));

ipcMain.handle('tests:listSets', (_event, sessionId: number) => listSets(sessionId));
ipcMain.handle('tests:addSet', (_event, sessionId: number, setNo: number) => addSet(sessionId, setNo));
ipcMain.handle('tests:getBySessionSet', (_event, sessionId: number, setNo: number) =>
  getTestsBySessionSet(sessionId, setNo)
);
ipcMain.handle('tests:update', (_event, testId: number, dbLevel: number | null, aided: 0 | 1 | null) =>
  updateTest(testId, dbLevel, aided)
);

ipcMain.handle('responses:getByTest', (_event, testId: number) => getResponsesByTest(testId));
ipcMain.handle(
  'responses:upsert',
  (_event, testId: number, itemIndex: number, correctWord: string, isCorrect: 0 | 1 | null) =>
    upsertResponse(testId, itemIndex, correctWord, isCorrect)
);

ipcMain.handle('summary:getBySession', (_event, sessionId: number) => getSessionSummary(sessionId));

ipcMain.handle('pdf:generate', async (_event, payload: PdfPayload) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'PDFを保存',
    defaultPath: `${payload.patient.patient_id}-${payload.session.test_date}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });

  if (canceled || !filePath) {
    return null;
  }

  try {
    const pdfBytes = await buildPdf(payload);
    fs.writeFileSync(filePath, pdfBytes);
    return filePath;
  } catch (error) {
    dialog.showErrorBox('PDF生成エラー', String(error));
    return null;
  }
});


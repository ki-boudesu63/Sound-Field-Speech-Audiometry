import type { ResponseRow, TestStatus } from './types.js';

export function getTestStatus(responses: ResponseRow[]): TestStatus {
  if (responses.length === 0) return 'unused';
  const values = responses.map((r) => r.is_correct);
  const hasTrueFalse = values.some((v) => v === 0 || v === 1);
  const hasNull = values.some((v) => v === null);
  if (!hasTrueFalse && hasNull) {
    return 'unused';
  }
  if (hasTrueFalse && !hasNull) {
    return 'complete';
  }
  return 'incomplete';
}

export function getCorrectCount(responses: ResponseRow[]): number {
  return responses.filter((r) => r.is_correct === 1).length;
}

export function getPercent(responses: ResponseRow[]): number {
  const count = getCorrectCount(responses);
  return Math.round((count / 20) * 100);
}


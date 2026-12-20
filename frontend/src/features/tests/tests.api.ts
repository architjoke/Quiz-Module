import { buildQuery, request, requestPage } from '../../lib/http';
import type {
  SaveAnswerInput,
  SaveAnswersResult,
  StartTestPayload,
  TestListItem,
  TestResult,
} from './tests.types';

export const listTests = (params: { page?: number; limit?: number; cmaPartId?: string } = {}) =>
  requestPage<TestListItem>(`tests${buildQuery({ limit: 50, ...params })}`);

/** Starts a test, or resumes the running attempt for it (`resumed: true`). */
export const startTest = (testId: string) =>
  request<StartTestPayload>(`tests/${testId}/start`, { method: 'POST', body: {} });

export const saveAnswers = (attemptId: string, answers: SaveAnswerInput[]) =>
  request<SaveAnswersResult>(`test-attempts/${attemptId}/answers`, {
    method: 'PATCH',
    body: { answers },
  });

export const submitAttempt = (attemptId: string) =>
  request<TestResult>(`test-attempts/${attemptId}/submit`, { method: 'POST', body: {} });

export const getAttemptResult = (attemptId: string) =>
  request<TestResult>(`test-attempts/${attemptId}/result`);

const storageKey = (attemptId: string) => `attempt:${attemptId}`;

/** The start endpoint is the only way to load a running attempt, so remember its test id. */
export function rememberAttempt(attemptId: string, testId: string) {
  try {
    sessionStorage.setItem(storageKey(attemptId), testId);
  } catch {
    // Storage may be unavailable; the attempt page then asks the user to restart from Tests.
  }
}

export function recallAttempt(attemptId: string): string | null {
  try {
    return sessionStorage.getItem(storageKey(attemptId));
  } catch {
    return null;
  }
}

export function forgetAttempt(attemptId: string) {
  try {
    sessionStorage.removeItem(storageKey(attemptId));
  } catch {
    // ignore
  }
}

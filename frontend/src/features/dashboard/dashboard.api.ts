import { buildQuery, request, requestPage } from '../../lib/http';
import type { PracticeQuestion } from '../practice/practice.api';

export type WeakArea = {
  topic: { id: string; title: string };
  subject: { id: string; title: string };
  attempts: number;
  correct: number;
  accuracy: number;
};

export type ReadinessSnapshot = {
  id: string;
  score: number;
  calculationVersion: string;
  inputs: Record<string, unknown> | null;
  calculatedAt: string;
};

export type RecentTest = {
  attemptId: string;
  testId: string;
  title: string;
  submittedAt: string | null;
  score: number;
  totalMarks: number;
  percentage: number;
  passed: boolean;
};

export type DashboardSummary = {
  profile: {
    fullName: string;
    selectedCmaPart: { id: string; title: string; slug: string } | null;
    targetExamDate: string | null;
    daysUntilExam: number | null;
    weeklyStudyHours: number | null;
  };
  practice: {
    totalAttempts: number;
    correctAttempts: number;
    accuracy: number;
    distinctQuestionsAttempted: number;
  };
  tests: {
    completed: number;
    passed: number;
    averagePercentage: number;
    bestPercentage: number;
    recent: RecentTest[];
  };
  mistakes: { open: number; resolved: number };
  weakAreas: WeakArea[];
  readiness: ReadinessSnapshot;
};

export type MistakeOption = {
  id: string;
  optionText: string;
  displayOrder: number;
  isCorrect: boolean;
};

export type Mistake = {
  id: string;
  resolved: boolean;
  resolvedAt: string | null;
  createdAt: string;
  errorType: string | null;
  topic: { id: string; title: string };
  question: {
    id: string;
    questionType: string;
    questionText: string;
    explanation: string | null;
    options: MistakeOption[];
  };
  selectedOptionId: string | null;
  correctOptionId: string | null;
};

export type RetryMistakePayload = {
  mistakeId: string;
  resolved: boolean;
  question: PracticeQuestion;
};

export const getDashboardSummary = () => request<DashboardSummary>('dashboard/summary');

export const listMistakes = (params: { resolved?: boolean; page?: number; limit?: number } = {}) =>
  requestPage<Mistake>(`dashboard/mistakes${buildQuery({ limit: 50, ...params })}`);

export const resolveMistake = (mistakeId: string) =>
  request<{ id: string; resolved: boolean; resolvedAt: string | null }>(
    `dashboard/mistakes/${mistakeId}/resolve`,
    { method: 'POST', body: {} }
  );

export const retryMistake = (mistakeId: string) =>
  request<RetryMistakePayload>(`dashboard/mistakes/${mistakeId}/retry`, {
    method: 'POST',
    body: {},
  });

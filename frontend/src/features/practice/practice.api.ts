import { buildQuery, request, requestPage } from '../../lib/http';

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type QuestionOption = {
  id: string;
  optionText: string;
  displayOrder: number;
};

export type PracticeQuestion = {
  id: string;
  topicId: string;
  subtopicId: string | null;
  questionType: string;
  questionText: string;
  difficulty: Difficulty;
  version: number;
  topic: { id: string; title: string };
  options: QuestionOption[];
};

export type QuestionFilters = {
  cmaPartId?: string;
  topicId?: string;
  difficulty?: Difficulty | '';
  page?: number;
  limit?: number;
};

export type AttemptFeedback = {
  attemptId: string;
  attemptedAt: string;
  questionId: string;
  isCorrect: boolean | null;
  selectedOptionId: string | null;
  numericAnswer: number | null;
  correctOptionId: string | null;
  correctNumeric: string | null;
  explanation: string | null;
  topic: { id: string; title: string };
};

export type AttemptInput = { selectedOptionId: string } | { numericAnswer: number };

export const listQuestions = (filters: QuestionFilters = {}) =>
  requestPage<PracticeQuestion>(
    `questions${buildQuery({ limit: 20, ...filters, difficulty: filters.difficulty || undefined })}`
  );

export const attemptQuestion = (questionId: string, input: AttemptInput) =>
  request<AttemptFeedback>(`questions/${questionId}/attempt`, {
    method: 'POST',
    body: input,
  });

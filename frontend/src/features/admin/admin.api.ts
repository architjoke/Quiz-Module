import { buildQuery, request, requestPage } from '../../lib/http';
import type { CmaPart, Subject, Topic } from '../learning/learning.types';

export type ContentStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
export const CONTENT_STATUSES: ContentStatus[] = ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'];

type PageParams = { page?: number; limit?: number };

// ─── Users ───────────────────────────────────────────────────────────────────

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED' | string;
  role: string | null;
  roles: string[];
  emailVerifiedAt: string | null;
  selectedCmaPart: { id: string; title: string; slug: string } | null;
  createdAt: string;
  updatedAt: string;
};

export const listUsers = (
  params: PageParams & { search?: string; status?: string; role?: string } = {}
) => requestPage<AdminUser>(`admin/users${buildQuery({ limit: 20, ...params })}`);

export const updateUserStatus = (userId: string, status: 'ACTIVE' | 'SUSPENDED') =>
  request<AdminUser>(`admin/users/${userId}/status`, { method: 'PATCH', body: { status } });

// ─── Catalog ─────────────────────────────────────────────────────────────────

export type AdminPart = CmaPart & { isActive: boolean };

export const createPart = (input: { title: string; slug?: string; isActive?: boolean }) =>
  request<AdminPart>('admin/catalog/parts', { method: 'POST', body: input });

export const createSubject = (partId: string, input: { title: string; slug?: string }) =>
  request<Subject>(`admin/catalog/parts/${partId}/subjects`, { method: 'POST', body: input });

export const createTopic = (subjectId: string, input: { title: string; slug?: string }) =>
  request<Topic>(`admin/catalog/subjects/${subjectId}/topics`, { method: 'POST', body: input });

// ─── Questions ───────────────────────────────────────────────────────────────

export type AdminQuestion = {
  id: string;
  topicId: string;
  questionType: string;
  questionText: string;
  difficulty: string;
  status: ContentStatus;
  version: number;
  createdAt: string;
  topic: { id: string; title: string };
  options: { id: string; optionText: string; isCorrect: boolean; displayOrder: number }[];
};

export const listAdminQuestions = (
  params: PageParams & {
    cmaPartId?: string;
    topicId?: string;
    status?: string;
    difficulty?: string;
    search?: string;
  } = {}
) => requestPage<AdminQuestion>(`admin/questions${buildQuery({ limit: 20, ...params })}`);

export const setQuestionStatus = (questionId: string, status: ContentStatus) =>
  request<AdminQuestion>(`admin/questions/${questionId}/status`, {
    method: 'PATCH',
    body: { status },
  });

// ─── Tests ───────────────────────────────────────────────────────────────────

export type AdminTest = {
  id: string;
  cmaPartId: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  totalMarks: number;
  passingScore: number | string;
  status: ContentStatus;
  availableFrom: string | null;
  availableTo: string | null;
  createdAt: string;
  cmaPart: { id: string; title: string; slug: string };
  _count: { questions: number };
};

export const listAdminTests = (params: PageParams & { cmaPartId?: string; status?: string } = {}) =>
  requestPage<AdminTest>(`admin/tests${buildQuery({ limit: 20, ...params })}`);

export const setTestStatus = (testId: string, status: ContentStatus) =>
  request<AdminTest>(`admin/tests/${testId}`, { method: 'PATCH', body: { status } });

// ─── Content ─────────────────────────────────────────────────────────────────

export type AdminNote = {
  id: string;
  topicId: string;
  title: string;
  content: unknown;
  status: ContentStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminFormula = {
  id: string;
  topicId: string;
  name: string;
  expression: string;
  explanation: string | null;
  status: ContentStatus;
};

export type AdminFlashcard = {
  id: string;
  topicId: string;
  front: string;
  back: string;
  status: ContentStatus;
};

export const listAdminNotes = (topicId: string, params: PageParams & { status?: string } = {}) =>
  requestPage<AdminNote>(
    `admin/content/topics/${topicId}/notes${buildQuery({ limit: 50, ...params })}`
  );

export const listAdminFormulas = (topicId: string, params: PageParams & { status?: string } = {}) =>
  requestPage<AdminFormula>(
    `admin/content/topics/${topicId}/formulas${buildQuery({ limit: 50, ...params })}`
  );

export const listAdminFlashcards = (
  topicId: string,
  params: PageParams & { status?: string } = {}
) =>
  requestPage<AdminFlashcard>(
    `admin/content/topics/${topicId}/flashcards${buildQuery({ limit: 50, ...params })}`
  );

export const createNote = (
  topicId: string,
  input: { title: string; content: string; status?: ContentStatus }
) => request<AdminNote>(`admin/content/topics/${topicId}/notes`, { method: 'POST', body: input });

export type ContentKind = 'notes' | 'formulas' | 'flashcards';

export const setContentStatus = (kind: ContentKind, id: string, status: ContentStatus) =>
  request<unknown>(`admin/content/${kind}/${id}`, { method: 'PATCH', body: { status } });

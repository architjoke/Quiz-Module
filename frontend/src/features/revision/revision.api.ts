import { apiRequest } from '../../lib/api';
import { request } from '../../lib/http';

export type RevisionTaskStatus = 'PENDING' | 'COMPLETED' | 'SKIPPED' | 'RESCHEDULED';

export type RevisionTask = {
  id: string;
  topicId: string;
  questionId: string | null;
  taskType: string;
  scheduledFor: string;
  status: RevisionTaskStatus;
  completedAt: string | null;
  topic: { id: string; title: string };
};

export type RevisionPlan = {
  id: string;
  userId: string;
  targetExamDate: string | null;
  status: string;
  generatedAt: string;
  tasks: RevisionTask[];
};

/** Resolves to `null` when the learner has no active plan yet. */
export const getRevisionPlan = async (): Promise<RevisionPlan | null> =>
  (await apiRequest<RevisionPlan | null>('revision/plan')) ?? null;

export const generateRevisionPlan = () =>
  request<RevisionPlan>('revision/plan', { method: 'POST', body: {} });

export const updateRevisionTask = (taskId: string, status: 'COMPLETED' | 'SKIPPED') =>
  request<{ task: RevisionTask; planCompleted: boolean }>(`revision/tasks/${taskId}`, {
    method: 'PATCH',
    body: { status },
  });

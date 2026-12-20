import { buildQuery, request, requestPage } from '../../lib/http';
import type { Flashcard, FlashcardProgress, Formula, Note, TopicProgress } from './learning.types';

type PageParams = { page?: number; limit?: number };

const DEFAULT_PAGE: PageParams = { limit: 100 };

export const listNotes = (topicId: string, params: PageParams = DEFAULT_PAGE) =>
  requestPage<Note>(`topics/${topicId}/notes${buildQuery(params)}`);

export const listFormulas = (topicId: string, params: PageParams = DEFAULT_PAGE) =>
  requestPage<Formula>(`topics/${topicId}/formulas${buildQuery(params)}`);

export const listFlashcards = (topicId: string, params: PageParams = DEFAULT_PAGE) =>
  requestPage<Flashcard>(`topics/${topicId}/flashcards${buildQuery(params)}`);

export const updateTopicProgress = (topicId: string, input: { notesCompleted?: boolean }) =>
  request<TopicProgress>(`progress/topics/${topicId}`, { method: 'POST', body: input });

export const updateFlashcardProgress = (flashcardId: string, known: boolean) =>
  request<FlashcardProgress>(`progress/flashcards/${flashcardId}`, {
    method: 'POST',
    body: { known },
  });

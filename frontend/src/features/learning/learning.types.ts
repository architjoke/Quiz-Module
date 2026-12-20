export type CmaPart = {
  id: string;
  title: string;
  slug: string;
};

export type Subject = {
  id: string;
  cmaPartId: string;
  title: string;
  slug: string;
  sortOrder: number;
};

export type Topic = {
  id: string;
  subjectId: string;
  title: string;
  slug: string;
  sortOrder: number;
};

export type Note = {
  id: string;
  topicId: string;
  title: string;
  /** Rich JSON body; may be a string, a block tree, or any JSON value. */
  content: unknown;
  version: number;
  updatedAt: string;
};

export type Formula = {
  id: string;
  topicId: string;
  name: string;
  expression: string;
  explanation: string | null;
};

export type Flashcard = {
  id: string;
  topicId: string;
  front: string;
  back: string;
};

export type TopicProgress = {
  topicId: string;
  notesCompleted: boolean;
  completionPct: number;
  lastStudiedAt: string | null;
  updatedAt: string;
};

export type FlashcardProgress = {
  flashcardId: string;
  known: boolean;
  reviewCount: number;
  lastReviewedAt: string | null;
  topic: TopicProgress;
};

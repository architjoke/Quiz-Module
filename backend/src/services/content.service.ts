import type { Prisma } from "@prisma/client";
import { CONTENT_STATUS } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import type {
  AdminContentListQuery,
  ContentStatusValue,
  CreateFlashcardInput,
  CreateFormulaInput,
  CreateNoteInput,
  UpdateFlashcardInput,
  UpdateFormulaInput,
  UpdateNoteInput,
} from "../validators/admin.content.validators.js";
import { assertContentStatusTransition } from "./content-status.js";
import {
  buildPaginationMeta,
  getPagination,
  type Paginated,
  type PaginationInput,
} from "../utils/pagination.utils.js";
import { assertTopicAccessible } from "./catalog.service.js";

/** Learner-facing content is always restricted to PUBLISHED items. */
export const listNotes = async (
  topicId: string,
  query: PaginationInput
): Promise<Paginated<unknown>> => {
  await assertTopicAccessible(topicId);
  const pagination = getPagination(query);
  const where = { topicId, status: CONTENT_STATUS.PUBLISHED };

  const [items, total] = await prisma.$transaction([
    prisma.note.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        topicId: true,
        title: true,
        content: true,
        version: true,
        updatedAt: true,
      },
    }),
    prisma.note.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const listFormulas = async (
  topicId: string,
  query: PaginationInput
): Promise<Paginated<unknown>> => {
  await assertTopicAccessible(topicId);
  const pagination = getPagination(query);
  const where = { topicId, status: CONTENT_STATUS.PUBLISHED };

  const [items, total] = await prisma.$transaction([
    prisma.formula.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        topicId: true,
        name: true,
        expression: true,
        explanation: true,
      },
    }),
    prisma.formula.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const listFlashcards = async (
  topicId: string,
  query: PaginationInput
): Promise<Paginated<unknown>> => {
  await assertTopicAccessible(topicId);
  const pagination = getPagination(query);
  const where = { topicId, status: CONTENT_STATUS.PUBLISHED };

  const [items, total] = await prisma.$transaction([
    prisma.flashcard.findMany({
      where,
      orderBy: [{ id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: { id: true, topicId: true, front: true, back: true },
    }),
    prisma.flashcard.count({ where }),
  ]);

  return { items, meta: buildPaginationMeta(pagination, total) };
};

// ─── Admin writes ────────────────────────────────────────────────────────────
// Authoring operates on every status (learner reads above are PUBLISHED-only).

const assertTopicExists = async (topicId: string) => {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true },
  });
  if (!topic) throw ApiError.notFound("Topic not found", "TOPIC_NOT_FOUND");
};

/** New content may start in any state reachable from DRAFT (default DRAFT). */
const initialStatus = (requested?: ContentStatusValue): ContentStatusValue => {
  const status = requested ?? CONTENT_STATUS.DRAFT;
  assertContentStatusTransition(CONTENT_STATUS.DRAFT, status);
  return status;
};

/** Validates the lifecycle transition when a new status is requested. */
const nextStatus = (
  current: string,
  requested?: ContentStatusValue
): ContentStatusValue | undefined => {
  if (requested === undefined) return undefined;
  assertContentStatusTransition(current, requested);
  return requested;
};

const noteAdminSelect = {
  id: true,
  topicId: true,
  authorId: true,
  title: true,
  content: true,
  status: true,
  version: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.NoteSelect;

const formulaAdminSelect = {
  id: true,
  topicId: true,
  name: true,
  expression: true,
  explanation: true,
  status: true,
} satisfies Prisma.FormulaSelect;

const flashcardAdminSelect = {
  id: true,
  topicId: true,
  front: true,
  back: true,
  status: true,
} satisfies Prisma.FlashcardSelect;

// Notes

export const adminListNotes = async (
  topicId: string,
  query: AdminContentListQuery
): Promise<Paginated<unknown>> => {
  await assertTopicExists(topicId);
  const pagination = getPagination(query);
  const where: Prisma.NoteWhereInput = {
    topicId,
    ...(query.status ? { status: query.status } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.note.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: noteAdminSelect,
    }),
    prisma.note.count({ where }),
  ]);
  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const createNote = async (
  authorId: string,
  topicId: string,
  input: CreateNoteInput
) => {
  await assertTopicExists(topicId);
  return prisma.note.create({
    data: {
      topicId,
      authorId,
      title: input.title,
      content: input.content as Prisma.InputJsonValue,
      status: initialStatus(input.status),
    },
    select: noteAdminSelect,
  });
};

export const updateNote = async (noteId: string, input: UpdateNoteInput) => {
  const before = await prisma.note.findUnique({
    where: { id: noteId },
    select: noteAdminSelect,
  });
  if (!before) throw ApiError.notFound("Note not found", "NOTE_NOT_FOUND");

  const status = nextStatus(before.status, input.status);
  const contentChanged =
    input.title !== undefined || input.content !== undefined;

  const after = await prisma.note.update({
    where: { id: noteId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.content !== undefined
        ? { content: input.content as Prisma.InputJsonValue }
        : {}),
      ...(status !== undefined ? { status } : {}),
      // Learner-visible content changed: bump the version.
      ...(contentChanged ? { version: { increment: 1 } } : {}),
    },
    select: noteAdminSelect,
  });
  return { before, after };
};

// Formulas

export const adminListFormulas = async (
  topicId: string,
  query: AdminContentListQuery
): Promise<Paginated<unknown>> => {
  await assertTopicExists(topicId);
  const pagination = getPagination(query);
  const where: Prisma.FormulaWhereInput = {
    topicId,
    ...(query.status ? { status: query.status } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.formula.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: formulaAdminSelect,
    }),
    prisma.formula.count({ where }),
  ]);
  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const createFormula = async (
  topicId: string,
  input: CreateFormulaInput
) => {
  await assertTopicExists(topicId);
  return prisma.formula.create({
    data: {
      topicId,
      name: input.name,
      expression: input.expression,
      explanation: input.explanation ?? null,
      status: initialStatus(input.status),
    },
    select: formulaAdminSelect,
  });
};

export const updateFormula = async (
  formulaId: string,
  input: UpdateFormulaInput
) => {
  const before = await prisma.formula.findUnique({
    where: { id: formulaId },
    select: formulaAdminSelect,
  });
  if (!before) {
    throw ApiError.notFound("Formula not found", "FORMULA_NOT_FOUND");
  }

  const status = nextStatus(before.status, input.status);
  const after = await prisma.formula.update({
    where: { id: formulaId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.expression !== undefined
        ? { expression: input.expression }
        : {}),
      ...(input.explanation !== undefined
        ? { explanation: input.explanation }
        : {}),
      ...(status !== undefined ? { status } : {}),
    },
    select: formulaAdminSelect,
  });
  return { before, after };
};

// Flashcards

export const adminListFlashcards = async (
  topicId: string,
  query: AdminContentListQuery
): Promise<Paginated<unknown>> => {
  await assertTopicExists(topicId);
  const pagination = getPagination(query);
  const where: Prisma.FlashcardWhereInput = {
    topicId,
    ...(query.status ? { status: query.status } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.flashcard.findMany({
      where,
      orderBy: [{ id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: flashcardAdminSelect,
    }),
    prisma.flashcard.count({ where }),
  ]);
  return { items, meta: buildPaginationMeta(pagination, total) };
};

export const createFlashcard = async (
  topicId: string,
  input: CreateFlashcardInput
) => {
  await assertTopicExists(topicId);
  return prisma.flashcard.create({
    data: {
      topicId,
      front: input.front,
      back: input.back,
      status: initialStatus(input.status),
    },
    select: flashcardAdminSelect,
  });
};

export const updateFlashcard = async (
  flashcardId: string,
  input: UpdateFlashcardInput
) => {
  const before = await prisma.flashcard.findUnique({
    where: { id: flashcardId },
    select: flashcardAdminSelect,
  });
  if (!before) {
    throw ApiError.notFound("Flashcard not found", "FLASHCARD_NOT_FOUND");
  }

  const status = nextStatus(before.status, input.status);
  const after = await prisma.flashcard.update({
    where: { id: flashcardId },
    data: {
      ...(input.front !== undefined ? { front: input.front } : {}),
      ...(input.back !== undefined ? { back: input.back } : {}),
      ...(status !== undefined ? { status } : {}),
    },
    select: flashcardAdminSelect,
  });
  return { before, after };
};

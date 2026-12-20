import { Prisma } from "@prisma/client";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import { createSlug } from "../utils/slug.utils.js";
import type {
  CreateNodeInput,
  CreatePartInput,
  UpdateNodeInput,
  UpdatePartInput,
} from "../validators/admin.catalog.validators.js";

/** Only parts flagged active are visible to learners. */
export const listParts = () =>
  prisma.cmaPart.findMany({
    where: { isActive: true },
    orderBy: [{ slug: "asc" }],
    select: { id: true, title: true, slug: true },
  });

export const listSubjects = async (partId: string) => {
  const part = await prisma.cmaPart.findFirst({
    where: { id: partId, isActive: true },
    select: { id: true },
  });
  if (!part) throw ApiError.notFound("CMA part not found", "PART_NOT_FOUND");

  return prisma.subject.findMany({
    where: { cmaPartId: partId },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      cmaPartId: true,
      title: true,
      slug: true,
      sortOrder: true,
    },
  });
};

export const listTopics = async (subjectId: string) => {
  const subject = await prisma.subject.findFirst({
    where: { id: subjectId, cmaPart: { isActive: true } },
    select: { id: true },
  });
  if (!subject)
    throw ApiError.notFound("Subject not found", "SUBJECT_NOT_FOUND");

  return prisma.topic.findMany({
    where: { subjectId },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      subjectId: true,
      title: true,
      slug: true,
      sortOrder: true,
    },
  });
};

/** Throws 404 unless the topic exists and belongs to an active CMA part. */
export const assertTopicAccessible = async (topicId: string) => {
  const topic = await prisma.topic.findFirst({
    where: { id: topicId, subject: { cmaPart: { isActive: true } } },
    select: { id: true },
  });
  if (!topic) throw ApiError.notFound("Topic not found", "TOPIC_NOT_FOUND");
};

export const listSubtopics = async (topicId: string) => {
  await assertTopicAccessible(topicId);

  return prisma.subtopic.findMany({
    where: { topicId },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: {
      id: true,
      topicId: true,
      title: true,
      slug: true,
      sortOrder: true,
    },
  });
};

// ─── Admin writes ────────────────────────────────────────────────────────────
// Learner reads above never expose inactive parts; these operate on everything.

const resolveSlug = (title: string, slug?: string): string => {
  const value = slug ?? createSlug(title);
  if (!value) {
    throw ApiError.badRequest(
      "Could not derive a slug from the title; provide a slug",
      "SLUG_REQUIRED"
    );
  }
  return value;
};

/** Maps unique-constraint violations on (parent, slug) to a clear 409. */
const withSlugConflict = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw ApiError.conflict("Slug is already in use here", "SLUG_TAKEN");
    }
    throw error;
  }
};

const partAdminSelect = {
  id: true,
  title: true,
  slug: true,
  isActive: true,
} satisfies Prisma.CmaPartSelect;

const subjectAdminSelect = {
  id: true,
  cmaPartId: true,
  title: true,
  slug: true,
  sortOrder: true,
} satisfies Prisma.SubjectSelect;

const topicAdminSelect = {
  id: true,
  subjectId: true,
  title: true,
  slug: true,
  sortOrder: true,
} satisfies Prisma.TopicSelect;

const subtopicAdminSelect = {
  id: true,
  topicId: true,
  title: true,
  slug: true,
  sortOrder: true,
} satisfies Prisma.SubtopicSelect;

export const createPart = (input: CreatePartInput) =>
  withSlugConflict(() =>
    prisma.cmaPart.create({
      data: {
        title: input.title,
        slug: resolveSlug(input.title, input.slug),
        isActive: input.isActive ?? true,
      },
      select: partAdminSelect,
    })
  );

export const updatePart = async (partId: string, input: UpdatePartInput) => {
  const before = await prisma.cmaPart.findUnique({
    where: { id: partId },
    select: partAdminSelect,
  });
  if (!before) throw ApiError.notFound("CMA part not found", "PART_NOT_FOUND");

  const after = await withSlugConflict(() =>
    prisma.cmaPart.update({
      where: { id: partId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: partAdminSelect,
    })
  );
  return { before, after };
};

export const createSubject = async (partId: string, input: CreateNodeInput) => {
  const part = await prisma.cmaPart.findUnique({
    where: { id: partId },
    select: { id: true },
  });
  if (!part) throw ApiError.notFound("CMA part not found", "PART_NOT_FOUND");

  return withSlugConflict(() =>
    prisma.subject.create({
      data: {
        cmaPartId: partId,
        title: input.title,
        slug: resolveSlug(input.title, input.slug),
        sortOrder: input.sortOrder ?? 0,
      },
      select: subjectAdminSelect,
    })
  );
};

export const updateSubject = async (
  subjectId: string,
  input: UpdateNodeInput
) => {
  const before = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: subjectAdminSelect,
  });
  if (!before) {
    throw ApiError.notFound("Subject not found", "SUBJECT_NOT_FOUND");
  }

  const after = await withSlugConflict(() =>
    prisma.subject.update({
      where: { id: subjectId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
      select: subjectAdminSelect,
    })
  );
  return { before, after };
};

export const createTopic = async (
  subjectId: string,
  input: CreateNodeInput
) => {
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true },
  });
  if (!subject) {
    throw ApiError.notFound("Subject not found", "SUBJECT_NOT_FOUND");
  }

  return withSlugConflict(() =>
    prisma.topic.create({
      data: {
        subjectId,
        title: input.title,
        slug: resolveSlug(input.title, input.slug),
        sortOrder: input.sortOrder ?? 0,
      },
      select: topicAdminSelect,
    })
  );
};

export const updateTopic = async (topicId: string, input: UpdateNodeInput) => {
  const before = await prisma.topic.findUnique({
    where: { id: topicId },
    select: topicAdminSelect,
  });
  if (!before) throw ApiError.notFound("Topic not found", "TOPIC_NOT_FOUND");

  const after = await withSlugConflict(() =>
    prisma.topic.update({
      where: { id: topicId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
      select: topicAdminSelect,
    })
  );
  return { before, after };
};

export const createSubtopic = async (
  topicId: string,
  input: CreateNodeInput
) => {
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    select: { id: true },
  });
  if (!topic) throw ApiError.notFound("Topic not found", "TOPIC_NOT_FOUND");

  return withSlugConflict(() =>
    prisma.subtopic.create({
      data: {
        topicId,
        title: input.title,
        slug: resolveSlug(input.title, input.slug),
        sortOrder: input.sortOrder ?? 0,
      },
      select: subtopicAdminSelect,
    })
  );
};

export const updateSubtopic = async (
  subtopicId: string,
  input: UpdateNodeInput
) => {
  const before = await prisma.subtopic.findUnique({
    where: { id: subtopicId },
    select: subtopicAdminSelect,
  });
  if (!before) {
    throw ApiError.notFound("Subtopic not found", "SUBTOPIC_NOT_FOUND");
  }

  const after = await withSlugConflict(() =>
    prisma.subtopic.update({
      where: { id: subtopicId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.sortOrder !== undefined
          ? { sortOrder: input.sortOrder }
          : {}),
      },
      select: subtopicAdminSelect,
    })
  );
  return { before, after };
};

import { HTTP_STATUS } from "../../config/constants.js";
import { sendSuccess } from "../../lib/ApiResponse.js";
import { asyncHandler } from "../../lib/AsyncHandler.js";
import * as catalogService from "../../services/catalog.service.js";
import { parseParams, validated } from "../../utils/request.utils.js";
import {
  partIdParamsSchema,
  subjectIdParamsSchema,
  subtopicIdParamsSchema,
  topicIdParamsSchema,
  type CreateNodeInput,
  type CreatePartInput,
  type UpdateNodeInput,
  type UpdatePartInput,
} from "../../validators/admin.catalog.validators.js";
import { auditAdminAction } from "./audit.helper.js";

const created = HTTP_STATUS.CREATED;

// ─── Parts ───────────────────────────────────────────────────────────────────

export const createPart = asyncHandler(async (req, res) => {
  const part = await catalogService.createPart(
    validated.body<CreatePartInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.part.create",
    entityType: "CmaPart",
    entityId: part.id,
    afterData: part,
  });
  return sendSuccess(res, part, { statusCode: created });
});

export const updatePart = asyncHandler(async (req, res) => {
  const { partId } = parseParams(req, partIdParamsSchema);
  const { before, after } = await catalogService.updatePart(
    partId,
    validated.body<UpdatePartInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.part.update",
    entityType: "CmaPart",
    entityId: partId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

// ─── Subjects ────────────────────────────────────────────────────────────────

export const createSubject = asyncHandler(async (req, res) => {
  const { partId } = parseParams(req, partIdParamsSchema);
  const subject = await catalogService.createSubject(
    partId,
    validated.body<CreateNodeInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.subject.create",
    entityType: "Subject",
    entityId: subject.id,
    afterData: subject,
  });
  return sendSuccess(res, subject, { statusCode: created });
});

export const updateSubject = asyncHandler(async (req, res) => {
  const { subjectId } = parseParams(req, subjectIdParamsSchema);
  const { before, after } = await catalogService.updateSubject(
    subjectId,
    validated.body<UpdateNodeInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.subject.update",
    entityType: "Subject",
    entityId: subjectId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

// ─── Topics ──────────────────────────────────────────────────────────────────

export const createTopic = asyncHandler(async (req, res) => {
  const { subjectId } = parseParams(req, subjectIdParamsSchema);
  const topic = await catalogService.createTopic(
    subjectId,
    validated.body<CreateNodeInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.topic.create",
    entityType: "Topic",
    entityId: topic.id,
    afterData: topic,
  });
  return sendSuccess(res, topic, { statusCode: created });
});

export const updateTopic = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const { before, after } = await catalogService.updateTopic(
    topicId,
    validated.body<UpdateNodeInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.topic.update",
    entityType: "Topic",
    entityId: topicId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

// ─── Subtopics ───────────────────────────────────────────────────────────────

export const createSubtopic = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const subtopic = await catalogService.createSubtopic(
    topicId,
    validated.body<CreateNodeInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.subtopic.create",
    entityType: "Subtopic",
    entityId: subtopic.id,
    afterData: subtopic,
  });
  return sendSuccess(res, subtopic, { statusCode: created });
});

export const updateSubtopic = asyncHandler(async (req, res) => {
  const { subtopicId } = parseParams(req, subtopicIdParamsSchema);
  const { before, after } = await catalogService.updateSubtopic(
    subtopicId,
    validated.body<UpdateNodeInput>(req)
  );
  await auditAdminAction(req, {
    action: "catalog.subtopic.update",
    entityType: "Subtopic",
    entityId: subtopicId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

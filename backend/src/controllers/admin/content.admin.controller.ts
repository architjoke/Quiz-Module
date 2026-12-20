import { HTTP_STATUS } from "../../config/constants.js";
import { sendSuccess } from "../../lib/ApiResponse.js";
import { asyncHandler } from "../../lib/AsyncHandler.js";
import * as contentService from "../../services/content.service.js";
import {
  parseParams,
  requireUser,
  validated,
} from "../../utils/request.utils.js";
import {
  flashcardIdParamsSchema,
  formulaIdParamsSchema,
  noteIdParamsSchema,
  topicIdParamsSchema,
  type AdminContentListQuery,
  type CreateFlashcardInput,
  type CreateFormulaInput,
  type CreateNoteInput,
  type UpdateFlashcardInput,
  type UpdateFormulaInput,
  type UpdateNoteInput,
} from "../../validators/admin.content.validators.js";
import { auditAdminAction } from "./audit.helper.js";

const created = HTTP_STATUS.CREATED;

const updateAction = (
  prefix: string,
  before: { status: string },
  after: { status: string }
) =>
  before.status !== after.status
    ? `${prefix}.status_change`
    : `${prefix}.update`;

// ─── Notes ───────────────────────────────────────────────────────────────────

export const listNotes = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const { items, meta } = await contentService.adminListNotes(
    topicId,
    validated.query<AdminContentListQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const createNote = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const note = await contentService.createNote(
    requireUser(req).id,
    topicId,
    validated.body<CreateNoteInput>(req)
  );
  await auditAdminAction(req, {
    action: "content.note.create",
    entityType: "Note",
    entityId: note.id,
    afterData: note,
  });
  return sendSuccess(res, note, { statusCode: created });
});

export const updateNote = asyncHandler(async (req, res) => {
  const { noteId } = parseParams(req, noteIdParamsSchema);
  const { before, after } = await contentService.updateNote(
    noteId,
    validated.body<UpdateNoteInput>(req)
  );
  await auditAdminAction(req, {
    action: updateAction("content.note", before, after),
    entityType: "Note",
    entityId: noteId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

// ─── Formulas ────────────────────────────────────────────────────────────────

export const listFormulas = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const { items, meta } = await contentService.adminListFormulas(
    topicId,
    validated.query<AdminContentListQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const createFormula = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const formula = await contentService.createFormula(
    topicId,
    validated.body<CreateFormulaInput>(req)
  );
  await auditAdminAction(req, {
    action: "content.formula.create",
    entityType: "Formula",
    entityId: formula.id,
    afterData: formula,
  });
  return sendSuccess(res, formula, { statusCode: created });
});

export const updateFormula = asyncHandler(async (req, res) => {
  const { formulaId } = parseParams(req, formulaIdParamsSchema);
  const { before, after } = await contentService.updateFormula(
    formulaId,
    validated.body<UpdateFormulaInput>(req)
  );
  await auditAdminAction(req, {
    action: updateAction("content.formula", before, after),
    entityType: "Formula",
    entityId: formulaId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

// ─── Flashcards ──────────────────────────────────────────────────────────────

export const listFlashcards = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const { items, meta } = await contentService.adminListFlashcards(
    topicId,
    validated.query<AdminContentListQuery>(req)
  );
  return sendSuccess(res, items, { meta });
});

export const createFlashcard = asyncHandler(async (req, res) => {
  const { topicId } = parseParams(req, topicIdParamsSchema);
  const flashcard = await contentService.createFlashcard(
    topicId,
    validated.body<CreateFlashcardInput>(req)
  );
  await auditAdminAction(req, {
    action: "content.flashcard.create",
    entityType: "Flashcard",
    entityId: flashcard.id,
    afterData: flashcard,
  });
  return sendSuccess(res, flashcard, { statusCode: created });
});

export const updateFlashcard = asyncHandler(async (req, res) => {
  const { flashcardId } = parseParams(req, flashcardIdParamsSchema);
  const { before, after } = await contentService.updateFlashcard(
    flashcardId,
    validated.body<UpdateFlashcardInput>(req)
  );
  await auditAdminAction(req, {
    action: updateAction("content.flashcard", before, after),
    entityType: "Flashcard",
    entityId: flashcardId,
    beforeData: before,
    afterData: after,
  });
  return sendSuccess(res, after);
});

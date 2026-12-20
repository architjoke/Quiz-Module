import { Router } from "express";
import * as adminContentController from "../../controllers/admin/content.admin.controller.js";
import { validate } from "../../middlewares/validate.js";
import {
  adminContentListQuerySchema,
  createFlashcardSchema,
  createFormulaSchema,
  createNoteSchema,
  flashcardIdParamsSchema,
  formulaIdParamsSchema,
  noteIdParamsSchema,
  topicIdParamsSchema,
  updateFlashcardSchema,
  updateFormulaSchema,
  updateNoteSchema,
} from "../../validators/admin.content.validators.js";

const router = Router();

// Notes
router.get(
  "/topics/:topicId/notes",
  validate({
    params: topicIdParamsSchema,
    query: adminContentListQuerySchema,
  }),
  adminContentController.listNotes
);
router.post(
  "/topics/:topicId/notes",
  validate({ params: topicIdParamsSchema, body: createNoteSchema }),
  adminContentController.createNote
);
router.patch(
  "/notes/:noteId",
  validate({ params: noteIdParamsSchema, body: updateNoteSchema }),
  adminContentController.updateNote
);

// Formulas
router.get(
  "/topics/:topicId/formulas",
  validate({
    params: topicIdParamsSchema,
    query: adminContentListQuerySchema,
  }),
  adminContentController.listFormulas
);
router.post(
  "/topics/:topicId/formulas",
  validate({ params: topicIdParamsSchema, body: createFormulaSchema }),
  adminContentController.createFormula
);
router.patch(
  "/formulas/:formulaId",
  validate({ params: formulaIdParamsSchema, body: updateFormulaSchema }),
  adminContentController.updateFormula
);

// Flashcards
router.get(
  "/topics/:topicId/flashcards",
  validate({
    params: topicIdParamsSchema,
    query: adminContentListQuerySchema,
  }),
  adminContentController.listFlashcards
);
router.post(
  "/topics/:topicId/flashcards",
  validate({ params: topicIdParamsSchema, body: createFlashcardSchema }),
  adminContentController.createFlashcard
);
router.patch(
  "/flashcards/:flashcardId",
  validate({ params: flashcardIdParamsSchema, body: updateFlashcardSchema }),
  adminContentController.updateFlashcard
);

export default router;

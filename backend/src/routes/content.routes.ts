import { Router } from "express";
import * as contentController from "../controllers/content.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  contentListQuerySchema,
  topicIdParamsSchema,
} from "../validators/content.validators.js";

const router = Router();

const topicContent = {
  params: topicIdParamsSchema,
  query: contentListQuerySchema,
};

router.get(
  "/topics/:topicId/notes",
  authenticate,
  validate(topicContent),
  contentController.listNotes
);
router.get(
  "/topics/:topicId/formulas",
  authenticate,
  validate(topicContent),
  contentController.listFormulas
);
router.get(
  "/topics/:topicId/flashcards",
  authenticate,
  validate(topicContent),
  contentController.listFlashcards
);

export default router;

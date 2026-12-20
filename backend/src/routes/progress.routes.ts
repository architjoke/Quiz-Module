import { Router } from "express";
import * as progressController from "../controllers/progress.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  flashcardProgressParamsSchema,
  topicProgressParamsSchema,
  updateFlashcardProgressSchema,
  updateTopicProgressSchema,
} from "../validators/progress.validators.js";

const router = Router();

router.use(authenticate);

router.post(
  "/topics/:topicId",
  validate({
    params: topicProgressParamsSchema,
    body: updateTopicProgressSchema,
  }),
  progressController.updateTopicProgress
);
router.post(
  "/flashcards/:flashcardId",
  validate({
    params: flashcardProgressParamsSchema,
    body: updateFlashcardProgressSchema,
  }),
  progressController.updateFlashcardProgress
);

export default router;

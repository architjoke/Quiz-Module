import { Router } from "express";
import * as questionController from "../controllers/question.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  attemptQuestionSchema,
  listQuestionsQuerySchema,
  questionIdParamsSchema,
} from "../validators/question.validators.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  validate({ query: listQuestionsQuerySchema }),
  questionController.listQuestions
);
router.get(
  "/:id",
  validate({ params: questionIdParamsSchema }),
  questionController.getQuestion
);
router.post(
  "/:id/attempt",
  validate({ params: questionIdParamsSchema, body: attemptQuestionSchema }),
  questionController.attemptQuestion
);

export default router;

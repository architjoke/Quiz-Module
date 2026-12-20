import { Router } from "express";
import * as assessmentController from "../controllers/assessment.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  attemptIdParamsSchema,
  listTestsQuerySchema,
  saveAnswersSchema,
  testIdParamsSchema,
} from "../validators/assessment.validators.js";

/**
 * Mounted at the API root because it serves two resources:
 * `/tests/*` and `/test-attempts/*`.
 */
const router = Router();

router.get(
  "/tests",
  authenticate,
  validate({ query: listTestsQuerySchema }),
  assessmentController.listTests
);
router.get(
  "/tests/:id",
  authenticate,
  validate({ params: testIdParamsSchema }),
  assessmentController.getTest
);
router.post(
  "/tests/:id/start",
  authenticate,
  validate({ params: testIdParamsSchema }),
  assessmentController.startTest
);

router.patch(
  "/test-attempts/:attemptId/answers",
  authenticate,
  validate({ params: attemptIdParamsSchema, body: saveAnswersSchema }),
  assessmentController.saveAnswers
);
router.post(
  "/test-attempts/:attemptId/submit",
  authenticate,
  validate({ params: attemptIdParamsSchema }),
  assessmentController.submitAttempt
);
router.get(
  "/test-attempts/:attemptId/result",
  authenticate,
  validate({ params: attemptIdParamsSchema }),
  assessmentController.getAttemptResult
);

export default router;

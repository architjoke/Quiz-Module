import { Router } from "express";
import * as adminAssessmentController from "../../controllers/admin/assessment.admin.controller.js";
import { validate } from "../../middlewares/validate.js";
import {
  adminListTestsQuerySchema,
  adminTestIdParamsSchema,
  adminTestQuestionParamsSchema,
  attachTestQuestionsSchema,
  createTestSchema,
  updateTestQuestionSchema,
  updateTestSchema,
} from "../../validators/admin.assessment.validators.js";

const router = Router();

router.get(
  "/",
  validate({ query: adminListTestsQuerySchema }),
  adminAssessmentController.listTests
);
router.post(
  "/",
  validate({ body: createTestSchema }),
  adminAssessmentController.createTest
);
router.get(
  "/:testId",
  validate({ params: adminTestIdParamsSchema }),
  adminAssessmentController.getTest
);
router.patch(
  "/:testId",
  validate({ params: adminTestIdParamsSchema, body: updateTestSchema }),
  adminAssessmentController.updateTest
);

router.post(
  "/:testId/questions",
  validate({
    params: adminTestIdParamsSchema,
    body: attachTestQuestionsSchema,
  }),
  adminAssessmentController.attachQuestions
);
router.patch(
  "/:testId/questions/:questionId",
  validate({
    params: adminTestQuestionParamsSchema,
    body: updateTestQuestionSchema,
  }),
  adminAssessmentController.updateTestQuestion
);
router.delete(
  "/:testId/questions/:questionId",
  validate({ params: adminTestQuestionParamsSchema }),
  adminAssessmentController.detachQuestion
);

export default router;

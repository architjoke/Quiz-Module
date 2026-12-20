import { Router } from "express";
import * as adminQuestionController from "../../controllers/admin/question.admin.controller.js";
import { validate } from "../../middlewares/validate.js";
import {
  adminListQuestionsQuerySchema,
  adminQuestionIdParamsSchema,
  createQuestionSchema,
  setQuestionStatusSchema,
  updateQuestionSchema,
} from "../../validators/admin.question.validators.js";

const router = Router();

router.get(
  "/",
  validate({ query: adminListQuestionsQuerySchema }),
  adminQuestionController.listQuestions
);
router.post(
  "/",
  validate({ body: createQuestionSchema }),
  adminQuestionController.createQuestion
);
router.get(
  "/:questionId",
  validate({ params: adminQuestionIdParamsSchema }),
  adminQuestionController.getQuestion
);
router.patch(
  "/:questionId",
  validate({ params: adminQuestionIdParamsSchema, body: updateQuestionSchema }),
  adminQuestionController.updateQuestion
);
router.patch(
  "/:questionId/status",
  validate({
    params: adminQuestionIdParamsSchema,
    body: setQuestionStatusSchema,
  }),
  adminQuestionController.setQuestionStatus
);

export default router;

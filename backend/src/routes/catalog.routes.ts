import { Router } from "express";
import * as catalogController from "../controllers/catalog.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  partIdParamsSchema,
  subjectIdParamsSchema,
  topicIdParamsSchema,
} from "../validators/catalog.validators.js";

const router = Router();

router.get("/parts", authenticate, catalogController.listParts);
router.get(
  "/parts/:partId/subjects",
  authenticate,
  validate({ params: partIdParamsSchema }),
  catalogController.listSubjects
);
router.get(
  "/subjects/:subjectId/topics",
  authenticate,
  validate({ params: subjectIdParamsSchema }),
  catalogController.listTopics
);
router.get(
  "/topics/:topicId/subtopics",
  authenticate,
  validate({ params: topicIdParamsSchema }),
  catalogController.listSubtopics
);

export default router;

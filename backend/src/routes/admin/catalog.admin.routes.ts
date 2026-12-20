import { Router } from "express";
import * as adminCatalogController from "../../controllers/admin/catalog.admin.controller.js";
import { validate } from "../../middlewares/validate.js";
import {
  createPartSchema,
  createSubjectSchema,
  createSubtopicSchema,
  createTopicSchema,
  updatePartSchema,
  updateSubjectSchema,
  updateSubtopicSchema,
  updateTopicSchema,
} from "../../validators/admin.catalog.validators.js";

const router = Router();

router.post(
  "/parts",
  validate({ body: createPartSchema }),
  adminCatalogController.createPart
);
router.patch(
  "/parts/:partId",
  validate({ body: updatePartSchema }),
  adminCatalogController.updatePart
);

router.post(
  "/parts/:partId/subjects",
  validate({ body: createSubjectSchema }),
  adminCatalogController.createSubject
);
router.patch(
  "/subjects/:subjectId",
  validate({ body: updateSubjectSchema }),
  adminCatalogController.updateSubject
);

router.post(
  "/subjects/:subjectId/topics",
  validate({ body: createTopicSchema }),
  adminCatalogController.createTopic
);
router.patch(
  "/topics/:topicId",
  validate({ body: updateTopicSchema }),
  adminCatalogController.updateTopic
);

router.post(
  "/topics/:topicId/subtopics",
  validate({ body: createSubtopicSchema }),
  adminCatalogController.createSubtopic
);
router.patch(
  "/subtopics/:subtopicId",
  validate({ body: updateSubtopicSchema }),
  adminCatalogController.updateSubtopic
);

export default router;

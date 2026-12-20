import { Router } from "express";
import * as dashboardController from "../controllers/dashboard.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  mistakeIdParamsSchema,
  mistakesQuerySchema,
  weakAreasQuerySchema,
} from "../validators/dashboard.validators.js";

const router = Router();

router.use(authenticate);

router.get("/summary", dashboardController.getSummary);
router.get(
  "/weak-areas",
  validate({ query: weakAreasQuerySchema }),
  dashboardController.getWeakAreas
);
router.get(
  "/mistakes",
  validate({ query: mistakesQuerySchema }),
  dashboardController.listMistakes
);
router.post(
  "/mistakes/:mistakeId/resolve",
  validate({ params: mistakeIdParamsSchema }),
  dashboardController.resolveMistake
);
router.post(
  "/mistakes/:mistakeId/retry",
  validate({ params: mistakeIdParamsSchema }),
  dashboardController.retryMistake
);

export default router;

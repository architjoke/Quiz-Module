import { Router } from "express";
import * as revisionController from "../controllers/revision.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import {
  revisionTaskParamsSchema,
  updateRevisionTaskSchema,
} from "../validators/revision.validators.js";

const router = Router();

router.use(authenticate);

router.get("/plan", revisionController.getPlan);
router.post("/plan", revisionController.generatePlan);
router.patch(
  "/tasks/:taskId",
  validate({
    params: revisionTaskParamsSchema,
    body: updateRevisionTaskSchema,
  }),
  revisionController.updateTask
);

export default router;

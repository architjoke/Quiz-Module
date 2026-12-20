import { Router } from "express";
import * as profileController from "../controllers/profile.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import { validate } from "../middlewares/validate.js";
import { updateProfileSchema } from "../validators/profile.validators.js";

const router = Router();

router.get("/", authenticate, profileController.getProfile);
router.patch(
  "/",
  authenticate,
  validate({ body: updateProfileSchema }),
  profileController.updateProfile
);

export default router;

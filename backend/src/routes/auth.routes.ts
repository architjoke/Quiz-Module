import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/authenticate.js";
import {
  authRateLimiter,
  passwordResetRateLimiter,
  refreshRateLimiter,
} from "../middlewares/rateLimit.js";
import { validate } from "../middlewares/validate.js";
import {
  forgotPasswordSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
} from "../validators/auth.validators.js";

const router = Router();

router.post(
  "/register",
  authRateLimiter,
  validate({ body: registerSchema }),
  authController.register
);
router.post(
  "/login",
  authRateLimiter,
  validate({ body: loginSchema }),
  authController.login
);
router.post(
  "/refresh",
  refreshRateLimiter,
  validate({ body: refreshSchema }),
  authController.refresh
);
router.post("/logout", validate({ body: logoutSchema }), authController.logout);
router.post(
  "/forgot-password",
  passwordResetRateLimiter,
  validate({ body: forgotPasswordSchema }),
  authController.forgotPassword
);
router.post(
  "/reset-password",
  passwordResetRateLimiter,
  validate({ body: resetPasswordSchema }),
  authController.resetPassword
);
router.get("/me", authenticate, authController.me);

export default router;

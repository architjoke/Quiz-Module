import { Router } from "express";
import adminRoutes from "./admin/index.js";
import assessmentRoutes from "./assessment.routes.js";
import authRoutes from "./auth.routes.js";
import catalogRoutes from "./catalog.routes.js";
import contentRoutes from "./content.routes.js";
import dashboardRoutes from "./dashboard.routes.js";
import notificationRoutes from "./notification.routes.js";
import profileRoutes from "./profile.routes.js";
import progressRoutes from "./progress.routes.js";
import questionRoutes from "./question.routes.js";
import revisionRoutes from "./revision.routes.js";

/** All routes below are mounted under `/api/v1` by `app.ts`. */
const router = Router();

router.use("/auth", authRoutes);
router.use("/profile", profileRoutes);
router.use("/catalog", catalogRoutes);
router.use("/questions", questionRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/progress", progressRoutes);
router.use("/revision", revisionRoutes);
router.use("/notifications", notificationRoutes);

// Role-gated (ADMIN / PLATFORM_OWNER) CMS endpoints.
router.use("/admin", adminRoutes);

// Content + assessments declare their own top-level resource paths.
router.use(contentRoutes); // /topics/:id/notes|formulas|flashcards
router.use(assessmentRoutes); // /tests, /test-attempts

export default router;

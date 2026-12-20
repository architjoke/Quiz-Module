import { Router } from "express";
import { ROLES } from "../../config/constants.js";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import assessmentAdminRoutes from "./assessment.admin.routes.js";
import catalogAdminRoutes from "./catalog.admin.routes.js";
import contentAdminRoutes from "./content.admin.routes.js";
import questionAdminRoutes from "./question.admin.routes.js";
import usersAdminRoutes from "./users.admin.routes.js";

/**
 * All `/admin` routes require authentication and ADMIN or PLATFORM_OWNER.
 * Individual handlers still re-check ownership of elevated actions (e.g. role changes).
 */
const router = Router();

router.use(authenticate);
router.use(authorize(ROLES.ADMIN, ROLES.PLATFORM_OWNER));

router.use("/catalog", catalogAdminRoutes);
router.use("/content", contentAdminRoutes);
router.use("/questions", questionAdminRoutes);
router.use("/tests", assessmentAdminRoutes);
router.use("/users", usersAdminRoutes);

export default router;

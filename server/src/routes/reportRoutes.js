import express from "express";
import { billing, sendWeekly, weekly } from "../controllers/reportController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { DASHBOARD_ROLES } from "../constants.js";

const router = express.Router();

router.use(requireAuth, requireRole(DASHBOARD_ROLES.ADMIN, DASHBOARD_ROLES.SUPER_ADMIN));
router.get("/billing", billing);
router.get("/weekly", weekly);
router.post("/weekly/send", sendWeekly);

export default router;

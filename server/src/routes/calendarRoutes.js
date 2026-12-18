import express from "express";
import { month } from "../controllers/calendarController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { DASHBOARD_ROLES } from "../constants.js";

const router = express.Router();

router.use(requireAuth, requireRole(DASHBOARD_ROLES.ADMIN, DASHBOARD_ROLES.SUPER_ADMIN));
router.get("/", month);

export default router;

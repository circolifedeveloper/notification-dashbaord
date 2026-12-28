import express from "express";
import { detail, list, stats, sync } from "../controllers/zohoCampaignController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { DASHBOARD_ROLES } from "../constants.js";

const router = express.Router();

router.use(requireAuth, requireRole(DASHBOARD_ROLES.ADMIN, DASHBOARD_ROLES.SUPER_ADMIN));

router.get("/stats", stats);
router.post("/sync", sync);
router.get("/", list);
router.get("/:campaignId", detail);

export default router;

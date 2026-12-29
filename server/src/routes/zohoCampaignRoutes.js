import express from "express";
import {
    approveCampaign,
    createCampaign,
    createOptions,
    detail,
    list,
    listPending,
    rejectCampaign,
    stats,
    sync,
} from "../controllers/zohoCampaignController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { DASHBOARD_ROLES } from "../constants.js";

const router = express.Router();
const superAdminOnly = requireRole(DASHBOARD_ROLES.SUPER_ADMIN);

router.use(requireAuth, requireRole(DASHBOARD_ROLES.ADMIN, DASHBOARD_ROLES.SUPER_ADMIN));

router.get("/stats", stats);
router.post("/sync", sync);
router.get("/create-options", createOptions);
router.get("/campaigns/pending", listPending);
router.post("/campaigns", createCampaign);
router.post("/campaigns/:campaignId/approve", superAdminOnly, approveCampaign);
router.post("/campaigns/:campaignId/reject", superAdminOnly, rejectCampaign);
router.get("/", list);
router.get("/:campaignId", detail);

export default router;

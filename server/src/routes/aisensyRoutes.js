import express from "express";
import {
    approveCampaign,
    createCampaign,
    createTemplate,
    detail,
    dismissTemplateNotice,
    getTemplate,
    list,
    listPending,
    listTemplateNotices,
    listTemplates,
    previewCsv,
    rejectCampaign,
    stats,
    sync,
} from "../controllers/aisensyController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { csvFile } from "../middleware/csvUpload.js";
import { DASHBOARD_ROLES } from "../constants.js";

const router = express.Router();
const superAdminOnly = requireRole(DASHBOARD_ROLES.SUPER_ADMIN);

router.use(requireAuth, requireRole(DASHBOARD_ROLES.ADMIN, DASHBOARD_ROLES.SUPER_ADMIN));

router.get("/stats", stats);
router.post("/sync", sync);
router.get("/templates", listTemplates);
router.post("/templates", createTemplate);
router.get("/templates/notices", listTemplateNotices);
router.post("/templates/notices/:templateId/dismiss", dismissTemplateNotice);
router.get("/templates/:templateId", getTemplate);
router.get("/campaigns/pending", listPending);
router.post("/campaigns/preview-csv", csvFile, previewCsv);
router.post("/campaigns", csvFile, createCampaign);
router.post("/campaigns/:campaignId/approve", superAdminOnly, approveCampaign);
router.post("/campaigns/:campaignId/reject", superAdminOnly, rejectCampaign);
router.get("/", list);
router.get("/:campaignId", detail);

export default router;

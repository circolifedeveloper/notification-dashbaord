import * as zohoCampaignService from "../services/zohoCampaignService.js";
import * as emailCampaignService from "../services/emailCampaignService.js";
import { badRequest, conflict } from "../utils/httpError.js";

export async function stats(req, res) {
    const data = await zohoCampaignService.getZohoStats();
    res.json({ success: true, data });
}

export async function list(req, res) {
    const data = await zohoCampaignService.listZohoCampaigns(req.query);
    res.json({ success: true, data });
}

export async function detail(req, res) {
    const campaignId = String(req.params.campaignId || "");
    if (!/^[a-zA-Z0-9]{16,80}$/.test(campaignId)) throw badRequest("Invalid campaign");
    const data = await zohoCampaignService.getZohoCampaign(campaignId);
    res.json({ success: true, data });
}

export async function sync(req, res) {
    const result = await zohoCampaignService.syncZohoCampaigns();
    if (result?.skipped && result.reason === "not_configured") {
        throw badRequest("Email stats are not configured");
    }
    if (result?.skipped && result.reason === "in_progress") {
        throw conflict("A refresh is already running");
    }
    res.json({ success: true, message: "Email campaigns updated", data: result });
}

export async function createOptions(req, res) {
    const data = await emailCampaignService.listCreateOptions();
    res.json({ success: true, data });
}

export async function createCampaign(req, res) {
    const data = await emailCampaignService.createEmailCampaign(req.user, req.body);
    res.status(201).json({ success: true, message: "Email campaign submitted for approval", data });
}

export async function listPending(req, res) {
    const data = await emailCampaignService.listPendingEmailCampaigns();
    res.json({ success: true, data });
}

export async function approveCampaign(req, res) {
    const data = await emailCampaignService.approveEmailCampaign(req.user, String(req.params.campaignId || ""));
    const message = data?.status === "SCHEDULED" ? "Email campaign approved and scheduled" : "Email campaign approved and send started";
    res.json({ success: true, message, data });
}

export async function rejectCampaign(req, res) {
    const data = await emailCampaignService.rejectEmailCampaign(req.user, String(req.params.campaignId || ""), req.body?.reason);
    res.json({ success: true, message: "Email campaign rejected", data });
}

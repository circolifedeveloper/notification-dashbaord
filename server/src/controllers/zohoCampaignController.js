import * as zohoCampaignService from "../services/zohoCampaignService.js";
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

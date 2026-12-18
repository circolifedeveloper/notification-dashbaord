import * as aisensyService from "../services/aisensyService.js";
import { badRequest, conflict } from "../utils/httpError.js";

export async function stats(req, res) {
    const data = await aisensyService.getAisensyStats();
    res.json({ success: true, data });
}

export async function list(req, res) {
    const data = await aisensyService.listAisensyCampaigns(req.query);
    res.json({ success: true, data });
}

export async function detail(req, res) {
    const campaignId = String(req.params.campaignId || "");
    if (!/^[a-fA-F0-9]{16,32}$/.test(campaignId)) throw badRequest("Invalid campaign");
    const data = await aisensyService.getAisensyCampaign(campaignId);
    res.json({ success: true, data });
}

export async function sync(req, res) {
    const result = await aisensyService.syncAisensyBroadcasts();
    if (result?.skipped && result.reason === "not_configured") {
        throw badRequest("WhatsApp stats are not configured");
    }
    if (result?.skipped && result.reason === "in_progress") {
        throw conflict("A refresh is already running");
    }
    res.json({ success: true, message: "WhatsApp campaigns updated", data: result });
}

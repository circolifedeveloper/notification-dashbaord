import * as aisensyService from "../services/aisensyService.js";
import * as whatsappCampaignService from "../services/whatsappCampaignService.js";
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

export async function listTemplates(req, res) {
    const data = await whatsappCampaignService.listTemplates(req.user, req.query);
    res.json({ success: true, data });
}

export async function listTemplateNotices(req, res) {
    const data = await whatsappCampaignService.listTemplateNotices(req.user);
    res.json({ success: true, data });
}

export async function dismissTemplateNotice(req, res) {
    const data = await whatsappCampaignService.dismissTemplateNotice(
        req.user,
        String(req.params.templateId || ""),
        req.body?.status
    );
    res.json({ success: true, data });
}

export async function getTemplate(req, res) {
    const data = await whatsappCampaignService.getTemplate(String(req.params.templateId || ""));
    res.json({ success: true, data });
}

export async function createTemplate(req, res) {
    const data = await whatsappCampaignService.createTemplate(req.user, req.body);
    res.status(201).json({ success: true, message: "Template submitted for approval", data });
}

export async function previewCsv(req, res) {
    const data = await whatsappCampaignService.previewCsv(req);
    res.json({ success: true, data });
}

export async function createCampaign(req, res) {
    const data = await whatsappCampaignService.createCampaign(req.user, req);
    res.status(201).json({ success: true, message: "WhatsApp campaign submitted for approval", data });
}

export async function listPending(req, res) {
    const data = await whatsappCampaignService.listPendingCampaigns();
    res.json({ success: true, data });
}

export async function approveCampaign(req, res) {
    const data = await whatsappCampaignService.approveCampaign(req.user, String(req.params.campaignId || ""));
    const message =
        data?.status === "SCHEDULED" ? "WhatsApp campaign approved and scheduled" : "WhatsApp campaign approved and send started";
    res.json({ success: true, message, data });
}

export async function rejectCampaign(req, res) {
    const data = await whatsappCampaignService.rejectCampaign(req.user, String(req.params.campaignId || ""), req.body?.reason);
    res.json({ success: true, message: "WhatsApp campaign rejected", data });
}

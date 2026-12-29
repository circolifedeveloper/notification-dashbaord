import mongoose from "mongoose";
import AisensyData from "../models/AisensyData.js";
import DashboardUser from "../models/DashboardUser.js";
import { DASHBOARD_ROLES } from "../constants.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { inspectCsv } from "../utils/whatsappCsv.js";
import { withWhatsAppPrice } from "../utils/campaignPricing.js";
import { assertMediaLasts, needsMedia, parseMediaUrl } from "../utils/whatsappMedia.js";
import {
    createApiCampaign,
    findApprovedTemplate,
    getWaTemplate,
    isAisensyConfigured,
    listWaTemplates,
    mapPool,
    refreshCampaignAnalytics,
    sendCampaignMessage,
    submitWaTemplate,
    upsertContact,
} from "./aisensyService.js";

const TEMPLATE_NAME = /^[a-z0-9_]+$/;
const TEMPLATE_CATEGORIES = ["UTILITY", "MARKETING", "AUTHENTICATION", "TRANSACTIONAL", "OTP"];
const TEMPLATE_TYPES = ["TEXT", "IMAGE", "VIDEO", "FILE"];
const TEMPLATE_LANGUAGES = ["English", "English (US)", "Hindi"];
const MAX_CSV_ROWS = 500;
const SEND_CONCURRENCY = 3;
const MAX_CSV_BYTES = 1024 * 1024;

function asHttpError(error, fallback) {
    if (error?.status === 400 || error?.statusCode === 400) return badRequest(error.message || fallback);
    return badRequest(error?.message || fallback);
}

function requireAisensy() {
    if (!isAisensyConfigured()) throw badRequest("WhatsApp is not configured");
}

function actor(user) {
    return {
        id: String(user._id),
        name: user.name || "",
        email: user.email || "",
    };
}

function publicCampaign(doc) {
    if (!doc) return null;
    const campaign = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
    delete campaign.recipients;
    return withWhatsAppPrice(campaign);
}

function snapshotTemplate(template) {
    return {
        name: template.name,
        language: template.language,
        category: template.category,
        headerType: template.headerType,
        headerText: template.headerText,
        headerMediaUrl: template.headerMediaUrl,
        body: template.sampleText || template.body,
        footer: template.footer,
        buttons: template.buttons || [],
    };
}

function parseScheduledAt(value) {
    if (value == null || value === "") return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw badRequest("Schedule time must be a valid date");
    if (date.getTime() < Date.now() - 60 * 1000) throw badRequest("Schedule time must be in the future");
    return date;
}

function isFutureSchedule(scheduledAt) {
    return Boolean(scheduledAt) && new Date(scheduledAt).getTime() > Date.now();
}

function uniqueAisensyCampaignName(campaign) {
    const suffix = String(campaign._id || campaign.campaignId || "")
        .replace(/[^a-fA-F0-9]/g, "")
        .slice(-8);
    const base = String(campaign.name || "campaign")
        .trim()
        .replace(/\s+/g, "_")
        .slice(0, 180);
    return `${base}_${suffix || Date.now()}`.slice(0, 200);
}

function sendFailure(reason) {
    return [{ code: "", reason: String(reason || "Send failed").slice(0, 300), count: 1 }];
}

function csvTextFromRequest(req) {
    if (req.file?.buffer) {
        if (req.file.size > MAX_CSV_BYTES) throw badRequest("CSV file must be 1 MB or smaller");
        return req.file.buffer.toString("utf8");
    }
    if (typeof req.body?.csv === "string") return req.body.csv;
    throw badRequest("Upload a CSV file");
}

function wantsMine(query = {}) {
    const value = String(query.mine || "")
        .trim()
        .toLowerCase();
    return value === "1" || value === "true" || value === "yes";
}

export async function listTemplates(user, query = {}) {
    requireAisensy();
    try {
        const items = await listWaTemplates();
        const status = String(query.status || "")
            .trim()
            .toUpperCase();
        let filtered = status ? items.filter((item) => item.status === status) : items;
        if (wantsMine(query)) {
            const owned = new Set((user?.whatsappTemplateIds || []).map((id) => String(id)));
            filtered = filtered.filter((item) => owned.has(String(item.id)));
        }
        return { items: filtered, total: filtered.length, configured: true };
    } catch (error) {
        throw asHttpError(error, "Could not load WhatsApp templates");
    }
}

export async function getTemplate(templateId) {
    requireAisensy();
    if (!/^[a-fA-F0-9]{16,32}$/.test(templateId)) throw badRequest("Invalid template");
    try {
        return await getWaTemplate(templateId);
    } catch (error) {
        if (error.status === 404) throw notFound("WhatsApp template not found");
        throw asHttpError(error, "Could not load this template");
    }
}

function normalizeButtons(raw) {
    if (!Array.isArray(raw) || !raw.length) return { messageActionType: "None", callToAction: [], quickReplies: [] };
    const buttons = raw.slice(0, 3).map((button, index) => {
        if (!button || typeof button !== "object") throw badRequest(`Button ${index + 1} is invalid`);
        const type = String(button.type || "")
            .trim()
            .toUpperCase();
        const title = String(button.title || button.button_title || "")
            .trim()
            .slice(0, 25);
        const value = String(button.value || button.button_value || "")
            .trim()
            .slice(0, 2000);
        if (!title) throw badRequest(`Button ${index + 1} needs a title`);
        if (type === "QUICK_REPLY") return { type, title, value: "" };
        if (type === "URL") {
            if (!/^https?:\/\//i.test(value) && !value.includes("{{")) throw badRequest(`Button ${index + 1} needs a URL`);
            return { type: "URL", title, value };
        }
        if (type === "PHONE_NUMBER") {
            if (!value) throw badRequest(`Button ${index + 1} needs a phone number`);
            let digits = value.replace(/\D/g, "");
            if (!value.startsWith("+")) {
                if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
                if (digits.length === 10) digits = `91${digits}`;
            }
            if (!/^[+\d\s()-]+$/.test(value) || !/^[1-9]\d{7,14}$/.test(digits)) {
                throw badRequest(`Button ${index + 1} needs a valid phone number with country code, for example 919876543210`);
            }
            return { type: "PHONE_NUMBER", title, value: digits };
        }
        throw badRequest(`Button ${index + 1} must be a URL, phone number, or quick reply`);
    });

    const quickReplies = buttons.filter((button) => button.type === "QUICK_REPLY").map((button) => button.title);
    const callToAction = buttons
        .filter((button) => button.type !== "QUICK_REPLY")
        .map((button) => ({
            type: button.type === "PHONE_NUMBER" ? "Phone Number" : button.type,
            button_title: button.title,
            button_value: button.value,
        }));
    if (quickReplies.length && callToAction.length) throw badRequest("Use either call-to-action buttons or quick replies");
    if (new Set(callToAction.map((button) => button.type)).size < callToAction.length) {
        throw badRequest("A template can have one URL button and one phone button");
    }
    if (quickReplies.length) return { messageActionType: "QuickReplies", callToAction: [], quickReplies };
    if (callToAction.length) return { messageActionType: "CTA", callToAction, quickReplies: [] };
    return { messageActionType: "None", callToAction: [], quickReplies: [] };
}

export async function createTemplate(user, body = {}) {
    requireAisensy();
    const name = String(body.name || "")
        .trim()
        .toLowerCase();
    const label = String(body.label || body.name || "")
        .trim()
        .slice(0, 200);
    const category = String(body.category || "")
        .trim()
        .toUpperCase();
    const language = String(body.language || "English").trim();
    const type = String(body.type || "TEXT")
        .trim()
        .toUpperCase();
    const text = String(body.body || body.text || "").trim();
    const sampleText = String(body.sampleText || body.sample_text || "").trim();
    const headerText = String(body.headerText || "").trim();
    const footer = String(body.footer || "").trim();

    if (!TEMPLATE_NAME.test(name) || name.length > 512) {
        throw badRequest("Template name can only use lowercase letters, numbers, and underscores");
    }
    if (!label) throw badRequest("Template label is required");
    if (!TEMPLATE_CATEGORIES.includes(category)) throw badRequest("Choose a valid template category");
    if (!TEMPLATE_LANGUAGES.includes(language)) throw badRequest("Choose a valid template language");
    if (!TEMPLATE_TYPES.includes(type)) throw badRequest("Choose a valid template type");
    if (!text) throw badRequest("Template body is required");
    if (text.length > 1024) throw badRequest("Template body must be at most 1024 characters");
    if (!sampleText) throw badRequest("Sample text is required");
    if (type === "TEXT" && headerText.length > 60) throw badRequest("Header text must be at most 60 characters");
    if (footer.length > 60) throw badRequest("Footer must be at most 60 characters");

    const actions = normalizeButtons(body.buttons);
    const payload = {
        label,
        name,
        category,
        language,
        type,
        text,
        sample_text: sampleText,
        message_action_type: actions.messageActionType,
    };
    if (footer) payload.footer_text = footer;
    if (actions.callToAction.length) payload.call_to_action = actions.callToAction;
    if (actions.quickReplies.length) payload.quick_replies = actions.quickReplies;
    // AiSensy's submit API takes only the media `type`; the file itself is attached at send time.
    if (type === "TEXT" && headerText) {
        payload.header_type = "TEXT";
        payload.header_text = headerText;
    }

    try {
        const created = await submitWaTemplate(payload);
        if (!created) throw badRequest("Template was submitted but AiSensy did not return it");
        if (user?._id && created.id) {
            await DashboardUser.updateOne({ _id: user._id }, { $addToSet: { whatsappTemplateIds: String(created.id) } });
        }
        return created;
    } catch (error) {
        if (/sample message doesn't match/i.test(error.message || "")) {
            throw badRequest("Sample text must follow the template body, with each parameter value in square brackets");
        }
        throw asHttpError(error, "Could not submit this template");
    }
}

async function previewFromText(user, csv, templateName) {
    requireAisensy();
    const name = String(templateName || "").trim();
    if (!name) throw badRequest("Choose an approved template");
    const template = await findApprovedTemplate(name);
    if (!template) throw badRequest("Choose an approved WhatsApp template");
    const owned = new Set((user?.whatsappTemplateIds || []).map((id) => String(id)));
    if (!owned.has(String(template.id))) throw badRequest("Choose a template you created");
    const inspected = inspectCsv(csv, { paramCount: template.paramCount });
    if (!inspected.headers.length && inspected.message) throw badRequest(inspected.message);
    if (inspected.totalRows > MAX_CSV_ROWS) throw badRequest(`CSV can have at most ${MAX_CSV_ROWS} rows`);
    if (!inspected.valid.length && inspected.message === "CSV file is empty") throw badRequest("CSV file is empty");
    return {
        template,
        headers: inspected.headers,
        paramColumns: inspected.paramColumns || [],
        validCount: inspected.valid.length,
        invalidCount: inspected.invalid.length,
        duplicateCount: inspected.duplicates.length,
        totalRows: inspected.totalRows || 0,
        sample: inspected.valid.slice(0, 8).map((row) => ({
            line: row.line,
            name: row.name,
            phone: row.phone,
            params: row.params,
        })),
        invalid: inspected.invalid.slice(0, 20),
        ok: inspected.ok,
        message: inspected.message,
        rows: inspected.valid,
    };
}

export async function previewCsv(req) {
    const csv = csvTextFromRequest(req);
    const preview = await previewFromText(req.user, csv, req.body?.templateName || req.body?.template_name);
    const { rows, ...data } = preview;
    return data;
}

function assertCampaignMedia(mediaUrl, rows, sendAt) {
    const urls = new Set(rows.map((row) => row.mediaUrl || mediaUrl).filter(Boolean));
    for (const url of urls) assertMediaLasts(url, sendAt);
}

export async function createCampaign(user, req) {
    requireAisensy();
    const name = String(req.body?.name || "")
        .trim()
        .slice(0, 200);
    const templateName = String(req.body?.templateName || req.body?.template_name || "").trim();
    if (!name) throw badRequest("Campaign name is required");
    if (name.includes("/")) throw badRequest("Campaign name cannot contain /");

    const csv = csvTextFromRequest(req);
    const preview = await previewFromText(user, csv, templateName);
    if (!preview.ok) throw badRequest(preview.message || "CSV has invalid or duplicate rows", preview.invalid);
    if (!preview.rows.length) throw badRequest("CSV has no valid rows");

    const scheduledAt = parseScheduledAt(req.body?.scheduledAt);
    const withMedia = needsMedia(preview.template.headerType);
    const mediaUrl = withMedia ? parseMediaUrl(req.body?.mediaUrl) || preview.template.headerMediaUrl : "";
    if (withMedia) {
        const missing = preview.rows.find((row) => !row.mediaUrl && !mediaUrl);
        if (missing) throw badRequest("Add an image for this campaign");
        assertCampaignMedia(mediaUrl, preview.rows, scheduledAt);
    }
    const campaignId = new mongoose.Types.ObjectId().toString();
    const now = new Date();
    const doc = await AisensyData.create({
        campaignId,
        name,
        type: "API",
        status: "PENDING",
        source: "dashboard",
        audienceSize: preview.rows.length,
        submitted: 0,
        templateName: preview.template.name,
        template: { ...snapshotTemplate(preview.template), headerMediaUrl: mediaUrl },
        paramCount: preview.template.paramCount,
        createdBy: actor(user),
        recipients: preview.rows.map((row) => ({
            name: row.name,
            phone: row.phone,
            params: row.params,
            mediaUrl: withMedia ? row.mediaUrl || "" : "",
        })),
        aisensyCreatedAt: now,
        scheduledAt,
        syncedAt: now,
    });
    return publicCampaign(doc);
}

export async function listPendingCampaigns() {
    const items = await AisensyData.find({ source: "dashboard", status: "PENDING" })
        .select("campaignId name type status audienceSize templateName template createdBy aisensyCreatedAt scheduledAt delivered")
        .sort({ aisensyCreatedAt: -1 })
        .limit(50)
        .lean();
    return { items: items.map(withWhatsAppPrice), total: items.length };
}

async function loadDashboardCampaign(campaignId, { withRecipients = false } = {}) {
    if (!/^[a-fA-F0-9]{16,32}$/.test(campaignId)) throw badRequest("Invalid campaign");
    const query = AisensyData.findOne({ campaignId, source: "dashboard" });
    if (withRecipients) query.select("+recipients");
    const campaign = await query;
    if (!campaign) throw notFound("WhatsApp campaign not found");
    return campaign;
}

async function sendRows(campaign, recipients, campaignName) {
    const failures = new Map();
    let submitted = 0;
    let failed = 0;

    await mapPool(recipients, SEND_CONCURRENCY, async (row) => {
        try {
            await upsertContact({ name: row.name, phone: row.phone });
            await sendCampaignMessage({
                campaignName,
                name: row.name,
                phone: row.phone,
                templateParams: row.params,
                mediaUrl: row.mediaUrl || campaign.template?.headerMediaUrl || "",
            });
            submitted += 1;
        } catch (error) {
            failed += 1;
            const reason = String(error.message || "Send failed").slice(0, 300);
            const key = `\n${reason}`;
            failures.set(key, (failures.get(key) || 0) + 1);
        }
    });

    return {
        submitted,
        failed,
        failures: [...failures.entries()].map(([key, count]) => {
            const [, reason] = key.split("\n");
            return { code: "", reason, count };
        }),
    };
}

async function sendClaimedCampaign(claimed) {
    const recipients = Array.isArray(claimed.recipients) ? claimed.recipients : [];
    if (!recipients.length) {
        await AisensyData.updateOne(
            { _id: claimed._id },
            {
                $set: { status: "FAILED", failures: sendFailure("This campaign has no recipients left to send"), syncedAt: new Date() },
                $unset: { recipients: 1 },
            }
        );
        throw badRequest("This campaign has no recipients left to send");
    }

    try {
        const template = await findApprovedTemplate(claimed.templateName);
        if (!template) throw badRequest("The selected template is no longer approved");

        const apiName = uniqueAisensyCampaignName(claimed);
        const created = await createApiCampaign({
            campaignName: apiName,
            templateName: claimed.templateName,
        });
        const apiId = String(created?.id || created?.campaign_id || "").trim();
        if (!apiId) throw badRequest("AiSensy did not return an API campaign id");
        if (String(created?.status || "").toUpperCase() !== "LIVE") {
            throw badRequest("API campaign must be LIVE before messages can be sent");
        }

        claimed.campaignId = apiId;
        claimed.aisensyCampaignName = apiName;
        claimed.aisensyCreatedAt = created.created_at ? new Date(created.created_at) : new Date();
        await claimed.save();

        const result = await sendRows(claimed, recipients, apiName);
        const status = result.submitted ? "LIVE" : "FAILED";
        const syncedAt = new Date();
        await AisensyData.updateOne(
            { _id: claimed._id },
            {
                $set: {
                    campaignId: apiId,
                    aisensyCampaignName: apiName,
                    submitted: result.submitted,
                    failed: result.failed,
                    sent: result.submitted,
                    failures: result.failures,
                    status,
                    syncedAt,
                    aisensyCreatedAt: claimed.aisensyCreatedAt,
                },
                $unset: { recipients: 1 },
            }
        );
        await refreshCampaignAnalytics(apiId);
        return publicCampaign(await AisensyData.findById(claimed._id).lean());
    } catch (error) {
        await AisensyData.updateOne(
            { _id: claimed._id },
            {
                $set: {
                    status: "FAILED",
                    failures: sendFailure(error.message || "Could not send this WhatsApp campaign"),
                    syncedAt: new Date(),
                },
                $unset: { recipients: 1 },
            }
        );
        throw asHttpError(error, "Could not send this WhatsApp campaign");
    }
}

export async function approveCampaign(user, campaignId) {
    if (user.role !== DASHBOARD_ROLES.SUPER_ADMIN) throw forbidden();
    requireAisensy();

    const pending = await AisensyData.findOne({ campaignId, source: "dashboard", status: "PENDING" }).select("+recipients");
    if (!pending) {
        const existing = await AisensyData.findOne({ campaignId, source: "dashboard" }).lean();
        if (!existing) throw notFound("WhatsApp campaign not found");
        throw conflict("This WhatsApp campaign is no longer pending");
    }

    // Checked before claiming so an expired image leaves the campaign pending.
    assertCampaignMedia(pending.template?.headerMediaUrl, pending.recipients || [], pending.scheduledAt);

    if (isFutureSchedule(pending.scheduledAt)) {
        const scheduled = await AisensyData.findOneAndUpdate(
            { _id: pending._id, source: "dashboard", status: "PENDING" },
            { $set: { status: "SCHEDULED", syncedAt: new Date() } },
            { returnDocument: "after" }
        );
        if (!scheduled) throw conflict("This WhatsApp campaign is no longer pending");
        return publicCampaign(scheduled);
    }

    const claimed = await AisensyData.findOneAndUpdate(
        { _id: pending._id, source: "dashboard", status: "PENDING" },
        { $set: { status: "SENDING", syncedAt: new Date() } },
        { returnDocument: "after" }
    ).select("+recipients");
    if (!claimed) throw conflict("This WhatsApp campaign is no longer pending");
    return sendClaimedCampaign(claimed);
}

export async function dispatchDueWhatsAppCampaigns() {
    if (!isAisensyConfigured()) return;
    const due = await AisensyData.find({
        source: "dashboard",
        status: "SCHEDULED",
        scheduledAt: { $lte: new Date() },
    })
        .select("_id")
        .sort({ scheduledAt: 1 })
        .limit(5)
        .lean();

    for (const { _id } of due) {
        const claimed = await AisensyData.findOneAndUpdate(
            { _id, source: "dashboard", status: "SCHEDULED", scheduledAt: { $lte: new Date() } },
            { $set: { status: "SENDING", syncedAt: new Date() } },
            { returnDocument: "after" }
        ).select("+recipients");
        if (!claimed) continue;
        try {
            await sendClaimedCampaign(claimed);
        } catch (error) {
            console.error(`[Scheduler] WhatsApp campaign ${_id} failed:`, error.message);
        }
    }
}

export async function failInterruptedWhatsAppSends() {
    const result = await AisensyData.updateMany(
        { source: "dashboard", status: "SENDING" },
        { $set: { status: "FAILED", syncedAt: new Date() }, $unset: { recipients: 1 } }
    );
    if (result.modifiedCount) {
        console.warn(`[Scheduler] Marked ${result.modifiedCount} interrupted WhatsApp campaign(s) as failed`);
    }
}

export async function rejectCampaign(user, campaignId, reason) {
    if (user.role !== DASHBOARD_ROLES.SUPER_ADMIN) throw forbidden();
    const text = String(reason || "").trim();
    if (text.length < 3) throw badRequest("Please write a reason (at least 3 characters)");
    if (text.length > 1000) throw badRequest("Reason must be at most 1000 characters");

    const updated = await AisensyData.findOneAndUpdate(
        { campaignId, source: "dashboard", status: "PENDING" },
        {
            $set: { status: "REJECTED", rejectionReason: text, syncedAt: new Date() },
            $unset: { recipients: 1 },
        },
        { returnDocument: "after" }
    );
    if (!updated) {
        const existing = await AisensyData.findOne({ campaignId, source: "dashboard" }).lean();
        if (!existing) throw notFound("WhatsApp campaign not found");
        throw conflict("This WhatsApp campaign is no longer pending");
    }
    return publicCampaign(updated);
}

function noticeKey(id, status) {
    return `${String(id)}:${String(status || "").toUpperCase()}`;
}

export async function listTemplateNotices(user) {
    requireAisensy();
    const { items } = await listTemplates(user, { mine: 1 });
    const stored = Array.isArray(user.whatsappTemplateNotices) ? user.whatsappTemplateNotices : [];
    const hidden = new Set(
        stored.filter((notice) => notice.shown || notice.dismissed).map((notice) => noticeKey(notice.id, notice.status))
    );
    const notices = items
        .filter((item) => item.status === "APPROVED" || item.status === "REJECTED")
        .filter((item) => !hidden.has(noticeKey(item.id, item.status)))
        .map((item) => ({
            id: item.id,
            name: item.name,
            status: item.status,
            rejectedReason: item.rejectedReason || "",
        }));

    if (notices.length && user?._id) {
        const next = stored.map((notice) => ({
            id: String(notice.id),
            status: String(notice.status || "").toUpperCase(),
            shown: Boolean(notice.shown),
            dismissed: Boolean(notice.dismissed),
        }));
        for (const notice of notices) {
            const key = noticeKey(notice.id, notice.status);
            const index = next.findIndex((item) => noticeKey(item.id, item.status) === key);
            if (index >= 0) next[index] = { ...next[index], shown: true };
            else next.push({ id: String(notice.id), status: notice.status, shown: true, dismissed: false });
        }
        await DashboardUser.updateOne({ _id: user._id }, { $set: { whatsappTemplateNotices: next } });
    }

    return { items: notices };
}

export async function dismissTemplateNotice(user, templateId, status) {
    if (!/^[a-fA-F0-9]{16,32}$/.test(templateId)) throw badRequest("Invalid template");
    const nextStatus = String(status || "")
        .trim()
        .toUpperCase();
    if (nextStatus !== "APPROVED" && nextStatus !== "REJECTED") throw badRequest("Choose a valid template status");

    const stored = Array.isArray(user.whatsappTemplateNotices) ? user.whatsappTemplateNotices : [];
    const next = stored.map((notice) => ({
        id: String(notice.id),
        status: String(notice.status || "").toUpperCase(),
        shown: Boolean(notice.shown),
        dismissed: Boolean(notice.dismissed),
    }));
    const key = noticeKey(templateId, nextStatus);
    const index = next.findIndex((item) => noticeKey(item.id, item.status) === key);
    if (index >= 0) next[index] = { ...next[index], shown: true, dismissed: true };
    else next.push({ id: String(templateId), status: nextStatus, shown: true, dismissed: true });
    await DashboardUser.updateOne({ _id: user._id }, { $set: { whatsappTemplateNotices: next } });
    return { id: templateId, status: nextStatus, dismissed: true };
}

export { loadDashboardCampaign };

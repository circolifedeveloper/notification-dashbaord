import env from "../config/env.js";
import AisensyData from "../models/AisensyData.js";
import { notFound } from "../utils/httpError.js";
import { parsePagination } from "../utils/validation.js";
import { sumWhatsAppCost, withWhatsAppPrice } from "../utils/campaignPricing.js";
import { mediaFilename } from "../utils/whatsappMedia.js";

const API_BASE = "https://apis.aisensy.com/project-apis/v1";
const PAGE_SIZE = 100;
const MAX_PAGES = 30;
const ANALYTICS_CONCURRENCY = 4;
const FAILURE_PAGE_SIZE = 100;
const MAX_FAILURE_PAGES = 20;
const REQUEST_TIMEOUT_MS = 20000;

const STATUS_KEYS = ["PENDING", "REJECTED", "SCHEDULED", "SENDING", "LIVE", "SENT", "PAUSED", "STOPPED", "FAILED"];
const ANALYTICS_STATUSES = new Set(["SENDING", "LIVE", "SENT", "PAUSED", "STOPPED", "FAILED"]);

const COUNT_KEYS = {
    sent: ["sentChatCount", "sent", "sent_count", "sentCount", "sent_chat_count"],
    delivered: ["deliveredChatcount", "deliveredChatCount", "delivered", "delivered_count", "deliveredCount", "delivered_chat_count"],
    read: ["readChatCount", "read", "read_count", "readCount", "read_chat_count"],
    failed: ["failedChatCount", "failed", "failed_count", "failedCount", "failed_chat_count"],
};

let syncing = false;
let warnedMissingConfig = false;

export function isAisensyConfigured() {
    return Boolean(env.aisensy.projectId && env.aisensy.apiPwd);
}

function firstString(...values) {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) return value.trim();
        if (typeof value === "number" && Number.isFinite(value)) return String(value);
    }
    return "";
}

function num(...values) {
    for (const value of values) {
        if (value == null || value === "" || typeof value === "object") continue;
        const parsed = Number(value);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    return 0;
}

function toDate(value) {
    if (value == null || value === "") return null;
    if (typeof value === "string" && /^\d+$/.test(value.trim())) value = Number(value.trim());
    if (typeof value === "string") {
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    const ms = typeof value === "number" && value > 0 && value < 1e12 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
}

function httpsUrl(value) {
    const url = firstString(value);
    return url.startsWith("https://") ? url.slice(0, 2000) : "";
}

function dayKey(value) {
    const date = toDate(value);
    if (!date) return "";
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);
}

function templateSnapshot(raw) {
    const messagePayload = raw.message_payload && typeof raw.message_payload === "object" ? raw.message_payload : {};
    const template = messagePayload.template && typeof messagePayload.template === "object" ? messagePayload.template : {};
    const header = template.header && typeof template.header === "object" ? template.header : {};
    const buttons = Array.isArray(template.buttons) ? template.buttons : [];
    return {
        name: firstString(template.name, template.label).slice(0, 200),
        language: firstString(template.language).slice(0, 32),
        category: firstString(template.category).slice(0, 40),
        headerType: firstString(header.type, template.type).toUpperCase().slice(0, 32),
        headerText: firstString(header.text).slice(0, 300),
        headerMediaUrl: httpsUrl(messagePayload.media?.url) || httpsUrl(header.media_url),
        body: firstString(template.sample_text, template.text).slice(0, 4000),
        footer: firstString(template.footer).slice(0, 200),
        buttons: buttons
            .slice(0, 3)
            .map((button) => {
                const type = firstString(button?.type).toUpperCase().slice(0, 32);
                return {
                    type,
                    title: firstString(button?.button_title, button?.title, button?.text).slice(0, 40),
                    value: type === "URL" ? httpsUrl(button?.button_value || button?.url) : "",
                };
            })
            .filter((button) => button.title),
    };
}

function templateNameOf(raw) {
    const template = raw.template && typeof raw.template === "object" ? raw.template : {};
    const payload = raw.payload && typeof raw.payload === "object" ? raw.payload : {};
    const payloadTemplate = payload.template && typeof payload.template === "object" ? payload.template : {};
    const messagePayload = raw.message_payload && typeof raw.message_payload === "object" ? raw.message_payload : {};
    const messageTemplate = messagePayload.template && typeof messagePayload.template === "object" ? messagePayload.template : {};
    return firstString(
        raw.template_name,
        raw.templateName,
        template.name,
        template.template_name,
        payloadTemplate.name,
        messageTemplate.name
    );
}

/** Keep broadcast campaigns only. API campaigns return null and are not stored. */
export function normalizeCampaign(raw) {
    if (!raw || typeof raw !== "object") return null;
    const type = firstString(raw.type, raw.campaign_type, raw.campaignType).toUpperCase();
    if (type && type !== "BROADCAST") return null;

    const campaignId = firstString(raw.id, raw._id, raw.campaign_id, raw.campaignId);
    if (!campaignId) return null;

    return {
        campaignId,
        name: firstString(raw.name, raw.campaign_name, raw.campaignName).slice(0, 200) || "Untitled broadcast",
        type: "BROADCAST",
        status: firstString(raw.status, raw.campaign_status).toUpperCase().slice(0, 32) || "UNKNOWN",
        audienceSize: num(raw.audience_size, raw.audienceSize, raw.audience_count, raw.audienceCount),
        submitted: num(raw.submitted, raw.submitted_count, raw.submittedCount, raw.submitted_size),
        templateName: templateNameOf(raw).slice(0, 200),
        template: templateSnapshot(raw),
        aisensyCreatedAt: toDate(raw.created_at ?? raw.createdAt ?? raw.created_on),
        scheduledAt: toDate(
            raw.scheduled_at ??
                raw.scheduledAt ??
                raw.schedule_time ??
                raw.scheduleTime ??
                raw.scheduled_time ??
                raw.scheduledTime ??
                raw.send_at ??
                raw.sendAt
        ),
    };
}

function objectCounts(row) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return null;
    const counts = { sent: 0, delivered: 0, read: 0, failed: 0 };
    let found = false;
    for (const [name, keys] of Object.entries(COUNT_KEYS)) {
        for (const key of keys) {
            if (row[key] == null || row[key] === "" || typeof row[key] === "object") continue;
            const parsed = Number(row[key]);
            if (!Number.isFinite(parsed) || parsed < 0) continue;
            counts[name] = parsed;
            found = true;
            break;
        }
    }
    return found ? counts : null;
}

function sumCounts(rows) {
    const total = { sent: 0, delivered: 0, read: 0, failed: 0 };
    for (const row of rows) {
        const counts = objectCounts(row);
        if (!counts) continue;
        total.sent += counts.sent;
        total.delivered += counts.delivered;
        total.read += counts.read;
        total.failed += counts.failed;
    }
    return total;
}

function dailyFromChats(chats) {
    return chats
        .map((row) => {
            const counts = objectCounts(row);
            const date = dayKey(row?.dayDate || row?.date);
            if (!counts || !date) return null;
            return { date, ...counts };
        })
        .filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date));
}

/** Sum daily sent / delivered / read / failed rows. Falls back to a single totals object. */
export function extractAnalytics(payload) {
    if (Array.isArray(payload?.chats) && payload.chats.length) {
        const daily = dailyFromChats(payload.chats);
        if (daily.length) return { ...sumCounts(daily), daily };
    }

    const rows = [];
    const objects = [];
    const visit = (node, depth) => {
        if (!node || depth > 5) return;
        if (Array.isArray(node)) {
            const counted = node.filter((item) => objectCounts(item));
            if (counted.length) rows.push(...counted);
            else node.forEach((item) => visit(item, depth + 1));
            return;
        }
        if (typeof node === "object") {
            if (objectCounts(node)) objects.push(node);
            for (const value of Object.values(node)) visit(value, depth + 1);
        }
    };
    visit(payload, 0);
    if (rows.length) return { ...sumCounts(rows), daily: [] };
    if (objects.length) return { ...objectCounts(objects[0]), daily: [] };
    return null;
}

function campaignRows(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== "object") return [];
    for (const key of ["campaigns", "data", "items", "results"]) {
        const value = payload[key];
        if (Array.isArray(value)) return value;
        if (value && Array.isArray(value.campaigns)) return value.campaigns;
        if (value && Array.isArray(value.items)) return value.items;
    }
    return [];
}

async function aisensyRequest(path, { method = "GET", body } = {}) {
    const url = `${API_BASE}/project/${encodeURIComponent(env.aisensy.projectId)}${path}`;
    const response = await fetch(url, {
        method,
        headers: {
            Accept: "application/json",
            "X-AiSensy-Project-API-Pwd": env.aisensy.apiPwd,
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
    let payload = null;
    try {
        payload = text ? JSON.parse(text) : null;
    } catch {
        payload = null;
    }
    if (!response.ok) {
        const message = firstString(payload?.message, payload?.error, text).slice(0, 300) || `HTTP ${response.status}`;
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }
    return payload;
}

function aisensyPost(path, body) {
    return aisensyRequest(path, { method: "POST", body });
}

function aisensyGet(path) {
    return aisensyRequest(path);
}

async function mapPool(items, limit, fn) {
    const results = new Array(items.length);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) {
            const index = cursor;
            cursor += 1;
            results[index] = await fn(items[index]);
        }
    });
    await Promise.all(workers);
    return results;
}

async function listBroadcastPage(skip) {
    const payload = await aisensyPost("/campaigns", {
        campaignType: "BROADCAST",
        skip,
        limit: PAGE_SIZE,
    });
    return campaignRows(payload);
}

async function analyticsFor(campaignId) {
    const payload = await aisensyPost(`/campaign/analytics/${encodeURIComponent(campaignId)}`, {});
    return extractAnalytics(payload);
}

async function failureReasons(campaignId) {
    const totals = new Map();
    let after = "";
    for (let page = 0; page < MAX_FAILURE_PAGES; page += 1) {
        const query = new URLSearchParams({ category: "FAILED", limit: String(FAILURE_PAGE_SIZE) });
        if (after) query.set("after", after);
        const payload = await aisensyGet(`/campaign/audience/${encodeURIComponent(campaignId)}?${query}`);
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        for (const row of rows) {
            const failure = row?.failurePayload && typeof row.failurePayload === "object" ? row.failurePayload : {};
            const code = firstString(failure.code).slice(0, 20);
            const reason = firstString(failure.reason, failure.message).slice(0, 300) || "Unknown failure";
            const key = `${code}\n${reason}`;
            totals.set(key, (totals.get(key) || 0) + 1);
        }
        const next = firstString(payload?.paging?.cursors?.after);
        if (!next || next === after || rows.length < FAILURE_PAGE_SIZE) break;
        after = next;
    }
    return [...totals.entries()]
        .map(([key, count]) => {
            const [code, reason] = key.split("\n");
            return { code, reason, count };
        })
        .sort((a, b) => b.count - a.count);
}

async function upsertCampaign(campaign, counts, failures) {
    const update = {
        ...campaign,
        syncedAt: new Date(),
    };
    if (counts) {
        update.sent = counts.sent;
        update.delivered = counts.delivered;
        update.read = counts.read;
        update.failed = counts.failed;
        update.daily = counts.daily || [];
    }
    if (failures) update.failures = failures;
    await AisensyData.updateOne({ campaignId: campaign.campaignId }, { $set: update }, { upsert: true });
}

export async function syncAisensyBroadcasts() {
    if (!isAisensyConfigured()) {
        if (!warnedMissingConfig) {
            warnedMissingConfig = true;
            console.warn("[AiSensy] AISENSY_PROJECT_ID or AISENSY_PROJECT_API_PWD is missing; broadcast sync is off");
        }
        return { skipped: true, reason: "not_configured" };
    }
    if (syncing) return { skipped: true, reason: "in_progress" };

    syncing = true;
    let stored = 0;
    let skippedType = 0;
    let analyticsFailed = 0;
    try {
        const campaigns = [];
        for (let page = 0; page < MAX_PAGES; page += 1) {
            const rows = await listBroadcastPage(page * PAGE_SIZE);
            if (!rows.length) break;
            for (const row of rows) {
                const campaign = normalizeCampaign(row);
                if (!campaign) {
                    skippedType += 1;
                    continue;
                }
                campaigns.push(campaign);
            }
            if (rows.length < PAGE_SIZE) break;
        }

        await mapPool(campaigns, ANALYTICS_CONCURRENCY, async (campaign) => {
            let counts = null;
            let failures = null;
            if (ANALYTICS_STATUSES.has(campaign.status)) {
                try {
                    counts = await analyticsFor(campaign.campaignId);
                } catch (error) {
                    analyticsFailed += 1;
                    console.error(`[AiSensy] Analytics failed for ${campaign.campaignId}:`, error.message);
                }
                try {
                    failures = await failureReasons(campaign.campaignId);
                } catch (error) {
                    console.error(`[AiSensy] Failure reasons failed for ${campaign.campaignId}:`, error.message);
                }
            }
            await upsertCampaign(campaign, counts, failures);
            stored += 1;
        });

        const dashboardApi = await AisensyData.find({
            source: "dashboard",
            type: "API",
            status: { $in: [...ANALYTICS_STATUSES] },
        })
            .select("campaignId submitted status")
            .lean();
        await mapPool(dashboardApi, ANALYTICS_CONCURRENCY, async (row) => {
            if (!/^[a-fA-F0-9]{16,32}$/.test(row.campaignId)) return;
            if (row.status === "FAILED" && !row.submitted) return;
            let counts = null;
            let failures = null;
            try {
                counts = await analyticsFor(row.campaignId);
            } catch (error) {
                analyticsFailed += 1;
                console.error(`[AiSensy] Analytics failed for ${row.campaignId}:`, error.message);
            }
            try {
                failures = await failureReasons(row.campaignId);
            } catch (error) {
                console.error(`[AiSensy] Failure reasons failed for ${row.campaignId}:`, error.message);
            }
            const update = { syncedAt: new Date() };
            if (counts) {
                update.sent = counts.sent;
                update.delivered = counts.delivered;
                update.read = counts.read;
                update.failed = counts.failed;
                update.daily = counts.daily || [];
            }
            if (failures) update.failures = failures;
            await AisensyData.updateOne({ campaignId: row.campaignId }, { $set: update });
        });

        console.log(`[AiSensy] Stored ${stored} broadcast campaign(s); analytics missed ${analyticsFailed}`);
        return { stored, skippedType, analyticsFailed };
    } finally {
        syncing = false;
    }
}

export async function getAisensyStats() {
    const [grouped, messages, latest, total, priceDocs] = await Promise.all([
        AisensyData.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        AisensyData.aggregate([
            {
                $group: {
                    _id: null,
                    sent: { $sum: "$sent" },
                    delivered: { $sum: "$delivered" },
                    read: { $sum: "$read" },
                    failed: { $sum: "$failed" },
                },
            },
        ]),
        AisensyData.findOne().sort({ syncedAt: -1 }).select("syncedAt").lean(),
        AisensyData.countDocuments(),
        AisensyData.find().select("delivered audienceSize template.category").lean(),
    ]);

    const counts = Object.fromEntries(STATUS_KEYS.map((status) => [status, 0]));
    for (const row of grouped) {
        if (row._id) counts[row._id] = row.count;
    }
    const messageRow = messages[0] || {};
    return {
        configured: isAisensyConfigured(),
        total,
        counts,
        messages: {
            sent: messageRow.sent || 0,
            delivered: messageRow.delivered || 0,
            read: messageRow.read || 0,
            failed: messageRow.failed || 0,
            estimatedCostInr: await sumWhatsAppCost(priceDocs || []),
        },
        syncedAt: latest?.syncedAt || null,
    };
}

const LIST_FIELDS =
    "campaignId name type status source audienceSize submitted sent delivered read failed failures templateName template.category template.headerType template.headerMediaUrl createdBy rejectionReason aisensyCreatedAt scheduledAt syncedAt";

export async function listAisensyCampaigns(query) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 50 });
    const filter = {};
    const status = firstString(query.status).toUpperCase();
    if (status && STATUS_KEYS.includes(status)) filter.status = status;

    const [items, total] = await Promise.all([
        AisensyData.find(filter).select(LIST_FIELDS).sort({ aisensyCreatedAt: -1, syncedAt: -1 }).skip(skip).limit(limit).lean(),
        AisensyData.countDocuments(filter),
    ]);
    return {
        items: items.map(withWhatsAppPrice),
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        configured: isAisensyConfigured(),
    };
}

export async function getAisensyCampaign(campaignId) {
    const campaign = await AisensyData.findOne({ campaignId }).lean();
    if (!campaign) throw notFound("WhatsApp campaign not found");
    return withWhatsAppPrice(campaign);
}

function requireConfigured() {
    if (!isAisensyConfigured()) {
        const error = new Error("WhatsApp is not configured");
        error.status = 400;
        throw error;
    }
}

function templateButtons(raw) {
    const fromButtons = Array.isArray(raw.buttons) ? raw.buttons : [];
    const fromCta = Array.isArray(raw.call_to_action) ? raw.call_to_action : [];
    const fromReplies = (Array.isArray(raw.quick_replies) ? raw.quick_replies : [])
        .filter((title) => typeof title === "string")
        .map((title) => ({ type: "QUICK_REPLY", button_title: title }));
    const source = fromButtons.length ? fromButtons : [...fromCta, ...fromReplies];
    return source
        .slice(0, 3)
        .map((button) => {
            const type = firstString(button?.type).toUpperCase().replace(/\s+/g, "_").slice(0, 32);
            return {
                type,
                title: firstString(button?.button_title, button?.title, button?.text).slice(0, 40),
                value: type === "URL" ? httpsUrl(button?.button_value || button?.url) : firstString(button?.button_value).slice(0, 40),
            };
        })
        .filter((button) => button.title);
}

export function normalizeTemplate(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = firstString(raw.id, raw._id, raw.template_id);
    const name = firstString(raw.name, raw.label);
    if (!id || !name) return null;
    const header = raw.header && typeof raw.header === "object" ? raw.header : {};
    const text = firstString(raw.text, raw.sample_text);
    const paramMatches = text.match(/\{\{\d+\}\}/g) || [];
    const paramCount = num(raw.total_parameters) || new Set(paramMatches).size;
    return {
        id,
        name: name.slice(0, 200),
        label: firstString(raw.label, raw.name).slice(0, 200),
        status: firstString(raw.status).toUpperCase().slice(0, 32) || "PENDING",
        category: firstString(raw.category).slice(0, 40),
        language: firstString(raw.language).slice(0, 40),
        type: firstString(raw.type).toUpperCase().slice(0, 32) || "TEXT",
        body: text.slice(0, 4000),
        sampleText: firstString(raw.sample_text).slice(0, 4000),
        headerType: firstString(header.type, raw.type).toUpperCase().slice(0, 32),
        headerText: firstString(header.text).slice(0, 300),
        headerMediaUrl: httpsUrl(header.media_url),
        footer: firstString(raw.footer, raw.footerText).slice(0, 200),
        buttons: templateButtons(raw),
        paramCount,
        rejectedReason: firstString(raw.rejected_reason, raw.reason).slice(0, 500),
        createdAt: toDate(raw.created_at ?? raw.createdAt),
    };
}

export async function listWaTemplates() {
    requireConfigured();
    const items = [];
    let after = "";
    for (let page = 0; page < 20; page += 1) {
        const query = new URLSearchParams({ limit: "100" });
        if (after) query.set("after", after);
        const payload = await aisensyGet(`/wa_template?${query}`);
        const rows = Array.isArray(payload?.template) ? payload.template : [];
        for (const row of rows) {
            const template = normalizeTemplate(row);
            if (template) items.push(template);
        }
        if (rows.length < 100) break;
        after = firstString(rows[rows.length - 1]?.id);
        if (!after) break;
    }
    return items;
}

export async function getWaTemplate(templateId) {
    requireConfigured();
    const payload = await aisensyGet(`/wa_template/${encodeURIComponent(templateId)}`);
    const template = normalizeTemplate(payload?.template && typeof payload.template === "object" ? payload.template : payload);
    if (!template) throw notFound("WhatsApp template not found");
    return template;
}

export async function findApprovedTemplate(name) {
    const templates = await listWaTemplates();
    return templates.find((item) => item.name === name && item.status === "APPROVED") || null;
}

export async function submitWaTemplate(body) {
    requireConfigured();
    const payload = await aisensyPost("/wa_template", body);
    return normalizeTemplate(payload?.template && typeof payload.template === "object" ? payload.template : payload);
}

export async function createApiCampaign({ campaignName, templateName }) {
    requireConfigured();
    return aisensyPost("/campaign/api", {
        campaign_name: campaignName,
        template_name: templateName,
    });
}

export async function getApiCampaign(campaignId) {
    requireConfigured();
    return aisensyGet(`/campaign/api/${encodeURIComponent(campaignId)}`);
}

export async function upsertContact({ name, phone }) {
    requireConfigured();
    try {
        return await aisensyPost("/contact", { name, mobile_number: phone });
    } catch (error) {
        const exists = error.status === 409 || /exist|already/i.test(error.message);
        if (!exists) throw error;
        const found = await aisensyGet(`/contact?action=FetchContact&mobile_number=${encodeURIComponent(phone)}`);
        const contactId = firstString(found?.id, found?.contact?.id);
        if (!contactId) return found;
        return aisensyRequest(`/contact/${encodeURIComponent(contactId)}`, { method: "PATCH", body: { name } });
    }
}

export async function sendCampaignMessage({ campaignName, name, phone, templateParams, mediaUrl }) {
    requireConfigured();
    const body = {
        campaign_name: campaignName,
        phone_number: phone,
        name,
    };
    if (Array.isArray(templateParams) && templateParams.length) body.template_params = templateParams;
    if (mediaUrl) body.media = { url: mediaUrl, filename: mediaFilename(mediaUrl) };
    return aisensyPost("/campaign/api/send", body);
}

export async function refreshCampaignAnalytics(campaignId) {
    if (!isAisensyConfigured() || !campaignId) return null;
    let counts = null;
    let failures = null;
    try {
        counts = await analyticsFor(campaignId);
    } catch (error) {
        console.error(`[AiSensy] Analytics failed for ${campaignId}:`, error.message);
    }
    try {
        failures = await failureReasons(campaignId);
    } catch (error) {
        console.error(`[AiSensy] Failure reasons failed for ${campaignId}:`, error.message);
    }
    const update = { syncedAt: new Date() };
    if (counts) {
        update.sent = counts.sent;
        update.delivered = counts.delivered;
        update.read = counts.read;
        update.failed = counts.failed;
        update.daily = counts.daily || [];
    }
    if (failures) update.failures = failures;
    await AisensyData.updateOne({ campaignId }, { $set: update });
    return counts;
}

export { mapPool };

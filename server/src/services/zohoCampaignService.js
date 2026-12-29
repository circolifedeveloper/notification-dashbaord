import env from "../config/env.js";
import ZohoCampaign from "../models/ZohoCampaign.js";
import { notFound } from "../utils/httpError.js";
import { parsePagination } from "../utils/validation.js";
import { emailRateInr, sumEmailCost, withEmailPrice } from "../utils/campaignPricing.js";

const PAGE_SIZE = 50;
const MAX_PAGES = 20;
const REPORT_CONCURRENCY = 2;
const RECIPIENT_PAGE_SIZE = 100;
const MAX_RECIPIENT_PAGES = 40;
const REQUEST_TIMEOUT_MS = 20000;
const TOKEN_SKEW_MS = 60000;

const STATUS_KEYS = ["PENDING", "REJECTED", "INPROGRESS", "SENT", "PAUSED", "STOPPED", "SCHEDULED", "CANCELED", "FAILED"];
const SKIP_STATUSES = new Set(["DRAFT", "DRAFTS", "TOBEREVIEWED", "REVIEWED", "INTESTING"]);
const REPORT_STATUSES = new Set(["INPROGRESS", "SENT", "PAUSED", "STOPPED", "CANCELED"]);

const COUNT_KEYS = {
    sent: ["emails_sent_count", "emailsSentCount", "sent_count", "sent"],
    delivered: ["delivered_count", "deliveredCount", "delivered"],
    opened: ["opens_count", "opensCount", "opened_count", "opened"],
    clicked: ["unique_clicks_count", "uniqueClicksCount", "clicks_count", "clicked"],
    failed: ["bounces_count", "bouncesCount", "bounce_count", "failed"],
    hardBounce: ["hardbounce_count", "hardBounceCount", "hard_bounce_count"],
    softBounce: ["softbounce_count", "softBounceCount", "soft_bounce_count"],
    unsent: ["unsent_count", "unsentCount", "unsent"],
    unopened: ["unopened", "unopened_count", "unopenedCount"],
    unsubscribed: ["unsub_count", "unsubCount", "unsubscribe_count", "unsubscribed"],
    spam: ["spams_count", "spamsCount", "spam_count", "complaints_count", "complaintsCount"],
};

let syncing = false;
let warnedMissingConfig = false;
let cachedToken = "";
let tokenExpiresAt = 0;

export function isZohoConfigured() {
    return Boolean(env.zohoCampaigns.clientId && env.zohoCampaigns.clientSecret && env.zohoCampaigns.refreshToken);
}

function ownerZuid() {
    return env.zohoCampaigns.ownerZuid;
}

function ownedFilter(extra = {}) {
    return { zuid: ownerZuid(), ...extra };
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
    const raw = firstString(value);
    if (!raw) return "";
    const url = raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw.replace(/^\/+/, "")}`;
    return url.startsWith("https://") ? url.slice(0, 2000) : "";
}

function dayKey(value) {
    const date = toDate(value);
    if (!date) {
        const text = firstString(value);
        if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
        return "";
    }
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);
}

function compactStatus(value) {
    return firstString(value)
        .toUpperCase()
        .replace(/[^A-Z]/g, "");
}

export function normalizeStatus(value) {
    const status = compactStatus(value);
    if (status === "INPROGRESS" || status === "SENDING" || status === "RUNNING") return "INPROGRESS";
    if (status === "CANCELLED") return "CANCELED";
    if (status === "DRAFTS") return "DRAFT";
    return status.slice(0, 32);
}

function flattenFields(node) {
    if (!node) return {};
    if (Array.isArray(node)) {
        const out = {};
        for (const item of node) {
            if (!item || typeof item !== "object") continue;
            if (item.val != null && (item.$ != null || item.name != null || item.key != null)) {
                out[firstString(item.$, item.name, item.key)] = item.val;
                continue;
            }
            Object.assign(out, flattenFields(item));
        }
        return out;
    }
    if (typeof node !== "object") return {};
    if (Array.isArray(node.fl)) return flattenFields(node.fl);
    return { ...node };
}

function pickCounts(row) {
    const source = flattenFields(row);
    const counts = {
        sent: 0,
        delivered: 0,
        opened: 0,
        clicked: 0,
        failed: 0,
        hardBounce: 0,
        softBounce: 0,
        unsent: 0,
        unopened: 0,
        unsubscribed: 0,
        spam: 0,
    };
    let found = false;
    for (const [name, keys] of Object.entries(COUNT_KEYS)) {
        for (const key of keys) {
            if (source[key] == null || source[key] === "" || typeof source[key] === "object") continue;
            const parsed = Number(source[key]);
            if (!Number.isFinite(parsed) || parsed < 0) continue;
            counts[name] = parsed;
            found = true;
            break;
        }
    }
    if (!counts.failed && (counts.hardBounce || counts.softBounce)) {
        counts.failed = counts.hardBounce + counts.softBounce;
        found = true;
    }
    return found ? counts : null;
}

function campaignRows(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== "object") return [];
    for (const key of ["recent_campaigns", "recent-campaigns", "campaigns", "data", "items", "results"]) {
        const value = payload[key];
        if (Array.isArray(value)) return value;
        if (value && Array.isArray(value.campaign)) return value.campaign;
    }
    return [];
}

function recipientRows(payload) {
    if (Array.isArray(payload?.list_of_details)) return payload.list_of_details;
    if (Array.isArray(payload?.contacts)) return payload.contacts;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload)) return payload;
    return [];
}

function recipientTime(row) {
    return (
        row?.sent_time ??
        row?.sentTime ??
        row?.opened_time ??
        row?.open_time ??
        row?.action_time ??
        row?.bounceddate ??
        row?.bounce_date ??
        row?.added_time ??
        row?.sentdate ??
        row?.sent_date ??
        row?.date
    );
}

function bounceReason(row, fallback) {
    const raw = firstString(row?.bouncereason, row?.bounce_reason, row?.bounceReason, row?.reason, row?.failure_reason, row?.error, row?.message);
    return normalizeBounceReason(raw) || fallback;
}

function normalizeBounceReason(value) {
    const text = firstString(value)
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!text) return "";
    const lower = text.toLowerCase();
    if (/bad-mailbox|no mailbox|recipientnotfound|user unknown|does not exist|mailbox unavailable/.test(lower)) return "Mailbox not found";
    if (/bad-domain|domain not found|nxdomain|host not found/.test(lower)) return "Domain not found";
    if (/out of storage|overquota|quota-issues|inbox is full|mailbox full|insufficient system storage/.test(lower)) return "Inbox full";
    if (/relay access denied/.test(lower)) return "Relay access denied";
    if (/timed out|timeout|etimedout|delivery time expired|connection attempt/.test(lower)) return "Delivery timed out";
    if (/virus|malware|spam|blocked|blacklist|black list/.test(lower)) return "Rejected as spam or malware";
    return text.slice(0, 160);
}

function reportEventTimes(value) {
    const text = firstString(value);
    if (!text) return [];
    return [...text.matchAll(/=\s*([A-Za-z]{3}\s+\d{1,2},\s+\d{4}[^,}]*)/g)].map((match) => match[1].trim());
}

function eventDays(row, reportKey) {
    const days = [...new Set(reportEventTimes(row?.[reportKey]).map((value) => dayKey(value)).filter(Boolean))];
    if (days.length) return days;
    const fallback = dayKey(recipientTime(row));
    return fallback ? [fallback] : [];
}

function emptyDaily() {
    return { sent: 0, delivered: 0, opened: 0, clicked: 0, failed: 0 };
}

function addDaily(map, date, field, amount = 1) {
    if (!date) return;
    const row = map.get(date) || emptyDaily();
    row[field] += amount;
    map.set(date, row);
}

function dailyList(map) {
    return [...map.entries()]
        .map(([date, counts]) => ({
            date,
            sent: counts.sent,
            delivered: counts.delivered || Math.max(0, counts.sent - counts.failed),
            opened: counts.opened,
            clicked: counts.clicked,
            failed: counts.failed,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
}

function dailyFromReports(payload) {
    const buckets = new Map();
    const visit = (node, depth) => {
        if (!node || depth > 6) return;
        if (Array.isArray(node)) {
            node.forEach((item) => visit(item, depth + 1));
            return;
        }
        if (typeof node !== "object") return;
        const row = flattenFields(node);
        const date = dayKey(row.dayDate || row.date || row.day || row.time || row.open_time || row.opens_time);
        const opened = num(row.opens_count, row.opensCount, row.opened, row.open_count, row.count);
        const sent = num(row.emails_sent_count, row.sent_count, row.sent);
        const clicked = num(row.unique_clicks_count, row.clicks_count, row.clicked);
        const failed = num(row.bounces_count, row.failed);
        const delivered = num(row.delivered_count, row.delivered);
        if (date && (opened || sent || clicked || failed || delivered)) {
            const current = buckets.get(date) || emptyDaily();
            current.opened += opened;
            current.sent += sent;
            current.clicked += clicked;
            current.failed += failed;
            current.delivered += delivered;
            buckets.set(date, current);
        }
        for (const [key, value] of Object.entries(node)) {
            if (/time|day|hour|date|open/i.test(key)) visit(value, depth + 1);
        }
    };
    visit(payload, 0);
    return dailyList(buckets);
}

function reportCounts(payload) {
    if (!payload || typeof payload !== "object") return null;
    const direct = pickCounts(payload["campaign-reports"] || payload.campaign_reports || payload.reports || payload);
    if (direct) return direct;
    const objects = [];
    const visit = (node, depth) => {
        if (!node || depth > 5) return;
        if (Array.isArray(node)) {
            node.forEach((item) => visit(item, depth + 1));
            return;
        }
        if (typeof node === "object") {
            if (pickCounts(node)) objects.push(node);
            Object.values(node).forEach((value) => visit(value, depth + 1));
        }
    };
    visit(payload, 0);
    return objects.length ? pickCounts(objects[0]) : null;
}

function reportMeta(payload) {
    const details = flattenFields(payload?.["campaign-details"] || payload?.campaign_details || payload?.campaignDetails);
    return {
        subject: firstString(details.email_subject, details.emailSubject, details.subject).slice(0, 300),
        sentAt: toDate(details.sent_time ?? details.sentTime),
        audienceSize: num(payload?.campaign_contacts_size, payload?.total_contacts_count, details.campaign_contacts_size),
        previewUrl: httpsUrl(details.campaign_preview || details.preview_url || payload?.campaign_preview),
    };
}

/** Keep non-draft campaigns. Drafts return null and are not stored. */
export function normalizeCampaign(raw) {
    if (!raw || typeof raw !== "object") return null;
    const source = flattenFields(raw);
    const status = normalizeStatus(source.campaign_status || source.campaignStatus || source.status);
    if (SKIP_STATUSES.has(status)) return null;

    const campaignId = firstString(source.campaign_key, source.campaignKey, source.campaign_id, source.campaignId, source.id);
    if (!campaignId) return null;

    return {
        campaignId,
        zuid: firstString(source.zuid, source.ZUID, source.owner_zuid).slice(0, 32),
        name: firstString(source.campaign_name, source.campaignName, source.name).slice(0, 200) || "Untitled campaign",
        subject: firstString(source.email_subject, source.subject).slice(0, 300),
        status,
        audienceSize: num(source.campaign_contacts_size, source.contacts_count, source.audienceSize),
        previewUrl: httpsUrl(source.campaign_preview || source.previewUrl),
        zohoCreatedAt: toDate(source.created_time ?? source.createdTime ?? source.created_date_string),
        scheduledAt: toDate(
            source.scheduled_time ??
                source.scheduledTime ??
                source.schedule_time ??
                source.scheduleTime ??
                source.scheduled_time_gmt ??
                source.schedule_time_gmt ??
                source.schedule_time_string ??
                source.scheduledAt
        ),
        sentAt: toDate(source.sent_time ?? source.sentTime),
    };
}

async function parseJson(response) {
    const text = await response.text();
    try {
        return text ? JSON.parse(text) : null;
    } catch {
        const xmlMessage = text.match(/<message>([^<]*)<\/message>/i);
        const xmlCode = text.match(/<code>([^<]*)<\/code>/i);
        const xmlStatus = text.match(/<status>([^<]*)<\/status>/i);
        return {
            message: (xmlMessage?.[1] || text).slice(0, 300),
            code: xmlCode?.[1] || "",
            status: xmlStatus?.[1] || "",
        };
    }
}

async function refreshAccessToken() {
    const body = new URLSearchParams({
        refresh_token: env.zohoCampaigns.refreshToken,
        client_id: env.zohoCampaigns.clientId,
        client_secret: env.zohoCampaigns.clientSecret,
        grant_type: "refresh_token",
    });
    const response = await fetch(`${env.zohoCampaigns.accountsUrl}/oauth/v2/token`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload = await parseJson(response);
    const token = firstString(payload?.access_token);
    if (!response.ok || !token) {
        const message = firstString(payload?.error, payload?.message, payload?.error_description) || `HTTP ${response.status}`;
        throw new Error(`Zoho token refresh failed: ${message}`);
    }
    const expiresIn = Number(payload.expires_in) || 3600;
    cachedToken = token;
    tokenExpiresAt = Date.now() + expiresIn * 1000 - TOKEN_SKEW_MS;
    return cachedToken;
}

async function accessToken(force = false) {
    if (!force && cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
    return refreshAccessToken();
}

async function zohoRequest(path, { method = "GET", query, form, retry = true } = {}) {
    const url = new URL(`${env.zohoCampaigns.apiBase}${path}`);
    const params = { ...(query || {}) };
    if (method !== "POST") params.resfmt = "JSON";
    for (const [key, value] of Object.entries(params)) {
        if (value != null && value !== "") url.searchParams.set(key, String(value));
    }

    const token = await accessToken();
    const headers = {
        Accept: "application/json",
        Authorization: `Zoho-oauthtoken ${token}`,
    };
    let body;
    if (form || method === "POST") {
        headers["Content-Type"] = "application/x-www-form-urlencoded";
        body = new URLSearchParams({ resfmt: "JSON", ...(form || {}) }).toString();
    }

    const response = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload = await parseJson(response);
    if (response.status === 401 && retry) {
        await accessToken(true);
        return zohoRequest(path, { method, query, form, retry: false });
    }
    const contentType = String(response.headers.get("content-type") || "");
    const rawMessage = firstString(payload?.message, payload?.error, payload?.Message);
    if (!contentType.includes("json") || /IAM_EXCEPTION|INVALID_OAUTHSCOPE/i.test(rawMessage)) {
        const error = new Error("Zoho refresh token needs campaign create, update, and mailing-list read access");
        error.code = "INVALID_OAUTHSCOPE";
        error.status = 400;
        throw error;
    }
    const code = firstString(payload?.code, payload?.Code);
    const message = rawMessage;
    if (code === "6101" || /no contacts in this list/i.test(message)) return payload;
    const failedStatus = firstString(payload?.status).toLowerCase() === "error";
    if (!response.ok || failedStatus || (code && code !== "0" && code !== "200")) {
        const failMessage = message || `HTTP ${response.status}`;
        const error = new Error(failMessage);
        error.code = code;
        throw error;
    }
    return payload;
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

async function listCampaignPage(fromIndex) {
    const payload = await zohoRequest("/recentcampaigns", {
        query: { sort: "desc", fromindex: fromIndex, range: PAGE_SIZE, status: "all" },
    });
    return campaignRows(payload);
}

async function reportsFor(campaignId) {
    const payload = await zohoRequest("/campaignreports", { query: { campaignkey: campaignId } });
    return {
        counts: reportCounts(payload),
        daily: dailyFromReports(payload),
        meta: reportMeta(payload),
    };
}

async function pageRecipients(campaignId, action) {
    const rows = [];
    const seen = new Set();
    let fromindex = 1;
    for (let page = 0; page < MAX_RECIPIENT_PAGES; page += 1) {
        let payload;
        try {
            payload = await zohoRequest("/getcampaignrecipientsdata", {
                method: "POST",
                form: {
                    campaignkey: campaignId,
                    action,
                    fromindex: String(fromindex),
                    range: String(RECIPIENT_PAGE_SIZE),
                },
            });
        } catch (error) {
            if (page === 0) throw error;
            break;
        }
        const batch = recipientRows(payload);
        let added = 0;
        for (const row of batch) {
            const id = firstString(row?.contactid, row?.contact_id, row?.bouncedid);
            if (id && seen.has(id)) continue;
            if (id) seen.add(id);
            rows.push(row);
            added += 1;
        }
        if (!batch.length || !added) break;
        fromindex += batch.length;
        if (batch.length < RECIPIENT_PAGE_SIZE) break;
    }
    return rows;
}

function groupFailures(hardRows, softRows, counts) {
    const totals = new Map();
    const add = (code, reason, count = 1) => {
        if (!count) return;
        const key = `${code}\n${reason}`;
        totals.set(key, (totals.get(key) || 0) + count);
    };

    const collect = (rows, code, fallback) => {
        let named = 0;
        for (const row of rows) {
            const reason = bounceReason(row, "");
            if (reason) {
                add(code, reason);
                named += 1;
            }
        }
        const leftover = Math.max(0, rows.length - named);
        if (leftover) add(code, fallback, leftover);
        else if (!rows.length && counts?.[code === "HARD" ? "hardBounce" : "softBounce"]) {
            add(code, fallback, counts[code === "HARD" ? "hardBounce" : "softBounce"]);
        }
    };

    collect(hardRows, "HARD", "Hard bounce");
    collect(softRows, "SOFT", "Soft bounce");
    if (counts?.unsent) add("UNSENT", "Unsent", counts.unsent);
    if (counts?.spam) add("SPAM", "Spam complaint", counts.spam);

    return [...totals.entries()]
        .map(([key, count]) => {
            const [code, reason] = key.split("\n");
            return { code, reason, count };
        })
        .sort((a, b) => b.count - a.count);
}

async function dailyFromRecipients(campaignId, bounceRows) {
    const buckets = new Map();
    const actions = [
        ["sentcontacts", "sent"],
        ["openedcontacts", "opened"],
        ["clickedcontacts", "clicked"],
    ];
    for (const [action, field] of actions) {
        try {
            const rows = await pageRecipients(campaignId, action);
            for (const row of rows) {
                if (field === "opened") {
                    for (const date of eventDays(row, "openreports")) addDaily(buckets, date, field);
                    continue;
                }
                if (field === "clicked") {
                    for (const date of eventDays(row, "clickreports")) addDaily(buckets, date, field);
                    continue;
                }
                addDaily(buckets, dayKey(recipientTime(row)), field);
            }
        } catch (error) {
            console.error(`[Zoho] ${action} failed for ${campaignId}:`, error.message);
        }
    }
    for (const row of bounceRows) addDaily(buckets, dayKey(recipientTime(row)), "failed");
    return dailyList(buckets);
}

function dailyFromTotals(campaign, report) {
    const date = dayKey(campaign.sentAt || report?.meta?.sentAt || campaign.zohoCreatedAt);
    const counts = report?.counts;
    if (!date || !counts) return [];
    return [
        {
            date,
            sent: counts.sent || 0,
            delivered: counts.delivered || 0,
            opened: counts.opened || 0,
            clicked: counts.clicked || 0,
            failed: counts.failed || 0,
        },
    ];
}

async function upsertCampaign(campaign, report, daily, failures) {
    const update = {
        ...campaign,
        syncedAt: new Date(),
    };
    if (report?.meta?.subject) update.subject = report.meta.subject;
    if (report?.meta?.previewUrl) update.previewUrl = report.meta.previewUrl;
    if (report?.meta?.sentAt) update.sentAt = report.meta.sentAt;
    if (report?.meta?.audienceSize) update.audienceSize = report.meta.audienceSize;
    if (report?.counts) {
        Object.assign(update, report.counts);
    }
    if (daily) update.daily = daily;
    if (failures) update.failures = failures;
    await ZohoCampaign.updateOne({ campaignId: campaign.campaignId }, { $set: update }, { upsert: true });
}

export async function syncZohoCampaigns() {
    if (!isZohoConfigured()) {
        if (!warnedMissingConfig) {
            warnedMissingConfig = true;
            console.warn("[Zoho] ZOHO_CAMPAIGNS_CLIENT_ID, CLIENT_SECRET, or REFRESH_TOKEN is missing; campaign sync is off");
        }
        return { skipped: true, reason: "not_configured" };
    }
    if (syncing) return { skipped: true, reason: "in_progress" };

    syncing = true;
    let stored = 0;
    let skippedDraft = 0;
    let skippedOwner = 0;
    let analyticsFailed = 0;
    const owner = ownerZuid();
    try {
        const campaigns = [];
        for (let page = 0; page < MAX_PAGES; page += 1) {
            const rows = await listCampaignPage(page * PAGE_SIZE + 1);
            if (!rows.length) break;
            for (const row of rows) {
                const campaign = normalizeCampaign(row);
                if (!campaign) {
                    skippedDraft += 1;
                    continue;
                }
                if (campaign.zuid !== owner) {
                    skippedOwner += 1;
                    continue;
                }
                campaigns.push(campaign);
            }
            if (rows.length < PAGE_SIZE) break;
        }

        await mapPool(campaigns, REPORT_CONCURRENCY, async (campaign) => {
            let report = null;
            let daily = null;
            let failures = null;
            if (REPORT_STATUSES.has(campaign.status)) {
                try {
                    report = await reportsFor(campaign.campaignId);
                    daily = report.daily?.length ? report.daily : null;
                } catch (error) {
                    analyticsFailed += 1;
                    console.error(`[Zoho] Reports failed for ${campaign.campaignId}:`, error.message);
                }

                let hardRows = [];
                let softRows = [];
                try {
                    hardRows = await pageRecipients(campaign.campaignId, "senthardbounce");
                    softRows = await pageRecipients(campaign.campaignId, "sentsoftbounce");
                    failures = groupFailures(hardRows, softRows, report?.counts);
                } catch (error) {
                    console.error(`[Zoho] Failure reasons failed for ${campaign.campaignId}:`, error.message);
                    if (report?.counts) failures = groupFailures([], [], report.counts);
                }

                if (!daily?.length) {
                    try {
                        daily = await dailyFromRecipients(campaign.campaignId, [...hardRows, ...softRows]);
                    } catch (error) {
                        console.error(`[Zoho] Daily analytics failed for ${campaign.campaignId}:`, error.message);
                    }
                }
                if (!daily?.length) daily = dailyFromTotals(campaign, report);
            }
            await upsertCampaign(campaign, report, daily, failures);
            stored += 1;
        });

        const keepIds = campaigns.map((campaign) => campaign.campaignId);
        const removed = await ZohoCampaign.deleteMany({
            source: { $ne: "dashboard" },
            $or: [{ zuid: { $ne: owner } }, { campaignId: { $nin: keepIds } }],
        });

        console.log(
            `[Zoho] Stored ${stored} email campaign(s) for user ${owner}; skipped ${skippedOwner} from other users; removed ${removed.deletedCount}; analytics missed ${analyticsFailed}`
        );
        return { stored, skippedDraft, skippedOwner, removed: removed.deletedCount, analyticsFailed };
    } finally {
        syncing = false;
    }
}

export async function getZohoStats() {
    const [grouped, messages, latest, total, priceDocs] = await Promise.all([
        ZohoCampaign.aggregate([{ $match: ownedFilter() }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
        ZohoCampaign.aggregate([
            { $match: ownedFilter() },
            {
                $group: {
                    _id: null,
                    sent: { $sum: "$sent" },
                    delivered: { $sum: "$delivered" },
                    opened: { $sum: "$opened" },
                    clicked: { $sum: "$clicked" },
                    failed: { $sum: "$failed" },
                },
            },
        ]),
        ZohoCampaign.findOne(ownedFilter()).sort({ syncedAt: -1 }).select("syncedAt").lean(),
        ZohoCampaign.countDocuments(ownedFilter()),
        ZohoCampaign.find(ownedFilter()).select("sent audienceSize").lean(),
    ]);

    const counts = Object.fromEntries(STATUS_KEYS.map((status) => [status, 0]));
    for (const row of grouped) {
        if (row._id) counts[row._id] = row.count;
    }
    const messageRow = messages[0] || {};
    return {
        configured: isZohoConfigured(),
        total,
        counts,
        messages: {
            sent: messageRow.sent || 0,
            delivered: messageRow.delivered || 0,
            opened: messageRow.opened || 0,
            clicked: messageRow.clicked || 0,
            failed: messageRow.failed || 0,
            estimatedCostInr: await sumEmailCost(priceDocs || []),
            rateInr: emailRateInr(),
        },
        syncedAt: latest?.syncedAt || null,
    };
}

const LIST_FIELDS =
    "campaignId name subject status source audienceSize sent delivered opened clicked failed hardBounce softBounce unsent previewUrl createdBy rejectionReason listName fromEmail zohoCreatedAt scheduledAt sentAt syncedAt";

export async function listZohoCampaigns(query) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20, maxLimit: 50 });
    const filter = ownedFilter();
    const status = normalizeStatus(query.status);
    if (status && STATUS_KEYS.includes(status)) filter.status = status;

    const [items, total] = await Promise.all([
        ZohoCampaign.find(filter).select(LIST_FIELDS).sort({ zohoCreatedAt: -1, syncedAt: -1 }).skip(skip).limit(limit).lean(),
        ZohoCampaign.countDocuments(filter),
    ]);
    return {
        items: items.map(withEmailPrice),
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        configured: isZohoConfigured(),
        rateInr: emailRateInr(),
    };
}

export async function getZohoCampaign(campaignId) {
    const campaign = await ZohoCampaign.findOne(ownedFilter({ campaignId })).lean();
    if (!campaign) throw notFound("Email campaign not found");
    delete campaign.htmlContent;
    delete campaign.contentToken;
    return withEmailPrice(campaign);
}

function requireZoho() {
    if (!isZohoConfigured()) {
        const error = new Error("Email is not configured");
        error.status = 400;
        throw error;
    }
}

export async function listZohoMailingLists() {
    requireZoho();
    const payload = await zohoRequest("/getmailinglists", { query: { sort: "asc", fromindex: 1, range: 100 } });
    const rows = Array.isArray(payload?.list_of_details) ? payload.list_of_details : [];
    return rows
        .map((row) => ({
            listKey: firstString(row.listkey, row.listKey, row.list_key),
            name: firstString(row.listname, row.listName, row.name).slice(0, 200) || "Untitled list",
            contacts: num(row.noofcontacts, row.contacts_count, row.contactCount),
        }))
        .filter((row) => row.listKey);
}

export async function listZohoTopics() {
    requireZoho();
    try {
        const payload = await zohoRequest("/topics", { query: { fromindex: 1, range: 50 } });
        const rows = Array.isArray(payload?.topics) ? payload.topics : Array.isArray(payload?.topic_details) ? payload.topic_details : [];
        return rows
            .map((row) => ({
                topicId: firstString(row.topic_id, row.topicId, row.id),
                name: firstString(row.topic_name, row.topicName, row.name).slice(0, 200),
            }))
            .filter((row) => row.topicId);
    } catch {
        return [];
    }
}

export async function createZohoCampaign({ name, fromEmail, fromName, subject, contentUrl, listKey, topicId }) {
    requireZoho();
    const form = {
        campaignname: name,
        from_email: fromEmail,
        subject,
        content_url: contentUrl,
        list_details: JSON.stringify({ [listKey]: [] }),
    };
    if (fromName) form.from_name = fromName;
    if (topicId) form.topicId = topicId;
    const payload = await zohoRequest("/createCampaign", { method: "POST", form });
    const campaignKey = firstString(payload?.campaignKey, payload?.campaign_key, payload?.campaignkey);
    if (!campaignKey) throw new Error("Zoho did not return a campaign key");
    return { campaignKey, payload };
}

export async function sendZohoCampaign(campaignKey) {
    requireZoho();
    return zohoRequest("/sendcampaign", { method: "POST", form: { campaignkey: campaignKey } });
}

export async function scheduleZohoCampaign(campaignKey, scheduledAt) {
    requireZoho();
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    }).formatToParts(new Date(scheduledAt));
    const pick = (type) => parts.find((part) => part.type === type)?.value || "";
    const minute = String(Math.round(Number(pick("minute")) / 5) * 5).padStart(2, "0");
    return zohoRequest("/sendcampaign", {
        method: "POST",
        query: { isschedule: "true" },
        form: {
            campaignkey: campaignKey,
            scheduledate: `${pick("month")}/${pick("day")}/${pick("year")}`,
            schedulehour: pick("hour"),
            scheduleminute: minute === "60" ? "55" : minute,
            am_pm: pick("dayPeriod").toUpperCase(),
            sendingTZ: "Asia/Kolkata",
        },
    });
}

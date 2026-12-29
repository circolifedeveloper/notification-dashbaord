import env from "../config/env.js";
import AisensyData from "../models/AisensyData.js";
import ZohoCampaign from "../models/ZohoCampaign.js";
import { emailRateInr, whatsappRateInr } from "../utils/campaignPricing.js";
import { badRequest } from "../utils/httpError.js";
import { istDayKey, parseMonth } from "../utils/ist.js";
import { isAisensyConfigured } from "./aisensyService.js";
import { isZohoConfigured } from "./zohoCampaignService.js";

const VIEWS = ["day", "week", "month"];
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_MONTHS = 60;

// Day keys are plain IST calendar dates, so UTC arithmetic on them is safe.
const keyToMs = (key) => Date.parse(`${key}T00:00:00Z`);
const msToKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const shiftDay = (key, days) => msToKey(keyToMs(key) + days * DAY_MS);

function isDayKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const ms = keyToMs(value);
    return Number.isFinite(ms) && msToKey(ms) === value;
}

function monthEnd(month) {
    const [year, mon] = month.split("-").map(Number);
    return msToKey(Date.UTC(year, mon, 0));
}

function monthIndex(month) {
    const [year, mon] = month.split("-").map(Number);
    return year * 12 + mon - 1;
}

function monthFromIndex(index) {
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

const toRupees = (milli) => Math.round(milli) / 1000;

/** Spread a campaign's billed count over its daily series, keeping the campaign total exact. */
function allocate(total, daily, field, fallbackDay) {
    const days = new Map();
    let remaining = total;
    const rows = (daily || []).filter((row) => isDayKey(row.date) && Number(row[field]) > 0).sort((a, b) => a.date.localeCompare(b.date));
    for (const row of rows) {
        if (remaining <= 0) break;
        const count = Math.min(remaining, Number(row[field]));
        days.set(row.date, (days.get(row.date) || 0) + count);
        remaining -= count;
    }
    if (remaining > 0) {
        const day = fallbackDay || rows[0]?.date;
        if (day) days.set(day, (days.get(day) || 0) + remaining);
    }
    return days;
}

function usageEntries(campaigns) {
    const entries = [];
    for (const campaign of campaigns) {
        const rateMilli = Math.round(campaign.rateInr * 1000);
        for (const [day, count] of campaign.days) {
            entries.push({ day, count, milli: count * rateMilli, campaign });
        }
    }
    return entries;
}

function emptyBucket() {
    return { whatsappCount: 0, whatsappMilli: 0, emailCount: 0, emailMilli: 0, campaigns: new Set() };
}

function addEntry(bucket, entry) {
    const { channel, campaignId } = entry.campaign;
    bucket[`${channel}Count`] += entry.count;
    bucket[`${channel}Milli`] += entry.milli;
    bucket.campaigns.add(`${channel}:${campaignId}`);
}

function serialize(bucket) {
    return {
        whatsapp: { count: bucket.whatsappCount, costInr: toRupees(bucket.whatsappMilli) },
        email: { count: bucket.emailCount, costInr: toRupees(bucket.emailMilli) },
        totalInr: toRupees(bucket.whatsappMilli + bucket.emailMilli),
        campaigns: bucket.campaigns.size,
    };
}

function rangeTotal(entries, from, to) {
    const bucket = emptyBucket();
    for (const entry of entries) {
        if (entry.day >= from && entry.day <= to) addEntry(bucket, entry);
    }
    return { from, to, ...serialize(bucket) };
}

function buildPeriods(view, anchor, today, firstDay) {
    if (view === "month") {
        const last = monthIndex(today.slice(0, 7));
        const first = Math.max(monthIndex((firstDay || today).slice(0, 7)), last - MAX_MONTHS + 1);
        const periods = [];
        for (let index = Math.min(first, last); index <= last; index += 1) {
            const month = monthFromIndex(index);
            periods.push({ key: month, from: `${month}-01`, to: monthEnd(month) });
        }
        return periods;
    }
    const month = anchor.slice(0, 7);
    const from = view === "week" ? shiftDay(anchor, -6) : `${month}-01`;
    const end = view === "week" ? anchor : monthEnd(month);
    const to = end > today ? today : end;
    const periods = [];
    for (let day = from; day <= to; day = shiftDay(day, 1)) periods.push({ key: day, from: day, to: day });
    return periods;
}

function parseQuery(query, today) {
    const view = query.view === undefined || query.view === "" ? "day" : query.view;
    if (!VIEWS.includes(view)) throw badRequest("Choose a daily, 7-day, or monthly view");
    let anchor = today;
    if (query.date !== undefined && query.date !== "") {
        if (!isDayKey(query.date) || !parseMonth(query.date.slice(0, 7))) throw badRequest("Choose a valid date");
        anchor = query.date > today ? today : query.date;
    }
    return { view, anchor };
}

export async function getBillingAnalytics(query = {}) {
    const today = istDayKey();
    const { view, anchor } = parseQuery(query, today);
    const owned = { zuid: env.zohoCampaigns.ownerZuid };

    const [whatsappDocs, emailDocs, latestWhatsApp, latestEmail] = await Promise.all([
        AisensyData.find({ delivered: { $gt: 0 } })
            .select("campaignId name delivered templateName template.name template.category daily.date daily.delivered aisensyCreatedAt scheduledAt createdAt")
            .lean(),
        ZohoCampaign.find({ ...owned, sent: { $gt: 0 } })
            .select("campaignId name subject sent daily.date daily.sent sentAt scheduledAt zohoCreatedAt createdAt")
            .lean(),
        AisensyData.findOne().sort({ syncedAt: -1 }).select("syncedAt").lean(),
        ZohoCampaign.findOne(owned).sort({ syncedAt: -1 }).select("syncedAt").lean(),
    ]);

    const emailRate = emailRateInr();
    const dayOf = (value) => (value ? istDayKey(value) : "");
    const campaigns = [
        ...whatsappDocs.map((doc) => ({
            channel: "whatsapp",
            campaignId: doc.campaignId,
            name: doc.name,
            detail: doc.templateName || doc.template?.name || "",
            category: String(doc.template?.category || "").toUpperCase(),
            rateInr: whatsappRateInr(doc.template?.category),
            days: allocate(Number(doc.delivered) || 0, doc.daily, "delivered", dayOf(doc.scheduledAt || doc.aisensyCreatedAt || doc.createdAt)),
        })),
        ...emailDocs.map((doc) => ({
            channel: "email",
            campaignId: doc.campaignId,
            name: doc.name,
            detail: doc.subject || "",
            category: "",
            rateInr: emailRate,
            days: allocate(Number(doc.sent) || 0, doc.daily, "sent", dayOf(doc.sentAt || doc.scheduledAt || doc.zohoCreatedAt || doc.createdAt)),
        })),
    ];
    const entries = usageEntries(campaigns);
    const firstDay = entries.reduce((min, entry) => (!min || entry.day < min ? entry.day : min), "");
    const lastDay = entries.reduce((max, entry) => (entry.day > max ? entry.day : max), today);

    const periods = buildPeriods(view, anchor, today, firstDay);
    const from = periods[0].from;
    const to = periods[periods.length - 1].to;
    const buckets = new Map(periods.map((period) => [period.key, emptyBucket()]));
    const total = emptyBucket();
    const byCampaign = new Map();

    for (const entry of entries) {
        if (entry.day < from || entry.day > to) continue;
        const key = view === "month" ? entry.day.slice(0, 7) : entry.day;
        addEntry(buckets.get(key), entry);
        addEntry(total, entry);
        const { campaign } = entry;
        const id = `${campaign.channel}:${campaign.campaignId}`;
        if (!byCampaign.has(id)) {
            byCampaign.set(id, {
                channel: campaign.channel,
                campaignId: campaign.campaignId,
                name: campaign.name,
                detail: campaign.detail,
                category: campaign.category,
                rateInr: campaign.rateInr,
                count: 0,
                milli: 0,
                periods: {},
            });
        }
        const row = byCampaign.get(id);
        row.count += entry.count;
        row.milli += entry.milli;
        const part = (row.periods[key] ||= { count: 0, milli: 0 });
        part.count += entry.count;
        part.milli += entry.milli;
    }

    const thisMonth = today.slice(0, 7);
    return {
        view,
        today,
        date: anchor,
        from,
        to,
        summary: {
            today: rangeTotal(entries, today, today),
            last7Days: rangeTotal(entries, shiftDay(today, -6), today),
            thisMonth: rangeTotal(entries, `${thisMonth}-01`, monthEnd(thisMonth)),
            allTime: rangeTotal(entries, firstDay || today, lastDay),
        },
        total: serialize(total),
        periods: periods.map((period) => ({ ...period, ...serialize(buckets.get(period.key)) })),
        campaigns: [...byCampaign.values()]
            .sort((a, b) => b.milli - a.milli)
            .map(({ milli, periods: parts, ...row }) => ({
                ...row,
                costInr: toRupees(milli),
                periods: Object.fromEntries(
                    Object.entries(parts).map(([key, part]) => [key, { count: part.count, costInr: toRupees(part.milli) }])
                ),
            })),
        rates: { marketing: whatsappRateInr("MARKETING"), utility: whatsappRateInr("UTILITY"), email: emailRate },
        sources: {
            whatsapp: { configured: isAisensyConfigured(), syncedAt: latestWhatsApp?.syncedAt || null },
            email: { configured: isZohoConfigured(), syncedAt: latestEmail?.syncedAt || null },
        },
    };
}

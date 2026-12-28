import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Broadcast from "../models/Broadcast.js";
import AisensyData from "../models/AisensyData.js";
import ZohoCampaign from "../models/ZohoCampaign.js";
import DashboardUser from "../models/DashboardUser.js";
import env from "../config/env.js";
import { BROADCAST_STATUS } from "../constants.js";
import { badRequest } from "../utils/httpError.js";
import { addDays, formatIstRange, istDayKey, istHour, istWeekday, startOfIstWeek, weekFromQuery } from "../utils/ist.js";
import { sendWeeklyReportEmail } from "./mailService.js";

const STATE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../.weekly-report.json");
const WAITING = [BROADCAST_STATUS.PENDING, BROADCAST_STATUS.APPROVED];

function brief(rows, titleKey, atKey) {
    return rows.slice(0, 12).map((row) => ({
        id: String(row._id || row.campaignId),
        title: row[titleKey],
        at: row[atKey] ? new Date(row[atKey]).toISOString() : null,
        status: row.status,
    }));
}

export async function buildWeeklyReport(weekInput) {
    const from = weekInput instanceof Date ? startOfIstWeek(weekInput) : weekFromQuery(weekInput);
    if (!from) throw badRequest("Choose a valid week");
    const to = addDays(from, 7);

    const [created, sentTotals, failedCount, scheduledCount, sentRows, failedRows, scheduledRows, whatsappTotals, campaigns, emailTotals, emailCampaigns] = await Promise.all([
        Broadcast.countDocuments({ createdAt: { $gte: from, $lt: to } }),
        Broadcast.aggregate([
            { $match: { sentAt: { $gte: from, $lt: to } } },
            {
                $group: {
                    _id: null,
                    sent: { $sum: 1 },
                    targeted: { $sum: "$stats.targeted" },
                    delivered: { $sum: "$stats.delivered" },
                    failed: { $sum: "$stats.failed" },
                },
            },
        ]),
        Broadcast.countDocuments({ history: { $elemMatch: { action: "failed", at: { $gte: from, $lt: to } } } }),
        Broadcast.countDocuments({ status: { $in: WAITING }, scheduledAt: { $gte: from, $lt: to } }),
        Broadcast.find({ sentAt: { $gte: from, $lt: to } }).select("title status sentAt stats").sort({ sentAt: -1 }).limit(20).lean(),
        Broadcast.find({ history: { $elemMatch: { action: "failed", at: { $gte: from, $lt: to } } } })
            .select("title status history")
            .sort({ updatedAt: -1 })
            .limit(12)
            .lean(),
        Broadcast.find({ status: { $in: WAITING }, scheduledAt: { $gte: from, $lt: to } })
            .select("title status scheduledAt")
            .sort({ scheduledAt: 1 })
            .limit(12)
            .lean(),
        AisensyData.aggregate([
            { $match: { aisensyCreatedAt: { $gte: from, $lt: to } } },
            {
                $group: {
                    _id: null,
                    campaigns: { $sum: 1 },
                    sent: { $sum: "$sent" },
                    delivered: { $sum: "$delivered" },
                    read: { $sum: "$read" },
                    failed: { $sum: "$failed" },
                },
            },
        ]),
        AisensyData.find({ aisensyCreatedAt: { $gte: from, $lt: to } })
            .select("campaignId name status audienceSize sent delivered read failed templateName template.name template.body template.footer failures aisensyCreatedAt")
            .sort({ failed: -1, aisensyCreatedAt: -1 })
            .limit(20)
            .lean(),
        ZohoCampaign.aggregate([
            {
                $match: {
                    zuid: env.zohoCampaigns.ownerZuid,
                    $or: [{ zohoCreatedAt: { $gte: from, $lt: to } }, { sentAt: { $gte: from, $lt: to } }],
                },
            },
            {
                $group: {
                    _id: null,
                    campaigns: { $sum: 1 },
                    sent: { $sum: "$sent" },
                    delivered: { $sum: "$delivered" },
                    opened: { $sum: "$opened" },
                    clicked: { $sum: "$clicked" },
                    failed: { $sum: "$failed" },
                },
            },
        ]),
        ZohoCampaign.find({
            zuid: env.zohoCampaigns.ownerZuid,
            $or: [{ zohoCreatedAt: { $gte: from, $lt: to } }, { sentAt: { $gte: from, $lt: to } }],
        })
            .select("campaignId name subject status audienceSize sent delivered opened clicked failed failures zohoCreatedAt sentAt")
            .sort({ failed: -1, zohoCreatedAt: -1 })
            .limit(20)
            .lean(),
    ]);

    const sent = sentTotals[0] || {};
    const whatsapp = whatsappTotals[0] || {};
    const email = emailTotals[0] || {};

    return {
        weekStart: istDayKey(from),
        label: formatIstRange(from, to),
        from: from.toISOString(),
        to: to.toISOString(),
        broadcasts: {
            created,
            sent: sent.sent || 0,
            failed: failedCount,
            scheduled: scheduledCount,
            targeted: sent.targeted || 0,
            delivered: sent.delivered || 0,
            deliveryFailed: sent.failed || 0,
            sentItems: sentRows.map((row) => {
                const stats = row.stats || {};
                return {
                    id: String(row._id),
                    title: row.title,
                    at: row.sentAt ? new Date(row.sentAt).toISOString() : null,
                    status: row.status,
                    targeted: stats.targeted || 0,
                    delivered: stats.delivered || 0,
                    failed: stats.failed || 0,
                    skippedNoToken: stats.skippedNoToken || 0,
                };
            }),
            failedItems: failedRows.map((row) => {
                const hit = (row.history || []).find((entry) => entry.action === "failed");
                return { id: String(row._id), title: row.title, at: hit?.at ? new Date(hit.at).toISOString() : null, status: row.status };
            }),
            scheduledItems: brief(scheduledRows, "title", "scheduledAt"),
        },
        whatsapp: {
            campaigns: whatsapp.campaigns || 0,
            sent: whatsapp.sent || 0,
            delivered: whatsapp.delivered || 0,
            read: whatsapp.read || 0,
            failed: whatsapp.failed || 0,
            items: campaigns.map((row) => ({
                id: row.campaignId,
                title: row.name,
                at: row.aisensyCreatedAt ? new Date(row.aisensyCreatedAt).toISOString() : null,
                status: row.status,
                audienceSize: row.audienceSize || 0,
                sent: row.sent || 0,
                delivered: row.delivered || 0,
                read: row.read || 0,
                failed: row.failed || 0,
                templateName: row.templateName || row.template?.name || "",
                templateBody: row.template?.body || "",
                templateFooter: row.template?.footer || "",
                failures: [...(row.failures || [])]
                    .sort((a, b) => (b.count || 0) - (a.count || 0))
                    .slice(0, 3)
                    .map((failure) => ({
                        code: failure.code || "",
                        reason: failure.reason || "Unknown failure",
                        count: failure.count || 0,
                    })),
            })),
        },
        email: {
            campaigns: email.campaigns || 0,
            sent: email.sent || 0,
            delivered: email.delivered || 0,
            opened: email.opened || 0,
            clicked: email.clicked || 0,
            failed: email.failed || 0,
            items: emailCampaigns.map((row) => ({
                id: row.campaignId,
                title: row.name,
                at: (row.sentAt || row.zohoCreatedAt) ? new Date(row.sentAt || row.zohoCreatedAt).toISOString() : null,
                status: row.status,
                audienceSize: row.audienceSize || 0,
                sent: row.sent || 0,
                delivered: row.delivered || 0,
                opened: row.opened || 0,
                clicked: row.clicked || 0,
                failed: row.failed || 0,
                subject: row.subject || "",
                failures: [...(row.failures || [])]
                    .sort((a, b) => (b.count || 0) - (a.count || 0))
                    .slice(0, 3)
                    .map((failure) => ({
                        code: failure.code || "",
                        reason: failure.reason || "Unknown failure",
                        count: failure.count || 0,
                    })),
            })),
        },
    };
}

async function readState() {
    try {
        const raw = await readFile(STATE_PATH, "utf8");
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed.weeks) ? parsed.weeks : [];
    } catch {
        return [];
    }
}

async function markSent(weekKey) {
    const weeks = [...new Set([weekKey, ...(await readState())])].slice(0, 16);
    await writeFile(STATE_PATH, JSON.stringify({ weeks }, null, 2));
}

export async function emailWeeklyReport(weekInput) {
    const from = weekInput ? weekFromQuery(weekInput) : addDays(startOfIstWeek(new Date()), -7);
    if (!from) throw badRequest("Choose a valid week");
    const report = await buildWeeklyReport(from);

    if (!env.mailer.user || !env.mailer.pass) {
        console.warn(`[Report] Mailer is not configured. Weekly report ${report.label} was not emailed.`);
        return { mailed: false, recipients: 0, failed: 0, label: report.label, weekStart: report.weekStart };
    }

    const users = await DashboardUser.find({ isActive: true }).select("name email").lean();
    let recipients = 0;
    let failed = 0;
    for (const user of users) {
        try {
            await sendWeeklyReportEmail({ to: user.email, name: user.name, report });
            recipients += 1;
        } catch (error) {
            failed += 1;
            console.error(`[Report] Email to ${user.email} failed:`, error.message);
        }
    }
    return { mailed: true, recipients, failed, label: report.label, weekStart: report.weekStart };
}

/** Monday 09:00 IST onward, email the week that just finished. Once per week. */
export async function maybeSendWeeklyReport() {
    const now = new Date();
    const afterMondayMorning = istWeekday(now) !== "Mon" || istHour(now) >= 9;
    if (!afterMondayMorning) return;

    const previous = addDays(startOfIstWeek(now), -7);
    const key = istDayKey(previous);
    const sent = await readState();
    if (sent.includes(key)) return;

    try {
        const result = await emailWeeklyReport(key);
        if (result.mailed && result.recipients === 0 && result.failed > 0) return;
        await markSent(key);
        console.log(`[Report] Weekly report ${result.label}: emailed ${result.recipients}, failed ${result.failed}`);
    } catch (error) {
        console.error("[Report] Weekly report failed:", error.message);
    }
}

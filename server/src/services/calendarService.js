import Broadcast from "../models/Broadcast.js";
import NotificationRule from "../models/NotificationRule.js";
import AisensyData from "../models/AisensyData.js";
import ZohoCampaign from "../models/ZohoCampaign.js";
import env from "../config/env.js";
import { BROADCAST_STATUS, RULE_STATUS } from "../constants.js";
import { badRequest } from "../utils/httpError.js";
import { istDayKey, monthRange, parseMonth } from "../utils/ist.js";

const WAITING = [BROADCAST_STATUS.PENDING, BROADCAST_STATUS.APPROVED, BROADCAST_STATUS.IN_PROGRESS];

function inRange(value, from, to) {
    if (!value) return false;
    const time = new Date(value).getTime();
    return time >= from.getTime() && time < to.getTime();
}

export async function monthEvents(monthQuery) {
    const parsed = parseMonth(monthQuery);
    if (!parsed) throw badRequest("Choose a valid month");
    const { from, to } = monthRange(parsed.year, parsed.month);

    const [broadcasts, rules, campaigns, emails] = await Promise.all([
        Broadcast.find({
            $or: [
                { sentAt: { $gte: from, $lt: to } },
                { status: { $in: WAITING }, scheduledAt: { $gte: from, $lt: to } },
                { history: { $elemMatch: { action: "failed", at: { $gte: from, $lt: to } } } },
            ],
        })
            .select("title status scheduledAt sentAt history.action history.at")
            .sort({ scheduledAt: 1, sentAt: 1 })
            .limit(500)
            .lean(),
        NotificationRule.find({
            status: RULE_STATUS.APPROVED,
            "trigger.kind": "schedule",
            nextRunAt: { $gte: from, $lt: to },
        })
            .select("name nextRunAt status")
            .sort({ nextRunAt: 1 })
            .limit(200)
            .lean(),
        AisensyData.find({
            $or: [
                { aisensyCreatedAt: { $gte: from, $lt: to } },
                { status: "SCHEDULED", scheduledAt: { $gte: from, $lt: to } },
            ],
        })
            .select("campaignId name status sent delivered read failed aisensyCreatedAt scheduledAt")
            .sort({ scheduledAt: 1, aisensyCreatedAt: 1 })
            .limit(500)
            .lean(),
        ZohoCampaign.find({
            zuid: env.zohoCampaigns.ownerZuid,
            $or: [
                { zohoCreatedAt: { $gte: from, $lt: to } },
                { sentAt: { $gte: from, $lt: to } },
                { status: "SCHEDULED", scheduledAt: { $gte: from, $lt: to } },
            ],
        })
            .select("campaignId name status sent delivered opened failed zohoCreatedAt scheduledAt sentAt")
            .sort({ scheduledAt: 1, zohoCreatedAt: 1 })
            .limit(500)
            .lean(),
    ]);

    const events = [];

    for (const item of broadcasts) {
        const failedHit = (item.history || []).find((entry) => entry.action === "failed" && inRange(entry.at, from, to));
        const executedAt = inRange(item.sentAt, from, to) ? item.sentAt : failedHit?.at;
        const waiting = WAITING.includes(item.status) && item.scheduledAt;
        if (executedAt && inRange(executedAt, from, to)) {
            events.push({
                id: String(item._id),
                source: "broadcast",
                state: "executed",
                status: item.status,
                title: item.title,
                at: new Date(executedAt).toISOString(),
                day: istDayKey(executedAt),
                href: `/broadcasts/${item._id}`,
            });
        } else if (waiting && inRange(item.scheduledAt, from, to)) {
            events.push({
                id: String(item._id),
                source: "broadcast",
                state: "scheduled",
                status: item.status,
                title: item.title,
                at: new Date(item.scheduledAt).toISOString(),
                day: istDayKey(item.scheduledAt),
                href: `/broadcasts/${item._id}`,
            });
        }
    }

    for (const rule of rules) {
        events.push({
            id: String(rule._id),
            source: "rule",
            state: "scheduled",
            status: rule.status,
            title: rule.name,
            at: new Date(rule.nextRunAt).toISOString(),
            day: istDayKey(rule.nextRunAt),
            href: `/rules/${rule._id}`,
        });
    }

    for (const campaign of campaigns) {
        const scheduled = campaign.status === "SCHEDULED" && campaign.scheduledAt;
        const at = scheduled ? campaign.scheduledAt : campaign.aisensyCreatedAt;
        if (!at || !inRange(at, from, to)) continue;
        events.push({
            id: campaign.campaignId,
            source: "whatsapp",
            state: scheduled ? "scheduled" : "executed",
            status: campaign.status,
            title: campaign.name,
            at: new Date(at).toISOString(),
            day: istDayKey(at),
            href: `/whatsapp/${campaign.campaignId}`,
            sent: campaign.sent || 0,
            delivered: campaign.delivered || 0,
            failed: campaign.failed || 0,
        });
    }

    for (const campaign of emails) {
        const scheduled = campaign.status === "SCHEDULED" && campaign.scheduledAt;
        const at = scheduled ? campaign.scheduledAt : campaign.sentAt || campaign.zohoCreatedAt;
        if (!at || !inRange(at, from, to)) continue;
        events.push({
            id: campaign.campaignId,
            source: "email",
            state: scheduled ? "scheduled" : "executed",
            status: campaign.status,
            title: campaign.name,
            at: new Date(at).toISOString(),
            day: istDayKey(at),
            href: `/email/${campaign.campaignId}`,
            sent: campaign.sent || 0,
            delivered: campaign.delivered || 0,
            failed: campaign.failed || 0,
        });
    }

    events.sort((a, b) => a.at.localeCompare(b.at));

    return {
        month: `${parsed.year}-${String(parsed.month).padStart(2, "0")}`,
        from: from.toISOString(),
        to: to.toISOString(),
        events,
    };
}

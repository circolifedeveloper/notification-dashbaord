import mongoose from "mongoose";
import NotificationRule from "../models/NotificationRule.js";
import RuleRun from "../models/RuleRun.js";
import Broadcast from "../models/Broadcast.js";
import { customersCollection } from "../config/collections.js";
import { DASHBOARD_ROLES, RULE_RUN_STATUS, RULE_STATUS } from "../constants.js";
import { actorOf } from "./broadcastService.js";
import { publishRuleEvaluate } from "./ruleQueueService.js";
import { dispatchBroadcast } from "./dispatchService.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { escapeRegex, isObjectId, normalizeRuleInput, parsePagination } from "../utils/validation.js";

function isFiveMinuteSchedulerRule(rule) {
    return (rule.conditions?.all || []).some((clause) => clause.field === "scheduler.startsWithinMinutes");
}

function rulePriority(rule) {
    const fields = (rule.conditions?.all || []).map((clause) => clause.field);
    if (fields.includes("analytics.hasYesterdayData")) return 1;
    if (fields.includes("analytics.highConsumption")) return 2;
    if (
        fields.includes("analytics.hasWeekData") ||
        fields.includes("analytics.weekPattern") ||
        fields.includes("analytics.lowConsumption") ||
        fields.includes("analytics.idleUnits") ||
        fields.includes("analytics.peakWindow") ||
        fields.includes("analytics.nightCooling") ||
        fields.includes("analytics.setTemp")
    ) {
        return 3;
    }
    if (fields.includes("scheduler.startsWithinMinutes")) return 4;
    return 5;
}

function intervalMs(rule) {
    if (isFiveMinuteSchedulerRule(rule)) return 60 * 1000;
    const minutes = rule.trigger?.intervalMinutes || 60;
    return minutes * 60 * 1000;
}

function scheduleWindowKey(rule) {
    return String(Math.floor(Date.now() / intervalMs(rule)));
}

async function publishRun(rule, run, reason) {
    const payload = {
        v: 1,
        ruleId: String(rule._id),
        runId: String(run._id),
        idempotencyKey: run.idempotencyKey,
        triggeredAt: new Date().toISOString(),
        reason,
    };
    await publishRuleEvaluate(payload);
    run.publishedAt = new Date();
    run.error = undefined;
    await run.save();

    const set = { lastEnqueuedAt: new Date() };
    if (reason === "schedule") set.nextRunAt = new Date(Date.now() + intervalMs(rule));
    await NotificationRule.updateOne({ _id: rule._id }, { $set: set });
    return run;
}

export async function enqueueRuleJob(rule, { reason }) {
    const window = reason === "manual" ? `manual:${Date.now()}` : scheduleWindowKey(rule);
    const idempotencyKey = `${rule._id}:${window}`;

    let run;
    try {
        run = await RuleRun.create({
            ruleId: rule._id,
            idempotencyKey,
            status: RULE_RUN_STATUS.QUEUED,
            reason,
            enqueuedAt: new Date(),
        });
    } catch (error) {
        if (error?.code !== 11000) throw error;
        run = await RuleRun.findOne({ idempotencyKey });
        if (!run) throw error;
        if (run.publishedAt || run.status !== RULE_RUN_STATUS.QUEUED) return run;
    }

    try {
        return await publishRun(rule, run, reason);
    } catch (error) {
        run.error = String(error.message || error).slice(0, 1000);
        await run.save();
        return run;
    }
}

export async function retryUnpublishedRuns() {
    const pending = await RuleRun.find({
        status: RULE_RUN_STATUS.QUEUED,
        $or: [{ publishedAt: null }, { publishedAt: { $exists: false } }],
    })
        .sort({ enqueuedAt: 1 })
        .limit(20);

    for (const run of pending) {
        const rule = await NotificationRule.findById(run.ruleId);
        if (!rule || rule.status !== RULE_STATUS.APPROVED) continue;
        try {
            await publishRun(rule, run, run.reason);
        } catch (error) {
            run.error = String(error.message || error).slice(0, 1000);
            await run.save();
        }
    }
}

export async function enqueueDueRules() {
    await retryUnpublishedRuns();

    const due = await NotificationRule.find({
        status: RULE_STATUS.APPROVED,
        "trigger.kind": "schedule",
        nextRunAt: { $lte: new Date() },
    })
        .sort({ nextRunAt: 1 })
        .limit(20);

    due.sort((left, right) => rulePriority(left) - rulePriority(right) || new Date(left.nextRunAt) - new Date(right.nextRunAt));

    for (const rule of due) {
        await enqueueRuleJob(rule, { reason: "schedule" }).catch((error) =>
            console.error(`[Rules] Enqueue ${rule._id} failed:`, error.message)
        );
    }
}

export async function createRule(user, body) {
    const input = normalizeRuleInput(body);
    const by = actorOf(user);
    return NotificationRule.create({
        ...input,
        status: RULE_STATUS.PENDING,
        nextRunAt: null,
        createdBy: by,
        updatedBy: by,
        history: [{ action: "created", by }],
    });
}

export async function listRules(user, query) {
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 10 });
    const filter = {};

    if (query.status) {
        const statuses = String(query.status)
            .split(",")
            .filter((status) => Object.values(RULE_STATUS).includes(status));
        if (statuses.length) filter.status = { $in: statuses };
    }
    if (query.triggerKind && RULE_TRIGGER_KINDS_SAFE(query.triggerKind)) {
        filter["trigger.kind"] = query.triggerKind;
    }
    if (query.createdBy === "me") filter["createdBy.id"] = user._id;
    else if (isObjectId(query.createdBy)) filter["createdBy.id"] = new mongoose.Types.ObjectId(query.createdBy);

    const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
    if (search) {
        const re = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ name: re }, { description: re }, { "template.title": re }, { "createdBy.name": re }, { "createdBy.email": re }];
    }

    const [items, total] = await Promise.all([
        NotificationRule.find(filter).select("-history").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        NotificationRule.countDocuments(filter),
    ]);

    return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

function RULE_TRIGGER_KINDS_SAFE(value) {
    return value === "schedule" || value === "manual";
}

export async function getRule(id) {
    const rule = await NotificationRule.findById(id).lean();
    if (!rule) throw notFound("Rule not found");

    const customers = rule.audience?.customerIds?.length
        ? await customersCollection()
              .find(
                  { _id: { $in: rule.audience.customerIds } },
                  { projection: { customerId: 1, customerName: 1, brandName: 1 } }
              )
              .toArray()
        : [];

    const [runs, broadcasts] = await Promise.all([
        RuleRun.find({ ruleId: rule._id }).sort({ createdAt: -1 }).limit(20).lean(),
        Broadcast.find({ "source.ruleId": rule._id }).select("-history").sort({ createdAt: -1 }).limit(20).lean(),
    ]);

    return { ...rule, audienceCustomers: customers, runs, broadcasts };
}

function assertCanEdit(user, rule) {
    const isOwner = String(rule.createdBy?.id) === String(user._id);
    if (!isOwner && user.role !== DASHBOARD_ROLES.SUPER_ADMIN) {
        throw forbidden("Only the creator or a superAdmin can edit this rule");
    }
}

export async function updateRule(user, id, body) {
    const rule = await NotificationRule.findById(id);
    if (!rule) throw notFound("Rule not found");
    assertCanEdit(user, rule);

    const input = normalizeRuleInput(body);
    const by = actorOf(user);
    const wasApproved = rule.status === RULE_STATUS.APPROVED || rule.status === RULE_STATUS.PAUSED;

    Object.assign(rule, input);
    rule.status = RULE_STATUS.PENDING;
    rule.nextRunAt = null;
    rule.updatedBy = by;
    if (wasApproved) {
        rule.reviewedBy = undefined;
        rule.reviewedAt = undefined;
    }
    rule.history.push({ action: wasApproved ? "resubmitted" : "updated", by });
    await rule.save();
    return rule;
}

export async function approveRule(user, id, note) {
    const by = actorOf(user);
    const comment = typeof note === "string" ? note.trim().slice(0, 500) : "";
    const rule = await NotificationRule.findOneAndUpdate(
        { _id: id, status: RULE_STATUS.PENDING },
        {
            $set: {
                status: RULE_STATUS.APPROVED,
                reviewedBy: by,
                reviewedAt: new Date(),
                nextRunAt: new Date(),
            },
            $push: { history: { action: "approved", by, ...(comment ? { note: comment } : {}), at: new Date() } },
        },
        { returnDocument: "after" }
    );

    if (!rule) {
        const exists = await NotificationRule.exists({ _id: id });
        if (!exists) throw notFound("Rule not found");
        throw conflict("Only pending rules can be approved");
    }
    return rule;
}

export async function pauseRule(user, id) {
    const by = actorOf(user);
    const rule = await NotificationRule.findOneAndUpdate(
        { _id: id, status: RULE_STATUS.APPROVED },
        {
            $set: { status: RULE_STATUS.PAUSED, updatedBy: by },
            $push: { history: { action: "paused", by, at: new Date() } },
        },
        { returnDocument: "after" }
    );
    if (!rule) {
        const exists = await NotificationRule.exists({ _id: id });
        if (!exists) throw notFound("Rule not found");
        throw conflict("Only approved rules can be paused");
    }
    return rule;
}

export async function resumeRule(user, id) {
    const by = actorOf(user);
    const rule = await NotificationRule.findOneAndUpdate(
        { _id: id, status: RULE_STATUS.PAUSED },
        {
            $set: { status: RULE_STATUS.APPROVED, updatedBy: by, nextRunAt: new Date() },
            $push: { history: { action: "resumed", by, at: new Date() } },
        },
        { returnDocument: "after" }
    );
    if (!rule) {
        const exists = await NotificationRule.exists({ _id: id });
        if (!exists) throw notFound("Rule not found");
        throw conflict("Only paused rules can be resumed");
    }
    return rule;
}

async function waitForRun(runId, timeoutMs = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        const run = await RuleRun.findById(runId);
        if (run && ["created", "skipped", "failed"].includes(run.status)) return run;
        await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return RuleRun.findById(runId);
}

export async function runRuleOnce(user, id) {
    const rule = await NotificationRule.findById(id);
    if (!rule) throw notFound("Rule not found");
    if (rule.status !== RULE_STATUS.APPROVED) throw conflict("Only approved rules can be run");
    const queued = await enqueueRuleJob(rule, { reason: "manual" });
    if (!queued?.publishedAt) return queued;

    const run = await waitForRun(queued._id);
    if (run?.status === "created" && run.broadcastId) {
        await dispatchBroadcast(run.broadcastId);
        return RuleRun.findById(run._id);
    }
    return run || queued;
}

export async function listRuleRuns(id, query) {
    const exists = await NotificationRule.exists({ _id: id });
    if (!exists) throw notFound("Rule not found");
    const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
    const filter = { ruleId: id };
    const [items, total] = await Promise.all([
        RuleRun.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        RuleRun.countDocuments(filter),
    ]);
    return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export function ruleJobPublished(run) {
    return Boolean(run?.publishedAt);
}

/**
 * Seed Procyon Star AC / analytics / scheduler / device rules (pending until Super Admin approves).
 * Usage: node scripts/seedProcyonStarRules.js
 * Re-run updates templates and conditions. Existing status is kept.
 */
import mongoose from "mongoose";
import { connectDb } from "../src/config/db.js";
import { customersCollection } from "../src/config/collections.js";
import DashboardUser from "../src/models/DashboardUser.js";
import NotificationRule from "../src/models/NotificationRule.js";
import { DASHBOARD_ROLES, RULE_STATUS } from "../src/constants.js";

const CUSTOMER_ID = "67b7120e222b7cadcc32b658";

function actorOf(user) {
    return { id: user._id, name: user.name, email: user.email, role: user.role };
}

const RULES = [
    {
        name: "Procyon Star · AC starts in 5 minutes",
        description: "Notify Procyon Star users 5 minutes before an AC schedule starts.",
        trigger: { kind: "schedule", intervalMinutes: 5, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [
                { field: "scheduler.action", op: "eq", value: "start" },
                { field: "scheduler.startsWithinMinutes", op: "lte", value: 5 },
            ],
        },
        throttle: { cooldownMinutes: 60, maxBroadcastsPerDay: 1 },
        template: {
            title: "❄️ Cooling starts soon",
            body: "Your ACs will turn on shortly. Tap if you want to change today's start.",
            category: "Info",
            subCategory: "Reminder",
            screen: "schedule",
            content: [{ type: "button", label: "Check schedule", screen: "schedule" }],
        },
    },
    {
        name: "Procyon Star · AC stops in 5 minutes",
        description: "Notify Procyon Star users 5 minutes before an AC schedule turns units off.",
        trigger: { kind: "schedule", intervalMinutes: 5, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [
                { field: "scheduler.action", op: "eq", value: "off" },
                { field: "scheduler.startsWithinMinutes", op: "lte", value: 5 },
            ],
        },
        throttle: { cooldownMinutes: 60, maxBroadcastsPerDay: 1 },
        template: {
            title: "🌙 Cooling ends soon",
            body: "Your ACs will turn off shortly. Tap if you still need them running.",
            category: "Info",
            subCategory: "Reminder",
            screen: "schedule",
            content: [{ type: "button", label: "Check schedule", screen: "schedule" }],
        },
    },
    {
        name: "Procyon Star · Self-clean in 5 minutes",
        description: "Notify Procyon Star users 5 minutes before a self-clean cycle.",
        trigger: { kind: "schedule", intervalMinutes: 5, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [
                { field: "scheduler.action", op: "eq", value: "clean" },
                { field: "scheduler.startsWithinMinutes", op: "lte", value: 5 },
            ],
        },
        throttle: { cooldownMinutes: 60, maxBroadcastsPerDay: 1 },
        template: {
            title: "✨ Self-clean starts soon",
            body: "A clean cycle is about to begin. Cooling may pause for a little while. Tap to see your ACs.",
            category: "Info",
            subCategory: "Reminder",
            screen: "devices",
            content: [{ type: "button", label: "See my ACs", screen: "devices" }],
        },
    },
    {
        name: "Procyon Star · High AC consumption",
        description: "Alert when yesterday's AC energy is well above the recent daily average.",
        trigger: { kind: "schedule", intervalMinutes: 60, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.highConsumption", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 1440, maxBroadcastsPerDay: 1 },
        template: {
            title: "⚡ Energy use looks higher than usual",
            body: "Yesterday's cooling used more energy than a normal day. Tap to see what drove it.",
            category: "Info",
            subCategory: "Warning",
            screen: "analytics",
            content: [{ type: "button", label: "See why", screen: "analytics" }],
        },
    },
    {
        name: "Procyon Star · Daily AC digest",
        description: "Morning summary of yesterday's AC energy, hours, and on/off times.",
        trigger: { kind: "schedule", intervalMinutes: 1440, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.hasYesterdayData", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 1440, maxBroadcastsPerDay: 1 },
        template: {
            title: "📊 Your AC day is ready",
            body: "Yesterday's cooling summary is waiting in the app. Tap to see how the site ran.",
            category: "Info",
            subCategory: "Information",
            screen: "analytics",
            content: [{ type: "button", label: "See my day", screen: "analytics" }],
        },
    },
    {
        name: "Procyon Star · Weekly analytics review",
        description: "Weekly summary of AC hours, energy, and typical on/off times.",
        trigger: { kind: "schedule", intervalMinutes: 10080, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [
                { field: "analytics.hasWeekData", op: "eq", value: true },
                { field: "analytics.weekPattern", op: "eq", value: true },
            ],
        },
        throttle: { cooldownMinutes: 10080, maxBroadcastsPerDay: 1 },
        template: {
            title: "📅 Your week in cooling is ready",
            body: "See how the site ran this week and when cooling usually starts and stops.",
            category: "Info",
            subCategory: "Information",
            screen: "analytics",
            content: [{ type: "button", label: "See this week", screen: "analytics" }],
        },
    },
    {
        name: "Procyon Star · Suggested AC schedule",
        description: "Suggest ON and OFF schedule times from the last 7 days of AC usage.",
        trigger: { kind: "schedule", intervalMinutes: 10080, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.weekPattern", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 10080, maxBroadcastsPerDay: 1 },
        template: {
            title: "⏰ Your ACs have a usual rhythm",
            body: "The site tends to start and stop around the same times. Tap to set one schedule for every unit.",
            category: "Info",
            subCategory: "Reminder",
            screen: "schedule",
            content: [
                { type: "button", label: "Set this schedule", screen: "schedule" },
                { type: "button", label: "See the pattern", screen: "analytics" },
            ],
        },
    },
    {
        name: "Procyon Star · After-hours AC still on",
        description: "Alert when an AC is still on after today's last stop schedule.",
        trigger: { kind: "schedule", intervalMinutes: 15, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "device.afterHoursOn", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 1 },
        template: {
            title: "💡 Some ACs are still cooling",
            body: "Cooling is still on after the last stop time. Tap to switch them off if the site is closed.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [{ type: "button", label: "Check my ACs", screen: "devices" }],
        },
    },
    {
        name: "Procyon Star · Device offline",
        description: "Alert when an AC IoT has not come online for 30 minutes.",
        trigger: { kind: "schedule", intervalMinutes: 15, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "device.offlineMinutes", op: "gte", value: 30 }],
        },
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 1 },
        template: {
            title: "📡 Some ACs need a look",
            body: "A few units have been quiet for a while. Tap to check them now.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [{ type: "button", label: "Check my ACs", screen: "devices" }],
        },
    },
    {
        name: "Procyon Star · Unusual set temperature",
        description: "Alert when a unit's set temperature is far from the site typical range.",
        trigger: { kind: "schedule", intervalMinutes: 60, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "device.unusualSetTemp", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 1 },
        template: {
            title: "🌡️ Some ACs are set differently",
            body: "A few units are much colder or warmer than the rest. Tap to review the setpoints.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [{ type: "button", label: "Review setpoints", screen: "devices" }],
        },
    },
    {
        name: "Procyon Star · Weekend leftover cooling",
        description: "Alert when AC is on or consuming energy on Saturday or Sunday.",
        trigger: { kind: "schedule", intervalMinutes: 60, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.weekendConsumption", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 1 },
        template: {
            title: "🏠 Cooling is running this weekend",
            body: "The site is using energy on a day it is often closed. Tap to check the ACs or the usage. 👀",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [
                { type: "button", label: "Check my ACs", screen: "devices" },
                { type: "button", label: "See usage", screen: "analytics" },
            ],
        },
    },
    {
        name: "Procyon Star · Lighter energy day",
        description: "Tell the site when yesterday's AC energy was well below the recent daily average.",
        trigger: { kind: "schedule", intervalMinutes: 1440, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.lowConsumption", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 1440, maxBroadcastsPerDay: 1 },
        template: {
            title: "🌿 A lighter cooling day",
            body: "Yesterday used less energy than a normal day. Tap to see the quieter day.",
            category: "Info",
            subCategory: "Information",
            screen: "analytics",
            content: [{ type: "button", label: "See my day", screen: "analytics" }],
        },
    },
    {
        name: "Procyon Star · Many ACs stayed off",
        description: "Tell the site when fewer than usual ACs reported usage yesterday.",
        trigger: { kind: "schedule", intervalMinutes: 1440, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.idleUnits", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 1440, maxBroadcastsPerDay: 1 },
        template: {
            title: "👀 Some ACs stayed quiet yesterday",
            body: "Not every unit ran. Tap to check if any AC should have been on.",
            category: "Info",
            subCategory: "Information",
            screen: "devices",
            content: [
                { type: "button", label: "Check my ACs", screen: "devices" },
                { type: "button", label: "See usage", screen: "analytics" },
            ],
        },
    },
    {
        name: "Procyon Star · Peak cooling window",
        description: "Share the busiest cooling window from the last 7 days of analytics.",
        trigger: { kind: "schedule", intervalMinutes: 10080, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.peakWindow", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 10080, maxBroadcastsPerDay: 1 },
        template: {
            title: "☀️ {{peakLabel}} is when your ACs work hardest",
            body: "This week's cooling was busiest in one part of the day. Tap to see the pattern.",
            category: "Info",
            subCategory: "Information",
            screen: "usagePattern",
            content: [{ type: "button", label: "See my pattern", screen: "usagePattern" }],
        },
    },
    {
        name: "Procyon Star · Night cooling",
        description: "Alert when analytics show meaningful AC runtime overnight.",
        trigger: { kind: "schedule", intervalMinutes: 10080, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.nightCooling", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 10080, maxBroadcastsPerDay: 1 },
        template: {
            title: "🌃 Your ACs ran overnight",
            body: "Overnight cooling showed up this week. Tap to set an OFF time if the site should be closed.",
            category: "Info",
            subCategory: "Warning",
            screen: "schedule",
            content: [{ type: "button", label: "Set night OFF", screen: "schedule" }],
        },
    },
    {
        name: "Procyon Star · Typical set temperature",
        description: "Share the site's average AC set temperature from the last 7 days.",
        trigger: { kind: "schedule", intervalMinutes: 10080, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.setTemp", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 10080, maxBroadcastsPerDay: 1 },
        template: {
            title: "🌡️ Your usual AC setpoint is ready",
            body: "See how the site was set this week. A slightly warmer setting can save energy. Tap to review the units.",
            category: "Info",
            subCategory: "Information",
            screen: "devices",
            content: [{ type: "button", label: "Review setpoints", screen: "devices" }],
        },
    },
];

async function main() {
    await connectDb();

    const customer = await customersCollection().findOne({ _id: new mongoose.Types.ObjectId(CUSTOMER_ID) });
    if (!customer) {
        throw new Error("PROCYON STAR PRIVATE LIMITED was not found");
    }

    const creator =
        (await DashboardUser.findOne({ role: DASHBOARD_ROLES.SUPER_ADMIN, isActive: true })) ||
        (await DashboardUser.findOne({ isActive: true }));
    if (!creator) throw new Error("No dashboard user found to set as rule creator");
    const by = actorOf(creator);

    const audience = { mode: "customers", customerIds: [customer._id], roles: [] };
    let created = 0;
    let updated = 0;

    for (const spec of RULES) {
        const existing = await NotificationRule.findOne({ name: spec.name });
        if (existing) {
            existing.description = spec.description;
            existing.trigger = spec.trigger;
            existing.conditions = spec.conditions;
            existing.throttle = spec.throttle;
            existing.template = spec.template;
            existing.audience = audience;
            existing.updatedBy = by;
            existing.history.push({ action: "updated", by, note: "Removed numbers and added emoji to notification copy" });
            await existing.save();
            updated += 1;
            console.log(`Updated (${existing.status}): ${spec.name}`);
            continue;
        }
        await NotificationRule.create({
            ...spec,
            audience,
            status: RULE_STATUS.PENDING,
            nextRunAt: null,
            createdBy: by,
            updatedBy: by,
            history: [{ action: "created", by, note: "Seeded for Procyon Star Private Limited" }],
        });
        created += 1;
        console.log(`Created pending: ${spec.name}`);
    }

    console.log(`Done. created=${created} updated=${updated} customer=${customer.customerName} (${customer.customerId})`);
    await mongoose.disconnect();
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});

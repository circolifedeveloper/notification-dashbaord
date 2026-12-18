/**
 * Seed Procyon Star AC / analytics / scheduler / device rules (pending until Super Admin approves).
 * Usage: node scripts/seedProcyonStarRules.js
 * Safe to re-run: existing names are skipped.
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
        throttle: { cooldownMinutes: 5, maxBroadcastsPerDay: 24 },
        template: {
            title: "AC will start in 5 minutes",
            body: "A scheduled AC at Procyon Star is about to turn on. Open Devices if you need to change it.",
            category: "Info",
            subCategory: "Reminder",
            screen: "devices",
            content: [{ type: "button", label: "Open devices", screen: "devices" }],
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
        throttle: { cooldownMinutes: 5, maxBroadcastsPerDay: 24 },
        template: {
            title: "AC will turn off in 5 minutes",
            body: "A scheduled AC at Procyon Star is about to turn off. Open Devices if you still need cooling.",
            category: "Info",
            subCategory: "Reminder",
            screen: "devices",
            content: [{ type: "button", label: "Open devices", screen: "devices" }],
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
        throttle: { cooldownMinutes: 5, maxBroadcastsPerDay: 12 },
        template: {
            title: "Self-clean starts in 5 minutes",
            body: "An AC self-clean cycle at Procyon Star is about to run. Units may pause cooling during the cycle.",
            category: "Info",
            subCategory: "Reminder",
            screen: "devices",
            content: [{ type: "button", label: "Open devices", screen: "devices" }],
        },
    },
    {
        name: "Procyon Star · High AC consumption",
        description: "Alert when today's AC energy is well above the recent daily average.",
        trigger: { kind: "schedule", intervalMinutes: 60, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.highConsumption", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 3 },
        template: {
            title: "AC consumption is higher than usual",
            body: "Procyon Star AC energy so far today is above the recent average. Check Analytics to see which units are driving it.",
            category: "Info",
            subCategory: "Warning",
            screen: "analytics",
            content: [{ type: "button", label: "Open analytics", screen: "analytics" }],
        },
    },
    {
        name: "Procyon Star · Daily AC digest",
        description: "Morning summary that yesterday's AC consumption data is ready.",
        trigger: { kind: "schedule", intervalMinutes: 1440, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.hasYesterdayData", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 1440, maxBroadcastsPerDay: 1 },
        template: {
            title: "Yesterday's AC usage is ready",
            body: "Review yesterday's AC hours and energy for Procyon Star in Analytics.",
            category: "Info",
            subCategory: "Information",
            screen: "analytics",
            content: [{ type: "button", label: "Open analytics", screen: "analytics" }],
        },
    },
    {
        name: "Procyon Star · Weekly analytics review",
        description: "Weekly reminder to review AC hours, energy, and usage pattern.",
        trigger: { kind: "schedule", intervalMinutes: 10080, timezone: "Asia/Kolkata" },
        conditions: {
            version: 1,
            all: [{ field: "analytics.hasWeekData", op: "eq", value: true }],
        },
        throttle: { cooldownMinutes: 10080, maxBroadcastsPerDay: 1 },
        template: {
            title: "Weekly AC analytics review",
            body: "Last week's AC usage for Procyon Star is ready. Open Analytics for hours, energy, and usage pattern.",
            category: "Info",
            subCategory: "Information",
            screen: "analytics",
            content: [{ type: "button", label: "Open analytics", screen: "analytics" }],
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
        throttle: { cooldownMinutes: 60, maxBroadcastsPerDay: 4 },
        template: {
            title: "An AC is still on after hours",
            body: "A Procyon Star unit is still running after the last stop schedule. Open Devices to turn it off if the site is closed.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [{ type: "button", label: "Open devices", screen: "devices" }],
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
        throttle: { cooldownMinutes: 60, maxBroadcastsPerDay: 6 },
        template: {
            title: "An AC is offline",
            body: "A Procyon Star AC has not reported online for 30 minutes. Open Devices to check the unit.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [{ type: "button", label: "Open devices", screen: "devices" }],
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
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 3 },
        template: {
            title: "Unusual AC set temperature",
            body: "A Procyon Star AC is set much colder or warmer than usual. Open Devices if that was not intended.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [{ type: "button", label: "Open devices", screen: "devices" }],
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
        throttle: { cooldownMinutes: 180, maxBroadcastsPerDay: 4 },
        template: {
            title: "AC is running on the weekend",
            body: "Procyon Star has AC on or using energy on Saturday or Sunday. Open Devices if the site should be closed.",
            category: "Info",
            subCategory: "Warning",
            screen: "devices",
            content: [
                { type: "button", label: "Open devices", screen: "devices" },
                { type: "button", label: "Open analytics", screen: "analytics" },
            ],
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
    let skipped = 0;

    for (const spec of RULES) {
        const existing = await NotificationRule.findOne({ name: spec.name });
        if (existing) {
            skipped += 1;
            console.log(`Skip (exists): ${spec.name}`);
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

    console.log(`Done. created=${created} skipped=${skipped} customer=${customer.customerName} (${customer.customerId})`);
    await mongoose.disconnect();
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});

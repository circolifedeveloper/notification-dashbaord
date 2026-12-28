import { createContext, useContext, useEffect, useState } from "react";
import { metaApi } from "../api/endpoints.js";

const EnumsContext = createContext(null);

const FALLBACK = {
    categories: ["Subscription", "Query", "Info", "General"],
    subCategories: ["Success", "Failure", "Warning", "Announcement", "Information", "Reminder"],
    targetRoles: ["superAdmin", "admin", "guest"],
    audienceModes: ["allCustomers", "customers", "roles", "customersAndRoles"],
    contentTypes: ["image", "button", "countdown"],
    statuses: ["pending", "approved", "rejected", "inProgress", "sent", "failed"],
    appScreens: [
        "home",
        "devices",
        "analytics",
        "schedule",
        "subscription",
        "service",
        "referral",
        "request",
        "updateValidity",
        "notifications",
        "aboutUs",
        "activity",
        "addressBook",
        "carbonUsage",
        "energyBill",
        "energyScore",
        "energyUsage",
        "hoursOperated",
        "usagePattern",
        "selfClean",
        "invoices",
        "ledger",
        "pastQuery",
        "whatsNew",
        "customerSupport",
        "manageSubscription",
    ],
    defaultScreen: "notifications",
    maxImages: 1,
    maxButtons: 2,
    maxCountdowns: 1,
    ruleStatuses: ["pending", "approved", "paused"],
    ruleTriggerKinds: ["schedule", "manual"],
    ruleRunStatuses: ["queued", "running", "created", "skipped", "failed"],
    ruleConditionFields: [
        "user.role",
        "user.visibility",
        "customerId",
        "scheduler.action",
        "scheduler.startsWithinMinutes",
        "analytics.highConsumption",
        "analytics.hasYesterdayData",
        "analytics.hasWeekData",
        "analytics.weekPattern",
        "analytics.weekendConsumption",
        "analytics.lowConsumption",
        "analytics.idleUnits",
        "analytics.peakWindow",
        "analytics.nightCooling",
        "analytics.setTemp",
        "device.afterHoursOn",
        "device.offlineMinutes",
        "device.unusualSetTemp",
    ],
    ruleConditionOps: ["eq", "ne", "in", "exists", "gt", "gte", "lt", "lte"],
    ruleTimezone: "Asia/Kolkata",
    minRuleIntervalMinutes: 5,
    maxRuleIntervalMinutes: 40320,
};

export function EnumsProvider({ children }) {
    const [enums, setEnums] = useState(FALLBACK);

    useEffect(() => {
        metaApi.enums().then(setEnums).catch(() => {});
    }, []);

    return <EnumsContext.Provider value={enums}>{children}</EnumsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useEnums() {
    return useContext(EnumsContext) || FALLBACK;
}

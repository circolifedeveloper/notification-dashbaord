export const NOTIFICATION_CATEGORIES = ["Subscription", "Query", "Info", "General"];

export const NOTIFICATION_SUBCATEGORIES = [
    "Success",
    "Failure",
    "Warning",
    "Announcement",
    "Information",
    "Reminder",
];

/** Roles of Circolife app users, used for audience targeting. */
export const APP_USER_ROLES = ["superAdmin", "admin", "guest"];

/** Roles of people who log in to this dashboard. */
export const DASHBOARD_ROLES = {
    ADMIN: "admin",
    SUPER_ADMIN: "superAdmin",
};

export const BROADCAST_STATUS = {
    PENDING: "pending",
    APPROVED: "approved",
    REJECTED: "rejected",
    IN_PROGRESS: "inProgress",
    SENT: "sent",
    FAILED: "failed",
};

export const EDITABLE_STATUSES = [BROADCAST_STATUS.PENDING, BROADCAST_STATUS.REJECTED];

export const AUDIENCE_MODES = ["allCustomers", "customers", "roles", "customersAndRoles"];

/** App screens a notification tap or a button can open (Circolife app routes). */
export const APP_SCREENS = [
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
];

/** Older dashboard values still accepted and mapped to the app route. */
export const SCREEN_ALIASES = {
    device: "devices",
    notification: "notifications",
    invoice: "invoices",
};

export const DEFAULT_SCREEN = "notifications";

/** Content a new broadcast may include: one image, one offer countdown, and up to two buttons. */
export const CONTENT_TYPES = ["image", "button", "countdown"];
export const MAX_IMAGES = 1;
export const MAX_BUTTONS = 2;
export const MAX_COUNTDOWNS = 1;
export const MAX_CONTENT_ITEMS = MAX_IMAGES + MAX_BUTTONS + MAX_COUNTDOWNS;

/** Types accepted when reading stored broadcasts, so older documents still load. */
export const STORED_CONTENT_TYPES = ["text", "image", "video", "document", "button", "countdown"];

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const RULE_STATUS = {
    PENDING: "pending",
    APPROVED: "approved",
    PAUSED: "paused",
};

export const RULE_EDITABLE_STATUSES = [RULE_STATUS.PENDING, RULE_STATUS.APPROVED, RULE_STATUS.PAUSED];

export const RULE_TRIGGER_KINDS = ["schedule", "manual"];

export const RULE_RUN_STATUS = {
    QUEUED: "queued",
    RUNNING: "running",
    CREATED: "created",
    SKIPPED: "skipped",
    FAILED: "failed",
};

export const RULE_CONDITION_OPS = ["eq", "ne", "in", "exists", "gt", "gte", "lt", "lte"];

export const RULE_CONDITION_FIELDS = [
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
];

export const DEFAULT_RULE_TIMEZONE = "Asia/Kolkata";
export const MIN_RULE_INTERVAL_MINUTES = 5;
export const MAX_RULE_INTERVAL_MINUTES = 40320;

export const BROADCAST_SOURCE_TYPES = ["manual", "rule"];

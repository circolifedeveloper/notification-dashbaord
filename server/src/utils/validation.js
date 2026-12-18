import mongoose from "mongoose";
import {
    APP_SCREENS,
    SCREEN_ALIASES,
    APP_USER_ROLES,
    AUDIENCE_MODES,
    CONTENT_TYPES,
    DEFAULT_RULE_TIMEZONE,
    DEFAULT_SCREEN,
    IMAGE_MIME_TYPES,
    MAX_BUTTONS,
    MAX_CONTENT_ITEMS,
    MAX_COUNTDOWNS,
    MAX_IMAGES,
    MAX_RULE_INTERVAL_MINUTES,
    MIN_RULE_INTERVAL_MINUTES,
    NOTIFICATION_CATEGORIES,
    NOTIFICATION_SUBCATEGORIES,
    RULE_CONDITION_OPS,
    RULE_TRIGGER_KINDS,
} from "../constants.js";
import { badRequest } from "./httpError.js";

const MAX_URL_LENGTH = 2000;
const MAX_SELECTED_CUSTOMERS = 1000;

export function isObjectId(value) {
    return typeof value === "string" && mongoose.isValidObjectId(value) && /^[0-9a-fA-F]{24}$/.test(value);
}

export function assertObjectId(value, field = "id") {
    if (!isObjectId(value)) throw badRequest(`Invalid ${field}`);
    return value;
}

function text(value, field, { required = false, max = 200 } = {}) {
    if (value == null || value === "") {
        if (required) throw badRequest(`${field} is required`);
        return undefined;
    }
    if (typeof value !== "string") throw badRequest(`${field} must be text`);
    const trimmed = value.trim();
    if (required && !trimmed) throw badRequest(`${field} is required`);
    if (trimmed.length > max) throw badRequest(`${field} must be at most ${max} characters`);
    return trimmed || undefined;
}

function httpUrl(value, field, { required = false } = {}) {
    const raw = text(value, field, { required, max: MAX_URL_LENGTH });
    if (!raw) return undefined;
    let parsed;
    try {
        parsed = new URL(raw);
    } catch {
        throw badRequest(`${field} must be an http or https URL`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw badRequest(`${field} must be an http or https URL`);
    }
    return raw;
}

function matchEnum(value, allowed, field) {
    if (typeof value !== "string") throw badRequest(`${field} is required`);
    const found = allowed.find((item) => item.toLowerCase() === value.trim().toLowerCase());
    if (!found) throw badRequest(`${field} must be one of: ${allowed.join(", ")}`);
    return found;
}

function matchScreen(value, field) {
    if (typeof value !== "string") throw badRequest(`${field} is required`);
    const raw = value.trim();
    const mapped = SCREEN_ALIASES[raw] || raw;
    return matchEnum(mapped, APP_SCREENS, field);
}

function normalizeContentItem(item, index) {
    const at = `content[${index + 1}]`;
    if (!item || typeof item !== "object" || Array.isArray(item)) throw badRequest(`${at} must be an object`);
    const type = matchEnum(item.type, CONTENT_TYPES, `${at}.type`);
    const out = { type };

    if (type === "image") {
        out.url = httpUrl(item.url, "Image URL", { required: true });
        out.key = text(item.key, "Image path", { max: 500 });
        out.fileName = text(item.fileName, "Image file name", { max: 200 });
        out.mimeType = text(item.mimeType, "Image type", { max: 100 });
        if (out.mimeType && !IMAGE_MIME_TYPES.includes(out.mimeType)) {
            throw badRequest("Image must be a JPG, PNG or WEBP file");
        }
    }
    if (type === "button") {
        out.label = text(item.label, "Button label", { required: true, max: 30 });
        const action =
            item.action === "store" || (item.iosUrl && item.url)
                ? "store"
                : item.action === "url" || (item.url && !item.screen)
                  ? "url"
                  : "screen";
        if (action === "store") {
            out.url = httpUrl(item.url, `Button "${out.label}" Play Store URL`, { required: true });
            out.iosUrl = httpUrl(item.iosUrl, `Button "${out.label}" App Store URL`, { required: true });
        } else if (action === "url") {
            out.url = httpUrl(item.url, `Button "${out.label}" URL`, { required: true });
        } else {
            out.screen = matchScreen(item.screen || DEFAULT_SCREEN, `Button "${out.label}" screen`);
        }
    }
    if (type === "countdown") {
        out.label = text(item.label, "Countdown label", { max: 80 }) || "Offer ends in";
        const endsAt = new Date(item.endsAt);
        if (!item.endsAt || Number.isNaN(endsAt.getTime())) throw badRequest("Offer end time must be a valid date");
        if (endsAt.getTime() <= Date.now()) throw badRequest("Offer end time must be in the future");
        out.endsAt = endsAt;
    }

    return Object.fromEntries(Object.entries(out).filter(([, value]) => value !== undefined));
}

function normalizeContent(raw) {
    const list = raw == null ? [] : raw;
    if (!Array.isArray(list)) throw badRequest("content must be a list");
    if (list.length > MAX_CONTENT_ITEMS) {
        throw badRequest(`A notification can include ${MAX_IMAGES} image, ${MAX_COUNTDOWNS} countdown and ${MAX_BUTTONS} buttons at most`);
    }
    const content = list.map(normalizeContentItem);
    const images = content.filter((item) => item.type === "image");
    const buttons = content.filter((item) => item.type === "button");
    const countdowns = content.filter((item) => item.type === "countdown");
    if (images.length > MAX_IMAGES) throw badRequest(`Only ${MAX_IMAGES} image is allowed`);
    if (buttons.length > MAX_BUTTONS) throw badRequest(`At most ${MAX_BUTTONS} buttons are allowed`);
    if (countdowns.length > MAX_COUNTDOWNS) throw badRequest("Only one offer countdown is allowed");
    return [...images, ...countdowns, ...buttons];
}

export function normalizeAudience(raw) {
    if (!raw || typeof raw !== "object") throw badRequest("audience is required");
    const mode = matchEnum(raw.mode, AUDIENCE_MODES, "audience.mode");

    const needsCustomers = mode === "customers" || mode === "customersAndRoles";
    const needsRoles = mode === "roles" || mode === "customersAndRoles";

    let customerIds = [];
    if (needsCustomers) {
        if (!Array.isArray(raw.customerIds) || raw.customerIds.length === 0) {
            throw badRequest("Select at least one customer");
        }
        if (raw.customerIds.length > MAX_SELECTED_CUSTOMERS) {
            throw badRequest(`You can select at most ${MAX_SELECTED_CUSTOMERS} customers`);
        }
        customerIds = [...new Set(raw.customerIds.map((id) => assertObjectId(String(id), "customer id")))];
    }

    let roles = [];
    if (needsRoles) {
        if (!Array.isArray(raw.roles) || raw.roles.length === 0) throw badRequest("Select at least one role");
        roles = [...new Set(raw.roles.map((role) => matchEnum(role, APP_USER_ROLES, "audience.roles")))];
    }

    return { mode, customerIds, roles };
}

export function normalizeBroadcastInput(body = {}) {
    const title = text(body.title, "Title", { required: true, max: 120 });
    const message = text(body.body, "Message", { required: true, max: 1000 });
    const category = matchEnum(body.category, NOTIFICATION_CATEGORIES, "Category");
    const subCategory = matchEnum(body.subCategory, NOTIFICATION_SUBCATEGORIES, "Sub category");
    const screen = body.screen ? matchScreen(body.screen, "Open screen") : DEFAULT_SCREEN;
    const content = normalizeContent(body.content);

    let scheduledAt = null;
    if (body.scheduledAt) {
        const date = new Date(body.scheduledAt);
        if (Number.isNaN(date.getTime())) throw badRequest("Schedule time must be a valid date");
        if (date.getTime() < Date.now() - 60 * 1000) throw badRequest("Schedule time must be in the future");
        scheduledAt = date;
    }

    return {
        title,
        body: message,
        category,
        subCategory,
        screen,
        content,
        audience: normalizeAudience(body.audience),
        scheduledAt,
    };
}

const CONDITION_FIELD_RE = /^[a-zA-Z][a-zA-Z0-9._-]{0,80}$/;

function normalizeConditionValue(op, value, field) {
    if (op === "exists") {
        if (value == null || value === "") return true;
        if (typeof value === "boolean") return value;
        if (value === "true" || value === "false") return value === "true";
        throw badRequest(`${field} exists value must be true or false`);
    }
    if (op === "in") {
        const list = Array.isArray(value)
            ? value
            : typeof value === "string"
              ? value.split(",").map((item) => item.trim()).filter(Boolean)
              : [];
        if (!list.length) throw badRequest(`${field} needs at least one value for "in"`);
        return list.slice(0, 50).map((item) => (typeof item === "string" ? item.trim() : item));
    }
    if (value == null || value === "") throw badRequest(`${field} needs a value`);
    return value;
}

function normalizeConditions(raw) {
    if (raw == null || raw === "") return { version: 1, all: [] };
    if (typeof raw !== "object" || Array.isArray(raw)) throw badRequest("conditions must be an object");
    const list = raw.all == null ? [] : raw.all;
    if (!Array.isArray(list)) throw badRequest("conditions.all must be a list");
    if (list.length > 20) throw badRequest("At most 20 conditions are allowed");
    const all = list.map((clause, index) => {
        const at = `conditions[${index + 1}]`;
        if (!clause || typeof clause !== "object") throw badRequest(`${at} must be an object`);
        const fieldRaw = text(clause.field, `${at}.field`, { required: true, max: 80 });
        if (!CONDITION_FIELD_RE.test(fieldRaw)) throw badRequest(`${at}.field is not a valid field name`);
        const op = matchEnum(clause.op, RULE_CONDITION_OPS, `${at}.op`);
        return { field: fieldRaw, op, value: normalizeConditionValue(op, clause.value, at) };
    });
    return { version: 1, all };
}

function normalizeTrigger(raw) {
    if (!raw || typeof raw !== "object") throw badRequest("trigger is required");
    const kind = matchEnum(raw.kind, RULE_TRIGGER_KINDS, "trigger.kind");
    const timezone = text(raw.timezone, "timezone", { max: 80 }) || DEFAULT_RULE_TIMEZONE;
    const cron = text(raw.cron, "cron", { max: 80 });

    if (kind === "manual") {
        return { kind, timezone, ...(cron ? { cron } : {}) };
    }

    const intervalMinutes = Number(raw.intervalMinutes);
    if (!Number.isInteger(intervalMinutes) || intervalMinutes < MIN_RULE_INTERVAL_MINUTES) {
        throw badRequest(`Schedule interval must be at least ${MIN_RULE_INTERVAL_MINUTES} minutes`);
    }
    if (intervalMinutes > MAX_RULE_INTERVAL_MINUTES) {
        throw badRequest(`Schedule interval must be at most ${MAX_RULE_INTERVAL_MINUTES} minutes`);
    }
    return { kind, intervalMinutes, timezone, ...(cron ? { cron } : {}) };
}

function normalizeThrottle(raw) {
    if (raw == null || raw === "") return { cooldownMinutes: 0, maxBroadcastsPerDay: 1 };
    if (typeof raw !== "object") throw badRequest("throttle must be an object");
    const cooldownMinutes = raw.cooldownMinutes == null || raw.cooldownMinutes === "" ? 0 : Number(raw.cooldownMinutes);
    const maxBroadcastsPerDay =
        raw.maxBroadcastsPerDay == null || raw.maxBroadcastsPerDay === "" ? 1 : Number(raw.maxBroadcastsPerDay);
    if (!Number.isInteger(cooldownMinutes) || cooldownMinutes < 0 || cooldownMinutes > MAX_RULE_INTERVAL_MINUTES) {
        throw badRequest("Cooldown must be a whole number of minutes");
    }
    if (!Number.isInteger(maxBroadcastsPerDay) || maxBroadcastsPerDay < 1 || maxBroadcastsPerDay > 1000) {
        throw badRequest("Max broadcasts per day must be between 1 and 1000");
    }
    return { cooldownMinutes, maxBroadcastsPerDay };
}

export function normalizeRuleInput(body = {}) {
    const name = text(body.name, "Name", { required: true, max: 120 });
    const description = text(body.description, "Description", { max: 500 });
    const templateBody = body.template && typeof body.template === "object" ? body.template : body;
    const template = normalizeBroadcastInput({
        ...templateBody,
        audience: body.audience,
        scheduledAt: null,
    });
    return {
        name,
        description,
        trigger: normalizeTrigger(body.trigger),
        conditions: normalizeConditions(body.conditions),
        audience: template.audience,
        template: {
            title: template.title,
            body: template.body,
            category: template.category,
            subCategory: template.subCategory,
            screen: template.screen,
            content: template.content,
        },
        throttle: normalizeThrottle(body.throttle),
    };
}

export function parsePagination(query, { defaultLimit = 10, maxLimit = 100 } = {}) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
    return { page, limit, skip: (page - 1) * limit };
}

export function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

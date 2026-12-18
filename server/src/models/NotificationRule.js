import mongoose from "mongoose";
import {
    APP_USER_ROLES,
    AUDIENCE_MODES,
    DASHBOARD_ROLES,
    DEFAULT_SCREEN,
    DEFAULT_RULE_TIMEZONE,
    NOTIFICATION_CATEGORIES,
    NOTIFICATION_SUBCATEGORIES,
    RULE_CONDITION_OPS,
    RULE_STATUS,
    RULE_TRIGGER_KINDS,
    STORED_CONTENT_TYPES,
} from "../constants.js";

const { ObjectId } = mongoose.Schema.Types;

const contentItemSchema = new mongoose.Schema(
    {
        type: { type: String, enum: STORED_CONTENT_TYPES, required: true },
        text: { type: String, trim: true },
        url: { type: String, trim: true },
        key: { type: String, trim: true },
        thumbnailUrl: { type: String, trim: true },
        fileName: { type: String, trim: true },
        mimeType: { type: String, trim: true },
        label: { type: String, trim: true },
        screen: { type: String, trim: true },
        iosUrl: { type: String, trim: true },
        endsAt: { type: Date },
    },
    { _id: false }
);

const actorSchema = new mongoose.Schema(
    {
        id: { type: ObjectId, ref: "DashboardUser" },
        name: String,
        email: String,
        role: { type: String, enum: Object.values(DASHBOARD_ROLES) },
    },
    { _id: false }
);

const historySchema = new mongoose.Schema(
    {
        action: {
            type: String,
            enum: ["created", "updated", "resubmitted", "approved", "paused", "resumed"],
            required: true,
        },
        by: actorSchema,
        note: { type: String, trim: true },
        at: { type: Date, default: Date.now },
    },
    { _id: false }
);

const conditionClauseSchema = new mongoose.Schema(
    {
        field: { type: String, required: true, trim: true },
        op: { type: String, enum: RULE_CONDITION_OPS, required: true },
        value: { type: mongoose.Schema.Types.Mixed },
    },
    { _id: false }
);

const notificationRuleSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, trim: true, maxlength: 500 },
        status: {
            type: String,
            enum: Object.values(RULE_STATUS),
            default: RULE_STATUS.PENDING,
            index: true,
        },

        trigger: {
            kind: { type: String, enum: RULE_TRIGGER_KINDS, required: true },
            intervalMinutes: { type: Number },
            cron: { type: String, trim: true },
            timezone: { type: String, trim: true, default: DEFAULT_RULE_TIMEZONE },
        },
        nextRunAt: { type: Date, index: true },
        lastEnqueuedAt: { type: Date },

        conditions: {
            version: { type: Number, default: 1 },
            all: { type: [conditionClauseSchema], default: [] },
        },

        audience: {
            mode: { type: String, enum: AUDIENCE_MODES, required: true },
            customerIds: [{ type: ObjectId }],
            roles: [{ type: String, enum: APP_USER_ROLES }],
        },

        template: {
            title: { type: String, required: true, trim: true, maxlength: 120 },
            body: { type: String, required: true, trim: true, maxlength: 1000 },
            category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
            subCategory: { type: String, enum: NOTIFICATION_SUBCATEGORIES, required: true },
            screen: { type: String, trim: true, default: DEFAULT_SCREEN },
            content: { type: [contentItemSchema], default: [] },
        },

        throttle: {
            cooldownMinutes: { type: Number, default: 0 },
            maxBroadcastsPerDay: { type: Number, default: 1 },
        },

        createdBy: { type: actorSchema, required: true },
        updatedBy: actorSchema,
        reviewedBy: actorSchema,
        reviewedAt: { type: Date },
        history: { type: [historySchema], default: [] },
    },
    { timestamps: true, collection: "notificationrules" }
);

notificationRuleSchema.index({ createdAt: -1 });
notificationRuleSchema.index({ status: 1, nextRunAt: 1 });
notificationRuleSchema.index({ "createdBy.id": 1, createdAt: -1 });

const NotificationRule = mongoose.model("NotificationRule", notificationRuleSchema);
export default NotificationRule;

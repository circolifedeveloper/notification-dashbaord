import mongoose from "mongoose";
import { RULE_RUN_STATUS } from "../constants.js";

const { ObjectId } = mongoose.Schema.Types;

const ruleRunSchema = new mongoose.Schema(
    {
        ruleId: { type: ObjectId, ref: "NotificationRule", required: true, index: true },
        idempotencyKey: { type: String, required: true, unique: true },
        status: {
            type: String,
            enum: Object.values(RULE_RUN_STATUS),
            default: RULE_RUN_STATUS.QUEUED,
            index: true,
        },
        reason: { type: String, enum: ["schedule", "manual"], required: true },
        enqueuedAt: { type: Date, default: Date.now },
        publishedAt: { type: Date },
        finishedAt: { type: Date },
        broadcastId: { type: ObjectId, ref: "Broadcast" },
        skipReason: { type: String, trim: true },
        error: { type: String, trim: true, maxlength: 1000 },
    },
    { timestamps: true, collection: "ruleruns" }
);

ruleRunSchema.index({ ruleId: 1, createdAt: -1 });
ruleRunSchema.index({ status: 1, publishedAt: 1 });

const RuleRun = mongoose.model("RuleRun", ruleRunSchema);
export default RuleRun;

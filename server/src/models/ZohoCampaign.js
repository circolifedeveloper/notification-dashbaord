import mongoose from "mongoose";

const dailySchema = new mongoose.Schema(
    {
        date: { type: String, required: true },
        sent: { type: Number, default: 0, min: 0 },
        delivered: { type: Number, default: 0, min: 0 },
        opened: { type: Number, default: 0, min: 0 },
        clicked: { type: Number, default: 0, min: 0 },
        failed: { type: Number, default: 0, min: 0 },
    },
    { _id: false }
);

const failureSchema = new mongoose.Schema(
    {
        code: { type: String, trim: true, default: "" },
        reason: { type: String, trim: true, default: "" },
        count: { type: Number, default: 0, min: 0 },
    },
    { _id: false }
);

const zohoCampaignSchema = new mongoose.Schema(
    {
        campaignId: { type: String, required: true, unique: true, trim: true },
        zuid: { type: String, required: true, trim: true, maxlength: 32 },
        name: { type: String, required: true, trim: true, maxlength: 200 },
        subject: { type: String, trim: true, default: "", maxlength: 300 },
        status: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
        audienceSize: { type: Number, default: 0, min: 0 },
        sent: { type: Number, default: 0, min: 0 },
        delivered: { type: Number, default: 0, min: 0 },
        opened: { type: Number, default: 0, min: 0 },
        clicked: { type: Number, default: 0, min: 0 },
        failed: { type: Number, default: 0, min: 0 },
        hardBounce: { type: Number, default: 0, min: 0 },
        softBounce: { type: Number, default: 0, min: 0 },
        unsent: { type: Number, default: 0, min: 0 },
        unopened: { type: Number, default: 0, min: 0 },
        unsubscribed: { type: Number, default: 0, min: 0 },
        spam: { type: Number, default: 0, min: 0 },
        previewUrl: { type: String, trim: true, default: "", maxlength: 2000 },
        daily: { type: [dailySchema], default: [] },
        failures: { type: [failureSchema], default: [] },
        zohoCreatedAt: { type: Date },
        scheduledAt: { type: Date },
        sentAt: { type: Date },
        syncedAt: { type: Date, required: true },
    },
    { timestamps: true, collection: "zohocampaigns" }
);

zohoCampaignSchema.index({ zuid: 1, zohoCreatedAt: -1 });

const ZohoCampaign = mongoose.model("ZohoCampaign", zohoCampaignSchema);
export default ZohoCampaign;

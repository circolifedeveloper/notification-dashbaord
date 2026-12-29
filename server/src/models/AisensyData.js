import mongoose from "mongoose";

const buttonSchema = new mongoose.Schema(
    {
        type: { type: String, trim: true, default: "" },
        title: { type: String, trim: true, default: "" },
        value: { type: String, trim: true, default: "" },
    },
    { _id: false }
);

const templateSchema = new mongoose.Schema(
    {
        name: { type: String, trim: true, default: "" },
        language: { type: String, trim: true, default: "" },
        category: { type: String, trim: true, default: "" },
        headerType: { type: String, trim: true, default: "" },
        headerText: { type: String, trim: true, default: "" },
        headerMediaUrl: { type: String, trim: true, default: "" },
        body: { type: String, trim: true, default: "" },
        footer: { type: String, trim: true, default: "" },
        buttons: { type: [buttonSchema], default: [] },
    },
    { _id: false }
);

const dailySchema = new mongoose.Schema(
    {
        date: { type: String, required: true },
        sent: { type: Number, default: 0, min: 0 },
        delivered: { type: Number, default: 0, min: 0 },
        read: { type: Number, default: 0, min: 0 },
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

const recipientSchema = new mongoose.Schema(
    {
        name: { type: String, trim: true, default: "" },
        phone: { type: String, trim: true, default: "" },
        params: { type: [String], default: [] },
        mediaUrl: { type: String, trim: true, default: "" },
    },
    { _id: false }
);

const createdBySchema = new mongoose.Schema(
    {
        id: { type: String, trim: true, default: "" },
        name: { type: String, trim: true, default: "" },
        email: { type: String, trim: true, default: "" },
    },
    { _id: false }
);

const aisensyDataSchema = new mongoose.Schema(
    {
        campaignId: { type: String, required: true, unique: true, trim: true },
        name: { type: String, required: true, trim: true, maxlength: 200 },
        type: { type: String, enum: ["BROADCAST", "API"], required: true },
        status: { type: String, required: true, trim: true, uppercase: true, maxlength: 32 },
        source: { type: String, enum: ["aisensy", "dashboard"], default: "aisensy" },
        audienceSize: { type: Number, default: 0, min: 0 },
        submitted: { type: Number, default: 0, min: 0 },
        sent: { type: Number, default: 0, min: 0 },
        delivered: { type: Number, default: 0, min: 0 },
        read: { type: Number, default: 0, min: 0 },
        failed: { type: Number, default: 0, min: 0 },
        templateName: { type: String, trim: true, default: "" },
        template: { type: templateSchema, default: () => ({}) },
        paramCount: { type: Number, default: 0, min: 0 },
        daily: { type: [dailySchema], default: [] },
        failures: { type: [failureSchema], default: [] },
        createdBy: { type: createdBySchema, default: () => ({}) },
        rejectionReason: { type: String, trim: true, default: "", maxlength: 1000 },
        aisensyCampaignName: { type: String, trim: true, default: "", maxlength: 200 },
        recipients: { type: [recipientSchema], default: undefined, select: false },
        aisensyCreatedAt: { type: Date },
        scheduledAt: { type: Date },
        syncedAt: { type: Date, required: true },
    },
    { timestamps: true, collection: "aisensydata" }
);

const AisensyData = mongoose.model("AisensyData", aisensyDataSchema);
export default AisensyData;

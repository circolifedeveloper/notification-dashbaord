import crypto from "node:crypto";
import mongoose from "mongoose";
import env from "../config/env.js";
import ZohoCampaign from "../models/ZohoCampaign.js";
import { DASHBOARD_ROLES } from "../constants.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { emailPrice, withEmailPrice } from "../utils/campaignPricing.js";
import {
    createZohoCampaign,
    isZohoConfigured,
    listZohoMailingLists,
    listZohoTopics,
    scheduleZohoCampaign,
    sendZohoCampaign,
} from "./zohoCampaignService.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_HTML = 300000;

function publicEmailCampaign(doc) {
    if (!doc) return doc;
    const campaign = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
    delete campaign.htmlContent;
    delete campaign.contentToken;
    return withEmailPrice(campaign);
}

function requireZoho() {
    if (!isZohoConfigured()) throw badRequest("Email is not configured");
}

function actor(user) {
    return {
        id: String(user._id),
        name: user.name || "",
        email: user.email || "",
    };
}

function parseScheduledAt(value) {
    if (value == null || value === "") return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw badRequest("Schedule time must be a valid date");
    if (date.getTime() < Date.now() - 60 * 1000) throw badRequest("Schedule time must be in the future");
    return date;
}

function isFutureSchedule(scheduledAt) {
    return Boolean(scheduledAt) && new Date(scheduledAt).getTime() > Date.now();
}

function publicContentUrl(token) {
    const base = env.publicApiUrl || `http://localhost:${env.port}`;
    return `${base}/public/email-content/${token}`;
}

function asHttpError(error, fallback) {
    if (error?.status === 400 || error?.statusCode === 400) return badRequest(error.message || fallback);
    const message = String(error?.message || fallback);
    if (/INVALID_OAUTHSCOPE|insufficient privilege|scope/i.test(message)) {
        return badRequest("Zoho refresh token needs campaign create, update, and mailing-list read access");
    }
    return badRequest(message);
}

export async function getPublicEmailHtml(token) {
    if (!/^[a-f0-9]{32,64}$/i.test(token)) throw notFound("Email content not found");
    const campaign = await ZohoCampaign.findOne({ contentToken: token }).select("+htmlContent").lean();
    if (!campaign?.htmlContent) throw notFound("Email content not found");
    return campaign.htmlContent;
}

export async function listCreateOptions() {
    requireZoho();
    try {
        const [lists, topics] = await Promise.all([listZohoMailingLists(), listZohoTopics()]);
        return {
            lists,
            topics,
            fromEmail: env.zohoCampaigns.fromEmail || env.mailer.from || "",
            fromName: env.zohoCampaigns.fromName || "Circolife",
            rateInr: emailPrice({ audienceSize: 1 }).rateInr,
        };
    } catch (error) {
        throw asHttpError(error, "Could not load Zoho mailing lists");
    }
}

export async function createEmailCampaign(user, body = {}) {
    requireZoho();
    const name = String(body.name || "")
        .trim()
        .slice(0, 200);
    const subject = String(body.subject || "")
        .trim()
        .slice(0, 300);
    const fromName = String(body.fromName || env.zohoCampaigns.fromName || "Circolife")
        .trim()
        .slice(0, 120);
    const fromEmail = String(body.fromEmail || env.zohoCampaigns.fromEmail || env.mailer.from || "")
        .trim()
        .toLowerCase();
    const listKey = String(body.listKey || "").trim();
    const topicId = String(body.topicId || "").trim();
    const htmlContent = String(body.htmlContent || body.html || "").trim();
    const contentUrl = String(body.contentUrl || "").trim();

    if (!name) throw badRequest("Campaign name is required");
    if (!subject) throw badRequest("Subject is required");
    if (!EMAIL.test(fromEmail)) throw badRequest("Sender email must be a valid address");
    if (!listKey) throw badRequest("Choose a mailing list");
    if (!htmlContent && !/^https:\/\//i.test(contentUrl)) {
        throw badRequest("Paste HTML content or a public https HTML URL");
    }
    if (htmlContent.length > MAX_HTML) throw badRequest("HTML content must be at most 300000 characters");

    let lists;
    try {
        lists = await listZohoMailingLists();
    } catch (error) {
        throw asHttpError(error, "Could not load Zoho mailing lists");
    }
    const list = lists.find((item) => item.listKey === listKey);
    if (!list) throw badRequest("Choose a mailing list from Zoho");

    const scheduledAt = parseScheduledAt(body.scheduledAt);
    const now = new Date();
    const token = htmlContent ? crypto.randomBytes(24).toString("hex") : "";
    const doc = await ZohoCampaign.create({
        campaignId: new mongoose.Types.ObjectId().toString(),
        zuid: env.zohoCampaigns.ownerZuid,
        name,
        subject,
        status: "PENDING",
        source: "dashboard",
        createdBy: actor(user),
        fromName,
        fromEmail,
        listKey,
        listName: list.name,
        topicId,
        contentUrl: htmlContent ? "" : contentUrl,
        contentToken: token,
        htmlContent,
        audienceSize: list.contacts,
        zohoCreatedAt: now,
        scheduledAt,
        syncedAt: now,
    });
    return publicEmailCampaign(doc);
}

export async function listPendingEmailCampaigns() {
    const items = await ZohoCampaign.find({ source: "dashboard", status: "PENDING" })
        .select("campaignId name subject status audienceSize listName fromEmail createdBy scheduledAt zohoCreatedAt sent")
        .sort({ zohoCreatedAt: -1 })
        .limit(50)
        .lean();
    return { items: items.map(publicEmailCampaign), total: items.length };
}

export async function approveEmailCampaign(user, campaignId) {
    if (user.role !== DASHBOARD_ROLES.SUPER_ADMIN) throw forbidden();
    requireZoho();

    const pending = await ZohoCampaign.findOne({ campaignId, source: "dashboard", status: "PENDING" }).select("+htmlContent");
    if (!pending) {
        const existing = await ZohoCampaign.findOne({ campaignId, source: "dashboard" }).lean();
        if (!existing) throw notFound("Email campaign not found");
        throw conflict("This email campaign is no longer pending");
    }

    let contentUrl = pending.contentUrl;
    if (pending.htmlContent) {
        if (!env.publicApiUrl) {
            throw badRequest("Set PUBLIC_API_URL so Zoho can import the email HTML, or provide a public HTML URL");
        }
        if (!pending.contentToken) pending.contentToken = crypto.randomBytes(24).toString("hex");
        contentUrl = publicContentUrl(pending.contentToken);
        await pending.save();
    }
    if (!/^https?:\/\//i.test(contentUrl)) throw badRequest("Email content URL is missing");

    try {
        const created = await createZohoCampaign({
            name: pending.name,
            fromEmail: pending.fromEmail,
            fromName: pending.fromName,
            subject: pending.subject,
            contentUrl,
            listKey: pending.listKey,
            topicId: pending.topicId,
        });
        const zohoId = created.campaignKey;
        if (isFutureSchedule(pending.scheduledAt)) {
            await scheduleZohoCampaign(zohoId, pending.scheduledAt);
            pending.status = "SCHEDULED";
        } else {
            await sendZohoCampaign(zohoId);
            pending.status = "INPROGRESS";
        }
        pending.campaignId = zohoId;
        pending.syncedAt = new Date();
        pending.zohoCreatedAt = new Date();
        await pending.save();
        return publicEmailCampaign(pending);
    } catch (error) {
        pending.status = "FAILED";
        pending.failures = [{ code: "", reason: String(error.message || "Could not send this email campaign").slice(0, 300), count: 1 }];
        pending.syncedAt = new Date();
        await pending.save();
        throw asHttpError(error, "Could not send this email campaign");
    }
}

export async function rejectEmailCampaign(user, campaignId, reason) {
    if (user.role !== DASHBOARD_ROLES.SUPER_ADMIN) throw forbidden();
    const text = String(reason || "").trim();
    if (text.length < 3) throw badRequest("Please write a reason (at least 3 characters)");
    if (text.length > 1000) throw badRequest("Reason must be at most 1000 characters");

    const updated = await ZohoCampaign.findOneAndUpdate(
        { campaignId, source: "dashboard", status: "PENDING" },
        { $set: { status: "REJECTED", rejectionReason: text, syncedAt: new Date() } },
        { returnDocument: "after" }
    );
    if (!updated) {
        const existing = await ZohoCampaign.findOne({ campaignId, source: "dashboard" }).lean();
        if (!existing) throw notFound("Email campaign not found");
        throw conflict("This email campaign is no longer pending");
    }
    return publicEmailCampaign(updated);
}

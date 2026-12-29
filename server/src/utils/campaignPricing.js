const EMAIL_RATE_INR = Number(process.env.ZOHO_EMAIL_RATE_INR);
const DEFAULT_EMAIL_RATE_INR = 0.299;
const MARKETING_RATE_INR = 1.09;
const UTILITY_RATE_INR = 0.145;
const UTILITY_CATEGORIES = new Set(["UTILITY", "AUTHENTICATION", "TRANSACTIONAL", "OTP"]);

function money(value) {
    return Math.round((Number(value) || 0) * 1000) / 1000;
}

export function emailRateInr() {
    return Number.isFinite(EMAIL_RATE_INR) && EMAIL_RATE_INR >= 0 ? EMAIL_RATE_INR : DEFAULT_EMAIL_RATE_INR;
}

export function whatsappRateInr(category) {
    const key = String(category || "")
        .trim()
        .toUpperCase();
    return UTILITY_CATEGORIES.has(key) ? UTILITY_RATE_INR : MARKETING_RATE_INR;
}

export function emailPrice(campaign = {}) {
    const sent = Number(campaign.sent) || 0;
    const billedCount = sent > 0 ? sent : Number(campaign.audienceSize) || 0;
    const rateInr = emailRateInr();
    return {
        billedCount,
        rateInr,
        estimatedCostInr: money(billedCount * rateInr),
        priceNote: "Estimate before 18% GST. 1 Zoho credit = 1 email sent.",
    };
}

export function whatsappPrice(campaign = {}) {
    const delivered = Number(campaign.delivered) || 0;
    const billedCount = delivered > 0 ? delivered : Number(campaign.audienceSize) || 0;
    const rateInr = whatsappRateInr(campaign.template?.category);
    return {
        billedCount,
        rateInr,
        estimatedCostInr: money(billedCount * rateInr),
        priceNote: "Estimate before 18% GST. AiSensy charges delivered WhatsApp messages.",
    };
}

export function withEmailPrice(campaign) {
    if (!campaign) return campaign;
    return { ...campaign, ...emailPrice(campaign) };
}

export function withWhatsAppPrice(campaign) {
    if (!campaign) return campaign;
    return { ...campaign, ...whatsappPrice(campaign) };
}

export async function sumEmailCost(docs) {
    return money(docs.reduce((sum, doc) => sum + emailPrice(doc).estimatedCostInr, 0));
}

export async function sumWhatsAppCost(docs) {
    return money(docs.reduce((sum, doc) => sum + whatsappPrice(doc).estimatedCostInr, 0));
}

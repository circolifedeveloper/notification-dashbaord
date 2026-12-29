import { badRequest } from "./httpError.js";

const MEDIA_TYPES = ["IMAGE", "VIDEO", "FILE"];
const MAX_URL_LENGTH = 2000;
// Leave time for AiSensy to fetch the file after the send starts.
const EXPIRY_MARGIN_MS = 60 * 60 * 1000;

export function needsMedia(type) {
    return MEDIA_TYPES.includes(String(type || "").toUpperCase());
}

export function parseMediaUrl(value) {
    const raw = typeof value === "string" ? value.trim() : "";
    if (!raw) return "";
    let url;
    try {
        url = new URL(raw);
    } catch {
        throw badRequest("Enter a valid image link");
    }
    if (url.protocol !== "https:" || url.username || url.password) throw badRequest("Image link must start with https://");
    if (url.href.length > MAX_URL_LENGTH) throw badRequest("Image link is too long");
    return url.href;
}

/** Expiry time of a presigned S3 link, or null when the link does not expire. */
export function mediaExpiry(value) {
    let url;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    const signed = (url.searchParams.get("X-Amz-Date") || "").match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    const seconds = Number(url.searchParams.get("X-Amz-Expires"));
    if (!signed || !(seconds > 0)) return null;
    const [, y, mo, d, h, mi, s] = signed.map(Number);
    return new Date(Date.UTC(y, mo - 1, d, h, mi, s) + seconds * 1000);
}

export function assertMediaLasts(value, sendAt) {
    const expiry = mediaExpiry(value);
    if (!expiry) return;
    const when = Math.max(Date.now(), sendAt ? new Date(sendAt).getTime() : 0);
    if (when + EXPIRY_MARGIN_MS > expiry.getTime()) {
        throw badRequest(
            "This uploaded image link expires before the campaign can be sent. Upload the image again, send sooner, or use a permanent public image link."
        );
    }
}

export function mediaFilename(value) {
    let name = "";
    try {
        name = decodeURIComponent(new URL(value).pathname.split("/").pop() || "");
    } catch {
        name = "";
    }
    return name.replace(/[^\w.-]+/g, "_").slice(-100) || "media";
}

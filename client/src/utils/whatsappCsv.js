const NAME_HEADERS = new Set(["name", "full name", "customer name"]);
const PHONE_HEADERS = new Set(["mobile number", "mobile", "phone", "phone number", "mobile no", "mobile no."]);
const MEDIA_HEADERS = new Set(["media url", "media", "image url", "header media"]);

export function parseCsv(text) {
    const source = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;

    for (let i = 0; i < source.length; i += 1) {
        const char = source[i];
        if (quoted) {
            if (char === '"') {
                if (source[i + 1] === '"') {
                    cell += '"';
                    i += 1;
                } else {
                    quoted = false;
                }
            } else {
                cell += char;
            }
            continue;
        }
        if (char === '"') {
            quoted = true;
            continue;
        }
        if (char === ",") {
            row.push(cell);
            cell = "";
            continue;
        }
        if (char === "\n" || char === "\r") {
            if (char === "\r" && source[i + 1] === "\n") i += 1;
            row.push(cell);
            cell = "";
            if (row.some((value) => String(value).trim())) rows.push(row);
            row = [];
            continue;
        }
        cell += char;
    }
    row.push(cell);
    if (row.some((value) => String(value).trim())) rows.push(row);
    return rows;
}

function headerKey(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ");
}

export function normalizeIndianMobile(value) {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
    if (digits.length === 10) digits = `91${digits}`;
    if (!/^91[6-9]\d{9}$/.test(digits)) return "";
    return digits;
}

function paramIndex(header) {
    const key = headerKey(header);
    const numbered = key.match(/^(?:param(?:eter)?\s*)?(\d+)$/) || key.match(/^\{\{\s*(\d+)\s*\}\}$/);
    return numbered ? Number(numbered[1]) : 0;
}

export function inspectCsv(text, { paramCount = 0 } = {}) {
    const rows = parseCsv(text);
    if (!rows.length) {
        return { ok: false, message: "CSV file is empty", headers: [], valid: [], invalid: [], duplicates: [], totalRows: 0 };
    }

    const headers = rows[0].map((value) => String(value || "").trim());
    const keys = headers.map(headerKey);
    const nameIndex = keys.findIndex((key) => NAME_HEADERS.has(key));
    const phoneIndex = keys.findIndex((key) => PHONE_HEADERS.has(key));
    if (nameIndex < 0 || phoneIndex < 0) {
        return {
            ok: false,
            message: "CSV must include Name and Mobile Number columns",
            headers,
            valid: [],
            invalid: [],
            duplicates: [],
            totalRows: Math.max(0, rows.length - 1),
        };
    }

    const mediaIndex = keys.findIndex((key) => MEDIA_HEADERS.has(key));
    const used = new Set([nameIndex, phoneIndex, mediaIndex].filter((index) => index >= 0));
    const numbered = headers
        .map((header, index) => ({ index, order: paramIndex(header) }))
        .filter((item) => item.order > 0 && !used.has(item.index))
        .sort((a, b) => a.order - b.order);
    const leftover = headers.map((_, index) => index).filter((index) => !used.has(index) && !numbered.some((item) => item.index === index));
    const paramIndexes = (numbered.length ? numbered.map((item) => item.index) : leftover).slice(
        0,
        Math.max(paramCount, numbered.length || leftover.length)
    );

    if (paramCount > 0 && paramIndexes.length < paramCount) {
        return {
            ok: false,
            message: `CSV needs ${paramCount} template parameter column${paramCount === 1 ? "" : "s"}`,
            headers,
            valid: [],
            invalid: [],
            duplicates: [],
            totalRows: Math.max(0, rows.length - 1),
        };
    }

    const valid = [];
    const invalid = [];
    const seen = new Map();
    const duplicates = [];

    for (let i = 1; i < rows.length; i += 1) {
        const raw = rows[i];
        const line = i + 1;
        const name = String(raw[nameIndex] || "").trim();
        const phone = normalizeIndianMobile(raw[phoneIndex]);
        const params = paramIndexes.slice(0, paramCount).map((index) => String(raw[index] || "").trim());
        const mediaUrl = mediaIndex >= 0 ? String(raw[mediaIndex] || "").trim() : "";
        const reasons = [];
        if (!name) reasons.push("Name is required");
        if (!phone) reasons.push("Mobile Number must be a valid Indian number");
        if (paramCount > 0 && params.some((value) => !value)) reasons.push("Template parameters are required");
        if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) reasons.push("Media URL must start with https://");

        if (phone && seen.has(phone)) {
            duplicates.push({ line, name, phone, reason: `Duplicate of row ${seen.get(phone)}` });
            reasons.push("Duplicate mobile number");
        } else if (phone) {
            seen.set(phone, line);
        }

        const record = { line, name, phone: phone || String(raw[phoneIndex] || "").trim(), params, mediaUrl };
        if (reasons.length) invalid.push({ ...record, reason: reasons.join(". ") });
        else valid.push(record);
    }

    if (!valid.length && !invalid.length) {
        return { ok: false, message: "CSV file is empty", headers, valid, invalid, duplicates, totalRows: 0 };
    }

    return {
        ok: invalid.length === 0 && duplicates.length === 0,
        message: invalid.length || duplicates.length ? "CSV has invalid or duplicate rows" : "",
        headers,
        paramColumns: paramIndexes.slice(0, paramCount).map((index) => headers[index]),
        valid,
        invalid,
        duplicates,
        totalRows: rows.length - 1,
    };
}

export function needsMedia(type) {
    return ["IMAGE", "VIDEO", "FILE"].includes(String(type || "").toUpperCase());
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

export function fillTemplate(text, params = []) {
    return String(text || "").replace(/\{\{\s*(\d+)\s*\}\}/g, (_, index) => params[Number(index) - 1] || `{{${index}}}`);
}

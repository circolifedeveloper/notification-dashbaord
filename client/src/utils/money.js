const UTILITY_CATEGORIES = new Set(["UTILITY", "AUTHENTICATION", "TRANSACTIONAL", "OTP"]);

export function formatInr(value) {
    const amount = Number(value) || 0;
    return amount.toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: amount % 1 ? 2 : 0,
        maximumFractionDigits: 3,
    });
}

export function whatsappRateInr(category) {
    const key = String(category || "")
        .trim()
        .toUpperCase();
    return UTILITY_CATEGORIES.has(key) ? 0.145 : 1.09;
}

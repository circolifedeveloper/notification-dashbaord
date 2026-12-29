export const STATUS_META = {
    pending: { label: "Pending", badge: "bg-amber-50 text-amber-700 ring-amber-200", color: "#F29C11" },
    approved: { label: "Approved", badge: "bg-sky-50 text-sky-700 ring-sky-200", color: "#0074F0" },
    paused: { label: "Paused", badge: "bg-slate-100 text-slate-700 ring-slate-300", color: "#5B5B5B" },
    inProgress: { label: "In progress", badge: "bg-indigo-50 text-indigo-700 ring-indigo-200", color: "#A14996" },
    sent: { label: "Sent", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", color: "#41B208" },
    rejected: { label: "Rejected", badge: "bg-rose-50 text-rose-700 ring-rose-200", color: "#D90808" },
    failed: { label: "Failed", badge: "bg-slate-100 text-slate-700 ring-slate-300", color: "#494949" },
    queued: { label: "Queued", badge: "bg-amber-50 text-amber-700 ring-amber-200", color: "#F29C11" },
    running: { label: "Running", badge: "bg-indigo-50 text-indigo-700 ring-indigo-200", color: "#A14996" },
    created: { label: "Broadcast created", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", color: "#41B208" },
    skipped: { label: "Skipped", badge: "bg-slate-100 text-slate-600 ring-slate-300", color: "#7F7F7F" },
    LIVE: { label: "Active", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", color: "#41B208" },
    SENT: { label: "Sent", badge: "bg-sky-50 text-sky-700 ring-sky-200", color: "#0074F0" },
    PAUSED: { label: "Paused", badge: "bg-amber-50 text-amber-700 ring-amber-200", color: "#F29C11" },
    STOPPED: { label: "Stopped", badge: "bg-slate-100 text-slate-700 ring-slate-300", color: "#494949" },
    INPROGRESS: { label: "Active", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", color: "#41B208" },
    SCHEDULED: { label: "Scheduled", badge: "bg-amber-50 text-amber-700 ring-amber-200", color: "#F29C11" },
    SENDING: { label: "Sending", badge: "bg-indigo-50 text-indigo-700 ring-indigo-200", color: "#A14996" },
    FAILED: { label: "Failed", badge: "bg-rose-50 text-rose-700 ring-rose-200", color: "#D90808" },
    CANCELED: { label: "Canceled", badge: "bg-slate-100 text-slate-700 ring-slate-300", color: "#494949" },
    PENDING: { label: "Pending", badge: "bg-amber-50 text-amber-700 ring-amber-200", color: "#F29C11" },
    APPROVED: { label: "Approved", badge: "bg-sky-50 text-sky-700 ring-sky-200", color: "#0074F0" },
    REJECTED: { label: "Rejected", badge: "bg-rose-50 text-rose-700 ring-rose-200", color: "#D90808" },
    ARCHIVED: { label: "Archived", badge: "bg-slate-100 text-slate-700 ring-slate-300", color: "#494949" },
};

export const AUDIENCE_LABELS = {
    allCustomers: "All customers",
    customers: "Selected customers",
    roles: "By role",
    customersAndRoles: "Customers + roles",
};

export const SCREEN_ALIASES = {
    device: "devices",
    notification: "notifications",
    invoice: "invoices",
};

export const SCREEN_LABELS = {
    home: "Home",
    devices: "Devices",
    device: "Devices",
    analytics: "Analytics",
    schedule: "Schedule",
    subscription: "Subscription",
    service: "Service",
    referral: "Referral",
    request: "Request",
    updateValidity: "Update validity",
    notifications: "Notifications",
    notification: "Notifications",
    aboutUs: "About us",
    activity: "Activity",
    addressBook: "Address book",
    carbonUsage: "Carbon usage",
    energyBill: "Energy bill",
    energyScore: "Energy score",
    energyUsage: "Energy usage",
    hoursOperated: "Hours operated",
    usagePattern: "Usage pattern",
    selfClean: "Self-clean",
    invoices: "Invoices",
    invoice: "Invoices",
    ledger: "Ledger",
    pastQuery: "Past query",
    whatsNew: "What's new",
    customerSupport: "Customer support",
    manageSubscription: "Manage subscription",
};

export const screenLabel = (screen) => SCREEN_LABELS[screen] || screen;

export function canonicalScreen(screen, screens = [], fallback = "notifications") {
    const mapped = SCREEN_ALIASES[screen] || screen;
    if (screens.includes(mapped)) return mapped;
    return fallback;
}

export function formButtonFromContent(item, screens, fallback) {
    const label = item.label || "Open";
    if (item.iosUrl) {
        return { label, action: "store", url: item.url || "", iosUrl: item.iosUrl, screen: "" };
    }
    if (item.url) {
        return { label, action: "url", url: item.url, screen: "", iosUrl: "" };
    }
    return {
        label,
        action: "screen",
        screen: canonicalScreen(item.screen, screens, fallback),
        url: "",
        iosUrl: "",
    };
}

export function contentButtonFromForm(button, fallbackScreen) {
    const label = (button.label || "").trim();
    const action = button.action === "store" || button.iosUrl ? "store" : button.action === "url" ? "url" : "screen";
    if (action === "store") {
        return {
            type: "button",
            label,
            action: "store",
            url: (button.url || "").trim(),
            iosUrl: (button.iosUrl || "").trim(),
        };
    }
    if (action === "url") {
        return { type: "button", label, action: "url", url: (button.url || "").trim() };
    }
    return { type: "button", label, action: "screen", screen: button.screen || fallbackScreen };
}

export const TRIGGER_LABELS = {
    schedule: "On a schedule",
    manual: "Manual only",
};

export const CONDITION_OP_LABELS = {
    eq: "equals",
    ne: "does not equal",
    in: "is one of",
    exists: "exists",
    gt: "greater than",
    gte: "at least",
    lt: "less than",
    lte: "at most",
};

export function intervalLabel(minutes) {
    if (!minutes) return "-";
    if (minutes % 10080 === 0) {
        const weeks = minutes / 10080;
        return weeks === 1 ? "Every week" : `Every ${weeks} weeks`;
    }
    if (minutes % 1440 === 0) {
        const days = minutes / 1440;
        return days === 1 ? "Every day" : `Every ${days} days`;
    }
    if (minutes % 60 === 0) {
        const hours = minutes / 60;
        return hours === 1 ? "Every hour" : `Every ${hours} hours`;
    }
    return `Every ${minutes} minutes`;
}

export const ROLE_LABELS = {
    superAdmin: "Super Admin",
    admin: "Admin",
    guest: "Guest",
};

export function formatDateTime(value) {
    if (!value) return "-";
    return new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export function formatDate(value) {
    if (!value) return "-";
    return new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

export function formatRelativeTime(value) {
    if (!value) return "-";
    const date = new Date(value);
    const diffMs = Date.now() - date.getTime();
    const minutes = Math.round(diffMs / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return `${days}d ago`;
    return formatDateTime(value);
}

export function audienceSummary(audience, customers = []) {
    if (!audience) return "-";
    const roles = (audience.roles || []).map((role) => ROLE_LABELS[role] || role).join(", ");
    const customerCount = audience.customerIds?.length || 0;
    const customerText =
        customers.length && customers.length <= 2
            ? customers.map((c) => c.customerName).join(", ")
            : `${customerCount} customer${customerCount === 1 ? "" : "s"}`;

    switch (audience.mode) {
        case "allCustomers":
            return "All customers, all users";
        case "customers":
            return `${customerText}, all roles`;
        case "roles":
            return `All customers, ${roles}`;
        case "customersAndRoles":
            return `${customerText}, ${roles}`;
        default:
            return "-";
    }
}

/** Value for <input type="datetime-local"> in the browser's local time. */
export function toLocalInputValue(value) {
    if (!value) return "";
    const date = new Date(value);
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

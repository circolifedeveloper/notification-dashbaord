import api from "./client.js";

const data = (response) => response.data.data;

export const authApi = {
    sendOtp: (email) => api.post("/auth/send-otp", { email }).then((r) => r.data),
    verifyOtp: (email, otp) => api.post("/auth/verify-otp", { email, otp }).then(data),
    me: () => api.get("/auth/me").then(data),
    logout: () => api.post("/auth/logout").then((r) => r.data),
};

export const metaApi = {
    enums: () => api.get("/meta/enums").then(data),
};

export const customerApi = {
    search: (params) => api.get("/customers", { params }).then(data),
};

export const audienceApi = {
    preview: (audience) => api.post("/audience/preview", { audience }).then(data),
};

export const ruleApi = {
    list: (params) => api.get("/rules", { params }).then(data),
    get: (id) => api.get(`/rules/${id}`).then(data),
    create: (payload) => api.post("/rules", payload).then(data),
    update: (id, payload) => api.patch(`/rules/${id}`, payload).then(data),
    approve: (id, note) => api.post(`/rules/${id}/approve`, { note }).then(data),
    pause: (id) => api.post(`/rules/${id}/pause`).then(data),
    resume: (id) => api.post(`/rules/${id}/resume`).then(data),
    runOnce: (id) => api.post(`/rules/${id}/run`, {}, { timeout: 40000 }).then(data),
    runs: (id, params) => api.get(`/rules/${id}/runs`, { params }).then(data),
};

const formConfig = {
    timeout: 40000,
    transformRequest: [
        (body, headers) => {
            if (body instanceof FormData) {
                if (headers && typeof headers.delete === "function") headers.delete("Content-Type");
                else if (headers) delete headers["Content-Type"];
            }
            return body;
        },
    ],
};

export const aisensyApi = {
    stats: () => api.get("/aisensy/stats").then(data),
    list: (params) => api.get("/aisensy", { params }).then(data),
    get: (campaignId) => api.get(`/aisensy/${campaignId}`).then(data),
    sync: () => api.post("/aisensy/sync", {}, { timeout: 120000 }).then(data),
    templates: (params) => api.get("/aisensy/templates", { params }).then(data),
    templateNotices: () => api.get("/aisensy/templates/notices").then(data),
    dismissTemplateNotice: (templateId, status) => api.post(`/aisensy/templates/notices/${templateId}/dismiss`, { status }).then(data),
    createTemplate: (payload) => api.post("/aisensy/templates", payload).then(data),
    previewCsv: (form) => api.post("/aisensy/campaigns/preview-csv", form, formConfig).then(data),
    createCampaign: (form) => api.post("/aisensy/campaigns", form, formConfig).then(data),
    pendingCampaigns: () => api.get("/aisensy/campaigns/pending").then(data),
    approveCampaign: (campaignId) => api.post(`/aisensy/campaigns/${campaignId}/approve`, {}, { timeout: 120000 }).then(data),
    rejectCampaign: (campaignId, reason) => api.post(`/aisensy/campaigns/${campaignId}/reject`, { reason }).then(data),
};

export const zohoApi = {
    stats: () => api.get("/zoho/stats").then(data),
    list: (params) => api.get("/zoho", { params }).then(data),
    get: (campaignId) => api.get(`/zoho/${campaignId}`).then(data),
    sync: () => api.post("/zoho/sync", {}, { timeout: 120000 }).then(data),
    createOptions: () => api.get("/zoho/create-options").then(data),
    createCampaign: (payload) => api.post("/zoho/campaigns", payload).then(data),
    pendingCampaigns: () => api.get("/zoho/campaigns/pending").then(data),
    approveCampaign: (campaignId) => api.post(`/zoho/campaigns/${campaignId}/approve`, {}, { timeout: 120000 }).then(data),
    rejectCampaign: (campaignId, reason) => api.post(`/zoho/campaigns/${campaignId}/reject`, { reason }).then(data),
};

export const calendarApi = {
    month: (month) => api.get("/calendar", { params: { month } }).then(data),
};

export const reportApi = {
    billing: (params) => api.get("/reports/billing", { params }).then(data),
    weekly: (week) => api.get("/reports/weekly", { params: week ? { week } : {} }).then(data),
    sendWeekly: (week) => api.post("/reports/weekly/send", { week }).then((response) => response.data),
};

export const broadcastApi = {
    list: (params) => api.get("/broadcasts", { params }).then(data),
    stats: () => api.get("/broadcasts/stats").then(data),
    get: (id) => api.get(`/broadcasts/${id}`).then(data),
    create: (payload) => api.post("/broadcasts", payload).then(data),
    update: (id, payload) => api.patch(`/broadcasts/${id}`, payload).then(data),
    approve: (id, note) => api.post(`/broadcasts/${id}/approve`, { note }).then(data),
    reject: (id, reason) => api.post(`/broadcasts/${id}/reject`, { reason }).then(data),
};

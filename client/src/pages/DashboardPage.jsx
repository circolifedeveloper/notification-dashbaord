import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { aisensyApi, broadcastApi, zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import BroadcastTable from "../components/BroadcastTable.jsx";
import EmptyState from "../components/EmptyState.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import TiltCard from "../components/TiltCard.jsx";
import CountUp from "../components/CountUp.jsx";
import Spinner from "../components/Spinner.jsx";
import MessageOutcome from "../components/MessageOutcome.jsx";
import WhatsAppTemplate from "../components/WhatsAppTemplate.jsx";
import { messageReach } from "../components/WhatsAppMetrics.jsx";
import { emailReach } from "../components/EmailMetrics.jsx";
import useIstClock from "../hooks/useIstClock.js";
import { AUDIENCE_LABELS, STATUS_META, formatDate, formatDateTime, formatRelativeTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

const CARDS = [
    { key: "total", label: "Total broadcasts", icon: "bell", to: "/broadcasts" },
    { key: "pending", label: "Pending approval", icon: "clock" },
    { key: "approved", label: "Approved", icon: "check" },
    { key: "inProgress", label: "In progress", icon: "refresh" },
    { key: "sent", label: "Sent", icon: "send" },
    { key: "rejected", label: "Rejected", icon: "x" },
    { key: "failed", label: "Failed", icon: "alert" },
];

const WA_FILTERS = [
    { key: "SCHEDULED", label: "Scheduled", to: "/whatsapp?status=SCHEDULED" },
    { key: "SENDING", label: "Sending", to: "/whatsapp?status=SENDING" },
    { key: "LIVE", label: "Active", to: "/whatsapp?status=LIVE" },
    { key: "SENT", label: "Sent", to: "/whatsapp?status=SENT" },
    { key: "PAUSED", label: "Paused", to: "/whatsapp?status=PAUSED" },
    { key: "STOPPED", label: "Stopped", to: "/whatsapp?status=STOPPED" },
    { key: "FAILED", label: "Failed", to: "/whatsapp?status=FAILED" },
];

const EMAIL_FILTERS = [
    { key: "SCHEDULED", label: "Scheduled", to: "/email?status=SCHEDULED" },
    { key: "INPROGRESS", label: "Active", to: "/email?status=INPROGRESS" },
    { key: "SENT", label: "Sent", to: "/email?status=SENT" },
    { key: "PAUSED", label: "Paused", to: "/email?status=PAUSED" },
    { key: "STOPPED", label: "Stopped", to: "/email?status=STOPPED" },
    { key: "CANCELED", label: "Canceled", to: "/email?status=CANCELED" },
];

function weekDelta(trend = []) {
    const created = (row) => Number(row.created) || 0;
    const last7 = trend.slice(-7).reduce((sum, row) => sum + created(row), 0);
    const prev7 = trend.slice(-14, -7).reduce((sum, row) => sum + created(row), 0);
    if (!trend.length) return null;
    if (!prev7) return { last7, pct: null };
    return { last7, pct: Math.round(((last7 - prev7) / prev7) * 100) };
}

function StatCard({ label, value, icon, to }) {
    return (
        <TiltCard to={to} className="flex min-w-0 flex-col items-start gap-2 p-3 sm:p-4">
            <div className="icon-cube shrink-0">
                <Icon name={icon} className="h-4 w-4" />
            </div>
            <div className="min-w-0" style={{ transform: "translateZ(18px)" }}>
                <p className="text-xl font-semibold text-slate-900 sm:text-2xl">
                    <CountUp value={value} />
                </p>
                <p className="text-xs leading-tight font-medium text-slate-500">{label}</p>
            </div>
        </TiltCard>
    );
}

const WA_BAR_ROWS = [
    { key: "sent", name: "Sent", fill: "#0074F0" },
    { key: "delivered", name: "Delivered", fill: "#059e17" },
    { key: "read", name: "Read", fill: "#A14996" },
    { key: "failed", name: "Failed", fill: "#d90808" },
];

const EMAIL_BAR_ROWS = [
    { key: "sent", name: "Sent", fill: "#0074F0" },
    { key: "delivered", name: "Delivered", fill: "#059e17" },
    { key: "opened", name: "Opened", fill: "#A14996" },
    { key: "clicked", name: "Clicked", fill: "#4F46E5" },
    { key: "failed", name: "Failed", fill: "#d90808" },
];

function LatestCampaign({ campaign }) {
    const reach = messageReach(campaign);
    const rows = WA_BAR_ROWS.map((row) => ({ ...row, value: reach[row.key] }));

    return (
        <div className="flex h-full flex-col p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Latest campaign</p>
                    <p className="mt-1 line-clamp-2 text-lg font-semibold break-words text-slate-900">{campaign.name}</p>
                    <p className="mt-1 text-xs break-words text-slate-500">
                        {campaign.templateName || "WhatsApp template"}
                        <span className="text-slate-300"> · </span>
                        {campaign.status === "SCHEDULED" && campaign.scheduledAt
                            ? `Sends ${formatDateTime(campaign.scheduledAt)}`
                            : formatDateTime(campaign.aisensyCreatedAt)}
                        {campaign.estimatedCostInr != null ? ` · est. ${formatInr(campaign.estimatedCostInr)}` : ""}
                    </p>
                </div>
                <StatusBadge status={campaign.status} />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs text-slate-500">Same scale for sent, delivered, read, and failed.</p>
                <p className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700">
                    Open analytics
                    <Icon name="chevronRight" className="h-4 w-4" />
                </p>
            </div>
            <div className="mt-2 h-44">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 12, top: 4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6E6E6" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} domain={[0, "dataMax"]} />
                        <YAxis type="category" dataKey="name" width={76} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(value) => [Number(value).toLocaleString("en-IN"), "Messages"]} />
                        <Bar dataKey="value" name="Messages" radius={[0, 6, 6, 0]} barSize={16}>
                            {rows.map((row) => (
                                <Cell key={row.name} fill={row.fill} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <MessageOutcome sent={reach.sent} delivered={reach.delivered} read={reach.read} failed={reach.failed} />
        </div>
    );
}

function LatestEmailCampaign({ campaign }) {
    const reach = emailReach(campaign);
    const rows = EMAIL_BAR_ROWS.map((row) => ({ ...row, value: reach[row.key] }));

    return (
        <div className="flex h-full flex-col p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Latest campaign</p>
                    <p className="mt-1 line-clamp-2 text-lg font-semibold break-words text-slate-900">{campaign.name}</p>
                    <p className="mt-1 text-xs break-words text-slate-500">
                        {campaign.subject || "Email campaign"}
                        <span className="text-slate-300"> · </span>
                        {campaign.status === "SCHEDULED" && campaign.scheduledAt
                            ? `Sends ${formatDateTime(campaign.scheduledAt)}`
                            : formatDateTime(campaign.zohoCreatedAt)}
                        {campaign.estimatedCostInr != null ? ` · est. ${formatInr(campaign.estimatedCostInr)}` : ""}
                    </p>
                </div>
                <StatusBadge status={campaign.status} />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs text-slate-500">Same scale for sent, delivered, opened, clicked, and failed.</p>
                <p className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-700">
                    Open analytics
                    <Icon name="chevronRight" className="h-4 w-4" />
                </p>
            </div>
            <div className="mt-2 h-52">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 12, top: 4, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6E6E6" horizontal={false} />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} domain={[0, "dataMax"]} />
                        <YAxis type="category" dataKey="name" width={76} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(value) => [Number(value).toLocaleString("en-IN"), "Emails"]} />
                        <Bar dataKey="value" name="Emails" radius={[0, 6, 6, 0]} barSize={16}>
                            {rows.map((row) => (
                                <Cell key={row.name} fill={row.fill} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

function DashboardSkeleton() {
    return (
        <div className="space-y-6">
            <div className="skeleton h-16" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
                {Array.from({ length: 7 }).map((_, index) => (
                    <div key={index} className="skeleton h-20" />
                ))}
            </div>
            <div className="grid gap-3 lg:grid-cols-3">
                <div className="skeleton h-28 lg:col-span-2" />
                <div className="skeleton h-28" />
            </div>
            <div className="skeleton h-72" />
        </div>
    );
}

export default function DashboardPage() {
    const { user, isSuperAdmin } = useAuth();
    const clock = useIstClock();
    const [stats, setStats] = useState(null);
    const [recent, setRecent] = useState([]);
    const [waStats, setWaStats] = useState(null);
    const [latestCampaign, setLatestCampaign] = useState(null);
    const [latestReady, setLatestReady] = useState(false);
    const [refreshingWhatsApp, setRefreshingWhatsApp] = useState(false);
    const [emailStats, setEmailStats] = useState(null);
    const [latestEmail, setLatestEmail] = useState(null);
    const [refreshingEmail, setRefreshingEmail] = useState(false);
    const [templateNotices, setTemplateNotices] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadBroadcasts = useCallback(async () => {
        const [statsResult, listResult] = await Promise.allSettled([broadcastApi.stats(), broadcastApi.list({ limit: 8 })]);
        if (statsResult.status === "fulfilled") {
            setStats(statsResult.value);
        } else {
            toast.error(errorMessage(statsResult.reason, "Could not load counts"));
        }
        if (listResult.status === "fulfilled") {
            setRecent(listResult.value.items);
        } else if (statsResult.status !== "rejected") {
            toast.error(errorMessage(listResult.reason, "Could not load broadcasts"));
        }
    }, []);

    const loadWhatsApp = useCallback(async () => {
        setLatestReady(false);
        const [waStatsResult, waListResult] = await Promise.allSettled([aisensyApi.stats(), aisensyApi.list({ limit: 1 })]);
        if (waStatsResult.status === "fulfilled") {
            setWaStats(waStatsResult.value);
        } else {
            toast.error(errorMessage(waStatsResult.reason, "Could not load WhatsApp counts"));
        }
        const latest = waListResult.status === "fulfilled" ? waListResult.value.items?.[0] || null : null;
        if (waListResult.status === "fulfilled") {
            setLatestCampaign(latest);
        } else if (waStatsResult.status !== "rejected") {
            toast.error(errorMessage(waListResult.reason, "Could not load WhatsApp campaigns"));
        }
        if (latest?.campaignId) {
            try {
                setLatestCampaign(await aisensyApi.get(latest.campaignId));
            } catch {
                // The list row is enough until the next refresh.
            }
        }
        setLatestReady(true);
    }, []);

    const refreshWhatsApp = async () => {
        setRefreshingWhatsApp(true);
        try {
            await aisensyApi.sync();
            toast.success("WhatsApp campaigns updated");
            await loadWhatsApp();
        } catch (error) {
            toast.error(errorMessage(error, "Could not refresh WhatsApp campaigns"));
        } finally {
            setRefreshingWhatsApp(false);
        }
    };

    const loadEmail = useCallback(async () => {
        const [emailStatsResult, emailListResult] = await Promise.allSettled([zohoApi.stats(), zohoApi.list({ limit: 1 })]);
        if (emailStatsResult.status === "fulfilled") {
            setEmailStats(emailStatsResult.value);
        } else {
            toast.error(errorMessage(emailStatsResult.reason, "Could not load email counts"));
        }
        const latest = emailListResult.status === "fulfilled" ? emailListResult.value.items?.[0] || null : null;
        if (emailListResult.status === "fulfilled") {
            setLatestEmail(latest);
        } else if (emailStatsResult.status !== "rejected") {
            toast.error(errorMessage(emailListResult.reason, "Could not load email campaigns"));
        }
        if (latest?.campaignId) {
            try {
                setLatestEmail(await zohoApi.get(latest.campaignId));
            } catch {
                // The list row is enough until the next refresh.
            }
        }
    }, []);

    const refreshEmail = async () => {
        setRefreshingEmail(true);
        try {
            await zohoApi.sync();
            toast.success("Email campaigns updated");
            await loadEmail();
        } catch (error) {
            toast.error(errorMessage(error, "Could not refresh email campaigns"));
        } finally {
            setRefreshingEmail(false);
        }
    };

    const loadTemplateNotices = useCallback(async () => {
        try {
            const data = await aisensyApi.templateNotices();
            if (data.items?.length) setTemplateNotices(data.items);
        } catch {
            // Home still works if WhatsApp template status cannot be refreshed.
        }
    }, []);

    const dismissTemplateNotice = async (notice) => {
        setTemplateNotices((current) => current.filter((item) => item.id !== notice.id || item.status !== notice.status));
        try {
            await aisensyApi.dismissTemplateNotice(notice.id, notice.status);
        } catch (error) {
            toast.error(errorMessage(error, "Could not dismiss this notice"));
        }
    };

    useEffect(() => {
        let cancel = false;
        (async () => {
            await Promise.all([loadBroadcasts(), loadWhatsApp(), loadEmail(), loadTemplateNotices()]);
            if (!cancel) setLoading(false);
        })();
        const timer = setInterval(loadBroadcasts, 30000);
        return () => {
            cancel = true;
            clearInterval(timer);
        };
    }, [loadBroadcasts, loadWhatsApp, loadEmail, loadTemplateNotices]);

    if (loading) return <DashboardSkeleton />;

    const counts = { total: stats?.total, ...(stats?.counts || {}) };
    const pieData = Object.entries(stats?.counts || {})
        .filter(([, value]) => value > 0)
        .map(([status, value]) => ({ name: STATUS_META[status]?.label || status, value, color: STATUS_META[status]?.color }));
    const delivery = stats?.delivery || {};
    const targeted = Number(delivery.targeted) || 0;
    const delivered = Number(delivery.delivered) || 0;
    const deliveryRate = targeted ? Math.round((delivered / targeted) * 100) : 0;
    const delta = weekDelta(stats?.trend);
    const waCounts = { total: waStats?.total || 0, ...(waStats?.counts || {}) };
    const waUnconfigured = waStats && !waStats.configured && !waStats.total;
    const emailCounts = { total: emailStats?.total || 0, ...(emailStats?.counts || {}) };
    const emailUnconfigured = emailStats && !emailStats.configured && !emailStats.total;
    const attention = [
        { label: "Waiting for approval", value: counts.pending || 0, to: isSuperAdmin ? "/approvals" : "/broadcasts?status=pending", tone: "text-amber-700" },
        { label: "Failed sends", value: counts.failed || 0, to: "/broadcasts?status=failed", tone: "text-rose-600" },
        { label: "In progress", value: counts.inProgress || 0, to: "/broadcasts?status=inProgress", tone: "text-brand-700" },
    ];

    return (
        <div className="min-w-0 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="min-w-0">
                    <h1 className="page-title">
                        {clock.greeting}, {user?.name?.split(" ")[0]}
                    </h1>
                    <p className="page-sub">Broadcast counts refresh every 30 seconds. WhatsApp and email update when you refresh them.</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                    {isSuperAdmin && counts.pending > 0 && (
                        <Link to="/approvals" className="btn-secondary w-full sm:w-auto">
                            <Icon name="shield" className="h-4 w-4" />
                            Review {counts.pending} pending
                        </Link>
                    )}
                    <Link to="/broadcasts/new" className="btn-primary">
                        <Icon name="plus" className="h-4 w-4" />
                        Create notification
                    </Link>
                </div>
            </div>

            {templateNotices.length ? (
                <div className="space-y-3">
                    {templateNotices.map((notice) => (
                        <div
                            key={`${notice.id}-${notice.status}`}
                            className={`card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                                notice.status === "REJECTED" ? "border-rose-200 bg-rose-50" : "border-emerald-200 bg-emerald-50"
                            }`}
                        >
                            <div className="min-w-0">
                                {notice.status === "APPROVED" ? (
                                    <p className="text-sm text-slate-800">
                                        Your template <span className="font-semibold break-all">{notice.name}</span> is approved. You can create a WhatsApp campaign.
                                    </p>
                                ) : (
                                    <p className="text-sm text-slate-800">
                                        Your template <span className="font-semibold break-all">{notice.name}</span> was rejected
                                        {notice.rejectedReason ? `: ${notice.rejectedReason}` : "."}
                                    </p>
                                )}
                                {notice.status === "APPROVED" ? (
                                    <Link to="/whatsapp/new" className="mt-2 inline-flex text-sm font-medium text-brand-700">
                                        Create a WhatsApp campaign
                                    </Link>
                                ) : (
                                    <Link to="/whatsapp/templates" className="mt-2 inline-flex text-sm font-medium text-brand-700">
                                        View templates
                                    </Link>
                                )}
                            </div>
                            <button className="btn-secondary w-full sm:w-auto" type="button" onClick={() => dismissTemplateNotice(notice)}>
                                Dismiss
                            </button>
                        </div>
                    ))}
                </div>
            ) : null}

            <div className="stagger-in grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
                {CARDS.map((card) => (
                    <StatCard
                        key={card.key}
                        {...card}
                        value={counts[card.key]}
                        to={card.to || `/broadcasts?status=${card.key}`}
                    />
                ))}
            </div>

            <section className="space-y-4">
                <div className="card overflow-hidden">
                    <div className="flex flex-col gap-3 bg-gradient-to-r from-mint-10 via-white to-brand-50 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 dark:from-[#1a2420] dark:via-[#1c141c] dark:to-[#2c1a2a]">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#25D366] text-white shadow-[0_10px_18px_-10px_rgba(37,211,102,0.9)]">
                                <Icon name="send" className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm font-semibold text-slate-900">WhatsApp broadcasts</h2>
                                <p className="text-xs text-slate-500">
                                    {waStats?.syncedAt ? `Updated ${formatRelativeTime(waStats.syncedAt)}` : "Not refreshed yet"}
                                    <span className="text-slate-400"> · AiSensy runs only when you refresh</span>
                                    {waStats?.messages?.estimatedCostInr != null ? (
                                        <span className="text-slate-500"> · est. {formatInr(waStats.messages.estimatedCostInr)}</span>
                                    ) : null}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2 whitespace-nowrap sm:flex-row">
                            <button className="btn-secondary" type="button" onClick={refreshWhatsApp} disabled={refreshingWhatsApp || waUnconfigured}>
                                {refreshingWhatsApp ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                                {refreshingWhatsApp ? "Refreshing…" : "Refresh from AiSensy"}
                            </button>
                            <Link to="/whatsapp" className="btn-primary">
                                View all {waCounts.total}
                                <Icon name="chevronRight" className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100 sm:grid-cols-4 lg:grid-cols-7 sm:divide-y-0">
                        {WA_FILTERS.map((filter) => {
                            const value = waCounts[filter.key] || 0;
                            return (
                                <Link key={filter.key} to={filter.to} className="px-4 py-3 transition hover:bg-brand-50">
                                    <p className={`text-lg font-semibold ${value ? "text-slate-900" : "text-slate-300"}`}>
                                        <CountUp value={value} />
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500">{filter.label}</p>
                                </Link>
                            );
                        })}
                    </div>
                </div>
                {waUnconfigured ? (
                    <p className="card px-5 py-8 text-sm text-slate-600">WhatsApp is not configured on the server yet.</p>
                ) : !waStats && !latestCampaign ? (
                    <p className="card px-5 py-8 text-sm text-slate-600">Could not load WhatsApp broadcasts.</p>
                ) : latestCampaign ? (
                    <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                        <Link to={`/whatsapp/${latestCampaign.campaignId}`} className="card flex h-full min-h-0 min-w-0 flex-col transition hover:bg-brand-50/40">
                            <LatestCampaign campaign={latestCampaign} />
                        </Link>
                        <Link to={`/whatsapp/${latestCampaign.campaignId}`} className="card block min-w-0 bg-[#f6f1ea] px-4 py-5 transition hover:bg-[#f3ebe3]">
                            <p className="mb-3 text-center text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                                {latestCampaign.status === "SCHEDULED" ? "Scheduled message" : "Message sent"}
                            </p>
                            {latestReady ? (
                                <WhatsAppTemplate template={latestCampaign.template} compact />
                            ) : (
                                <div className="skeleton mx-auto h-72 max-w-[280px]" />
                            )}
                        </Link>
                    </div>
                ) : (
                    <p className="card px-5 py-10 text-center text-sm text-slate-500">No broadcast campaigns stored yet. Refresh to pull them from AiSensy.</p>
                )}
            </section>

            <section className="space-y-4">
                <div className="card overflow-hidden">
                    <div className="flex flex-col gap-3 bg-gradient-to-r from-sky-50 via-white to-brand-50 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 dark:from-[#1a242c] dark:via-[#1c141c] dark:to-[#2c1a2a]">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-600 text-white shadow-[0_10px_18px_-10px_rgba(2,132,199,0.9)]">
                                <Icon name="mail" className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm font-semibold text-slate-900">Email campaigns</h2>
                                <p className="text-xs text-slate-500">
                                    {emailStats?.syncedAt ? `Updated ${formatRelativeTime(emailStats.syncedAt)}` : "Not refreshed yet"}
                                    <span className="text-slate-400"> · Zoho runs only when you refresh</span>
                                    {emailStats?.messages?.estimatedCostInr != null ? (
                                        <span className="text-slate-500"> · est. {formatInr(emailStats.messages.estimatedCostInr)}</span>
                                    ) : null}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2 whitespace-nowrap sm:flex-row">
                            <button className="btn-secondary" type="button" onClick={refreshEmail} disabled={refreshingEmail || emailUnconfigured}>
                                {refreshingEmail ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                                {refreshingEmail ? "Refreshing…" : "Refresh from Zoho"}
                            </button>
                            <Link to="/email" className="btn-primary">
                                View all {emailCounts.total}
                                <Icon name="chevronRight" className="h-4 w-4" />
                            </Link>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100 sm:grid-cols-3 lg:grid-cols-6 sm:divide-y-0">
                        {EMAIL_FILTERS.map((filter) => {
                            const value = emailCounts[filter.key] || 0;
                            return (
                                <Link key={filter.key} to={filter.to} className="px-4 py-3 transition hover:bg-brand-50">
                                    <p className={`text-lg font-semibold ${value ? "text-slate-900" : "text-slate-300"}`}>
                                        <CountUp value={value} />
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500">{filter.label}</p>
                                </Link>
                            );
                        })}
                    </div>
                </div>
                {emailUnconfigured ? (
                    <p className="card px-5 py-8 text-sm text-slate-600">Email is not configured on the server yet.</p>
                ) : !emailStats && !latestEmail ? (
                    <p className="card px-5 py-8 text-sm text-slate-600">Could not load email campaigns.</p>
                ) : latestEmail ? (
                    <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                        <Link to={`/email/${latestEmail.campaignId}`} className="card flex h-full min-h-0 min-w-0 flex-col transition hover:bg-brand-50/40">
                            <LatestEmailCampaign campaign={latestEmail} />
                        </Link>
                        <Link to={`/email/${latestEmail.campaignId}`} className="card block min-w-0 bg-[#f4f7fb] px-4 py-5 transition hover:bg-[#eaf0f7]">
                            <p className="mb-3 text-center text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                                {latestEmail.status === "SCHEDULED" ? "Scheduled email" : "Email sent"}
                            </p>
                            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
                                <p className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">Subject</p>
                                <p className="mt-1 text-sm font-semibold break-words text-slate-900">{latestEmail.subject || latestEmail.name}</p>
                                <p className="mt-3 text-xs text-slate-500">
                                    {Number(latestEmail.delivered || 0).toLocaleString("en-IN")} delivered · {Number(latestEmail.failed || 0).toLocaleString("en-IN")} failed
                                </p>
                            </div>
                        </Link>
                    </div>
                ) : (
                    <p className="card px-5 py-10 text-center text-sm text-slate-500">No email campaigns stored yet. Refresh to pull them from Zoho.</p>
                )}
            </section>

            <div className="grid gap-3 lg:grid-cols-3">
                <TiltCard className="p-5 lg:col-span-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium text-slate-500">Delivery rate</p>
                            <p className="mt-1 text-3xl font-semibold text-slate-900">
                                <CountUp value={deliveryRate} />%
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                                <CountUp value={delivered} /> delivered of <CountUp value={targeted} /> targeted
                            </p>
                        </div>
                        {delta && (
                            <div className="rounded-xl bg-brand-50 px-3 py-2 text-right">
                                <p className="text-[11px] font-medium text-brand-700">Created last 7 days</p>
                                <p className="text-lg font-semibold text-brand-800">{delta.last7}</p>
                                {delta.pct != null && (
                                    <p className={`text-xs ${delta.pct >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                                        {delta.pct >= 0 ? "+" : ""}
                                        {delta.pct}% vs prior week
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="meter mt-4">
                        <span style={{ width: `${Math.min(100, deliveryRate)}%` }} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                            ["Users targeted", delivery.targeted],
                            ["Delivered", delivery.delivered],
                            ["No device token", delivery.skippedNoToken],
                            ["Delivery failures", delivery.failed],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <p className="text-[11px] text-slate-500">{label}</p>
                                <p className="font-semibold text-slate-900">
                                    <CountUp value={value} />
                                </p>
                            </div>
                        ))}
                    </div>
                </TiltCard>

                <TiltCard className="p-5">
                    <p className="text-xs font-medium text-slate-500">Needs attention</p>
                    <p className="mt-1 text-sm text-slate-600">Work the queue before creating more campaigns.</p>
                    <ul className="mt-4 space-y-3">
                        {attention.map((item) => (
                            <li key={item.label}>
                                <Link to={item.to} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 transition hover:bg-brand-50">
                                    <span className="text-sm text-slate-600">{item.label}</span>
                                    <span className={`text-lg font-semibold ${item.tone}`}>{item.value}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </TiltCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <div className="card min-w-0 p-5 xl:col-span-2">
                    <h2 className="mb-4 text-sm font-semibold text-slate-900">Last 30 days</h2>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={stats?.trend || []} margin={{ left: -20, right: 8 }}>
                                <defs>
                                    <linearGradient id="created" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#A14996" stopOpacity={0.35} />
                                        <stop offset="100%" stopColor="#A14996" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E6E6E6" />
                                <XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11 }} minTickGap={20} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                <Tooltip labelFormatter={formatDate} />
                                <Legend />
                                <Area type="monotone" dataKey="created" name="Created" stroke="#A14996" fill="url(#created)" />
                                <Area type="monotone" dataKey="sent" name="Sent" stroke="#41B208" fill="none" />
                                <Area type="monotone" dataKey="rejected" name="Rejected" stroke="#D90808" fill="none" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="card p-5">
                    <h2 className="mb-4 text-sm font-semibold text-slate-900">By status</h2>
                    {pieData.length ? (
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
                                        {pieData.map((entry) => (
                                            <Cell key={entry.name} fill={entry.color} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <p className="py-20 text-center text-sm text-slate-400">No data yet</p>
                    )}
                    {stats?.byAudience && Object.keys(stats.byAudience).length > 0 && (
                        <div className="mt-2 space-y-1 border-t border-slate-100 pt-3 text-xs">
                            {Object.entries(stats.byAudience).map(([mode, count]) => (
                                <div key={mode} className="flex justify-between text-slate-600">
                                    <span>{AUDIENCE_LABELS[mode] || mode}</span>
                                    <span className="font-medium text-slate-900">{count}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="card min-w-0">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <h2 className="text-sm font-semibold text-slate-900">Recent broadcasts</h2>
                    <Link to="/broadcasts" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                        View all
                    </Link>
                </div>
                {recent.length ? (
                    <BroadcastTable items={recent} />
                ) : (
                    <EmptyState
                        title="No broadcasts yet"
                        description="Create your first broadcast to notify customers."
                        action={
                            <Link to="/broadcasts/new" className="btn-primary">
                                Create notification
                            </Link>
                        }
                    />
                )}
            </div>
        </div>
    );
}

import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import CountUp from "../components/CountUp.jsx";
import Icon from "../components/Icon.jsx";
import { useCampaignReview } from "../components/CampaignReview.jsx";
import Spinner from "../components/Spinner.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { emailReach } from "../components/EmailMetrics.jsx";
import { formatDate, formatDateTime, formatRelativeTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

const METRICS = [
    { key: "sent", label: "Sent", dot: "bg-sky-500", tone: "text-slate-900" },
    { key: "delivered", label: "Delivered", dot: "bg-emerald-600", tone: "text-emerald-700" },
    { key: "opened", label: "Opened", dot: "bg-brand-500", tone: "text-brand-700" },
    { key: "clicked", label: "Clicked", dot: "bg-indigo-500", tone: "text-indigo-700" },
    { key: "failed", label: "Failed", dot: "bg-rose-500", tone: "text-rose-600" },
];

export default function ZohoDetailPage() {
    const { campaignId } = useParams();
    const navigate = useNavigate();
    const [campaign, setCampaign] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setCampaign(await zohoApi.get(campaignId));
        } catch (error) {
            toast.error(errorMessage(error, "Could not load this campaign"));
            setCampaign(null);
        } finally {
            setLoading(false);
        }
    }, [campaignId]);

    useEffect(() => {
        load();
    }, [load]);

    const review = useCampaignReview("email", (updated) => {
        // Approval can replace the local id with the provider's id.
        if (updated?.campaignId && updated.campaignId !== campaignId) navigate(`/email/${updated.campaignId}`, { replace: true });
        else load();
    });

    const refresh = async () => {
        setRefreshing(true);
        try {
            await zohoApi.sync();
            toast.success("Email campaigns updated");
            await load();
        } catch (error) {
            toast.error(errorMessage(error, "Could not refresh email campaigns"));
        } finally {
            setRefreshing(false);
        }
    };

    if (loading) {
        return (
            <div className="space-y-4">
                <div className="skeleton h-24" />
                <div className="skeleton h-48" />
                <div className="skeleton h-80" />
            </div>
        );
    }

    if (!campaign) {
        return (
            <div className="card p-8 text-center">
                <p className="font-medium text-slate-900">This email campaign is not stored.</p>
                <Link to="/email" className="btn-secondary mt-4 inline-flex">
                    Back to campaigns
                </Link>
            </div>
        );
    }

    const reach = emailReach(campaign);
    const countRows = [
        { name: "Sent", value: reach.sent, fill: "#0074F0" },
        { name: "Delivered", value: reach.delivered, fill: "#059e17" },
        { name: "Opened", value: reach.opened, fill: "#A14996" },
        { name: "Clicked", value: reach.clicked, fill: "#4F46E5" },
        { name: "Failed", value: reach.failed, fill: "#d90808" },
    ];
    const daily = (campaign.daily || []).map((row) => ({ ...row, label: formatDate(row.date) }));
    const reasons = [...(campaign.failures || [])].sort((a, b) => (b.count || 0) - (a.count || 0));
    const reasonMax = Math.max(...reasons.map((row) => Number(row.count) || 0), 1);
    const reasonTotal = reasons.reduce((sum, row) => sum + (Number(row.count) || 0), 0);

    return (
        <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                <div className="min-w-0 sm:flex-1 sm:basis-80">
                    <Link to="/email" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                        <Icon name="arrowLeft" className="h-4 w-4" />
                        All email campaigns
                    </Link>
                    <h1 className="page-title break-words">{campaign.name}</h1>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusBadge status={campaign.status} />
                        <span className="text-xs text-slate-500">{formatDateTime(campaign.zohoCreatedAt)}</span>
                        {campaign.scheduledAt && (campaign.status === "SCHEDULED" || campaign.status === "PENDING") ? (
                            <span className="text-xs text-amber-700">Sends {formatDateTime(campaign.scheduledAt)}</span>
                        ) : null}
                        {campaign.syncedAt ? <span className="text-xs text-slate-400">Updated {formatRelativeTime(campaign.syncedAt)}</span> : null}
                        {campaign.audienceSize ? <span className="text-xs text-slate-500">Audience {Number(campaign.audienceSize).toLocaleString("en-IN")}</span> : null}
                        {campaign.estimatedCostInr != null ? (
                            <span className="text-xs text-slate-500">
                                Est. {formatInr(campaign.estimatedCostInr)}
                                {campaign.rateInr != null ? ` · ${formatInr(campaign.rateInr)} each` : ""}
                            </span>
                        ) : null}
                    </div>
                    {campaign.status === "PENDING" ? (
                        <p className="mt-2 text-sm text-amber-700">Waiting for Super Admin approval. This campaign is not created in Zoho yet.</p>
                    ) : null}
                    {campaign.status === "REJECTED" && campaign.rejectionReason ? (
                        <p className="mt-2 text-sm text-rose-600">Rejected: {campaign.rejectionReason}</p>
                    ) : null}
                    {campaign.status === "FAILED" && campaign.failures?.[0]?.reason ? (
                        <p className="mt-2 text-sm text-rose-600">Failed: {campaign.failures[0].reason}</p>
                    ) : null}
                    {campaign.createdBy?.name ? <p className="mt-1 text-xs text-slate-500">Created by {campaign.createdBy.name}</p> : null}
                    {campaign.listName ? <p className="mt-1 text-xs text-slate-500">List {campaign.listName}</p> : null}
                    {campaign.priceNote ? <p className="mt-1 text-xs text-slate-400">{campaign.priceNote}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                    {review.actions(campaign)}
                    <button className="btn-secondary" type="button" onClick={refresh} disabled={refreshing}>
                        {refreshing ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                        {refreshing ? "Refreshing…" : "Refresh from Zoho"}
                    </button>
                </div>
            </div>

            <section className="card overflow-hidden">
                <div className="p-5">
                    <h2 className="text-sm font-semibold text-slate-900">Email counts</h2>
                    <p className="text-xs text-slate-500">Same scale for sent, delivered, opened, clicked, and failed.</p>
                    <div className="mt-3 h-60">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={countRows} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E6E6E6" horizontal={false} />
                                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} domain={[0, "dataMax"]} />
                                <YAxis type="category" dataKey="name" width={76} tick={{ fontSize: 12 }} />
                                <Tooltip formatter={(value) => [Number(value).toLocaleString("en-IN"), "Emails"]} />
                                <Bar dataKey="value" name="Emails" radius={[0, 6, 6, 0]} barSize={16}>
                                    {countRows.map((row) => (
                                        <Cell key={row.name} fill={row.fill} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
                <dl className="grid grid-cols-2 divide-x divide-y divide-slate-100 border-t border-slate-100 sm:grid-cols-5 sm:divide-y-0">
                    {METRICS.map((metric) => (
                        <div key={metric.key} className="px-4 py-3">
                            <dt className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                <span className={`h-1.5 w-1.5 rounded-full ${metric.dot}`} />
                                {metric.label}
                            </dt>
                            <dd className={`mt-0.5 text-2xl font-semibold ${metric.tone}`}>
                                <CountUp value={reach[metric.key]} />
                            </dd>
                        </div>
                    ))}
                </dl>
            </section>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <div className="card p-5">
                    <h2 className="text-sm font-semibold text-slate-900">Each day</h2>
                    <p className="mb-4 text-xs text-slate-500">Sent, delivered, opened, clicked, and failed over time.</p>
                    {daily.length ? (
                        <div className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={daily} margin={{ left: -12, right: 8 }}>
                                    <defs>
                                        <linearGradient id="emailDelivered" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#059e17" stopOpacity={0.28} />
                                            <stop offset="100%" stopColor="#059e17" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="emailFailed" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#d90808" stopOpacity={0.2} />
                                            <stop offset="100%" stopColor="#d90808" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E6E6E6" />
                                    <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={24} />
                                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Area type="monotone" dataKey="delivered" name="Delivered" stroke="#059e17" fill="url(#emailDelivered)" strokeWidth={2} />
                                    <Area type="monotone" dataKey="opened" name="Opened" stroke="#A14996" fill="none" strokeWidth={2} />
                                    <Area type="monotone" dataKey="clicked" name="Clicked" stroke="#4F46E5" fill="none" strokeWidth={2} />
                                    <Area type="monotone" dataKey="failed" name="Failed" stroke="#d90808" fill="url(#emailFailed)" strokeWidth={2} />
                                    <Area type="monotone" dataKey="sent" name="Sent" stroke="#0074F0" fill="none" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <p className="py-16 text-center text-sm text-slate-400">No daily analytics stored yet. Refresh to load them.</p>
                    )}
                </div>
                <div className="card bg-[#f4f7fb] p-5">
                    <h2 className="mb-4 text-center text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                        {campaign.status === "SCHEDULED" ? "Scheduled email" : ["PENDING", "REJECTED"].includes(campaign.status) ? "Email preview" : "Email sent"}
                    </h2>
                    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
                        <p className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">Subject</p>
                        <p className="mt-1 text-sm font-semibold break-words text-slate-900">{campaign.subject || campaign.name}</p>
                        <p className="mt-3 text-xs text-slate-500">{campaign.name}</p>
                        {campaign.previewUrl ? (
                            <a
                                href={campaign.previewUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-brand-700"
                            >
                                Open preview
                                <Icon name="chevronRight" className="h-3.5 w-3.5" />
                            </a>
                        ) : (
                            <p className="mt-4 text-xs text-slate-400">No preview URL stored for this campaign.</p>
                        )}
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                        {[
                            ["Hard bounce", campaign.hardBounce],
                            ["Soft bounce", campaign.softBounce],
                            ["Unopened", campaign.unopened],
                            ["Unsubscribed", campaign.unsubscribed],
                        ].map(([label, value]) => (
                            <div key={label} className="rounded-xl bg-white/80 px-3 py-2">
                                <dt className="text-slate-500">{label}</dt>
                                <dd className="font-semibold text-slate-900">{Number(value || 0).toLocaleString("en-IN")}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </div>

            <section className="card p-5">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                    <div>
                        <h2 className="text-sm font-semibold text-slate-900">Why emails failed</h2>
                        <p className="text-xs text-slate-500">Grouped by the bounce or failure reason Zoho returned. Email addresses are not stored.</p>
                    </div>
                    {reasonTotal > 0 ? <p className="text-sm font-medium text-rose-600">{reasonTotal.toLocaleString("en-IN")} failed</p> : null}
                </div>
                {reasons.length ? (
                    <ul className="space-y-4">
                        {reasons.map((row) => {
                            const count = Number(row.count) || 0;
                            const share = reasonTotal ? Math.round((count / reasonTotal) * 100) : 0;
                            return (
                                <li key={`${row.code}-${row.reason}`}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium break-words text-slate-900">{row.reason || "Unknown failure"}</p>
                                            <p className="text-xs text-slate-500">
                                                {row.code || "—"} · {share}% of failures
                                            </p>
                                        </div>
                                        <p className="shrink-0 text-sm font-semibold text-rose-600">{count.toLocaleString("en-IN")}</p>
                                    </div>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-rose-50">
                                        <div className="h-full rounded-full bg-rose-500" style={{ width: `${Math.max(4, (count / reasonMax) * 100)}%` }} />
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="py-8 text-center text-sm text-slate-400">No failure reasons stored for this campaign.</p>
                )}
            </section>
            {review.dialog}
    </div>
    );
}

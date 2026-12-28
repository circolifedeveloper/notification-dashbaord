import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import Pagination from "../components/Pagination.jsx";
import Spinner from "../components/Spinner.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { DeliveryBar, emailReach } from "../components/EmailMetrics.jsx";
import { STATUS_META, formatDateTime, formatRelativeTime } from "../utils/format.js";

const FILTERS = [
    { key: "", label: "All" },
    { key: "SCHEDULED", label: "Scheduled" },
    { key: "INPROGRESS", label: "Active" },
    { key: "SENT", label: "Sent" },
    { key: "PAUSED", label: "Paused" },
    { key: "STOPPED", label: "Stopped" },
    { key: "CANCELED", label: "Canceled" },
];

export default function ZohoListPage() {
    const [params, setParams] = useSearchParams();
    const [data, setData] = useState({ items: [], page: 1, totalPages: 1, total: 0 });
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const page = Number(params.get("page")) || 1;
    const status = params.get("status") || "";

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [listResult, statsResult] = await Promise.allSettled([
                zohoApi.list({ page, limit: 20, ...(status ? { status } : {}) }),
                zohoApi.stats(),
            ]);
            if (listResult.status === "fulfilled") setData(listResult.value);
            else toast.error(errorMessage(listResult.reason, "Could not load email campaigns"));
            if (statsResult.status === "fulfilled") setStats(statsResult.value);
        } catch (error) {
            toast.error(errorMessage(error, "Could not load email campaigns"));
        } finally {
            setLoading(false);
        }
    }, [page, status]);

    useEffect(() => {
        load();
    }, [load]);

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

    const setStatus = (value) => {
        const next = new URLSearchParams(params);
        if (value) next.set("status", value);
        else next.delete("status");
        next.delete("page");
        setParams(next);
    };

    const counts = { "": stats?.total || 0, ...(stats?.counts || {}) };
    const unconfigured = stats && !stats.configured && !stats.total;

    return (
        <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <Link to="/" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                        <Icon name="arrowLeft" className="h-4 w-4" />
                        Dashboard
                    </Link>
                    <h1 className="page-title">Email campaigns</h1>
                    <p className="page-sub">
                        {data.total} campaign{data.total === 1 ? "" : "s"}
                        {status ? ` · ${STATUS_META[status]?.label || status}` : ""}
                        {stats?.syncedAt ? ` · updated ${formatRelativeTime(stats.syncedAt)}` : ""}
                    </p>
                </div>
                <button className="btn-secondary" type="button" onClick={refresh} disabled={refreshing || unconfigured}>
                    {refreshing ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                    {refreshing ? "Refreshing…" : "Refresh from Zoho"}
                </button>
            </div>

            {unconfigured ? <p className="card px-5 py-8 text-sm text-slate-600">Email is not configured on the server yet.</p> : null}

            <div className="flex gap-2 overflow-x-auto pb-1">
                {FILTERS.map((filter) => {
                    const active = status === filter.key;
                    const count = counts[filter.key] || 0;
                    return (
                        <button
                            key={filter.label}
                            type="button"
                            className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                                active ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-brand-50"
                            }`}
                            onClick={() => setStatus(filter.key)}
                        >
                            {filter.label}
                            <span className={`ml-1.5 ${active ? "text-white/80" : "text-slate-400"}`}>{count}</span>
                        </button>
                    );
                })}
            </div>

            <div className="card min-w-0 overflow-hidden">
                {loading ? (
                    <div className="space-y-2 p-4">
                        {Array.from({ length: 6 }).map((_, index) => (
                            <div key={index} className="skeleton h-14" />
                        ))}
                    </div>
                ) : data.items.length ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className="bg-slate-50/80 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                <tr>
                                    <th className="px-4 py-3">Campaign</th>
                                    <th className="px-4 py-3">Delivered vs failed</th>
                                    <th className="px-4 py-3">Sent</th>
                                    <th className="hidden px-4 py-3 md:table-cell">Delivered</th>
                                    <th className="hidden px-4 py-3 lg:table-cell">Opened</th>
                                    <th className="px-4 py-3">Failed</th>
                                    <th className="hidden px-4 py-3 sm:table-cell">Created</th>
                                    <th className="px-4 py-3" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {data.items.map((item) => {
                                    const reach = emailReach(item);
                                    return (
                                        <tr key={item.campaignId} className="table-row-anim">
                                            <td className="max-w-xs px-4 py-3">
                                                <Link to={`/email/${item.campaignId}`} className="font-medium break-words text-slate-900 hover:text-brand-700">
                                                    {item.name}
                                                </Link>
                                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                                    <StatusBadge status={item.status} />
                                                    {item.status === "SCHEDULED" && item.scheduledAt ? (
                                                        <span className="text-xs text-amber-700">Sends {formatDateTime(item.scheduledAt)}</span>
                                                    ) : null}
                                                    {item.subject ? <span className="truncate text-xs text-slate-500">{item.subject}</span> : null}
                                                </div>
                                            </td>
                                            <td className="w-40 px-4 py-3">
                                                <DeliveryBar className="w-28" delivered={reach.delivered} failed={reach.failed} />
                                                <p className="mt-1 text-[11px] text-slate-500">
                                                    {reach.delivered.toLocaleString("en-IN")} delivered · {reach.failed.toLocaleString("en-IN")} failed
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-slate-700">{reach.sent.toLocaleString("en-IN")}</td>
                                            <td className="hidden px-4 py-3 text-slate-700 md:table-cell">{reach.delivered.toLocaleString("en-IN")}</td>
                                            <td className="hidden px-4 py-3 text-slate-700 lg:table-cell">{reach.opened.toLocaleString("en-IN")}</td>
                                            <td className={`px-4 py-3 font-medium ${reach.failed ? "text-rose-600" : "text-slate-400"}`}>
                                                {reach.failed.toLocaleString("en-IN")}
                                            </td>
                                            <td className="hidden px-4 py-3 whitespace-nowrap text-slate-500 sm:table-cell">{formatDateTime(item.zohoCreatedAt)}</td>
                                            <td className="px-4 py-3 text-right">
                                                <Link to={`/email/${item.campaignId}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">
                                                    Analytics
                                                    <Icon name="chevronRight" className="h-3.5 w-3.5" />
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <EmptyState
                        title="No campaigns in this view"
                        description={
                            unconfigured
                                ? "Email is not configured on the server yet."
                                : status
                                  ? "Try another status, or refresh to pull the latest from Zoho."
                                  : "Refresh to pull email campaigns from Zoho."
                        }
                        action={
                            unconfigured ? null : (
                                <button className="btn-secondary" type="button" onClick={refresh} disabled={refreshing}>
                                    Refresh from Zoho
                                </button>
                            )
                        }
                    />
                )}
                <Pagination
                    page={data.page}
                    totalPages={data.totalPages}
                    total={data.total}
                    onChange={(next) => {
                        const paramsNext = new URLSearchParams(params);
                        paramsNext.set("page", String(next));
                        setParams(paramsNext);
                    }}
                />
            </div>
        </div>
    );
}

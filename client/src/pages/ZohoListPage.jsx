import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import { useCampaignReview } from "../components/CampaignReview.jsx";
import Pagination from "../components/Pagination.jsx";
import Spinner from "../components/Spinner.jsx";
import CampaignList from "../components/CampaignList.jsx";
import { DeliveryBar, emailReach } from "../components/EmailMetrics.jsx";
import { STATUS_META, formatRelativeTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

const FILTERS = [
    { key: "", label: "All" },
    { key: "PENDING", label: "Pending" },
    { key: "REJECTED", label: "Rejected" },
    { key: "SCHEDULED", label: "Scheduled" },
    { key: "INPROGRESS", label: "Active" },
    { key: "SENT", label: "Sent" },
    { key: "PAUSED", label: "Paused" },
    { key: "STOPPED", label: "Stopped" },
    { key: "CANCELED", label: "Canceled" },
    { key: "FAILED", label: "Failed" },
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

    const review = useCampaignReview("email", load);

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
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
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
                        {stats?.messages?.estimatedCostInr != null ? ` · est. ${formatInr(stats.messages.estimatedCostInr)}` : ""}
                        {" · "}
                        <Link to="/billing?channel=email" className="font-medium text-brand-700 hover:underline">
                            Billing
                        </Link>
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link to="/email/new" className="btn-primary">
                        <Icon name="plus" className="h-4 w-4" />
                        Create email
                    </Link>
                    <button className="btn-secondary" type="button" onClick={refresh} disabled={refreshing || unconfigured}>
                        {refreshing ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                        {refreshing ? "Refreshing…" : "Refresh from Zoho"}
                    </button>
                </div>
            </div>

            {unconfigured ? <p className="card px-5 py-8 text-sm text-slate-600">Email is not configured on the server yet.</p> : null}

            <div className="flex flex-wrap gap-2">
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
                    <CampaignList
                        engagedLabel="Opened"
                        Bar={DeliveryBar}
                        rows={data.items.map((item) => {
                            const reach = emailReach(item);
                            return {
                                item,
                                reach,
                                to: `/email/${item.campaignId}`,
                                engaged: reach.opened,
                                detail: item.subject,
                                createdAt: item.zohoCreatedAt,
                                actions: review.actions(item, { compact: true }),
                            };
                        })}
                    />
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
            {review.dialog}
    </div>
    );
}

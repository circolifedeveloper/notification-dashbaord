import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { aisensyApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import { useCampaignReview } from "../components/CampaignReview.jsx";
import Pagination from "../components/Pagination.jsx";
import Spinner from "../components/Spinner.jsx";
import CampaignList from "../components/CampaignList.jsx";
import { DeliveryBar, messageReach } from "../components/WhatsAppMetrics.jsx";
import { STATUS_META, formatRelativeTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

const FILTERS = [
    { key: "", label: "All" },
    { key: "PENDING", label: "Pending" },
    { key: "REJECTED", label: "Rejected" },
    { key: "SCHEDULED", label: "Scheduled" },
    { key: "SENDING", label: "Sending" },
    { key: "LIVE", label: "Active" },
    { key: "SENT", label: "Sent" },
    { key: "PAUSED", label: "Paused" },
    { key: "STOPPED", label: "Stopped" },
    { key: "FAILED", label: "Failed" },
];

export default function AisensyListPage() {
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
                aisensyApi.list({ page, limit: 20, ...(status ? { status } : {}) }),
                aisensyApi.stats(),
            ]);
            if (listResult.status === "fulfilled") setData(listResult.value);
            else toast.error(errorMessage(listResult.reason, "Could not load WhatsApp campaigns"));
            if (statsResult.status === "fulfilled") setStats(statsResult.value);
        } catch (error) {
            toast.error(errorMessage(error, "Could not load WhatsApp campaigns"));
        } finally {
            setLoading(false);
        }
    }, [page, status]);

    useEffect(() => {
        load();
    }, [load]);

    const review = useCampaignReview("whatsapp", load);

    const refresh = async () => {
        setRefreshing(true);
        try {
            await aisensyApi.sync();
            toast.success("WhatsApp campaigns updated");
            await load();
        } catch (error) {
            toast.error(errorMessage(error, "Could not refresh WhatsApp campaigns"));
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

    return (
        <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div>
                    <Link to="/" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                        <Icon name="arrowLeft" className="h-4 w-4" />
                        Dashboard
                    </Link>
                    <h1 className="page-title">WhatsApp broadcasts</h1>
                    <p className="page-sub">
                        {data.total} campaign{data.total === 1 ? "" : "s"}
                        {status ? ` · ${STATUS_META[status]?.label || status}` : ""}
                        {stats?.syncedAt ? ` · updated ${formatRelativeTime(stats.syncedAt)}` : ""}
                        {stats?.messages?.estimatedCostInr != null ? ` · est. ${formatInr(stats.messages.estimatedCostInr)}` : ""}
                        {" · "}
                        <Link to="/billing?channel=whatsapp" className="font-medium text-brand-700 hover:underline">
                            Billing
                        </Link>
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link to="/whatsapp/templates" className="btn-secondary">
                        Templates
                    </Link>
                    <Link to="/whatsapp/new" className="btn-primary">
                        <Icon name="plus" className="h-4 w-4" />
                        Create WhatsApp
                    </Link>
                    <button className="btn-secondary" type="button" onClick={refresh} disabled={refreshing}>
                        {refreshing ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                        {refreshing ? "Refreshing…" : "Refresh from AiSensy"}
                    </button>
                </div>
            </div>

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
                        engagedLabel="Read"
                        Bar={DeliveryBar}
                        rows={data.items.map((item) => {
                            const reach = messageReach(item);
                            return {
                                item,
                                reach,
                                to: `/whatsapp/${item.campaignId}`,
                                engaged: reach.read,
                                detail: item.templateName,
                                failure: item.status === "FAILED" ? item.failures?.[0]?.reason : "",
                                createdAt: item.aisensyCreatedAt,
                                actions: review.actions(item, { compact: true }),
                            };
                        })}
                    />
                ) : (
                    <EmptyState
                        title="No campaigns in this view"
                        description={status ? "Try another status, or refresh to pull the latest from AiSensy." : "Refresh to pull broadcast campaigns from AiSensy."}
                        action={
                            <button className="btn-secondary" type="button" onClick={refresh} disabled={refreshing}>
                                Refresh from AiSensy
                            </button>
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

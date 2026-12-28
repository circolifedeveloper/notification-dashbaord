import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ruleApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useEnums } from "../context/EnumsContext.jsx";
import useDebounce from "../hooks/useDebounce.js";
import Pagination from "../components/Pagination.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import RoleBadge from "../components/RoleBadge.jsx";
import { TRIGGER_LABELS, formatDateTime, intervalLabel } from "../utils/format.js";

export default function RuleListPage() {
    const { isSuperAdmin } = useAuth();
    const enums = useEnums();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(params.get("search") || "");
    const debouncedSearch = useDebounce(search, 400);
    const [data, setData] = useState({ items: [], page: 1, totalPages: 1, total: 0 });
    const [loading, setLoading] = useState(true);

    const queryKey = params.toString();

    const updateParam = (key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== "page") next.delete("page");
        setParams(next);
    };

    useEffect(() => {
        if ((params.get("search") || "") !== debouncedSearch) updateParam("search", debouncedSearch.trim());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [debouncedSearch]);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const query = Object.fromEntries(new URLSearchParams(queryKey));
            setData(await ruleApi.list({ limit: 15, ...query }));
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setLoading(false);
        }
    }, [queryKey]);

    useEffect(() => {
        load();
    }, [load]);

    const hasFilters = Boolean(params.get("status") || params.get("triggerKind") || params.get("createdBy") || params.get("search"));

    return (
        <div className="min-w-0 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                    <h1 className="page-title">Automation rules</h1>
                    <p className="page-sub">
                        Schedule or condition-based policies. Approve the rule once; matching runs send without a second broadcast approval.
                    </p>
                </div>
                <Link to="/rules/new" className="btn-primary w-full sm:w-auto">
                    <Icon name="plus" className="h-4 w-4" />
                    Create rule
                </Link>
            </div>

            <div className="card min-w-0 p-4">
                <div className="mb-3 flex flex-wrap gap-2">
                    {["", ...enums.ruleStatuses].map((status) => (
                        <button
                            key={status || "all"}
                            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition ${
                                (params.get("status") || "") === status
                                    ? "bg-brand-600 text-white ring-brand-600"
                                    : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                            }`}
                            onClick={() => updateParam("status", status)}
                        >
                            {status ? status[0].toUpperCase() + status.slice(1) : "All"}
                        </button>
                    ))}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="relative sm:col-span-2">
                        <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                        <input
                            className="input pl-9"
                            placeholder="Search name, title or creator"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>
                    <select className="input" value={params.get("triggerKind") || ""} onChange={(e) => updateParam("triggerKind", e.target.value)}>
                        <option value="">Any trigger</option>
                        {enums.ruleTriggerKinds.map((kind) => (
                            <option key={kind} value={kind}>
                                {TRIGGER_LABELS[kind]}
                            </option>
                        ))}
                    </select>
                    <select className="input" value={params.get("createdBy") || ""} onChange={(e) => updateParam("createdBy", e.target.value)}>
                        <option value="">Anyone</option>
                        <option value="me">Created by me</option>
                    </select>
                </div>
                {hasFilters && (
                    <button
                        className="mt-3 cursor-pointer text-xs font-medium text-brand-600 hover:text-brand-700"
                        onClick={() => {
                            setSearch("");
                            setParams(new URLSearchParams());
                        }}
                    >
                        Clear filters
                    </button>
                )}
            </div>

            <div className="card min-w-0 overflow-hidden">
                {loading ? (
                    <div className="space-y-3 p-4">
                        {Array.from({ length: 5 }).map((_, index) => (
                            <div key={index} className="skeleton h-14" />
                        ))}
                    </div>
                ) : data.items.length ? (
                    <>
                        <div className="divide-y divide-slate-100">
                            {data.items.map((item) => {
                                const previewImage = (item.template?.content || []).find((entry) => entry.type === "image" && entry.url);
                                return (
                                <article key={item._id} className="table-row-anim flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0">
                                        <Link to={`/rules/${item._id}`} className="font-medium text-slate-900 hover:text-brand-700">
                                            {item.name}
                                        </Link>
                                        <p className="text-xs text-slate-500">
                                            {TRIGGER_LABELS[item.trigger?.kind]}
                                            {item.trigger?.kind === "schedule" ? ` · ${intervalLabel(item.trigger.intervalMinutes)}` : ""}
                                            {item.conditions?.all?.length ? ` · ${item.conditions.all.length} condition(s)` : " · no extra conditions"}
                                        </p>
                                        {item.template?.title && (
                                            <div className="mt-2 max-w-xl rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                                                {previewImage && (
                                                    <img
                                                        src={previewImage.url}
                                                        alt=""
                                                        className="mb-2 aspect-[2/1] w-full rounded-lg object-cover"
                                                    />
                                                )}
                                                <p className="text-sm font-semibold text-slate-900">{item.template.title}</p>
                                                {item.template.body && (
                                                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{item.template.body}</p>
                                                )}
                                                {(item.template.content || []).some((entry) => entry.type === "button") && (
                                                    <p className="mt-1.5 text-xs font-medium text-brand-600">
                                                        {(item.template.content || [])
                                                            .filter((entry) => entry.type === "button")
                                                            .map((entry) => entry.label)
                                                            .join("  ·  ")}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                            Created by {item.createdBy?.name}
                                            <RoleBadge role={item.createdBy?.role} />
                                            <span>· {formatDateTime(item.createdAt)}</span>
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <StatusBadge status={item.status} />
                                        {isSuperAdmin && item.status === "pending" && (
                                            <button
                                                className="btn-success px-3 py-1.5 text-xs"
                                                onClick={async () => {
                                                    try {
                                                        await ruleApi.approve(item._id);
                                                        toast.success("Rule approved");
                                                        load();
                                                    } catch (error) {
                                                        toast.error(errorMessage(error));
                                                    }
                                                }}
                                            >
                                                Approve
                                            </button>
                                        )}
                                        <Link to={`/rules/${item._id}`} className="text-xs font-medium text-brand-600">
                                            View
                                        </Link>
                                    </div>
                                </article>
                                );
                            })}
                        </div>
                        <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={(p) => updateParam("page", String(p))} />
                    </>
                ) : (
                    <EmptyState
                        title={hasFilters ? "No rules match these filters" : "No automation rules yet"}
                        description={hasFilters ? "Try changing or clearing the filters." : "Create a rule to enqueue evaluate jobs on a schedule."}
                        action={
                            <Link to="/rules/new" className="btn-primary">
                                Create rule
                            </Link>
                        }
                    />
                )}
            </div>
        </div>
    );
}

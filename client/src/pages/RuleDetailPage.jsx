import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ruleApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import RoleBadge from "../components/RoleBadge.jsx";
import PhonePreview from "../components/PhonePreview.jsx";
import Spinner from "../components/Spinner.jsx";
import Icon from "../components/Icon.jsx";
import {
    AUDIENCE_LABELS,
    CONDITION_OP_LABELS,
    ROLE_LABELS,
    TRIGGER_LABELS,
    formatDateTime,
    intervalLabel,
    screenLabel,
} from "../utils/format.js";

const HISTORY_LABELS = {
    created: "Created",
    updated: "Edited",
    resubmitted: "Edited and sent for approval",
    approved: "Approved",
    paused: "Paused",
    resumed: "Resumed",
};

function Info({ label, children }) {
    return (
        <div>
            <dt className="text-xs font-medium text-slate-500">{label}</dt>
            <dd className="mt-0.5 text-sm text-slate-900">{children || "-"}</dd>
        </div>
    );
}

export default function RuleDetailPage() {
    const { id } = useParams();
    const { user, isSuperAdmin } = useAuth();
    const [rule, setRule] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");

    const load = useCallback(async () => {
        try {
            setRule(await ruleApi.get(id));
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        load();
    }, [load]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Spinner className="h-8 w-8" />
            </div>
        );
    }
    if (!rule) {
        return (
            <div className="card p-10 text-center">
                <p className="font-medium text-slate-900">Rule not found</p>
                <Link to="/rules" className="mt-3 inline-block text-sm text-brand-600">
                    Back to automation rules
                </Link>
            </div>
        );
    }

    const isOwner = String(rule.createdBy?.id) === String(user?.id);
    const canEdit = isOwner || isSuperAdmin;
    const template = rule.template || {};

    const act = async (key, fn, ok) => {
        setBusy(key);
        try {
            const result = await fn();
            if (key === "run") {
                await load();
                if (result?.status === "created") toast.success("Ran now; notification is sending");
                else if (result?.status === "skipped") toast.error(result.skipReason || "Run skipped");
                else if (result?.status === "failed") toast.error(result.error || "Run failed");
                else toast.success("Run started; waiting for the worker");
            } else {
                toast.success(ok);
                await load();
            }
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setBusy("");
        }
    };

    return (
        <div className="min-w-0 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <Link to="/rules" className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
                        <Icon name="arrowLeft" className="h-4 w-4" />
                        Automation rules
                    </Link>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="page-title break-words">{rule.name}</h1>
                        <StatusBadge status={rule.status} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                        Created by {rule.createdBy?.name}
                        <RoleBadge role={rule.createdBy?.role} />
                        <span>on {formatDateTime(rule.createdAt)}</span>
                    </p>
                    {rule.description && <p className="mt-2 text-sm text-slate-600">{rule.description}</p>}
                </div>
                <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    {canEdit && (
                        <Link to={`/rules/${rule._id}/edit`} className="btn-secondary">
                            <Icon name="edit" className="h-4 w-4" />
                            Edit
                        </Link>
                    )}
                    {isSuperAdmin && rule.status === "pending" && (
                        <button className="btn-success" disabled={busy} onClick={() => act("approve", () => ruleApi.approve(rule._id), "Rule approved")}>
                            <Icon name="check" className="h-4 w-4" />
                            Approve
                        </button>
                    )}
                    {isSuperAdmin && rule.status === "approved" && (
                        <>
                            <button className="btn-secondary" disabled={busy} onClick={() => act("run", () => ruleApi.runOnce(rule._id), "Evaluate job queued")}>
                                <Icon name="send" className="h-4 w-4" />
                                Run once
                            </button>
                            <button className="btn-danger" disabled={busy} onClick={() => act("pause", () => ruleApi.pause(rule._id), "Rule paused")}>
                                Pause
                            </button>
                        </>
                    )}
                    {isSuperAdmin && rule.status === "paused" && (
                        <button className="btn-success" disabled={busy} onClick={() => act("resume", () => ruleApi.resume(rule._id), "Rule resumed")}>
                            Resume
                        </button>
                    )}
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                    <section className="card p-5">
                        <h2 className="mb-4 text-sm font-semibold text-slate-900">Schedule and conditions</h2>
                        <dl className="grid gap-4 sm:grid-cols-2">
                            <Info label="Trigger">{TRIGGER_LABELS[rule.trigger?.kind]}</Info>
                            <Info label="Interval">{rule.trigger?.kind === "schedule" ? intervalLabel(rule.trigger.intervalMinutes) : "Only when Run once is used"}</Info>
                            <Info label="Timezone">{rule.trigger?.timezone}</Info>
                            <Info label="Cron">{rule.trigger?.cron}</Info>
                            <Info label="Next enqueue">{formatDateTime(rule.nextRunAt)}</Info>
                            <Info label="Last enqueued">{formatDateTime(rule.lastEnqueuedAt)}</Info>
                            <Info label="Cooldown">{`${rule.throttle?.cooldownMinutes ?? 0} min`}</Info>
                            <Info label="Max per day">{String(rule.throttle?.maxBroadcastsPerDay ?? 1)}</Info>
                        </dl>
                        <div className="mt-4">
                            <p className="text-xs font-medium text-slate-500">Conditions</p>
                            {rule.conditions?.all?.length ? (
                                <ul className="mt-2 space-y-1 text-sm text-slate-700">
                                    {rule.conditions.all.map((clause, index) => (
                                        <li key={index}>
                                            {clause.field} {CONDITION_OP_LABELS[clause.op] || clause.op}{" "}
                                            {clause.op === "exists" ? "" : Array.isArray(clause.value) ? clause.value.join(", ") : String(clause.value ?? "")}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="mt-1 text-sm text-slate-900">None — audience only</p>
                            )}
                        </div>
                    </section>

                    <section className="card p-5">
                        <h2 className="mb-4 text-sm font-semibold text-slate-900">Audience</h2>
                        <dl className="grid gap-4 sm:grid-cols-2">
                            <Info label="Mode">{AUDIENCE_LABELS[rule.audience?.mode]}</Info>
                            <Info label="Roles">
                                {rule.audience?.roles?.length ? rule.audience.roles.map((r) => ROLE_LABELS[r] || r).join(", ") : "All roles"}
                            </Info>
                        </dl>
                        <div className="mt-4">
                            <p className="text-xs font-medium text-slate-500">Customers</p>
                            {rule.audience?.customerIds?.length ? (
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {(rule.audienceCustomers || []).map((c) => (
                                        <span key={c._id} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
                                            {c.customerName} <span className="text-brand-500">· {c.customerId}</span>
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="mt-1 text-sm text-slate-900">All customers</p>
                            )}
                        </div>
                    </section>

                    <section className="card p-5">
                        <h2 className="mb-4 text-sm font-semibold text-slate-900">Message template</h2>
                        <p className="text-sm font-medium text-slate-900">{template.title}</p>
                        <p className="mt-2 text-sm whitespace-pre-line text-slate-700">{template.body}</p>
                        <dl className="mt-5 grid gap-4 sm:grid-cols-3">
                            <Info label="Type">{template.category}</Info>
                            <Info label="Sub type">{template.subCategory}</Info>
                            <Info label="Tap opens screen">{screenLabel(template.screen)}</Info>
                        </dl>
                    </section>

                    <section className="card p-5">
                        <h2 className="mb-4 text-sm font-semibold text-slate-900">Recent runs</h2>
                        {rule.runs?.length ? (
                            <ul className="space-y-3">
                                {rule.runs.map((run) => (
                                    <li key={run._id} className="flex flex-wrap items-start justify-between gap-2 text-sm">
                                        <div>
                                            <StatusBadge status={run.status} />
                                            <p className="mt-1 text-xs text-slate-500">
                                                {run.reason} · {formatDateTime(run.enqueuedAt)}
                                                {run.publishedAt ? ` · published ${formatDateTime(run.publishedAt)}` : " · waiting for RabbitMQ"}
                                            </p>
                                            {run.error && <p className="text-xs text-rose-600">{run.error}</p>}
                                            {run.skipReason && <p className="text-xs text-slate-500">{run.skipReason}</p>}
                                        </div>
                                        {run.broadcastId && (
                                            <Link className="text-xs font-medium text-brand-600" to={`/broadcasts/${run.broadcastId}`}>
                                                Open broadcast
                                            </Link>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-sm text-slate-500">No evaluate jobs yet.</p>
                        )}
                    </section>

                    <section className="card p-5">
                        <h2 className="mb-4 text-sm font-semibold text-slate-900">Broadcasts from this rule</h2>
                        {rule.broadcasts?.length ? (
                            <ul className="space-y-2">
                                {rule.broadcasts.map((item) => (
                                    <li key={item._id} className="flex items-center justify-between gap-2 text-sm">
                                        <Link className="font-medium text-slate-900 hover:text-brand-700" to={`/broadcasts/${item._id}`}>
                                            {item.title}
                                        </Link>
                                        <StatusBadge status={item.status} />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-sm text-slate-500">None yet. After the rule is approved, matching runs create and send broadcasts.</p>
                        )}
                    </section>

                    <section className="card p-5">
                        <h2 className="mb-4 text-sm font-semibold text-slate-900">History</h2>
                        <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                            {[...(rule.history || [])].reverse().map((entry, index) => (
                                <li key={index} className="relative">
                                    <span className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full bg-amber-500 ring-4 ring-white" />
                                    <p className="text-sm font-medium text-slate-900">
                                        {HISTORY_LABELS[entry.action] || entry.action}
                                        <span className="font-normal text-slate-500"> by {entry.by?.name || "System"}</span>
                                    </p>
                                    <p className="text-xs text-slate-500">{formatDateTime(entry.at)}</p>
                                    {entry.note && <p className="mt-1 text-sm text-slate-600">{entry.note}</p>}
                                </li>
                            ))}
                        </ol>
                    </section>
                </div>

                <div className="lg:sticky lg:top-24 lg:self-start">
                    <PhonePreview title={template.title} body={template.body} category={template.category} content={template.content} />
                </div>
            </div>
        </div>
    );
}

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { aisensyApi, broadcastApi, zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import Spinner from "../components/Spinner.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Pagination from "../components/Pagination.jsx";
import { EmailApproveDialog, EmailRejectDialog, WhatsAppApproveDialog, WhatsAppRejectDialog } from "../components/CampaignReview.jsx";
import { ApproveDialog, RejectDialog } from "../components/ReviewDialogs.jsx";
import { AUDIENCE_LABELS, audienceSummary, formatDateTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

export default function ApprovalsPage() {
    const [data, setData] = useState({ items: [], page: 1, totalPages: 1, total: 0 });
    const [whatsapp, setWhatsapp] = useState([]);
    const [email, setEmail] = useState([]);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [approving, setApproving] = useState(null);
    const [rejecting, setRejecting] = useState(null);
    const [approvingWhatsApp, setApprovingWhatsApp] = useState(null);
    const [rejectingWhatsApp, setRejectingWhatsApp] = useState(null);
    const [approvingEmail, setApprovingEmail] = useState(null);
    const [rejectingEmail, setRejectingEmail] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [broadcasts, pendingWhatsApp, pendingEmail] = await Promise.all([
                broadcastApi.list({ status: "pending", page, limit: 10 }),
                aisensyApi.pendingCampaigns(),
                zohoApi.pendingCampaigns(),
            ]);
            setData(broadcasts);
            setWhatsapp(pendingWhatsApp.items || []);
            setEmail(pendingEmail.items || []);
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setLoading(false);
        }
    }, [page]);

    useEffect(() => {
        load();
    }, [load]);

    const empty = data.items.length === 0 && whatsapp.length === 0 && email.length === 0;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="page-title">Approvals</h1>
                <p className="page-sub">Broadcasts, WhatsApp campaigns, and email campaigns waiting for a Super Admin decision. Rejections need a reason.</p>
            </div>

            {loading ? (
                <div className="flex h-48 items-center justify-center">
                    <Spinner className="h-7 w-7" />
                </div>
            ) : empty ? (
                <div className="card">
                    <EmptyState title="All caught up" description="There are no broadcasts, WhatsApp campaigns, or email campaigns waiting for approval." />
                </div>
            ) : (
                <div className="space-y-6">
                    {email.length > 0 && (
                        <div className="space-y-4">
                            <h2 className="text-sm font-semibold text-slate-900">Email campaigns</h2>
                            {email.map((item) => (
                                <div key={item.campaignId} className="card p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="min-w-0 flex-1 basis-60 break-words">
                                            <Link to={`/email/${item.campaignId}`} className="text-base font-semibold break-words text-slate-900 hover:text-brand-700">
                                                {item.name}
                                            </Link>
                                            <p className="mt-1 text-sm text-slate-600">{item.subject}</p>
                                            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                                                <span>
                                                    {Number(item.audienceSize || 0).toLocaleString("en-IN")} contact
                                                    {item.audienceSize === 1 ? "" : "s"}
                                                    {item.listName ? ` · ${item.listName}` : ""}
                                                </span>
                                                <span>
                                                    By {item.createdBy?.name || "Unknown"} · {formatDateTime(item.zohoCreatedAt)}
                                                </span>
                                                {item.scheduledAt ? <span>Sends {formatDateTime(item.scheduledAt)}</span> : null}
                                                {item.estimatedCostInr != null ? <span>Est. {formatInr(item.estimatedCostInr)}</span> : null}
                                            </div>
                                        </div>
                                        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                                            <Link to={`/email/${item.campaignId}`} className="btn-secondary">
                                                Details
                                            </Link>
                                            <button className="btn-danger" onClick={() => setRejectingEmail(item)}>
                                                Reject
                                            </button>
                                            <button className="btn-success" onClick={() => setApprovingEmail(item)}>
                                                Approve
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {whatsapp.length > 0 && (
                        <div className="space-y-4">
                            <h2 className="text-sm font-semibold text-slate-900">WhatsApp campaigns</h2>
                            {whatsapp.map((item) => (
                                <div key={item.campaignId} className="card p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="min-w-0 flex-1 basis-60 break-words">
                                            <Link to={`/whatsapp/${item.campaignId}`} className="text-base font-semibold break-words text-slate-900 hover:text-brand-700">
                                                {item.name}
                                            </Link>
                                            <p className="mt-1 text-sm text-slate-600">Template {item.templateName}</p>
                                            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                                                <span>
                                                    {Number(item.audienceSize || 0).toLocaleString("en-IN")} CSV recipient
                                                    {item.audienceSize === 1 ? "" : "s"}
                                                </span>
                                                <span>
                                                    By {item.createdBy?.name || "Unknown"} · {formatDateTime(item.aisensyCreatedAt)}
                                                </span>
                                                {item.scheduledAt ? <span>Sends {formatDateTime(item.scheduledAt)}</span> : null}
                                                {item.estimatedCostInr != null ? <span>Est. {formatInr(item.estimatedCostInr)}</span> : null}
                                            </div>
                                        </div>
                                        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                                            <Link to={`/whatsapp/${item.campaignId}`} className="btn-secondary">
                                                Details
                                            </Link>
                                            <button className="btn-danger" onClick={() => setRejectingWhatsApp(item)}>
                                                Reject
                                            </button>
                                            <button className="btn-success" onClick={() => setApprovingWhatsApp(item)}>
                                                Approve
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {data.items.length > 0 && (
                        <div className="space-y-4">
                            <h2 className="text-sm font-semibold text-slate-900">In-app broadcasts</h2>
                            {data.items.map((item) => (
                                <div key={item._id} className="card p-5">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="min-w-0 flex-1 basis-60 break-words">
                                            <Link to={`/broadcasts/${item._id}`} className="text-base font-semibold break-words text-slate-900 hover:text-brand-700">
                                                {item.title}
                                            </Link>
                                            <p className="mt-1 line-clamp-2 text-sm text-slate-600">{item.body}</p>
                                            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                                                <span>
                                                    {item.category} · {item.subCategory}
                                                </span>
                                                <span>
                                                    {AUDIENCE_LABELS[item.audience?.mode]}: {audienceSummary(item.audience)}
                                                </span>
                                                <span>
                                                    By {item.createdBy?.name} · {formatDateTime(item.createdAt)}
                                                </span>
                                                {item.scheduledAt && <span>Scheduled {formatDateTime(item.scheduledAt)}</span>}
                                            </div>
                                        </div>
                                        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                                            <Link to={`/broadcasts/${item._id}`} className="btn-secondary">
                                                Details
                                            </Link>
                                            <button className="btn-danger" onClick={() => setRejecting(item)}>
                                                Reject
                                            </button>
                                            <button className="btn-success" onClick={() => setApproving(item)}>
                                                Approve
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <div className="card">
                                <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {approving && <ApproveDialog broadcast={approving} onClose={() => setApproving(null)} onDone={load} />}
            {rejecting && <RejectDialog broadcast={rejecting} onClose={() => setRejecting(null)} onDone={load} />}
            {approvingWhatsApp && <WhatsAppApproveDialog campaign={approvingWhatsApp} onClose={() => setApprovingWhatsApp(null)} onDone={load} />}
            {rejectingWhatsApp && <WhatsAppRejectDialog campaign={rejectingWhatsApp} onClose={() => setRejectingWhatsApp(null)} onDone={load} />}
            {approvingEmail && <EmailApproveDialog campaign={approvingEmail} onClose={() => setApprovingEmail(null)} onDone={load} />}
            {rejectingEmail && <EmailRejectDialog campaign={rejectingEmail} onClose={() => setRejectingEmail(null)} onDone={load} />}
        </div>
    );
}

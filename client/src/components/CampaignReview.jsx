import { useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { aisensyApi, zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "./Icon.jsx";
import Modal from "./Modal.jsx";
import { formatDateTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

export function WhatsAppApproveDialog({ campaign, onClose, onDone, onError }) {
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        setSaving(true);
        try {
            const updated = await aisensyApi.approveCampaign(campaign.campaignId);
            if (updated?.status === "FAILED") toast.error(updated.failures?.[0]?.reason || "Approved, but sending failed");
            else toast.success(updated?.status === "SCHEDULED" ? "WhatsApp campaign approved and scheduled" : "WhatsApp campaign approved and send started");
            onDone?.(updated);
            onClose();
        } catch (error) {
            toast.error(errorMessage(error));
            onError?.();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(campaign)}
            title="Approve WhatsApp campaign"
            onClose={onClose}
            footer={
                <>
                    <button className="btn-secondary" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button className="btn-success" onClick={submit} disabled={saving}>
                        {saving ? "Approving..." : campaign?.scheduledAt && new Date(campaign.scheduledAt).getTime() > Date.now() ? "Approve and schedule" : "Approve and send"}
                    </button>
                </>
            }
        >
            <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-900">{campaign?.name}</span> will send template{" "}
                <span className="font-medium text-slate-900">{campaign?.templateName}</span> to {campaign?.audienceSize || 0} CSV recipient
                {(campaign?.audienceSize || 0) === 1 ? "" : "s"}
                {campaign?.scheduledAt && new Date(campaign.scheduledAt).getTime() > Date.now()
                    ? ` at ${formatDateTime(campaign.scheduledAt)}`
                    : " as soon as it is approved"}
                .
            </p>
            {campaign?.template?.headerType === "IMAGE" && /^https:\/\//i.test(campaign.template.headerMediaUrl || "") ? (
                <img src={campaign.template.headerMediaUrl} alt="Campaign header" className="mt-3 max-h-56 w-full rounded-lg bg-slate-100 object-contain" />
            ) : null}
            {campaign?.estimatedCostInr != null ? (
                <p className="mt-3 text-sm text-slate-600">
                    Estimated cost {formatInr(campaign.estimatedCostInr)}
                    {campaign.rateInr != null ? ` at ${formatInr(campaign.rateInr)} per delivered message` : ""}, before 18% GST.
                </p>
            ) : null}
        </Modal>
    );
}

export function WhatsAppRejectDialog({ campaign, onClose, onDone, onError }) {
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        if (reason.trim().length < 3) {
            toast.error("Please write a reason (at least 3 characters)");
            return;
        }
        setSaving(true);
        try {
            const updated = await aisensyApi.rejectCampaign(campaign.campaignId, reason.trim());
            toast.success("WhatsApp campaign rejected");
            onDone?.(updated);
            onClose();
        } catch (error) {
            toast.error(errorMessage(error));
            onError?.();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(campaign)}
            title="Reject WhatsApp campaign"
            onClose={onClose}
            footer={
                <>
                    <button className="btn-secondary" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button className="btn-danger" onClick={submit} disabled={saving}>
                        {saving ? "Rejecting..." : "Reject"}
                    </button>
                </>
            }
        >
            <p className="mb-3 text-sm text-slate-600">
                Tell the creator why <span className="font-medium text-slate-900">{campaign?.name}</span> is being rejected.
            </p>
            <label className="label" htmlFor="whatsapp-reject-reason">
                Reason
            </label>
            <textarea
                id="whatsapp-reject-reason"
                className="input min-h-28"
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                autoFocus
            />
        </Modal>
    );
}

export function EmailApproveDialog({ campaign, onClose, onDone, onError }) {
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        setSaving(true);
        try {
            const updated = await zohoApi.approveCampaign(campaign.campaignId);
            toast.success(updated?.status === "SCHEDULED" ? "Email campaign approved and scheduled" : "Email campaign approved and send started");
            onDone?.(updated);
            onClose();
        } catch (error) {
            toast.error(errorMessage(error));
            onError?.();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(campaign)}
            title="Approve email campaign"
            onClose={onClose}
            footer={
                <>
                    <button className="btn-secondary" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button className="btn-success" onClick={submit} disabled={saving}>
                        {saving ? "Approving..." : campaign?.scheduledAt && new Date(campaign.scheduledAt).getTime() > Date.now() ? "Approve and schedule" : "Approve and send"}
                    </button>
                </>
            }
        >
            <p className="text-sm text-slate-600">
                <span className="font-medium text-slate-900">{campaign?.name}</span> will send “{campaign?.subject}” to{" "}
                {Number(campaign?.audienceSize || 0).toLocaleString("en-IN")} contact
                {(campaign?.audienceSize || 0) === 1 ? "" : "s"} on {campaign?.listName || "the selected list"}
                {campaign?.scheduledAt && new Date(campaign.scheduledAt).getTime() > Date.now()
                    ? ` at ${formatDateTime(campaign.scheduledAt)}`
                    : " as soon as it is approved"}
                .
            </p>
            {campaign?.estimatedCostInr != null ? (
                <p className="mt-3 text-sm text-slate-600">
                    Estimated cost {formatInr(campaign.estimatedCostInr)}
                    {campaign.rateInr != null ? ` at ${formatInr(campaign.rateInr)} per email` : ""}, before 18% GST.
                </p>
            ) : null}
        </Modal>
    );
}

export function EmailRejectDialog({ campaign, onClose, onDone, onError }) {
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        if (reason.trim().length < 3) {
            toast.error("Please write a reason (at least 3 characters)");
            return;
        }
        setSaving(true);
        try {
            const updated = await zohoApi.rejectCampaign(campaign.campaignId, reason.trim());
            toast.success("Email campaign rejected");
            onDone?.(updated);
            onClose();
        } catch (error) {
            toast.error(errorMessage(error));
            onError?.();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(campaign)}
            title="Reject email campaign"
            onClose={onClose}
            footer={
                <>
                    <button className="btn-secondary" onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button className="btn-danger" onClick={submit} disabled={saving}>
                        {saving ? "Rejecting..." : "Reject"}
                    </button>
                </>
            }
        >
            <p className="mb-3 text-sm text-slate-600">
                Tell the creator why <span className="font-medium text-slate-900">{campaign?.name}</span> is being rejected.
            </p>
            <label className="label" htmlFor="email-reject-reason">
                Reason
            </label>
            <textarea
                id="email-reject-reason"
                className="input min-h-28"
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                autoFocus
            />
        </Modal>
    );
}

const DIALOGS = {
    whatsapp: { approve: WhatsAppApproveDialog, reject: WhatsAppRejectDialog },
    email: { approve: EmailApproveDialog, reject: EmailRejectDialog },
};

/**
 * Super Admin approve/reject controls for pending dashboard campaigns.
 * `dialog` is portaled to the body so page transforms do not clip the modal.
 */
export function useCampaignReview(channel, onChange) {
    const { isSuperAdmin } = useAuth();
    const [review, setReview] = useState(null);
    const canReview = (campaign) => Boolean(isSuperAdmin && campaign?.status === "PENDING" && campaign.source === "dashboard");

    const actions = (campaign, { compact = false } = {}) => {
        if (!canReview(campaign)) return null;
        const size = compact ? " px-3 py-1.5 text-xs" : "";
        const approve = (
            <button key="approve" type="button" className={`btn-success${size}`} onClick={() => setReview({ mode: "approve", campaign })}>
                {compact ? null : <Icon name="check" className="h-4 w-4" />}
                Approve
            </button>
        );
        const reject = (
            <button key="reject" type="button" className={`btn-danger${size}`} onClick={() => setReview({ mode: "reject", campaign })}>
                {compact ? null : <Icon name="x" className="h-4 w-4" />}
                Reject
            </button>
        );
        return compact ? <div className="mt-2 flex flex-wrap gap-2">{[approve, reject]}</div> : [reject, approve];
    };

    const Dialog = review ? DIALOGS[channel][review.mode] : null;
    const close = () => setReview(null);
    const dialog = Dialog ? createPortal(
        <Dialog
            campaign={review.campaign}
            onClose={close}
            onDone={onChange}
            onError={() => {
                // A failed send or a concurrent decision changes the status, so reload it.
                close();
                onChange(null);
            }}
        />,
        document.body
    ) : null;
    return { canReview, actions, dialog };
}

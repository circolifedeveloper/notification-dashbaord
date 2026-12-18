export function messageReach(campaign) {
    const sent = Number(campaign?.sent) || 0;
    const delivered = Number(campaign?.delivered) || 0;
    const read = Number(campaign?.read) || 0;
    const failed = Number(campaign?.failed) || 0;
    const scale = Math.max(sent, delivered, read, failed, 0);
    return { sent, delivered, read, failed, scale };
}

const DOT_CAP = 24;

/** One mark per message when the total is small. Larger totals keep the same delivered-to-failed ratio. */
export function outcomeDots(delivered, read, failed) {
    const safeDelivered = Math.max(0, Math.round(Number(delivered) || 0));
    const safeRead = Math.min(safeDelivered, Math.max(0, Math.round(Number(read) || 0)));
    const safeFailed = Math.max(0, Math.round(Number(failed) || 0));
    const total = safeDelivered + safeFailed;
    if (!total) return { delivered: [], failed: [], exact: true };

    const exact = total <= DOT_CAP;
    let shownDelivered = safeDelivered;
    let shownFailed = safeFailed;
    if (!exact) {
        shownDelivered = Math.round((safeDelivered / total) * DOT_CAP);
        shownFailed = DOT_CAP - shownDelivered;
        if (safeDelivered > 0 && shownDelivered === 0) {
            shownDelivered = 1;
            shownFailed = DOT_CAP - 1;
        }
        if (safeFailed > 0 && shownFailed === 0) {
            shownFailed = 1;
            shownDelivered = DOT_CAP - 1;
        }
    }

    const readDots = safeDelivered ? Math.round((safeRead / safeDelivered) * shownDelivered) : 0;
    return {
        exact,
        delivered: Array.from({ length: shownDelivered }, (_, index) => (index < readDots ? "read" : "delivered")),
        failed: Array.from({ length: shownFailed }, () => "failed"),
    };
}

export function DeliveryBar({ delivered = 0, failed = 0, className = "" }) {
    const safeDelivered = Number(delivered) || 0;
    const safeFailed = Number(failed) || 0;
    const total = safeDelivered + safeFailed;

    if (!total) return <div className={`h-2 rounded-full bg-slate-100 ${className}`} aria-hidden="true" />;

    return (
        <div
            className={`grid h-2 overflow-hidden rounded-full bg-slate-100 ${className}`}
            style={{ gridTemplateColumns: `${safeDelivered}fr ${safeFailed}fr` }}
            aria-hidden="true"
        >
            {safeDelivered > 0 ? <span className="h-full bg-emerald-600" /> : <span />}
            {safeFailed > 0 ? <span className="h-full bg-rose-500" /> : <span />}
        </div>
    );
}

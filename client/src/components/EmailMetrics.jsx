export function emailReach(campaign) {
    const sent = Number(campaign?.sent) || 0;
    const delivered = Number(campaign?.delivered) || 0;
    const opened = Number(campaign?.opened) || 0;
    const clicked = Number(campaign?.clicked) || 0;
    const failed = Number(campaign?.failed) || 0;
    const scale = Math.max(sent, delivered, opened, clicked, failed, 0);
    return { sent, delivered, opened, clicked, failed, scale };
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

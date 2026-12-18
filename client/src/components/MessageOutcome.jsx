import CountUp from "./CountUp.jsx";
import { outcomeDots } from "./WhatsAppMetrics.jsx";

const TONE = {
    delivered: "bg-emerald-600",
    read: "bg-brand-500",
    failed: "bg-rose-500",
};

function Marks({ dots, start = 0 }) {
    if (!dots.length) return <p className="mt-2 text-xs text-slate-400">None</p>;
    return (
        <div className="mt-2 flex flex-wrap content-start gap-1.5" aria-hidden="true">
            {dots.map((kind, index) => (
                <span
                    key={`${kind}-${index}`}
                    className={`wa-token h-7 w-7 rounded-md ${TONE[kind]}`}
                    style={{ "--wa-delay": `${(start + index) * 90}ms` }}
                />
            ))}
        </div>
    );
}

export default function MessageOutcome({ sent = 0, delivered = 0, read = 0, failed = 0 }) {
    const dots = outcomeDots(delivered, read, failed);
    const outcomes = (Number(delivered) || 0) + (Number(failed) || 0);

    return (
        <div className="mt-4 flex min-h-44 flex-1 flex-col justify-center rounded-2xl bg-slate-50 px-4 py-4">
            <div className="flex items-baseline justify-between gap-3">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Each message</p>
                <p className="text-xs text-slate-500">
                    Sent <CountUp value={sent} />
                </p>
            </div>
            {outcomes ? (
                <>
                    <div className="mt-3 grid flex-1 gap-4 sm:grid-cols-2">
                        <div>
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="text-sm font-medium text-slate-700">Delivered</p>
                                <p className="text-lg font-semibold text-emerald-700">
                                    <CountUp value={delivered} />
                                </p>
                            </div>
                            <p className="text-[11px] text-slate-500">{read ? <><CountUp value={read} /> read</> : "None read"}</p>
                            <Marks dots={dots.delivered} />
                        </div>
                        <div>
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="text-sm font-medium text-slate-700">Failed</p>
                                <p className="text-lg font-semibold text-rose-600">
                                    <CountUp value={failed} />
                                </p>
                            </div>
                            <p className="text-[11px] text-slate-500">Did not arrive</p>
                            <Marks dots={dots.failed} start={dots.delivered.length} />
                        </div>
                    </div>
                    <p className="mt-3 text-[11px] text-slate-400">
                        {dots.exact
                            ? "Each mark is one message. Green arrived, purple was read, red failed."
                            : "Marks keep the real delivered-to-failed ratio. Counts above are the exact totals."}
                    </p>
                </>
            ) : (
                <p className="mt-4 text-sm text-slate-500">No delivered or failed messages for this campaign yet.</p>
            )}
        </div>
    );
}

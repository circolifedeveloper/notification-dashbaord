import { Link } from "react-router-dom";
import Icon from "./Icon.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { formatDateTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

// Cards on smaller screens, aligned columns from xl up.
const COLUMNS = "xl:grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_4.5rem_4.5rem_6rem_6.5rem]";
const count = (value) => Number(value || 0).toLocaleString("en-IN");

function Metric({ label, className = "text-slate-700", children }) {
    return (
        <div className="min-w-0">
            <dt className="text-[11px] text-slate-500 xl:sr-only">{label}</dt>
            <dd className={`text-sm tabular-nums ${className}`}>{children}</dd>
        </div>
    );
}

/** rows: [{ item, to, reach, engaged, detail, failure, createdAt, actions }] */
export default function CampaignList({ rows, engagedLabel, Bar }) {
    return (
        <div>
            <div
                aria-hidden="true"
                className={`hidden gap-3 bg-slate-50/80 px-4 py-3 text-[11px] font-semibold tracking-wide text-slate-500 uppercase xl:grid ${COLUMNS}`}
            >
                <span>Campaign</span>
                <span>Sent</span>
                <span>Delivered</span>
                <span>{engagedLabel}</span>
                <span>Failed</span>
                <span>Est. cost</span>
                <span />
            </div>
            <ul className="divide-y divide-slate-100">
                {rows.map(({ item, to, reach, engaged, detail, failure, createdAt, actions }) => (
                    <li key={item.campaignId} className={`table-row-anim grid grid-cols-1 gap-3 p-4 xl:items-center xl:py-3 ${COLUMNS}`}>
                        <div className="min-w-0">
                            <Link to={to} className="text-sm font-medium break-words text-slate-900 hover:text-brand-700">
                                {item.name}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                <StatusBadge status={item.status} />
                                <span className="text-slate-500">{formatDateTime(createdAt)}</span>
                                {item.scheduledAt && (item.status === "SCHEDULED" || item.status === "PENDING") ? (
                                    <span className="text-amber-700">Sends {formatDateTime(item.scheduledAt)}</span>
                                ) : null}
                            </div>
                            {detail ? <p className="mt-1 truncate text-xs text-slate-500" title={detail}>{detail}</p> : null}
                            {failure ? <p className="mt-1 line-clamp-2 text-xs break-words text-rose-600">{failure}</p> : null}
                            {actions}
                        </div>
                        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5 xl:contents">
                            <Metric label="Sent">{count(reach.sent)}</Metric>
                            <Metric label="Delivered">
                                {count(reach.delivered)}
                                <Bar className="mt-1.5 w-full max-w-24" delivered={reach.delivered} failed={reach.failed} />
                            </Metric>
                            <Metric label={engagedLabel}>{count(engaged)}</Metric>
                            <Metric label="Failed" className={`font-medium ${reach.failed ? "text-rose-600" : "text-slate-400"}`}>
                                {count(reach.failed)}
                            </Metric>
                            <Metric label="Est. cost">{formatInr(item.estimatedCostInr)}</Metric>
                        </dl>
                        <Link to={to} className="inline-flex items-center gap-1 justify-self-start text-xs font-medium text-brand-700 xl:justify-self-end">
                            {item.status === "PENDING" ? "Details" : "Analytics"}
                            <Icon name="chevronRight" className="h-3.5 w-3.5" />
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}

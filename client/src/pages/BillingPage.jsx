import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { aisensyApi, reportApi, zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import BillingCalculation from "../components/BillingCalculation.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";
import { formatRelativeTime } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

const VIEWS = [
    { key: "day", label: "Daily" },
    { key: "week", label: "7 days" },
    { key: "month", label: "Monthly" },
];

const CHANNELS = [
    { key: "all", label: "All" },
    { key: "whatsapp", label: "WhatsApp" },
    { key: "email", label: "Email" },
];

const COLORS = { whatsapp: "#16A34A", email: "#0284C7" };
const PAGE_SIZE = 10;

const money = (value) =>
    (Number(value) || 0).toLocaleString("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const count = (value) => Number(value || 0).toLocaleString("en-IN");

const keyDate = (key) => new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`);
const fmt = (key, options) => keyDate(key).toLocaleDateString("en-IN", { timeZone: "UTC", ...options });
const shortDay = (key) => fmt(key, { day: "numeric", month: "short" });
const longDay = (key) => fmt(key, { day: "numeric", month: "short", year: "numeric" });
const monthLabel = (key) => fmt(key, { month: "long", year: "numeric" });
const shiftDay = (key, days) => new Date(keyDate(key).getTime() + days * 86400000).toISOString().slice(0, 10);
function shiftMonth(key, delta) {
    const date = keyDate(key);
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1)).toISOString().slice(0, 10);
}

function costFor(bucket, channel) {
    if (!bucket) return 0;
    return channel === "all" ? bucket.totalInr : bucket[channel].costInr;
}

function usageText(bucket, channel) {
    const parts = [];
    if (channel !== "email") parts.push(`${count(bucket.whatsapp.count)} WhatsApp`);
    if (channel !== "whatsapp") parts.push(`${count(bucket.email.count)} email`);
    return parts.join(" · ");
}

function pill(active) {
    return `shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
        active ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-brand-50"
    }`;
}

function UsageCell({ usage, unit }) {
    return (
        <td className="hidden px-4 py-3 whitespace-nowrap sm:table-cell">
            <span className={usage.count ? "text-slate-700" : "text-slate-400"}>{money(usage.costInr)}</span>
            <span className="ml-2 text-xs text-slate-400">
                {count(usage.count)} {unit}
            </span>
        </td>
    );
}

export default function BillingPage() {
    const [params, setParams] = useSearchParams();
    const view = VIEWS.some((item) => item.key === params.get("view")) ? params.get("view") : "day";
    const channel = CHANNELS.some((item) => item.key === params.get("channel")) ? params.get("channel") : "all";
    const date = params.get("date") || "";
    const selected = params.get("period") || "";

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [reload, setReload] = useState(0);
    const [showEmpty, setShowEmpty] = useState(false);
    const [limit, setLimit] = useState(PAGE_SIZE);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setFailed(false);
        reportApi
            .billing({ view, ...(date ? { date } : {}) })
            .then((result) => {
                if (!cancelled) setData(result);
            })
            .catch((error) => {
                if (cancelled) return;
                setFailed(true);
                toast.error(errorMessage(error, "Could not load billing analytics"));
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [view, date, reload]);

    useEffect(() => {
        setLimit(PAGE_SIZE);
    }, [view, date, channel, selected]);

    const update = (changes) => {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setParams(next, { replace: true });
    };

    const refresh = async () => {
        setRefreshing(true);
        const jobs = [];
        if (data?.sources.whatsapp.configured) jobs.push(["WhatsApp", aisensyApi.sync()]);
        if (data?.sources.email.configured) jobs.push(["Email", zohoApi.sync()]);
        const results = await Promise.allSettled(jobs.map(([, job]) => job));
        results.forEach((result, index) => {
            if (result.status === "rejected") toast.error(errorMessage(result.reason, `Could not refresh ${jobs[index][0]}`));
        });
        if (results.length && results.every((result) => result.status === "fulfilled")) toast.success("Billing usage updated");
        setReload((value) => value + 1);
        setRefreshing(false);
    };

    const ready = data && data.view === view;
    const selectedPeriod = ready ? data.periods.find((period) => period.key === selected) || null : null;
    const periodKey = selectedPeriod?.key || "";

    const campaigns = useMemo(() => {
        if (!ready) return [];
        return data.campaigns
            .filter((item) => channel === "all" || item.channel === channel)
            .map((item) => (periodKey ? (item.periods[periodKey] ? { ...item, ...item.periods[periodKey] } : null) : item))
            .filter(Boolean)
            .sort((a, b) => b.costInr - a.costInr);
    }, [ready, data, channel, periodKey]);

    if (!data) {
        return (
            <div className="space-y-4">
                <h1 className="page-title">Billing</h1>
                {failed ? (
                    <div className="card">
                        <EmptyState
                            title="Could not load billing analytics"
                            action={
                                <button type="button" className="btn-secondary" onClick={() => (date ? update({ date: "" }) : setReload((v) => v + 1))}>
                                    Try again
                                </button>
                            }
                        />
                    </div>
                ) : (
                    <div className="flex h-48 items-center justify-center">
                        <Spinner className="h-7 w-7" />
                    </div>
                )}
            </div>
        );
    }

    const { summary, today, sources, rates } = data;
    const cards = [
        { label: "Today", bucket: summary.today, target: { view: "day", date: "", period: today } },
        { label: "Last 7 days", bucket: summary.last7Days, target: { view: "week", date: "", period: "" } },
        { label: "This month", bucket: summary.thisMonth, target: { view: "day", date: "", period: "" } },
        { label: "All time", bucket: summary.allTime, target: { view: "month", date: "", period: "" } },
    ];

    const periodLabel = (period) =>
        view === "month" ? monthLabel(period.key) : fmt(period.key, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const rangeLabel =
        view === "day" ? monthLabel(data.from) : view === "week" ? `${shortDay(data.from)} – ${longDay(data.to)}` : `${fmt(data.from, { month: "short", year: "numeric" })} – ${fmt(data.to, { month: "short", year: "numeric" })}`;
    const atLatest = view === "day" ? data.from.slice(0, 7) >= today.slice(0, 7) : data.to >= today;
    const move = (direction) => {
        const next = view === "day" ? shiftMonth(data.from, direction) : shiftDay(data.to, direction * 7);
        update({ date: next >= today || (view === "day" && next.slice(0, 7) === today.slice(0, 7)) ? "" : next, period: "" });
    };

    const chartRows = ready
        ? data.periods.map((period) => ({
              key: period.key,
              label: view === "month" ? fmt(period.key, { month: "short", year: "2-digit" }) : shortDay(period.key),
              whatsapp: period.whatsapp.costInr,
              email: period.email.costInr,
          }))
        : [];
    const used = (period) =>
        (channel !== "email" && period.whatsapp.count > 0) || (channel !== "whatsapp" && period.email.count > 0);
    const tableRows = ready ? [...data.periods].reverse().filter((period) => showEmpty || used(period)) : [];
    const focus = selectedPeriod || data.total;
    const canRefresh = sources.whatsapp.configured || sources.email.configured;

    return (
        <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="page-title">Billing</h1>
                    <p className="page-sub">Estimated WhatsApp and email spend from actual usage, before 18% GST. Dates are IST.{" "}
                        <button
                            type="button"
                            className="cursor-pointer font-medium text-brand-700 hover:underline"
                            onClick={() => document.getElementById("billing-calculation")?.scrollIntoView({ behavior: "smooth" })}
                        >
                            How is this calculated?
                        </button>
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                        WhatsApp updated {sources.whatsapp.syncedAt ? formatRelativeTime(sources.whatsapp.syncedAt) : "never"} · Email updated{" "}
                        {sources.email.syncedAt ? formatRelativeTime(sources.email.syncedAt) : "never"}
                    </p>
                </div>
                <button className="btn-secondary shrink-0" type="button" onClick={refresh} disabled={refreshing || !canRefresh}>
                    {refreshing ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
                    {refreshing ? "Refreshing…" : "Refresh usage"}
                </button>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Channel">
                {CHANNELS.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        aria-pressed={channel === item.key}
                        className={pill(channel === item.key)}
                        onClick={() => update({ channel: item.key === "all" ? "" : item.key })}
                    >
                        {item.label}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {cards.map((card) => (
                    <button
                        key={card.label}
                        type="button"
                        className="card min-w-0 cursor-pointer p-4 text-left transition hover:bg-brand-50/40"
                        onClick={() => update(card.target)}
                    >
                        <p className="text-xs font-medium text-slate-500">{card.label}</p>
                        <p className="mt-1 text-lg font-semibold break-words text-slate-900 sm:text-2xl">{money(costFor(card.bucket, channel))}</p>
                        <p className="mt-1 text-[11px] text-slate-500">{usageText(card.bucket, channel)}</p>
                    </button>
                ))}
            </div>

            <section className="card min-w-0 overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex gap-2" role="group" aria-label="Billing period">
                        {VIEWS.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                aria-pressed={view === item.key}
                                className={pill(view === item.key)}
                                onClick={() => update({ view: item.key, date: "", period: "" })}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                    {ready ? (
                        <div className="flex items-center gap-2">
                            {view !== "month" ? (
                                <button type="button" className="btn-secondary px-2.5 py-2" onClick={() => move(-1)} disabled={loading} aria-label="Previous period">
                                    <Icon name="arrowLeft" className="h-4 w-4" />
                                </button>
                            ) : null}
                            <h2 className="min-w-0 flex-1 text-center sm:min-w-40 text-sm font-semibold text-slate-900">{rangeLabel}</h2>
                            {view !== "month" ? (
                                <button
                                    type="button"
                                    className="btn-secondary px-2.5 py-2"
                                    onClick={() => move(1)}
                                    disabled={loading || atLatest}
                                    aria-label="Next period"
                                >
                                    <Icon name="chevronRight" className="h-4 w-4" />
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                </div>

                {!ready ? (
                    failed ? (
                        <EmptyState
                            title="Could not load this period"
                            action={
                                <button type="button" className="btn-secondary" onClick={() => setReload((v) => v + 1)}>
                                    Try again
                                </button>
                            }
                        />
                    ) : (
                        <div className="flex h-72 items-center justify-center">
                            <Spinner className="h-7 w-7" />
                        </div>
                    )
                ) : (
                    <div className={loading ? "opacity-60 transition" : "transition"}>
                        <div className="p-4 sm:p-5">
                            <div className="flex flex-wrap items-end justify-between gap-3">
                                <div>
                                    <p className="text-xs text-slate-500">Total for {rangeLabel}</p>
                                    <p className="text-2xl font-semibold text-slate-900">{money(costFor(data.total, channel))}</p>
                                </div>
                                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                                    {channel !== "email" ? (
                                        <span>
                                            WhatsApp <span className="font-semibold text-slate-800">{money(data.total.whatsapp.costInr)}</span> ·{" "}
                                            {count(data.total.whatsapp.count)} delivered
                                        </span>
                                    ) : null}
                                    {channel !== "whatsapp" ? (
                                        <span>
                                            Email <span className="font-semibold text-slate-800">{money(data.total.email.costInr)}</span> ·{" "}
                                            {count(data.total.email.count)} sent
                                        </span>
                                    ) : null}
                                </div>
                            </div>
                            {data.periods.some(used) ? (
                                <div className="mt-4 h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={chartRows} margin={{ left: 0, right: 8, top: 4 }}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#E6E6E6" vertical={false} />
                                            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="equidistantPreserveStart" minTickGap={28} />
                                            <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(value) => `₹${count(value)}`} />
                                            <Tooltip formatter={(value, name) => [money(value), name]} cursor={{ fill: "rgba(161,73,150,0.08)" }} />
                                            <Legend />
                                            {channel !== "email" ? (
                                                <Bar dataKey="whatsapp" name="WhatsApp" stackId="cost" fill={COLORS.whatsapp} maxBarSize={40} />
                                            ) : null}
                                            {channel !== "whatsapp" ? (
                                                <Bar dataKey="email" name="Email" stackId="cost" fill={COLORS.email} maxBarSize={40} />
                                            ) : null}
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <EmptyState title="No billed usage in this period" description="Try another period or channel, or refresh usage." />
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
                            <h3 className="text-sm font-semibold text-slate-900">{view === "month" ? "Cost by month" : "Cost by day"}</h3>
                            <label className="flex items-center gap-2 text-xs text-slate-600">
                                <input
                                    type="checkbox"
                                    className="h-4 w-4 accent-brand-600"
                                    checked={showEmpty}
                                    onChange={(event) => setShowEmpty(event.target.checked)}
                                />
                                Show {view === "month" ? "months" : "days"} with no usage
                            </label>
                        </div>
                        {tableRows.length ? (
                            <div className="max-h-[28rem] overflow-auto">
                                <table className="min-w-full text-sm">
                                    <thead className="bg-slate-50/80 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                        <tr>
                                            <th className="px-4 py-3">{view === "month" ? "Month" : "Day"}</th>
                                            {channel !== "email" ? <th className="hidden px-4 py-3 sm:table-cell">WhatsApp</th> : null}
                                            {channel !== "whatsapp" ? <th className="hidden px-4 py-3 sm:table-cell">Email</th> : null}
                                            <th className="px-4 py-3 text-right">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {tableRows.map((period) => (
                                            <tr key={period.key} className={period.key === periodKey ? "bg-brand-50" : "table-row-anim"}>
                                                <td className="px-4 py-3">
                                                    <button
                                                        type="button"
                                                        aria-pressed={period.key === periodKey}
                                                        className="cursor-pointer text-left font-medium text-brand-700 hover:underline"
                                                        onClick={() => update({ period: period.key === periodKey ? "" : period.key })}
                                                    >
                                                        {periodLabel(period)}
                                                    </button>
                                                    <p className="text-[11px] text-slate-500 sm:hidden">{usageText(period, channel)}</p>
                                                </td>
                                                {channel !== "email" ? <UsageCell usage={period.whatsapp} unit="delivered" /> : null}
                                                {channel !== "whatsapp" ? <UsageCell usage={period.email} unit="sent" /> : null}
                                                <td className="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900">
                                                    {money(costFor(period, channel))}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="px-4 pb-5 text-sm text-slate-500">Nothing to show.</p>
                        )}
                    </div>
                )}
            </section>

            {ready ? (
                <BillingCalculation
                    campaigns={campaigns}
                    channel={channel}
                    rates={rates}
                    total={costFor(focus, channel)}
                    label={selectedPeriod ? periodLabel(selectedPeriod) : rangeLabel}
                    money={money}
                />
            ) : null}

            {ready ? (
                <section className="card min-w-0 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-4">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-900">
                                Campaigns · {selectedPeriod ? periodLabel(selectedPeriod) : rangeLabel}
                            </h2>
                            <p className="text-xs text-slate-500">
                                {money(costFor(focus, channel))} across {count(campaigns.length)} campaign{campaigns.length === 1 ? "" : "s"}
                                {selectedPeriod ? "" : `. Select a ${view === "month" ? "month" : "day"} above to narrow this down.`}
                            </p>
                        </div>
                        {selectedPeriod ? (
                            <button type="button" className="btn-secondary" onClick={() => update({ period: "" })}>
                                Show full range
                            </button>
                        ) : null}
                    </div>
                    {campaigns.length ? (
                        <ul className="divide-y divide-slate-100 border-t border-slate-100">
                            {campaigns.slice(0, limit).map((item) => (
                                <li key={`${item.channel}:${item.campaignId}`}>
                                    <Link
                                        to={`/${item.channel}/${item.campaignId}`}
                                        className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-brand-50/40"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                                            <p className="truncate text-xs text-slate-500">
                                                <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${item.channel === "whatsapp" ? "bg-[#16A34A]" : "bg-[#0284C7]"}`} />
                                                {item.channel === "whatsapp" ? `WhatsApp${item.category ? ` · ${item.category.toLowerCase()}` : ""}` : "Email"}
                                                {item.detail ? ` · ${item.detail}` : ""}
                                            </p>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="text-sm font-semibold text-slate-900">{money(item.costInr)}</p>
                                            <p className="text-[11px] text-slate-500">
                                                {count(item.count)} × {formatInr(item.rateInr)}
                                            </p>
                                        </div>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="px-4 pb-5 text-sm text-slate-500">No campaigns with billed usage.</p>
                    )}
                    {campaigns.length > limit ? (
                        <div className="border-t border-slate-100 p-3 text-center">
                            <button type="button" className="btn-secondary" onClick={() => setLimit((value) => value + PAGE_SIZE * 2)}>
                                Show more
                            </button>
                        </div>
                    ) : null}
                </section>
            ) : null}
        </div>
    );
}

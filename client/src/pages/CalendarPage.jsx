import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { calendarApi, reportApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";
import { formatDateTime } from "../utils/format.js";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
const FILTERS = [
    { id: "all", label: "All" },
    { id: "scheduled", label: "Scheduled" },
    { id: "sent", label: "Sent" },
    { id: "whatsapp", label: "WhatsApp" },
    { id: "email", label: "Email" },
];

function istToday() {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function shiftDay(key, days) {
    const date = new Date(`${key}T12:00:00+05:30`);
    return new Date(date.getTime() + days * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function shiftMonth(month, delta) {
    const [year, mon] = month.split("-").map(Number);
    const next = new Date(Date.UTC(year, mon - 1 + delta, 1));
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthCells(month) {
    const [year, mon] = month.split("-").map(Number);
    const first = new Date(`${month}-01T12:00:00+05:30`);
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "short" }).format(first);
    const lead = WEEKDAY_INDEX[weekday] ?? 0;
    const days = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    const cells = Array.from({ length: lead }, () => null);
    for (let day = 1; day <= days; day += 1) cells.push(`${month}-${String(day).padStart(2, "0")}`);
    while (cells.length % 7) cells.push(null);
    return cells;
}

function formatDay(key) {
    return new Date(`${key}T12:00:00+05:30`).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "long",
        day: "numeric",
        month: "long",
    });
}

function formatTime(value) {
    return new Date(value).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
}

function matchesFilter(event, filter) {
    if (filter === "all") return true;
    if (filter === "whatsapp") return event.source === "whatsapp";
    if (filter === "email") return event.source === "email";
    if (filter === "scheduled") return event.state === "scheduled";
    if (filter === "sent") return event.state === "executed" && event.status !== "failed";
    return true;
}

function eventKind(event) {
    if (event.source === "whatsapp") return { label: "WhatsApp", dot: "bg-[#25D366]", bar: "bg-[#25D366]", chip: "bg-[#e7f8ee] text-[#067647]" };
    if (event.source === "email") return { label: "Email", dot: "bg-sky-600", bar: "bg-sky-600", chip: "bg-sky-50 text-sky-800" };
    if (event.source === "rule") return { label: "Automation rule", dot: "bg-brand-500", bar: "bg-brand-500", chip: "bg-brand-50 text-brand-800" };
    if (event.status === "failed") return { label: "Failed", dot: "bg-rose-500", bar: "bg-rose-500", chip: "bg-rose-50 text-rose-700" };
    if (event.state === "scheduled") return { label: "Scheduled", dot: "bg-amber-500", bar: "bg-amber-500", chip: "bg-amber-50 text-amber-800" };
    return { label: "Sent", dot: "bg-emerald-600", bar: "bg-emerald-600", chip: "bg-emerald-50 text-emerald-800" };
}

function Stat({ label, value, dot }) {
    return (
        <div className="min-w-0 rounded-2xl bg-white/80 px-3 py-2.5 ring-1 ring-slate-100">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                {label}
            </p>
            <p className="mt-0.5 text-xl font-semibold text-slate-900">{Number(value || 0).toLocaleString("en-IN")}</p>
        </div>
    );
}

export default function CalendarPage() {
    const today = istToday();
    const [month, setMonth] = useState(today.slice(0, 7));
    const [selected, setSelected] = useState(today);
    const [filter, setFilter] = useState("all");
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [report, setReport] = useState(null);
    const [reportWeek, setReportWeek] = useState("");
    const [reportLoading, setReportLoading] = useState(true);
    const [sending, setSending] = useState(false);

    const loadMonth = useCallback(async () => {
        setLoading(true);
        try {
            const result = await calendarApi.month(month);
            setEvents(result.events || []);
        } catch (error) {
            toast.error(errorMessage(error, "Could not load the calendar"));
        } finally {
            setLoading(false);
        }
    }, [month]);

    const loadReport = useCallback(async (week) => {
        setReportLoading(true);
        try {
            const result = await reportApi.weekly(week);
            setReport(result);
            setReportWeek(result.weekStart);
        } catch (error) {
            toast.error(errorMessage(error, "Could not load the weekly report"));
        } finally {
            setReportLoading(false);
        }
    }, []);

    useEffect(() => {
        loadMonth();
    }, [loadMonth]);

    useEffect(() => {
        loadReport("");
    }, [loadReport]);

    useEffect(() => {
        setSelected((current) => {
            if (current.startsWith(month)) return current;
            return today.startsWith(month) ? today : `${month}-01`;
        });
    }, [month, today]);

    const visible = useMemo(() => events.filter((event) => matchesFilter(event, filter)), [events, filter]);
    const byDay = useMemo(() => {
        const groups = {};
        for (const event of visible) {
            if (!groups[event.day]) groups[event.day] = [];
            groups[event.day].push(event);
        }
        return groups;
    }, [visible]);

    const totals = useMemo(
        () => ({
            scheduled: events.filter((event) => event.state === "scheduled").length,
            sent: events.filter((event) => event.state === "executed" && event.source === "broadcast" && event.status !== "failed").length,
            failed: events.filter((event) => event.status === "failed" && event.source === "broadcast").length,
            whatsapp: events.filter((event) => event.source === "whatsapp").length,
            email: events.filter((event) => event.source === "email").length,
        }),
        [events]
    );

    const cells = monthCells(month);
    const selectedEvents = byDay[selected] || [];
    const monthLabel = new Date(`${month}-01T12:00:00+05:30`).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "long",
        year: "numeric",
    });

    const goToday = () => {
        setMonth(today.slice(0, 7));
        setSelected(today);
    };

    const sendReport = async () => {
        setSending(true);
        try {
            const result = await reportApi.sendWeekly(reportWeek);
            toast.success(result.message || "Weekly report emailed");
        } catch (error) {
            toast.error(errorMessage(error, "Could not email the weekly report"));
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="page-title">Calendar</h1>
                    <p className="page-sub">Pick a day to see what is scheduled and what already went out. Times are IST.</p>
                </div>
                <button type="button" className="btn-secondary w-full sm:w-auto" onClick={goToday}>
                    Today
                </button>
            </div>

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <section className="card overflow-hidden">
                    <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2">
                            <button type="button" className="btn-secondary px-2.5 py-2" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
                                <Icon name="arrowLeft" className="h-4 w-4" />
                            </button>
                            <h2 className="min-w-0 flex-1 text-center sm:min-w-40 text-base font-semibold text-slate-900">{monthLabel}</h2>
                            <button type="button" className="btn-secondary px-2.5 py-2" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">
                                <Icon name="chevronRight" className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                            {FILTERS.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setFilter(item.id)}
                                    className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                                        filter === item.id
                                            ? "bg-white text-slate-900 shadow-sm dark:bg-[#f6edf5] dark:text-[#441f3f]"
                                            : "text-slate-500 hover:text-slate-800"
                                    }`}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-b border-slate-100 px-4 py-3 sm:grid-cols-5">
                        <Stat label="Scheduled" value={totals.scheduled} dot="bg-amber-500" />
                        <Stat label="Sent" value={totals.sent} dot="bg-emerald-600" />
                        <Stat label="Failed" value={totals.failed} dot="bg-rose-500" />
                        <Stat label="WhatsApp" value={totals.whatsapp} dot="bg-[#25D366]" />
                        <Stat label="Email" value={totals.email} dot="bg-sky-600" />
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-7 gap-2 p-4">
                            {Array.from({ length: 35 }).map((_, index) => (
                                <div key={index} className="skeleton h-16 sm:h-24" />
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-7">
                            {WEEKDAYS.map((day) => (
                                <div key={day} className="px-1 py-2 text-center text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                                    <span className="sm:hidden">{day.slice(0, 1)}</span>
                                    <span className="hidden sm:inline">{day}</span>
                                </div>
                            ))}
                            {cells.map((day, index) => {
                                const items = day ? byDay[day] || [] : [];
                                const weekend = index % 7 >= 5;
                                const active = day === selected;
                                return (
                                    <button
                                        key={day || `empty-${index}`}
                                        type="button"
                                        disabled={!day}
                                        onClick={() => day && setSelected(day)}
                                        className={`flex min-h-16 min-w-0 flex-col items-center justify-start border-t border-slate-100 px-0.5 py-1.5 text-left sm:items-start sm:min-h-28 sm:p-2 ${index % 7 ? "border-l" : ""} ${
                                            active ? "bg-brand-50 ring-2 ring-brand-400 ring-inset" : weekend ? "bg-slate-50/80" : "bg-white"
                                        } ${day ? "cursor-pointer hover:bg-brand-50/60" : ""}`}
                                    >
                                        {day ? (
                                            <>
                                                <span
                                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                                                        day === today ? "bg-brand-600 text-white" : active ? "text-brand-800" : "text-slate-700"
                                                    }`}
                                                >
                                                    {Number(day.slice(-2))}
                                                </span>
                                                <span className="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">
                                                    {items.slice(0, 4).map((event) => (
                                                        <span key={`${event.source}-${event.id}`} className={`h-1.5 w-1.5 rounded-full ${eventKind(event).dot}`} />
                                                    ))}
                                                </span>
                                                <span className="mt-1 hidden w-full space-y-1 sm:block">
                                                    {items.slice(0, 2).map((event) => {
                                                        const kind = eventKind(event);
                                                        return (
                                                            <span key={`${event.source}-${event.id}`} className={`flex items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium ${kind.chip}`}>
                                                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${kind.dot}`} />
                                                                <span className="truncate">{event.title}</span>
                                                            </span>
                                                        );
                                                    })}
                                                    {items.length > 2 ? <span className="block px-1 text-[11px] font-medium text-slate-400">+{items.length - 2} more</span> : null}
                                                </span>
                                            </>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </section>

                <aside className="card p-4 xl:sticky xl:top-20">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Selected day</p>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900">{formatDay(selected)}</h2>
                    <p className="mt-1 text-xs text-slate-500">
                        {selectedEvents.length ? `${selectedEvents.length} item${selectedEvents.length === 1 ? "" : "s"}` : "Nothing on this day"}
                    </p>
                    {selectedEvents.length ? (
                        <ul className="mt-4 space-y-2">
                            {selectedEvents.map((event) => {
                                const kind = eventKind(event);
                                return (
                                    <li key={`${event.source}-${event.id}`}>
                                        <Link to={event.href} className="flex gap-3 rounded-2xl bg-slate-50 p-3 transition hover:bg-brand-50">
                                            <span className={`w-1 shrink-0 rounded-full ${kind.bar}`} />
                                            <span className="min-w-0 flex-1">
                                                <span className="flex items-center justify-between gap-2">
                                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${kind.chip}`}>{kind.label}</span>
                                                    <span className="text-[11px] text-slate-400">{formatTime(event.at)}</span>
                                                </span>
                                                <span className="mt-1 block font-medium break-words text-slate-900">{event.title}</span>
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <div className="mt-6 rounded-2xl bg-slate-50 px-4 py-8 text-center">
                            <p className="text-sm font-medium text-slate-700">A clear day</p>
                            <p className="mt-1 text-xs text-slate-500">Scheduled broadcasts, sent ones, WhatsApp campaigns, and email campaigns show up here when you pick their date.</p>
                        </div>
                    )}
                </aside>
            </div>

            <section className="card overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-50 via-white to-mint-10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:from-[#2c1a2a] dark:via-[#1c141c] dark:to-[#1a2420]">
                    <div>
                        <h2 className="text-sm font-semibold text-slate-900">Weekly report</h2>
                        <p className="text-xs text-slate-500">{report?.label || "This week"} · goes out every Monday at 9:00 IST</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn-secondary" disabled={!reportWeek || reportLoading} onClick={() => loadReport(shiftDay(reportWeek, -7))}>
                            Previous
                        </button>
                        <button type="button" className="btn-secondary" disabled={!reportWeek || reportLoading} onClick={() => loadReport(shiftDay(reportWeek, 7))}>
                            Next
                        </button>
                        <button type="button" className="btn-primary" disabled={sending || !report} onClick={sendReport}>
                            {sending ? <Spinner className="h-4 w-4" /> : <Icon name="send" className="h-4 w-4" />}
                            {sending ? "Sending…" : "Email this report"}
                        </button>
                    </div>
                </div>
                {reportLoading || !report ? (
                    <div className="grid gap-4 p-5 lg:grid-cols-2">
                        <div className="skeleton h-40" />
                        <div className="skeleton h-40" />
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-px bg-slate-100 xl:grid-cols-3">
                        <ReportPanel
                            title="App broadcasts"
                            tone="text-brand-800"
                            stats={[
                                ["Created", report.broadcasts.created],
                                ["Sent", report.broadcasts.sent],
                                ["Failed", report.broadcasts.failed],
                                ["Scheduled", report.broadcasts.scheduled],
                            ]}
                            note={`Delivered ${Number(report.broadcasts.delivered || 0).toLocaleString("en-IN")} of ${Number(report.broadcasts.targeted || 0).toLocaleString("en-IN")} targeted`}
                            items={[
                                ...(report.broadcasts.scheduledItems || []).map((item) => ({ ...item, href: `/broadcasts/${item.id}`, hint: "Scheduled" })),
                                ...(report.broadcasts.sentItems || []).map((item) => ({
                                    ...item,
                                    href: `/broadcasts/${item.id}`,
                                    hint: `${Number(item.delivered || 0).toLocaleString("en-IN")} delivered · ${Number(item.failed || 0).toLocaleString("en-IN")} failed`,
                                })),
                            ].slice(0, 5)}
                        />
                        <ReportPanel
                            title="WhatsApp"
                            tone="text-[#067647]"
                            stats={[
                                ["Campaigns", report.whatsapp.campaigns],
                                ["Sent", report.whatsapp.sent],
                                ["Delivered", report.whatsapp.delivered],
                                ["Failed", report.whatsapp.failed],
                            ]}
                            note={`Read ${Number(report.whatsapp.read || 0).toLocaleString("en-IN")}`}
                            items={(report.whatsapp.items || []).slice(0, 5).map((item) => ({
                                ...item,
                                href: `/whatsapp/${item.id}`,
                                hint: `${Number(item.delivered || 0).toLocaleString("en-IN")} delivered · ${Number(item.failed || 0).toLocaleString("en-IN")} failed`,
                            }))}
                        />
                        <ReportPanel
                            title="Email"
                            tone="text-sky-800"
                            stats={[
                                ["Campaigns", report.email?.campaigns],
                                ["Sent", report.email?.sent],
                                ["Delivered", report.email?.delivered],
                                ["Failed", report.email?.failed],
                            ]}
                            note={`Opened ${Number(report.email?.opened || 0).toLocaleString("en-IN")}`}
                            items={(report.email?.items || []).slice(0, 5).map((item) => ({
                                ...item,
                                href: `/email/${item.id}`,
                                hint: `${Number(item.delivered || 0).toLocaleString("en-IN")} delivered · ${Number(item.failed || 0).toLocaleString("en-IN")} failed`,
                            }))}
                        />
                    </div>
                )}
            </section>
        </div>
    );
}

function ReportPanel({ title, tone, stats, note, items }) {
    return (
        <div className="min-w-0 bg-white p-5">
            <h3 className={`text-sm font-semibold ${tone}`}>{title}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
                {stats.map(([label, value]) => (
                    <div key={label}>
                        <p className="text-[11px] text-slate-500">{label}</p>
                        <p className="text-lg font-semibold text-slate-900">{Number(value || 0).toLocaleString("en-IN")}</p>
                    </div>
                ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">{note}</p>
            {items.length ? (
                <ul className="mt-3 space-y-1.5">
                    {items.map((item) => (
                        <li key={`${item.hint}-${item.id}`}>
                            <Link to={item.href} className="flex flex-col gap-0.5 rounded-xl px-2 py-1.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3 xl:flex-col xl:items-stretch xl:gap-0.5 hover:bg-slate-50">
                                <span className="truncate font-medium text-slate-800">{item.title}</span>
                                <span className="shrink-0 text-[11px] text-slate-400">{item.hint || formatDateTime(item.at)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-4 text-sm text-slate-400">Nothing in this week.</p>
            )}
        </div>
    );
}

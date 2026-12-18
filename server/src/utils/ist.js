const TZ = "Asia/Kolkata";
const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function istDayKey(value = new Date()) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(date);
}

export function istWeekday(value = new Date()) {
    const date = value instanceof Date ? value : new Date(value);
    return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(date);
}

export function istHour(value = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: TZ,
        hour: "2-digit",
        hourCycle: "h23",
    }).formatToParts(value instanceof Date ? value : new Date(value));
    return Number(parts.find((part) => part.type === "hour")?.value || 0);
}

export function istDate(year, month, day, hour = 0, minute = 0) {
    const pad = (value) => String(value).padStart(2, "0");
    return new Date(`${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+05:30`);
}

export function addDays(date, days) {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function startOfIstWeek(value = new Date()) {
    const key = istDayKey(value);
    const [year, month, day] = key.split("-").map(Number);
    const mondayOffset = (WEEKDAY_INDEX[istWeekday(istDate(year, month, day, 12))] + 6) % 7;
    return addDays(istDate(year, month, day), -mondayOffset);
}

export function parseMonth(month) {
    if (!month) {
        const key = istDayKey(new Date());
        return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
    }
    const match = /^(\d{4})-(\d{2})$/.exec(String(month));
    if (!match) return null;
    const year = Number(match[1]);
    const mon = Number(match[2]);
    if (year < 2020 || year > 2100 || mon < 1 || mon > 12) return null;
    return { year, month: mon };
}

export function monthRange(year, month) {
    const from = istDate(year, month, 1);
    const to = month === 12 ? istDate(year + 1, 1, 1) : istDate(year, month + 1, 1);
    return { from, to };
}

export function weekFromQuery(week) {
    if (!week) return startOfIstWeek(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(week))) return null;
    const date = new Date(`${week}T12:00:00+05:30`);
    if (Number.isNaN(date.getTime())) return null;
    return startOfIstWeek(date);
}

export function formatIstRange(from, toExclusive) {
    const end = addDays(toExclusive, -1);
    const fmt = (date) =>
        date.toLocaleDateString("en-IN", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
    return `${fmt(from)} – ${fmt(end)}`;
}

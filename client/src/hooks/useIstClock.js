import { useEffect, useState } from "react";

const TIME = {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
};

const DATE = {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "2-digit",
    month: "short",
};

export function greetingForHour(hour) {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

export default function useIstClock() {
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const hour = Number(
        new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(now)
    );

    return {
        now,
        hour,
        greeting: greetingForHour(hour),
        time: new Intl.DateTimeFormat("en-IN", TIME).format(now),
        date: new Intl.DateTimeFormat("en-IN", DATE).format(now),
    };
}

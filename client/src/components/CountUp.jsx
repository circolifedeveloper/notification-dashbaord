import { useEffect, useState } from "react";

export default function CountUp({ value = 0, className = "" }) {
    const target = Number(value) || 0;
    const [shown, setShown] = useState(0);

    useEffect(() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce || target === 0) {
            setShown(target);
            return undefined;
        }
        const start = performance.now();
        const duration = 720;
        let frame;
        const tick = (now) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - (1 - progress) ** 3;
            setShown(Math.round(target * eased));
            if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [target]);

    return <span className={className}>{shown.toLocaleString("en-IN")}</span>;
}

import { useRef } from "react";
import { Link } from "react-router-dom";

export default function TiltCard({ to, className = "", children }) {
    const ref = useRef(null);

    const onMove = (event) => {
        const node = ref.current;
        if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const box = node.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        node.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 10}deg) translateZ(10px)`;
    };

    const onLeave = () => {
        if (ref.current) ref.current.style.transform = "";
    };

    const cls = `card tilt-card ${className}`;
    if (to) {
        return (
            <Link ref={ref} to={to} className={cls} onMouseMove={onMove} onMouseLeave={onLeave}>
                {children}
            </Link>
        );
    }
    return (
        <div ref={ref} className={cls} onMouseMove={onMove} onMouseLeave={onLeave}>
            {children}
        </div>
    );
}

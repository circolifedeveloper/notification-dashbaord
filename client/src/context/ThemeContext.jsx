import { createContext, useContext, useEffect, useState } from "react";
import { Toaster } from "react-hot-toast";
import Icon from "../components/Icon.jsx";

const STORAGE_KEY = "circo-cast-theme";
const ThemeContext = createContext(null);

function storedTheme() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === "light" || saved === "dark") return saved;
    } catch {
        /* private mode */
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(storedTheme);

    useEffect(() => {
        document.documentElement.classList.toggle("dark", theme === "dark");
        document.documentElement.style.colorScheme = theme;
        try {
            localStorage.setItem(STORAGE_KEY, theme);
        } catch {
            /* ignore */
        }
    }, [theme]);

    const toggle = () => setTheme((current) => (current === "dark" ? "light" : "dark"));

    return <ThemeContext.Provider value={{ theme, toggle }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
    const value = useContext(ThemeContext);
    if (!value) throw new Error("useTheme must be used within ThemeProvider");
    return value;
}

export function ThemeToggle({ className = "" }) {
    const { theme, toggle } = useTheme();
    const dark = theme === "dark";
    return (
        <button
            type="button"
            className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-700 hover:bg-brand-50 ${className}`}
            onClick={toggle}
            aria-label={dark ? "Switch to light" : "Switch to dark"}
        >
            <Icon name={dark ? "sun" : "moon"} className="h-4 w-4" />
        </button>
    );
}

export function ThemedToaster() {
    const { theme } = useTheme();
    const dark = theme === "dark";
    return (
        <Toaster
            position="top-right"
            toastOptions={{
                duration: 3500,
                style: {
                    background: dark ? "#1c141c" : "#ffffff",
                    color: dark ? "#fbf7f9" : "#242424",
                    border: dark ? "1px solid #3d2c3c" : "1px solid #e2c7de",
                    borderRadius: "14px",
                    maxWidth: "min(24rem, calc(100vw - 2rem))",
                },
            }}
        />
    );
}

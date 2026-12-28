import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { authApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import SceneBackdrop from "../components/SceneBackdrop.jsx";
import { ThemeToggle } from "../context/ThemeContext.jsx";

const RESEND_SECONDS = 60;

function OtpInput({ value, onChange, disabled }) {
    const refs = useRef([]);
    const digits = value.padEnd(6, " ").split("").slice(0, 6);

    const setDigit = (index, digit) => {
        const next = digits.slice();
        next[index] = digit || " ";
        onChange(next.join("").replace(/\s+$/, ""));
    };

    const handleChange = (index, event) => {
        const raw = event.target.value.replace(/\D/g, "");
        if (!raw) return setDigit(index, "");
        if (raw.length > 1) {
            onChange(raw.slice(0, 6));
            refs.current[Math.min(raw.length, 5)]?.focus();
            return;
        }
        setDigit(index, raw);
        if (index < 5) refs.current[index + 1]?.focus();
    };

    const handleKeyDown = (index, event) => {
        if (event.key === "Backspace" && !digits[index].trim() && index > 0) {
            refs.current[index - 1]?.focus();
        }
    };

    const handlePaste = (event) => {
        const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
        if (pasted) {
            event.preventDefault();
            onChange(pasted);
            refs.current[Math.min(pasted.length, 5)]?.focus();
        }
    };

    return (
        <div className="flex justify-between gap-2" onPaste={handlePaste}>
            {digits.map((digit, index) => (
                <input
                    key={index}
                    ref={(el) => (refs.current[index] = el)}
                    className="h-12 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white/90 text-center text-lg font-semibold text-brand-800 shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100 focus:outline-none"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    value={digit.trim()}
                    disabled={disabled}
                    onChange={(event) => handleChange(index, event)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                    autoFocus={index === 0}
                    aria-label={`Digit ${index + 1}`}
                />
            ))}
        </div>
    );
}

export default function LoginPage() {
    const { user, loading, login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [step, setStep] = useState("email");
    const [email, setEmail] = useState("");
    const [otp, setOtp] = useState("");
    const [busy, setBusy] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    useEffect(() => {
        if (cooldown <= 0) return undefined;
        const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    if (!loading && user) return <Navigate to={location.state?.from?.pathname || "/"} replace />;

    const requestOtp = async (event) => {
        event?.preventDefault();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            toast.error("Enter a valid email address");
            return;
        }
        setBusy(true);
        try {
            const result = await authApi.sendOtp(email.trim());
            toast.success(result.message || "Code sent");
            setStep("otp");
            setOtp("");
            setCooldown(RESEND_SECONDS);
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const verify = async (event) => {
        event?.preventDefault();
        if (!/^\d{6}$/.test(otp)) {
            toast.error("Enter the 6-digit code");
            return;
        }
        setBusy(true);
        try {
            const loggedIn = await login(email.trim(), otp);
            toast.success(`Welcome, ${loggedIn.name}`);
            navigate(location.state?.from?.pathname || "/", { replace: true });
        } catch (error) {
            toast.error(errorMessage(error));
            setOtp("");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="relative flex min-h-screen items-center justify-center p-4">
            <SceneBackdrop />
            <div className="fixed top-4 right-4 z-20">
                <ThemeToggle />
            </div>
            <div className="relative z-10 grid w-full max-w-5xl items-center gap-8 lg:grid-cols-2 lg:gap-10">
                <div className="page-enter hidden lg:block">
                    <div className="logo-3d icon-cube mb-6 h-16 w-16">
                        <Icon name="bell" className="h-7 w-7" />
                    </div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-brand-700 uppercase">A Circolife product</p>
                    <h1 className="mt-2 text-4xl font-semibold tracking-tight text-brand-900 dark:text-[#f6edf5]">Circo Cast</h1>
                    <p className="mt-3 max-w-md text-sm leading-6 text-slate-600">
                        Send Circolife app broadcasts and WhatsApp campaigns. A Super Admin still approves before a manual broadcast goes out.
                    </p>
                    <div className="mt-8 flex gap-3">
                        <span className="float-chip rounded-2xl bg-white/80 px-3 py-2 text-xs font-medium text-brand-700 shadow-sm dark:text-brand-200">Violet brand</span>
                        <span className="float-chip rounded-2xl bg-white/80 px-3 py-2 text-xs font-medium text-sky-700 shadow-sm dark:text-sky-200" style={{ animationDelay: "-3s" }}>
                            Ice blue
                        </span>
                        <span className="float-chip rounded-2xl bg-white/80 px-3 py-2 text-xs font-medium text-emerald-700 shadow-sm dark:text-emerald-200" style={{ animationDelay: "-6s" }}>
                            Mint
                        </span>
                    </div>
                </div>
                <div className="card card-lift page-enter w-full p-5 sm:p-8">
                    <div className="mb-6 flex items-center gap-3">
                        <div className="icon-cube lg:hidden">
                            <Icon name="bell" className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-slate-900">Circo Cast</h2>
                            <p className="text-sm text-slate-500">A Circolife product · one-time code</p>
                        </div>
                    </div>

                    {step === "email" ? (
                        <form onSubmit={requestOtp} className="space-y-4">
                            <div>
                                <label className="label" htmlFor="email">
                                    Work email
                                </label>
                                <input
                                    id="email"
                                    type="email"
                                    className="input"
                                    placeholder="you@circolife.com"
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    autoComplete="email"
                                    autoFocus
                                    required
                                />
                            </div>
                            <button type="submit" className="btn-primary w-full" disabled={busy}>
                                {busy ? "Sending code..." : "Send login code"}
                            </button>
                            <p className="text-center text-xs text-slate-500">Only registered Admin and Super Admin accounts can sign in.</p>
                        </form>
                    ) : (
                        <form onSubmit={verify} className="space-y-5">
                            <p className="text-sm text-slate-600">
                                Enter the 6-digit code sent to <span className="font-medium text-slate-900">{email}</span>.
                            </p>
                            <OtpInput value={otp} onChange={setOtp} disabled={busy} />
                            <button type="submit" className="btn-primary w-full" disabled={busy || otp.length !== 6}>
                                {busy ? "Verifying..." : "Verify and sign in"}
                            </button>
                            <div className="flex items-center justify-between text-sm">
                                <button
                                    type="button"
                                    className="cursor-pointer text-slate-500 hover:text-slate-800"
                                    onClick={() => {
                                        setStep("email");
                                        setOtp("");
                                    }}
                                >
                                    Change email
                                </button>
                                <button
                                    type="button"
                                    className="cursor-pointer font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-400"
                                    onClick={requestOtp}
                                    disabled={cooldown > 0 || busy}
                                >
                                    {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}

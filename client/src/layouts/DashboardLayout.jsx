import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "../components/Icon.jsx";
import SceneBackdrop from "../components/SceneBackdrop.jsx";
import RoleBadge from "../components/RoleBadge.jsx";
import useIstClock from "../hooks/useIstClock.js";
import { ThemeToggle } from "../context/ThemeContext.jsx";

const CHANNELS = [
    { to: "/broadcasts", icon: "bell", label: "Notification" },
    { to: "/whatsapp", icon: "send", label: "AiSensy" },
    { to: "/email", icon: "mail", label: "Email" },
];

const navClass = (active) =>
    `flex items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
        active
            ? "nav-active bg-white/15 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]"
            : "text-white/70 hover:bg-white/10 hover:text-white"
    }`;

function NavItem({ to, icon, children, end, onClick }) {
    return (
        <NavLink to={to} end={end} onClick={onClick} className={({ isActive }) => `${navClass(isActive)} py-2.5`}>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
                <Icon name={icon} className="h-4 w-4 shrink-0" />
            </span>
            {children}
        </NavLink>
    );
}

export default function DashboardLayout() {
    const { user, logout, isSuperAdmin } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const clock = useIstClock();
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    const inBroadcast = CHANNELS.some(({ to }) => location.pathname === to || location.pathname.startsWith(`${to}/`));
    // A collapse only holds until the user opens another broadcast page.
    const [collapsedAt, setCollapsedAt] = useState(null);
    const broadcastOpen = collapsedAt === null || (inBroadcast && collapsedAt !== location.pathname);
    const toggleBroadcast = () => setCollapsedAt(broadcastOpen ? location.pathname : null);

    const handleLogout = async () => {
        await logout();
        toast.success("Logged out");
        navigate("/login", { replace: true });
    };

    const sidebar = (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-3 px-5 py-6">
                <div className="logo-3d icon-cube">
                    <Icon name="bell" className="h-5 w-5" />
                </div>
                <div>
                    <p className="text-sm font-semibold text-white">Circo Cast</p>
                    <p className="text-xs text-white/60">A Circolife product</p>
                </div>
            </div>
            <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
                <NavItem to="/" icon="dashboard" end onClick={close}>
                    Dashboard
                </NavItem>
                <NavItem to="/calendar" icon="calendar" onClick={close}>
                    Calendar
                </NavItem>
                <div>
                    <button
                        type="button"
                        aria-expanded={broadcastOpen}
                        onClick={toggleBroadcast}
                        className={`${navClass(inBroadcast && !broadcastOpen)} w-full cursor-pointer py-2.5 ${inBroadcast ? "text-white!" : ""}`}
                    >
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
                            <Icon name="list" className="h-4 w-4 shrink-0" />
                        </span>
                        <span className="flex-1 text-left">Broadcast</span>
                        <Icon name="chevronRight" className={`h-4 w-4 shrink-0 transition-transform ${broadcastOpen ? "rotate-90" : ""}`} />
                    </button>
                    {broadcastOpen && (
                        <div className="mt-1 ml-7 space-y-1 border-l border-white/15 pl-3">
                            {CHANNELS.map(({ to, icon, label }) => (
                                <NavLink key={to} to={to} onClick={close} className={({ isActive }) => `${navClass(isActive)} py-2.5`}>
                                    <Icon name={icon} className="h-4 w-4 shrink-0" />
                                    {label}
                                </NavLink>
                            ))}
                        </div>
                    )}
                </div>
                <NavItem to="/billing" icon="rupee" onClick={close}>
                    Billing
                </NavItem>
                <NavItem to="/rules" icon="bolt" end onClick={close}>
                    Automation rules
                </NavItem>
                {isSuperAdmin && (
                    <NavItem to="/approvals" icon="shield" onClick={close}>
                        Approvals
                    </NavItem>
                )}
            </nav>
            <div className="border-t border-white/10 p-4">
                <button
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/20"
                    onClick={handleLogout}
                >
                    <Icon name="logout" className="h-4 w-4" />
                    Log out
                </button>
            </div>
        </div>
    );

    return (
        <div className="relative min-h-screen overflow-x-hidden">
            <SceneBackdrop />
            <aside className="glass-nav fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>

            {open && (
                <div className="fixed inset-0 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-brand-900/50 backdrop-blur-sm" onClick={close} />
                    <aside className="glass-nav relative h-full w-64 shadow-xl">{sidebar}</aside>
                </div>
            )}

            <div className="relative z-10 min-w-0 lg:pl-64">
                <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-white/60 bg-white/55 px-3 backdrop-blur-xl sm:px-6">
                    <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
                        <Icon name="menu" />
                    </button>
                    <div className="hidden min-w-0 items-center gap-2 text-xs text-slate-500 md:flex">
                        <span className="live-dot" />
                        <span className="font-medium text-slate-700">{clock.time} IST</span>
                        <span className="hidden text-slate-400 lg:inline">{clock.date}</span>
                    </div>
                    <div className="flex min-w-0 items-center gap-2">
                    <ThemeToggle />
                    <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-white/80 bg-white/80 py-1 pr-2 pl-1 shadow-sm">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-600 text-xs font-semibold text-white">
                            {(user?.name || "U")
                                .split(" ")
                                .map((part) => part[0])
                                .slice(0, 2)
                                .join("")
                                .toUpperCase()}
                        </div>
                        <div className="hidden min-w-0 sm:block">
                            <p className="truncate text-sm font-medium text-slate-900">{user?.name}</p>
                            <p className="truncate text-xs text-slate-500">{user?.email}</p>
                        </div>
                        <span className="hidden sm:inline-flex">
                            <RoleBadge role={user?.role} />
                        </span>
                    </div>
                    </div>
                </header>
                <main className="mx-auto min-w-0 max-w-7xl p-3 sm:p-6">
                    <div key={location.pathname} className="page-enter">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
}

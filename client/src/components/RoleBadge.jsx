const META = {
    superAdmin: { label: "Super Admin", className: "bg-brand-50 text-brand-700 ring-brand-200" },
    admin: { label: "Admin", className: "bg-slate-50 text-slate-600 ring-slate-200" },
};

export default function RoleBadge({ role }) {
    const meta = META[role] || { label: role || "Admin", className: "bg-slate-50 text-slate-600 ring-slate-200" };
    return (
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.className}`}>
            {meta.label}
        </span>
    );
}

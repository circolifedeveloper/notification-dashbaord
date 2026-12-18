import Icon from "./Icon.jsx";

export default function EmptyState({ title, description, action }) {
    return (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="icon-cube mb-4">
                <Icon name="bell" className="h-5 w-5" />
            </div>
            <p className="font-medium text-slate-900">{title}</p>
            {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

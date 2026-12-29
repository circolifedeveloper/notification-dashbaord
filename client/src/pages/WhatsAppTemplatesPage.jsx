import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { aisensyApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import EmptyState from "../components/EmptyState.jsx";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import WhatsAppTemplate from "../components/WhatsAppTemplate.jsx";
import { fillTemplate } from "../utils/whatsappCsv.js";

const FILTERS = [
    { key: "", label: "All" },
    { key: "PENDING", label: "Pending" },
    { key: "APPROVED", label: "Approved" },
    { key: "REJECTED", label: "Rejected" },
];

const EMPTY_FORM = {
    name: "",
    label: "",
    category: "UTILITY",
    language: "English",
    type: "TEXT",
    body: "",
    sampleText: "",
    headerText: "",
    footer: "",
    buttons: [],
};

function previewTemplate(form) {
    return {
        name: form.name,
        body: form.sampleText || form.body || "Template preview",
        headerType: form.type === "TEXT" ? (form.headerText ? "TEXT" : "") : form.type,
        headerText: form.type === "TEXT" ? form.headerText : "",
        footer: form.footer,
        buttons: form.buttons.map((button) => ({ type: button.type, title: button.title, value: button.value })),
    };
}

export default function WhatsAppTemplatesPage() {
    const [items, setItems] = useState([]);
    const [status, setStatus] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [selected, setSelected] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const data = await aisensyApi.templates({ mine: 1 });
            setItems(data.items || []);
        } catch (error) {
            toast.error(errorMessage(error, "Could not load WhatsApp templates"));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const visible = useMemo(() => (status ? items.filter((item) => item.status === status) : items), [items, status]);
    const counts = useMemo(() => {
        const next = { "": items.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
        for (const item of items) {
            if (next[item.status] != null) next[item.status] += 1;
        }
        return next;
    }, [items]);

    const setField = (key, value) => {
        setSelected(null);
        setForm((current) => ({ ...current, [key]: value }));
    };

    const addButton = () => {
        if (form.buttons.length >= 3) return;
        setSelected(null);
        const used = form.buttons.map((button) => button.type);
        const type = used.includes("QUICK_REPLY") ? "QUICK_REPLY" : ["URL", "PHONE_NUMBER"].find((item) => !used.includes(item));
        if (!type) {
            toast.error("A template can have one URL button and one phone button");
            return;
        }
        setForm((current) => ({ ...current, buttons: [...current.buttons, { type, title: "", value: "" }] }));
    };

    const updateButton = (index, patch) => {
        setSelected(null);
        setForm((current) => ({
            ...current,
            buttons: current.buttons.map((button, i) => (i === index ? { ...button, ...patch } : button)),
        }));
    };

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            const created = await aisensyApi.createTemplate({
                ...form,
                headerText: form.type === "TEXT" ? form.headerText : "",
                buttons: form.buttons.filter((button) => button.title.trim()),
            });
            toast.success("Template submitted for Meta review");
            setForm(EMPTY_FORM);
            setSelected(created);
            await load();
        } catch (error) {
            toast.error(errorMessage(error, "Could not submit this template"));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="min-w-0 space-y-4">
            <div>
                <Link to="/whatsapp" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                    <Icon name="arrowLeft" className="h-4 w-4" />
                    WhatsApp
                </Link>
                <h1 className="page-title">WhatsApp templates</h1>
                <p className="page-sub">Templates you submitted. Campaigns can use a template only after Meta approves it.</p>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <form className="card space-y-4 p-5" onSubmit={submit}>
                    <h2 className="text-sm font-semibold text-slate-900">Create template</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label className="label" htmlFor="template-name">
                                Name
                            </label>
                            <input
                                id="template-name"
                                className="input"
                                value={form.name}
                                onChange={(event) => setField("name", event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                                placeholder="payment_reminder"
                                required
                            />
                        </div>
                        <div>
                            <label className="label" htmlFor="template-label">
                                Label
                            </label>
                            <input
                                id="template-label"
                                className="input"
                                value={form.label}
                                onChange={(event) => setField("label", event.target.value)}
                                placeholder="Payment reminder"
                            />
                        </div>
                        <div>
                            <label className="label" htmlFor="template-category">
                                Category
                            </label>
                            <select id="template-category" className="input" value={form.category} onChange={(event) => setField("category", event.target.value)}>
                                <option value="UTILITY">Utility</option>
                                <option value="MARKETING">Marketing</option>
                                <option value="AUTHENTICATION">Authentication</option>
                            </select>
                        </div>
                        <div>
                            <label className="label" htmlFor="template-language">
                                Language
                            </label>
                            <select id="template-language" className="input" value={form.language} onChange={(event) => setField("language", event.target.value)}>
                                <option>English</option>
                                <option>English (US)</option>
                                <option>Hindi</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="label" htmlFor="template-type">
                            Template type
                        </label>
                        <select id="template-type" className="input sm:max-w-xs" value={form.type} onChange={(event) => setField("type", event.target.value)}>
                            <option value="TEXT">Text</option>
                            <option value="IMAGE">Image</option>
                        </select>
                        {form.type === "IMAGE" ? (
                            <p className="mt-2 text-xs text-slate-500">
                                This reserves space for an image above the message. You upload the actual image when you create a campaign with this template.
                            </p>
                        ) : null}
                    </div>
                    <div>
                        <label className="label" htmlFor="template-body">
                            Body
                        </label>
                        <textarea
                            id="template-body"
                            className="input min-h-28"
                            maxLength={1024}
                            value={form.body}
                            onChange={(event) => setField("body", event.target.value)}
                            placeholder="Hi {{1}}, your payment for {{2}} is ready."
                            required
                        />
                    </div>
                    <div>
                        <label className="label" htmlFor="template-sample">
                            Sample text
                        </label>
                        <textarea
                            id="template-sample"
                            className="input min-h-24"
                            maxLength={1024}
                            value={form.sampleText}
                            onChange={(event) => setField("sampleText", event.target.value)}
                            placeholder="Hi [Priya], your payment for [March] is ready."
                            required
                        />
                        <p className="mt-1 text-xs text-slate-500">Replace each {"{{1}}"} value with a sample in square brackets, for example [Priya].</p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {form.type === "TEXT" ? (
                            <div>
                                <label className="label" htmlFor="template-header">
                                    Header text (optional)
                                </label>
                                <input id="template-header" className="input" maxLength={60} value={form.headerText} onChange={(event) => setField("headerText", event.target.value)} />
                            </div>
                        ) : null}
                        <div>
                            <label className="label" htmlFor="template-footer">
                                Footer (optional)
                            </label>
                            <input id="template-footer" className="input" maxLength={60} value={form.footer} onChange={(event) => setField("footer", event.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-slate-700">Buttons (optional)</p>
                            <button className="btn-secondary px-3 py-1.5" type="button" onClick={addButton} disabled={form.buttons.length >= 3}>
                                Add button
                            </button>
                        </div>
                        {form.buttons.map((button, index) => (
                            <div key={index} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 md:grid-cols-[130px_minmax(0,1fr)_minmax(0,1fr)_auto] md:border-0 md:p-0">
                                <select className="input" value={button.type} onChange={(event) => updateButton(index, { type: event.target.value })}>
                                    <option value="URL">URL</option>
                                    <option value="PHONE_NUMBER">Phone</option>
                                    <option value="QUICK_REPLY">Quick reply</option>
                                </select>
                                <input className="input" maxLength={25} value={button.title} onChange={(event) => updateButton(index, { title: event.target.value })} placeholder="Button title" />
                                {button.type !== "QUICK_REPLY" ? (
                                    <input className="input" value={button.value} onChange={(event) => updateButton(index, { value: event.target.value })} placeholder={button.type === "URL" ? "https://" : "919876543210"} title={button.type === "URL" ? "Link" : "Phone number with country code"} />
                                ) : (
                                    <span className="hidden md:block" />
                                )}
                                <button
                                    className="btn-secondary px-3"
                                    type="button"
                                    onClick={() => setForm((current) => ({ ...current, buttons: current.buttons.filter((_, i) => i !== index) }))}
                                >
                                    Remove
                                </button>
                            </div>
                        ))}
                    </div>
                    <button className="btn-primary" type="submit" disabled={saving}>
                        {saving ? "Submitting..." : "Submit template"}
                    </button>
                </form>
                <div className="card bg-[#f6f1ea] p-5">
                    <p className="mb-3 text-center text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Preview</p>
                    <WhatsAppTemplate template={selected ? { ...selected, body: selected.sampleText || selected.body } : previewTemplate(form)} />
                </div>
            </div>

            <div className="flex flex-wrap gap-2">
                {FILTERS.map((filter) => {
                    const active = status === filter.key;
                    return (
                        <button
                            key={filter.label}
                            type="button"
                            className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${
                                active ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-brand-50"
                            }`}
                            onClick={() => setStatus(filter.key)}
                        >
                            {filter.label}
                            <span className={`ml-1.5 ${active ? "text-white/80" : "text-slate-400"}`}>{counts[filter.key] || 0}</span>
                        </button>
                    );
                })}
            </div>

            <div className="card overflow-hidden">
                {loading ? (
                    <div className="flex h-40 items-center justify-center">
                        <Spinner className="h-7 w-7" />
                    </div>
                ) : visible.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50/80 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                <tr>
                                    <th className="px-3 sm:px-4 py-3">Template</th>
                                    <th className="hidden px-4 py-3 sm:table-cell">Status</th>
                                    <th className="hidden px-3 sm:px-4 py-3 md:table-cell">Category</th>
                                    <th className="hidden px-3 sm:px-4 py-3 lg:table-cell">Parameters</th>
                                    <th className="px-3 sm:px-4 py-3" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {visible.map((item) => (
                                    <tr key={item.id}>
                                        <td className="px-3 sm:px-4 py-3">
                                            <p className="font-medium break-all text-slate-900">
                                                {item.name}
                                                {item.headerType === "IMAGE" ? <span className="ml-2 text-xs font-normal text-slate-500">Image</span> : null}
                                            </p>
                                            <div className="mt-1 sm:hidden">
                                                <StatusBadge status={item.status} />
                                            </div>
                                            <p className="mt-1 line-clamp-2 text-xs break-words text-slate-500">{fillTemplate(item.body, [])}</p>
                                            {item.rejectedReason ? <p className="mt-1 text-xs text-rose-600">{item.rejectedReason}</p> : null}
                                        </td>
                                        <td className="hidden px-4 py-3 sm:table-cell">
                                            <StatusBadge status={item.status} />
                                        </td>
                                        <td className="hidden px-3 sm:px-4 py-3 text-slate-600 md:table-cell">{item.category || "—"}</td>
                                        <td className="hidden px-3 sm:px-4 py-3 text-slate-600 lg:table-cell">{item.paramCount}</td>
                                        <td className="px-3 sm:px-4 py-3 text-right">
                                            <button className="text-xs font-medium text-brand-700" type="button" onClick={() => setSelected(item)}>
                                                Preview
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <EmptyState title="No templates in this view" description="Submit a template above. Only templates you created are listed here." />
                )}
            </div>
        </div>
    );
}

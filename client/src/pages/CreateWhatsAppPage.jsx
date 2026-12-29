import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { aisensyApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";
import WhatsAppTemplate from "../components/WhatsAppTemplate.jsx";
import WhatsAppImageField from "../components/WhatsAppImageField.jsx";
import { fillTemplate, inspectCsv, mediaExpiry, needsMedia } from "../utils/whatsappCsv.js";
import { toLocalInputValue } from "../utils/format.js";
import { formatInr, whatsappRateInr } from "../utils/money.js";

export default function CreateWhatsAppPage() {
    const navigate = useNavigate();
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [name, setName] = useState("");
    const [templateName, setTemplateName] = useState("");
    const [file, setFile] = useState(null);
    const [csvText, setCsvText] = useState("");
    const [serverPreview, setServerPreview] = useState(null);
    const [scheduleLater, setScheduleLater] = useState(false);
    const [scheduledAt, setScheduledAt] = useState("");
    const [mediaUrl, setMediaUrl] = useState("");
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        aisensyApi
            .templates({ status: "APPROVED", mine: 1 })
            .then((data) => setTemplates(data.items || []))
            .catch((error) => toast.error(errorMessage(error, "Could not load approved templates")))
            .finally(() => setLoading(false));
    }, []);

    const template = templates.find((item) => item.name === templateName) || null;
    const localPreview = useMemo(() => {
        if (!csvText || !template) return null;
        return inspectCsv(csvText, { paramCount: template.paramCount });
    }, [csvText, template]);
    const withMedia = needsMedia(template?.headerType);
    const csvRows = localPreview?.valid || [];
    const csvHasMedia = csvRows.length > 0 && csvRows.every((row) => row.mediaUrl);

    const onFile = async (event) => {
        const next = event.target.files?.[0] || null;
        setFile(next);
        setServerPreview(null);
        if (!next) {
            setCsvText("");
            return;
        }
        setCsvText(await next.text());
    };

    const previewOnServer = async () => {
        if (!file || !templateName) {
            toast.error("Choose an approved template and a CSV file");
            return;
        }
        try {
            const form = new FormData();
            form.append("file", file);
            form.append("templateName", templateName);
            setServerPreview(await aisensyApi.previewCsv(form));
        } catch (error) {
            toast.error(errorMessage(error, "Could not preview this CSV"));
        }
    };

    const submit = async (event) => {
        event.preventDefault();
        if (!file || !template) {
            toast.error("Choose an approved template and a CSV file");
            return;
        }
        if (localPreview && !localPreview.ok) {
            toast.error(localPreview.message || "Fix the CSV before submitting");
            return;
        }
        if (scheduleLater && !scheduledAt) {
            toast.error("Pick a schedule time or turn scheduling off");
            return;
        }
        if (scheduleLater && new Date(scheduledAt).getTime() <= Date.now()) {
            toast.error("Schedule time must be in the future");
            return;
        }
        if (withMedia) {
            if (!mediaUrl && !csvHasMedia) {
                toast.error("Add an image for this campaign");
                return;
            }
            if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) {
                toast.error("Image link must start with https://");
                return;
            }
            const expiry = mediaExpiry(mediaUrl);
            const sendAt = scheduleLater ? new Date(scheduledAt).getTime() : Date.now();
            if (expiry && sendAt + 3600000 > expiry.getTime()) {
                toast.error("The uploaded image link expires before this send time. Send sooner or use a permanent public image link.");
                return;
            }
        }
        setSaving(true);
        try {
            const form = new FormData();
            form.append("file", file);
            form.append("name", name.trim());
            form.append("templateName", template.name);
            if (withMedia && mediaUrl) form.append("mediaUrl", mediaUrl);
            if (scheduleLater && scheduledAt) form.append("scheduledAt", new Date(scheduledAt).toISOString());
            const created = await aisensyApi.createCampaign(form);
            toast.success("WhatsApp campaign submitted for approval");
            navigate(`/whatsapp/${created.campaignId}`);
        } catch (error) {
            toast.error(errorMessage(error, "Could not create this campaign"));
        } finally {
            setSaving(false);
        }
    };

    const preview = serverPreview || localPreview;
    const recipientCount = preview?.validCount ?? preview?.valid?.length ?? 0;
    const rateInr = whatsappRateInr(template?.category);
    const estimatedCost = recipientCount * rateInr;
    const sampleParams = preview?.valid?.[0]?.params || preview?.sample?.[0]?.params || [];

    if (loading) {
        return (
            <div className="flex h-48 items-center justify-center">
                <Spinner className="h-7 w-7" />
            </div>
        );
    }

    return (
        <div className="min-w-0 space-y-4">
            <div>
                <Link to="/whatsapp" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                    <Icon name="arrowLeft" className="h-4 w-4" />
                    WhatsApp
                </Link>
                <h1 className="page-title">Create WhatsApp campaign</h1>
                <p className="page-sub">Pick an approved template, upload a CSV, and wait for Super Admin approval before any message is sent.</p>
            </div>

            <form className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]" onSubmit={submit}>
                <div className="space-y-4">
                    <section className="card space-y-4 p-5">
                        <div>
                            <label className="label" htmlFor="campaign-name">
                                Campaign name
                            </label>
                            <input id="campaign-name" className="input" value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} />
                        </div>
                        <div>
                            <label className="label" htmlFor="campaign-template">
                                Approved template
                            </label>
                            <select
                                id="campaign-template"
                                className="input"
                                value={templateName}
                                onChange={(event) => {
                                    const next = templates.find((item) => item.name === event.target.value);
                                    setTemplateName(event.target.value);
                                    setMediaUrl(next?.headerMediaUrl || "");
                                    setServerPreview(null);
                                }}
                                disabled={uploading}
                                required
                            >
                                <option value="">Select a template</option>
                                {templates.map((item) => (
                                    <option key={item.id} value={item.name}>
                                        {item.name} · {item.paramCount} parameter{item.paramCount === 1 ? "" : "s"}
                                        {item.headerType === "IMAGE" ? " · Image" : ""}
                                    </option>
                                ))}
                            </select>
                            {!templates.length ? (
                                <p className="mt-2 text-xs text-slate-500">
                                    You do not have an approved template yet.{" "}
                                    <Link to="/whatsapp/templates" className="font-medium text-brand-700">
                                        Submit a template
                                    </Link>
                                    .
                                </p>
                            ) : null}
                        </div>
                        {withMedia ? (
                            <WhatsAppImageField
                                key={template.id}
                                value={mediaUrl}
                                onChange={setMediaUrl}
                                onUploadingChange={setUploading}
                                optional={csvHasMedia}
                                allowUpload={template.headerType === "IMAGE"}
                            />
                        ) : null}
                        <div>
                            <label className="label" htmlFor="campaign-csv">
                                CSV audience
                            </label>
                            <input id="campaign-csv" className="input" type="file" accept=".csv,text/csv" onChange={onFile} required />
                            <p className="mt-2 text-xs text-slate-500">
                                Include Name and Mobile Number
                                {template?.paramCount ? `, plus ${template.paramCount} parameter column${template.paramCount === 1 ? "" : "s"}` : ""}. Indian numbers are stored with country code 91 until send finishes.
                            </p>
                        </div>
                        <div>
                            <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input
                                    type="checkbox"
                                    className="h-4 w-4 accent-brand-600"
                                    checked={scheduleLater}
                                    onChange={(event) => setScheduleLater(event.target.checked)}
                                />
                                Schedule for later (otherwise sent as soon as it is approved)
                            </label>
                            {scheduleLater ? (
                                <input
                                    type="datetime-local"
                                    className="input mt-3 max-w-xs"
                                    min={toLocalInputValue(new Date())}
                                    value={scheduledAt}
                                    onChange={(event) => setScheduledAt(event.target.value)}
                                />
                            ) : null}
                        </div>
                        {template && recipientCount ? (
                            <p className="text-sm text-slate-600">
                                Estimated cost {formatInr(estimatedCost)} for {Number(recipientCount).toLocaleString("en-IN")} recipient
                                {recipientCount === 1 ? "" : "s"} at {formatInr(rateInr)} each, before 18% GST.
                            </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                            <button className="btn-secondary" type="button" onClick={previewOnServer} disabled={!file || !templateName}>
                                Preview CSV
                            </button>
                            <button className="btn-primary" type="submit" disabled={saving || uploading || !preview?.ok}>
                                {saving ? "Submitting..." : "Submit for approval"}
                            </button>
                        </div>
                    </section>

                    {preview ? (
                        <section className="card p-5">
                            <h2 className="text-sm font-semibold text-slate-900">CSV preview</h2>
                            <p className="mt-1 text-xs text-slate-500">
                                {preview.validCount ?? preview.valid?.length ?? 0} valid · {preview.invalidCount ?? preview.invalid?.length ?? 0} invalid
                                {preview.message ? ` · ${preview.message}` : ""}
                            </p>
                            {(preview.sample || preview.valid || []).length ? (
                                <div className="mt-4 overflow-x-auto">
                                    <ul className="divide-y divide-slate-100 text-sm sm:hidden">
                                        {(preview.sample || preview.valid.slice(0, 8)).map((row) => (
                                            <li key={`${row.line}-${row.phone}`} className="py-2 break-words">
                                                <p className="font-medium text-slate-900">{row.name}</p>
                                                <p className="text-slate-600">{row.phone}</p>
                                                {row.params?.length ? <p className="text-xs text-slate-500">{row.params.join(" · ")}</p> : null}
                                            </li>
                                        ))}
                                    </ul>
                                    <table className="hidden min-w-full text-sm sm:table">
                                        <thead className="text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                                            <tr>
                                                <th className="py-2 pr-3">Name</th>
                                                <th className="py-2 pr-3">Mobile</th>
                                                <th className="py-2">Parameters</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {(preview.sample || preview.valid.slice(0, 8)).map((row) => (
                                                <tr key={`${row.line}-${row.phone}`}>
                                                    <td className="py-2 pr-3">{row.name}</td>
                                                    <td className="py-2 pr-3">{row.phone}</td>
                                                    <td className="py-2 text-slate-600">{(row.params || []).join(" · ") || "—"}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : null}
                            {(preview.invalid || []).length ? (
                                <ul className="mt-4 space-y-2 text-sm text-rose-600">
                                    {preview.invalid.slice(0, 8).map((row) => (
                                        <li key={`invalid-${row.line}`}>
                                            Row {row.line}: {row.reason}
                                        </li>
                                    ))}
                                </ul>
                            ) : null}
                        </section>
                    ) : null}
                </div>
                <div className="card h-fit bg-[#f6f1ea] p-5">
                    <p className="mb-3 text-center text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Template preview</p>
                    {template ? (
                        <WhatsAppTemplate
                            template={{
                                ...template,
                                headerMediaUrl: withMedia ? csvRows[0]?.mediaUrl || mediaUrl : "",
                                body: fillTemplate(template.body, sampleParams) || template.sampleText || template.body,
                            }}
                        />
                    ) : (
                        <p className="py-16 text-center text-sm text-slate-500">Choose an approved template to preview the message.</p>
                    )}
                </div>
            </form>
        </div>
    );
}

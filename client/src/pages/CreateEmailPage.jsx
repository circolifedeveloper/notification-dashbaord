import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { zohoApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";
import { toLocalInputValue } from "../utils/format.js";
import { formatInr } from "../utils/money.js";

export default function CreateEmailPage() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [lists, setLists] = useState([]);
    const [topics, setTopics] = useState([]);
    const [rateInr, setRateInr] = useState(0.299);
    const [name, setName] = useState("");
    const [subject, setSubject] = useState("");
    const [fromName, setFromName] = useState("Circolife");
    const [fromEmail, setFromEmail] = useState("");
    const [listKey, setListKey] = useState("");
    const [topicId, setTopicId] = useState("");
    const [htmlContent, setHtmlContent] = useState("");
    const [contentUrl, setContentUrl] = useState("");
    const [scheduleLater, setScheduleLater] = useState(false);
    const [scheduledAt, setScheduledAt] = useState("");

    useEffect(() => {
        let cancelled = false;
        zohoApi
            .createOptions()
            .then((data) => {
                if (cancelled) return;
                setLists(data.lists || []);
                setTopics(data.topics || []);
                setRateInr(Number(data.rateInr) || 0.299);
                setFromName(data.fromName || "Circolife");
                setFromEmail(data.fromEmail || "");
            })
            .catch((error) => {
                if (!cancelled) toast.error(errorMessage(error, "Could not load mailing lists"));
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const selectedList = lists.find((item) => item.listKey === listKey) || null;
    const estimatedCost = useMemo(() => (selectedList?.contacts || 0) * rateInr, [selectedList, rateInr]);

    const submit = async (event) => {
        event.preventDefault();
        if (scheduleLater && !scheduledAt) {
            toast.error("Pick a schedule time or turn scheduling off");
            return;
        }
        if (scheduleLater && new Date(scheduledAt).getTime() <= Date.now()) {
            toast.error("Schedule time must be in the future");
            return;
        }
        if (!htmlContent.trim() && !contentUrl.trim()) {
            toast.error("Paste HTML content or a public HTML URL");
            return;
        }
        setSaving(true);
        try {
            const created = await zohoApi.createCampaign({
                name: name.trim(),
                subject: subject.trim(),
                fromName: fromName.trim(),
                fromEmail: fromEmail.trim(),
                listKey,
                topicId,
                htmlContent: htmlContent.trim(),
                contentUrl: contentUrl.trim(),
                scheduledAt: scheduleLater && scheduledAt ? new Date(scheduledAt).toISOString() : null,
            });
            toast.success("Email campaign submitted for approval");
            navigate(`/email/${created.campaignId}`);
        } catch (error) {
            toast.error(errorMessage(error, "Could not create this campaign"));
        } finally {
            setSaving(false);
        }
    };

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
                <Link to="/email" className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                    <Icon name="arrowLeft" className="h-4 w-4" />
                    Email
                </Link>
                <h1 className="page-title">Create email campaign</h1>
                <p className="page-sub">Choose a Zoho mailing list, add the email content, and wait for Super Admin approval before it is created in Zoho.</p>
            </div>

            <form className="card space-y-4 p-5" onSubmit={submit}>
                <div>
                    <label className="label" htmlFor="email-name">
                        Campaign name
                    </label>
                    <input id="email-name" className="input" value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} />
                </div>
                <div>
                    <label className="label" htmlFor="email-subject">
                        Subject
                    </label>
                    <input id="email-subject" className="input" value={subject} onChange={(event) => setSubject(event.target.value)} required maxLength={300} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <label className="label" htmlFor="email-from-name">
                            Sender name
                        </label>
                        <input id="email-from-name" className="input" value={fromName} onChange={(event) => setFromName(event.target.value)} maxLength={120} />
                    </div>
                    <div>
                        <label className="label" htmlFor="email-from-email">
                            Sender email
                        </label>
                        <input id="email-from-email" className="input" type="email" value={fromEmail} onChange={(event) => setFromEmail(event.target.value)} required />
                    </div>
                </div>
                <div>
                    <label className="label" htmlFor="email-list">
                        Mailing list
                    </label>
                    <select id="email-list" className="input" value={listKey} onChange={(event) => setListKey(event.target.value)} required>
                        <option value="">Select a list</option>
                        {lists.map((item) => (
                            <option key={item.listKey} value={item.listKey}>
                                {item.name} · {Number(item.contacts || 0).toLocaleString("en-IN")} contacts
                            </option>
                        ))}
                    </select>
                </div>
                {topics.length ? (
                    <div>
                        <label className="label" htmlFor="email-topic">
                            Topic
                        </label>
                        <select id="email-topic" className="input" value={topicId} onChange={(event) => setTopicId(event.target.value)}>
                            <option value="">Select a topic</option>
                            {topics.map((item) => (
                                <option key={item.topicId} value={item.topicId}>
                                    {item.name || item.topicId}
                                </option>
                            ))}
                        </select>
                    </div>
                ) : null}
                <div>
                    <label className="label" htmlFor="email-html">
                        HTML content
                    </label>
                    <textarea
                        id="email-html"
                        className="input min-h-40"
                        value={htmlContent}
                        onChange={(event) => setHtmlContent(event.target.value)}
                        placeholder="<html>...</html>"
                    />
                </div>
                <div>
                    <label className="label" htmlFor="email-url">
                        Or public HTML URL
                    </label>
                    <input
                        id="email-url"
                        className="input"
                        type="url"
                        value={contentUrl}
                        onChange={(event) => setContentUrl(event.target.value)}
                        placeholder="https://"
                    />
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
                {selectedList ? (
                    <p className="text-sm text-slate-600">
                        Estimated cost {formatInr(estimatedCost)} for {Number(selectedList.contacts || 0).toLocaleString("en-IN")} emails at {formatInr(rateInr)} each, before 18% GST.
                    </p>
                ) : null}
                <button className="btn-primary" type="submit" disabled={saving}>
                    {saving ? "Submitting..." : "Submit for approval"}
                </button>
            </form>
        </div>
    );
}

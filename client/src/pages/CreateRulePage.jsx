import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ruleApi } from "../api/endpoints.js";
import { errorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useEnums } from "../context/EnumsContext.jsx";
import AudienceSelector, { isAudienceComplete, toAudiencePayload } from "../components/AudienceSelector.jsx";
import ImageUpload from "../components/ImageUpload.jsx";
import ScreenButtons from "../components/ScreenButtons.jsx";
import OfferCountdown from "../components/OfferCountdown.jsx";
import PhonePreview from "../components/PhonePreview.jsx";
import RuleConditions from "../components/RuleConditions.jsx";
import Icon from "../components/Icon.jsx";
import Spinner from "../components/Spinner.jsx";
import { canonicalScreen, contentButtonFromForm, formButtonFromContent, screenLabel, toLocalInputValue } from "../utils/format.js";

const INTERVAL_PRESETS = [
    { value: 15, label: "Every 15 minutes" },
    { value: 60, label: "Every hour" },
    { value: 1440, label: "Every day" },
    { value: 10080, label: "Every week" },
    { value: "custom", label: "Custom minutes" },
];

const EMPTY_FORM = {
    name: "",
    description: "",
    title: "",
    body: "",
    category: "General",
    subCategory: "Reminder",
    screen: "notifications",
    image: null,
    buttons: [],
    countdownEnabled: false,
    countdownLabel: "Offer ends in",
    countdownEndsAt: "",
    audience: { mode: "allCustomers", customers: [], roles: [] },
    triggerKind: "schedule",
    intervalPreset: 1440,
    intervalMinutes: 1440,
    cron: "",
    timezone: "Asia/Kolkata",
    conditions: [],
    cooldownMinutes: 0,
    maxBroadcastsPerDay: 1,
};

function Section({ title, description, children }) {
    return (
        <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
            {description && <p className="mb-4 text-xs text-slate-500">{description}</p>}
            {!description && <div className="mb-4" />}
            {children}
        </section>
    );
}

function buildContent(form) {
    return [
        ...(form.image ? [{ type: "image", ...form.image }] : []),
        ...form.buttons.map((button) => contentButtonFromForm(button, form.screen || "notifications")),
        ...(form.countdownEnabled && form.countdownEndsAt
            ? [
                  {
                      type: "countdown",
                      label: form.countdownLabel.trim() || "Offer ends in",
                      endsAt: new Date(form.countdownEndsAt).toISOString(),
                  },
              ]
            : []),
    ];
}

export default function CreateRulePage() {
    const { id } = useParams();
    const isEdit = Boolean(id);
    const navigate = useNavigate();
    const { user, isSuperAdmin } = useAuth();
    const enums = useEnums();
    const [form, setForm] = useState(EMPTY_FORM);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (!isEdit) {
            setForm({ ...EMPTY_FORM, timezone: enums.ruleTimezone || "Asia/Kolkata" });
            return;
        }
        ruleApi
            .get(id)
            .then((rule) => {
                const isOwner = String(rule.createdBy?.id) === String(user?.id);
                if (!isOwner && !isSuperAdmin) {
                    toast.error("You cannot edit this rule");
                    navigate(`/rules/${id}`, { replace: true });
                    return;
                }
                const known = new Map((rule.audienceCustomers || []).map((c) => [String(c._id), c]));
                const content = rule.template?.content || [];
                const image = content.find((item) => item.type === "image" && item.url);
                const countdown = content.find((item) => item.type === "countdown" && item.endsAt);
                const screens = enums.appScreens;
                const minutes = rule.trigger?.intervalMinutes || 1440;
                const preset = INTERVAL_PRESETS.some((item) => item.value === minutes) ? minutes : "custom";
                setForm({
                    name: rule.name || "",
                    description: rule.description || "",
                    title: rule.template?.title || "",
                    body: rule.template?.body || "",
                    category: rule.template?.category || "General",
                    subCategory: rule.template?.subCategory || "Reminder",
                    screen: canonicalScreen(rule.template?.screen, screens, enums.defaultScreen),
                    image: image ? { url: image.url, key: image.key, fileName: image.fileName, mimeType: image.mimeType } : null,
                    countdownEnabled: Boolean(countdown),
                    countdownLabel: countdown?.label || "Offer ends in",
                    countdownEndsAt: countdown ? toLocalInputValue(countdown.endsAt) : "",
                    buttons: content
                        .filter((item) => item.type === "button")
                        .slice(0, enums.maxButtons)
                        .map((item) => formButtonFromContent(item, screens, enums.defaultScreen)),
                    audience: {
                        mode: rule.audience?.mode || "allCustomers",
                        roles: rule.audience?.roles || [],
                        customers: (rule.audience?.customerIds || []).map(
                            (cid) => known.get(String(cid)) || { _id: String(cid), customerName: String(cid) }
                        ),
                    },
                    triggerKind: rule.trigger?.kind || "schedule",
                    intervalPreset: preset,
                    intervalMinutes: minutes,
                    cron: rule.trigger?.cron || "",
                    timezone: rule.trigger?.timezone || enums.ruleTimezone,
                    conditions: (rule.conditions?.all || []).map((clause) => ({
                        field: clause.field,
                        op: clause.op,
                        value: Array.isArray(clause.value) ? clause.value.join(", ") : clause.value ?? "",
                        customField: enums.ruleConditionFields.includes(clause.field) ? "" : clause.field,
                    })),
                    cooldownMinutes: rule.throttle?.cooldownMinutes ?? 0,
                    maxBroadcastsPerDay: rule.throttle?.maxBroadcastsPerDay ?? 1,
                });
            })
            .catch((error) => {
                toast.error(errorMessage(error));
                navigate("/rules", { replace: true });
            })
            .finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, isEdit, isSuperAdmin, navigate, user?.id]);

    const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

    const submit = async (event) => {
        event.preventDefault();
        if (uploading) return toast.error("Please wait for the image upload to finish");
        if (!form.name.trim() || !form.title.trim() || !form.body.trim()) {
            return toast.error("Name, title and message are required");
        }
        if (form.buttons.some((button) => !button.label.trim())) return toast.error("Every button needs a text");
        if (form.buttons.some((button) => button.action === "url" && !button.url.trim())) {
            return toast.error("Every URL button needs an https link");
        }
        if (
            form.buttons.some(
                (button) =>
                    (button.action === "store" || button.iosUrl) && (!(button.url || "").trim() || !(button.iosUrl || "").trim())
            )
        ) {
            return toast.error("Rate us needs both a Play Store URL and an App Store URL");
        }
        if (!isAudienceComplete(form.audience)) return toast.error("Complete the audience selection");
        if (form.countdownEnabled && !form.countdownEndsAt) return toast.error("Pick when the offer ends");
        if (form.triggerKind === "schedule") {
            const minutes = Number(form.intervalMinutes);
            if (!Number.isInteger(minutes) || minutes < (enums.minRuleIntervalMinutes || 5)) {
                return toast.error("Pick a valid schedule interval");
            }
        }

        const payload = {
            name: form.name.trim(),
            description: form.description.trim(),
            trigger: {
                kind: form.triggerKind,
                timezone: form.timezone,
                cron: form.cron.trim() || undefined,
                ...(form.triggerKind === "schedule" ? { intervalMinutes: Number(form.intervalMinutes) } : {}),
            },
            conditions: {
                version: 1,
                all: form.conditions
                    .filter((row) => row.field && row.op)
                    .map((row) => ({ field: row.field.trim(), op: row.op, value: row.value })),
            },
            audience: toAudiencePayload(form.audience),
            template: {
                title: form.title.trim(),
                body: form.body.trim(),
                category: form.category,
                subCategory: form.subCategory,
                screen: form.screen,
                content: buildContent(form),
            },
            throttle: {
                cooldownMinutes: Number(form.cooldownMinutes) || 0,
                maxBroadcastsPerDay: Number(form.maxBroadcastsPerDay) || 1,
            },
        };

        setSaving(true);
        try {
            const saved = isEdit ? await ruleApi.update(id, payload) : await ruleApi.create(payload);
            toast.success(isEdit ? "Rule updated and sent for approval" : "Rule submitted for approval");
            navigate(`/rules/${saved._id}`);
        } catch (error) {
            toast.error(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Spinner className="h-8 w-8" />
            </div>
        );
    }

    const content = buildContent(form);

    return (
        <form onSubmit={submit} className="min-w-0 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                    <Link to={isEdit ? `/rules/${id}` : "/rules"} className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
                        <Icon name="arrowLeft" className="h-4 w-4" />
                        Back
                    </Link>
                    <h1 className="page-title">{isEdit ? "Edit rule" : "Create automation rule"}</h1>
                    <p className="text-sm text-slate-500">
                        The rule stays pending until a Super Admin approves it. After that, matching runs send without a second broadcast approval.
                    </p>
                </div>
                <button type="submit" className="btn-primary w-full sm:w-auto" disabled={saving || uploading}>
                    <Icon name="send" className="h-4 w-4" />
                    {saving ? "Submitting..." : isEdit ? "Save and resubmit" : "Submit for approval"}
                </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                    <Section title="Rule" description="Internal name shown in this dashboard. Who created it is stored automatically.">
                        <div className="space-y-4">
                            <div>
                                <label className="label" htmlFor="name">
                                    Rule name
                                </label>
                                <input id="name" className="input" maxLength={120} value={form.name} onChange={set("name")} required />
                            </div>
                            <div>
                                <label className="label" htmlFor="description">
                                    Description
                                </label>
                                <textarea id="description" className="input min-h-20" maxLength={500} value={form.description} onChange={set("description")} />
                            </div>
                        </div>
                    </Section>

                    <Section title="When it runs">
                        <div className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label className="label" htmlFor="triggerKind">
                                        Trigger
                                    </label>
                                    <select id="triggerKind" className="input" value={form.triggerKind} onChange={set("triggerKind")}>
                                        <option value="schedule">On a schedule</option>
                                        <option value="manual">Manual only (Run once)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="label" htmlFor="timezone">
                                        Timezone
                                    </label>
                                    <input id="timezone" className="input" value={form.timezone} onChange={set("timezone")} />
                                </div>
                            </div>
                            {form.triggerKind === "schedule" && (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className="label" htmlFor="intervalPreset">
                                            Interval
                                        </label>
                                        <select
                                            id="intervalPreset"
                                            className="input"
                                            value={String(form.intervalPreset)}
                                            onChange={(event) => {
                                                const preset = event.target.value === "custom" ? "custom" : Number(event.target.value);
                                                setForm((prev) => ({
                                                    ...prev,
                                                    intervalPreset: preset,
                                                    intervalMinutes: preset === "custom" ? prev.intervalMinutes : preset,
                                                }));
                                            }}
                                        >
                                            {INTERVAL_PRESETS.map((item) => (
                                                <option key={String(item.value)} value={item.value}>
                                                    {item.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    {form.intervalPreset === "custom" && (
                                        <div>
                                            <label className="label" htmlFor="intervalMinutes">
                                                Minutes
                                            </label>
                                            <input
                                                id="intervalMinutes"
                                                type="number"
                                                min={enums.minRuleIntervalMinutes || 5}
                                                className="input"
                                                value={form.intervalMinutes}
                                                onChange={set("intervalMinutes")}
                                            />
                                        </div>
                                    )}
                                    <div className="sm:col-span-2">
                                        <label className="label" htmlFor="cron">
                                            Cron (optional, for the other repo)
                                        </label>
                                        <input id="cron" className="input" placeholder="0 9 * * *" value={form.cron} onChange={set("cron")} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </Section>

                    <Section title="Data conditions" description="Optional. Every clause must match. The other repo evaluates Circolife data.">
                        <RuleConditions
                            value={form.conditions}
                            onChange={(conditions) => setForm((prev) => ({ ...prev, conditions }))}
                            fields={enums.ruleConditionFields}
                            ops={enums.ruleConditionOps}
                        />
                    </Section>

                    <Section title="Throttle" description="Each rule sends one site-wide message, not one per AC. A customer gets at most 4 automation messages in a day.">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className="label" htmlFor="cooldownMinutes">
                                    Cooldown (minutes)
                                </label>
                                <input id="cooldownMinutes" type="number" min={0} className="input" value={form.cooldownMinutes} onChange={set("cooldownMinutes")} />
                            </div>
                            <div>
                                <label className="label" htmlFor="maxBroadcastsPerDay">
                                    Max broadcasts per day
                                </label>
                                <input
                                    id="maxBroadcastsPerDay"
                                    type="number"
                                    min={1}
                                    className="input"
                                    value={form.maxBroadcastsPerDay}
                                    onChange={set("maxBroadcastsPerDay")}
                                />
                            </div>
                        </div>
                    </Section>

                    <Section title="Message template" description="Keep the phone message free of figures. Use a short inviting title, an emoji, and a tap prompt. The numbers stay inside the app.">
                        <div className="space-y-4">
                            <div>
                                <label className="label" htmlFor="title">
                                    Title
                                </label>
                                <input id="title" className="input" maxLength={120} value={form.title} onChange={set("title")} required />
                            </div>
                            <div>
                                <label className="label" htmlFor="body">
                                    Message
                                </label>
                                <textarea id="body" className="input min-h-28" maxLength={1000} value={form.body} onChange={set("body")} required />
                            </div>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <div>
                                    <label className="label" htmlFor="category">
                                        Type
                                    </label>
                                    <select id="category" className="input" value={form.category} onChange={set("category")}>
                                        {enums.categories.map((c) => (
                                            <option key={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="label" htmlFor="subCategory">
                                        Sub type
                                    </label>
                                    <select id="subCategory" className="input" value={form.subCategory} onChange={set("subCategory")}>
                                        {enums.subCategories.map((c) => (
                                            <option key={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="label" htmlFor="screen">
                                        Tap opens screen
                                    </label>
                                    <select id="screen" className="input" value={form.screen} onChange={set("screen")}>
                                        {enums.appScreens.map((screen) => (
                                            <option key={screen} value={screen}>
                                                {screenLabel(screen)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>
                    </Section>

                    <Section title="Image">
                        <ImageUpload value={form.image} onChange={(image) => setForm((prev) => ({ ...prev, image }))} onUploadingChange={setUploading} />
                    </Section>

                    <Section title="Buttons">
                        <ScreenButtons
                            value={form.buttons}
                            onChange={(buttons) => setForm((prev) => ({ ...prev, buttons }))}
                            screens={enums.appScreens}
                            max={enums.maxButtons}
                            defaultScreen={form.screen}
                        />
                    </Section>

                    <Section title="Offer countdown">
                        <OfferCountdown
                            enabled={form.countdownEnabled}
                            label={form.countdownLabel}
                            endsAt={form.countdownEndsAt}
                            onChange={(countdown) =>
                                setForm((prev) => ({
                                    ...prev,
                                    countdownEnabled: countdown.enabled,
                                    countdownLabel: countdown.label,
                                    countdownEndsAt: countdown.endsAt,
                                }))
                            }
                        />
                    </Section>

                    <Section title="Audience">
                        <AudienceSelector
                            audience={form.audience}
                            onChange={(audience) => setForm((prev) => ({ ...prev, audience }))}
                            roles={enums.targetRoles}
                        />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-24 lg:self-start">
                    <p className="mb-3 text-center text-xs font-semibold tracking-wide text-slate-500 uppercase">Template preview</p>
                    <PhonePreview title={form.title} body={form.body} category={form.category} content={content} />
                </div>
            </div>
        </form>
    );
}

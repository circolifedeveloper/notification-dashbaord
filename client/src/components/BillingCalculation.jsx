import Icon from "./Icon.jsx";
import { formatInr } from "../utils/money.js";

const GST_RATE = 0.18;
const DEFAULT_EMAIL_RATE = 0.299;

const REFERENCES = {
    whatsapp: [
        { label: "AiSensy pricing", href: "https://aisensy.com/pricing" },
        { label: "AiSensy WhatsApp fee guide", href: "https://wiki.aisensy.com/en/articles/11489897-whatsapp-business-api-fee" },
    ],
    email: [
        { label: "Zoho Campaigns pay-as-you-go plan", href: "https://www.zoho.com/campaigns/pay-as-you-go-plan.html" },
        { label: "Zoho Campaigns pricing", href: "https://www.zoho.com/campaigns/pricing.html" },
    ],
};

const count = (value) => Number(value || 0).toLocaleString("en-IN");

function References({ links }) {
    return (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            {links.map((link) => (
                <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                >
                    {link.label}
                    <Icon name="external" className="h-3.5 w-3.5" />
                </a>
            ))}
        </div>
    );
}

function TotalRow({ label, value, strong }) {
    return (
        <div className={`flex justify-between gap-3 px-4 py-2.5 text-sm ${strong ? "font-semibold text-slate-900" : "text-slate-600"}`}>
            <dt>{label}</dt>
            <dd className="whitespace-nowrap">{value}</dd>
        </div>
    );
}

export default function BillingCalculation({ campaigns, channel, rates, total, label, money }) {
    const groups = [
        { key: "marketing", channel: "whatsapp", name: "WhatsApp marketing", unit: "delivered", rate: rates.marketing },
        { key: "utility", channel: "whatsapp", name: "WhatsApp utility and authentication", unit: "delivered", rate: rates.utility },
        { key: "email", channel: "email", name: "Email", unit: "sent", rate: rates.email },
    ]
        .filter((group) => channel === "all" || group.channel === channel)
        .map((group) => ({ ...group, count: 0, cost: 0 }));

    for (const item of campaigns) {
        const key = item.channel === "email" ? "email" : item.rateInr === rates.utility ? "utility" : "marketing";
        const group = groups.find((entry) => entry.key === key);
        if (!group) continue;
        group.count += item.count;
        group.cost += item.costInr;
    }
    const gst = total * GST_RATE;

    return (
        <section id="billing-calculation" className="card min-w-0 scroll-mt-20 overflow-hidden">
            <div className="px-4 py-4">
                <h2 className="text-sm font-semibold text-slate-900">How this cost is calculated</h2>
                <p className="text-xs text-slate-500">{label} · Cost = number of billed messages × rate per message</p>
            </div>

            <ul className="divide-y divide-slate-100 border-y border-slate-100">
                {groups.map((group) => (
                    <li key={group.key} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_13rem_8rem] sm:items-center sm:gap-4">
                        <span className="font-medium text-slate-800">{group.name}</span>
                        <span className="text-slate-600">
                            {count(group.count)} {group.unit} × {formatInr(group.rate)}
                        </span>
                        <span className="font-semibold text-slate-900 sm:text-right">{money(group.cost)}</span>
                    </li>
                ))}
            </ul>
            <dl className="ml-auto max-w-md py-1.5">
                <TotalRow label="Total before GST" value={money(total)} strong />
                <TotalRow label="GST at 18%" value={money(gst)} />
                <TotalRow label="Estimated total with GST" value={money(total + gst)} strong />
            </dl>

            <div className={`grid gap-5 border-t border-slate-100 p-4 sm:p-5 ${channel === "all" ? "md:grid-cols-2" : ""}`}>
                {channel !== "email" ? (
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">WhatsApp (AiSensy)</h3>
                        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-slate-600">
                            <li>Only delivered messages are charged. Failed messages cost nothing.</li>
                            <li>Marketing templates cost {formatInr(rates.marketing)} per delivered message.</li>
                            <li>Utility, authentication, transactional, and OTP templates cost {formatInr(rates.utility)} per delivered message.</li>
                            <li>If a template has no known category, the marketing rate is used.</li>
                            <li>Each message is counted on the day it was delivered.</li>
                        </ul>
                        <References links={REFERENCES.whatsapp} />
                    </div>
                ) : null}
                {channel !== "whatsapp" ? (
                    <div>
                        <h3 className="text-sm font-semibold text-slate-900">Email (Zoho Campaigns)</h3>
                        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-slate-600">
                            <li>This uses Zoho's pay-as-you-go plan, where 1 credit sends 1 email to 1 contact.</li>
                            <li>Every sent email is counted, including emails to invalid addresses that bounce.</li>
                            {rates.email === DEFAULT_EMAIL_RATE ? (
                                <li>The rate comes from the 10,000-credit pack: ₹2,990 ÷ 10,000 = {formatInr(rates.email)} per email.</li>
                            ) : (
                                <li>The rate set for this dashboard is {formatInr(rates.email)} per email.</li>
                            )}
                            <li>Other Zoho credit packs have a different price per email.</li>
                            <li>Each email is counted on the day it was sent.</li>
                        </ul>
                        <References links={REFERENCES.email} />
                    </div>
                ) : null}
            </div>

            <div className="border-t border-slate-100 p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-slate-900">Why your invoice may differ</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-slate-600">
                    <li>Only campaigns stored in this dashboard are included. Subscription fees, live chat, and other messages outside these campaigns are left out.</li>
                    <li>The current India rates are applied to every period, including older campaigns.</li>
                    <li>The other totals on this page exclude GST. Amounts are rounded to two decimals.</li>
                    <li>
                        Estimates shown before a campaign is sent use its audience size. The WhatsApp list total can include those estimates, so it may be
                        higher than the total here.
                    </li>
                </ul>
            </div>
        </section>
    );
}

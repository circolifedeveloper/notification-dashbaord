const BRAND = "#72346b";
const INK = "#121212";
const MUTED = "#5b5b5b";
const LINE = "#e6e6e6";
const GREEN = "#047b12";
const RED = "#9a0606";
const AMBER = "#bb4a0a";

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function num(value) {
    return Number(value || 0).toLocaleString("en-IN");
}

function pct(part, whole) {
    const total = Number(whole) || 0;
    if (!total) return 0;
    return Math.round((Number(part || 0) / total) * 100);
}

function when(value) {
    if (!value) return "";
    return new Date(value).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function snippet(value, max = 220) {
    const clean = String(value || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    if (clean.length <= max) return clean;
    return `${clean.slice(0, max - 3)}...`;
}

function statusLabel(status) {
    const labels = { pending: "Pending", approved: "Approved", sent: "Sent", failed: "Failed", inProgress: "In progress", LIVE: "Active", SENT: "Sent", PAUSED: "Paused", STOPPED: "Stopped", INPROGRESS: "Active", SCHEDULED: "Scheduled", CANCELED: "Canceled" };
    return labels[status] || status || "";
}

function bar(segments, width = 220) {
    const positive = segments.filter((segment) => segment.value > 0);
    const total = positive.reduce((sum, segment) => sum + segment.value, 0);
    if (!total) {
        return `<table role="presentation" width="${width}" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td width="${width}" height="8" bgcolor="#eeeeee" style="font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
    }
    let used = 0;
    const cells = positive
        .map((segment, index) => {
            const px = index === positive.length - 1 ? Math.max(1, width - used) : Math.max(1, Math.round((segment.value / total) * width));
            used += px;
            return `<td width="${px}" height="8" bgcolor="${segment.color}" style="font-size:0;line-height:0;">&nbsp;</td>`;
        })
        .join("");
    return `<table role="presentation" width="${width}" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>${cells}</tr></table>`;
}

function metricCell(label, value, color) {
    return `<td width="25%" valign="top" style="padding:8px 6px 8px 0;">
      <div style="font-size:11px;line-height:14px;color:${MUTED};text-transform:uppercase;letter-spacing:0.4px;">${label}</div>
      <div style="font-size:18px;line-height:24px;font-weight:bold;color:${color};">${num(value)}</div>
    </td>`;
}

function kpi(label, value, detail, color) {
    return `<td width="50%" valign="top" style="padding:6px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#ffffff;border:1px solid ${LINE};">
        <tr><td style="padding:14px 16px;">
          <div style="font-size:11px;line-height:14px;color:${MUTED};text-transform:uppercase;letter-spacing:0.5px;">${label}</div>
          <div style="font-size:26px;line-height:32px;font-weight:bold;color:${INK};padding-top:4px;">${value}</div>
          <div style="font-size:12px;line-height:16px;color:${color};padding-top:2px;">${detail}</div>
        </td></tr>
      </table>
    </td>`;
}

function sectionTitle(title, subtitle) {
    return `<tr><td style="padding:28px 8px 8px;">
      <div style="font-size:18px;line-height:24px;font-weight:bold;color:${INK};">${title}</div>
      <div style="font-size:13px;line-height:18px;color:${MUTED};padding-top:2px;">${subtitle}</div>
    </td></tr>`;
}

function broadcastCard(item) {
    const targeted = Number(item.targeted) || 0;
    const delivered = Number(item.delivered) || 0;
    const failed = Number(item.failed) || 0;
    const skipped = Number(item.skippedNoToken) || 0;
    const rate = pct(delivered, targeted);
    return `<tr><td style="padding:8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#ffffff;border:1px solid ${LINE};">
        <tr><td style="padding:16px 18px;border-left:4px solid ${BRAND};">
          <div style="font-size:15px;line-height:21px;font-weight:bold;color:${INK};">${escapeHtml(item.title)}</div>
          <div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:2px;">${escapeHtml(statusLabel(item.status))}${item.at ? ` · ${escapeHtml(when(item.at))} IST` : ""}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:12px;"><tr>
            ${metricCell("Targeted", targeted, INK)}
            ${metricCell("Delivered", delivered, GREEN)}
            ${metricCell("Failed", failed, failed ? RED : MUTED)}
            ${metricCell("No token", skipped, MUTED)}
          </tr></table>
          <div style="padding-top:8px;">${bar([
              { value: delivered, color: "#059e17" },
              { value: failed, color: "#d90808" },
              { value: skipped, color: "#c8c8c8" },
          ])}</div>
          <div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:6px;">${rate}% of targeted people received this notification.</div>
        </td></tr>
      </table>
    </td></tr>`;
}

function reasonRows(failures, failedTotal) {
    if (!failures?.length) {
        return `<div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:8px;">No failure reasons stored for this template.</div>`;
    }
    const rows = failures
        .map((failure) => {
            const share = pct(failure.count, failedTotal);
            return `<tr>
              <td style="padding:5px 8px 5px 0;font-size:12px;line-height:17px;color:#494949;">
                ${failure.code ? `<span style="color:${MUTED};">${escapeHtml(failure.code)} · </span>` : ""}${escapeHtml(failure.reason)}
              </td>
              <td align="right" style="padding:5px 0;font-size:12px;line-height:17px;font-weight:bold;color:${RED};white-space:nowrap;">${num(failure.count)} · ${share}%</td>
            </tr>`;
        })
        .join("");
    return `<div style="font-size:12px;line-height:16px;font-weight:bold;color:${INK};padding-top:12px;">Why messages failed</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows}</table>`;
}

function emailCard(item) {
    const delivered = Number(item.delivered) || 0;
    const failed = Number(item.failed) || 0;
    const subject = snippet(item.subject, 180);
    return `<tr><td style="padding:8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#ffffff;border:1px solid ${LINE};">
        <tr><td style="padding:16px 18px;border-left:4px solid #0284c7;">
          <div style="font-size:15px;line-height:21px;font-weight:bold;color:${INK};">${escapeHtml(item.title)}</div>
          <div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:2px;">
            ${item.subject ? `${escapeHtml(item.subject)} · ` : ""}${escapeHtml(statusLabel(item.status))}${item.at ? ` · ${escapeHtml(when(item.at))} IST` : ""}
          </div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:12px;"><tr>
            ${metricCell("Sent", item.sent, "#0052aa")}
            ${metricCell("Delivered", delivered, GREEN)}
            ${metricCell("Opened", item.opened, BRAND)}
            ${metricCell("Failed", failed, failed ? RED : MUTED)}
          </tr></table>
          <div style="padding-top:8px;">${bar([
              { value: delivered, color: "#059e17" },
              { value: failed, color: "#d90808" },
          ])}</div>
          <div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:6px;">Green is delivered. Red is bounced or failed. These are Zoho Campaigns counts.</div>
          ${reasonRows(item.failures, failed).replace("Why messages failed", "Why emails failed").replace("No failure reasons stored for this template.", "No failure reasons stored for this campaign.")}
          ${
              subject
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:12px;background:#eef6fb;">
              <tr><td style="padding:12px 14px;">
                <div style="font-size:11px;line-height:14px;font-weight:bold;color:${MUTED};text-transform:uppercase;letter-spacing:0.4px;">Subject</div>
                <div style="font-size:13px;line-height:19px;color:${INK};padding-top:4px;">${escapeHtml(subject)}</div>
              </td></tr>
            </table>`
                  : ""
          }
        </td></tr>
      </table>
    </td></tr>`;
}

function whatsappCard(item) {
    const delivered = Number(item.delivered) || 0;
    const failed = Number(item.failed) || 0;
    const body = snippet(item.templateBody);
    return `<tr><td style="padding:8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#ffffff;border:1px solid ${LINE};">
        <tr><td style="padding:16px 18px;border-left:4px solid #25D366;">
          <div style="font-size:15px;line-height:21px;font-weight:bold;color:${INK};">${escapeHtml(item.title)}</div>
          <div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:2px;">
            ${item.templateName ? `Template ${escapeHtml(item.templateName)} · ` : ""}${escapeHtml(statusLabel(item.status))}${item.at ? ` · ${escapeHtml(when(item.at))} IST` : ""}
          </div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:12px;"><tr>
            ${metricCell("Sent", item.sent, "#0052aa")}
            ${metricCell("Delivered", delivered, GREEN)}
            ${metricCell("Read", item.read, BRAND)}
            ${metricCell("Failed", failed, failed ? RED : MUTED)}
          </tr></table>
          <div style="padding-top:8px;">${bar([
              { value: delivered, color: "#059e17" },
              { value: failed, color: "#d90808" },
          ])}</div>
          <div style="font-size:12px;line-height:18px;color:${MUTED};padding-top:6px;">Green is delivered. Red is failed. These are separate WhatsApp counts.</div>
          ${reasonRows(item.failures, failed)}
          ${
              body
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:12px;background:#efeae2;">
              <tr><td style="padding:12px 14px;">
                <div style="font-size:11px;line-height:14px;font-weight:bold;color:${MUTED};text-transform:uppercase;letter-spacing:0.4px;">Template sent</div>
                <div style="font-size:13px;line-height:19px;color:${INK};padding-top:4px;">${escapeHtml(body)}</div>
                ${item.templateFooter ? `<div style="font-size:11px;line-height:16px;color:${MUTED};padding-top:6px;">${escapeHtml(item.templateFooter)}</div>` : ""}
              </td></tr>
            </table>`
                  : ""
          }
        </td></tr>
      </table>
    </td></tr>`;
}

function simpleList(items, empty) {
    if (!items?.length) return `<tr><td style="padding:4px 8px 8px;font-size:13px;color:${MUTED};">${empty}</td></tr>`;
    return items
        .map(
            (item) => `<tr><td style="padding:4px 8px;font-size:13px;line-height:18px;color:${INK};">
        · ${escapeHtml(item.title)}${item.at ? ` <span style="color:${MUTED};">· ${escapeHtml(when(item.at))} IST</span>` : ""}
      </td></tr>`
        )
        .join("");
}

export function weeklyReportHtml({ name, report, calendarUrl }) {
    const app = report.broadcasts;
    const whatsapp = report.whatsapp;
    const email = report.email || { campaigns: 0, sent: 0, delivered: 0, opened: 0, failed: 0, items: [] };
    const deliveryRate = pct(app.delivered, app.targeted);
    const attention = [
        ...(whatsapp.items || []).filter((item) => item.failed > 0 && item.failed >= item.delivered).map((item) => ({ ...item, channel: "WhatsApp" })),
        ...(email.items || []).filter((item) => item.failed > 0 && item.failed >= item.delivered).map((item) => ({ ...item, channel: "Email" })),
    ].slice(0, 5);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Circo Cast weekly report</title>
</head>
<body style="margin:0;padding:0;background:#f4f1f3;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f4f1f3;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="640" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:640px;">
        <tr><td bgcolor="${BRAND}" style="padding:28px 28px 22px;background:${BRAND};">
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.2px;text-transform:uppercase;color:#f6edf5;">Circo Cast · a Circolife product</div>
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:32px;font-weight:bold;color:#ffffff;padding-top:6px;">Weekly performance report</div>
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#f6edf5;padding-top:6px;">${escapeHtml(report.label)}</div>
        </td></tr>
        <tr><td style="padding:20px 20px 0;font-family:Arial,Helvetica,sans-serif;">
          <div style="font-size:15px;line-height:22px;color:${INK};">Hello ${escapeHtml(name)},</div>
          <div style="font-size:14px;line-height:21px;color:${MUTED};padding-top:6px;">This report covers in-app notifications, WhatsApp templates, and Zoho email campaigns for the week. Counts below are the exact totals. Each card shows delivery, failure, and why messages failed.</div>
        </td></tr>
        <tr><td style="padding:16px 14px 0;font-family:Arial,Helvetica,sans-serif;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
            <tr>
              ${kpi("App delivery", `${deliveryRate}%`, `${num(app.delivered)} of ${num(app.targeted)} targeted`, GREEN)}
              ${kpi("App broadcasts", num(app.sent), `${num(app.created)} created · ${num(app.failed)} failed to send`, INK)}
            </tr>
            <tr>
              ${kpi("WhatsApp delivered", num(whatsapp.delivered), `${num(whatsapp.read)} read · ${num(whatsapp.campaigns)} campaigns`, GREEN)}
              ${kpi("WhatsApp failed", num(whatsapp.failed), `${num(whatsapp.sent)} marked sent by WhatsApp`, whatsapp.failed ? RED : GREEN)}
            </tr>
            <tr>
              ${kpi("Email delivered", num(email.delivered), `${num(email.opened)} opened · ${num(email.campaigns)} campaigns`, GREEN)}
              ${kpi("Email failed", num(email.failed), `${num(email.sent)} marked sent by Zoho`, email.failed ? RED : GREEN)}
            </tr>
          </table>
        </td></tr>
        ${
            attention.length
                ? `<tr><td style="padding:18px 22px 0;font-family:Arial,Helvetica,sans-serif;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#fbe6e6;border:1px solid #ee8d8d;">
              <tr><td style="padding:14px 16px;">
                <div style="font-size:13px;line-height:18px;font-weight:bold;color:${RED};">Needs attention</div>
                <div style="font-size:13px;line-height:19px;color:#494949;padding-top:4px;">${attention
                    .map((item) => `${escapeHtml(item.channel)} · ${escapeHtml(item.title)}: ${num(item.failed)} failed, ${num(item.delivered)} delivered`)
                    .join("<br>")}</div>
              </td></tr>
            </table>
          </td></tr>`
                : ""
        }
        ${sectionTitle("In-app notifications", `${num(app.sent)} sent this week. ${num(app.scheduled)} still scheduled. ${num(app.failed)} failed before delivery.`)}
        ${(app.sentItems || []).length ? app.sentItems.map(broadcastCard).join("") : `<tr><td style="padding:8px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTED};">No in-app broadcast was sent this week.</td></tr>`}
        ${(app.scheduledItems || []).length ? `<tr><td style="padding:12px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;color:${AMBER};">Still scheduled</td></tr>${simpleList(app.scheduledItems, "")}` : ""}
        ${(app.failedItems || []).length ? `<tr><td style="padding:12px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;color:${RED};">Failed to send</td></tr>${simpleList(app.failedItems, "")}` : ""}
        ${sectionTitle("WhatsApp templates", "Each campaign includes the template that was sent, delivery counts, and the top failure reasons.")}
        ${(whatsapp.items || []).length ? whatsapp.items.map(whatsappCard).join("") : `<tr><td style="padding:8px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTED};">No WhatsApp campaign fell in this week.</td></tr>`}
        ${sectionTitle("Email campaigns", "Each campaign includes the subject, delivery counts, and the top bounce or failure reasons.")}
        ${(email.items || []).length ? email.items.map(emailCard).join("") : `<tr><td style="padding:8px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:${MUTED};">No email campaign fell in this week.</td></tr>`}
        <tr><td align="center" style="padding:28px 16px 8px;font-family:Arial,Helvetica,sans-serif;">
          ${
              calendarUrl
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td bgcolor="${BRAND}" style="background:${BRAND};">
              <a href="${escapeHtml(calendarUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;line-height:18px;font-weight:bold;color:#ffffff;text-decoration:none;">Open the calendar</a>
            </td></tr></table>`
                  : ""
          }
        </td></tr>
        <tr><td style="padding:8px 24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:${MUTED};text-align:center;">
          Sent to active Circo Cast users. Phone numbers and email addresses are not included.<br>Circo Cast · a Circolife product
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function weeklyReportText({ name, report }) {
    const app = report.broadcasts;
    const whatsapp = report.whatsapp;
    const email = report.email || { campaigns: 0, sent: 0, delivered: 0, opened: 0, failed: 0, items: [] };
    const lines = [
        `Circo Cast weekly performance report`,
        `A Circolife product`,
        report.label,
        ``,
        `Hello ${name},`,
        ``,
        `In-app: ${app.sent} sent, ${app.delivered} delivered of ${app.targeted} targeted (${pct(app.delivered, app.targeted)}%).`,
        `Created ${app.created}. Failed to send ${app.failed}. Still scheduled ${app.scheduled}.`,
        ``,
    ];
    for (const item of app.sentItems || []) {
        lines.push(`- ${item.title}: targeted ${item.targeted}, delivered ${item.delivered}, failed ${item.failed}, no token ${item.skippedNoToken}`);
    }
    lines.push(``, `WhatsApp: ${whatsapp.campaigns} campaigns, sent ${whatsapp.sent}, delivered ${whatsapp.delivered}, read ${whatsapp.read}, failed ${whatsapp.failed}.`, ``);
    for (const item of whatsapp.items || []) {
        lines.push(`- ${item.title} (${item.templateName || "template"})`);
        lines.push(`  Sent ${item.sent}, delivered ${item.delivered}, read ${item.read}, failed ${item.failed}`);
        for (const failure of item.failures || []) {
            lines.push(`  ${failure.code ? `${failure.code} ` : ""}${failure.reason}: ${failure.count}`);
        }
        if (item.templateBody) lines.push(`  Template: ${snippet(item.templateBody, 180)}`);
    }
    lines.push(``, `Email: ${email.campaigns} campaigns, sent ${email.sent}, delivered ${email.delivered}, opened ${email.opened}, failed ${email.failed}.`, ``);
    for (const item of email.items || []) {
        lines.push(`- ${item.title}${item.subject ? ` (${item.subject})` : ""}`);
        lines.push(`  Sent ${item.sent}, delivered ${item.delivered}, opened ${item.opened}, failed ${item.failed}`);
        for (const failure of item.failures || []) {
            lines.push(`  ${failure.code ? `${failure.code} ` : ""}${failure.reason}: ${failure.count}`);
        }
    }
    return lines.join("\n");
}

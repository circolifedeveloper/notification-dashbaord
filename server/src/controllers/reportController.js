import { buildWeeklyReport, emailWeeklyReport } from "../services/weeklyReportService.js";

export async function weekly(req, res) {
    const data = await buildWeeklyReport(req.query.week);
    res.json({ success: true, data });
}

export async function sendWeekly(req, res) {
    const result = await emailWeeklyReport(req.body?.week);
    const message = result.mailed
        ? `Weekly report emailed to ${result.recipients} ${result.recipients === 1 ? "person" : "people"}`
        : "Mailer is not configured, so the report was not emailed";
    res.json({ success: true, message, data: result });
}

import { monthEvents } from "../services/calendarService.js";

export async function month(req, res) {
    const data = await monthEvents(req.query.month);
    res.json({ success: true, data });
}

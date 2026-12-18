import * as ruleService from "../services/ruleService.js";
import { assertObjectId } from "../utils/validation.js";

export async function create(req, res) {
    const rule = await ruleService.createRule(req.user, req.body);
    res.status(201).json({ success: true, message: "Rule submitted for approval", data: rule });
}

export async function list(req, res) {
    const data = await ruleService.listRules(req.user, req.query);
    res.json({ success: true, data });
}

export async function detail(req, res) {
    const data = await ruleService.getRule(assertObjectId(req.params.id));
    res.json({ success: true, data });
}

export async function update(req, res) {
    const data = await ruleService.updateRule(req.user, assertObjectId(req.params.id), req.body);
    res.json({ success: true, message: "Rule updated and sent for approval", data });
}

export async function approve(req, res) {
    const data = await ruleService.approveRule(req.user, assertObjectId(req.params.id), req.body?.note);
    res.json({ success: true, message: "Rule approved", data });
}

export async function pause(req, res) {
    const data = await ruleService.pauseRule(req.user, assertObjectId(req.params.id));
    res.json({ success: true, message: "Rule paused", data });
}

export async function resume(req, res) {
    const data = await ruleService.resumeRule(req.user, assertObjectId(req.params.id));
    res.json({ success: true, message: "Rule resumed", data });
}

export async function runOnce(req, res) {
    const data = await ruleService.runRuleOnce(req.user, assertObjectId(req.params.id));
    const published = ruleService.ruleJobPublished(data);
    let message = "Run queued; it will publish when RabbitMQ is available";
    if (data?.status === "created") message = "Ran now; notification is sending";
    else if (data?.status === "skipped") message = data.skipReason || "Run skipped";
    else if (data?.status === "failed") message = data.error || "Run failed";
    else if (published) message = "Evaluate job published; waiting for the worker";
    res.json({ success: true, message, data });
}

export async function runs(req, res) {
    const data = await ruleService.listRuleRuns(assertObjectId(req.params.id), req.query);
    res.json({ success: true, data });
}

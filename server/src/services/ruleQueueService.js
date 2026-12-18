/**
 * Rule evaluate job contract for the other repo (data plane).
 *
 * This dashboard publishes only. It never consumes `ruleEvaluateQueue`
 * and never inserts broadcasts from a rule.
 *
 * Exchange: notifications (topic)
 * Queue:    ruleEvaluateQueue (durable)
 * Routing:  notification.rule.evaluate
 *
 * Payload v1:
 * {
 *   v: 1,
 *   ruleId: string,
 *   runId: string,
 *   idempotencyKey: string,
 *   triggeredAt: ISO string,
 *   reason: "schedule" | "manual"
 * }
 *
 * Consumer should: load notificationrules by ruleId, set ruleruns.status
 * to running, evaluate audience + conditions, insert broadcasts with
 * status pending and source.type "rule", then set the run to created,
 * skipped, or failed. See docs/rule-evaluate-consumer.md.
 */
import env from "../config/env.js";
import { connectRabbit } from "./rabbitmqService.js";

export async function publishRuleEvaluate(payload) {
    const ch = await connectRabbit();
    const body = Buffer.from(JSON.stringify(payload));
    const ok = ch.publish(env.rabbit.exchange, env.rabbit.ruleRoutingKey, body, {
        persistent: true,
        contentType: "application/json",
        messageId: payload.runId,
        timestamp: Date.now(),
    });
    if (!ok) await new Promise((resolve) => ch.once("drain", resolve));
    await ch.waitForConfirms();
}

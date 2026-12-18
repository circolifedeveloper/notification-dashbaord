/**
 * Builds the per-user notification document and the `inAppQueue` message in the
 * shape NotificationEngine already consumes (see its parseMessage / FCM sender).
 * Mongo `notifications` match Common-Models: imageUrl, button { label, screen|url }, content[].
 */
import mongoose from "mongoose";
import { DEFAULT_SCREEN } from "../constants.js";

const toStr = (value) => (value == null ? "" : String(value));

function tapScreen(screen) {
    const value = typeof screen === "string" ? screen.trim() : "";
    return value || DEFAULT_SCREEN;
}

function buttonPayload(item, fallbackScreen) {
    if (!item) return undefined;
    const button = { label: item.label || "Open" };
    if (item.iosUrl && item.url) {
        button.url = item.url;
        button.iosUrl = item.iosUrl;
        return button;
    }
    if (item.url) button.url = item.url;
    else button.screen = item.screen || fallbackScreen;
    return button;
}

export function broadcastExtras(content = [], screen) {
    const fallback = tapScreen(screen);
    const image = content.find((item) => item.type === "image");
    const countdown = content.find((item) => item.type === "countdown");
    const buttons = content
        .filter((item) => item.type === "button")
        .map((item) => buttonPayload(item, fallback))
        .filter(Boolean);

    const button = buttons[0] || { label: "Open", screen: fallback };

    return {
        imageUrl: image?.url,
        button,
        countdown: countdown ? { label: countdown.label || "Ends in", endsAt: countdown.endsAt } : undefined,
        buttons: buttons.length ? buttons : [button],
        screen: fallback,
    };
}

const NOTIFICATION_CONTENT_FIELDS = ["type", "url", "thumbnailUrl", "fileName", "mimeType", "label", "screen", "iosUrl", "endsAt"];

function contentItemFromSource(item) {
    if (!item || item.type === "text") return null;
    const source = { ...item, type: item.type === "link" ? "button" : item.type };
    return Object.fromEntries(
        NOTIFICATION_CONTENT_FIELDS.filter((field) => source[field] != null && source[field] !== "").map((field) => [
            field,
            source[field],
        ])
    );
}

/**
 * Content stored on the user's notification: images, buttons (with screen or url), countdown.
 */
export function notificationContent(content = [], extras = {}) {
    const items = (Array.isArray(content) ? content : []).map(contentItemFromSource).filter(Boolean);
    const hasButton = items.some((item) => item.type === "button");
    if (!hasButton && extras.button) {
        items.push({
            type: "button",
            label: extras.button.label || "Open",
            ...(extras.button.url ? { url: extras.button.url } : {}),
            ...(extras.button.iosUrl ? { iosUrl: extras.button.iosUrl } : {}),
            ...(extras.button.screen ? { screen: extras.button.screen } : {}),
        });
    }
    return items.length ? items : undefined;
}

/**
 * Raw document for the existing `notifications` collection, with the same fields Mongoose
 * writes for Common-Models/notificationModel.js. Undefined keys are left out because the
 * native driver would store them as null.
 */
export function buildNotificationDoc(broadcast, user, customerId, now = new Date()) {
    const extras = broadcastExtras(broadcast.content || [], broadcast.screen);
    const content = notificationContent(broadcast.content, extras);
    return {
        _id: new mongoose.Types.ObjectId(),
        userId: user._id,
        title: broadcast.title,
        ...(extras.imageUrl ? { imageUrl: extras.imageUrl } : {}),
        ...(extras.button ? { button: extras.button } : {}),
        ...(extras.countdown ? { countdown: extras.countdown } : {}),
        ...(customerId ? { customerId } : {}),
        notificationId: user.notificationId.trim(),
        category: broadcast.category,
        subCategory: broadcast.subCategory,
        isRead: false,
        body: broadcast.body,
        visibility: true,
        ...(content ? { content } : {}),
        createdAt: now,
        updatedAt: now,
        __v: 0,
    };
}

/**
 * Queue body NotificationEngine parseMessage reads.
 * FCM token order there: recipience → notificationId → token → fcmToken → fcm.token
 * (users.notificationId is the device token; engine sends with token: notification.notificationId).
 */
export function buildQueueMessage(notification, broadcast, extras) {
    const content = notification.content || broadcast.content || [];
    const screen = extras.screen || extras.button?.screen || broadcast.screen || DEFAULT_SCREEN;
    const token = toStr(notification.notificationId);

    return {
        ...notification,
        notificationType: "inAppQueue",
        category: toStr(broadcast.category).toLowerCase(),
        screen,
        recipience: token,
        notificationId: token,
        content,
        imageUrl: extras.imageUrl,
        button: extras.button,
        countdown: extras.countdown,
        buttons: extras.buttons,
    };
}

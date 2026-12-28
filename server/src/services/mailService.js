import nodemailer from "nodemailer";
import env from "../config/env.js";
import { weeklyReportHtml, weeklyReportText } from "./weeklyReportEmail.js";

let transporter;

function getTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: env.mailer.host,
            port: env.mailer.port,
            secure: true,
            auth: { user: env.mailer.user, pass: env.mailer.pass },
        });
    }
    return transporter;
}

function otpEmailHtml(name, otp) {
    return `
    <div style="font-family: Arial, sans-serif; padding: 24px; max-width: 480px; margin: auto; background: #f8fafc; border-radius: 12px;">
      <h2 style="color: #0f172a; margin: 0 0 8px;">Circo Cast</h2>
      <p style="color: #475569; font-size: 13px; margin: 0 0 12px;">A Circolife product</p>
      <p style="color: #475569; font-size: 15px;">Hi ${name}, use this one-time password to sign in:</p>
      <p style="font-size: 32px; letter-spacing: 8px; font-weight: bold; color: #0f172a; background: #e0f2fe; padding: 12px 20px; border-radius: 8px; text-align: center;">${otp}</p>
      <p style="color: #64748b; font-size: 13px;">This code expires in 5 minutes. If you did not request it, you can ignore this email.</p>
    </div>`;
}

export async function sendWeeklyReportEmail({ to, name, report }) {
    if (!env.mailer.user || !env.mailer.pass) {
        if (env.isProduction) throw new Error("Mailer is not configured");
        return;
    }

    const calendarUrl = env.clientOrigins[0] ? `${env.clientOrigins[0].replace(/\/$/, "")}/calendar` : "";
    await getTransporter().sendMail({
        from: `"Circo Cast" <${env.mailer.from}>`,
        to,
        subject: `Circo Cast weekly report · ${report.label}`,
        text: weeklyReportText({ name, report }),
        html: weeklyReportHtml({ name, report, calendarUrl }),
    });
}

export async function sendOtpEmail({ to, name, otp }) {
    if (!env.mailer.user || !env.mailer.pass) {
        if (env.isProduction) throw new Error("Mailer is not configured");
        console.warn(`[Mail] MAILER_USER/MAILER_PASS not set. Development OTP for ${to}: ${otp}`);
        return;
    }

    await getTransporter().sendMail({
        from: `"Circo Cast" <${env.mailer.from}>`,
        to,
        subject: "Your Circo Cast login code",
        text: `Your Circo Cast login code is ${otp}. It expires in 5 minutes. Circo Cast is a Circolife product.`,
        html: otpEmailHtml(name, otp),
    });
}

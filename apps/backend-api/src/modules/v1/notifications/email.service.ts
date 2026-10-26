import nodemailer from "nodemailer";
import { env } from "../../../config/env";

type EmailContent = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

function smtpConfig() {
  if (!env.SMTP_HOST || !env.SMTP_USERNAME || !env.SMTP_PASSWORD) {
    throw new Error("SMTP is not configured");
  }

  const password = env.SMTP_HOST.toLowerCase() === "smtp.gmail.com"
    ? env.SMTP_PASSWORD.replace(/\s+/g, "")
    : env.SMTP_PASSWORD;

  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USERNAME,
      pass: password,
    },
  };
}

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function mailTransporter() {
  transporter ??= nodemailer.createTransport(smtpConfig());
  return transporter;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function emailLayout(title: string, body: string, actionLabel?: string, actionUrl?: string) {
  const action = actionLabel && actionUrl
    ? `<p style="margin:28px 0"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#a52823;color:#fff;text-decoration:none;font-weight:700">${escapeHtml(actionLabel)}</a></p>`
    : "";

  return `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#222"><div style="max-width:600px;margin:0 auto;padding:32px 20px"><div style="background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:32px"><p style="margin:0 0 8px;color:#a52823;font-size:12px;font-weight:700;text-transform:uppercase">Dexa Nigeria</p><h1 style="margin:0 0 18px;font-size:26px;color:#002855">${escapeHtml(title)}</h1>${body}${action}<p style="margin:28px 0 0;color:#667085;font-size:13px;line-height:1.6">If you did not request this email, you can safely ignore it.</p></div></div></body></html>`;
}

export async function sendEmail(content: EmailContent) {
  await mailTransporter().sendMail({
    from: env.SMTP_FROM ?? `Dexa Nigeria <${env.SMTP_USERNAME}>`,
    ...content,
  });
}

export async function verifySmtpConnection() {
  await mailTransporter().verify();
}

export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
}) {
  const name = escapeHtml(input.name);
  await sendEmail({
    to: input.to,
    subject: "Reset your Dexa Nigeria password",
    text: `Hello ${input.name}, reset your password using this link: ${input.resetUrl}. This link expires in 30 minutes.`,
    html: emailLayout(
      "Reset your password",
      `<p style="line-height:1.7">Hello ${name},</p><p style="line-height:1.7">We received a request to reset your password. This link expires in 30 minutes.</p>`,
      "Reset password",
      input.resetUrl,
    ),
  });
}

export async function sendEmailVerification(input: {
  to: string;
  name: string;
  verificationUrl: string;
}) {
  const name = escapeHtml(input.name);
  await sendEmail({
    to: input.to,
    subject: "Verify your Dexa Nigeria email",
    text: `Hello ${input.name}, verify your email using this link: ${input.verificationUrl}. This link expires in 24 hours.`,
    html: emailLayout(
      "Verify your email",
      `<p style="line-height:1.7">Hello ${name},</p><p style="line-height:1.7">Thanks for registering. Verify your email address to activate password sign-in. This link expires in 24 hours.</p>`,
      "Verify email",
      input.verificationUrl,
    ),
  });
}

export async function sendStaffInvitationEmail(input: {
  to: string;
  name: string;
  acceptUrl: string;
  expiresAt: Date;
}) {
  const name = escapeHtml(input.name);
  const expires = input.expiresAt.toUTCString();
  await sendEmail({
    to: input.to,
    subject: "You're invited to the Dexa Nigeria dashboard",
    text: `Hello ${input.name}, you have been invited to the Dexa Nigeria dashboard. Accept the invitation using this link: ${input.acceptUrl}. This link expires on ${expires}.`,
    html: emailLayout(
      "Accept your invitation",
      `<p style="line-height:1.7">Hello ${name},</p><p style="line-height:1.7">You have been invited to the Dexa Nigeria dashboard. Accept the invitation to set up your access. This link expires on ${escapeHtml(expires)}.</p>`,
      "Accept invitation",
      input.acceptUrl,
    ),
  });
}

export async function notifyUser(input: {
  to: string;
  subject: string;
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
}) {
  await sendEmail({
    to: input.to,
    subject: input.subject,
    text: `${input.title}\n\n${input.message}${input.actionUrl ? `\n\n${input.actionUrl}` : ""}`,
    html: emailLayout(
      input.title,
      `<p style="line-height:1.7">${escapeHtml(input.message)}</p>`,
      input.actionLabel,
      input.actionUrl,
    ),
  });
}

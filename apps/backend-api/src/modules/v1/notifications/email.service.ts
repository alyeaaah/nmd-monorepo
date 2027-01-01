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

  return `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#222"><div style="max-width:600px;margin:0 auto;padding:32px 20px"><div style="background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:32px"><p style="margin:0 0 8px;color:#a52823;font-size:12px;font-weight:700;text-transform:uppercase">NMDC Feed</p><h1 style="margin:0 0 18px;font-size:26px;color:#002855">${escapeHtml(title)}</h1>${body}${action}<p style="margin:28px 0 0;color:#667085;font-size:13px;line-height:1.6">If you did not request this email, you can safely ignore it.</p></div></div></body></html>`;
}

export async function sendEmail(content: EmailContent) {
  await mailTransporter().sendMail({
    from: env.SMTP_FROM ?? `NMDC Feed <${env.SMTP_USERNAME}>`,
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
    subject: "Reset your NMDC password",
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
    subject: "Verify your NMDC email",
    text: `Hello ${input.name}, verify your email using this link: ${input.verificationUrl}. This link expires in 24 hours.`,
    html: emailLayout(
      "Verify your email",
      `<p style="line-height:1.7">Hello ${name},</p><p style="line-height:1.7">Thanks for registering. Verify your email address to activate password sign-in. This link expires in 24 hours.</p>`,
      "Verify email",
      input.verificationUrl,
    ),
  });
}

/** "an Admin", "a Content Editor". */
function withArticle(roleLabel: string) {
  return /^[aeiou]/i.test(roleLabel) ? `an ${roleLabel}` : `a ${roleLabel}`;
}

/** "Content editor" -> "Content Editor", for the Title Case heading. */
function titleCase(value: string) {
  return value.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
}

/**
 * CMS staff invitation, following the "You Have Been Added" design. Table
 * layout and inline styles only, so it renders the same in Gmail/Outlook.
 */
export function staffInvitationEmailContent(input: {
  to: string;
  name: string;
  roleLabel: string;
  setupUrl: string;
  expiresAt: Date;
}) {
  const role = input.roleLabel.trim() || "Staff Member";
  const heading = `You Have Been Added As ${titleCase(withArticle(role))} At NMDC CMS`;
  const expires = input.expiresAt.toUTCString();
  const text = [
    "NMDC Feed",
    "",
    heading,
    "",
    `Hi ${input.name},`,
    "",
    `Congratulations, you have registered as ${withArticle(role)}.`,
    "Following are the details of your account information:",
    `Email: ${input.to}`,
    "",
    `Set up your password: ${input.setupUrl}`,
    `This link expires on ${expires}.`,
    "",
    "Thank You,",
    "NMDC Feed",
  ].join("\n");

  const font = "Raleway,Poppins,Arial,Helvetica,sans-serif";
  const body = "font-size:16px;line-height:1.6;color:#4b5563;margin:0";
  const setupUrl = escapeHtml(input.setupUrl);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;font-family:${font}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#f8f9fb;border-radius:24px">
<tr><td style="padding:56px 40px 48px;font-family:${font}">
<p style="margin:0 0 28px;font-size:40px;line-height:1.15;font-weight:600;color:#9b2c26">NMDC Feed</p>
<p style="margin:0 0 20px;font-size:20px;line-height:1.4;font-weight:700;color:#4b5563">${escapeHtml(heading)}</p>
<p style="${body};margin-bottom:24px">Hi ${escapeHtml(input.name)},</p>
<p style="${body}">Congratulations, you have registered as ${escapeHtml(withArticle(role))}<br>Following are the details of your account information:<br>Email: ${escapeHtml(input.to)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0">
<tr><td style="border-radius:999px;background:#9b2c26">
<a href="${setupUrl}" style="display:inline-block;padding:12px 28px;border-radius:999px;background:#9b2c26;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;font-family:${font}">Set Up Password</a>
</td></tr>
</table>
<p style="${body};margin-bottom:12px">If the button does not work, you can copy link below to your browser.</p>
<p style="margin:0 0 24px;font-size:16px;line-height:1.5;word-break:break-all"><a href="${setupUrl}" style="color:#1f7ccf;text-decoration:none">${setupUrl}</a></p>
<p style="${body}">Thank You,<br>NMDC Feed</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return {
    subject: `You have been added as ${withArticle(role)} at NMDC CMS`,
    text,
    html,
  };
}

export async function sendStaffInvitationEmail(input: {
  to: string;
  name: string;
  roleLabel: string;
  acceptUrl: string;
  expiresAt: Date;
}) {
  await sendEmail({
    to: input.to,
    ...staffInvitationEmailContent({
      to: input.to,
      name: input.name,
      roleLabel: input.roleLabel,
      setupUrl: input.acceptUrl,
      expiresAt: input.expiresAt,
    }),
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

// Contact delivery uses the same SMTP settings and escaping conventions, with
// a dedicated bounded transport so a worker invocation cannot hang indefinitely.
export type NewsroomContactMail = {
  to: string;
  messageId: string;
  submissionId: string;
  topic: string;
  fullName: string;
  organization: string | null;
  email: string;
  message: string;
  articleUrl: string | null;
};

export async function sendNewsroomContactEmail(input: NewsroomContactMail): Promise<void> {
  const transport = nodemailer.createTransport({
    ...smtpConfig(),
    connectionTimeout: 4_000,
    greetingTimeout: 4_000,
    socketTimeout: 8_000,
    logger: false,
    debug: false,
  });
  const rows = [
    ["Submission", input.submissionId],
    ["Topic", input.topic],
    ["Name", input.fullName],
    ["Organization", input.organization ?? "—"],
    ["Email", input.email],
    ["Article", input.articleUrl ?? "—"],
  ];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const info = await Promise.race([
      transport.sendMail({
        from: env.SMTP_FROM ?? `NMDC Feed <${env.SMTP_USERNAME}>`,
        to: input.to,
        messageId: input.messageId,
        subject: `NMDC newsroom feedback #${input.submissionId}`,
        text: rows.map(([label,value])=>`${label}: ${value}`).join("\n") + "\n\nMessage:\n" + input.message,
        html: emailLayout("Newsroom feedback", rows.map(([label,value])=>`<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`).join("") +
          `<p><strong>Message:</strong></p><p>${escapeHtml(input.message).replace(/\r?\n/g,"<br>")}</p>`),
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error("Contact SMTP deadline exceeded"), { code: "DELIVERY_DEADLINE" })), 18_000);
      }),
    ]);
    // One intended recipient only; SMTP acceptance is not inbox delivery.
    if (!Array.isArray(info.accepted) || !info.accepted.some((a:string)=>a.toLowerCase()===input.to.toLowerCase())) {
      throw Object.assign(new Error("SMTP did not confirm intended recipient"), { code: "UNCONFIRMED_ACCEPTANCE" });
    }
  } finally {
    if (timer) clearTimeout(timer);
    try { transport.close(); } catch { /* Never mask the send outcome. */ }
  }
}

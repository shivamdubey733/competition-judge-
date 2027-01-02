import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

export const DEFAULT_APP_URL = 'https://competition-judge-nu.vercel.app';

export function getAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return DEFAULT_APP_URL;
}

export function getAppLoginUrl(): string {
  return `${getAppUrl()}/login`;
}

function getHeaderImageUrl(): string {
  return `${getAppUrl()}/email-header.jpg`;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOtpSecret(): string {
  return process.env.SESSION_SECRET || 'competition-judge-dev-secret-change-in-production-2026';
}

export function hashOtpCode(challengeId: string, code: string): string {
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${challengeId}:${code}`)
    .digest('hex');
}

export function verifyOtpHash(challengeId: string, code: string, storedHash: string): boolean {
  const expected = hashOtpCode(challengeId, code);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [name, domain] = parts;
  if (name.length <= 2) return `${name[0] || '*'}***@${domain}`;
  return `${name.slice(0, 2)}${'*'.repeat(Math.min(6, name.length - 2))}@${domain}`;
}

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.SMTP_EMAIL?.trim() &&
      process.env.SMTP_APP_PASSWORD?.replace(/\s+/g, '')
  );
}

function getTransporter() {
  const smtpEmail = process.env.SMTP_EMAIL?.trim();
  const smtpAppPassword = process.env.SMTP_APP_PASSWORD?.replace(/\s+/g, '');

  if (!smtpEmail || !smtpAppPassword) {
    throw new Error(
      'Email service is not configured. Set SMTP_EMAIL and SMTP_APP_PASSWORD in your environment variables.'
    );
  }

  return {
    smtpEmail,
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: smtpEmail,
        pass: smtpAppPassword,
      },
    }),
  };
}

/**
 * Shared branded HTML email shell with professional header banner & footer.
 */
function buildBrandedEmailHtml(params: {
  preheader: string;
  bodyHtml: string;
  footerNoteHtml?: string;
}): string {
  const appUrl = getAppUrl();
  const displayDomain = appUrl.replace(/^https?:\/\//i, '');
  const headerImg = getHeaderImageUrl();
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <title>COMPETITION JUDGE – Smart Evaluation System</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <!-- Hidden Preheader -->
  <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; mso-hide: all;">
    ${escapeHtml(params.preheader)}
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);">
          <!-- Header Banner Image -->
          <tr>
            <td style="background-color: #0f172a; padding: 0; text-align: center; line-height: 0;">
              <a href="${appUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration: none; display: block;">
                <img
                  src="${headerImg}"
                  alt="COMPETITION JUDGE – Smart Evaluation System"
                  width="560"
                  style="display: block; width: 100%; max-width: 560px; height: auto; border: 0; outline: none; background-color: #0f172a; color: #ffffff; font-size: 18px; font-weight: 800; line-height: 60px;"
                />
              </a>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 28px 28px 24px 28px; background-color: #ffffff;">
              ${params.bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px 28px; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: 800; color: #0f172a; letter-spacing: 0.3px;">
                COMPETITION <span style="color: #2563eb;">JUDGE</span> &middot; Smart Evaluation System
              </p>
              ${params.footerNoteHtml || ''}
              <p style="margin: 0 0 12px 0; font-size: 12px; color: #475569;">
                <a href="${appUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600;">${displayDomain}</a>
                &nbsp;&bull;&nbsp;
                <a href="${appUrl}/public" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600;">Public Results</a>
                &nbsp;&bull;&nbsp;
                <a href="${appUrl}/login" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600;">Portal Login</a>
              </p>
              <p style="margin: 0 0 6px 0; font-size: 11px; color: #64748b; line-height: 1.5;">
                This is an automated email from Competition Judge. Please keep your login credentials and verification codes confidential. Need help? Reply to this email or contact your event organizer.
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                &copy; ${year} Competition Judge. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendAdminOtpEmail(
  toEmail: string,
  code: string,
  fullName: string
): Promise<void> {
  const { smtpEmail, transporter } = getTransporter();
  const appUrl = getAppUrl();
  const displayDomain = appUrl.replace(/^https?:\/\//i, '');
  const safeName = escapeHtml(fullName || 'Administrator');
  const safeCode = escapeHtml(code);

  const bodyHtml = `
    <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 20px; font-weight: 800;">Admin Verification Code</h2>
    <p style="margin: 0 0 20px 0; color: #475569; font-size: 14px; line-height: 1.6;">
      Hi <strong>${safeName}</strong>, use the 6-digit verification code below to complete your sign-in to the Competition Judge Admin Portal:
    </p>
    <div style="background-color: #eff6ff; border: 2px solid #93c5fd; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
      <span style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #1e3a8a;">
        ${safeCode}
      </span>
    </div>
    <p style="margin: 0 0 12px 0; color: #475569; font-size: 13px; line-height: 1.5;">
      This code expires in <strong>10 minutes</strong> and can only be used once. If you did not attempt to sign in, please change your admin password right away.
    </p>
    <p style="margin: 0; color: #64748b; font-size: 12px;">
      Portal: <a href="${appUrl}/login" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600;">${displayDomain}</a>
    </p>
  `;

  await transporter.sendMail({
    from: `"COMPETITION JUDGE" <${smtpEmail}>`,
    to: toEmail,
    subject: `${code} is your Competition Judge Admin Login Code`,
    text: `Hi ${fullName || 'Administrator'},\n\nYour Competition Judge Admin verification code is: ${code}\n\nThis code expires in 10 minutes and can only be used once.\n\nPortal: ${appUrl}/login\n\nIf you did not request this login, please change your password immediately.\n\n© ${new Date().getFullYear()} Competition Judge – Smart Evaluation System`,
    html: buildBrandedEmailHtml({
      preheader: `Your 6-digit admin sign-in code is ${code} (expires in 10 minutes).`,
      bodyHtml,
    }),
  });
}

export async function sendJudgeCredentialsEmail(params: {
  toEmail: string;
  fullName: string;
  username: string;
  password: string;
  loginUrl?: string;
  isReset?: boolean;
}): Promise<void> {
  const { smtpEmail, transporter } = getTransporter();
  const appUrl = getAppUrl();
  const displayDomain = appUrl.replace(/^https?:\/\//i, '');
  const loginUrl = params.loginUrl && /^https?:\/\//i.test(params.loginUrl)
    ? params.loginUrl
    : getAppLoginUrl();
  const { toEmail, fullName, username, password, isReset = false } = params;

  const safeName = escapeHtml(fullName);
  const safeUsername = escapeHtml(username);
  const safeEmail = escapeHtml(toEmail);
  const safePassword = escapeHtml(password);

  const heading = isReset
    ? 'Your Judge Password Has Been Reset'
    : 'You Are Invited to Our Judging Panel!';

  const intro = isReset
    ? `Hi <strong>${safeName}</strong>, an event administrator has reset your password for the Competition Judge portal. Please use your updated login details below to sign in and continue evaluating your assigned competitions:`
    : `Dear <strong>${safeName}</strong>, we are honored to invite you to serve as an <strong>Official Judge</strong> for our upcoming competitions on <strong>Competition Judge</strong>. Your expertise and fair evaluation help recognize the very best participating teams.`;

  const highlightsHtml = isReset
    ? ''
    : `
    <div style="background-color: #eff6ff; border-left: 4px solid #2563eb; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px;">
      <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #1e40af;">
        What to Expect as a Judge
      </p>
      <ul style="margin: 0; padding-left: 18px; color: #1e3a8a; font-size: 13px; line-height: 1.6;">
        <li>Independent &amp; confidential blind scoring (other judges cannot see your marks).</li>
        <li>Simple live evaluation table with automatic total calculation.</li>
        <li>Save drafts anytime and submit final evaluations when ready.</li>
      </ul>
    </div>`;

  const bodyHtml = `
    <div style="display: inline-block; background-color: #dbeafe; color: #1d4ed8; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px;">
      ${isReset ? 'Security Update' : 'Official Invitation'}
    </div>
    <h2 style="margin: 0 0 10px 0; color: #0f172a; font-size: 21px; font-weight: 800; line-height: 1.3;">${heading}</h2>
    <p style="margin: 0 0 18px 0; color: #475569; font-size: 14px; line-height: 1.6;">
      ${intro}
    </p>
    ${highlightsHtml}
    <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; margin-bottom: 22px; font-size: 14px; color: #0f172a;">
      <p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #64748b;">
        Your Judge Login Credentials
      </p>
      <p style="margin: 0 0 8px 0;"><strong>Username:</strong> <code style="background-color: #ffffff; padding: 3px 8px; border-radius: 6px; border: 1px solid #cbd5e1; font-family: 'Courier New', monospace; font-weight: 700; color: #0f172a;">${safeUsername}</code></p>
      <p style="margin: 0 0 8px 0;"><strong>Email:</strong> <span style="color: #1e293b;">${safeEmail}</span></p>
      <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background-color: #ffffff; padding: 3px 8px; border-radius: 6px; border: 1px solid #cbd5e1; font-family: 'Courier New', monospace; font-weight: 700; color: #0f172a;">${safePassword}</code></p>
    </div>
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 16px;">
      <tr>
        <td align="center">
          <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 15px; padding: 13px 28px; border-radius: 10px; border: 1px solid #1d4ed8;">
            Open Judge Login Portal &rarr;
          </a>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 14px 0; text-align: center; font-size: 12px; color: #64748b; line-height: 1.5;">
      If the button doesn&rsquo;t open, visit:<br />
      <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; font-weight: 600; text-decoration: underline; word-break: break-all;">${appUrl}</a>
    </p>
    <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 14px;">
      On the login page, select the <strong>Judge Login</strong> tab and enter your username (or email) and password above. Thank you for contributing your time and expertise to our event!
    </p>
  `;

  await transporter.sendMail({
    from: `"COMPETITION JUDGE" <${smtpEmail}>`,
    to: toEmail,
    subject: isReset
      ? 'Your Competition Judge Password Has Been Reset'
      : 'Official Invitation: Join Our Judging Panel – Competition Judge',
    text: `${heading}\n\nDear ${fullName},\n\n${
      isReset
        ? 'An event administrator has reset your password for the Competition Judge portal.'
        : 'We are honored to invite you to serve as an Official Judge for our upcoming competitions on Competition Judge.'
    }\n\nWebsite: ${displayDomain}\nLogin URL: ${loginUrl}\nUsername: ${username}\nEmail: ${toEmail}\nTemporary Password: ${password}\n\nSelect the "Judge Login" tab on the login page to sign in. Please keep these credentials private.\n\n© ${new Date().getFullYear()} Competition Judge – Smart Evaluation System`,
    html: buildBrandedEmailHtml({
      preheader: isReset
        ? 'Your judge portal password has been updated.'
        : `You are invited to judge our upcoming competitions at ${displayDomain}.`,
      bodyHtml,
    }),
  });
}

export async function sendAdminCredentialsEmail(params: {
  toEmail: string;
  fullName: string;
  username: string;
  password: string;
  loginUrl?: string;
  isReset?: boolean;
}): Promise<void> {
  const { smtpEmail, transporter } = getTransporter();
  const appUrl = getAppUrl();
  const displayDomain = appUrl.replace(/^https?:\/\//i, '');
  const loginUrl = params.loginUrl && /^https?:\/\//i.test(params.loginUrl)
    ? params.loginUrl
    : getAppLoginUrl();
  const { toEmail, fullName, username, password, isReset = false } = params;

  const safeName = escapeHtml(fullName);
  const safeUsername = escapeHtml(username);
  const safeEmail = escapeHtml(toEmail);
  const safePassword = escapeHtml(password);

  const heading = isReset ? 'Your Admin Password Was Reset' : 'Event Admin Account Created';
  const intro = isReset
    ? `Hi <strong>${safeName}</strong>, the Super Admin has reset your password for the Competition Judge Admin Portal. Use your updated credentials below to sign in:`
    : `Hi <strong>${safeName}</strong>, you have been added as an <strong>Event Admin</strong> on <strong>Competition Judge</strong>. You can now create and manage your own competitions, teams, judging criteria, and judges independently.`;

  const bodyHtml = `
    <div style="display: inline-block; background-color: #e0e7ff; color: #3730a3; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px;">
      ${isReset ? 'Security Update' : 'Event Admin Access'}
    </div>
    <h2 style="margin: 0 0 10px 0; color: #0f172a; font-size: 21px; font-weight: 800; line-height: 1.3;">${heading}</h2>
    <p style="margin: 0 0 20px 0; color: #475569; font-size: 14px; line-height: 1.6;">
      ${intro}
    </p>
    <div style="background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; margin-bottom: 22px; font-size: 14px; color: #0f172a;">
      <p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #64748b;">
        Your Admin Login Credentials
      </p>
      <p style="margin: 0 0 8px 0;"><strong>Username:</strong> <code style="background-color: #ffffff; padding: 3px 8px; border-radius: 6px; border: 1px solid #cbd5e1; font-family: 'Courier New', monospace; font-weight: 700; color: #0f172a;">${safeUsername}</code></p>
      <p style="margin: 0 0 8px 0;"><strong>Email (used for 2FA code):</strong> <span style="color: #1e293b;">${safeEmail}</span></p>
      <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background-color: #ffffff; padding: 3px 8px; border-radius: 6px; border: 1px solid #cbd5e1; font-family: 'Courier New', monospace; font-weight: 700; color: #0f172a;">${safePassword}</code></p>
    </div>
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 16px;">
      <tr>
        <td align="center">
          <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 15px; padding: 13px 28px; border-radius: 10px; border: 1px solid #1d4ed8;">
            Open Admin Login Portal &rarr;
          </a>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 14px 0; text-align: center; font-size: 12px; color: #64748b; line-height: 1.5;">
      If the button doesn&rsquo;t open, visit:<br />
      <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" style="color: #2563eb; font-weight: 600; text-decoration: underline; word-break: break-all;">${appUrl}</a>
    </p>
    <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 14px;">
      For security, a <strong>6-digit verification code</strong> will be sent to this email every time you sign in. Your workspace is isolated — you will only see and manage competitions and judges created under your account.
    </p>
  `;

  await transporter.sendMail({
    from: `"COMPETITION JUDGE" <${smtpEmail}>`,
    to: toEmail,
    subject: isReset
      ? 'Your Competition Judge Admin Password Has Been Reset'
      : 'Your Event Admin Account Credentials – Competition Judge',
    text: `${heading}\n\nHi ${fullName},\n\n${
      isReset
        ? 'The Super Admin has reset your password for the Competition Judge Admin Portal.'
        : 'You have been added as an Event Admin on Competition Judge.'
    }\n\nWebsite: ${displayDomain}\nLogin URL: ${loginUrl}\nUsername: ${username}\nEmail (2FA code): ${toEmail}\nTemporary Password: ${password}\n\nA 6-digit verification code will be sent to this email each time you sign in. You will only see and manage competitions and judges created under your account.\n\n© ${new Date().getFullYear()} Competition Judge – Smart Evaluation System`,
    html: buildBrandedEmailHtml({
      preheader: isReset
        ? 'Your Event Admin password has been reset.'
        : `Your Event Admin account is ready at ${displayDomain}.`,
      bodyHtml,
    }),
  });
}


export interface EmailAttachment {
  filename: string;
  contentType: string;
  content: Buffer;
  isImage: boolean;
}

/**
 * Sends a competition announcement/update email to teams via BCC (preserving privacy).
 * Attached images render inline (via CID) and remain downloadable; PDFs and documents
 * are attached as downloadable files and listed cleanly inside the message.
 */
export async function sendCompetitionUpdateEmail(params: {
  recipients: string[];
  competitionName: string;
  subject: string;
  message: string;
  adminName: string;
  adminEmail?: string;
  attachments?: EmailAttachment[];
}): Promise<{ sentCount: number; failedCount: number }> {
  const { smtpEmail, transporter } = getTransporter();
  const {
    recipients,
    competitionName,
    subject,
    message,
    adminName,
    adminEmail = '',
    attachments = [],
  } = params;

  const uniqueRecipients = Array.from(
    new Set(recipients.map((e) => e.trim().toLowerCase()).filter(Boolean))
  );
  if (uniqueRecipients.length === 0) {
    return { sentCount: 0, failedCount: 0 };
  }

  const safeCompetition = escapeHtml(competitionName);
  const safeSubject = escapeHtml(subject);
  const safeAdmin = escapeHtml(adminName || 'Administrator');
  const safeAdminEmail = escapeHtml(adminEmail);
  const safeMessageHtml = escapeHtml(message).replace(/\r?\n/g, '<br />');

  const mailAttachments = attachments.map((att, idx) => ({
    filename: att.filename,
    content: att.content,
    contentType: att.contentType,
    ...(att.isImage ? { cid: `cj-update-img-${idx}@competition-judge` } : {}),
  }));

  const imageAtts = mailAttachments.filter((a): a is typeof a & { cid: string } => Boolean((a as any).cid));
  const docAtts = mailAttachments.filter((a) => !(a as any).cid);

  const imagesHtml =
    imageAtts.length > 0
      ? `<div style="margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
          ${imageAtts
            .map(
              (att) =>
                `<div style="margin-bottom: 12px; text-align: center;">
                  <img src="cid:${att.cid}" alt="${escapeHtml(att.filename)}" style="max-width: 100%; height: auto; border-radius: 10px; border: 1px solid #e2e8f0; display: block; margin: 0 auto;" />
                </div>`
            )
            .join('')}
        </div>`
      : '';

  const docsHtml =
    docAtts.length > 0
      ? `<div style="margin-top: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;">
          <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #475569;">
            Attached Documents (${docAtts.length})
          </p>
          <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #0f172a; line-height: 1.6;">
            ${docAtts.map((d) => `<li><strong>${escapeHtml(d.filename)}</strong></li>`).join('')}
          </ul>
        </div>`
      : '';

  const bodyHtml = `
    <div style="display: inline-block; background-color: #dbeafe; color: #1d4ed8; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px;">
      ${safeCompetition}
    </div>
    <h2 style="margin: 0 0 14px 0; color: #0f172a; font-size: 20px; font-weight: 800; line-height: 1.3;">
      ${safeSubject}
    </h2>
    <div style="color: #1e293b; font-size: 14px; line-height: 1.7; word-break: break-word;">
      ${safeMessageHtml}
    </div>
    ${imagesHtml}
    ${docsHtml}
  `;

  const footerNoteHtml = `
    <p style="margin: 0 0 10px 0; font-size: 12px; color: #0f172a; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 8px 12px; display: inline-block;">
      <strong>Sent by Admin:</strong> ${safeAdmin}${
        safeAdminEmail
          ? ` &nbsp;|&nbsp; <a href="mailto:${safeAdminEmail}" style="color: #1d4ed8; text-decoration: none; font-weight: 600;">${safeAdminEmail}</a>`
          : ''
      }
    </p>
  `;

  const html = buildBrandedEmailHtml({
    preheader: `${competitionName}: ${subject}`,
    bodyHtml,
    footerNoteHtml,
  });
  const text = `${competitionName}\n${subject}\n\n${message}${
    docAtts.length > 0 ? `\n\nAttached files: ${docAtts.map((d) => d.filename).join(', ')}` : ''
  }\n\n—\nSent by Admin: ${adminName || 'Administrator'}${
    adminEmail ? ` (${adminEmail})` : ''
  }\nCOMPETITION JUDGE – Smart Evaluation System`;

  // Send in BCC batches of 50 to stay well within Gmail SMTP limits & protect participant privacy
  const BATCH_SIZE = 50;
  let sentCount = 0;
  let failedCount = 0;

  for (let i = 0; i < uniqueRecipients.length; i += BATCH_SIZE) {
    const batch = uniqueRecipients.slice(i, i + BATCH_SIZE);
    try {
      await transporter.sendMail({
        from: `"${competitionName.replace(/["\r\n]/g, '')} – Competition Judge" <${smtpEmail}>`,
        to: smtpEmail,
        bcc: batch,
        replyTo: adminEmail || smtpEmail,
        subject: `[${competitionName}] ${subject}`,
        text,
        html,
        attachments: mailAttachments,
      });
      sentCount += batch.length;
    } catch (err) {
      console.error('Competition mail batch failed:', err);
      failedCount += batch.length;
    }
  }

  return { sentCount, failedCount };
}

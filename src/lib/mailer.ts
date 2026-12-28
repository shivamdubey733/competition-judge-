import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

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

export async function sendAdminOtpEmail(
  toEmail: string,
  code: string,
  fullName: string
): Promise<void> {
  const { smtpEmail, transporter } = getTransporter();

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
      <div style="text-align: center; margin-bottom: 20px;">
        <div style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 900; font-size: 16px; padding: 10px 18px; border-radius: 12px; letter-spacing: 0.5px;">
          COMPETITION <span style="color: #3b82f6;">JUDGE</span>
        </div>
      </div>
      <div style="background: #ffffff; border-radius: 12px; padding: 24px; border: 1px solid #e2e8f0;">
        <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 18px;">Admin Verification Code</h2>
        <p style="margin: 0 0 20px 0; color: #475569; font-size: 14px; line-height: 1.5;">
          Hi ${fullName || 'Administrator'}, enter this 6-digit code to complete your admin sign-in:
        </p>
        <div style="background: #eff6ff; border: 2px solid #bfdbfe; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px;">
          <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #1e3a8a;">
            ${code}
          </span>
        </div>
        <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5;">
          This code expires in <strong>10 minutes</strong> and can only be used once. If you did not try to sign in, please change your admin password immediately.
        </p>
      </div>
      <p style="margin: 16px 0 0 0; text-align: center; color: #94a3b8; font-size: 11px;">
        COMPETITION JUDGE – Smart Evaluation System
      </p>
    </div>
  `;

  await transporter.sendMail({
    from: `"COMPETITION JUDGE" <${smtpEmail}>`,
    to: toEmail,
    subject: `${code} is your Competition Judge Admin Login Code`,
    text: `Your Competition Judge Admin verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this login, please change your password immediately.`,
    html,
  });
}

export async function sendJudgeCredentialsEmail(params: {
  toEmail: string;
  fullName: string;
  username: string;
  password: string;
  loginUrl: string;
  isReset?: boolean;
}): Promise<void> {
  const { smtpEmail, transporter } = getTransporter();
  const { toEmail, fullName, username, password, loginUrl, isReset = false } = params;

  const heading = isReset ? 'Your Judge Password Was Reset' : 'Welcome to the Judging Panel';
  const intro = isReset
    ? `Hi ${fullName}, an administrator has reset your password for the Competition Judge portal. Use your updated credentials below to sign in:`
    : `Hi ${fullName}, you have been invited as an official judge on the Competition Judge portal. Use the credentials below to sign in and evaluate your assigned competitions:`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
      <div style="text-align: center; margin-bottom: 20px;">
        <div style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 900; font-size: 16px; padding: 10px 18px; border-radius: 12px; letter-spacing: 0.5px;">
          COMPETITION <span style="color: #3b82f6;">JUDGE</span>
        </div>
      </div>
      <div style="background: #ffffff; border-radius: 12px; padding: 24px; border: 1px solid #e2e8f0;">
        <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 18px;">${heading}</h2>
        <p style="margin: 0 0 20px 0; color: #475569; font-size: 14px; line-height: 1.5;">
          ${intro}
        </p>
        <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin-bottom: 20px; font-size: 14px; color: #0f172a;">
          <p style="margin: 0 0 8px 0;"><strong>Username:</strong> <code style="background: #ffffff; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0;">${username}</code></p>
          <p style="margin: 0 0 8px 0;"><strong>Email:</strong> ${toEmail}</p>
          <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background: #ffffff; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0;">${password}</code></p>
        </div>
        <div style="text-align: center; margin-bottom: 16px;">
          <a href="${loginUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
            Open Judge Login Portal
          </a>
        </div>
        <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5;">
          Please keep these credentials private. All evaluations you submit are confidential and hidden from other judges.
        </p>
      </div>
      <p style="margin: 16px 0 0 0; text-align: center; color: #94a3b8; font-size: 11px;">
        COMPETITION JUDGE – Smart Evaluation System
      </p>
    </div>
  `;

  await transporter.sendMail({
    from: `"COMPETITION JUDGE" <${smtpEmail}>`,
    to: toEmail,
    subject: isReset
      ? 'Your Competition Judge password has been reset'
      : 'Your Judge Account Credentials – Competition Judge',
    text: `${heading}\n\n${intro}\n\nLogin URL: ${loginUrl}\nUsername: ${username}\nEmail: ${toEmail}\nTemporary Password: ${password}\n\nKeep these credentials private.`,
    html,
  });
}

export async function sendAdminCredentialsEmail(params: {
  toEmail: string;
  fullName: string;
  username: string;
  password: string;
  loginUrl: string;
  isReset?: boolean;
}): Promise<void> {
  const { smtpEmail, transporter } = getTransporter();
  const { toEmail, fullName, username, password, loginUrl, isReset = false } = params;

  const heading = isReset ? 'Your Admin Password Was Reset' : 'Event Admin Account Created';
  const intro = isReset
    ? `Hi ${fullName}, the Super Admin has reset your password for the Competition Judge Admin portal. Use your updated credentials below to sign in:`
    : `Hi ${fullName}, you have been added as an Event Admin on Competition Judge. You can create and manage your own competitions, teams, criteria, and judges independently:`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0;">
      <div style="text-align: center; margin-bottom: 20px;">
        <div style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 900; font-size: 16px; padding: 10px 18px; border-radius: 12px; letter-spacing: 0.5px;">
          COMPETITION <span style="color: #3b82f6;">JUDGE</span>
        </div>
      </div>
      <div style="background: #ffffff; border-radius: 12px; padding: 24px; border: 1px solid #e2e8f0;">
        <h2 style="margin: 0 0 8px 0; color: #0f172a; font-size: 18px;">${heading}</h2>
        <p style="margin: 0 0 20px 0; color: #475569; font-size: 14px; line-height: 1.5;">
          ${intro}
        </p>
        <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin-bottom: 20px; font-size: 14px; color: #0f172a;">
          <p style="margin: 0 0 8px 0;"><strong>Username:</strong> <code style="background: #ffffff; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0;">${username}</code></p>
          <p style="margin: 0 0 8px 0;"><strong>Email (used for 2FA code):</strong> ${toEmail}</p>
          <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background: #ffffff; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0;">${password}</code></p>
        </div>
        <div style="text-align: center; margin-bottom: 16px;">
          <a href="${loginUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
            Open Admin Login Portal
          </a>
        </div>
        <p style="margin: 0; color: #64748b; font-size: 12px; line-height: 1.5;">
          For security, a 6-digit verification code will be sent to this email each time you sign in. You will only see and manage competitions and judges created under your account.
        </p>
      </div>
      <p style="margin: 16px 0 0 0; text-align: center; color: #94a3b8; font-size: 11px;">
        COMPETITION JUDGE – Smart Evaluation System
      </p>
    </div>
  `;

  await transporter.sendMail({
    from: `"COMPETITION JUDGE" <${smtpEmail}>`,
    to: toEmail,
    subject: isReset
      ? 'Your Competition Judge Admin password has been reset'
      : 'Your Event Admin Account Credentials – Competition Judge',
    text: `${heading}\n\n${intro}\n\nLogin URL: ${loginUrl}\nUsername: ${username}\nEmail: ${toEmail}\nTemporary Password: ${password}\n\nA 6-digit verification code will be sent to this email each time you sign in.`,
    html,
  });
}

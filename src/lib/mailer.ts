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

export async function sendAdminOtpEmail(toEmail: string, code: string, fullName: string): Promise<void> {
  const smtpEmail = process.env.SMTP_EMAIL?.trim();
  // Automatically strip spaces from Google's "xxxx xxxx xxxx xxxx" format
  const smtpAppPassword = process.env.SMTP_APP_PASSWORD?.replace(/\s+/g, '');

  if (!smtpEmail || !smtpAppPassword) {
    throw new Error(
      'Email OTP service is not configured. Set SMTP_EMAIL and SMTP_APP_PASSWORD in your environment variables.'
    );
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: smtpEmail,
      pass: smtpAppPassword,
    },
  });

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

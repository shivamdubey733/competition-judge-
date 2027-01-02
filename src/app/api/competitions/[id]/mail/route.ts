import { NextResponse } from 'next/server';
import {
  COLLECTIONS,
  CompetitionDoc,
  getDb,
  logActivity,
  TeamDoc,
  TeamMemberDoc,
} from '@/lib/db';
import { canManageCompetition } from '@/lib/auth-guards';
import {
  EmailAttachment,
  isEmailConfigured,
  sendCompetitionUpdateEmail,
} from '@/lib/mailer';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
]);

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
};

const MAX_ATTACHMENTS = 5;
const MAX_TOTAL_BYTES = 3 * 1024 * 1024; // 3 MB total decoded attachment size

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    if (!isEmailConfigured()) {
      return NextResponse.json(
        {
          error:
            'Email service is not configured yet. Please add SMTP_EMAIL and SMTP_APP_PASSWORD in your environment variables.',
        },
        { status: 503 }
      );
    }

    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const body = await request.json();
    const mode: 'all' | 'selected' = body.mode === 'selected' ? 'selected' : 'all';
    const includeMembers = body.include_members !== false;
    const selectedTeamIds: number[] = Array.isArray(body.team_ids)
      ? body.team_ids.map((id: unknown) => Number(id)).filter((id: number) => !isNaN(id))
      : [];
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();
    const rawAttachments: Array<{
      filename?: string;
      contentType?: string;
      dataUrl?: string;
    }> = Array.isArray(body.attachments) ? body.attachments : [];

    if (subject.length < 2 || subject.length > 160) {
      return NextResponse.json(
        { error: 'Please enter a subject (2–160 characters).' },
        { status: 400 }
      );
    }

    if (message.length < 2 || message.length > 5000) {
      return NextResponse.json(
        { error: 'Please enter a message (2–5000 characters).' },
        { status: 400 }
      );
    }

    if (mode === 'selected' && selectedTeamIds.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one team to email.' },
        { status: 400 }
      );
    }

    if (rawAttachments.length > MAX_ATTACHMENTS) {
      return NextResponse.json(
        { error: `You can attach up to ${MAX_ATTACHMENTS} files per email.` },
        { status: 400 }
      );
    }

    // Parse & validate image/document attachments
    const attachments: EmailAttachment[] = [];
    let totalBytes = 0;

    for (let i = 0; i < rawAttachments.length; i++) {
      const att = rawAttachments[i];
      const safeFilename = String(att?.filename || `attachment-${i + 1}`)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 100);
      const ext = safeFilename.includes('.')
        ? safeFilename.split('.').pop()!.toLowerCase()
        : '';

      const dataUrl = String(att?.dataUrl || '');
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) {
        return NextResponse.json(
          { error: `Invalid attachment: ${safeFilename}` },
          { status: 400 }
        );
      }

      let mime = match[1].toLowerCase();
      if (mime === 'application/octet-stream' && EXT_TO_MIME[ext]) {
        mime = EXT_TO_MIME[ext];
      }
      if (!ALLOWED_MIME_TYPES.has(mime)) {
        return NextResponse.json(
          {
            error: `Unsupported file type for "${safeFilename}". Allowed: Images (PNG/JPG/WEBP/GIF), PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx), TXT, and CSV.`,
          },
          { status: 400 }
        );
      }

      const content = Buffer.from(match[2], 'base64');
      totalBytes += content.length;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { error: 'Total attachment size must be 3 MB or smaller.' },
          { status: 400 }
        );
      }

      const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
      attachments.push({
        filename: safeFilename,
        contentType: normalizedMime,
        content,
        isImage: normalizedMime.startsWith('image/'),
      });
    }

    const db = getDb();
    const [compSnap, teamsSnap] = await Promise.all([
      db.collection(COLLECTIONS.COMPETITIONS).doc(String(competitionId)).get(),
      db.collection(COLLECTIONS.TEAMS).where('competition_id', '==', competitionId).get(),
    ]);

    if (!compSnap.exists) {
      return NextResponse.json({ error: 'Competition not found' }, { status: 404 });
    }

    const comp = compSnap.data() as CompetitionDoc;
    if (!canManageCompetition(user, comp)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only email teams in your own competitions.' },
        { status: 403 }
      );
    }

    const allTeams = teamsSnap.docs.map((d) => d.data() as TeamDoc);
    const targetTeams =
      mode === 'all'
        ? allTeams
        : allTeams.filter((t) => selectedTeamIds.includes(t.id));

    if (targetTeams.length === 0) {
      return NextResponse.json(
        { error: 'No matching teams found in this competition.' },
        { status: 400 }
      );
    }

    // Collect team contact emails + (optionally) all registered member emails
    const emailSet = new Set<string>();
    const addIfValid = (raw?: string) => {
      const cleaned = String(raw || '').trim().toLowerCase();
      if (cleaned && EMAIL_REGEX.test(cleaned)) {
        emailSet.add(cleaned);
      }
    };

    for (const t of targetTeams) {
      addIfValid(t.contact_email);
    }

    if (includeMembers) {
      const teamIds = targetTeams.map((t) => t.id);
      const memberChunks: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
      for (let i = 0; i < teamIds.length; i += 30) {
        const chunk = teamIds.slice(i, i + 30);
        memberChunks.push(
          db.collection(COLLECTIONS.TEAM_MEMBERS).where('team_id', 'in', chunk).get()
        );
      }
      const memberSnaps = await Promise.all(memberChunks);
      for (const snap of memberSnaps) {
        for (const d of snap.docs) {
          const m = d.data() as TeamMemberDoc;
          addIfValid(m.email);
        }
      }
    }

    const recipients = Array.from(emailSet);
    if (recipients.length === 0) {
      return NextResponse.json(
        {
          error:
            'No valid email addresses were found for the selected team(s). Make sure team contact or member emails are added.',
        },
        { status: 400 }
      );
    }

    const { sentCount, failedCount } = await sendCompetitionUpdateEmail({
      recipients,
      competitionName: comp.name,
      subject,
      message,
      adminName: user.full_name,
      adminEmail: user.email,
      attachments,
    });

    if (sentCount === 0 && failedCount > 0) {
      return NextResponse.json(
        { error: 'Failed to send email. Please check your SMTP settings and try again.' },
        { status: 500 }
      );
    }

    await logActivity(
      user.id,
      user.full_name,
      'TEAM_UPDATE_EMAILED',
      `Emailed "${subject}" to ${sentCount} recipient(s) across ${targetTeams.length} team(s)${
        attachments.length > 0 ? ` with ${attachments.length} attachment(s)` : ''
      }`,
      competitionId
    );

    return NextResponse.json({
      success: true,
      sentCount,
      failedCount,
      teamCount: targetTeams.length,
      message:
        failedCount > 0
          ? `Sent to ${sentCount} recipient(s), but ${failedCount} failed to deliver.`
          : `Email sent successfully to ${sentCount} recipient(s) across ${targetTeams.length} team(s)!`,
    });
  } catch (error: any) {
    console.error('Competition mailer error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to send competition update email' },
      { status: 500 }
    );
  }
}

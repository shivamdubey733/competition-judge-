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
  EmailImageAttachment,
  isEmailConfigured,
  sendCompetitionUpdateEmail,
} from '@/lib/mailer';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const MAX_IMAGES = 4;
const MAX_TOTAL_BYTES = 3 * 1024 * 1024; // 3 MB total decoded image size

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

    if (rawAttachments.length > MAX_IMAGES) {
      return NextResponse.json(
        { error: `You can attach up to ${MAX_IMAGES} images per email.` },
        { status: 400 }
      );
    }

    // Parse & validate image attachments
    const images: EmailImageAttachment[] = [];
    let totalBytes = 0;

    for (let i = 0; i < rawAttachments.length; i++) {
      const att = rawAttachments[i];
      const dataUrl = String(att?.dataUrl || '');
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return NextResponse.json(
          { error: `Invalid image attachment: ${att?.filename || `Image ${i + 1}`}` },
          { status: 400 }
        );
      }
      const mime = match[1].toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(mime)) {
        return NextResponse.json(
          { error: 'Only PNG, JPG, WEBP, and GIF images are supported.' },
          { status: 400 }
        );
      }
      const content = Buffer.from(match[2], 'base64');
      totalBytes += content.length;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { error: 'Total image attachment size must be 3 MB or smaller.' },
          { status: 400 }
        );
      }
      const safeFilename = String(att?.filename || `image-${i + 1}.png`)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 80);

      images.push({
        filename: safeFilename,
        contentType: mime === 'image/jpg' ? 'image/jpeg' : mime,
        content,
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
      images,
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
        images.length > 0 ? ` with ${images.length} image(s)` : ''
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

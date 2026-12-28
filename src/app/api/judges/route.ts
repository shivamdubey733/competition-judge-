import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionJudgeDoc,
  deleteWhere,
  EvaluationDoc,
  getDb,
  JudgeDoc,
  logActivity,
  nextId,
  UserDoc,
} from '@/lib/db';
import { hashPassword } from '@/lib/auth-crypto';
import { canManageJudge } from '@/lib/auth-guards';
import { isEmailConfigured, sendJudgeCredentialsEmail } from '@/lib/mailer';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const db = getDb();
    const [judgesSnap, usersSnap, cjSnap, evalsSnap] = await Promise.all([
      db.collection(COLLECTIONS.JUDGES).get(),
      db.collection(COLLECTIONS.USERS).get(),
      db.collection(COLLECTIONS.COMPETITION_JUDGES).get(),
      db.collection(COLLECTIONS.EVALUATIONS).get(),
    ]);

    const userMap = new Map<number, UserDoc>();
    for (const d of usersSnap.docs) {
      const u = d.data() as UserDoc;
      userMap.set(u.id, u);
    }

    const cjList = cjSnap.docs.map((d) => d.data() as CompetitionJudgeDoc);
    const evals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);

    const judges = judgesSnap.docs
      .map((d) => d.data() as JudgeDoc)
      .filter((j) => canManageJudge(user, j))
      .map((j) => {
        const u = userMap.get(j.user_id);
        if (!u) return null;
        return {
          judge_id: j.id,
          user_id: u.id,
          username: u.username,
          email: u.email,
          full_name: u.full_name,
          is_active: u.is_active,
          bio: j.bio || '',
          organization: j.organization || '',
          phone: j.phone || '',
          created_at: j.created_at,
          assigned_competitions_count: cjList.filter((cj) => cj.judge_id === j.id).length,
          completed_evaluations_count: evals.filter(
            (e) => e.judge_id === j.id && e.status === 'submitted'
          ).length,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

    return NextResponse.json({ judges });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to fetch judges' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name,
      email,
      username,
      password,
      organization = '',
      bio = '',
      phone = '',
      send_email = false,
    } = body;

    if (!name || !email || !username) {
      return NextResponse.json(
        { error: 'Judge name, email, and unique username are required.' },
        { status: 400 }
      );
    }

    const tempPassword =
      password && String(password).trim().length >= 4
        ? String(password).trim()
        : 'Judge@' + Math.floor(1000 + Math.random() * 9000);

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();

    const db = getDb();
    const [byUsername, byEmail] = await Promise.all([
      db.collection(COLLECTIONS.USERS).where('username', '==', cleanUsername).limit(1).get(),
      db.collection(COLLECTIONS.USERS).where('email', '==', cleanEmail).limit(1).get(),
    ]);

    if (!byUsername.empty || !byEmail.empty) {
      return NextResponse.json(
        { error: 'A user with this username or email address already exists.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(tempPassword);
    const [newUserId, newJudgeId, logId] = await Promise.all([
      nextId(COLLECTIONS.USERS),
      nextId(COLLECTIONS.JUDGES),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    const userDoc: UserDoc = {
      id: newUserId,
      username: cleanUsername,
      email: cleanEmail,
      password_hash: passwordHash,
      full_name: String(name).trim(),
      role: 'judge',
      is_active: 1,
      created_at: now,
      updated_at: now,
    };

    const judgeDoc: JudgeDoc = {
      id: newJudgeId,
      user_id: newUserId,
      bio: bio ? String(bio).trim() : '',
      organization: organization ? String(organization).trim() : 'Independent Judge',
      phone: phone ? String(phone).trim() : '',
      created_by: user.id,
      created_at: now,
      updated_at: now,
    };

    const userWriteBatch = db.batch();
    userWriteBatch.set(db.collection(COLLECTIONS.USERS).doc(String(newUserId)), userDoc);
    userWriteBatch.set(db.collection(COLLECTIONS.JUDGES).doc(String(newJudgeId)), judgeDoc);

    // Commit user, judge, and activity log together in one batch
    let emailSent = false;
    let emailError: string | null = null;
    if (send_email && !isEmailConfigured()) {
      emailError = 'SMTP email is not configured.';
    }

    addActivityToBatch(
      userWriteBatch,
      logId,
      user.id,
      user.full_name,
      'JUDGE_ACCOUNT_CREATED',
      `Created judge account for "${name}" (Username: ${cleanUsername}, Email: ${cleanEmail})`
    );
    await userWriteBatch.commit();

    if (send_email && isEmailConfigured()) {
      try {
        const origin = new URL(request.url).origin;
        await sendJudgeCredentialsEmail({
          toEmail: cleanEmail,
          fullName: String(name).trim(),
          username: cleanUsername,
          password: tempPassword,
          loginUrl: `${origin}/login`,
          isReset: false,
        });
        emailSent = true;
      } catch (mailErr: any) {
        emailError = mailErr?.message || 'Failed to send email.';
      }
    }

    return NextResponse.json({
      success: true,
      judgeId: newJudgeId,
      userId: newUserId,
      username: cleanUsername,
      tempPassword,
      emailSent,
      emailError,
      message: emailSent
        ? `Judge account created and login credentials emailed to ${cleanEmail}!`
        : `Judge account created successfully with temporary password: ${tempPassword}`,
    });
  } catch (error: any) {
    console.error('Create judge error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to create judge account' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const {
      judge_id,
      name,
      email,
      organization,
      bio,
      phone,
      is_active,
      new_password,
      send_email = false,
    } = body;

    if (!judge_id) {
      return NextResponse.json({ error: 'Judge ID is required' }, { status: 400 });
    }

    const db = getDb();
    const judgeRef = db.collection(COLLECTIONS.JUDGES).doc(String(judge_id));
    const judgeSnap = await judgeRef.get();
    if (!judgeSnap.exists) {
      return NextResponse.json({ error: 'Judge record not found' }, { status: 404 });
    }

    const currentJudge = judgeSnap.data() as JudgeDoc;
    if (!canManageJudge(user, currentJudge)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only edit judges created by your account.' },
        { status: 403 }
      );
    }
    const userRef = db.collection(COLLECTIONS.USERS).doc(String(currentJudge.user_id));
    const now = new Date().toISOString();

    let emailSent = false;
    let emailError: string | null = null;
    if (name !== undefined || email !== undefined || is_active !== undefined || new_password) {
      const userSnap = await userRef.get();
      if (userSnap.exists) {
        const currentUser = userSnap.data() as UserDoc;
        const updates: Partial<UserDoc> = {
          full_name: name !== undefined ? String(name).trim() : currentUser.full_name,
          email: email !== undefined ? String(email).trim().toLowerCase() : currentUser.email,
          is_active: is_active !== undefined ? (is_active ? 1 : 0) : currentUser.is_active,
          updated_at: now,
        };
        if (new_password && String(new_password).trim().length >= 4) {
          updates.password_hash = hashPassword(String(new_password).trim());
        }
        await userRef.update(updates);

        if (send_email && new_password && String(new_password).trim().length >= 4) {
          if (!isEmailConfigured()) {
            emailError = 'SMTP email is not configured.';
          } else {
            try {
              const origin = new URL(request.url).origin;
              await sendJudgeCredentialsEmail({
                toEmail: updates.email || currentUser.email,
                fullName: updates.full_name || currentUser.full_name,
                username: currentUser.username,
                password: String(new_password).trim(),
                loginUrl: `${origin}/login`,
                isReset: true,
              });
              emailSent = true;
            } catch (mailErr: any) {
              emailError = mailErr?.message || 'Failed to send reset email.';
            }
          }
        }
      }
    }

    if (organization !== undefined || bio !== undefined || phone !== undefined) {
      await judgeRef.update({
        organization:
          organization !== undefined ? String(organization).trim() : currentJudge.organization,
        bio: bio !== undefined ? String(bio).trim() : currentJudge.bio,
        phone: phone !== undefined ? String(phone).trim() : currentJudge.phone,
        updated_at: now,
      });
    }

    await logActivity(
      user.id,
      user.full_name,
      'JUDGE_ACCOUNT_UPDATED',
      `Updated judge profile (ID: ${judge_id})`
    );

    return NextResponse.json({
      success: true,
      emailSent,
      emailError,
      message: emailSent
        ? 'Judge updated and new password emailed successfully.'
        : 'Judge updated successfully',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to update judge' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const judgeIdStr = searchParams.get('judge_id');
    if (!judgeIdStr) {
      return NextResponse.json({ error: 'judge_id parameter is required' }, { status: 400 });
    }

    const judgeId = parseInt(judgeIdStr, 10);
    const db = getDb();
    const judgeRef = db.collection(COLLECTIONS.JUDGES).doc(String(judgeId));
    const judgeSnap = await judgeRef.get();
    if (!judgeSnap.exists) {
      return NextResponse.json({ error: 'Judge not found' }, { status: 404 });
    }

    const judge = judgeSnap.data() as JudgeDoc;
    if (!canManageJudge(user, judge)) {
      return NextResponse.json(
        { error: 'Forbidden: You can only delete judges created by your account.' },
        { status: 403 }
      );
    }
    const userSnap = await db.collection(COLLECTIONS.USERS).doc(String(judge.user_id)).get();
    const userDoc = userSnap.exists ? (userSnap.data() as UserDoc) : null;

    // Cascade delete assignments, evaluations, evaluation scores, judge profile, and user
    const deletedEvalIds = await deleteWhere(COLLECTIONS.EVALUATIONS, 'judge_id', judgeId);
    await Promise.all([
      deleteWhere(COLLECTIONS.COMPETITION_JUDGES, 'judge_id', judgeId),
      ...deletedEvalIds.map((eid) =>
        deleteWhere(COLLECTIONS.EVALUATION_SCORES, 'evaluation_id', eid)
      ),
      judgeRef.delete(),
      db.collection(COLLECTIONS.USERS).doc(String(judge.user_id)).delete(),
    ]);

    await logActivity(
      user.id,
      user.full_name,
      'JUDGE_ACCOUNT_DELETED',
      `Deleted judge account: ${userDoc?.full_name || judgeId} (@${userDoc?.username || 'unknown'})`
    );

    return NextResponse.json({ success: true, message: 'Judge removed successfully' });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to delete judge' }, { status: 500 });
  }
}

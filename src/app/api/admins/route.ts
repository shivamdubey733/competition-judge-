import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  getDb,
  JudgeDoc,
  nextId,
  UserDoc,
} from '@/lib/db';
import { hashPassword } from '@/lib/auth-crypto';
import { isSuperAdmin } from '@/lib/auth-guards';
import { isEmailConfigured, sendAdminCredentialsEmail } from '@/lib/mailer';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!isSuperAdmin(user)) {
      return NextResponse.json(
        { error: 'Unauthorized: Super Admin access required' },
        { status: 403 }
      );
    }

    const db = getDb();
    const [adminsSnap, compsSnap, judgesSnap] = await Promise.all([
      db.collection(COLLECTIONS.USERS).where('role', '==', 'admin').get(),
      db.collection(COLLECTIONS.COMPETITIONS).get(),
      db.collection(COLLECTIONS.JUDGES).get(),
    ]);

    const comps = compsSnap.docs.map((d) => d.data() as CompetitionDoc);
    const judges = judgesSnap.docs.map((d) => d.data() as JudgeDoc);

    const admins = adminsSnap.docs
      .map((d) => d.data() as UserDoc)
      .map((a) => {
        const superFlag = a.id === 1 || Boolean(a.is_super_admin);
        return {
          id: a.id,
          username: a.username,
          email: a.email,
          full_name: a.full_name,
          is_super_admin: superFlag,
          is_active: a.is_active,
          created_at: a.created_at,
          updated_at: a.updated_at,
          competitions_count: comps.filter((c) => (c.created_by ?? 1) === a.id).length,
          judges_count: judges.filter((j) => (j.created_by ?? 1) === a.id).length,
        };
      })
      .sort((a, b) => Number(b.is_super_admin) - Number(a.is_super_admin) || a.id - b.id);

    return NextResponse.json({ admins });
  } catch (error: any) {
    console.error('Admins GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch admin accounts' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !isSuperAdmin(user)) {
      return NextResponse.json(
        { error: 'Unauthorized: Super Admin access required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { name, email, username, password, send_email = false } = body;

    if (!name || !email || !username) {
      return NextResponse.json(
        { error: 'Full name, email address, and unique username are required.' },
        { status: 400 }
      );
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanUsername = String(username).trim().toLowerCase();

    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      return NextResponse.json(
        { error: 'Username must be 3–32 characters (letters, numbers, ., _, - only).' },
        { status: 400 }
      );
    }

    const tempPassword =
      password && String(password).trim().length >= 6
        ? String(password).trim()
        : 'Admin@' + Math.floor(1000 + Math.random() * 9000);

    const db = getDb();
    const [byUsername, byEmail] = await Promise.all([
      db.collection(COLLECTIONS.USERS).where('username', '==', cleanUsername).limit(1).get(),
      db.collection(COLLECTIONS.USERS).where('email', '==', cleanEmail).limit(1).get(),
    ]);

    if (!byUsername.empty || !byEmail.empty) {
      return NextResponse.json(
        { error: 'An account with this username or email address already exists.' },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const [newAdminId, logId] = await Promise.all([
      nextId(COLLECTIONS.USERS),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    const adminDoc: UserDoc = {
      id: newAdminId,
      username: cleanUsername,
      email: cleanEmail,
      password_hash: hashPassword(tempPassword),
      full_name: cleanName,
      role: 'admin',
      is_super_admin: 0,
      is_active: 1,
      created_at: now,
      updated_at: now,
    };

    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.USERS).doc(String(newAdminId)), adminDoc);
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'ADMIN_ACCOUNT_CREATED',
      `Created Event Admin account for "${cleanName}" (@${cleanUsername}, ${cleanEmail})`
    );
    await batch.commit();

    let emailSent = false;
    let emailError: string | null = null;
    if (send_email) {
      if (!isEmailConfigured()) {
        emailError = 'SMTP email is not configured.';
      } else {
        try {
          const origin = new URL(request.url).origin;
          await sendAdminCredentialsEmail({
            toEmail: cleanEmail,
            fullName: cleanName,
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
    }

    return NextResponse.json({
      success: true,
      adminId: newAdminId,
      username: cleanUsername,
      emailSent,
      emailError,
      message: emailSent
        ? `Event Admin created and credentials emailed to ${cleanEmail}!`
        : 'Event Admin account created successfully.',
    });
  } catch (error: any) {
    console.error('Create admin error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to create admin account' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !isSuperAdmin(user)) {
      return NextResponse.json(
        { error: 'Unauthorized: Super Admin access required' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { admin_id, name, email, is_active, new_password, send_email = false } = body;

    if (!admin_id) {
      return NextResponse.json({ error: 'Admin ID is required' }, { status: 400 });
    }

    const targetId = Number(admin_id);
    const db = getDb();
    const targetRef = db.collection(COLLECTIONS.USERS).doc(String(targetId));
    const targetSnap = await targetRef.get();

    if (!targetSnap.exists) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    const target = targetSnap.data() as UserDoc;
    if (target.role !== 'admin') {
      return NextResponse.json({ error: 'Target account is not an admin' }, { status: 400 });
    }

    if (is_active !== undefined && !is_active && (target.id === user.id || isSuperAdmin(target))) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own or the Super Admin account.' },
        { status: 400 }
      );
    }

    const nextEmail = email !== undefined ? String(email).trim().toLowerCase() : target.email;
    if (nextEmail !== target.email) {
      const dupSnap = await db
        .collection(COLLECTIONS.USERS)
        .where('email', '==', nextEmail)
        .limit(1)
        .get();
      if (!dupSnap.empty) {
        return NextResponse.json(
          { error: 'Another account is already using this email address.' },
          { status: 400 }
        );
      }
    }

    const updates: Partial<UserDoc> = {
      full_name: name !== undefined ? String(name).trim() : target.full_name,
      email: nextEmail,
      is_active: is_active !== undefined ? (is_active ? 1 : 0) : target.is_active,
      updated_at: new Date().toISOString(),
    };

    const trimmedNewPass = new_password ? String(new_password).trim() : '';
    if (trimmedNewPass) {
      if (trimmedNewPass.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters long.' },
          { status: 400 }
        );
      }
      updates.password_hash = hashPassword(trimmedNewPass);
    }

    const logId = await nextId(COLLECTIONS.ACTIVITY_LOGS);
    const batch = db.batch();
    batch.update(targetRef, updates);
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'ADMIN_ACCOUNT_UPDATED',
      `Updated admin account "${updates.full_name}" (@${target.username})`
    );
    await batch.commit();

    let emailSent = false;
    let emailError: string | null = null;
    if (send_email && trimmedNewPass) {
      if (!isEmailConfigured()) {
        emailError = 'SMTP email is not configured.';
      } else {
        try {
          const origin = new URL(request.url).origin;
          await sendAdminCredentialsEmail({
            toEmail: updates.email || target.email,
            fullName: updates.full_name || target.full_name,
            username: target.username,
            password: trimmedNewPass,
            loginUrl: `${origin}/login`,
            isReset: true,
          });
          emailSent = true;
        } catch (mailErr: any) {
          emailError = mailErr?.message || 'Failed to send reset email.';
        }
      }
    }

    return NextResponse.json({
      success: true,
      emailSent,
      emailError,
      message: emailSent
        ? 'Admin updated and new password emailed successfully.'
        : 'Admin account updated successfully.',
    });
  } catch (error: any) {
    console.error('Update admin error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update admin account' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !isSuperAdmin(user)) {
      return NextResponse.json(
        { error: 'Unauthorized: Super Admin access required' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const adminIdStr = searchParams.get('admin_id');
    if (!adminIdStr) {
      return NextResponse.json({ error: 'admin_id parameter is required' }, { status: 400 });
    }

    const targetId = parseInt(adminIdStr, 10);
    if (isNaN(targetId)) {
      return NextResponse.json({ error: 'Invalid admin_id' }, { status: 400 });
    }

    if (targetId === user.id || targetId === 1) {
      return NextResponse.json(
        { error: 'Cannot delete the Super Admin account or your own active account.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const targetRef = db.collection(COLLECTIONS.USERS).doc(String(targetId));
    const [targetSnap, ownedCompsSnap, ownedJudgesSnap, logId] = await Promise.all([
      targetRef.get(),
      db.collection(COLLECTIONS.COMPETITIONS).where('created_by', '==', targetId).get(),
      db.collection(COLLECTIONS.JUDGES).where('created_by', '==', targetId).get(),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    if (!targetSnap.exists) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    const target = targetSnap.data() as UserDoc;
    if (target.role !== 'admin' || isSuperAdmin(target)) {
      return NextResponse.json(
        { error: 'Only Event Admin accounts can be deleted here.' },
        { status: 400 }
      );
    }

    // Reassign orphaned competitions & judges to Super Admin so no event data is lost
    const batch = db.batch();
    for (const d of ownedCompsSnap.docs) {
      batch.update(d.ref, { created_by: user.id });
    }
    for (const d of ownedJudgesSnap.docs) {
      batch.update(d.ref, { created_by: user.id });
    }
    batch.delete(targetRef);
    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'ADMIN_ACCOUNT_DELETED',
      `Deleted Event Admin "${target.full_name}" (@${target.username}). Reassigned ${ownedCompsSnap.size} competition(s) and ${ownedJudgesSnap.size} judge(s) to Super Admin.`
    );
    await batch.commit();

    return NextResponse.json({
      success: true,
      reassignedCompetitions: ownedCompsSnap.size,
      reassignedJudges: ownedJudgesSnap.size,
      message:
        ownedCompsSnap.size > 0 || ownedJudgesSnap.size > 0
          ? `Admin deleted. ${ownedCompsSnap.size} competition(s) and ${ownedJudgesSnap.size} judge(s) were transferred to you.`
          : 'Event Admin account deleted successfully.',
    });
  } catch (error: any) {
    console.error('Delete admin error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete admin account' },
      { status: 500 }
    );
  }
}

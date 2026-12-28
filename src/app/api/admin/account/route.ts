import { NextResponse } from 'next/server';
import { COLLECTIONS, getDb, logActivity, UserDoc } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/auth-crypto';
import { getCurrentUser, setSessionCookie } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser || authUser.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const {
      full_name,
      username,
      email,
      current_password,
      new_password,
    } = body;

    const db = getDb();
    const userRef = db.collection(COLLECTIONS.USERS).doc(String(authUser.id));
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    const currentUser = userSnap.data() as UserDoc;

    const nextName = full_name !== undefined ? String(full_name).trim() : currentUser.full_name;
    const nextUsername =
      username !== undefined ? String(username).trim().toLowerCase() : currentUser.username;
    const nextEmail =
      email !== undefined ? String(email).trim().toLowerCase() : currentUser.email;

    if (!nextName || !nextUsername || !nextEmail) {
      return NextResponse.json(
        { error: 'Full name, username, and email cannot be empty.' },
        { status: 400 }
      );
    }

    const isSensitiveChange =
      nextEmail !== currentUser.email ||
      nextUsername !== currentUser.username ||
      Boolean(new_password);

    if (isSensitiveChange) {
      if (!current_password || !verifyPassword(String(current_password), currentUser.password_hash)) {
        return NextResponse.json(
          { error: 'Current password is incorrect.' },
          { status: 401 }
        );
      }
    }

    // Check username uniqueness if changed
    if (nextUsername !== currentUser.username) {
      const existingUser = await db
        .collection(COLLECTIONS.USERS)
        .where('username', '==', nextUsername)
        .limit(1)
        .get();
      if (!existingUser.empty) {
        return NextResponse.json(
          { error: 'That username is already taken by another account.' },
          { status: 400 }
        );
      }
    }

    // Check email uniqueness if changed
    if (nextEmail !== currentUser.email) {
      const existingEmail = await db
        .collection(COLLECTIONS.USERS)
        .where('email', '==', nextEmail)
        .limit(1)
        .get();
      if (!existingEmail.empty) {
        return NextResponse.json(
          { error: 'That email address is already registered to another account.' },
          { status: 400 }
        );
      }
    }

    const updates: Partial<UserDoc> = {
      full_name: nextName,
      username: nextUsername,
      email: nextEmail,
      updated_at: new Date().toISOString(),
    };

    if (new_password) {
      const trimmedNew = String(new_password).trim();
      if (trimmedNew.length < 8) {
        return NextResponse.json(
          { error: 'New password must be at least 8 characters long.' },
          { status: 400 }
        );
      }
      updates.password_hash = hashPassword(trimmedNew);
    }

    await userRef.update(updates);

    const updatedAuthUser = {
      ...authUser,
      full_name: nextName,
      username: nextUsername,
      email: nextEmail,
    };
    setSessionCookie(updatedAuthUser);

    await logActivity(
      authUser.id,
      nextName,
      new_password ? 'ADMIN_PASSWORD_CHANGED' : 'ADMIN_PROFILE_UPDATED',
      new_password
        ? 'Updated admin account settings and password'
        : `Updated admin profile (${nextUsername}, ${nextEmail})`
    );

    return NextResponse.json({
      success: true,
      user: updatedAuthUser,
      message: new_password
        ? 'Account settings and password updated successfully!'
        : 'Admin profile updated successfully!',
    });
  } catch (error: any) {
    console.error('Admin account update error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update admin account' },
      { status: 500 }
    );
  }
}

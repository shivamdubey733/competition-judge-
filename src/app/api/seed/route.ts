import { NextResponse } from 'next/server';
import { COLLECTIONS, getDb, seedDatabase } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function POST() {
  try {
    const db = getDb();
    const existingUsers = await db.collection(COLLECTIONS.USERS).limit(1).get();
    const isEmpty = existingUsers.empty;

    // Security: Once any user exists, ONLY an authenticated admin can reset/re-seed.
    if (!isEmpty) {
      const user = await getCurrentUser();
      if (!user || user.role !== 'admin') {
        return NextResponse.json(
          { error: 'Unauthorized: Admin access required to reset database' },
          { status: 403 }
        );
      }
    }

    await seedDatabase(!isEmpty);

    return NextResponse.json({
      success: true,
      message: 'Firestore database successfully seeded with competitions, teams, judges, and scores!',
    });
  } catch (error: any) {
    console.error('Seed API error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to seed database' }, { status: 500 });
  }
}

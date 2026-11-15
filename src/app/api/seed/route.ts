import { NextResponse } from 'next/server';
import { getDatabase, seedDatabase } from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export async function POST() {
  try {
    const user = await getCurrentUser();
    // Allow admin or initial setup
    if (user && user.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required to reset database' }, { status: 403 });
    }

    const db = getDatabase();

    // Clean all tables
    db.exec(`
      DELETE FROM activity_logs;
      DELETE FROM evaluation_scores;
      DELETE FROM evaluations;
      DELETE FROM judging_criteria;
      DELETE FROM competition_judges;
      DELETE FROM team_members;
      DELETE FROM teams;
      DELETE FROM competitions;
      DELETE FROM judges;
      DELETE FROM users;
    `);

    seedDatabase(db);

    return NextResponse.json({
      success: true,
      message: 'Database successfully re-seeded with realistic competitions, teams, judges, and scores!',
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to seed database' }, { status: 500 });
  }
}

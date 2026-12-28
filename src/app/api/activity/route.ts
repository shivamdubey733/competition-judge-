import { NextResponse } from 'next/server';
import { ActivityLogDoc, COLLECTIONS, CompetitionDoc, getDb } from '@/lib/db';
import { canManageCompetition, isSuperAdmin } from '@/lib/auth-guards';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const competitionIdStr = searchParams.get('competition_id');
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '100', 10)));

    const db = getDb();
    const [logsSnap, compsSnap] = await Promise.all([
      competitionIdStr
        ? db
            .collection(COLLECTIONS.ACTIVITY_LOGS)
            .where('competition_id', '==', parseInt(competitionIdStr, 10))
            .get()
        : db.collection(COLLECTIONS.ACTIVITY_LOGS).get(),
      db.collection(COLLECTIONS.COMPETITIONS).get(),
    ]);

    const compNames = new Map<number, string>();
    const allowedCompIds = new Set<number>();
    for (const d of compsSnap.docs) {
      const c = d.data() as CompetitionDoc;
      compNames.set(c.id, c.name);
      if (canManageCompetition(user, c)) {
        allowedCompIds.add(c.id);
      }
    }

    const superAdmin = isSuperAdmin(user);
    if (competitionIdStr) {
      const reqCompId = parseInt(competitionIdStr, 10);
      if (!superAdmin && !allowedCompIds.has(reqCompId)) {
        return NextResponse.json(
          { error: 'Forbidden: You can only view logs for your own competitions.' },
          { status: 403 }
        );
      }
    }

    const logs = logsSnap.docs
      .map((d) => d.data() as ActivityLogDoc)
      .filter((log) => {
        if (superAdmin) return true;
        if (log.competition_id) return allowedCompIds.has(log.competition_id);
        return log.user_id === user.id;
      })
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map((log) => ({
        ...log,
        competition_name: log.competition_id ? compNames.get(log.competition_id) || null : null,
      }));

    return NextResponse.json({ logs });
  } catch (error: any) {
    console.error('Activity logs error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to fetch activity logs' }, { status: 500 });
  }
}

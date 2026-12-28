import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  CompetitionJudgeDoc,
  EvaluationDoc,
  getDb,
  JudgingCriterionDoc,
  nextId,
  nextIds,
  TeamDoc,
} from '@/lib/db';
import { getCurrentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const STATUS_ORDER: Record<string, number> = {
  Active: 1,
  Upcoming: 2,
  Completed: 3,
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get('status');

    const db = getDb();
    const [compsSnap, teamsSnap, cjSnap, criteriaSnap, evalsSnap] = await Promise.all([
      statusFilter && ['Upcoming', 'Active', 'Completed'].includes(statusFilter)
        ? db.collection(COLLECTIONS.COMPETITIONS).where('status', '==', statusFilter).get()
        : db.collection(COLLECTIONS.COMPETITIONS).get(),
      db.collection(COLLECTIONS.TEAMS).get(),
      db.collection(COLLECTIONS.COMPETITION_JUDGES).get(),
      db.collection(COLLECTIONS.JUDGING_CRITERIA).get(),
      db.collection(COLLECTIONS.EVALUATIONS).get(),
    ]);

    const teams = teamsSnap.docs.map((d) => d.data() as TeamDoc);
    const cjList = cjSnap.docs.map((d) => d.data() as CompetitionJudgeDoc);
    const criteria = criteriaSnap.docs.map((d) => d.data() as JudgingCriterionDoc);
    const evals = evalsSnap.docs.map((d) => d.data() as EvaluationDoc);

    const competitions = compsSnap.docs
      .map((d) => d.data() as CompetitionDoc)
      .sort((a, b) => (STATUS_ORDER[a.status] || 9) - (STATUS_ORDER[b.status] || 9) || b.id - a.id)
      .map((c) => {
        const compCriteria = criteria.filter((cr) => cr.competition_id === c.id);
        return {
          ...c,
          team_count: teams.filter((t) => t.competition_id === c.id).length,
          judge_count: cjList.filter((cj) => cj.competition_id === c.id).length,
          criteria_count: compCriteria.length,
          total_max_marks: compCriteria.reduce((sum, cr) => sum + Number(cr.max_marks), 0),
          submitted_evaluations: evals.filter(
            (e) => e.competition_id === c.id && e.status === 'submitted'
          ).length,
        };
      });

    return NextResponse.json({ competitions });
  } catch (error: any) {
    console.error('Competitions GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch competitions' },
      { status: 500 }
    );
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
      description,
      event_date,
      venue,
      status = 'Upcoming',
      max_teams = 10,
      max_judges = 5,
      init_default_criteria = true,
    } = body;

    if (!name || !event_date || !venue) {
      return NextResponse.json(
        { error: 'Competition name, event date, and venue are required.' },
        { status: 400 }
      );
    }

    const validStatus: 'Upcoming' | 'Active' | 'Completed' = [
      'Upcoming',
      'Active',
      'Completed',
    ].includes(status)
      ? status
      : 'Upcoming';
    const now = new Date().toISOString();
    const db = getDb();

    const defaultCriteria = init_default_criteria
      ? [
          { name: 'Innovation & Originality', desc: 'Novelty of idea and creative thinking', max: 20, order: 1 },
          { name: 'Technical Implementation', desc: 'Architecture, engineering quality and robustness', max: 20, order: 2 },
          { name: 'Presentation & Pitch', desc: 'Clarity, slide deck and demo delivery', max: 15, order: 3 },
          { name: 'Problem Solving Impact', desc: 'Real-world utility and practical significance', max: 15, order: 4 },
          { name: 'Practical Applicability', desc: 'Feasibility to scale and cost viability', max: 15, order: 5 },
          { name: 'Teamwork & Execution', desc: 'Team collaboration and stage presence', max: 15, order: 6 },
        ]
      : [];

    const [newCompId, critIds, logId] = await Promise.all([
      nextId(COLLECTIONS.COMPETITIONS),
      nextIds(COLLECTIONS.JUDGING_CRITERIA, defaultCriteria.length),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    const compDoc: CompetitionDoc = {
      id: newCompId,
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      event_date: String(event_date),
      venue: String(venue).trim(),
      status: validStatus,
      max_teams: Number(max_teams) || 10,
      max_judges: Number(max_judges) || 5,
      is_results_published: 0,
      is_finalized: 0,
      created_at: now,
      updated_at: now,
    };

    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.COMPETITIONS).doc(String(newCompId)), compDoc);

    defaultCriteria.forEach((crit, idx) => {
      const critId = critIds[idx];
      batch.set(db.collection(COLLECTIONS.JUDGING_CRITERIA).doc(String(critId)), {
        id: critId,
        competition_id: newCompId,
        name: crit.name,
        description: crit.desc,
        max_marks: crit.max,
        order_index: crit.order,
        created_at: now,
      });
    });

    addActivityToBatch(
      batch,
      logId,
      user.id,
      user.full_name,
      'COMPETITION_CREATED',
      `Created competition: "${name}" (${validStatus})`,
      newCompId
    );

    await batch.commit();

    return NextResponse.json({
      success: true,
      competitionId: newCompId,
      message: 'Competition created successfully',
    });
  } catch (error: any) {
    console.error('Competitions POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to create competition' },
      { status: 500 }
    );
  }
}

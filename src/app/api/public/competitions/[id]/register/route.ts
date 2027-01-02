import { NextResponse } from 'next/server';
import {
  addActivityToBatch,
  COLLECTIONS,
  CompetitionDoc,
  getDb,
  nextId,
  nextIds,
  TeamDoc,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function evaluateRegistrationState(comp: CompetitionDoc, currentTeams: number) {
  const maxTeams = Number(comp.max_teams) || 0;
  const isOpen = Boolean(comp.is_registration_open);
  const spotsLeft = maxTeams > 0 ? Math.max(0, maxTeams - currentTeams) : null;

  if (comp.status === 'Completed' || comp.is_finalized) {
    return {
      can_register: false,
      spots_left: 0,
      reason: 'This competition has already ended and is no longer accepting team registrations.',
    };
  }
  if (!isOpen) {
    return {
      can_register: false,
      spots_left: spotsLeft,
      reason: 'Public self-registration is currently closed for this competition. Contact the organizer if you need to be added.',
    };
  }
  if (maxTeams > 0 && currentTeams >= maxTeams) {
    return {
      can_register: false,
      spots_left: 0,
      reason: `All ${maxTeams} team slots have been filled. Contact the organizer for waitlist options.`,
    };
  }
  return {
    can_register: true,
    spots_left: spotsLeft,
    reason: null,
  };
}

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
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
    const currentTeams = teamsSnap.size;
    const state = evaluateRegistrationState(comp, currentTeams);

    return NextResponse.json({
      competition: {
        id: comp.id,
        name: comp.name,
        description: comp.description || '',
        event_date: comp.event_date,
        venue: comp.venue,
        status: comp.status,
        max_teams: Number(comp.max_teams) || 0,
        max_members_per_team: Number(comp.max_members_per_team) || 0,
        current_teams: currentTeams,
        is_registration_open: Boolean(comp.is_registration_open),
        ...state,
      },
    });
  } catch (error: any) {
    console.error('Public registration GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load competition details' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const competitionId = parseInt(params.id, 10);
    if (isNaN(competitionId)) {
      return NextResponse.json({ error: 'Invalid competition ID' }, { status: 400 });
    }

    const body = await request.json();

    // Honeypot anti-spam check
    if (body.website && String(body.website).trim().length > 0) {
      return NextResponse.json({ error: 'Submission rejected' }, { status: 400 });
    }

    const teamName = String(body.team_name || '').trim();
    const college = String(body.college || '').trim().slice(0, 150);
    const contactEmail = String(body.contact_email || '').trim().toLowerCase();
    const description = String(body.description || '').trim();
    const rawMembers = Array.isArray(body.members) ? body.members : [];

    if (teamName.length < 2 || teamName.length > 100) {
      return NextResponse.json(
        { error: 'Please enter a valid team name (2–100 characters).' },
        { status: 400 }
      );
    }

    if (college.length < 2) {
      return NextResponse.json(
        { error: 'Please enter your college or institution name.' },
        { status: 400 }
      );
    }

    if (!contactEmail || !EMAIL_REGEX.test(contactEmail)) {
      return NextResponse.json(
        { error: 'Please enter a valid contact email address.' },
        { status: 400 }
      );
    }

    const nonEmptyMembers = rawMembers.filter(
      (m: any) => m && typeof m.name === 'string' && m.name.trim().length > 0
    );

    if (nonEmptyMembers.length === 0) {
      return NextResponse.json(
        { error: 'Please add at least one team member name.' },
        { status: 400 }
      );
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
    const state = evaluateRegistrationState(comp, teamsSnap.size);
    if (!state.can_register) {
      return NextResponse.json(
        { error: state.reason || 'Registration is not open for this competition.' },
        { status: 403 }
      );
    }

    const configuredMax = Number(comp.max_members_per_team) || 0;
    const effectiveMaxMembers = configuredMax > 0 ? configuredMax : 15;
    if (nonEmptyMembers.length > effectiveMaxMembers) {
      return NextResponse.json(
        {
          error: `This competition allows a maximum of ${effectiveMaxMembers} member${effectiveMaxMembers === 1 ? '' : 's'} per team. You entered ${nonEmptyMembers.length}.`,
        },
        { status: 400 }
      );
    }

    const validMembers = nonEmptyMembers.map((m: any, idx: number) => ({
      name: String(m.name).trim().slice(0, 80),
      role: m.role ? String(m.role).trim().slice(0, 40) : idx === 0 ? 'Team Lead' : 'Member',
      email: m.email ? String(m.email).trim().toLowerCase().slice(0, 100) : '',
      phone: m.phone ? String(m.phone).trim().slice(0, 30) : '',
    }));

    // Prevent duplicate team names inside the same competition
    const lowerName = teamName.toLowerCase();
    const duplicate = teamsSnap.docs.some(
      (d) => String((d.data() as TeamDoc).name || '').trim().toLowerCase() === lowerName
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `A team named "${teamName}" is already registered in this competition.` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const [teamId, memberIds, logId] = await Promise.all([
      nextId(COLLECTIONS.TEAMS),
      nextIds(COLLECTIONS.TEAM_MEMBERS, validMembers.length),
      nextId(COLLECTIONS.ACTIVITY_LOGS),
    ]);

    const regNumber = `REG-${String(teamId).padStart(3, '0')}`;

    const teamDoc: TeamDoc = {
      id: teamId,
      competition_id: competitionId,
      name: teamName,
      reg_number: regNumber,
      college,
      description: description.slice(0, 500),
      contact_email: contactEmail,
      created_at: now,
      updated_at: now,
    };

    const batch = db.batch();
    batch.set(db.collection(COLLECTIONS.TEAMS).doc(String(teamId)), teamDoc);

    validMembers.forEach((m: { name: string; role: string; email: string; phone: string }, idx: number) => {
      const memberId = memberIds[idx];
      batch.set(db.collection(COLLECTIONS.TEAM_MEMBERS).doc(String(memberId)), {
        id: memberId,
        team_id: teamId,
        name: m.name,
        role: m.role,
        email: m.email,
        phone: m.phone,
        created_at: now,
      });
    });

    addActivityToBatch(
      batch,
      logId,
      null,
      `Self-Registration (${teamName})`,
      'TEAM_SELF_REGISTERED',
      `Team "${teamName}" (${regNumber}) self-registered with ${validMembers.length} member(s) via public link`,
      competitionId
    );

    await batch.commit();

    return NextResponse.json({
      success: true,
      reg_number: regNumber,
      team_name: teamName,
      members_count: validMembers.length,
      competition_name: comp.name,
      message: 'Your team has been registered successfully!',
    });
  } catch (error: any) {
    console.error('Public registration POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to submit registration' },
      { status: 500 }
    );
  }
}

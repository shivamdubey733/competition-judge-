import { CompetitionDoc, JudgeDoc, UserDoc } from './db';
import { AuthUser } from './session';

type AdminLike = Pick<AuthUser | UserDoc, 'id' | 'role'> & {
  is_super_admin?: number | boolean | null;
};

/**
 * The primary administrator account (ID 1 or explicitly flagged `is_super_admin`)
 * can manage other admin accounts and oversee all competitions.
 */
export function isSuperAdmin(user: AdminLike | null | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  return user.id === 1 || Boolean(user.is_super_admin);
}

/**
 * Determines whether an admin can view/edit/delete a specific competition.
 * Legacy competitions missing `created_by` belong to the Super Admin (ID 1).
 */
export function canManageCompetition(
  user: AdminLike | null | undefined,
  comp: Pick<CompetitionDoc, 'created_by'>
): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isSuperAdmin(user)) return true;
  const ownerId = comp.created_by ?? 1;
  return ownerId === user.id;
}

/**
 * Determines whether an admin can view/edit/assign/delete a specific judge account.
 * Legacy judges missing `created_by` belong to the Super Admin (ID 1).
 */
export function canManageJudge(
  user: AdminLike | null | undefined,
  judge: Pick<JudgeDoc, 'created_by'>
): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isSuperAdmin(user)) return true;
  const ownerId = judge.created_by ?? 1;
  return ownerId === user.id;
}

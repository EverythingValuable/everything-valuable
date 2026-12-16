// Ported from base44/functions/adminUpdateUser/entry.ts — keep the two in step
import { createClientFromRequest } from '../shim.js';


// Called by Admin › User Management. Updates notes, account status or role, and logs the change.
// Only admins can call it; only a super_admin can change roles; nobody can change their own role.

const ALLOWED = ['admin_notes', 'account_status', 'role'];
const ROLES = ['buyer', 'pending_seller', 'seller', 'admin', 'super_admin'];
const STATUSES = ['active', 'suspended', 'locked', 'deleted'];

export default async function handler(req) {
  try {
    const base44 = createClientFromRequest(req);
    const admin = await base44.auth.me();
    if (!admin || !['admin', 'super_admin'].includes(admin.role)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { target_user_id, updates = {}, reason = '' } = await req.json();
    if (!target_user_id) return Response.json({ error: 'target_user_id required' }, { status: 400 });

    const target = await base44.asServiceRole.entities.User.get(target_user_id);
    if (!target) return Response.json({ error: 'User not found' }, { status: 404 });

    const clean = {};
    for (const key of Object.keys(updates)) {
      if (ALLOWED.includes(key)) clean[key] = updates[key];
    }
    if (!Object.keys(clean).length) return Response.json({ error: 'Nothing to update' }, { status: 400 });

    if ('role' in clean) {
      if (admin.role !== 'super_admin') return Response.json({ error: 'Only a super admin can change roles.' }, { status: 403 });
      if (target.email === admin.email) return Response.json({ error: 'You cannot change your own role.' }, { status: 403 });
      if (!ROLES.includes(clean.role)) return Response.json({ error: 'Invalid role' }, { status: 400 });
    }
    if ('account_status' in clean) {
      if (!STATUSES.includes(clean.account_status)) return Response.json({ error: 'Invalid status' }, { status: 400 });
      if (target.email === admin.email) return Response.json({ error: 'You cannot change your own account status.' }, { status: 403 });
    }

    await base44.asServiceRole.entities.User.update(target_user_id, clean);

    const actionType = 'role' in clean ? 'role_changed'
      : clean.account_status === 'suspended' || clean.account_status === 'locked' ? 'account_suspended'
      : clean.account_status === 'active' ? 'account_restored'
      : 'note_added';
    const prevKey = Object.keys(clean)[0];
    await base44.asServiceRole.entities.AdminLog.create({
      admin_email: admin.email,
      action_type: actionType,
      affected_user_email: target.email,
      previous_value: String(target[prevKey] ?? ''),
      new_value: String(clean[prevKey] ?? ''),
      reason,
    });

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

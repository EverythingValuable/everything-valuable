// Forgot password: an emailed link that lets the account holder choose a new password.
// The link holds a random token; only its SHA-256 hash is stored. It works once, for one hour.

import { normEmail, setPassword } from './auth.js';
import { deliver, SITE } from './mailer.js';

const HOUR = 3600000;
const PER_HOUR = 3; // at most this many reset emails per address per hour

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

export async function requestPasswordReset(db, s, email) {
  const e = normEmail(email);
  if (!e) return { sent: false };
  const [u] = await s.filter('User', { email: e });
  if (!u || ['suspended', 'locked', 'deleted'].includes(u.account_status)) return { sent: false };
  const recent = (await s.filter('PasswordReset', { email: e })).filter((r) => Date.now() - new Date(r.created_date).getTime() < HOUR);
  if (recent.length >= PER_HOUR) return { sent: false, limited: true };

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await s.create('PasswordReset', { email: e, token_hash: await sha256(token), expires: new Date(Date.now() + HOUR).toISOString(), used: false }, 'system');
  await deliver(db, {
    to: e, kind: 'password_reset', subject: 'Reset your Everything Valuable password',
    body: `Someone asked to reset the password for your Everything Valuable account.\n\nChoose a new password here (the link works once, for one hour): ${SITE}/reset-password?token=${token}\n\nIf it wasn't you, ignore this email. Your password stays the same.`,
  }, 'system');
  return { sent: true };
}

export async function resetPassword(db, s, token, password) {
  if (!token || typeof token !== 'string') return { error: 'This reset link isn’t valid. Ask for a new one.' };
  if (!password || password.length < 8) return { error: 'Use a password of at least 8 characters.' };
  const [r] = await s.filter('PasswordReset', { token_hash: await sha256(token) });
  if (!r || r.used || new Date(r.expires).getTime() < Date.now()) return { error: 'This reset link has expired or was already used. Ask for a new one.' };
  await setPassword(db, r.email, password);
  await s.update('PasswordReset', r.id, { used: true, used_at: new Date().toISOString() });
  // Sign out everywhere else: whoever knew the old password shouldn't stay signed in
  await db.prepare('DELETE FROM sessions WHERE email = ?').bind(r.email).run();
  return { email: r.email };
}

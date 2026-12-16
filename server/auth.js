// Accounts and sign-in: passwords are hashed with PBKDF2, sessions live in D1 and travel in an HttpOnly cookie.

import { store } from './store.js';

const COOKIE = 'ev_session';
const SESSION_DAYS = 30;
const ITERATIONS = 100000; // the most Cloudflare Workers allow for PBKDF2

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));

export async function hashPassword(password, saltHex) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
  return { hash: hex(bits), salt: hex(salt) };
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const normEmail = (e) => String(e || '').trim().toLowerCase();

export async function setPassword(db, email, password) {
  const { hash, salt } = await hashPassword(password);
  await db.prepare('INSERT INTO credentials (email, hash, salt) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, salt = excluded.salt')
    .bind(normEmail(email), hash, salt).run();
}

export async function checkPassword(db, email, password) {
  const row = await db.prepare('SELECT hash, salt FROM credentials WHERE email = ?').bind(normEmail(email)).first();
  if (!row) return false;
  const { hash } = await hashPassword(password, row.salt);
  return sameString(hash, row.hash);
}

export async function createSession(db, email) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await db.prepare('INSERT INTO sessions (token, email, expires) VALUES (?, ?, ?)').bind(token, normEmail(email), expires).run();
  return { token, expires };
}

export function sessionCookie(token, expires) {
  if (!token) return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Expires=${new Date(expires).toUTCString()}`;
}

function readCookie(request) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return null;
}

export async function destroySession(db, request) {
  const token = readCookie(request);
  if (token) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
}

// Returns the signed-in User record, or null
export async function currentUser(db, request) {
  const token = readCookie(request);
  if (!token) return null;
  const row = await db.prepare('SELECT email, expires FROM sessions WHERE token = ?').bind(token).first();
  if (!row) return null;
  if (new Date(row.expires).getTime() < Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return null;
  }
  const [user] = await store(db).filter('User', { email: row.email });
  if (!user || user.account_status === 'suspended' || user.account_status === 'locked' || user.account_status === 'deleted') return null;
  return user;
}

export const isAdmin = (u) => !!u && (u.role === 'admin' || u.role === 'super_admin');
export const isSeller = (u) => !!u && (u.role === 'seller' || isAdmin(u));

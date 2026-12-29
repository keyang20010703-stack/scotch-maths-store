import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AuthSession, Env } from './types';

export const SESSION_COOKIE = 'scotch_store_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days
const PBKDF2_ITERATIONS = 50_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function derivePbkdf2(secret: string, salt: Uint8Array): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

export async function hashSecret(secret: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2(secret, salt);
  return `pbkdf2:${bytesToHex(salt)}:${bytesToHex(derived)}`;
}

export async function verifySecret(secret: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const salt = hexToBytes(parts[1]);
  const expected = hexToBytes(parts[2]);
  const actual = await derivePbkdf2(secret, salt);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual[i] ^ expected[i];
  }
  return diff === 0;
}

export function randomToken(byteLength = 32): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function createSession(
  db: D1Database,
  role: 'teacher' | 'student',
  studentId: number | null
): Promise<string> {
  const token = randomToken(32);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  await db
    .prepare(
      'INSERT INTO sessions (token, role, student_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(token, role, studentId, now.toISOString(), expires.toISOString())
    .run();
  return token;
}

export async function deleteSession(db: D1Database, token: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
}

export function setSessionCookie(c: Context<{ Bindings: Env }>, token: string): void {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isHttps,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(c: Context<{ Bindings: Env }>): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function getSession(c: Context<{ Bindings: Env }>): Promise<AuthSession | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;

  const row = await c.env.DB.prepare(
    'SELECT token, role, student_id, expires_at FROM sessions WHERE token = ?'
  )
    .bind(token)
    .first<{
      token: string;
      role: 'teacher' | 'student';
      student_id: number | null;
      expires_at: string;
    }>();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await deleteSession(c.env.DB, token);
    return null;
  }

  return {
    token: row.token,
    role: row.role,
    studentId: row.student_id,
  };
}

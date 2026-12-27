import { createHmac, timingSafeEqual } from 'node:crypto';
import { ROLES, rolePersona } from './rbac';
import type { RoleId, SessionResponse } from './types';

export const SESSION_COOKIE = 'scv_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const VALID_ROLES: RoleId[] = ['intern', 'engineer', 'manager', 'hr', 'finance', 'ceo'];

interface SessionPayload {
  role: RoleId;
  iat: number;
  exp: number;
}

function secret(): string {
  const s = process.env.SESSION_SECRET?.trim();
  if (s) return s;
  // Demo-safe fallback: sessions are signed but the default secret is public.
  return 'scv-demo-development-secret-change-me';
}

function sign(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url');
}

export function signSession(role: RoleId): { token: string; expiresAt: number } {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = { role, iat: now, exp: now + SESSION_TTL_SECONDS };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const token = `${body}.${sign(body)}`;
  return { token, expiresAt: payload.exp * 1000 };
}

export function verifySession(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!VALID_ROLES.includes(payload.role)) return null;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function buildSessionResponse(role: RoleId, expiresAt: number): SessionResponse {
  const meta = ROLES[role];
  return {
    role,
    persona: rolePersona(role),
    meta,
    expiresAt,
  };
}

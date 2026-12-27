import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  VALID_ROLES,
  buildSessionResponse,
  signSession,
  verifySession,
} from '@/lib/session';
import type { RoleId } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const payload = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!payload) return NextResponse.json({ session: null });
  return NextResponse.json({ session: buildSessionResponse(payload.role, payload.exp * 1000) });
}

export async function POST(req: NextRequest) {
  let data: { role?: string };
  try {
    data = (await req.json()) as { role?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const role = data.role as RoleId;
  if (!role || !VALID_ROLES.includes(role)) {
    return NextResponse.json({ error: `Unknown role. Valid roles: ${VALID_ROLES.join(', ')}` }, { status: 400 });
  }
  const { token, expiresAt } = signSession(role);
  const session = buildSessionResponse(role, expiresAt);
  const res = NextResponse.json({ session });
  res.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: req.nextUrl.protocol === 'https:',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ session: null });
  res.cookies.set({
    name: SESSION_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: req.nextUrl.protocol === 'https:',
    path: '/',
    maxAge: 0,
  });
  return res;
}

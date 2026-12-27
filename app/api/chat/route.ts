import { NextRequest, NextResponse } from 'next/server';
import { runPipeline } from '@/lib/pipeline';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Very small in-memory rate limiter (per role). Serverless instances do not
// share memory, so this is a best-effort guard for the demo deployment.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(role: string): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  const recent = (hits.get(role) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(role, recent);
    return { limited: true, retryAfterSec: Math.ceil((WINDOW_MS - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(role, recent);
  return { limited: false, retryAfterSec: 0 };
}

export async function POST(req: NextRequest) {
  const session = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) {
    return NextResponse.json(
      { error: 'No valid role session. Pick a role to start a session first.' },
      { status: 401 },
    );
  }

  let data: { prompt?: string };
  try {
    data = (await req.json()) as { prompt?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const prompt = (data.prompt ?? '').trim();
  if (!prompt) return NextResponse.json({ error: 'Prompt is empty.' }, { status: 400 });
  if (prompt.length > 1000) return NextResponse.json({ error: 'Prompt too long (max 1000 characters).' }, { status: 400 });

  const rl = rateLimited(session.role);
  if (rl.limited) {
    return NextResponse.json(
      { error: `Rate limit reached for this role (${MAX_PER_WINDOW} requests/min). Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  try {
    const result = await runPipeline(session.role, prompt);
    return NextResponse.json({ result });
  } catch (err) {
    console.error('[chat] pipeline error', err);
    return NextResponse.json({ error: 'The pipeline hit an unexpected error. Check server logs.' }, { status: 500 });
  }
}

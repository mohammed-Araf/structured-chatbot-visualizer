import { NextResponse } from 'next/server';
import { getModelNames, isKeyConfigured } from '@/lib/gemini';
import { PRICING } from '@/lib/router';
import type { HealthResult } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const names = getModelNames();
  const body: HealthResult = {
    keyConfigured: isKeyConfigured(),
    flashModel: names.flash,
    proModel: names.pro,
    pricing: PRICING,
  };
  return NextResponse.json(body);
}

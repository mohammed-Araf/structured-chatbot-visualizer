import { NextResponse } from 'next/server';
import { getApiKeyCount, getModelNames } from '@/lib/gemini';
import { PRICING } from '@/lib/router';
import type { HealthResult } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const names = getModelNames();
  const keyCount = getApiKeyCount();
  const body: HealthResult = {
    keyConfigured: keyCount > 0,
    keyCount,
    flashModel: names.flash,
    proModel: names.pro,
    pricing: PRICING,
  };
  return NextResponse.json(body);
}

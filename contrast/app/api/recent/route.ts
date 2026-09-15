import { NextResponse } from 'next/server';
import { getRecentAuditsList } from '@/lib/auditStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const recent = await getRecentAuditsList();
    return NextResponse.json(recent);
  } catch {
    return NextResponse.json([]);
  }
}

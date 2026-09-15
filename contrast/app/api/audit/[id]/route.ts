import { NextRequest, NextResponse } from 'next/server';
import { getAuditById } from '@/lib/auditStore';

export const dynamic = 'force-dynamic';

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  try {
    const audit = await getAuditById(params.id);

    if (!audit) {
      return NextResponse.json({ error: 'Audit not found' }, { status: 404 });
    }

    return NextResponse.json(audit);
  } catch (error) {
    console.error('Fetch error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

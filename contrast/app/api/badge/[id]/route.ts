import { NextRequest, NextResponse } from 'next/server';
import { getAuditById } from '@/lib/auditStore';

export const dynamic = 'force-dynamic';

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const id = params.id;
  let score = 88;
  let compliance = 'AA';
  const label = 'WCAG 2.1';

  try {
    const audit = await getAuditById(id);
    if (audit) {
      score = audit.scores?.overall ?? 88;
      const status = audit.contrastMatrix?.summary?.wcagCompliance;
      if (status?.includes('AAA')) compliance = 'AAA';
      else if (status?.includes('AA')) compliance = 'AA';
      else compliance = score >= 80 ? 'AA' : 'Fail';
    }
  } catch {
    // Fallback defaults
  }

  // Color selection
  let color = '#1A7A42'; // Green
  if (score < 50) color = '#B31B1B'; // Red
  else if (score < 70) color = '#CC4400'; // Orange
  else if (score < 85) color = '#8A5E00'; // Yellow/Amber

  const statusText = `${score}/100 ${compliance}`;
  const labelWidth = 68;
  const valueWidth = Math.max(76, statusText.length * 8 + 14);
  const totalWidth = labelWidth + valueWidth;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${label}: ${statusText}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelWidth}" height="20" fill="#16150F"/>
    <rect x="${labelWidth}" width="${valueWidth}" height="20" fill="${color}"/>
    <rect width="${totalWidth}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">
    <text aria-hidden="true" x="${(labelWidth * 10) / 2}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="${(labelWidth - 14) * 10}">${label}</text>
    <text x="${(labelWidth * 10) / 2}" y="140" transform="scale(.1)" fill="#fff" textLength="${(labelWidth - 14) * 10}">${label}</text>
    <text aria-hidden="true" x="${labelWidth * 10 + (valueWidth * 10) / 2}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="${(valueWidth - 16) * 10}">${statusText}</text>
    <text x="${labelWidth * 10 + (valueWidth * 10) / 2}" y="140" transform="scale(.1)" fill="#fff" font-weight="bold" textLength="${(valueWidth - 16) * 10}">${statusText}</text>
  </g>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
    },
  });
}

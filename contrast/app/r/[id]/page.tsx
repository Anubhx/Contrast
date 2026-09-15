import { notFound } from 'next/navigation';
import { ResultsLayout } from '@/components/results/ResultsLayout';
import { getAuditById } from '@/lib/auditStore';

interface SharePageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: SharePageProps) {
  const result = await getAuditById(params.id);
  if (!result) {
    return {
      title: 'Audit Not Found — Contrast',
      description: 'The requested accessibility audit report could not be found.',
    };
  }

  const domain = new URL(result.url).hostname;
  const score = result.scores.overall;
  const wcagStatus =
    result.contrastMatrix?.summary?.wcagCompliance ||
    (score >= 85 ? 'WCAG AA Verified' : score >= 70 ? 'WCAG AA Partial' : 'Needs Improvement');

  const title = `${domain} — Score: ${score}/100 • ${wcagStatus}`;
  const description = `Color accessibility audit and WCAG 2.1 contrast matrix for ${domain}. Normal text (4.5:1), large text (3:1), and UI components scored in under 15 seconds.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      url: `https://getcontrast.vercel.app/r/${params.id}`,
      images: [
        {
          url: `/api/og/${params.id}`,
          width: 1200,
          height: 630,
          alt: `${domain} Accessibility Scorecard`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`/api/og/${params.id}`],
    },
  };
}

export default async function ShareReportPage({ params }: SharePageProps) {
  const result = await getAuditById(params.id);

  if (!result) {
    notFound();
  }

  return <ResultsLayout result={result} />;
}

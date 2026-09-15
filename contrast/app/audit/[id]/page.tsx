import { notFound } from "next/navigation";
import { ResultsLayout } from "@/components/results/ResultsLayout";
import { getAuditById } from "@/lib/auditStore";

interface AuditPageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: AuditPageProps) {
  const result = await getAuditById(params.id);
  if (!result) return { title: "Audit Not Found — Contrast" };

  const domain = new URL(result.url).hostname;
  const score = result.scores.overall;
  const wcagStatus =
    result.contrastMatrix?.summary?.wcagCompliance ||
    (score >= 85 ? "WCAG AA Verified" : score >= 70 ? "WCAG AA Partial" : "Needs Improvement");

  const title = `${domain} — Score: ${score}/100 • ${wcagStatus}`;

  return {
    title,
    description: `Color accessibility audit and WCAG 2.1 contrast matrix for ${domain}. Scored ${score}/100.`,
    openGraph: {
      title,
      images: [`/api/og/${params.id}`],
    },
    twitter: {
      card: "summary_large_image",
      title,
      images: [`/api/og/${params.id}`],
    },
  };
}

export default async function AuditPage({ params }: AuditPageProps) {
  const result = await getAuditById(params.id);

  if (!result) {
    notFound();
  }

  return <ResultsLayout result={result} />;
}

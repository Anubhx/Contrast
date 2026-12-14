import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { cleanAxeViolations } from '@/lib/cleanAxeIssue';
import { connectToBrowserless } from '@/lib/browserless';
import { AxeBuilder } from '@axe-core/playwright';
import { detectButtonDrift } from '@/lib/detectors/buttonDrift';
import { detectSpacingDrift } from '@/lib/detectors/spacingDrift';
import { detectTypographyDrift } from '@/lib/detectors/typographyDrift';
import { detectColorDrift } from '@/lib/detectors/colorDrift';
import { calculateScores } from '@/lib/scoring';
import { explainFindings } from '@/lib/gemini';
import { generateContrastMatrix } from '@/lib/contrastMatrix';
import { saveAudit, getCachedAuditByHash } from '@/lib/auditStore';
import { runZeroCostAudit } from '@/lib/zeroCostScanner';
import { createPerAuditHostChecker, isSafePublicUrl } from '@/lib/ssrf';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipHits.get(ip) ?? []).filter(ts => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
}

export async function POST(req: Request) {
  try {
    const { url } = await req.json();
    // Normalise — add https:// only when missing, never double-prefix
    const rawUrl = typeof url === 'string' ? url.trim() : '';
    if (!rawUrl) return NextResponse.json({ error: 'URL is required.' }, { status: 400 });
    const normalizedInput = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(normalizedInput);
    } catch {
      return NextResponse.json({ error: 'Invalid URL.' }, { status: 400 });
    }
    if (!(await isSafePublicUrl(parsedUrl))) {
      return NextResponse.json({ error: 'URL must be a public http(s) address.' }, { status: 400 });
    }
    const url_ = parsedUrl.toString();

    // Normalize URL for caching
    const normalizedUrl = `${parsedUrl.origin}${parsedUrl.pathname}`.replace(/\/$/, '').toLowerCase();
    const urlHash = crypto.createHash('sha256').update(normalizedUrl).digest('hex');

    // Check if Browserless is configured
    const hasBrowserless = Boolean(process.env.BROWSERLESS_API_KEY);

    // Check Cache (in-memory + Supabase) — bypass stale pre-screenshot cache when Browserless is enabled
    try {
      const cached = await getCachedAuditByHash(urlHash);
      if (cached && cached.id && (!hasBrowserless || cached.screenshotUrl)) {
        return NextResponse.json({ id: cached.id });
      }
    } catch (e) {
      console.warn('Cache lookup skipped', e);
    }

    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (isRateLimited(clientIp)) {
      return NextResponse.json({ error: 'Rate limit exceeded. Try again in a minute.' }, { status: 429 });
    }

    const id = crypto.randomUUID();

    if (!hasBrowserless) {
      // ZERO-COST direct web scanner execution
      const zeroCostResult = await runZeroCostAudit(url_, id);
      await saveAudit({
        id,
        url: url_,
        url_hash: urlHash,
        domain: parsedUrl.hostname,
        overall_score: zeroCostResult.scores.overall,
        result: zeroCostResult,
        created_at: new Date().toISOString(),
      });
      return NextResponse.json({ id });
    }

    // Attempt Browserless execution with fallback to zero-cost scanner
    let browser;
    let extractedData: {
      buttons: { borderRadius: string; padding: string; backgroundColor: string; borderStyle: string }[];
      spacing: number[];
      typography: { fontFamily: string; fontSize: string; fontWeight: string }[];
      colors: string[];
    } = { buttons: [], spacing: [], typography: [], colors: [] };
    let accessibilityScanResults: Awaited<ReturnType<AxeBuilder['analyze']>> | null = null;
    let screenshotUrl: string | null = null;

    try {
      browser = await connectToBrowserless();
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();

      const checkHost = createPerAuditHostChecker();
      await page.route('**/*', async route => {
        try {
          const reqUrl = new URL(route.request().url());
          if (reqUrl.protocol === 'data:' || reqUrl.protocol === 'blob:') {
            return route.continue();
          }
          if (!(await checkHost(reqUrl))) {
            return route.abort();
          }
        } catch {
          return route.abort();
        }
        return route.continue();
      });

      await page.goto(url_, { waitUntil: 'networkidle', timeout: 15000 });

      // Extract DOM data
      extractedData = await page.evaluate(() => {
        const buttonElements = Array.from(
          document.querySelectorAll('button, a[role="button"], input[type="button"], input[type="submit"]')
        );
        const buttons = buttonElements.map(el => {
          const style = window.getComputedStyle(el);
          return {
            borderRadius: style.borderRadius,
            padding: style.padding,
            backgroundColor: style.backgroundColor,
            borderStyle: style.borderStyle,
          };
        });

        const allElements = Array.from(document.querySelectorAll('*'));
        const spacingValues: number[] = [];
        const textElements: { fontFamily: string; fontSize: string; fontWeight: string }[] = [];
        const colors = new Set<string>();

        allElements.forEach(el => {
          const style = window.getComputedStyle(el);

          ['marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight'].forEach(
            prop => {
              const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();
              const val = parseFloat(style.getPropertyValue(cssProp));
              if (!isNaN(val) && val > 0) spacingValues.push(val);
            }
          );

          if (el.textContent && el.textContent.trim().length > 0 && el.children.length === 0) {
            textElements.push({
              fontFamily: style.fontFamily,
              fontSize: style.fontSize,
              fontWeight: style.fontWeight,
            });
          }

          if (style.color && style.color !== 'rgba(0, 0, 0, 0)') colors.add(style.color);
          if (style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)') colors.add(style.backgroundColor);
        });

        return {
          buttons,
          spacing: spacingValues,
          typography: textElements,
          colors: Array.from(colors),
        };
      });

      accessibilityScanResults = await new AxeBuilder({ page }).analyze();

      try {
        const shot = await page.screenshot({ type: 'jpeg', quality: 70, fullPage: false });
        screenshotUrl = `data:image/jpeg;base64,${shot.toString('base64')}`;
      } catch (shotErr) {
        console.warn('Screenshot capture skipped:', shotErr);
      }
    } catch (browserError) {
      console.warn('Browserless scan encountered an issue, falling back to Zero-Cost direct scanner:', browserError);
      const fallbackResult = await runZeroCostAudit(url_, id);
      await saveAudit({
        id,
        url: url_,
        url_hash: urlHash,
        domain: parsedUrl.hostname,
        overall_score: fallbackResult.scores.overall,
        result: fallbackResult,
        created_at: new Date().toISOString(),
      });
      return NextResponse.json({ id });
    } finally {
      if (browser) {
        await browser.close().catch(e => console.error('Failed to close browser', e));
      }
    }

    // Map axe violations to AuditIssue
    const issues = cleanAxeViolations(accessibilityScanResults?.violations ?? []);

    // Run detectors
    const buttonDrift = detectButtonDrift(extractedData.buttons);
    const spacingDrift = detectSpacingDrift(extractedData.spacing);
    const typographyDrift = detectTypographyDrift(extractedData.typography);
    const colorDrift = detectColorDrift(extractedData.colors);

    // Compute dominant colors and mathematical WCAG 2.1 contrast matrix
    const contrastMatrix = generateContrastMatrix(extractedData.colors);

    // Run Scoring
    const scores = calculateScores(issues);

    // Explain with Gemini — pass raw violations so it can reference real selectors
    const rawViolations = (accessibilityScanResults?.violations ?? []).map(v => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      description: v.description,
      nodes: v.nodes.map(n => ({
        target: (n.target as unknown as string[]) ?? [],
        failureSummary: n.failureSummary,
        html: n.html,
        any: n.any?.slice(0, 1).map(a => ({ id: a.id, data: a.data })),
        all: n.all?.slice(0, 1).map(a => ({ id: a.id, data: a.data })),
        none: n.none?.slice(0, 1).map(a => ({ id: a.id, data: a.data })),
      })),
    }));
    const explanation = await explainFindings(rawViolations);

    const auditResponse = {
      id,
      url: url_,
      auditedAt: new Date().toISOString(),
      score: scores.overall,
      screenshotUrl,
      scores: {
        contrast: scores.contrast,
        altText: scores.altText,
        typography: scores.typography,
        spacing: scores.spacing,
        overall: scores.overall,
      },
      dominantColors: contrastMatrix.palette,
      contrastMatrix,
      prioritizedFixes: {
        topFixes: explanation.topFixes.map(f => ({
          category: 'contrast' as const,
          severity: f.severity as 'critical' | 'warn',
          message: f.message,
          element: f.element,
          value: f.value,
        })),
        quickWins: explanation.quickWins.map(f => ({
          category: 'spacing' as const,
          severity: f.severity as 'critical' | 'warn',
          message: f.message,
          element: f.element,
          value: f.value,
        })),
      },
      estimatedImpact: {
        scoreIncrease: explanation.estimatedScoreGain,
      },
      issues,
      designSmells: {
        buttonDrift,
        spacingDrift,
        typographyDrift,
        colorDrift,
      },
      technicalDetails: {
        engine: 'Playwright + Axe-core',
        duration: 'Detected dynamically',
        viewport: '1440x900',
      },
    };

    // Save to resilient auditStore
    await saveAudit({
      id,
      url: url_,
      url_hash: urlHash,
      domain: parsedUrl.hostname,
      overall_score: scores.overall,
      result: auditResponse,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({ id });
  } catch (error: unknown) {
    console.error('Audit Error:', error);
    const msg = error instanceof Error ? error.message : 'Audit failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

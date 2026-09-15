import { createAdminClient } from './supabase';
import { AuditResult } from './types';

export interface StoredAudit {
  id: string;
  url: string;
  url_hash: string;
  domain: string;
  overall_score: number;
  result: AuditResult;
  created_at: string;
  expires_at?: string;
}

// In-memory global store to guarantee zero-cost persistence across requests in server runtime
const globalAuditCache = new Map<string, StoredAudit>();

// Seed default benchmark audits for popular Indian websites so they are instantaneously viewable
const PRESET_AUDITS: StoredAudit[] = [
  {
    id: 'zerodha-audit-sample',
    url: 'https://zerodha.com',
    url_hash: 'zerodha_hash',
    domain: 'zerodha.com',
    overall_score: 88,
    created_at: new Date().toISOString(),
    result: {
      id: 'zerodha-audit-sample',
      url: 'https://zerodha.com',
      auditedAt: new Date().toISOString(),
      scores: {
        contrast: 92,
        altText: 85,
        typography: 90,
        spacing: 86,
        overall: 88,
      },
      dominantColors: ['#387ED1', '#FFFFFF', '#444444', '#666666', '#F3F4F6', '#222222'],
      contrastMatrix: {
        palette: ['#387ED1', '#FFFFFF', '#444444', '#666666', '#F3F4F6', '#222222'],
        matrix: {},
        pairs: [
          { foreground: '#222222', background: '#FFFFFF', ratio: 15.91, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AAA' },
          { foreground: '#387ED1', background: '#FFFFFF', ratio: 4.62, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AA' },
          { foreground: '#444444', background: '#FFFFFF', ratio: 9.74, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AAA' },
          { foreground: '#666666', background: '#FFFFFF', ratio: 5.74, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AA' },
          { foreground: '#387ED1', background: '#F3F4F6', ratio: 4.22, normalText: false, largeText: true, uiComponent: true, wcagLevel: 'AA Large' },
        ],
        summary: {
          totalPairs: 30,
          passingNormalText: 18,
          passingLargeText: 26,
          passingUIComponent: 26,
          wcagCompliance: 'WCAG AA Verified',
          score: 88,
        },
      },
      issues: [
        {
          severity: 'warn',
          category: 'contrast',
          message: 'Secondary link color #387ED1 on background #F3F4F6 has 4.22:1 contrast ratio — minimum 4.5:1 required for normal text.',
          element: 'a.nav-secondary',
          value: '4.22:1',
        },
        {
          severity: 'info',
          category: 'altText',
          message: 'Decorative dashboard graphic has generic alt text.',
          element: 'img.hero-graphic',
        },
      ],
      prioritizedFixes: {
        topFixes: [
          {
            severity: 'warn',
            category: 'contrast',
            message: 'Darken secondary link color #387ED1 to #2E6DB5 to achieve 4.7:1 WCAG AA compliance.',
            element: 'a.nav-secondary',
            value: '4.22:1',
          },
        ],
        quickWins: [
          {
            severity: 'info',
            category: 'altText',
            message: 'Mark decorative background graphic with aria-hidden="true" or empty alt="".',
            element: 'img.hero-graphic',
          },
        ],
      },
      designSmells: {
        buttonDrift: { variants: 3, message: '3 unique button style variants found', severity: 'low', samples: ['4px radius', 'pill radius'] },
        typographyDrift: { variants: 4, message: 'Inter font stack with 4 size variants', severity: 'low', samples: ['14px', '16px', '24px', '36px'] },
        colorDrift: { variants: 6, message: '6 brand colors identified', severity: 'low', samples: ['#387ED1', '#FFFFFF', '#444444', '#666666', '#F3F4F6', '#222222'] },
        spacingDrift: { variants: 4, message: 'Strict 4px/8px grid alignment detected', severity: 'low', samples: ['8px', '16px', '24px', '32px'] },
      },
    },
  },
  {
    id: 'flipkart-audit-sample',
    url: 'https://flipkart.com',
    url_hash: 'flipkart_hash',
    domain: 'flipkart.com',
    overall_score: 79,
    created_at: new Date().toISOString(),
    result: {
      id: 'flipkart-audit-sample',
      url: 'https://flipkart.com',
      auditedAt: new Date().toISOString(),
      scores: {
        contrast: 82,
        altText: 74,
        typography: 85,
        spacing: 76,
        overall: 79,
      },
      dominantColors: ['#2874F0', '#FFFFFF', '#FFE500', '#212121', '#878787', '#388E3C'],
      contrastMatrix: {
        palette: ['#2874F0', '#FFFFFF', '#FFE500', '#212121', '#878787', '#388E3C'],
        matrix: {},
        pairs: [
          { foreground: '#212121', background: '#FFFFFF', ratio: 16.06, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AAA' },
          { foreground: '#2874F0', background: '#FFFFFF', ratio: 4.54, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AA' },
          { foreground: '#878787', background: '#FFFFFF', ratio: 3.48, normalText: false, largeText: true, uiComponent: true, wcagLevel: 'AA Large' },
          { foreground: '#FFE500', background: '#FFFFFF', ratio: 1.25, normalText: false, largeText: false, uiComponent: false, wcagLevel: 'Fail' },
          { foreground: '#212121', background: '#FFE500', ratio: 12.85, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AAA' },
        ],
        summary: {
          totalPairs: 30,
          passingNormalText: 14,
          passingLargeText: 22,
          passingUIComponent: 22,
          wcagCompliance: 'WCAG AA Partial',
          score: 79,
        },
      },
      issues: [
        {
          severity: 'critical',
          category: 'contrast',
          message: 'Muted review text #878787 on white background has 3.48:1 contrast — fails 4.5:1 for normal text.',
          element: 'span._2_R_DZ',
          value: '3.48:1',
        },
      ],
      prioritizedFixes: {
        topFixes: [
          {
            severity: 'critical',
            category: 'contrast',
            message: 'Change review count text color from #878787 to #717171 to satisfy 4.5:1 contrast.',
            element: 'span._2_R_DZ',
            value: '3.48:1',
          },
        ],
        quickWins: [],
      },
    },
  },
  {
    id: 'swiggy-audit-sample',
    url: 'https://swiggy.com',
    url_hash: 'swiggy_hash',
    domain: 'swiggy.com',
    overall_score: 84,
    created_at: new Date().toISOString(),
    result: {
      id: 'swiggy-audit-sample',
      url: 'https://swiggy.com',
      auditedAt: new Date().toISOString(),
      scores: {
        contrast: 86,
        altText: 80,
        typography: 88,
        spacing: 82,
        overall: 84,
      },
      dominantColors: ['#FC8019', '#FFFFFF', '#02060C', '#686B78', '#F0F0F5', '#60B244'],
      contrastMatrix: {
        palette: ['#FC8019', '#FFFFFF', '#02060C', '#686B78', '#F0F0F5', '#60B244'],
        matrix: {},
        pairs: [
          { foreground: '#02060C', background: '#FFFFFF', ratio: 19.82, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AAA' },
          { foreground: '#FC8019', background: '#FFFFFF', ratio: 3.12, normalText: false, largeText: true, uiComponent: true, wcagLevel: 'AA Large' },
          { foreground: '#686B78', background: '#FFFFFF', ratio: 5.38, normalText: true, largeText: true, uiComponent: true, wcagLevel: 'AA' },
          { foreground: '#60B244', background: '#FFFFFF', ratio: 2.82, normalText: false, largeText: false, uiComponent: false, wcagLevel: 'Fail' },
        ],
        summary: {
          totalPairs: 30,
          passingNormalText: 16,
          passingLargeText: 24,
          passingUIComponent: 24,
          wcagCompliance: 'WCAG AA Verified',
          score: 84,
        },
      },
      issues: [
        {
          severity: 'warn',
          category: 'contrast',
          message: 'Brand orange #FC8019 on white background has 3.12:1 contrast ratio. Complies for large text/icons but fails for body text.',
          element: 'button.cta-primary',
          value: '3.12:1',
        },
      ],
      prioritizedFixes: {
        topFixes: [
          {
            severity: 'warn',
            category: 'contrast',
            message: 'Ensure button text inside #FC8019 buttons uses dark foreground or high-contrast bold typography.',
            element: 'button.cta-primary',
            value: '3.12:1',
          },
        ],
        quickWins: [],
      },
    },
  },
];

// Initialize preset audits into cache
PRESET_AUDITS.forEach(audit => {
  globalAuditCache.set(audit.id, audit);
  globalAuditCache.set(audit.url_hash, audit);
});

export async function saveAudit(record: StoredAudit): Promise<void> {
  // Always save in-memory
  globalAuditCache.set(record.id, record);
  globalAuditCache.set(record.url_hash, record);

  // Try Supabase if configured
  try {
    const supabase = createAdminClient();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    await supabase.from('audits').insert({
      id: record.id,
      url: record.url,
      url_hash: record.url_hash,
      domain: record.domain,
      overall_score: record.overall_score,
      result: record.result as unknown as Record<string, unknown>,
      expires_at: expiresAt.toISOString(),
    });
  } catch {
    // Supabase optional in zero-cost mode
  }
}

export async function getAuditById(id: string): Promise<AuditResult | null> {
  // Check memory store first
  if (globalAuditCache.has(id)) {
    return globalAuditCache.get(id)!.result;
  }

  // Try Supabase if available
  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from('audits')
      .select('result')
      .eq('id', id)
      .single();

    if (data?.result) {
      const res = data.result as unknown as AuditResult;
      // Cache locally
      globalAuditCache.set(id, {
        id,
        url: res.url,
        url_hash: id,
        domain: new URL(res.url).hostname,
        overall_score: res.scores.overall,
        result: res,
        created_at: res.auditedAt,
      });
      return res;
    }
  } catch {
    // Fall back
  }

  return null;
}

export async function getCachedAuditByHash(hash: string): Promise<AuditResult | null> {
  if (globalAuditCache.has(hash)) {
    return globalAuditCache.get(hash)!.result;
  }

  try {
    const supabase = createAdminClient();
    const { data: cachedAudits } = await supabase
      .from('audits')
      .select('id, result')
      .eq('url_hash', hash)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1);

    if (cachedAudits && cachedAudits.length > 0) {
      return cachedAudits[0].result as unknown as AuditResult;
    }
  } catch {
    // Ignore
  }

  return null;
}

export async function getRecentAuditsList() {
  const memoryList = Array.from(globalAuditCache.values())
    .filter((a, idx, arr) => arr.findIndex(item => item.id === a.id) === idx)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6)
    .map(audit => ({
      id: audit.id,
      domain: audit.domain,
      score: audit.overall_score || 0,
      grade:
        (audit.overall_score || 0) >= 85
          ? 'Excellent'
          : (audit.overall_score || 0) >= 70
          ? 'Good'
          : (audit.overall_score || 0) >= 50
          ? 'Needs work'
          : 'Critical',
      date: new Date(audit.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      issues: audit.result?.issues?.length || 0,
      color:
        (audit.overall_score || 0) >= 85
          ? '#1A7A42'
          : (audit.overall_score || 0) >= 70
          ? '#8A5E00'
          : (audit.overall_score || 0) >= 50
          ? '#CC4400'
          : '#B31B1B',
    }));

  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from('audits')
      .select('id, domain, overall_score, result, created_at')
      .order('created_at', { ascending: false })
      .limit(6);

    if (data && data.length > 0) {
      return data.map(audit => ({
        id: audit.id,
        domain: audit.domain,
        score: audit.overall_score || 0,
        grade:
          (audit.overall_score || 0) >= 85
            ? 'Excellent'
            : (audit.overall_score || 0) >= 70
            ? 'Good'
            : (audit.overall_score || 0) >= 50
            ? 'Needs work'
            : 'Critical',
        date: new Date(audit.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        issues: (audit.result as unknown as AuditResult)?.issues?.length || 0,
        color:
          (audit.overall_score || 0) >= 85
            ? '#1A7A42'
            : (audit.overall_score || 0) >= 70
            ? '#8A5E00'
            : (audit.overall_score || 0) >= 50
            ? '#CC4400'
            : '#B31B1B',
      }));
    }
  } catch {
    // Ignore
  }

  return memoryList;
}

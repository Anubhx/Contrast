import { GoogleGenAI } from '@google/genai';

export interface GeminiFixItem {
  severity: 'critical' | 'warn';
  message: string;
  element: string;
  value?: string;
}

export interface GeminiResponse {
  topFixes: GeminiFixItem[];
  quickWins: GeminiFixItem[];
  estimatedScoreGain: number;
}

export interface AxeViolationInput {
  id: string;
  impact?: string | null;
  help: string;
  description?: string;
  nodes: Array<{
    target?: string[];
    failureSummary?: string;
    html?: string;
    any?: Array<{ id?: string; data?: unknown }>;
    all?: Array<{ id?: string; data?: unknown }>;
    none?: Array<{ id?: string; data?: unknown }>;
  }>;
}

const IMPACT_ORDER: Record<string, number> = {
  critical: 0,
  serious: 1,
  moderate: 2,
  minor: 3,
};

const WEIGHTS: Record<string, number> = {
  critical: 5,
  serious: 3,
  moderate: 1,
  minor: 0.5,
};

const BANNED_FLUFF_RE =
  /\b(improv|ensur|better|enhanc|optimi[sz]|user experience|accessible experience)\w*/i;

function computeScoreGain(violations: AxeViolationInput[]): number {
  const gain = violations.reduce(
    (sum, v) => sum + (WEIGHTS[v.impact ?? ''] ?? 0),
    0
  );
  return Math.min(20, Math.round(gain));
}

function measuredNumbers(v: AxeViolationInput): number[] {
  const n = v.nodes?.[0];
  const checks = [...(n?.any ?? []), ...(n?.all ?? []), ...(n?.none ?? [])];
  const out: number[] = [];
  for (const c of checks) {
    const d = c.data as Record<string, unknown> | undefined;
    if (!d) continue;
    if (typeof d.contrastRatio === 'number') out.push(d.contrastRatio);
    else if (typeof d.contrastRatio === 'string') out.push(parseFloat(d.contrastRatio));
    if (typeof d.minSize === 'number') out.push(d.minSize);
  }
  return out.filter(Number.isFinite);
}

function isGroundedValue(rawVal: string, v: AxeViolationInput): boolean {
  const cleaned = rawVal.replace(/:1$/, '').trim();
  if (!/^\d+(\.\d+)?([a-z%]+)?$/i.test(cleaned)) return false;
  const claimed = parseFloat(cleaned);
  const measured = measuredNumbers(v);
  return measured.length > 0 && measured.some(n => Math.abs(n - claimed) < 0.1);
}

function buildFallbackMessage(v: AxeViolationInput, element: string): string {
  const summary = v.nodes?.[0]?.failureSummary ?? '';
  const lines = summary
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  const fixLine = lines.find(
    l => !/^fix (any|all) of the following:/i.test(l)
  );
  const action = fixLine || v.description || v.help;
  return `${v.help} on ${element} — ${action}`;
}

function hasUngroundedNumbers(message: string, element: string, v: AxeViolationInput): boolean {
  const withoutSelector = message.split(element).join(' ');
  const claimedNums = (withoutSelector.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  if (claimedNums.length === 0) return false;

  const allowedText = [
    v.help,
    v.description ?? '',
    v.nodes?.[0]?.failureSummary ?? '',
    JSON.stringify(
      [...(v.nodes?.[0]?.any ?? []), ...(v.nodes?.[0]?.all ?? []), ...(v.nodes?.[0]?.none ?? [])]
        .map(c => {
          const d = c.data as Record<string, unknown> | undefined;
          return d ? { contrastRatio: d.contrastRatio, expectedContrastRatio: d.expectedContrastRatio, minSize: d.minSize } : null;
        })
    ),
  ].join(' ');
  const allowedNums = [
    ...measuredNumbers(v),
    ...(allowedText.match(/\d+(\.\d+)?/g) ?? []).map(Number),
  ];

  return claimedNums.some(c => !allowedNums.some(a => Math.abs(a - c) < 0.1));
}

export function selectTopViolations(violations: AxeViolationInput[], limit = 15) {
  return violations
    .filter(v => v.impact && v.nodes?.[0]?.target?.[0])
    .sort(
      (a, b) =>
        (IMPACT_ORDER[a.impact!] ?? 99) - (IMPACT_ORDER[b.impact!] ?? 99) ||
        b.nodes.length - a.nodes.length
    )
    .slice(0, limit)
    .map(v => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      ...(v.description ? { description: v.description } : {}),
      nodeCount: v.nodes.length,
      nodes: [
        {
          target: v.nodes[0].target,
          html: v.nodes[0].html?.slice(0, 200),
          failureSummary: v.nodes[0].failureSummary?.slice(0, 250),
          any: v.nodes[0].any?.slice(0, 1).map(a => ({ id: a.id, data: a.data })),
          all: v.nodes[0].all?.slice(0, 1).map(a => ({ id: a.id, data: a.data })),
          none: v.nodes[0].none?.slice(0, 1).map(a => ({ id: a.id, data: a.data })),
        },
      ],
    }));
}

/**
 * Validates and cleans model output against real axe-core violations.
 * Drops invented selectors/ruleIds, enforces bucket impact, and computes score gain in code.
 */
export function finalize(
  rawText: string,
  violations: AxeViolationInput[]
): GeminiResponse {
  const estimatedScoreGain = computeScoreGain(violations);
  const fallback: GeminiResponse = { topFixes: [], quickWins: [], estimatedScoreGain };

  let parsed: { topFixes?: unknown; quickWins?: unknown };
  try {
    parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
  } catch {
    return fallback;
  }

  const byId = new Map(violations.map(v => [v.id, v]));
  const seen = new Set<string>();

  const clean = (
    items: unknown,
    allowedImpacts: string[],
    max: number,
    severity: 'critical' | 'warn'
  ): GeminiFixItem[] =>
    (Array.isArray(items) ? items : [])
      .filter((f): f is Record<string, unknown> => {
        if (!f || typeof f !== 'object') return false;
        const item = f as Record<string, unknown>;
        const v = typeof item.ruleId === 'string' ? byId.get(item.ruleId) : undefined;
        if (!v || seen.has(v.id)) return false;
        if (!allowedImpacts.includes(v.impact ?? '')) return false;
        if (item.element !== v.nodes?.[0]?.target?.[0]) return false;
        if (typeof item.message !== 'string' || item.message.trim().length === 0) return false;
        seen.add(v.id);
        return true;
      })
      .slice(0, max)
      .map(f => {
        const v = byId.get(String(f.ruleId))!;
        const element = String(f.element);
        const rawVal = typeof f.value === 'string' ? f.value.trim() : '';
        const valueOk = rawVal.length > 0 && isGroundedValue(rawVal, v);
        const groundedVal = valueOk ? rawVal : undefined;

        let message = String(f.message).trim();
        if (
          (rawVal.length > 0 && !valueOk) ||
          BANNED_FLUFF_RE.test(message) ||
          hasUngroundedNumbers(message, element, v)
        ) {
          message = buildFallbackMessage(v, element);
        }

        return {
          severity,
          message,
          element,
          ...(groundedVal ? { value: groundedVal } : {}),
        };
      });

  const topFixes = clean(parsed.topFixes, ['critical', 'serious'], 3, 'critical');
  const quickWins = clean(parsed.quickWins, ['moderate', 'minor'], 2, 'warn');

  return { topFixes, quickWins, estimatedScoreGain };
}

export interface GeminiClientLike {
  models: {
    generateContent: (args: {
      model: string;
      contents: string;
      config: { temperature: number; responseMimeType: string };
    }) => Promise<{ text?: string }>;
  };
}

/**
 * Takes real axe violations and produces terse, selector-specific fixes.
 * Never invents issues — every fix must reference an actual violation ruleId and selector.
 */
export async function explainFindings(
  violations: AxeViolationInput[],
  clientOverride?: GeminiClientLike
): Promise<GeminiResponse> {
  if (!violations || violations.length === 0) {
    return { topFixes: [], quickWins: [], estimatedScoreGain: 0 };
  }

  const estimatedScoreGain = computeScoreGain(violations);
  const fallback: GeminiResponse = { topFixes: [], quickWins: [], estimatedScoreGain };

  const topViolations = selectTopViolations(violations, 15);
  if (topViolations.length === 0) return fallback;

  const hasTopBucket = topViolations.some(
    v => v.impact === 'critical' || v.impact === 'serious'
  );
  if (!hasTopBucket) {
    // Deterministic quickWins for moderate/minor-only pages without calling Gemini
    const quickWins: GeminiFixItem[] = topViolations.slice(0, 2).map(v => {
      const orig = violations.find(x => x.id === v.id)!;
      const element = orig.nodes[0].target![0];
      return {
        severity: 'warn',
        message: buildFallbackMessage(orig, element),
        element,
      };
    });
    return { topFixes: [], quickWins, estimatedScoreGain };
  }

  let ai: GeminiClientLike | undefined = clientOverride;
  if (!ai) {
    const keysEnv =
      process.env.GOOGLE_GENERATIVE_AI_API_KEYS ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!keysEnv) {
      console.warn(
        'No GOOGLE_GENERATIVE_AI_API_KEYS or GOOGLE_GENERATIVE_AI_API_KEY — skipping Gemini explanation.'
      );
      return fallback;
    }
    const keys = keysEnv.split(',').filter(k => k.trim().length > 0);
    const apiKey = keys[Math.floor(Math.random() * keys.length)].trim();
    ai = new GoogleGenAI({ apiKey }) as unknown as GeminiClientLike;
  }

  const prompt = `You are a senior accessibility engineer. Convert the axe-core violations below into a short audit summary.

GROUND RULES
- Use ONLY data present in the input. If a fact is not in the input, omit it. Never infer, estimate, or recall from memory.
- "ruleId" MUST be copied character-for-character from the violation's "id" field.
- "element" MUST be copied character-for-character from violation.nodes[0].target[0]. If that field is missing, skip the violation.
- "value" MUST come from the input (e.g. nodes[0].any[0].data.contrastRatio, or the measured value in nodes[0].failureSummary). If no measured value exists, omit the "value" key entirely. Do not compute or guess one.
- Describe the element using its tag/class/id from nodes[0].html or the selector. Do not invent names or roles.
- The fix action must come from violation.help, violation.description, or nodes[0].failureSummary. Do not add fixes that those fields do not support.

SELECTION
- The input is already sorted by impact, then nodeCount. Keep that order.
- topFixes: violations with impact "critical" or "serious" only. Take at most 3. Fewer is fine. Never pad.
- quickWins: violations with impact "moderate" or "minor" only. Take at most 2. Never pad.
- If no violations match a category, return [] for it.
- Each rule (violation.id) appears at most once across the whole output.

FIELDS
- topFixes[].severity: the violation's impact ("critical" or "serious").
- quickWins[].severity: "warn".
- message format: "<what is broken> on <element description> — <fix action or measured value>"
  Facts only. No motivation, no user-impact explanations, no words like "improve", "ensure", "better".
  Example: "contrast ratio 2.1:1 on .cta-button — minimum 4.5:1 required"
- estimatedScoreGain: set to 0 (it is computed by the application).

OUTPUT
Return a single JSON object and nothing else: no markdown, no code fences, no prose.
Schema:
{
  "topFixes": [ { "ruleId": "string", "severity": "critical|serious", "message": "string", "element": "string", "value": "string (optional)" } ],
  "quickWins": [ { "ruleId": "string", "severity": "warn", "message": "string", "element": "string" } ],
  "estimatedScoreGain": 0
}

VIOLATIONS (axe-core JSON):
${JSON.stringify(topViolations, null, 2)}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    });

    if (response.text) {
      return finalize(response.text, violations);
    }
    return fallback;
  } catch (error) {
    console.error('Gemini explanation failed:', error);
    return fallback;
  }
}

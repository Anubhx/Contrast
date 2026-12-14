import assert from 'node:assert/strict';
import {
  explainFindings,
  finalize,
  selectTopViolations,
  type AxeViolationInput,
  type GeminiClientLike,
} from '../lib/gemini';

// 2 critical (10) + 1 serious (3) + 3 moderate (3) = 16
const fixture: AxeViolationInput[] = [
  {
    id: 'button-name',
    impact: 'critical',
    help: 'Buttons must have discernible text',
    nodes: [
      {
        target: ['.cta-button'],
        html: '<button class="cta-button"></button>',
        failureSummary: 'Fix any of the following:\n  Element does not have inner text that is visible to screen readers',
      },
    ],
  },
  {
    id: 'image-alt',
    impact: 'critical',
    help: 'Images must have alternate text',
    nodes: [
      { target: ['img.hero'], html: '<img class="hero" />' },
      { target: ['img.card'], html: '<img class="card" />' },
    ],
  },
  {
    id: 'color-contrast',
    impact: 'serious',
    help: 'Elements must meet minimum color contrast ratio thresholds',
    nodes: [
      {
        target: ['.cta-button'], // duplicate selector with button-name
        html: '<button class="cta-button">Go</button>',
        failureSummary: 'Fix any of the following:\n  Element has insufficient color contrast of 2.1 (foreground color: #777777, background color: #ffffff, font size: 12.0pt, font weight: normal). Expected contrast ratio of 4.5:1',
        any: [
          {
            id: 'color-contrast',
            data: {
              contrastRatio: 2.1,
              expectedContrastRatio: '4.5:1',
              fontSize: '12.0pt',
              fgColor: '#777777',
            },
          },
        ],
      },
    ],
  },
  {
    id: 'heading-order',
    impact: 'moderate',
    help: 'Heading levels should only increase by one',
    description: 'Ensure the order of headings is semantically correct',
    nodes: [
      {
        target: ['h3.sub'],
        html: '<h3 class="sub">Info</h3>',
        failureSummary: 'Fix any of the following:\n  Heading order invalid',
      },
    ],
  },
  {
    id: 'region',
    impact: 'moderate',
    help: 'All page content should be contained by landmarks',
    nodes: [{ target: ['div.wrap'], html: '<div class="wrap"></div>' }],
  },
  {
    id: 'missing-target-rule',
    impact: 'moderate',
    help: 'Skipped from pre-filter because target is missing',
    nodes: [{ html: '<span>no target</span>' }],
  },
];

// 1. Pre-filter skips missing target and sorts critical (by nodeCount desc) -> serious -> moderate
const top = selectTopViolations(fixture, 15);
assert.equal(top.length, 5);
assert.equal(top[0].id, 'image-alt');
assert.equal(top[0].nodeCount, 2);
assert.equal(top[1].id, 'button-name');
assert.equal(top[2].id, 'color-contrast');

// 2. finalize() keeps valid duplicate-selector entries, drops invented ruleId/element/bucket mismatch,
//    strips hallucinated value, and rebuilds fallback message with "help on element — fixLine"
const mockModelOutput = JSON.stringify({
  topFixes: [
    { ruleId: 'button-name', severity: 'critical', message: 'improves accessibility with 12.1:1 on .cta-button', element: '.cta-button', value: '12.1:1' },
    { ruleId: 'color-contrast', severity: 'serious', message: 'contrast ratio 2.1:1 on .cta-button — minimum 4.5:1 required', element: '.cta-button', value: '2.1:1' },
    { ruleId: 'invented-rule', severity: 'critical', message: 'fake', element: '.fake' },
    { ruleId: 'heading-order', severity: 'critical', message: 'wrong bucket', element: 'h3.sub' },
  ],
  quickWins: [
    { ruleId: 'heading-order', severity: 'warn', message: 'ensuring sequential heading level on h3.sub', element: 'h3.sub' },
    { ruleId: 'region', severity: 'warn', message: 'content outside landmark on div.wrap — wrap in main', element: '.wrong-selector' },
  ],
  estimatedScoreGain: 99,
});

const result = finalize(mockModelOutput, fixture);

assert.equal(result.topFixes.length, 2);
assert.equal(result.topFixes[0].severity, 'critical');
assert.equal(result.topFixes[0].value, undefined);
assert.equal(
  result.topFixes[0].message,
  'Buttons must have discernible text on .cta-button — Element does not have inner text that is visible to screen readers'
);
assert.equal(result.topFixes[1].severity, 'critical');
assert.equal(result.topFixes[1].value, '2.1:1');

assert.equal(result.quickWins.length, 1);
assert.equal(result.quickWins[0].severity, 'warn');
assert.equal(result.quickWins[0].element, 'h3.sub');
assert.equal(
  result.quickWins[0].message,
  'Heading levels should only increase by one on h3.sub — Heading order invalid'
);

assert.equal(result.estimatedScoreGain, 16);

// 3. Reject 12.0pt / 4.5:1 / hex-digit collisions when contrastRatio is 2.1
const decoyResult = finalize(
  JSON.stringify({
    topFixes: [
      { ruleId: 'color-contrast', severity: 'serious', message: 'contrast ratio 12.0:1 on .cta-button', element: '.cta-button', value: '12.0:1' },
    ],
    quickWins: [],
    estimatedScoreGain: 0,
  }),
  fixture
);
assert.equal(decoyResult.topFixes[0].value, undefined);
assert.ok(decoyResult.topFixes[0].message.startsWith('Elements must meet minimum color contrast ratio thresholds on .cta-button — '));

// 4. Empty & moderate-only short-circuit without calling Gemini (throwing mock client proves 0 API calls)
const throwingClient: GeminiClientLike = {
  models: {
    generateContent: async () => {
      throw new Error('Gemini API should NOT have been called');
    },
  },
};

async function runAsyncChecks() {
  const emptyRes = await explainFindings([], throwingClient);
  assert.deepEqual(emptyRes, { topFixes: [], quickWins: [], estimatedScoreGain: 0 });

  const moderateOnly: AxeViolationInput[] = [
    {
      id: 'heading-order',
      impact: 'moderate',
      help: 'Heading levels should only increase by one',
      nodes: [
        {
          target: ['h3.sub'],
          html: '<h3 class="sub">Info</h3>',
          failureSummary: 'Fix any of the following:\n  Heading order invalid',
        },
      ],
    },
  ];
  const modRes = await explainFindings(moderateOnly, throwingClient);
  assert.equal(modRes.topFixes.length, 0);
  assert.equal(modRes.quickWins.length, 1);
  assert.equal(modRes.quickWins[0].message, 'Heading levels should only increase by one on h3.sub — Heading order invalid');
  assert.equal(modRes.estimatedScoreGain, 1);

  console.log('✅ geminiFinalize.test.ts passed!');
}

runAsyncChecks().catch(err => {
  console.error(err);
  process.exit(1);
});

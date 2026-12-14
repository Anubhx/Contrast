import assert from 'node:assert/strict';
import { explainFindings, finalize, selectTopViolations, type AxeViolationInput } from '../lib/gemini';

// 2 critical (10) + 1 serious (3) + 3 moderate (3) = 16
const fixture: AxeViolationInput[] = [
  {
    id: 'button-name',
    impact: 'critical',
    help: 'Buttons must have discernible text',
    nodes: [{ target: ['.cta-button'], html: '<button class="cta-button"></button>' }],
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
        any: [{ id: 'color-contrast', data: { contrastRatio: 2.1 } }],
      },
    ],
  },
  {
    id: 'heading-order',
    impact: 'moderate',
    help: 'Heading levels should only increase by one',
    nodes: [{ target: ['h3.sub'], html: '<h3 class="sub">Info</h3>' }],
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
//    strips hallucinated value (including 2.1 vs 12.1 numeric check), and sanitizes contradictory/fluff messages
const mockModelOutput = JSON.stringify({
  topFixes: [
    { ruleId: 'button-name', severity: 'critical', message: 'improve accessibility with 12.1:1 on .cta-button', element: '.cta-button', value: '12.1:1' },
    { ruleId: 'color-contrast', severity: 'serious', message: 'contrast ratio 2.1:1 on .cta-button — minimum 4.5:1 required', element: '.cta-button', value: '2.1:1' },
    { ruleId: 'invented-rule', severity: 'critical', message: 'fake', element: '.fake' },
    { ruleId: 'heading-order', severity: 'critical', message: 'wrong bucket', element: 'h3.sub' },
  ],
  quickWins: [
    { ruleId: 'heading-order', severity: 'warn', message: 'ensure sequential heading level on h3.sub', element: 'h3.sub' },
    { ruleId: 'region', severity: 'warn', message: 'content outside landmark on div.wrap — wrap in main', element: '.wrong-selector' },
  ],
  estimatedScoreGain: 99,
});

const result = finalize(mockModelOutput, fixture);

assert.equal(result.topFixes.length, 2);
assert.equal(result.topFixes[0].severity, 'critical');
assert.equal(result.topFixes[0].value, undefined); // hallucinated 12.1:1 stripped
assert.equal(result.topFixes[0].message, 'Buttons must have discernible text on .cta-button'); // fluff + unverified number replaced
assert.equal(result.topFixes[1].severity, 'critical'); // serious collapsed to critical
assert.equal(result.topFixes[1].value, '2.1:1'); // grounded 2.1:1 kept

assert.equal(result.quickWins.length, 1);
assert.equal(result.quickWins[0].severity, 'warn');
assert.equal(result.quickWins[0].element, 'h3.sub');
assert.equal(result.quickWins[0].message, 'Heading levels should only increase by one on h3.sub'); // banned "ensure" replaced

assert.equal(result.estimatedScoreGain, 16);

// Verify "2.1" does NOT match "12.1" numerically
const numericCollisionFixture: AxeViolationInput[] = [
  {
    id: 'color-contrast',
    impact: 'serious',
    help: 'Elements must meet minimum color contrast ratio thresholds',
    nodes: [{ target: ['.btn'], any: [{ id: 'color-contrast', data: { contrastRatio: 12.1 } }] }],
  },
];
const numericCollisionRes = finalize(
  JSON.stringify({
    topFixes: [{ ruleId: 'color-contrast', severity: 'serious', message: 'contrast ratio 2.1:1 on .btn', element: '.btn', value: '2.1:1' }],
    quickWins: [],
    estimatedScoreGain: 0,
  }),
  numericCollisionFixture
);
assert.equal(numericCollisionRes.topFixes[0].value, undefined);
assert.equal(numericCollisionRes.topFixes[0].message, 'Elements must meet minimum color contrast ratio thresholds on .btn');

// 3. Moderate-only violations -> topFixes must be []
const moderateOnly: AxeViolationInput[] = [
  {
    id: 'heading-order',
    impact: 'moderate',
    help: 'Heading levels should only increase by one',
    nodes: [{ target: ['h3.sub'], html: '<h3 class="sub">Info</h3>' }],
  },
];
const modResult = finalize(
  JSON.stringify({
    topFixes: [{ ruleId: 'heading-order', severity: 'critical', message: 'padded', element: 'h3.sub' }],
    quickWins: [{ ruleId: 'heading-order', severity: 'warn', message: 'skipped heading level on h3.sub', element: 'h3.sub' }],
    estimatedScoreGain: 0,
  }),
  moderateOnly
);
assert.equal(modResult.topFixes.length, 0);
assert.equal(modResult.quickWins.length, 1);
assert.equal(modResult.estimatedScoreGain, 1);

// 4. Empty violations short-circuits without API call
async function runAsyncChecks() {
  const emptyRes = await explainFindings([]);
  assert.deepEqual(emptyRes, { topFixes: [], quickWins: [], estimatedScoreGain: 0 });
  console.log('✅ geminiFinalize.test.ts passed!');
}

runAsyncChecks().catch(err => {
  console.error(err);
  process.exit(1);
});

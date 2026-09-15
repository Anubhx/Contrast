import {
  calculateContrastRatio,
  evaluateContrastPair,
  generateContrastMatrix,
  getRelativeLuminance,
  hexToRgb,
  normalizeToHex,
} from '../lib/contrastMatrix';
import { runZeroCostAudit } from '../lib/zeroCostScanner';
import { getAuditById } from '../lib/auditStore';

async function runVerification() {
  console.log('--- 1. Testing WCAG 2.1 Contrast Calculations ---');

  // Test absolute extremes
  const blackOnWhite = calculateContrastRatio('#000000', '#FFFFFF');
  console.log(`Black on White (#000000 on #FFFFFF): ${blackOnWhite}:1 (Expected: 21)`);
  if (blackOnWhite !== 21) throw new Error('Black on white contrast mismatch');

  const whiteOnWhite = calculateContrastRatio('#FFFFFF', '#FFFFFF');
  console.log(`White on White (#FFFFFF on #FFFFFF): ${whiteOnWhite}:1 (Expected: 1)`);
  if (whiteOnWhite !== 1) throw new Error('White on white contrast mismatch');

  // Test WCAG AA boundary (~4.5:1)
  const grayOnWhite = calculateContrastRatio('#767676', '#FFFFFF');
  console.log(`Gray on White (#767676 on #FFFFFF): ${grayOnWhite}:1 (Expected >= 4.5)`);
  const grayEval = evaluateContrastPair('#767676', '#FFFFFF');
  console.log('Evaluation #767676 on #FFFFFF:', {
    normalText: grayEval.normalText,
    largeText: grayEval.largeText,
    uiComponent: grayEval.uiComponent,
    level: grayEval.wcagLevel,
  });
  if (!grayEval.normalText) throw new Error('#767676 on #FFFFFF should pass normal text');

  // Test failing normal text but passing large text
  const lightGrayOnWhite = calculateContrastRatio('#888888', '#FFFFFF');
  console.log(`Light Gray on White (#888888 on #FFFFFF): ${lightGrayOnWhite}:1`);
  const lightGrayEval = evaluateContrastPair('#888888', '#FFFFFF');
  console.log('Evaluation #888888 on #FFFFFF:', {
    normalText: lightGrayEval.normalText,
    largeText: lightGrayEval.largeText,
    uiComponent: lightGrayEval.uiComponent,
    level: lightGrayEval.wcagLevel,
  });
  if (lightGrayEval.normalText !== false || lightGrayEval.largeText !== true) {
    throw new Error('#888888 on #FFFFFF should fail normal text but pass large text');
  }

  console.log('\n--- 2. Testing Contrast Matrix & Palette Generation ---');
  const palette = ['#2874F0', '#FFFFFF', '#FFE500', '#212121'];
  const matrixData = generateContrastMatrix(palette);
  console.log('Palette extracted:', matrixData.palette);
  console.log('Summary metrics:', matrixData.summary);
  if (matrixData.pairs.length !== 12) throw new Error('Expected 12 pairs for 4-color palette');

  console.log('\n--- 3. Testing 1-Click Popular Audits in AuditStore ---');
  const zerodha = await getAuditById('zerodha-audit-sample');
  console.log('Zerodha audit:', {
    id: zerodha?.id,
    url: zerodha?.url,
    score: zerodha?.scores.overall,
    matrixSummary: zerodha?.contrastMatrix?.summary.wcagCompliance,
  });
  if (!zerodha || zerodha.scores.overall !== 88) throw new Error('Zerodha audit sample missing or invalid');

  const flipkart = await getAuditById('flipkart-audit-sample');
  console.log('Flipkart audit:', {
    id: flipkart?.id,
    url: flipkart?.url,
    score: flipkart?.scores.overall,
  });
  if (!flipkart || flipkart.scores.overall !== 79) throw new Error('Flipkart audit sample missing or invalid');

  const swiggy = await getAuditById('swiggy-audit-sample');
  console.log('Swiggy audit:', {
    id: swiggy?.id,
    url: swiggy?.url,
    score: swiggy?.scores.overall,
  });
  if (!swiggy || swiggy.scores.overall !== 84) throw new Error('Swiggy audit sample missing or invalid');

  console.log('\n--- 4. Testing Zero-Cost Direct Web Scanner ---');
  const testId = 'test-' + Date.now();
  const scanResult = await runZeroCostAudit('https://zerodha.com', testId);
  console.log('Zero-Cost Scan of Zerodha:', {
    id: scanResult.id,
    score: scanResult.scores.overall,
    dominantColors: scanResult.dominantColors,
    matrixCompliance: scanResult.contrastMatrix?.summary.wcagCompliance,
    issuesFound: scanResult.issues.length,
  });
  if (!scanResult.contrastMatrix || scanResult.dominantColors?.length === 0) {
    throw new Error('Zero-cost scan did not produce contrast matrix');
  }

  console.log('\n✅ ALL VERIFICATION TESTS PASSED SUCCESSFULLY!');
}

runVerification().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});

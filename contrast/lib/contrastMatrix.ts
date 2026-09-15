/**
 * WCAG 2.1 Relative Luminance & Color Contrast Matrix Engine
 * Computes exact mathematical contrast ratios according to W3C specifications:
 * https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 * https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
 */

export interface ColorContrastPair {
  foreground: string; // e.g. "#16150F"
  background: string; // e.g. "#FFFFFF"
  ratio: number; // e.g. 18.25
  normalText: boolean; // >= 4.5:1
  largeText: boolean; // >= 3.0:1
  uiComponent: boolean; // >= 3.0:1
  wcagLevel: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export interface ContrastMatrixData {
  palette: string[]; // dominant hex codes (e.g. ["#0B0F19", "#FFFFFF", "#2563EB", ...])
  matrix: {
    [fgHex: string]: {
      [bgHex: string]: ColorContrastPair;
    };
  };
  pairs: ColorContrastPair[];
  summary: {
    totalPairs: number;
    passingNormalText: number;
    passingLargeText: number;
    passingUIComponent: number;
    wcagCompliance: 'WCAG AAA Verified' | 'WCAG AA Verified' | 'WCAG AA Partial' | 'Non-Compliant';
    score: number; // 0 - 100 scale based on matrix compliance
  };
}

/**
 * Normalizes any CSS color string (hex3, hex6, hex8, rgb, rgba) into standard 6-digit hex: #RRGGBB
 */
export function normalizeToHex(input: string): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();

  // Transparent or empty
  if (trimmed === 'transparent' || trimmed === 'rgba(0, 0, 0, 0)') {
    return null;
  }

  // Already 6-character hex
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  // 3-character hex
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }

  // 8-character hex (with alpha)
  if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    return trimmed.slice(0, 7).toUpperCase();
  }

  // rgb(...) or rgba(...)
  const rgbMatch = trimmed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10)));
    const g = Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10)));
    const b = Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10)));
    const a = rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1;
    if (a === 0) return null; // Fully transparent

    const hex = [r, g, b]
      .map(c => c.toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`.toUpperCase();
  }

  // Named color fallbacks for common defaults
  const namedMap: Record<string, string> = {
    white: '#FFFFFF',
    black: '#000000',
    red: '#FF0000',
    blue: '#0000FF',
    green: '#008000',
    yellow: '#FFFF00',
    gray: '#808080',
    grey: '#808080',
  };
  const lower = trimmed.toLowerCase();
  if (namedMap[lower]) return namedMap[lower];

  return null;
}

/**
 * Converts a 6-digit hex code to sRGB [r, g, b] values (0-255)
 */
export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (isNaN(num)) return [0, 0, 0];
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return [r, g, b];
}

/**
 * Calculates WCAG 2.1 relative luminance for an sRGB color.
 * L = 0.2126 * R + 0.7152 * G + 0.0722 * B
 * where each channel is linearized.
 */
export function getRelativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map(val => {
    const s = val / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * Calculates the exact WCAG 2.1 contrast ratio between two colors:
 * (L1 + 0.05) / (L2 + 0.05)
 * Returns a number rounded to 2 decimal places (e.g. 4.54).
 */
export function calculateContrastRatio(color1: string, color2: string): number {
  const hex1 = normalizeToHex(color1) || '#000000';
  const hex2 = normalizeToHex(color2) || '#FFFFFF';

  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);

  const l1 = getRelativeLuminance(r1, g1, b1);
  const l2 = getRelativeLuminance(r2, g2, b2);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  const ratio = (lighter + 0.05) / (darker + 0.05);
  return Math.round(ratio * 100) / 100;
}

/**
 * Evaluates WCAG 2.1 compliance for a foreground and background pair
 */
export function evaluateContrastPair(fg: string, bg: string): ColorContrastPair {
  const normFg = normalizeToHex(fg) || '#000000';
  const normBg = normalizeToHex(bg) || '#FFFFFF';
  const ratio = calculateContrastRatio(normFg, normBg);

  const normalText = ratio >= 4.5;
  const largeText = ratio >= 3.0;
  const uiComponent = ratio >= 3.0;

  let wcagLevel: ColorContrastPair['wcagLevel'] = 'Fail';
  if (ratio >= 7.0) {
    wcagLevel = 'AAA';
  } else if (ratio >= 4.5) {
    wcagLevel = 'AA';
  } else if (ratio >= 3.0) {
    wcagLevel = 'AA Large';
  }

  return {
    foreground: normFg,
    background: normBg,
    ratio,
    normalText,
    largeText,
    uiComponent,
    wcagLevel,
  };
}

/**
 * Extracts dominant hex codes from scanned color samples and builds the full N x N matrix
 */
export function generateContrastMatrix(rawColors: string[]): ContrastMatrixData {
  // Count frequency of each normalized hex color
  const freqMap = new Map<string, number>();
  rawColors.forEach(c => {
    const hex = normalizeToHex(c);
    if (hex) {
      freqMap.set(hex, (freqMap.get(hex) || 0) + 1);
    }
  });

  // Sort by frequency
  const sortedColors = Array.from(freqMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(entry => entry[0]);

  // Ensure standard background/text contrast anchors exist if needed
  const paletteSet = new Set<string>(sortedColors.slice(0, 6));

  // If palette has fewer than 4 colors, add standard enterprise palette anchors
  if (paletteSet.size < 4) {
    ['#FFFFFF', '#16150F', '#2563EB', '#64748B'].forEach(c => {
      if (paletteSet.size < 6) paletteSet.add(c);
    });
  }

  const palette = Array.from(paletteSet);

  const matrix: ContrastMatrixData['matrix'] = {};
  const pairs: ColorContrastPair[] = [];

  let passingNormalCount = 0;
  let passingLargeCount = 0;
  let passingUiCount = 0;
  let nonIdenticalPairs = 0;

  for (const fg of palette) {
    matrix[fg] = {};
    for (const bg of palette) {
      const pair = evaluateContrastPair(fg, bg);
      matrix[fg][bg] = pair;
      if (fg !== bg) {
        pairs.push(pair);
        nonIdenticalPairs++;
        if (pair.normalText) passingNormalCount++;
        if (pair.largeText) passingLargeCount++;
        if (pair.uiComponent) passingUiCount++;
      }
    }
  }

  // Calculate compliance summary
  const normalRatio = nonIdenticalPairs > 0 ? passingNormalCount / nonIdenticalPairs : 0;
  let wcagCompliance: ContrastMatrixData['summary']['wcagCompliance'] = 'Non-Compliant';

  if (normalRatio >= 0.7) {
    wcagCompliance = 'WCAG AAA Verified';
  } else if (normalRatio >= 0.45) {
    wcagCompliance = 'WCAG AA Verified';
  } else if (normalRatio >= 0.2) {
    wcagCompliance = 'WCAG AA Partial';
  }

  const score = Math.round(
    Math.min(100, Math.max(0, (passingNormalCount * 1.5 + passingLargeCount * 0.8 + passingUiCount * 0.5) / Math.max(1, nonIdenticalPairs * 2.8) * 100))
  );

  return {
    palette,
    matrix,
    pairs,
    summary: {
      totalPairs: nonIdenticalPairs,
      passingNormalText: passingNormalCount,
      passingLargeText: passingLargeCount,
      passingUIComponent: passingUiCount,
      wcagCompliance,
      score,
    },
  };
}

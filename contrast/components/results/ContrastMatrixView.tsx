"use client";

import React, { useState } from 'react';
import { ContrastMatrixData, ColorContrastPair } from '@/lib/types';

interface ContrastMatrixViewProps {
  data?: ContrastMatrixData;
  dominantColors?: string[];
}

export function ContrastMatrixView({ data }: ContrastMatrixViewProps) {
  const [filter, setFilter] = useState<'all' | 'fail-normal' | 'aaa' | 'ui-safe'>('all');
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [activeCell, setActiveCell] = useState<ColorContrastPair | null>(null);

  if (!data || !data.palette || data.palette.length === 0) {
    return null;
  }

  const { palette, matrix, summary } = data;

  const handleCopy = (color: string) => {
    navigator.clipboard.writeText(color);
    setCopiedColor(color);
    setTimeout(() => setCopiedColor(null), 1500);
  };

  const isPassFilter = (pair: ColorContrastPair) => {
    if (filter === 'fail-normal') return !pair.normalText;
    if (filter === 'aaa') return pair.wcagLevel === 'AAA';
    if (filter === 'ui-safe') return pair.uiComponent;
    return true;
  };

  return (
    <section
      aria-label="Color Palette & Contrast Matrix"
      className="mb-[32px] pt-[24px] border-t border-border"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[12px] mb-[20px]">
        <div>
          <div className="flex items-center gap-[8px]">
            <h2 className="text-[16px] font-semibold text-text-primary tracking-[-0.01em] m-0">
              Color Contrast Matrix & Palette
            </h2>
            <span
              className={`text-[10px] font-mono uppercase px-[8px] py-[2px] rounded-[4px] font-medium ${
                summary.wcagCompliance.includes('AAA')
                  ? 'bg-[#EBF7EE] text-[#1A7A42] border border-[#C2EAC9]'
                  : summary.wcagCompliance.includes('AA')
                  ? 'bg-[#F0F6FF] text-[#1E40AF] border border-[#BFDBFE]'
                  : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
              }`}
            >
              {summary.wcagCompliance}
            </span>
          </div>
          <p className="text-[12px] text-text-secondary mt-[3px]">
            WCAG 2.1 relative luminance audit across dominant brand & surface hex codes.
          </p>
        </div>

        {/* Matrix compliance metrics */}
        <div className="flex items-center gap-[12px] text-[11px] font-mono shrink-0">
          <div className="flex items-center gap-[5px] bg-[#F5F4F0] px-[10px] py-[4px] rounded-[6px] border border-border">
            <span className="text-text-tertiary">Normal Text (≥4.5:1):</span>
            <span className="font-semibold text-text-primary">
              {summary.passingNormalText}/{summary.totalPairs}
            </span>
          </div>
          <div className="flex items-center gap-[5px] bg-[#F5F4F0] px-[10px] py-[4px] rounded-[6px] border border-border">
            <span className="text-text-tertiary">Large / UI (≥3.0:1):</span>
            <span className="font-semibold text-text-primary">
              {summary.passingUIComponent}/{summary.totalPairs}
            </span>
          </div>
        </div>
      </div>

      {/* Dominant Palette Swatches */}
      <div className="mb-[24px]">
        <div className="text-[10px] font-mono text-text-quaternary uppercase tracking-widest mb-[8px]">
          Extracted Dominant Hex Palette ({palette.length} Colors)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-[10px]">
          {palette.map((hex) => {
            const isCopied = copiedColor === hex;
            return (
              <button
                key={hex}
                type="button"
                onClick={() => handleCopy(hex)}
                className="group relative flex items-center gap-[10px] p-[8px] bg-white rounded-[8px] border border-border hover:border-text-primary transition-all text-left cursor-pointer shadow-sm"
                title={`Click to copy ${hex}`}
              >
                <div
                  className="w-[32px] h-[32px] rounded-[6px] border border-black/10 shrink-0 shadow-inner"
                  style={{ backgroundColor: hex }}
                />
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-semibold text-text-primary truncate">
                    {hex}
                  </div>
                  <div className="text-[9px] text-text-tertiary group-hover:text-accent font-mono transition-colors">
                    {isCopied ? 'Copied!' : 'Copy Hex'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-[8px] mb-[12px] overflow-x-auto pb-[4px]">
        <div className="flex items-center gap-[4px]">
          <span className="text-[10px] font-mono text-text-tertiary uppercase tracking-wider mr-[6px]">
            Filter:
          </span>
          {[
            { id: 'all', label: 'All Pairs' },
            { id: 'fail-normal', label: 'Failing Normal Text (<4.5:1)' },
            { id: 'aaa', label: 'High Contrast (AAA ≥7:1)' },
            { id: 'ui-safe', label: 'UI Safe (≥3:1)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'all' | 'fail-normal' | 'aaa' | 'ui-safe')}
              className={`text-[11px] font-sans px-[10px] py-[3px] rounded-full transition-all cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-text-primary text-white font-medium'
                  : 'bg-white border border-[#D8D5CE] text-text-secondary hover:bg-[#F5F4F0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Legend */}
        <div className="hidden sm:flex items-center gap-[12px] text-[10px] font-mono text-text-tertiary shrink-0">
          <span className="flex items-center gap-[4px]">
            <span className="w-[8px] h-[8px] rounded-full bg-[#1A7A42]" /> Pass (AA / AAA)
          </span>
          <span className="flex items-center gap-[4px]">
            <span className="w-[8px] h-[8px] rounded-full bg-[#CC4400]" /> Large Only (3:1)
          </span>
          <span className="flex items-center gap-[4px]">
            <span className="w-[8px] h-[8px] rounded-full bg-[#B31B1B]" /> Fail
          </span>
        </div>
      </div>

      {/* Contrast Matrix Table */}
      <div className="border border-border rounded-[8px] bg-white overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead>
              <tr className="bg-[#FAF9F5] border-b border-border">
                <th className="p-[10px_14px] text-[10px] font-mono uppercase text-text-secondary w-[140px]">
                  Text (FG) ↓ / Bg →
                </th>
                {palette.map((bgHex) => (
                  <th
                    key={`th-${bgHex}`}
                    className="p-[10px_12px] text-center border-l border-border"
                  >
                    <div className="flex flex-col items-center gap-[3px]">
                      <div
                        className="w-[18px] h-[18px] rounded-[4px] border border-black/15 shadow-inner"
                        style={{ backgroundColor: bgHex }}
                        title={bgHex}
                      />
                      <span className="text-[10px] font-mono font-medium text-text-secondary">
                        {bgHex}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {palette.map((fgHex) => (
                <tr key={`tr-${fgHex}`} className="border-b border-border/80 hover:bg-[#FAFAFA]">
                  {/* Row Header (Foreground color) */}
                  <td className="p-[10px_14px] border-r border-border bg-[#FAF9F5]/50">
                    <div className="flex items-center gap-[8px]">
                      <div
                        className="w-[18px] h-[18px] rounded-[4px] border border-black/15 shadow-inner shrink-0"
                        style={{ backgroundColor: fgHex }}
                        title={fgHex}
                      />
                      <span className="text-[11px] font-mono font-semibold text-text-primary">
                        {fgHex}
                      </span>
                    </div>
                  </td>

                  {/* Matrix Cells */}
                  {palette.map((bgHex) => {
                    const pair = matrix[fgHex]?.[bgHex];
                    const isIdentical = fgHex === bgHex;

                    if (isIdentical) {
                      return (
                        <td
                          key={`cell-${fgHex}-${bgHex}`}
                          className="p-[8px] text-center border-l border-border bg-[#F5F4F0]/40 text-text-quaternary font-mono text-[11px]"
                        >
                          —
                        </td>
                      );
                    }

                    if (!pair) return null;

                    const matchesFilter = isPassFilter(pair);
                    const isHighlighted = activeCell?.foreground === fgHex && activeCell?.background === bgHex;

                    return (
                      <td
                        key={`cell-${fgHex}-${bgHex}`}
                        onMouseEnter={() => setActiveCell(pair)}
                        className={`p-[8px_10px] text-center border-l border-border transition-all cursor-pointer ${
                          !matchesFilter ? 'opacity-30' : ''
                        } ${isHighlighted ? 'bg-accent/10 ring-2 ring-accent inset-0' : 'hover:bg-[#F3F4F6]/60'}`}
                      >
                        <div className="flex flex-col items-center gap-[4px]">
                          {/* Live contrast ratio */}
                          <span
                            className={`font-mono text-[12px] font-bold ${
                              pair.ratio >= 4.5
                                ? 'text-[#1A7A42]'
                                : pair.ratio >= 3.0
                                ? 'text-[#8A5E00]'
                                : 'text-[#B31B1B]'
                            }`}
                          >
                            {pair.ratio}:1
                          </span>

                          {/* Pass/Fail indicators for Normal, Large, UI */}
                          <div className="flex items-center gap-[3px]">
                            <span
                              title={`Normal Text (4.5:1): ${pair.normalText ? 'PASS' : 'FAIL'}`}
                              className={`text-[8px] font-mono font-bold px-[3px] py-[1px] rounded-[2px] leading-none ${
                                pair.normalText
                                  ? 'bg-[#EBF7EE] text-[#1A7A42]'
                                  : 'bg-[#FEF2F2] text-[#B31B1B]'
                              }`}
                            >
                              N
                            </span>
                            <span
                              title={`Large Text (3:1): ${pair.largeText ? 'PASS' : 'FAIL'}`}
                              className={`text-[8px] font-mono font-bold px-[3px] py-[1px] rounded-[2px] leading-none ${
                                pair.largeText
                                  ? 'bg-[#EBF7EE] text-[#1A7A42]'
                                  : 'bg-[#FEF2F2] text-[#B31B1B]'
                              }`}
                            >
                              L
                            </span>
                            <span
                              title={`UI Component (3:1): ${pair.uiComponent ? 'PASS' : 'FAIL'}`}
                              className={`text-[8px] font-mono font-bold px-[3px] py-[1px] rounded-[2px] leading-none ${
                                pair.uiComponent
                                  ? 'bg-[#EBF7EE] text-[#1A7A42]'
                                  : 'bg-[#FEF2F2] text-[#B31B1B]'
                              }`}
                            >
                              UI
                            </span>
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Interactive Live Pair Inspector */}
        {activeCell && (
          <div className="p-[14px_18px] bg-[#FAF9F5] border-t border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-[12px]">
            <div className="flex items-center gap-[16px]">
              {/* Preview Box */}
              <div
                className="px-[16px] py-[10px] rounded-[6px] border border-black/10 font-medium text-[13px] shadow-sm flex items-center justify-center min-w-[130px]"
                style={{
                  color: activeCell.foreground,
                  backgroundColor: activeCell.background,
                }}
              >
                Sample Text Aa
              </div>

              <div>
                <div className="font-mono text-[12px] font-semibold text-text-primary">
                  {activeCell.foreground} on {activeCell.background} — {activeCell.ratio}:1 Ratio
                </div>
                <div className="flex items-center gap-[8px] text-[11px] font-mono text-text-secondary mt-[2px]">
                  <span>
                    Normal Text:{' '}
                    <strong className={activeCell.normalText ? 'text-[#1A7A42]' : 'text-[#B31B1B]'}>
                      {activeCell.normalText ? 'PASS (≥4.5:1)' : 'FAIL'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Large Text:{' '}
                    <strong className={activeCell.largeText ? 'text-[#1A7A42]' : 'text-[#B31B1B]'}>
                      {activeCell.largeText ? 'PASS (≥3:1)' : 'FAIL'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    UI Components:{' '}
                    <strong className={activeCell.uiComponent ? 'text-[#1A7A42]' : 'text-[#B31B1B]'}>
                      {activeCell.uiComponent ? 'PASS (≥3:1)' : 'FAIL'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="text-[10px] font-mono text-text-tertiary">
              Hover cells to inspect preview
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

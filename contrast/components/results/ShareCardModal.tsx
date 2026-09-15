"use client";

import React, { useState } from 'react';
import { AuditResult } from '@/lib/types';

interface ShareCardModalProps {
  result: AuditResult;
  isOpen: boolean;
  onClose: () => void;
}

export function ShareCardModal({ result, isOpen, onClose }: ShareCardModalProps) {
  const [copiedType, setCopiedType] = useState<string | null>(null);

  if (!isOpen) return null;

  const domain = new URL(result.url).hostname;
  const score = result.scores.overall;
  const wcagStatus =
    result.contrastMatrix?.summary?.wcagCompliance ||
    (score >= 85 ? 'WCAG AA Verified' : score >= 70 ? 'WCAG AA Partial' : 'Needs Improvement');

  const shareUrl = `https://getcontrast.vercel.app/r/${result.id}`;
  const badgeUrl = `https://getcontrast.vercel.app/api/badge/${result.id}`;
  const markdownBadge = `[![WCAG 2.1 Compliance](${badgeUrl})](${shareUrl})`;
  const htmlBadge = `<a href="${shareUrl}" target="_blank" rel="noopener noreferrer"><img src="${badgeUrl}" alt="WCAG 2.1 Score ${score}/100" /></a>`;

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-[16px] bg-black/50 backdrop-blur-sm animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[12px] border border-border max-w-[560px] w-full p-[24px] shadow-2xl relative overflow-hidden"
      >
        {/* Close button */}
        <button
          onClick={onClose}
          aria-label="Close share dialog"
          className="absolute top-[18px] right-[18px] text-text-tertiary hover:text-text-primary p-[6px] rounded-full hover:bg-[#F5F4F0] transition-colors"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Modal Header */}
        <div className="mb-[20px]">
          <span className="text-[10px] font-mono text-accent uppercase tracking-widest font-semibold">
            Shareable Scorecard & Badges
          </span>
          <h2 id="share-modal-title" className="text-[20px] font-bold text-text-primary tracking-[-0.02em] mt-[4px]">
            Share {domain} Audit Report
          </h2>
          <p className="text-[13px] text-text-secondary mt-[4px]">
            Public scorecard URL and WCAG 2.1 compliance badges for READMEs, pitch decks, and web footers.
          </p>
        </div>

        {/* Visual Preview Card */}
        <div className="bg-[#FAF9F5] border border-border rounded-[8px] p-[16px] mb-[20px]">
          <div className="flex items-center justify-between gap-[12px] mb-[12px]">
            <div>
              <div className="text-[11px] font-mono text-text-tertiary uppercase">Website Scorecard</div>
              <div className="text-[16px] font-bold text-text-primary truncate">{domain}</div>
            </div>
            <div className="flex items-center gap-[6px] bg-white px-[10px] py-[4px] rounded-full border border-border shadow-xs">
              <span className="w-[8px] h-[8px] rounded-full bg-grade-good" />
              <span className="font-mono text-[11px] font-bold text-text-primary">{score}/100</span>
            </div>
          </div>

          <div className="flex items-center gap-[10px] bg-white p-[10px_14px] rounded-[6px] border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/badge/${result.id}`}
              alt={`WCAG Badge for ${domain}`}
              className="h-[20px] shrink-0"
              onError={(e) => {
                // Fallback display if not yet cached
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <span className="text-[12px] font-mono text-text-secondary font-medium">
              Score: {score}/100 • {wcagStatus}
            </span>
          </div>
        </div>

        {/* Share Link Input */}
        <div className="mb-[18px]">
          <label className="block text-[11px] font-mono uppercase text-text-tertiary mb-[6px]">
            Shareable Report Card URL
          </label>
          <div className="flex gap-[8px]">
            <input
              readOnly
              value={shareUrl}
              className="flex-1 bg-[#F5F4F0] border border-border rounded-[6px] px-[12px] py-[8px] font-mono text-[12px] text-text-primary outline-none select-all"
            />
            <button
              type="button"
              onClick={() => copyToClipboard(shareUrl, 'link')}
              className="bg-accent text-white font-sans text-[12px] font-semibold px-[16px] py-[8px] rounded-[6px] hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            >
              {copiedType === 'link' ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        </div>

        {/* Embed Badges (Markdown & HTML) */}
        <div className="space-y-[12px] pt-[8px] border-t border-border">
          <div>
            <div className="flex items-center justify-between mb-[4px]">
              <label className="text-[11px] font-mono text-text-secondary">
                GitHub README Markdown Badge
              </label>
              <button
                type="button"
                onClick={() => copyToClipboard(markdownBadge, 'md')}
                className="text-[11px] font-mono text-accent hover:underline cursor-pointer"
              >
                {copiedType === 'md' ? 'Copied!' : 'Copy Markdown'}
              </button>
            </div>
            <input
              readOnly
              value={markdownBadge}
              className="w-full bg-[#F5F4F0] border border-border rounded-[4px] px-[10px] py-[6px] font-mono text-[11px] text-text-tertiary outline-none select-all"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-[4px]">
              <label className="text-[11px] font-mono text-text-secondary">
                HTML Embed Code
              </label>
              <button
                type="button"
                onClick={() => copyToClipboard(htmlBadge, 'html')}
                className="text-[11px] font-mono text-accent hover:underline cursor-pointer"
              >
                {copiedType === 'html' ? 'Copied!' : 'Copy HTML'}
              </button>
            </div>
            <input
              readOnly
              value={htmlBadge}
              className="w-full bg-[#F5F4F0] border border-border rounded-[4px] px-[10px] py-[6px] font-mono text-[11px] text-text-tertiary outline-none select-all"
            />
          </div>
        </div>

        {/* Social Share Buttons */}
        <div className="flex items-center gap-[8px] mt-[20px] pt-[16px] border-t border-border">
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
              `Checked ${domain} on Contrast! Accessibility Score: ${score}/100 • ${wcagStatus}. Full contrast matrix: `
            )}&url=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-[6px] bg-[#16150F] text-white text-[12px] font-semibold py-[8px] rounded-[6px] hover:opacity-90 transition-opacity"
          >
            Post on X (Twitter)
          </a>
          <a
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-[6px] border border-border bg-white text-text-primary text-[12px] font-semibold py-[8px] rounded-[6px] hover:bg-[#F5F4F0] transition-colors"
          >
            Share on LinkedIn
          </a>
        </div>
      </div>
    </div>
  );
}

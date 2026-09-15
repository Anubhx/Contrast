"use client";

import React, { useState } from 'react'
import { AuditResult } from '@/lib/types'
import { ShareCardModal } from './ShareCardModal'

interface ScoreHeaderProps {
  score: number;
  url: string;
  auditedAt: string;
  scores: {
    contrast: number;
    altText: number;
    typography: number;
    spacing: number;
  };
  result?: AuditResult;
}

function getGradeInfo(score: number) {
  if (score >= 85) return { grade: 'Excellent', colorClass: 'text-grade-excellent' }
  if (score >= 70) return { grade: 'Good',      colorClass: 'text-grade-good'      }
  if (score >= 50) return { grade: 'Needs work',colorClass: 'text-grade-warn'      }
  return { grade: 'Critical', colorClass: 'text-grade-critical' }
}

function getBarColor(score: number) {
  if (score >= 85) return 'bg-grade-excellent'
  if (score >= 70) return 'bg-grade-good'
  if (score >= 50) return 'bg-grade-warn'
  return 'bg-grade-critical'
}

export function ScoreHeader({ score, url, auditedAt, scores, result }: ScoreHeaderProps) {
  const dateObj = new Date(auditedAt)
  const dateStr = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const timeStr = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  const { grade, colorClass } = getGradeInfo(score)

  const [copied, setCopied] = useState(false)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false)

  async function handleShare() {
    if (result) {
      setIsShareModalOpen(true)
    } else {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // Clean display URL
  const displayUrl = url.replace(/^https?:\/\//, '').replace(/\/$/, '')

  return (
    <div className="px-[16px] md:px-[20px] pt-[16px] md:pt-[20px] pb-[16px] border-b border-border">
      {/* URL + action buttons */}
      <div className="flex items-start justify-between gap-[8px] mb-[16px]">
        <div className="min-w-0">
          <h1
            className="text-[13px] font-semibold text-text-primary tracking-[-0.01em] truncate m-0"
            title={url}
          >
            {displayUrl}
          </h1>
          <p className="text-[10px] font-mono text-text-secondary mt-[2px]">
            {dateStr} · {timeStr}
          </p>
        </div>
        <div className="flex gap-[6px] shrink-0 hide-on-print">
          <button
            onClick={handleShare}
            aria-label="Copy share link"
            className="text-[11px] font-sans px-[10px] py-[4px] rounded-[5px] border border-[#D8D5CE] bg-white text-text-secondary cursor-pointer transition-colors hover:bg-[#F5F4F0] inline-flex items-center gap-[4px] min-w-[60px] justify-center"
          >
            {copied ? (
              <span className="text-grade-good font-medium">Copied!</span>
            ) : (
              <>
                <svg viewBox="0 0 12 12" className="w-[11px] h-[11px] stroke-current fill-none shrink-0" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="9.5" cy="2.5" r="1.5"/><circle cx="2.5" cy="6" r="1.5"/><circle cx="9.5" cy="9.5" r="1.5"/>
                  <path d="M4 5.5l4 -2.5M4 6.5l4 2.5"/>
                </svg>
                Share
              </>
            )}
          </button>
          <button
            onClick={() => window.print()}
            aria-label="Print report"
            className="text-[11px] font-sans px-[10px] py-[4px] rounded-[5px] border border-[#D8D5CE] bg-white text-text-secondary cursor-pointer transition-colors hover:bg-[#F5F4F0] inline-flex items-center gap-[4px]"
          >
            <svg viewBox="0 0 12 12" className="w-[11px] h-[11px] stroke-current fill-none shrink-0" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 2v5M4 5.5L6 7.5 8 5.5M2 9.5v.5a.5.5 0 00.5.5h7a.5.5 0 00.5-.5V9.5"/>
            </svg>
            PDF
          </button>
        </div>
      </div>

      {/* Mobile Big Score (Circular) */}
      <div className="flex md:hidden justify-center py-[32px]">
        <div className="relative flex flex-col items-center justify-center w-[160px] h-[160px]">
          <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50" cy="50" r="45"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              className="text-bg-subtle"
            />
            <circle
              cx="50" cy="50" r="45"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeDasharray="282.7"
              strokeDashoffset={282.7 - (282.7 * score) / 100}
              className={colorClass}
              strokeLinecap="round"
            />
          </svg>
          <div className={`text-[56px] font-display leading-none tracking-[-0.03em] ${colorClass}`}>
            {score}
          </div>
          <div className={`text-[11px] font-mono font-medium tracking-[0.08em] uppercase mt-[4px] ${colorClass}`}>
            {grade}
          </div>
        </div>
      </div>

      {/* Desktop Big score */}
      <div className="hidden md:flex items-end gap-[10px] mb-[14px]">
        <div
          className={`font-display text-[56px] md:text-[88px] leading-[0.88] tracking-[-0.03em] font-normal ${colorClass}`}
          aria-label={`Overall score: ${score} out of 100`}
        >
          {score}
        </div>
        <div className="pb-[8px]">
          <span className={`text-[11px] font-mono font-medium tracking-[0.08em] uppercase block ${colorClass}`}>
            {grade}
          </span>
          <span className="text-[10px] text-text-secondary">Overall score</span>
        </div>
      </div>

      {/* Category score bars — proportional pixel widths - Hidden on mobile */}
      <div className="hidden md:block">
        {[
          { label: 'Contrast',   score: scores.contrast  },
          { label: 'Alt text',   score: scores.altText   },
          { label: 'Typography', score: scores.typography },
          { label: 'Spacing',    score: scores.spacing   },
        ].map(({ label, score: s }) => (
          <div key={label} className="flex items-center gap-[8px] mb-[5px]" role="progressbar" aria-valuenow={s} aria-valuemin={0} aria-valuemax={100} aria-label={`${label} score`}>
            <div className="text-[9px] font-mono text-text-secondary w-[58px] shrink-0 uppercase tracking-[0.04em]">
              {label}
            </div>
            <div className="flex-1 h-[4px] bg-bg-subtle rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${getBarColor(s)}`}
                style={{ width: `${s}%` }}
              />
            </div>
            <div className={`text-[10px] font-mono w-[24px] text-right ${
              s >= 85 ? 'text-grade-excellent' : s >= 70 ? 'text-grade-good' : s >= 50 ? 'text-grade-warn' : 'text-grade-critical'
            }`}>
              {s}
            </div>
          </div>
        ))}
      </div>

      {result && (
        <ShareCardModal
          result={result}
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
        />
      )}
    </div>
  )
}

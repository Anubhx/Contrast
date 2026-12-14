"use client";

import React, { useState } from 'react';
import { cn } from '@/lib/utils';

interface AuditInputProps {
  onSubmit: (url: string) => void;
  loading?: boolean;
  error?: string;
  showPopular?: boolean;
}

const POPULAR_AUDITS = [
  {
    domain: 'flipkart.com',
    name: 'Flipkart',
    color: '#2874F0',
    tag: 'E-commerce',
  },
  {
    domain: 'swiggy.com',
    name: 'Swiggy',
    color: '#FC8019',
    tag: 'Food Tech',
  },
  {
    domain: 'zerodha.com',
    name: 'Zerodha',
    color: '#387ED1',
    tag: 'Fintech',
  },
];

export function AuditInput({ onSubmit, loading, error, showPopular = true }: AuditInputProps) {
  const [url, setUrl] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;
    let finalUrl = url.trim();
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = `https://${finalUrl}`;
    }
    onSubmit(finalUrl);
  };

  const handleQuickScan = (domain: string) => {
    setUrl(domain);
    onSubmit(`https://${domain}`);
  };

  return (
    <div className="w-full">
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes audit-spin {
          to { transform: rotate(360deg); }
        }
        .audit-spinner {
          width: 14px;
          height: 14px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: #fff;
          border-radius: 50%;
          animation: audit-spin 0.6s linear infinite;
        }
      `,
        }}
      />
      <form onSubmit={handleSubmit}>
        <div
          className={cn(
            'flex items-center bg-white border border-[#D8D5CE] rounded-full shadow-[0_1px_3px_rgba(16,15,10,0.08)] overflow-hidden transition-all duration-150 h-[52px]',
            'focus-within:border-accent focus-within:ring-2 focus-within:ring-[#2D6A2D]/30',
            error && 'border-grade-critical focus-within:ring-2 focus-within:ring-[#B31B1B]/30'
          )}
        >
          <label htmlFor="url-input" className="sr-only">
            Website URL to audit
          </label>
          {/* Globe icon */}
          <svg
            className="ml-4 mr-1 w-[15px] h-[15px] text-text-tertiary shrink-0"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            role="img"
            aria-label="Website URL icon"
          >
            <circle cx="8" cy="8" r="6.5" />
            <path d="M8 1.5C8 1.5 5.5 4.5 5.5 8S8 14.5 8 14.5M8 1.5C8 1.5 10.5 4.5 10.5 8S8 14.5 8 14.5M1.5 8h13" />
          </svg>
          <input
            id="url-input"
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="yourproduct.com"
            autoComplete="url"
            spellCheck="false"
            className="flex-1 border-none outline-none font-sans text-[14px] text-text-primary bg-transparent px-3 min-w-0 placeholder:text-text-placeholder"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !url}
            className="bg-accent text-white border-none font-sans text-[13px] font-semibold px-[22px] h-[40px] m-1.5 rounded-full cursor-pointer tracking-[0.01em] whitespace-nowrap transition-all duration-150 hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 shrink-0 inline-flex items-center justify-center gap-[8px] min-w-[100px]"
          >
            {loading ? (
              <>
                <span className="audit-spinner" aria-hidden="true" />
                <span>Auditing…</span>
              </>
            ) : (
              'Audit →'
            )}
          </button>
        </div>
      </form>

      {error && (
        <p className="text-[11px] font-mono text-grade-critical mt-2 pl-4">
          {error}
        </p>
      )}

      {/* 1-Click Popular URL Audits */}
      {showPopular && (
        <div className="mt-[16px] flex flex-wrap items-center gap-[8px]">
          <span className="text-[11px] font-mono text-text-tertiary flex items-center gap-[4px] mr-[2px]">
            <span className="text-amber-500">⚡</span> 1-Click Audits:
          </span>
          {POPULAR_AUDITS.map((item) => (
            <button
              key={item.domain}
              type="button"
              disabled={loading}
              onClick={() => handleQuickScan(item.domain)}
              className="inline-flex items-center gap-[6px] bg-white border border-[#D8D5CE] hover:border-text-primary px-[10px] py-[4px] rounded-full text-[11px] font-sans text-text-secondary hover:text-text-primary transition-all duration-150 shadow-2xs hover:shadow-xs active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span
                className="w-[7px] h-[7px] rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="font-semibold text-text-primary">{item.name}</span>
              <span className="text-[10px] font-mono text-text-quaternary">
                {item.domain}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

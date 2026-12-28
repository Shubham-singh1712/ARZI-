'use client';

import React from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  GraduationCap,
  Languages,
  Mic,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { ArziLogo } from '@/components/ArziLogo';
import { LETTER_CATEGORY_META } from '@/lib/schemas';
import type { LetterType, ServiceHealth } from '@/types/arzi';

interface LandingScreenProps {
  selectedCategory: LetterType | null;
  onSelectCategory: (category: LetterType | null) => void;
  onStartSpeaking: () => void;
  health: ServiceHealth | null;
}

const CATEGORY_ICONS: Record<LetterType, React.ReactNode> = {
  electricity: <Zap className="h-4 w-4" />,
  bank: <Building2 className="h-4 w-4" />,
  hostel: <GraduationCap className="h-4 w-4" />,
};

export function LandingScreen({
  selectedCategory,
  onSelectCategory,
  onStartSpeaking,
  health,
}: LandingScreenProps) {
  const missingKeys: string[] = [];
  if (health && !health.sarvamConfigured) missingKeys.push('SARVAM_API_KEY');
  if (health && !health.groqConfigured) missingKeys.push('GROQ_API_KEY');

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#141B29]">
      <header className="w-full max-w-5xl mx-auto px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-4 border-b border-[#ECEEF3]/80">
        <ArziLogo />
        <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE2EC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#3D4657] shadow-2xs shrink-0">
          <Languages className="h-3.5 w-3.5 text-[#2B4EFF]" />
          <span>Hindi &amp; Hinglish Supported</span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-6 py-5 sm:py-6 flex flex-col items-center justify-start sm:justify-center">
        {missingKeys.length > 0 && (
          <div className="w-full mb-5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">API configuration required</p>
              <p className="text-amber-900/90 mt-0.5 text-xs sm:text-sm">
                Missing environment variable{missingKeys.length > 1 ? 's' : ''}:{' '}
                <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                  {missingKeys.join(', ')}
                </code>
                . Add {missingKeys.length > 1 ? 'them' : 'it'} to{' '}
                <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                  .env.local
                </code>{' '}
                and restart the server.
              </p>
            </div>
          </div>
        )}

        <div className="text-center max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2B4EFF] mb-2">
            Speak your problem. Get your email.
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-[#141B29] leading-[1.12]">
            Your words. Your voice.
            <br className="hidden sm:inline" /> Your email.
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-[#4B5565] leading-relaxed max-w-xl mx-auto">
            Explain your issue naturally in Hindi or Hinglish. ARZI collects only
            the essential details, verifies key facts with you, and prepares a
            clear English email draft ready to copy or open in your email app.
          </p>
        </div>

        <div className="w-full mt-5 sm:mt-6">
          <div className="flex items-center justify-between mb-2 px-0.5">
            <span className="text-xs font-medium text-[#5B6475]">
              Select a category (optional)
            </span>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => onSelectCategory(null)}
                className="text-xs font-medium text-[#2B4EFF] hover:underline focus:outline-none focus-visible:underline cursor-pointer"
              >
                Clear selection
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-stretch">
            {(Object.keys(LETTER_CATEGORY_META) as LetterType[]).map((key) => {
              const cat = LETTER_CATEGORY_META[key];
              const isSelected = selectedCategory === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectCategory(isSelected ? null : key)}
                  aria-pressed={isSelected}
                  className={`h-full flex flex-col text-left rounded-2xl p-3.5 sm:p-4 border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2B4EFF]/40 cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#2B4EFF] ring-1 ring-[#2B4EFF]/20 shadow-sm'
                      : 'bg-white/90 border-[#E3E7EF] hover:border-[#C5CEDE] hover:bg-white shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div
                      className={`h-8 w-8 rounded-xl flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-[#2B4EFF] text-white'
                          : 'bg-[#F2F4F8] text-[#2B4EFF]'
                      }`}
                    >
                      {CATEGORY_ICONS[key]}
                    </div>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#2B4EFF]/10 px-2 py-0.5 text-[11px] font-medium text-[#2B4EFF]">
                        <Check className="h-3 w-3" />
                        Selected
                      </span>
                    )}
                  </div>
                  <h2 className="font-semibold text-[15px] text-[#141B29]">
                    {cat.title}
                  </h2>
                  <p className="text-xs font-medium text-[#5B6475] mt-0.5">
                    {cat.titleHi}
                  </p>
                  <p className="text-xs text-[#5B6475] mt-1.5 leading-snug">
                    {cat.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onStartSpeaking}
            className="group inline-flex items-center gap-2.5 rounded-full bg-[#2B4EFF] hover:bg-[#2142E5] active:scale-[0.98] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2B4EFF]/30 text-white px-7 py-3 text-sm sm:text-base font-semibold shadow-md shadow-[#2B4EFF]/20 transition-all cursor-pointer"
          >
            <Mic className="h-4 w-4 sm:h-5 sm:w-5 transition-transform group-hover:scale-105" />
            <span>Start Speaking</span>
          </button>
          <p className="text-xs text-[#5B6475] text-center">
            No typing required — text input is also available anytime during the conversation.
          </p>
        </div>

        <div className="mt-5 sm:mt-6 max-w-xl w-full rounded-2xl border border-[#E5E9F0] bg-white/80 px-4 sm:px-5 py-2.5 sm:py-3 flex items-start gap-3 text-xs text-[#525C6E]">
          <ShieldCheck className="h-4 w-4 text-[#2B4EFF] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-semibold text-[#141B29]">Privacy Notice:</span>{' '}
            Your voice and text are processed securely via Sarvam AI and Groq
            (free-tier) solely to prepare your email draft. ARZI does not store
            audio or conversation history, and never asks for Aadhaar, OTP,
            UPI PINs, or full bank account numbers.
          </p>
        </div>
      </main>
    </div>
  );
}

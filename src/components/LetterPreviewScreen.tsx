'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { ArziLogo } from '@/components/ArziLogo';
import { generateFormalLetterPdf } from '@/lib/pdf';
import { getFieldsForCategory } from '@/lib/schemas';
import type { CollectedFields, FieldKey, GeneratedLetter, LetterType } from '@/types/arzi';

interface LetterPreviewScreenProps {
  letter: GeneratedLetter;
  letterType: LetterType | null;
  collectedFields: CollectedFields;
  isRegenerating: boolean;
  errorMessage: string | null;
  onUpdateLetter: (updated: GeneratedLetter) => void;
  onRegenerate: (updatedFields: CollectedFields) => void;
  onBackToConversation: () => void;
  onStartNew: () => void;
}

export function LetterPreviewScreen({
  letter,
  letterType,
  collectedFields,
  isRegenerating,
  errorMessage,
  onUpdateLetter,
  onRegenerate,
  onBackToConversation,
  onStartNew,
}: LetterPreviewScreenProps) {
  const [editableFields, setEditableFields] = useState<CollectedFields>(collectedFields);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const fieldDefs = getFieldsForCategory(letterType);

  const handleFieldChange = (key: FieldKey, value: string) => {
    setEditableFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleDownloadPdf = () => {
    setPdfError(null);
    try {
      generateFormalLetterPdf(letter);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? `PDF generation failed: ${err.message}`
          : 'PDF generation failed. Please try Print instead.'
      );
    }
  };

  const handleBodyChange = (text: string) => {
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    onUpdateLetter({
      ...letter,
      body_paragraphs: paragraphs.length > 0 ? paragraphs : [''],
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6]">
      {/* Top Action Bar */}
      <header className="no-print sticky top-0 z-20 border-b border-[#E5E9F0] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ArziLogo size="sm" />
            <button
              type="button"
              onClick={onBackToConversation}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] px-3 py-1.5 text-xs font-medium text-[#141B29] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Chat</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] px-4 py-2 text-xs font-semibold text-[#141B29] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2B4EFF] hover:bg-[#1E3FE6] text-white px-5 py-2 text-xs font-semibold shadow-sm shadow-[#2B4EFF]/20 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] px-3.5 py-2 text-xs font-medium text-[#4B5565] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New Letter</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {(errorMessage || pdfError) && (
          <div className="no-print lg:col-span-12 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorMessage || pdfError}</span>
          </div>
        )}

        {/* Left: Editable Confirmed Fields */}
        <section className="no-print lg:col-span-4 space-y-4">
          <div className="bg-white rounded-3xl border border-[#E3E7EF] shadow-sm p-5">
            <h2 className="text-sm font-semibold text-[#141B29]">
              Confirmed Details
            </h2>
            <p className="text-xs text-[#5B6475] mt-0.5 mb-4">
              Edit any detail below and click Regenerate to update the formal letter.
            </p>

            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {fieldDefs.map((def) => (
                <div key={def.key}>
                  <label className="block text-xs font-medium text-[#4B5565] mb-1">
                    {def.labelEn}
                  </label>
                  <input
                    type="text"
                    value={editableFields[def.key] ?? ''}
                    onChange={(e) => handleFieldChange(def.key, e.target.value)}
                    placeholder={def.placeholderBlank}
                    className="w-full rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3 py-2 text-xs text-[#141B29] focus:outline-none focus:border-[#2B4EFF] focus:bg-white"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onRegenerate(editableFields)}
              disabled={isRegenerating}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#141B29] hover:bg-[#222D42] disabled:opacity-60 text-white px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Regenerating...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Regenerate Letter</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right: Editable Formal Letter Document */}
        <section className="lg:col-span-8">
          <div className="print-letter bg-white rounded-3xl border border-[#E3E7EF] shadow-sm p-6 sm:p-10 space-y-5 font-serif text-[#141B29]">
            <div className="no-print flex items-center justify-between border-b border-[#EEF1F6] pb-3 font-sans">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#2B4EFF]">
                Editable Letter Preview
              </span>
              <span className="text-xs text-[#5B6475]">
                Click any text below to edit directly
              </span>
            </div>

            {/* Sender */}
            <div className="space-y-1">
              <input
                type="text"
                value={letter.sender_name}
                onChange={(e) =>
                  onUpdateLetter({
                    ...letter,
                    sender_name: e.target.value,
                    sign_off_name: e.target.value,
                  })
                }
                aria-label="Sender Name"
                className="w-full font-bold text-base bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none py-0.5"
              />
              <textarea
                rows={2}
                value={letter.sender_address}
                onChange={(e) =>
                  onUpdateLetter({ ...letter, sender_address: e.target.value })
                }
                aria-label="Sender Address"
                className="w-full text-sm bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none resize-none"
              />
            </div>

            {/* Date */}
            <div className="text-sm">
              <span className="font-semibold">Date: </span>
              <input
                type="text"
                value={letter.date}
                onChange={(e) => onUpdateLetter({ ...letter, date: e.target.value })}
                aria-label="Date"
                className="bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
              />
            </div>

            {/* Recipient */}
            <div className="space-y-1 text-sm">
              <p>To,</p>
              <input
                type="text"
                value={letter.recipient_title}
                onChange={(e) =>
                  onUpdateLetter({ ...letter, recipient_title: e.target.value })
                }
                aria-label="Recipient Title"
                className="w-full font-bold bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
              />
              <input
                type="text"
                value={letter.recipient_office}
                onChange={(e) =>
                  onUpdateLetter({ ...letter, recipient_office: e.target.value })
                }
                aria-label="Recipient Office"
                className="w-full bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
              />
              {letter.recipient_address && (
                <input
                  type="text"
                  value={letter.recipient_address}
                  onChange={(e) =>
                    onUpdateLetter({ ...letter, recipient_address: e.target.value })
                  }
                  aria-label="Recipient Address"
                  className="w-full bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
                />
              )}
            </div>

            {/* Subject */}
            <div className="text-sm font-bold flex items-baseline gap-1.5">
              <span>Subject:</span>
              <input
                type="text"
                value={letter.subject}
                onChange={(e) =>
                  onUpdateLetter({ ...letter, subject: e.target.value })
                }
                aria-label="Subject"
                className="flex-1 font-bold bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
              />
            </div>

            {/* Salutation */}
            <input
              type="text"
              value={letter.salutation}
              onChange={(e) =>
                onUpdateLetter({ ...letter, salutation: e.target.value })
              }
              aria-label="Salutation"
              className="w-full text-sm bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
            />

            {/* Body */}
            <textarea
              rows={10}
              value={letter.body_paragraphs.join('\n\n')}
              onChange={(e) => handleBodyChange(e.target.value)}
              aria-label="Letter Body"
              className="w-full text-sm leading-relaxed bg-transparent border border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none rounded-lg p-1.5 -mx-1.5 resize-y"
            />

            {/* Closing & Signature */}
            <div className="pt-4 space-y-6 text-sm">
              <input
                type="text"
                value={letter.closing}
                onChange={(e) =>
                  onUpdateLetter({ ...letter, closing: e.target.value })
                }
                aria-label="Closing"
                className="w-full bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
              />
              <div>
                <div className="w-48 border-b border-[#141B29] mb-1.5" />
                <input
                  type="text"
                  value={letter.sign_off_name}
                  onChange={(e) =>
                    onUpdateLetter({ ...letter, sign_off_name: e.target.value })
                  }
                  aria-label="Sign-off Name"
                  className="font-bold bg-transparent border-b border-transparent hover:border-[#DCE2EC] focus:border-[#2B4EFF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

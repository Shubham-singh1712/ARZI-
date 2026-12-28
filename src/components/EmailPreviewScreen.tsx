'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { ArziLogo } from '@/components/ArziLogo';
import {
  buildMailtoUrl,
  formatEmailForClipboard,
  getMissingRequiredFieldLabels,
  isValidEmailAddress,
} from '@/lib/email';
import { MISSING_VALUE_PLACEHOLDER, getFieldsForCategory } from '@/lib/schemas';
import type {
  BranchLookupResult,
  CollectedFields,
  FieldKey,
  GeneratedEmail,
  LetterType,
} from '@/types/arzi';

interface EmailPreviewScreenProps {
  email: GeneratedEmail;
  letterType: LetterType | null;
  collectedFields: CollectedFields;
  branchLookup?: BranchLookupResult;
  isRegenerating: boolean;
  errorMessage: string | null;
  onUpdateEmail: (updated: GeneratedEmail) => void;
  onSelectBranchEmail?: (email: string | null) => void;
  onRegenerate: (updatedFields: CollectedFields) => void;
  onBackToConversation: () => void;
  onStartNew: () => void;
}

export function EmailPreviewScreen({
  email,
  letterType,
  collectedFields,
  branchLookup,
  isRegenerating,
  errorMessage,
  onUpdateEmail,
  onSelectBranchEmail,
  onRegenerate,
  onBackToConversation,
  onStartNew,
}: EmailPreviewScreenProps) {
  const [editableFields, setEditableFields] =
    useState<CollectedFields>(collectedFields);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [pendingIncompleteConfirm, setPendingIncompleteConfirm] =
    useState<string[] | null>(null);
  const detailsPanelRef = useRef<HTMLElement | null>(null);

  const fieldDefs = getFieldsForCategory(letterType);
  const missingRequired = getMissingRequiredFieldLabels(
    letterType,
    editableFields,
    email.body,
    email.subject
  );
  const hasPlaceholderInDraft =
    email.body.includes(MISSING_VALUE_PLACEHOLDER) ||
    email.subject.includes(MISSING_VALUE_PLACEHOLDER);

  const isVerifiedRecipient =
    Boolean(email.to.trim()) &&
    branchLookup?.email_selection_status === 'approved' &&
    branchLookup.selected_email === email.to.trim();

  const handleFieldChange = (key: FieldKey, value: string) => {
    setEditableFields((prev) => ({ ...prev, [key]: value }));
  };

  const executeOpenMailto = () => {
    const result = buildMailtoUrl({
      to: email.to,
      subject: email.subject,
      body: email.body,
    });

    if (!result.ok) {
      setActionError(result.error);
      return;
    }

    setPendingIncompleteConfirm(null);
    setActionError(null);
    window.location.href = result.url;
  };

  const handleOpenInEmail = () => {
    setActionError(null);
    setCopySuccess(false);

    const mailtoCheck = buildMailtoUrl({
      to: email.to,
      subject: email.subject,
      body: email.body,
    });
    if (!mailtoCheck.ok) {
      setActionError(mailtoCheck.error);
      return;
    }

    if (missingRequired.length > 0) {
      setPendingIncompleteConfirm(missingRequired);
      return;
    }

    executeOpenMailto();
  };

  const handleCopyEmail = async () => {
    setActionError(null);
    setCopySuccess(false);

    const formatted = formatEmailForClipboard({
      to: email.to,
      subject: email.subject,
      body: email.body,
    });

    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.clipboard ||
        !navigator.clipboard.writeText
      ) {
        throw new Error('Clipboard API unavailable in this browser.');
      }
      await navigator.clipboard.writeText(formatted);
      setCopySuccess(true);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? `Could not copy automatically: ${err.message}`
          : 'Could not copy email to clipboard.'
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] overflow-x-hidden">
      {/* Top Action Bar */}
      <header className="sticky top-0 z-20 border-b border-[#E5E9F0] bg-[#FAF9F6]/95 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyEmail()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2B4EFF]/30 px-4 py-2 text-xs font-semibold text-[#141B29] cursor-pointer"
            >
              {copySuccess ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Email</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenInEmail}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2B4EFF] hover:bg-[#2142E5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2B4EFF]/40 text-white px-5 py-2 text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open in Email</span>
            </button>

            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] px-3.5 py-2 text-xs font-medium text-[#4B5565] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New Email</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {(errorMessage || actionError) && (
          <div className="lg:col-span-12 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorMessage || actionError}</span>
          </div>
        )}

        {copySuccess && (
          <div className="lg:col-span-12 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2.5">
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Email copied to clipboard. Paste it into your email application to send.
            </span>
          </div>
        )}

        {pendingIncompleteConfirm && (
          <div className="lg:col-span-12 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-950 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Some required details are marked {MISSING_VALUE_PLACEHOLDER}
                </p>
                <p className="text-xs text-amber-900 mt-0.5">
                  Missing: {pendingIncompleteConfirm.join(', ')}. Fill them in
                  under Confirmed Details and click Regenerate Email, or proceed
                  with placeholders.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-7">
              <button
                type="button"
                onClick={executeOpenMailto}
                className="rounded-full bg-amber-700 hover:bg-amber-800 text-white px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Continue with {MISSING_VALUE_PLACEHOLDER}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingIncompleteConfirm(null);
                  detailsPanelRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="rounded-full border border-amber-300 bg-white px-4 py-1.5 text-xs font-medium text-amber-900 cursor-pointer"
              >
                Edit Missing Details
              </button>
            </div>
          </div>
        )}

        {/* Email Composer (Primary on mobile & desktop) */}
        <section className="lg:col-span-8 lg:order-2">
          <div className="bg-white rounded-2xl border border-[#E3E7EF] shadow-2xs p-5 sm:p-7 space-y-5 text-[#141B29]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF1F6] pb-3.5">
              <div className="inline-flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#2B4EFF]" />
                <h1 className="text-sm font-semibold text-[#141B29]">
                  Email Draft – Review &amp; Edit
                </h1>
              </div>
              <span className="text-xs text-[#5B6475]">
                ARZI prepares the draft; you send it from your email app
              </span>
            </div>

            {hasPlaceholderInDraft && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  This draft contains{' '}
                  <code className="font-mono font-semibold bg-amber-100 px-1 py-0.5 rounded">
                    {MISSING_VALUE_PLACEHOLDER}
                  </code>{' '}
                  for missing details.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    detailsPanelRef.current?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="font-semibold text-amber-950 underline cursor-pointer"
                >
                  Update details
                </button>
              </div>
            )}

            {/* Discovered Email Suggestions */}
            {branchLookup &&
              branchLookup.discovered_emails.length > 0 &&
              branchLookup.email_selection_status !== 'rejected' &&
              !email.to.trim() && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs space-y-2">
                  <p className="font-semibold text-blue-950">
                    Discovered Official Bank Contact (select to use in To):
                  </p>
                  {branchLookup.discovered_emails.map((cand) => (
                    <div
                      key={cand.email}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-blue-100 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#141B29] break-all">
                          {cand.email}
                        </span>
                        <span className="ml-2 text-[11px] text-[#5B6475]">
                          ({cand.scope === 'branch_specific' ? 'Branch-Specific' : 'General Grievance'})
                        </span>
                        <a
                          href={cand.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 inline-flex items-center gap-1 text-[11px] text-[#2B4EFF] hover:underline"
                        >
                          <span>Source</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectBranchEmail?.(cand.email);
                            onUpdateEmail({ ...email, to: cand.email });
                          }}
                          className="rounded-full bg-[#2B4EFF] hover:bg-[#2142E5] text-white px-3 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Use in To
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectBranchEmail?.(null)}
                          className="text-[11px] text-[#5B6475] hover:underline cursor-pointer"
                        >
                          Ignore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

            {/* To */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="email-to"
                  className="text-xs font-semibold text-[#4B5565]"
                >
                  To (Recipient Email Address)
                </label>
                {email.to.trim() && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      isVerifiedRecipient
                        ? 'bg-blue-50 text-blue-700'
                        : isValidEmailAddress(email.to)
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {isVerifiedRecipient
                      ? 'Verified from official source'
                      : isValidEmailAddress(email.to)
                      ? 'Manually entered'
                      : 'Invalid email format'}
                  </span>
                )}
              </div>
              <input
                id="email-to"
                type="email"
                value={email.to}
                onChange={(e) =>
                  onUpdateEmail({ ...email, to: e.target.value })
                }
                placeholder="Enter recipient email (e.g., support@bank.com)"
                className="w-full rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#141B29] placeholder:text-[#8A94A6] focus:outline-none focus:border-[#2B4EFF] focus:bg-white"
              />
            </div>

            {/* Subject */}
            <div>
              <label
                htmlFor="email-subject"
                className="block text-xs font-semibold text-[#4B5565] mb-1.5"
              >
                Subject
              </label>
              <input
                id="email-subject"
                type="text"
                value={email.subject}
                onChange={(e) =>
                  onUpdateEmail({ ...email, subject: e.target.value })
                }
                className="w-full rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-3.5 py-2.5 text-sm font-semibold text-[#141B29] focus:outline-none focus:border-[#2B4EFF] focus:bg-white"
              />
            </div>

            {/* Body */}
            <div>
              <label
                htmlFor="email-body"
                className="block text-xs font-semibold text-[#4B5565] mb-1.5"
              >
                Email Body
              </label>
              <textarea
                id="email-body"
                rows={14}
                value={email.body}
                onChange={(e) =>
                  onUpdateEmail({ ...email, body: e.target.value })
                }
                className="w-full rounded-xl border border-[#DCE2EC] bg-[#FAFBFD] px-4 py-3 text-sm leading-[1.7] text-[#141B29] focus:outline-none focus:border-[#2B4EFF] focus:bg-white resize-y"
              />
            </div>
          </div>
        </section>

        {/* Editable Confirmed Details */}
        <section ref={detailsPanelRef} className="lg:col-span-4 lg:order-1 space-y-4">
          <div className="bg-white rounded-2xl border border-[#E3E7EF] shadow-2xs p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-[#141B29]">
              Confirmed Details
            </h2>
            <p className="text-xs text-[#5B6475] mt-0.5 mb-3.5">
              Edit any detail below and click Regenerate Email to update the draft.
            </p>

            <div className="space-y-2.5 lg:max-h-[460px] lg:overflow-y-auto lg:pr-1">
              {fieldDefs.map((def) => (
                <div key={def.key}>
                  <label className="block text-[11px] font-medium text-[#4B5565] mb-1">
                    {def.labelEn}
                  </label>
                  <input
                    type="text"
                    value={editableFields[def.key] ?? ''}
                    onChange={(e) => handleFieldChange(def.key, e.target.value)}
                    placeholder={MISSING_VALUE_PLACEHOLDER}
                    className="w-full rounded-lg border border-[#DCE2EC] bg-[#FAFBFD] px-3 py-1.5 text-xs text-[#141B29] focus:outline-none focus:border-[#2B4EFF] focus:bg-white"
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
                  <span>Regenerate Email</span>
                </>
              )}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

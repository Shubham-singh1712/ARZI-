'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArziLogo } from '@/components/ArziLogo';
import { CollectedDetailsPanel } from '@/components/CollectedDetailsPanel';
import {
  MAX_RECORDING_SECONDS,
  WARNING_RECORDING_SECONDS,
} from '@/lib/audio';
import {
  combineTranscriptSegments,
  formatTimerSeconds,
} from '@/lib/audio-segments';
import { LETTER_CATEGORY_META } from '@/lib/schemas';
import type { ConversationState, FieldKey, VoiceUiStatus } from '@/types/arzi';

interface VoiceConversationScreenProps {
  state: ConversationState;
  voiceStatus: VoiceUiStatus;
  micLevel: number;
  recordingSeconds: number;
  pendingSegments: string[];
  segmentNotice: string | null;
  errorMessage: string | null;
  lastFailedMessage: string | null;
  isGeneratingLetter: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSendPendingSegments: () => void;
  onClearPendingSegments: () => void;
  onInterruptPlayback: () => void;
  onSendText: (text: string) => void;
  onRetryLastTurn: () => void;
  onDismissError: () => void;
  onGenerateLetter: () => void;
  onSelectBranchEmail?: (email: string | null) => void;
  onEndConversation: () => void;
}

const STATUS_BADGE: Record<
  VoiceUiStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  idle: {
    label: 'Ready to listen',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  listening: {
    label: 'Listening',
    dotClass: 'bg-rose-500 animate-ping',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  processing: {
    label: 'Processing',
    dotClass: 'bg-[#2B4EFF] animate-pulse',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  speaking: {
    label: 'Speaking',
    dotClass: 'bg-[#2B4EFF] animate-pulse',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  waiting_for_confirmation: {
    label: 'Waiting for confirmation',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export function VoiceConversationScreen({
  state,
  voiceStatus,
  micLevel,
  recordingSeconds,
  pendingSegments,
  segmentNotice,
  errorMessage,
  lastFailedMessage,
  isGeneratingLetter,
  onStartRecording,
  onStopRecording,
  onSendPendingSegments,
  onClearPendingSegments,
  onInterruptPlayback,
  onSendText,
  onRetryLastTurn,
  onDismissError,
  onGenerateLetter,
  onSelectBranchEmail,
  onEndConversation,
}: VoiceConversationScreenProps) {
  const [textInput, setTextInput] = useState('');
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const detailsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.conversation_history, voiceStatus]);

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || voiceStatus === 'processing') return;
    setTextInput('');
    onSendText(trimmed);
  };

  const handleQuickCorrect = (
    _fieldKey: FieldKey,
    label: string,
    currentVal: string
  ) => {
    setTextInput(`Mera ${label} "${currentVal}" nahi hai, sahi value ye hai: `);
    textInputRef.current?.focus();
  };

  const statusMeta = errorMessage
    ? {
        label: 'Attention needed',
        dotClass: 'bg-rose-500',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
      }
    : STATUS_BADGE[voiceStatus];

  const isWaveActive = voiceStatus === 'listening' || voiceStatus === 'speaking';
  const barHeights = Array.from({ length: 14 }, (_, idx) => {
    if (voiceStatus === 'listening') {
      const wave = Math.sin((idx / 13) * Math.PI) * 0.7 + 0.3;
      return Math.max(20, Math.min(100, Math.round((0.2 + micLevel * 0.85 * wave) * 100)));
    }
    if (voiceStatus === 'speaking') {
      const pattern = [35, 65, 45, 80, 55, 90, 40, 75, 60, 85, 50, 70, 45, 60];
      return pattern[idx % pattern.length];
    }
    return 18;
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] overflow-x-hidden">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#E5E9F0] bg-[#FAF9F6]/95 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ArziLogo size="sm" />
            {state.letter_type && (
              <span className="hidden md:inline-flex items-center rounded-full bg-[#F2F4F8] border border-[#DCE3F0] px-3 py-1 text-xs font-medium text-[#2B4EFF] truncate">
                {LETTER_CATEGORY_META[state.letter_type].title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
              <span>{statusMeta.label}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                detailsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
              }
              className="lg:hidden inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white px-3 py-1.5 text-xs font-medium text-[#141B29] cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-[#2B4EFF]" />
              <span>Details</span>
            </button>

            <button
              type="button"
              onClick={onEndConversation}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] px-3 py-1.5 text-xs font-medium text-[#4B5565] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">End</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Chat & Voice Controls */}
        <div className="lg:col-span-8 flex flex-col bg-white rounded-2xl border border-[#E3E7EF] shadow-2xs overflow-hidden min-h-[480px] h-[calc(100vh-120px)] max-h-[760px]">
          {/* Error Banner */}
          {errorMessage && (
            <div className="bg-rose-50 border-b border-rose-200 px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-900">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium leading-snug">{errorMessage}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    {lastFailedMessage && (
                      <button
                        type="button"
                        onClick={onRetryLastTurn}
                        className="inline-flex items-center gap-1 rounded-md bg-rose-600 text-white px-2.5 py-1 text-xs font-medium hover:bg-rose-700 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => textInputRef.current?.focus()}
                      className="text-xs font-medium text-rose-800 underline cursor-pointer"
                    >
                      Use text input
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissError}
                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Transcript */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3.5 scroll-smooth">
            {state.conversation_history.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex animate-fade-in-up ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words ${
                      isUser
                        ? 'bg-[#2B4EFF] text-white rounded-br-sm shadow-2xs'
                        : 'bg-[#F4F6FA] text-[#141B29] border border-[#E6EAF2] rounded-bl-sm'
                    }`}
                  >
                    <div
                      className={`text-[10px] font-semibold uppercase tracking-wider mb-1 ${
                        isUser ? 'text-blue-100' : 'text-[#2B4EFF]'
                      }`}
                    >
                      {isUser ? 'You' : 'ARZI'}
                    </div>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              );
            })}

            {voiceStatus === 'processing' && (
              <div className="flex justify-start animate-fade-in-up">
                <div className="rounded-2xl rounded-bl-sm bg-[#F4F6FA] border border-[#E6EAF2] px-4 py-2.5 text-sm text-[#4B5565] inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-[#2B4EFF]" />
                  <span>Processing &amp; thinking...</span>
                </div>
              </div>
            )}

            {state.confirmation_status === 'confirmed' && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      Details confirmed!
                    </p>
                    <p className="text-xs text-emerald-800">
                      Your English email draft is ready to review and edit.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGenerateLetter}
                  disabled={isGeneratingLetter}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-5 py-2 text-xs font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
                >
                  {isGeneratingLetter ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Preparing Email...</span>
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5" />
                      <span>Review &amp; Edit Email</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div ref={transcriptEndRef} />
          </div>

          {/* Voice Control & Text Fallback Dock */}
          <div className="border-t border-[#E6EAF2] bg-[#FAFBFD] px-4 sm:px-6 py-3.5 space-y-3">
            {voiceStatus === 'listening' &&
              recordingSeconds >= WARNING_RECORDING_SECONDS && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>
                    Approaching 25s segment limit — auto-saving at 25s so you can
                    continue speaking.
                  </span>
                  <span className="font-mono font-semibold shrink-0">
                    {formatTimerSeconds(recordingSeconds)} /{' '}
                    {formatTimerSeconds(MAX_RECORDING_SECONDS)}
                  </span>
                </div>
              )}

            {(pendingSegments.length > 0 || segmentNotice) && (
              <div className="rounded-xl border border-[#DCE3F0] bg-white px-3.5 py-2.5 text-xs space-y-2">
                {segmentNotice && (
                  <p className="font-medium text-[#2B4EFF]">{segmentNotice}</p>
                )}
                {pendingSegments.length > 0 && (
                  <>
                    <p className="text-[#141B29] leading-relaxed">
                      <span className="font-semibold text-[#5B6475]">
                        Buffered speech ({pendingSegments.length} segment
                        {pendingSegments.length > 1 ? 's' : ''}):{' '}
                      </span>
                      {combineTranscriptSegments(pendingSegments)}
                    </p>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={onSendPendingSegments}
                        disabled={voiceStatus === 'processing'}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#2B4EFF] hover:bg-[#2142E5] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Send className="h-3 w-3" />
                        <span>Send to ARZI</span>
                      </button>
                      <button
                        type="button"
                        onClick={onClearPendingSegments}
                        disabled={voiceStatus === 'processing'}
                        className="text-xs font-medium text-[#5B6475] hover:text-[#141B29] cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Calm Baseline or Active Waveform */}
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1 h-7 px-1" aria-hidden="true">
                  {barHeights.map((h, i) => (
                    <span
                      key={i}
                      style={{ height: isWaveActive ? `${h}%` : '22%' }}
                      className={`w-1 rounded-full transition-all duration-100 ${
                        voiceStatus === 'listening'
                          ? 'bg-rose-500'
                          : voiceStatus === 'speaking'
                          ? 'bg-[#2B4EFF]'
                          : 'bg-[#CBD5E1]'
                      }`}
                    />
                  ))}
                </div>
                {voiceStatus === 'listening' && (
                  <span
                    className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md ${
                      recordingSeconds >= WARNING_RECORDING_SECONDS
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {formatTimerSeconds(recordingSeconds)} /{' '}
                    {formatTimerSeconds(MAX_RECORDING_SECONDS)}
                  </span>
                )}
              </div>

              {/* Mic / Interrupt Controls */}
              <div className="flex items-center gap-2.5">
                {voiceStatus === 'speaking' && (
                  <button
                    type="button"
                    onClick={onInterruptPlayback}
                    className="inline-flex items-center gap-2 rounded-full border border-[#DCE2EC] bg-white hover:bg-[#F3F5F9] px-4 py-2 text-xs font-semibold text-[#141B29] shadow-2xs cursor-pointer"
                  >
                    <VolumeX className="h-3.5 w-3.5 text-rose-600" />
                    <span>Stop Speaking</span>
                  </button>
                )}

                {voiceStatus === 'listening' ? (
                  <button
                    type="button"
                    onClick={onStopRecording}
                    className="relative inline-flex items-center gap-2 rounded-full bg-rose-600 hover:bg-rose-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/30 text-white px-5 py-2.5 text-sm font-semibold shadow-sm cursor-pointer"
                  >
                    <span className="absolute inset-0 rounded-full border-2 border-rose-400 animate-pulse-ring pointer-events-none" />
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>Stop &amp; Send</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartRecording}
                    disabled={voiceStatus === 'processing' || isGeneratingLetter}
                    className="inline-flex items-center gap-2 rounded-full bg-[#2B4EFF] hover:bg-[#2142E5] active:scale-[0.98] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2B4EFF]/30 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-semibold shadow-sm transition-all cursor-pointer"
                  >
                    <Mic className="h-4 w-4" />
                    <span>
                      {voiceStatus === 'processing'
                        ? 'Processing...'
                        : 'Tap to Speak'}
                    </span>
                  </button>
                )}
              </div>

              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#5B6475]">
                <Volume2 className="h-3.5 w-3.5 text-[#2B4EFF]" />
                <span>Hindi / Hinglish</span>
              </div>
            </div>

            {/* Text Input Fallback */}
            <form onSubmit={handleSubmitText} className="flex items-center gap-2">
              <input
                ref={textInputRef}
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={voiceStatus === 'processing' || isGeneratingLetter}
                placeholder="Type in Hindi or Hinglish (fallback if mic unavailable)..."
                aria-label="Type your message in Hindi or Hinglish"
                className="flex-1 min-w-0 rounded-full border border-[#DCE2EC] bg-white px-4 py-2 text-sm text-[#141B29] placeholder:text-[#8A94A6] focus:outline-none focus:border-[#2B4EFF] focus:ring-2 focus:ring-[#2B4EFF]/15"
              />
              <button
                type="submit"
                disabled={
                  !textInput.trim() ||
                  voiceStatus === 'processing' ||
                  isGeneratingLetter
                }
                className="inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-full bg-[#141B29] hover:bg-[#232D42] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2B4EFF]/40 disabled:opacity-40 text-white transition-colors cursor-pointer"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right (Desktop) / Stacked Below (Mobile & Tablet): Collected Details */}
        <aside ref={detailsSectionRef} className="lg:col-span-4 w-full">
          <CollectedDetailsPanel
            state={state}
            onQuickCorrect={handleQuickCorrect}
            onSelectBranchEmail={onSelectBranchEmail}
          />
        </aside>
      </div>
    </div>
  );
}

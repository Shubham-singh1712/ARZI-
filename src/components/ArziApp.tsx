'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LandingScreen } from '@/components/LandingScreen';
import { EmailPreviewScreen } from '@/components/EmailPreviewScreen';
import { VoiceConversationScreen } from '@/components/VoiceConversationScreen';
import {
  InterruptibleAudioPlayer,
  MicrophoneError,
  VoiceRecorder,
  type RecordedAudioSegment,
} from '@/lib/audio';
import {
  combineTranscriptSegments,
  validateAudioSegment,
} from '@/lib/audio-segments';
import { createInitialConversationState } from '@/lib/conversation-engine';
import type {
  BranchLookupResult,
  CollectedFields,
  ConversationState,
  FieldSourceInfo,
  GeneratedEmail,
  LetterType,
  ServiceHealth,
  VoiceUiStatus,
} from '@/types/arzi';

type Screen = 'landing' | 'conversation' | 'preview';

export function ArziApp() {
  const [screen, setScreen] = useState<Screen>('landing');
  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<LetterType | null>(null);
  const [conversationState, setConversationState] =
    useState<ConversationState | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<VoiceUiStatus>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [pendingSegments, setPendingSegments] = useState<string[]>([]);
  const [segmentNotice, setSegmentNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [generatedEmail, setGeneratedEmail] = useState<GeneratedEmail | null>(null);
  const [isGeneratingEmail, setIsGeneratingEmail] = useState(false);

  const recorderRef = useRef<VoiceRecorder | null>(null);
  const playerRef = useRef<InterruptibleAudioPlayer | null>(null);
  const stateRef = useRef<ConversationState | null>(conversationState);
  const pendingSegmentsRef = useRef<string[]>([]);
  const isSubmittingSttRef = useRef(false);
  const generateLetterRef = useRef<((overrideFields?: CollectedFields) => Promise<void>) | null>(null);

  useEffect(() => {
    stateRef.current = conversationState;
  }, [conversationState]);

  useEffect(() => {
    pendingSegmentsRef.current = pendingSegments;
  }, [pendingSegments]);

  useEffect(() => {
    recorderRef.current = new VoiceRecorder();
    playerRef.current = new InterruptibleAudioPlayer();

    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServiceHealth | null) => {
        if (data) setHealth(data);
      })
      .catch(() => {});

    return () => {
      recorderRef.current?.cleanup();
      playerRef.current?.stop();
    };
  }, []);

  const getIdleOrConfirmStatus = useCallback(
    (state: ConversationState | null): VoiceUiStatus => {
      return state?.confirmation_status === 'awaiting_user'
        ? 'waiting_for_confirmation'
        : 'idle';
    },
    []
  );

  const speakText = useCallback(
    async (text: string, nextState: ConversationState) => {
      if (!playerRef.current) return;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language_code: 'hi-IN' }),
        });

        if (!res.ok) {
          setVoiceStatus(getIdleOrConfirmStatus(nextState));
          return;
        }

        const data = (await res.json()) as {
          audio_base64?: string;
          mime_type?: string;
        };

        if (!data.audio_base64) {
          setVoiceStatus(getIdleOrConfirmStatus(nextState));
          return;
        }

        setVoiceStatus('speaking');
        await playerRef.current.playBase64(data.audio_base64, data.mime_type || 'audio/wav', {
          onEnd: () => {
            setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
          },
          onError: () => {
            setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
          },
        });
      } catch {
        setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
      }
    },
    [getIdleOrConfirmStatus]
  );

  const handleStartSpeaking = useCallback(() => {
    const fresh = createInitialConversationState(selectedCategory);
    setConversationState(fresh);
    stateRef.current = fresh;
    setGeneratedEmail(null);
    setPendingSegments([]);
    pendingSegmentsRef.current = [];
    setSegmentNotice(null);
    setRecordingSeconds(0);
    setErrorMessage(null);
    setLastFailedMessage(null);
    setVoiceStatus('idle');
    setScreen('conversation');

    void speakText(fresh.conversation_history[0].content, fresh);
  }, [selectedCategory, speakText]);

  const runBranchLookupIfNeeded = useCallback(async (nextState: ConversationState) => {
    if (nextState.letter_type !== 'bank') return;
    const bankName = nextState.collected_fields.bank_name?.trim();
    const branchName = nextState.collected_fields.branch?.trim();
    if (!bankName || !branchName) return;

    const branchCity = nextState.collected_fields.branch_city?.trim();
    const queryKey = `${bankName}|${branchName}|${branchCity ?? ''}`.toLowerCase();
    if (nextState.branch_lookup?.query_key === queryKey) return;

    try {
      const res = await fetch('/api/bank-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankName,
          branchName,
          branchCity,
          ifscHint: nextState.collected_fields.ifsc_code,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { lookup?: BranchLookupResult };
      if (!data.lookup) return;

      const lookup = data.lookup;
      setConversationState((prev) => {
        if (!prev) return prev;
        const nextFields: CollectedFields = { ...prev.collected_fields };
        const nextSources: Partial<Record<keyof CollectedFields, FieldSourceInfo>> = {
          ...(prev.field_sources ?? {}),
        };

        if (lookup.ifsc_code && !nextFields.ifsc_code) {
          nextFields.ifsc_code = lookup.ifsc_code;
          nextSources.ifsc_code = {
            status: 'verified_official_source',
            source_url: lookup.ifsc_source_url,
          };
        }
        if (lookup.branch_address && !nextFields.branch_address) {
          nextFields.branch_address = lookup.branch_address;
          nextSources.branch_address = {
            status: 'verified_official_source',
            source_url: lookup.ifsc_source_url,
          };
        }
        if (lookup.branch_city && !nextFields.branch_city) {
          nextFields.branch_city = lookup.branch_city;
          nextSources.branch_city = {
            status: 'verified_official_source',
            source_url: lookup.ifsc_source_url,
          };
        }

        const updated: ConversationState = {
          ...prev,
          collected_fields: nextFields,
          field_sources: nextSources,
          branch_lookup: lookup,
        };
        stateRef.current = updated;
        return updated;
      });
    } catch {
      // Non-blocking: branch lookup failure never blocks conversation or email
    }
  }, []);

  const handleSelectBranchEmail = useCallback((email: string | null) => {
    setConversationState((prev) => {
      if (!prev || !prev.branch_lookup) return prev;
      const candidate = email
        ? prev.branch_lookup.discovered_emails.find((c) => c.email === email)
        : undefined;
      const nextFields = { ...prev.collected_fields };
      const nextSources = { ...(prev.field_sources ?? {}) };

      if (candidate) {
        const targetKey =
          candidate.scope === 'branch_specific'
            ? 'branch_email'
            : 'bank_grievance_email';
        nextFields[targetKey] = candidate.email;
        nextSources[targetKey] = {
          status: candidate.verification_status,
          source_url: candidate.source_url,
        };
      }

      const updated: ConversationState = {
        ...prev,
        collected_fields: nextFields,
        field_sources: nextSources,
        branch_lookup: {
          ...prev.branch_lookup,
          selected_email: email ?? undefined,
          email_selection_status: email ? 'approved' : 'rejected',
        },
      };
      stateRef.current = updated;
      return updated;
    });

    if (email) {
      setGeneratedEmail((prev) => (prev ? { ...prev, to: email } : prev));
    }
  }, []);

  const submitUserMessage = useCallback(
    async (userMessage: string) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setErrorMessage(
          'You appear to be offline. Please check your internet connection and retry.'
        );
        setLastFailedMessage(userMessage);
        setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
        return;
      }

      setErrorMessage(null);
      setLastFailedMessage(null);
      setSegmentNotice(null);
      setVoiceStatus('processing');

      try {
        const res = await fetch('/api/conversation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: stateRef.current,
            userMessage,
          }),
        });

        const data = (await res.json()) as {
          state?: ConversationState;
          assistantMessage?: string;
          error?: string;
        };

        if (!res.ok || !data.state || !data.assistantMessage) {
          throw new Error(data.error || 'Failed to get a response from ARZI.');
        }

        setConversationState(data.state);
        stateRef.current = data.state;

        void runBranchLookupIfNeeded(data.state);
        await speakText(data.assistantMessage, data.state);

        // Automatically advance from confirmation to GENERATING_LETTER -> LETTER_READY
        if (data.state.confirmation_status === 'confirmed') {
          void generateLetterRef.current?.();
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to process your message. Please retry.'
        );
        setLastFailedMessage(userMessage);
        setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
      }
    },
    [getIdleOrConfirmStatus, runBranchLookupIfNeeded, speakText]
  );

  const processRecordedSegment = useCallback(
    async (segment: RecordedAudioSegment) => {
      if (isSubmittingSttRef.current) return;

      const validation = validateAudioSegment(segment);
      if (!validation.ok) {
        setErrorMessage(validation.error);
        setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
        return;
      }

      isSubmittingSttRef.current = true;
      setVoiceStatus('processing');
      setMicLevel(0);

      try {
        const formData = new FormData();
        formData.append('audio', segment.blob, 'recording.webm');
        formData.append('duration_seconds', segment.durationSeconds.toFixed(2));

        const sttRes = await fetch('/api/stt', {
          method: 'POST',
          body: formData,
        });

        const sttData = (await sttRes.json()) as {
          transcript?: string;
          error?: string;
        };

        if (!sttRes.ok || !sttData.transcript) {
          throw new Error(
            sttData.error ||
              'Speech recognition could not understand the audio. Please try again or type below.'
          );
        }

        const updatedSegments = [...pendingSegmentsRef.current, sttData.transcript];

        if (segment.autoStopped) {
          // 25s auto-stop: keep buffered so user can continue speaking without splitting AI turns
          pendingSegmentsRef.current = updatedSegments;
          setPendingSegments(updatedSegments);
          setSegmentNotice(
            `Segment ${updatedSegments.length} processed (${Math.round(
              segment.durationSeconds
            )}s). Tap Speak to continue, or click Send to ARZI.`
          );
          setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
          return;
        }

        // Manual stop: combine any prior segments with this final segment and send once
        const combined = combineTranscriptSegments(updatedSegments);
        pendingSegmentsRef.current = [];
        setPendingSegments([]);
        setSegmentNotice(null);
        await submitUserMessage(combined);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Speech recognition failed. Please try again or use text input.'
        );
        setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
      } finally {
        isSubmittingSttRef.current = false;
      }
    },
    [getIdleOrConfirmStatus, submitUserMessage]
  );

  const handleStartRecording = useCallback(async () => {
    if (isSubmittingSttRef.current) return;
    playerRef.current?.stop();
    setErrorMessage(null);
    setSegmentNotice(null);
    setMicLevel(0);
    setRecordingSeconds(0);

    try {
      await recorderRef.current?.start({
        onLevel: (level) => setMicLevel(level),
        onTick: (elapsed) => setRecordingSeconds(elapsed),
        onAutoStop: (segment) => {
          setRecordingSeconds(0);
          void processRecordedSegment(segment);
        },
      });
      setVoiceStatus('listening');
    } catch (err) {
      if (err instanceof MicrophoneError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Could not start microphone. Please use the text input below.');
      }
      setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
    }
  }, [getIdleOrConfirmStatus, processRecordedSegment]);

  const handleStopRecording = useCallback(async () => {
    if (!recorderRef.current || isSubmittingSttRef.current) return;
    setVoiceStatus('processing');
    setMicLevel(0);
    setRecordingSeconds(0);

    const segment = await recorderRef.current.stop(false);
    await processRecordedSegment(segment);
  }, [processRecordedSegment]);

  const handleSendPendingSegments = useCallback(() => {
    const combined = combineTranscriptSegments(pendingSegmentsRef.current);
    if (!combined) return;
    pendingSegmentsRef.current = [];
    setPendingSegments([]);
    setSegmentNotice(null);
    void submitUserMessage(combined);
  }, [submitUserMessage]);

  const handleClearPendingSegments = useCallback(() => {
    pendingSegmentsRef.current = [];
    setPendingSegments([]);
    setSegmentNotice(null);
  }, []);

  const handleInterruptPlayback = useCallback(() => {
    playerRef.current?.stop();
    setVoiceStatus(getIdleOrConfirmStatus(stateRef.current));
  }, [getIdleOrConfirmStatus]);

  const handleGenerateEmail = useCallback(
    async (overrideFields?: CollectedFields) => {
      if (!stateRef.current) return;
      setIsGeneratingEmail(true);
      setErrorMessage(null);

      const targetState: ConversationState = overrideFields
        ? {
            ...stateRef.current,
            collected_fields: overrideFields,
          }
        : stateRef.current;

      if (overrideFields) {
        setConversationState(targetState);
        stateRef.current = targetState;
      }

      try {
        const res = await fetch('/api/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: targetState }),
        });

        const data = (await res.json()) as {
          email?: GeneratedEmail;
          error?: string;
        };

        if (!res.ok || !data.email) {
          throw new Error(data.error || 'Failed to generate email draft.');
        }

        // Preserve any recipient email the user already typed or explicitly approved
        const approvedLookupEmail =
          targetState.branch_lookup?.email_selection_status === 'approved'
            ? targetState.branch_lookup.selected_email ?? ''
            : '';
        setGeneratedEmail((prev) => ({
          ...data.email!,
          to: prev?.to || approvedLookupEmail || '',
        }));
        setScreen('preview');
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to generate email draft. Please retry.'
        );
      } finally {
        setIsGeneratingEmail(false);
      }
    },
    []
  );

  useEffect(() => {
    generateLetterRef.current = handleGenerateEmail;
  }, [handleGenerateEmail]);

  const handleEndConversation = useCallback(() => {
    recorderRef.current?.cleanup();
    playerRef.current?.stop();
    pendingSegmentsRef.current = [];
    setPendingSegments([]);
    setSegmentNotice(null);
    setRecordingSeconds(0);
    setVoiceStatus('idle');
    setErrorMessage(null);
    setScreen('landing');
  }, []);

  if (screen === 'landing' || !conversationState) {
    return (
      <LandingScreen
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        onStartSpeaking={handleStartSpeaking}
        health={health}
      />
    );
  }

  if (screen === 'preview' && generatedEmail) {
    return (
      <EmailPreviewScreen
        email={generatedEmail}
        letterType={conversationState.letter_type}
        collectedFields={conversationState.collected_fields}
        branchLookup={conversationState.branch_lookup}
        isRegenerating={isGeneratingEmail}
        errorMessage={errorMessage}
        onUpdateEmail={setGeneratedEmail}
        onSelectBranchEmail={handleSelectBranchEmail}
        onRegenerate={(fields) => void handleGenerateEmail(fields)}
        onBackToConversation={() => setScreen('conversation')}
        onStartNew={handleEndConversation}
      />
    );
  }

  return (
    <VoiceConversationScreen
      state={conversationState}
      voiceStatus={voiceStatus}
      micLevel={micLevel}
      recordingSeconds={recordingSeconds}
      pendingSegments={pendingSegments}
      segmentNotice={segmentNotice}
      errorMessage={errorMessage}
      lastFailedMessage={lastFailedMessage}
      isGeneratingLetter={isGeneratingEmail}
      onStartRecording={() => void handleStartRecording()}
      onStopRecording={() => void handleStopRecording()}
      onSendPendingSegments={handleSendPendingSegments}
      onClearPendingSegments={handleClearPendingSegments}
      onInterruptPlayback={handleInterruptPlayback}
      onSendText={(txt) => {
        playerRef.current?.stop();
        const combined = combineTranscriptSegments([
          ...pendingSegmentsRef.current,
          txt,
        ]);
        pendingSegmentsRef.current = [];
        setPendingSegments([]);
        setSegmentNotice(null);
        void submitUserMessage(combined);
      }}
      onRetryLastTurn={() => {
        if (lastFailedMessage) {
          void submitUserMessage(lastFailedMessage);
        }
      }}
      onDismissError={() => setErrorMessage(null)}
      onGenerateLetter={() => void handleGenerateEmail()}
      onSelectBranchEmail={handleSelectBranchEmail}
      onEndConversation={handleEndConversation}
    />
  );
}

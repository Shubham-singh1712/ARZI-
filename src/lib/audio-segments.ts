import {
  MIN_RECORDING_SECONDS,
  SARVAM_MAX_SECONDS,
  type RecordedAudioSegment,
} from '@/lib/audio';

export function validateAudioSegment(
  segment: RecordedAudioSegment
): { ok: true } | { ok: false; error: string } {
  if (segment.blob.size < 100 || segment.durationSeconds < MIN_RECORDING_SECONDS) {
    return {
      ok: false,
      error:
        'No audio was captured or recording was too short. Please speak clearly, or type below.',
    };
  }
  if (segment.durationSeconds > SARVAM_MAX_SECONDS) {
    return {
      ok: false,
      error:
        'Recording exceeded 29.5 seconds. Please keep each voice segment under 25 seconds or use text input.',
    };
  }
  return { ok: true };
}

export function combineTranscriptSegments(segments: string[]): string {
  return segments
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');
}

export function formatTimerSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

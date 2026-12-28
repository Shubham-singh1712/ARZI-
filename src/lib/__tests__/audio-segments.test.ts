import { describe, expect, it } from 'vitest';
import {
  MAX_RECORDING_SECONDS,
  SARVAM_MAX_SECONDS,
  WARNING_RECORDING_SECONDS,
} from '@/lib/audio';
import {
  combineTranscriptSegments,
  formatTimerSeconds,
  validateAudioSegment,
} from '@/lib/audio-segments';
import { POST as sttPost } from '@/app/api/stt/route';

describe('Sarvam STT Audio Duration & Multi-Segment Handling', () => {
  it('1. Allows a 5-second recording', () => {
    const res = validateAudioSegment({
      blob: new Blob([new Uint8Array(1024)], { type: 'audio/webm' }),
      durationSeconds: 5,
      autoStopped: false,
    });
    expect(res).toEqual({ ok: true });
  });

  it('2. Triggers warning threshold at 20 seconds while remaining valid', () => {
    expect(WARNING_RECORDING_SECONDS).toBe(20);
    expect(formatTimerSeconds(20)).toBe('0:20');

    const res = validateAudioSegment({
      blob: new Blob([new Uint8Array(4096)], { type: 'audio/webm' }),
      durationSeconds: 20,
      autoStopped: false,
    });
    expect(res).toEqual({ ok: true });
  });

  it('3. Enforces 25-second auto-stop cap safely under Sarvam 30s limit', () => {
    expect(MAX_RECORDING_SECONDS).toBe(25);
    expect(MAX_RECORDING_SECONDS).toBeLessThan(SARVAM_MAX_SECONDS);
    expect(formatTimerSeconds(25)).toBe('0:25');

    const res = validateAudioSegment({
      blob: new Blob([new Uint8Array(8192)], { type: 'audio/webm' }),
      durationSeconds: 25,
      autoStopped: true,
    });
    expect(res).toEqual({ ok: true });
  });

  it('4. Combines 45-60s multi-segment speech sequentially without overwriting', () => {
    const seg1 = 'Mera naam Rahul Sharma hai aur mera Bank of India mein account hai.';
    const seg2 = 'Maine shop par do baar UPI se 500 rupaye payment kiya, dono baar decline dikha.';
    const seg3 = 'Lekin shop wale bol rahe hain ki doosri baar paise kat gaye.';

    const combined = combineTranscriptSegments([seg1, seg2, seg3]);
    expect(combined).toBe(`${seg1} ${seg2} ${seg3}`);
    expect(combined.indexOf(seg1)).toBeLessThan(combined.indexOf(seg2));
    expect(combined.indexOf(seg2)).toBeLessThan(combined.indexOf(seg3));
  });

  it('5. Rejects empty or near-zero-duration recordings before calling STT', async () => {
    const clientRes = validateAudioSegment({
      blob: new Blob([], { type: 'audio/webm' }),
      durationSeconds: 0,
      autoStopped: false,
    });
    expect(clientRes.ok).toBe(false);

    const form = new FormData();
    form.append('audio', new Blob([new Uint8Array(10)], { type: 'audio/webm' }), 'empty.webm');
    const apiRes = await sttPost(
      new Request('http://localhost/api/stt', { method: 'POST', body: form })
    );
    expect(apiRes.status).toBe(400);
    const json = (await apiRes.json()) as { code?: string };
    expect(json.code).toBe('EMPTY_AUDIO');
  });

  it('6. Rejects recordings exceeding 29.5s on both client and /api/stt with 400 AUDIO_TOO_LONG', async () => {
    const clientRes = validateAudioSegment({
      blob: new Blob([new Uint8Array(10000)], { type: 'audio/webm' }),
      durationSeconds: 31.2,
      autoStopped: false,
    });
    expect(clientRes.ok).toBe(false);

    const form = new FormData();
    form.append('audio', new Blob([new Uint8Array(500)], { type: 'audio/webm' }), 'long.webm');
    form.append('duration_seconds', '31.2');

    const apiRes = await sttPost(
      new Request('http://localhost/api/stt', { method: 'POST', body: form })
    );
    expect(apiRes.status).toBe(400);
    const json = (await apiRes.json()) as { code?: string; error?: string };
    expect(json.code).toBe('AUDIO_TOO_LONG');
    expect(json.error).toContain('29.5');
  });
});

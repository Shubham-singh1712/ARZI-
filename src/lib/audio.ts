export const MAX_RECORDING_SECONDS = 25;
export const WARNING_RECORDING_SECONDS = 20;
export const MIN_RECORDING_SECONDS = 0.3;
export const SARVAM_MAX_SECONDS = 29.5;

export class MicrophoneError extends Error {
  code: 'PERMISSION_DENIED' | 'NO_MICROPHONE' | 'UNSUPPORTED' | 'RECORDING_FAILED';
  constructor(
    message: string,
    code: 'PERMISSION_DENIED' | 'NO_MICROPHONE' | 'UNSUPPORTED' | 'RECORDING_FAILED'
  ) {
    super(message);
    this.name = 'MicrophoneError';
    this.code = code;
  }
}

export interface RecordedAudioSegment {
  blob: Blob;
  durationSeconds: number;
  autoStopped: boolean;
}

export interface VoiceRecorderCallbacks {
  onLevel?: (level: number) => void;
  onTick?: (elapsedSeconds: number) => void;
  onAutoStop?: (segment: RecordedAudioSegment) => void;
}

/**
 * Verifies actual audio duration using Web Audio API when available,
 * falling back to wall-clock elapsed duration.
 */
export async function measureAudioDurationSeconds(
  blob: Blob,
  fallbackElapsedSeconds: number
): Promise<number> {
  if (typeof AudioContext === 'undefined' || blob.size === 0) {
    return fallbackElapsedSeconds;
  }

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioContext();
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    if (Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0) {
      return audioBuffer.duration;
    }
    return fallbackElapsedSeconds;
  } catch {
    return fallbackElapsedSeconds;
  } finally {
    if (ctx) {
      ctx.close().catch(() => {});
    }
  }
}

export class VoiceRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private chunks: BlobPart[] = [];
  private rafId: number | null = null;
  private timerIntervalId: ReturnType<typeof setInterval> | null = null;
  private startedAtMs = 0;
  private isStopping = false;

  async start(callbacks: VoiceRecorderCallbacks = {}): Promise<void> {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new MicrophoneError(
        'Microphone recording is not supported in this browser. Please use the text input below.',
        'UNSUPPORTED'
      );
    }

    this.cleanup();
    this.isStopping = false;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const domErr = err as { name?: string };
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        throw new MicrophoneError(
          'Microphone permission was denied. Please allow microphone access in your browser or use the text input below.',
          'PERMISSION_DENIED'
        );
      }
      if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
        throw new MicrophoneError(
          'No microphone was found on this device. Please use the text input below.',
          'NO_MICROPHONE'
        );
      }
      throw new MicrophoneError(
        'Could not access microphone. Please check your device settings or use text input.',
        'RECORDING_FAILED'
      );
    }

    const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(
      (mime) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)
    );

    this.chunks = [];
    this.mediaRecorder = preferredMime
      ? new MediaRecorder(this.stream, { mimeType: preferredMime })
      : new MediaRecorder(this.stream);

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    if (callbacks.onLevel && typeof AudioContext !== 'undefined') {
      try {
        this.audioContext = new AudioContext();
        const source = this.audioContext.createMediaStreamSource(this.stream);
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 256;
        source.connect(this.analyser);

        const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
        const tick = () => {
          if (!this.analyser) return;
          this.analyser.getByteTimeDomainData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const centered = (dataArray[i] - 128) / 128;
            sum += centered * centered;
          }
          const rms = Math.sqrt(sum / dataArray.length);
          callbacks.onLevel?.(Math.min(1, rms * 3.5));
          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      } catch {
        // Ignore visualizer setup failure; recording still works
      }
    }

    this.startedAtMs = Date.now();
    callbacks.onTick?.(0);

    this.timerIntervalId = setInterval(() => {
      const elapsed = (Date.now() - this.startedAtMs) / 1000;
      callbacks.onTick?.(Math.min(MAX_RECORDING_SECONDS, elapsed));

      if (elapsed >= MAX_RECORDING_SECONDS && !this.isStopping) {
        void this.stop(true).then((segment) => {
          callbacks.onAutoStop?.(segment);
        });
      }
    }, 200);

    this.mediaRecorder.start(200);
  }

  async stop(autoStopped = false): Promise<RecordedAudioSegment> {
    if (this.isStopping) {
      return {
        blob: new Blob([], { type: 'audio/webm' }),
        durationSeconds: 0,
        autoStopped,
      };
    }
    this.isStopping = true;

    if (this.timerIntervalId !== null) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const elapsedSeconds = this.startedAtMs
      ? Math.max(0, (Date.now() - this.startedAtMs) / 1000)
      : 0;

    const recorder = this.mediaRecorder;
    if (!recorder || recorder.state === 'inactive') {
      this.cleanup();
      return {
        blob: new Blob([], { type: 'audio/webm' }),
        durationSeconds: 0,
        autoStopped,
      };
    }

    return new Promise<RecordedAudioSegment>((resolve) => {
      recorder.onstop = async () => {
        const rawMime = recorder.mimeType || 'audio/webm';
        const baseMime = rawMime.split(';')[0].trim() || 'audio/webm';
        const blob = new Blob(this.chunks, { type: baseMime });
        this.cleanup();

        const verifiedDuration = await measureAudioDurationSeconds(
          blob,
          elapsedSeconds
        );
        resolve({
          blob,
          durationSeconds: verifiedDuration,
          autoStopped,
        });
      };
      recorder.stop();
    });
  }

  cleanup(): void {
    if (this.timerIntervalId !== null) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.analyser = null;
    this.mediaRecorder = null;
    this.chunks = [];
    this.startedAtMs = 0;
  }
}

export class InterruptibleAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;

  async playBase64(
    base64Audio: string,
    mimeType = 'audio/wav',
    callbacks?: {
      onEnd?: () => void;
      onError?: (err: Error) => void;
    }
  ): Promise<void> {
    this.stop();

    const binaryString = atob(base64Audio);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    const blob = new Blob([bytes], { type: mimeType });
    this.objectUrl = URL.createObjectURL(blob);
    this.audio = new Audio(this.objectUrl);

    this.audio.onended = () => {
      this.cleanupUrl();
      callbacks?.onEnd?.();
    };

    this.audio.onerror = () => {
      this.cleanupUrl();
      callbacks?.onError?.(new Error('Audio playback failed.'));
    };

    try {
      await this.audio.play();
    } catch (err) {
      this.cleanupUrl();
      throw err instanceof Error ? err : new Error('Audio playback blocked by browser.');
    }
  }

  stop(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    this.cleanupUrl();
  }

  private cleanupUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

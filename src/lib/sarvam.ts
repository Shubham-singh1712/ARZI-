export class ServiceConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServiceConfigError';
  }
}

export class UpstreamApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 502, code?: string) {
    super(message);
    this.name = 'UpstreamApiError';
    this.status = status;
    this.code = code;
  }
}

const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';

function getSarvamApiKey(): string {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) {
    throw new ServiceConfigError(
      'SARVAM_API_KEY is not configured. Add SARVAM_API_KEY to .env.local to enable Hindi/Hinglish speech recognition and voice output.'
    );
  }
  return key;
}

export interface SarvamSttResult {
  transcript: string;
  language_code: string;
  request_id?: string;
}

export async function transcribeAudioWithSarvam(
  audioBlob: Blob,
  filename = 'recording.webm'
): Promise<SarvamSttResult> {
  const apiKey = getSarvamApiKey();

  // Sarvam rejects MIME types with codec parameters (e.g. "audio/webm;codecs=opus")
  const baseMime = (audioBlob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const normalizedBlob =
    audioBlob.type === baseMime
      ? audioBlob
      : new Blob([await audioBlob.arrayBuffer()], { type: baseMime });

  const formData = new FormData();
  formData.append('file', normalizedBlob, filename);
  formData.append('model', 'saaras:v4');
  formData.append('mode', 'codemix');
  formData.append('language_code', 'unknown');

  let response: Response;
  try {
    response = await fetch(SARVAM_STT_URL, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: formData,
    });
  } catch (err) {
    throw new UpstreamApiError(
      `Unable to reach Sarvam Speech-to-Text service: ${err instanceof Error ? err.message : 'Network error'}`,
      503
    );
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    if (response.status === 401 || response.status === 403) {
      throw new UpstreamApiError(
        'Sarvam API key is invalid or unauthorized. Please check SARVAM_API_KEY.',
        401
      );
    }
    if (response.status === 429 || response.status === 402) {
      throw new UpstreamApiError(
        'Sarvam free-tier credits or rate limit exhausted. Please continue using the text input below.',
        429,
        'QUOTA_EXHAUSTED'
      );
    }
    if (
      response.status === 400 &&
      /duration|30 seconds|maximum limit/i.test(errorText)
    ) {
      throw new UpstreamApiError(
        'Audio segment exceeded Sarvam’s 30-second limit. Please record in shorter 25-second segments or use the text input below.',
        400,
        'AUDIO_TOO_LONG'
      );
    }
    throw new UpstreamApiError(
      `Sarvam STT failed (${response.status}): ${errorText || response.statusText}`,
      response.status >= 500 ? 502 : response.status
    );
  }

  const data = (await response.json()) as {
    transcript?: string;
    language_code?: string;
    request_id?: string;
  };

  return {
    transcript: (data.transcript ?? '').trim(),
    language_code: data.language_code ?? 'hi-IN',
    request_id: data.request_id,
  };
}

export interface SarvamTtsResult {
  audio_base64: string;
  mime_type: string;
  request_id?: string;
}

export async function synthesizeSpeechWithSarvam(
  text: string,
  languageCode = 'hi-IN'
): Promise<SarvamTtsResult> {
  const apiKey = getSarvamApiKey();

  const trimmedText = text.trim().slice(0, 2400);
  if (!trimmedText) {
    throw new UpstreamApiError('Cannot synthesize empty text.', 400);
  }

  let response: Response;
  try {
    response = await fetch(SARVAM_TTS_URL, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: trimmedText,
        language_code: languageCode,
        model: 'bulbul:v4-flash',
        speaker: 'simran_en_customer',
        pace: 1.0,
        speech_sample_rate: 22050,
      }),
    });
  } catch (err) {
    throw new UpstreamApiError(
      `Unable to reach Sarvam Text-to-Speech service: ${err instanceof Error ? err.message : 'Network error'}`,
      503
    );
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    if (response.status === 401 || response.status === 403) {
      throw new UpstreamApiError(
        'Sarvam API key is invalid or unauthorized. Please check SARVAM_API_KEY.',
        401
      );
    }
    if (response.status === 429 || response.status === 402) {
      throw new UpstreamApiError(
        'Sarvam free-tier credits or rate limit exhausted. ARZI will continue in text mode.',
        429
      );
    }
    throw new UpstreamApiError(
      `Sarvam TTS failed (${response.status}): ${errorText || response.statusText}`,
      response.status >= 500 ? 502 : response.status
    );
  }

  const data = (await response.json()) as {
    audios?: string[];
    request_id?: string;
  };

  const firstAudio = data.audios?.[0];
  if (!firstAudio) {
    throw new UpstreamApiError('Sarvam TTS returned an empty audio payload.', 502);
  }

  return {
    audio_base64: firstAudio,
    mime_type: 'audio/wav',
    request_id: data.request_id,
  };
}

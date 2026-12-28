import { NextResponse } from 'next/server';
import {
  ServiceConfigError,
  UpstreamApiError,
  transcribeAudioWithSarvam,
} from '@/lib/sarvam';

const MAX_STANDARD_STT_SECONDS = 29.5;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get('audio');
    const durationRaw = formData.get('duration_seconds');

    if (!(audioFile instanceof Blob)) {
      return NextResponse.json(
        { error: 'No audio file provided in request.' },
        { status: 400 }
      );
    }

    if (audioFile.size < 100) {
      return NextResponse.json(
        {
          error:
            'Recorded audio was empty or too short. Please try speaking again.',
          code: 'EMPTY_AUDIO',
        },
        { status: 400 }
      );
    }

    if (typeof durationRaw === 'string' && durationRaw.trim()) {
      const parsedDuration = Number(durationRaw);
      if (
        Number.isFinite(parsedDuration) &&
        parsedDuration > MAX_STANDARD_STT_SECONDS
      ) {
        return NextResponse.json(
          {
            error:
              'Recording exceeded 29.5 seconds. Please keep each voice segment under 25 seconds.',
            code: 'AUDIO_TOO_LONG',
          },
          { status: 400 }
        );
      }
    }

    const filename =
      audioFile instanceof File && audioFile.name ? audioFile.name : 'recording.webm';

    const result = await transcribeAudioWithSarvam(audioFile, filename);

    if (!result.transcript) {
      return NextResponse.json(
        {
          error:
            'Could not detect speech in the recording. Please speak clearly or use the text input below.',
          code: 'EMPTY_TRANSCRIPT',
        },
        { status: 422 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ServiceConfigError) {
      return NextResponse.json(
        { error: err.message, code: 'MISSING_API_KEY' },
        { status: 503 }
      );
    }
    if (err instanceof UpstreamApiError) {
      return NextResponse.json(
        { error: err.message, code: err.code || 'SPEECH_SERVICE_ERROR' },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: 'Unexpected error during speech recognition.' },
      { status: 500 }
    );
  }
}

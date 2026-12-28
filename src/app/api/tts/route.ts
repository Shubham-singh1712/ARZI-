import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ServiceConfigError,
  UpstreamApiError,
  synthesizeSpeechWithSarvam,
} from '@/lib/sarvam';

const ttsRequestSchema = z.object({
  text: z.string().min(1),
  language_code: z.string().optional().default('hi-IN'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ttsRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid TTS request payload.' },
        { status: 400 }
      );
    }

    const result = await synthesizeSpeechWithSarvam(
      parsed.data.text,
      parsed.data.language_code
    );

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
        { error: err.message, code: 'TTS_SERVICE_ERROR' },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: 'Unexpected error during text-to-speech synthesis.' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { generateLetterWithGroq } from '@/lib/groq';
import { ServiceConfigError, UpstreamApiError } from '@/lib/sarvam';
import type { ConversationState } from '@/types/arzi';

const letterRequestSchema = z.object({
  state: z.object({
    conversation_id: z.string(),
    letter_type: z.enum(['electricity', 'bank', 'hostel']).nullable(),
    collected_fields: z.record(z.string(), z.string().optional()),
    transactions: z.array(z.any()).optional().default([]),
    unconfirmed_fields: z.array(z.string()).optional().default([]),
    clarification_fields: z.array(z.string()).optional().default([]),
    skipped_fields: z.array(z.string()),
    missing_fields: z.array(z.string()),
    current_question: z.string().nullable(),
    conversation_history: z.array(z.any()),
    confirmation_status: z.enum(['pending', 'awaiting_user', 'confirmed', 'rejected']),
    conversation_status: z.enum([
      'UNDERSTANDING_PROBLEM',
      'COLLECTING_DETAILS',
      'CLARIFYING_INFORMATION',
      'REVIEWING_INFORMATION',
      'AWAITING_CONFIRMATION',
      'GENERATING_LETTER',
      'LETTER_READY',
      'ended',
    ]),
  }),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = letterRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid letter generation request.' },
        { status: 400 }
      );
    }

    const state = parsed.data.state as ConversationState;
    if (state.confirmation_status !== 'confirmed') {
      return NextResponse.json(
        {
          error:
            'Explicit user confirmation is required before generating the final letter.',
          code: 'CONFIRMATION_REQUIRED',
        },
        { status: 409 }
      );
    }

    const letter = await generateLetterWithGroq(state);
    return NextResponse.json({ letter });
  } catch (err) {
    if (err instanceof ServiceConfigError) {
      return NextResponse.json(
        { error: err.message, code: 'MISSING_API_KEY' },
        { status: 503 }
      );
    }
    if (err instanceof UpstreamApiError) {
      return NextResponse.json(
        { error: err.message, code: 'AI_SERVICE_ERROR' },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: 'Unexpected error generating formal letter.' },
      { status: 500 }
    );
  }
}

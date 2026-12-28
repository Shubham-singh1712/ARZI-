import { NextResponse } from 'next/server';
import { z } from 'zod';
import { runConversationTurnWithGroq } from '@/lib/groq';
import { applyConversationTurn } from '@/lib/conversation-engine';
import { ServiceConfigError, UpstreamApiError } from '@/lib/sarvam';
import type { ConversationState } from '@/types/arzi';

const conversationRequestSchema = z.object({
  userMessage: z.string().min(1),
  state: z.object({
    conversation_id: z.string(),
    letter_type: z.enum(['electricity', 'bank', 'hostel']).nullable(),
    collected_fields: z.record(z.string(), z.string().optional()),
    transactions: z.array(z.any()).optional().default([]),
    field_sources: z.record(z.string(), z.any()).optional().default({}),
    branch_lookup: z.any().optional(),
    utr_guidance: z.any().optional(),
    mobile_consent_status: z.enum(['not_asked', 'consented', 'declined']).optional(),
    unconfirmed_fields: z.array(z.string()).optional().default([]),
    clarification_fields: z.array(z.string()).optional().default([]),
    skipped_fields: z.array(z.string()),
    missing_fields: z.array(z.string()),
    current_question: z.string().nullable(),
    conversation_history: z.array(
      z.object({
        id: z.string(),
        role: z.enum(['user', 'assistant']),
        content: z.string(),
        timestamp: z.string(),
        isError: z.boolean().optional(),
      })
    ),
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
    const parsed = conversationRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid conversation request payload.' },
        { status: 400 }
      );
    }

    const state = parsed.data.state as ConversationState;
    const userMessage = parsed.data.userMessage.trim();

    const agentTurn = await runConversationTurnWithGroq(state, userMessage);
    const nextState = applyConversationTurn(state, userMessage, agentTurn);

    return NextResponse.json({
      state: nextState,
      assistantMessage: agentTurn.reply_hindi,
      readyForConfirmation: nextState.confirmation_status === 'awaiting_user',
      confirmed: nextState.confirmation_status === 'confirmed',
    });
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
      { error: 'Unexpected error processing conversation turn.' },
      { status: 500 }
    );
  }
}

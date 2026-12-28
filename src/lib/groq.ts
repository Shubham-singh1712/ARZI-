import Groq from 'groq-sdk';
import { z } from 'zod';
import {
  buildConversationSystemPrompt,
  buildEmailGenerationPrompt,
  buildLetterGenerationPrompt,
} from '@/lib/conversation-engine';
import {
  agentTurnOutputSchema,
  generatedEmailSchema,
  generatedLetterSchema,
} from '@/lib/schemas';
import { ServiceConfigError, UpstreamApiError } from '@/lib/sarvam';
import type {
  AgentTurnOutput,
  ConversationState,
  GeneratedEmail,
  GeneratedLetter,
} from '@/types/arzi';

/**
 * Verified free-tier text models on GroqCloud.
 * Paid/enterprise-only models are intentionally excluded to prevent unexpected charges.
 */
export const GROQ_FREE_TIER_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-safeguard-20b',
] as const;

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

function getGroqClient(): { client: Groq; model: string } {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new ServiceConfigError(
      'GROQ_API_KEY is not configured. Add GROQ_API_KEY to .env.local to enable free-tier AI conversation and letter generation.'
    );
  }

  const requestedModel = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
  if (
    !GROQ_FREE_TIER_MODELS.includes(
      requestedModel as (typeof GROQ_FREE_TIER_MODELS)[number]
    )
  ) {
    throw new ServiceConfigError(
      `Model "${requestedModel}" is not in the verified Groq free-tier allowlist (${GROQ_FREE_TIER_MODELS.join(', ')}). Refusing request to protect against paid usage.`
    );
  }

  return {
    client: new Groq({ apiKey }),
    model: requestedModel,
  };
}

/**
 * Extracts JSON object from raw LLM text (handles optional ```json fences).
 */
export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('No JSON object found in model output.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

async function callGroqForJson<T>(
  systemPrompt: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  schema: z.ZodType<T>,
  maxTokens = 2048
): Promise<T> {
  const { client, model } = getGroqClient();

  let rawText = '';
  try {
    const isOssReasoningModel = model.startsWith('openai/gpt-oss');
    const completion = await client.chat.completions.create({
      model,
      max_tokens: maxTokens,
      temperature: 0.2,
      ...(isOssReasoningModel ? { reasoning_effort: 'low' as const } : {}),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages,
      ],
    });

    rawText = completion.choices[0]?.message?.content ?? '';
  } catch (err) {
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: number }).status) || 502
        : 502;

    if (status === 429) {
      throw new UpstreamApiError(
        'Groq free-tier rate or daily quota limit reached. Please wait a moment before retrying.',
        429
      );
    }
    if (status === 401 || status === 403) {
      throw new UpstreamApiError(
        'Groq API key is invalid or unauthorized. Please check GROQ_API_KEY in .env.local.',
        401
      );
    }

    const msg = err instanceof Error ? err.message : 'Groq API request failed';
    throw new UpstreamApiError(`Groq API error: ${msg}`, status);
  }

  // Single-pass validation (no automatic retry to conserve free-tier quota)
  try {
    const parsed = extractJsonFromText(rawText);
    return schema.parse(parsed);
  } catch (err) {
    throw new UpstreamApiError(
      `AI returned an invalid structured response: ${
        err instanceof Error ? err.message : 'Validation failed'
      }. Please tap Retry.`,
      502
    );
  }
}

export async function runConversationTurnWithGroq(
  state: ConversationState,
  userMessage: string
): Promise<AgentTurnOutput> {
  const systemPrompt = buildConversationSystemPrompt(state);

  // Keep recent turns compact to stay well within Groq's 8,000 TPM free-tier limit
  const recentHistory = state.conversation_history.slice(-10);
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const msg of recentHistory) {
    if (msg.isError) continue;
    if (messages.length === 0 && msg.role === 'assistant') {
      continue;
    }
    const prev = messages[messages.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n${msg.content}`;
    } else {
      messages.push({ role: msg.role, content: msg.content });
    }
  }

  const last = messages[messages.length - 1];
  if (last && last.role === 'user') {
    last.content = `${last.content}\n${userMessage}`;
  } else {
    messages.push({ role: 'user', content: userMessage });
  }

  return callGroqForJson(systemPrompt, messages, agentTurnOutputSchema, 1800);
}

export async function generateEmailWithGroq(
  state: ConversationState
): Promise<GeneratedEmail> {
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const prompt = buildEmailGenerationPrompt(state, today);

  const email = await callGroqForJson(
    'You are an expert at drafting clear, concise, professional English complaint emails. Return ONLY valid JSON.',
    [{ role: 'user', content: prompt }],
    generatedEmailSchema,
    1800
  );

  // Enforce: never invent a recipient email address
  return {
    ...email,
    to: '',
  };
}

export async function generateLetterWithGroq(
  state: ConversationState
): Promise<GeneratedLetter> {
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const prompt = buildLetterGenerationPrompt(state, today);

  return callGroqForJson(
    'You are an expert Indian formal letter writer. Return ONLY valid JSON.',
    [{ role: 'user', content: prompt }],
    generatedLetterSchema,
    2048
  );
}

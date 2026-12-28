import { describe, expect, it } from 'vitest';
import {
  INITIAL_GREETING_HINDI,
  applyConversationTurn,
  buildLetterGenerationPrompt,
  createInitialConversationState,
  sanitizeFieldValue,
} from '@/lib/conversation-engine';
import { extractJsonFromText, runConversationTurnWithGroq } from '@/lib/groq';
import { agentTurnOutputSchema } from '@/lib/schemas';
import { POST as letterPost } from '@/app/api/letter/route';
import { POST as sttPost } from '@/app/api/stt/route';
import { POST as ttsPost } from '@/app/api/tts/route';

describe('ARZI Conversation Engine & Scenarios', () => {
  it('1. Initializes with Hindi greeting and tracks Hindi conversation', () => {
    const state0 = createInitialConversationState(null);
    expect(state0.conversation_history[0].content).toBe(INITIAL_GREETING_HINDI);
    expect(state0.confirmation_status).toBe('pending');

    const turn1 = agentTurnOutputSchema.parse({
      reply_hindi: 'Samajh gaya. Aapka consumer number kya hai?',
      detected_letter_type: 'electricity',
      extracted_fields: {
        problem_description: 'Bijli ka bill bahut zyada aaya hai',
        amount_billed: '4500',
        usual_bill_amount: '1200',
      },
      corrected_fields: {},
      skipped_fields: [],
      next_question_field: 'consumer_number',
      ready_for_confirmation: false,
      user_confirmed_summary: false,
      user_rejected_summary: false,
      confirmation_summary_hindi: null,
    });

    const state1 = applyConversationTurn(
      state0,
      'मेरा बिजली का बिल इस बार 4500 रुपये आया है, जबकि आम तौर पर 1200 आता है।',
      turn1
    );

    expect(state1.letter_type).toBe('electricity');
    expect(state1.collected_fields.amount_billed).toBe('4500');
    expect(state1.collected_fields.usual_bill_amount).toBe('1200');
    expect(state1.conversation_status).toBe('COLLECTING_DETAILS');
  });

  it('2. Handles Hinglish conversation and category detection', () => {
    const state0 = createInitialConversationState(null);
    const turn = agentTurnOutputSchema.parse({
      reply_hindi: 'Theek hai, aapka roll number aur hostel ka naam bataiye?',
      detected_letter_type: 'hostel',
      extracted_fields: {
        reason: 'Sister ki shaadi ke liye ghar jaana hai',
        requested_duration: '5 days',
      },
      corrected_fields: {},
      skipped_fields: [],
      next_question_field: 'roll_number',
      ready_for_confirmation: false,
      user_confirmed_summary: false,
      user_rejected_summary: false,
      confirmation_summary_hindi: null,
    });

    const state1 = applyConversationTurn(
      state0,
      'Mujhe 5 din ki chhutti chahiye hostel se, sister ki shaadi hai.',
      turn
    );

    expect(state1.letter_type).toBe('hostel');
    expect(state1.collected_fields.requested_duration).toBe('5 days');
  });

  it('3. Updates amount when user corrects it halfway through', () => {
    const state0 = createInitialConversationState('electricity');
    const state1 = applyConversationTurn(
      state0,
      'Bill 4500 aaya hai',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Aapka bill 4500 rupaye hai, sahi hai?',
        detected_letter_type: 'electricity',
        extracted_fields: { amount_billed: '4500' },
        corrected_fields: {},
        skipped_fields: [],
        next_question_field: 'consumer_number',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    const state2 = applyConversationTurn(
      state1,
      'Nahi, 4500 nahi, 5400 hai.',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Theek hai, main 5400 rupaye update kar raha hoon.',
        detected_letter_type: 'electricity',
        extracted_fields: {},
        corrected_fields: { amount_billed: '5400' },
        skipped_fields: [],
        next_question_field: 'consumer_number',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state2.collected_fields.amount_billed).toBe('5400');
  });

  it('4 & 5. Preserves incomplete dates and long consumer numbers verbatim', () => {
    const state0 = createInitialConversationState('electricity');
    const state1 = applyConversationTurn(
      state0,
      'Consumer number 99887766554433 hai aur pichle hafte ki baat hai',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Aapka consumer number 99887766554433 hai, sahi hai?',
        detected_letter_type: 'electricity',
        extracted_fields: {
          consumer_number: '99887766554433',
          incident_date: 'Last week (exact date not specified)',
        },
        corrected_fields: {},
        skipped_fields: [],
        next_question_field: 'sender_name',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state1.collected_fields.consumer_number).toBe('99887766554433');
    expect(state1.collected_fields.incident_date).toBe(
      'Last week (exact date not specified)'
    );
  });

  it('6. Allows skipping a missing field and marks it visibly blank in letter prompt', () => {
    const state0 = createInitialConversationState('electricity');
    const state1 = applyConversationTurn(
      state0,
      'Mujhe consumer number abhi yaad nahi hai, skip kar do',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Koi baat nahi, hum ise khali chhod denge. Aapka naam kya hai?',
        detected_letter_type: 'electricity',
        extracted_fields: {},
        corrected_fields: {},
        skipped_fields: ['consumer_number'],
        next_question_field: 'sender_name',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state1.skipped_fields).toContain('consumer_number');
    expect(state1.missing_fields).not.toContain('consumer_number');

    const prompt = buildLetterGenerationPrompt(state1, '28 December 2026');
    expect(prompt).toContain('[NOT PROVIDED]');
  });

  it('7. Allows user to change letter category mid-conversation', () => {
    const state0 = createInitialConversationState('electricity');
    const state1 = applyConversationTurn(
      state0,
      'Actually electricity nahi, mujhe bank complaint likhwani hai, UPI se 2000 kat gaye.',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Theek hai, hum bank complaint banayenge. Aapka bank aur branch ka naam kya hai?',
        detected_letter_type: 'bank',
        extracted_fields: {
          transaction_amount: '2000',
          problem_description: 'UPI transaction failed but amount debited',
        },
        corrected_fields: {},
        skipped_fields: [],
        next_question_field: 'branch',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state1.letter_type).toBe('bank');
    expect(state1.collected_fields.transaction_amount).toBe('2000');
  });

  it('8. Sanitizes sensitive Aadhaar and full bank account numbers', () => {
    expect(sanitizeFieldValue('problem_description', 'My Aadhaar is 1234 5678 9012')).toBe(
      'My Aadhaar is [REDACTED]'
    );
    expect(sanitizeFieldValue('account_last_four_digits', '98765432101234')).toBe(
      '1234'
    );
  });

  it('9. Rejects invalid JSON or invalid schema from AI API', () => {
    expect(() => extractJsonFromText('Sorry I cannot help')).toThrow();
    expect(() =>
      agentTurnOutputSchema.parse({ reply_hindi: '' })
    ).toThrow();
  });

  it('10. Handles summary rejection, correction, re-confirmation, and letter gate', async () => {
    const state0 = createInitialConversationState('bank');

    // Ready for confirmation only after all required bank fields + debit status are collected
    const stateReadyBase = applyConversationTurn(
      state0,
      'Sab details de di hain',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Sab details note kar li hain.',
        detected_letter_type: 'bank',
        extracted_fields: {
          bank_name: 'Bank of India',
          branch: 'Andheri West',
          sender_name: 'Rahul Sharma',
          sender_address: 'Mumbai',
          account_last_four_digits: '1122',
          transaction_amount: '3000',
          transaction_date: '21 December 2026',
          actual_debit_status: 'debited',
          requested_action: 'Refund Rs. 3000',
        },
        corrected_fields: {},
        skipped_fields: ['utr_number', 'registered_mobile_number'],
        next_question_field: null,
        ready_for_confirmation: true,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: 'Summary',
      })
    );
    const stateAwait = stateReadyBase;
    expect(stateAwait.confirmation_status).toBe('awaiting_user');
    expect(stateAwait.conversation_status).toBe('AWAITING_CONFIRMATION');

    // Letter API must block before confirmation
    const blockedRes = await letterPost(
      new Request('http://localhost/api/letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: stateAwait }),
      })
    );
    expect(blockedRes.status).toBe(409);

    // User rejects summary and corrects amount
    const stateRejected = applyConversationTurn(
      stateAwait,
      'Nahi, amount 3000 nahi 3500 hai',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Maaf kijiye, main 3500 rupaye update kar raha hoon. Ab kya ye sahi hai?',
        detected_letter_type: 'bank',
        extracted_fields: {},
        corrected_fields: { transaction_amount: '3500' },
        skipped_fields: [],
        next_question_field: null,
        ready_for_confirmation: true,
        user_confirmed_summary: false,
        user_rejected_summary: true,
        confirmation_summary_hindi: null,
      })
    );
    expect(stateRejected.collected_fields.transaction_amount).toBe('3500');
    expect(stateRejected.confirmation_status).toBe('rejected');

    // Re-prompted for confirmation -> confirmed
    const stateAwaitAgain = applyConversationTurn(
      stateRejected,
      'Check karo',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Amount 3500 rupaye hai, kya ye sahi hai?',
        detected_letter_type: 'bank',
        extracted_fields: {},
        corrected_fields: {},
        skipped_fields: ['utr_number', 'registered_mobile_number'],
        next_question_field: null,
        ready_for_confirmation: true,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: 'Summary',
      })
    );

    const stateConfirmed = applyConversationTurn(
      stateAwaitAgain,
      'Haan sahi hai',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Dhanyavaad! Main aapka letter taiyaar kar raha hoon.',
        detected_letter_type: 'bank',
        extracted_fields: {},
        corrected_fields: {},
        skipped_fields: ['utr_number', 'registered_mobile_number'],
        next_question_field: null,
        ready_for_confirmation: false,
        user_confirmed_summary: true,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(stateConfirmed.confirmation_status).toBe('confirmed');
    expect(stateConfirmed.conversation_status).toBe('GENERATING_LETTER');
  });

  it('11. Returns clear 503 configuration errors when API keys are missing', async () => {
    const prevSarvam = process.env.SARVAM_API_KEY;
    delete process.env.SARVAM_API_KEY;

    const form = new FormData();
    form.append('audio', new Blob([new Uint8Array(200)], { type: 'audio/webm' }), 'test.webm');

    const sttRes = await sttPost(
      new Request('http://localhost/api/stt', { method: 'POST', body: form })
    );
    expect(sttRes.status).toBe(503);
    const sttJson = (await sttRes.json()) as { code?: string };
    expect(sttJson.code).toBe('MISSING_API_KEY');

    const ttsRes = await ttsPost(
      new Request('http://localhost/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Namaste' }),
      })
    );
    expect(ttsRes.status).toBe(503);

    if (prevSarvam !== undefined) {
      process.env.SARVAM_API_KEY = prevSarvam;
    }
  });

  it('12. Refuses non-free-tier Groq models to protect against paid usage', async () => {
    const prevGroqKey = process.env.GROQ_API_KEY;
    const prevGroqModel = process.env.GROQ_MODEL;
    process.env.GROQ_API_KEY = 'test-key';
    process.env.GROQ_MODEL = 'llama-3.3-70b-versatile';

    const state0 = createInitialConversationState('electricity');
    await expect(runConversationTurnWithGroq(state0, 'hello')).rejects.toThrow(
      /not in the verified Groq free-tier allowlist/
    );

    if (prevGroqKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevGroqKey;
    if (prevGroqModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = prevGroqModel;
  });

  it('13. Separates bank_name and branch, preserves problem_description, and tracks proposed requested_action', () => {
    const state0 = createInitialConversationState(null);
    const state1 = applyConversationTurn(
      state0,
      'Maine apne Bank of India account se shop par do baar payment kiya. Dono baar decline dikha raha tha, lekin doosri baar shop wale bol rahe hain ki paise kat gaye.',
      agentTurnOutputSchema.parse({
        reply_hindi:
          'Samajh gaya, aapne shop par do baar payment kiya aur dono decline dikhe par shop wale dusri payment katne ki baat kar rahe hain. Kya aapne apne bank SMS ya statement mein check kiya ki paise sach mein kate hain?',
        detected_letter_type: 'bank',
        extracted_fields: {
          bank_name: 'Bank of India',
          branch: 'Bank of India', // duplicate should be stripped
          transaction_count: '2',
          displayed_status: 'Both transactions displayed as declined',
          problem_description:
            'Attempted payment twice at a shop via Bank of India account; both showed declined, but the merchant claims the second payment was debited.',
        },
        proposed_fields: {
          requested_action:
            'Clarification and investigation of the disputed second transaction and refund if debited',
        },
        corrected_fields: {},
        skipped_fields: [],
        next_question_field: 'actual_debit_status',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state1.letter_type).toBe('bank');
    expect(state1.collected_fields.bank_name).toBe('Bank of India');
    expect(state1.collected_fields.branch).toBeUndefined();
    expect(state1.collected_fields.problem_description).toContain('Bank of India');
    expect(state1.collected_fields.requested_action).toContain('investigation');
    expect(state1.unconfirmed_fields).toContain('requested_action');

    // Subsequent turn with empty/unknown should NOT overwrite existing problem_description
    const state2 = applyConversationTurn(
      state1,
      'Haan SMS mein 500 katne ka message aaya hai',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Aapki branch ka naam kya hai?',
        detected_letter_type: 'bank',
        extracted_fields: {
          problem_description: 'unknown',
          actual_debit_status: 'Debited Rs. 500 as per SMS',
          transaction_amount: '500',
        },
        corrected_fields: {},
        skipped_fields: [],
        next_question_field: 'branch',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state2.collected_fields.problem_description).toContain('Bank of India');
    expect(state2.collected_fields.actual_debit_status).toBe(
      'Debited Rs. 500 as per SMS'
    );
  });

  it('14. Tracks separate BankTransaction objects, syncs incident_date, and prevents stalling on acknowledgement', () => {
    const state0 = createInitialConversationState(null);
    const state1 = applyConversationTurn(
      state0,
      '21 December 2026 ko 1 PM petrol pump par 200 aur 3 PM Reliance Trends par 200 UPI se payment kiya, dono decline dikha rahe the.',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Samajh gaya.', // Deliberately missing a question to test anti-stall guard!
        detected_letter_type: 'bank',
        extracted_fields: {
          problem_description:
            'Two UPI payments of Rs. 200 each on 21 December 2026 at Petrol pump (1 PM) and Reliance Trends (3 PM) showed declined.',
        },
        extracted_transactions: [
          {
            transaction_number: 1,
            transaction_date: '21 December 2026',
            transaction_time: '1:00 PM',
            amount: '₹200',
            merchant_name: 'Petrol pump',
            payment_method: 'UPI',
            displayed_status: 'declined',
            actual_debit_status: null,
          },
          {
            transaction_number: 2,
            transaction_date: '21 December 2026',
            transaction_time: '3:00 PM',
            amount: '₹200',
            merchant_name: 'Reliance Trends',
            payment_method: 'UPI',
            displayed_status: 'declined',
            actual_debit_status: null,
          },
        ],
        corrected_fields: {},
        skipped_fields: ['utr_number', 'registered_mobile_number'],
        next_question_field: null,
        ready_for_confirmation: true, // Prematurely true — backend must block it!
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(state1.transactions).toHaveLength(2);
    expect(state1.transactions[0].merchant_name).toBe('Petrol pump');
    expect(state1.transactions[1].merchant_name).toBe('Reliance Trends');
    expect(state1.collected_fields.incident_date).toBe('21 December 2026');
    expect(state1.confirmation_status).toBe('pending');
    expect(state1.conversation_status).toBe('CLARIFYING_INFORMATION');
    expect(state1.current_question).toContain('?');
    expect(state1.current_question).toContain('deduct');
  });
});

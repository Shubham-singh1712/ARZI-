import { describe, expect, it } from 'vitest';
import {
  buildMailtoUrl,
  formatEmailForClipboard,
  getMissingRequiredFieldLabels,
  isValidEmailAddress,
} from '@/lib/email';
import {
  applyConversationTurn,
  buildEmailGenerationPrompt,
  createInitialConversationState,
} from '@/lib/conversation-engine';
import { agentTurnOutputSchema } from '@/lib/schemas';
import { POST as emailPost } from '@/app/api/email/route';

describe('Email Workflow, Encoding, Validation & Accuracy', () => {
  it('TEST 11: Encodes spaces, Hindi, newlines, &, +, %, #, and punctuation cleanly in mailto URL', () => {
    const subject = 'Complaint: Bill #123 & Refund +100% (नमस्ते)';
    const body = 'Dear Sir/Madam,\n\nLine 2 with & + % # symbols.\nHindi: मेरा बिल ₹2,500 है.\n\nRegards,\nRahul';

    const result = buildMailtoUrl({
      to: 'support@example.com',
      subject,
      body,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.url.startsWith('mailto:support%40example.com?subject=')).toBe(true);
      const query = result.url.split('?')[1];
      const params = new URLSearchParams(query);
      expect(params.get('subject')).toBe(subject);
      expect(params.get('body')).toBe(body);
    }
  });

  it('TEST 12: Rejects overly long mailto URLs and formats full email for Copy', () => {
    const longBody = 'This is a detailed complaint paragraph. '.repeat(60);
    const mailto = buildMailtoUrl({
      to: 'support@example.com',
      subject: 'Long Complaint',
      body: longBody,
    });

    expect(mailto.ok).toBe(false);
    if (!mailto.ok) {
      expect(mailto.code).toBe('TOO_LONG');
      expect(mailto.error).toContain('Copy Email');
    }

    const copied = formatEmailForClipboard({
      to: 'support@example.com',
      subject: 'Long Complaint',
      body: longBody,
    });
    expect(copied).toContain('To: support@example.com');
    expect(copied).toContain('Subject: Long Complaint');
    expect(copied).toContain(longBody.trim());
  });

  it('TEST 13: Detects missing required fields and [NOT PROVIDED] placeholders', () => {
    const missing = getMissingRequiredFieldLabels(
      'electricity',
      { sender_name: 'Amit', amount_billed: '4500' },
      'Consumer Number: [NOT PROVIDED]',
      'Electricity Bill Issue'
    );

    expect(missing).toContain('Consumer Number');
    expect(missing).toContain('Billing Month');
  });

  it('TEST 14: Validates recipient email addresses and gates /api/email behind confirmation', async () => {
    expect(isValidEmailAddress('')).toBe(false);
    expect(isValidEmailAddress('not-an-email')).toBe(false);
    expect(isValidEmailAddress('branch.manager@bankofindia.co.in')).toBe(true);

    const invalidResult = buildMailtoUrl({
      to: 'invalid-email',
      subject: 'Test',
      body: 'Body',
    });
    expect(invalidResult.ok).toBe(false);
    if (!invalidResult.ok) {
      expect(invalidResult.code).toBe('INVALID_EMAIL');
    }

    const unconfirmedState = createInitialConversationState('bank');
    const blockedRes = await emailPost(
      new Request('http://localhost/api/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: unconfirmedState }),
      })
    );
    expect(blockedRes.status).toBe(409);
  });

  it('TEST 15: Edited To, Subject, and Body are used in Copy and Open in Email', () => {
    const edited = {
      to: 'custom.desk@example.org',
      subject: 'Edited Subject Line',
      body: 'Edited email body content.',
    };

    const mailto = buildMailtoUrl(edited);
    expect(mailto.ok).toBe(true);
    if (mailto.ok) {
      expect(mailto.url).toContain('mailto:custom.desk%40example.org');
      expect(mailto.url).toContain('Edited%20Subject%20Line');
      expect(mailto.url).toContain('Edited%20email%20body%20content.');
    }

    const clipboardText = formatEmailForClipboard(edited);
    expect(clipboardText).toBe(
      'To: custom.desk@example.org\nSubject: Edited Subject Line\n\nEdited email body content.'
    );
  });

  it('TEST 4 & 5: Prompt enforces [NOT PROVIDED] for unknown date and preserves corrected amount', () => {
    const s0 = createInitialConversationState('bank');
    const s1 = applyConversationTurn(
      s0,
      'Amount 2000 tha, date yaad nahi',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Theek hai, date skip kar dete hain.',
        detected_letter_type: 'bank',
        extracted_fields: { transaction_amount: '2000' },
        corrected_fields: {},
        skipped_fields: ['transaction_date'],
        next_question_field: 'bank_name',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    const s2 = applyConversationTurn(
      s1,
      'Nahi, amount 2500 tha.',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Theek hai, 2500 update kar diya.',
        detected_letter_type: 'bank',
        extracted_fields: {},
        corrected_fields: { transaction_amount: '2500' },
        skipped_fields: [],
        next_question_field: 'bank_name',
        ready_for_confirmation: false,
        user_confirmed_summary: false,
        user_rejected_summary: false,
        confirmation_summary_hindi: null,
      })
    );

    expect(s2.collected_fields.transaction_amount).toBe('2500');
    const prompt = buildEmailGenerationPrompt(s2, '28 December 2026');
    expect(prompt).toContain('[NOT PROVIDED]');
    expect(prompt).toContain('"2500"');
    expect(prompt).not.toContain('"2000"');
  });
});

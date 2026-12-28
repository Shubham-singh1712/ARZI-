import { describe, expect, it, vi } from 'vitest';
import {
  isValidIfscFormat,
  lookupBankBranchDetails,
  resolveBankCode,
} from '@/lib/bank-lookup';
import {
  applyConversationTurn,
  buildEmailGenerationPrompt,
  createInitialConversationState,
} from '@/lib/conversation-engine';
import { getMissingRequiredFieldLabels } from '@/lib/email';
import { agentTurnOutputSchema } from '@/lib/schemas';
import { getUtrGuidanceStepsHindi, normalizeUpiAppName } from '@/lib/utr-guidance';

describe('Bank Complaint Intelligence, UTR Guidance & Branch Verification', () => {
  it('1 & 7. Stores UTR per transaction when user knows it across multiple transactions', () => {
    const s0 = createInitialConversationState('bank');
    const s1 = applyConversationTurn(
      s0,
      'Pehle transaction ka UTR 435612345678 hai aur doosre ka 435698765432 hai.',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Dono UTR numbers note kar liye hain.',
        detected_letter_type: 'bank',
        extracted_fields: {},
        extracted_transactions: [
          {
            transaction_number: 1,
            amount: '200',
            merchant_name: 'Petrol pump',
            actual_debit_status: 'not deducted',
            utr_reference_number: '435612345678',
          },
          {
            transaction_number: 2,
            amount: '200',
            merchant_name: 'Reliance Trends',
            actual_debit_status: 'deducted',
            utr_reference_number: '435698765432',
          },
        ],
        corrected_fields: {},
        skipped_fields: [],
      })
    );

    expect(s1.transactions).toHaveLength(2);
    expect(s1.transactions[0].utr_reference_number).toBe('435612345678');
    expect(s1.transactions[1].utr_reference_number).toBe('435698765432');
    expect(s1.collected_fields.utr_number).toContain('435612345678');
    expect(s1.collected_fields.utr_number).toContain('435698765432');
  });

  it('2. Activates UTR guidance mode and asks for UPI app when user does not know UTR', () => {
    const s0 = createInitialConversationState('bank');
    const s1 = applyConversationTurn(
      s0,
      'Mujhe UTR number nahi pata, kahan milega?',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Koi baat nahi.',
        detected_letter_type: 'bank',
        extracted_fields: {
          bank_name: 'Bank of India',
          branch: 'Boring Road',
          actual_debit_status: 'deducted',
        },
        utr_help_requested: true,
        detected_upi_app: null,
        corrected_fields: {},
        skipped_fields: [],
      })
    );

    expect(s1.utr_guidance?.active).toBe(true);
    expect(s1.utr_guidance?.guidance_given).toBe(false);
    expect(s1.current_question).toContain('Google Pay');
    expect(s1.current_question).toContain('PhonePe');
    expect(s1.current_question).toContain('Paytm');
  });

  it('3, 4 & 5. Provides step-by-step Hindi/Hinglish UTR guidance for Google Pay, PhonePe, and Paytm', () => {
    const gpay = getUtrGuidanceStepsHindi(normalizeUpiAppName('Google Pay')!, 1);
    expect(gpay).toContain('Google Pay');
    expect(gpay).toContain('Transaction history');
    expect(gpay).toContain('UPI transaction ID');
    expect(gpay).toContain('OTP ya UPI PIN mat share karein');

    const phonepe = getUtrGuidanceStepsHindi(normalizeUpiAppName('PhonePe')!, 2);
    expect(phonepe).toContain('PhonePe');
    expect(phonepe).toContain('Transaction 2');
    expect(phonepe).toContain('History tab');

    const paytm = getUtrGuidanceStepsHindi(normalizeUpiAppName('Paytm')!, 1);
    expect(paytm).toContain('Paytm');
    expect(paytm).toContain('Balance & History');
    expect(paytm).toContain('UPI Reference Number');
  });

  it('6. Allows skipping UTR when user cannot retrieve it and retains [NOT PROVIDED] in prompt', () => {
    const s0 = createInitialConversationState('bank');
    const s1 = applyConversationTurn(
      s0,
      'Nahi mil raha, skip kar do',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Koi baat nahi, hum UTR skip kar dete hain.',
        detected_letter_type: 'bank',
        extracted_fields: {
          bank_name: 'Bank of India',
          branch: 'Boring Road',
          actual_debit_status: 'deducted',
        },
        corrected_fields: {},
        skipped_fields: ['utr_number'],
      })
    );

    expect(s1.utr_guidance?.active).toBe(false);
    expect(s1.skipped_fields).toContain('utr_number');
    const prompt = buildEmailGenerationPrompt(s1, '28 December 2026');
    expect(prompt).toContain('[NOT PROVIDED]');
  });

  it('8 & 9. Resolves bank code, validates IFSC format, and verifies branch details via mocked public dataset', async () => {
    expect(resolveBankCode('Bank of India')?.code).toBe('BKID');
    expect(isValidIfscFormat('BKID0004401')).toBe(true);
    expect(isValidIfscFormat('INVALID')).toBe(false);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          BKID0004401: {
            BANK: 'Bank of India',
            IFSC: 'BKID0004401',
            BRANCH: 'BORING ROAD',
            CITY: 'PATNA',
            ADDRESS: 'BORING ROAD CROSSING, PATNA 800001',
          },
        }),
        { status: 200 }
      )
    );

    const result = await lookupBankBranchDetails({
      bankName: 'Bank of India',
      branchName: 'Boring Road',
      branchCity: 'Patna',
    });

    expect(result.status).toBe('verified');
    expect(result.ifsc_code).toBe('BKID0004401');
    expect(result.branch_address).toContain('PATNA');
    expect(result.ifsc_source_url).toBe('https://ifsc.razorpay.com/BKID0004401');
    fetchSpy.mockRestore();
  });

  it('10, 11, 12, 13 & 14. Handles general grievance email, unknown bank, and leaves To unapproved until user selects', async () => {
    // Unknown bank -> not_found, no fabricated emails
    const unknownRes = await lookupBankBranchDetails({
      bankName: 'Unknown Local Cooperative Bank',
      branchName: 'Main',
    });
    expect(unknownRes.status).toBe('not_found');
    expect(unknownRes.discovered_emails).toHaveLength(0);

    // Known bank when dataset unavailable -> partial with general_grievance email pending approval
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Network offline'));

    const partialRes = await lookupBankBranchDetails({
      bankName: 'HDFC Bank',
      branchName: 'MG Road',
    });
    expect(partialRes.status).toBe('partial');
    expect(partialRes.discovered_emails[0].scope).toBe('general_grievance');
    expect(partialRes.email_selection_status).toBe('pending_user_approval');
    expect(partialRes.selected_email).toBeUndefined();
    fetchSpy.mockRestore();
  });

  it('15. Respects user refusal to share registered mobile number', () => {
    const s0 = createInitialConversationState('bank');
    const s1 = applyConversationTurn(
      s0,
      'Main apna mobile number nahi dena chahti.',
      agentTurnOutputSchema.parse({
        reply_hindi: 'Bilkul theek hai, hum mobile number nahi shamil karenge.',
        detected_letter_type: 'bank',
        extracted_fields: {
          bank_name: 'Bank of India',
          branch: 'Boring Road',
          actual_debit_status: 'deducted',
        },
        mobile_consent: 'declined',
        corrected_fields: {},
        skipped_fields: [],
      })
    );

    expect(s1.mobile_consent_status).toBe('declined');
    expect(s1.skipped_fields).toContain('registered_mobile_number');
    expect(s1.collected_fields.registered_mobile_number).toBeUndefined();
  });

  it('16. Flags incomplete required fields before proceeding with email', () => {
    const missing = getMissingRequiredFieldLabels(
      'bank',
      { bank_name: 'Bank of India', branch: 'Boring Road' },
      'UTR: [NOT PROVIDED]',
      'Bank Complaint'
    );
    expect(missing).toContain('Full Name');
    expect(missing).toContain('Transaction Amount(s)');
  });
});

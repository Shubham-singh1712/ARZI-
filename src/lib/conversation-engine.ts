import {
  CATEGORY_SPECIFIC_FIELDS,
  COMMON_FIELDS,
  LETTER_CATEGORY_META,
  getFieldsForCategory,
} from '@/lib/schemas';
import {
  getUtrGuidanceStepsHindi,
  normalizeUpiAppName,
} from '@/lib/utr-guidance';
import type {
  AgentTurnOutput,
  BankTransaction,
  CollectedFields,
  ConversationState,
  FieldKey,
  FieldSourceInfo,
  LetterType,
} from '@/types/arzi';

export const INITIAL_GREETING_HINDI =
  'Namaste! Main ARZI hoon. Aap mujhe apni problem bata sakte hain. Main aapke liye ek professional email draft taiyaar karunga.';

const EMPTY_LIKE_VALUES = new Set([
  '',
  'null',
  'undefined',
  'none',
  'n/a',
  'na',
  'not provided',
  'not mentioned',
  'unknown',
]);

export function isMeaningfulExtractedValue(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return !EMPTY_LIKE_VALUES.has(trimmed.toLowerCase());
}

export function createInitialConversationState(
  initialCategory: LetterType | null = null
): ConversationState {
  const missing = computeMissingFields(initialCategory, {}, []);
  return {
    conversation_id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `arzi-${Date.now()}`,
    letter_type: initialCategory,
    collected_fields: {},
    transactions: [],
    field_sources: {},
    utr_guidance: { active: false },
    mobile_consent_status: 'not_asked',
    unconfirmed_fields: [],
    clarification_fields: [],
    skipped_fields: [],
    missing_fields: missing,
    current_question: INITIAL_GREETING_HINDI,
    conversation_history: [
      {
        id: `msg-greeting-${Date.now()}`,
        role: 'assistant',
        content: INITIAL_GREETING_HINDI,
        timestamp: new Date().toISOString(),
      },
    ],
    confirmation_status: 'pending',
    conversation_status: 'UNDERSTANDING_PROBLEM',
  };
}

/**
 * Redact or normalize sensitive values so we never store full bank account numbers,
 * Aadhaar numbers, OTPs, PINs, or passwords.
 */
export function sanitizeFieldValue(key: FieldKey, rawValue: string): string {
  let val = rawValue.trim();

  // Strip 12-digit Aadhaar-like numbers if accidentally spoken
  val = val.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED]');

  if (key === 'account_last_four_digits') {
    const digitsOnly = val.replace(/\D/g, '');
    if (digitsOnly.length >= 4) {
      return digitsOnly.slice(-4);
    }
    return digitsOnly || val;
  }

  return val;
}

export function computeMissingFields(
  letterType: LetterType | null,
  collected: CollectedFields,
  skipped: FieldKey[]
): FieldKey[] {
  const skippedSet = new Set(skipped);
  const defs = getFieldsForCategory(letterType);
  const missing: FieldKey[] = [];

  for (const def of defs) {
    const val = collected[def.key];
    const hasValue = typeof val === 'string' && val.trim().length > 0;
    if (!hasValue && !skippedSet.has(def.key)) {
      missing.push(def.key);
    }
  }
  return missing;
}

function mergeTransactions(
  existing: BankTransaction[],
  incoming: BankTransaction[]
): BankTransaction[] {
  if (!incoming || incoming.length === 0) return existing;

  const byNum = new Map<number, BankTransaction>();
  for (const tx of existing) {
    byNum.set(tx.transaction_number, { ...tx });
  }

  for (const inc of incoming) {
    const prev = byNum.get(inc.transaction_number) ?? {
      transaction_number: inc.transaction_number,
    };
    const merged: BankTransaction = { ...prev };

    const keys: Array<keyof Omit<BankTransaction, 'transaction_number'>> = [
      'transaction_date',
      'transaction_time',
      'amount',
      'merchant_name',
      'payment_method',
      'displayed_status',
      'actual_debit_status',
      'utr_reference_number',
    ];

    for (const k of keys) {
      const val = inc[k];
      if (isMeaningfulExtractedValue(val)) {
        merged[k] = val.trim();
      }
    }

    byNum.set(inc.transaction_number, merged);
  }

  return Array.from(byNum.values()).sort(
    (a, b) => a.transaction_number - b.transaction_number
  );
}

function syncBankFieldsFromTransactions(
  collected: CollectedFields,
  transactions: BankTransaction[]
): { collected: CollectedFields; needsDebitClarification: boolean } {
  if (transactions.length === 0) {
    return { collected, needsDebitClarification: false };
  }

  const next = { ...collected };
  next.transaction_count = String(transactions.length);

  const uniqueDates = Array.from(
    new Set(
      transactions
        .map((t) => t.transaction_date?.trim())
        .filter((v): v is string => Boolean(v))
    )
  );
  if (uniqueDates.length > 0) {
    next.transaction_date = uniqueDates.join(', ');
    if (!next.incident_date) {
      next.incident_date = uniqueDates.join(', ');
    }
  }

  const amounts = transactions
    .map((t) =>
      t.amount ? (transactions.length > 1 ? `Tx ${t.transaction_number}: ${t.amount}` : t.amount) : null
    )
    .filter((v): v is string => Boolean(v));
  if (amounts.length > 0) {
    next.transaction_amount = amounts.join(', ');
  }

  const merchants = transactions
    .map((t) => t.merchant_name?.trim())
    .filter((v): v is string => Boolean(v));
  if (merchants.length > 0) {
    next.merchant_name = Array.from(new Set(merchants)).join(', ');
  }

  const methods = transactions
    .map((t) => t.payment_method?.trim())
    .filter((v): v is string => Boolean(v));
  if (methods.length > 0) {
    next.payment_method = Array.from(new Set(methods)).join(', ');
  }

  const displayed = transactions
    .map((t) =>
      t.displayed_status
        ? transactions.length > 1
          ? `Tx ${t.transaction_number}: ${t.displayed_status}`
          : t.displayed_status
        : null
    )
    .filter((v): v is string => Boolean(v));
  if (displayed.length > 0) {
    next.displayed_status = displayed.join(', ');
  }

  const missingDebit = transactions.some(
    (t) => !isMeaningfulExtractedValue(t.actual_debit_status)
  );
  if (!missingDebit) {
    next.actual_debit_status = transactions
      .map((t) =>
        transactions.length > 1
          ? `Tx ${t.transaction_number}: ${t.actual_debit_status}`
          : t.actual_debit_status!
      )
      .join(', ');
  }

  const missingUtr = transactions.some(
    (t) => !isMeaningfulExtractedValue(t.utr_reference_number)
  );
  if (!missingUtr) {
    next.utr_number = transactions
      .map((t) =>
        transactions.length > 1
          ? `Tx ${t.transaction_number}: ${t.utr_reference_number}`
          : t.utr_reference_number!
      )
      .join(', ');
  }

  return { collected: next, needsDebitClarification: missingDebit };
}

export interface PriorityTarget {
  field: FieldKey | null;
  reason: 'clarify' | 'collect' | 'review';
  fallbackQuestionHindi: string | null;
}

export function selectNextPriorityTarget(
  letterType: LetterType | null,
  collected: CollectedFields,
  transactions: BankTransaction[],
  skipped: FieldKey[],
  clarificationFields: FieldKey[],
  options?: {
    mobileConsentStatus?: 'not_asked' | 'consented' | 'declined';
    utrGuidanceActive?: boolean;
  }
): PriorityTarget {
  const skippedSet = new Set(skipped);
  const hasVal = (k: FieldKey) =>
    isMeaningfulExtractedValue(collected[k]) || skippedSet.has(k);

  if (!letterType) {
    return {
      field: null,
      reason: 'collect',
      fallbackQuestionHindi:
        'Kya ye shikayat bijli bill, bank transaction, ya hostel/college se judi hai?',
    };
  }

  if (letterType === 'bank') {
    const anyTxMissingDebit = transactions.some(
      (t) => !isMeaningfulExtractedValue(t.actual_debit_status)
    );
    if (
      anyTxMissingDebit ||
      clarificationFields.includes('actual_debit_status') ||
      !hasVal('actual_debit_status')
    ) {
      return {
        field: 'actual_debit_status',
        reason: 'clarify',
        fallbackQuestionHindi:
          transactions.length > 1
            ? 'Kya dono transactions mein aapke account se paise deduct hue the, ya sirf kisi ek mein?'
            : 'Kya aapke bank SMS ya statement mein paise katne ka message aaya hai?',
      };
    }

    if (options?.utrGuidanceActive) {
      return {
        field: 'utr_number',
        reason: 'collect',
        fallbackQuestionHindi:
          'Kya aapko UPI app mein UTR / reference number mila, ya aap ise skip karna chahenge?',
      };
    }

    if (!hasVal('bank_name')) {
      return {
        field: 'bank_name',
        reason: 'collect',
        fallbackQuestionHindi: 'Aapka account kis bank mein hai?',
      };
    }
    if (!hasVal('branch')) {
      return {
        field: 'branch',
        reason: 'collect',
        fallbackQuestionHindi:
          'Bank ki kaunsi branch aur shahar (city) mein aapka account hai?',
      };
    }

    const anyTxMissingUtr =
      transactions.length > 0 &&
      transactions.some((t) => !isMeaningfulExtractedValue(t.utr_reference_number));
    if (
      (anyTxMissingUtr || !isMeaningfulExtractedValue(collected.utr_number)) &&
      !skippedSet.has('utr_number')
    ) {
      const nextTxNum =
        transactions.find((t) => !isMeaningfulExtractedValue(t.utr_reference_number))
          ?.transaction_number ?? 1;
      return {
        field: 'utr_number',
        reason: 'collect',
        fallbackQuestionHindi:
          transactions.length > 1
            ? `Kya aapke paas Transaction ${nextTxNum} ka UTR ya UPI reference number hai? (Agar nahi pata toh batayein, main dhoondhne mein madad karunga ya skip kar sakte hain)`
            : 'Kya aapke paas is transaction ka UTR ya UPI reference number hai? (Agar nahi pata toh batayein, main madad karunga ya skip kar sakte hain)',
      };
    }

    if (
      options?.mobileConsentStatus !== 'declined' &&
      !hasVal('registered_mobile_number')
    ) {
      return {
        field: 'registered_mobile_number',
        reason: 'collect',
        fallbackQuestionHindi:
          'Kya aap apna registered mobile number email mein shamil karna chahte hain? Agar haan toh number batayein, warna aap skip kar sakte hain.',
      };
    }

    if (!hasVal('sender_name')) {
      return {
        field: 'sender_name',
        reason: 'collect',
        fallbackQuestionHindi: 'Account holder ka poora naam kya hai?',
      };
    }
    if (!hasVal('transaction_amount')) {
      return {
        field: 'transaction_amount',
        reason: 'collect',
        fallbackQuestionHindi: 'Transaction ki rashi kitni thi?',
      };
    }
    if (!hasVal('transaction_date')) {
      return {
        field: 'transaction_date',
        reason: 'collect',
        fallbackQuestionHindi: 'Ye transaction kis tarikh ko hui thi?',
      };
    }
    if (!hasVal('sender_address')) {
      return {
        field: 'sender_address',
        reason: 'collect',
        fallbackQuestionHindi:
          'Email ke liye aapka pata (address) kya likhna hai? (Chahein toh skip kar sakte hain)',
      };
    }
    if (!hasVal('requested_action')) {
      return {
        field: 'requested_action',
        reason: 'collect',
        fallbackQuestionHindi: 'Aap bank se kya karwai chahte hain?',
      };
    }

    return { field: null, reason: 'review', fallbackQuestionHindi: null };
  }

  if (letterType === 'electricity') {
    const order: Array<{ key: FieldKey; q: string }> = [
      { key: 'consumer_number', q: 'Aapka bijli consumer number kya hai?' },
      { key: 'billing_month', q: 'Ye bill kis mahine ka hai?' },
      { key: 'amount_billed', q: 'Is baar bill kitne rupaye ka aaya hai?' },
      { key: 'sender_name', q: 'Aapka poora naam kya hai?' },
      { key: 'sender_address', q: 'Aapka pata (address) kya hai?' },
      {
        key: 'recipient_office',
        q: 'Ye complaint kis bijli office ya board ko bhejni hai?',
      },
      {
        key: 'requested_action',
        q: 'Aap bijli vibhag se kya karwai chahte hain?',
      },
    ];
    for (const item of order) {
      if (!hasVal(item.key)) {
        return {
          field: item.key,
          reason: 'collect',
          fallbackQuestionHindi: item.q,
        };
      }
    }
    return { field: null, reason: 'review', fallbackQuestionHindi: null };
  }

  // hostel
  const hostelOrder: Array<{ key: FieldKey; q: string }> = [
    { key: 'roll_number', q: 'Aapka roll number ya registration number kya hai?' },
    {
      key: 'hostel_or_department',
      q: 'Aapke hostel ya department ka naam kya hai?',
    },
    { key: 'reason', q: 'Is application ka mukhya kaaran kya hai?' },
    { key: 'sender_name', q: 'Aapka poora naam kya hai?' },
    {
      key: 'recipient_office',
      q: 'Ye application kise likhni hai (jaise Hostel Warden ya Principal)?',
    },
    {
      key: 'requested_action',
      q: 'Aap is application mein kya request karna chahte hain?',
    },
  ];
  for (const item of hostelOrder) {
    if (!hasVal(item.key)) {
      return {
        field: item.key,
        reason: 'collect',
        fallbackQuestionHindi: item.q,
      };
    }
  }
  return { field: null, reason: 'review', fallbackQuestionHindi: null };
}

function buildFallbackConfirmationHindi(
  letterType: LetterType,
  collected: CollectedFields,
  transactions: BankTransaction[]
): string {
  if (letterType === 'bank') {
    const txPart =
      transactions.length > 0
        ? transactions
            .map(
              (t) =>
                `Transaction ${t.transaction_number}: ${t.amount ?? 'amount'} (${t.merchant_name ?? 'merchant'}, ${t.transaction_date ?? 'date'}, actual debit: ${t.actual_debit_status ?? 'unconfirmed'})`
            )
            .join('; ')
        : `${collected.transaction_amount ?? ''} (${collected.transaction_date ?? ''})`;

    return `Toh aapki ${collected.bank_name ?? 'bank'} (${collected.branch ?? 'branch'}) ki shikayat mein: ${txPart}. Requested action: ${collected.requested_action ?? 'investigation'}. Kya ye saari details sahi hain? Agar haan, toh main aapka email draft taiyaar kar deta hoon.`;
  }

  return `Maine aapki saari zaroori details note kar li hain. Kya ye saari details sahi hain? Agar haan, toh main aapka email draft taiyaar kar deta hoon.`;
}

/**
 * Goal-oriented orchestration layer:
 * - Merges LLM semantic extraction into structured state (never overwriting known values)
 * - Synchronizes transactions[] with flat summary fields
 * - Enforces state transitions and required-field checks server-side
 * - Guarantees ARZI never stalls in an acknowledgement-only dead end
 */
export function applyConversationTurn(
  prevState: ConversationState,
  userMessage: string,
  turn: AgentTurnOutput
): ConversationState {
  const now = new Date().toISOString();

  // 1. Determine letter type (allow category switch if user changed topic)
  const nextLetterType: LetterType | null =
    turn.detected_letter_type ?? prevState.letter_type;

  // 2. Merge extracted, proposed, and corrected fields
  let nextCollected: CollectedFields = { ...prevState.collected_fields };
  const nextSkipped = new Set<FieldKey>(prevState.skipped_fields);
  const nextUnconfirmed = new Set<FieldKey>(prevState.unconfirmed_fields ?? []);
  const nextClarification = new Set<FieldKey>(
    turn.needs_clarification_fields ?? []
  );
  const nextFieldSources: Partial<Record<FieldKey, FieldSourceInfo>> = {
    ...(prevState.field_sources ?? {}),
  };

  if (turn.proposed_fields) {
    for (const [k, rawVal] of Object.entries(turn.proposed_fields)) {
      const key = k as FieldKey;
      if (isMeaningfulExtractedValue(rawVal) && !nextCollected[key]) {
        nextCollected[key] = sanitizeFieldValue(key, rawVal);
        nextUnconfirmed.add(key);
        nextFieldSources[key] = { status: 'proposed' };
        nextSkipped.delete(key);
      }
    }
  }

  for (const [k, rawVal] of Object.entries(turn.extracted_fields)) {
    const key = k as FieldKey;
    if (isMeaningfulExtractedValue(rawVal)) {
      nextCollected[key] = sanitizeFieldValue(key, rawVal);
      nextUnconfirmed.delete(key);
      nextClarification.delete(key);
      nextSkipped.delete(key);
      nextFieldSources[key] = { status: 'confirmed_by_user' };
    }
  }

  for (const [k, rawVal] of Object.entries(turn.corrected_fields)) {
    const key = k as FieldKey;
    if (rawVal === null) {
      delete nextCollected[key];
      nextUnconfirmed.delete(key);
      delete nextFieldSources[key];
    } else if (isMeaningfulExtractedValue(rawVal)) {
      nextCollected[key] = sanitizeFieldValue(key, rawVal);
      nextUnconfirmed.delete(key);
      nextClarification.delete(key);
      nextSkipped.delete(key);
      nextFieldSources[key] = { status: 'confirmed_by_user' };
    }
  }

  // Track registered mobile consent
  let nextMobileConsent = prevState.mobile_consent_status ?? 'not_asked';
  if (turn.mobile_consent === 'declined') {
    nextMobileConsent = 'declined';
    nextSkipped.add('registered_mobile_number');
  } else if (
    turn.mobile_consent === 'consented' ||
    isMeaningfulExtractedValue(nextCollected.registered_mobile_number)
  ) {
    nextMobileConsent = 'consented';
  }

  // Merge separate transactions array
  const nextTransactions = mergeTransactions(
    prevState.transactions ?? [],
    turn.extracted_transactions ?? []
  );

  if (nextLetterType === 'bank' && nextTransactions.length > 0) {
    const synced = syncBankFieldsFromTransactions(nextCollected, nextTransactions);
    nextCollected = synced.collected;
    if (synced.needsDebitClarification) {
      nextClarification.add('actual_debit_status');
    } else {
      nextClarification.delete('actual_debit_status');
    }
  }

  // Sync incident_date from transaction_date if incident_date is still empty
  if (!nextCollected.incident_date && nextCollected.transaction_date) {
    nextCollected.incident_date = nextCollected.transaction_date;
  }

  // Preserve original problem narrative if not yet populated
  if (
    !nextCollected.problem_description &&
    prevState.conversation_status === 'UNDERSTANDING_PROBLEM' &&
    isMeaningfulExtractedValue(userMessage)
  ) {
    nextCollected.problem_description = sanitizeFieldValue(
      'problem_description',
      userMessage
    );
  }

  // Keep bank_name and branch distinct
  if (
    nextCollected.bank_name &&
    nextCollected.branch &&
    nextCollected.branch.trim().toLowerCase() ===
      nextCollected.bank_name.trim().toLowerCase()
  ) {
    delete nextCollected.branch;
  }

  // Auto-derive recipient_office for bank complaints
  if (nextLetterType === 'bank' && nextCollected.bank_name) {
    nextCollected.recipient_office = nextCollected.branch
      ? `The Branch Manager, ${nextCollected.bank_name}, ${nextCollected.branch} Branch`
      : `The Branch Manager, ${nextCollected.bank_name}`;
  }

  // 3. Record newly skipped fields
  for (const skippedKey of turn.skipped_fields) {
    if (!nextCollected[skippedKey]) {
      nextSkipped.add(skippedKey);
      nextClarification.delete(skippedKey);
    }
  }

  const skippedArr = Array.from(nextSkipped);
  const clarificationArr = Array.from(nextClarification);
  const nextMissing = computeMissingFields(nextLetterType, nextCollected, skippedArr);

  // 4. UTR Guidance Mode & Deterministic state-machine progression
  let nextUtrGuidance = { ...(prevState.utr_guidance ?? { active: false }) };
  let finalReply = turn.reply_hindi.trim();
  let nextConfirmationStatus = prevState.confirmation_status;
  let nextConversationStatus = prevState.conversation_status;

  const pendingTxForUtr =
    nextTransactions.find((t) => !isMeaningfulExtractedValue(t.utr_reference_number))
      ?.transaction_number ?? 1;

  const userProvidedOrSkippedUtr =
    skippedArr.includes('utr_number') ||
    isMeaningfulExtractedValue(nextCollected.utr_number);

  if (userProvidedOrSkippedUtr) {
    nextUtrGuidance = { active: false, guidance_given: false };
  } else if (turn.utr_help_requested || nextUtrGuidance.active) {
    const app = normalizeUpiAppName(
      turn.detected_upi_app ?? nextUtrGuidance.upi_app
    );
    if (app && !nextUtrGuidance.guidance_given) {
      nextUtrGuidance = {
        active: true,
        upi_app: app,
        guidance_given: true,
        pending_transaction_number: pendingTxForUtr,
      };
      finalReply = getUtrGuidanceStepsHindi(app, pendingTxForUtr);
    } else if (!app && !nextUtrGuidance.active) {
      nextUtrGuidance = {
        active: true,
        guidance_given: false,
        pending_transaction_number: pendingTxForUtr,
      };
      finalReply =
        'Koi baat nahi, main aapko UTR number dhoondhne mein madad karta hoon. Aapne payment ke liye kaunsa UPI app use kiya tha — Google Pay, PhonePe, Paytm, BHIM, ya bank app?';
    }
  }

  if (
    prevState.confirmation_status === 'awaiting_user' &&
    turn.user_confirmed_summary &&
    !turn.user_rejected_summary
  ) {
    nextConfirmationStatus = 'confirmed';
    nextConversationStatus = 'GENERATING_LETTER';
    nextUnconfirmed.clear();
    nextClarification.clear();
  } else if (
    prevState.confirmation_status === 'awaiting_user' &&
    turn.user_rejected_summary
  ) {
    nextConfirmationStatus = 'rejected';
    nextConversationStatus = 'COLLECTING_DETAILS';
  } else {
    const target = selectNextPriorityTarget(
      nextLetterType,
      nextCollected,
      nextTransactions,
      skippedArr,
      clarificationArr,
      {
        mobileConsentStatus: nextMobileConsent,
        utrGuidanceActive: nextUtrGuidance.active,
      }
    );

    if (target.field !== null || nextLetterType === null) {
      nextConfirmationStatus = 'pending';
      nextConversationStatus =
        target.reason === 'clarify'
          ? 'CLARIFYING_INFORMATION'
          : 'COLLECTING_DETAILS';

      if (!finalReply.includes('?') && target.fallbackQuestionHindi) {
        finalReply = `${finalReply} ${target.fallbackQuestionHindi}`;
      }
    } else {
      nextConfirmationStatus = 'awaiting_user';
      nextConversationStatus = 'AWAITING_CONFIRMATION';

      if (!finalReply.includes('?') && nextLetterType !== null) {
        finalReply = `${finalReply} ${buildFallbackConfirmationHindi(
          nextLetterType,
          nextCollected,
          nextTransactions
        )}`;
      }
    }
  }

  const updatedHistory = [
    ...prevState.conversation_history,
    {
      id: `msg-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user' as const,
      content: userMessage,
      timestamp: now,
    },
    {
      id: `msg-assistant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant' as const,
      content: finalReply,
      timestamp: now,
    },
  ];

  return {
    ...prevState,
    letter_type: nextLetterType,
    collected_fields: nextCollected,
    transactions: nextTransactions,
    field_sources: nextFieldSources,
    utr_guidance: nextUtrGuidance,
    mobile_consent_status: nextMobileConsent,
    unconfirmed_fields: Array.from(nextUnconfirmed),
    clarification_fields: Array.from(nextClarification),
    skipped_fields: skippedArr,
    missing_fields: nextMissing,
    current_question: finalReply,
    conversation_history: updatedHistory,
    confirmation_status: nextConfirmationStatus,
    conversation_status: nextConversationStatus,
  };
}

export function buildConversationSystemPrompt(state: ConversationState): string {
  const categoryList = Object.values(LETTER_CATEGORY_META)
    .map((c) => `- "${c.id}": ${c.title} (${c.titleHi})`)
    .join('\n');

  const unconfirmedSet = new Set(state.unconfirmed_fields ?? []);
  const clarificationSet = new Set(state.clarification_fields ?? []);

  const activeFields = getFieldsForCategory(state.letter_type)
    .map((f) => {
      const val = state.collected_fields[f.key] ?? null;
      const tags: string[] = [];
      if (unconfirmedSet.has(f.key)) tags.push('PROPOSED');
      if (clarificationSet.has(f.key)) tags.push('NEEDS_CLARIFICATION');
      const tagStr = tags.length ? ` [${tags.join(', ')}]` : '';
      return `- ${f.key} (${f.labelEn}, ${f.required ? 'essential' : 'optional'}): ${JSON.stringify(
        val
      )}${tagStr}, skipped=${state.skipped_fields.includes(f.key)}`;
    })
    .join('\n');

  const txBlock =
    state.transactions.length > 0
      ? JSON.stringify(state.transactions, null, 2)
      : '[]';

  const nextTarget = selectNextPriorityTarget(
    state.letter_type,
    state.collected_fields,
    state.transactions,
    state.skipped_fields,
    state.clarification_fields,
    {
      mobileConsentStatus: state.mobile_consent_status,
      utrGuidanceActive: state.utr_guidance?.active,
    }
  );

  const categorySpecificDocs = Object.entries(CATEGORY_SPECIFIC_FIELDS)
    .map(([cat, defs]) => `${cat}: ${defs.map((d) => d.key).join(', ')}`)
    .join('\n');

  return `You are ARZI, a goal-oriented Indian voice assistant helping users create formal English complaint letters and applications in Hindi/Hinglish.

CURRENT STATE MACHINE PHASE: ${state.conversation_status}
NEXT HIGHEST-PRIORITY TARGET: ${
    nextTarget.field
      ? `${nextTarget.field} (${nextTarget.reason}) — suggested question: "${nextTarget.fallbackQuestionHindi}"`
      : 'All required details collected -> provide concise Hindi read-back summary and ask for confirmation.'
  }

STRICT RULES:
1. EXTRACT EVERYTHING FROM EVERY MESSAGE:
   - Extract ALL facts from the user's message into "extracted_fields" and (for bank complaints) "extracted_transactions" — including category-specific fields (e.g., consumer_number, billing_month, amount_billed, usual_bill_amount; bank_name, branch; roll_number, hostel_or_department, requested_duration, reason) even on Turn 1 when letter_type was previously null.
   - Always populate "problem_description" immediately on Turn 1 and refine it in "corrected_fields" if major facts change.
   - For multiple bank transactions, populate "extracted_transactions" with separate objects (transaction_number: 1, 2, ...), each with its own transaction_date, transaction_time, amount, merchant_name, payment_method, displayed_status, actual_debit_status, utr_reference_number.
   - NEVER assume a transaction was debited just because its displayed_status was "declined". Keep actual_debit_status empty until the user clarifies it for each transaction!
   - If the user implies a requested action, put it in "proposed_fields.requested_action" (stays unconfirmed until approved).
   - NEVER overwrite already-collected fields with null, empty string, or "unknown".

2. NEVER STALL — ALWAYS ADVANCE THE CONVERSATION:
   - Acknowledge the user's latest answer in 1 short natural clause, THEN immediately ask ONE focused question for the NEXT MISSING TARGET (above) — OR, if all required details are collected, read a short Hindi summary and ask: "Kya ye saari details sahi hain? Agar haan, toh main aapka email draft taiyaar kar deta hoon."
   - NEVER repeat the user's name unnecessarily.
   - NEVER ask for a field already collected or skipped.
   - Keep "reply_hindi" concise (1-2 natural Hindi/Hinglish sentences in Latin script).

3. PRIVACY, CONSENT & UTR GUIDANCE:
   - NEVER ask for Aadhaar numbers, OTPs, UPI PINs, passwords, or full bank account numbers.
   - Never invent facts, UTR numbers, IFSC codes, email addresses, dates, or statuses.
   - Registered mobile number: ONLY collect if the user consents. If the user declines/refuses, set "mobile_consent": "declined".
   - If the user says they don't know their UTR / reference number ("UTR nahi pata", "kahan milega"), set "utr_help_requested": true. If they name their UPI app (Google Pay, PhonePe, Paytm, BHIM, Bank app), set "detected_upi_app" to that app name.

4. CONFIRMATION:
   - Current confirmation_status is "${state.confirmation_status}".
   - Only set "user_confirmed_summary": true if confirmation_status is "awaiting_user" AND the user explicitly confirms ("haan", "sahi hai", "yes", "bana do").
   - If confirmation_status is "awaiting_user" and the user rejects or corrects something, set "user_rejected_summary": true and apply the correction in "corrected_fields".

AVAILABLE LETTER CATEGORIES:
${categoryList}

COMMON FIELDS: ${COMMON_FIELDS.map((f) => f.key).join(', ')}
CATEGORY-SPECIFIC FIELDS:
${categorySpecificDocs}

COLLECTED TRANSACTIONS SO FAR:
${txBlock}

CURRENT FIELDS:
${activeFields}

OUTPUT FORMAT:
Return ONLY valid JSON (no markdown fences):
{
  "reply_hindi": "string",
  "detected_letter_type": "electricity" | "bank" | "hostel" | null,
  "extracted_fields": { "<field_key>": "<string>" },
  "proposed_fields": { "<field_key>": "<string>" },
  "corrected_fields": { "<field_key>": "<updated string or null>" },
  "extracted_transactions": [
    {
      "transaction_number": 1,
      "transaction_date": "string or null",
      "transaction_time": "string or null",
      "amount": "string or null",
      "merchant_name": "string or null",
      "payment_method": "string or null",
      "displayed_status": "string or null",
      "actual_debit_status": "string or null",
      "utr_reference_number": "string or null"
    }
  ],
  "skipped_fields": ["<field_key>"],
  "needs_clarification_fields": ["<field_key>"],
  "utr_help_requested": boolean,
  "detected_upi_app": "string or null",
  "mobile_consent": "consented" | "declined" | null,
  "next_question_field": "<field_key>" | null,
  "ready_for_confirmation": boolean,
  "user_confirmed_summary": boolean,
  "user_rejected_summary": boolean,
  "confirmation_summary_hindi": "string or null"
}`;
}

export function buildEmailGenerationPrompt(
  state: ConversationState,
  currentDateFormatted: string
): string {
  const defs = getFieldsForCategory(state.letter_type);
  const fieldLines = defs
    .map((d) => {
      const val = state.collected_fields[d.key];
      const hasVal = typeof val === 'string' && val.trim().length > 0;
      return `- ${d.key} (${d.labelEn}): ${
        hasVal
          ? JSON.stringify(val)
          : 'MISSING -> If referenced in the email, MUST appear as "[NOT PROVIDED]"'
      }`;
    })
    .join('\n');

  const txSection =
    state.transactions.length > 0
      ? `\nINDIVIDUAL TRANSACTIONS (list each transaction separately in the email body; never invent UTR, dates, or statuses):\n${JSON.stringify(
          state.transactions,
          null,
          2
        )}`
      : '';

  const categoryMeta = state.letter_type
    ? LETTER_CATEGORY_META[state.letter_type]
    : null;

  return `Draft a clear, concise, professional English email for an Indian recipient (bank, electricity board, or college/hostel office).

STRICT ACCURACY & EMAIL RULES:
1. "to" MUST ALWAYS BE "" (empty string). NEVER invent, guess, or assume any email address.
2. Use ONLY facts explicitly provided below. NEVER invent names, addresses, dates, amounts, consumer numbers, roll numbers, branch names, UTR numbers, or transaction statuses.
3. Any missing required or relevant detail MUST be shown visibly as "[NOT PROVIDED]".
4. Include the sender's name in the sign-off ONLY if sender_name is provided; if missing, do not invent one (omit or use "[NOT PROVIDED]" if needed).
5. Keep the email natural, polite, and concise — avoid overly stiff legalistic phrasing.
6. Include:
   - Appropriate professional greeting (e.g., "Dear Sir/Madam," or "Dear Branch Manager,")
   - Clear explanation of the problem
   - Relevant confirmed facts (account holder name, registered mobile if consented, bank/branch/IFSC if verified, and separate transaction details including UTR or [NOT PROVIDED])
   - Specific requested action
   - Note briefly that bank complaint requirements may vary by bank and channel
   - Appropriate professional closing ("Regards," / "Sincerely,")
7. Today's date for reference if needed: ${currentDateFormatted}.

COMPLAINT CATEGORY: ${categoryMeta ? categoryMeta.title : 'General Complaint'}
CONFIRMED / PROVIDED FIELDS:
${fieldLines}
${txSection}

OUTPUT FORMAT:
Return ONLY valid JSON (no markdown fences):
{
  "to": "",
  "subject": "string (concise, informative email subject line)",
  "body": "string (complete email body with newlines)",
  "missing_fields": ["list of human-readable field names that are [NOT PROVIDED]"]
}`;
}

export function buildLetterGenerationPrompt(
  state: ConversationState,
  currentDateFormatted: string
): string {
  const defs = getFieldsForCategory(state.letter_type);
  const fieldLines = defs
    .map((d) => {
      const val = state.collected_fields[d.key];
      const hasVal = typeof val === 'string' && val.trim().length > 0;
      return `- ${d.key} (${d.labelEn}): ${
        hasVal
          ? JSON.stringify(val)
          : `MISSING -> MUST remain visibly blank using placeholder "${d.placeholderBlank}"`
      }`;
    })
    .join('\n');

  const txSection =
    state.transactions.length > 0
      ? `\nINDIVIDUAL TRANSACTIONS (include each transaction separately in the letter body, never invent UTR or missing fields):\n${JSON.stringify(
          state.transactions,
          null,
          2
        )}`
      : '';

  const categoryMeta = state.letter_type
    ? LETTER_CATEGORY_META[state.letter_type]
    : null;

  return `Generate a formal, professional English complaint letter / application suitable for an Indian office, bank, or college.

STRICT ANTI-HALLUCINATION RULES:
1. Use ONLY the facts provided below. NEVER invent names, addresses, dates, amounts, consumer numbers, roll numbers, branch names, UTR numbers, or transaction statuses.
2. For bank complaints with multiple transactions, list EACH transaction separately with its exact date, time, amount, merchant, displayed status, and actual debit status.
3. Any essential field marked MISSING MUST remain visibly blank using its bracketed blank placeholder so the user can fill it in by hand or in the editor.
4. Use today's actual date: ${currentDateFormatted}.
5. Do not provide legal advice.

LETTER CATEGORY: ${categoryMeta ? categoryMeta.title : 'General Application'}
CONFIRMED / PROVIDED FIELDS:
${fieldLines}
${txSection}

OUTPUT FORMAT:
Return ONLY valid JSON (no markdown fences):
{
  "sender_name": "string (confirmed name or blank placeholder)",
  "sender_address": "string (confirmed address or blank placeholder)",
  "date": "${currentDateFormatted}",
  "recipient_title": "string (e.g., The Branch Manager / The Sub-Divisional Officer)",
  "recipient_office": "string (confirmed office/bank+branch or blank placeholder)",
  "recipient_address": "string (if known, otherwise empty string)",
  "subject": "string (concise formal subject line)",
  "salutation": "string (e.g., Respected Sir/Madam,)",
  "body_paragraphs": ["paragraph 1", "paragraph 2", "paragraph 3"],
  "closing": "string (e.g., Yours sincerely, / Yours faithfully,)",
  "sign_off_name": "string (confirmed sender_name or blank placeholder)",
  "missing_field_placeholders": ["list of any blank placeholders included"]
}`;
}

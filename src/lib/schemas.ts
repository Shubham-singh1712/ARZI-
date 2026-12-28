import { z } from 'zod';
import type { FieldKey, LetterType } from '@/types/arzi';

export interface FieldDefinition {
  key: FieldKey;
  labelEn: string;
  labelHi: string;
  required: boolean;
  placeholderBlank: string;
  sensitive?: boolean;
}

export const LETTER_CATEGORY_META: Record<
  LetterType,
  {
    id: LetterType;
    title: string;
    titleHi: string;
    subtitle: string;
    defaultRecipient: string;
  }
> = {
  electricity: {
    id: 'electricity',
    title: 'Electricity Bill Complaint',
    titleHi: 'बिजली बिल शिकायत',
    subtitle: 'Wrong bill amount, meter reading issue, or sudden spike',
    defaultRecipient: 'The Sub-Divisional Officer (Electricity Board)',
  },
  bank: {
    id: 'bank',
    title: 'Bank Complaint',
    titleHi: 'बैंक शिकायत',
    subtitle: 'Failed UPI/ATM transaction, disputed debit, or account issue',
    defaultRecipient: 'The Branch Manager',
  },
  hostel: {
    id: 'hostel',
    title: 'Hostel / College Application',
    titleHi: 'हॉस्टल / कॉलेज आवेदन',
    subtitle: 'Leave request, room change, fee extension, or bonafide request',
    defaultRecipient: 'The Hostel Warden / Principal',
  },
};

export const MISSING_VALUE_PLACEHOLDER = '[NOT PROVIDED]';

export const COMMON_FIELDS: FieldDefinition[] = [
  {
    key: 'sender_name',
    labelEn: 'Full Name',
    labelHi: 'पूरा नाम',
    required: true,
    placeholderBlank: MISSING_VALUE_PLACEHOLDER,
  },
  {
    key: 'sender_address',
    labelEn: 'Address',
    labelHi: 'पता',
    required: true,
    placeholderBlank: MISSING_VALUE_PLACEHOLDER,
  },
  {
    key: 'recipient_office',
    labelEn: 'Recipient Office / Authority',
    labelHi: 'कार्यालय / अधिकारी',
    required: true,
    placeholderBlank: MISSING_VALUE_PLACEHOLDER,
  },
  {
    key: 'problem_description',
    labelEn: 'Problem Description',
    labelHi: 'समस्या का विवरण',
    required: true,
    placeholderBlank: MISSING_VALUE_PLACEHOLDER,
  },
  {
    key: 'incident_date',
    labelEn: 'Incident / Issue Date',
    labelHi: 'घटना की तारीख',
    required: false,
    placeholderBlank: MISSING_VALUE_PLACEHOLDER,
  },
  {
    key: 'requested_action',
    labelEn: 'Requested Action',
    labelHi: 'अपेक्षित कार्रवाई',
    required: true,
    placeholderBlank: MISSING_VALUE_PLACEHOLDER,
  },
];

export const CATEGORY_SPECIFIC_FIELDS: Record<LetterType, FieldDefinition[]> = {
  electricity: [
    {
      key: 'consumer_number',
      labelEn: 'Consumer Number',
      labelHi: 'कंज्यूमर नंबर',
      required: true,
      placeholderBlank: '[Consumer No.: ________________]',
    },
    {
      key: 'billing_month',
      labelEn: 'Billing Month',
      labelHi: 'बिल का महीना',
      required: true,
      placeholderBlank: '[Billing Month: _____________]',
    },
    {
      key: 'amount_billed',
      labelEn: 'Amount Billed',
      labelHi: 'आया हुआ बिल (₹)',
      required: true,
      placeholderBlank: '[Billed Amount: Rs. __________]',
    },
    {
      key: 'usual_bill_amount',
      labelEn: 'Usual Bill Amount',
      labelHi: 'सामान्य बिल (₹)',
      required: false,
      placeholderBlank: '[Usual Bill: Rs. ____________]',
    },
  ],
  bank: [
    {
      key: 'bank_name',
      labelEn: 'Bank Name',
      labelHi: 'बैंक का नाम',
      required: true,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'branch',
      labelEn: 'Branch Name',
      labelHi: 'ब्रांच का नाम',
      required: true,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'branch_city',
      labelEn: 'Branch City / Locality',
      labelHi: 'शहर / इलाका',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'branch_address',
      labelEn: 'Branch Full Address',
      labelHi: 'ब्रांच का पूरा पता',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'ifsc_code',
      labelEn: 'IFSC Code',
      labelHi: 'IFSC कोड',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'branch_email',
      labelEn: 'Branch-Specific Email',
      labelHi: 'ब्रांच ईमेल',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'bank_grievance_email',
      labelEn: 'Official Bank Grievance Email',
      labelHi: 'बैंक शिकायत ईमेल',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'registered_mobile_number',
      labelEn: 'Registered Mobile Number (Optional)',
      labelHi: 'रजिस्टर्ड मोबाइल नंबर',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
      sensitive: true,
    },
    {
      key: 'account_last_four_digits',
      labelEn: 'Account Last 4 Digits (Optional)',
      labelHi: 'खाते के अंतिम 4 अंक',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
      sensitive: true,
    },
    {
      key: 'payment_method',
      labelEn: 'Payment Method',
      labelHi: 'भुगतान का तरीका',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'merchant_name',
      labelEn: 'Merchant / Shop Name',
      labelHi: 'दुकान / मर्चेंट का नाम',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'transaction_count',
      labelEn: 'Number of Transactions',
      labelHi: 'लेनदेन की संख्या',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'transaction_amount',
      labelEn: 'Transaction Amount(s)',
      labelHi: 'लेनदेन की राशि (₹)',
      required: true,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'transaction_date',
      labelEn: 'Transaction Date(s)',
      labelHi: 'लेनदेन की तारीख',
      required: true,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'displayed_status',
      labelEn: 'Displayed Status',
      labelHi: 'स्क्रीन पर दिखा स्टेटस',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'actual_debit_status',
      labelEn: 'Actual Bank Debit Status',
      labelHi: 'बैंक खाते से कटौती की स्थिति',
      required: true,
      placeholderBlank: '[NOT PROVIDED]',
    },
    {
      key: 'utr_number',
      labelEn: 'UTR / UPI Reference No. (Optional)',
      labelHi: 'यूटीआर / रेफरेंस नंबर',
      required: false,
      placeholderBlank: '[NOT PROVIDED]',
    },
  ],
  hostel: [
    {
      key: 'roll_number',
      labelEn: 'Roll / Registration Number',
      labelHi: 'रोल नंबर',
      required: true,
      placeholderBlank: '[Roll Number: _______________]',
    },
    {
      key: 'hostel_or_department',
      labelEn: 'Hostel / Department',
      labelHi: 'हॉस्टल / विभाग',
      required: true,
      placeholderBlank: '[Hostel / Dept: _____________]',
    },
    {
      key: 'requested_duration',
      labelEn: 'Requested Duration / Dates',
      labelHi: 'अवधि / तारीखें',
      required: false,
      placeholderBlank: '[Duration: _________________]',
    },
    {
      key: 'reason',
      labelEn: 'Reason',
      labelHi: 'कारण',
      required: true,
      placeholderBlank: '[Reason: ___________________]',
    },
  ],
};

export function getFieldsForCategory(letterType: LetterType | null): FieldDefinition[] {
  if (!letterType) return COMMON_FIELDS;
  return [...COMMON_FIELDS, ...CATEGORY_SPECIFIC_FIELDS[letterType]];
}

export const ALL_FIELD_KEYS = [
  'sender_name',
  'sender_address',
  'recipient_office',
  'problem_description',
  'incident_date',
  'requested_action',
  'consumer_number',
  'billing_month',
  'amount_billed',
  'usual_bill_amount',
  'registered_mobile_number',
  'bank_name',
  'branch',
  'branch_city',
  'branch_address',
  'ifsc_code',
  'branch_email',
  'bank_grievance_email',
  'account_last_four_digits',
  'transaction_count',
  'transaction_amount',
  'transaction_date',
  'merchant_name',
  'payment_method',
  'displayed_status',
  'actual_debit_status',
  'utr_number',
  'roll_number',
  'hostel_or_department',
  'requested_duration',
  'reason',
] as const;

const ALLOWED_FIELD_SET = new Set<string>(ALL_FIELD_KEYS);

const safeFieldKeyArray = z
  .array(z.string())
  .default([])
  .transform((arr) =>
    arr.filter((k): k is FieldKey => ALLOWED_FIELD_SET.has(k))
  );

const safeNullableFieldKey = z
  .string()
  .nullable()
  .optional()
  .transform((k) => (k && ALLOWED_FIELD_SET.has(k) ? (k as FieldKey) : null));

const partialFieldRecordSchema = z
  .record(z.string(), z.unknown())
  .transform((record) => {
    const cleaned: Partial<Record<FieldKey, string | null>> = {};
    for (const [k, v] of Object.entries(record)) {
      if (!ALLOWED_FIELD_SET.has(k)) continue;
      if (v === null) {
        cleaned[k as FieldKey] = null;
      } else if (typeof v === 'string') {
        cleaned[k as FieldKey] = v;
      } else if (typeof v === 'number' || typeof v === 'boolean') {
        cleaned[k as FieldKey] = String(v);
      }
    }
    return cleaned;
  });

export const bankTransactionSchema = z.object({
  transaction_number: z.number().int().min(1),
  transaction_date: z.string().nullable().optional().transform((v) => v ?? undefined),
  transaction_time: z.string().nullable().optional().transform((v) => v ?? undefined),
  amount: z.union([z.string(), z.number()]).nullable().optional().transform((v) => (v !== null && v !== undefined ? String(v) : undefined)),
  merchant_name: z.string().nullable().optional().transform((v) => v ?? undefined),
  payment_method: z.string().nullable().optional().transform((v) => v ?? undefined),
  displayed_status: z.string().nullable().optional().transform((v) => v ?? undefined),
  actual_debit_status: z.string().nullable().optional().transform((v) => v ?? undefined),
  utr_reference_number: z.string().nullable().optional().transform((v) => v ?? undefined),
});

export const agentTurnOutputSchema = z.object({
  reply_hindi: z.string().min(1),
  detected_letter_type: z.enum(['electricity', 'bank', 'hostel']).nullable(),
  extracted_fields: partialFieldRecordSchema.default({}),
  proposed_fields: partialFieldRecordSchema.default({}),
  corrected_fields: partialFieldRecordSchema.default({}),
  extracted_transactions: z.array(bankTransactionSchema).default([]),
  skipped_fields: safeFieldKeyArray,
  needs_clarification_fields: safeFieldKeyArray,
  utr_help_requested: z.boolean().optional().default(false),
  detected_upi_app: z.string().nullable().optional().default(null),
  mobile_consent: z.enum(['consented', 'declined']).nullable().optional().default(null),
  next_question_field: safeNullableFieldKey,
  ready_for_confirmation: z.boolean().default(false),
  user_confirmed_summary: z.boolean().default(false),
  user_rejected_summary: z.boolean().default(false),
  confirmation_summary_hindi: z.string().nullable().default(null),
});

export const generatedEmailSchema = z.object({
  to: z.string().default(''),
  subject: z.string().min(1),
  body: z.string().min(1),
  missing_fields: z.array(z.string()).default([]),
});

export const generatedLetterSchema = z.object({
  sender_name: z.string().min(1),
  sender_address: z.string().min(1),
  date: z.string().min(1),
  recipient_title: z.string().min(1),
  recipient_office: z.string().min(1),
  recipient_address: z.string().default(''),
  subject: z.string().min(1),
  salutation: z.string().min(1),
  body_paragraphs: z.array(z.string().min(1)).min(1),
  closing: z.string().min(1),
  sign_off_name: z.string().min(1),
  missing_field_placeholders: z.array(z.string()).default([]),
});

export type LetterType = 'electricity' | 'bank' | 'hostel';

export type ConversationStatus =
  | 'UNDERSTANDING_PROBLEM'
  | 'COLLECTING_DETAILS'
  | 'CLARIFYING_INFORMATION'
  | 'REVIEWING_INFORMATION'
  | 'AWAITING_CONFIRMATION'
  | 'GENERATING_LETTER'
  | 'LETTER_READY'
  | 'ended';

export type ConfirmationStatus = 'pending' | 'awaiting_user' | 'confirmed' | 'rejected';

export type VoiceUiStatus =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'waiting_for_confirmation';

export type FieldProvenanceStatus =
  | 'confirmed_by_user'
  | 'verified_official_source'
  | 'proposed'
  | 'needs_clarification'
  | 'unverified'
  | 'not_provided';

export interface FieldSourceInfo {
  status: FieldProvenanceStatus;
  source_url?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isError?: boolean;
}

export interface BankTransaction {
  transaction_number: number;
  transaction_date?: string;
  transaction_time?: string;
  amount?: string;
  merchant_name?: string;
  payment_method?: string;
  displayed_status?: string;
  actual_debit_status?: string;
  utr_reference_number?: string;
}

export interface DiscoveredEmailCandidate {
  email: string;
  label: string;
  scope: 'branch_specific' | 'general_grievance';
  source_url: string;
  verification_status: 'verified_official_source' | 'unverified';
}

export interface BranchLookupResult {
  status: 'verified' | 'partial' | 'not_found' | 'error';
  query_key?: string;
  bank_name?: string;
  branch_name?: string;
  branch_city?: string;
  branch_address?: string;
  ifsc_code?: string;
  ifsc_source_url?: string;
  discovered_emails: DiscoveredEmailCandidate[];
  selected_email?: string;
  email_selection_status?: 'pending_user_approval' | 'approved' | 'rejected';
  message: string;
}

export interface UtrGuidanceState {
  active: boolean;
  upi_app?: string;
  guidance_given?: boolean;
  pending_transaction_number?: number;
}

export interface CollectedFields {
  // Common fields
  sender_name?: string;
  sender_address?: string;
  recipient_office?: string;
  problem_description?: string;
  incident_date?: string;
  requested_action?: string;

  // Electricity complaint
  consumer_number?: string;
  billing_month?: string;
  amount_billed?: string;
  usual_bill_amount?: string;

  // Bank complaint
  registered_mobile_number?: string;
  bank_name?: string;
  branch?: string;
  branch_city?: string;
  branch_address?: string;
  ifsc_code?: string;
  branch_email?: string;
  bank_grievance_email?: string;
  account_last_four_digits?: string;
  transaction_count?: string;
  transaction_amount?: string;
  transaction_date?: string;
  merchant_name?: string;
  payment_method?: string;
  displayed_status?: string;
  actual_debit_status?: string;
  utr_number?: string;

  // Hostel / college application
  roll_number?: string;
  hostel_or_department?: string;
  requested_duration?: string;
  reason?: string;
}

export type FieldKey = keyof CollectedFields;

export interface ConversationState {
  conversation_id: string;
  letter_type: LetterType | null;
  collected_fields: CollectedFields;
  transactions: BankTransaction[];
  field_sources?: Partial<Record<FieldKey, FieldSourceInfo>>;
  branch_lookup?: BranchLookupResult;
  utr_guidance?: UtrGuidanceState;
  mobile_consent_status?: 'not_asked' | 'consented' | 'declined';
  unconfirmed_fields: FieldKey[];
  clarification_fields: FieldKey[];
  skipped_fields: FieldKey[];
  missing_fields: FieldKey[];
  current_question: string | null;
  conversation_history: ChatMessage[];
  confirmation_status: ConfirmationStatus;
  conversation_status: ConversationStatus;
}

export interface AgentTurnOutput {
  reply_hindi: string;
  detected_letter_type: LetterType | null;
  extracted_fields: Partial<Record<FieldKey, string | null>>;
  proposed_fields?: Partial<Record<FieldKey, string | null>>;
  corrected_fields: Partial<Record<FieldKey, string | null>>;
  extracted_transactions?: BankTransaction[];
  skipped_fields: FieldKey[];
  needs_clarification_fields?: FieldKey[];
  utr_help_requested?: boolean;
  detected_upi_app?: string | null;
  mobile_consent?: 'consented' | 'declined' | null;
  next_question_field: FieldKey | null;
  ready_for_confirmation: boolean;
  user_confirmed_summary: boolean;
  user_rejected_summary: boolean;
  confirmation_summary_hindi: string | null;
}

export interface GeneratedEmail {
  to: string;
  subject: string;
  body: string;
  missing_fields: string[];
}

export interface GeneratedLetter {
  sender_name: string;
  sender_address: string;
  date: string;
  recipient_title: string;
  recipient_office: string;
  recipient_address: string;
  subject: string;
  salutation: string;
  body_paragraphs: string[];
  closing: string;
  sign_off_name: string;
  missing_field_placeholders: string[];
}

export interface ServiceHealth {
  sarvamConfigured: boolean;
  groqConfigured: boolean;
}

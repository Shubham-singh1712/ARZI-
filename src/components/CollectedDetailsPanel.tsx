'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Pencil,
} from 'lucide-react';
import { LETTER_CATEGORY_META, getFieldsForCategory } from '@/lib/schemas';
import type { ConversationState, FieldKey, LetterType } from '@/types/arzi';

interface CollectedDetailsPanelProps {
  state: ConversationState;
  onQuickCorrect: (key: FieldKey, label: string, currentVal: string) => void;
  onSelectBranchEmail?: (email: string | null) => void;
}

interface FieldGroupDef {
  id: string;
  title: string;
  keys: FieldKey[];
  includeTransactions?: boolean;
  includeBranchLookup?: boolean;
}

function getGroupsForCategory(letterType: LetterType | null): FieldGroupDef[] {
  if (letterType === 'bank') {
    return [
      {
        id: 'personal',
        title: 'Personal Information',
        keys: ['sender_name', 'registered_mobile_number', 'sender_address'],
      },
      {
        id: 'bank',
        title: 'Bank & Branch Details',
        keys: [
          'bank_name',
          'branch',
          'branch_city',
          'branch_address',
          'ifsc_code',
          'branch_email',
          'bank_grievance_email',
          'account_last_four_digits',
          'recipient_office',
        ],
        includeBranchLookup: true,
      },
      {
        id: 'transactions',
        title: 'Transaction Details',
        keys: [
          'problem_description',
          'incident_date',
          'transaction_count',
          'transaction_amount',
          'transaction_date',
          'merchant_name',
          'payment_method',
          'displayed_status',
          'actual_debit_status',
          'utr_number',
        ],
        includeTransactions: true,
      },
      {
        id: 'action',
        title: 'Requested Action',
        keys: ['requested_action'],
      },
    ];
  }

  if (letterType === 'electricity') {
    return [
      {
        id: 'consumer',
        title: 'Consumer Information',
        keys: ['sender_name', 'consumer_number', 'sender_address', 'recipient_office'],
      },
      {
        id: 'billing',
        title: 'Billing Details',
        keys: ['billing_month', 'amount_billed', 'usual_bill_amount', 'incident_date'],
      },
      {
        id: 'complaint',
        title: 'Complaint Details',
        keys: ['problem_description'],
      },
      {
        id: 'action',
        title: 'Requested Action',
        keys: ['requested_action'],
      },
    ];
  }

  if (letterType === 'hostel') {
    return [
      {
        id: 'student',
        title: 'Student Information',
        keys: ['sender_name', 'roll_number', 'sender_address'],
      },
      {
        id: 'department',
        title: 'Department / Hostel Details',
        keys: ['hostel_or_department', 'recipient_office'],
      },
      {
        id: 'application',
        title: 'Application Details',
        keys: ['reason', 'requested_duration', 'incident_date', 'problem_description'],
      },
      {
        id: 'action',
        title: 'Requested Action',
        keys: ['requested_action'],
      },
    ];
  }

  return [
    {
      id: 'general',
      title: 'Collected Information',
      keys: [
        'problem_description',
        'sender_name',
        'sender_address',
        'recipient_office',
        'incident_date',
        'requested_action',
      ],
    },
  ];
}

export function CollectedDetailsPanel({
  state,
  onQuickCorrect,
  onSelectBranchEmail,
}: CollectedDetailsPanelProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const allFields = getFieldsForCategory(state.letter_type);
  const fieldByKey = new Map(allFields.map((f) => [f.key, f]));
  const groups = getGroupsForCategory(state.letter_type);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E3E7EF] shadow-2xs p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF1F6]">
        <div>
          <h2 className="text-sm font-semibold text-[#141B29]">
            Collected Details
          </h2>
          <p className="text-[11px] text-[#5B6475]">
            Live structured summary of confirmed &amp; researched facts
          </p>
        </div>
        {state.letter_type && (
          <span className="rounded-full bg-[#F2F4F8] border border-[#E2E7F0] px-2.5 py-0.5 text-[11px] font-medium text-[#2B4EFF] shrink-0">
            {LETTER_CATEGORY_META[state.letter_type].titleHi}
          </span>
        )}
      </div>

      <div className="mt-3 space-y-3 lg:max-h-[calc(100vh-220px)] lg:overflow-y-auto lg:pr-1">
        {groups.map((group) => {
          const isCollapsed = Boolean(collapsedGroups[group.id]);
          const groupFields = group.keys
            .map((k) => fieldByKey.get(k))
            .filter((f): f is NonNullable<typeof f> => Boolean(f));

          return (
            <div
              key={group.id}
              className="rounded-xl border border-[#E8ECF3] bg-[#FAFBFD] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full px-3 py-2 flex items-center justify-between text-left bg-[#F4F6FA]/70 hover:bg-[#F0F3F8] transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-[#141B29]">
                  {group.title}
                </span>
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5 text-[#5B6475]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[#5B6475]" />
                )}
              </button>

              {!isCollapsed && (
                <div className="p-2.5 space-y-2">
                  {/* Individual Bank Transactions */}
                  {group.includeTransactions &&
                    state.transactions &&
                    state.transactions.length > 0 && (
                      <div className="space-y-2 pb-1">
                        {state.transactions.map((tx) => (
                          <div
                            key={tx.transaction_number}
                            className="rounded-lg border border-[#DCE3F0] bg-white px-2.5 py-2 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#2B4EFF]">
                                Transaction #{tx.transaction_number}
                              </span>
                              {!tx.actual_debit_status ? (
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800">
                                  Needs clarification
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                  {tx.actual_debit_status}
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] text-[#3D4657]">
                              <span>
                                Date: <strong>{tx.transaction_date || '[NOT PROVIDED]'}</strong>
                              </span>
                              <span>
                                Time: <strong>{tx.transaction_time || '[NOT PROVIDED]'}</strong>
                              </span>
                              <span>
                                Amount: <strong>{tx.amount || '[NOT PROVIDED]'}</strong>
                              </span>
                              <span>
                                Merchant: <strong>{tx.merchant_name || '[NOT PROVIDED]'}</strong>
                              </span>
                              <span>
                                Method: <strong>{tx.payment_method || '[NOT PROVIDED]'}</strong>
                              </span>
                              <span>
                                Screen: <strong>{tx.displayed_status || '[NOT PROVIDED]'}</strong>
                              </span>
                              <span className="col-span-2">
                                UTR / Ref:{' '}
                                <strong>{tx.utr_reference_number || '[NOT PROVIDED]'}</strong>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                  {/* Researched Bank Branch & Email Verification */}
                  {group.includeBranchLookup && state.branch_lookup && (
                    <div className="rounded-lg border border-[#DCE3F0] bg-white px-2.5 py-2 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#141B29]">
                          Branch Research
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            state.branch_lookup.status === 'verified'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {state.branch_lookup.status === 'verified'
                            ? 'Verified from official source'
                            : state.branch_lookup.status === 'partial'
                            ? 'Grievance contact found'
                            : 'Unverified'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4B5565] leading-relaxed">
                        {state.branch_lookup.message}
                      </p>
                      {state.branch_lookup.ifsc_source_url && (
                        <a
                          href={state.branch_lookup.ifsc_source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#2B4EFF] hover:underline"
                        >
                          <span>IFSC Source</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                      {state.branch_lookup.discovered_emails.length > 0 && (
                        <div className="pt-1.5 border-t border-[#EEF1F6] space-y-1.5">
                          {state.branch_lookup.discovered_emails.map((cand) => {
                            const isApproved =
                              state.branch_lookup?.email_selection_status === 'approved' &&
                              state.branch_lookup?.selected_email === cand.email;
                            return (
                              <div
                                key={cand.email}
                                className="rounded-md bg-[#FAFBFD] border border-[#E5E9F0] p-2 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-mono text-[11px] text-[#141B29] break-all">
                                    {cand.email}
                                  </span>
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-700 shrink-0">
                                    {cand.scope === 'branch_specific'
                                      ? 'Branch-Specific'
                                      : 'General Grievance'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <a
                                    href={cand.source_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] text-[#2B4EFF] hover:underline"
                                  >
                                    <span>Official Source</span>
                                    <ExternalLink className="h-2.5 w-2.5" />
                                  </a>
                                  {onSelectBranchEmail && (
                                    <div className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => onSelectBranchEmail(cand.email)}
                                        className={`rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                          isApproved
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-[#2B4EFF] text-white hover:bg-[#2142E5]'
                                        }`}
                                      >
                                        {isApproved ? 'Approved' : 'Use Email'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onSelectBranchEmail(null)}
                                        className="text-[10px] text-[#5B6475] hover:underline cursor-pointer"
                                      >
                                        Reject
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Compact Field Rows */}
                  {groupFields.map((field) => {
                    const value = state.collected_fields[field.key];
                    const isSkipped = state.skipped_fields.includes(field.key);
                    const isUnconfirmed = (state.unconfirmed_fields ?? []).includes(
                      field.key
                    );
                    const needsClarification = (
                      state.clarification_fields ?? []
                    ).includes(field.key);
                    const sourceInfo = state.field_sources?.[field.key];
                    const hasVal =
                      typeof value === 'string' && value.trim().length > 0;

                    return (
                      <div
                        key={field.key}
                        className={`rounded-lg border px-2.5 py-2 text-xs ${
                          needsClarification
                            ? 'border-rose-200 bg-rose-50/50'
                            : hasVal
                            ? 'border-[#E3E7EF] bg-white'
                            : 'border-dashed border-[#DCE2EC] bg-white/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[#4B5565]">
                              {field.labelEn}
                              {field.required && !hasVal && !isSkipped && (
                                <span className="text-[#2B4EFF] ml-0.5">*</span>
                              )}
                            </span>

                            {needsClarification && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800">
                                Needs clarification
                              </span>
                            )}
                            {hasVal && isUnconfirmed && !needsClarification && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                Proposed
                              </span>
                            )}
                            {hasVal &&
                              sourceInfo?.status === 'verified_official_source' && (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                                  Verified from official source
                                </span>
                              )}
                            {hasVal &&
                              sourceInfo?.status !== 'verified_official_source' &&
                              !isUnconfirmed &&
                              !needsClarification && (
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                  Confirmed by user
                                </span>
                              )}
                          </div>

                          {hasVal && (
                            <button
                              type="button"
                              onClick={() =>
                                onQuickCorrect(field.key, field.labelEn, value!)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2B4EFF] hover:underline shrink-0 cursor-pointer"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                              Edit
                            </button>
                          )}
                        </div>

                        <div className="mt-1 font-medium text-[#141B29] break-words leading-snug">
                          {hasVal ? (
                            value
                          ) : isSkipped ? (
                            <span className="italic text-[#7A8496] font-normal">
                              Skipped ([NOT PROVIDED])
                            </span>
                          ) : (
                            <span className="text-[#8A94A6] font-normal">
                              Not provided
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

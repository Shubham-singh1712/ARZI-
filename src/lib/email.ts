import { MISSING_VALUE_PLACEHOLDER, getFieldsForCategory } from '@/lib/schemas';
import type { CollectedFields, LetterType } from '@/types/arzi';

export const MAX_MAILTO_URL_LENGTH = 1800;

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export type MailtoBuildResult =
  | { ok: true; url: string }
  | { ok: false; code: 'INVALID_EMAIL' | 'TOO_LONG'; error: string };

export function buildMailtoUrl(params: {
  to: string;
  subject: string;
  body: string;
}): MailtoBuildResult {
  const trimmedTo = params.to.trim();
  if (!isValidEmailAddress(trimmedTo)) {
    return {
      ok: false,
      code: 'INVALID_EMAIL',
      error: 'Please enter a valid recipient email address in the "To" field.',
    };
  }

  const encodedSubject = encodeURIComponent(params.subject);
  const encodedBody = encodeURIComponent(params.body);
  const url = `mailto:${encodeURIComponent(trimmedTo)}?subject=${encodedSubject}&body=${encodedBody}`;

  if (url.length > MAX_MAILTO_URL_LENGTH) {
    return {
      ok: false,
      code: 'TOO_LONG',
      error:
        'This email is too long to open reliably via a mailto link. Please use the "Copy Email" button instead and paste it into your email app.',
    };
  }

  return { ok: true, url };
}

export function formatEmailForClipboard(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const toLine = params.to.trim() || MISSING_VALUE_PLACEHOLDER;
  return `To: ${toLine}\nSubject: ${params.subject.trim()}\n\n${params.body.trim()}`;
}

export function getMissingRequiredFieldLabels(
  letterType: LetterType | null,
  collected: CollectedFields,
  bodyText = '',
  subjectText = ''
): string[] {
  const missingLabels: string[] = [];
  const defs = getFieldsForCategory(letterType);

  for (const def of defs) {
    if (!def.required) continue;
    const val = collected[def.key];
    if (typeof val !== 'string' || !val.trim()) {
      missingLabels.push(def.labelEn);
    }
  }

  if (
    missingLabels.length === 0 &&
    (bodyText.includes(MISSING_VALUE_PLACEHOLDER) ||
      subjectText.includes(MISSING_VALUE_PLACEHOLDER))
  ) {
    missingLabels.push('Some details marked [NOT PROVIDED]');
  }

  return missingLabels;
}

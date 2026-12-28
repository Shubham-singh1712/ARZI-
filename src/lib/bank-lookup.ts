import type { BranchLookupResult, DiscoveredEmailCandidate } from '@/types/arzi';

interface RazorpayIfscRecord {
  BANK: string;
  IFSC: string;
  BRANCH: string;
  CENTRE?: string;
  CITY?: string;
  DISTRICT?: string;
  STATE?: string;
  ADDRESS?: string;
}

const BANK_NAME_TO_CODE: Array<{ patterns: string[]; code: string; canonical: string }> = [
  { patterns: ['state bank of india', 'sbi'], code: 'SBIN', canonical: 'State Bank of India' },
  { patterns: ['bank of india', 'boi'], code: 'BKID', canonical: 'Bank of India' },
  { patterns: ['hdfc'], code: 'HDFC', canonical: 'HDFC Bank' },
  { patterns: ['icici'], code: 'ICIC', canonical: 'ICICI Bank' },
  { patterns: ['punjab national bank', 'pnb'], code: 'PUNB', canonical: 'Punjab National Bank' },
  { patterns: ['bank of baroda', 'bob'], code: 'BARB', canonical: 'Bank of Baroda' },
  { patterns: ['axis bank', 'axis'], code: 'UTIB', canonical: 'Axis Bank' },
  { patterns: ['canara bank', 'canara'], code: 'CNRB', canonical: 'Canara Bank' },
  { patterns: ['union bank'], code: 'UBIN', canonical: 'Union Bank of India' },
  { patterns: ['indian bank'], code: 'IDIB', canonical: 'Indian Bank' },
  { patterns: ['central bank of india', 'cbi'], code: 'CBIN', canonical: 'Central Bank of India' },
  { patterns: ['indian overseas bank', 'iob'], code: 'IOBA', canonical: 'Indian Overseas Bank' },
  { patterns: ['kotak'], code: 'KKBK', canonical: 'Kotak Mahindra Bank' },
  { patterns: ['yes bank'], code: 'YESB', canonical: 'Yes Bank' },
  { patterns: ['indusind'], code: 'INDB', canonical: 'IndusInd Bank' },
  { patterns: ['bank of maharashtra'], code: 'MAHB', canonical: 'Bank of Maharashtra' },
  { patterns: ['uco bank'], code: 'UCBA', canonical: 'UCO Bank' },
  { patterns: ['punjab & sind', 'punjab and sind'], code: 'PSIB', canonical: 'Punjab & Sind Bank' },
  { patterns: ['federal bank'], code: 'FDRL', canonical: 'Federal Bank' },
  { patterns: ['idfc'], code: 'IDFB', canonical: 'IDFC First Bank' },
];

/**
 * Verified official bank grievance portals/emails (clearly labeled as general_grievance,
 * never misrepresented as branch-specific emails).
 */
const OFFICIAL_GRIEVANCE_CONTACTS: Record<string, DiscoveredEmailCandidate[]> = {
  SBIN: [
    {
      email: 'customercare@sbi.co.in',
      label: 'SBI Official Customer Care / Grievance (General)',
      scope: 'general_grievance',
      source_url: 'https://sbi.co.in/web/customer-care/grievance-redressal',
      verification_status: 'verified_official_source',
    },
  ],
  BKID: [
    {
      email: 'head.customerservice@bankofindia.co.in',
      label: 'Bank of India Official Customer Service (General Grievance)',
      scope: 'general_grievance',
      source_url: 'https://bankofindia.co.in/grievance-redressal',
      verification_status: 'verified_official_source',
    },
  ],
  HDFC: [
    {
      email: 'grievance.redressal@hdfcbank.com',
      label: 'HDFC Bank Official Grievance Redressal (General)',
      scope: 'general_grievance',
      source_url: 'https://www.hdfcbank.com/personal/need-help/grievance-redressal-digital',
      verification_status: 'verified_official_source',
    },
  ],
  ICIC: [
    {
      email: 'customer.care@icicibank.com',
      label: 'ICICI Bank Official Customer Care (General)',
      scope: 'general_grievance',
      source_url: 'https://www.icicibank.com/complaints/complaints',
      verification_status: 'verified_official_source',
    },
  ],
  PUNB: [
    {
      email: 'care@pnb.co.in',
      label: 'Punjab National Bank Official Customer Care (General)',
      scope: 'general_grievance',
      source_url: 'https://www.pnbindia.in/grievance-redressal.html',
      verification_status: 'verified_official_source',
    },
  ],
  UTIB: [
    {
      email: 'nodal.officer@axisbank.com',
      label: 'Axis Bank Official Nodal Officer (General Grievance)',
      scope: 'general_grievance',
      source_url: 'https://www.axisbank.com/contact-us/grievance-redressal',
      verification_status: 'verified_official_source',
    },
  ],
};

// In-memory cache per bank code to avoid repeated network calls
const bankDatasetCache = new Map<string, Record<string, RazorpayIfscRecord>>();

export function resolveBankCode(bankName: string): { code: string; canonical: string } | null {
  const normalized = bankName.trim().toLowerCase();
  for (const entry of BANK_NAME_TO_CODE) {
    if (entry.patterns.some((p) => normalized.includes(p))) {
      return { code: entry.code, canonical: entry.canonical };
    }
  }
  return null;
}

export function isValidIfscFormat(ifsc: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.trim().toUpperCase());
}

export async function verifyIfscDirect(
  ifscCode: string
): Promise<RazorpayIfscRecord | null> {
  const clean = ifscCode.trim().toUpperCase();
  if (!isValidIfscFormat(clean)) return null;

  try {
    const res = await fetch(`https://ifsc.razorpay.com/${clean}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as RazorpayIfscRecord;
    if (!data?.IFSC || !data?.BANK || !data?.BRANCH) return null;
    return data;
  } catch {
    return null;
  }
}

function scoreBranchMatch(
  record: RazorpayIfscRecord,
  branchQuery: string,
  cityQuery?: string
): number {
  const normBranch = branchQuery.trim().toLowerCase().replace(/\bbranch\b/g, '').trim();
  const normCity = cityQuery?.trim().toLowerCase() ?? '';
  const recBranch = (record.BRANCH || '').toLowerCase();
  const recCity = `${record.CITY || ''} ${record.CENTRE || ''} ${record.DISTRICT || ''} ${record.ADDRESS || ''}`.toLowerCase();

  let score = 0;
  if (recBranch === normBranch) score += 100;
  else if (recBranch.includes(normBranch) && normBranch.length >= 3) score += 60;
  else {
    const tokens = normBranch.split(/\s+/).filter((t) => t.length >= 3);
    const matchedTokens = tokens.filter((t) => recBranch.includes(t));
    if (tokens.length > 0 && matchedTokens.length === tokens.length) score += 50;
    else score += matchedTokens.length * 15;
  }

  if (normCity && recCity.includes(normCity)) {
    score += 35;
  }

  return score;
}

export async function lookupBankBranchDetails(params: {
  bankName: string;
  branchName: string;
  branchCity?: string;
  ifscHint?: string;
}): Promise<BranchLookupResult> {
  const bankInfo = resolveBankCode(params.bankName);
  const queryKey = `${params.bankName}|${params.branchName}|${params.branchCity ?? ''}`.toLowerCase();
  const grievanceEmails = bankInfo ? OFFICIAL_GRIEVANCE_CONTACTS[bankInfo.code] ?? [] : [];

  // 1. If user already provided a valid IFSC, verify directly via ifsc.razorpay.com
  if (params.ifscHint && isValidIfscFormat(params.ifscHint)) {
    const verified = await verifyIfscDirect(params.ifscHint);
    if (verified) {
      return {
        status: 'verified',
        query_key: queryKey,
        bank_name: verified.BANK,
        branch_name: verified.BRANCH,
        branch_city: verified.CITY || verified.CENTRE || params.branchCity,
        branch_address: verified.ADDRESS,
        ifsc_code: verified.IFSC,
        ifsc_source_url: `https://ifsc.razorpay.com/${verified.IFSC}`,
        discovered_emails: grievanceEmails,
        email_selection_status:
          grievanceEmails.length > 0 ? 'pending_user_approval' : undefined,
        message: `Verified IFSC ${verified.IFSC} for ${verified.BANK}, ${verified.BRANCH}.`,
      };
    }
  }

  if (!bankInfo) {
    return {
      status: 'not_found',
      query_key: queryKey,
      bank_name: params.bankName,
      branch_name: params.branchName,
      branch_city: params.branchCity,
      discovered_emails: [],
      message:
        'Could not automatically verify branch IFSC or email for this bank. You can enter them manually or proceed with [NOT PROVIDED].',
    };
  }

  // 2. Search Razorpay's open-source RBI IFSC dataset for this bank (cached in memory)
  try {
    let bankRecords = bankDatasetCache.get(bankInfo.code);
    if (!bankRecords) {
      const res = await fetch(
        `https://raw.githubusercontent.com/razorpay/ifsc/master/by-bank/${bankInfo.code}.json`,
        { signal: AbortSignal.timeout(12000) }
      );
      if (res.ok) {
        bankRecords = (await res.json()) as Record<string, RazorpayIfscRecord>;
        bankDatasetCache.set(bankInfo.code, bankRecords);
      }
    }

    if (bankRecords) {
      let best: RazorpayIfscRecord | null = null;
      let bestScore = 0;

      for (const rec of Object.values(bankRecords)) {
        const s = scoreBranchMatch(rec, params.branchName, params.branchCity);
        if (s > bestScore) {
          bestScore = s;
          best = rec;
        }
      }

      if (best && bestScore >= 50) {
        return {
          status: 'verified',
          query_key: queryKey,
          bank_name: best.BANK || bankInfo.canonical,
          branch_name: best.BRANCH,
          branch_city: best.CITY || best.CENTRE || params.branchCity,
          branch_address: best.ADDRESS,
          ifsc_code: best.IFSC,
          ifsc_source_url: `https://ifsc.razorpay.com/${best.IFSC}`,
          discovered_emails: grievanceEmails,
          email_selection_status:
            grievanceEmails.length > 0 ? 'pending_user_approval' : undefined,
          message: `Verified branch ${best.BRANCH} (IFSC: ${best.IFSC}) via official RBI/Razorpay IFSC directory.`,
        };
      }
    }
  } catch {
    // Graceful fallback below
  }

  return {
    status: grievanceEmails.length > 0 ? 'partial' : 'not_found',
    query_key: queryKey,
    bank_name: bankInfo.canonical,
    branch_name: params.branchName,
    branch_city: params.branchCity,
    discovered_emails: grievanceEmails,
    email_selection_status:
      grievanceEmails.length > 0 ? 'pending_user_approval' : undefined,
    message:
      grievanceEmails.length > 0
        ? 'Branch IFSC could not be verified automatically, but an official general bank grievance email was found.'
        : 'Branch IFSC and email could not be verified automatically. You can enter them manually.',
  };
}

export type SupportedUpiApp =
  | 'google_pay'
  | 'phonepe'
  | 'paytm'
  | 'bhim'
  | 'bank_app'
  | 'other';

export function normalizeUpiAppName(raw?: string | null): SupportedUpiApp | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (v.includes('google') || v.includes('gpay') || v.includes('g pay')) {
    return 'google_pay';
  }
  if (v.includes('phonepe') || v.includes('phone pe')) {
    return 'phonepe';
  }
  if (v.includes('paytm')) {
    return 'paytm';
  }
  if (v.includes('bhim')) {
    return 'bhim';
  }
  if (v.includes('bank') || v.includes('yono') || v.includes('imobile')) {
    return 'bank_app';
  }
  return 'other';
}

export function getUtrGuidanceStepsHindi(
  app: SupportedUpiApp,
  transactionNumber?: number
): string {
  const txLabel =
    transactionNumber && transactionNumber > 1
      ? `Transaction ${transactionNumber} ke liye`
      : 'apne transaction ke liye';

  const guides: Record<SupportedUpiApp, string> = {
    google_pay:
      `Google Pay mein ${txLabel}: 1) Google Pay kholein, 2) Transaction history mein jayein, 3) Us payment par tap karein, 4) Transaction details kholein — wahan "UPI transaction ID" ya "UTR / UPI reference number" likha hoga (app version ke hisaab se naam thoda alag ho sakta hai).`,
    phonepe:
      `PhonePe mein ${txLabel}: 1) PhonePe kholein, 2) History tab par jayein, 3) Us transaction ko chunein, 4) Details kholein — wahan UTR ya Transaction ID dikhega (app version ke hisaab se label thoda alag ho sakta hai).`,
    paytm:
      `Paytm mein ${txLabel}: 1) Paytm kholein, 2) Balance & History ya Transaction History mein jayein, 3) Us payment par tap karein, 4) Payment details mein "UPI Reference Number" dekhein (app version ke hisaab se naam alag ho sakta hai).`,
    bhim:
      `BHIM app mein ${txLabel}: 1) BHIM kholein, 2) Transactions section mein jayein, 3) Us payment par tap karein — wahan UTR / UPI Reference ID dikhegi.`,
    bank_app:
      `Apne bank ke mobile app mein ${txLabel}: 1) UPI / Transaction History kholein, 2) Us payment par tap karein — wahan UTR / Reference Number milega.`,
    other:
      `Apne UPI app mein ${txLabel}: Transaction History kholein, us payment par tap karein, aur details mein "UTR", "UPI Reference Number", ya "Transaction ID" dekhein.`,
  };

  return `${guides[app]} Agar mil jaye toh number bata dein (kabhi bhi OTP ya UPI PIN mat share karein). Agar nahi mil raha toh aap ise skip kar sakte hain aur baad mein bank statement ya bank se check kar sakte hain.`;
}

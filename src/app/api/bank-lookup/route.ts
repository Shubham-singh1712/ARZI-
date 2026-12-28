import { NextResponse } from 'next/server';
import { z } from 'zod';
import { lookupBankBranchDetails } from '@/lib/bank-lookup';

const lookupSchema = z.object({
  bankName: z.string().min(1),
  branchName: z.string().min(1),
  branchCity: z.string().optional(),
  ifscHint: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Bank name and branch name are required for lookup.' },
        { status: 400 }
      );
    }

    const result = await lookupBankBranchDetails(parsed.data);
    return NextResponse.json({ lookup: result });
  } catch {
    return NextResponse.json(
      {
        lookup: {
          status: 'error',
          discovered_emails: [],
          message:
            'Unable to verify branch details right now. You can continue without it or enter details manually.',
        },
      },
      { status: 200 }
    );
  }
}

import { NextResponse } from 'next/server';

export async function GET() {
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY?.trim());
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());

  return NextResponse.json({
    sarvamConfigured,
    groqConfigured,
  });
}

# ARZI — Speak your problem. Get your letter.

ARZI is a multilingual AI voice agent that converts everyday spoken Hindi and Hinglish problems into formal English complaint letters and applications, built to run strictly on **free-tier APIs**.

## Features

- **Hindi & Hinglish Voice Input**: Request-based audio capture via `MediaRecorder` + Sarvam AI Speech-to-Text (`saaras:v4`, `codemix` mode).
- **Natural Hindi/Hinglish Voice Output**: Polite Indian assistant responses synthesized via Sarvam AI Text-to-Speech (`bulbul:v4-flash`), with interruptible playback.
- **Structured Conversational Agent**: Powered by **Groq Free Tier** (`groq-sdk`, `openai/gpt-oss-120b`) with Zod schema validation:
  - Automatic category detection (`Electricity Bill Complaint`, `Bank Complaint`, `Hostel / College Application`)
  - One-question-at-a-time information gathering
  - Mid-conversation corrections and category switching
  - Skipped fields remain visibly blank (never fabricated)
  - Explicit read-back and user confirmation gate before letter generation
- **Letter Preview, Editing & PDF Export**: Editable fields, direct letter editing, regeneration, print view, and client-side A4 PDF generation via `jsPDF`.
- **Cost & Quota Protection**:
  - Allowlist-enforced Groq free-tier models only (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-safeguard-20b`).
  - Zero automatic LLM retries; stops on `429` quota/rate errors and surfaces clear retry or text-fallback options.
- **Privacy & Safety**: No persistent storage of audio or transcripts; never requests Aadhaar, OTP, PIN, passwords, or full bank account numbers.

## External API Dependencies & Free-Tier Limits

| Provider | Endpoint / SDK | Model | Free-Tier Limits & Fallbacks |
| :--- | :--- | :--- | :--- |
| **Groq** | `groq-sdk` (Chat Completions, JSON mode) | `openai/gpt-oss-120b` (default) | Free Plan: ~10 RPM, 100 RPD, 8,000 TPM, 200,000 TPD. On `429` or failure, stops and shows a Retry option. |
| **Sarvam AI (STT)** | `POST https://api.sarvam.ai/speech-to-text` | `saaras:v4` (`codemix`) | Uses free signup credits. If exhausted/unavailable, falls back to text input. |
| **Sarvam AI (TTS)** | `POST https://api.sarvam.ai/text-to-speech` | `bulbul:v4-flash` | Uses free signup credits. If exhausted/unavailable, ARZI displays responses as text. |

## Setup & Running Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and add your free-tier keys:
   - `SARVAM_API_KEY`: Your Sarvam AI subscription key
   - `GROQ_API_KEY`: Your Groq API key

3. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Testing

```bash
npm test
npx tsc --noEmit
npm run build
```

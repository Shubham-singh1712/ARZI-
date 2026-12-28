import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ARZI — Speak your problem. Get your email.',
  description:
    'Multilingual AI voice agent that converts everyday spoken Hindi and Hinglish problems into professional English complaint emails.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#FAF9F6] text-[#141B29] font-sans selection:bg-[#2B4EFF]/15 selection:text-[#141B29]">
        {children}
      </body>
    </html>
  );
}

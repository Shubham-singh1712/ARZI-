import { jsPDF } from 'jspdf';
import type { GeneratedLetter } from '@/types/arzi';

export function generateFormalLetterPdf(
  letter: GeneratedLetter,
  filename = 'ARZI-Formal-Application.pdf'
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 22;
  const maxWidth = pageWidth - marginX * 2;
  let y = 24;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 22) {
      doc.addPage();
      y = 24;
    }
  };

  const writeWrapped = (
    text: string,
    lineHeight = 5.5,
    fontStyle: 'normal' | 'bold' = 'normal',
    fontSize = 11
  ) => {
    if (!text.trim()) return;
    doc.setFont('times', fontStyle);
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, marginX, y);
      y += lineHeight;
    }
  };

  // Sender block
  writeWrapped(letter.sender_name, 5.5, 'bold', 11.5);
  writeWrapped(letter.sender_address, 5.5, 'normal', 11);
  y += 4;

  // Date
  writeWrapped(`Date: ${letter.date}`, 5.5, 'normal', 11);
  y += 5;

  // Recipient block
  writeWrapped('To,', 5.5, 'normal', 11);
  writeWrapped(letter.recipient_title, 5.5, 'bold', 11);
  writeWrapped(letter.recipient_office, 5.5, 'normal', 11);
  if (letter.recipient_address?.trim()) {
    writeWrapped(letter.recipient_address, 5.5, 'normal', 11);
  }
  y += 5;

  // Subject
  writeWrapped(`Subject: ${letter.subject}`, 6, 'bold', 11.5);
  y += 5;

  // Salutation
  writeWrapped(letter.salutation, 5.5, 'normal', 11);
  y += 3;

  // Body paragraphs
  for (const para of letter.body_paragraphs) {
    writeWrapped(para, 5.8, 'normal', 11);
    y += 3.5;
  }

  y += 4;
  ensureSpace(28);

  // Closing & Signature space
  writeWrapped(letter.closing, 5.5, 'normal', 11);
  y += 12;
  writeWrapped('______________________________', 5, 'normal', 10.5);
  writeWrapped(letter.sign_off_name, 5.5, 'bold', 11);

  doc.save(filename);
}

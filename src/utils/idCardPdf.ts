import { jsPDF } from 'jspdf';
import {
  computeA4SheetCardPlacements,
  CR80_CARD_SPEC,
  IdCardPrintPaperMode,
} from './logic';

export interface BuildIdCardPdfOptions {
  frontPngDataUrl: string;
  backPngDataUrl: string;
  memberIdCode: string;
  cardNumber: string;
  paperMode: IdCardPrintPaperMode;
}

function drawPrecisionCropMarks(
  pdf: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  len = 4
) {
  const gap = 1.2;
  pdf.setDrawColor(100, 116, 139);
  pdf.setLineWidth(0.2);

  // Dashed cutting outline flush to card boundary
  if (
    typeof (pdf as unknown as { setLineDashPattern?: (p: number[], ph: number) => void })
      .setLineDashPattern === 'function'
  ) {
    (
      pdf as unknown as { setLineDashPattern: (p: number[], ph: number) => void }
    ).setLineDashPattern([1.5, 1.5], 0);
  }
  pdf.rect(x - 0.15, y - 0.15, w + 0.3, h + 0.3, 'S');
  if (
    typeof (pdf as unknown as { setLineDashPattern?: (p: number[], ph: number) => void })
      .setLineDashPattern === 'function'
  ) {
    (
      pdf as unknown as { setLineDashPattern: (p: number[], ph: number) => void }
    ).setLineDashPattern([], 0);
  }

  pdf.setDrawColor(15, 23, 42);
  pdf.setLineWidth(0.25);

  // Top-Left corner marks
  pdf.line(x - gap - len, y, x - gap, y);
  pdf.line(x, y - gap - len, x, y - gap);
  // Top-Right corner marks
  pdf.line(x + w + gap, y, x + w + gap + len, y);
  pdf.line(x + w, y - gap - len, x + w, y - gap);
  // Bottom-Left corner marks
  pdf.line(x - gap - len, y + h, x - gap, y + h);
  pdf.line(x, y + h + gap, x, y + h + gap + len);
  // Bottom-Right corner marks
  pdf.line(x + w + gap, y + h, x + w + gap + len, y + h);
  pdf.line(x + w, y + h + gap, x + w, y + h + gap + len);
}

/**
 * Generates a pure jsPDF document containing:
 * - `'cr80'` mode: Strictly 2 Portrait pages (Page 1 = Front Side, Page 2 = Back Side),
 *   each strictly sized at 53.98 mm x 85.60 mm (Aspect Ratio 0.6306) with 0 mm margins and no blank pages.
 * - `'a4'` mode: Single A4 Portrait sheet placing both Front & Back side-by-side at exact
 *   53.98 mm x 85.60 mm with corner crop marks and cutting guides.
 */
export function buildMemberIdCardPdf({
  frontPngDataUrl,
  backPngDataUrl,
  memberIdCode,
  cardNumber,
  paperMode,
}: BuildIdCardPdfOptions): jsPDF {
  const { widthMm, heightMm } = CR80_CARD_SPEC;

  if (paperMode === 'a4') {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const placements = computeA4SheetCardPlacements();
    const pageW = pdf.internal.pageSize.getWidth();

    pdf.setFontSize(11.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      'SAUDAS Official Digital Member ID Card - A4 Print & Cut Sheet',
      pageW / 2,
      24,
      { align: 'center' }
    );
    pdf.setFontSize(8.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(
      `Member ID: ${memberIdCode}  |  Card No: ${cardNumber}  |  CR80 Portrait Size: 53.98 mm x 85.60 mm (Ratio 0.6306)`,
      pageW / 2,
      30.5,
      { align: 'center' }
    );

    // Front card at exact 53.98 x 85.60 mm
    pdf.setFontSize(8.5);
    pdf.setTextColor(6, 95, 70);
    pdf.text(
      'FRONT SIDE (53.98 x 85.60 mm)',
      placements.frontXMm + placements.widthMm / 2,
      placements.yMm - 5,
      { align: 'center' }
    );
    pdf.addImage(
      frontPngDataUrl,
      'PNG',
      placements.frontXMm,
      placements.yMm,
      placements.widthMm,
      placements.heightMm,
      'cr80-front',
      'FAST'
    );
    drawPrecisionCropMarks(
      pdf,
      placements.frontXMm,
      placements.yMm,
      placements.widthMm,
      placements.heightMm,
      placements.cropMarkLenMm
    );

    // Back card at exact 53.98 x 85.60 mm
    pdf.setTextColor(30, 58, 138);
    pdf.text(
      'BACK SIDE (53.98 x 85.60 mm)',
      placements.backXMm + placements.widthMm / 2,
      placements.yMm - 5,
      { align: 'center' }
    );
    pdf.addImage(
      backPngDataUrl,
      'PNG',
      placements.backXMm,
      placements.yMm,
      placements.widthMm,
      placements.heightMm,
      'cr80-back',
      'FAST'
    );
    drawPrecisionCropMarks(
      pdf,
      placements.backXMm,
      placements.yMm,
      placements.widthMm,
      placements.heightMm,
      placements.cropMarkLenMm
    );

    // Actual size & cutting instructions
    const instrY = placements.yMm + placements.heightMm + 16;
    pdf.setFontSize(8.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(
      'Print at 100% Actual Size (Disable "Fit to Page" / "Shrink to Fit").',
      pageW / 2,
      instrY,
      { align: 'center' }
    );
    pdf.text(
      'Cut carefully along the dashed outer guides & corner crop marks.',
      pageW / 2,
      instrY + 6,
      { align: 'center' }
    );
    return pdf;
  }

  // Standard CR80 2-Page Portrait PDF (Page 1: Front, Page 2: Back, strictly 53.98 x 85.60 mm)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  // Page 1: ONLY Front Side (full-bleed 53.98 x 85.60 mm, 0 margin)
  pdf.addImage(frontPngDataUrl, 'PNG', 0, 0, widthMm, heightMm, 'cr80-front', 'FAST');

  // Page 2: ONLY Back Side (full-bleed 53.98 x 85.60 mm, 0 margin)
  pdf.addPage([widthMm, heightMm], 'portrait');
  pdf.addImage(backPngDataUrl, 'PNG', 0, 0, widthMm, heightMm, 'cr80-back', 'FAST');

  return pdf;
}

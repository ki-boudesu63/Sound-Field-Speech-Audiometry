import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { PdfListBlock, PdfPayload } from '../shared/types.js';

function decodeBase64Image(data: string): Uint8Array {
  const base64 = data.includes(',') ? data.split(',')[1] : data;
  return Buffer.from(base64, 'base64');
}

export async function buildPdf(payload: PdfPayload): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontPath = path.join(app.getAppPath(), 'fonts', 'NotoSansJP-Regular.otf');
  const fontBytes = fs.readFileSync(fontPath);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  const [pageWidth, pageHeight] = PageSizes.A4;
  const page1 = pdfDoc.addPage([pageWidth, pageHeight]);

  const margin = 40;
  const headerY = pageHeight - margin;

  page1.drawText(`患者ID: ${payload.patient.patient_id}`, {
    x: margin,
    y: headerY,
    size: 20,
    font
  });
  page1.drawText(`検査日: ${payload.session.test_date}`, {
    x: margin,
    y: headerY - 28,
    size: 14,
    font
  });
  if (payload.patient.name) {
    page1.drawText(`氏名: ${payload.patient.name}`, {
      x: margin,
      y: headerY - 48,
      size: 12,
      font
    });
  }

  const chartBytes = decodeBase64Image(payload.chartImageBase64);
  const chartImage = await pdfDoc.embedPng(chartBytes);
  const chartWidth = pageWidth - margin * 2;
  const chartHeight = chartWidth * 0.6;
  page1.drawImage(chartImage, {
    x: margin,
    y: headerY - 70 - chartHeight,
    width: chartWidth,
    height: chartHeight
  });

  page1.drawText('凡例: 装用 ▲ / 非装用 △', {
    x: margin,
    y: headerY - 80 - chartHeight - 18,
    size: 10,
    font
  });

  const cellWidth = (pageWidth - margin * 2) / 20;
  const headerSize = 10;
  const wordSize = 9;
  const rowHeight = 18;
  const blockGap = 10;

  const drawCenteredText = (
    page: typeof page1,
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    size: number
  ) => {
    if (!text) return;
    const textWidth = font.widthOfTextAtSize(text, size);
    const textX = x + Math.max(0, (width - textWidth) / 2);
    const textY = y + (height - size) / 2 + 3;
    page.drawText(text, { x: textX, y: textY, size, font });
  };

  const statusLabel = (status: PdfListBlock['status']) => {
    if (status === 'complete') return '完了';
    if (status === 'incomplete') return '不完全';
    return '未使用';
  };

  for (const setBlock of payload.sets) {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    let currentY = pageHeight - margin;

    page.drawText(`Set ${setBlock.set_no}`, {
      x: margin,
      y: currentY,
      size: 14,
      font
    });
    currentY -= 20;

    for (const list of setBlock.lists) {
      const headerText = `表${list.list_no}  dB:${list.db_level ?? '-'}  ${
        list.aided === 1 ? '装用' : list.aided === 0 ? '非装用' : '未設定'
      }  ${statusLabel(list.status)}  正答率:${list.percent}% (${list.correct_count}/20)`;

      page.drawText(headerText, {
        x: margin,
        y: currentY,
        size: headerSize,
        font
      });
      currentY -= 6;

      const wordsY = currentY - rowHeight;
      const answersY = wordsY - rowHeight;

      for (let i = 0; i < 20; i += 1) {
        const x = margin + i * cellWidth;
        page.drawRectangle({
          x,
          y: wordsY,
          width: cellWidth,
          height: rowHeight,
          borderColor: rgb(0.7, 0.7, 0.7),
          borderWidth: 0.5
        });
        page.drawRectangle({
          x,
          y: answersY,
          width: cellWidth,
          height: rowHeight,
          borderColor: rgb(0.7, 0.7, 0.7),
          borderWidth: 0.5
        });

        const response = list.responses.find((resp) => resp.item_index === i + 1);
        const word = response?.correct_word ?? '';
        drawCenteredText(page, word, x, wordsY, cellWidth, rowHeight, wordSize);
        if (response?.is_correct === 1) {
          const centerX = x + cellWidth / 2;
          const centerY = answersY + rowHeight / 2;
          const radius = Math.min(cellWidth, rowHeight) * 0.3;
          page.drawCircle({
            x: centerX,
            y: centerY,
            size: radius,
            borderColor: rgb(0, 0, 0),
            borderWidth: 1
          });
        } else if (response?.is_correct === 0) {
          const padding = Math.min(cellWidth, rowHeight) * 0.2;
          const x1 = x + padding;
          const x2 = x + cellWidth - padding;
          const y1 = answersY + padding;
          const y2 = answersY + rowHeight - padding;
          page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1 });
          page.drawLine({ start: { x: x1, y: y2 }, end: { x: x2, y: y1 }, thickness: 1 });
        }
      }

      currentY = answersY - blockGap;
    }
  }

  return pdfDoc.save();
}

import { PDFDocument, PageSizes, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { PdfPayload } from '../shared/types.js';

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
  const page2 = pdfDoc.addPage([pageWidth, pageHeight]);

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

  const colGap = 16;
  const colWidth = (pageWidth - margin * 2 - colGap) / 2;
  const topY = pageHeight - margin;
  let currentX = margin;
  let currentY = topY;

  const headingSize = 10;
  const bodySize = 9;
  const lineHeight = 12;

  for (const block of payload.tests) {
    const rows = block.responses.length;
    const blockHeight =
      lineHeight * 2 +
      lineHeight +
      rows * lineHeight +
      lineHeight;

    if (currentY - blockHeight < margin) {
      if (currentX === margin) {
        currentX = margin + colWidth + colGap;
        currentY = topY;
      } else {
        break;
      }
    }

    page2.drawText(
      `Set ${block.set_no} / 表${block.list_no}  dB:${block.db_level ?? '-'}  ${
        block.aided === 1 ? '装用' : block.aided === 0 ? '非装用' : '未設定'
      }  正答率:${block.percent}% (${block.correct_count}/20)`,
      {
        x: currentX,
        y: currentY,
        size: headingSize,
        font
      }
    );

    currentY -= lineHeight;
    page2.drawText('No.', { x: currentX, y: currentY, size: bodySize, font });
    page2.drawText('正答語', { x: currentX + 30, y: currentY, size: bodySize, font });
    page2.drawText('入力', { x: currentX + colWidth - 30, y: currentY, size: bodySize, font });
    currentY -= lineHeight;

    for (const response of block.responses) {
      page2.drawText(String(response.item_index), {
        x: currentX,
        y: currentY,
        size: bodySize,
        font
      });
      page2.drawText(response.correct_word, {
        x: currentX + 30,
        y: currentY,
        size: bodySize,
        font
      });
      page2.drawText(response.is_correct === 1 ? '○' : '×', {
        x: currentX + colWidth - 30,
        y: currentY,
        size: bodySize,
        font
      });
      currentY -= lineHeight;
    }

    page2.drawLine({
      start: { x: currentX, y: currentY + lineHeight / 2 },
      end: { x: currentX + colWidth, y: currentY + lineHeight / 2 },
      thickness: 0.5,
      color: rgb(0.8, 0.8, 0.8)
    });

    currentY -= lineHeight;
  }

  return pdfDoc.save();
}

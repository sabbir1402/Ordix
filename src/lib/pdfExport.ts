import { jsPDF } from 'jspdf';
import {
  formatTimestamp,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PROOF_STATUS_LABELS,
} from './calculations';
import { sanitizeLogoUrl } from './validation';
import type { Business, Order, Payment } from '../types/oms';

function pdfMoney(amount: number, symbol: string, currencyCode: string): string {
  const num = (Number(amount) || 0).toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  // Built-in PDF Helvetica lacks the Bengali Taka glyph (৳); use currency code cleanly if non-ASCII
  const safePrefix = /^[\x20-\x7E]+$/.test(symbol) ? symbol : `${currencyCode || 'BDT'} `;
  return `${safePrefix}${num}`;
}

async function resolveLogoDataUrl(rawUrl?: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' | 'WEBP' } | null> {
  const safe = sanitizeLogoUrl(rawUrl);
  if (!safe) return null;

  if (safe.startsWith('data:image/')) {
    const fmt = safe.includes('image/jpeg') || safe.includes('image/jpg')
      ? 'JPEG'
      : safe.includes('image/webp')
      ? 'WEBP'
      : 'PNG';
    return { dataUrl: safe, format: fmt };
  }

  try {
    const res = await fetch(safe, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('read failed'));
      reader.readAsDataURL(blob);
    });
    const fmt = blob.type.includes('jpeg') || blob.type.includes('jpg')
      ? 'JPEG'
      : blob.type.includes('webp')
      ? 'WEBP'
      : 'PNG';
    return { dataUrl, format: fmt };
  } catch {
    return null;
  }
}

export async function exportOrderPdf(params: {
  order: Order;
  business: Business;
  payments: Payment[];
  mode: 'invoice' | 'ticket';
  includeFinancials: boolean;
}): Promise<string> {
  const { order, business, payments, mode, includeFinancials } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentW = pageW - margin * 2;
  const symbol = business.currencySymbol || '৳';
  const currency = business.currency || 'BDT';
  const showMoney = mode === 'invoice' && includeFinancials;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - margin) {
      doc.addPage();
      y = margin;
    }
  };

  let y = margin;

  // Header Accent Bar
  doc.setFillColor(29, 78, 216); // Cobalt Blue #1D4ED8
  doc.rect(0, 0, pageW, 6, 'F');

  // Optional Brand Logo
  let textStartX = margin;
  const logo = await resolveLogoDataUrl(business.logoUrl);
  if (logo) {
    try {
      doc.addImage(logo.dataUrl, logo.format, margin, y, 42, 42, undefined, 'FAST');
      textStartX = margin + 54;
    } catch {
      textStartX = margin;
    }
  }

  // Brand Name & Contact Info (Left)
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(business.name || 'FlexiLedger OMS', textStartX, y + 16);

  let brandLineY = y + 30;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);

  if (business.tagline) {
    doc.text(business.tagline, textStartX, brandLineY);
    brandLineY += 12;
  }
  const contactParts = [business.address, business.phone, business.email].filter(Boolean);
  if (contactParts.length > 0) {
    const wrappedContact = doc.splitTextToSize(contactParts.join('  |  '), 290);
    doc.text(wrappedContact, textStartX, brandLineY);
    brandLineY += wrappedContact.length * 11;
  }
  if (business.taxRegNo) {
    doc.text(`BIN / Tax Reg: ${business.taxRegNo}`, textStartX, brandLineY);
    brandLineY += 11;
  }

  // Document Type & Order Code (Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(29, 78, 216);
  doc.text(mode === 'invoice' ? 'OFFICIAL INVOICE' : 'PRODUCTION JOB TICKET', pageW - margin, y + 10, {
    align: 'right',
  });

  doc.setFont('courier', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(order.orderCode, pageW - margin, y + 28, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Stage: ${order.workflowStage}`, pageW - margin, y + 42, { align: 'right' });
  if (order.estimatedDeliveryDate) {
    doc.text(`Est. Delivery: ${order.estimatedDeliveryDate}`, pageW - margin, y + 54, { align: 'right' });
  }

  y = Math.max(brandLineY, y + 66) + 12;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Customer & Job Summary Boxes
  const colW = (contentW - 18) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CUSTOMER DETAILS', margin, y);
  doc.text('JOB SUMMARY', margin + colW + 18, y);

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(order.customerName, margin, y);
  doc.text(doc.splitTextToSize(order.jobTitle, colW)[0] || order.jobTitle, margin + colW + 18, y);

  let leftY = y + 13;
  let rightY = y + 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);

  if (order.customerPhone) {
    doc.text(order.customerPhone, margin, leftY);
    leftY += 12;
  }
  if (order.customerAddress) {
    const addrLines = doc.splitTextToSize(order.customerAddress, colW);
    doc.text(addrLines, margin, leftY);
    leftY += addrLines.length * 11;
  }

  doc.text(
    `Proof Status: ${order.proofStatus ? PROOF_STATUS_LABELS[order.proofStatus] : 'N/A'}`,
    margin + colW + 18,
    rightY
  );
  rightY += 12;
  if (order.assignedToName) {
    doc.text(`Assigned To: ${order.assignedToName}`, margin + colW + 18, rightY);
    rightY += 12;
  }

  y = Math.max(leftY, rightY) + 18;

  // Compact Payment Summary Strip (visible on both Invoice and Job Ticket when financials are allowed)
  if (includeFinancials) {
    ensureSpace(50);
    const methodsSummary =
      payments.length > 0
        ? Array.from(new Set(payments.map((p) => PAYMENT_METHOD_LABELS[p.method]))).join(', ')
        : '—';
    const statusText =
      order.paymentStatus === 'paid'
        ? 'Full Paid'
        : order.paymentStatus === 'partial'
        ? 'Partial'
        : PAYMENT_STATUS_LABELS[order.paymentStatus];
    const items = [
      { label: 'TOTAL AMOUNT', value: pdfMoney(order.totalAmount, symbol, currency), rgb: [15, 23, 42] as [number, number, number] },
      { label: 'ADVANCE PAID', value: pdfMoney(order.paidAmount, symbol, currency), rgb: [21, 128, 61] as [number, number, number] },
      { label: 'REMAINING DUE', value: pdfMoney(order.dueAmount, symbol, currency), rgb: [180, 83, 9] as [number, number, number] },
      { label: 'PAYMENT METHOD', value: methodsSummary, rgb: [15, 23, 42] as [number, number, number] },
      {
        label: 'STATUS',
        value: statusText,
        rgb:
          order.paymentStatus === 'paid'
            ? ([21, 128, 61] as [number, number, number])
            : order.paymentStatus === 'partial'
            ? ([180, 83, 9] as [number, number, number])
            : ([185, 28, 28] as [number, number, number]),
      },
    ];
    const boxW = contentW / items.length;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentW, 38, 'FD');
    items.forEach((item, idx) => {
      const ix = margin + idx * boxW + 8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, ix, y + 13);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(item.rgb[0], item.rgb[1], item.rgb[2]);
      doc.text(doc.splitTextToSize(item.value, boxW - 14)[0] || item.value, ix, y + 27);
    });
    y += 50;
  }

  // Specifications Grid
  if (business.customFields.length > 0) {
    ensureSpace(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('TECHNICAL SPECIFICATIONS', margin, y);
    y += 10;

    const specCols = 2;
    const specBoxW = contentW / specCols;
    const rowH = 30;

    business.customFields.forEach((field, idx) => {
      const col = idx % specCols;
      if (col === 0 && idx > 0) y += rowH;
      if (col === 0) ensureSpace(rowH + 10);

      const x = margin + col * specBoxW;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(x, y, specBoxW, rowH, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(field.label, x + 8, y + 11);

      const raw = order.customFields?.[field.key];
      const valText = Array.isArray(raw)
        ? raw.join(', ') || 'None'
        : raw !== undefined && raw !== ''
        ? `${String(raw)}${field.unit ? ` ${field.unit}` : ''}`
        : '—';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(doc.splitTextToSize(valText, specBoxW - 16)[0] || valText, x + 8, y + 23);
    });
    y += rowH + 18;
  }

  // Notes
  if (order.notes) {
    ensureSpace(50);
    const noteLines = doc.splitTextToSize(order.notes, contentW - 16);
    const boxH = 24 + noteLines.length * 11;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentW, boxH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('PRODUCTION NOTES', margin + 8, y + 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(noteLines, margin + 8, y + 24);
    y += boxH + 18;
  }

  // Financial Breakdown & Payment Ledger
  if (showMoney) {
    ensureSpace(160);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageW - margin, y);
    y += 18;

    const cost = order.costBreakdown;
    const labels = business.pricingRules.chargeLabels;

    // Left: Payment History Table
    const payTableW = contentW * 0.56;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('PAYMENT HISTORY', margin, y);

    let payY = y + 12;
    if (payments.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(148, 163, 184);
      doc.text('No installment payments recorded yet.', margin, payY + 6);
    } else {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, payY, payTableW, 18, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Date', margin + 6, payY + 12);
      doc.text('Method', margin + 100, payY + 12);
      doc.text('Txn ID', margin + 165, payY + 12);
      doc.text('Amount', margin + payTableW - 6, payY + 12, { align: 'right' });
      payY += 18;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      payments.slice(0, 12).forEach((p) => {
        doc.setDrawColor(241, 245, 249);
        doc.line(margin, payY + 16, margin + payTableW, payY + 16);
        doc.setTextColor(51, 65, 85);
        doc.text(formatTimestamp(p.createdAt).split(',')[0] || '—', margin + 6, payY + 11);
        doc.text(PAYMENT_METHOD_LABELS[p.method], margin + 100, payY + 11);
        doc.text((p.transactionId || '—').slice(0, 16), margin + 165, payY + 11);
        doc.setTextColor(15, 23, 42);
        doc.text(pdfMoney(p.amount, symbol, currency), margin + payTableW - 6, payY + 11, {
          align: 'right',
        });
        payY += 17;
      });
    }

    // Right: Cost Breakdown Summary
    const sumX = margin + payTableW + 22;
    const sumW = contentW - payTableW - 22;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('COST BREAKDOWN', sumX, y);

    let sumY = y + 14;
    const drawSumRow = (label: string, val: string, bold = false, rgb: [number, number, number] = [51, 65, 85]) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 9.5 : 8.5);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text(label, sumX, sumY);
      doc.text(val, sumX + sumW, sumY, { align: 'right' });
      sumY += bold ? 16 : 13;
    };

    if (cost) {
      drawSumRow(labels.designCharge, pdfMoney(cost.designCharge, symbol, currency));
      drawSumRow(labels.plateSetupCharge, pdfMoney(cost.plateSetupCharge, symbol, currency));
      drawSumRow(labels.printMaterialCost, pdfMoney(cost.printMaterialCost, symbol, currency));
      drawSumRow(labels.finishingCost, pdfMoney(cost.finishingCost, symbol, currency));
      drawSumRow(labels.deliveryCharge, pdfMoney(cost.deliveryCharge, symbol, currency));
      drawSumRow('Discount', `-${pdfMoney(cost.discount, symbol, currency)}`, false, [185, 28, 28]);
    }

    doc.setDrawColor(203, 213, 225);
    doc.line(sumX, sumY - 6, sumX + sumW, sumY - 6);
    sumY += 6;
    drawSumRow('Total Amount', pdfMoney(order.totalAmount, symbol, currency), true, [15, 23, 42]);
    drawSumRow('Paid Amount', pdfMoney(order.paidAmount, symbol, currency), false, [21, 128, 61]);
    drawSumRow(
      `Due (${PAYMENT_STATUS_LABELS[order.paymentStatus]})`,
      pdfMoney(order.dueAmount, symbol, currency),
      true,
      order.paymentStatus === 'paid' ? [21, 128, 61] : [180, 83, 9]
    );
  }

  // Footer
  const footerY = pageH - 28;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 12, pageW - margin, footerY - 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated by ${business.name} · Powered by FlexiLedger OMS · ${new Date().toLocaleString()}`,
    margin,
    footerY
  );
  doc.text(`${order.orderCode}`, pageW - margin, footerY, { align: 'right' });

  const cleanCode = order.orderCode.replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${cleanCode || 'order'}-${mode}.pdf`;
  doc.save(filename);
  return filename;
}

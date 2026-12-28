import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  applyNormalizedExportMetrics,
  ensureSubtreeFontsLoaded,
  getCachedFontEmbedCss,
} from './exportFonts';

function waitForImages(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  return Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => {
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(done, 4000);
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        })
    )
  ).then(() => undefined);
}

const A4_DPI_SCALE = 3.125; // 794x1123 CSS px @ 96 DPI * 3.125 = 2481x3509 px (exact 300 DPI A4)

async function capturePageDataUrl(node: HTMLElement, pixelRatio = A4_DPI_SCALE): Promise<string> {
  await ensureSubtreeFontsLoaded(node);
  await waitForImages(node);

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = '794px';
  wrapper.style.height = '1123px';
  wrapper.style.margin = '0';
  wrapper.style.padding = '0';
  wrapper.style.background = '#ffffff';
  wrapper.style.zIndex = '-1';
  wrapper.style.pointerEvents = 'none';

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.style.boxShadow = 'none';
  clone.style.borderRadius = '0';
  clone.style.border = 'none';
  clone.style.outline = 'none';
  clone.style.boxSizing = 'border-box';
  clone.style.width = '794px';
  clone.style.height = '1123px';
  clone.style.margin = '0';
  applyNormalizedExportMetrics(clone);

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    await waitForImages(clone);
    const fontEmbedCSS = await getCachedFontEmbedCss(clone);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    return await toPng(clone, {
      width: 794,
      height: 1123,
      pixelRatio,
      cacheBust: false,
      backgroundColor: '#ffffff',
      skipAutoScale: true,
      ...(fontEmbedCSS ? { fontEmbedCSS } : {}),
    });
  } finally {
    document.body.removeChild(wrapper);
  }
}

async function buildPdfDocument(pageElements: HTMLElement[]): Promise<jsPDF> {
  if (!pageElements.length) {
    throw new Error('No bill page found to export.');
  }

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = 210;
  const pageHeightMm = 297;

  for (let i = 0; i < pageElements.length; i++) {
    const dataUrl = await capturePageDataUrl(pageElements[i], A4_DPI_SCALE);
    if (i > 0) {
      pdf.addPage('a4', 'portrait');
    }
    pdf.addImage(dataUrl, 'PNG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
  }

  return pdf;
}

function normalizePdfFilename(filename: string): string {
  const safeName = filename.replace(/[^a-zA-Z0-9_\-.]/g, '_') || 'Assam-Net-Solutions-Bill';
  return safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`;
}

/**
 * Exports all rendered `.a4-export-page` nodes to a crisp multi-page A4 PDF (210mm x 297mm).
 * Uses `html-to-image` (SVG foreignObject) so Tailwind v4 oklch(), exact gradients,
 * web fonts, and high-res header/footer artwork render without corruption.
 */
export async function exportPagesToPdf(
  pageElements: HTMLElement[],
  filename: string
): Promise<void> {
  const pdf = await buildPdfDocument(pageElements);
  pdf.save(normalizePdfFilename(filename));
}

export async function exportPagesToPdfBlob(
  pageElements: HTMLElement[],
  filename: string
): Promise<{ blob: Blob; file: File; filename: string }> {
  const pdf = await buildPdfDocument(pageElements);
  const finalName = normalizePdfFilename(filename);
  const blob = pdf.output('blob');
  const file = new File([blob], finalName, { type: 'application/pdf' });
  return { blob, file, filename: finalName };
}

export function buildWhatsAppShareUrl(params: {
  phone?: string;
  businessName: string;
  billNumber: string;
  billDate: string;
  customerName?: string;
  amountLabel: string;
  paymentStatus?: string;
  upiId?: string;
}): string {
  const digits = String(params.phone || '').replace(/\D/g, '');
  let normalizedPhone = '';
  if (digits.length === 10) {
    normalizedPhone = `91${digits}`;
  } else if (digits.length >= 11 && digits.length <= 15) {
    normalizedPhone = digits;
  }

  const lines = [
    `Hello${params.customerName ? ` ${params.customerName.split('\n')[0].trim()}` : ''},`,
    `Please find your bill from *${params.businessName || 'Assam Net Solutions'}*.`,
    `Bill No.: *${params.billNumber}*`,
    `Date: ${params.billDate}`,
    `Amount: *${params.amountLabel}*`,
  ];
  if (params.paymentStatus) {
    const label =
      params.paymentStatus === 'paid'
        ? 'Paid'
        : params.paymentStatus === 'partial'
          ? 'Partially Paid'
          : 'Unpaid';
    lines.push(`Status: ${label}`);
  }
  if (params.upiId && params.paymentStatus !== 'paid') {
    lines.push(`UPI ID: ${params.upiId}`);
  }
  lines.push('', 'Thank you for your business!');

  const text = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

export function buildWhatsAppReceiptShareUrl(params: {
  phone?: string;
  businessName: string;
  receiptNumber: string;
  receiptDate: string;
  receivedFrom?: string;
  amountLabel: string;
  paymentModeLabel: string;
  referenceNo?: string;
  linkedBillNumber?: string;
}): string {
  const digits = String(params.phone || '').replace(/\D/g, '');
  let normalizedPhone = '';
  if (digits.length === 10) {
    normalizedPhone = `91${digits}`;
  } else if (digits.length >= 11 && digits.length <= 15) {
    normalizedPhone = digits;
  }

  const lines = [
    `Hello${params.receivedFrom ? ` ${params.receivedFrom.split('\n')[0].trim()}` : ''},`,
    `Thank you for your payment to *${params.businessName || 'Assam Net Solutions'}*.`,
    `Receipt No.: *${params.receiptNumber}*`,
    `Date: ${params.receiptDate}`,
    `Amount Received: *${params.amountLabel}*`,
    `Payment Mode: ${params.paymentModeLabel}`,
  ];
  if (params.referenceNo?.trim()) {
    lines.push(`Ref. / UTR: ${params.referenceNo.trim()}`);
  }
  if (params.linkedBillNumber?.trim()) {
    lines.push(`Against Bill No.: ${params.linkedBillNumber.trim()}`);
  }
  lines.push('', 'Payment acknowledged with thanks!');

  const text = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

export function buildWhatsAppDueReminderUrl(params: {
  phone?: string;
  businessName: string;
  customerName: string;
  balanceLabel: string;
  pendingBillNumbers: string[];
  upiId?: string;
}): string {
  const digits = String(params.phone || '').replace(/\D/g, '');
  let normalizedPhone = '';
  if (digits.length === 10) {
    normalizedPhone = `91${digits}`;
  } else if (digits.length >= 11 && digits.length <= 15) {
    normalizedPhone = digits;
  }

  const lines = [
    `Hello ${params.customerName.split('\n')[0].trim()},`,
    `This is a polite payment reminder from *${params.businessName || 'Assam Net Solutions'}*.`,
    `Pending Balance Due: *${params.balanceLabel}*`,
  ];
  if (params.pendingBillNumbers.length > 0) {
    lines.push(`Pending Bill(s): ${params.pendingBillNumbers.slice(0, 6).join(', ')}`);
  }
  if (params.upiId?.trim()) {
    lines.push(`Pay via UPI: ${params.upiId.trim()}`);
  }
  lines.push('', 'Please let us know once paid. Thank you!');

  const text = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

/**
 * Prints rendered `.a4-export-page` nodes through a dedicated isolated A4 iframe
 * so preview zoom transforms, flex layouts, and mobile pane visibility never break print.
 * Falls back cleanly to native `window.print()` if iframe printing throws.
 */
export async function printPagesReliably(
  pageElements: HTMLElement[],
  title: string
): Promise<'iframe' | 'native' | 'blocked'> {
  if (!pageElements.length) {
    window.print();
    return 'native';
  }

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const dataUrls: string[] = [];
  for (const el of pageElements) {
    dataUrls.push(await capturePageDataUrl(el, A4_DPI_SCALE));
  }

  const userActivation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (userActivation && !userActivation.isActive) {
    window.print();
    return 'blocked';
  }

  return new Promise<'iframe' | 'native' | 'blocked'>((resolve) => {
    const existing = document.getElementById('__a4_direct_print_iframe__');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = '__a4_direct_print_iframe__';
    iframe.style.position = 'fixed';
    iframe.style.left = '-12000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = '297mm';
    iframe.style.opacity = '1';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');

    const removeIframeSoon = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    };

    const safeTitle = (title || 'Business Billing Document')
      .replace(/[<>&"'`\r\n]/g, '')
      .trim()
      .slice(0, 120) || 'Business Billing Document';

    const PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
    const safeDataUrls = dataUrls.filter((url) => PNG_DATA_URL_RE.test(url));

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow || safeDataUrls.length === 0) {
      iframe.remove();
      window.print();
      resolve('native');
      return;
    }

    doc.title = safeTitle;
    const head = doc.head || doc.getElementsByTagName('head')[0];
    if (head) {
      head.replaceChildren();
      const meta = doc.createElement('meta');
      meta.setAttribute('charset', 'utf-8');
      head.appendChild(meta);
      const titleEl = doc.createElement('title');
      titleEl.textContent = safeTitle;
      head.appendChild(titleEl);
      const style = doc.createElement('style');
      style.textContent = [
        '@page { size: A4 portrait; margin: 0; }',
        'html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
        '.sheet { width: 210mm; height: 297mm; margin: 0; padding: 0; page-break-after: always; break-after: page; overflow: hidden; }',
        '.sheet:last-child { page-break-after: auto; break-after: auto; }',
        'img { width: 210mm; height: 297mm; display: block; object-fit: fill; }',
      ].join('\n');
      head.appendChild(style);
    }

    const body = doc.body;
    body.replaceChildren();
    safeDataUrls.forEach((url, idx) => {
      const sheet = doc.createElement('div');
      sheet.className = 'sheet';
      const img = doc.createElement('img');
      img.src = url;
      img.alt = `Page ${idx + 1}`;
      sheet.appendChild(img);
      body.appendChild(sheet);
    });

    let printed = false;
    let readyTimer: number | null = null;
    let safety = 0;

    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      window.clearTimeout(safety);
      if (readyTimer !== null) {
        window.clearTimeout(readyTimer);
        readyTimer = null;
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          try {
            iframe.contentWindow?.addEventListener('afterprint', removeIframeSoon, { once: true });
            window.setTimeout(() => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }, 60000);
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            resolve('iframe');
          } catch {
            if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            window.print();
            resolve('native');
          }
        })
      );
    };

    const imgs = Array.from(doc.querySelectorAll('img'));
    if (!imgs.length) {
      readyTimer = window.setTimeout(triggerPrint, 80);
      return;
    }

    let pending = imgs.length;
    const doneOne = () => {
      pending -= 1;
      if (pending <= 0) {
        window.clearTimeout(safety);
        if (readyTimer === null && !printed) {
          readyTimer = window.setTimeout(triggerPrint, 80);
        }
      }
    };
    safety = window.setTimeout(triggerPrint, 2500);
    imgs.forEach((img) => {
      if (img.complete && img.naturalWidth > 0) {
        doneOne();
      } else {
        img.addEventListener('load', doneOne, { once: true });
        img.addEventListener('error', doneOne, { once: true });
      }
    });
  });
}

import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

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

async function capturePageDataUrl(node: HTMLElement, pixelRatio = 2.5): Promise<string> {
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

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    await waitForImages(clone);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    return await toPng(clone, {
      width: 794,
      height: 1123,
      pixelRatio,
      cacheBust: false,
      backgroundColor: '#ffffff',
      skipAutoScale: true,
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
    const dataUrl = await capturePageDataUrl(pageElements[i], 2.5);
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

/**
 * Prints rendered `.a4-export-page` nodes through a dedicated isolated A4 iframe
 * so preview zoom transforms, flex layouts, and mobile pane visibility never break print.
 * Falls back cleanly to native `window.print()` if iframe printing throws.
 */
export async function printPagesReliably(
  pageElements: HTMLElement[],
  title: string
): Promise<'iframe' | 'native'> {
  if (!pageElements.length) {
    window.print();
    return 'native';
  }

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const dataUrls: string[] = [];
  for (const el of pageElements) {
    dataUrls.push(await capturePageDataUrl(el, 2.2));
  }

  return new Promise<'iframe' | 'native'>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');

    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    };

    const safeTitle = (title || 'Assam Net Solutions Bill').replace(/[<>&"]/g, '');
    const pagesHtml = dataUrls
      .map(
        (url, idx) =>
          `<div class="sheet"><img src="${url}" alt="Page ${idx + 1}" /></div>`
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .sheet {
      width: 210mm;
      height: 297mm;
      margin: 0;
      padding: 0;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    img { width: 210mm; height: 297mm; display: block; object-fit: fill; }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`;

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      cleanup();
      window.print();
      resolve('native');
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        cleanup();
        resolve('iframe');
      } catch {
        cleanup();
        window.print();
        resolve('native');
      }
    };

    const imgs = Array.from(doc.querySelectorAll('img'));
    if (!imgs.length) {
      window.setTimeout(triggerPrint, 80);
      return;
    }

    let pending = imgs.length;
    const doneOne = () => {
      pending -= 1;
      if (pending <= 0) {
        window.setTimeout(triggerPrint, 120);
      }
    };
    const safety = window.setTimeout(triggerPrint, 2500);
    imgs.forEach((img) => {
      if (img.complete && img.naturalWidth > 0) {
        doneOne();
      } else {
        img.addEventListener(
          'load',
          () => {
            window.clearTimeout(safety);
            doneOne();
          },
          { once: true }
        );
        img.addEventListener('error', doneOne, { once: true });
      }
    });
  });
}

import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { EnvelopeSizeSpec } from './envelopeConfig';

const PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

function sanitizeFilename(base: string, ext: string): string {
  const cleaned = String(base || 'Envelope')
    .replace(/[^a-zA-Z0-9_\-.]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  const finalBase = cleaned || 'Envelope';
  return finalBase.endsWith(ext) ? finalBase : `${finalBase}${ext}`;
}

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

/**
 * Captures an unscaled offscreen envelope canvas at print-ready resolution (~240-300 DPI).
 */
export async function captureEnvelopePng(
  node: HTMLElement,
  size: EnvelopeSizeSpec,
  pixelRatio = 2.5
): Promise<string> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  await waitForImages(node);

  const renderWidth = size.widthPx;
  const renderHeight = size.heightPx;

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-14000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${renderWidth}px`;
  wrapper.style.height = `${renderHeight}px`;
  wrapper.style.margin = '0';
  wrapper.style.padding = '0';
  wrapper.style.background = '#ffffff';
  wrapper.style.zIndex = '-1';
  wrapper.style.pointerEvents = 'none';

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.style.boxShadow = 'none';
  clone.style.borderRadius = '0';
  clone.style.outline = 'none';
  clone.style.width = `${renderWidth}px`;
  clone.style.height = `${renderHeight}px`;
  clone.style.margin = '0';

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    await waitForImages(clone);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const dataUrl = await toPng(clone, {
      width: renderWidth,
      height: renderHeight,
      pixelRatio,
      cacheBust: false,
      backgroundColor: '#ffffff',
      skipAutoScale: true,
    });
    if (!PNG_DATA_URL_RE.test(dataUrl)) {
      throw new Error('Generated envelope image was invalid.');
    }
    return dataUrl;
  } finally {
    document.body.removeChild(wrapper);
  }
}

export async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File> {
  if (!PNG_DATA_URL_RE.test(dataUrl)) {
    throw new Error('Invalid PNG image data.');
  }
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], sanitizeFilename(filename, '.png'), { type: 'image/png' });
}

export async function downloadEnvelopePng(
  node: HTMLElement,
  size: EnvelopeSizeSpec,
  filenameBase: string
): Promise<string> {
  const dataUrl = await captureEnvelopePng(node, size, 2.5);
  const file = await dataUrlToPngFile(dataUrl, `${filenameBase}-${size.shortLabel}`);
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return file.name;
}

export async function exportEnvelopePdf(
  node: HTMLElement,
  size: EnvelopeSizeSpec,
  filenameBase: string
): Promise<string> {
  // Keep pixelRatio slightly lower on extra-large C4 so PDF stays lightweight and snappy
  const ratio = size.id === 'c4' ? 2.0 : 2.5;
  const dataUrl = await captureEnvelopePng(node, size, ratio);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [size.widthMm, size.heightMm],
    compress: true,
  });

  pdf.addImage(dataUrl, 'PNG', 0, 0, size.widthMm, size.heightMm, undefined, 'FAST');
  const filename = sanitizeFilename(`${filenameBase}-${size.shortLabel}`, '.pdf');
  pdf.save(filename);
  return filename;
}

function triggerNativeEnvelopeFallbackPrint(size: EnvelopeSizeSpec): 'native' | 'blocked' {
  const existingStyle = document.getElementById('__envelope_print_page_css__');
  if (existingStyle) existingStyle.remove();

  const styleEl = document.createElement('style');
  styleEl.id = '__envelope_print_page_css__';
  styleEl.textContent = `@page { size: ${size.widthMm}mm ${size.heightMm}mm !important; margin: 0 !important; }`;
  document.head.appendChild(styleEl);
  document.body.classList.add('printing-envelope');

  const cleanup = () => {
    document.body.classList.remove('printing-envelope');
    const injected = document.getElementById('__envelope_print_page_css__');
    if (injected) injected.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup, { once: true });
  window.setTimeout(cleanup, 15000);

  const userActivation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (userActivation && !userActivation.isActive) {
    window.print();
    return 'blocked';
  }
  window.print();
  return 'native';
}

/**
 * Direct print on actual physical envelope size inside an isolated iframe built strictly with DOM APIs.
 * Uses full-size offscreen positioning (never opacity:0 or 1x1) so browsers always composite the print sheet,
 * and falls back cleanly to native window.print() / blocked notification if iframe printing is suppressed.
 */
export async function printEnvelopeDirectly(
  node: HTMLElement,
  size: EnvelopeSizeSpec,
  title: string
): Promise<'iframe' | 'native' | 'blocked'> {
  let dataUrl = '';
  try {
    const ratio = size.id === 'c4' ? 2.0 : 2.2;
    dataUrl = await captureEnvelopePng(node, size, ratio);
  } catch {
    return triggerNativeEnvelopeFallbackPrint(size);
  }

  const existing = document.getElementById('__envelope_direct_print_iframe__');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = '__envelope_direct_print_iframe__';
  iframe.setAttribute('aria-hidden', 'true');
  // Offscreen full-size & full-opacity so print compositors never emit a blank page
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = `${size.widthMm}mm`;
  iframe.style.height = `${size.heightMm}mm`;
  iframe.style.opacity = '1';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return triggerNativeEnvelopeFallbackPrint(size);
  }

  const safeTitle =
    String(title || `Envelope ${size.name}`)
      .replace(/[<>&"'`\r\n]/g, '')
      .trim()
      .slice(0, 120) || 'Envelope Print';

  try {
    doc.open();
    doc.close();
  } catch {
    // Ignore if browser disallows explicit open/close on blank frame
  }

  doc.title = safeTitle;
  const head = doc.head || doc.createElement('head');
  if (!doc.head && doc.documentElement) doc.documentElement.prepend(head);

  const metaEl = doc.createElement('meta');
  metaEl.setAttribute('charset', 'utf-8');
  const titleEl = doc.createElement('title');
  titleEl.textContent = safeTitle;
  const styleEl = doc.createElement('style');
  styleEl.textContent = `
    @page { size: ${size.widthMm}mm ${size.heightMm}mm; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${size.widthMm}mm;
      height: ${size.heightMm}mm;
      margin: 0;
      padding: 0;
      background: #ffffff;
      overflow: hidden;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .env-sheet {
      width: ${size.widthMm}mm;
      height: ${size.heightMm}mm;
      margin: 0;
      padding: 0;
      overflow: hidden;
      background: #ffffff;
    }
    .env-sheet img {
      display: block;
      width: ${size.widthMm}mm;
      height: ${size.heightMm}mm;
      object-fit: fill;
    }
  `;
  head.replaceChildren(metaEl, titleEl, styleEl);

  const body = doc.body || doc.createElement('body');
  if (!doc.body && doc.documentElement) doc.documentElement.appendChild(body);

  const sheetEl = doc.createElement('div');
  sheetEl.className = 'env-sheet';
  const img = doc.createElement('img');
  img.src = dataUrl;
  img.alt = safeTitle;
  sheetEl.appendChild(img);
  body.replaceChildren(sheetEl);

  if (typeof img.decode === 'function') {
    await img.decode().catch(() => undefined);
  } else {
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safety);
        resolve();
      };
      const safety = window.setTimeout(finish, 1500);
      if (img.complete && img.naturalWidth > 0) finish();
      else {
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
      }
    });
  }

  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  const cleanupIframe = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.remove();
    }, 1000);
  };

  const userActivation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (userActivation && !userActivation.isActive) {
    iframe.remove();
    return triggerNativeEnvelopeFallbackPrint(size);
  }

  try {
    let afterPrintFired = false;
    iframe.contentWindow.addEventListener(
      'afterprint',
      () => {
        afterPrintFired = true;
        cleanupIframe();
      },
      { once: true }
    );
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.remove();
    }, 60000);

    const startMs = performance.now();
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    const elapsedMs = performance.now() - startMs;

    // On desktop Chromium/Edge, a blocked child-iframe print returns synchronously in a few ms without firing afterprint
    if (!afterPrintFired && elapsedMs < 15 && userActivation && !userActivation.isActive) {
      iframe.remove();
      return triggerNativeEnvelopeFallbackPrint(size);
    }
    return 'iframe';
  } catch {
    iframe.remove();
    return triggerNativeEnvelopeFallbackPrint(size);
  }
}

export async function shareEnvelopeViaWhatsApp(
  node: HTMLElement,
  size: EnvelopeSizeSpec,
  filenameBase: string,
  title: string,
  summaryText: string
): Promise<{ status: 'shared' | 'downloaded'; filename: string }> {
  const dataUrl = await captureEnvelopePng(node, size, 2.2);
  const file = await dataUrlToPngFile(dataUrl, `${filenameBase}-${size.shortLabel}`);

  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title,
        text: summaryText,
      });
      return { status: 'shared', filename: file.name };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
    }
  }

  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { status: 'downloaded', filename: file.name };
}

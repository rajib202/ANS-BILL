import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  CardCutGuideMode,
  CardPrintOrientation,
  CardSheetSideMode,
} from '../types/billing';
import {
  applyNormalizedExportMetrics,
  ensureSubtreeFontsLoaded,
  getCachedFontEmbedCss,
} from './exportFonts';

// Logical canvas size for a 3.5" x 2.0" visiting card (504 x 288 -> 1.75:1)
export const CARD_RENDER_WIDTH = 504;
export const CARD_RENDER_HEIGHT = 288;

// Native aspect-true canvas size for corner-to-corner 18" x 12" (5x5 -> 3.6" x 2.4" per card -> 1.50:1)
export const SHEET_CARD_RENDER_WIDTH = 540;
export const SHEET_CARD_RENDER_HEIGHT = 360;

// Exact 450 DPI capture scales:
// - Single card 3.5" x 2.0" @ 504x288 => 3.125x = 1575 x 900 px (450.0 DPI)
// - 25-Up cell  3.6" x 2.4" @ 540x360 => 3.000x = 1620 x 1080 px (450.0 DPI)
export const SINGLE_CARD_DPI = 450;
export const SINGLE_CARD_DPI_SCALE = 3.125;
export const SHEET_CARD_DPI_SCALE = 3.0;

const PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

function sanitizeFilename(base: string, ext: string): string {
  const cleaned = String(base || 'Business-Card')
    .replace(/[^a-zA-Z0-9_\-.]/g, '_')
    .slice(0, 80);
  const finalBase = cleaned || 'Business-Card';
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
 * Detects real geometric overflows or sibling bounding-box collisions inside cloned card zones
 * right before capture so multi-line service items and contacts never overlap in single or 25-up PDFs.
 */
function hasZoneOverflowOrCollision(clone: HTMLElement): boolean {
  const checkPairs = (items: HTMLElement[]): boolean => {
    for (let i = 0; i < items.length; i++) {
      const rA = items[i].getBoundingClientRect();
      if (rA.width < 1 || rA.height < 1) continue;
      for (let j = i + 1; j < items.length; j++) {
        const rB = items[j].getBoundingClientRect();
        if (rB.width < 1 || rB.height < 1) continue;
        const overlapX = Math.min(rA.right, rB.right) - Math.max(rA.left, rB.left);
        const overlapY = Math.min(rA.bottom, rB.bottom) - Math.max(rA.top, rB.top);
        if (overlapX > 1.2 && overlapY > 1.2) {
          return true;
        }
      }
    }
    return false;
  };

  const zones = clone.querySelectorAll<HTMLElement>(
    '[data-card-zone="middle"], [data-card-zone="services-grid"], [data-card-zone="services-inline"], [data-card-zone="contacts"], [data-card-fit-root]'
  );
  for (let i = 0; i < zones.length; i++) {
    const el = zones[i];
    const ch = el.clientHeight;
    const cw = el.clientWidth;
    if (ch > 4 && cw > 4) {
      if (el.scrollHeight > ch + 1.5 || el.scrollWidth > cw + 1.5) {
        return true;
      }
      const parentRect = el.getBoundingClientRect();
      const children = Array.from(el.children) as HTMLElement[];
      for (let c = 0; c < children.length; c++) {
        const child = children[c];
        const cr = child.getBoundingClientRect();
        const childCs = getComputedStyle(child);
        const clipsVertically = childCs.overflowY === 'hidden' || childCs.overflowY === 'clip';
        if (
          cr.top < parentRect.top - 1.5 ||
          cr.bottom > parentRect.bottom + 1.5 ||
          cr.right > parentRect.right + 1.5 ||
          (clipsVertically && child.scrollHeight > child.clientHeight + 1.5)
        ) {
          return true;
        }
      }
      if (
        (el.dataset.cardZone === 'services-grid' ||
          el.dataset.cardZone === 'services-inline' ||
          el.dataset.cardZone === 'contacts') &&
        checkPairs(children)
      ) {
        return true;
      }
    }
  }

  return clone.scrollHeight > clone.clientHeight + 1.5 || clone.scrollWidth > clone.clientWidth + 1.5;
}

function stabilizeCloneLayoutAndPreventOverlap(clone: HTMLElement): void {
  // Stabilize grid row tracks & text spans so Chromium SVG serialization never collapses row heights
  const grids = clone.querySelectorAll<HTMLElement>('[data-card-zone="services-grid"]');
  grids.forEach((grid) => {
    const cs = getComputedStyle(grid);
    if (cs.display === 'grid') {
      grid.style.gridAutoRows = 'max-content';
      grid.style.alignContent = 'center';
    }
  });

  if (!hasZoneOverflowOrCollision(clone)) return;

  // Stage 1: Apply tight CSS mode and clamp overly wide inline gaps
  clone.classList.add('card-fit-tight');
  grids.forEach((grid) => {
    grid.style.rowGap = '3px';
    grid.style.columnGap = '6px';
  });
  clone.querySelectorAll<HTMLElement>('[data-card-zone="services-inline"]').forEach((inl) => {
    inl.style.rowGap = '2px';
    inl.style.columnGap = '6px';
  });
  clone.querySelectorAll<HTMLElement>('[data-card-zone="contacts"]').forEach((ct) => {
    ct.style.rowGap = '1.5px';
  });
  clone.querySelectorAll<HTMLElement>('[data-card-zone="middle"]').forEach((mid) => {
    const mr = mid.getBoundingClientRect();
    const children = Array.from(mid.children) as HTMLElement[];
    const clipped = children.some((c) => c.getBoundingClientRect().top < mr.top - 1);
    if (clipped) {
      mid.style.justifyContent = 'flex-start';
    }
  });

  void clone.offsetHeight;

  // Stage 2: Proportionally scale font-sizes down ONLY if still overflowing or colliding
  for (let pass = 0; pass < 6; pass++) {
    if (!hasZoneOverflowOrCollision(clone)) break;

    const scaleFactor = 0.91;
    const targets = clone.querySelectorAll<HTMLElement>(
      '[data-card-zone="services-grid"], [data-card-zone="services-grid"] *, [data-card-zone="services-inline"], [data-card-zone="services-inline"] *, [data-card-zone="contacts"], [data-card-zone="contacts"] *, [data-card-zone="middle"] *'
    );
    targets.forEach((el) => {
      const cs = getComputedStyle(el);
      const curPx = parseFloat(cs.fontSize);
      if (Number.isFinite(curPx) && curPx > 5.5) {
        const nextPx = Math.max(5.2, Math.round(curPx * scaleFactor * 10) / 10);
        el.style.fontSize = `${nextPx}px`;
      }
      const curLh = parseFloat(cs.lineHeight);
      if (Number.isFinite(curLh) && Number.isFinite(curPx) && curPx > 0) {
        const ratio = Math.max(1.16, Math.min(1.26, curLh / curPx));
        el.style.lineHeight = String(ratio);
      }
    });

    clone.querySelectorAll<HTMLElement>('[data-card-zone="services-tile"]').forEach((tile) => {
      tile.style.paddingTop = '2.5px';
      tile.style.paddingBottom = '2.5px';
    });
    clone.querySelectorAll<HTMLElement>('[data-card-zone="services-grid"] [data-card-photo-box]').forEach((box) => {
      box.style.minHeight = '18px';
    });

    void clone.offsetHeight;
  }
}

/**
 * Captures a rendered business card face at print-ready 450 DPI resolution.
 */
export async function captureCardFacePng(
  node: HTMLElement,
  pixelRatio = SINGLE_CARD_DPI_SCALE,
  targetSize?: { width: number; height: number }
): Promise<string> {
  await ensureSubtreeFontsLoaded(node);
  await waitForImages(node);

  const parsedW = Number(node.dataset.cardWidth);
  const parsedH = Number(node.dataset.cardHeight);
  const renderWidth = targetSize?.width ?? (parsedW > 0 ? parsedW : CARD_RENDER_WIDTH);
  const renderHeight = targetSize?.height ?? (parsedH > 0 ? parsedH : CARD_RENDER_HEIGHT);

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
  applyNormalizedExportMetrics(clone);

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    await waitForImages(clone);
    const fontEmbedCSS = await getCachedFontEmbedCss(clone);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    stabilizeCloneLayoutAndPreventOverlap(clone);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    return await toPng(clone, {
      width: renderWidth,
      height: renderHeight,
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

export async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File> {
  if (!PNG_DATA_URL_RE.test(dataUrl)) {
    throw new Error('Invalid PNG image data.');
  }
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], sanitizeFilename(filename, '.png'), { type: 'image/png' });
}

export async function downloadCardPng(
  node: HTMLElement,
  filenameBase: string
): Promise<string> {
  const dataUrl = await captureCardFacePng(node, SINGLE_CARD_DPI_SCALE);
  const file = await dataUrlToPngFile(dataUrl, filenameBase);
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

export async function exportSingleCardPdf(
  nodes: { front?: HTMLElement | null; back?: HTMLElement | null },
  sideMode: CardSheetSideMode,
  filenameBase: string
): Promise<{ blob: Blob; file: File; filename: string }> {
  const faces: HTMLElement[] = [];
  if ((sideMode === 'front' || sideMode === 'duplex') && nodes.front) faces.push(nodes.front);
  if ((sideMode === 'back' || sideMode === 'duplex') && nodes.back) faces.push(nodes.back);
  if (faces.length === 0) {
    throw new Error('No card side found to export.');
  }

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'in',
    format: [3.5, 2.0],
    compress: true,
  });

  for (let i = 0; i < faces.length; i++) {
    const dataUrl = await captureCardFacePng(faces[i], SINGLE_CARD_DPI_SCALE);
    if (i > 0) pdf.addPage([3.5, 2.0], 'landscape');
    pdf.addImage(dataUrl, 'PNG', 0, 0, 3.5, 2.0, undefined, 'FAST');
  }

  const filename = sanitizeFilename(filenameBase, '.pdf');
  const blob = pdf.output('blob');
  const file = new File([blob], filename, { type: 'application/pdf' });
  return { blob, file, filename };
}

/**
 * Exact corner-to-corner geometry for 25 visiting cards (5 × 5 grid) on an 18 × 12 in (or 12 × 18 in) press sheet.
 * Zero outer margins and zero gaps between cards so all 25 cards fill the entire sheet edge-to-edge.
 */
export function getSheet25Geometry(
  orientation: CardPrintOrientation,
  _cutGuide?: CardCutGuideMode
) {
  const isLandscape = orientation === 'landscape-18x12';
  const sheetW = isLandscape ? 18 : 12;
  const sheetH = isLandscape ? 12 : 18;
  const cols = 5;
  const rows = 5;

  const cardWBase = sheetW / (isLandscape ? cols : rows); // 3.60 in
  const cardHBase = sheetH / (isLandscape ? rows : cols); // 2.40 in

  const cellW = sheetW / cols; // 3.60 in (landscape) or 2.40 in (portrait)
  const cellH = sheetH / rows; // 2.40 in (landscape) or 3.60 in (portrait)
  const gapX = 0;
  const gapY = 0;

  const gridW = sheetW;
  const gridH = sheetH;
  const marginX = 0;
  const marginY = 0;

  return {
    isLandscape,
    sheetW,
    sheetH,
    cols,
    rows,
    cardWBase,
    cardHBase,
    cellW,
    cellH,
    gapX,
    gapY,
    gridW,
    gridH,
    marginX,
    marginY,
  };
}

/**
 * Rotates a landscape PNG 90 degrees clockwise on an offscreen canvas so portrait 12×18" press sheets
 * place 25 crisp horizontal cards without stretching or relying on PDF viewer rotation quirks.
 */
async function rotatePng90(dataUrl: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not rotate card image.'));
    el.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.height;
  canvas.height = img.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return canvas.toDataURL('image/png');
}

function drawCutGuides(
  pdf: jsPDF,
  geom: ReturnType<typeof getSheet25Geometry>,
  cutGuide: CardCutGuideMode
) {
  const { cols, rows, cellW, cellH, sheetW, sheetH } = geom;

  if (cutGuide === 'tight-grid') {
    // Pure seamless corner-to-corner edge-to-edge 25-up sheet with zero marks
    return;
  }

  if (cutGuide === 'dashed-lines') {
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(0.005);
    pdf.setLineDashPattern([0.07, 0.06], 0);
    for (let c = 1; c < cols; c++) {
      const x = c * cellW;
      pdf.line(x, 0, x, sheetH);
    }
    for (let r = 1; r < rows; r++) {
      const y = r * cellH;
      pdf.line(0, y, sheetW, y);
    }
    pdf.setLineDashPattern([], 0);
    return;
  }

  // Seam crosshairs overlaid on interior corners without adding outer margin or gaps
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.006);
  const arm = 0.07;
  for (let r = 1; r < rows; r++) {
    const y = r * cellH;
    for (let c = 1; c < cols; c++) {
      const x = c * cellW;
      pdf.line(x - arm, y, x + arm, y);
      pdf.line(x, y - arm, x, y + arm);
    }
    // Outer sheet edge ticks
    pdf.line(0, y, arm, y);
    pdf.line(sheetW - arm, y, sheetW, y);
  }
  for (let c = 1; c < cols; c++) {
    const x = c * cellW;
    pdf.line(x, 0, x, arm);
    pdf.line(x, sheetH - arm, x, sheetH);
  }
}

export async function buildSheet25Pdf(params: {
  frontNode?: HTMLElement | null;
  backNode?: HTMLElement | null;
  orientation: CardPrintOrientation;
  cutGuide: CardCutGuideMode;
  sideMode: CardSheetSideMode;
}): Promise<jsPDF> {
  const { frontNode, backNode, orientation, cutGuide, sideMode } = params;
  const geom = getSheet25Geometry(orientation, cutGuide);

  const pages: { label: 'front' | 'back'; node: HTMLElement }[] = [];
  if ((sideMode === 'front' || sideMode === 'duplex') && frontNode) {
    pages.push({ label: 'front', node: frontNode });
  }
  if ((sideMode === 'back' || sideMode === 'duplex') && backNode) {
    pages.push({ label: 'back', node: backNode });
  }
  if (pages.length === 0) {
    throw new Error('No card face ready to generate 12×18" print sheet.');
  }

  const pdf = new jsPDF({
    orientation: geom.isLandscape ? 'landscape' : 'portrait',
    unit: 'in',
    format: [geom.sheetW, geom.sheetH],
    compress: true,
  });

  for (let p = 0; p < pages.length; p++) {
    if (p > 0) {
      pdf.addPage([geom.sheetW, geom.sheetH], geom.isLandscape ? 'landscape' : 'portrait');
    }

    const baseDataUrl = await captureCardFacePng(pages[p].node, SHEET_CARD_DPI_SCALE);
    const cellDataUrl = geom.isLandscape ? baseDataUrl : await rotatePng90(baseDataUrl);
    const imageAlias = `card_face_${pages[p].label}_${geom.isLandscape ? 'land' : 'port'}`;

    for (let r = 0; r < geom.rows; r++) {
      for (let c = 0; c < geom.cols; c++) {
        // For duplex back sides, mirror column index horizontally so front & back align when flipped on short edge
        const drawCol = pages[p].label === 'back' && sideMode === 'duplex' ? geom.cols - 1 - c : c;
        const x = drawCol * geom.cellW;
        const y = r * geom.cellH;
        pdf.addImage(cellDataUrl, 'PNG', x, y, geom.cellW, geom.cellH, imageAlias, 'FAST');
      }
    }

    drawCutGuides(pdf, geom, cutGuide);
  }

  return pdf;
}

export async function exportSheet25Pdf(params: {
  frontNode?: HTMLElement | null;
  backNode?: HTMLElement | null;
  orientation: CardPrintOrientation;
  cutGuide: CardCutGuideMode;
  sideMode: CardSheetSideMode;
  filenameBase: string;
}): Promise<string> {
  const pdf = await buildSheet25Pdf(params);
  const suffix =
    params.sideMode === 'duplex'
      ? '-25up-front-back'
      : params.sideMode === 'back'
      ? '-25up-back'
      : '-25up-front';
  const filename = sanitizeFilename(`${params.filenameBase}${suffix}`, '.pdf');
  pdf.save(filename);
  return filename;
}

/**
 * Prints exact corner-to-corner 18×12" (or 12×18") 25-up sheet using a hidden iframe built with safe DOM APIs.
 */
export async function printSheet25Pdf(params: {
  frontNode?: HTMLElement | null;
  backNode?: HTMLElement | null;
  orientation: CardPrintOrientation;
  cutGuide: CardCutGuideMode;
  sideMode: CardSheetSideMode;
  title: string;
}): Promise<'iframe' | 'blocked'> {
  const geom = getSheet25Geometry(params.orientation, params.cutGuide);
  const pages: { label: 'front' | 'back'; node: HTMLElement }[] = [];
  if ((params.sideMode === 'front' || params.sideMode === 'duplex') && params.frontNode) {
    pages.push({ label: 'front', node: params.frontNode });
  }
  if ((params.sideMode === 'back' || params.sideMode === 'duplex') && params.backNode) {
    pages.push({ label: 'back', node: params.backNode });
  }
  if (pages.length === 0) {
    throw new Error('No card face ready to print.');
  }

  const sheetDataUrls: { dataUrl: string; label: 'front' | 'back' }[] = [];
  for (const page of pages) {
    const baseDataUrl = await captureCardFacePng(page.node, SHEET_CARD_DPI_SCALE);
    const finalUrl = geom.isLandscape ? baseDataUrl : await rotatePng90(baseDataUrl);
    if (!PNG_DATA_URL_RE.test(finalUrl)) {
      throw new Error('Could not prepare card image for print.');
    }
    sheetDataUrls.push({ dataUrl: finalUrl, label: page.label });
  }

  const userActivation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (userActivation && !userActivation.isActive) {
    return 'blocked';
  }

  const existing = document.getElementById('__card_sheet_print_iframe__');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = '__card_sheet_print_iframe__';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = `${geom.sheetW}in`;
  iframe.style.height = `${geom.sheetH}in`;
  iframe.style.opacity = '1';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    throw new Error('Print preview frame unavailable.');
  }

  const safeTitle = String(params.title || 'Business Card 12x18 Sheet')
    .replace(/[<>&"'`\r\n]/g, '')
    .slice(0, 120);

  doc.title = safeTitle;
  const head = doc.head || doc.createElement('head');
  if (!doc.head && doc.documentElement) doc.documentElement.prepend(head);
  const styleEl = doc.createElement('style');
  styleEl.textContent = `
    @page { size: ${geom.sheetW}in ${geom.sheetH}in; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: ${geom.sheetW}in; margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sheet {
      position: relative;
      width: ${geom.sheetW}in;
      height: ${geom.sheetH}in;
      margin: 0;
      padding: 0;
      background: #fff;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .cell { position: absolute; width: ${geom.cellW}in; height: ${geom.cellH}in; overflow: hidden; }
    .cell img { width: 100%; height: 100%; display: block; object-fit: fill; }
    .guide-v { position: absolute; top: 0; bottom: 0; width: 0; border-left: 0.005in dashed rgba(148,163,184,0.85); pointer-events: none; }
    .guide-h { position: absolute; left: 0; right: 0; height: 0; border-top: 0.005in dashed rgba(148,163,184,0.85); pointer-events: none; }
    .cross { position: absolute; background: rgba(148,163,184,0.9); pointer-events: none; }
  `;
  head.replaceChildren(styleEl);

  const body = doc.body || doc.createElement('body');
  if (!doc.body && doc.documentElement) doc.documentElement.appendChild(body);
  body.replaceChildren();

  for (const sheet of sheetDataUrls) {
    const sheetEl = doc.createElement('div');
    sheetEl.className = 'sheet';
    for (let r = 0; r < geom.rows; r++) {
      for (let c = 0; c < geom.cols; c++) {
        const drawCol =
          sheet.label === 'back' && params.sideMode === 'duplex' ? geom.cols - 1 - c : c;
        const x = drawCol * geom.cellW;
        const y = r * geom.cellH;

        const cell = doc.createElement('div');
        cell.className = 'cell';
        cell.style.left = `${x}in`;
        cell.style.top = `${y}in`;

        const img = doc.createElement('img');
        img.src = sheet.dataUrl;
        img.alt = 'Visiting Card';
        cell.appendChild(img);
        sheetEl.appendChild(cell);
      }
    }

    if (params.cutGuide === 'dashed-lines') {
      for (let c = 1; c < geom.cols; c++) {
        const line = doc.createElement('div');
        line.className = 'guide-v';
        line.style.left = `${c * geom.cellW}in`;
        sheetEl.appendChild(line);
      }
      for (let r = 1; r < geom.rows; r++) {
        const line = doc.createElement('div');
        line.className = 'guide-h';
        line.style.top = `${r * geom.cellH}in`;
        sheetEl.appendChild(line);
      }
    } else if (params.cutGuide === 'crop-marks') {
      const arm = 0.07;
      const thick = 0.006;
      const addBar = (left: number, top: number, width: number, height: number) => {
        const mk = doc.createElement('div');
        mk.className = 'cross';
        mk.style.left = `${left}in`;
        mk.style.top = `${top}in`;
        mk.style.width = `${width}in`;
        mk.style.height = `${height}in`;
        sheetEl.appendChild(mk);
      };
      for (let r = 1; r < geom.rows; r++) {
        const y = r * geom.cellH;
        for (let c = 1; c < geom.cols; c++) {
          const x = c * geom.cellW;
          addBar(x - arm, y - thick / 2, arm * 2, thick);
          addBar(x - thick / 2, y - arm, thick, arm * 2);
        }
        addBar(0, y - thick / 2, arm, thick);
        addBar(geom.sheetW - arm, y - thick / 2, arm, thick);
      }
      for (let c = 1; c < geom.cols; c++) {
        const x = c * geom.cellW;
        addBar(x - thick / 2, 0, thick, arm);
        addBar(x - thick / 2, geom.sheetH - arm, thick, arm);
      }
    }

    body.appendChild(sheetEl);
  }

  await new Promise<void>((resolve) => {
    const imgs = Array.from(doc.querySelectorAll('img'));
    if (imgs.length === 0) {
      resolve();
      return;
    }
    let done = 0;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safety);
      resolve();
    };
    const check = () => {
      if (++done >= imgs.length) finish();
    };
    const safety = window.setTimeout(finish, 1500);
    imgs.forEach((im) => {
      if (im.complete && im.naturalWidth > 0) check();
      else {
        im.addEventListener('load', check, { once: true });
        im.addEventListener('error', check, { once: true });
      }
    });
  });

  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  try {
    iframe.contentWindow.addEventListener(
      'afterprint',
      () => {
        window.setTimeout(() => iframe.remove(), 1000);
      },
      { once: true }
    );
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    return 'iframe';
  } finally {
    window.setTimeout(() => iframe.remove(), 60000);
  }
}

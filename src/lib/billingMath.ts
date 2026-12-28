import { BillDraft, BillLineItem, BillTotals } from '../types/billing';

export function parseNumeric(raw: string): number {
  if (!raw || typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^0-9.\-]/g, '');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeRowAmount(qty: string, rate: string): number {
  const q = parseNumeric(qty);
  const r = parseNumeric(rate);
  if (q === 0 || r === 0) return 0;
  return round2(q * r);
}

export function recalculateItems(items: BillLineItem[]): BillLineItem[] {
  return items.map((item) => ({
    ...item,
    amount: computeRowAmount(item.qty, item.rate),
  }));
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  if (!Number.isFinite(amount)) return `${symbol} 0.00`;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol}${formatted}`;
}

export function formatPlainNumber(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return '';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}-${m}-${y}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ' ' + ONES[o] : ''}`.trim();
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ').trim();
}

export function amountToIndianWords(amount: number): string {
  const safe = Math.max(0, round2(amount));
  if (safe === 0) return 'Zero Rupees Only';

  let rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);

  const chunks: string[] = [];

  const crore = Math.floor(rupees / 10000000);
  rupees %= 10000000;
  if (crore > 0) chunks.push(`${amountToIndianInteger(crore)} Crore`);

  const lakh = Math.floor(rupees / 100000);
  rupees %= 100000;
  if (lakh > 0) chunks.push(`${twoDigitsToWords(lakh)} Lakh`);

  const thousand = Math.floor(rupees / 1000);
  rupees %= 1000;
  if (thousand > 0) chunks.push(`${twoDigitsToWords(thousand)} Thousand`);

  if (rupees > 0) chunks.push(threeDigitsToWords(rupees));

  const rupeeText = chunks.join(' ').trim();
  if (paise > 0) {
    return `${rupeeText} Rupees and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeeText} Rupees Only`;
}

function amountToIndianInteger(n: number): string {
  if (n < 100) return twoDigitsToWords(n);
  if (n < 1000) return threeDigitsToWords(n);
  const thousand = Math.floor(n / 1000);
  const rest = n % 1000;
  return `${twoDigitsToWords(thousand)} Thousand${rest ? ' ' + threeDigitsToWords(rest) : ''}`.trim();
}

export function computeBillTotals(bill: BillDraft): BillTotals {
  const subtotal = round2(
    bill.items.reduce((sum, item) => sum + computeRowAmount(item.qty, item.rate), 0)
  );
  const hasAnyNumericValue = bill.items.some(
    (item) => parseNumeric(item.qty) > 0 && parseNumeric(item.rate) > 0
  );

  let discountAmount = 0;
  const safeDiscountVal = Number.isFinite(bill.discountValue) ? bill.discountValue : 0;
  if (bill.discountEnabled && subtotal > 0 && safeDiscountVal > 0) {
    if (bill.discountType === 'percent') {
      const clampedPct = Math.min(100, Math.max(0, safeDiscountVal));
      discountAmount = round2((subtotal * clampedPct) / 100);
    } else {
      discountAmount = round2(Math.min(subtotal, Math.max(0, safeDiscountVal)));
    }
  }

  const taxableAmount = round2(Math.max(0, subtotal - discountAmount));

  let gstAmount = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  const safeGstRate = Number.isFinite(bill.gstRate) ? bill.gstRate : 0;
  if (bill.gstEnabled && taxableAmount > 0 && safeGstRate > 0) {
    const clampedRate = Math.min(100, Math.max(0, safeGstRate));
    gstAmount = round2((taxableAmount * clampedRate) / 100);
    if (bill.gstMode === 'CGST_SGST') {
      cgstAmount = round2(gstAmount / 2);
      sgstAmount = round2(gstAmount - cgstAmount);
    } else {
      igstAmount = gstAmount;
    }
  }

  const preRound = round2(taxableAmount + gstAmount);
  const shouldRound = bill.gstEnabled || bill.discountEnabled;
  const roundedTotal = shouldRound ? Math.round(preRound) : preRound;
  const roundOff = shouldRound ? round2(roundedTotal - preRound) : 0;

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    gstAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    roundOff,
    grandTotal: roundedTotal,
    amountInWords: amountToIndianWords(roundedTotal),
    hasAnyNumericValue,
  };
}

export interface BillPaginationOptions {
  showHsn?: boolean;
  notes?: string;
  termsCount?: number;
  hasAmountInWords?: boolean;
  amountWordsLen?: number;
  customerNameLen?: number;
  extraSummaryLines?: number;
}

function estimateItemVisualUnits(item: BillLineItem, showHsn: boolean): number {
  const desc = (item.description || '').trim();
  if (!desc) return 1;
  const charsPerLine = showHsn ? 38 : 48;
  const paragraphs = desc.split(/\r?\n/);
  let totalLines = 0;
  for (const para of paragraphs) {
    const len = para.trim().length;
    totalLines += Math.max(1, Math.ceil(len / charsPerLine));
  }
  const extraLines = Math.max(0, totalLines - 1);
  return 1 + extraLines * 0.68;
}

/**
 * Splits bill line items into A4 pages.
 * - Accounts for wrapped multi-line item descriptions as well as last-page
 *   totals, notes, amount in words, and extra terms lines so rows never clip
 *   or collide with Bank Details / Authorized Signatory / Footer artwork.
 */
export function paginateBillItems(
  items: BillLineItem[],
  hasExtraSummaryRows: boolean,
  options: BillPaginationOptions = {}
): BillLineItem[][] {
  const showHsn = Boolean(options.showHsn);
  const summaryLines =
    options.extraSummaryLines !== undefined
      ? options.extraSummaryLines
      : hasExtraSummaryRows
      ? 3
      : 0;
  const notesTrimmed = (options.notes || '').trim();
  const termsCount = options.termsCount ?? 3;
  const hasLongWords =
    Boolean(options.hasAmountInWords) && (options.amountWordsLen ?? 0) > 78;
  const hasLongCustomer = (options.customerNameLen ?? 0) > 56;

  // Base capacity in single-line row units on a single-page bill
  let footerOverheadUnits = 0;
  if (hasExtraSummaryRows) {
    footerOverheadUnits += Math.max(2.6, summaryLines * 0.94);
  }
  if (notesTrimmed) {
    footerOverheadUnits += Math.min(2.2, 0.9 + Math.floor(notesTrimmed.length / 72) * 0.65);
  }
  if (termsCount > 3) {
    footerOverheadUnits += (termsCount - 3) * 0.65;
  }
  if (hasLongWords) {
    footerOverheadUnits += 0.65;
  }
  if (hasLongCustomer) {
    footerOverheadUnits += 0.6;
  }

  const SINGLE_PAGE_UNITS = Math.max(7.5, 16.0 - footerOverheadUnits);
  const FIRST_INTERMEDIATE_UNITS = hasLongCustomer ? 19.2 : 20.0;
  const LATER_INTERMEDIATE_UNITS = 21.2;
  // Subsequent pages use a compact 30px continuation header instead of full bill meta
  const LAST_PAGE_UNITS = Math.max(7.5, 16.8 - footerOverheadUnits);

  const activeItems = [...items];
  const itemUnits = activeItems.map((it) => estimateItemVisualUnits(it, showHsn));
  const totalUnits = itemUnits.reduce((acc, u) => acc + u, 0);

  if (totalUnits <= SINGLE_PAGE_UNITS) {
    return [activeItems];
  }

  const pages: BillLineItem[][] = [];
  let cursor = 0;

  while (cursor < activeItems.length) {
    const isFirstPage = pages.length === 0;
    const maxIntermediate = isFirstPage ? FIRST_INTERMEDIATE_UNITS : LATER_INTERMEDIATE_UNITS;

    let remainingUnits = 0;
    for (let i = cursor; i < activeItems.length; i++) {
      remainingUnits += itemUnits[i];
    }

    if (remainingUnits <= LAST_PAGE_UNITS) {
      pages.push(activeItems.slice(cursor));
      break;
    }

    // Greedily fit items up to intermediate page capacity, leaving at least 1 item for the next/last page
    let accUnits = 0;
    let take = 0;
    while (cursor + take < activeItems.length - 1) {
      const nextU = itemUnits[cursor + take];
      if (take > 0 && accUnits + nextU > maxIntermediate) break;
      accUnits += nextU;
      take++;
    }

    // If the remainder after taking `maxIntermediate` still fits within `LAST_PAGE_UNITS`
    // or would leave too much on the last page, balance cleanly without exceeding `LAST_PAGE_UNITS`.
    const leftoverUnits = remainingUnits - accUnits;
    if (leftoverUnits > LAST_PAGE_UNITS && remainingUnits <= maxIntermediate + LAST_PAGE_UNITS) {
      // Split roughly so the final page stays comfortably under LAST_PAGE_UNITS
      let targetLast = 0;
      let backIdx = activeItems.length - 1;
      while (backIdx > cursor && targetLast + itemUnits[backIdx] <= LAST_PAGE_UNITS * 0.85) {
        targetLast += itemUnits[backIdx];
        backIdx--;
      }
      const balancedTake = Math.max(1, backIdx - cursor + 1);
      let balancedUnits = 0;
      for (let i = cursor; i < cursor + balancedTake; i++) balancedUnits += itemUnits[i];
      if (balancedUnits <= maxIntermediate) {
        take = balancedTake;
      }
    }

    take = Math.max(1, take);
    pages.push(activeItems.slice(cursor, cursor + take));
    cursor += take;
  }

  return pages.length > 0 ? pages : [[]];
}


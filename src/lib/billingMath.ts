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

/**
 * Splits bill line items into A4 pages.
 * - Page 1 keeps the authentic 15-row height when everything fits on 1 page.
 * - Multi-page bills place up to 18 rows on intermediate pages and leave room
 *   for totals, Bank Details, Terms, and Authorized Signatory on the last page.
 */
export function paginateBillItems(
  items: BillLineItem[],
  hasExtraSummaryRows: boolean
): BillLineItem[][] {
  const MAX_SINGLE_PAGE_ROWS = hasExtraSummaryRows ? 13 : 15;
  const INTERMEDIATE_PAGE_ROWS = 20;
  const LAST_PAGE_MAX_ROWS = hasExtraSummaryRows ? 11 : 14;

  // Preserve all rows that have content, or keep at least the first row
  const activeItems = [...items];

  if (activeItems.length <= MAX_SINGLE_PAGE_ROWS) {
    return [activeItems];
  }

  const pages: BillLineItem[][] = [];
  let cursor = 0;

  while (cursor < activeItems.length) {
    const remaining = activeItems.length - cursor;
    if (remaining <= LAST_PAGE_MAX_ROWS) {
      pages.push(activeItems.slice(cursor));
      cursor = activeItems.length;
    } else if (remaining <= INTERMEDIATE_PAGE_ROWS) {
      // Leave at least 1 row (or split cleanly) so final footer block sits nicely
      const take = Math.max(1, remaining - Math.min(LAST_PAGE_MAX_ROWS, Math.ceil(remaining / 2)));
      pages.push(activeItems.slice(cursor, cursor + take));
      cursor += take;
    } else {
      pages.push(activeItems.slice(cursor, cursor + INTERMEDIATE_PAGE_ROWS));
      cursor += INTERMEDIATE_PAGE_ROWS;
    }
  }

  return pages.length > 0 ? pages : [[]];
}

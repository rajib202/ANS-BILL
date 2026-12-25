import {
  BillDraft,
  BillLineItem,
  BillTemplateId,
  BusinessProfile,
  FirmWorkspaceId,
  LogoId,
  PaymentMode,
  ReceiptDraft,
  SavedBill,
} from '../types/billing';
import { amountToIndianWords, round2 } from './billingMath';
import { buildDefaultProfileForFirm, getFirmConfig, getFirmLogoById } from './firms';

export const DEFAULT_STAMP_URL = '/assets/bill/default_stamp.png';

export const APEX_PRISM_LOGO_SRC = '/assets/bill/logos/apex_prism.png';

const VALID_LOGO_IDS: LogoId[] = ['apex-prism', 'aqua-pets', 'dcg', 'prokrit'];

export function normalizeLogoId(val?: unknown, fallbackFirmId: FirmWorkspaceId = 'primary'): LogoId {
  if (typeof val === 'string' && VALID_LOGO_IDS.includes(val as LogoId)) {
    return val as LogoId;
  }
  return getFirmConfig(fallbackFirmId).logoId;
}

export function getLogoSrc(id?: LogoId, firmId: FirmWorkspaceId = 'primary'): string {
  return getFirmLogoById(id, firmId);
}

export interface BillThemeMeta {
  id: BillTemplateId;
  name: string;
  subtitle: string;
  footerType: 'Photo strip' | 'Service bar' | 'Minimal vector';
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  rowTintHex: string;
  borderHex: string;
}

export const BILL_THEMES: BillThemeMeta[] = [
  {
    id: 'original',
    name: 'Original Classic',
    subtitle: 'Classic navy & sky memo',
    footerType: 'Photo strip',
    primaryHex: '#0d2a5b',
    secondaryHex: '#1ea2dc',
    accentHex: '#165c96',
    rowTintHex: '#eff6fc',
    borderHex: '#163663',
  },
  {
    id: 'aquatic-wave',
    name: 'Aquatic Wave',
    subtitle: 'Teal & emerald wave layout',
    footerType: 'Service bar',
    primaryHex: '#0e7490',
    secondaryHex: '#10b981',
    accentHex: '#0f766e',
    rowTintHex: '#ecfeff',
    borderHex: '#0e7490',
  },
  {
    id: 'carbon-motorsport',
    name: 'Carbon Motorsport',
    subtitle: 'Black & racing red angled',
    footerType: 'Service bar',
    primaryHex: '#111827',
    secondaryHex: '#dc2626',
    accentHex: '#b91c1c',
    rowTintHex: '#fef2f2',
    borderHex: '#1f2937',
  },
  {
    id: 'prokrit-emerald',
    name: 'Fresh Emerald',
    subtitle: 'Crisp green architectural',
    footerType: 'Minimal vector',
    primaryHex: '#15803d',
    secondaryHex: '#16a34a',
    accentHex: '#166534',
    rowTintHex: '#f0fdf4',
    borderHex: '#15803d',
  },
  {
    id: 'slate-indigo',
    name: 'Minimalist Slate & Indigo',
    subtitle: 'Clean architectural modern',
    footerType: 'Minimal vector',
    primaryHex: '#1e293b',
    secondaryHex: '#4f46e5',
    accentHex: '#4338ca',
    rowTintHex: '#f5f7ff',
    borderHex: '#334155',
  },
  {
    id: 'emerald-teal',
    name: 'Emerald Tech & Teal',
    subtitle: 'Sharp corporate geometric',
    footerType: 'Photo strip',
    primaryHex: '#064e3b',
    secondaryHex: '#0d9488',
    accentHex: '#0f766e',
    rowTintHex: '#f0fdfa',
    borderHex: '#065f46',
  },
  {
    id: 'charcoal-gold',
    name: 'Royal Charcoal & Gold',
    subtitle: 'Executive dark trim & gold',
    footerType: 'Minimal vector',
    primaryHex: '#18181b',
    secondaryHex: '#b8893e',
    accentHex: '#c59d5f',
    rowTintHex: '#f8f7f4',
    borderHex: '#27272a',
  },
  {
    id: 'crimson-navy',
    name: 'Sunset Crimson & Navy',
    subtitle: 'Bold diagonal high-contrast',
    footerType: 'Photo strip',
    primaryHex: '#0f2347',
    secondaryHex: '#be123c',
    accentHex: '#9f1239',
    rowTintHex: '#fdf4f5',
    borderHex: '#172554',
  },
];

export const VALID_TEMPLATE_IDS: BillTemplateId[] = BILL_THEMES.map((t) => t.id);

export function normalizeTemplateId(val: unknown, fallback: BillTemplateId = 'original'): BillTemplateId {
  if (typeof val === 'string' && VALID_TEMPLATE_IDS.includes(val as BillTemplateId)) {
    return val as BillTemplateId;
  }
  return fallback;
}

export function getThemeMeta(id: BillTemplateId | undefined): BillThemeMeta {
  return BILL_THEMES.find((t) => t.id === id) || BILL_THEMES[0];
}

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = buildDefaultProfileForFirm('primary');

export const STARTER_SERVICE_PRESETS = getFirmConfig('primary').starterPresets;

export const BILL_NUMBER_PREFIX = 'ANS';
export const BILL_FY_START_SEQUENCE = 101;

function cleanPrefix(prefix?: string): string {
  const cleaned = String(prefix ?? BILL_NUMBER_PREFIX)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return cleaned || BILL_NUMBER_PREFIX;
}

/**
 * Returns the 4-digit Indian Financial Year code (April 1 to March 31).
 * Examples: 2026-03-31 -> "2526", 2026-04-01 -> "2627", 2026-12-24 -> "2627", 2027-04-01 -> "2728".
 */
export function getIndianFinancialYearCode(isoDate?: string): string {
  let year: number;
  let month: number;
  const match = typeof isoDate === 'string' ? isoDate.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/) : null;
  if (match) {
    year = Number(match[1]);
    month = Number(match[2]);
  } else {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
  }
  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear % 100).padStart(2, '0')}${String(endYear % 100).padStart(2, '0')}`;
}

export function formatIndianFinancialYearLabel(fyCode: string): string {
  if (!/^\d{4}$/.test(fyCode)) return fyCode;
  return `20${fyCode.slice(0, 2)}–${fyCode.slice(2, 4)}`;
}

export function formatFyBillNumber(
  fyCode: string,
  seq: number,
  prefix: string = BILL_NUMBER_PREFIX
): string {
  const safePrefix = cleanPrefix(prefix);
  const safeFy = /^\d{4}$/.test(fyCode) ? fyCode : getIndianFinancialYearCode();
  const safeSeq = Math.max(BILL_FY_START_SEQUENCE, Math.floor(seq || BILL_FY_START_SEQUENCE));
  return `${safePrefix}${safeFy}${safeSeq}`;
}

export function isAutoFyBillNumber(billNumber: string, prefix: string = BILL_NUMBER_PREFIX): boolean {
  const safePrefix = cleanPrefix(prefix);
  return new RegExp(`^${safePrefix}\\d{4}\\d{3,}$`, 'i').test(String(billNumber ?? '').trim());
}

export function getNextBillSequenceForFy(
  existingBillNumbers: readonly string[],
  fyCode: string,
  prefix: string = BILL_NUMBER_PREFIX
): number {
  const safePrefix = cleanPrefix(prefix);
  const safeFy = /^\d{4}$/.test(fyCode) ? fyCode : getIndianFinancialYearCode();
  const regex = new RegExp(`^${safePrefix}${safeFy}(\\d+)$`, 'i');
  let maxSeq = BILL_FY_START_SEQUENCE - 1;
  for (const raw of existingBillNumbers) {
    const m = String(raw ?? '').trim().match(regex);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return Math.max(BILL_FY_START_SEQUENCE, maxSeq + 1);
}

export function getNextBillNumberForFy(
  existingBillNumbers: readonly string[],
  isoDate?: string,
  prefix: string = BILL_NUMBER_PREFIX
): string {
  const safePrefix = cleanPrefix(prefix);
  const fyCode = getIndianFinancialYearCode(isoDate);
  const nextSeq = getNextBillSequenceForFy(existingBillNumbers, fyCode, safePrefix);
  return formatFyBillNumber(fyCode, nextSeq, safePrefix);
}

export function formatBillNumber(prefix: string, seq: number, _padDigits: number, isoDate?: string): string {
  return formatFyBillNumber(getIndianFinancialYearCode(isoDate), seq, prefix);
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createBlankItem(index = 0): BillLineItem {
  return {
    id: `row_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
    description: '',
    hsnCode: '',
    qty: '',
    rate: '',
    amount: 0,
  };
}

export function createDefaultBillDraft(
  profile: BusinessProfile,
  existingBillNumbers: readonly string[] = [],
  firmId: FirmWorkspaceId = 'primary'
): BillDraft {
  const firm = getFirmConfig(firmId);
  const billDate = getTodayIso();
  const prefix = firm.billPrefix;
  return {
    templateId: profile.templateId || firm.defaultTemplateId,
    billNumber: getNextBillNumberForFy(existingBillNumbers, billDate, prefix),
    billDate,
    docTitle: profile.defaultGstEnabled ? 'TAX INVOICE' : profile.defaultTitle,
    docType: 'bill',
    validUntil: '',
    quoteStatus: 'draft',
    showHsn: Boolean(profile.defaultGstEnabled),
    customerName: '',
    customerPhone: '',
    customerGstin: '',
    currencySymbol: profile.currencySymbol || '₹',
    items: [createBlankItem(0), createBlankItem(1), createBlankItem(2)],
    discountEnabled: false,
    discountType: 'flat',
    discountValue: 0,
    gstEnabled: profile.defaultGstEnabled,
    gstMode: profile.defaultGstMode,
    gstRate: profile.defaultGstRate,
    showWords: profile.defaultShowWords,
    showSignature: profile.defaultShowSignature,
    showUpiQr: Boolean(profile.defaultShowUpiQr && profile.upiId?.trim()),
    paymentStatus: 'unpaid',
    paidAmount: 0,
    notes: '',
  };
}

export function isHeaderMatchingDefault(profile: BusinessProfile, firmId: FirmWorkspaceId = 'primary'): boolean {
  const base = buildDefaultProfileForFirm(firmId);
  return (
    !profile.useCustomHeader &&
    profile.businessLine1.trim() === base.businessLine1 &&
    profile.businessLine2.trim() === base.businessLine2 &&
    profile.tagline.trim() === base.tagline &&
    profile.proprietor.trim() === base.proprietor &&
    profile.address.trim() === base.address &&
    profile.phone.trim() === base.phone &&
    profile.email.trim() === base.email &&
    !profile.gstin.trim()
  );
}

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank Transfer',
  cheque: 'Cheque',
  card: 'Card',
};

export const PAYMENT_MODE_SHORT_LABELS: Record<PaymentMode, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank_transfer: 'Bank',
  cheque: 'Cheque',
  card: 'Card',
};

export function getReceiptPrefix(billPrefix: string = BILL_NUMBER_PREFIX): string {
  return `${cleanPrefix(billPrefix)}R`;
}

export function formatFyReceiptNumber(
  fyCode: string,
  seq: number,
  billPrefix: string = BILL_NUMBER_PREFIX
): string {
  const receiptPrefix = getReceiptPrefix(billPrefix);
  const safeFy = /^\d{4}$/.test(fyCode) ? fyCode : getIndianFinancialYearCode();
  const safeSeq = Math.max(BILL_FY_START_SEQUENCE, Math.floor(seq || BILL_FY_START_SEQUENCE));
  return `${receiptPrefix}${safeFy}${safeSeq}`;
}

export function isAutoFyReceiptNumber(
  receiptNumber: string,
  billPrefix: string = BILL_NUMBER_PREFIX
): boolean {
  const receiptPrefix = getReceiptPrefix(billPrefix);
  return new RegExp(`^${receiptPrefix}\\d{4}\\d{3,}$`, 'i').test(String(receiptNumber ?? '').trim());
}

export function getNextReceiptSequenceForFy(
  existingReceiptNumbers: readonly string[],
  fyCode: string,
  billPrefix: string = BILL_NUMBER_PREFIX
): number {
  const receiptPrefix = getReceiptPrefix(billPrefix);
  const safeFy = /^\d{4}$/.test(fyCode) ? fyCode : getIndianFinancialYearCode();
  const regex = new RegExp(`^${receiptPrefix}${safeFy}(\\d+)$`, 'i');
  let maxSeq = BILL_FY_START_SEQUENCE - 1;
  for (const raw of existingReceiptNumbers) {
    const m = String(raw ?? '').trim().match(regex);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return Math.max(BILL_FY_START_SEQUENCE, maxSeq + 1);
}

export function getNextReceiptNumberForFy(
  existingReceiptNumbers: readonly string[],
  isoDate?: string,
  billPrefix: string = BILL_NUMBER_PREFIX
): string {
  const fyCode = getIndianFinancialYearCode(isoDate);
  const nextSeq = getNextReceiptSequenceForFy(existingReceiptNumbers, fyCode, billPrefix);
  return formatFyReceiptNumber(fyCode, nextSeq, billPrefix);
}

export function getQuotePrefix(billPrefix: string = BILL_NUMBER_PREFIX): string {
  return `${cleanPrefix(billPrefix)}Q`;
}

export function formatFyQuoteNumber(
  fyCode: string,
  seq: number,
  billPrefix: string = BILL_NUMBER_PREFIX
): string {
  const quotePrefix = getQuotePrefix(billPrefix);
  const safeFy = /^\d{4}$/.test(fyCode) ? fyCode : getIndianFinancialYearCode();
  const safeSeq = Math.max(BILL_FY_START_SEQUENCE, Math.floor(seq || BILL_FY_START_SEQUENCE));
  return `${quotePrefix}${safeFy}${safeSeq}`;
}

export function isAutoFyQuoteNumber(
  quoteNumber: string,
  billPrefix: string = BILL_NUMBER_PREFIX
): boolean {
  const quotePrefix = getQuotePrefix(billPrefix);
  return new RegExp(`^${quotePrefix}\\d{4}\\d{3,}$`, 'i').test(String(quoteNumber ?? '').trim());
}

export function getNextQuoteNumberForFy(
  existingNumbers: readonly string[],
  isoDate?: string,
  billPrefix: string = BILL_NUMBER_PREFIX
): string {
  const quotePrefix = getQuotePrefix(billPrefix);
  const fyCode = getIndianFinancialYearCode(isoDate);
  const regex = new RegExp(`^${quotePrefix}${fyCode}(\\d+)$`, 'i');
  let maxSeq = BILL_FY_START_SEQUENCE - 1;
  for (const raw of existingNumbers) {
    const m = String(raw ?? '').trim().match(regex);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return formatFyQuoteNumber(fyCode, Math.max(BILL_FY_START_SEQUENCE, maxSeq + 1), billPrefix);
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return getTodayIso();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultReceiptDraft(
  profile: BusinessProfile,
  existingReceiptNumbers: readonly string[] = [],
  firmId: FirmWorkspaceId = 'primary',
  linkedBill?: SavedBill | null
): ReceiptDraft {
  const firm = getFirmConfig(firmId);
  const receiptDate = getTodayIso();
  const receiptNumber = getNextReceiptNumberForFy(
    existingReceiptNumbers,
    receiptDate,
    firm.billPrefix
  );

  if (linkedBill) {
    const billTotal = round2(Math.max(0, linkedBill.grandTotal || 0));
    const alreadyPaid =
      linkedBill.paymentStatus === 'paid'
        ? billTotal
        : linkedBill.paymentStatus === 'partial'
        ? round2(Math.max(0, linkedBill.paidAmount || 0))
        : 0;
    const dueBalance = round2(Math.max(0, billTotal - alreadyPaid));
    const suggestedAmount = dueBalance > 0 ? dueBalance : billTotal;
    const balanceAfter = round2(Math.max(0, billTotal - alreadyPaid - suggestedAmount));

    return {
      templateId: linkedBill.templateId || profile.templateId || firm.defaultTemplateId,
      receiptNumber,
      receiptDate,
      currencySymbol: linkedBill.currencySymbol || profile.currencySymbol || '₹',
      receivedFrom: linkedBill.customerName || '',
      customerPhone: linkedBill.customerPhone || '',
      customerGstin: linkedBill.customerGstin || '',
      amountReceived: suggestedAmount,
      amountInWords: amountToIndianWords(suggestedAmount),
      paymentMode: 'upi',
      referenceNo: '',
      instrumentDate: '',
      paymentFor: `Payment against Bill No. ${linkedBill.billNumber}`,
      notes: '',
      linkedBillId: linkedBill.id || '',
      linkedBillNumber: linkedBill.billNumber || '',
      linkedBillTotal: billTotal,
      balanceAfterPayment: balanceAfter,
      showStamp: profile.defaultShowSignature !== false,
    };
  }

  return {
    templateId: profile.templateId || firm.defaultTemplateId,
    receiptNumber,
    receiptDate,
    currencySymbol: profile.currencySymbol || '₹',
    receivedFrom: '',
    customerPhone: '',
    customerGstin: '',
    amountReceived: 0,
    amountInWords: amountToIndianWords(0),
    paymentMode: 'cash',
    referenceNo: '',
    instrumentDate: '',
    paymentFor: '',
    notes: '',
    linkedBillId: '',
    linkedBillNumber: '',
    linkedBillTotal: 0,
    balanceAfterPayment: 0,
    showStamp: profile.defaultShowSignature !== false,
  };
}

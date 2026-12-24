export type GstMode = 'CGST_SGST' | 'IGST';
export type DiscountType = 'flat' | 'percent';
export type PaymentStatus = 'paid' | 'unpaid' | 'partial';
export type AppTab = 'editor' | 'history' | 'settings';
export type BillTemplateId =
  | 'original'
  | 'slate-indigo'
  | 'emerald-teal'
  | 'charcoal-gold'
  | 'crimson-navy';

export type LogoId =
  | 'original'
  | 'apex-prism'
  | 'nexus-hex'
  | 'emerald-signal'
  | 'charcoal-orbit'
  | 'crimson-bolt'
  | 'monolith-cube';

export interface BillLineItem {
  id: string;
  description: string;
  qty: string;
  rate: string;
  amount: number;
}

export interface SavedCustomer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  gstin: string;
  updatedByEmail?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ServicePreset {
  id: string;
  ownerId: string;
  description: string;
  defaultQty: string;
  defaultRate: string;
  updatedByEmail?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BusinessProfile {
  ownerId: string;
  templateId: BillTemplateId;
  logoId?: LogoId;
  businessName: string;
  businessLine1: string;
  businessLine2: string;
  tagline: string;
  proprietor: string;
  address: string;
  phone: string;
  email: string;
  bankName: string;
  accountNo: string;
  ifsc: string;
  gstin: string;
  terms: string[];
  defaultTitle: string;
  billPrefix: string;
  nextBillNumber: number;
  padDigits: number;
  currencySymbol: string;
  defaultGstEnabled: boolean;
  defaultGstRate: number;
  defaultGstMode: GstMode;
  defaultShowWords: boolean;
  defaultShowSignature: boolean;
  signatureWidth: number;
  signatureOffsetY: number;
  useCustomHeader: boolean;
  upiId: string;
  upiName: string;
  defaultShowUpiQr: boolean;
  updatedByEmail?: string;
}

export interface SignatureAsset {
  ownerId: string;
  dataUrl: string;
  fileName: string;
}

export interface BillDraft {
  id?: string;
  templateId?: BillTemplateId;
  billNumber: string;
  billDate: string;
  docTitle: string;
  customerName: string;
  customerPhone: string;
  customerGstin: string;
  currencySymbol: string;
  items: BillLineItem[];
  discountEnabled: boolean;
  discountType: DiscountType;
  discountValue: number;
  gstEnabled: boolean;
  gstMode: GstMode;
  gstRate: number;
  showWords: boolean;
  showSignature: boolean;
  showUpiQr: boolean;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  notes: string;
  createdByEmail?: string;
  updatedByEmail?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SavedBill extends BillDraft {
  id: string;
  ownerId: string;
  templateId: BillTemplateId;
  subtotal: number;
  discountAmount: number;
  gstAmount: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
  pageCount: number;
  createdByEmail: string;
  updatedByEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BillTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  roundOff: number;
  grandTotal: number;
  amountInWords: string;
  hasAnyNumericValue: boolean;
}

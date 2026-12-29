import { FirmWorkspaceId } from '../lib/authAllowlist';

export type GstMode = 'CGST_SGST' | 'IGST';
export type DiscountType = 'flat' | 'percent';
export type PaymentStatus = 'paid' | 'unpaid' | 'partial';
export type DocType = 'bill' | 'quote';
export type QuoteStatus = 'draft' | 'sent' | 'accepted';
export type AppTab = 'editor' | 'receipts' | 'cards' | 'history' | 'ledger' | 'settings';
export type PaymentMode = 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'card';
export type ReceiptPrintLayout = 'single-top' | 'three-up';
export type ReceiptCopyLabelMode = 'copy-labels' | 'identical';
export type BillTemplateId =
  | 'original'
  | 'slate-indigo'
  | 'emerald-teal'
  | 'charcoal-gold'
  | 'crimson-navy'
  | 'aquatic-wave'
  | 'carbon-motorsport'
  | 'prokrit-emerald';

export type LogoId = 'original' | 'apex-prism' | 'aqua-pets' | 'dcg' | 'prokrit';

export type { FirmWorkspaceId };

export interface BillLineItem {
  id: string;
  description: string;
  hsnCode?: string;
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
  docType?: DocType;
  validUntil?: string;
  quoteStatus?: QuoteStatus;
  showHsn?: boolean;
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

export interface ReceiptDraft {
  id?: string;
  templateId?: BillTemplateId;
  receiptNumber: string;
  receiptDate: string;
  currencySymbol: string;
  receivedFrom: string;
  customerPhone: string;
  customerGstin: string;
  amountReceived: number;
  amountInWords: string;
  paymentMode: PaymentMode;
  referenceNo: string;
  instrumentDate: string;
  paymentFor: string;
  notes: string;
  linkedBillId: string;
  linkedBillNumber: string;
  linkedBillTotal: number;
  balanceAfterPayment: number;
  showStamp: boolean;
  createdByEmail?: string;
  updatedByEmail?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SavedReceipt extends ReceiptDraft {
  id: string;
  ownerId: string;
  workspaceId: FirmWorkspaceId;
  templateId: BillTemplateId;
  createdByEmail: string;
  updatedByEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type BusinessCardTemplateId =
  | 'executive-split'
  | 'midnight-corporate'
  | 'photo-showcase'
  | 'minimal-studio'
  | 'architectural-banner'
  | 'signature-ribbon'
  | 'aurora-luxe'
  | 'sunset-ember'
  | 'oceanic-silk'
  | 'emerald-noir'
  | 'rose-gold-velvet'
  | 'frost-prism'
  | 'champagne-noir'
  | 'marble-atelier'
  | 'royal-sapphire'
  | 'terracotta-editorial'
  | 'cyber-carbon'
  | 'nordic-mono';

export type CardFontFamilyId =
  | 'plus-jakarta'
  | 'outfit'
  | 'dm-sans'
  | 'manrope'
  | 'oswald'
  | 'playfair'
  | 'cormorant'
  | 'cinzel'
  | 'jetbrains-mono';

export type CardLineSizeKey =
  | 'businessNamePx'
  | 'taglinePx'
  | 'proprietorPx'
  | 'rolePx'
  | 'phonePx'
  | 'emailPx'
  | 'websitePx'
  | 'addressPx'
  | 'gstinPx'
  | 'backHeadingPx'
  | 'servicesPx';

export type CardLineSizesPx = Partial<Record<CardLineSizeKey, number>>;

export type CardTextColorKey =
  | 'brandColor'
  | 'peopleColor'
  | 'contactColor'
  | 'backColor';

export type CardTextColors = Partial<Record<CardTextColorKey, string>>;

export type CardContainerScaleKey =
  | 'logoScale'
  | 'photosScale'
  | 'headerScale'
  | 'servicesBoxScale'
  | 'contactsBoxScale';

export type CardContainerScales = Partial<Record<CardContainerScaleKey, number>>;

export type CardSpacingKey =
  | 'cardPaddingPx'
  | 'sectionGapPx'
  | 'serviceGapPx';

export type CardSpacingConfig = Partial<Record<CardSpacingKey, number>>;

export interface CardStyleConfig {
  fontFamily: CardFontFamilyId;
  titleScale: number;
  nameScale: number;
  contactScale: number;
  servicesScale: number;
  headerX: number;
  headerY: number;
  bodyX: number;
  bodyY: number;
  qrSizeScale: number;
  qrX: number;
  qrY: number;
  lineSizesPx?: CardLineSizesPx;
  textColors?: CardTextColors;
  matchIconsToText?: boolean;
  containerScales?: CardContainerScales;
  spacing?: CardSpacingConfig;
}

export type CardPrintOrientation = 'landscape-18x12' | 'portrait-12x18';
export type CardCutGuideMode = 'crop-marks' | 'dashed-lines' | 'tight-grid';
export type CardSheetSideMode = 'front' | 'back' | 'duplex';
export type CardSideView = 'front' | 'back' | 'both';
export type CardLayoutMode = 'front-only' | 'front-back';

export interface BusinessCardDraft {
  id?: string;
  label: string;
  templateId: BusinessCardTemplateId;
  accentColor: string;
  businessName: string;
  tagline: string;
  proprietorName: string;
  roleTitle: string;
  phone: string;
  altPhone: string;
  email: string;
  website: string;
  address: string;
  gstin: string;
  services: string[];
  cardSideMode?: CardLayoutMode;
  showLogo: boolean;
  showQr: boolean;
  showPhotos: boolean;
  useCustomPhoto: boolean;
  customPhotoDataUrl: string;
  customLogoDataUrl: string;
  backHeading: string;
  styleConfig?: CardStyleConfig;
  createdByEmail?: string;
  updatedByEmail?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SavedBusinessCard extends BusinessCardDraft {
  id: string;
  ownerId: string;
  workspaceId: FirmWorkspaceId;
  createdByEmail: string;
  updatedByEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
}


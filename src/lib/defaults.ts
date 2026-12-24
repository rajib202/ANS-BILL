import { BillDraft, BillLineItem, BillTemplateId, BusinessProfile, LogoId } from '../types/billing';

export const DEFAULT_STAMP_URL = '/assets/bill/default_stamp.png';

export interface BrandLogoMeta {
  id: LogoId;
  name: string;
  style: string;
  src: string;
}

export const BRAND_LOGOS: BrandLogoMeta[] = [
  {
    id: 'original',
    name: 'Original Classic',
    style: 'Current AN emblem',
    src: '/assets/bill/logo_mark.png',
  },
  {
    id: 'apex-prism',
    name: 'Apex Prism',
    style: 'Navy & Cyan folded A',
    src: '/assets/bill/logos/apex_prism.png',
  },
  {
    id: 'nexus-hex',
    name: 'Nexus Hex',
    style: 'Slate & Indigo AN hex',
    src: '/assets/bill/logos/nexus_hex.png',
  },
  {
    id: 'emerald-signal',
    name: 'Emerald Signal',
    style: 'Teal signal A mark',
    src: '/assets/bill/logos/emerald_signal.png',
  },
  {
    id: 'charcoal-orbit',
    name: 'Charcoal Orbit',
    style: 'Executive gold & diamond',
    src: '/assets/bill/logos/charcoal_orbit.png',
  },
  {
    id: 'crimson-bolt',
    name: 'Crimson Vector',
    style: 'Navy & Red fiber spark',
    src: '/assets/bill/logos/crimson_bolt.png',
  },
  {
    id: 'monolith-cube',
    name: 'Monolith Net',
    style: 'Isometric blue hexagon',
    src: '/assets/bill/logos/monolith_cube.png',
  },
];

export const VALID_LOGO_IDS: LogoId[] = BRAND_LOGOS.map((l) => l.id);

export function normalizeLogoId(val: unknown): LogoId {
  if (typeof val === 'string' && VALID_LOGO_IDS.includes(val as LogoId)) {
    return val as LogoId;
  }
  return 'original';
}

export function getLogoSrc(id: LogoId | undefined): string {
  return BRAND_LOGOS.find((l) => l.id === id)?.src || '/assets/bill/logo_mark.png';
}

export interface BillThemeMeta {
  id: BillTemplateId;
  name: string;
  subtitle: string;
  footerType: 'Photo strip' | 'Minimal vector';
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
    subtitle: 'Exact uploaded memo artwork',
    footerType: 'Photo strip',
    primaryHex: '#0d2a5b',
    secondaryHex: '#1ea2dc',
    accentHex: '#165c96',
    rowTintHex: '#eff6fc',
    borderHex: '#163663',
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

export function normalizeTemplateId(val: unknown): BillTemplateId {
  if (typeof val === 'string' && VALID_TEMPLATE_IDS.includes(val as BillTemplateId)) {
    return val as BillTemplateId;
  }
  return 'original';
}

export function getThemeMeta(id: BillTemplateId | undefined): BillThemeMeta {
  return BILL_THEMES.find((t) => t.id === id) || BILL_THEMES[0];
}

export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  ownerId: '',
  templateId: 'original',
  logoId: 'original',
  businessName: 'ASSAM NET SOLUTIONS',
  businessLine1: 'ASSAM NET',
  businessLine2: 'SOLUTIONS',
  tagline: 'Powering Connectivity & Smart Solutions',
  proprietor: 'MD SADDAM HUSSAIN',
  address: 'Laluka Gaon, A.T. Road, Dibrugarh',
  phone: '+919706760202',
  email: 'assamnetsolutions@gmail.com',
  bankName: 'Punjab National Bank',
  accountNo: '00293000100001086',
  ifsc: 'PUNB0002930',
  gstin: '',
  terms: [
    'All cheques/payments should be made in favor of MD SADDAM HUSSAIN.',
    'Goods/services once delivered will not be taken back or refunded.',
    'Payment is due as per agreed terms upon completion of work.',
    'Subject to Dibrugarh Jurisdiction only.',
  ],
  defaultTitle: 'BILL / CASH MEMO',
  billPrefix: 'ANS-',
  nextBillNumber: 1,
  padDigits: 3,
  currencySymbol: '₹',
  defaultGstEnabled: false,
  defaultGstRate: 18,
  defaultGstMode: 'CGST_SGST',
  defaultShowWords: true,
  defaultShowSignature: true,
  signatureWidth: 120,
  signatureOffsetY: 0,
  useCustomHeader: false,
  upiId: '',
  upiName: 'ASSAM NET SOLUTIONS',
  defaultShowUpiQr: false,
};

export const STARTER_SERVICE_PRESETS: Array<{
  description: string;
  defaultQty: string;
  defaultRate: string;
}> = [
  { description: 'CCTV Camera Installation & Configuration', defaultQty: '1', defaultRate: '1500' },
  { description: 'Electrical Wiring & Point Installation', defaultQty: '1', defaultRate: '800' },
  { description: 'Network Cabling & Router Setup (LAN/Wi-Fi)', defaultQty: '1', defaultRate: '1200' },
  { description: 'Website Development & Maintenance', defaultQty: '1', defaultRate: '8000' },
  { description: 'DVR / NVR Troubleshooting & Servicing', defaultQty: '1', defaultRate: '700' },
];

export function formatBillNumber(prefix: string, seq: number, padDigits: number): string {
  const safeSeq = Math.max(1, Math.floor(seq || 1));
  const safePad = Math.max(1, Math.min(8, Math.floor(padDigits || 3)));
  return `${prefix}${String(safeSeq).padStart(safePad, '0')}`;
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
    qty: '',
    rate: '',
    amount: 0,
  };
}

export function createDefaultBillDraft(profile: BusinessProfile): BillDraft {
  return {
    templateId: profile.templateId || 'original',
    billNumber: formatBillNumber(profile.billPrefix, profile.nextBillNumber, profile.padDigits),
    billDate: getTodayIso(),
    docTitle: profile.defaultGstEnabled ? 'TAX INVOICE' : profile.defaultTitle,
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

export function isHeaderMatchingDefault(profile: BusinessProfile): boolean {
  return (
    !profile.useCustomHeader &&
    profile.businessLine1.trim() === DEFAULT_BUSINESS_PROFILE.businessLine1 &&
    profile.businessLine2.trim() === DEFAULT_BUSINESS_PROFILE.businessLine2 &&
    profile.tagline.trim() === DEFAULT_BUSINESS_PROFILE.tagline &&
    profile.proprietor.trim() === DEFAULT_BUSINESS_PROFILE.proprietor &&
    profile.address.trim() === DEFAULT_BUSINESS_PROFILE.address &&
    profile.phone.trim() === DEFAULT_BUSINESS_PROFILE.phone &&
    profile.email.trim() === DEFAULT_BUSINESS_PROFILE.email &&
    !profile.gstin.trim()
  );
}

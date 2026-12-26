import { BillTemplateId, BusinessProfile, FirmWorkspaceId, LogoId } from '../types/billing';

export interface FirmServiceItem {
  label: string;
  img?: string;
}

export interface FirmStarterPreset {
  description: string;
  defaultQty: string;
  defaultRate: string;
}

export interface FirmConfig {
  id: FirmWorkspaceId;
  name: string;
  upperName: string;
  shortName: string;
  businessLine1: string;
  businessLine2: string;
  email: string;
  billPrefix: string;
  logoId: LogoId;
  logoSrc: string;
  iconLogoSrc: string;
  logoIsSquare: boolean;
  fullLogoOnlyOnDocs?: boolean;
  tagline: string;
  taglinePresets: string[];
  categoryLabel: string;
  defaultTemplateId: BillTemplateId;
  hasDefaultStamp: boolean;
  defaultStampUrl: string;
  defaultStampLabel: string;
  defaultStampMaxWidth: number;
  defaultStampMaxHeight: number;
  accentHex: string;
  accentHoverHex: string;
  accentSecondaryHex: string;
  accentSoftBg: string;
  accentSoftBorder: string;
  headerGradient: string;
  services: FirmServiceItem[];
  footerSummary: string;
  starterPresets: FirmStarterPreset[];
}

const SHARED_BASE_DETAILS = {
  proprietor: 'MD SADDAM HUSSAIN',
  address: 'Laluka Gaon, A.T. Road, Dibrugarh',
  phone: '+919706760202',
  bankName: 'Punjab National Bank',
  accountNo: '00293000100001086',
  ifsc: 'PUNB0002930',
  terms: [
    'All cheques/payments should be made in favor of MD SADDAM HUSSAIN.',
    'Goods/services once delivered will not be taken back or refunded.',
    'Payment is due as per agreed terms upon completion of work.',
    'Subject to Dibrugarh Jurisdiction only.',
  ],
};

export const FIRMS: FirmConfig[] = [
  {
    id: 'primary',
    name: 'Assam Net Solutions',
    upperName: 'ASSAM NET SOLUTIONS',
    shortName: 'ANS',
    businessLine1: 'ASSAM NET',
    businessLine2: 'SOLUTIONS',
    email: 'assamnetsolutions@gmail.com',
    billPrefix: 'ANS',
    logoId: 'apex-prism',
    logoSrc: '/assets/bill/logos/apex_prism.png',
    iconLogoSrc: '/assets/bill/logos/apex_prism.png',
    logoIsSquare: true,
    tagline: 'Powering Connectivity, Security & Smart IT Solutions',
    taglinePresets: [
      'Powering Connectivity, Security & Smart IT Solutions',
      'Engineering Seamless Power, Surveillance & Web Systems',
      'Trusted Electrical, CCTV & Network Infrastructure Partner',
    ],
    categoryLabel: 'Electrical, CCTV, Networking & Web',
    defaultTemplateId: 'original',
    hasDefaultStamp: true,
    defaultStampUrl: '/assets/bill/default_stamp.png',
    defaultStampLabel: 'Round Double-Ring Stamp & Signature',
    defaultStampMaxWidth: 122,
    defaultStampMaxHeight: 118,
    accentHex: '#0F2D5E',
    accentHoverHex: '#15538E',
    accentSecondaryHex: '#1EA2DC',
    accentSoftBg: '#EFF6FC',
    accentSoftBorder: '#C6DCEF',
    headerGradient: 'linear-gradient(90deg, #0d2a5b 0%, #165c96 52%, #1ea2dc 100%)',
    services: [
      { label: 'Electrical Services', img: '/assets/bill/service_1_electrical.png' },
      { label: 'CCTV Camera Installation', img: '/assets/bill/service_2_cctv.png' },
      { label: 'Networking Services', img: '/assets/bill/service_3_networking.png' },
      { label: 'Web Development', img: '/assets/bill/service_4_web.png' },
    ],
    footerSummary: 'Electrical · CCTV Security · Enterprise Networking · Web Development',
    starterPresets: [
      { description: 'CCTV Camera Installation & Configuration', defaultQty: '1', defaultRate: '1500' },
      { description: 'Electrical Wiring & Point Installation', defaultQty: '1', defaultRate: '800' },
      { description: 'Network Cabling & Router Setup (LAN/Wi-Fi)', defaultQty: '1', defaultRate: '1200' },
      { description: 'Website Development & Maintenance', defaultQty: '1', defaultRate: '8000' },
      { description: 'DVR / NVR Troubleshooting & Servicing', defaultQty: '1', defaultRate: '700' },
    ],
  },
  {
    id: 'aqua-pets',
    name: 'Aqua Pets Dibrugarh',
    upperName: 'AQUA PETS DIBRUGARH',
    shortName: 'APD',
    businessLine1: 'AQUA PETS',
    businessLine2: 'DIBRUGARH',
    email: 'aquapets.dbr@gmail.com',
    billPrefix: 'APD',
    logoId: 'aqua-pets',
    logoSrc: '/assets/bill/logos/aqua_pets_full.png',
    iconLogoSrc: '/assets/aistudio/1798251762864_4b08789f.png',
    logoIsSquare: false,
    fullLogoOnlyOnDocs: true,
    tagline: 'Curated Aquatics, Custom Habitats & Exotic Companions',
    taglinePresets: [
      'Curated Aquatics, Custom Habitats & Exotic Companions',
      'Where Aquatic Elegance Meets Living Artistry',
      'Premier Ornamental Fishes, Reef Tanks & Exotic Care',
    ],
    categoryLabel: 'Aquarium Fishes, Tanks & Exotic Pets',
    defaultTemplateId: 'aquatic-wave',
    hasDefaultStamp: true,
    defaultStampUrl: '/assets/bill/stamps/stamp_aqua_pets.png',
    defaultStampLabel: 'Round Vintage Beaded Stamp & Signature',
    defaultStampMaxWidth: 124,
    defaultStampMaxHeight: 120,
    accentHex: '#0F766E',
    accentHoverHex: '#0D9488',
    accentSecondaryHex: '#059669',
    accentSoftBg: '#F0FDFA',
    accentSoftBorder: '#99F6E4',
    headerGradient: 'linear-gradient(90deg, #064e3b 0%, #0f766e 52%, #10b981 100%)',
    services: [
      { label: 'Aquarium Fishes', img: '/assets/bill/services/apd_1_fishes.jpg' },
      { label: 'Aquarium Accessories', img: '/assets/bill/services/apd_2_accessories.jpg' },
      { label: 'Custom Aquariums', img: '/assets/bill/services/apd_3_aquariums.jpg' },
      { label: 'Exotic Pets', img: '/assets/bill/services/apd_4_pets.jpg' },
    ],
    footerSummary: 'Aquarium Fishes · Accessories · Custom Aquariums · Exotic Pets',
    starterPresets: [
      { description: 'Ornamental / Tropical Aquarium Fish', defaultQty: '1', defaultRate: '300' },
      { description: 'Glass Aquarium Tank Setup', defaultQty: '1', defaultRate: '3500' },
      { description: 'Aquarium Filter, Heater & Air Pump', defaultQty: '1', defaultRate: '850' },
      { description: 'Fish Food, Plants & Water Conditioner', defaultQty: '1', defaultRate: '250' },
      { description: 'Exotic Pet & Habitat Accessories', defaultQty: '1', defaultRate: '1800' },
    ],
  },
  {
    id: 'dcg',
    name: 'Dibrugarh Car Graphix',
    upperName: 'DIBRUGARH CAR GRAPHIX',
    shortName: 'DCG',
    businessLine1: 'DIBRUGARH',
    businessLine2: 'CAR GRAPHIX',
    email: 'rajibhussaindbr@gmail.com',
    billPrefix: 'DCG',
    logoId: 'dcg',
    logoSrc: '/assets/bill/logos/dcg_mark.png',
    iconLogoSrc: '/assets/bill/logos/dcg_mark.png',
    logoIsSquare: false,
    tagline: 'Precision Automotive Wraps & Architectural Signage',
    taglinePresets: [
      'Precision Automotive Wraps & Architectural Signage',
      'Defining Style in Vehicle Graphics, 3D Plates & LED',
      'Bespoke Auto Restyling & Custom Brand Identity Studio',
    ],
    categoryLabel: 'Wrapping, Nameplates & Signboards',
    defaultTemplateId: 'carbon-motorsport',
    hasDefaultStamp: true,
    defaultStampUrl: '/assets/bill/stamps/stamp_dcg.png',
    defaultStampLabel: 'Round Vintage Notary Seal & Signature',
    defaultStampMaxWidth: 126,
    defaultStampMaxHeight: 120,
    accentHex: '#B91C1C',
    accentHoverHex: '#991B1B',
    accentSecondaryHex: '#111827',
    accentSoftBg: '#FEF2F2',
    accentSoftBorder: '#FECACA',
    headerGradient: 'linear-gradient(90deg, #0a0a0a 0%, #1f2937 52%, #dc2626 100%)',
    services: [
      { label: 'Car & Bike Wrapping', img: '/assets/bill/services/dcg_1_wrapping.jpg' },
      { label: 'Custom Nameplates', img: '/assets/bill/services/dcg_2_nameplates.jpg' },
      { label: 'LED & Signboards', img: '/assets/bill/services/dcg_3_signboards.jpg' },
      { label: 'Vehicle Graphics', img: '/assets/bill/services/dcg_4_graphics.jpg' },
    ],
    footerSummary: 'Car & Bike Wrapping · Nameplates · Signboards · Vehicle Graphics',
    starterPresets: [
      { description: 'Full Car Vinyl Wrapping (Matte / Gloss)', defaultQty: '1', defaultRate: '18000' },
      { description: 'Bike Tank & Fairing Wrapping', defaultQty: '1', defaultRate: '2500' },
      { description: '3D Acrylic / Steel Nameplate', defaultQty: '1', defaultRate: '1200' },
      { description: 'LED Glow Signboard Fabrication', defaultQty: '1', defaultRate: '6500' },
      { description: 'Custom Decals & Racing Stripes', defaultQty: '1', defaultRate: '900' },
    ],
  },
  {
    id: 'prokrit',
    name: 'Prokrit Solutions',
    upperName: 'PROKRIT SOLUTIONS',
    shortName: 'PS',
    businessLine1: 'PROKRIT',
    businessLine2: 'SOLUTIONS',
    email: 'prokritsolutions@gmail.com',
    billPrefix: 'PS',
    logoId: 'prokrit',
    logoSrc: '/assets/bill/logos/prokrit_mark.png',
    iconLogoSrc: '/assets/bill/logos/prokrit_mark.png',
    logoIsSquare: true,
    tagline: 'Integrated Power, Surveillance & Digital Engineering',
    taglinePresets: [
      'Integrated Power, Surveillance & Digital Engineering',
      'Smart Electrical, Security & Web Innovation',
      'Reliable Tech Infrastructure for Homes & Enterprises',
    ],
    categoryLabel: 'Electrical, CCTV, Networking & Web',
    defaultTemplateId: 'prokrit-emerald',
    hasDefaultStamp: true,
    defaultStampUrl: '/assets/bill/stamps/stamp_prokrit.png',
    defaultStampLabel: 'Round Vintage Rope Stamp & Signature',
    defaultStampMaxWidth: 124,
    defaultStampMaxHeight: 120,
    accentHex: '#15803D',
    accentHoverHex: '#166534',
    accentSecondaryHex: '#16A34A',
    accentSoftBg: '#F0FDF4',
    accentSoftBorder: '#BBF7D0',
    headerGradient: 'linear-gradient(90deg, #0f172a 0%, #15803d 56%, #22c55e 100%)',
    services: [
      { label: 'Electrical Services', img: '/assets/bill/service_1_electrical.png' },
      { label: 'CCTV Installation Services', img: '/assets/bill/service_2_cctv.png' },
      { label: 'Networking Services', img: '/assets/bill/service_3_networking.png' },
      { label: 'Web Development', img: '/assets/bill/service_4_web.png' },
    ],
    footerSummary: 'Electrical · CCTV Installation · Networking · Web Development',
    starterPresets: [
      { description: 'Electrical Wiring & Point Installation', defaultQty: '1', defaultRate: '800' },
      { description: 'CCTV Camera Installation & Configuration', defaultQty: '1', defaultRate: '1500' },
      { description: 'Network Cabling & Router Setup (LAN/Wi-Fi)', defaultQty: '1', defaultRate: '1200' },
      { description: 'Website Development & Maintenance', defaultQty: '1', defaultRate: '8000' },
      { description: 'DVR / NVR Troubleshooting & Servicing', defaultQty: '1', defaultRate: '700' },
    ],
  },
];

export const LEGACY_DEFAULT_TAGLINES: Record<FirmWorkspaceId, string[]> = {
  primary: ['Powering Connectivity & Smart Solutions'],
  'aqua-pets': ['Aquarium Fishes, Accessories & Exotic Pets'],
  dcg: ['Car & Bike Wrapping, Nameplates & Signboards'],
  prokrit: ['Electrical, CCTV, Networking & Web Solutions'],
};

export function isLegacyDefaultTagline(
  firmId: FirmWorkspaceId,
  tagline: string | null | undefined
): boolean {
  const normalized = String(tagline ?? '').trim().toLowerCase();
  if (!normalized) return false;
  return (LEGACY_DEFAULT_TAGLINES[firmId] || []).some(
    (legacy) => legacy.toLowerCase() === normalized
  );
}

export function getFirmConfig(firmId: FirmWorkspaceId | string | null | undefined): FirmConfig {
  return FIRMS.find((f) => f.id === firmId) || FIRMS[0];
}

export function getDefaultFirmForEmail(email: string | null | undefined): FirmWorkspaceId {
  const lower = String(email ?? '').trim().toLowerCase();
  const matched = FIRMS.find((f) => f.email.toLowerCase() === lower);
  return matched ? matched.id : 'primary';
}

export function buildDefaultProfileForFirm(firmId: FirmWorkspaceId): BusinessProfile {
  const firm = getFirmConfig(firmId);
  return {
    ownerId: '',
    templateId: firm.defaultTemplateId,
    logoId: firm.logoId,
    businessName: firm.upperName,
    businessLine1: firm.businessLine1,
    businessLine2: firm.businessLine2,
    tagline: firm.tagline,
    proprietor: SHARED_BASE_DETAILS.proprietor,
    address: SHARED_BASE_DETAILS.address,
    phone: SHARED_BASE_DETAILS.phone,
    email: firm.email,
    bankName: SHARED_BASE_DETAILS.bankName,
    accountNo: SHARED_BASE_DETAILS.accountNo,
    ifsc: SHARED_BASE_DETAILS.ifsc,
    gstin: '',
    terms: [...SHARED_BASE_DETAILS.terms],
    defaultTitle: 'BILL / CASH MEMO',
    billPrefix: firm.billPrefix,
    nextBillNumber: 101,
    padDigits: 3,
    currencySymbol: '₹',
    defaultGstEnabled: false,
    defaultGstRate: 18,
    defaultGstMode: 'CGST_SGST',
    defaultShowWords: true,
    defaultShowSignature: true,
    signatureWidth: firm.defaultStampMaxWidth,
    signatureOffsetY: 0,
    useCustomHeader: false,
    upiId: '',
    upiName: firm.upperName,
    defaultShowUpiQr: false,
  };
}

export function getFirmLogoById(logoId?: LogoId, fallbackFirmId?: FirmWorkspaceId): string {
  if (logoId) {
    const byLogo = FIRMS.find((f) => f.logoId === logoId);
    if (byLogo) return byLogo.logoSrc;
  }
  if (fallbackFirmId) {
    return getFirmConfig(fallbackFirmId).logoSrc;
  }
  return FIRMS[0].logoSrc;
}

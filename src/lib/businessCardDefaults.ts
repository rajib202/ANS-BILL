import {
  BusinessCardDraft,
  BusinessCardTemplateId,
  BusinessProfile,
  CardContainerScaleKey,
  CardContainerScales,
  CardFontFamilyId,
  CardLineSizeKey,
  CardLineSizesPx,
  CardSpacingConfig,
  CardSpacingKey,
  CardStyleConfig,
  CardTextColorKey,
  CardTextColors,
  FirmWorkspaceId,
} from '../types/billing';
import { getFirmConfig } from './firms';
import { formatSingleLineAddress, joinAddressLines, splitAddressLines } from './addressLines';

export interface CardTemplateOption {
  id: BusinessCardTemplateId;
  name: string;
  subtitle: string;
  usesDarkFront: boolean;
  highlightsPhotos: boolean;
  category?: 'classic' | 'gradient' | 'luxury';
}

export interface CardFontOption {
  id: CardFontFamilyId;
  label: string;
  category: string;
  cssFamily: string;
}

export const CARD_FONT_OPTIONS: CardFontOption[] = [
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    category: 'Default Sans',
    cssFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'outfit',
    label: 'Outfit',
    category: 'Geometric Sans',
    cssFamily: '"Outfit", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    category: 'Clean Corporate',
    cssFamily: '"DM Sans", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'manrope',
    label: 'Manrope',
    category: 'Modern Tech',
    cssFamily: '"Manrope", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'oswald',
    label: 'Oswald',
    category: 'Bold Condensed',
    cssFamily: '"Oswald", system-ui, sans-serif',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    category: 'Editorial Serif',
    cssFamily: '"Playfair Display", Georgia, serif',
  },
  {
    id: 'cormorant',
    label: 'Cormorant Garamond',
    category: 'Classic Serif',
    cssFamily: '"Cormorant Garamond", Georgia, serif',
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    category: 'Luxury Engraved',
    cssFamily: '"Cinzel", Georgia, serif',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    category: 'Technical Mono',
    cssFamily: '"JetBrains Mono", ui-monospace, monospace',
  },
];

export const VALID_CARD_FONT_IDS: CardFontFamilyId[] = CARD_FONT_OPTIONS.map((f) => f.id);

export const CARD_LINE_SIZE_MIN = 5;
export const CARD_LINE_SIZE_MAX = 44;
export const CARD_LINE_SIZE_STEP = 0.5;

export const CARD_LINE_SIZE_KEYS: CardLineSizeKey[] = [
  'businessNamePx',
  'taglinePx',
  'proprietorPx',
  'rolePx',
  'phonePx',
  'emailPx',
  'websitePx',
  'addressPx',
  'gstinPx',
  'backHeadingPx',
  'servicesPx',
];

export const DEFAULT_CARD_STYLE_CONFIG: CardStyleConfig = {
  fontFamily: 'plus-jakarta',
  titleScale: 1,
  nameScale: 1,
  contactScale: 1,
  servicesScale: 1,
  headerX: 0,
  headerY: 0,
  bodyX: 0,
  bodyY: 0,
  qrSizeScale: 1,
  qrX: 0,
  qrY: 0,
};

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  return Math.round(clamped * 100) / 100;
}

export function clampHalfPx(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return undefined;
  const clamped = Math.min(CARD_LINE_SIZE_MAX, Math.max(CARD_LINE_SIZE_MIN, num));
  return Math.round(clamped * 2) / 2;
}

export function normalizeCardLineSizesPx(raw?: Partial<Record<string, unknown>> | null): CardLineSizesPx {
  if (!raw || typeof raw !== 'object') return {};
  const out: CardLineSizesPx = {};
  for (const key of CARD_LINE_SIZE_KEYS) {
    const snapped = clampHalfPx(raw[key]);
    if (snapped !== undefined) {
      out[key] = snapped;
    }
  }
  return out;
}

export const CARD_TEXT_COLOR_KEYS: CardTextColorKey[] = [
  'brandColor',
  'peopleColor',
  'contactColor',
  'backColor',
];

export const CARD_TEXT_COLOR_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Ink Black', hex: '#0F172A' },
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Slate Gray', hex: '#475569' },
  { label: 'Navy Blue', hex: '#0F2D5E' },
  { label: 'Teal', hex: '#0F766E' },
  { label: 'Emerald', hex: '#15803D' },
  { label: 'Crimson', hex: '#B91C1C' },
  { label: 'Champagne Gold', hex: '#D4AF37' },
];

export function normalizeHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let cleaned = raw.trim();
  if (!cleaned) return undefined;
  if (!cleaned.startsWith('#')) cleaned = `#${cleaned}`;
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return undefined;
}

export function normalizeCardTextColors(raw?: Partial<Record<string, unknown>> | null): CardTextColors {
  if (!raw || typeof raw !== 'object') return {};
  const out: CardTextColors = {};
  for (const key of CARD_TEXT_COLOR_KEYS) {
    const hex = normalizeHexColor(raw[key]);
    if (hex) out[key] = hex;
  }
  return out;
}

export const CARD_CONTAINER_SCALE_BOUNDS: Record<
  CardContainerScaleKey,
  { min: number; max: number; step: number }
> = {
  logoScale: { min: 0.55, max: 1.65, step: 0.05 },
  photosScale: { min: 0.6, max: 1.5, step: 0.05 },
  headerScale: { min: 0.75, max: 1.35, step: 0.05 },
  servicesBoxScale: { min: 0.7, max: 1.35, step: 0.05 },
  contactsBoxScale: { min: 0.75, max: 1.35, step: 0.05 },
};

export const CARD_CONTAINER_SCALE_KEYS: CardContainerScaleKey[] = [
  'logoScale',
  'photosScale',
  'headerScale',
  'servicesBoxScale',
  'contactsBoxScale',
];

export const CARD_SPACING_BOUNDS: Record<
  CardSpacingKey,
  { min: number; max: number; step: number }
> = {
  cardPaddingPx: { min: 6, max: 26, step: 0.5 },
  sectionGapPx: { min: 1, max: 16, step: 0.5 },
  serviceGapPx: { min: 1, max: 18, step: 0.5 },
};

export const CARD_SPACING_KEYS: CardSpacingKey[] = [
  'cardPaddingPx',
  'sectionGapPx',
  'serviceGapPx',
];

export function normalizeCardContainerScales(
  raw?: Partial<Record<string, unknown>> | null
): CardContainerScales {
  if (!raw || typeof raw !== 'object') return {};
  const out: CardContainerScales = {};
  for (const key of CARD_CONTAINER_SCALE_KEYS) {
    const val = raw[key];
    if (val === undefined || val === null || val === '') continue;
    const { min, max } = CARD_CONTAINER_SCALE_BOUNDS[key];
    const clamped = clampNum(val, min, max, 1);
    if (Math.abs(clamped - 1) >= 0.005) {
      out[key] = clamped;
    }
  }
  return out;
}

export function normalizeCardSpacing(
  raw?: Partial<Record<string, unknown>> | null
): CardSpacingConfig {
  if (!raw || typeof raw !== 'object') return {};
  const out: CardSpacingConfig = {};
  for (const key of CARD_SPACING_KEYS) {
    const val = raw[key];
    if (val === undefined || val === null || val === '') continue;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num)) continue;
    const { min, max } = CARD_SPACING_BOUNDS[key];
    const snapped = Math.round(Math.min(max, Math.max(min, num)) * 2) / 2;
    out[key] = snapped;
  }
  return out;
}

export function getCardSpacingAutoDefaults(
  templateId: BusinessCardTemplateId
): Record<CardSpacingKey, number> {
  const perTemplate: Partial<
    Record<BusinessCardTemplateId, Partial<Record<CardSpacingKey, number>>>
  > = {
    'photo-showcase': { cardPaddingPx: 14, sectionGapPx: 5, serviceGapPx: 7 },
    'minimal-studio': { cardPaddingPx: 16, sectionGapPx: 5, serviceGapPx: 7 },
    'champagne-noir': { cardPaddingPx: 16, sectionGapPx: 4, serviceGapPx: 9 },
    'marble-atelier': { cardPaddingPx: 16, sectionGapPx: 4, serviceGapPx: 8 },
    'midnight-corporate': { cardPaddingPx: 15, sectionGapPx: 5, serviceGapPx: 8 },
    'signature-ribbon': { cardPaddingPx: 15, sectionGapPx: 4, serviceGapPx: 5 },
    'nordic-mono': { cardPaddingPx: 16, sectionGapPx: 4, serviceGapPx: 8 },
  };
  const o = perTemplate[templateId] || {};
  return {
    cardPaddingPx: o.cardPaddingPx ?? 15,
    sectionGapPx: o.sectionGapPx ?? 5,
    serviceGapPx: o.serviceGapPx ?? 7.5,
  };
}

export function getCardFontCss(fontId?: CardFontFamilyId): string {
  const found = CARD_FONT_OPTIONS.find((f) => f.id === fontId);
  return found ? found.cssFamily : CARD_FONT_OPTIONS[0].cssFamily;
}

export function normalizeCardStyleConfig(raw?: Partial<CardStyleConfig> | null): CardStyleConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const fontFamily: CardFontFamilyId =
    typeof src.fontFamily === 'string' &&
    VALID_CARD_FONT_IDS.includes(src.fontFamily as CardFontFamilyId)
      ? (src.fontFamily as CardFontFamilyId)
      : 'plus-jakarta';
  const normalizedLineSizes = normalizeCardLineSizesPx(
    src.lineSizesPx as Partial<Record<string, unknown>> | undefined
  );
  const normalizedTextColors = normalizeCardTextColors(
    src.textColors as Partial<Record<string, unknown>> | undefined
  );
  const normalizedContainerScales = normalizeCardContainerScales(
    src.containerScales as Partial<Record<string, unknown>> | undefined
  );
  const normalizedSpacing = normalizeCardSpacing(
    src.spacing as Partial<Record<string, unknown>> | undefined
  );
  const base: CardStyleConfig = {
    fontFamily,
    titleScale: clampNum(src.titleScale, 0.7, 1.4, 1),
    nameScale: clampNum(src.nameScale, 0.7, 1.4, 1),
    contactScale: clampNum(src.contactScale, 0.75, 1.35, 1),
    servicesScale: clampNum(src.servicesScale, 0.75, 1.35, 1),
    headerX: Math.round(clampNum(src.headerX, -120, 120, 0)),
    headerY: Math.round(clampNum(src.headerY, -80, 80, 0)),
    bodyX: Math.round(clampNum(src.bodyX, -120, 120, 0)),
    bodyY: Math.round(clampNum(src.bodyY, -80, 80, 0)),
    qrSizeScale: clampNum(src.qrSizeScale, 0.55, 1.6, 1),
    qrX: Math.round(clampNum(src.qrX, -140, 140, 0)),
    qrY: Math.round(clampNum(src.qrY, -100, 100, 0)),
  };
  if (Object.keys(normalizedLineSizes).length > 0) {
    base.lineSizesPx = normalizedLineSizes;
  }
  if (Object.keys(normalizedTextColors).length > 0) {
    base.textColors = normalizedTextColors;
  }
  if (src.matchIconsToText === true) {
    base.matchIconsToText = true;
  }
  if (Object.keys(normalizedContainerScales).length > 0) {
    base.containerScales = normalizedContainerScales;
  }
  if (Object.keys(normalizedSpacing).length > 0) {
    base.spacing = normalizedSpacing;
  }
  return base;
}

export function isDefaultCardStyle(cfg?: Partial<CardStyleConfig> | null): boolean {
  const c = normalizeCardStyleConfig(cfg);
  return (
    c.fontFamily === 'plus-jakarta' &&
    c.titleScale === 1 &&
    c.nameScale === 1 &&
    c.contactScale === 1 &&
    c.servicesScale === 1 &&
    c.headerX === 0 &&
    c.headerY === 0 &&
    c.bodyX === 0 &&
    c.bodyY === 0 &&
    c.qrSizeScale === 1 &&
    c.qrX === 0 &&
    c.qrY === 0 &&
    (!c.lineSizesPx || Object.keys(c.lineSizesPx).length === 0) &&
    (!c.textColors || Object.keys(c.textColors).length === 0) &&
    !c.matchIconsToText &&
    (!c.containerScales || Object.keys(c.containerScales).length === 0) &&
    (!c.spacing || Object.keys(c.spacing).length === 0)
  );
}

/**
 * Representative default font sizes (in px at 504x288 standard card resolution)
 * for showing each template's natural "Auto" size next to the editable px inputs.
 */
export function getCardLineAutoDefaults(
  templateId: BusinessCardTemplateId,
  styleCfg?: Partial<CardStyleConfig> | null
): Record<CardLineSizeKey, number> {
  const c = normalizeCardStyleConfig(styleCfg);
  const tScale = c.titleScale;
  const nScale = c.nameScale;
  const ctScale = c.contactScale;
  const sScale = c.servicesScale;
  const r = (base: number, scale: number) =>
    Math.min(CARD_LINE_SIZE_MAX, Math.max(CARD_LINE_SIZE_MIN, Math.round(base * scale * 2) / 2));

  const perTemplate: Partial<Record<BusinessCardTemplateId, Partial<Record<CardLineSizeKey, number>>>> = {
    'photo-showcase': { businessNamePx: 19, taglinePx: 9.8, proprietorPx: 14.5, rolePx: 9, backHeadingPx: 10, servicesPx: 11.2 },
    'champagne-noir': { businessNamePx: 20, taglinePx: 9.5, proprietorPx: 14, rolePx: 9, backHeadingPx: 10.5, servicesPx: 11.5 },
    'marble-atelier': { businessNamePx: 20.5, taglinePx: 10, proprietorPx: 14.5, rolePx: 9, backHeadingPx: 11, servicesPx: 11.5 },
    'terracotta-editorial': { businessNamePx: 19.5, taglinePx: 10, proprietorPx: 14.5, rolePx: 9, backHeadingPx: 11, servicesPx: 11.5 },
    'nordic-mono': { businessNamePx: 20.5, taglinePx: 10, proprietorPx: 14.5, rolePx: 9, backHeadingPx: 11, servicesPx: 11.5 },
    'architectural-banner': { businessNamePx: 21, taglinePx: 10, proprietorPx: 14.5, rolePx: 9, backHeadingPx: 11, servicesPx: 11.5 },
    'signature-ribbon': { businessNamePx: 21, taglinePx: 10, proprietorPx: 15, rolePx: 9.5, backHeadingPx: 11, servicesPx: 11.5 },
  };
  const overrides = perTemplate[templateId] || {};
  return {
    businessNamePx: r(overrides.businessNamePx ?? 21, tScale),
    taglinePx: r(overrides.taglinePx ?? 10, tScale),
    proprietorPx: r(overrides.proprietorPx ?? 14.5, nScale),
    rolePx: r(overrides.rolePx ?? 9, nScale),
    phonePx: r(overrides.phonePx ?? 10.5, ctScale),
    emailPx: r(overrides.emailPx ?? 10.5, ctScale),
    websitePx: r(overrides.websitePx ?? 10.5, ctScale),
    addressPx: r(overrides.addressPx ?? 10.5, ctScale),
    gstinPx: r(overrides.gstinPx ?? 8.5, ctScale),
    backHeadingPx: overrides.backHeadingPx ?? 10.5,
    servicesPx: r(overrides.servicesPx ?? 11, sScale),
  };
}

export const BUSINESS_CARD_TEMPLATES: CardTemplateOption[] = [
  {
    id: 'executive-split',
    name: 'Classic Corporate',
    subtitle: 'Crisp white · sharp accent panel',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'classic',
  },
  {
    id: 'midnight-corporate',
    name: 'Obsidian Prestige',
    subtitle: 'Matte black · fine gold border',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'classic',
  },
  {
    id: 'photo-showcase',
    name: 'Architectural Split',
    subtitle: 'Solid brand pillar · bright deck',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'classic',
  },
  {
    id: 'minimal-studio',
    name: 'Swiss Geometric',
    subtitle: 'Clean alabaster · angled corner',
    usesDarkFront: false,
    highlightsPhotos: false,
    category: 'classic',
  },
  {
    id: 'architectural-banner',
    name: 'Modern Photo Strip',
    subtitle: 'Clean white · framed photo row',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'classic',
  },
  {
    id: 'signature-ribbon',
    name: 'Deep Corporate Wave',
    subtitle: 'Navy slate · smooth accent wave',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'classic',
  },
  {
    id: 'aurora-luxe',
    name: 'Aurora Luxe',
    subtitle: 'Indigo · violet · teal mesh',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'gradient',
  },
  {
    id: 'sunset-ember',
    name: 'Sunset Ember',
    subtitle: 'Wine · crimson · amber glow',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'gradient',
  },
  {
    id: 'oceanic-silk',
    name: 'Oceanic Silk',
    subtitle: 'Deep sea · cerulean · aqua wave',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'gradient',
  },
  {
    id: 'emerald-noir',
    name: 'Emerald Noir',
    subtitle: 'Forest black · emerald · jade',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'gradient',
  },
  {
    id: 'rose-gold-velvet',
    name: 'Rose Gold Velvet',
    subtitle: 'Plum espresso · copper · rose',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'gradient',
  },
  {
    id: 'frost-prism',
    name: 'Frost Prism',
    subtitle: 'Pearl white · frosted accent wash',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'gradient',
  },
  {
    id: 'champagne-noir',
    name: 'Champagne Noir',
    subtitle: 'Obsidian · double bevel gold crest',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'luxury',
  },
  {
    id: 'marble-atelier',
    name: 'Marble Atelier',
    subtitle: 'Ivory stone veining · bronze corners',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'luxury',
  },
  {
    id: 'royal-sapphire',
    name: 'Royal Sapphire',
    subtitle: 'Angled sapphire · platinum stripe',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'luxury',
  },
  {
    id: 'terracotta-editorial',
    name: 'Terracotta Editorial',
    subtitle: 'Warm linen · burnt sienna band',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'luxury',
  },
  {
    id: 'cyber-carbon',
    name: 'Carbon Precision',
    subtitle: 'Titanium weave · sharp accent edge',
    usesDarkFront: true,
    highlightsPhotos: true,
    category: 'luxury',
  },
  {
    id: 'nordic-mono',
    name: 'Nordic Monolith',
    subtitle: 'Pearl slate · monogram ring frame',
    usesDarkFront: false,
    highlightsPhotos: true,
    category: 'luxury',
  },
];

export const CARD_ACCENT_PRESETS = [
  { label: 'Navy', hex: '#0F2D5E' },
  { label: 'Royal Blue', hex: '#15538E' },
  { label: 'Teal', hex: '#0F766E' },
  { label: 'Emerald', hex: '#15803D' },
  { label: 'Crimson', hex: '#B91C1C' },
  { label: 'Amber Gold', hex: '#B45309' },
  { label: 'Slate', hex: '#334155' },
  { label: 'Charcoal', hex: '#18181B' },
];

export function createDefaultBusinessCardDraft(
  profile: BusinessProfile,
  firmId: FirmWorkspaceId
): BusinessCardDraft {
  const firm = getFirmConfig(firmId);
  const templateByFirm: Record<FirmWorkspaceId, BusinessCardTemplateId> = {
    primary: 'executive-split',
    'aqua-pets': 'photo-showcase',
    dcg: 'signature-ribbon',
    prokrit: 'architectural-banner',
  };

  return {
    label: `${firm.shortName} Standard Card`,
    templateId: templateByFirm[firmId] || 'executive-split',
    accentColor: firm.accentHex || '#0F2D5E',
    businessName: (profile.businessName || firm.upperName).trim(),
    tagline: (profile.tagline || firm.tagline).trim(),
    proprietorName: (profile.proprietor || '').trim(),
    roleTitle: 'Proprietor',
    phone: (profile.phone || '').trim(),
    altPhone: '',
    email: (profile.email || firm.email || '').trim(),
    website: '',
    address: joinAddressLines(...splitAddressLines(profile.address), { trimEmpty: true }),
    gstin: (profile.gstin || '').trim(),
    services: firm.services.map((s) => s.label).slice(0, 6),
    cardSideMode: 'front-back',
    showLogo: true,
    showQr: true,
    showPhotos: true,
    useCustomPhoto: false,
    customPhotoDataUrl: '',
    customLogoDataUrl: '',
    backHeading: 'Our Services',
    styleConfig: { ...DEFAULT_CARD_STYLE_CONFIG },
  };
}

function escapeVCard(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .trim();
}

export function buildVCardString(card: BusinessCardDraft): string {
  const name = card.proprietorName.trim() || card.businessName.trim();
  const org = card.businessName.trim();
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCard(name)}`,
    `N:${escapeVCard(name)};;;;`,
    `ORG:${escapeVCard(org)}`,
  ];
  if (card.roleTitle.trim()) {
    lines.push(`TITLE:${escapeVCard(card.roleTitle)}`);
  }
  if (card.phone.trim()) {
    lines.push(`TEL;TYPE=CELL,VOICE:${card.phone.trim().replace(/[^+\d]/g, '').slice(0, 30)}`);
  }
  if (card.altPhone.trim()) {
    lines.push(`TEL;TYPE=WORK,VOICE:${card.altPhone.trim().replace(/[^+\d]/g, '').slice(0, 30)}`);
  }
  if (card.email.trim()) {
    lines.push(`EMAIL;TYPE=INTERNET:${escapeVCard(card.email)}`);
  }
  if (card.website.trim()) {
    const raw = card.website.trim().replace(/[\r\n\t]/g, '');
    const candidate = /^https?:\/\//i.test(raw)
      ? raw
      : !raw.includes(':')
      ? `https://${raw}`
      : '';
    if (candidate) {
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          lines.push(`URL:${parsed.toString().replace(/[\r\n]/g, '')}`);
        }
      } catch {
        // Skip malformed website URLs from vCard QR
      }
    }
  }
  const singleLineAddr = formatSingleLineAddress(card.address);
  if (singleLineAddr) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCard(singleLineAddr)};;;;`);
  }
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export function buildWhatsAppCardShareUrl(card: BusinessCardDraft, targetPhone?: string): string {
  const digits = String(targetPhone || '').replace(/\D/g, '');
  let normalizedPhone = '';
  if (digits.length === 10) {
    normalizedPhone = `91${digits}`;
  } else if (digits.length >= 11 && digits.length <= 15) {
    normalizedPhone = digits;
  }

  const lines = [`*${card.businessName.trim() || 'Business Card'}*`];
  if (card.tagline.trim()) lines.push(`_${card.tagline.trim()}_`);
  lines.push('');
  if (card.proprietorName.trim()) {
    lines.push(
      `${card.proprietorName.trim()}${card.roleTitle.trim() ? ` (${card.roleTitle.trim()})` : ''}`
    );
  }
  if (card.phone.trim()) lines.push(`Phone: ${card.phone.trim()}`);
  if (card.altPhone.trim()) lines.push(`Alt: ${card.altPhone.trim()}`);
  if (card.email.trim()) lines.push(`Email: ${card.email.trim()}`);
  if (card.website.trim()) lines.push(`Web: ${card.website.trim()}`);
  const singleLineAddr = formatSingleLineAddress(card.address);
  if (singleLineAddr) lines.push(`Address: ${singleLineAddr}`);
  if (card.gstin.trim()) lines.push(`GSTIN: ${card.gstin.trim()}`);
  const activeServices = card.services.map((s) => s.trim()).filter(Boolean);
  if (activeServices.length > 0) {
    lines.push('', `*Services:* ${activeServices.join(' · ')}`);
  }

  const text = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

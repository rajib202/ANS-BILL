import { BusinessProfile, FirmWorkspaceId } from '../types/billing';
import { FirmConfig } from './firms';

export type EnvelopeSizeId = 'dl' | 'c5' | 'c4' | 'c6' | 'us-10';

export type EnvelopeTemplateId =
  | 'corporate-band'
  | 'executive-diagonal'
  | 'classic-formal'
  | 'minimal-crisp'
  | 'window-aligned'
  | 'studio-showcase';

export type EnvelopeFontTone = 'modern-sans' | 'editorial-serif';

export interface EnvelopeWindowSpecMm {
  leftMm: number;
  topMm: number;
  widthMm: number;
  heightMm: number;
}

export interface EnvelopeSizeSpec {
  id: EnvelopeSizeId;
  shortLabel: string;
  name: string;
  subtitle: string;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  inchesLabel: string;
  /** Balanced typographic/spacing multiplier anchored to DL (1.00) */
  scale: number;
  safeMarginMm: number;
  windowMm: EnvelopeWindowSpecMm;
}

export interface EnvelopeTemplateMeta {
  id: EnvelopeTemplateId;
  name: string;
  description: string;
}

export interface EnvelopeDraft {
  sizeId: EnvelopeSizeId;
  templateId: EnvelopeTemplateId;
  accentColor: string;
  fontTone: EnvelopeFontTone;
  senderName: string;
  senderTagline: string;
  senderAddress: string;
  senderPhone: string;
  senderEmail: string;
  senderWebsite: string;
  showSenderLogo: boolean;
  showSenderContact: boolean;
  showReturnBadge: boolean;
  recipientSalutation: string;
  recipientName: string;
  recipientOrg: string;
  recipientAddress: string;
  recipientCityPin: string;
  recipientPhone: string;
  deliveryTag: string;
  referenceNote: string;
}

export interface SavedEnvelopePreset {
  id: string;
  name: string;
  updatedAtMs: number;
  draft: EnvelopeDraft;
}

/** CSS pixels per millimeter at 96 DPI */
export const PX_PER_MM = 96 / 25.4;

export const ENVELOPE_SIZES: Record<EnvelopeSizeId, EnvelopeSizeSpec> = {
  dl: {
    id: 'dl',
    shortLabel: 'DL',
    name: 'DL · 220 × 110 mm',
    subtitle: 'Standard A4 Tri-Fold',
    widthMm: 220,
    heightMm: 110,
    widthPx: Math.round(220 * PX_PER_MM), // 832
    heightPx: Math.round(110 * PX_PER_MM), // 416
    inchesLabel: '8.66 × 4.33 in',
    scale: 1.0,
    safeMarginMm: 8,
    windowMm: { leftMm: 20, topMm: 50, widthMm: 95, heightMm: 40 },
  },
  c5: {
    id: 'c5',
    shortLabel: 'C5',
    name: 'C5 · 229 × 162 mm',
    subtitle: 'A4 Half-Fold / Booklet',
    widthMm: 229,
    heightMm: 162,
    widthPx: Math.round(229 * PX_PER_MM), // 866
    heightPx: Math.round(162 * PX_PER_MM), // 612
    inchesLabel: '9.02 × 6.38 in',
    scale: 1.08,
    safeMarginMm: 9,
    windowMm: { leftMm: 20, topMm: 54, widthMm: 100, heightMm: 45 },
  },
  c4: {
    id: 'c4',
    shortLabel: 'C4',
    name: 'C4 · 324 × 229 mm',
    subtitle: 'Flat Unfolded A4',
    widthMm: 324,
    heightMm: 229,
    widthPx: Math.round(324 * PX_PER_MM), // 1225
    heightPx: Math.round(229 * PX_PER_MM), // 866
    inchesLabel: '12.76 × 9.02 in',
    scale: 1.46,
    safeMarginMm: 11,
    windowMm: { leftMm: 24, topMm: 66, widthMm: 112, heightMm: 52 },
  },
  c6: {
    id: 'c6',
    shortLabel: 'C6',
    name: 'C6 · 162 × 114 mm',
    subtitle: 'Compact Card / Quarter A4',
    widthMm: 162,
    heightMm: 114,
    widthPx: Math.round(162 * PX_PER_MM), // 612
    heightPx: Math.round(114 * PX_PER_MM), // 431
    inchesLabel: '6.38 × 4.49 in',
    scale: 0.78,
    safeMarginMm: 7,
    windowMm: { leftMm: 18, topMm: 50, widthMm: 86, heightMm: 38 },
  },
  'us-10': {
    id: 'us-10',
    shortLabel: '#10',
    name: '#10 Business · 241 × 105 mm',
    subtitle: 'US Standard Commercial',
    widthMm: 241,
    heightMm: 105,
    widthPx: Math.round(241 * PX_PER_MM), // 911
    heightPx: Math.round(105 * PX_PER_MM), // 397
    inchesLabel: '9.50 × 4.13 in',
    scale: 0.94,
    safeMarginMm: 8,
    windowMm: { leftMm: 22, topMm: 46, widthMm: 102, heightMm: 36 },
  },
};

export const ENVELOPE_SIZE_LIST: EnvelopeSizeSpec[] = [
  ENVELOPE_SIZES.dl,
  ENVELOPE_SIZES.c5,
  ENVELOPE_SIZES.c4,
  ENVELOPE_SIZES.c6,
  ENVELOPE_SIZES['us-10'],
];

export const ENVELOPE_TEMPLATES: EnvelopeTemplateMeta[] = [
  {
    id: 'corporate-band',
    name: 'Corporate Band',
    description: 'Signature top & bottom firm bars with clean recipient block',
  },
  {
    id: 'executive-diagonal',
    name: 'Executive Diagonal',
    description: 'Dynamic corner accent framing with structured office layout',
  },
  {
    id: 'classic-formal',
    name: 'Classic Formal',
    description: 'Double hairline border frame built for official correspondence',
  },
  {
    id: 'minimal-crisp',
    name: 'Minimal Crisp',
    description: 'Low-ink crisp white stationery with vertical accent rule',
  },
  {
    id: 'window-aligned',
    name: 'Window-Aligned',
    description: 'Precision left-window coordinates with clear header separation',
  },
  {
    id: 'studio-showcase',
    name: 'Dark Header Banner',
    description: 'High-contrast firm header banner with bold white address zone',
  },
];

export const ENVELOPE_ACCENT_PRESETS = [
  '#0F2D5E',
  '#1E40AF',
  '#0F766E',
  '#15803D',
  '#B91C1C',
  '#9A3412',
  '#1F2937',
  '#111827',
];

export const DELIVERY_TAG_PRESETS = [
  '',
  'Speed Post',
  'Registered Post',
  'Courier',
  'By Hand',
  'Confidential',
  'Urgent Document',
  'Invoice Enclosed',
];

export const SALUTATION_PRESETS = ['To,', 'Kind Attn:', 'M/s', 'Deliver To:'];

export function createDefaultEnvelopeDraft(
  profile: BusinessProfile | undefined,
  firm: FirmConfig
): EnvelopeDraft {
  return {
    sizeId: 'dl',
    templateId: 'corporate-band',
    accentColor: firm.accentHex || '#0F2D5E',
    fontTone: 'modern-sans',
    senderName: (profile?.businessName || firm.upperName || '').trim(),
    senderTagline: (profile?.tagline || firm.tagline || '').trim(),
    senderAddress: (profile?.address || 'Laluka Gaon, A.T. Road, Dibrugarh\nAssam - 786001').trim(),
    senderPhone: (profile?.phone || '+919706760202').trim(),
    senderEmail: (profile?.email || firm.email || '').trim(),
    senderWebsite: '',
    showSenderLogo: true,
    showSenderContact: true,
    showReturnBadge: true,
    recipientSalutation: 'To,',
    recipientName: 'The Manager / Accounts Department',
    recipientOrg: '',
    recipientAddress: 'Street / Building / Locality',
    recipientCityPin: 'Dibrugarh, Assam - 786001',
    recipientPhone: '',
    deliveryTag: '',
    referenceNote: '',
  };
}

export function syncSenderFromProfile(
  draft: EnvelopeDraft,
  profile: BusinessProfile | undefined,
  firm: FirmConfig
): EnvelopeDraft {
  return {
    ...draft,
    senderName: (profile?.businessName || firm.upperName || '').trim(),
    senderTagline: (profile?.tagline || firm.tagline || '').trim(),
    senderAddress: (profile?.address || draft.senderAddress).trim(),
    senderPhone: (profile?.phone || draft.senderPhone).trim(),
    senderEmail: (profile?.email || firm.email || '').trim(),
  };
}

const VALID_SIZES = new Set<EnvelopeSizeId>(['dl', 'c5', 'c4', 'c6', 'us-10']);
const VALID_TEMPLATES = new Set<EnvelopeTemplateId>([
  'corporate-band',
  'executive-diagonal',
  'classic-formal',
  'minimal-crisp',
  'window-aligned',
  'studio-showcase',
]);
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeEnvelopeDraft(
  raw: Partial<EnvelopeDraft> | null | undefined,
  fallback: EnvelopeDraft
): EnvelopeDraft {
  if (!raw || typeof raw !== 'object') return fallback;
  const sizeId = raw.sizeId && VALID_SIZES.has(raw.sizeId) ? raw.sizeId : fallback.sizeId;
  const templateId =
    raw.templateId && VALID_TEMPLATES.has(raw.templateId)
      ? raw.templateId
      : fallback.templateId;
  const accentColor =
    typeof raw.accentColor === 'string' && HEX_RE.test(raw.accentColor.trim())
      ? raw.accentColor.trim()
      : fallback.accentColor;

  return {
    sizeId,
    templateId,
    accentColor,
    fontTone: raw.fontTone === 'editorial-serif' ? 'editorial-serif' : 'modern-sans',
    senderName: typeof raw.senderName === 'string' ? raw.senderName : fallback.senderName,
    senderTagline: typeof raw.senderTagline === 'string' ? raw.senderTagline : fallback.senderTagline,
    senderAddress: typeof raw.senderAddress === 'string' ? raw.senderAddress : fallback.senderAddress,
    senderPhone: typeof raw.senderPhone === 'string' ? raw.senderPhone : fallback.senderPhone,
    senderEmail: typeof raw.senderEmail === 'string' ? raw.senderEmail : fallback.senderEmail,
    senderWebsite: typeof raw.senderWebsite === 'string' ? raw.senderWebsite : fallback.senderWebsite,
    showSenderLogo: typeof raw.showSenderLogo === 'boolean' ? raw.showSenderLogo : fallback.showSenderLogo,
    showSenderContact:
      typeof raw.showSenderContact === 'boolean' ? raw.showSenderContact : fallback.showSenderContact,
    showReturnBadge:
      typeof raw.showReturnBadge === 'boolean' ? raw.showReturnBadge : fallback.showReturnBadge,
    recipientSalutation:
      typeof raw.recipientSalutation === 'string'
        ? raw.recipientSalutation
        : fallback.recipientSalutation,
    recipientName: typeof raw.recipientName === 'string' ? raw.recipientName : fallback.recipientName,
    recipientOrg: typeof raw.recipientOrg === 'string' ? raw.recipientOrg : fallback.recipientOrg,
    recipientAddress:
      typeof raw.recipientAddress === 'string' ? raw.recipientAddress : fallback.recipientAddress,
    recipientCityPin:
      typeof raw.recipientCityPin === 'string' ? raw.recipientCityPin : fallback.recipientCityPin,
    recipientPhone:
      typeof raw.recipientPhone === 'string' ? raw.recipientPhone : fallback.recipientPhone,
    deliveryTag: typeof raw.deliveryTag === 'string' ? raw.deliveryTag : fallback.deliveryTag,
    referenceNote: typeof raw.referenceNote === 'string' ? raw.referenceNote : fallback.referenceNote,
  };
}

function getDraftStorageKey(firmId: FirmWorkspaceId | string): string {
  return `ans_env_draft_${firmId || 'primary'}`;
}

function getSavedStorageKey(firmId: FirmWorkspaceId | string): string {
  return `ans_env_saved_${firmId || 'primary'}`;
}

export function loadEnvelopeDraft(
  firmId: FirmWorkspaceId | string,
  fallback: EnvelopeDraft
): EnvelopeDraft {
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(firmId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<EnvelopeDraft>;
    return sanitizeEnvelopeDraft(parsed, fallback);
  } catch {
    return fallback;
  }
}

export function saveEnvelopeDraft(firmId: FirmWorkspaceId | string, draft: EnvelopeDraft): void {
  try {
    window.localStorage.setItem(getDraftStorageKey(firmId), JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function loadSavedEnvelopes(
  firmId: FirmWorkspaceId | string,
  fallback: EnvelopeDraft
): SavedEnvelopePreset[] {
  try {
    const raw = window.localStorage.getItem(getSavedStorageKey(firmId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedEnvelopePreset => Boolean(item && typeof item.id === 'string'))
      .map((item) => ({
        id: item.id,
        name: String(item.name || 'Envelope Preset').slice(0, 80),
        updatedAtMs: Number(item.updatedAtMs) || Date.now(),
        draft: sanitizeEnvelopeDraft(item.draft, fallback),
      }))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch {
    return [];
  }
}

export function persistSavedEnvelopes(
  firmId: FirmWorkspaceId | string,
  presets: SavedEnvelopePreset[]
): void {
  try {
    window.localStorage.setItem(
      getSavedStorageKey(firmId),
      JSON.stringify(presets.slice(0, 40))
    );
  } catch {
    // Ignore storage quota errors
  }
}

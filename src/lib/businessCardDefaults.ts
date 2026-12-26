import {
  BusinessCardDraft,
  BusinessCardTemplateId,
  BusinessProfile,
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
}

export const BUSINESS_CARD_TEMPLATES: CardTemplateOption[] = [
  {
    id: 'executive-split',
    name: 'Classic Corporate',
    subtitle: 'Crisp white · sharp accent panel',
    usesDarkFront: false,
    highlightsPhotos: true,
  },
  {
    id: 'midnight-corporate',
    name: 'Obsidian Prestige',
    subtitle: 'Matte black · fine gold border',
    usesDarkFront: true,
    highlightsPhotos: true,
  },
  {
    id: 'photo-showcase',
    name: 'Architectural Split',
    subtitle: 'Solid brand pillar · bright deck',
    usesDarkFront: false,
    highlightsPhotos: true,
  },
  {
    id: 'minimal-studio',
    name: 'Swiss Geometric',
    subtitle: 'Clean alabaster · angled corner',
    usesDarkFront: false,
    highlightsPhotos: false,
  },
  {
    id: 'architectural-banner',
    name: 'Modern Photo Strip',
    subtitle: 'Clean white · framed photo row',
    usesDarkFront: false,
    highlightsPhotos: true,
  },
  {
    id: 'signature-ribbon',
    name: 'Deep Corporate Wave',
    subtitle: 'Navy slate · smooth accent wave',
    usesDarkFront: true,
    highlightsPhotos: true,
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

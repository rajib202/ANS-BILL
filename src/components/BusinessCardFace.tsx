import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Globe, Mail, MapPin, Phone } from 'lucide-react';
import { BusinessCardDraft } from '../types/billing';
import { FirmConfig } from '../lib/firms';
import { buildVCardString } from '../lib/businessCardDefaults';
import { getFilledAddressLines } from '../lib/addressLines';
import { CARD_RENDER_HEIGHT, CARD_RENDER_WIDTH } from '../lib/cardExport';
import { getServiceIcon } from '../lib/serviceIcons';
import { DcgWordmark, isDefaultDcgName } from './BrandWordmark';

interface BusinessCardFaceProps {
  card: BusinessCardDraft;
  firm: FirmConfig;
  side: 'front' | 'back';
  widthPx?: number;
  heightPx?: number;
  className?: string;
  innerRef?: React.Ref<HTMLDivElement>;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const QR_CACHE = new Map<string, string>();
const MAX_QR_CACHE = 40;

function safeHex(color: string | undefined, fallback: string): string {
  const c = String(color || '').trim();
  if (HEX_RE.test(c)) return c;
  return HEX_RE.test(fallback) ? fallback : '#0F2D5E';
}

function darkenHex(hex: string, factor = 0.68): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function lightenHex(hex: string, mix = 0.35): string {
  const clean = hex.replace('#', '');
  const r = Math.min(
    255,
    Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * mix)
  );
  const g = Math.min(
    255,
    Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * mix)
  );
  const b = Math.min(
    255,
    Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * mix)
  );
  return `rgb(${r}, ${g}, ${b})`;
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function CardImg({
  src,
  alt,
  className,
  style,
}: {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={className}
        style={{
          ...style,
          background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      style={style}
    />
  );
}

export const BusinessCardFace: React.FC<BusinessCardFaceProps> = ({
  card,
  firm,
  side,
  widthPx = CARD_RENDER_WIDTH,
  heightPx = CARD_RENDER_HEIGHT,
  className = '',
  innerRef,
}) => {
  const accent = safeHex(card.accentColor, firm.accentHex);
  const accentDark = darkenHex(accent, 0.6);
  const accentDeep = darkenHex(accent, 0.36);
  const accentSoft = hexAlpha(accent, 0.09);
  const accentBorder = hexAlpha(accent, 0.24);
  const accentLight = lightenHex(accent, 0.32);

  const isSheetRatio = heightPx >= 340;
  const isFrontOnly = card.cardSideMode === 'front-only';
  const logoSrc = card.customLogoDataUrl || firm.iconLogoSrc;
  const isDcgCustomTitle = firm.id === 'dcg' && isDefaultDcgName(card.businessName || firm.upperName);
  const displayName = (card.businessName || firm.upperName).trim();
  const displayTagline = (card.tagline || '').trim();
  const displayProprietor = (card.proprietorName || '').trim();
  const displayRole = (card.roleTitle || 'Proprietor').trim();
  const displayPhone = (card.phone || '').trim();
  const displayAltPhone = (card.altPhone || '').trim();
  const displayEmail = (card.email || '').trim();
  const displayWebsite = (card.website || '').trim();
  const addressLines = getFilledAddressLines(card.address);
  const displayAddress = addressLines.join(', ');
  const displayGstin = (card.gstin || '').trim();
  const displayBackHeading = (card.backHeading || 'Our Services').trim();

  const activeServices = useMemo(
    () =>
      (card.services || [])
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6),
    [card.services]
  );

  const firmPhotos = useMemo(
    () => firm.services.map((s) => s.img).filter((x): x is string => Boolean(x)),
    [firm.services]
  );
  const hasCustomPhoto = Boolean(card.useCustomPhoto && card.customPhotoDataUrl);
  const showPhotos = card.showPhotos !== false && (hasCustomPhoto || firmPhotos.length > 0);
  const galleryPhotos = useMemo(
    () => (hasCustomPhoto ? [card.customPhotoDataUrl] : firmPhotos.slice(0, 4)),
    [hasCustomPhoto, card.customPhotoDataUrl, firmPhotos]
  );

  const vCardText = useMemo(() => buildVCardString(card), [card]);
  const canBuildQr = Boolean(
    card.showQr &&
      (displayPhone || displayEmail || displayWebsite || displayAddress || displayName)
  );
  const [qrUrl, setQrUrl] = useState(() => (canBuildQr ? QR_CACHE.get(vCardText) || '' : ''));

  useEffect(() => {
    if (!canBuildQr) {
      setQrUrl('');
      return;
    }
    const cached = QR_CACHE.get(vCardText);
    if (cached) {
      setQrUrl(cached);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(vCardText, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#090d16', light: '#ffffff' },
    })
      .then((url) => {
        if (QR_CACHE.size >= MAX_QR_CACHE) {
          const firstKey = QR_CACHE.keys().next().value;
          if (typeof firstKey === 'string') QR_CACHE.delete(firstKey);
        }
        QR_CACHE.set(vCardText, url);
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [canBuildQr, vCardText]);

  const singleLineTitlePx = (maxPx: number, availWidthPx: number) => {
    const len = Math.max(8, displayName.length);
    const widthFit = availWidthPx / (len * 0.63);
    const clamped = Math.max(12.5, Math.min(maxPx, widthFit));
    return `${Math.round(clamped * 2) / 2}px`;
  };

  const renderLogo = (size: number, frame: 'white' | 'subtle' | 'bare' = 'white', radius = 6) => {
    if (!card.showLogo) return null;
    const isDcgDefault = firm.id === 'dcg' && !card.customLogoDataUrl;
    const isAquaDefault = firm.id === 'aqua-pets' && !card.customLogoDataUrl;
    const isProkritDefault = firm.id === 'prokrit' && !card.customLogoDataUrl;
    const boxWidth = isDcgDefault ? Math.round(size * 1.95) : size;

    if (frame === 'bare' || isProkritDefault) {
      return (
        <div
          className="shrink-0 overflow-hidden flex items-center justify-center"
          style={{ width: `${boxWidth}px`, height: `${size}px`, borderRadius: `${radius}px` }}
        >
          <CardImg src={logoSrc} alt={`${displayName} logo`} className="w-full h-full object-contain block" />
        </div>
      );
    }
    return (
      <div
        className="shrink-0 overflow-hidden flex items-center justify-center bg-white"
        style={{
          width: `${boxWidth}px`,
          height: `${size}px`,
          borderRadius: `${radius}px`,
          padding: isDcgDefault ? '2.5px 4px' : isAquaDefault ? '1px' : '2.5px',
          border: frame === 'subtle' ? `1px solid ${accentBorder}` : '1px solid rgba(255,255,255,0.45)',
          boxShadow: '0 2px 6px rgba(15,23,42,0.1)',
        }}
      >
        <CardImg src={logoSrc} alt={`${displayName} logo`} className="w-full h-full object-contain block" />
      </div>
    );
  };

  const renderBrandTitle = (opts: {
    surface: 'light-surface' | 'dark-surface';
    wordmarkHeightPx: number;
    maxWidth?: string;
    align?: 'left' | 'center' | 'right';
    fallbackClassName: string;
    fallbackStyle?: React.CSSProperties;
  }) => {
    if (isDcgCustomTitle) {
      return (
        <DcgWordmark
          surface={opts.surface}
          heightPx={opts.wordmarkHeightPx}
          maxWidth={opts.maxWidth || '100%'}
          align={opts.align || 'left'}
          className={opts.align === 'center' ? 'mx-auto' : opts.align === 'right' ? 'ml-auto' : ''}
        />
      );
    }
    return (
      <div className={opts.fallbackClassName} style={opts.fallbackStyle}>
        {displayName}
      </div>
    );
  };

  const renderQr = (size: number, border = 'light') => {
    if (!qrUrl) return null;
    return (
      <div
        className="bg-white shrink-0 flex items-center justify-center"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '6px',
          padding: '4px',
          border:
            border === 'gold'
              ? '1.5px solid rgba(212,175,55,0.8)'
              : border === 'dark'
              ? '1.5px solid rgba(255,255,255,0.45)'
              : `1.5px solid ${accentBorder}`,
          boxShadow: '0 2px 8px rgba(15,23,42,0.12)',
        }}
      >
        <img
          src={qrUrl}
          alt="Save contact QR"
          className="w-full h-full object-contain block"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
    );
  };

  const renderContacts = (opts: {
    mode: 'light' | 'dark' | 'gold';
    compact?: boolean;
    iconBg?: boolean;
  }) => {
    const { mode, compact = false, iconBg = true } = opts;
    const isDark = mode === 'dark' || mode === 'gold';
    const textColor = isDark ? 'text-white' : 'text-slate-800';
    const subColor = isDark ? 'text-slate-200' : 'text-slate-700';
    const icColor = mode === 'gold' ? '#e5c158' : isDark ? '#ffffff' : accent;
    const icBgStyle: React.CSSProperties | undefined = iconBg
      ? {
          backgroundColor:
            mode === 'gold'
              ? 'rgba(212,175,55,0.16)'
              : isDark
              ? 'rgba(255,255,255,0.14)'
              : accentSoft,
        }
      : undefined;
    const rowGap = compact ? (isSheetRatio ? 'space-y-[4.5px]' : 'space-y-[2.8px]') : isSheetRatio ? 'space-y-[7px]' : 'space-y-[5.5px]';
    const fontSize = compact ? (isSheetRatio ? '12.2px' : '11.4px') : isSheetRatio ? '13.4px' : '12.5px';
    const chipCls = iconBg
      ? compact
        ? 'w-[17px] h-[17px] rounded-[4px] flex items-center justify-center shrink-0'
        : 'w-[19px] h-[19px] rounded-[4px] flex items-center justify-center shrink-0'
      : 'flex items-center justify-center shrink-0';
    const iconCls = compact ? 'w-[11px] h-[11px]' : 'w-[12.5px] h-[12.5px]';

    return (
      <div className={rowGap} style={{ fontSize, lineHeight: '1.26' }}>
        {(displayPhone || displayAltPhone) && (
          <div className={`flex items-center gap-[6.5px] font-semibold ${textColor} tabular-nums min-w-0`}>
            <span className={chipCls} style={icBgStyle}>
              <Phone className={iconCls} style={{ color: icColor }} />
            </span>
            <span className="block truncate min-w-0 flex-1">
              {displayPhone}
              {displayAltPhone ? `  /  ${displayAltPhone}` : ''}
            </span>
          </div>
        )}
        {displayEmail && (
          <div className={`flex items-center gap-[6.5px] font-medium ${subColor} min-w-0`}>
            <span className={chipCls} style={icBgStyle}>
              <Mail className={iconCls} style={{ color: icColor }} />
            </span>
            <span className="block truncate min-w-0 flex-1">{displayEmail}</span>
          </div>
        )}
        {displayWebsite && (
          <div className={`flex items-center gap-[6.5px] font-medium ${subColor} min-w-0`}>
            <span className={chipCls} style={icBgStyle}>
              <Globe className={iconCls} style={{ color: icColor }} />
            </span>
            <span className="block truncate min-w-0 flex-1">{displayWebsite}</span>
          </div>
        )}
        {addressLines.length > 0 && (
          <div className={`flex items-start gap-[6.5px] font-medium ${subColor} min-w-0`}>
            <span className={`${chipCls} mt-[1.5px]`} style={icBgStyle}>
              <MapPin className={iconCls} style={{ color: icColor }} />
            </span>
            <div
              className="flex flex-col overflow-hidden min-w-0 flex-1"
              style={{
                lineHeight: '1.24',
                maxHeight: compact
                  ? isSheetRatio
                    ? '32px'
                    : '29px'
                  : isSheetRatio
                  ? '36px'
                  : '32px',
              }}
            >
              {addressLines.map((line, i) => (
                <span key={i} className="block truncate">
                  {line}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  /**
   * Clean inline-wrap services strip for Front-Only mode preserving the classic compact strip height,
   * paired seamlessly with crisp matching category icons.
   */
  const renderServicesInline = (tone: 'light' | 'dark' | 'gold') => {
    if (activeServices.length === 0) return null;
    const textCls =
      tone === 'gold'
        ? 'text-[#f3df9b]'
        : tone === 'dark'
        ? 'text-white/95'
        : 'text-slate-800';
    const iconColor = tone === 'gold' ? '#e5c158' : tone === 'dark' ? '#ffffff' : accent;

    return (
      <div
        className={`flex flex-wrap items-center gap-x-[10px] gap-y-[3.5px] font-semibold overflow-hidden ${textCls}`}
        style={{
          fontSize: isSheetRatio ? '11px' : '10.1px',
          lineHeight: '1.28',
          maxHeight: isSheetRatio ? '38px' : '32px',
        }}
      >
        {activeServices.map((svc, idx) => {
          const Icon = getServiceIcon(svc);
          return (
            <span key={`${svc}-${idx}`} className="inline-flex items-center gap-[4px] whitespace-nowrap">
              <Icon className="w-[11.5px] h-[11.5px] shrink-0" style={{ color: iconColor }} strokeWidth={2.3} />
              <span>{svc}</span>
            </span>
          );
        })}
      </div>
    );
  };

  const renderPhotoStrip = (heightVal: number, dividerColor = '#ffffff') => {
    if (!showPhotos) return null;
    if (galleryPhotos.length === 1) {
      return (
        <div className="w-full overflow-hidden shrink-0" style={{ height: `${heightVal}px` }}>
          <CardImg src={galleryPhotos[0]} alt={displayName} className="w-full h-full object-cover block" />
        </div>
      );
    }
    return (
      <div
        className="w-full grid shrink-0 overflow-hidden"
        style={{
          height: `${heightVal}px`,
          gridTemplateColumns: `repeat(${galleryPhotos.length}, minmax(0, 1fr))`,
          gap: '2px',
          backgroundColor: dividerColor,
        }}
      >
        {galleryPhotos.map((src, idx) => (
          <CardImg
            key={`${src}-${idx}`}
            src={src}
            alt={activeServices[idx] || firm.services[idx]?.label || displayName}
            className="w-full h-full object-cover block"
          />
        ))}
      </div>
    );
  };

  const cardShellStyle: React.CSSProperties = {
    width: `${widthPx}px`,
    height: `${heightPx}px`,
    fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    WebkitPrintColorAdjust: 'exact',
    printColorAdjust: 'exact',
  };

  const renderContent = () => {
    // =========================================================================
    // 1. CLASSIC CORPORATE (Crisp White + Solid Accent Edge + Framed Right Panel)
    // =========================================================================
    if (card.templateId === 'executive-split') {
      if (side === 'front') {
        const rightColW = isSheetRatio ? 144 : 132;
        const headerAvailW = showPhotos ? widthPx - (rightColW + 96) : widthPx - 114;
        const qrSize = showPhotos ? (isSheetRatio ? 86 : 78) : isSheetRatio ? 88 : 80;
        return (
          <div className="relative w-full h-full bg-white overflow-hidden flex">
            <div className="w-[8px] h-full shrink-0" style={{ backgroundColor: accent }} />

            <div className="flex-1 min-w-0 flex flex-col px-[16px] py-[12px]">
              {/* Header */}
              <div className="flex items-center gap-[10px] shrink-0">
                {renderLogo(isSheetRatio ? 54 : 48, 'subtle', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'light-surface',
                    wordmarkHeightPx: isSheetRatio ? 17 : 15,
                    align: 'left',
                    fallbackClassName:
                      'font-bold uppercase tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis',
                    fallbackStyle: { color: accent, fontSize: singleLineTitlePx(22, headerAvailW) },
                  })}
                  {displayTagline && (
                    <div className="text-[10.8px] text-slate-600 font-semibold mt-[3px] leading-tight truncate">
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div className="h-[1px] w-full bg-slate-200 my-[6px] shrink-0" />

              {/* Proprietor + Contacts */}
              <div className="flex items-center justify-between gap-3 flex-1 min-h-0">
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[5px]">
                  {displayProprietor && (
                    <div className="min-w-0">
                      <div className="text-[15.5px] font-bold text-slate-900 leading-tight truncate">
                        {displayProprietor}
                      </div>
                      <div
                        className="text-[10px] font-bold uppercase tracking-[0.09em] mt-[1.5px] truncate"
                        style={{ color: accent }}
                      >
                        {displayRole}
                        {displayGstin ? ` · GSTIN ${displayGstin}` : ''}
                      </div>
                    </div>
                  )}
                  {renderContacts({ mode: 'light', compact: isFrontOnly })}
                </div>
                {!showPhotos && qrUrl && (
                  <div className="flex flex-col items-center shrink-0">
                    {renderQr(qrSize, 'light')}
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-600 mt-[4px] whitespace-nowrap">
                      Scan Contact
                    </span>
                  </div>
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[5px] pt-[5px] border-t shrink-0"
                  style={{ borderColor: accentBorder }}
                >
                  {renderServicesInline('light')}
                </div>
              )}
            </div>

            {showPhotos && (
              <div
                className="h-full shrink-0 flex flex-col justify-between p-[9px]"
                style={{ width: `${rightColW}px`, backgroundColor: accentDeep }}
              >
                <div
                  className="flex-1 rounded-[6px] overflow-hidden grid gap-[2px] min-h-0"
                  style={{
                    gridTemplateColumns: hasCustomPhoto ? '1fr' : '1fr 1fr',
                    backgroundColor: 'rgba(255,255,255,0.2)',
                  }}
                >
                  {galleryPhotos.slice(0, 4).map((src, idx) => (
                    <CardImg
                      key={`${src}-${idx}`}
                      src={src}
                      alt={activeServices[idx] || displayName}
                      className="w-full h-full object-cover block"
                    />
                  ))}
                </div>
                {qrUrl && (
                  <div className="mt-[8px] flex flex-col items-center shrink-0">
                    {renderQr(qrSize, 'dark')}
                    <div className="text-[9px] font-semibold uppercase tracking-[0.09em] text-white/95 mt-[3px] whitespace-nowrap">
                      Scan Contact
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }

      // Back: Crisp deep corporate deck with 2-col services + icons + big QR
      return (
        <div
          className="relative w-full h-full overflow-hidden flex flex-col justify-between p-[18px] text-white"
          style={{ background: `linear-gradient(145deg, ${accentDeep} 0%, ${accent} 100%)` }}
        >
          <div className="flex items-center justify-between gap-4 pb-[9px] border-b border-white/20 shrink-0">
            <div className="flex items-center gap-[10px] min-w-0 flex-1">
              {renderLogo(44, 'white', 7)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 14,
                  align: 'left',
                  fallbackClassName:
                    'font-bold uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis leading-none',
                  fallbackStyle: { fontSize: singleLineTitlePx(17, widthPx - 165) },
                })}
                <div className="text-[10.6px] uppercase tracking-[0.13em] text-white/85 font-semibold mt-[3px] truncate">
                  {displayBackHeading}
                </div>
              </div>
            </div>
            {renderQr(isSheetRatio ? 74 : 68, 'dark')}
          </div>

          <div className="grid grid-cols-2 gap-x-[14px] gap-y-[10px] my-auto py-[6px] min-h-0">
            {activeServices.map((svc, idx) => {
              const Icon = getServiceIcon(svc);
              return (
                <div key={`${svc}-${idx}`} className="flex items-center gap-[8px] min-w-0">
                  <span className="w-[23px] h-[23px] rounded-[4px] bg-white/18 flex items-center justify-center shrink-0">
                    <Icon className="w-[13px] h-[13px] text-white" strokeWidth={2.3} />
                  </span>
                  <span className="text-[12.6px] font-semibold text-white leading-tight truncate min-w-0 flex-1">
                    {svc}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-[8px] border-t border-white/20 text-[11.4px] text-white/95 shrink-0">
            <span className="font-semibold tabular-nums shrink-0">{displayPhone || displayEmail}</span>
            {displayAddress && (
              <span className="truncate text-right text-white/90 min-w-0">{displayAddress}</span>
            )}
          </div>
        </div>
      );
    }

    // =========================================================================
    // 2. OBSIDIAN PRESTIGE (Matte Charcoal + Fine Gold Hairline Frame)
    // =========================================================================
    if (card.templateId === 'midnight-corporate') {
      const gold = '#D4AF37';
      if (side === 'front') {
        const logoSz = isSheetRatio ? 56 : 50;
        const headerAvailW = widthPx - (logoSz + 72);
        const qrSize = isSheetRatio ? 82 : 74;
        return (
          <div className="relative w-full h-full overflow-hidden text-white p-[9px]" style={{ backgroundColor: '#0C1118' }}>
            <div
              className="w-full h-full flex flex-col px-[15px] py-[10px]"
              style={{ border: `1px solid ${gold}`, borderRadius: '4px' }}
            >
              {/* Full-width top header (Logo + Single-Line Title + Tagline) */}
              <div className="flex items-center gap-[11px] shrink-0">
                {renderLogo(logoSz, 'white', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'dark-surface',
                    wordmarkHeightPx: isSheetRatio ? 17 : 15,
                    align: 'left',
                    fallbackClassName:
                      'font-bold uppercase tracking-[0.04em] leading-none whitespace-nowrap overflow-hidden text-ellipsis',
                    fallbackStyle: { fontSize: singleLineTitlePx(22.5, headerAvailW), color: '#ffffff' },
                  })}
                  {displayTagline && (
                    <div className="text-[10.8px] font-semibold mt-[3.5px] truncate leading-tight" style={{ color: '#e5c158' }}>
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full h-[1px] my-[5px] shrink-0" style={{ background: `linear-gradient(90deg, ${gold} 0%, rgba(212,175,55,0.22) 100%)` }} />

              {/* Left: Proprietor + Contacts | Right: Dedicated High-Contrast Gold QR */}
              <div className="flex items-center justify-between gap-3 flex-1 min-h-0">
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[4px]">
                  {displayProprietor && (
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-[15.2px] font-bold text-white leading-tight truncate">
                        {displayProprietor}
                      </span>
                      <span className="text-[9.8px] font-bold uppercase tracking-[0.11em] shrink-0" style={{ color: gold }}>
                        {displayRole}
                      </span>
                    </div>
                  )}
                  {renderContacts({ mode: 'gold', compact: true })}
                  {displayGstin && (
                    <div className="text-[9px] font-mono text-slate-300 truncate">
                      GSTIN: {displayGstin}
                    </div>
                  )}
                </div>

                {qrUrl && (
                  <div className="flex flex-col items-center shrink-0">
                    {renderQr(qrSize, 'gold')}
                    <span className="text-[8.8px] font-semibold uppercase tracking-[0.08em] mt-[3px] whitespace-nowrap" style={{ color: '#f3df9b' }}>
                      Scan Contact
                    </span>
                  </div>
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[4px] pt-[4px] border-t shrink-0"
                  style={{ borderColor: 'rgba(212,175,55,0.35)' }}
                >
                  {renderServicesInline('gold')}
                </div>
              )}
            </div>
          </div>
        );
      }

      // Back: Matte dark gallery displaying crisp framed service photos
      return (
        <div className="relative w-full h-full overflow-hidden text-white p-[9px]" style={{ backgroundColor: '#0C1118' }}>
          <div
            className="w-full h-full flex flex-col justify-between px-[16px] py-[11px]"
            style={{ border: `1px solid ${gold}`, borderRadius: '4px' }}
          >
            <div className="flex items-center justify-between gap-3 border-b pb-[7px] shrink-0" style={{ borderColor: 'rgba(212,175,55,0.35)' }}>
              <div className="text-[11px] font-bold uppercase tracking-[0.15em] shrink-0" style={{ color: gold }}>
                {displayBackHeading}
              </div>
              <div className="min-w-0 flex-1 flex justify-end">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 13,
                  align: 'right',
                  fallbackClassName:
                    'font-bold uppercase tracking-wide text-white whitespace-nowrap overflow-hidden text-ellipsis text-right min-w-0',
                  fallbackStyle: { fontSize: singleLineTitlePx(15, widthPx - 190) },
                })}
              </div>
            </div>

            {showPhotos ? (
              <div
                className="grid gap-[8px] my-[7px] flex-1 min-h-0"
                style={{ gridTemplateColumns: `repeat(${Math.min(4, galleryPhotos.length)}, minmax(0, 1fr))` }}
              >
                {galleryPhotos.slice(0, 4).map((src, idx) => {
                  const label = activeServices[idx] || firm.services[idx]?.label || '';
                  const Icon = getServiceIcon(label);
                  return (
                    <div key={`${src}-${idx}`} className="flex flex-col gap-[5px] min-h-0 min-w-0">
                      <div
                        className="flex-1 rounded-[5px] overflow-hidden min-h-0 bg-slate-900"
                        style={{ border: '1px solid rgba(212,175,55,0.45)' }}
                      >
                        <CardImg
                          src={src}
                          alt={label || displayName}
                          className="w-full h-full object-cover block"
                        />
                      </div>
                      <div className="flex items-center justify-center gap-[4px] min-w-0 shrink-0 px-[2px]">
                        <Icon className="w-[11px] h-[11px] shrink-0" style={{ color: gold }} strokeWidth={2.2} />
                        <span className="text-[10.2px] font-semibold text-white truncate">
                          {label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-[16px] gap-y-[10px] my-auto">
                {activeServices.map((svc, idx) => {
                  const Icon = getServiceIcon(svc);
                  return (
                    <div key={`${svc}-${idx}`} className="flex items-center gap-[8px] text-[12.6px] font-semibold text-white min-w-0">
                      <Icon className="w-[14px] h-[14px] shrink-0" style={{ color: gold }} strokeWidth={2.2} />
                      <span className="truncate min-w-0 flex-1">{svc}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11.2px] text-slate-200 border-t pt-[7px] shrink-0" style={{ borderColor: 'rgba(212,175,55,0.35)' }}>
              <span className="font-semibold tabular-nums shrink-0" style={{ color: '#f3df9b' }}>
                {displayPhone}
              </span>
              <span className="truncate min-w-0 text-right">{displayEmail}</span>
            </div>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 3. ARCHITECTURAL SPLIT (Restored Solid Brand Pillar Left + Crisp White Deck Right)
    // =========================================================================
    if (card.templateId === 'photo-showcase') {
      if (side === 'front') {
        const pillarW = isSheetRatio ? 206 : 190;
        const qrSize = isSheetRatio ? 80 : 72;
        return (
          <div className="relative w-full h-full bg-white overflow-hidden flex">
            {/* Restored Left solid brand pillar with enlarged Logo */}
            <div
              className="h-full shrink-0 flex flex-col items-center justify-center text-center px-[10px] py-[12px] text-white"
              style={{
                width: `${pillarW}px`,
                background: `linear-gradient(165deg, ${accent} 0%, ${accentDeep} 100%)`,
              }}
            >
              {renderLogo(isSheetRatio ? 70 : 62, 'white', 10)}
              <div className="w-full mt-[8px]">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 12.5,
                  align: 'center',
                  fallbackClassName:
                    'w-full font-bold uppercase tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis',
                  fallbackStyle: { fontSize: singleLineTitlePx(15.5, pillarW - 18) },
                })}
              </div>
              {displayTagline && (
                <div
                  className="text-[10.4px] font-medium text-white/95 mt-[4px] leading-[1.26] overflow-hidden w-full"
                  style={{ maxHeight: '29px' }}
                >
                  {displayTagline}
                </div>
              )}
              {showPhotos && !isFrontOnly && (
                <div className="mt-[8px] w-full h-[46px] rounded-[5px] overflow-hidden border border-white/25 shrink-0">
                  <CardImg src={galleryPhotos[0]} alt={displayName} className="w-full h-full object-cover block" />
                </div>
              )}
            </div>

            {/* Right crisp white contact deck with prominent QR */}
            <div className="flex-1 min-w-0 flex flex-col justify-between px-[15px] py-[12px] bg-white">
              <div className="min-w-0 shrink-0">
                {displayProprietor && (
                  <>
                    <div className="text-[15.8px] font-bold text-slate-900 leading-tight truncate">
                      {displayProprietor}
                    </div>
                    <div
                      className="text-[10.2px] font-bold uppercase tracking-[0.11em] mt-[2px] truncate"
                      style={{ color: accent }}
                    >
                      {displayRole}
                      {displayGstin ? ` · GSTIN ${displayGstin}` : ''}
                    </div>
                  </>
                )}
                <div className="w-[42px] h-[2.5px] rounded-full mt-[5px]" style={{ backgroundColor: accent }} />
              </div>

              <div className="my-auto py-[4px] min-h-0 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  {renderContacts({ mode: 'light', compact: true })}
                </div>
                {qrUrl && (
                  <div className="flex flex-col items-center shrink-0">
                    {renderQr(qrSize, 'light')}
                    <span className="text-[8.6px] font-semibold uppercase tracking-wide text-slate-600 mt-[3px] whitespace-nowrap">
                      Scan Contact
                    </span>
                  </div>
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 ? (
                <div className="pt-[5px] border-t shrink-0" style={{ borderColor: accentBorder }}>
                  {renderServicesInline('light')}
                </div>
              ) : (
                <div
                  className="flex items-center justify-between pt-[6px] border-t border-slate-100 text-[10px] font-semibold uppercase tracking-[0.09em] shrink-0"
                  style={{ color: accent }}
                >
                  <span>{firm.shortName}</span>
                  <span className="text-slate-500">Quality &amp; Trust</span>
                </div>
              )}
            </div>
          </div>
        );
      }

      // Back: Bright studio canvas with accent top band + icon services + photo strip
      return (
        <div className="relative w-full h-full bg-white overflow-hidden flex flex-col justify-between">
          <div
            className="h-[46px] px-[18px] flex items-center justify-between gap-3 text-white shrink-0"
            style={{ background: `linear-gradient(90deg, ${accentDeep} 0%, ${accent} 100%)` }}
          >
            <div className="flex items-center gap-[9px] min-w-0 flex-1">
              {renderLogo(34, 'white', 6)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 14,
                  align: 'left',
                  fallbackClassName:
                    'block font-bold uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis',
                  fallbackStyle: { fontSize: singleLineTitlePx(15.5, widthPx - 185) },
                })}
              </div>
            </div>
            <span className="text-[10.4px] font-bold uppercase tracking-[0.13em] text-white/95 shrink-0 whitespace-nowrap">
              {displayBackHeading}
            </span>
          </div>

          <div className="flex-1 min-h-0 px-[18px] py-[8px] flex items-center justify-between gap-[14px]">
            <div className="grid grid-cols-2 gap-x-[12px] gap-y-[9px] flex-1 min-w-0">
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div key={`${svc}-${idx}`} className="flex items-center gap-[7px] min-w-0">
                    <span
                      className="w-[21px] h-[21px] rounded-full flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: accent }}
                    >
                      <Icon className="w-[11.5px] h-[11.5px]" strokeWidth={2.3} />
                    </span>
                    <span className="text-[12.2px] font-semibold text-slate-800 leading-tight truncate min-w-0 flex-1">
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
            {renderQr(isSheetRatio ? 74 : 68, 'light')}
          </div>

          {showPhotos ? (
            renderPhotoStrip(isSheetRatio ? 70 : 62, '#ffffff')
          ) : (
            <div
              className="px-[18px] py-[10px] flex items-center justify-between gap-3 text-[11.2px] border-t shrink-0"
              style={{ backgroundColor: accentSoft, borderColor: accentBorder }}
            >
              <span className="font-bold tabular-nums shrink-0" style={{ color: accent }}>{displayPhone}</span>
              {displayAddress && (
                <span className="text-slate-700 truncate min-w-0">{displayAddress}</span>
              )}
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 4. SWISS GEOMETRIC (Clean Alabaster + Crisp Diagonal Corner Accent)
    // =========================================================================
    if (card.templateId === 'minimal-studio') {
      if (side === 'front') {
        const logoSz = isSheetRatio ? 54 : 48;
        const headerAvailW = widthPx - (logoSz + 106);
        const qrSize = isSheetRatio ? 80 : 72;
        return (
          <div className="relative w-full h-full bg-[#FBFBFD] overflow-hidden flex flex-col justify-between px-[16px] py-[12px]">
            <svg
              className="absolute top-0 right-0 w-[104px] h-[104px] pointer-events-none"
              viewBox="0 0 124 124"
              aria-hidden="true"
            >
              <polygon points="40,0 124,0 124,84" fill={accent} />
              <polygon points="82,0 124,0 124,42" fill={accentDark} />
            </svg>

            <div className="relative z-10 flex items-center gap-[10px] pr-[54px] shrink-0">
              {renderLogo(logoSz, 'subtle', 8)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'light-surface',
                  wordmarkHeightPx: isSheetRatio ? 16 : 14.5,
                  align: 'left',
                  fallbackClassName:
                    'font-bold uppercase tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis',
                  fallbackStyle: { color: '#0f172a', fontSize: singleLineTitlePx(22, headerAvailW) },
                })}
                {displayTagline && (
                  <div className="text-[10.8px] text-slate-600 font-semibold mt-[3px] truncate leading-tight">
                    {displayTagline}
                  </div>
                )}
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between gap-3 pt-[7px] mt-[5px] border-t border-slate-200 flex-1 min-h-0">
              <div className="min-w-0 flex-1 flex flex-col justify-center gap-[4px]">
                {displayProprietor && (
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="text-[15.2px] font-bold text-slate-900 leading-tight truncate">
                      {displayProprietor}
                    </span>
                    <span
                      className="text-[9.8px] font-bold uppercase tracking-[0.1em] shrink-0"
                      style={{ color: accent }}
                    >
                      {displayRole}
                    </span>
                  </div>
                )}
                {renderContacts({ mode: 'light', compact: true, iconBg: false })}
                {displayGstin && (
                  <div className="text-[9px] font-mono text-slate-500 truncate">
                    GSTIN: {displayGstin}
                  </div>
                )}
              </div>

              {qrUrl && (
                <div className="flex flex-col items-center shrink-0">
                  {renderQr(qrSize, 'light')}
                  <span className="text-[8.6px] font-semibold uppercase tracking-wide text-slate-600 mt-[3px] whitespace-nowrap">
                    Scan Contact
                  </span>
                </div>
              )}
            </div>

            {isFrontOnly && activeServices.length > 0 && (
              <div
                className="relative z-10 mt-[4px] pt-[4px] border-t shrink-0"
                style={{ borderColor: accentBorder }}
              >
                {renderServicesInline('light')}
              </div>
            )}

            <div className="absolute bottom-0 left-0 right-0 h-[4px]" style={{ backgroundColor: accent }} />
          </div>
        );
      }

      // Back: Restored centered editorial Swiss whitespace layout
      return (
        <div className="relative w-full h-full bg-[#FBFBFD] overflow-hidden flex flex-col items-center justify-center px-[22px] py-[14px] text-center">
          <div className="absolute top-0 left-0 right-0 h-[5px]" style={{ backgroundColor: accent }} />
          {renderLogo(isSheetRatio ? 56 : 50, 'subtle', 8)}
          <div className="w-full mt-[7px] flex justify-center">
            {renderBrandTitle({
              surface: 'light-surface',
              wordmarkHeightPx: 15.5,
              align: 'center',
              fallbackClassName:
                'w-full font-bold uppercase tracking-[0.04em] whitespace-nowrap overflow-hidden text-ellipsis',
              fallbackStyle: { color: accent, fontSize: singleLineTitlePx(19, widthPx - 52) },
            })}
          </div>
          {displayTagline && (
            <div className="text-[11px] font-medium text-slate-600 mt-[3px] max-w-[90%] truncate">{displayTagline}</div>
          )}
          <div className="w-[44px] h-[2px] my-[8px] shrink-0" style={{ backgroundColor: accent }} />
          <div className="flex flex-wrap items-center justify-center gap-x-[12px] gap-y-[5px] max-w-[95%]">
            {activeServices.map((svc, idx) => {
              const Icon = getServiceIcon(svc);
              return (
                <span key={`${svc}-${idx}`} className="inline-flex items-center gap-[4.5px] text-[12px] font-semibold text-slate-800 whitespace-nowrap">
                  <Icon className="w-[12.5px] h-[12.5px] shrink-0" style={{ color: accent }} strokeWidth={2.2} />
                  <span>{svc}</span>
                </span>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-3 mt-[9px] text-[11.8px] font-mono font-bold text-slate-900 tabular-nums shrink-0 max-w-full">
            <span className="shrink-0">{displayPhone}</span>
            {displayEmail && <span className="text-slate-300">|</span>}
            {displayEmail && <span className="font-sans font-medium text-slate-700 truncate">{displayEmail}</span>}
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-[5px]" style={{ backgroundColor: accent }} />
        </div>
      );
    }

    // =========================================================================
    // 5. MODERN PHOTO STRIP (Bright Unobstructed Text Deck + Bottom Photo Strip)
    // =========================================================================
    if (card.templateId === 'architectural-banner') {
      if (side === 'front') {
        const stripH = showPhotos ? (isFrontOnly ? (isSheetRatio ? 54 : 40) : isSheetRatio ? 80 : 66) : 0;
        const logoSz = isSheetRatio ? 52 : 46;
        const headerAvailW = widthPx - (logoSz + 68);
        const qrSize = isFrontOnly && showPhotos ? (isSheetRatio ? 74 : 64) : isSheetRatio ? 78 : 70;
        return (
          <div className="relative w-full h-full bg-white overflow-hidden flex flex-col justify-between">
            <div className="h-[4px] w-full shrink-0" style={{ backgroundColor: accent }} />

            <div className="flex-1 min-h-0 px-[16px] py-[8px] flex flex-col justify-between">
              {/* Unobstructed full-width Header with larger Logo + Title */}
              <div className="flex items-center gap-[10px] shrink-0">
                {renderLogo(logoSz, 'subtle', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'light-surface',
                    wordmarkHeightPx: isSheetRatio ? 17 : 15,
                    align: 'left',
                    fallbackClassName:
                      'font-bold uppercase tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis',
                    fallbackStyle: { color: accent, fontSize: singleLineTitlePx(22, headerAvailW) },
                  })}
                  {displayTagline && (
                    <div className="text-[10.6px] text-slate-600 font-semibold mt-[2.5px] truncate leading-tight">
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              {/* Body: Left Contacts + Proprietor | Right Dedicated Big QR */}
              <div className="flex items-center justify-between gap-3 pt-[5px] border-t border-slate-100 flex-1 min-h-0">
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]">
                  {displayProprietor && (
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-[15px] font-bold text-slate-900 leading-tight truncate">
                        {displayProprietor}
                      </span>
                      <span
                        className="text-[9.8px] font-bold uppercase tracking-[0.1em] shrink-0"
                        style={{ color: accent }}
                      >
                        {displayRole}
                      </span>
                    </div>
                  )}
                  {renderContacts({ mode: 'light', compact: true })}
                  {displayGstin && (
                    <div className="text-[8.8px] font-mono text-slate-500 truncate">
                      GSTIN: {displayGstin}
                    </div>
                  )}
                </div>

                {qrUrl && (
                  <div className="flex flex-col items-center shrink-0">
                    {renderQr(qrSize, 'light')}
                    <span className="text-[8.4px] font-semibold uppercase tracking-wide text-slate-600 mt-[2.5px] whitespace-nowrap">
                      Scan Contact
                    </span>
                  </div>
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div className="pt-[4px] border-t shrink-0" style={{ borderColor: accentBorder }}>
                  {renderServicesInline('light')}
                </div>
              )}
            </div>

            {showPhotos && (
              <>
                <div className="h-[2.5px] w-full shrink-0" style={{ backgroundColor: accent }} />
                {renderPhotoStrip(stripH, '#ffffff')}
              </>
            )}
          </div>
        );
      }

      // Back: Crisp accent canvas with structured service cards
      return (
        <div
          className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between p-[18px]"
          style={{ background: `linear-gradient(145deg, ${accentDeep} 0%, ${accent} 100%)` }}
        >
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="text-[11.2px] font-bold uppercase tracking-[0.15em] text-white/95 shrink-0">
              {displayBackHeading}
            </div>
            <div className="min-w-0 flex-1 flex justify-end">
              {renderBrandTitle({
                surface: 'dark-surface',
                wordmarkHeightPx: 13,
                align: 'right',
                fallbackClassName:
                  'font-bold uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis text-right min-w-0',
                fallbackStyle: { fontSize: singleLineTitlePx(15, widthPx - 180) },
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-[9px] my-auto">
            {activeServices.map((svc, idx) => {
              const Icon = getServiceIcon(svc);
              return (
                <div
                  key={`${svc}-${idx}`}
                  className="flex items-center gap-[8px] px-[10px] py-[9px] rounded-[6px] min-w-0"
                  style={{ backgroundColor: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.2)' }}
                >
                  <Icon className="w-[15px] h-[15px] text-white shrink-0" strokeWidth={2.3} />
                  <span className="text-[12.4px] font-semibold text-white leading-tight truncate min-w-0 flex-1">
                    {svc}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-[8px] border-t border-white/20 text-[11.2px] text-white/95 shrink-0">
            {displayAddress && (
              <span className="truncate min-w-0">{displayAddress}</span>
            )}
            <span className="font-mono font-bold shrink-0 tabular-nums">{displayPhone}</span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 6. DEEP CORPORATE WAVE (Rich Navy Slate + Smooth Accent Wave)
    // =========================================================================
    if (side === 'front') {
      const logoSz = isSheetRatio ? 56 : 50;
      const headerAvailW = widthPx - (logoSz + 72);
      const qrSize = isSheetRatio ? 82 : 74;
      return (
        <div className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between px-[16px] py-[12px]" style={{ backgroundColor: '#0F172A' }}>
          <svg
            className="absolute bottom-0 left-0 right-0 w-full h-[80px] pointer-events-none"
            viewBox="0 0 504 80"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0,45 C140,10 310,76 504,22 L504,80 L0,80 Z" fill={accent} fillOpacity="0.88" />
            <path d="M0,58 C160,26 330,84 504,40 L504,80 L0,80 Z" fill={accentLight} fillOpacity="0.24" />
          </svg>

          {/* Unobstructed full-width Header with larger Logo + Title */}
          <div className="relative z-10 flex items-center gap-[11px] shrink-0">
            {renderLogo(logoSz, 'white', 8)}
            <div className="min-w-0 flex-1">
              {renderBrandTitle({
                surface: 'dark-surface',
                wordmarkHeightPx: isSheetRatio ? 17 : 15,
                align: 'left',
                fallbackClassName:
                  'font-bold uppercase tracking-tight leading-none whitespace-nowrap overflow-hidden text-ellipsis',
                fallbackStyle: { fontSize: singleLineTitlePx(22.5, headerAvailW) },
              })}
              {displayTagline && (
                <div className="text-[10.8px] text-slate-200 font-semibold mt-[3.5px] truncate leading-tight">
                  {displayTagline}
                </div>
              )}
            </div>
          </div>

          {/* Left: Proprietor + Contacts | Right: Dedicated Large High-Contrast QR */}
          <div className="relative z-10 flex items-center justify-between gap-3 flex-1 min-h-0 my-[4px]">
            <div className="min-w-0 flex-1 flex flex-col justify-center gap-[4px]">
              {displayProprietor && (
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="text-[15.5px] font-bold text-white leading-tight truncate">
                    {displayProprietor}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-white/95 shrink-0">
                    {displayRole}
                  </span>
                </div>
              )}
              {renderContacts({ mode: 'dark', compact: true })}
              {displayGstin && (
                <div className="text-[9px] font-mono text-white/85 truncate">
                  GSTIN: {displayGstin}
                </div>
              )}
            </div>

            {qrUrl && (
              <div className="flex flex-col items-center shrink-0">
                {renderQr(qrSize, 'dark')}
                <span className="text-[8.8px] font-semibold uppercase tracking-wide text-white/95 mt-[3px] whitespace-nowrap">
                  Scan Contact
                </span>
              </div>
            )}
          </div>

          {isFrontOnly && activeServices.length > 0 && (
            <div className="relative z-10 pt-[5px] border-t border-white/25 shrink-0">
              {renderServicesInline('dark')}
            </div>
          )}
        </div>
      );
    }

    // Back: Asymmetric split with framed 2x2 firm photos on left, crisp white services + big QR on right
    return (
      <div className="relative w-full h-full bg-white overflow-hidden flex">
        {showPhotos && (
          <div className="relative w-[184px] h-full shrink-0 p-[9px]" style={{ backgroundColor: accentDeep }}>
            <div
              className="w-full h-full rounded-[6px] overflow-hidden grid gap-[3px]"
              style={{
                gridTemplateColumns: hasCustomPhoto ? '1fr' : '1fr 1fr',
                backgroundColor: accentDeep,
              }}
            >
              {galleryPhotos.slice(0, 4).map((src, idx) => (
                <CardImg
                  key={`${src}-${idx}`}
                  src={src}
                  alt={activeServices[idx] || displayName}
                  className="w-full h-full object-cover block"
                />
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 min-w-0 p-[15px] flex flex-col justify-between bg-white">
          <div className="min-h-0 flex-1 flex flex-col">
            <div
              className="flex items-center justify-between gap-2 pb-[6px] border-b shrink-0"
              style={{ borderColor: accentBorder }}
            >
              <div
                className="text-[11.2px] font-bold uppercase tracking-[0.12em] truncate"
                style={{ color: accent }}
              >
                {displayBackHeading}
              </div>
              {renderLogo(34, 'subtle', 6)}
            </div>

            <div className="my-auto py-[4px] space-y-[6.5px]">
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div key={`${svc}-${idx}`} className="flex items-center gap-[8px] min-w-0">
                    <span
                      className="w-[20px] h-[20px] rounded-[4px] flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: accent }}
                    >
                      <Icon className="w-[12px] h-[12px]" strokeWidth={2.3} />
                    </span>
                    <span className="text-[12.4px] font-semibold text-slate-800 leading-tight truncate min-w-0 flex-1">
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-end justify-between gap-3 pt-[6px] border-t border-slate-100 shrink-0">
            <div className="min-w-0 flex-1">
              {displayPhone && (
                <div className="text-[11.8px] font-mono font-bold text-slate-900 tabular-nums truncate">
                  {displayPhone}
                </div>
              )}
              {addressLines.length > 0 && (
                <div
                  className="text-[10.4px] text-slate-600 overflow-hidden mt-[1.5px] flex flex-col"
                  style={{ lineHeight: '1.25', maxHeight: '28px' }}
                >
                  {addressLines.map((line, i) => (
                    <span key={i} className="truncate">
                      {line}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {renderQr(isSheetRatio ? 66 : 58, 'light')}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={innerRef}
      data-card-width={widthPx}
      data-card-height={heightPx}
      className={`select-none overflow-hidden ${className}`}
      style={cardShellStyle}
    >
      {renderContent()}
    </div>
  );
};

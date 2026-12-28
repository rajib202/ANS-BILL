import React, { useMemo } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { getFilledAddressLines } from '../lib/addressLines';
import {
  ENVELOPE_SIZES,
  EnvelopeDraft,
  PX_PER_MM,
} from '../lib/envelopeConfig';
import { FirmConfig } from '../lib/firms';
import { DcgWordmark, isDefaultDcgName } from './BrandWordmark';

interface EnvelopeCanvasProps {
  draft: EnvelopeDraft;
  firm: FirmConfig;
  showGuides?: boolean;
  isExport?: boolean;
  innerRef?: React.Ref<HTMLDivElement>;
  className?: string;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function safeHex(color: string | undefined, fallback: string): string {
  const clean = String(color || '').trim();
  if (HEX_RE.test(clean)) return clean;
  return HEX_RE.test(fallback) ? fallback : '#0F2D5E';
}

function darkenHex(hex: string, factor = 0.55): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isDefaultAquaName(name?: string | null): boolean {
  const norm = String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return !norm || norm === 'aqua pets dibrugarh';
}

function splitRecipientLines(address: string): string[] {
  return String(address || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);
}

export const EnvelopeCanvas: React.FC<EnvelopeCanvasProps> = ({
  draft,
  firm,
  showGuides = false,
  isExport = false,
  innerRef,
  className = '',
}) => {
  const size = ENVELOPE_SIZES[draft.sizeId] || ENVELOPE_SIZES.dl;
  const k = size.scale;
  const accent = safeHex(draft.accentColor, firm.accentHex);
  const accentDark = darkenHex(accent, 0.42);
  const accentSoft = hexAlpha(accent, 0.075);
  const accentBorder = hexAlpha(accent, 0.25);

  const fontFamily =
    draft.fontTone === 'editorial-serif'
      ? "'Georgia', 'Times New Roman', serif"
      : "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";
  const sansFamily = "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";

  const senderName = (draft.senderName || firm.upperName).trim();
  const senderTagline = (draft.senderTagline || '').trim();
  const senderAddressLines = useMemo(
    () => getFilledAddressLines(draft.senderAddress).slice(0, 2),
    [draft.senderAddress]
  );
  const senderPhone = (draft.senderPhone || '').trim();
  const senderEmail = (draft.senderEmail || '').trim();
  const senderWebsite = (draft.senderWebsite || '').trim();

  const recipientSalutation = (draft.recipientSalutation || '').trim();
  const recipientName = (draft.recipientName || '').trim();
  const recipientOrg = (draft.recipientOrg || '').trim();
  const recipientAddressLines = useMemo(
    () => splitRecipientLines(draft.recipientAddress),
    [draft.recipientAddress]
  );
  const recipientCityPin = (draft.recipientCityPin || '').trim();
  const recipientPhone = (draft.recipientPhone || '').trim();

  const deliveryTag = (draft.deliveryTag || '').trim();
  const referenceNote = (draft.referenceNote || '').trim();

  const safeMarginPx = Math.round(size.safeMarginMm * PX_PER_MM);
  const px = (base: number) => Math.max(1, Math.round(base * k * 10) / 10);

  const renderBrandLockup = (onDark: boolean, compact = false) => {
    const isDcgWordmark = firm.id === 'dcg' && isDefaultDcgName(senderName);
    const isAquaLockup = firm.id === 'aqua-pets' && isDefaultAquaName(senderName);
    const logoSize = compact ? px(28) : px(38);
    const titlePx = compact ? px(13.5) : px(16.5);
    const tagPx = compact ? px(8.5) : px(9.5);
    const showLogo = draft.showSenderLogo !== false;

    if (isDcgWordmark) {
      return (
        <div className="flex items-center min-w-0" style={{ gap: px(compact ? 8 : 11) }}>
          {showLogo && (
            <img
              src={firm.logoSrc}
              alt={senderName}
              draggable={false}
              style={{
                height: compact ? px(22) : px(28),
                width: 'auto',
                maxWidth: px(110),
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
          )}
          <div className="min-w-0 flex flex-col">
            <DcgWordmark
              surface={onDark ? 'dark-surface' : 'light-surface'}
              heightPx={compact ? px(14) : px(18)}
              maxWidth={`${px(270)}px`}
              align="left"
            />
            {senderTagline && (
              <div
                className="truncate"
                style={{
                  fontFamily: sansFamily,
                  fontSize: tagPx,
                  lineHeight: 1.25,
                  marginTop: px(3),
                  color: onDark ? 'rgba(226,232,240,0.88)' : '#475569',
                }}
              >
                {senderTagline}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (isAquaLockup && showLogo) {
      return (
        <div className="min-w-0 flex flex-col items-start">
          <div
            style={
              onDark
                ? {
                    backgroundColor: 'rgba(255,255,255,0.95)',
                    padding: `${px(3)}px ${px(8)}px`,
                    borderRadius: px(5),
                    display: 'inline-flex',
                  }
                : undefined
            }
          >
            <img
              src={firm.logoSrc}
              alt={senderName}
              draggable={false}
              style={{
                height: compact ? px(28) : px(36),
                width: 'auto',
                maxWidth: px(200),
                objectFit: 'contain',
                display: 'block',
              }}
            />
          </div>
          {senderTagline && (
            <div
              className="truncate max-w-full"
              style={{
                fontFamily: sansFamily,
                fontSize: tagPx,
                lineHeight: 1.25,
                marginTop: px(3),
                color: onDark ? 'rgba(226,232,240,0.88)' : '#475569',
              }}
            >
              {senderTagline}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex items-center min-w-0" style={{ gap: px(compact ? 8 : 11) }}>
        {showLogo && (
          <img
            src={firm.iconLogoSrc}
            alt={senderName}
            draggable={false}
            style={{
              width: logoSize,
              height: logoSize,
              objectFit: 'contain',
              flexShrink: 0,
            }}
          />
        )}
        <div className="min-w-0 flex-1">
          <div
            className="font-extrabold tracking-tight truncate"
            style={{
              fontFamily,
              fontSize: titlePx,
              lineHeight: 1.15,
              color: onDark ? '#ffffff' : accentDark,
            }}
          >
            {senderName}
          </div>
          {senderTagline && (
            <div
              className="truncate"
              style={{
                fontFamily: sansFamily,
                fontSize: tagPx,
                lineHeight: 1.28,
                marginTop: px(2),
                color: onDark ? 'rgba(226,232,240,0.86)' : '#475569',
              }}
            >
              {senderTagline}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderSenderMeta = (onDark: boolean, compact = false) => {
    if (draft.showSenderContact === false) return null;
    const textColor = onDark ? 'rgba(241,245,249,0.9)' : '#334155';
    const mutedColor = onDark ? 'rgba(203,213,225,0.85)' : '#64748b';
    const metaPx = compact ? px(9) : px(10);

    return (
      <div
        className="flex flex-col"
        style={{
          fontFamily: sansFamily,
          fontSize: metaPx,
          lineHeight: 1.35,
          color: textColor,
          marginTop: px(compact ? 4 : 6),
          gap: px(1.5),
        }}
      >
        {senderAddressLines.length > 0 && (
          <div className="flex items-start min-w-0" style={{ gap: px(4) }}>
            <MapPin
              style={{
                width: px(10),
                height: px(10),
                marginTop: px(2),
                flexShrink: 0,
                color: onDark ? 'rgba(255,255,255,0.75)' : accent,
              }}
            />
            <span className="truncate">{senderAddressLines.join(', ')}</span>
          </div>
        )}
        {(senderPhone || senderEmail || senderWebsite) && (
          <div
            className="flex flex-wrap items-center min-w-0"
            style={{ gap: `${px(2)}px ${px(10)}px`, color: mutedColor }}
          >
            {senderPhone && (
              <span className="inline-flex items-center whitespace-nowrap" style={{ gap: px(3.5) }}>
                <Phone style={{ width: px(9.5), height: px(9.5), color: onDark ? '#e2e8f0' : accent }} />
                <span className="tabular-nums font-medium">{senderPhone}</span>
              </span>
            )}
            {senderEmail && (
              <span className="inline-flex items-center truncate max-w-full" style={{ gap: px(3.5) }}>
                <Mail style={{ width: px(9.5), height: px(9.5), color: onDark ? '#e2e8f0' : accent }} />
                <span className="truncate">{senderEmail}</span>
              </span>
            )}
            {senderWebsite && <span className="truncate">{senderWebsite}</span>}
          </div>
        )}
      </div>
    );
  };

  const renderDeliveryStamp = (onDark = false) => {
    if (!deliveryTag) return null;
    return (
      <div
        className="shrink-0 uppercase tracking-[0.14em] font-bold text-center whitespace-nowrap"
        style={{
          fontFamily: sansFamily,
          fontSize: px(9.5),
          lineHeight: 1.1,
          padding: `${px(5)}px ${px(10)}px`,
          borderRadius: px(4),
          border: `1.5px solid ${onDark ? 'rgba(255,255,255,0.55)' : accent}`,
          backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : accentSoft,
          color: onDark ? '#ffffff' : accent,
        }}
      >
        {deliveryTag}
      </div>
    );
  };

  const renderRecipientBlock = (options: {
    compact?: boolean;
    framed?: boolean;
    centerBlock?: boolean;
  } = {}) => {
    const compact = Boolean(options.compact);
    const hasAnyContent = Boolean(
      recipientName ||
        recipientOrg ||
        recipientAddressLines.length ||
        recipientCityPin ||
        recipientPhone
    );

    return (
      <div
        className="min-w-0"
        style={{
          padding: options.framed ? `${px(12)}px ${px(16)}px` : 0,
          borderRadius: options.framed ? px(8) : 0,
          border: options.framed ? `1px solid ${accentBorder}` : undefined,
          backgroundColor: options.framed ? '#ffffff' : undefined,
          borderLeft: options.framed ? `${px(3.5)}px solid ${accent}` : undefined,
          textAlign: options.centerBlock ? 'left' : undefined,
        }}
      >
        {recipientSalutation && (
          <div
            className="uppercase tracking-[0.16em] font-bold"
            style={{
              fontFamily: sansFamily,
              fontSize: px(compact ? 9 : 10),
              lineHeight: 1.2,
              color: accent,
              marginBottom: px(compact ? 2.5 : 4),
            }}
          >
            {recipientSalutation}
          </div>
        )}

        {recipientName ? (
          <div
            className="font-bold tracking-tight break-words"
            style={{
              fontFamily,
              fontSize: px(compact ? 14.5 : 17.5),
              lineHeight: 1.2,
              color: '#0f172a',
            }}
          >
            {recipientName}
          </div>
        ) : (
          !hasAnyContent && (
            <div
              className="italic"
              style={{ fontFamily, fontSize: px(14), color: '#94a3b8' }}
            >
              Recipient Name &amp; Address
            </div>
          )
        )}

        {recipientOrg && (
          <div
            className="font-semibold break-words"
            style={{
              fontFamily: sansFamily,
              fontSize: px(compact ? 11.5 : 13),
              lineHeight: 1.28,
              color: '#1e293b',
              marginTop: px(compact ? 1.5 : 2.5),
            }}
          >
            {recipientOrg}
          </div>
        )}

        {recipientAddressLines.length > 0 && (
          <div
            className="break-words"
            style={{
              fontFamily: sansFamily,
              fontSize: px(compact ? 11 : 12.5),
              lineHeight: 1.42,
              color: '#334155',
              marginTop: px(compact ? 2.5 : 4),
            }}
          >
            {recipientAddressLines.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
        )}

        {recipientCityPin && (
          <div
            className="font-semibold break-words"
            style={{
              fontFamily: sansFamily,
              fontSize: px(compact ? 11.5 : 13),
              lineHeight: 1.35,
              color: '#0f172a',
              marginTop: px(compact ? 2 : 3),
            }}
          >
            {recipientCityPin}
          </div>
        )}

        {recipientPhone && (
          <div
            className="inline-flex items-center tabular-nums font-medium"
            style={{
              fontFamily: sansFamily,
              fontSize: px(compact ? 10 : 11.2),
              lineHeight: 1.3,
              color: '#475569',
              marginTop: px(compact ? 3 : 5),
              gap: px(4),
            }}
          >
            <Phone style={{ width: px(10), height: px(10), color: accent }} />
            <span>{recipientPhone}</span>
          </div>
        )}
      </div>
    );
  };

  const renderFooterBar = (compact = false) => {
    const showReturn = draft.showReturnBadge !== false && senderName;
    if (!referenceNote && !showReturn) return null;

    return (
      <div
        className="shrink-0 flex items-center justify-between gap-4 min-w-0"
        style={{
          fontFamily: sansFamily,
          fontSize: px(compact ? 8.5 : 9.2),
          lineHeight: 1.25,
          color: '#64748b',
          paddingTop: px(4),
          borderTop: `1px solid ${hexAlpha(accent, 0.14)}`,
        }}
      >
        <div className="truncate min-w-0 font-medium text-slate-600">
          {referenceNote || (showReturn ? `From: ${senderName}` : '')}
        </div>
        {showReturn && (
          <div
            className={`min-w-0 truncate uppercase tracking-[0.12em] text-slate-400 font-semibold ${
              referenceNote ? 'max-w-[58%]' : 'shrink-0'
            }`}
          >
            {referenceNote ? `Return: ${senderName}` : 'If undelivered, return to sender'}
          </div>
        )}
      </div>
    );
  };

  const renderGuidesOverlay = () => {
    if (!showGuides || isExport) return null;
    const isWindow = draft.templateId === 'window-aligned';
    const winLeft = Math.round(size.windowMm.leftMm * PX_PER_MM);
    const winTop = Math.round(size.windowMm.topMm * PX_PER_MM);
    const winW = Math.round(size.windowMm.widthMm * PX_PER_MM);
    const winH = Math.round(size.windowMm.heightMm * PX_PER_MM);

    return (
      <div
        className="absolute inset-0 pointer-events-none z-30"
        aria-hidden="true"
      >
        {/* Printer-safe margin */}
        <div
          className="absolute border border-dashed border-sky-500/55 rounded-[2px]"
          style={{
            left: safeMarginPx,
            right: safeMarginPx,
            top: safeMarginPx,
            bottom: safeMarginPx,
          }}
        >
          <span
            className="absolute right-1.5 bottom-1 bg-sky-50/90 text-sky-700 font-mono uppercase tracking-wider px-1.5 py-0.5 rounded"
            style={{ fontSize: Math.max(8, Math.round(8.5 * k)) }}
          >
            {size.safeMarginMm}mm safe margin
          </span>
        </div>

        {/* Left window cutout */}
        {isWindow && (
          <div
            className="absolute border-2 border-dashed border-indigo-500/75 bg-indigo-500/[0.04] rounded-[4px]"
            style={{
              left: winLeft,
              top: winTop,
              width: winW,
              height: winH,
            }}
          >
            <span
              className="absolute left-1.5 -top-4 bg-indigo-600 text-white font-mono uppercase tracking-wider px-1.5 py-0.5 rounded shadow-xs whitespace-nowrap"
              style={{ fontSize: Math.max(8, Math.round(8.5 * k)) }}
            >
              Window · {size.windowMm.widthMm}×{size.windowMm.heightMm}mm
            </span>
          </div>
        )}
      </div>
    );
  };

  // Layout parameters
  const padX = Math.max(safeMarginPx + px(8), px(28));
  const padY = Math.max(safeMarginPx + px(4), px(20));

  const renderTemplateContent = () => {
    switch (draft.templateId) {
      case 'window-aligned': {
        const winLeft = Math.round(size.windowMm.leftMm * PX_PER_MM);
        const winTop = Math.round(size.windowMm.topMm * PX_PER_MM);
        const winW = Math.round(size.windowMm.widthMm * PX_PER_MM);
        const winH = Math.round(size.windowMm.heightMm * PX_PER_MM);
        const headerBottomLimit = winTop - Math.round(6 * PX_PER_MM);
        const footerTop = winTop + winH + Math.round(4 * PX_PER_MM);

        return (
          <div className="relative w-full h-full bg-white overflow-hidden">
            {/* Top accent rule */}
            <div
              className="absolute top-0 left-0 right-0"
              style={{ height: px(4.5), backgroundColor: accent }}
            />

            {/* Header Zone strictly constrained above the window cutout */}
            <div
              className="absolute flex items-center justify-between gap-4 overflow-hidden"
              style={{
                left: padX,
                right: padX,
                top: px(12),
                height: Math.max(px(64), headerBottomLimit - px(14)),
              }}
            >
              <div className="min-w-0 flex-1 max-w-[74%]">
                {renderBrandLockup(false, true)}
                {renderSenderMeta(false, true)}
              </div>
              <div className="shrink-0 flex flex-col items-end gap-1.5">
                {renderDeliveryStamp(false)}
              </div>
            </div>

            {/* Subtle horizontal rule separating header from window area */}
            <div
              className="absolute"
              style={{
                left: padX,
                right: padX,
                top: headerBottomLimit,
                height: 1,
                backgroundColor: hexAlpha(accent, 0.16),
              }}
            />

            {/* Recipient Block aligned cleanly inside Window Cutout */}
            <div
              className="absolute flex flex-col justify-center overflow-hidden"
              style={{
                left: winLeft + px(6),
                top: winTop + px(4),
                width: Math.max(px(180), winW - px(12)),
                height: Math.max(px(90), winH - px(8)),
              }}
            >
              {renderRecipientBlock({ compact: true })}
            </div>

            {/* Footer strictly below window */}
            <div
              className="absolute flex flex-col justify-end"
              style={{
                left: padX,
                right: padX,
                top: footerTop,
                bottom: px(12),
              }}
            >
              {renderFooterBar(true)}
            </div>
          </div>
        );
      }

      case 'studio-showcase': {
        const bannerHeight = px(88);
        return (
          <div className="relative w-full h-full bg-white flex flex-col overflow-hidden">
            {/* Dark Executive Header Banner */}
            <div
              className="shrink-0 flex items-center justify-between gap-4 overflow-hidden"
              style={{
                minHeight: bannerHeight,
                padding: `${px(11)}px ${padX}px`,
                background: `linear-gradient(125deg, #0f172a 0%, ${accentDark} 58%, ${accent} 100%)`,
                borderBottom: `${px(3)}px solid ${accent}`,
              }}
            >
              <div className="min-w-0 flex-1 max-w-[74%]">
                {renderBrandLockup(true, true)}
                {renderSenderMeta(true, true)}
              </div>
              <div className="shrink-0">{renderDeliveryStamp(true)}</div>
            </div>

            {/* Crisp White Recipient Body */}
            <div
              className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden"
              style={{
                padding: `${px(16)}px ${padX}px ${px(14)}px`,
              }}
            >
              <div
                className="flex-1 min-h-0 flex flex-col justify-center"
                style={{
                  paddingLeft: `${Math.round(size.widthPx * 0.28)}px`,
                }}
              >
                {renderRecipientBlock({ framed: true })}
              </div>
              {renderFooterBar()}
            </div>
          </div>
        );
      }

      case 'classic-formal': {
        const inset = safeMarginPx;
        const innerPadX = px(20);
        const innerPadY = px(16);

        return (
          <div className="relative w-full h-full bg-white overflow-hidden">
            {/* Double Hairline Stationery Frame */}
            <div
              className="absolute pointer-events-none"
              style={{
                inset,
                border: `1.5px solid ${accentDark}`,
              }}
            />
            <div
              className="absolute pointer-events-none"
              style={{
                inset: inset + px(3.5),
                border: `0.75px solid ${hexAlpha(accent, 0.45)}`,
              }}
            />

            {/* Content strictly inside inner frame */}
            <div
              className="relative z-10 w-full h-full flex flex-col justify-between overflow-hidden"
              style={{
                padding: `${inset + innerPadY}px ${inset + innerPadX}px`,
              }}
            >
              <div className="shrink-0 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 max-w-[74%]">
                  {renderBrandLockup(false)}
                  {renderSenderMeta(false)}
                </div>
                <div className="shrink-0">{renderDeliveryStamp(false)}</div>
              </div>

              <div
                className="flex-1 min-h-0 flex flex-col justify-center"
                style={{ paddingLeft: `${Math.round(size.widthPx * 0.24)}px` }}
              >
                {renderRecipientBlock()}
              </div>

              {renderFooterBar()}
            </div>
          </div>
        );
      }

      case 'executive-diagonal': {
        return (
          <div className="relative w-full h-full bg-white overflow-hidden">
            {/* Purely decorative corner wedges behind text */}
            <div
              className="absolute top-0 left-0 pointer-events-none"
              style={{
                width: px(210),
                height: px(78),
                background: `linear-gradient(135deg, ${hexAlpha(accent, 0.14)} 0%, ${hexAlpha(accent, 0.02)} 75%, transparent 100%)`,
                clipPath: 'polygon(0 0, 100% 0, 72% 100%, 0 100%)',
              }}
            />
            <div
              className="absolute bottom-0 right-0 pointer-events-none"
              style={{
                width: px(220),
                height: px(38),
                background: `linear-gradient(135deg, transparent 22%, ${accent} 100%)`,
                clipPath: 'polygon(30% 0, 100% 0, 100% 100%, 0 100%)',
                opacity: 0.9,
              }}
            />
            <div
              className="absolute top-0 left-0 right-0"
              style={{ height: px(4), backgroundColor: accent }}
            />

            <div
              className="relative z-10 w-full h-full flex flex-col justify-between overflow-hidden"
              style={{ padding: `${padY}px ${padX}px ${px(16)}px` }}
            >
              <div className="shrink-0 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1 max-w-[74%]">
                  {renderBrandLockup(false)}
                  {renderSenderMeta(false)}
                </div>
                <div className="shrink-0">{renderDeliveryStamp(false)}</div>
              </div>

              <div
                className="flex-1 min-h-0 flex flex-col justify-center"
                style={{ paddingLeft: `${Math.round(size.widthPx * 0.27)}px` }}
              >
                {renderRecipientBlock({ framed: true })}
              </div>

              <div style={{ paddingRight: px(90) }}>{renderFooterBar()}</div>
            </div>
          </div>
        );
      }

      case 'minimal-crisp': {
        return (
          <div className="relative w-full h-full bg-white overflow-hidden">
            <div
              className="relative z-10 w-full h-full flex flex-col justify-between overflow-hidden"
              style={{ padding: `${padY}px ${padX}px ${px(16)}px` }}
            >
              {/* Left Accent Rule beside Sender */}
              <div className="shrink-0 flex items-start justify-between gap-4">
                <div
                  className="min-w-0 flex-1 max-w-[74%]"
                  style={{
                    borderLeft: `${px(3)}px solid ${accent}`,
                    paddingLeft: px(12),
                  }}
                >
                  {renderBrandLockup(false)}
                  {renderSenderMeta(false)}
                </div>
                <div className="shrink-0">{renderDeliveryStamp(false)}</div>
              </div>

              {/* Clean centered-right recipient zone */}
              <div
                className="flex-1 min-h-0 flex flex-col justify-center"
                style={{ paddingLeft: `${Math.round(size.widthPx * 0.29)}px` }}
              >
                {renderRecipientBlock()}
              </div>

              {renderFooterBar()}
            </div>
          </div>
        );
      }

      case 'corporate-band':
      default: {
        return (
          <div className="relative w-full h-full bg-white flex flex-col overflow-hidden">
            {/* Top Brand Accent Bar */}
            <div
              className="shrink-0"
              style={{
                height: px(7),
                background: `linear-gradient(90deg, ${accentDark} 0%, ${accent} 70%, ${hexAlpha(accent, 0.72)} 100%)`,
              }}
            />

            <div
              className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden"
              style={{ padding: `${px(16)}px ${padX}px ${px(12)}px` }}
            >
              <div
                className="shrink-0 flex items-start justify-between gap-4"
                style={{
                  paddingBottom: px(10),
                  borderBottom: `1px solid ${hexAlpha(accent, 0.16)}`,
                }}
              >
                <div className="min-w-0 flex-1 max-w-[74%]">
                  {renderBrandLockup(false)}
                  {renderSenderMeta(false)}
                </div>
                <div className="shrink-0">{renderDeliveryStamp(false)}</div>
              </div>

              <div
                className="flex-1 min-h-0 flex flex-col justify-center"
                style={{ paddingLeft: `${Math.round(size.widthPx * 0.27)}px` }}
              >
                {renderRecipientBlock({ framed: true })}
              </div>

              {renderFooterBar()}
            </div>

            {/* Bottom Accent Trim */}
            <div
              className="shrink-0"
              style={{
                height: px(5),
                backgroundColor: accent,
              }}
            />
          </div>
        );
      }
    }
  };

  return (
    <div
      ref={innerRef}
      data-envelope-size={size.id}
      data-envelope-template={draft.templateId}
      data-envelope-width={size.widthPx}
      data-envelope-height={size.heightPx}
      className={`relative select-none overflow-hidden bg-white ${className}`}
      style={{
        width: `${size.widthPx}px`,
        height: `${size.heightPx}px`,
        boxSizing: 'border-box',
        fontFamily,
      }}
    >
      {renderTemplateContent()}
      {renderGuidesOverlay()}
    </div>
  );
};

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Globe, Mail, MapPin, Phone } from 'lucide-react';
import { BusinessCardDraft, CardStyleConfig } from '../types/billing';
import { FirmConfig } from '../lib/firms';
import {
  buildVCardString,
  getCardFontCss,
  normalizeCardStyleConfig,
} from '../lib/businessCardDefaults';
import { getFilledAddressLines } from '../lib/addressLines';
import { CARD_RENDER_HEIGHT, CARD_RENDER_WIDTH } from '../lib/cardExport';
import { getServiceIcon } from '../lib/serviceIcons';
import { DcgWordmark, isDefaultDcgName } from './BrandWordmark';

function measureElementOverflowRatio(el: HTMLElement): number {
  const ch = el.clientHeight;
  const cw = el.clientWidth;
  if (ch <= 4 || cw <= 4) return 1;
  let maxRatio = 1;
  if (el.scrollHeight > ch + 1.5) {
    maxRatio = Math.max(maxRatio, el.scrollHeight / ch);
  }
  if (el.scrollWidth > cw + 1.5) {
    maxRatio = Math.max(maxRatio, el.scrollWidth / cw);
  }
  const parentRect = el.getBoundingClientRect();
  const children = Array.from(el.children) as HTMLElement[];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const cr = child.getBoundingClientRect();
    if (child.scrollHeight > ch + 1.5) {
      maxRatio = Math.max(maxRatio, child.scrollHeight / ch);
    }
    if (cr.top < parentRect.top - 1.5 || cr.bottom > parentRect.bottom + 1.5) {
      maxRatio = Math.max(maxRatio, 1.08);
    }
  }
  if (
    el.dataset.cardZone === 'services-grid' ||
    el.dataset.cardZone === 'services-inline' ||
    el.dataset.cardZone === 'contacts'
  ) {
    for (let i = 0; i < children.length; i++) {
      const rA = children[i].getBoundingClientRect();
      if (rA.width < 1 || rA.height < 1) continue;
      for (let j = i + 1; j < children.length; j++) {
        const rB = children[j].getBoundingClientRect();
        if (rB.width < 1 || rB.height < 1) continue;
        const overlapX = Math.min(rA.right, rB.right) - Math.max(rA.left, rB.left);
        const overlapY = Math.min(rA.bottom, rB.bottom) - Math.max(rA.top, rB.top);
        if (overlapX > 1.2 && overlapY > 1.2) {
          maxRatio = Math.max(maxRatio, 1.12);
        }
      }
    }
  }
  return maxRatio;
}

interface BusinessCardFaceProps {
  card: BusinessCardDraft;
  firm: FirmConfig;
  side: 'front' | 'back';
  widthPx?: number;
  heightPx?: number;
  className?: string;
  innerRef?: React.Ref<HTMLDivElement>;
  interactiveDrag?: boolean;
  dragScale?: number;
  onStyleDrag?: (patch: Partial<CardStyleConfig>) => void;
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

function getBrandMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'BC';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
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
  interactiveDrag = false,
  dragScale = 1,
  onStyleDrag,
}) => {
  const accent = safeHex(card.accentColor, firm.accentHex);
  const accentDark = darkenHex(accent, 0.6);
  const accentDeep = darkenHex(accent, 0.34);
  const accentSoft = hexAlpha(accent, 0.085);
  const accentBorder = hexAlpha(accent, 0.26);
  const accentLight = lightenHex(accent, 0.34);

  const styleCfg = useMemo(
    () => normalizeCardStyleConfig(card.styleConfig),
    [card.styleConfig]
  );
  const activeFontCss = getCardFontCss(styleCfg.fontFamily);
  const lineSizes = styleCfg.lineSizesPx || {};
  const cScales = styleCfg.containerScales || {};
  const logoScale = cScales.logoScale ?? 1;
  const photosScale = cScales.photosScale ?? 1;
  const headerScale = cScales.headerScale ?? 1;
  const servicesBoxScale = cScales.servicesBoxScale ?? 1;
  const contactsBoxScale = cScales.contactsBoxScale ?? 1;
  const spCfg = styleCfg.spacing || {};
  const customPadPx = spCfg.cardPaddingPx;
  const customSectionGapPx = spCfg.sectionGapPx;
  const customServiceGapPx = spCfg.serviceGapPx;

  const cardRootRef = useRef<HTMLDivElement | null>(null);
  const setComposedRef = useCallback(
    (el: HTMLDivElement | null) => {
      cardRootRef.current = el;
      if (typeof innerRef === 'function') {
        innerRef(el);
      } else if (innerRef && typeof innerRef === 'object') {
        (innerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      }
    },
    [innerRef]
  );

  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    let alive = true;
    const families = activeFontCss
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);
    const primeLoads = families[0]
      ? ['400', '500', '600', '700'].map((w) =>
          document.fonts.load(`${w} 14px "${families[0]}"`).catch(() => [])
        )
      : [];
    void Promise.allSettled([document.fonts.ready, ...primeLoads]).then(() => {
      if (alive) setFontTick((t) => t + 1);
    });
    const onDone = () => {
      if (alive) setFontTick((t) => t + 1);
    };
    document.fonts.addEventListener?.('loadingdone', onDone);
    return () => {
      alive = false;
      document.fonts.removeEventListener?.('loadingdone', onDone);
    };
  }, [styleCfg.fontFamily, activeFontCss]);

  const layoutKey = useMemo(
    () =>
      JSON.stringify([
        card.templateId,
        side,
        widthPx,
        heightPx,
        card.cardSideMode,
        card.businessName,
        card.tagline,
        card.proprietorName,
        card.roleTitle,
        card.phone,
        card.altPhone,
        card.email,
        card.website,
        card.address,
        card.gstin,
        card.backHeading,
        card.services,
        card.showLogo,
        card.showQr,
        card.showPhotos,
        card.useCustomPhoto,
        styleCfg,
        fontTick,
      ]),
    [card, side, widthPx, heightPx, styleCfg, fontTick]
  );

  const [fitState, setFitState] = useState<{
    key: string;
    tight: boolean;
    scale: number;
    passes: number;
  }>({ key: '', tight: false, scale: 1, passes: 0 });

  const fitTight = fitState.key === layoutKey ? fitState.tight : false;
  const fitScale = fitState.key === layoutKey ? fitState.scale : 1;

  useLayoutEffect(() => {
    const root = cardRootRef.current;
    if (!root) return;

    const zones = root.querySelectorAll<HTMLElement>(
      '[data-card-zone="middle"], [data-card-zone="services-grid"], [data-card-zone="services-inline"], [data-card-zone="contacts"], [data-card-fit-root]'
    );
    let maxRatio = measureElementOverflowRatio(root);
    for (let i = 0; i < zones.length; i++) {
      maxRatio = Math.max(maxRatio, measureElementOverflowRatio(zones[i]));
    }

    if (maxRatio <= 1.015) return;

    const cur =
      fitState.key === layoutKey
        ? fitState
        : { key: layoutKey, tight: false, scale: 1, passes: 0 };

    if (!cur.tight) {
      setFitState({ key: layoutKey, tight: true, scale: 1, passes: 1 });
      return;
    }

    if (cur.passes >= 4 || cur.scale <= 0.62) return;

    const dampenedFactor = Math.min(0.94, Math.max(0.68, 1 / Math.pow(maxRatio, 0.72)));
    const nextScale = Math.max(0.62, Math.round(cur.scale * dampenedFactor * 100) / 100);
    if (nextScale < cur.scale - 0.01) {
      setFitState({
        key: layoutKey,
        tight: true,
        scale: nextScale,
        passes: cur.passes + 1,
      });
    }
  }, [layoutKey, fitState]);

  const scalePx = (val: number) =>
    `${fitScale < 1 ? Math.max(5, Math.round(val * fitScale * 10) / 10) : val}px`;

  const pxTagline = (base: number) =>
    scalePx(
      lineSizes.taglinePx ??
        Math.round(base * styleCfg.titleScale * headerScale * 10) / 10
    );
  const pxProprietor = (base: number) =>
    scalePx(
      lineSizes.proprietorPx ??
        Math.round(base * styleCfg.nameScale * contactsBoxScale * 10) / 10
    );
  const pxRole = (base: number) =>
    scalePx(
      lineSizes.rolePx ??
        Math.round(base * styleCfg.nameScale * contactsBoxScale * 10) / 10
    );
  const pxPhone = (base: number) =>
    scalePx(
      lineSizes.phonePx ??
        Math.round(base * styleCfg.contactScale * contactsBoxScale * 10) / 10
    );
  const pxEmail = (base: number) =>
    scalePx(
      lineSizes.emailPx ??
        Math.round(base * styleCfg.contactScale * contactsBoxScale * 10) / 10
    );
  const pxWebsite = (base: number) =>
    scalePx(
      lineSizes.websitePx ??
        Math.round(base * styleCfg.contactScale * contactsBoxScale * 10) / 10
    );
  const pxAddress = (base: number) =>
    scalePx(
      lineSizes.addressPx ??
        Math.round(base * styleCfg.contactScale * contactsBoxScale * 10) / 10
    );
  const pxGstin = (base: number) =>
    scalePx(
      lineSizes.gstinPx ??
        Math.round(base * styleCfg.contactScale * contactsBoxScale * 10) / 10
    );
  const pxBackHeading = (base: number) =>
    scalePx(
      lineSizes.backHeadingPx ?? Math.round(base * headerScale * 10) / 10
    );
  const pxServices = (base: number) =>
    scalePx(
      lineSizes.servicesPx ??
        Math.round(base * styleCfg.servicesScale * servicesBoxScale * 10) / 10
    );

  // Spacing & Container style builders
  const shellPadStyle = (baseX: number, baseY: number): React.CSSProperties => {
    if (customPadPx === undefined) return {};
    const ratio = baseX > 0 ? baseY / baseX : 1;
    const py = Math.max(4, Math.round(customPadPx * ratio * 10) / 10);
    return {
      paddingLeft: `${customPadPx}px`,
      paddingRight: `${customPadPx}px`,
      paddingTop: `${py}px`,
      paddingBottom: `${py}px`,
    };
  };

  const dividerGapStyle = (): React.CSSProperties | undefined =>
    customSectionGapPx !== undefined
      ? { marginTop: `${customSectionGapPx}px`, marginBottom: `${customSectionGapPx}px` }
      : undefined;

  const middleGapStyle = (): React.CSSProperties | undefined =>
    customSectionGapPx !== undefined
      ? {
          marginTop: `${Math.max(1, Math.round(customSectionGapPx * 0.5 * 10) / 10)}px`,
          marginBottom: `${Math.max(1, Math.round(customSectionGapPx * 0.5 * 10) / 10)}px`,
        }
      : undefined;

  const footerGapStyle = (): React.CSSProperties | undefined =>
    customSectionGapPx !== undefined
      ? { paddingTop: `${Math.max(2, customSectionGapPx)}px` }
      : undefined;

  const frontInlineServicesGapStyle = (): React.CSSProperties | undefined =>
    customSectionGapPx !== undefined
      ? {
          marginTop: `${Math.max(2, Math.round(customSectionGapPx * 0.8 * 10) / 10)}px`,
          paddingTop: `${Math.max(2, Math.round(customSectionGapPx * 0.8 * 10) / 10)}px`,
        }
      : undefined;

  const headerContainerBoxStyle = (base?: React.CSSProperties): React.CSSProperties | undefined => {
    if (headerScale === 1) return base;
    return {
      ...(base || {}),
      gap: `${Math.round(9 * headerScale * 10) / 10}px`,
      paddingTop: headerScale > 1 ? `${Math.round((headerScale - 1) * 8 * 10) / 10}px` : undefined,
      paddingBottom: headerScale > 1 ? `${Math.round((headerScale - 1) * 8 * 10) / 10}px` : undefined,
    };
  };

  const servicesGridStyle = (
    defaultColGap: number,
    defaultRowGap: number,
    extra?: React.CSSProperties
  ): React.CSSProperties => {
    const rowGap = fitTight
      ? Math.min(3, customServiceGapPx ?? defaultRowGap)
      : (customServiceGapPx ?? defaultRowGap);
    const colGap = fitTight
      ? Math.min(
          6.5,
          customServiceGapPx !== undefined
            ? Math.round(customServiceGapPx * 1.2 * 10) / 10
            : defaultColGap
        )
      : customServiceGapPx !== undefined
      ? Math.round(customServiceGapPx * 1.2 * 10) / 10
      : defaultColGap;
    return {
      ...(extra || {}),
      rowGap: `${rowGap}px`,
      columnGap: `${colGap}px`,
      gridAutoRows: 'max-content',
      ...(servicesBoxScale < 0.99
        ? {
            maxWidth: `${Math.round(servicesBoxScale * 100)}%`,
            marginLeft: 'auto',
            marginRight: 'auto',
          }
        : {}),
    };
  };

  const servicesTileStyle = (base?: React.CSSProperties): React.CSSProperties | undefined => {
    if (servicesBoxScale === 1 && !base) return undefined;
    if (servicesBoxScale === 1) return base;
    const px = Math.max(4, Math.round(8 * servicesBoxScale * 10) / 10);
    const py = fitTight ? 3 : Math.max(3, Math.round(6 * servicesBoxScale * 10) / 10);
    return {
      ...(base || {}),
      paddingLeft: `${px}px`,
      paddingRight: `${px}px`,
      paddingTop: `${py}px`,
      paddingBottom: `${py}px`,
      gap: `${Math.max(4, Math.round(6.5 * servicesBoxScale * 10) / 10)}px`,
    };
  };

  const svcIconPx = (basePx: number) =>
    `${Math.max(8, Math.round(basePx * servicesBoxScale * (fitScale < 1 ? fitScale : 1) * 10) / 10)}px`;

  const photoBoxFlexStyle = (baseBorder?: React.CSSProperties): React.CSSProperties => ({
    ...(baseBorder || {}),
    ...(photosScale !== 1
      ? {
          minHeight: `${Math.max(18, Math.round(34 * photosScale))}px`,
          maxHeight: photosScale < 1 ? `${Math.round(110 * photosScale)}px` : undefined,
        }
      : {}),
  });
  const textColors = styleCfg.textColors || {};
  const matchIcons = styleCfg.matchIconsToText === true;
  const brandHex = textColors.brandColor;
  const peopleHex = textColors.peopleColor;
  const contactHex = textColors.contactColor;
  const backHex = textColors.backColor;
  const svcIconColor = (fallback?: string) => (matchIcons && backHex ? backHex : fallback);

  const dragStateRef = useRef<{
    target: 'header' | 'body' | 'qr';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const makeDragHandlers = (target: 'header' | 'body' | 'qr') => {
    if (!interactiveDrag || !onStyleDrag) return {};
    const origX = target === 'header' ? styleCfg.headerX : target === 'body' ? styleCfg.bodyX : styleCfg.qrX;
    const origY = target === 'header' ? styleCfg.headerY : target === 'body' ? styleCfg.bodyY : styleCfg.qrY;
    const minX = target === 'qr' ? -140 : -120;
    const maxX = target === 'qr' ? 140 : 120;
    const minY = target === 'qr' ? -100 : -80;
    const maxY = target === 'qr' ? 100 : 80;
    return {
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        e.stopPropagation();
        try {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        } catch {
          // ignore unsupported synthetic pointer capture
        }
        dragStateRef.current = {
          target,
          startX: e.clientX,
          startY: e.clientY,
          origX,
          origY,
        };
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
        const st = dragStateRef.current;
        if (!st || st.target !== target) return;
        e.stopPropagation();
        const scale = Math.max(0.25, dragScale || 1);
        const dx = Math.round((e.clientX - st.startX) / scale);
        const dy = Math.round((e.clientY - st.startY) / scale);
        const nx = Math.min(maxX, Math.max(minX, st.origX + dx));
        const ny = Math.min(maxY, Math.max(minY, st.origY + dy));
        if (target === 'header') {
          onStyleDrag({ headerX: nx, headerY: ny });
        } else if (target === 'body') {
          onStyleDrag({ bodyX: nx, bodyY: ny });
        } else {
          onStyleDrag({ qrX: nx, qrY: ny });
        }
      },
      onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
        if (dragStateRef.current?.target === target) {
          dragStateRef.current = null;
          try {
            (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }
      },
      onPointerCancel: () => {
        dragStateRef.current = null;
      },
    };
  };

  const getOffsetStyle = (
    target: 'header' | 'body' | 'qr',
    base?: React.CSSProperties
  ): React.CSSProperties | undefined => {
    const x = target === 'header' ? styleCfg.headerX : target === 'body' ? styleCfg.bodyX : styleCfg.qrX;
    const y = target === 'header' ? styleCfg.headerY : target === 'body' ? styleCfg.bodyY : styleCfg.qrY;
    const hasOffset = x !== 0 || y !== 0;
    const next: React.CSSProperties = { ...(base || {}) };
    if (hasOffset) {
      next.transform = `translate(${x}px, ${y}px)`;
      next.position = next.position || 'relative';
      next.zIndex = next.zIndex ?? (target === 'qr' ? 25 : 20);
    }
    if (interactiveDrag) {
      next.cursor = 'grab';
      next.touchAction = 'none';
      next.outline = target === 'qr' ? '1.5px dashed rgba(14,165,233,0.85)' : '1px dashed rgba(14,165,233,0.6)';
      next.outlineOffset = '2px';
      next.borderRadius = next.borderRadius || '4px';
    }
    return Object.keys(next).length > 0 ? next : undefined;
  };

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
  const monogram = getBrandMonogram(displayName);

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
      width: 900,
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

  /**
   * Picks a balanced display title size that stays bold on short names while allowing long names
   * to wrap smoothly to 2+ lines instead of shrinking to tiny text or showing ellipsis.
   */
  const fittedTitlePx = (maxPx: number, availWidthPx: number, minBasePx = 13.5) => {
    if (lineSizes.businessNamePx !== undefined) {
      return scalePx(lineSizes.businessNamePx);
    }
    const len = Math.max(8, displayName.length);
    const widthFit = availWidthPx / (len * 0.56);
    const clamped = Math.max(minBasePx, Math.min(maxPx, widthFit));
    const scaled = Math.max(9.5, Math.min(44, clamped * styleCfg.titleScale * headerScale));
    return scalePx(Math.round(scaled * 2) / 2);
  };

  const renderLogo = (
    size: number,
    frame: 'white' | 'subtle' | 'bare' | 'gold' | 'platinum' = 'white',
    radius = 6
  ) => {
    if (!card.showLogo) return null;
    const scaledSz = Math.round(Math.max(18, Math.min(110, size * logoScale)));
    const isDcgDefault = firm.id === 'dcg' && !card.customLogoDataUrl;
    const isAquaDefault = firm.id === 'aqua-pets' && !card.customLogoDataUrl;
    const isProkritDefault = firm.id === 'prokrit' && !card.customLogoDataUrl;
    const boxWidth = isDcgDefault ? Math.round(scaledSz * 1.95) : scaledSz;

    if (frame === 'bare' || isProkritDefault) {
      return (
        <div
          className="shrink-0 overflow-hidden flex items-center justify-center"
          style={{ width: `${boxWidth}px`, height: `${scaledSz}px`, borderRadius: `${radius}px` }}
        >
          <CardImg src={logoSrc} alt={`${displayName} logo`} className="w-full h-full object-contain block" />
        </div>
      );
    }

    const borderStyle =
      frame === 'gold'
        ? '1px solid rgba(226,192,102,0.8)'
        : frame === 'platinum'
        ? '1px solid rgba(203,213,225,0.75)'
        : frame === 'subtle'
        ? `1px solid ${accentBorder}`
        : '1px solid rgba(255,255,255,0.55)';

    return (
      <div
        className="shrink-0 overflow-hidden flex items-center justify-center bg-white"
        style={{
          width: `${boxWidth}px`,
          height: `${scaledSz}px`,
          borderRadius: `${radius}px`,
          padding: isDcgDefault ? '2.5px 4px' : isAquaDefault ? '1.5px' : '3px',
          border: borderStyle,
          boxShadow: '0 3px 10px rgba(15,23,42,0.14)',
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
      const baseWordmarkPx =
        lineSizes.businessNamePx !== undefined
          ? lineSizes.businessNamePx
          : Math.round(opts.wordmarkHeightPx * styleCfg.titleScale * headerScale * 10) / 10;
      return (
        <DcgWordmark
          surface={opts.surface}
          heightPx={fitScale < 1 ? Math.max(8, Math.round(baseWordmarkPx * fitScale * 10) / 10) : baseWordmarkPx}
          maxWidth={opts.maxWidth || '100%'}
          align={opts.align || 'left'}
          className={opts.align === 'center' ? 'mx-auto' : opts.align === 'right' ? 'ml-auto' : ''}
        />
      );
    }
    const resolvedStyle: React.CSSProperties | undefined = brandHex
      ? { ...(opts.fallbackStyle || {}), color: brandHex }
      : opts.fallbackStyle;
    return (
      <div
        className={`${opts.fallbackClassName} whitespace-normal break-words`}
        style={resolvedStyle}
      >
        {displayName}
      </div>
    );
  };

  const renderQr = (
    size: number,
    border: 'light' | 'dark' | 'gold' | 'rose' | 'mint' | 'platinum' | 'bronze' = 'light',
    caption?: string,
    captionClassName?: string,
    captionStyle?: React.CSSProperties
  ) => {
    if (!qrUrl) return null;
    const scaledSize = Math.round(Math.max(38, Math.min(168, size * styleCfg.qrSizeScale)));
    const borderCss =
      border === 'gold'
        ? '1.5px solid rgba(212,175,55,0.88)'
        : border === 'dark'
        ? '1.5px solid rgba(255,255,255,0.52)'
        : border === 'rose'
        ? '1.5px solid rgba(244,182,168,0.88)'
        : border === 'mint'
        ? '1.5px solid rgba(52,211,153,0.78)'
        : border === 'platinum'
        ? '1.5px solid rgba(226,232,240,0.82)'
        : border === 'bronze'
        ? '1.5px solid rgba(180,126,86,0.7)'
        : `1.5px solid ${accentBorder}`;

    const box = (
      <div
        className="bg-white shrink-0 flex items-center justify-center"
        style={{
          width: `${scaledSize}px`,
          height: `${scaledSize}px`,
          borderRadius: '6px',
          padding: '4px',
          border: borderCss,
          boxShadow: '0 4px 12px rgba(15,23,42,0.16)',
        }}
      >
        <img
          src={qrUrl}
          alt="Save contact QR"
          className="w-full h-full object-contain block pointer-events-none"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
    );

    if (caption) {
      return (
        <div
          className="flex flex-col items-center shrink-0"
          style={getOffsetStyle('qr')}
          title={interactiveDrag ? 'Drag to reposition QR code' : undefined}
          {...makeDragHandlers('qr')}
        >
          {box}
          <span className={`${captionClassName || ''} text-center leading-tight`} style={captionStyle}>
            {caption}
          </span>
        </div>
      );
    }

    return (
      <div
        className="shrink-0"
        style={getOffsetStyle('qr')}
        title={interactiveDrag ? 'Drag to reposition QR code' : undefined}
        {...makeDragHandlers('qr')}
      >
        {box}
      </div>
    );
  };

  const renderContacts = (opts: {
    mode: 'light' | 'dark' | 'gold' | 'bronze' | 'platinum' | 'terracotta';
    compact?: boolean;
    iconBg?: boolean;
  }) => {
    const { mode, compact = false, iconBg = true } = opts;
    const isDark = mode === 'dark' || mode === 'gold' || mode === 'platinum';
    const textColor = isDark ? 'text-white' : mode === 'bronze' ? 'text-[#2b211a]' : 'text-slate-900';
    const subColor = isDark ? 'text-slate-200' : mode === 'bronze' ? 'text-[#4a3b31]' : 'text-slate-700';
    const icColor =
      mode === 'gold'
        ? '#e8c766'
        : mode === 'bronze'
        ? '#8c5a3c'
        : mode === 'terracotta'
        ? '#b54a2a'
        : mode === 'platinum'
        ? '#cbd5e1'
        : isDark
        ? '#ffffff'
        : accent;
    const icBgStyle: React.CSSProperties | undefined = iconBg
      ? {
          backgroundColor:
            mode === 'gold'
              ? 'rgba(212,175,55,0.18)'
              : mode === 'bronze'
              ? 'rgba(140,90,60,0.12)'
              : mode === 'terracotta'
              ? 'rgba(181,74,42,0.12)'
              : mode === 'platinum'
              ? 'rgba(226,232,240,0.16)'
              : isDark
              ? 'rgba(255,255,255,0.16)'
              : accentSoft,
          border:
            mode === 'gold'
              ? '1px solid rgba(212,175,55,0.28)'
              : isDark
              ? '1px solid rgba(255,255,255,0.18)'
              : `1px solid ${hexAlpha(accent, 0.14)}`,
        }
      : undefined;
    const baseRowGap = compact
      ? isSheetRatio
        ? 3.8
        : 2.5
      : isSheetRatio
      ? 6
      : 4.5;
    const effContactGap = fitTight
      ? 1.5
      : customSectionGapPx !== undefined
      ? Math.max(1.5, Math.round(customSectionGapPx * 0.6 * contactsBoxScale * 10) / 10)
      : Math.round(baseRowGap * contactsBoxScale * 10) / 10;
    const baseFontPx = compact ? (isSheetRatio ? 11.4 : 10.6) : isSheetRatio ? 12.6 : 11.6;
    const chipSizePx = Math.round((compact ? 16 : 18) * contactsBoxScale * 10) / 10;
    const chipCls = iconBg
      ? 'rounded-[4px] flex items-center justify-center shrink-0 mt-[0.5px]'
      : 'flex items-center justify-center shrink-0 mt-[1.5px]';
    const chipBoxStyle: React.CSSProperties | undefined = iconBg
      ? { ...icBgStyle, width: `${chipSizePx}px`, height: `${chipSizePx}px` }
      : undefined;
    const icDimPx = `${Math.round((compact ? 10.5 : 11.5) * contactsBoxScale * 10) / 10}px`;

    const resolvedIcColor = matchIcons && contactHex ? contactHex : icColor;
    const rowStyle = (sz: string): React.CSSProperties =>
      contactHex ? { fontSize: sz, color: contactHex } : { fontSize: sz };

    return (
      <div
        data-card-zone="contacts"
        className="flex flex-col"
        style={{
          rowGap: `${effContactGap}px`,
          lineHeight: fitTight ? '1.18' : '1.24',
          ...(contactsBoxScale < 0.99 ? { maxWidth: `${Math.round(contactsBoxScale * 100)}%` } : {}),
        }}
      >
        {(displayPhone || displayAltPhone) && (
          <div
            className={`flex items-start gap-[6px] font-semibold ${textColor} tabular-nums min-w-0`}
            style={rowStyle(pxPhone(baseFontPx))}
          >
            <span className={chipCls} style={chipBoxStyle}>
              <Phone style={{ width: icDimPx, height: icDimPx, color: resolvedIcColor }} />
            </span>
            <span className="block min-w-0 flex-1 whitespace-normal break-words">
              {displayPhone}
              {displayAltPhone ? ` / ${displayAltPhone}` : ''}
            </span>
          </div>
        )}
        {displayEmail && (
          <div
            className={`flex items-start gap-[6px] font-medium ${subColor} min-w-0`}
            style={rowStyle(pxEmail(baseFontPx))}
          >
            <span className={chipCls} style={chipBoxStyle}>
              <Mail style={{ width: icDimPx, height: icDimPx, color: resolvedIcColor }} />
            </span>
            <span className="block min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]">
              {displayEmail}
            </span>
          </div>
        )}
        {displayWebsite && (
          <div
            className={`flex items-start gap-[6px] font-medium ${subColor} min-w-0`}
            style={rowStyle(pxWebsite(baseFontPx))}
          >
            <span className={chipCls} style={chipBoxStyle}>
              <Globe style={{ width: icDimPx, height: icDimPx, color: resolvedIcColor }} />
            </span>
            <span className="block min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]">
              {displayWebsite}
            </span>
          </div>
        )}
        {addressLines.length > 0 && (
          <div
            className={`flex items-start gap-[6px] font-medium ${subColor} min-w-0`}
            style={rowStyle(pxAddress(baseFontPx))}
          >
            <span className={chipCls} style={chipBoxStyle}>
              <MapPin style={{ width: icDimPx, height: icDimPx, color: resolvedIcColor }} />
            </span>
            <div className="flex flex-col min-w-0 flex-1" style={{ lineHeight: '1.22' }}>
              {addressLines.map((line, i) => (
                <span key={i} className="block whitespace-normal break-words">
                  {line}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderServicesInline = (tone: 'light' | 'dark' | 'gold' | 'bronze' | 'terracotta') => {
    if (activeServices.length === 0) return null;
    const textCls =
      tone === 'gold'
        ? 'text-[#f6e5aa]'
        : tone === 'bronze'
        ? 'text-[#3b2c22]'
        : tone === 'terracotta'
        ? 'text-[#4a261b]'
        : tone === 'dark'
        ? 'text-white/95'
        : 'text-slate-800';
    const iconColor =
      tone === 'gold'
        ? '#e5c158'
        : tone === 'bronze'
        ? '#8c5a3c'
        : tone === 'terracotta'
        ? '#b54a2a'
        : tone === 'dark'
        ? '#ffffff'
        : accent;

    const resolvedSvcIc = svcIconColor(iconColor);
    const inlineRowGap = fitTight
      ? 2
      : Math.max(2, Math.round((customServiceGapPx ?? 5.5) * 0.65 * 10) / 10);
    const inlineColGap = fitTight
      ? 6.5
      : Math.max(5, Math.round((customServiceGapPx ?? 7.5) * 1.05 * 10) / 10);
    const inlineIcPx = svcIconPx(10.5);

    return (
      <div
        data-card-zone="services-inline"
        className={`flex flex-wrap items-start font-semibold ${textCls}`}
        style={{
          fontSize: pxServices(isSheetRatio ? 10.6 : 9.6),
          lineHeight: fitTight ? '1.18' : '1.24',
          rowGap: `${inlineRowGap}px`,
          columnGap: `${inlineColGap}px`,
          color: backHex || undefined,
          ...(servicesBoxScale < 0.99 ? { maxWidth: `${Math.round(servicesBoxScale * 100)}%` } : {}),
        }}
      >
        {activeServices.map((svc, idx) => {
          const Icon = getServiceIcon(svc);
          return (
            <div
              key={`${svc}-${idx}`}
              className="flex items-start gap-[3.5px] max-w-full min-w-0"
            >
              <Icon
                className="shrink-0 mt-[1.5px]"
                style={{ width: inlineIcPx, height: inlineIcPx, color: resolvedSvcIc }}
                strokeWidth={2.3}
              />
              <span className="block min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]">{svc}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const renderPhotoStrip = (heightVal: number, dividerColor = '#ffffff') => {
    if (!showPhotos) return null;
    const scaledH = Math.round(Math.max(22, Math.min(135, heightVal * photosScale)));
    if (galleryPhotos.length === 1) {
      return (
        <div className="w-full overflow-hidden shrink-0" style={{ height: `${scaledH}px` }}>
          <CardImg src={galleryPhotos[0]} alt={displayName} className="w-full h-full object-cover block" />
        </div>
      );
    }
    return (
      <div
        className="w-full grid shrink-0 overflow-hidden"
        style={{
          height: `${scaledH}px`,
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
    fontFamily: activeFontCss,
    fontKerning: 'none',
    textRendering: 'geometricPrecision',
    WebkitFontSmoothing: 'antialiased',
    WebkitPrintColorAdjust: 'exact',
    printColorAdjust: 'exact',
  };

  const dragPropsHeader = {
    style: headerContainerBoxStyle(getOffsetStyle('header')),
    title: interactiveDrag ? 'Drag to reposition header' : undefined,
    ...makeDragHandlers('header'),
  };
  const dragPropsBody = {
    style: getOffsetStyle(
      'body',
      contactsBoxScale !== 1
        ? {
            gap: `${Math.round(3.5 * contactsBoxScale * 10) / 10}px`,
            ...(contactsBoxScale < 0.99 ? { maxWidth: `${Math.round(contactsBoxScale * 100)}%` } : {}),
          }
        : undefined
    ),
    title: interactiveDrag ? 'Drag to reposition details' : undefined,
    ...makeDragHandlers('body'),
  };

  const renderProprietorHeader = (opts: {
    nameColor: string;
    roleColor: string;
    baseNamePx?: number;
    baseRolePx?: number;
    stacked?: boolean;
  }) => {
    if (!displayProprietor) return null;
    const baseName = opts.baseNamePx ?? 14.8;
    const baseRole = opts.baseRolePx ?? 9.4;
    const pNameColor = peopleHex || opts.nameColor;
    const pRoleColor = peopleHex || opts.roleColor;
    if (opts.stacked) {
      return (
        <div className="min-w-0">
          <div
            className="font-bold leading-[1.16] whitespace-normal break-words"
            style={{ color: pNameColor, fontSize: pxProprietor(baseName) }}
          >
            {displayProprietor}
          </div>
          <div
            className="font-bold uppercase tracking-[0.09em] mt-[1.5px] leading-[1.18] whitespace-normal break-words"
            style={{ color: pRoleColor, fontSize: pxRole(baseRole) }}
          >
            <span>{displayRole}</span>
            {displayGstin ? (
              <span
                style={{
                  fontSize: pxGstin(Math.max(7.5, baseRole - 0.4)),
                  color: contactHex || undefined,
                }}
              >
                {` · GSTIN ${displayGstin}`}
              </span>
            ) : null}
          </div>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
        <span
          className="font-bold leading-[1.15] whitespace-normal break-words"
          style={{ color: pNameColor, fontSize: pxProprietor(baseName) }}
        >
          {displayProprietor}
        </span>
        <span
          className="font-bold uppercase tracking-[0.1em] leading-[1.15] whitespace-normal break-words"
          style={{ color: pRoleColor, fontSize: pxRole(baseRole) }}
        >
          {displayRole}
        </span>
      </div>
    );
  };

  const renderContent = () => {
    // =========================================================================
    // 1. CLASSIC CORPORATE (Refreshed: Layered Edge + Specular Frame + Gallery Deck)
    // =========================================================================
    if (card.templateId === 'executive-split') {
      if (side === 'front') {
        const logoSz = isSheetRatio ? 50 : 45;
        const rightColW = Math.round((isSheetRatio ? 142 : 132) * photosScale);
        const headerAvailW = showPhotos
          ? widthPx - (rightColW + Math.round(logoSz * logoScale) + 46)
          : widthPx - (Math.round(logoSz * logoScale) + 64);
        const qrSize = showPhotos ? (isSheetRatio ? 82 : 74) : isSheetRatio ? 86 : 78;
        return (
          <div
            className="relative w-full h-full overflow-hidden flex"
            style={{
              background: `linear-gradient(155deg, #ffffff 0%, #f8fafc 68%, ${hexAlpha(accent, 0.06)} 100%)`,
            }}
          >
            <div
              className="w-[10px] h-full shrink-0 relative"
              style={{ background: `linear-gradient(180deg, ${accentLight} 0%, ${accent} 32%, ${accentDeep} 100%)` }}
            >
              <div className="absolute inset-y-0 right-0 w-[1.5px] bg-white/35" />
            </div>

            <div className="flex-1 min-w-0 flex flex-col px-[15px] py-[10px] relative" style={shellPadStyle(15, 10)}>
              <div
                className="absolute top-0 left-0 right-0 h-[2px]"
                style={{ background: `linear-gradient(90deg, ${accent} 0%, transparent 80%)` }}
              />
              {/* Header */}
              <div className="flex items-center gap-[9px] shrink-0" {...dragPropsHeader}>
                {renderLogo(logoSz, 'subtle', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'light-surface',
                    wordmarkHeightPx: isSheetRatio ? 16.5 : 14.5,
                    align: 'left',
                    fallbackClassName: 'font-bold uppercase tracking-tight leading-[1.06]',
                    fallbackStyle: { color: accentDeep, fontSize: fittedTitlePx(21, headerAvailW, 13.5) },
                  })}
                  {displayTagline && (
                    <div
                      className="text-slate-600 font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                      style={{ fontSize: pxTagline(10.2), color: brandHex || undefined }}
                    >
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div
                data-card-zone="divider"
                className="h-[1px] w-full my-[5px] shrink-0"
                style={{
                  background: `linear-gradient(90deg, ${accent} 0%, ${hexAlpha(accent, 0.25)} 50%, #e2e8f0 100%)`,
                  ...dividerGapStyle(),
                }}
              />

              {/* Proprietor + Contacts */}
              <div data-card-zone="middle" className="flex items-center justify-between gap-2.5 flex-1 min-h-0 overflow-hidden">
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[4px]" {...dragPropsBody}>
                  {renderProprietorHeader({
                    nameColor: '#0f172a',
                    roleColor: accent,
                    baseNamePx: 14.6,
                    baseRolePx: 9.2,
                    stacked: true,
                  })}
                  {renderContacts({ mode: 'light', compact: true })}
                  {!displayProprietor && displayGstin && (
                    <div className="font-mono text-slate-600 break-words" style={{ fontSize: pxGstin(8.8), color: contactHex || undefined }}>
                      GSTIN: {displayGstin}
                    </div>
                  )}
                </div>
                {!showPhotos &&
                  renderQr(
                    qrSize,
                    'light',
                    'Scan Contact',
                    'text-[8.4px] font-semibold uppercase tracking-wide text-slate-600 mt-[3px]'
                  )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[4px] pt-[4px] border-t shrink-0"
                  style={{ borderColor: accentBorder, ...frontInlineServicesGapStyle() }}
                >
                  {renderServicesInline('light')}
                </div>
              )}
            </div>

            {showPhotos && (
              <div
                data-card-photo-box=""
                className="h-full shrink-0 flex flex-col justify-between p-[9px] relative"
                style={{
                  width: `${rightColW}px`,
                  background: `linear-gradient(170deg, ${accentDeep} 0%, ${accentDark} 55%, ${accent} 100%)`,
                }}
              >
                <div className="absolute inset-y-0 left-0 w-[1px] bg-white/25" />
                <div
                  className="flex-1 rounded-[6px] overflow-hidden grid gap-[2px] min-h-0"
                  style={{
                    gridTemplateColumns: hasCustomPhoto ? '1fr' : '1fr 1fr',
                    backgroundColor: 'rgba(255,255,255,0.22)',
                    border: '1px solid rgba(255,255,255,0.25)',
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
                  <div className="mt-[7px] flex flex-col items-center shrink-0">
                    {renderQr(
                      qrSize,
                      'dark',
                      'Scan Contact',
                      'text-[8.2px] font-semibold uppercase tracking-[0.09em] text-white/95 mt-[3px]'
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }

      // Back: Layered corporate canvas with subtle radial depth + framed service tiles
      return (
        <div
          className="relative w-full h-full overflow-hidden flex flex-col justify-between p-[15px] text-white"
          style={{
            background: `linear-gradient(135deg, ${accentDeep} 0%, ${accentDark} 50%, ${accent} 100%)`,
            ...shellPadStyle(15, 15),
          }}
        >
          <svg className="absolute -right-[40px] -top-[40px] w-[190px] h-[190px] pointer-events-none" viewBox="0 0 190 190" aria-hidden="true">
            <circle cx="95" cy="95" r="88" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <circle cx="95" cy="95" r="62" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          </svg>
          <div
            className="relative z-10 flex items-center justify-between gap-3 pb-[8px] border-b border-white/25 shrink-0"
            style={headerContainerBoxStyle()}
          >
            <div className="flex items-center gap-[9px] min-w-0 flex-1">
              {renderLogo(40, 'white', 7)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 14,
                  align: 'left',
                  fallbackClassName: 'font-bold uppercase tracking-wide leading-[1.08]',
                  fallbackStyle: { fontSize: fittedTitlePx(16.5, widthPx - (Math.round(40 * logoScale) + 120), 12.5) },
                })}
                <div
                  className="uppercase tracking-[0.14em] text-white/85 font-semibold mt-[2.5px] whitespace-normal break-words"
                  style={{ fontSize: pxBackHeading(10), color: backHex || undefined }}
                >
                  {displayBackHeading}
                </div>
              </div>
            </div>
            {renderQr(isSheetRatio ? 72 : 66, 'dark')}
          </div>

          <div
            data-card-zone="middle"
            className="relative z-10 flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]"
            style={middleGapStyle()}
          >
            <div data-card-zone="services-grid" className="grid grid-cols-2 py-[4px]" style={servicesGridStyle(10, 7)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[7px] px-[8px] py-[6px] rounded-[5px] min-w-0"
                    style={servicesTileStyle({
                      backgroundColor: 'rgba(255,255,255,0.11)',
                      border: '1px solid rgba(255,255,255,0.18)',
                    })}
                  >
                    <span
                      className="rounded-[4px] bg-white/18 flex items-center justify-center shrink-0 mt-[0.5px]"
                      style={{ width: svcIconPx(20), height: svcIconPx(20) }}
                    >
                      <Icon
                        className="text-white"
                        style={{
                          width: svcIconPx(11.5),
                          height: svcIconPx(11.5),
                          ...(svcIconColor() ? { color: svcIconColor() } : {}),
                        }}
                        strokeWidth={2.3}
                      />
                    </span>
                    <span
                      className="font-semibold text-white leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]"
                      style={{ fontSize: pxServices(11.4), color: backHex || undefined }}
                    >
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            data-card-zone="footer"
            className="relative z-10 flex items-start justify-between gap-3 pt-[7px] border-t border-white/25 text-[10.8px] text-white/95 shrink-0"
            style={footerGapStyle()}
          >
            <span
              className="font-semibold tabular-nums whitespace-normal break-words shrink-0 max-w-[42%]"
              style={{ fontSize: displayPhone ? pxPhone(10.6) : pxEmail(10.6), color: contactHex || undefined }}
            >
              {displayPhone || displayEmail}
            </span>
            {displayAddress && (
              <span
                className="text-right text-white/90 min-w-0 flex-1 whitespace-normal break-words leading-[1.2]"
                style={{ fontSize: pxAddress(10.4), color: contactHex || undefined }}
              >
                {displayAddress}
              </span>
            )}
          </div>
        </div>
      );
    }

    // =========================================================================
    // 2. OBSIDIAN PRESTIGE (Refreshed: Matte Slate Glow + Double Gold Frame + Ornaments)
    // =========================================================================
    if (card.templateId === 'midnight-corporate') {
      const gold = '#DFBA4E';
      const goldSoft = '#f5e19e';
      if (side === 'front') {
        const logoSz = isSheetRatio ? 52 : 46;
        const headerAvailW = widthPx - (Math.round(logoSz * logoScale) + 76);
        const qrSize = isSheetRatio ? 78 : 70;
        return (
          <div
            className="relative w-full h-full overflow-hidden text-white p-[8px]"
            style={{ background: 'radial-gradient(circle at 82% 18%, #1e2430 0%, #0d1118 56%, #07090d 100%)' }}
          >
            <div
              className="relative w-full h-full flex flex-col px-[14px] py-[9px]"
              style={{
                border: `1px solid ${gold}`,
                borderRadius: '4px',
                boxShadow: 'inset 0 0 0 2px #0d1118, inset 0 0 0 2.6px rgba(223,186,78,0.38)',
                ...shellPadStyle(14, 9),
              }}
            >
              {/* Gold Corner Diamonds */}
              <span className="w-[5px] h-[5px] rotate-45 absolute -top-[3px] -left-[3px]" style={{ backgroundColor: gold }} />
              <span className="w-[5px] h-[5px] rotate-45 absolute -top-[3px] -right-[3px]" style={{ backgroundColor: gold }} />
              <span className="w-[5px] h-[5px] rotate-45 absolute -bottom-[3px] -left-[3px]" style={{ backgroundColor: gold }} />
              <span className="w-[5px] h-[5px] rotate-45 absolute -bottom-[3px] -right-[3px]" style={{ backgroundColor: gold }} />

              <div className="flex items-center gap-[10px] shrink-0" {...dragPropsHeader}>
                {renderLogo(logoSz, 'gold', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'dark-surface',
                    wordmarkHeightPx: isSheetRatio ? 16.5 : 14.5,
                    align: 'left',
                    fallbackClassName: 'font-bold uppercase tracking-[0.04em] leading-[1.06]',
                    fallbackStyle: { fontSize: fittedTitlePx(21, headerAvailW, 13.5), color: '#ffffff' },
                  })}
                  {displayTagline && (
                    <div
                      className="font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                      style={{ color: brandHex || goldSoft, fontSize: pxTagline(10.2) }}
                    >
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div data-card-zone="divider" className="flex items-center gap-2 my-[5px] shrink-0" style={dividerGapStyle()}>
                <div className="flex-1 h-[1px]" style={{ background: `linear-gradient(90deg, ${gold} 0%, rgba(223,186,78,0.2) 100%)` }} />
                <span className="w-[5px] h-[5px] rotate-45 shrink-0" style={{ backgroundColor: gold }} />
              </div>

              <div data-card-zone="middle" className="flex items-center justify-between gap-2.5 flex-1 min-h-0 overflow-hidden">
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]" {...dragPropsBody}>
                  {renderProprietorHeader({ nameColor: '#ffffff', roleColor: gold, baseNamePx: 14.5, baseRolePx: 9.2 })}
                  {renderContacts({ mode: 'gold', compact: true })}
                  {displayGstin && (
                    <div className="font-mono text-slate-300 break-words" style={{ fontSize: pxGstin(8.6), color: contactHex || undefined }}>
                      GSTIN: {displayGstin}
                    </div>
                  )}
                </div>

                {renderQr(
                  qrSize,
                  'gold',
                  'Scan Contact',
                  'text-[8.2px] font-semibold uppercase tracking-[0.08em] mt-[3px]',
                  { color: goldSoft }
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[4px] pt-[4px] border-t shrink-0"
                  style={{ borderColor: 'rgba(223,186,78,0.35)', ...frontInlineServicesGapStyle() }}
                >
                  {renderServicesInline('gold')}
                </div>
              )}
            </div>
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden text-white p-[8px]"
          style={{ background: 'radial-gradient(circle at 20% 80%, #1d222e 0%, #0b0e14 60%, #07090d 100%)' }}
        >
          <div
            className="w-full h-full flex flex-col justify-between px-[15px] py-[10px]"
            style={{
              border: `1px solid ${gold}`,
              borderRadius: '4px',
              boxShadow: 'inset 0 0 0 2px #0b0e14, inset 0 0 0 2.6px rgba(223,186,78,0.32)',
              ...shellPadStyle(15, 10),
            }}
          >
            <div
              className="flex items-start justify-between gap-3 border-b pb-[6px] shrink-0"
              style={{ borderColor: 'rgba(223,186,78,0.38)', ...headerContainerBoxStyle() }}
            >
              <div
                className="font-bold uppercase tracking-[0.15em] whitespace-normal break-words"
                style={{ color: backHex || gold, fontSize: pxBackHeading(10.5) }}
              >
                {displayBackHeading}
              </div>
              <div className="min-w-0 flex-1 flex justify-end">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 13,
                  align: 'right',
                  fallbackClassName: 'font-bold uppercase tracking-wide text-white text-right leading-[1.08]',
                  fallbackStyle: { fontSize: fittedTitlePx(14.5, widthPx - 190, 11.5) },
                })}
              </div>
            </div>

            {showPhotos ? (
              <div
                data-card-zone="services-grid"
                className="grid my-[6px] flex-1 min-h-0 overflow-hidden"
                style={servicesGridStyle(7, 7, {
                  gridTemplateColumns: `repeat(${Math.min(4, galleryPhotos.length)}, minmax(0, 1fr))`,
                })}
              >
                {galleryPhotos.slice(0, 4).map((src, idx) => {
                  const label = activeServices[idx] || firm.services[idx]?.label || '';
                  const Icon = getServiceIcon(label);
                  return (
                    <div key={`${src}-${idx}`} className="flex flex-col gap-[4px] min-h-0 min-w-0 overflow-hidden">
                      <div
                        data-card-photo-box=""
                        className="flex-1 rounded-[5px] overflow-hidden min-h-[34px] bg-slate-900"
                        style={photoBoxFlexStyle({ border: '1px solid rgba(223,186,78,0.52)' })}
                      >
                        <CardImg src={src} alt={label || displayName} className="w-full h-full object-cover block" />
                      </div>
                      <div className="flex items-start justify-center gap-[3.5px] min-w-0 shrink-0 px-[1px]">
                        <Icon
                          className="shrink-0 mt-[1.5px]"
                          style={{ width: svcIconPx(10.5), height: svcIconPx(10.5), color: svcIconColor(gold) }}
                          strokeWidth={2.2}
                        />
                        <span
                          className="font-semibold text-white leading-[1.15] text-center whitespace-normal break-words [overflow-wrap:anywhere]"
                          style={{ fontSize: pxServices(9.6), color: backHex || undefined }}
                        >
                          {label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
                <div data-card-zone="services-grid" className="grid grid-cols-2" style={servicesGridStyle(14, 8)}>
                  {activeServices.map((svc, idx) => {
                    const Icon = getServiceIcon(svc);
                    return (
                      <div
                        key={`${svc}-${idx}`}
                        className="flex items-start gap-[7px] font-semibold text-white min-w-0"
                        style={{ fontSize: pxServices(12), color: backHex || undefined }}
                      >
                        <Icon
                          className="shrink-0 mt-[1.5px]"
                          style={{ width: svcIconPx(13), height: svcIconPx(13), color: svcIconColor(gold) }}
                          strokeWidth={2.2}
                        />
                        <span className="min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere] leading-[1.18]">{svc}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              data-card-zone="footer"
              className="flex items-start justify-between gap-2 text-[10.8px] text-slate-200 border-t pt-[6px] shrink-0"
              style={{ borderColor: 'rgba(223,186,78,0.38)', ...footerGapStyle() }}
            >
              <span
                className="font-semibold tabular-nums whitespace-normal break-words max-w-[44%]"
                style={{ color: contactHex || goldSoft, fontSize: pxPhone(10.8) }}
              >
                {displayPhone}
              </span>
              <span
                className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]"
                style={{ fontSize: pxEmail(10.8), color: contactHex || undefined }}
              >
                {displayEmail}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 3. ARCHITECTURAL SPLIT (Refreshed: Layered Brand Pillar + Crisp Frame Deck)
    // =========================================================================
    if (card.templateId === 'photo-showcase') {
      if (side === 'front') {
        const pillarW = isSheetRatio ? 204 : 186;
        const qrSize = isSheetRatio ? 78 : 70;
        return (
          <div
            className="relative w-full h-full overflow-hidden flex"
            style={{ background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)' }}
          >
            <div
              className="h-full shrink-0 flex flex-col items-center justify-center text-center px-[10px] py-[10px] text-white relative overflow-hidden"
              style={{
                width: `${pillarW}px`,
                background: `linear-gradient(160deg, ${accentLight} -15%, ${accent} 32%, ${accentDeep} 100%)`,
              }}
            >
              <div
                className="absolute inset-[6px] rounded-[4px] pointer-events-none"
                style={{ border: '1px solid rgba(255,255,255,0.22)' }}
              />
              <div className="relative z-10 flex flex-col items-center justify-center w-full" {...dragPropsHeader}>
                {renderLogo(isSheetRatio ? 64 : 56, 'white', 10)}
                <div className="w-full mt-[7px] px-[2px]">
                  {renderBrandTitle({
                    surface: 'dark-surface',
                    wordmarkHeightPx: 12,
                    align: 'center',
                    fallbackClassName: 'w-full font-bold uppercase tracking-tight leading-[1.08]',
                    fallbackStyle: { fontSize: fittedTitlePx(15, pillarW - 24, 11.5) },
                  })}
                </div>
                {displayTagline && (
                  <div
                    className="font-medium text-white/95 mt-[3.5px] leading-[1.2] w-full whitespace-normal break-words px-[2px]"
                    style={{ fontSize: pxTagline(9.8), color: brandHex || undefined }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>
              {showPhotos && !isFrontOnly && (
                <div
                  data-card-photo-box=""
                  className="relative z-10 mt-[8px] w-full rounded-[5px] overflow-hidden border border-white/35 shadow-sm shrink-0"
                  style={{ height: `${Math.round(Math.max(24, Math.min(96, 46 * photosScale)))}px` }}
                >
                  <CardImg src={galleryPhotos[0]} alt={displayName} className="w-full h-full object-cover block" />
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between px-[14px] py-[10px]" style={shellPadStyle(14, 10)}>
              <div className="min-w-0 shrink-0" {...dragPropsBody}>
                {renderProprietorHeader({
                  nameColor: '#0f172a',
                  roleColor: accent,
                  baseNamePx: 15,
                  baseRolePx: 9.4,
                  stacked: true,
                })}
                <div
                  className="w-[46px] h-[2.5px] rounded-full mt-[4.5px]"
                  style={{ background: `linear-gradient(90deg, ${accent} 0%, ${accentLight} 100%)` }}
                />
              </div>

              <div data-card-zone="middle" className="my-auto py-[3px] flex-1 min-h-0 flex items-center justify-between gap-2 overflow-hidden" style={middleGapStyle()}>
                <div className="min-w-0 flex-1" {...dragPropsBody}>
                  {renderContacts({ mode: 'light', compact: true })}
                </div>
                {renderQr(
                  qrSize,
                  'light',
                  'Scan Contact',
                  'text-[8.2px] font-semibold uppercase tracking-wide text-slate-600 mt-[2.5px]'
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 ? (
                <div
                  className="pt-[4px] border-t shrink-0"
                  style={{ borderColor: accentBorder, ...frontInlineServicesGapStyle() }}
                >
                  {renderServicesInline('light')}
                </div>
              ) : (
                <div
                  className="flex items-center justify-between gap-2 pt-[5px] border-t border-slate-200/80 text-[9.5px] font-semibold uppercase tracking-[0.09em] shrink-0"
                  style={{ color: accent, ...footerGapStyle() }}
                >
                  <span className="whitespace-normal break-words">{firm.shortName}</span>
                  <span className="text-slate-500 whitespace-normal text-right">Quality &amp; Trust</span>
                </div>
              )}
            </div>
          </div>
        );
      }

      return (
        <div className="relative w-full h-full bg-white overflow-hidden flex flex-col justify-between">
          <div
            className="min-h-[44px] px-[16px] py-[6px] flex items-center justify-between gap-3 text-white shrink-0 relative overflow-hidden"
            style={{
              background: `linear-gradient(100deg, ${accentDeep} 0%, ${accent} 70%, ${accentLight} 130%)`,
              ...headerContainerBoxStyle(),
            }}
          >
            <div className="flex items-center gap-[8px] min-w-0 flex-1">
              {renderLogo(32, 'white', 6)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: 13.5,
                  align: 'left',
                  fallbackClassName: 'block font-bold uppercase tracking-wide leading-[1.08]',
                  fallbackStyle: { fontSize: fittedTitlePx(15, widthPx - (Math.round(32 * logoScale) + 153), 11.5) },
                })}
              </div>
            </div>
            <span
              className="font-bold uppercase tracking-[0.13em] text-white/95 shrink-0 text-right max-w-[36%] whitespace-normal break-words"
              style={{ fontSize: pxBackHeading(10), color: backHex || undefined }}
            >
              {displayBackHeading}
            </span>
          </div>

          <div
            data-card-zone="middle"
            className="flex-1 min-h-0 px-[16px] py-[7px] flex items-center justify-between gap-[12px] overflow-hidden"
            style={{ ...shellPadStyle(16, 7), ...middleGapStyle() }}
          >
            <div data-card-zone="services-grid" className="grid grid-cols-2 flex-1 min-w-0" style={servicesGridStyle(10, 7)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[6.5px] px-[7px] py-[5px] rounded-[5px] min-w-0"
                    style={servicesTileStyle({ backgroundColor: accentSoft, border: `1px solid ${hexAlpha(accent, 0.14)}` })}
                  >
                    <span
                      className="rounded-full flex items-center justify-center shrink-0 text-white mt-[0.5px]"
                      style={{ backgroundColor: accent, width: svcIconPx(19), height: svcIconPx(19) }}
                    >
                      <Icon
                        style={{
                          width: svcIconPx(10.5),
                          height: svcIconPx(10.5),
                          ...(svcIconColor() ? { color: svcIconColor() } : {}),
                        }}
                        strokeWidth={2.3}
                      />
                    </span>
                    <span
                      className="font-semibold text-slate-800 leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]"
                      style={{ fontSize: pxServices(11.2), color: backHex || undefined }}
                    >
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
            {renderQr(isSheetRatio ? 72 : 66, 'light')}
          </div>

          {showPhotos ? (
            renderPhotoStrip(isSheetRatio ? 68 : 60, '#ffffff')
          ) : (
            <div
              data-card-zone="footer"
              className="px-[16px] py-[9px] flex items-start justify-between gap-3 text-[10.8px] border-t shrink-0"
              style={{ backgroundColor: accentSoft, borderColor: accentBorder, ...footerGapStyle() }}
            >
              <span
                className="font-bold tabular-nums whitespace-normal break-words max-w-[40%]"
                style={{ color: contactHex || accent, fontSize: pxPhone(10.8) }}
              >
                {displayPhone}
              </span>
              {displayAddress && (
                <span
                  className="text-slate-700 min-w-0 flex-1 text-right whitespace-normal break-words leading-[1.2]"
                  style={{ fontSize: pxAddress(10.8), color: contactHex || undefined }}
                >
                  {displayAddress}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 4. SWISS GEOMETRIC (Refreshed: Architectural Grid + Layered Diagonal + Inner Border)
    // =========================================================================
    if (card.templateId === 'minimal-studio') {
      if (side === 'front') {
        const logoSz = isSheetRatio ? 50 : 45;
        const headerAvailW = widthPx - (Math.round(logoSz * logoScale) + 108);
        const qrSize = isSheetRatio ? 78 : 70;
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col justify-between px-[16px] py-[11px]"
            style={{
              background: 'linear-gradient(155deg, #fdfdfe 0%, #f3f6fa 100%)',
              ...shellPadStyle(16, 11),
            }}
          >
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: `radial-gradient(${hexAlpha(accent, 0.14)} 1.1px, transparent 1.1px)`,
                backgroundSize: '20px 20px',
              }}
              aria-hidden="true"
            />
            <svg className="absolute top-0 right-0 w-[112px] h-[112px] pointer-events-none" viewBox="0 0 124 124" aria-hidden="true">
              <polygon points="32,0 124,0 124,92" fill={hexAlpha(accent, 0.14)} />
              <polygon points="50,0 124,0 124,74" fill={accent} />
              <polygon points="88,0 124,0 124,36" fill={accentDeep} />
            </svg>

            <div className="relative z-10 flex items-center gap-[9px] pr-[58px] shrink-0" {...dragPropsHeader}>
              {renderLogo(logoSz, 'subtle', 8)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'light-surface',
                  wordmarkHeightPx: isSheetRatio ? 15.5 : 14,
                  align: 'left',
                  fallbackClassName: 'font-bold uppercase tracking-tight leading-[1.06]',
                  fallbackStyle: { color: '#0f172a', fontSize: fittedTitlePx(21, headerAvailW, 13) },
                })}
                {displayTagline && (
                  <div
                    className="text-slate-600 font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                    style={{ fontSize: pxTagline(10.2), color: brandHex || undefined }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>
            </div>

            <div
              data-card-zone="middle"
              className="relative z-10 flex items-center justify-between gap-2.5 pt-[6px] mt-[5px] border-t border-slate-300/70 flex-1 min-h-0 overflow-hidden"
              style={middleGapStyle()}
            >
              <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]" {...dragPropsBody}>
                {renderProprietorHeader({ nameColor: '#0f172a', roleColor: accent, baseNamePx: 14.6, baseRolePx: 9.2 })}
                {renderContacts({ mode: 'light', compact: true, iconBg: false })}
                {displayGstin && (
                  <div className="font-mono text-slate-600 break-words" style={{ fontSize: pxGstin(8.6), color: contactHex || undefined }}>
                    GSTIN: {displayGstin}
                  </div>
                )}
              </div>

              {renderQr(
                qrSize,
                'light',
                'Scan Contact',
                'text-[8.2px] font-semibold uppercase tracking-wide text-slate-600 mt-[2.5px]'
              )}
            </div>

            {isFrontOnly && activeServices.length > 0 && (
              <div
                className="relative z-10 mt-[4px] pt-[4px] border-t shrink-0"
                style={{ borderColor: accentBorder, ...frontInlineServicesGapStyle() }}
              >
                {renderServicesInline('light')}
              </div>
            )}

            <div
              className="absolute bottom-0 left-0 right-0 h-[5px]"
              style={{ background: `linear-gradient(90deg, ${accentDeep} 0%, ${accent} 55%, ${accentLight} 100%)` }}
            />
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center p-[10px] text-center"
          style={{ background: 'linear-gradient(160deg, #ffffff 0%, #f1f5f9 100%)' }}
        >
          <div
            data-card-fit-root=""
            className="relative w-full h-full flex flex-col items-center justify-between px-[18px] py-[12px] overflow-hidden"
            style={{
              border: `1px solid ${hexAlpha(accent, 0.25)}`,
              borderRadius: '4px',
              ...shellPadStyle(18, 12),
            }}
          >
            <div
              className="absolute top-0 left-0 right-0 h-[4px]"
              style={{ background: `linear-gradient(90deg, ${accentDeep} 0%, ${accent} 60%, ${accentLight} 100%)` }}
            />
            <div className="w-full flex flex-col items-center shrink-0" style={headerContainerBoxStyle()}>
              {renderLogo(isSheetRatio ? 48 : 42, 'subtle', 8)}
              <div className="w-full mt-[5px] flex justify-center">
                {renderBrandTitle({
                  surface: 'light-surface',
                  wordmarkHeightPx: 14.5,
                  align: 'center',
                  fallbackClassName: 'w-full font-bold uppercase tracking-[0.04em] leading-[1.08]',
                  fallbackStyle: { color: accentDeep, fontSize: fittedTitlePx(18, widthPx - 64, 12.5) },
                })}
              </div>
              {displayTagline && (
                <div
                  className="font-medium text-slate-600 mt-[2px] max-w-[94%] whitespace-normal break-words leading-[1.18]"
                  style={{ fontSize: pxTagline(10.4), color: brandHex || undefined }}
                >
                  {displayTagline}
                </div>
              )}
              <div
                data-card-zone="divider"
                className="w-[46px] h-[2px] my-[5px] shrink-0"
                style={{ backgroundColor: accent, ...dividerGapStyle() }}
              />
            </div>

            <div data-card-zone="middle" className="flex-1 min-h-0 w-full flex flex-col items-center justify-center overflow-hidden" style={middleGapStyle()}>
              <div
                data-card-zone="services-inline"
                className="flex flex-wrap items-start justify-center"
                style={{
                  lineHeight: fitTight ? '1.16' : '1.22',
                  rowGap: `${fitTight ? 2.5 : customServiceGapPx ?? 4}px`,
                  columnGap: `${fitTight ? 7 : Math.round((customServiceGapPx ?? 8.5) * 1.15 * 10) / 10}px`,
                  maxWidth: `${Math.round(Math.min(98, servicesBoxScale * 98))}%`,
                }}
              >
                {activeServices.map((svc, idx) => {
                  const Icon = getServiceIcon(svc);
                  return (
                    <div
                      key={`${svc}-${idx}`}
                      className="flex items-start gap-[4px] font-semibold text-slate-800 whitespace-normal break-words min-w-0 max-w-full"
                      style={{ fontSize: pxServices(11), color: backHex || undefined }}
                    >
                      <Icon
                        className="shrink-0 mt-[1.5px]"
                        style={{ width: svcIconPx(11.5), height: svcIconPx(11.5), color: svcIconColor(accent) }}
                        strokeWidth={2.2}
                      />
                      <span className="block min-w-0 [overflow-wrap:anywhere]">{svc}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              data-card-zone="footer"
              className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 pt-[5px] text-[10.8px] font-mono font-bold text-slate-900 tabular-nums shrink-0 max-w-full"
              style={footerGapStyle()}
            >
              <span style={{ fontSize: pxPhone(10.8), color: contactHex || undefined }}>{displayPhone}</span>
              {displayEmail && <span className="text-slate-300">|</span>}
              {displayEmail && (
                <span
                  className="font-sans font-medium text-slate-700 whitespace-normal break-words [overflow-wrap:anywhere]"
                  style={{ fontSize: pxEmail(10.8), color: contactHex || undefined }}
                >
                  {displayEmail}
                </span>
              )}
            </div>
            <div
              className="absolute bottom-0 left-0 right-0 h-[4px]"
              style={{ background: `linear-gradient(90deg, ${accentDeep} 0%, ${accent} 60%, ${accentLight} 100%)` }}
            />
          </div>
        </div>
      );
    }

    // =========================================================================
    // 5. MODERN PHOTO STRIP (Refreshed: Tinted Header Band + Framed Photo Row)
    // =========================================================================
    if (card.templateId === 'architectural-banner') {
      if (side === 'front') {
        const stripH = showPhotos ? (isFrontOnly ? (isSheetRatio ? 52 : 38) : isSheetRatio ? 78 : 64) : 0;
        const logoSz = isSheetRatio ? 48 : 44;
        const headerAvailW = widthPx - (Math.round(logoSz * logoScale) + 68);
        const qrSize = isFrontOnly && showPhotos ? (isSheetRatio ? 72 : 62) : isSheetRatio ? 76 : 68;
        return (
          <div className="relative w-full h-full bg-white overflow-hidden flex flex-col justify-between">
            <div
              className="h-[5px] w-full shrink-0"
              style={{ background: `linear-gradient(90deg, ${accentDeep} 0%, ${accent} 55%, ${accentLight} 100%)` }}
            />

            <div className="flex-1 min-h-0 px-[15px] py-[7px] flex flex-col justify-between" style={shellPadStyle(15, 7)}>
              <div
                className="flex items-center gap-[9px] shrink-0 pb-[5px] border-b"
                {...dragPropsHeader}
                style={{ borderColor: hexAlpha(accent, 0.16), ...dragPropsHeader.style }}
              >
                {renderLogo(logoSz, 'subtle', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'light-surface',
                    wordmarkHeightPx: isSheetRatio ? 16 : 14,
                    align: 'left',
                    fallbackClassName: 'font-bold uppercase tracking-tight leading-[1.06]',
                    fallbackStyle: { color: accentDeep, fontSize: fittedTitlePx(21, headerAvailW, 13) },
                  })}
                  {displayTagline && (
                    <div
                      className="text-slate-600 font-semibold mt-[2px] leading-[1.16] whitespace-normal break-words"
                      style={{ fontSize: pxTagline(10), color: brandHex || undefined }}
                    >
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div data-card-zone="middle" className="flex items-center justify-between gap-2.5 pt-[4px] flex-1 min-h-0 overflow-hidden" style={middleGapStyle()}>
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3px]" {...dragPropsBody}>
                  {renderProprietorHeader({ nameColor: '#0f172a', roleColor: accent, baseNamePx: 14.4, baseRolePx: 9 })}
                  {renderContacts({ mode: 'light', compact: true })}
                  {displayGstin && (
                    <div className="font-mono text-slate-600 break-words" style={{ fontSize: pxGstin(8.5), color: contactHex || undefined }}>
                      GSTIN: {displayGstin}
                    </div>
                  )}
                </div>

                {renderQr(
                  qrSize,
                  'light',
                  'Scan Contact',
                  'text-[8.1px] font-semibold uppercase tracking-wide text-slate-600 mt-[2.5px]'
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="pt-[3.5px] border-t shrink-0"
                  style={{ borderColor: accentBorder, ...frontInlineServicesGapStyle() }}
                >
                  {renderServicesInline('light')}
                </div>
              )}
            </div>

            {showPhotos && (
              <>
                <div
                  className="h-[3px] w-full shrink-0"
                  style={{ background: `linear-gradient(90deg, ${accentDeep} 0%, ${accent} 60%, ${accentLight} 100%)` }}
                />
                {renderPhotoStrip(stripH, '#ffffff')}
              </>
            )}
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between p-[16px]"
          style={{
            background: `linear-gradient(135deg, ${accentDeep} 0%, ${accentDark} 48%, ${accent} 100%)`,
            ...shellPadStyle(16, 16),
          }}
        >
          <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 86% 18%, rgba(255,255,255,0.12), transparent 46%)' }} />
          <div
            className="relative z-10 flex items-start justify-between gap-3 shrink-0 pb-[6px] border-b border-white/20"
            style={headerContainerBoxStyle()}
          >
            <div
              className="font-bold uppercase tracking-[0.15em] text-white/95 whitespace-normal break-words"
              style={{ fontSize: pxBackHeading(10.8), color: backHex || undefined }}
            >
              {displayBackHeading}
            </div>
            <div className="min-w-0 flex-1 flex justify-end">
              {renderBrandTitle({
                surface: 'dark-surface',
                wordmarkHeightPx: 13,
                align: 'right',
                fallbackClassName: 'font-bold uppercase tracking-wide text-right leading-[1.08]',
                fallbackStyle: { fontSize: fittedTitlePx(14.5, widthPx - 180, 11.5) },
              })}
            </div>
          </div>

          <div data-card-zone="middle" className="relative z-10 flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
            <div data-card-zone="services-grid" className="grid grid-cols-2 py-[3px]" style={servicesGridStyle(8, 8)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[7px] px-[9px] py-[8px] rounded-[6px] min-w-0"
                    style={servicesTileStyle({
                      background: 'linear-gradient(145deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.08) 100%)',
                      border: '1px solid rgba(255,255,255,0.22)',
                    })}
                  >
                    <Icon
                      className="text-white shrink-0 mt-[1px]"
                      style={{
                        width: svcIconPx(14),
                        height: svcIconPx(14),
                        ...(svcIconColor() ? { color: svcIconColor() } : {}),
                      }}
                      strokeWidth={2.3}
                    />
                    <span
                      className="font-semibold text-white leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]"
                      style={{ fontSize: pxServices(11.6), color: backHex || undefined }}
                    >
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            data-card-zone="footer"
            className="relative z-10 flex items-start justify-between gap-3 pt-[7px] border-t border-white/25 text-[10.8px] text-white/95 shrink-0"
            style={footerGapStyle()}
          >
            {displayAddress && (
              <span
                className="min-w-0 flex-1 whitespace-normal break-words leading-[1.2]"
                style={{ fontSize: pxAddress(10.8), color: contactHex || undefined }}
              >
                {displayAddress}
              </span>
            )}
            <span className="font-mono font-bold shrink-0 tabular-nums" style={{ fontSize: pxPhone(10.8), color: contactHex || undefined }}>
              {displayPhone}
            </span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 7–12. STYLISH GRADIENTS (Refreshed: Deeper Mesh + Inner Frame + Full Back Glow)
    // =========================================================================
    const gradientSpecs: Record<
      string,
      {
        bgFront: string;
        bgBack: string;
        isLightFront: boolean;
        isLightBack: boolean;
        highlight: string;
        borderColor: string;
        qrBorder: 'light' | 'dark' | 'gold' | 'rose' | 'mint';
        glowStyle: React.CSSProperties;
        backGlowStyle: React.CSSProperties;
        variant: 'mesh' | 'ribbon' | 'wave' | 'pillar' | 'frame' | 'prism';
        subtextColor: string;
      }
    > = {
      'aurora-luxe': {
        bgFront: 'linear-gradient(132deg, #070b1c 0%, #1e1345 40%, #0f4f5c 76%, #0b2c3d 100%)',
        bgBack: 'linear-gradient(142deg, #0b1026 0%, #261858 50%, #0f4c5c 100%)',
        isLightFront: false,
        isLightBack: false,
        highlight: '#7dd3fc',
        borderColor: 'rgba(165, 180, 252, 0.4)',
        qrBorder: 'dark',
        glowStyle: {
          background:
            'radial-gradient(circle at 86% 18%, rgba(167,139,250,0.42), transparent 44%), radial-gradient(circle at 12% 88%, rgba(45,212,191,0.34), transparent 44%)',
        },
        backGlowStyle: {
          background:
            'radial-gradient(circle at 16% 16%, rgba(167,139,250,0.28), transparent 46%), radial-gradient(circle at 88% 86%, rgba(45,212,191,0.22), transparent 46%)',
        },
        variant: 'mesh',
        subtextColor: '#bae6fd',
      },
      'sunset-ember': {
        bgFront: 'linear-gradient(130deg, #16070d 0%, #5c1428 42%, #9a3412 78%, #d97706 100%)',
        bgBack: 'linear-gradient(142deg, #1e0a12 0%, #731823 50%, #92400e 100%)',
        isLightFront: false,
        isLightBack: false,
        highlight: '#fcd34d',
        borderColor: 'rgba(252, 211, 77, 0.42)',
        qrBorder: 'gold',
        glowStyle: {
          background:
            'radial-gradient(circle at 88% 82%, rgba(251,146,60,0.38), transparent 46%), radial-gradient(circle at 10% 10%, rgba(244,63,94,0.28), transparent 42%)',
        },
        backGlowStyle: {
          background:
            'radial-gradient(circle at 85% 18%, rgba(252,211,77,0.24), transparent 46%), radial-gradient(circle at 14% 85%, rgba(244,63,94,0.2), transparent 46%)',
        },
        variant: 'ribbon',
        subtextColor: '#fde68a',
      },
      'oceanic-silk': {
        bgFront: 'linear-gradient(132deg, #051324 0%, #0b446c 48%, #0c8e9e 88%, #22d3ee 125%)',
        bgBack: 'linear-gradient(160deg, #ffffff 0%, #f0f9ff 58%, #e0f2fe 100%)',
        isLightFront: false,
        isLightBack: true,
        highlight: '#67e8f9',
        borderColor: 'rgba(103, 232, 249, 0.4)',
        qrBorder: 'dark',
        glowStyle: {
          background:
            'radial-gradient(circle at 18% 16%, rgba(56,189,248,0.28), transparent 44%), radial-gradient(circle at 88% 86%, rgba(34,211,238,0.22), transparent 42%)',
        },
        backGlowStyle: {
          background: 'radial-gradient(circle at 90% 12%, rgba(14,165,233,0.14), transparent 46%)',
        },
        variant: 'wave',
        subtextColor: '#cffafe',
      },
      'emerald-noir': {
        bgFront: 'linear-gradient(136deg, #040e0c 0%, #093529 48%, #046c4e 84%, #10b981 128%)',
        bgBack: 'linear-gradient(145deg, #051310 0%, #0d3d30 52%, #065f46 100%)',
        isLightFront: false,
        isLightBack: false,
        highlight: '#6ee7b7',
        borderColor: 'rgba(110, 231, 183, 0.4)',
        qrBorder: 'mint',
        glowStyle: {
          background:
            'radial-gradient(circle at 84% 20%, rgba(52,211,153,0.34), transparent 44%), radial-gradient(circle at 10% 90%, rgba(16,185,129,0.24), transparent 40%)',
        },
        backGlowStyle: {
          background: 'radial-gradient(circle at 86% 84%, rgba(52,211,153,0.24), transparent 46%)',
        },
        variant: 'pillar',
        subtextColor: '#a7f3d0',
      },
      'rose-gold-velvet': {
        bgFront: 'linear-gradient(134deg, #160c14 0%, #461e2d 46%, #8f4e48 84%, #c48b78 122%)',
        bgBack: 'linear-gradient(155deg, #fffaf7 0%, #fcedea 60%, #f7ddd5 100%)',
        isLightFront: false,
        isLightBack: true,
        highlight: '#f7c8bc',
        borderColor: 'rgba(247, 200, 188, 0.48)',
        qrBorder: 'rose',
        glowStyle: {
          background:
            'radial-gradient(circle at 82% 18%, rgba(251,207,232,0.3), transparent 46%), radial-gradient(circle at 15% 86%, rgba(253,186,116,0.26), transparent 42%)',
        },
        backGlowStyle: {
          background: 'radial-gradient(circle at 12% 14%, rgba(180,104,92,0.16), transparent 48%)',
        },
        variant: 'frame',
        subtextColor: '#fbe0d8',
      },
      'frost-prism': {
        bgFront: `linear-gradient(135deg, #ffffff 0%, ${hexAlpha(accent, 0.09)} 48%, ${hexAlpha(accent, 0.26)} 100%)`,
        bgBack: `linear-gradient(135deg, ${accentDeep} 0%, ${accent} 56%, ${accentLight} 100%)`,
        isLightFront: true,
        isLightBack: false,
        highlight: accent,
        borderColor: accentBorder,
        qrBorder: 'light',
        glowStyle: {
          background: `radial-gradient(circle at 88% 15%, ${hexAlpha(accent, 0.24)}, transparent 46%), radial-gradient(circle at 10% 90%, ${hexAlpha(accent, 0.14)}, transparent 44%)`,
        },
        backGlowStyle: {
          background: 'radial-gradient(circle at 18% 18%, rgba(255,255,255,0.2), transparent 46%)',
        },
        variant: 'prism',
        subtextColor: '#334155',
      },
    };

    const gSpec = gradientSpecs[card.templateId];
    if (gSpec) {
      const logoSz = isSheetRatio ? 50 : 45;
      const qrSize = isSheetRatio ? 78 : 70;
      const headerAvailW = widthPx - (Math.round(logoSz * logoScale) + 78);

      if (side === 'front') {
        const isDark = !gSpec.isLightFront;
        const contactMode = card.templateId === 'sunset-ember' ? 'gold' : isDark ? 'dark' : 'light';
        const framePad = gSpec.variant === 'frame' || gSpec.variant === 'mesh' ? 'p-[8px]' : '';
        return (
          <div
            className={`relative w-full h-full overflow-hidden ${isDark ? 'text-white' : 'text-slate-900'} ${framePad}`}
            style={{ background: gSpec.bgFront }}
          >
            <div className="absolute inset-0 pointer-events-none" style={gSpec.glowStyle} aria-hidden="true" />
            <div
              className="absolute top-0 left-0 right-0 h-[1.5px] pointer-events-none"
              style={{
                background: isDark
                  ? 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)'
                  : `linear-gradient(90deg, transparent 0%, ${hexAlpha(accent, 0.55)} 50%, transparent 100%)`,
              }}
            />

            {gSpec.variant === 'wave' && (
              <svg className="absolute bottom-0 left-0 right-0 w-full h-[94px] pointer-events-none" viewBox="0 0 504 94" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,48 C150,8 330,86 504,20 L504,94 L0,94 Z" fill="rgba(255,255,255,0.12)" />
                <path d="M0,64 C180,28 340,94 504,44 L504,94 L0,94 Z" fill="rgba(103,232,249,0.22)" />
                <path d="M0,76 C190,46 350,96 504,60 L504,94 L0,94 Z" fill="rgba(255,255,255,0.1)" />
              </svg>
            )}

            {gSpec.variant === 'ribbon' && (
              <>
                <div
                  className="absolute -right-[44px] -top-[28px] w-[200px] h-[360px] pointer-events-none rotate-[22deg]"
                  style={{ background: 'linear-gradient(180deg, rgba(252,211,77,0.24) 0%, rgba(251,146,60,0.08) 100%)' }}
                  aria-hidden="true"
                />
                <div
                  className="absolute right-[132px] -top-[28px] w-[2px] h-[360px] pointer-events-none rotate-[22deg]"
                  style={{ backgroundColor: 'rgba(252,211,77,0.34)' }}
                  aria-hidden="true"
                />
              </>
            )}

            {gSpec.variant === 'pillar' && (
              <div
                className="absolute left-0 top-0 bottom-0 w-[8px] pointer-events-none"
                style={{ background: 'linear-gradient(180deg, #a7f3d0 0%, #10b981 52%, #064e3b 100%)' }}
                aria-hidden="true"
              >
                <div className="absolute inset-y-0 right-0 w-[1px] bg-white/40" />
              </div>
            )}

            {gSpec.variant === 'prism' && (
              <svg className="absolute top-0 right-0 w-[148px] h-[148px] pointer-events-none" viewBox="0 0 148 148" aria-hidden="true">
                <polygon points="28,0 148,0 148,120" fill={hexAlpha(accent, 0.14)} />
                <polygon points="64,0 148,0 148,84" fill={hexAlpha(accent, 0.24)} />
                <polygon points="100,0 148,0 148,48" fill={hexAlpha(accent, 0.36)} />
              </svg>
            )}

            <div
              className="relative z-10 w-full h-full flex flex-col justify-between px-[15px] py-[10px]"
              style={{
                ...(gSpec.variant === 'frame'
                  ? {
                      border: `1px solid ${gSpec.borderColor}`,
                      borderRadius: '5px',
                      boxShadow: 'inset 0 0 0 2px rgba(22,12,20,0.45), inset 0 0 0 2.6px rgba(247,200,188,0.28)',
                    }
                  : gSpec.variant === 'mesh'
                  ? {
                      border: `1px solid ${gSpec.borderColor}`,
                      borderRadius: '6px',
                      backgroundColor: 'rgba(11,16,38,0.2)',
                    }
                  : {}),
                ...shellPadStyle(15, 10),
              }}
            >
              <div className="flex items-center gap-[9px] shrink-0" {...dragPropsHeader}>
                {renderLogo(logoSz, isDark ? 'white' : 'subtle', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: isDark ? 'dark-surface' : 'light-surface',
                    wordmarkHeightPx: isSheetRatio ? 16 : 14,
                    align: 'left',
                    fallbackClassName: 'font-bold uppercase tracking-tight leading-[1.06]',
                    fallbackStyle: {
                      fontSize: fittedTitlePx(21, headerAvailW, 13),
                      color: isDark ? '#ffffff' : accentDeep,
                    },
                  })}
                  {displayTagline && (
                    <div
                      className="font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                      style={{ color: brandHex || gSpec.subtextColor, fontSize: pxTagline(10.1) }}
                    >
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div
                data-card-zone="divider"
                className="w-full h-[1px] my-[4px] shrink-0"
                style={{
                  background: isDark
                    ? `linear-gradient(90deg, ${gSpec.highlight} 0%, rgba(255,255,255,0.08) 100%)`
                    : `linear-gradient(90deg, ${accent} 0%, rgba(15,23,42,0.06) 100%)`,
                  ...dividerGapStyle(),
                }}
              />

              <div data-card-zone="middle" className="flex items-center justify-between gap-2.5 flex-1 min-h-0 overflow-hidden">
                <div
                  className={`min-w-0 flex-1 flex flex-col justify-center gap-[3.5px] ${
                    gSpec.variant === 'mesh' || gSpec.variant === 'prism'
                      ? 'rounded-[6px] px-[9px] py-[6px]'
                      : ''
                  }`}
                  style={getOffsetStyle(
                    'body',
                    {
                      ...(gSpec.variant === 'mesh'
                        ? {
                            backgroundColor: 'rgba(15, 23, 42, 0.36)',
                            border: '1px solid rgba(255,255,255,0.16)',
                          }
                        : gSpec.variant === 'prism'
                        ? {
                            backgroundColor: 'rgba(255,255,255,0.78)',
                            border: `1px solid ${hexAlpha(accent, 0.2)}`,
                          }
                        : {}),
                      ...(contactsBoxScale < 0.99 ? { maxWidth: `${Math.round(contactsBoxScale * 100)}%` } : {}),
                    }
                  )}
                  title={interactiveDrag ? 'Drag to reposition details' : undefined}
                  {...makeDragHandlers('body')}
                >
                  {renderProprietorHeader({
                    nameColor: isDark ? '#ffffff' : '#0f172a',
                    roleColor: gSpec.highlight,
                    baseNamePx: 14.6,
                    baseRolePx: 9.2,
                  })}
                  {renderContacts({ mode: contactMode, compact: true })}
                  {displayGstin && (
                    <div
                      className={`font-mono break-words ${isDark ? 'text-white/85' : 'text-slate-600'}`}
                      style={{ fontSize: pxGstin(8.5), color: contactHex || undefined }}
                    >
                      GSTIN: {displayGstin}
                    </div>
                  )}
                </div>

                {renderQr(
                  qrSize,
                  gSpec.qrBorder,
                  'Scan Contact',
                  'text-[8.1px] font-semibold uppercase tracking-wide mt-[2.5px]',
                  { color: isDark ? gSpec.subtextColor : '#475569' }
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[4px] pt-[4px] border-t shrink-0"
                  style={{ borderColor: gSpec.borderColor, ...frontInlineServicesGapStyle() }}
                >
                  {renderServicesInline(
                    card.templateId === 'sunset-ember' ? 'gold' : isDark ? 'dark' : 'light'
                  )}
                </div>
              )}
            </div>
          </div>
        );
      }

      const isDarkBack = !gSpec.isLightBack;
      return (
        <div
          className={`relative w-full h-full overflow-hidden flex flex-col justify-between ${
            isDarkBack ? 'text-white' : 'text-slate-900'
          } ${gSpec.variant === 'frame' || gSpec.variant === 'mesh' ? 'p-[8px]' : ''}`}
          style={{ background: gSpec.bgBack }}
        >
          <div className="absolute inset-0 pointer-events-none" style={gSpec.backGlowStyle} aria-hidden="true" />
          <div
            className="relative z-10 w-full h-full flex flex-col justify-between px-[15px] py-[11px]"
            style={{
              ...(gSpec.variant === 'frame'
                ? { border: `1px solid ${hexAlpha('#9d5a52', 0.45)}`, borderRadius: '5px' }
                : gSpec.variant === 'mesh'
                ? { border: `1px solid ${gSpec.borderColor}`, borderRadius: '6px' }
                : {}),
              ...shellPadStyle(15, 11),
            }}
          >
            <div
              className="flex items-start justify-between gap-3 pb-[6px] border-b shrink-0"
              style={{
                borderColor: isDarkBack ? gSpec.borderColor : 'rgba(15,23,42,0.14)',
                ...headerContainerBoxStyle(),
              }}
            >
              <div className="flex items-center gap-[8px] min-w-0 flex-1">
                {renderLogo(30, isDarkBack ? 'white' : 'subtle', 6)}
                <div
                  className="font-bold uppercase tracking-[0.14em] whitespace-normal break-words"
                  style={{ color: backHex || (isDarkBack ? gSpec.highlight : accent), fontSize: pxBackHeading(10.5) }}
                >
                  {displayBackHeading}
                </div>
              </div>
              <div className="min-w-0 max-w-[52%] flex justify-end">
                {renderBrandTitle({
                  surface: isDarkBack ? 'dark-surface' : 'light-surface',
                  wordmarkHeightPx: 12.5,
                  align: 'right',
                  fallbackClassName: 'font-bold uppercase tracking-wide text-right leading-[1.08]',
                  fallbackStyle: {
                    fontSize: fittedTitlePx(13.8, widthPx - 210, 11),
                    color: isDarkBack ? '#ffffff' : '#0f172a',
                  },
                })}
              </div>
            </div>

            {showPhotos && galleryPhotos.length > 0 && (card.templateId === 'aurora-luxe' || card.templateId === 'emerald-noir') ? (
              <div
                data-card-zone="services-grid"
                className="grid my-[5px] flex-1 min-h-0 overflow-hidden"
                style={servicesGridStyle(7, 7, {
                  gridTemplateColumns: `repeat(${Math.min(4, galleryPhotos.length)}, minmax(0, 1fr))`,
                })}
              >
                {galleryPhotos.slice(0, 4).map((src, idx) => {
                  const label = activeServices[idx] || firm.services[idx]?.label || '';
                  const Icon = getServiceIcon(label);
                  return (
                    <div key={`${src}-${idx}`} className="flex flex-col gap-[4px] min-h-0 min-w-0 overflow-hidden">
                      <div
                        data-card-photo-box=""
                        className="flex-1 rounded-[5px] overflow-hidden min-h-[34px]"
                        style={photoBoxFlexStyle({ border: `1px solid ${gSpec.borderColor}` })}
                      >
                        <CardImg src={src} alt={label || displayName} className="w-full h-full object-cover block" />
                      </div>
                      <div className="flex items-start justify-center gap-[3.5px] min-w-0 shrink-0 px-[1px]">
                        <Icon
                          className="shrink-0 mt-[1.5px]"
                          style={{ width: svcIconPx(10), height: svcIconPx(10), color: svcIconColor(gSpec.highlight) }}
                          strokeWidth={2.2}
                        />
                        <span
                          className="font-semibold text-white text-center leading-[1.15] whitespace-normal break-words [overflow-wrap:anywhere]"
                          style={{ fontSize: pxServices(9.4), color: backHex || undefined }}
                        >
                          {label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                data-card-zone="middle"
                className="flex items-center justify-between gap-[10px] my-auto flex-1 min-h-0 py-[4px] overflow-hidden"
                style={middleGapStyle()}
              >
                <div data-card-zone="services-grid" className="grid grid-cols-2 flex-1 min-w-0" style={servicesGridStyle(9, 7)}>
                  {activeServices.map((svc, idx) => {
                    const Icon = getServiceIcon(svc);
                    return (
                      <div
                        key={`${svc}-${idx}`}
                        data-card-zone="services-tile"
                        className="flex items-start gap-[6.5px] px-[7px] py-[5.5px] rounded-[5px] min-w-0"
                        style={servicesTileStyle({
                          backgroundColor: isDarkBack ? 'rgba(255,255,255,0.11)' : hexAlpha(accent, 0.06),
                          border: isDarkBack
                            ? '1px solid rgba(255,255,255,0.16)'
                            : `1px solid ${hexAlpha(accent, 0.16)}`,
                        })}
                      >
                        <Icon
                          className="shrink-0 mt-[1px]"
                          style={{
                            width: svcIconPx(12.5),
                            height: svcIconPx(12.5),
                            color: svcIconColor(isDarkBack ? gSpec.highlight : accent),
                          }}
                          strokeWidth={2.2}
                        />
                        <span
                          className={`font-semibold leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere] ${
                            isDarkBack ? 'text-white' : 'text-slate-800'
                          }`}
                          style={{ fontSize: pxServices(11), color: backHex || undefined }}
                        >
                          {svc}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {renderQr(isSheetRatio ? 70 : 64, isDarkBack ? gSpec.qrBorder : 'light')}
              </div>
            )}

            <div
              data-card-zone="footer"
              className="flex items-start justify-between gap-3 pt-[6px] border-t text-[10.4px] shrink-0"
              style={{
                borderColor: isDarkBack ? gSpec.borderColor : 'rgba(15,23,42,0.14)',
                color: isDarkBack ? gSpec.subtextColor : '#334155',
                ...footerGapStyle(),
              }}
            >
              <span className="font-mono font-bold tabular-nums shrink-0 max-w-[44%] whitespace-normal break-words" style={{ fontSize: pxPhone(10.6), color: contactHex || undefined }}>
                {displayPhone}
              </span>
              <span
                className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]"
                style={{ fontSize: displayEmail ? pxEmail(10.2) : pxAddress(10.2), color: contactHex || undefined }}
              >
                {displayEmail || displayAddress}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 13. CHAMPAGNE NOIR (NEW LUXURY: Double Bevel Gold Crest & Velvet Obsidian)
    // =========================================================================
    if (card.templateId === 'champagne-noir') {
      const champ = '#E4C782';
      const champDim = 'rgba(228,199,130,0.42)';
      if (side === 'front') {
        const logoSz = isSheetRatio ? 50 : 45;
        const qrSize = isSheetRatio ? 76 : 68;
        return (
          <div
            className="relative w-full h-full overflow-hidden text-white p-[9px]"
            style={{
              background: 'radial-gradient(circle at 50% 0%, #241f18 0%, #100e0d 55%, #080707 100%)',
            }}
          >
            <div
              className="relative w-full h-full flex flex-col justify-between px-[16px] py-[10px]"
              style={{
                border: `1.2px solid ${champ}`,
                borderRadius: '3px',
                boxShadow: 'inset 0 0 0 3px #0c0b0a, inset 0 0 0 3.7px rgba(228,199,130,0.35)',
                ...shellPadStyle(16, 10),
              }}
            >
              {/* Header with crest diamond ornament */}
              <div className="flex flex-col items-center text-center shrink-0" {...dragPropsHeader}>
                <div className="flex items-center justify-center gap-2.5 w-full">
                  <span className="flex-1 h-[1px]" style={{ background: `linear-gradient(90deg, transparent, ${champ})` }} />
                  {card.showLogo ? (
                    renderLogo(logoSz - 8, 'gold', 6)
                  ) : (
                    <span className="w-[10px] h-[10px] rotate-45 border" style={{ borderColor: champ }} />
                  )}
                  <span className="flex-1 h-[1px]" style={{ background: `linear-gradient(90deg, ${champ}, transparent)` }} />
                </div>
                <div className="mt-[4px] w-full px-2">
                  {renderBrandTitle({
                    surface: 'dark-surface',
                    wordmarkHeightPx: isSheetRatio ? 14.5 : 13,
                    align: 'center',
                    fallbackClassName: 'font-bold uppercase tracking-[0.12em] leading-[1.08]',
                    fallbackStyle: { fontSize: fittedTitlePx(18.5, widthPx - 76, 12), color: champ },
                  })}
                </div>
                {displayTagline && (
                  <div
                    className="text-stone-300 font-medium mt-[2px] leading-[1.15] whitespace-normal break-words max-w-[92%]"
                    style={{ fontSize: pxTagline(9.4), color: brandHex || undefined }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>

              <div data-card-zone="middle" className="flex items-center justify-between gap-2.5 flex-1 min-h-0 mt-[4px] overflow-hidden" style={middleGapStyle()}>
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3px]" {...dragPropsBody}>
                  {renderProprietorHeader({ nameColor: '#ffffff', roleColor: champ, baseNamePx: 14, baseRolePx: 8.8 })}
                  {renderContacts({ mode: 'gold', compact: true })}
                </div>
                {renderQr(
                  qrSize,
                  'gold',
                  'Save vCard',
                  'text-[8px] font-semibold uppercase tracking-[0.12em] mt-[2.5px]',
                  { color: champ }
                )}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[3px] pt-[3.5px] border-t shrink-0"
                  style={{ borderColor: champDim, ...frontInlineServicesGapStyle() }}
                >
                  {renderServicesInline('gold')}
                </div>
              )}
            </div>
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden text-white p-[9px]"
          style={{ background: 'radial-gradient(circle at 80% 80%, #241f18 0%, #0e0c0b 60%, #070606 100%)' }}
        >
          <div
            className="w-full h-full flex flex-col justify-between px-[16px] py-[11px]"
            style={{
              border: `1.2px solid ${champ}`,
              borderRadius: '3px',
              boxShadow: 'inset 0 0 0 3px #0c0b0a, inset 0 0 0 3.7px rgba(228,199,130,0.32)',
              ...shellPadStyle(16, 11),
            }}
          >
            <div className="flex items-center gap-3 shrink-0" style={headerContainerBoxStyle()}>
              <span className="flex-1 h-[1px]" style={{ backgroundColor: champDim }} />
              <span
                className="font-bold uppercase tracking-[0.18em] text-center whitespace-normal break-words"
                style={{ color: backHex || champ, fontSize: pxBackHeading(10.5) }}
              >
                {displayBackHeading}
              </span>
              <span className="flex-1 h-[1px]" style={{ backgroundColor: champDim }} />
            </div>

            <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
              <div data-card-zone="services-grid" className="grid grid-cols-2 py-[4px]" style={servicesGridStyle(14, 9)}>
                {activeServices.map((svc, idx) => {
                  const Icon = getServiceIcon(svc);
                  return (
                    <div
                      key={`${svc}-${idx}`}
                      className="flex items-start gap-[7px] pb-[4px] border-b min-w-0"
                      style={{ borderColor: 'rgba(228,199,130,0.22)' }}
                    >
                      <Icon
                        className="shrink-0 mt-[1.5px]"
                        style={{ width: svcIconPx(12.5), height: svcIconPx(12.5), color: svcIconColor(champ) }}
                        strokeWidth={2.1}
                      />
                      <span className="font-semibold text-stone-100 leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: pxServices(11.4), color: backHex || undefined }}>
                        {svc}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              data-card-zone="footer"
              className="flex items-start justify-between gap-2 pt-[6px] border-t text-[10.4px] text-stone-300 shrink-0"
              style={{ borderColor: champDim, ...footerGapStyle() }}
            >
              <span
                className="font-mono font-semibold tabular-nums max-w-[44%] whitespace-normal break-words"
                style={{ color: contactHex || champ, fontSize: pxPhone(10.4) }}
              >
                {displayPhone}
              </span>
              <span
                className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]"
                style={{ fontSize: displayEmail ? pxEmail(10.4) : pxAddress(10.4), color: contactHex || undefined }}
              >
                {displayEmail || displayAddress}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 14. MARBLE ATELIER (NEW LUXURY: Ivory Stone Veining + Bronze Corner Brackets)
    // =========================================================================
    if (card.templateId === 'marble-atelier') {
      const bronze = '#8C5A3C';
      const ink = '#2A201A';
      if (side === 'front') {
        const logoSz = isSheetRatio ? 48 : 44;
        const qrSize = isSheetRatio ? 76 : 68;
        return (
          <div
            className="relative w-full h-full overflow-hidden flex flex-col justify-between px-[18px] py-[12px]"
            style={{
              background: 'linear-gradient(140deg, #fcfaf6 0%, #f5efe6 55%, #ece3d6 100%)',
              color: ink,
              ...shellPadStyle(18, 12),
            }}
          >
            {/* Delicate vector marble veining */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 504 288" preserveAspectRatio="none" aria-hidden="true">
              <path d="M-10,68 C90,42 150,118 262,82 C360,50 420,110 520,76" fill="none" stroke="rgba(140,90,60,0.12)" strokeWidth="2.4" />
              <path d="M-10,206 C110,178 184,242 308,196 C400,162 456,214 520,186" fill="none" stroke="rgba(140,90,60,0.1)" strokeWidth="1.6" />
              <path d="M120,-10 C156,64 212,92 246,298" fill="none" stroke="rgba(120,98,82,0.08)" strokeWidth="1.3" />
              <path d="M366,-10 C342,88 388,166 432,298" fill="none" stroke="rgba(140,90,60,0.09)" strokeWidth="1.1" />
            </svg>
            {/* Bronze corner brackets */}
            <span className="absolute top-[8px] left-[8px] w-[18px] h-[18px] border-t-[1.5px] border-l-[1.5px] pointer-events-none" style={{ borderColor: bronze }} />
            <span className="absolute top-[8px] right-[8px] w-[18px] h-[18px] border-t-[1.5px] border-r-[1.5px] pointer-events-none" style={{ borderColor: bronze }} />
            <span className="absolute bottom-[8px] left-[8px] w-[18px] h-[18px] border-b-[1.5px] border-l-[1.5px] pointer-events-none" style={{ borderColor: bronze }} />
            <span className="absolute bottom-[8px] right-[8px] w-[18px] h-[18px] border-b-[1.5px] border-r-[1.5px] pointer-events-none" style={{ borderColor: bronze }} />

            <div className="relative z-10 flex items-center gap-[10px] shrink-0" {...dragPropsHeader}>
              {renderLogo(logoSz, 'subtle', 8)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'light-surface',
                  wordmarkHeightPx: isSheetRatio ? 16 : 14,
                  align: 'left',
                  fallbackClassName: 'font-bold uppercase tracking-[0.06em] leading-[1.06]',
                  fallbackStyle: { color: ink, fontSize: fittedTitlePx(20.5, widthPx - (Math.round(logoSz * logoScale) + 76), 12.5) },
                })}
                {displayTagline && (
                  <div
                    className="font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                    style={{ color: brandHex || bronze, fontSize: pxTagline(10) }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>
            </div>

            <div
              data-card-zone="divider"
              className="relative z-10 h-[1px] w-full my-[4px] shrink-0"
              style={{
                background: `linear-gradient(90deg, ${bronze} 0%, rgba(140,90,60,0.16) 100%)`,
                ...dividerGapStyle(),
              }}
            />

            <div data-card-zone="middle" className="relative z-10 flex items-center justify-between gap-2.5 flex-1 min-h-0 overflow-hidden">
              <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]" {...dragPropsBody}>
                {renderProprietorHeader({ nameColor: ink, roleColor: bronze, baseNamePx: 14.6, baseRolePx: 9 })}
                {renderContacts({ mode: 'bronze', compact: true })}
              </div>
              {renderQr(
                qrSize,
                'bronze',
                'Scan Card',
                'text-[8.2px] font-semibold uppercase tracking-[0.09em] mt-[2.5px]',
                { color: bronze }
              )}
            </div>

            {isFrontOnly && activeServices.length > 0 && (
              <div
                className="relative z-10 mt-[3.5px] pt-[3.5px] border-t shrink-0"
                style={{ borderColor: 'rgba(140,90,60,0.28)', ...frontInlineServicesGapStyle() }}
              >
                {renderServicesInline('bronze')}
              </div>
            )}
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden flex flex-col justify-between p-[16px]"
          style={{
            background: 'linear-gradient(155deg, #2d2119 0%, #443126 55%, #5c3f2e 100%)',
            color: '#fbf5ee',
            ...shellPadStyle(16, 16),
          }}
        >
          <div className="flex items-start justify-between gap-3 pb-[6px] border-b border-[#e5c4a8]/30 shrink-0" style={headerContainerBoxStyle()}>
            <span
              className="font-bold uppercase tracking-[0.16em] text-[#efd0b4] whitespace-normal break-words"
              style={{ fontSize: pxBackHeading(10.8), color: backHex || undefined }}
            >
              {displayBackHeading}
            </span>
            <div className="min-w-0 flex-1 flex justify-end">
              {renderBrandTitle({
                surface: 'dark-surface',
                wordmarkHeightPx: 13,
                align: 'right',
                fallbackClassName: 'font-bold uppercase tracking-wide text-right leading-[1.08]',
                fallbackStyle: { fontSize: fittedTitlePx(14, widthPx - 185, 11), color: '#ffffff' },
              })}
            </div>
          </div>

          <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
            <div data-card-zone="services-grid" className="grid grid-cols-2 py-[3px]" style={servicesGridStyle(8, 8)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[7px] px-[8px] py-[6.5px] rounded-[5px] min-w-0"
                    style={servicesTileStyle({ backgroundColor: 'rgba(251,245,238,0.1)', border: '1px solid rgba(239,208,180,0.26)' })}
                  >
                    <Icon
                      className="text-[#efd0b4] shrink-0 mt-[1px]"
                      style={{
                        width: svcIconPx(13),
                        height: svcIconPx(13),
                        ...(svcIconColor() ? { color: svcIconColor() } : {}),
                      }}
                      strokeWidth={2.2}
                    />
                    <span className="font-semibold text-[#fffaf5] leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: pxServices(11.4), color: backHex || undefined }}>
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {showPhotos ? (
            renderPhotoStrip(isSheetRatio ? 56 : 48, '#2d2119')
          ) : (
            <div
              data-card-zone="footer"
              className="flex items-start justify-between gap-2 pt-[6px] border-t border-[#e5c4a8]/30 text-[10.6px] text-[#f5e1cf] shrink-0"
              style={footerGapStyle()}
            >
              <span className="font-mono font-semibold tabular-nums max-w-[44%] whitespace-normal break-words" style={{ fontSize: pxPhone(10.6), color: contactHex || undefined }}>{displayPhone}</span>
              <span className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: displayAddress ? pxAddress(10.6) : pxEmail(10.6), color: contactHex || undefined }}>{displayAddress || displayEmail}</span>
            </div>
          )}
        </div>
      );
    }

    // =========================================================================
    // 15. ROYAL SAPPHIRE (NEW LUXURY: Angled Dual-Tone Sapphire + Platinum Stripe)
    // =========================================================================
    if (card.templateId === 'royal-sapphire') {
      const plat = '#DCE4F0';
      if (side === 'front') {
        const logoSz = isSheetRatio ? 50 : 45;
        const qrSize = isSheetRatio ? 78 : 70;
        return (
          <div
            className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between px-[16px] py-[11px]"
            style={{
              background: 'linear-gradient(128deg, #071329 0%, #0d2b5c 52%, #194582 100%)',
              ...shellPadStyle(16, 11),
            }}
          >
            {/* Angled platinum-cut facet */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 504 288" preserveAspectRatio="none" aria-hidden="true">
              <polygon points="348,0 504,0 504,288 292,288" fill="rgba(255,255,255,0.06)" />
              <line x1="348" y1="0" x2="292" y2="288" stroke="rgba(220,228,240,0.45)" strokeWidth="1.4" />
              <line x1="358" y1="0" x2="302" y2="288" stroke="rgba(220,228,240,0.18)" strokeWidth="0.9" />
            </svg>
            <div className="absolute left-0 right-0 top-0 h-[3px]" style={{ background: 'linear-gradient(90deg, #94a3b8 0%, #ffffff 50%, #64748b 100%)' }} />

            <div className="relative z-10 flex items-center gap-[10px] shrink-0" {...dragPropsHeader}>
              {renderLogo(logoSz, 'platinum', 8)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: isSheetRatio ? 16 : 14,
                  align: 'left',
                  fallbackClassName: 'font-bold uppercase tracking-[0.05em] leading-[1.06]',
                  fallbackStyle: { color: '#ffffff', fontSize: fittedTitlePx(21, widthPx - (Math.round(logoSz * logoScale) + 76), 13) },
                })}
                {displayTagline && (
                  <div
                    className="font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                    style={{ color: brandHex || '#cbd5e1', fontSize: pxTagline(10.1) }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>
            </div>

            <div
              data-card-zone="middle"
              className="relative z-10 flex items-center justify-between gap-2.5 flex-1 min-h-0 mt-[5px] overflow-hidden"
              style={middleGapStyle()}
            >
              <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]" {...dragPropsBody}>
                {renderProprietorHeader({ nameColor: '#ffffff', roleColor: plat, baseNamePx: 14.6, baseRolePx: 9.2 })}
                {renderContacts({ mode: 'platinum', compact: true })}
              </div>
              {renderQr(
                qrSize,
                'platinum',
                'Scan Contact',
                'text-[8.1px] font-semibold uppercase tracking-wide mt-[2.5px]',
                { color: plat }
              )}
            </div>

            {isFrontOnly && activeServices.length > 0 && (
              <div
                className="relative z-10 mt-[4px] pt-[4px] border-t border-white/25 shrink-0"
                style={frontInlineServicesGapStyle()}
              >
                {renderServicesInline('dark')}
              </div>
            )}
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between p-[16px]"
          style={{
            background: 'linear-gradient(142deg, #061024 0%, #0d2b5c 58%, #1e3a6e 100%)',
            ...shellPadStyle(16, 16),
          }}
        >
          <div className="flex items-start justify-between gap-3 pb-[6px] border-b border-slate-300/30 shrink-0" style={headerContainerBoxStyle()}>
            <span
              className="font-bold uppercase tracking-[0.15em] text-slate-200 whitespace-normal break-words"
              style={{ fontSize: pxBackHeading(10.8), color: backHex || undefined }}
            >
              {displayBackHeading}
            </span>
            {renderLogo(32, 'platinum', 6)}
          </div>
          <div
            data-card-zone="middle"
            className="flex-1 min-h-0 flex items-center justify-between gap-3 my-[2px] py-[4px] overflow-hidden"
            style={middleGapStyle()}
          >
            <div data-card-zone="services-grid" className="grid grid-cols-2 flex-1 min-w-0" style={servicesGridStyle(10, 7)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[7px] px-[8px] py-[6px] rounded-[5px] min-w-0"
                    style={servicesTileStyle({ backgroundColor: 'rgba(255,255,255,0.09)', border: '1px solid rgba(220,228,240,0.22)' })}
                  >
                    <Icon
                      className="text-slate-200 shrink-0 mt-[1px]"
                      style={{
                        width: svcIconPx(12.5),
                        height: svcIconPx(12.5),
                        ...(svcIconColor() ? { color: svcIconColor() } : {}),
                      }}
                      strokeWidth={2.2}
                    />
                    <span className="font-semibold text-white leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: pxServices(11.2), color: backHex || undefined }}>
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
            {renderQr(isSheetRatio ? 70 : 64, 'platinum')}
          </div>
          <div
            data-card-zone="footer"
            className="flex items-start justify-between gap-2 pt-[6px] border-t border-slate-300/30 text-[10.5px] text-slate-200 shrink-0"
            style={footerGapStyle()}
          >
            <span className="font-mono font-bold tabular-nums max-w-[44%] whitespace-normal break-words" style={{ fontSize: pxPhone(10.5), color: contactHex || undefined }}>{displayPhone}</span>
            <span className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: displayEmail ? pxEmail(10.5) : pxAddress(10.5), color: contactHex || undefined }}>{displayEmail || displayAddress}</span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 16. TERRACOTTA EDITORIAL (NEW LUXURY: Warm Linen + Burnt Sienna Split)
    // =========================================================================
    if (card.templateId === 'terracotta-editorial') {
      const sienna = '#9E3E22';
      const siennaDeep = '#6B2613';
      if (side === 'front') {
        const bandW = Math.round(
          (isSheetRatio ? 156 : 144) *
            (photosScale < 1 ? Math.max(0.82, photosScale) : Math.min(1.22, 1 + (photosScale - 1) * 0.44))
        );
        const logoSz = isSheetRatio ? 46 : 42;
        const qrSize = isSheetRatio ? 74 : 66;
        return (
          <div
            className="relative w-full h-full overflow-hidden flex"
            style={{ background: 'linear-gradient(155deg, #fbf7f2 0%, #f3ebe0 100%)', color: '#2b1c15' }}
          >
            <div className="flex-1 min-w-0 flex flex-col justify-between px-[15px] py-[11px]" style={shellPadStyle(15, 11)}>
              <div className="flex items-center gap-[9px] shrink-0" {...dragPropsHeader}>
                {renderLogo(logoSz, 'subtle', 8)}
                <div className="min-w-0 flex-1">
                  {renderBrandTitle({
                    surface: 'light-surface',
                    wordmarkHeightPx: isSheetRatio ? 15 : 13.5,
                    align: 'left',
                    fallbackClassName: 'font-bold uppercase tracking-[0.04em] leading-[1.06]',
                    fallbackStyle: { color: siennaDeep, fontSize: fittedTitlePx(19.5, widthPx - (bandW + Math.round(logoSz * logoScale) + 40), 12) },
                  })}
                  {displayTagline && (
                    <div
                      className="font-semibold mt-[2px] leading-[1.16] whitespace-normal break-words"
                      style={{ color: brandHex || sienna, fontSize: pxTagline(9.8) }}
                    >
                      {displayTagline}
                    </div>
                  )}
                </div>
              </div>

              <div
                data-card-zone="divider"
                className="h-[1px] w-full my-[4px] shrink-0"
                style={{ backgroundColor: 'rgba(158,62,34,0.28)', ...dividerGapStyle() }}
              />

              <div data-card-zone="middle" className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px] overflow-hidden" {...dragPropsBody}>
                {renderProprietorHeader({ nameColor: '#2b1c15', roleColor: sienna, baseNamePx: 14.4, baseRolePx: 9, stacked: true })}
                {renderContacts({ mode: 'terracotta', compact: true })}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[4px] pt-[3.5px] border-t border-[#9e3e22]/25 shrink-0"
                  style={frontInlineServicesGapStyle()}
                >
                  {renderServicesInline('terracotta')}
                </div>
              )}
            </div>

            <div
              className="h-full shrink-0 flex flex-col items-center justify-between p-[11px] text-white"
              style={{
                width: `${bandW}px`,
                background: `linear-gradient(165deg, ${sienna} 0%, ${siennaDeep} 100%)`,
              }}
            >
              <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#f9d8cb] text-center whitespace-normal break-words">
                {firm.shortName}
              </div>
              {showPhotos ? (
                <div
                  data-card-photo-box=""
                  className="w-full flex-1 my-[7px] rounded-[5px] overflow-hidden border border-white/25 min-h-[40px]"
                  style={photoBoxFlexStyle()}
                >
                  <CardImg src={galleryPhotos[0]} alt={displayName} className="w-full h-full object-cover block" />
                </div>
              ) : (
                <div className="my-auto text-center text-[10px] font-medium text-[#fbe4da] whitespace-normal break-words">
                  Crafted with Care
                </div>
              )}
              {qrUrl &&
                renderQr(
                  qrSize,
                  'dark',
                  'Scan Contact',
                  'text-[8px] font-semibold uppercase tracking-[0.08em] text-[#fbe4da] mt-[2.5px]'
                )}
            </div>
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden flex flex-col justify-between p-[16px]"
          style={{
            background: `linear-gradient(145deg, ${sienna} 0%, ${siennaDeep} 100%)`,
            color: '#fff8f4',
            ...shellPadStyle(16, 16),
          }}
        >
          <div className="flex items-start justify-between gap-3 pb-[6px] border-b border-white/25 shrink-0" style={headerContainerBoxStyle()}>
            <span
              className="font-bold uppercase tracking-[0.15em] text-[#fcd9cc] whitespace-normal break-words"
              style={{ fontSize: pxBackHeading(10.8), color: backHex || undefined }}
            >
              {displayBackHeading}
            </span>
            {renderLogo(32, 'white', 6)}
          </div>
          <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
            <div data-card-zone="services-grid" className="grid grid-cols-2 py-[3px]" style={servicesGridStyle(8, 8)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[7px] px-[8px] py-[6.5px] rounded-[5px] min-w-0"
                    style={servicesTileStyle({ backgroundColor: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.22)' })}
                  >
                    <Icon
                      className="text-[#fcd9cc] shrink-0 mt-[1px]"
                      style={{
                        width: svcIconPx(13),
                        height: svcIconPx(13),
                        ...(svcIconColor() ? { color: svcIconColor() } : {}),
                      }}
                      strokeWidth={2.2}
                    />
                    <span className="font-semibold text-white leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: pxServices(11.4), color: backHex || undefined }}>
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div
            data-card-zone="footer"
            className="flex items-start justify-between gap-2 pt-[6px] border-t border-white/25 text-[10.6px] text-[#fce7df] shrink-0"
            style={footerGapStyle()}
          >
            <span className="font-mono font-bold tabular-nums max-w-[44%] whitespace-normal break-words" style={{ fontSize: pxPhone(10.6), color: contactHex || undefined }}>{displayPhone}</span>
            <span className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: displayAddress ? pxAddress(10.6) : pxEmail(10.6), color: contactHex || undefined }}>{displayAddress || displayEmail}</span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 17. CARBON PRECISION (NEW MODERN: Titanium Diagonal Weave + Sharp Accent Bar)
    // =========================================================================
    if (card.templateId === 'cyber-carbon') {
      if (side === 'front') {
        const logoSz = isSheetRatio ? 50 : 45;
        const qrSize = isSheetRatio ? 78 : 70;
        return (
          <div
            className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between px-[16px] py-[11px]"
            style={{ backgroundColor: '#12151B', ...shellPadStyle(16, 11) }}
          >
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 9px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 9px)',
              }}
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: `radial-gradient(circle at 90% 10%, ${hexAlpha(accent, 0.34)}, transparent 44%)` }}
            />
            <div
              className="absolute left-0 top-0 bottom-0 w-[6px]"
              style={{ background: `linear-gradient(180deg, ${accentLight} 0%, ${accent} 55%, ${accentDeep} 100%)` }}
            />
            <svg className="absolute bottom-0 right-0 w-[92px] h-[54px] pointer-events-none" viewBox="0 0 92 54" aria-hidden="true">
              <polygon points="92,0 92,54 18,54" fill={hexAlpha(accent, 0.25)} />
            </svg>

            <div className="relative z-10 flex items-center gap-[10px] pl-[4px] shrink-0" {...dragPropsHeader}>
              {renderLogo(logoSz, 'white', 7)}
              <div className="min-w-0 flex-1">
                {renderBrandTitle({
                  surface: 'dark-surface',
                  wordmarkHeightPx: isSheetRatio ? 16 : 14,
                  align: 'left',
                  fallbackClassName: 'font-bold uppercase tracking-[0.04em] leading-[1.06]',
                  fallbackStyle: { color: '#ffffff', fontSize: fittedTitlePx(21, widthPx - (Math.round(logoSz * logoScale) + 80), 13) },
                })}
                {displayTagline && (
                  <div
                    className="font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                    style={{ color: brandHex || accentLight, fontSize: pxTagline(10) }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>
            </div>

            <div
              data-card-zone="divider"
              className="relative z-10 h-[1px] ml-[4px] my-[4px] shrink-0"
              style={{
                background: `linear-gradient(90deg, ${accentLight} 0%, rgba(255,255,255,0.12) 100%)`,
                ...dividerGapStyle(),
              }}
            />

            <div data-card-zone="middle" className="relative z-10 flex items-center justify-between gap-2.5 pl-[4px] flex-1 min-h-0 overflow-hidden">
              <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]" {...dragPropsBody}>
                {renderProprietorHeader({ nameColor: '#ffffff', roleColor: accentLight, baseNamePx: 14.6, baseRolePx: 9.2 })}
                {renderContacts({ mode: 'dark', compact: true })}
              </div>
              {renderQr(
                qrSize,
                'dark',
                'Scan Contact',
                'text-[8.1px] font-semibold uppercase tracking-wide mt-[2.5px]',
                { color: '#e2e8f0' }
              )}
            </div>

            {isFrontOnly && activeServices.length > 0 && (
              <div
                className="relative z-10 ml-[4px] mt-[3.5px] pt-[3.5px] border-t border-white/18 shrink-0"
                style={frontInlineServicesGapStyle()}
              >
                {renderServicesInline('dark')}
              </div>
            )}
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between p-[16px]"
          style={{
            background: `linear-gradient(135deg, #0d1016 0%, #19202b 60%, ${accentDeep} 135%)`,
            ...shellPadStyle(16, 16),
          }}
        >
          <div className="absolute left-0 top-0 bottom-0 w-[6px]" style={{ backgroundColor: accent }} />
          <div className="flex items-start justify-between gap-3 pl-[4px] pb-[6px] border-b border-white/15 shrink-0" style={headerContainerBoxStyle()}>
            <span
              className="font-bold uppercase tracking-[0.15em] whitespace-normal break-words"
              style={{ color: backHex || accentLight, fontSize: pxBackHeading(10.8) }}
            >
              {displayBackHeading}
            </span>
            {renderLogo(30, 'white', 6)}
          </div>
          <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
            <div data-card-zone="services-grid" className="grid grid-cols-2 pl-[4px] py-[3px]" style={servicesGridStyle(8, 8)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div
                    key={`${svc}-${idx}`}
                    data-card-zone="services-tile"
                    className="flex items-start gap-[7px] px-[8px] py-[6px] rounded-[5px] min-w-0"
                    style={servicesTileStyle({ backgroundColor: 'rgba(255,255,255,0.06)', border: `1px solid ${hexAlpha(accent, 0.35)}` })}
                  >
                    <Icon
                      className="shrink-0 mt-[1px]"
                      style={{ width: svcIconPx(12.5), height: svcIconPx(12.5), color: svcIconColor(accentLight) }}
                      strokeWidth={2.2}
                    />
                    <span className="font-semibold text-white leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: pxServices(11.4), color: backHex || undefined }}>
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div
            data-card-zone="footer"
            className="flex items-start justify-between gap-2 pl-[4px] pt-[6px] border-t border-white/15 text-[10.6px] text-slate-300 shrink-0"
            style={footerGapStyle()}
          >
            <span className="font-mono font-bold tabular-nums text-white max-w-[44%] whitespace-normal break-words" style={{ fontSize: pxPhone(10.6), color: contactHex || undefined }}>{displayPhone}</span>
            <span className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: displayAddress ? pxAddress(10.6) : pxEmail(10.6), color: contactHex || undefined }}>{displayAddress || displayEmail}</span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 18. NORDIC MONOLITH (NEW MODERN: Pearl Slate + Monogram Ring Frame)
    // =========================================================================
    if (card.templateId === 'nordic-mono') {
      if (side === 'front') {
        const railW = isSheetRatio ? 112 : 104;
        const qrSize = isSheetRatio ? 74 : 66;
        const ringSz = Math.round(Math.max(40, Math.min(82, 54 * logoScale)));
        return (
          <div
            className="relative w-full h-full overflow-hidden flex"
            style={{ background: 'linear-gradient(155deg, #f8fafc 0%, #eef2f6 100%)', color: '#0f172a' }}
          >
            {/* Minimalist vertical rail with monogram ring */}
            <div
              className="h-full shrink-0 flex flex-col items-center justify-between py-[12px] px-[8px] border-r"
              style={{
                width: `${railW}px`,
                backgroundColor: '#ffffff',
                borderColor: hexAlpha(accent, 0.2),
              }}
            >
              <div
                className="rounded-full flex items-center justify-center font-bold tracking-wider"
                style={{
                  width: `${ringSz}px`,
                  height: `${ringSz}px`,
                  border: `1.8px solid ${accent}`,
                  boxShadow: `inset 0 0 0 3px #ffffff, inset 0 0 0 4px ${hexAlpha(accent, 0.25)}`,
                  color: accentDeep,
                  fontSize: '15px',
                }}
              >
                {card.showLogo ? renderLogo(36, 'bare', 99) : monogram}
              </div>

              {qrUrl &&
                renderQr(
                  Math.min(qrSize, railW - 20),
                  'light',
                  'Scan',
                  'text-[7.8px] font-semibold uppercase tracking-[0.12em] text-slate-600 mt-[2px]'
                )}
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between px-[16px] py-[12px]" style={shellPadStyle(16, 12)}>
              <div className="min-w-0 shrink-0" {...dragPropsHeader}>
                {renderBrandTitle({
                  surface: 'light-surface',
                  wordmarkHeightPx: isSheetRatio ? 15.5 : 14,
                  align: 'left',
                  fallbackClassName: 'font-bold uppercase tracking-[0.04em] leading-[1.08]',
                  fallbackStyle: { color: '#0f172a', fontSize: fittedTitlePx(20.5, widthPx - (railW + 38), 12.5) },
                })}
                {displayTagline && (
                  <div
                    className="font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                    style={{ color: brandHex || accent, fontSize: pxTagline(10) }}
                  >
                    {displayTagline}
                  </div>
                )}
              </div>

              <div
                data-card-zone="divider"
                className="w-[38px] h-[2px] my-[4px] shrink-0"
                style={{ backgroundColor: accent, ...dividerGapStyle() }}
              />

              <div data-card-zone="middle" className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px] overflow-hidden" {...dragPropsBody}>
                {renderProprietorHeader({ nameColor: '#0f172a', roleColor: '#475569', baseNamePx: 14.5, baseRolePx: 9 })}
                {renderContacts({ mode: 'light', compact: true, iconBg: false })}
              </div>

              {isFrontOnly && activeServices.length > 0 && (
                <div
                  className="mt-[4px] pt-[3.5px] border-t border-slate-200 shrink-0"
                  style={frontInlineServicesGapStyle()}
                >
                  {renderServicesInline('light')}
                </div>
              )}
            </div>
          </div>
        );
      }

      return (
        <div
          className="relative w-full h-full overflow-hidden flex flex-col justify-between p-[16px]"
          style={{
            background: 'linear-gradient(155deg, #f8fafc 0%, #e9eef5 100%)',
            color: '#0f172a',
            ...shellPadStyle(16, 16),
          }}
        >
          <div className="absolute left-0 right-0 top-0 h-[4px]" style={{ backgroundColor: accent }} />
          <div className="flex items-center justify-between gap-3 pb-[6px] border-b border-slate-300/70 shrink-0" style={headerContainerBoxStyle()}>
            <span
              className="font-bold uppercase tracking-[0.16em] whitespace-normal break-words"
              style={{ color: backHex || accent, fontSize: pxBackHeading(10.8) }}
            >
              {displayBackHeading}
            </span>
            <span
              className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
              style={{ border: `1.5px solid ${accent}`, color: accentDeep }}
            >
              {monogram}
            </span>
          </div>
          <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
            <div data-card-zone="services-grid" className="grid grid-cols-2 py-[3px]" style={servicesGridStyle(12, 8)}>
              {activeServices.map((svc, idx) => {
                const Icon = getServiceIcon(svc);
                return (
                  <div key={`${svc}-${idx}`} className="flex items-start gap-[7px] min-w-0">
                    <Icon
                      className="shrink-0 mt-[1.5px]"
                      style={{ width: svcIconPx(12.5), height: svcIconPx(12.5), color: svcIconColor(accent) }}
                      strokeWidth={2.2}
                    />
                    <span className="font-semibold text-slate-800 leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: pxServices(11.4), color: backHex || undefined }}>
                      {svc}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div
            data-card-zone="footer"
            className="flex items-start justify-between gap-2 pt-[6px] border-t border-slate-300/70 text-[10.6px] text-slate-700 shrink-0"
            style={footerGapStyle()}
          >
            <span className="font-mono font-bold tabular-nums text-slate-900 max-w-[44%] whitespace-normal break-words" style={{ fontSize: pxPhone(10.6), color: contactHex || undefined }}>{displayPhone}</span>
            <span className="min-w-0 flex-1 text-right whitespace-normal break-words [overflow-wrap:anywhere]" style={{ fontSize: displayAddress ? pxAddress(10.6) : pxEmail(10.6), color: contactHex || undefined }}>{displayAddress || displayEmail}</span>
          </div>
        </div>
      );
    }

    // =========================================================================
    // 6. DEEP CORPORATE WAVE (Refreshed: Layered Navy Depth + Specular Wave Curves)
    // =========================================================================
    if (side === 'front') {
      const logoSz = isSheetRatio ? 50 : 46;
      const headerAvailW = widthPx - (Math.round(logoSz * logoScale) + 76);
      const qrSize = isSheetRatio ? 78 : 70;
      return (
        <div
          className="relative w-full h-full overflow-hidden text-white flex flex-col justify-between px-[16px] py-[11px]"
          style={{
            background: 'linear-gradient(155deg, #0b1220 0%, #111c33 58%, #0f172a 100%)',
            ...shellPadStyle(16, 11),
          }}
        >
          <svg className="absolute bottom-0 left-0 right-0 w-full h-[88px] pointer-events-none" viewBox="0 0 504 88" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,44 C140,8 310,78 504,20 L504,88 L0,88 Z" fill={accent} fillOpacity="0.92" />
            <path d="M0,58 C160,26 330,86 504,38 L504,88 L0,88 Z" fill={accentLight} fillOpacity="0.28" />
            <path d="M0,44 C140,8 310,78 504,20" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
          </svg>
          <div
            className="absolute top-0 left-0 right-0 h-[2px]"
            style={{ background: `linear-gradient(90deg, ${accentLight} 0%, transparent 75%)` }}
          />

          <div className="relative z-10 flex items-center gap-[10px] shrink-0" {...dragPropsHeader}>
            {renderLogo(logoSz, 'white', 8)}
            <div className="min-w-0 flex-1">
              {renderBrandTitle({
                surface: 'dark-surface',
                wordmarkHeightPx: isSheetRatio ? 16 : 14.5,
                align: 'left',
                fallbackClassName: 'font-bold uppercase tracking-tight leading-[1.06]',
                fallbackStyle: { fontSize: fittedTitlePx(21, headerAvailW, 13) },
              })}
              {displayTagline && (
                <div
                  className="text-slate-200 font-semibold mt-[2.5px] leading-[1.18] whitespace-normal break-words"
                  style={{ fontSize: pxTagline(10.2), color: brandHex || undefined }}
                >
                  {displayTagline}
                </div>
              )}
            </div>
          </div>

          <div
            data-card-zone="middle"
            className="relative z-10 flex items-center justify-between gap-2.5 flex-1 min-h-0 my-[3px] overflow-hidden"
            style={middleGapStyle()}
          >
            <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3.5px]" {...dragPropsBody}>
              {renderProprietorHeader({ nameColor: '#ffffff', roleColor: '#e2e8f0', baseNamePx: 14.8, baseRolePx: 9.4 })}
              {renderContacts({ mode: 'dark', compact: true })}
              {displayGstin && (
                <div className="font-mono text-white/85 break-words" style={{ fontSize: pxGstin(8.6), color: contactHex || undefined }}>
                  GSTIN: {displayGstin}
                </div>
              )}
            </div>

            {renderQr(
              qrSize,
              'dark',
              'Scan Contact',
              'text-[8.2px] font-semibold uppercase tracking-wide text-white/95 mt-[2.5px]'
            )}
          </div>

          {isFrontOnly && activeServices.length > 0 && (
            <div
              className="relative z-10 pt-[4px] border-t border-white/25 shrink-0"
              style={frontInlineServicesGapStyle()}
            >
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
          <div
            data-card-photo-box=""
            className="relative h-full shrink-0 p-[9px]"
            style={{
              width: `${Math.round(178 * photosScale)}px`,
              background: `linear-gradient(165deg, ${accentDeep} 0%, ${accentDark} 100%)`,
            }}
          >
            <div
              className="w-full h-full rounded-[6px] overflow-hidden grid gap-[3px]"
              style={{
                gridTemplateColumns: hasCustomPhoto ? '1fr' : '1fr 1fr',
                border: '1px solid rgba(255,255,255,0.22)',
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

        <div className="flex-1 min-w-0 p-[14px] flex flex-col justify-between bg-white" style={shellPadStyle(14, 14)}>
          <div className="min-h-0 flex-1 flex flex-col overflow-hidden">
            <div
              className="flex items-center justify-between gap-2 pb-[5px] border-b shrink-0"
              style={{ borderColor: accentBorder, ...headerContainerBoxStyle() }}
            >
              <div
                className="font-bold uppercase tracking-[0.12em] whitespace-normal break-words"
                style={{ color: backHex || accent, fontSize: pxBackHeading(10.8) }}
              >
                {displayBackHeading}
              </div>
              {renderLogo(32, 'subtle', 6)}
            </div>

            <div data-card-zone="middle" className="flex-1 min-h-0 flex flex-col justify-center overflow-hidden my-[2px]" style={middleGapStyle()}>
              <div
                data-card-zone="services-grid"
                className="py-[3px] flex flex-col"
                style={{
                  rowGap: `${fitTight ? 2.5 : customServiceGapPx ?? 5}px`,
                  ...(servicesBoxScale < 0.99 ? { maxWidth: `${Math.round(servicesBoxScale * 100)}%` } : {}),
                }}
              >
                {activeServices.map((svc, idx) => {
                  const Icon = getServiceIcon(svc);
                  return (
                    <div key={`${svc}-${idx}`} className="flex items-start gap-[7px] min-w-0">
                      <span
                        className="rounded-[4px] flex items-center justify-center shrink-0 text-white mt-[0.5px]"
                        style={{ backgroundColor: accent, width: svcIconPx(18), height: svcIconPx(18) }}
                      >
                        <Icon
                          style={{
                            width: svcIconPx(11),
                            height: svcIconPx(11),
                            ...(svcIconColor() ? { color: svcIconColor() } : {}),
                          }}
                          strokeWidth={2.3}
                        />
                      </span>
                      <span
                        className="font-semibold text-slate-800 leading-[1.18] min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]"
                        style={{ fontSize: pxServices(11.4), color: backHex || undefined }}
                      >
                        {svc}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div
            data-card-zone="footer"
            className="flex items-end justify-between gap-2.5 pt-[5px] border-t border-slate-100 shrink-0"
            style={footerGapStyle()}
          >
            <div className="min-w-0 flex-1">
              {displayPhone && (
                <div
                  className="font-mono font-bold text-slate-900 tabular-nums whitespace-normal break-words"
                  style={{ fontSize: pxPhone(11), color: contactHex || undefined }}
                >
                  {displayPhone}
                </div>
              )}
              {addressLines.length > 0 && (
                <div
                  className="text-slate-600 mt-[1.5px] flex flex-col"
                  style={{ lineHeight: '1.22', fontSize: pxAddress(9.8), color: contactHex || undefined }}
                >
                  {addressLines.map((line, i) => (
                    <span key={i} className="whitespace-normal break-words">
                      {line}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {renderQr(isSheetRatio ? 64 : 56, 'light')}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={setComposedRef}
      data-card-width={widthPx}
      data-card-height={heightPx}
      data-fit-tight={fitTight ? 'true' : undefined}
      data-fit-scale={fitScale < 1 ? fitScale : undefined}
      className={`select-none overflow-hidden card-export-surface ${fitTight ? 'card-fit-tight' : ''} ${className}`}
      style={cardShellStyle}
    >
      {renderContent()}
    </div>
  );
};

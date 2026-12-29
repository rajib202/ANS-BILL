import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  CreditCard,
  Download,
  FileText,
  Grid3x3,
  ImagePlus,
  Loader2,
  Mail,
  Move,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  BusinessCardDraft,
  BusinessProfile,
  CardContainerScaleKey,
  CardCutGuideMode,
  CardLayoutMode,
  CardLineSizeKey,
  CardPrintOrientation,
  CardSheetSideMode,
  CardSideView,
  CardSpacingKey,
  CardStyleConfig,
  CardTextColorKey,
  SavedBusinessCard,
  SavedCustomer,
} from '../types/billing';
import { FirmConfig } from '../lib/firms';
import { joinAddressLines, splitAddressLines } from '../lib/addressLines';
import {
  BUSINESS_CARD_TEMPLATES,
  CARD_ACCENT_PRESETS,
  CARD_CONTAINER_SCALE_BOUNDS,
  CARD_FONT_OPTIONS,
  CARD_LINE_SIZE_MAX,
  CARD_LINE_SIZE_MIN,
  CARD_LINE_SIZE_STEP,
  CARD_SPACING_BOUNDS,
  CARD_TEXT_COLOR_PRESETS,
  DEFAULT_CARD_STYLE_CONFIG,
  clampHalfPx,
  getCardLineAutoDefaults,
  getCardSpacingAutoDefaults,
  isDefaultCardStyle,
  normalizeCardStyleConfig,
  normalizeHexColor,
} from '../lib/businessCardDefaults';
import { compressCardPhotoImage } from '../lib/imageUtils';
import {
  CARD_RENDER_HEIGHT,
  CARD_RENDER_WIDTH,
  SHEET_CARD_RENDER_HEIGHT,
  SHEET_CARD_RENDER_WIDTH,
} from '../lib/cardExport';
import { getServiceIcon } from '../lib/serviceIcons';
import { isDefaultDcgName } from './BrandWordmark';
import { BusinessCardFace } from './BusinessCardFace';
import { CardSheet25Modal } from './CardSheet25Modal';
import { EnvelopeStudioView } from './EnvelopeStudioView';
import { SwipeCarousel } from './SwipeCarousel';

interface BusinessCardsViewProps {
  firm: FirmConfig;
  profile?: BusinessProfile;
  customers?: SavedCustomer[];
  draft: BusinessCardDraft;
  savedCards: SavedBusinessCard[];
  isSaving: boolean;
  isExporting: boolean;
  frontExportRef: React.RefObject<HTMLDivElement | null>;
  backExportRef: React.RefObject<HTMLDivElement | null>;
  sheetFrontExportRef: React.RefObject<HTMLDivElement | null>;
  sheetBackExportRef: React.RefObject<HTMLDivElement | null>;
  onChangeDraft: (next: BusinessCardDraft) => void;
  onNewCard: () => void;
  onResetServices: () => void;
  onSaveCard: () => Promise<void>;
  onOpenSavedCard: (card: SavedBusinessCard) => void;
  onDuplicateSavedCard: (card: SavedBusinessCard) => void;
  onDeleteSavedCard: (card: SavedBusinessCard) => Promise<void>;
  onDownloadPng: (side: 'front' | 'back') => Promise<void>;
  onDownloadSinglePdf: (sideMode: CardSheetSideMode) => Promise<void>;
  onShareWhatsApp: (side: 'front' | 'back') => Promise<void>;
  onExportSheet25Pdf: (
    orientation: CardPrintOrientation,
    cutGuide: CardCutGuideMode,
    sideMode: CardSheetSideMode
  ) => Promise<void>;
  onPrintSheet25: (
    orientation: CardPrintOrientation,
    cutGuide: CardCutGuideMode,
    sideMode: CardSheetSideMode
  ) => Promise<void>;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onShowWhatsAppBanner?: (banner: { billNumber: string; url: string; filename: string }) => void;
}

type CardEditorPane = 'design' | 'layout' | 'details' | 'services' | 'saved';

const CARD_LINE_SIZE_GROUPS: Array<{
  title: string;
  items: Array<{ key: CardLineSizeKey; label: string }>;
}> = [
  {
    title: 'Brand & Header',
    items: [
      { key: 'businessNamePx', label: 'Business Name' },
      { key: 'taglinePx', label: 'Tagline' },
      { key: 'proprietorPx', label: 'Proprietor Name' },
      { key: 'rolePx', label: 'Role / Designation' },
    ],
  },
  {
    title: 'Contact Details',
    items: [
      { key: 'phonePx', label: 'Phone / Alt Phone' },
      { key: 'emailPx', label: 'Email Address' },
      { key: 'websitePx', label: 'Website' },
      { key: 'addressPx', label: 'Address' },
      { key: 'gstinPx', label: 'GSTIN' },
    ],
  },
  {
    title: 'Back Side & Services',
    items: [
      { key: 'backHeadingPx', label: 'Back Heading' },
      { key: 'servicesPx', label: 'Services List' },
    ],
  },
];

interface CardLineSizeRowProps {
  label: string;
  customPx?: number;
  autoPx: number;
  accentHex: string;
  min?: number;
  max?: number;
  step?: number;
  onChangePx: (px: number) => void;
  onResetAuto: () => void;
}

const formatPxVal = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

const clampSteppedRange = (val: unknown, min: number, max: number): number | undefined => {
  if (val === undefined || val === null || val === '') return undefined;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return undefined;
  const clamped = Math.min(max, Math.max(min, num));
  return Math.round(clamped * 2) / 2;
};

const CardLineSizeRow: React.FC<CardLineSizeRowProps> = ({
  label,
  customPx,
  autoPx,
  accentHex,
  min = CARD_LINE_SIZE_MIN,
  max = CARD_LINE_SIZE_MAX,
  step = CARD_LINE_SIZE_STEP,
  onChangePx,
  onResetAuto,
}) => {
  const isCustom = customPx !== undefined;
  const effectivePx = customPx ?? autoPx;
  const [focused, setFocused] = useState(false);
  const [draftText, setDraftText] = useState(formatPxVal(effectivePx));

  useEffect(() => {
    if (!focused) {
      setDraftText(formatPxVal(effectivePx));
    }
  }, [effectivePx, focused]);

  const commitText = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onResetAuto();
      setDraftText(formatPxVal(autoPx));
      return;
    }
    const snapped = clampSteppedRange(trimmed, min, max);
    if (snapped !== undefined) {
      onChangePx(snapped);
      setDraftText(formatPxVal(snapped));
    } else {
      setDraftText(formatPxVal(effectivePx));
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-[11.5px] font-medium text-slate-800 truncate">{label}</span>
          {!isCustom && (
            <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
              Auto · {formatPxVal(autoPx)} px
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative flex items-center">
            <input
              type="number"
              min={min}
              max={max}
              step={step}
              value={draftText}
              aria-label={`${label} in px`}
              onFocus={(e) => {
                setFocused(true);
                e.currentTarget.select();
              }}
              onChange={(e) => {
                const next = e.target.value;
                setDraftText(next);
                if (next === '' || next.endsWith('.')) return;
                const parsed = Number(next);
                if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
                  onChangePx(Math.round(parsed * 2) / 2);
                }
              }}
              onBlur={(e) => {
                setFocused(false);
                commitText(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setDraftText(formatPxVal(effectivePx));
                  setFocused(false);
                  e.currentTarget.blur();
                }
              }}
              className="w-[62px] pr-5 pl-1.5 py-0.5 text-[11px] font-mono tabular-nums text-right text-slate-900 bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:border-slate-400"
              style={isCustom ? { borderColor: accentHex } : undefined}
            />
            <span className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-slate-400">
              px
            </span>
          </div>
          <button
            type="button"
            disabled={!isCustom}
            onClick={onResetAuto}
            className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded transition-colors whitespace-nowrap shrink-0 ${
              isCustom
                ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 cursor-pointer'
                : 'text-slate-300 cursor-default'
            }`}
          >
            Auto
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={effectivePx}
        aria-label={`${label} slider`}
        onChange={(e) => {
          const snapped = clampSteppedRange(e.target.value, min, max);
          if (snapped !== undefined) onChangePx(snapped);
        }}
        className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer"
        style={{ accentColor: accentHex }}
      />
    </div>
  );
};

interface ContainerScaleRowProps {
  label: string;
  hint?: string;
  valueScale: number;
  min: number;
  max: number;
  step: number;
  accentHex: string;
  hiddenAction?: { onEnable: () => void };
  onChangeScale: (scale: number) => void;
  onResetAuto: () => void;
}

const ContainerScaleRow: React.FC<ContainerScaleRowProps> = ({
  label,
  hint,
  valueScale,
  min,
  max,
  step,
  accentHex,
  hiddenAction,
  onChangeScale,
  onResetAuto,
}) => {
  const isCustom = Math.abs(valueScale - 1) >= 0.005;
  const pct = Math.round(valueScale * 100);

  return (
    <div className="space-y-1 py-2 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-[11.5px] font-medium text-slate-800 truncate">{label}</span>
          {hint && <span className="text-[10px] text-slate-400 truncate">{hint}</span>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {hiddenAction ? (
            <button
              type="button"
              onClick={hiddenAction.onEnable}
              className="text-[10.5px] font-semibold text-slate-700 underline hover:text-slate-950 cursor-pointer"
            >
              Hidden · Show
            </button>
          ) : (
            <>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  isCustom ? 'font-semibold text-slate-900' : 'text-slate-500'
                }`}
              >
                {pct}%
              </span>
              <button
                type="button"
                disabled={!isCustom}
                onClick={onResetAuto}
                className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded transition-colors whitespace-nowrap shrink-0 ${
                  isCustom
                    ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 cursor-pointer'
                    : 'text-slate-300 cursor-default'
                }`}
              >
                Auto
              </button>
            </>
          )}
        </div>
      </div>
      {!hiddenAction && (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={valueScale}
          aria-label={`${label} container size`}
          onChange={(e) => {
            const num = Number(e.target.value);
            if (Number.isFinite(num)) {
              onChangeScale(Math.round(num * 100) / 100);
            }
          }}
          className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer"
          style={{ accentColor: accentHex }}
        />
      )}
    </div>
  );
};

const CARD_TEXT_COLOR_SECTIONS: Array<{
  key: CardTextColorKey;
  label: string;
  scope: string;
}> = [
  { key: 'brandColor', label: 'Brand', scope: 'Business Name · Tagline' },
  { key: 'peopleColor', label: 'People', scope: 'Proprietor · Role' },
  { key: 'contactColor', label: 'Contact', scope: 'Phone · Email · Web · Address · GSTIN' },
  { key: 'backColor', label: 'Back', scope: 'Back Heading · Services List' },
];

interface CardTextColorRowProps {
  label: string;
  scope: string;
  note?: string;
  customHex?: string;
  fallbackPickerHex: string;
  accentHex: string;
  onChangeHex: (hex: string) => void;
  onResetAuto: () => void;
}

const CardTextColorRow: React.FC<CardTextColorRowProps> = ({
  label,
  scope,
  note,
  customHex,
  fallbackPickerHex,
  accentHex,
  onChangeHex,
  onResetAuto,
}) => {
  const isCustom = Boolean(customHex);
  const pickerValue = customHex || fallbackPickerHex;
  const [focused, setFocused] = useState(false);
  const [draftHex, setDraftHex] = useState(customHex || '');

  useEffect(() => {
    if (!focused) {
      setDraftHex(customHex || '');
    }
  }, [customHex, focused]);

  const commitHex = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onResetAuto();
      setDraftHex('');
      return;
    }
    const normalized = normalizeHexColor(trimmed);
    if (normalized) {
      onChangeHex(normalized);
      setDraftHex(normalized);
    } else {
      setDraftHex(customHex || '');
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11.5px] font-medium text-slate-800">{label}</span>
            <span className="text-[10px] text-slate-400">
              {isCustom ? 'Custom' : 'Auto'}
            </span>
          </div>
          <div className="text-[10px] text-slate-500 leading-snug">{scope}</div>
          {note && <div className="text-[10px] text-amber-700 mt-0.5 leading-snug">{note}</div>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <label
            className="relative w-6 h-6 rounded border border-slate-300 overflow-hidden cursor-pointer shrink-0 shadow-2xs"
            title={`Pick ${label} text color`}
            style={{
              background: isCustom
                ? customHex
                : 'conic-gradient(#e2e8f0 0 25%, #ffffff 0 50%, #e2e8f0 0 75%, #ffffff 0)',
              backgroundSize: isCustom ? undefined : '8px 8px',
            }}
          >
            <input
              type="color"
              value={pickerValue}
              aria-label={`${label} font color picker`}
              onChange={(e) => {
                const normalized = normalizeHexColor(e.target.value);
                if (normalized) onChangeHex(normalized);
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </label>
          <input
            type="text"
            value={draftHex}
            placeholder="Auto"
            maxLength={7}
            spellCheck={false}
            aria-label={`${label} hex color code`}
            onFocus={(e) => {
              setFocused(true);
              e.currentTarget.select();
            }}
            onChange={(e) => {
              const next = e.target.value;
              setDraftHex(next);
              const raw = next.trim();
              if (/^#?[0-9a-fA-F]{6}$/.test(raw)) {
                const normalized = normalizeHexColor(raw);
                if (normalized) onChangeHex(normalized);
              }
            }}
            onBlur={(e) => {
              setFocused(false);
              commitHex(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setDraftHex(customHex || '');
                setFocused(false);
                e.currentTarget.blur();
              }
            }}
            className="w-[70px] px-1.5 py-0.5 text-[11px] font-mono tabular-nums uppercase text-slate-900 placeholder:text-slate-400 placeholder:normal-case bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:border-slate-400"
            style={isCustom ? { borderColor: accentHex } : undefined}
          />
          <button
            type="button"
            disabled={!isCustom}
            onClick={onResetAuto}
            className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded transition-colors whitespace-nowrap shrink-0 ${
              isCustom
                ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 cursor-pointer'
                : 'text-slate-300 cursor-default'
            }`}
          >
            Auto
          </button>
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        {CARD_TEXT_COLOR_PRESETS.map((swatch) => {
          const active = customHex?.toUpperCase() === swatch.hex.toUpperCase();
          return (
            <button
              key={swatch.hex}
              type="button"
              title={`${label}: ${swatch.label} (${swatch.hex})`}
              aria-label={`Set ${label} color to ${swatch.label}`}
              onClick={() => onChangeHex(swatch.hex)}
              className={`w-5 h-5 rounded-full border transition-transform cursor-pointer hover:scale-110 ${
                active ? 'ring-2 ring-offset-1 border-transparent scale-105' : 'border-slate-300'
              }`}
              style={{
                backgroundColor: swatch.hex,
                ...(active ? { ['--tw-ring-color' as string]: accentHex } : {}),
              }}
            />
          );
        })}
      </div>
    </div>
  );
};

interface TemplateThumbCardProps {
  name: string;
  subtitle: string;
  active: boolean;
  ringColor: string;
  card: BusinessCardDraft;
  firm: FirmConfig;
  onSelect: () => void;
}

const TemplateThumbCard: React.FC<TemplateThumbCardProps> = ({
  name,
  subtitle,
  active,
  ringColor,
  card,
  firm,
  onSelect,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.32);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const recalc = () => {
      if (el.clientWidth > 0) {
        setScale(el.clientWidth / CARD_RENDER_WIDTH);
      }
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`text-left rounded-lg border overflow-hidden transition-all cursor-pointer flex flex-col bg-white ${
        active
          ? 'ring-2 ring-offset-1 border-transparent shadow-sm'
          : 'border-slate-200 hover:border-slate-300'
      }`}
      style={active ? { ['--tw-ring-color' as string]: ringColor } : undefined}
    >
      <div
        ref={wrapRef}
        className="relative w-full aspect-[504/288] overflow-hidden bg-slate-100 pointer-events-none shrink-0"
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            width: `${CARD_RENDER_WIDTH}px`,
            height: `${CARD_RENDER_HEIGHT}px`,
            transform: `scale(${scale})`,
          }}
        >
          <BusinessCardFace card={card} firm={firm} side="front" />
        </div>
      </div>
      <div className="px-2 py-1.5 bg-white flex-1 min-w-0">
        <div className="text-[11px] font-semibold text-slate-900 leading-tight break-words">
          {name}
        </div>
        <div className="text-[9.5px] text-slate-500 leading-snug mt-0.5 break-words">
          {subtitle}
        </div>
      </div>
    </button>
  );
};

export const BusinessCardsView: React.FC<BusinessCardsViewProps> = ({
  firm,
  profile,
  customers = [],
  draft,
  savedCards,
  isSaving,
  isExporting,
  frontExportRef,
  backExportRef,
  sheetFrontExportRef,
  sheetBackExportRef,
  onChangeDraft,
  onNewCard,
  onResetServices,
  onSaveCard,
  onOpenSavedCard,
  onDuplicateSavedCard,
  onDeleteSavedCard,
  onDownloadPng,
  onDownloadSinglePdf,
  onShareWhatsApp,
  onExportSheet25Pdf,
  onPrintSheet25,
  onNotify,
  onShowWhatsAppBanner,
}) => {
  const [studioView, setStudioView] = useState<'cards' | 'envelopes'>('cards');
  const [pane, setPane] = useState<CardEditorPane>('design');
  const [mobileMode, setMobileMode] = useState<'edit' | 'preview'>('edit');
  const cardSideMode: CardLayoutMode =
    draft.cardSideMode === 'front-only' ? 'front-only' : 'front-back';
  const [sideView, setSideView] = useState<CardSideView>(
    cardSideMode === 'front-only' ? 'front' : 'both'
  );
  const [sheetModalOpen, setSheetModalOpen] = useState(false);
  const [orientation, setOrientation] = useState<CardPrintOrientation>('landscape-18x12');
  const [cutGuide, setCutGuide] = useState<CardCutGuideMode>('tight-grid');
  const [sideMode, setSideMode] = useState<CardSheetSideMode>(
    cardSideMode === 'front-only' ? 'front' : 'duplex'
  );

  // Keep preview tabs and 12x18 print sheet defaults aligned whenever layout mode switches
  useEffect(() => {
    if (cardSideMode === 'front-only') {
      setSideView('front');
      setSideMode('front');
    } else {
      setSideView((prev) => (prev === 'front' ? 'both' : prev));
      setSideMode((prev) => (prev === 'front' ? 'duplex' : prev));
    }
  }, [cardSideMode]);

  const setCardLayoutMode = (mode: CardLayoutMode) => {
    onChangeDraft({ ...draft, cardSideMode: mode });
  };
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);
  const [dragMode, setDragMode] = useState(false);

  const previewAreaRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (studioView !== 'cards') return;
    const el = previewAreaRef.current;
    if (!el) return;
    const recalc = () => {
      const w = el.clientWidth - 36;
      const targetScale = Math.min(1.06, Math.max(0.56, w / CARD_RENDER_WIDTH));
      setPreviewScale(targetScale);
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sideView, mobileMode, studioView]);

  const updateField = <K extends keyof BusinessCardDraft>(
    key: K,
    value: BusinessCardDraft[K]
  ) => {
    onChangeDraft({ ...draft, [key]: value });
  };

  const styleCfg = normalizeCardStyleConfig(draft.styleConfig);
  const autoLineSizes = getCardLineAutoDefaults(draft.templateId, styleCfg);
  const customLineCount = styleCfg.lineSizesPx ? Object.keys(styleCfg.lineSizesPx).length : 0;
  const hasLegacyScaleOverrides =
    styleCfg.titleScale !== 1 ||
    styleCfg.nameScale !== 1 ||
    styleCfg.contactScale !== 1 ||
    styleCfg.servicesScale !== 1;
  const updateStyle = (patch: Partial<CardStyleConfig>) => {
    onChangeDraft({
      ...draft,
      styleConfig: normalizeCardStyleConfig({ ...styleCfg, ...patch }),
    });
  };
  const updateLineSize = (key: CardLineSizeKey, px: number | undefined) => {
    const nextLineSizes = { ...(styleCfg.lineSizesPx || {}) };
    if (px === undefined) {
      delete nextLineSizes[key];
    } else {
      const snapped = clampHalfPx(px);
      if (snapped !== undefined) {
        nextLineSizes[key] = snapped;
      }
    }
    updateStyle({
      lineSizesPx: Object.keys(nextLineSizes).length > 0 ? nextLineSizes : undefined,
    });
  };
  const resetAllLineSizes = () => {
    updateStyle({
      titleScale: 1,
      nameScale: 1,
      contactScale: 1,
      servicesScale: 1,
      lineSizesPx: undefined,
    });
  };
  const customColorCount = styleCfg.textColors ? Object.keys(styleCfg.textColors).length : 0;
  const hasColorOverrides = customColorCount > 0 || styleCfg.matchIconsToText === true;
  const activeTemplateOption = BUSINESS_CARD_TEMPLATES.find((t) => t.id === draft.templateId);
  const isDcgArtworkActive =
    firm.id === 'dcg' && isDefaultDcgName(draft.businessName || firm.upperName);
  const fallbackPickerHex = activeTemplateOption?.usesDarkFront ? '#FFFFFF' : '#0F172A';
  const updateTextColor = (key: CardTextColorKey, hex: string | undefined) => {
    const nextColors = { ...(styleCfg.textColors || {}) };
    if (!hex) {
      delete nextColors[key];
    } else {
      const normalized = normalizeHexColor(hex);
      if (normalized) nextColors[key] = normalized;
    }
    updateStyle({
      textColors: Object.keys(nextColors).length > 0 ? nextColors : undefined,
    });
  };
  const resetAllTextColors = () => {
    updateStyle({
      textColors: undefined,
      matchIconsToText: undefined,
    });
  };
  const autoSpacingDefaults = getCardSpacingAutoDefaults(draft.templateId);
  const customContainerScaleCount =
    (styleCfg.containerScales ? Object.keys(styleCfg.containerScales).length : 0) +
    (Math.abs(styleCfg.qrSizeScale - 1) >= 0.005 ? 1 : 0);
  const customSpacingCount = styleCfg.spacing ? Object.keys(styleCfg.spacing).length : 0;

  const updateContainerScale = (key: CardContainerScaleKey, val: number | undefined) => {
    const nextScales = { ...(styleCfg.containerScales || {}) };
    if (val === undefined || Math.abs(val - 1) < 0.005) {
      delete nextScales[key];
    } else {
      nextScales[key] = Math.round(val * 100) / 100;
    }
    updateStyle({
      containerScales: Object.keys(nextScales).length > 0 ? nextScales : undefined,
    });
  };
  const resetAllContainerScales = () => {
    updateStyle({
      containerScales: undefined,
      qrSizeScale: 1,
    });
  };
  const updateSpacing = (key: CardSpacingKey, px: number | undefined) => {
    const nextSpacing = { ...(styleCfg.spacing || {}) };
    if (px === undefined) {
      delete nextSpacing[key];
    } else {
      const { min, max } = CARD_SPACING_BOUNDS[key];
      nextSpacing[key] = Math.round(Math.min(max, Math.max(min, px)) * 2) / 2;
    }
    updateStyle({
      spacing: Object.keys(nextSpacing).length > 0 ? nextSpacing : undefined,
    });
  };
  const resetAllSpacing = () => {
    updateStyle({ spacing: undefined });
  };

  const resetStyle = () => {
    onChangeDraft({
      ...draft,
      styleConfig: { ...DEFAULT_CARD_STYLE_CONFIG },
    });
  };
  const classicTemplates = BUSINESS_CARD_TEMPLATES.filter(
    (t) => t.category !== 'gradient' && t.category !== 'luxury'
  );
  const gradientTemplates = BUSINESS_CARD_TEMPLATES.filter((t) => t.category === 'gradient');
  const luxuryTemplates = BUSINESS_CARD_TEMPLATES.filter((t) => t.category === 'luxury');

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { dataUrl } = await compressCardPhotoImage(file, {
        maxW: 680,
        maxH: 480,
        transparentBg: false,
      });
      onChangeDraft({
        ...draft,
        useCustomPhoto: true,
        showPhotos: true,
        customPhotoDataUrl: dataUrl,
      });
      onNotify('Custom photo added to card');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load photo.', 'error');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const { dataUrl } = await compressCardPhotoImage(file, {
        maxW: 320,
        maxH: 320,
        transparentBg: true,
      });
      onChangeDraft({
        ...draft,
        showLogo: true,
        customLogoDataUrl: dataUrl,
      });
      onNotify('Custom logo updated');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load logo.', 'error');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const updateService = (idx: number, val: string) => {
    const next = [...(draft.services || [])];
    next[idx] = val;
    updateField('services', next);
  };

  const addService = () => {
    if ((draft.services || []).length >= 6) return;
    updateField('services', [...(draft.services || []), '']);
  };

  const removeService = (idx: number) => {
    updateField(
      'services',
      (draft.services || []).filter((_, i) => i !== idx)
    );
  };

  const activeSideForSingleAction: 'front' | 'back' = sideView === 'back' ? 'back' : 'front';

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden print:overflow-visible bg-[#f4f7fa]">
      {/* Sub-view Bar: Visiting Cards vs Envelope Studio */}
      <div className="no-print bg-white border-b border-slate-200 shrink-0">
        <div className="max-w-[1380px] mx-auto w-full px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setStudioView('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                studioView === 'cards'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              Visiting Cards
            </button>
            <button
              type="button"
              onClick={() => setStudioView('envelopes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                studioView === 'envelopes'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              Envelope Studio
            </button>
          </div>

          <div className="hidden sm:block text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
            {studioView === 'envelopes'
              ? 'DL · C5 · C4 · C6 · #10 Direct Print'
              : '3.5 × 2.0 in & 12 × 18" 25-Up Press Sheet'}
          </div>
        </div>
      </div>

      {studioView === 'envelopes' ? (
        <EnvelopeStudioView
          firm={firm}
          profile={profile}
          customers={customers}
          onNotify={onNotify}
          onShowWhatsAppBanner={onShowWhatsAppBanner}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden lg:px-6 lg:py-4">
          <div className="flex-1 flex flex-col lg:grid lg:grid-cols-2 min-h-0 w-full lg:max-w-[1380px] lg:mx-auto lg:h-full lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_12px_32px_-20px_rgba(15,23,42,0.22)] lg:overflow-hidden">
        {/* Mobile Edit / Preview Switch */}
        <div className="lg:hidden px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-center shrink-0">
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => setMobileMode('edit')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mobileMode === 'edit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Customize
            </button>
            <button
              type="button"
              onClick={() => setMobileMode('preview')}
              className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                mobileMode === 'preview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Preview &amp; Print
            </button>
          </div>
        </div>

        {/* Left Editor Panel */}
        <aside
          className={`${
            mobileMode === 'edit' ? 'flex' : 'hidden lg:flex'
          } flex-col min-h-0 lg:h-full bg-white border-r border-slate-200 overflow-hidden`}
        >
        {/* Editor Pane Tabs */}
        <div className="px-3 pt-2.5 border-b border-slate-200 shrink-0">
          <SwipeCarousel
            contentClassName="flex items-center gap-1"
            fadeColor="#ffffff"
            fadeWidth={18}
            ariaLabel="Card editor sections"
          >
            {(
              [
                { id: 'design', label: 'Design' },
                { id: 'layout', label: 'Font & Layout' },
                { id: 'details', label: 'Details' },
                { id: 'services', label: 'Services' },
                { id: 'saved', label: `Saved (${savedCards.length})` },
              ] as const
            ).map((t) => {
              const active = pane === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPane(t.id)}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                  style={active ? { borderBottomColor: firm.accentHex, color: firm.accentHex } : undefined}
                >
                  {t.label}
                </button>
              );
            })}
          </SwipeCarousel>
        </div>

        {/* Pane Content */}
        <div className="flex-1 overflow-y-auto clean-scroll p-4 space-y-5">
          {pane === 'design' && (
            <>
              {/* Card Sides Mode: Front Only vs Front & Back */}
              <div>
                <div className="text-xs font-semibold text-slate-800 mb-2">Card Layout</div>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setCardLayoutMode('front-only')}
                    className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      cardSideMode === 'front-only'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Front Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardLayoutMode('front-back')}
                    className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      cardSideMode === 'front-back'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Front &amp; Back
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                  {cardSideMode === 'front-only'
                    ? 'All business details, contact info, and services fit cleanly on one front card.'
                    : 'Identity and contact details on Front; Services and photo gallery on Back.'}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Card Style ({BUSINESS_CARD_TEMPLATES.length} Templates)
                  </span>
                  <button
                    type="button"
                    onClick={onNewCard}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> New Card
                  </button>
                </div>

                <div className="space-y-4">
                  {(
                    [
                      { title: `Classic & Executive (${classicTemplates.length})`, items: classicTemplates },
                      { title: `Stylish Gradients (${gradientTemplates.length})`, items: gradientTemplates },
                      { title: `Luxury & Modern (${luxuryTemplates.length})`, items: luxuryTemplates },
                    ] as const
                  ).map((group) => (
                    <div key={group.title}>
                      <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500 mb-1.5">
                        {group.title}
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                        {group.items.map((tpl) => (
                          <TemplateThumbCard
                            key={tpl.id}
                            name={tpl.name}
                            subtitle={tpl.subtitle}
                            active={draft.templateId === tpl.id}
                            ringColor={draft.accentColor || firm.accentHex}
                            card={{ ...draft, templateId: tpl.id }}
                            firm={firm}
                            onSelect={() => updateField('templateId', tpl.id)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Accent Color */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">Accent Color</span>
                  <span className="text-[11px] font-mono text-slate-500 uppercase tabular-nums">
                    {draft.accentColor}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {CARD_ACCENT_PRESETS.map((c) => {
                    const active = draft.accentColor.toUpperCase() === c.hex.toUpperCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() => updateField('accentColor', c.hex)}
                        className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                          active ? 'ring-2 ring-offset-2 ring-slate-800 scale-105' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={`Accent ${c.label}`}
                      />
                    );
                  })}
                  <label className="w-7 h-7 rounded-full border border-slate-300 overflow-hidden cursor-pointer flex items-center justify-center bg-white" title="Custom color">
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(draft.accentColor) ? draft.accentColor : firm.accentHex}
                      onChange={(e) => updateField('accentColor', e.target.value.toUpperCase())}
                      className="w-10 h-10 -m-2 cursor-pointer border-0"
                    />
                  </label>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2 pt-1 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-800 pt-2">Display Options</div>
                {(
                  [
                    { key: 'showLogo', label: 'Show Firm Logo' },
                    { key: 'showPhotos', label: 'Show Service / Custom Photos' },
                    { key: 'showQr', label: 'Include Scannable Contact QR (vCard)' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
                  >
                    <span className="text-xs text-slate-700">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={draft[item.key]}
                      onChange={(e) => updateField(item.key, e.target.checked)}
                      className="w-4 h-4 rounded accent-slate-900 cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              {/* Custom Photo & Logo Uploads */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-800">Photos &amp; Logo</div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Card Background / Shop Photo</span>
                    {draft.customPhotoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraft({
                            ...draft,
                            useCustomPhoto: false,
                            customPhotoDataUrl: '',
                          })
                        }
                        className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Use Firm Photos
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      Upload Photo
                    </button>
                    <span className="text-[10.5px] text-slate-500">
                      {draft.useCustomPhoto && draft.customPhotoDataUrl
                        ? 'Custom photo active'
                        : `Using ${firm.shortName} service photos`}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Custom Logo Override</span>
                    {draft.customLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('customLogoDataUrl', '')}
                        className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Reset Logo
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Upload Logo
                    </button>
                    <span className="text-[10.5px] text-slate-500">PNG, JPG, or WebP</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {pane === 'layout' && (
            <div className="space-y-5">
              {/* Top reset row */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Typography, Containers &amp; Layout</div>
                  <div className="text-[11px] text-slate-500">
                    Fonts, sizes, container scales, spacing, and X/Y placement
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDefaultCardStyle(styleCfg)}
                  onClick={resetStyle}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" /> Reset All
                </button>
              </div>

              {/* Font Family Selector */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Type className="w-3.5 h-3.5 text-slate-500" />
                  <span>Font Family</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CARD_FONT_OPTIONS.map((font) => {
                    const active = styleCfg.fontFamily === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => updateStyle({ fontFamily: font.id })}
                        className={`text-left px-2.5 py-2 rounded-lg border transition-all cursor-pointer ${
                          active
                            ? 'bg-slate-50 border-transparent ring-2 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                        style={
                          active
                            ? { ['--tw-ring-color' as string]: draft.accentColor || firm.accentHex }
                            : undefined
                        }
                      >
                        <div
                          className="text-[12.5px] font-bold text-slate-900 truncate leading-tight"
                          style={{ fontFamily: font.cssFamily }}
                        >
                          {font.label}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          {font.category}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-line Text Sizes (px) */}
              <div className="space-y-3.5 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-semibold text-slate-800">Text Sizes (px)</span>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">
                      5–44 px · 0.5 step
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={customLineCount === 0 && !hasLegacyScaleOverrides}
                    onClick={resetAllLineSizes}
                    className={`text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      customLineCount > 0 || hasLegacyScaleOverrides
                        ? 'text-slate-600 hover:text-slate-950 cursor-pointer'
                        : 'text-slate-300 cursor-default'
                    }`}
                  >
                    Reset all to Auto
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {CARD_LINE_SIZE_GROUPS.map((group) => (
                    <div key={group.title} className="py-2.5 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="text-[10.5px] font-semibold text-slate-500 tracking-wide">
                        {group.title}
                      </div>
                      <div className="space-y-2.5">
                        {group.items.map((item) => (
                          <CardLineSizeRow
                            key={item.key}
                            label={item.label}
                            customPx={styleCfg.lineSizesPx?.[item.key]}
                            autoPx={autoLineSizes[item.key]}
                            accentHex={draft.accentColor || firm.accentHex}
                            onChangePx={(px) => updateLineSize(item.key, px)}
                            onResetAuto={() => updateLineSize(item.key, undefined)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section Font Colors */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Font Colors</span>
                  <button
                    type="button"
                    disabled={!hasColorOverrides}
                    onClick={resetAllTextColors}
                    className={`text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      hasColorOverrides
                        ? 'text-slate-600 hover:text-slate-950 cursor-pointer'
                        : 'text-slate-300 cursor-default'
                    }`}
                  >
                    Reset all to Auto
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {CARD_TEXT_COLOR_SECTIONS.map((sec) => (
                    <div key={sec.key} className="py-2.5 first:pt-0 last:pb-0">
                      <CardTextColorRow
                        label={sec.label}
                        scope={sec.scope}
                        note={
                          sec.key === 'brandColor' && isDcgArtworkActive
                            ? 'Logo artwork keeps original colors; Tagline uses this color.'
                            : undefined
                        }
                        customHex={styleCfg.textColors?.[sec.key]}
                        fallbackPickerHex={
                          sec.key === 'backColor' ? '#FFFFFF' : fallbackPickerHex
                        }
                        accentHex={draft.accentColor || firm.accentHex}
                        onChangeHex={(hex) => updateTextColor(sec.key, hex)}
                        onResetAuto={() => updateTextColor(sec.key, undefined)}
                      />
                    </div>
                  ))}
                </div>

                <label className="flex items-start justify-between gap-3 pt-2.5 border-t border-slate-100 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-slate-800">
                      Match icons to text color
                    </div>
                    <div className="text-[10px] text-slate-500 leading-snug">
                      Off keeps template accent icons. On matches Contact &amp; Back icons to your custom colors.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={styleCfg.matchIconsToText === true}
                    onClick={() =>
                      updateStyle({
                        matchIconsToText: styleCfg.matchIconsToText ? undefined : true,
                      })
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 ${
                      styleCfg.matchIconsToText ? '' : 'bg-slate-200'
                    }`}
                    style={
                      styleCfg.matchIconsToText
                        ? { backgroundColor: draft.accentColor || firm.accentHex }
                        : undefined
                    }
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                        styleCfg.matchIconsToText ? 'translate-x-[18px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                </label>
              </div>

              {/* Container Sizes (Logo, Photos, QR, Header, Services, Contacts) */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-semibold text-slate-800">Container Sizes</span>
                    <span className="text-[10.5px] text-slate-400">6 blocks</span>
                  </div>
                  <button
                    type="button"
                    disabled={customContainerScaleCount === 0}
                    onClick={resetAllContainerScales}
                    className={`text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      customContainerScaleCount > 0
                        ? 'text-slate-600 hover:text-slate-950 cursor-pointer'
                        : 'text-slate-300 cursor-default'
                    }`}
                  >
                    Reset all to Auto
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  <ContainerScaleRow
                    label="Logo"
                    hint="Emblem box"
                    valueScale={styleCfg.containerScales?.logoScale ?? 1}
                    min={CARD_CONTAINER_SCALE_BOUNDS.logoScale.min}
                    max={CARD_CONTAINER_SCALE_BOUNDS.logoScale.max}
                    step={CARD_CONTAINER_SCALE_BOUNDS.logoScale.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    hiddenAction={!draft.showLogo ? { onEnable: () => updateField('showLogo', true) } : undefined}
                    onChangeScale={(val) => updateContainerScale('logoScale', val)}
                    onResetAuto={() => updateContainerScale('logoScale', undefined)}
                  />
                  <ContainerScaleRow
                    label="Photos"
                    hint="Gallery & bands"
                    valueScale={styleCfg.containerScales?.photosScale ?? 1}
                    min={CARD_CONTAINER_SCALE_BOUNDS.photosScale.min}
                    max={CARD_CONTAINER_SCALE_BOUNDS.photosScale.max}
                    step={CARD_CONTAINER_SCALE_BOUNDS.photosScale.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    hiddenAction={!draft.showPhotos ? { onEnable: () => updateField('showPhotos', true) } : undefined}
                    onChangeScale={(val) => updateContainerScale('photosScale', val)}
                    onResetAuto={() => updateContainerScale('photosScale', undefined)}
                  />
                  <ContainerScaleRow
                    label="QR Code"
                    hint="Scan box"
                    valueScale={styleCfg.qrSizeScale}
                    min={0.55}
                    max={1.6}
                    step={0.05}
                    accentHex={draft.accentColor || firm.accentHex}
                    hiddenAction={!draft.showQr ? { onEnable: () => updateField('showQr', true) } : undefined}
                    onChangeScale={(val) => updateStyle({ qrSizeScale: val })}
                    onResetAuto={() => updateStyle({ qrSizeScale: 1 })}
                  />
                  <ContainerScaleRow
                    label="Header"
                    hint="Title & tagline"
                    valueScale={styleCfg.containerScales?.headerScale ?? 1}
                    min={CARD_CONTAINER_SCALE_BOUNDS.headerScale.min}
                    max={CARD_CONTAINER_SCALE_BOUNDS.headerScale.max}
                    step={CARD_CONTAINER_SCALE_BOUNDS.headerScale.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    onChangeScale={(val) => updateContainerScale('headerScale', val)}
                    onResetAuto={() => updateContainerScale('headerScale', undefined)}
                  />
                  <ContainerScaleRow
                    label="Services"
                    hint="Grid & pills"
                    valueScale={styleCfg.containerScales?.servicesBoxScale ?? 1}
                    min={CARD_CONTAINER_SCALE_BOUNDS.servicesBoxScale.min}
                    max={CARD_CONTAINER_SCALE_BOUNDS.servicesBoxScale.max}
                    step={CARD_CONTAINER_SCALE_BOUNDS.servicesBoxScale.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    onChangeScale={(val) => updateContainerScale('servicesBoxScale', val)}
                    onResetAuto={() => updateContainerScale('servicesBoxScale', undefined)}
                  />
                  <ContainerScaleRow
                    label="Contacts"
                    hint="Details & icons"
                    valueScale={styleCfg.containerScales?.contactsBoxScale ?? 1}
                    min={CARD_CONTAINER_SCALE_BOUNDS.contactsBoxScale.min}
                    max={CARD_CONTAINER_SCALE_BOUNDS.contactsBoxScale.max}
                    step={CARD_CONTAINER_SCALE_BOUNDS.contactsBoxScale.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    onChangeScale={(val) => updateContainerScale('contactsBoxScale', val)}
                    onResetAuto={() => updateContainerScale('contactsBoxScale', undefined)}
                  />
                </div>
              </div>

              {/* Spacing & Padding */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-semibold text-slate-800">Spacing &amp; Padding</span>
                    <span className="text-[10.5px] text-slate-400 tabular-nums">px · 0.5 step</span>
                  </div>
                  <button
                    type="button"
                    disabled={customSpacingCount === 0}
                    onClick={resetAllSpacing}
                    className={`text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      customSpacingCount > 0
                        ? 'text-slate-600 hover:text-slate-950 cursor-pointer'
                        : 'text-slate-300 cursor-default'
                    }`}
                  >
                    Reset all to Auto
                  </button>
                </div>

                <div className="space-y-2.5">
                  <CardLineSizeRow
                    label="Card Padding"
                    customPx={styleCfg.spacing?.cardPaddingPx}
                    autoPx={autoSpacingDefaults.cardPaddingPx}
                    min={CARD_SPACING_BOUNDS.cardPaddingPx.min}
                    max={CARD_SPACING_BOUNDS.cardPaddingPx.max}
                    step={CARD_SPACING_BOUNDS.cardPaddingPx.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    onChangePx={(px) => updateSpacing('cardPaddingPx', px)}
                    onResetAuto={() => updateSpacing('cardPaddingPx', undefined)}
                  />
                  <CardLineSizeRow
                    label="Section Gaps"
                    customPx={styleCfg.spacing?.sectionGapPx}
                    autoPx={autoSpacingDefaults.sectionGapPx}
                    min={CARD_SPACING_BOUNDS.sectionGapPx.min}
                    max={CARD_SPACING_BOUNDS.sectionGapPx.max}
                    step={CARD_SPACING_BOUNDS.sectionGapPx.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    onChangePx={(px) => updateSpacing('sectionGapPx', px)}
                    onResetAuto={() => updateSpacing('sectionGapPx', undefined)}
                  />
                  <CardLineSizeRow
                    label="Service Spacing"
                    customPx={styleCfg.spacing?.serviceGapPx}
                    autoPx={autoSpacingDefaults.serviceGapPx}
                    min={CARD_SPACING_BOUNDS.serviceGapPx.min}
                    max={CARD_SPACING_BOUNDS.serviceGapPx.max}
                    step={CARD_SPACING_BOUNDS.serviceGapPx.step}
                    accentHex={draft.accentColor || firm.accentHex}
                    onChangePx={(px) => updateSpacing('serviceGapPx', px)}
                    onResetAuto={() => updateSpacing('serviceGapPx', undefined)}
                  />
                </div>
              </div>

              {/* Position Adjusters */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">Position Adjuster</span>
                  <button
                    type="button"
                    onClick={() => setDragMode((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                      dragMode
                        ? 'text-white border-transparent'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                    style={
                      dragMode
                        ? { backgroundColor: draft.accentColor || firm.accentHex }
                        : undefined
                    }
                  >
                    <Move className="w-3 h-3" />
                    {dragMode ? 'Drag Active' : 'Drag on Card'}
                  </button>
                </div>
                {dragMode && (
                  <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 leading-snug">
                    Drag the highlighted brand header, contact block, or QR code directly on the front card preview.
                  </p>
                )}

                {(
                  [
                    {
                      title: 'Brand Header Position',
                      xKey: 'headerX' as const,
                      yKey: 'headerY' as const,
                      xMin: -120,
                      xMax: 120,
                      yMin: -80,
                      yMax: 80,
                    },
                    {
                      title: 'Name & Contact Position',
                      xKey: 'bodyX' as const,
                      yKey: 'bodyY' as const,
                      xMin: -120,
                      xMax: 120,
                      yMin: -80,
                      yMax: 80,
                    },
                    ...(draft.showQr
                      ? [
                          {
                            title: 'QR Code Position',
                            xKey: 'qrX' as const,
                            yKey: 'qrY' as const,
                            xMin: -140,
                            xMax: 140,
                            yMin: -100,
                            yMax: 100,
                          },
                        ]
                      : []),
                  ] as const
                ).map((grp) => {
                  const xVal = styleCfg[grp.xKey];
                  const yVal = styleCfg[grp.yKey];
                  const clamp = (v: number, mn: number, mx: number) => Math.min(mx, Math.max(mn, v));
                  return (
                    <div
                      key={grp.title}
                      className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-800">
                          {grp.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                            X:{xVal} Y:{yVal}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateStyle({ [grp.xKey]: 0, [grp.yKey]: 0 })}
                            className="text-[10.5px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            Center
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px] text-slate-600">
                            <span>X (Left/Right)</span>
                            <span className="font-mono tabular-nums">{xVal}px</span>
                          </div>
                          <input
                            type="range"
                            min={grp.xMin}
                            max={grp.xMax}
                            step={1}
                            value={xVal}
                            onChange={(e) => updateStyle({ [grp.xKey]: Number(e.target.value) })}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px] text-slate-600">
                            <span>Y (Up/Down)</span>
                            <span className="font-mono tabular-nums">{yVal}px</span>
                          </div>
                          <input
                            type="range"
                            min={grp.yMin}
                            max={grp.yMax}
                            step={1}
                            value={yVal}
                            onChange={(e) => updateStyle({ [grp.yKey]: Number(e.target.value) })}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-1 pt-0.5">
                        <button
                          type="button"
                          title="Move left 2px"
                          onClick={() => updateStyle({ [grp.xKey]: clamp(xVal - 2, grp.xMin, grp.xMax) })}
                          className="w-7 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Move up 2px"
                          onClick={() => updateStyle({ [grp.yKey]: clamp(yVal - 2, grp.yMin, grp.yMax) })}
                          className="w-7 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Move down 2px"
                          onClick={() => updateStyle({ [grp.yKey]: clamp(yVal + 2, grp.yMin, grp.yMax) })}
                          className="w-7 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Move right 2px"
                          onClick={() => updateStyle({ [grp.xKey]: clamp(xVal + 2, grp.xMin, grp.xMax) })}
                          className="w-7 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {pane === 'details' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Card Save Name
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={draft.label}
                  onChange={(e) => updateField('label', e.target.value)}
                  placeholder="e.g., Main Counter Card"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Business Name *
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={draft.businessName}
                  onChange={(e) => updateField('businessName', e.target.value)}
                  placeholder={firm.upperName}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={draft.tagline}
                  onChange={(e) => updateField('tagline', e.target.value)}
                  placeholder="Short tagline or specialty"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Proprietor Name
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={draft.proprietorName}
                    onChange={(e) => updateField('proprietorName', e.target.value)}
                    placeholder="Full name"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Role / Designation
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={draft.roleTitle}
                    onChange={(e) => updateField('roleTitle', e.target.value)}
                    placeholder="Proprietor"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={draft.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="+91 97067 60202"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Alternate Phone
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={draft.altPhone}
                    onChange={(e) => updateField('altPhone', e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  maxLength={120}
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder={firm.email}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Website / Social
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.website}
                    onChange={(e) => updateField('website', e.target.value)}
                    placeholder="www.yourfirm.com"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={draft.gstin}
                    onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
                    placeholder="18AAAAA0000A1Z5"
                    className="w-full px-3 py-2 text-xs font-mono uppercase rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                  />
                </div>
              </div>

              {(() => {
                const [addrLine1, addrLine2] = splitAddressLines(draft.address);
                return (
                  <div className="grid grid-cols-1 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Address Line 1
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={addrLine1}
                        onChange={(e) =>
                          updateField('address', joinAddressLines(e.target.value, addrLine2))
                        }
                        placeholder="Shop / street / locality"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Address Line 2 (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={119}
                        value={addrLine2}
                        onChange={(e) =>
                          updateField('address', joinAddressLines(addrLine1, e.target.value))
                        }
                        placeholder="City, state, PIN code"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                      />
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Back Side Heading
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={draft.backHeading}
                  onChange={(e) => updateField('backHeading', e.target.value)}
                  placeholder="Our Services"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                />
              </div>
            </div>
          )}

          {pane === 'services' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Services Listed on Card</div>
                  <div className="text-[11px] text-slate-500">Up to 6 concise items shown on the back side</div>
                </div>
                <button
                  type="button"
                  onClick={onResetServices}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>

              <div className="space-y-2">
                {(draft.services || []).map((svc, idx) => {
                  const Icon = getServiceIcon(svc);
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <span
                        className="w-8 h-8 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0"
                        style={{ color: firm.accentHex }}
                        title="Auto-matched service icon"
                      >
                        <Icon className="w-4 h-4" strokeWidth={2.1} />
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={svc}
                        onChange={(e) => updateService(idx, e.target.value)}
                        placeholder={`Service ${idx + 1}`}
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-600"
                      />
                      <button
                        type="button"
                        onClick={() => removeService(idx)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label={`Remove service ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {(draft.services || []).length < 6 && (
                <button
                  type="button"
                  onClick={addService}
                  className="w-full py-2 rounded-lg border border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-slate-400 hover:text-slate-900 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Service
                </button>
              )}

              <div className="pt-3 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-700 mb-2">
                  Built-in Firm Photos ({firm.name})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {firm.services.map((s, idx) => (
                    <div
                      key={`${s.label}-${idx}`}
                      className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50"
                    >
                      {s.img && (
                        <img
                          src={s.img}
                          alt={s.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-[56px] object-cover block"
                        />
                      )}
                      <div className="px-2 py-1 text-[10.5px] font-medium text-slate-700 truncate">
                        {s.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {pane === 'saved' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-800">
                  Saved Cards for {firm.name}
                </div>
                <button
                  type="button"
                  onClick={onNewCard}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> New
                </button>
              </div>

              {savedCards.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70">
                  <div className="text-xs font-semibold text-slate-700">No saved cards yet</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Customize a style and click Save Card to store it in {firm.name}&apos;s library.
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {savedCards.map((sc) => {
                    const isActive = draft.id === sc.id;
                    return (
                      <div
                        key={sc.id}
                        className={`rounded-lg border p-2.5 bg-white transition-colors ${
                          isActive ? 'border-slate-900 shadow-sm' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenSavedCard(sc)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {sc.label}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {sc.proprietorName || sc.businessName} ·{' '}
                              {BUSINESS_CARD_TEMPLATES.find((t) => t.id === sc.templateId)?.name ||
                                sc.templateId}
                            </div>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Duplicate card"
                              onClick={() => onDuplicateSavedCard(sc)}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete card"
                              onClick={() => void onDeleteSavedCard(sc)}
                              className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Save Footer */}
        <div className="p-3 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void onSaveCard()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
            style={{ backgroundColor: firm.accentHex }}
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {draft.id ? 'Update Card' : 'Save Card'}
          </button>
          <button
            type="button"
            onClick={() => setSheetModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            25-Up Sheet
          </button>
        </div>
      </aside>

      {/* Right Live Preview Canvas */}
      <section
        className={`${
          mobileMode === 'preview' ? 'flex' : 'hidden lg:flex'
        } flex-1 flex-col min-h-0 lg:h-full bg-[#E8EEF5] overflow-hidden`}
      >
        {/* Preview Action Toolbar */}
        <div className="min-h-[46px] px-3 sm:px-3.5 py-1.5 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center h-8 p-0.5 bg-slate-100 rounded-md border border-slate-200/80 shrink-0">
            {cardSideMode === 'front-only' ? (
              <button
                type="button"
                onClick={() => setCardLayoutMode('front-back')}
                className="h-full px-2.5 rounded text-xs font-semibold whitespace-nowrap bg-white text-slate-900 shadow-xs cursor-pointer"
                title="Switch to Front & Back"
              >
                Front Only
              </button>
            ) : (
              (
                [
                  { id: 'both', label: 'Both' },
                  { id: 'front', label: 'Front' },
                  { id: 'back', label: 'Back' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSideView(m.id)}
                  className={`h-full px-2.5 rounded text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    sideView === m.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))
            )}
          </div>

          <div
            className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar lg:overflow-visible justify-end"
            role="toolbar"
            aria-label="Card preview actions"
          >
            <button
              type="button"
              onClick={() => setDragMode((v) => !v)}
              title={dragMode ? 'Finish dragging elements on card' : 'Drag texts and QR directly on preview'}
              aria-pressed={dragMode}
              className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dragMode
                  ? 'border-transparent text-white shadow-xs'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              style={dragMode ? { backgroundColor: draft.accentColor || firm.accentHex } : undefined}
            >
              <Move className="w-3.5 h-3.5" />
              <span>{dragMode ? 'Dragging' : 'Drag'}</span>
            </button>

            <span
              className="hidden md:block h-4 w-px bg-slate-200 mx-0.5 shrink-0"
              aria-hidden="true"
            />

            <button
              type="button"
              disabled={isExporting}
              onClick={() => void onShareWhatsApp(activeSideForSingleAction)}
              title={`Share ${activeSideForSingleAction === 'back' ? 'Back' : 'Front'} card via WhatsApp`}
              aria-label={`Share ${activeSideForSingleAction === 'back' ? 'Back' : 'Front'} card via WhatsApp`}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() => void onDownloadPng(activeSideForSingleAction)}
              title={`Download PNG (${activeSideForSingleAction === 'back' ? 'Back' : 'Front'})`}
              className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() =>
                void onDownloadSinglePdf(
                  cardSideMode === 'front-only'
                    ? 'front'
                    : sideView === 'both'
                    ? 'duplex'
                    : sideView
                )
              }
              title="Download Card PDF"
              className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setSheetModalOpen(true)}
              title='18 × 12" Print Sheet (25 Cards)'
              className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-md text-xs font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: firm.accentHex }}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">25-Up Sheet</span>
              <span className="xl:hidden">25-Up</span>
            </button>
          </div>
        </div>

        {/* Live Card Canvas */}
        <div
          ref={previewAreaRef}
          className="flex-1 overflow-y-auto clean-scroll p-5 sm:p-8 flex flex-col items-center justify-center gap-7"
        >
          {(sideView === 'front' || sideView === 'both') && (
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                {cardSideMode === 'front-only'
                  ? 'Single-Side Card (All Details) · 3.5 × 2.0 in'
                  : 'Front Side · 3.5 × 2.0 in'}
              </div>
              <div
                style={{
                  width: `${CARD_RENDER_WIDTH * previewScale}px`,
                  height: `${CARD_RENDER_HEIGHT * previewScale}px`,
                }}
                className="relative"
              >
                <div
                  className="origin-top-left rounded-[10px] overflow-hidden shadow-[0_18px_42px_-16px_rgba(15,23,42,0.34)] ring-1 ring-slate-200/90"
                  style={{
                    width: `${CARD_RENDER_WIDTH}px`,
                    height: `${CARD_RENDER_HEIGHT}px`,
                    transform: `scale(${previewScale})`,
                  }}
                >
                  <BusinessCardFace
                    card={draft}
                    firm={firm}
                    side="front"
                    interactiveDrag={dragMode}
                    dragScale={previewScale}
                    onStyleDrag={updateStyle}
                  />
                </div>
              </div>
            </div>
          )}

          {cardSideMode === 'front-back' && (sideView === 'back' || sideView === 'both') && (
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Back Side · Services &amp; Contact
              </div>
              <div
                style={{
                  width: `${CARD_RENDER_WIDTH * previewScale}px`,
                  height: `${CARD_RENDER_HEIGHT * previewScale}px`,
                }}
                className="relative"
              >
                <div
                  className="origin-top-left rounded-[10px] overflow-hidden shadow-[0_18px_42px_-16px_rgba(15,23,42,0.34)] ring-1 ring-slate-200/90"
                  style={{
                    width: `${CARD_RENDER_WIDTH}px`,
                    height: `${CARD_RENDER_HEIGHT}px`,
                    transform: `scale(${previewScale})`,
                  }}
                >
                  <BusinessCardFace card={draft} firm={firm} side="back" />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
      </div>

      {/* Offscreen unscaled Front & Back nodes: 504x288 for single card PNG/PDF and 540x360 for corner-to-corner 25-up sheets */}
      <div
        className="no-print fixed -left-[14000px] top-0 pointer-events-none opacity-100"
        aria-hidden="true"
      >
        <BusinessCardFace card={draft} firm={firm} side="front" innerRef={frontExportRef} />
        <BusinessCardFace card={draft} firm={firm} side="back" innerRef={backExportRef} />
        <BusinessCardFace
          card={draft}
          firm={firm}
          side="front"
          widthPx={SHEET_CARD_RENDER_WIDTH}
          heightPx={SHEET_CARD_RENDER_HEIGHT}
          innerRef={sheetFrontExportRef}
        />
        <BusinessCardFace
          card={draft}
          firm={firm}
          side="back"
          widthPx={SHEET_CARD_RENDER_WIDTH}
          heightPx={SHEET_CARD_RENDER_HEIGHT}
          innerRef={sheetBackExportRef}
        />
      </div>

      {/* 12 × 18" 25-Up Print Sheet Modal */}
      <CardSheet25Modal
        open={sheetModalOpen}
        onClose={() => setSheetModalOpen(false)}
        card={draft}
        firm={firm}
        orientation={orientation}
        onOrientationChange={setOrientation}
        cutGuide={cutGuide}
        onCutGuideChange={setCutGuide}
        sideMode={sideMode}
        onSideModeChange={setSideMode}
        onDownloadPdf={() => onExportSheet25Pdf(orientation, cutGuide, sideMode)}
        onPrintSheet={() => onPrintSheet25(orientation, cutGuide, sideMode)}
        isBusy={isExporting}
      />
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Loader2, Printer, X } from 'lucide-react';
import {
  BusinessCardDraft,
  CardCutGuideMode,
  CardPrintOrientation,
  CardSheetSideMode,
} from '../types/billing';
import { FirmConfig } from '../lib/firms';
import {
  getSheet25Geometry,
  SHEET_CARD_RENDER_HEIGHT,
  SHEET_CARD_RENDER_WIDTH,
} from '../lib/cardExport';
import { BusinessCardFace } from './BusinessCardFace';

interface CardSheet25ModalProps {
  open: boolean;
  onClose: () => void;
  card: BusinessCardDraft;
  firm: FirmConfig;
  orientation: CardPrintOrientation;
  onOrientationChange: (v: CardPrintOrientation) => void;
  cutGuide: CardCutGuideMode;
  onCutGuideChange: (v: CardCutGuideMode) => void;
  sideMode: CardSheetSideMode;
  onSideModeChange: (v: CardSheetSideMode) => void;
  onDownloadPdf: () => Promise<void>;
  onPrintSheet: () => Promise<void>;
  isBusy: boolean;
}

export const CardSheet25Modal: React.FC<CardSheet25ModalProps> = ({
  open,
  onClose,
  card,
  firm,
  orientation,
  onOrientationChange,
  cutGuide,
  onCutGuideChange,
  sideMode,
  onSideModeChange,
  onDownloadPdf,
  onPrintSheet,
  isBusy,
}) => {
  const [previewFace, setPreviewFace] = useState<'front' | 'back'>('front');
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const [availWidth, setAvailWidth] = useState(720);

  useEffect(() => {
    if (!open) return;
    const el = previewWrapRef.current;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    if (!el) {
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
    const measure = () => {
      setAvailWidth(Math.max(240, el.clientWidth - 32));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      ro.disconnect();
    };
  }, [open, isBusy, onClose]);

  const geom = useMemo(
    () => getSheet25Geometry(orientation, cutGuide),
    [orientation, cutGuide]
  );

  if (!open) return null;

  const activeSide: 'front' | 'back' =
    sideMode === 'back' ? 'back' : sideMode === 'front' ? 'front' : previewFace;

  const targetMaxW = geom.isLandscape ? 720 : 460;
  const maxPreviewW = Math.min(targetMaxW, availWidth);
  const pxPerIn = maxPreviewW / geom.sheetW;
  const previewW = geom.sheetW * pxPerIn;
  const previewH = geom.sheetH * pxPerIn;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="18x12 inch corner-to-corner 25-card print sheet"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="w-full max-w-[1040px] max-h-[94vh] bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate">
              {geom.sheetW} × {geom.sheetH} inch Corner-to-Corner Print Sheet (25 Cards per Page)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {geom.sheetW} × {geom.sheetH} in · 5 × 5 grid · Card {geom.cardWBase.toFixed(1)} × {geom.cardHBase.toFixed(1)} in · 0 in margin · 450 DPI Press-Ready
              {sideMode === 'duplex' ? ' · 2 sheets (back mirrored for duplex flip)' : ' · 1 sheet'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isBusy) onClose();
            }}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
            aria-label="Close print sheet modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto clean-scroll grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)]">
          {/* Controls */}
          <div className="p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-slate-200 space-y-5 bg-slate-50/60">
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">Sides to Include</div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    { id: 'front', label: 'Front Only', meta: '1 sheet · 25 fronts' },
                    { id: 'back', label: 'Back Only', meta: '1 sheet · 25 backs' },
                    { id: 'duplex', label: 'Front & Back (Duplex)', meta: '2 sheets · mirrored backs' },
                  ] as const
                ).map((opt) => {
                  const active = sideMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSideModeChange(opt.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-white border-slate-900 text-slate-900 shadow-sm'
                          : 'bg-white/60 border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{opt.meta}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">Sheet Orientation</div>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => onOrientationChange('landscape-18x12')}
                  className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    orientation === 'landscape-18x12'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  18 × 12 in
                </button>
                <button
                  type="button"
                  onClick={() => onOrientationChange('portrait-12x18')}
                  className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    orientation === 'portrait-12x18'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  12 × 18 in
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">
                {orientation === 'landscape-18x12'
                  ? 'Cards placed corner-to-corner upright (5 across × 5 down).'
                  : 'Cards rotated 90° corner-to-corner for 12 × 18 in portrait feed.'}
              </p>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">Cut Guides (0 in Margin)</div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    {
                      id: 'tight-grid',
                      label: 'Corner-to-Corner Clean',
                      meta: 'No marks · 3.6 × 2.4 in zero-gap full page',
                    },
                    {
                      id: 'dashed-lines',
                      label: 'Edge-to-Edge + Cut Lines',
                      meta: 'Zero gap · subtle dashed seam guides',
                    },
                    {
                      id: 'crop-marks',
                      label: 'Edge-to-Edge + Seam Crosshairs',
                      meta: 'Zero gap · tiny interior guillotine ticks',
                    },
                  ] as const
                ).map((opt) => {
                  const active = cutGuide === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onCutGuideChange(opt.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-white border-slate-900 text-slate-900 shadow-sm'
                          : 'bg-white/60 border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{opt.meta}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed space-y-1">
              <div className="font-semibold text-slate-700">Print-shop tip (450 DPI)</div>
              <div>
                Exported at exact <strong>450 DPI</strong> (1620 × 1080 px per card). Set scaling to <strong>100% / Actual Size</strong> and borderless paper margins to <strong>0</strong> on 300 GSM {geom.sheetW} × {geom.sheetH} in art card stock.
              </div>
            </div>
          </div>

          {/* Live Sheet Preview */}
          <div
            ref={previewWrapRef}
            className="p-4 sm:p-6 bg-slate-100 flex flex-col items-center justify-center gap-4 overflow-auto"
          >
            {sideMode === 'duplex' && (
              <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewFace('front')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    previewFace === 'front' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sheet 1: Front
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFace('back')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    previewFace === 'back' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sheet 2: Back
                </button>
              </div>
            )}

            <div
              className="relative bg-white shadow-[0_12px_36px_-10px_rgba(15,23,42,0.28)] ring-1 ring-slate-200 shrink-0 overflow-hidden"
              style={{ width: `${previewW}px`, height: `${previewH}px` }}
            >
              {/* True 0-margin, 0-gap corner-to-corner 5×5 grid rendered at aspect-exact 540×360 */}
              {Array.from({ length: geom.rows }).map((_, r) =>
                Array.from({ length: geom.cols }).map((__, c) => {
                  const drawCol =
                    activeSide === 'back' && sideMode === 'duplex' ? geom.cols - 1 - c : c;
                  const x = drawCol * geom.cellW * pxPerIn;
                  const y = r * geom.cellH * pxPerIn;
                  const w = geom.cellW * pxPerIn;
                  const h = geom.cellH * pxPerIn;

                  const uniformScale = geom.isLandscape
                    ? w / SHEET_CARD_RENDER_WIDTH
                    : h / SHEET_CARD_RENDER_WIDTH;

                  return (
                    <div
                      key={`${r}-${c}`}
                      className="absolute overflow-hidden"
                      style={{
                        left: `${x}px`,
                        top: `${y}px`,
                        width: `${w}px`,
                        height: `${h}px`,
                      }}
                    >
                      <div
                        className="absolute left-1/2 top-1/2"
                        style={{
                          width: `${SHEET_CARD_RENDER_WIDTH}px`,
                          height: `${SHEET_CARD_RENDER_HEIGHT}px`,
                          transform: geom.isLandscape
                            ? `translate(-50%, -50%) scale(${uniformScale})`
                            : `translate(-50%, -50%) rotate(90deg) scale(${uniformScale})`,
                          transformOrigin: 'center center',
                        }}
                      >
                        <BusinessCardFace
                          card={card}
                          firm={firm}
                          side={activeSide}
                          widthPx={SHEET_CARD_RENDER_WIDTH}
                          heightPx={SHEET_CARD_RENDER_HEIGHT}
                        />
                      </div>
                    </div>
                  );
                })
              )}

              {/* Subtle dashed cut guides along shared interior seams */}
              {cutGuide === 'dashed-lines' && (
                <>
                  {Array.from({ length: geom.cols - 1 }).map((_, idx) => (
                    <div
                      key={`gv-${idx}`}
                      className="absolute top-0 bottom-0 pointer-events-none"
                      style={{
                        left: `${(idx + 1) * geom.cellW * pxPerIn}px`,
                        borderLeft: '0.8px dashed rgba(148,163,184,0.85)',
                      }}
                    />
                  ))}
                  {Array.from({ length: geom.rows - 1 }).map((_, idx) => (
                    <div
                      key={`gh-${idx}`}
                      className="absolute left-0 right-0 pointer-events-none"
                      style={{
                        top: `${(idx + 1) * geom.cellH * pxPerIn}px`,
                        borderTop: '0.8px dashed rgba(148,163,184,0.85)',
                      }}
                    />
                  ))}
                </>
              )}

              {/* Subtle interior intersection crosshairs */}
              {cutGuide === 'crop-marks' &&
                Array.from({ length: geom.rows - 1 }).map((_, rIdx) =>
                  Array.from({ length: geom.cols - 1 }).map((__, cIdx) => {
                    const ix = (cIdx + 1) * geom.cellW * pxPerIn;
                    const iy = (rIdx + 1) * geom.cellH * pxPerIn;
                    return (
                      <React.Fragment key={`cx-${rIdx}-${cIdx}`}>
                        <span
                          className="absolute pointer-events-none bg-slate-400/90"
                          style={{ left: `${ix - 4}px`, top: `${iy}px`, width: '8px', height: '1px' }}
                        />
                        <span
                          className="absolute pointer-events-none bg-slate-400/90"
                          style={{ left: `${ix}px`, top: `${iy - 4}px`, width: '1px', height: '8px' }}
                        />
                      </React.Fragment>
                    );
                  })
                )}
            </div>

            <div className="text-[11px] text-slate-500 tabular-nums text-center">
              Corner-to-corner full sheet · 0.00 in margins · 0.00 in spacing · 25 identical cards ({geom.cardWBase.toFixed(1)} × {geom.cardHBase.toFixed(1)} in each)
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!isBusy) onClose();
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onPrintSheet()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
            Print {geom.sheetW} × {geom.sheetH}&quot; Sheet
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
            style={{ backgroundColor: firm.accentHex }}
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download {geom.sheetW} × {geom.sheetH}&quot; PDF
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Download,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { BusinessProfile, SavedCustomer } from '../types/billing';
import { FirmConfig } from '../lib/firms';
import { joinAddressLines, splitAddressLines } from '../lib/addressLines';
import {
  DELIVERY_TAG_PRESETS,
  ENVELOPE_ACCENT_PRESETS,
  ENVELOPE_SIZE_LIST,
  ENVELOPE_SIZES,
  ENVELOPE_TEMPLATES,
  EnvelopeDraft,
  EnvelopeTemplateId,
  SALUTATION_PRESETS,
  SavedEnvelopePreset,
  createDefaultEnvelopeDraft,
  loadEnvelopeDraft,
  loadSavedEnvelopes,
  persistSavedEnvelopes,
  saveEnvelopeDraft,
  syncSenderFromProfile,
} from '../lib/envelopeConfig';
import {
  downloadEnvelopePng,
  exportEnvelopePdf,
  printEnvelopeDirectly,
  shareEnvelopeViaWhatsApp,
} from '../lib/envelopeExport';
import { EnvelopeCanvas } from './EnvelopeCanvas';

interface EnvelopeStudioViewProps {
  firm: FirmConfig;
  profile?: BusinessProfile;
  customers?: SavedCustomer[];
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onShowWhatsAppBanner?: (banner: { billNumber: string; url: string; filename: string }) => void;
}

type StudioTab = 'template' | 'recipient' | 'sender' | 'saved';

function TemplateMiniGlyph({
  id,
  accent,
  active,
}: {
  id: EnvelopeTemplateId;
  accent: string;
  active: boolean;
}) {
  const stroke = active ? accent : '#94a3b8';
  return (
    <div
      className="w-11 h-7 rounded-[3px] border bg-white relative overflow-hidden shrink-0"
      style={{ borderColor: active ? accent : '#cbd5e1' }}
      aria-hidden="true"
    >
      {id === 'corporate-band' && (
        <>
          <div className="h-[3px] w-full" style={{ backgroundColor: stroke }} />
          <div className="absolute left-1.5 top-1.5 w-4 h-[2px] rounded-full bg-slate-300" />
          <div
            className="absolute left-4 top-3 w-5 h-2 rounded-[1px] border"
            style={{ borderColor: stroke }}
          />
          <div className="absolute bottom-0 left-0 right-0 h-[2px]" style={{ backgroundColor: stroke }} />
        </>
      )}
      {id === 'executive-diagonal' && (
        <>
          <div
            className="absolute top-0 left-0 w-5 h-3 opacity-25"
            style={{ backgroundColor: stroke, clipPath: 'polygon(0 0, 100% 0, 60% 100%, 0 100%)' }}
          />
          <div
            className="absolute bottom-0 right-0 w-6 h-2.5"
            style={{ backgroundColor: stroke, clipPath: 'polygon(35% 0, 100% 0, 100% 100%, 0 100%)' }}
          />
          <div className="absolute left-4 top-2.5 w-5 h-2 rounded-[1px] border border-slate-300" />
        </>
      )}
      {id === 'classic-formal' && (
        <div
          className="absolute inset-[2px] border"
          style={{ borderColor: stroke }}
        >
          <div className="absolute left-1 top-1 w-3.5 h-[2px] bg-slate-300" />
          <div className="absolute left-2.5 top-2.5 w-5 h-2 border border-slate-300" />
        </div>
      )}
      {id === 'minimal-crisp' && (
        <>
          <div
            className="absolute left-1.5 top-1.5 w-[2px] h-2"
            style={{ backgroundColor: stroke }}
          />
          <div className="absolute left-2.5 top-1.5 w-3.5 h-[2px] bg-slate-300" />
          <div className="absolute left-4 top-3.5 w-5 h-2 bg-slate-200/80" />
        </>
      )}
      {id === 'window-aligned' && (
        <>
          <div className="h-[2px] w-full" style={{ backgroundColor: stroke }} />
          <div className="absolute left-1.5 top-1 w-4 h-[2px] bg-slate-300" />
          <div
            className="absolute left-1.5 bottom-1.5 w-5 h-2.5 rounded-[1px] border border-dashed"
            style={{ borderColor: stroke }}
          />
        </>
      )}
      {id === 'studio-showcase' && (
        <>
          <div className="h-2.5 w-full" style={{ backgroundColor: '#0f172a' }} />
          <div className="h-[1.5px] w-full" style={{ backgroundColor: stroke }} />
          <div className="absolute left-4 bottom-1.5 w-5 h-2 border border-slate-300" />
        </>
      )}
    </div>
  );
}

export const EnvelopeStudioView: React.FC<EnvelopeStudioViewProps> = ({
  firm,
  profile,
  customers = [],
  onNotify,
  onShowWhatsAppBanner,
}) => {
  const defaultDraft = useMemo(
    () => createDefaultEnvelopeDraft(profile, firm),
    [profile, firm]
  );

  const [draft, setDraft] = useState<EnvelopeDraft>(() =>
    loadEnvelopeDraft(firm.id, defaultDraft)
  );
  const [savedPresets, setSavedPresets] = useState<SavedEnvelopePreset[]>(() =>
    loadSavedEnvelopes(firm.id, defaultDraft)
  );

  // Track active firm id so switching firms swaps isolated local draft & presets cleanly
  const prevFirmIdRef = useRef(firm.id);
  useEffect(() => {
    if (prevFirmIdRef.current !== firm.id) {
      prevFirmIdRef.current = firm.id;
      const fallback = createDefaultEnvelopeDraft(profile, firm);
      setDraft(loadEnvelopeDraft(firm.id, fallback));
      setSavedPresets(loadSavedEnvelopes(firm.id, fallback));
    }
  }, [firm, profile]);

  // Auto-save active firm's envelope draft cleanly in localStorage
  useEffect(() => {
    saveEnvelopeDraft(firm.id, draft);
  }, [firm.id, draft]);

  const [tab, setTab] = useState<StudioTab>('template');
  const [mobileMode, setMobileMode] = useState<'edit' | 'preview'>('edit');
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [customerQuery, setCustomerQuery] = useState<string>('');
  const [presetNameInput, setPresetNameInput] = useState<string>('');
  const [previewScale, setPreviewScale] = useState<number>(0.75);

  const previewAreaRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const presetInputRef = useRef<HTMLInputElement | null>(null);

  const activeSize = ENVELOPE_SIZES[draft.sizeId] || ENVELOPE_SIZES.dl;

  // Responsive fit scaling checking both width AND height so C4/C5/DL/#/C6 always fit completely
  useEffect(() => {
    const el = previewAreaRef.current;
    if (!el) return;
    const recalc = () => {
      const availW = Math.max(240, el.clientWidth - 40);
      const availH = Math.max(220, el.clientHeight - 72);
      const byWidth = availW / activeSize.widthPx;
      const byHeight = availH / activeSize.heightPx;
      const next = Math.min(1.0, Math.max(0.24, Math.min(byWidth, byHeight)));
      setPreviewScale(Number(next.toFixed(3)));
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeSize.widthPx, activeSize.heightPx, mobileMode]);

  const updateField = <K extends keyof EnvelopeDraft>(key: K, value: EnvelopeDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const [senderLine1, senderLine2] = splitAddressLines(draft.senderAddress);

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.gstin.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [customers, customerQuery]);

  const handleApplyCustomer = (custId: string) => {
    const selected = customers.find((c) => c.id === custId);
    if (!selected) return;
    setDraft((prev) => ({
      ...prev,
      recipientName: selected.name,
      recipientPhone: selected.phone || prev.recipientPhone,
      referenceNote: selected.gstin ? `GSTIN: ${selected.gstin}` : prev.referenceNote,
    }));
    onNotify(`Filled recipient "${selected.name}"`);
  };

  const handleSyncFirmInfo = () => {
    setDraft((prev) => syncSenderFromProfile(prev, profile, firm));
    onNotify('Sender synced from Firm Settings');
  };

  const handleResetDraft = () => {
    const fresh = createDefaultEnvelopeDraft(profile, firm);
    setDraft(fresh);
    onNotify('Envelope reset to firm default', 'info');
  };

  const handleSavePreset = () => {
    const cleanName =
      presetNameInput.trim() ||
      draft.recipientName.trim() ||
      `${activeSize.shortLabel} Envelope`;
    const newPreset: SavedEnvelopePreset = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName.slice(0, 72),
      updatedAtMs: Date.now(),
      draft: { ...draft },
    };
    const next = [newPreset, ...savedPresets].slice(0, 40);
    setSavedPresets(next);
    persistSavedEnvelopes(firm.id, next);
    setPresetNameInput('');
    onNotify(`Saved preset "${newPreset.name}" locally`);
  };

  const handleLoadPreset = (preset: SavedEnvelopePreset) => {
    setDraft({ ...preset.draft });
    onNotify(`Loaded "${preset.name}"`);
  };

  const handleDeletePreset = (id: string) => {
    const next = savedPresets.filter((p) => p.id !== id);
    setSavedPresets(next);
    persistSavedEnvelopes(firm.id, next);
    onNotify('Preset deleted', 'info');
  };

  const buildFileBase = () => {
    const who = draft.recipientName.trim() || draft.senderName.trim() || firm.shortName;
    return `Envelope-${who}`;
  };

  const handlePrintDirect = async () => {
    if (!exportRef.current) return;
    setIsExporting(true);
    try {
      const mode = await printEnvelopeDirectly(
        exportRef.current,
        activeSize,
        `${activeSize.shortLabel} Envelope - ${draft.recipientName || firm.name}`
      );
      if (mode === 'blocked') {
        onNotify('Browser blocked direct print popup — tap PDF to download and print at 100% scale.', 'info');
      } else if (mode === 'native') {
        onNotify('Print dialog opened. If blocked by browser, use PDF to print.', 'info');
      }
    } catch (err) {
      console.error(err);
      onNotify(err instanceof Error ? err.message : 'Could not open envelope print.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!exportRef.current) return;
    setIsExporting(true);
    try {
      const filename = await exportEnvelopePdf(exportRef.current, activeSize, buildFileBase());
      onNotify(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      onNotify('Could not export envelope PDF.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!exportRef.current) return;
    setIsExporting(true);
    try {
      const filename = await downloadEnvelopePng(exportRef.current, activeSize, buildFileBase());
      onNotify(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      onNotify('Could not export envelope PNG.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!exportRef.current) return;
    setIsExporting(true);
    try {
      const summary = `${activeSize.name} Envelope${
        draft.recipientName ? ` · To: ${draft.recipientName}` : ''
      } — ${draft.senderName || firm.name}`;
      const result = await shareEnvelopeViaWhatsApp(
        exportRef.current,
        activeSize,
        buildFileBase(),
        `Envelope (${activeSize.shortLabel})`,
        summary
      );
      if (result.status === 'shared') {
        onNotify('Envelope image shared');
      } else {
        const waUrl = `https://wa.me/?text=${encodeURIComponent(summary)}`;
        onShowWhatsAppBanner?.({
          billNumber: `${activeSize.shortLabel} Envelope`,
          url: waUrl,
          filename: result.filename,
        });
        onNotify(`Downloaded ${result.filename} · Tap "Open WhatsApp" to send`, 'info');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      console.error(err);
      onNotify('Could not share envelope image.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden print:overflow-visible bg-[#f4f7fa] lg:px-6 lg:py-4">
      <div className="envelope-studio-screen flex-1 flex flex-col lg:grid lg:grid-cols-2 min-h-0 w-full lg:max-w-[1380px] lg:mx-auto lg:h-full lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_12px_32px_-20px_rgba(15,23,42,0.22)] lg:overflow-hidden">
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
          } flex-col min-h-0 lg:h-full border-r border-slate-200 bg-white overflow-hidden`}
        >
          {/* Editor Header Tabs */}
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
              {(
                [
                  { id: 'template', label: 'Template' },
                  { id: 'recipient', label: 'Recipient' },
                  { id: 'sender', label: 'Sender' },
                  { id: 'saved', label: `Saved (${savedPresets.length})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer truncate tabular-nums ${
                    tab === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Form Content */}
          <div className="flex-1 min-h-0 overflow-y-auto clean-scroll p-4 sm:p-5 space-y-5">
            {tab === 'template' && (
              <>
                {/* Envelope Size Selection */}
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Envelope Size
                    </h3>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {activeSize.widthMm} × {activeSize.heightMm} mm · {activeSize.inchesLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ENVELOPE_SIZE_LIST.map((sz) => {
                      const active = draft.sizeId === sz.id;
                      return (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => updateField('sizeId', sz.id)}
                          className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'border-slate-900 bg-slate-50/90 ring-1 ring-slate-900/15'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                          style={
                            active
                              ? { borderColor: firm.accentHex, backgroundColor: firm.accentSoftBg }
                              : undefined
                          }
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {sz.shortLabel}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-600">
                              {sz.widthMm}×{sz.heightMm} mm
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {sz.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Prebuilt Templates */}
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Prebuilt Templates
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ENVELOPE_TEMPLATES.map((tpl) => {
                      const active = draft.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => updateField('templateId', tpl.id)}
                          className={`flex items-center gap-2.5 text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-50/90 ring-1 ring-slate-900/10'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                          style={
                            active
                              ? { borderColor: firm.accentHex, backgroundColor: firm.accentSoftBg }
                              : undefined
                          }
                        >
                          <TemplateMiniGlyph
                            id={tpl.id}
                            accent={draft.accentColor || firm.accentHex}
                            active={active}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {tpl.name}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-2 leading-snug mt-0.5">
                              {tpl.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Accent Color & Typography */}
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                      Accent Color
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ENVELOPE_ACCENT_PRESETS.map((hex) => {
                        const selected = draft.accentColor.toLowerCase() === hex.toLowerCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateField('accentColor', hex)}
                            aria-label={`Select accent color ${hex}`}
                            className={`w-6 h-6 rounded-md border flex items-center justify-center cursor-pointer transition-transform ${
                              selected ? 'scale-110 ring-2 ring-offset-1 ring-slate-400' : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: hex }}
                          >
                            {selected && <Check className="w-3.5 h-3.5 text-white" />}
                          </button>
                        );
                      })}
                      <input
                        type="color"
                        value={draft.accentColor}
                        onChange={(e) => updateField('accentColor', e.target.value)}
                        title="Custom accent color"
                        className="w-7 h-6 p-0 border border-slate-300 rounded cursor-pointer bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                      Typography Tone
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateField('fontTone', 'modern-sans')}
                        className={`py-1.5 px-2 rounded text-xs font-semibold cursor-pointer ${
                          draft.fontTone === 'modern-sans'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Modern Sans
                      </button>
                      <button
                        type="button"
                        onClick={() => updateField('fontTone', 'editorial-serif')}
                        className={`py-1.5 px-2 rounded text-xs font-serif font-semibold cursor-pointer ${
                          draft.fontTone === 'editorial-serif'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Classic Serif
                      </button>
                    </div>
                  </div>
                </section>
              </>
            )}

            {tab === 'recipient' && (
              <>
                {customers.length > 0 && (
                  <section className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        Autofill from Saved Customers
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {customers.length} saved
                      </span>
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerQuery}
                        onChange={(e) => setCustomerQuery(e.target.value)}
                        placeholder="Search saved customer..."
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleApplyCustomer(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    >
                      <option value="">Choose a customer to fill recipient...</option>
                      {filteredCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.phone ? ` · ${c.phone}` : ''}
                        </option>
                      ))}
                    </select>
                  </section>
                )}

                <section className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Salutation / Heading
                      </label>
                      <div className="flex items-center gap-1">
                        {SALUTATION_PRESETS.map((sal) => (
                          <button
                            key={sal}
                            type="button"
                            onClick={() => updateField('recipientSalutation', sal)}
                            className={`px-1.5 py-0.5 text-[10.5px] rounded border cursor-pointer ${
                              draft.recipientSalutation === sal
                                ? 'bg-slate-800 text-white border-slate-800'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {sal}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      maxLength={32}
                      value={draft.recipientSalutation}
                      onChange={(e) => updateField('recipientSalutation', e.target.value)}
                      placeholder="To,"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Recipient Name
                    </label>
                    <input
                      type="text"
                      maxLength={90}
                      value={draft.recipientName}
                      onChange={(e) => updateField('recipientName', e.target.value)}
                      placeholder="Full name or attention line"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Company / Department (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={90}
                      value={draft.recipientOrg}
                      onChange={(e) => updateField('recipientOrg', e.target.value)}
                      placeholder="Organization or office name"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Address Lines (up to 3 lines)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={220}
                      value={draft.recipientAddress}
                      onChange={(e) => updateField('recipientAddress', e.target.value)}
                      placeholder={'House / Office No., Street Name\nLandmark / Locality'}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        City, State &amp; PIN
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.recipientCityPin}
                        onChange={(e) => updateField('recipientCityPin', e.target.value)}
                        placeholder="Dibrugarh, Assam - 786001"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Recipient Phone (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={draft.recipientPhone}
                        onChange={(e) => updateField('recipientPhone', e.target.value)}
                        placeholder="+91 ..."
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                  </div>
                </section>

                <section className="pt-3 border-t border-slate-100 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Delivery Stamp / Postal Tag
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {DELIVERY_TAG_PRESETS.map((tag) => {
                        const selected = draft.deliveryTag === tag;
                        return (
                          <button
                            key={tag || '__none__'}
                            type="button"
                            onClick={() => updateField('deliveryTag', tag)}
                            className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer transition-colors ${
                              selected
                                ? 'bg-slate-800 text-white border-slate-800'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {tag || 'None'}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      maxLength={32}
                      value={draft.deliveryTag}
                      onChange={(e) => updateField('deliveryTag', e.target.value)}
                      placeholder="Custom stamp label (optional)"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Footer Reference Note (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={draft.referenceNote}
                      onChange={(e) => updateField('referenceNote', e.target.value)}
                      placeholder="e.g. Ref: Invoice #ANS/26-27/101"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>
                </section>
              </>
            )}

            {tab === 'sender' && (
              <>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Active Firm: {firm.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Pull latest address, phone &amp; email from Firm Settings
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncFirmInfo}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Firm
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sender / Business Name
                    </label>
                    <input
                      type="text"
                      maxLength={90}
                      value={draft.senderName}
                      onChange={(e) => updateField('senderName', e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tagline / Descriptor
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={draft.senderTagline}
                      onChange={(e) => updateField('senderTagline', e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Sender Address Line 1
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={senderLine1}
                        onChange={(e) =>
                          updateField('senderAddress', joinAddressLines(e.target.value, senderLine2))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Sender Address Line 2 (City / PIN)
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={senderLine2}
                        onChange={(e) =>
                          updateField('senderAddress', joinAddressLines(senderLine1, e.target.value))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={draft.senderPhone}
                        onChange={(e) => updateField('senderPhone', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.senderEmail}
                        onChange={(e) => updateField('senderEmail', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Website (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={70}
                      value={draft.senderWebsite}
                      onChange={(e) => updateField('senderWebsite', e.target.value)}
                      placeholder="www.example.com"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showSenderLogo !== false}
                      onChange={(e) => updateField('showSenderLogo', e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show Firm Logo
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showSenderContact !== false}
                      onChange={(e) => updateField('showSenderContact', e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show Address &amp; Contact
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showReturnBadge !== false}
                      onChange={(e) => updateField('showReturnBadge', e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Show Return Line
                  </label>
                </div>
              </>
            )}

            {tab === 'saved' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">
                    Save Current Envelope as Local Preset
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Stored locally in this browser for {firm.name}. Active edits are also auto-saved automatically.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      ref={presetInputRef}
                      type="text"
                      maxLength={70}
                      value={presetNameInput}
                      onChange={(e) => setPresetNameInput(e.target.value)}
                      placeholder={
                        draft.recipientName.trim() || `${activeSize.shortLabel} Client Mailer`
                      }
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                    <button
                      type="button"
                      onClick={handleSavePreset}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white hover:opacity-90 cursor-pointer shrink-0"
                      style={{ backgroundColor: firm.accentHex }}
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Save Preset
                    </button>
                  </div>
                </div>

                {savedPresets.length === 0 ? (
                  <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
                    <p className="text-xs font-semibold text-slate-600">
                      No saved envelope presets yet
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Save reusable recipient or size configurations above for 1-click printing.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {savedPresets.map((preset) => {
                      const sz = ENVELOPE_SIZES[preset.draft.sizeId] || ENVELOPE_SIZES.dl;
                      const tpl = ENVELOPE_TEMPLATES.find((t) => t.id === preset.draft.templateId);
                      return (
                        <div
                          key={preset.id}
                          className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {preset.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5 tabular-nums">
                              {sz.shortLabel} ({sz.widthMm}×{sz.heightMm}mm) · {tpl?.name || preset.draft.templateId}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleLoadPreset(preset)}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePreset(preset.id)}
                              title="Delete preset"
                              aria-label={`Delete preset ${preset.name}`}
                              className="p-1.5 rounded border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Editor Footer */}
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDraft}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('saved');
                  requestAnimationFrame(() => presetInputRef.current?.focus());
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save Preset
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handlePrintDirect()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: firm.accentHex }}
              >
                <Printer className="w-3.5 h-3.5" />
                Print Envelope
              </button>
            </div>
          </div>
        </aside>

        {/* Right Live Preview Pane */}
        <section
          className={`${
            mobileMode === 'preview' ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-h-0 lg:h-full bg-[#E8EEF5] overflow-hidden`}
        >
          {/* Preview Action Toolbar */}
          <div className="min-h-[46px] px-3 sm:px-3.5 py-1.5 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
            <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0 flex items-center">
              <span className="font-semibold text-slate-800">{activeSize.shortLabel}</span>
              <span className="text-slate-300 mx-1.5" aria-hidden="true">·</span>
              <span>
                {activeSize.widthMm} × {activeSize.heightMm} mm
              </span>
            </div>

            <div
              className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar lg:overflow-visible justify-end"
              role="toolbar"
              aria-label="Envelope preview actions"
            >
              <button
                type="button"
                onClick={() => setShowGuides((g) => !g)}
                title={showGuides ? 'Hide alignment guides' : 'Show safe margin & window guides'}
                className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showGuides
                    ? 'border-sky-300 bg-sky-50 text-sky-800'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {showGuides ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>Guides</span>
              </button>

              <span
                className="hidden md:block h-4 w-px bg-slate-200 mx-0.5 shrink-0"
                aria-hidden="true"
              />

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleShareWhatsApp()}
                title="Share Envelope via WhatsApp"
                aria-label="Share Envelope via WhatsApp"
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
                onClick={() => void handleDownloadPng()}
                title="Download Envelope PNG"
                className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PNG</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleDownloadPdf()}
                title={`Download Exact ${activeSize.widthMm}×${activeSize.heightMm}mm PDF`}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handlePrintDirect()}
                title={`Direct Print on ${activeSize.widthMm} × ${activeSize.heightMm} mm Envelope`}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 rounded-md text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: firm.accentHex }}
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Print Envelope</span>
                <span className="xl:hidden">Print</span>
              </button>
            </div>
          </div>

          {/* Centered Auto-Scaled Live Canvas */}
          <div
            ref={previewAreaRef}
            className="flex-1 overflow-auto clean-scroll p-4 sm:p-6 flex flex-col items-center justify-center gap-3"
          >
            <div
              style={{
                width: `${activeSize.widthPx * previewScale}px`,
                height: `${activeSize.heightPx * previewScale}px`,
              }}
              className="relative shrink-0"
            >
              <div
                className="origin-top-left rounded-[4px] overflow-hidden shadow-[0_18px_42px_-16px_rgba(15,23,42,0.34)] ring-1 ring-slate-200/90"
                style={{
                  width: `${activeSize.widthPx}px`,
                  height: `${activeSize.heightPx}px`,
                  transform: `scale(${previewScale})`,
                }}
              >
                <EnvelopeCanvas draft={draft} firm={firm} showGuides={showGuides} />
              </div>
            </div>

            <div className="text-[11px] text-slate-500 text-center tabular-nums">
              Direct physical print · Load <strong className="text-slate-700">{activeSize.shortLabel}</strong> ({activeSize.widthMm} × {activeSize.heightMm} mm) landscape in printer tray at 100% scale
            </div>
          </div>
        </section>
      </div>

      {/* Offscreen unscaled export canvas — never includes alignment guides */}
      <div
        className="no-print fixed -left-[14000px] top-0 pointer-events-none opacity-100"
        aria-hidden="true"
      >
        <EnvelopeCanvas draft={draft} firm={firm} showGuides={false} isExport innerRef={exportRef} />
      </div>

      {/* Native @media print fallback envelope canvas (hidden on screen, fills dynamic @page when printing) */}
      <div className="envelope-print-only" aria-hidden="true">
        <EnvelopeCanvas draft={draft} firm={firm} showGuides={false} isExport />
      </div>
    </div>
  );
};

import React, { useRef, useState } from 'react';
import { Check, LogOut, Plus, QrCode, RotateCcw, Save, ShieldCheck, Trash2, Upload, Users, Zap } from 'lucide-react';
import { BillTemplateId, BusinessProfile, LogoId, SavedCustomer, ServicePreset, SignatureAsset } from '../types/billing';
import {
  BILL_THEMES,
  BRAND_LOGOS,
  DEFAULT_BUSINESS_PROFILE,
  DEFAULT_STAMP_URL,
  formatBillNumber,
  STARTER_SERVICE_PRESETS,
} from '../lib/defaults';
import { compressSignatureImage } from '../lib/imageUtils';
import { MiniThemeThumbnail } from './BillThemeGraphics';

interface SettingsViewProps {
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  customers: SavedCustomer[];
  presets: ServicePreset[];
  userEmail: string;
  onSignOut: () => void;
  onSaveProfile: (next: BusinessProfile) => Promise<void>;
  onUploadSignature: (dataUrl: string, fileName: string) => Promise<void>;
  onDeleteSignature: () => Promise<void>;
  onSaveCustomer: (customer: { id?: string; name: string; phone: string; gstin: string }) => Promise<void>;
  onDeleteCustomer: (customerId: string) => Promise<void>;
  onSavePreset: (preset: { id?: string; description: string; defaultQty: string; defaultRate: string }) => Promise<void>;
  onDeletePreset: (presetId: string) => Promise<void>;
  isSaving: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  signature,
  customers,
  presets,
  userEmail,
  onSignOut,
  onSaveProfile,
  onUploadSignature,
  onDeleteSignature,
  onSaveCustomer,
  onDeleteCustomer,
  onSavePreset,
  onDeletePreset,
  isSaving,
}) => {
  const [form, setForm] = useState<BusinessProfile>(profile);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', gstin: '' });
  const [customerBusy, setCustomerBusy] = useState(false);
  const [newPreset, setNewPreset] = useState({ description: '', defaultQty: '1', defaultRate: '' });
  const [presetBusy, setPresetBusy] = useState(false);

  const handleAddCustomer = async () => {
    if (!newCustomer.name.trim() || customerBusy) return;
    setCustomerBusy(true);
    try {
      await onSaveCustomer(newCustomer);
      setNewCustomer({ name: '', phone: '', gstin: '' });
    } finally {
      setCustomerBusy(false);
    }
  };

  const handleAddPreset = async () => {
    if (!newPreset.description.trim() || presetBusy) return;
    setPresetBusy(true);
    try {
      await onSavePreset(newPreset);
      setNewPreset({ description: '', defaultQty: '1', defaultRate: '' });
    } finally {
      setPresetBusy(false);
    }
  };

  const handleSeedStarters = async () => {
    if (presetBusy) return;
    setPresetBusy(true);
    try {
      for (const starter of STARTER_SERVICE_PRESETS) {
        await onSavePreset(starter);
      }
    } finally {
      setPresetBusy(false);
    }
  };

  const patch = (partial: Partial<BusinessProfile>) => {
    setForm((prev) => ({ ...prev, ...partial }));
  };

  const updateTerm = (idx: number, val: string) => {
    const nextTerms = [...form.terms];
    nextTerms[idx] = val;
    patch({ terms: nextTerms });
  };

  const addTerm = () => {
    if (form.terms.length >= 8) return;
    patch({ terms: [...form.terms, ''] });
  };

  const removeTerm = (idx: number) => {
    patch({ terms: form.terms.filter((_, i) => i !== idx) });
  };

  const handleResetDefaults = () => {
    setForm({
      ...DEFAULT_BUSINESS_PROFILE,
      ownerId: form.ownerId,
      nextBillNumber: form.nextBillNumber,
      templateId: 'original',
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsUploading(true);
    try {
      const { dataUrl, fileName } = await compressSignatureImage(file, removeWhiteBg);
      await onUploadSignature(dataUrl, fileName);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const combinedName =
      form.businessName.trim() ||
      [form.businessLine1.trim(), form.businessLine2.trim()].filter(Boolean).join(' ') ||
      'ASSAM NET SOLUTIONS';
    const isModifiedFromDefault =
      form.businessLine1.trim() !== DEFAULT_BUSINESS_PROFILE.businessLine1 ||
      form.businessLine2.trim() !== DEFAULT_BUSINESS_PROFILE.businessLine2 ||
      form.tagline.trim() !== DEFAULT_BUSINESS_PROFILE.tagline ||
      form.proprietor.trim() !== DEFAULT_BUSINESS_PROFILE.proprietor ||
      form.address.trim() !== DEFAULT_BUSINESS_PROFILE.address ||
      form.phone.trim() !== DEFAULT_BUSINESS_PROFILE.phone ||
      form.email.trim() !== DEFAULT_BUSINESS_PROFILE.email ||
      form.gstin.trim() !== '';

    await onSaveProfile({
      ...form,
      businessName: combinedName,
      useCustomHeader: isModifiedFromDefault,
    });
  };

  const previewBillNo = formatBillNumber(form.billPrefix, form.nextBillNumber, form.padDigits);

  return (
    <form onSubmit={handleSubmit} className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Business Settings</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Shared across both authorized accounts and applied immediately to your A4 bills.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Original
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0F2D5E] rounded-lg hover:bg-[#15538E] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Bill Design Theme Selector */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Bill Design Theme</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All five themes keep the exact same A4 layout, table columns, and print proportions—only the header, footer, graphics, and color scheme change.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {BILL_THEMES.map((theme) => {
            const selected = form.templateId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => patch({ templateId: theme.id as BillTemplateId })}
                className={`group text-left p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col gap-2 ${
                  selected
                    ? 'border-[#0F2D5E] bg-[#EFF6FC]/60 ring-2 ring-[#0F2D5E]/15'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                <div className="relative">
                  <MiniThemeThumbnail templateId={theme.id} />
                  {selected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#0F2D5E] text-white flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3 stroke-[2.5]" />
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 leading-tight truncate">
                    {theme.name}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
                    {theme.footerType}
                  </div>
                  <div className="flex items-center gap-1 mt-1.5">
                    <span
                      className="w-3 h-3 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.primaryHex }}
                    />
                    <span
                      className="w-3 h-3 rounded-full border border-black/10"
                      style={{ backgroundColor: theme.secondaryHex }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Brand Logo Picker */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Brand Logo</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Choose from six modern transparent brand marks or keep your original emblem. Click <strong>Save Settings</strong> to apply across all five bill themes.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {BRAND_LOGOS.map((logo) => {
            const activeLogo = (form.logoId || 'original') === logo.id;
            return (
              <button
                key={logo.id}
                type="button"
                onClick={() => patch({ logoId: logo.id as LogoId })}
                className={`relative text-left p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col items-center gap-2 ${
                  activeLogo
                    ? 'border-[#0F2D5E] bg-[#EFF6FC]/70 ring-2 ring-[#0F2D5E]/15'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }`}
              >
                {activeLogo && (
                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#0F2D5E] text-white flex items-center justify-center shadow-sm">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
                <div className="w-16 h-16 flex items-center justify-center bg-white rounded-lg border border-slate-100 p-1.5">
                  <img
                    src={logo.src}
                    alt={logo.name}
                    className="w-full h-full object-contain select-none"
                    draggable={false}
                  />
                </div>
                <div className="text-center min-w-0 w-full">
                  <div className="text-[11px] font-semibold text-slate-900 leading-tight truncate">
                    {logo.name}
                  </div>
                  <div className="text-[10px] text-slate-500 leading-tight mt-0.5 truncate">
                    {logo.style}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Business Identity */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Business Header Details</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All five themes render Phone and Email on separate lines with dedicated icons. Changes apply cleanly across every theme.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Header Line 1</label>
            <input
              type="text"
              maxLength={50}
              value={form.businessLine1}
              onChange={(e) => {
                const line1 = e.target.value;
                patch({
                  businessLine1: line1,
                  businessName: [line1, form.businessLine2].filter(Boolean).join(' ').trim(),
                });
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Header Line 2</label>
            <input
              type="text"
              maxLength={50}
              value={form.businessLine2}
              onChange={(e) => {
                const line2 = e.target.value;
                patch({
                  businessLine2: line2,
                  businessName: [form.businessLine1, line2].filter(Boolean).join(' ').trim(),
                });
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
            <input
              type="text"
              maxLength={120}
              value={form.tagline}
              onChange={(e) => patch({ tagline: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Proprietor Name</label>
            <input
              type="text"
              maxLength={100}
              value={form.proprietor}
              onChange={(e) => patch({ proprietor: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Business GSTIN (optional)
            </label>
            <input
              type="text"
              maxLength={30}
              value={form.gstin}
              onChange={(e) => patch({ gstin: e.target.value.toUpperCase() })}
              placeholder="Leave blank if unregistered"
              className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              maxLength={200}
              value={form.address}
              onChange={(e) => patch({ address: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
            <input
              type="text"
              maxLength={40}
              value={form.phone}
              onChange={(e) => patch({ phone: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              maxLength={120}
              value={form.email}
              onChange={(e) => patch({ email: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
        </div>
      </section>

      {/* Bank Details */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Bank Details Box</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
            <input
              type="text"
              maxLength={100}
              value={form.bankName}
              onChange={(e) => patch({ bankName: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Account Number</label>
            <input
              type="text"
              maxLength={50}
              value={form.accountNo}
              onChange={(e) => patch({ accountNo: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">IFSC Code</label>
            <input
              type="text"
              maxLength={20}
              value={form.ifsc}
              onChange={(e) => patch({ ifsc: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0F2D5E]" />
            <h3 className="text-sm font-semibold text-slate-900">UPI Payment QR Code</h3>
          </div>
          <p className="text-xs text-slate-500">
            When enabled, a crisp scannable UPI QR code matching the exact bill total prints right beside Bank Details.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UPI ID</label>
              <input
                type="text"
                maxLength={100}
                value={form.upiId || ''}
                onChange={(e) => patch({ upiId: e.target.value.trim() })}
                placeholder="e.g. assamnetsolutions@okaxis"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payee Name (optional)</label>
              <input
                type="text"
                maxLength={100}
                value={form.upiName || ''}
                onChange={(e) => patch({ upiName: e.target.value })}
                placeholder="ASSAM NET SOLUTIONS"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(form.defaultShowUpiQr)}
              onChange={(e) => patch({ defaultShowUpiQr: e.target.checked })}
              className="w-4 h-4 accent-[#0F2D5E]"
            />
            Show UPI QR code by default on new bills
          </label>
        </div>
      </section>

      {/* Terms & Conditions */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Terms &amp; Conditions</h2>
          <button
            type="button"
            onClick={addTerm}
            disabled={form.terms.length >= 8}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2D5E] bg-[#EFF6FC] rounded hover:bg-[#E1EEF9] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Line
          </button>
        </div>

        <div className="space-y-2.5">
          {form.terms.map((term, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-400 w-5 text-right shrink-0">
                {idx + 1}.
              </span>
              <input
                type="text"
                maxLength={220}
                value={term}
                onChange={(e) => updateTerm(idx, e.target.value)}
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
              />
              <button
                type="button"
                onClick={() => removeTerm(idx)}
                className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                title="Remove term"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Bill Numbering & Defaults */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">Bill Numbering &amp; Defaults</h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Next: <strong className="text-[#0F2D5E]">{previewBillNo}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Prefix</label>
            <input
              type="text"
              maxLength={20}
              value={form.billPrefix}
              onChange={(e) => patch({ billPrefix: e.target.value })}
              placeholder="ANS-"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Next Sequence</label>
            <input
              type="number"
              min={1}
              max={99999999}
              value={form.nextBillNumber}
              onChange={(e) =>
                patch({ nextBillNumber: Math.max(1, Math.floor(Number(e.target.value) || 1)) })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Zero Padding</label>
            <select
              value={String(form.padDigits)}
              onChange={(e) => patch({ padDigits: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            >
              <option value="2">2 digits (01)</option>
              <option value="3">3 digits (001)</option>
              <option value="4">4 digits (0001)</option>
              <option value="5">5 digits (00001)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
            <input
              type="text"
              maxLength={5}
              value={form.currencySymbol}
              onChange={(e) => patch({ currencySymbol: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
            />
          </div>
        </div>
      </section>

      {/* Signature / Stamp Upload */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Authorized Signature / Stamp</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Your clean round <strong>Assam Net Solutions · Dibrugarh</strong> stamp with your blue-ink signature is active by default across all five themes. Upload any custom image below to replace it, or restore the default anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2D5E] bg-[#EFF6FC] border border-[#C6DCEF] rounded-md px-2.5 py-1">
              <span>
                {signature?.dataUrl
                  ? `Active: Custom image (${signature.fileName || 'uploaded'})`
                  : 'Active: Default Official Round Stamp & Signature'}
              </span>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={removeWhiteBg}
                onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                className="w-4 h-4 accent-[#0F2D5E]"
              />
              Remove white paper background automatically
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#0F2D5E] bg-[#EFF6FC] border border-[#C6DCEF] rounded-lg hover:bg-[#E1EEF9] disabled:opacity-50 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {isUploading
                  ? 'Processing...'
                  : signature?.dataUrl
                  ? 'Replace Custom Image'
                  : 'Replace with Custom Image'}
              </button>
              {signature?.dataUrl && (
                <button
                  type="button"
                  onClick={() => onDeleteSignature()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restore Default Stamp
                </button>
              )}
            </div>

            {uploadError && <p className="text-xs text-red-600">{uploadError}</p>}

            <div className="space-y-3 pt-2">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Signature Width</span>
                  <span className="font-mono tabular-nums">{form.signatureWidth}px</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={240}
                  value={form.signatureWidth}
                  onChange={(e) => patch({ signatureWidth: Number(e.target.value) })}
                  className="w-full accent-[#0F2D5E]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Vertical Position</span>
                  <span className="font-mono tabular-nums">{form.signatureOffsetY}px</span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  value={form.signatureOffsetY}
                  onChange={(e) => patch({ signatureOffsetY: Number(e.target.value) })}
                  className="w-full accent-[#0F2D5E]"
                />
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg bg-[#F8FAFC] p-5 flex flex-col items-center justify-between text-center min-h-[214px] gap-3">
            <div className="text-xs text-slate-800 whitespace-nowrap">
              For <strong className="uppercase">{form.businessName || 'ASSAM NET SOLUTIONS'}</strong>
            </div>
            <div className="h-32 flex items-center justify-center w-full">
              <img
                src={signature?.dataUrl || DEFAULT_STAMP_URL}
                alt={signature?.dataUrl ? 'Custom signature preview' : 'Default official stamp preview'}
                className="object-contain max-h-32 mix-blend-multiply"
                style={{
                  width: `${Math.min(form.signatureWidth || 120, signature?.dataUrl ? 220 : 122)}px`,
                  transform: `translateY(${form.signatureOffsetY || 0}px)`,
                }}
              />
            </div>
            <div className="text-xs font-semibold text-slate-700 whitespace-nowrap">Authorized Signatory</div>
          </div>
        </div>
      </section>

      {/* Service Item Presets */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#0F2D5E]" />
              <h2 className="text-base font-semibold text-slate-900">Service Item Presets</h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Save common CCTV, Networking, Electrical, or Web services for one-tap insertion inside the bill editor.
            </p>
          </div>
          {presets.length === 0 && (
            <button
              type="button"
              disabled={presetBusy}
              onClick={handleSeedStarters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F2D5E] bg-[#EFF6FC] border border-[#C6DCEF] rounded-lg hover:bg-[#E1EEF9] disabled:opacity-50 whitespace-nowrap self-start cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Load Starter Presets
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_90px_110px_auto] gap-2">
          <input
            type="text"
            maxLength={300}
            value={newPreset.description}
            onChange={(e) => setNewPreset((p) => ({ ...p, description: e.target.value }))}
            placeholder="Service description (e.g. 4CH CCTV Setup)"
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
          />
          <input
            type="text"
            maxLength={20}
            value={newPreset.defaultQty}
            onChange={(e) => setNewPreset((p) => ({ ...p, defaultQty: e.target.value }))}
            placeholder="Qty"
            className="px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
          />
          <input
            type="text"
            maxLength={20}
            value={newPreset.defaultRate}
            onChange={(e) => setNewPreset((p) => ({ ...p, defaultRate: e.target.value }))}
            placeholder={`Rate (${form.currencySymbol})`}
            className="px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
          />
          <button
            type="button"
            disabled={presetBusy || !newPreset.description.trim()}
            onClick={handleAddPreset}
            className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2D5E] rounded-md hover:bg-[#15538E] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {presets.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0">
                  <div className="text-sm text-slate-900 truncate">{preset.description}</div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500">
                    Qty: {preset.defaultQty || '1'}
                    {preset.defaultRate ? ` · Rate: ${form.currencySymbol}${preset.defaultRate}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  title="Delete preset"
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved Customer Directory */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F2D5E]" />
            <h2 className="text-base font-semibold text-slate-900">
              Saved Customer Directory ({customers.length})
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Saved customers autocomplete automatically as you type in the bill editor and share across both accounts.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_150px_auto] gap-2">
          <input
            type="text"
            maxLength={300}
            value={newCustomer.name}
            onChange={(e) => setNewCustomer((c) => ({ ...c, name: e.target.value }))}
            placeholder="Customer name / address"
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
          />
          <input
            type="tel"
            maxLength={30}
            value={newCustomer.phone}
            onChange={(e) => setNewCustomer((c) => ({ ...c, phone: e.target.value }))}
            placeholder="Phone / WhatsApp"
            className="px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
          />
          <input
            type="text"
            maxLength={30}
            value={newCustomer.gstin}
            onChange={(e) => setNewCustomer((c) => ({ ...c, gstin: e.target.value.toUpperCase() }))}
            placeholder="GSTIN (optional)"
            className="px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
          />
          <button
            type="button"
            disabled={customerBusy || !newCustomer.name.trim()}
            onClick={handleAddCustomer}
            className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2D5E] rounded-md hover:bg-[#15538E] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {customers.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            No saved customers yet. Add one above or click &ldquo;Save Customer&rdquo; while writing a bill.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
            {customers.map((cust) => (
              <div
                key={cust.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{cust.name}</div>
                  {(cust.phone || cust.gstin) && (
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {cust.phone}
                      {cust.phone && cust.gstin ? ' · ' : ''}
                      {cust.gstin ? `GST: ${cust.gstin}` : ''}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCustomer(cust.id)}
                  title="Remove customer"
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Authorized Account */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#EFF6FC] text-[#0F2D5E] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">Authorized Account</h2>
            <p className="text-sm font-medium text-[#0F2D5E] break-all mt-0.5">{userEmail}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Access is restricted strictly to the two approved workspace email accounts.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </section>
    </form>
  );
};

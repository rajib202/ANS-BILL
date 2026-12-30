import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  FilePlus2,
  Loader2,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  BillDraft,
  BillLineItem,
  BillTemplateId,
  BillTotals,
  DocType,
  PaymentStatus,
  QuoteStatus,
  SavedCustomer,
  ServicePreset,
} from '../types/billing';
import { computeRowAmount, formatCurrency } from '../lib/billingMath';
import {
  addDaysIso,
  BILL_THEMES,
  createBlankItem,
  getNextBillNumberForFy,
  getNextQuoteNumberForFy,
  isAutoFyBillNumber,
  isAutoFyQuoteNumber,
} from '../lib/defaults';
import { FirmConfig } from '../lib/firms';
import { SwipeCarousel } from './SwipeCarousel';

interface BillEditorPanelProps {
  bill: BillDraft;
  totals: BillTotals;
  firm: FirmConfig;
  defaultTemplateId: BillTemplateId;
  customers: SavedCustomer[];
  presets: ServicePreset[];
  existingBillNumbers: string[];
  hasUpiId: boolean;
  onChange: (next: BillDraft) => void;
  onNewBill: () => void;
  onSaveBill: () => void;
  onSaveCustomerQuick: (customer: { name: string; phone: string; gstin: string }) => Promise<void>;
  onSavePresetQuick: (preset: {
    id?: string;
    description: string;
    defaultQty: string;
    defaultRate: string;
  }) => Promise<void>;
  onOpenSettings: () => void;
  onClearRows: () => void;
  onMakeReceipt?: () => void;
  isSaving: boolean;
  isDirty: boolean;
  hasSignature: boolean;
  pageCount: number;
}

const TITLE_PRESETS = [
  'INVOICE',
  'BILL / CASH MEMO',
  'TAX INVOICE',
  'QUOTATION',
  'ESTIMATE',
  'QUOTATION / ESTIMATE',
  'PROFORMA INVOICE',
];

export const BillEditorPanel: React.FC<BillEditorPanelProps> = ({
  bill,
  totals,
  firm,
  defaultTemplateId,
  customers,
  presets,
  existingBillNumbers,
  hasUpiId,
  onChange,
  onNewBill,
  onSaveBill,
  onSaveCustomerQuick,
  onSavePresetQuick,
  onOpenSettings,
  onClearRows,
  onMakeReceipt,
  isSaving,
  isDirty,
  hasSignature,
  pageCount,
}) => {
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [showPresetPicker, setShowPresetPicker] = useState(false);
  const [activeProductDropdownRowId, setActiveProductDropdownRowId] = useState<string | null>(null);
  const [savingPresetRowId, setSavingPresetRowId] = useState<string | null>(null);

  const matchingCustomers = useMemo(() => {
    const q = bill.customerName.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 6);
  }, [customers, bill.customerName]);

  const customerAlreadySaved = useMemo(() => {
    const name = bill.customerName.trim().toLowerCase();
    if (!name) return true;
    return customers.some((c) => c.name.trim().toLowerCase() === name);
  }, [customers, bill.customerName]);

  const activePresetList = useMemo(() => {
    if (presets.length > 0) return presets;
    return firm.starterPresets.map((p, idx) => ({
      id: `starter_${firm.id}_${idx}`,
      description: p.description,
      defaultQty: p.defaultQty,
      defaultRate: p.defaultRate,
    }));
  }, [presets, firm.starterPresets, firm.id]);

  const applyCustomer = (c: SavedCustomer) => {
    onChange({
      ...bill,
      customerName: c.name,
      customerPhone: c.phone || bill.customerPhone,
      customerGstin: c.gstin || bill.customerGstin,
    });
    setCustomerDropdownOpen(false);
  };

  const handleQuickSaveCustomer = async () => {
    const name = bill.customerName.trim();
    if (!name || savingCustomer) return;
    setSavingCustomer(true);
    try {
      await onSaveCustomerQuick({
        name,
        phone: bill.customerPhone || '',
        gstin: bill.customerGstin || '',
      });
    } finally {
      setSavingCustomer(false);
    }
  };

  const insertPresetItem = (preset: {
    description: string;
    defaultQty: string;
    defaultRate: string;
  }) => {
    const qty = preset.defaultQty || '1';
    const rate = preset.defaultRate || '';
    const amount = computeRowAmount(qty, rate);
    const blankIdx = bill.items.findIndex(
      (i) => !i.description.trim() && !String(i.qty).trim() && !String(i.rate).trim()
    );
    if (blankIdx !== -1) {
      const nextItems = bill.items.map((item, idx) =>
        idx === blankIdx ? { ...item, description: preset.description, qty, rate, amount } : item
      );
      onChange({ ...bill, items: nextItems });
    } else if (bill.items.length < 100) {
      const newItem: BillLineItem = {
        ...createBlankItem(bill.items.length),
        description: preset.description,
        qty,
        rate,
        amount,
      };
      onChange({ ...bill, items: [...bill.items, newItem] });
    }
    setShowPresetPicker(false);
  };

  const applyPresetToRow = (
    rowId: string,
    preset: { description: string; defaultQty: string; defaultRate: string }
  ) => {
    const qty = preset.defaultQty || '1';
    const rate = preset.defaultRate || '';
    const amount = computeRowAmount(qty, rate);
    const nextItems = bill.items.map((item) =>
      item.id === rowId ? { ...item, description: preset.description, qty, rate, amount } : item
    );
    onChange({ ...bill, items: nextItems });
    setActiveProductDropdownRowId(null);
  };

  const handleQuickSaveRowPreset = async (item: BillLineItem) => {
    const description = item.description.trim();
    if (!description || savingPresetRowId) return;
    const normalizedDesc = description.toLowerCase();
    const existing = presets.find((p) => p.description.trim().toLowerCase() === normalizedDesc);
    const defaultQty = String(item.qty ?? '').trim() || '1';
    const defaultRate = String(item.rate ?? '').trim();

    setSavingPresetRowId(item.id);
    try {
      await onSavePresetQuick({
        id: existing?.id,
        description,
        defaultQty,
        defaultRate,
      });
    } catch {
      // Friendly error toast already shown by parent handler
    } finally {
      setSavingPresetRowId(null);
    }
  };

  const updateItem = (id: string, patch: Partial<BillLineItem>) => {
    const nextItems = bill.items.map((item) => {
      if (item.id !== id) return item;
      const merged = { ...item, ...patch };
      merged.amount = computeRowAmount(merged.qty, merged.rate);
      return merged;
    });
    onChange({ ...bill, items: nextItems });
  };

  const addRow = () => {
    if (bill.items.length >= 100) return;
    onChange({ ...bill, items: [...bill.items, createBlankItem(bill.items.length)] });
  };

  const duplicateRow = (idx: number) => {
    if (bill.items.length >= 100) return;
    const src = bill.items[idx];
    const copy: BillLineItem = {
      ...src,
      id: createBlankItem(idx).id,
    };
    const next = [...bill.items];
    next.splice(idx + 1, 0, copy);
    onChange({ ...bill, items: next });
  };

  const removeRow = (id: string) => {
    if (bill.items.length <= 1) {
      onChange({ ...bill, items: [createBlankItem(0)] });
      return;
    }
    onChange({ ...bill, items: bill.items.filter((i) => i.id !== id) });
  };

  const moveRow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= bill.items.length) return;
    const next = [...bill.items];
    const temp = next[idx];
    next[idx] = next[target];
    next[target] = temp;
    onChange({ ...bill, items: next });
  };

  const isQuote = bill.docType === 'quote';

  const isDuplicateNumber = useMemo(() => {
    if (bill.id) return false;
    const normalized = bill.billNumber.trim().toLowerCase();
    if (!normalized) return false;
    return existingBillNumbers.some((n) => String(n || '').trim().toLowerCase() === normalized);
  }, [bill.id, bill.billNumber, existingBillNumbers]);

  const handleToggleDocType = (nextType: DocType) => {
    if (nextType === (bill.docType || 'bill')) return;
    if (nextType === 'quote') {
      const nextNo =
        !bill.id &&
        (!bill.billNumber.trim() ||
          isAutoFyBillNumber(bill.billNumber, firm.billPrefix))
          ? getNextQuoteNumberForFy(existingBillNumbers, bill.billDate, firm.billPrefix)
          : bill.billNumber;
      const nextTitle =
        bill.docTitle === 'INVOICE' ||
        bill.docTitle === 'BILL / CASH MEMO' ||
        bill.docTitle === 'TAX INVOICE'
          ? 'QUOTATION'
          : bill.docTitle;
      onChange({
        ...bill,
        docType: 'quote',
        billNumber: nextNo,
        docTitle: nextTitle,
        validUntil: bill.validUntil || addDaysIso(bill.billDate, 15),
        quoteStatus: bill.quoteStatus || 'draft',
      });
    } else {
      const nextNo =
        !bill.id &&
        (!bill.billNumber.trim() ||
          isAutoFyQuoteNumber(bill.billNumber, firm.billPrefix))
          ? getNextBillNumberForFy(existingBillNumbers, bill.billDate, firm.billPrefix)
          : bill.billNumber;
      const nextTitle =
        bill.docTitle === 'QUOTATION' ||
        bill.docTitle === 'ESTIMATE' ||
        bill.docTitle === 'QUOTATION / ESTIMATE'
          ? bill.gstEnabled
            ? 'TAX INVOICE'
            : 'INVOICE'
          : bill.docTitle;
      onChange({
        ...bill,
        docType: 'bill',
        billNumber: nextNo,
        docTitle: nextTitle,
      });
    }
  };

  const handleToggleGst = (checked: boolean) => {
    const nextTitle = isQuote
      ? bill.docTitle
      : checked && (bill.docTitle === 'INVOICE' || bill.docTitle === 'BILL / CASH MEMO')
      ? 'TAX INVOICE'
      : !checked && bill.docTitle === 'TAX INVOICE'
      ? 'INVOICE'
      : bill.docTitle;
    onChange({
      ...bill,
      gstEnabled: checked,
      showHsn: checked ? true : bill.showHsn,
      docTitle: nextTitle,
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white border-r border-slate-200">
      {/* Compact Editor Action Bar */}
      <div className="px-3 sm:px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            {isQuote
              ? bill.id
                ? 'Editing Quote'
                : 'New Quote'
              : bill.id
              ? 'Editing Bill'
              : 'New Bill'}
          </h2>
          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums hidden sm:inline">
            {pageCount} {pageCount === 1 ? 'page' : 'pages'}
          </span>
          {isDirty && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Unsaved</span>
            </>
          )}
        </div>
        <SwipeCarousel
          className="min-w-0"
          contentClassName="flex items-center gap-1.5 min-w-max justify-end"
          fadeColor="#ffffff"
          fadeWidth={18}
          ariaLabel="Bill editor actions"
        >
          {onMakeReceipt && !isQuote && (
            <button
              type="button"
              onClick={onMakeReceipt}
              title="Create payment receipt from this bill"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Receipt</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNewBill}
            title="Start a new bill"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New
          </button>
          <button
            type="button"
            onClick={onSaveBill}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            style={{ backgroundColor: firm.accentHex }}
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving
              ? 'Saving...'
              : bill.id
              ? 'Update'
              : isQuote
              ? 'Save Quote'
              : 'Save Bill'}
          </button>
        </SwipeCarousel>
      </div>

      {/* Scrollable Editor Fields */}
      <div className="flex-1 overflow-y-auto clean-scroll p-3 sm:p-4 space-y-5">
        {/* Document Meta Section */}
        <section className="space-y-3">
          {/* Document Mode Toggle: Bill vs Quotation */}
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => handleToggleDocType('bill')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                !isQuote ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bill / Invoice
            </button>
            <button
              type="button"
              onClick={() => handleToggleDocType('quote')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                isQuote ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Quote / Estimate
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {isQuote ? 'Quote No.' : 'Bill No.'}
              </label>
              <input
                type="text"
                maxLength={40}
                value={bill.billNumber}
                onChange={(e) => onChange({ ...bill, billNumber: e.target.value })}
                placeholder={
                  isQuote
                    ? getNextQuoteNumberForFy(existingBillNumbers, bill.billDate, firm.billPrefix)
                    : getNextBillNumberForFy(existingBillNumbers, bill.billDate, firm.billPrefix)
                }
                className={`w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300 ${
                  isDuplicateNumber ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200 focus:border-slate-400'
                }`}
              />
              {isDuplicateNumber && (
                <p className="text-[11px] font-medium text-amber-700 mt-1">
                  This {isQuote ? 'quote' : 'bill'} number already exists in History.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={bill.billDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  const shouldUpdateNo =
                    !bill.id &&
                    (!bill.billNumber.trim() ||
                      (isQuote
                        ? isAutoFyQuoteNumber(bill.billNumber, firm.billPrefix)
                        : isAutoFyBillNumber(bill.billNumber, firm.billPrefix)));
                  onChange({
                    ...bill,
                    billDate: nextDate,
                    billNumber: shouldUpdateNo
                      ? isQuote
                        ? getNextQuoteNumberForFy(existingBillNumbers, nextDate, firm.billPrefix)
                        : getNextBillNumberForFy(existingBillNumbers, nextDate, firm.billPrefix)
                      : bill.billNumber,
                  });
                }}
                className="w-full px-3 py-2 text-sm tabular-nums text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
              />
            </div>
          </div>

          {isQuote && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Valid Until
                </label>
                <input
                  type="date"
                  value={bill.validUntil || ''}
                  onChange={(e) => onChange({ ...bill, validUntil: e.target.value })}
                  className="w-full px-3 py-2 text-sm tabular-nums text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quote Status
                </label>
                <select
                  value={bill.quoteStatus || 'draft'}
                  onChange={(e) =>
                    onChange({ ...bill, quoteStatus: e.target.value as QuoteStatus })
                  }
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                >
                  <option value="draft">Draft</option>
                  <option value="sent">Sent</option>
                  <option value="accepted">Accepted</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Document Title</label>
              <select
                value={TITLE_PRESETS.includes(bill.docTitle) ? bill.docTitle : '__custom__'}
                onChange={(e) => {
                  if (e.target.value !== '__custom__') {
                    onChange({ ...bill, docTitle: e.target.value });
                  }
                }}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
              >
                {TITLE_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
                {!TITLE_PRESETS.includes(bill.docTitle) && (
                  <option value="__custom__">{bill.docTitle}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bill Design</label>
              <select
                value={bill.templateId ?? defaultTemplateId}
                onChange={(e) =>
                  onChange({ ...bill, templateId: e.target.value as BillTemplateId })
                }
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
              >
                {BILL_THEMES.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="relative">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-slate-700">
                Customer Name / Address
              </label>
              {bill.customerName.trim() && !customerAlreadySaved && (
                <button
                  type="button"
                  onClick={handleQuickSaveCustomer}
                  disabled={savingCustomer}
                  className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline disabled:opacity-50 cursor-pointer"
                  style={{ color: firm.accentHex }}
                >
                  <UserPlus className="w-3 h-3" />
                  {savingCustomer ? 'Saving...' : 'Save Customer'}
                </button>
              )}
            </div>
            <input
              type="text"
              maxLength={300}
              value={bill.customerName}
              onFocus={() => {
                if (customers.length > 0) setCustomerDropdownOpen(true);
              }}
              onBlur={() => {
                window.setTimeout(() => setCustomerDropdownOpen(false), 150);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setCustomerDropdownOpen(false);
              }}
              onChange={(e) => {
                onChange({ ...bill, customerName: e.target.value });
                if (customers.length > 0) setCustomerDropdownOpen(true);
              }}
              placeholder="Type name or select saved customer..."
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
            />

            {customerDropdownOpen && matchingCustomers.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-30 max-h-52 overflow-y-auto divide-y divide-slate-100">
                {matchingCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyCustomer(c);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-900 truncate">{c.name}</div>
                    {(c.phone || c.gstin) && (
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 font-mono">
                        {c.phone && <span>{c.phone}</span>}
                        {c.gstin && <span>GST: {c.gstin}</span>}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={`grid grid-cols-1 ${bill.gstEnabled ? 'sm:grid-cols-2' : ''} gap-3`}>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer Phone / WhatsApp (optional)
              </label>
              <input
                type="tel"
                maxLength={30}
                value={bill.customerPhone || ''}
                onChange={(e) => onChange({ ...bill, customerPhone: e.target.value })}
                placeholder="e.g. 9706760202"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
              />
            </div>

            {bill.gstEnabled && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer GSTIN (optional)
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={bill.customerGstin}
                  onChange={(e) => onChange({ ...bill, customerGstin: e.target.value.toUpperCase() })}
                  placeholder="18ABCDE1234F1Z5"
                  className="w-full px-3 py-2 text-sm font-mono uppercase text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                />
              </div>
            )}
          </div>
        </section>

        <hr className="border-slate-100" />

        {/* Line Items Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Services / Particulars ({bill.items.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Blank memo fits 15 rows on Page 1. Extra rows flow to Page 2+.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowPresetPicker((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium border rounded-md hover:opacity-85 whitespace-nowrap cursor-pointer"
                style={{
                  color: firm.accentHex,
                  backgroundColor: firm.accentSoftBg,
                  borderColor: firm.accentSoftBorder,
                }}
              >
                <Zap className="w-3 h-3" />
                Presets
              </button>
              <button
                type="button"
                onClick={onClearRows}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Clear
              </button>
            </div>
          </div>

          {showPresetPicker && (
            <div className="p-2.5 bg-[#F8FAFC] border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">
                  {presets.length > 0 ? 'Saved Service Presets' : 'Quick Starter Presets'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPresetPicker(false)}
                  className="text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {activePresetList.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => insertPresetItem(preset)}
                    className="w-full text-left px-2.5 py-1.5 bg-white border border-slate-200 rounded hover:border-slate-400 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="text-xs text-slate-800 truncate">{preset.description}</span>
                    {preset.defaultRate && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {bill.currencySymbol}
                        {preset.defaultRate}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {presets.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: firm.accentHex }}
                >
                  Customize presets in Settings →
                </button>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            {bill.items.map((item, idx) => {
              const trimmedDesc = item.description.trim();
              const normalizedDesc = trimmedDesc.toLowerCase();
              const existingPreset = trimmedDesc
                ? presets.find((p) => p.description.trim().toLowerCase() === normalizedDesc)
                : undefined;
              const effectiveQty = String(item.qty ?? '').trim() || '1';
              const effectiveRate = String(item.rate ?? '').trim();
              const isAlreadySynced = Boolean(
                existingPreset &&
                  (existingPreset.defaultQty.trim() || '1') === effectiveQty &&
                  existingPreset.defaultRate.trim() === effectiveRate
              );
              const isSavingThisRow = savingPresetRowId === item.id;
              const rowMatches = activePresetList
                .filter((p) => {
                  if (!normalizedDesc) return true;
                  return p.description.toLowerCase().includes(normalizedDesc);
                })
                .slice(0, 6);

              return (
              <div
                key={item.id}
                className="p-2.5 border border-slate-200 rounded-lg bg-[#F8FAFC] space-y-2"
              >
                <div className="flex items-start gap-2">
                  <span className="text-xs font-mono font-medium text-slate-500 pt-2 w-5 text-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="relative flex-1 min-w-0">
                    <input
                      type="text"
                      maxLength={300}
                      value={item.description}
                      onFocus={() => {
                        if (activePresetList.length > 0) {
                          setActiveProductDropdownRowId(item.id);
                        }
                      }}
                      onBlur={() => {
                        window.setTimeout(() => {
                          setActiveProductDropdownRowId((prev) =>
                            prev === item.id ? null : prev
                          );
                        }, 150);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setActiveProductDropdownRowId(null);
                      }}
                      onChange={(e) => {
                        updateItem(item.id, { description: e.target.value });
                        if (activePresetList.length > 0) {
                          setActiveProductDropdownRowId(item.id);
                        }
                      }}
                      placeholder="Description of service or item"
                      className="w-full px-2.5 py-1.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                    />

                    {activeProductDropdownRowId === item.id && rowMatches.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-30 max-h-52 overflow-y-auto divide-y divide-slate-100">
                        <div className="px-2.5 py-1 text-[10px] font-semibold text-slate-500 bg-slate-50 flex items-center justify-between">
                          <span>{presets.length > 0 ? 'Saved Products' : 'Starter Products'}</span>
                          <span>Qty · Rate</span>
                        </div>
                        {rowMatches.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyPresetToRow(item.id, preset);
                            }}
                            className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <span className="text-xs font-medium text-slate-800 truncate">
                              {preset.description}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                              {preset.defaultQty || '1'}
                              {preset.defaultRate
                                ? ` × ${bill.currencySymbol}${preset.defaultRate}`
                                : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0 pt-1">
                    <button
                      type="button"
                      onClick={() => handleQuickSaveRowPreset(item)}
                      disabled={!trimmedDesc || isSavingThisRow || isAlreadySynced}
                      title={
                        !trimmedDesc
                          ? 'Enter a product description to save'
                          : isAlreadySynced
                          ? 'Already saved in Presets'
                          : existingPreset
                          ? 'Update saved product Qty & Rate'
                          : 'Save product for future use'
                      }
                      aria-label={
                        existingPreset
                          ? 'Update saved product Qty and Rate'
                          : 'Save product for future use'
                      }
                      className={`p-1 rounded border transition-colors ${
                        !trimmedDesc
                          ? 'border-transparent text-slate-300 cursor-not-allowed'
                          : isAlreadySynced
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-600 cursor-default'
                          : 'hover:opacity-85 cursor-pointer'
                      }`}
                      style={
                        trimmedDesc && !isAlreadySynced
                          ? {
                              color: firm.accentHex,
                              backgroundColor: firm.accentSoftBg,
                              borderColor: firm.accentSoftBorder,
                            }
                          : undefined
                      }
                    >
                      {isSavingThisRow ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isAlreadySynced ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRow(idx, -1)}
                      disabled={idx === 0}
                      title="Move up"
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveRow(idx, 1)}
                      disabled={idx === bill.items.length - 1}
                      title="Move down"
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateRow(idx)}
                      title="Duplicate row"
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRow(item.id)}
                      title="Remove row"
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className={`grid ${bill.showHsn ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-2 pl-7`}>
                  {bill.showHsn && (
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">HSN / SAC</label>
                      <input
                        type="text"
                        maxLength={20}
                        value={item.hsnCode || ''}
                        onChange={(e) =>
                          updateItem(item.id, { hsnCode: e.target.value.toUpperCase() })
                        }
                        placeholder="998314"
                        className="w-full px-2 py-1 text-sm font-mono uppercase text-slate-900 bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Qty</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      maxLength={20}
                      value={item.qty}
                      onChange={(e) => updateItem(item.id, { qty: e.target.value })}
                      placeholder="1"
                      className="w-full px-2 py-1 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Rate ({bill.currencySymbol})</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      maxLength={20}
                      value={item.rate}
                      onChange={(e) => updateItem(item.id, { rate: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-2 py-1 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Amount</label>
                    <div className="w-full px-2 py-1 text-sm font-mono tabular-nums font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded text-right truncate">
                      {item.amount > 0 ? item.amount.toFixed(2) : '—'}
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={addRow}
            disabled={bill.items.length >= 100}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border rounded-md hover:opacity-85 disabled:opacity-50 transition-opacity cursor-pointer"
            style={{
              color: firm.accentHex,
              backgroundColor: firm.accentSoftBg,
              borderColor: firm.accentSoftBorder,
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add Line Item
          </button>
        </section>

        <hr className="border-slate-100" />

        {/* Optional GST, Discount, Amount in Words & Signature Toggles */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-900">Display &amp; Tax Options</h3>

          <div className="space-y-2.5">
            {/* Discount toggle */}
            <div className="space-y-2">
              <label className="flex items-center justify-between cursor-pointer select-none">
                <span className="text-sm text-slate-700">Apply Discount</span>
                <input
                  type="checkbox"
                  checked={bill.discountEnabled}
                  onChange={(e) => onChange({ ...bill, discountEnabled: e.target.checked })}
                  className="w-4 h-4 cursor-pointer"
                style={{ accentColor: firm.accentHex }}
                />
              </label>
              {bill.discountEnabled && (
                <div className="grid grid-cols-2 gap-2 pl-2">
                  <select
                    value={bill.discountType}
                    onChange={(e) =>
                      onChange({
                        ...bill,
                        discountType: e.target.value === 'percent' ? 'percent' : 'flat',
                      })
                    }
                    className="px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
                  >
                    <option value="flat">Flat ({bill.currencySymbol})</option>
                    <option value="percent">Percent (%)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={bill.discountValue || ''}
                    onChange={(e) =>
                      onChange({
                        ...bill,
                        discountValue: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    placeholder="0"
                    className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
                  />
                </div>
              )}
            </div>

            {/* GST toggle */}
            <div className="space-y-2">
              <label className="flex items-center justify-between cursor-pointer select-none">
                <span className="text-sm text-slate-700">Include GST</span>
                <input
                  type="checkbox"
                  checked={bill.gstEnabled}
                  onChange={(e) => handleToggleGst(e.target.checked)}
                  className="w-4 h-4 cursor-pointer"
                  style={{ accentColor: firm.accentHex }}
                />
              </label>
              {bill.gstEnabled && (
                <div className="grid grid-cols-2 gap-2 pl-2">
                  <select
                    value={bill.gstMode}
                    onChange={(e) =>
                      onChange({
                        ...bill,
                        gstMode: e.target.value === 'IGST' ? 'IGST' : 'CGST_SGST',
                      })
                    }
                    className="px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
                  >
                    <option value="CGST_SGST">CGST + SGST</option>
                    <option value="IGST">IGST</option>
                  </select>
                  <select
                    value={String(bill.gstRate)}
                    onChange={(e) =>
                      onChange({ ...bill, gstRate: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    className="px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
                  >
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>
              )}
            </div>

            {/* HSN / SAC code column toggle */}
            <label className="flex items-center justify-between cursor-pointer select-none">
              <span className="text-sm text-slate-700">Show HSN / SAC Column</span>
              <input
                type="checkbox"
                checked={Boolean(bill.showHsn)}
                onChange={(e) => onChange({ ...bill, showHsn: e.target.checked })}
                className="w-4 h-4 cursor-pointer"
                style={{ accentColor: firm.accentHex }}
              />
            </label>

            {/* Amount in words toggle */}
            <label className="flex items-center justify-between cursor-pointer select-none">
              <span className="text-sm text-slate-700">Show Amount in Words</span>
              <input
                type="checkbox"
                checked={bill.showWords}
                onChange={(e) => onChange({ ...bill, showWords: e.target.checked })}
                className="w-4 h-4 cursor-pointer"
                style={{ accentColor: firm.accentHex }}
              />
            </label>

            {/* Signature overlay toggle */}
            <label className="flex items-center justify-between cursor-pointer select-none">
              <span className="text-sm text-slate-700">
                Show Signature / Stamp
                <span className="text-xs text-slate-400 ml-1.5">
                  {hasSignature
                    ? '(custom)'
                    : firm.hasDefaultStamp
                    ? '(official default)'
                    : '(not uploaded)'}
                </span>
              </span>
              <input
                type="checkbox"
                checked={bill.showSignature}
                onChange={(e) => onChange({ ...bill, showSignature: e.target.checked })}
                className="w-4 h-4 cursor-pointer"
                style={{ accentColor: firm.accentHex }}
              />
            </label>

            {/* UPI QR toggle (hidden on quotes) */}
            {!isQuote && (
              <div className="space-y-1">
                <label className="flex items-center justify-between cursor-pointer select-none">
                  <span className="text-sm text-slate-700">Show UPI Payment QR</span>
                  <input
                    type="checkbox"
                    checked={Boolean(bill.showUpiQr)}
                    onChange={(e) => onChange({ ...bill, showUpiQr: e.target.checked })}
                    className="w-4 h-4 cursor-pointer"
                    style={{ accentColor: firm.accentHex }}
                  />
                </label>
                {bill.showUpiQr && !hasUpiId && (
                  <p className="text-[11px] text-amber-700">
                    Add your UPI ID in{' '}
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="underline font-semibold cursor-pointer"
                    >
                      Settings
                    </button>{' '}
                    to display the QR code on bills.
                  </p>
                )}
              </div>
            )}

            {/* Payment status (for bills only) */}
            {!isQuote && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Payment Status (for History tracking only)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'unpaid', label: 'Unpaid', activeCls: 'bg-rose-50 border-rose-300 text-rose-800' },
                      { id: 'partial', label: 'Partial', activeCls: 'bg-amber-50 border-amber-300 text-amber-800' },
                      { id: 'paid', label: 'Paid', activeCls: 'bg-emerald-50 border-emerald-300 text-emerald-800' },
                    ] as const
                  ).map((opt) => {
                    const selected = (bill.paymentStatus || 'unpaid') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const nextStatus: PaymentStatus = opt.id;
                          const nextPaid =
                            nextStatus === 'paid'
                              ? totals.grandTotal
                              : nextStatus === 'unpaid'
                                ? 0
                                : bill.paidAmount || 0;
                          onChange({
                            ...bill,
                            paymentStatus: nextStatus,
                            paidAmount: nextPaid,
                          });
                        }}
                        className={`px-2 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                          selected
                            ? opt.activeCls
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {bill.paymentStatus === 'partial' && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <label className="text-xs text-slate-600 whitespace-nowrap">
                      Amount Paid ({bill.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={bill.paidAmount || ''}
                      onChange={(e) =>
                        onChange({
                          ...bill,
                          paidAmount: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      placeholder="0.00"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-1">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Optional Note (printed below table)
            </label>
            <input
              type="text"
              maxLength={300}
              value={bill.notes}
              onChange={(e) => onChange({ ...bill, notes: e.target.value })}
              placeholder="e.g. Warranty valid for 12 months on hardware"
              className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
            />
          </div>
        </section>
      </div>

      {/* Pinned Live Total Strip */}
      <div className="px-4 py-3 border-t border-slate-200 bg-[#F8FAFC] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-slate-500">Grand Total</div>
            {bill.gstEnabled && (
              <div className="text-[11px] text-slate-500 tabular-nums">
                Incl. {bill.gstRate}% GST ({formatCurrency(totals.gstAmount, bill.currencySymbol)})
              </div>
            )}
          </div>
          <div
            className="text-xl font-bold font-mono tabular-nums"
            style={{ color: firm.accentHex }}
          >
            {formatCurrency(totals.grandTotal, bill.currencySymbol)}
          </div>
        </div>
      </div>
    </div>
  );
};

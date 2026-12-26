import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  FileSpreadsheet,
  History,
  Link2,
  Minus,
  PencilLine,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Save,
  Search,
  Share2,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  BusinessProfile,
  PaymentMode,
  ReceiptCopyLabelMode,
  ReceiptDraft,
  ReceiptPrintLayout,
  SavedBill,
  SavedCustomer,
  SavedReceipt,
  SignatureAsset,
} from '../types/billing';
import {
  amountToIndianWords,
  formatCurrency,
  formatDisplayDate,
  round2,
} from '../lib/billingMath';
import { exportReceiptsToCsv } from '../lib/csvExport';
import {
  BILL_THEMES,
  getNextReceiptNumberForFy,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODE_SHORT_LABELS,
} from '../lib/defaults';
import { FirmConfig } from '../lib/firms';
import { ReceiptSheetSet } from './ReceiptSheet';
import { SwipeCarousel } from './SwipeCarousel';

interface ReceiptsViewProps {
  receiptDraft: ReceiptDraft;
  onDraftChange: (next: ReceiptDraft) => void;
  receipts: SavedReceipt[];
  bills: SavedBill[];
  customers: SavedCustomer[];
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  firm: FirmConfig;
  isLoading: boolean;
  isSaving: boolean;
  isExportingPdf: boolean;
  isPrinting: boolean;
  syncLinkedBill: boolean;
  onSyncLinkedBillChange: (checked: boolean) => void;
  printLayout: ReceiptPrintLayout;
  onPrintLayoutChange: (layout: ReceiptPrintLayout) => void;
  copyLabelMode: ReceiptCopyLabelMode;
  onCopyLabelModeChange: (mode: ReceiptCopyLabelMode) => void;
  pageRef: React.RefObject<HTMLDivElement | null>;
  onNewReceipt: () => void;
  onLinkBill: (bill: SavedBill) => void;
  onUnlinkBill: () => void;
  onSaveReceipt: () => void;
  onOpenSavedReceipt: (receipt: SavedReceipt) => void;
  onDeleteReceipt: (receiptId: string) => Promise<void>;
  onExportPdf: () => void;
  onPrint: () => void;
  onShareWhatsApp: () => void;
  onExportHistoryReceiptPdf: (receipt: SavedReceipt, layout: ReceiptPrintLayout) => void;
  onPrintHistoryReceipt: (receipt: SavedReceipt, layout: ReceiptPrintLayout) => void;
  onShareHistoryReceiptWhatsApp: (receipt: SavedReceipt) => void;
}

const PAYMENT_MODES: PaymentMode[] = ['cash', 'upi', 'bank_transfer', 'cheque', 'card'];

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function shortEmail(email: string | undefined): string {
  if (!email) return '';
  return email.split('@')[0];
}

export const ReceiptsView: React.FC<ReceiptsViewProps> = ({
  receiptDraft,
  onDraftChange,
  receipts,
  bills,
  customers,
  profile,
  signature,
  firm,
  isLoading,
  isSaving,
  isExportingPdf,
  isPrinting,
  syncLinkedBill,
  onSyncLinkedBillChange,
  printLayout,
  onPrintLayoutChange,
  copyLabelMode,
  onCopyLabelModeChange,
  pageRef,
  onNewReceipt,
  onLinkBill,
  onUnlinkBill,
  onSaveReceipt,
  onOpenSavedReceipt,
  onDeleteReceipt,
  onExportPdf,
  onPrint,
  onShareWhatsApp,
  onExportHistoryReceiptPdf,
  onPrintHistoryReceipt,
  onShareHistoryReceiptWhatsApp,
}) => {
  const [subView, setSubView] = useState<'builder' | 'history'>('builder');
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);

  // Preview zoom state
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [fitZoom, setFitZoom] = useState(0.72);
  const [manualZoom, setManualZoom] = useState<number | null>(null);

  // History filters
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | PaymentMode>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (subView !== 'builder') return;
    const el = previewContainerRef.current;
    if (!el) return;
    const updateScale = () => {
      const horizontalPad = el.clientWidth < 640 ? 16 : 48;
      const available = Math.max(240, el.clientWidth - horizontalPad);
      const nextFit = Math.min(1, Math.max(0.3, available / 794));
      setFitZoom(Number(nextFit.toFixed(3)));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [subView, mobilePane]);

  const effectiveZoom = manualZoom ?? fitZoom;
  const existingReceiptNumbers = useMemo(
    () => receipts.map((r) => r.receiptNumber),
    [receipts]
  );

  const linkableBills = useMemo(
    () => bills.filter((b) => b.docType !== 'quote'),
    [bills]
  );

  const isDuplicateReceiptNumber = useMemo(() => {
    if (receiptDraft.id) return false;
    const norm = receiptDraft.receiptNumber.trim().toLowerCase();
    if (!norm) return false;
    return existingReceiptNumbers.some((n) => String(n || '').trim().toLowerCase() === norm);
  }, [receiptDraft.id, receiptDraft.receiptNumber, existingReceiptNumbers]);

  const matchingCustomers = useMemo(() => {
    const q = receiptDraft.receivedFrom.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.gstin.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [customers, receiptDraft.receivedFrom]);

  const linkedBillObj = useMemo(
    () =>
      receiptDraft.linkedBillId
        ? bills.find((b) => b.id === receiptDraft.linkedBillId) || null
        : null,
    [bills, receiptDraft.linkedBillId]
  );

  const alreadyPaidOnBill = useMemo(() => {
    if (!linkedBillObj) return 0;
    if (linkedBillObj.paymentStatus === 'paid') return linkedBillObj.grandTotal || 0;
    if (linkedBillObj.paymentStatus === 'partial') return Math.max(0, linkedBillObj.paidAmount || 0);
    return 0;
  }, [linkedBillObj]);

  const existingSavedAmountOnLinkedBill = useMemo(() => {
    if (!receiptDraft.id || !linkedBillObj) return 0;
    const savedRec = receipts.find((r) => r.id === receiptDraft.id);
    if (!savedRec || savedRec.linkedBillId !== linkedBillObj.id) return 0;
    return savedRec.amountReceived || 0;
  }, [receiptDraft.id, linkedBillObj, receipts]);

  const dueBeforeThisReceipt = useMemo(() => {
    if (!linkedBillObj) return 0;
    const basePaid = Math.max(0, alreadyPaidOnBill - existingSavedAmountOnLinkedBill);
    return round2(Math.max(0, (linkedBillObj.grandTotal || 0) - basePaid));
  }, [linkedBillObj, alreadyPaidOnBill, existingSavedAmountOnLinkedBill]);

  const projectedBillStatus = useMemo(() => {
    if (!linkedBillObj) return null;
    const basePaid = Math.max(0, alreadyPaidOnBill - existingSavedAmountOnLinkedBill);
    const totalPaid = round2(basePaid + Math.max(0, receiptDraft.amountReceived || 0));
    const grand = linkedBillObj.grandTotal || 0;
    if (grand > 0 && totalPaid >= grand - 0.01) return 'paid';
    if (totalPaid > 0) return 'partial';
    return 'unpaid';
  }, [linkedBillObj, alreadyPaidOnBill, existingSavedAmountOnLinkedBill, receiptDraft.amountReceived]);

  const updateAmount = (raw: string) => {
    const num = Math.max(0, Number(raw) || 0);
    const billTotal = receiptDraft.linkedBillTotal || 0;
    const basePaid = linkedBillObj
      ? Math.max(0, alreadyPaidOnBill - existingSavedAmountOnLinkedBill)
      : 0;
    const balanceAfter =
      billTotal > 0 ? round2(Math.max(0, billTotal - basePaid - num)) : 0;

    onDraftChange({
      ...receiptDraft,
      amountReceived: num,
      amountInWords: amountToIndianWords(num),
      balanceAfterPayment: balanceAfter,
    });
  };

  // Filtered saved receipts
  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (monthFilter !== 'ALL' && !String(r.receiptDate || '').startsWith(monthFilter)) {
        return false;
      }
      if (modeFilter !== 'all' && r.paymentMode !== modeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.receiptNumber.toLowerCase().includes(q) ||
        r.receivedFrom.toLowerCase().includes(q) ||
        r.linkedBillNumber.toLowerCase().includes(q) ||
        r.referenceNo.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [receipts, monthFilter, modeFilter, searchQuery]);

  const summary = useMemo(() => {
    let total = 0;
    let cashTotal = 0;
    let digitalTotal = 0;
    for (const r of filteredReceipts) {
      const amt = Math.max(0, r.amountReceived || 0);
      total += amt;
      if (r.paymentMode === 'cash') cashTotal += amt;
      else digitalTotal += amt;
    }
    return {
      total: round2(total),
      cashTotal: round2(cashTotal),
      digitalTotal: round2(digitalTotal),
      count: filteredReceipts.length,
    };
  }, [filteredReceipts]);

  const handleConfirmDelete = async (receiptId: string) => {
    setDeletingId(receiptId);
    try {
      await onDeleteReceipt(receiptId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const currencySymbol = receiptDraft.currencySymbol || profile.currencySymbol || '₹';
  const unscaledPreviewHeight = 1123;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Sub-view Bar: Builder vs Saved Receipts */}
      <div className="no-print bg-white border-b border-slate-200 shrink-0">
        <div className="max-w-[1380px] mx-auto w-full px-3 sm:px-6 py-2">
          <SwipeCarousel
            className="w-full"
            contentClassName="flex items-center justify-between gap-2.5 min-w-max w-full"
            fadeColor="#ffffff"
            fadeWidth={24}
            ariaLabel="Receipt workspace controls"
          >
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setSubView('builder')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  subView === 'builder'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ReceiptText className="w-3.5 h-3.5" />
                Receipt Builder
              </button>
              <button
                type="button"
                onClick={() => setSubView('history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums shrink-0 ${
                  subView === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Saved Receipts ({receipts.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onNewReceipt();
                setSubView('builder');
                setMobilePane('editor');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: firm.accentHex }}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New Receipt
            </button>
          </SwipeCarousel>
        </div>
      </div>

      {/* Mobile Edit / Preview Switcher (Builder mode only) */}
      {subView === 'builder' && (
        <div className="no-print lg:hidden px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-center shrink-0">
          <div className="grid grid-cols-2 w-full max-w-sm gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMobilePane('editor')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mobilePane === 'editor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Edit Receipt
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mobilePane === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Preview
            </button>
          </div>
        </div>
      )}

      {/* BUILDER MODE */}
      {subView === 'builder' ? (
        <div className="flex-1 min-h-0 flex flex-col lg:px-6 lg:py-4 print:p-0">
          <div className="print-grid flex-1 min-h-0 w-full lg:max-w-[1380px] lg:mx-auto lg:h-full lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_12px_32px_-20px_rgba(15,23,42,0.22)] lg:overflow-hidden print:max-w-none print:rounded-none print:border-0 print:shadow-none grid grid-cols-1 lg:grid-cols-2">
            {/* Left Editor Panel */}
            <div
              className={`no-print flex flex-col bg-white border-r border-slate-200 min-h-0 lg:h-full max-lg:h-auto overflow-hidden ${
                mobilePane === 'preview' ? 'hidden lg:flex' : 'flex'
              }`}
            >
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  {receiptDraft.id ? 'Editing Receipt' : 'New Payment Receipt'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {printLayout === 'three-up' ? '3 slips per sheet' : 'Single slip layout'}
                </p>
              </div>
              <button
                type="button"
                onClick={onSaveReceipt}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: firm.accentHex }}
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving ? 'Saving...' : receiptDraft.id ? 'Update' : 'Save'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto clean-scroll p-4 space-y-4">
              {/* Link to Saved Bill */}
              <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Link2 className="w-3.5 h-3.5" style={{ color: firm.accentHex }} />
                    Link to Bill (Optional)
                  </span>
                  {receiptDraft.linkedBillNumber && (
                    <button
                      type="button"
                      onClick={onUnlinkBill}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" />
                      Unlink
                    </button>
                  )}
                </div>
                <select
                  value={receiptDraft.linkedBillId || ''}
                  onChange={(e) => {
                    const selected = linkableBills.find((b) => b.id === e.target.value);
                    if (selected) onLinkBill(selected);
                    else onUnlinkBill();
                  }}
                  className="w-full px-2.5 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                >
                  <option value="">Standalone receipt (not linked to a bill)</option>
                  {linkableBills.map((b) => {
                    const paid =
                      b.paymentStatus === 'paid'
                        ? b.grandTotal
                        : b.paymentStatus === 'partial'
                        ? b.paidAmount || 0
                        : 0;
                    const due = Math.max(0, round2((b.grandTotal || 0) - paid));
                    return (
                      <option key={b.id} value={b.id}>
                        {b.billNumber} · {b.customerName || 'Customer'} ·{' '}
                        {due > 0
                          ? `Due ${formatCurrency(due, b.currencySymbol || '₹')}`
                          : `Paid ${formatCurrency(b.grandTotal, b.currencySymbol || '₹')}`}
                      </option>
                    );
                  })}
                </select>
                {linkedBillObj && (
                  <label className="flex items-start gap-2 pt-0.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncLinkedBill}
                      onChange={(e) => onSyncLinkedBillChange(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span className="text-[11px] text-slate-600 leading-snug">
                      Also update bill <strong>{linkedBillObj.billNumber}</strong> status to{' '}
                      <strong className="uppercase">{projectedBillStatus}</strong> on save
                    </span>
                  </label>
                )}
              </section>

              {/* Receipt Number & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-700">Receipt No.</label>
                    <button
                      type="button"
                      onClick={() =>
                        onDraftChange({
                          ...receiptDraft,
                          receiptNumber: getNextReceiptNumberForFy(
                            existingReceiptNumbers,
                            receiptDraft.receiptDate,
                            firm.billPrefix
                          ),
                        })
                      }
                      className="text-[10.5px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Auto FY
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={40}
                    value={receiptDraft.receiptNumber}
                    onChange={(e) =>
                      onDraftChange({ ...receiptDraft, receiptNumber: e.target.value })
                    }
                    className={`w-full px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300 ${
                      isDuplicateReceiptNumber ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200'
                    }`}
                  />
                  {isDuplicateReceiptNumber && (
                    <p className="text-[11px] font-medium text-amber-700 mt-1">
                      This receipt number already exists.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Receipt Date</label>
                  <input
                    type="date"
                    value={receiptDraft.receiptDate}
                    onChange={(e) =>
                      onDraftChange({ ...receiptDraft, receiptDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                  />
                </div>
              </div>

              {/* Received From (Customer autocomplete) */}
              <div className="space-y-2.5">
                <div className="relative">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Received From
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={receiptDraft.receivedFrom}
                    onFocus={() => setCustomerDropdownOpen(true)}
                    onBlur={() => window.setTimeout(() => setCustomerDropdownOpen(false), 160)}
                    onChange={(e) =>
                      onDraftChange({ ...receiptDraft, receivedFrom: e.target.value })
                    }
                    placeholder="Customer or company name"
                    className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                  />
                  {customerDropdownOpen && matchingCustomers.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto py-1">
                      {matchingCustomers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            onDraftChange({
                              ...receiptDraft,
                              receivedFrom: c.name,
                              customerPhone: c.phone || receiptDraft.customerPhone,
                              customerGstin: c.gstin || receiptDraft.customerGstin,
                            });
                            setCustomerDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-900 truncate">{c.name}</div>
                          {(c.phone || c.gstin) && (
                            <div className="text-[10.5px] font-mono text-slate-500 truncate">
                              {[c.phone, c.gstin].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={receiptDraft.customerPhone}
                      onChange={(e) =>
                        onDraftChange({ ...receiptDraft, customerPhone: e.target.value })
                      }
                      placeholder="10-digit number"
                      className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={receiptDraft.customerGstin}
                      onChange={(e) =>
                        onDraftChange({
                          ...receiptDraft,
                          customerGstin: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="18AABCU..."
                      className="w-full px-3 py-2 text-xs font-mono uppercase text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                    />
                  </div>
                </div>
              </div>

              {/* Amount Received */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">
                    Amount Received ({currencySymbol})
                  </label>
                  {linkedBillObj && dueBeforeThisReceipt > 0 && (
                    <button
                      type="button"
                      onClick={() => updateAmount(String(dueBeforeThisReceipt))}
                      className="text-[11px] font-semibold cursor-pointer hover:underline tabular-nums"
                      style={{ color: firm.accentHex }}
                    >
                      Fill full due ({formatCurrency(dueBeforeThisReceipt, currencySymbol)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={receiptDraft.amountReceived || ''}
                  onChange={(e) => updateAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-base font-mono font-bold tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                />
                <p className="text-[11px] italic text-slate-500 mt-1 leading-snug">
                  {receiptDraft.amountInWords || amountToIndianWords(receiptDraft.amountReceived || 0)}
                </p>
                {receiptDraft.receivedFrom.trim() !== '' && (receiptDraft.amountReceived || 0) <= 0 && (
                  <p className="text-[11px] font-medium text-amber-700 mt-1">
                    Enter an amount greater than 0 before saving.
                  </p>
                )}
              </div>

              {/* Payment Mode */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payment Mode
                </label>
                <div className="p-1 bg-slate-100 rounded-lg">
                  <SwipeCarousel
                    fadeColor="#f1f5f9"
                    fadeWidth={18}
                    contentClassName="flex sm:grid sm:grid-cols-5 items-center gap-1"
                    ariaLabel="Payment modes"
                  >
                    {PAYMENT_MODES.map((mode) => {
                      const active = receiptDraft.paymentMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onDraftChange({ ...receiptDraft, paymentMode: mode })}
                          className={`px-2.5 sm:px-1.5 py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                          style={active ? { backgroundColor: firm.accentHex } : undefined}
                        >
                          {PAYMENT_MODE_SHORT_LABELS[mode]}
                        </button>
                      );
                    })}
                  </SwipeCarousel>
                </div>
              </div>

              {/* Reference / Instrument Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {receiptDraft.paymentMode === 'cheque'
                      ? 'Cheque No. / Bank'
                      : receiptDraft.paymentMode === 'upi'
                      ? 'UPI Ref / UTR'
                      : receiptDraft.paymentMode === 'bank_transfer'
                      ? 'NEFT / IMPS / UTR'
                      : 'Reference No. (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={receiptDraft.referenceNo}
                    onChange={(e) =>
                      onDraftChange({ ...receiptDraft, referenceNo: e.target.value })
                    }
                    placeholder={receiptDraft.paymentMode === 'cash' ? 'Optional' : 'e.g. 429183...'}
                    className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {receiptDraft.paymentMode === 'cheque' ? 'Cheque Date' : 'Txn Date (Optional)'}
                  </label>
                  <input
                    type="date"
                    value={receiptDraft.instrumentDate}
                    onChange={(e) =>
                      onDraftChange({ ...receiptDraft, instrumentDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                  />
                </div>
              </div>

              {/* Purpose & Notes */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Being Payment Towards
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={receiptDraft.paymentFor}
                  onChange={(e) =>
                    onDraftChange({ ...receiptDraft, paymentFor: e.target.value })
                  }
                  placeholder="e.g. Full payment against broadband installation"
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Short Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={receiptDraft.notes}
                  onChange={(e) =>
                    onDraftChange({ ...receiptDraft, notes: e.target.value })
                  }
                  placeholder="Printed cleanly below purpose line"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                />
              </div>

              {/* Design Theme + Stamp toggle */}
              <div className="pt-2 border-t border-slate-200 grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Receipt Accent Theme
                  </label>
                  <select
                    value={receiptDraft.templateId || profile.templateId || firm.defaultTemplateId}
                    onChange={(e) =>
                      onDraftChange({
                        ...receiptDraft,
                        templateId: e.target.value as ReceiptDraft['templateId'],
                      })
                    }
                    className="w-full px-2.5 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                  >
                    {BILL_THEMES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={receiptDraft.showStamp}
                    onChange={(e) =>
                      onDraftChange({ ...receiptDraft, showStamp: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  <span className="text-xs font-medium text-slate-700">
                    Show round firm stamp &amp; signature
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Right Live Preview Panel */}
          <div
            className={`print-root flex flex-col bg-[#E8EEF5] min-h-0 lg:h-full max-lg:min-h-[calc(100vh-150px)] lg:overflow-hidden ${
              mobilePane === 'editor' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Preview Toolbar */}
            <div className="no-print min-h-[46px] px-3 sm:px-3.5 py-1.5 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 shrink-0 min-w-0">
                {/* Layout Toggle: Single Slip vs 3 per A4 */}
                <div className="inline-flex items-center h-8 gap-0.5 p-0.5 bg-slate-100 rounded-md border border-slate-200/80 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPrintLayoutChange('single-top')}
                    title="Single slip layout"
                    className={`h-full px-2.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      printLayout === 'single-top'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintLayoutChange('three-up')}
                    title="3 slips per A4 sheet"
                    className={`h-full px-2.5 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      printLayout === 'three-up'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    3-Up
                  </button>
                </div>

                {/* Copy Label Toggle (when 3-up) */}
                {printLayout === 'three-up' && (
                  <div className="inline-flex items-center h-8 gap-0.5 p-0.5 bg-slate-100 rounded-md border border-slate-200/80 shrink-0">
                    <button
                      type="button"
                      onClick={() => onCopyLabelModeChange('copy-labels')}
                      title="Label slips as Original / Duplicate / Office"
                      className={`h-full px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        copyLabelMode === 'copy-labels'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Labels
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyLabelModeChange('identical')}
                      title="Print 3 identical copies"
                      className={`h-full px-2 rounded text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        copyLabelMode === 'identical'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Same
                    </button>
                  </div>
                )}
              </div>

              <div
                className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar lg:overflow-visible justify-end"
                role="toolbar"
                aria-label="Receipt preview actions"
              >
                <div className="hidden xl:inline-flex items-center h-8 gap-0.5 border border-slate-200 bg-slate-50/60 rounded-md px-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setManualZoom(Math.max(0.3, Number((effectiveZoom - 0.1).toFixed(2))))
                    }
                    title="Zoom out"
                    aria-label="Zoom out"
                    className="h-6 w-6 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-medium tabular-nums text-slate-700 w-9 text-center">
                    {Math.round(effectiveZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setManualZoom(Math.min(1.25, Number((effectiveZoom + 0.1).toFixed(2))))
                    }
                    title="Zoom in"
                    aria-label="Zoom in"
                    className="h-6 w-6 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {manualZoom !== null && (
                    <button
                      type="button"
                      onClick={() => setManualZoom(null)}
                      title="Fit to screen"
                      aria-label="Fit to screen"
                      className="h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-white rounded border-l border-slate-200 ml-0.5 pl-1 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <span
                  className="hidden xl:block h-4 w-px bg-slate-200 mx-0.5 shrink-0"
                  aria-hidden="true"
                />

                <button
                  type="button"
                  onClick={onSaveReceipt}
                  disabled={isSaving}
                  title={receiptDraft.id ? 'Update saved receipt' : 'Save receipt'}
                  className="lg:hidden h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {isSaving ? 'Saving...' : receiptDraft.id ? 'Update' : 'Save'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onShareWhatsApp}
                  title="Share receipt summary via WhatsApp"
                  aria-label="Share receipt summary via WhatsApp"
                  className="inline-flex items-center justify-center w-8 h-8 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors shrink-0 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={onPrint}
                  disabled={isPrinting}
                  title="Print A4"
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ color: firm.accentHex }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isPrinting ? '...' : 'Print'}</span>
                </button>

                <button
                  type="button"
                  onClick={onExportPdf}
                  disabled={isExportingPdf}
                  title="Download PDF"
                  className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: firm.accentHex }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExportingPdf ? '...' : 'PDF'}</span>
                </button>
              </div>
            </div>

            <div
              ref={previewContainerRef}
              className="flex-1 overflow-auto clean-scroll py-4 sm:py-6 px-2 sm:px-4 flex justify-center items-start"
            >
              <div
                className="origin-top transition-transform duration-150 ease-out"
                style={{
                  transform: `scale(${effectiveZoom})`,
                  marginBottom: `${Math.round((effectiveZoom - 1) * unscaledPreviewHeight)}px`,
                }}
              >
                <ReceiptSheetSet
                  receipt={receiptDraft}
                  profile={profile}
                  signature={signature}
                  firm={firm}
                  layout={printLayout}
                  copyLabelMode={copyLabelMode}
                  pageRef={pageRef}
                />
              </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* SAVED RECEIPTS HISTORY MODE */
        <div className="flex-1 overflow-y-auto clean-scroll">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
            {/* Filters + Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-slate-900">Payment Receipts</h1>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Payment receipts saved for {firm.name}
                  {receipts.length >= 500 && (
                    <span className="text-amber-700 font-medium"> · Showing latest 500 records</span>
                  )}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="inline-flex items-center border border-slate-200 bg-white rounded-md overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setMonthFilter((prev) =>
                        prev === 'ALL' ? getCurrentMonthKey() : shiftMonthKey(prev, -1)
                      )
                    }
                    className="p-2 text-slate-500 hover:bg-slate-50 cursor-pointer"
                    title="Previous month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMonthFilter((prev) => (prev === 'ALL' ? getCurrentMonthKey() : 'ALL'))
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-slate-800 whitespace-nowrap min-w-[110px] text-center hover:bg-slate-50 cursor-pointer"
                    title="Toggle all months"
                  >
                    {monthFilter === 'ALL' ? 'All Months' : formatMonthLabel(monthFilter)}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMonthFilter((prev) =>
                        prev === 'ALL' ? getCurrentMonthKey() : shiftMonthKey(prev, 1)
                      )
                    }
                    className="p-2 text-slate-500 hover:bg-slate-50 cursor-pointer"
                    title="Next month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative flex-1 sm:w-56 min-w-[160px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search receipt, customer, bill..."
                    className="w-full pl-9 pr-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300"
                  />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    exportReceiptsToCsv(
                      filteredReceipts,
                      `${firm.billPrefix}R-receipts-${monthFilter === 'ALL' ? 'all' : monthFilter}`
                    )
                  }
                  disabled={filteredReceipts.length === 0}
                  title="Export filtered receipts to CSV for Excel"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  Export CSV
                </button>
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">Total Collected</div>
                <div className="text-xl font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(summary.total, currencySymbol)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">Receipts Issued</div>
                <div className="text-xl font-mono font-bold text-slate-900 tabular-nums mt-1">
                  {summary.count}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-medium text-slate-500">Digital vs Cash</div>
                <div className="text-sm font-mono font-semibold text-slate-800 tabular-nums mt-1.5 flex items-center gap-2 flex-wrap">
                  <span className="text-emerald-700">
                    Digital {formatCurrency(summary.digitalTotal, currencySymbol)}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-700">
                    Cash {formatCurrency(summary.cashTotal, currencySymbol)}
                  </span>
                </div>
              </div>
            </div>

            {/* Payment Mode Filter Row */}
            <SwipeCarousel
              fadeColor="#f4f7fa"
              fadeWidth={24}
              contentClassName="flex items-center gap-1.5 min-w-max pb-0.5"
              ariaLabel="Filter receipts by payment mode"
            >
              {(['all', ...PAYMENT_MODES] as const).map((m) => {
                const active = modeFilter === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-white border-transparent'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                    style={active ? { backgroundColor: firm.accentHex } : undefined}
                  >
                    {m === 'all' ? 'All Modes' : PAYMENT_MODE_LABELS[m]}
                  </button>
                );
              })}
            </SwipeCarousel>

            {/* Receipt Records */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              {isLoading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
                  ))}
                </div>
              ) : filteredReceipts.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <ReceiptText className="w-8 h-8 text-slate-300 mx-auto" />
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      {receipts.length === 0
                        ? 'No payment receipts saved yet'
                        : 'No receipts match your filters'}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Create standalone receipts or issue one directly from any saved bill.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNewReceipt();
                      setSubView('builder');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-md hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: firm.accentHex }}
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Create First Receipt
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile cards */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {filteredReceipts.map((r) => {
                      const isConfirming = confirmDeleteId === r.id;
                      return (
                        <div key={r.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                                {r.receiptNumber}
                              </div>
                              <div className="text-xs text-slate-600 truncate mt-0.5">
                                {r.receivedFrom}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                {formatDisplayDate(r.receiptDate)} · {PAYMENT_MODE_LABELS[r.paymentMode]}
                                {r.linkedBillNumber ? ` · Bill ${r.linkedBillNumber}` : ''}
                              </div>
                            </div>
                            <div className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                              {formatCurrency(r.amountReceived, r.currencySymbol || '₹')}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100">
                            {isConfirming ? (
                              <div className="flex items-center gap-2 w-full justify-end flex-wrap">
                                <span className="text-xs text-red-700 font-medium">
                                  {r.linkedBillNumber ? `Delete & revert ${r.linkedBillNumber}?` : 'Delete?'}
                                </span>
                                <button
                                  type="button"
                                  disabled={deletingId === r.id}
                                  onClick={() => handleConfirmDelete(r.id)}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {deletingId === r.id ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <SwipeCarousel
                                fadeColor="#ffffff"
                                fadeWidth={20}
                                contentClassName="flex items-center justify-end gap-1.5 min-w-max"
                                ariaLabel="Receipt actions"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenSavedReceipt(r);
                                    setSubView('builder');
                                    setMobilePane('editor');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <PencilLine className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPrintHistoryReceipt(r, 'single-top')}
                                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Single
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPrintHistoryReceipt(r, 'three-up')}
                                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  3-Up
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onExportHistoryReceiptPdf(r, 'single-top')}
                                  title="Download PDF"
                                  className="p-1.5 text-slate-700 border border-slate-200 rounded-md shrink-0 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onShareHistoryReceiptWhatsApp(r)}
                                  title="Share WhatsApp"
                                  className="p-1.5 text-emerald-700 border border-emerald-200 bg-emerald-50 rounded-md shrink-0 cursor-pointer"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(r.id)}
                                  title="Delete"
                                  className="p-1.5 text-red-600 border border-red-200 bg-red-50 rounded-md shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </SwipeCarousel>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                          <th className="px-4 py-3 whitespace-nowrap">Receipt No.</th>
                          <th className="px-4 py-3 whitespace-nowrap">Date</th>
                          <th className="px-4 py-3">Received From</th>
                          <th className="px-4 py-3 whitespace-nowrap">Mode &amp; Ref</th>
                          <th className="px-4 py-3 whitespace-nowrap">Linked Bill</th>
                          <th className="px-4 py-3 text-right whitespace-nowrap">Amount</th>
                          <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredReceipts.map((r) => {
                          const isConfirming = confirmDeleteId === r.id;
                          return (
                            <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                              <td
                                className="px-4 py-3 font-mono font-semibold whitespace-nowrap tabular-nums"
                                style={{ color: firm.accentHex }}
                              >
                                {r.receiptNumber}
                              </td>
                              <td className="px-4 py-3 text-slate-600 whitespace-nowrap tabular-nums">
                                {formatDisplayDate(r.receiptDate)}
                              </td>
                              <td className="px-4 py-3 text-slate-800 max-w-xs">
                                <div className="truncate font-medium">{r.receivedFrom}</div>
                                {r.updatedByEmail && (
                                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                    Saved by {shortEmail(r.updatedByEmail)}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                                <div className="font-semibold text-slate-800">
                                  {PAYMENT_MODE_LABELS[r.paymentMode]}
                                </div>
                                {r.referenceNo && (
                                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                                    {r.referenceNo}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs font-mono text-slate-600 whitespace-nowrap tabular-nums">
                                {r.linkedBillNumber || <span className="text-slate-300">—</span>}
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                                {formatCurrency(r.amountReceived, r.currencySymbol || '₹')}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {isConfirming ? (
                                  <div className="inline-flex items-center gap-2">
                                    <span className="text-xs text-red-700 font-medium">
                                      {r.linkedBillNumber ? 'Delete & revert bill?' : 'Delete?'}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={deletingId === r.id}
                                      onClick={() => handleConfirmDelete(r.id)}
                                      className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                    >
                                      {deletingId === r.id ? 'Removing...' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onOpenSavedReceipt(r);
                                        setSubView('builder');
                                      }}
                                      title="Open & Edit"
                                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                                    >
                                      <PencilLine className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onPrintHistoryReceipt(r, 'single-top')}
                                      title="Print single slip"
                                      className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                                    >
                                      Single
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onPrintHistoryReceipt(r, 'three-up')}
                                      title="Print 3 Slips on A4"
                                      className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                                    >
                                      3-Up
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onExportHistoryReceiptPdf(r, 'single-top')}
                                      title="Download PDF"
                                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                                    >
                                      <Download className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onShareHistoryReceiptWhatsApp(r)}
                                      title="Share via WhatsApp"
                                      className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                                    >
                                      <Share2 className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(r.id)}
                                      title="Delete receipt"
                                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

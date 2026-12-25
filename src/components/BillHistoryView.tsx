import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  PencilLine,
  Plus,
  Receipt,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { PaymentStatus, QuoteStatus, SavedBill } from '../types/billing';
import { formatCurrency, formatDisplayDate } from '../lib/billingMath';
import { exportBillsToCsv } from '../lib/csvExport';
import { getThemeMeta } from '../lib/defaults';
import { SwipeCarousel } from './SwipeCarousel';

interface BillHistoryViewProps {
  bills: SavedBill[];
  firmPrefix?: string;
  isLoading: boolean;
  onOpenBill: (bill: SavedBill) => void;
  onDuplicateBill: (bill: SavedBill) => void;
  onExportBillPdf: (bill: SavedBill) => void;
  onShareBillWhatsApp: (bill: SavedBill) => void;
  onUpdatePaymentStatus: (
    billId: string,
    status: PaymentStatus,
    paidAmount: number
  ) => Promise<void>;
  onUpdateQuoteStatus: (billId: string, status: QuoteStatus) => Promise<void>;
  onConvertQuoteToBill: (quote: SavedBill) => void;
  onDeleteBill: (billId: string) => Promise<void>;
  onMakeReceipt: (bill: SavedBill) => void;
  onCreateNew: () => void;
}

function shortEmail(email: string | undefined): string {
  if (!email) return '';
  return email.split('@')[0];
}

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

function getCollectedAmount(bill: SavedBill): number {
  const total = bill.grandTotal || 0;
  const status = bill.paymentStatus || 'unpaid';
  if (status === 'paid') return total;
  if (status === 'partial') return Math.min(total, Math.max(0, bill.paidAmount || 0));
  return 0;
}

const STATUS_STYLE: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  unpaid: 'bg-rose-50 text-rose-800 border-rose-200',
};

const QUOTE_STATUS_STYLE: Record<QuoteStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  sent: 'bg-sky-50 text-sky-800 border-sky-200',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

export const BillHistoryView: React.FC<BillHistoryViewProps> = ({
  bills,
  firmPrefix = 'BILL',
  isLoading,
  onOpenBill,
  onDuplicateBill,
  onExportBillPdf,
  onShareBillWhatsApp,
  onUpdatePaymentStatus,
  onUpdateQuoteStatus,
  onConvertQuoteToBill,
  onDeleteBill,
  onMakeReceipt,
  onCreateNew,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'bill' | 'quote' | 'memo' | 'gst'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [monthFilterMode, setMonthFilterMode] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [editingPartialId, setEditingPartialId] = useState<string | null>(null);
  const [partialDraftAmount, setPartialDraftAmount] = useState<string>('');

  const currency = bills[0]?.currencySymbol || '₹';

  // Bills for monthly revenue summary (always reflects selectedMonth regardless of search/status chip)
  const monthBills = useMemo(() => {
    if (monthFilterMode === 'all') return bills;
    return bills.filter((b) => (b.billDate || '').startsWith(selectedMonth));
  }, [bills, monthFilterMode, selectedMonth]);

  const summary = useMemo(() => {
    let billed = 0;
    let collected = 0;
    let billCount = 0;
    let quoteCount = 0;
    let paidCount = 0;
    let pendingCount = 0;
    for (const bill of monthBills) {
      if (bill.docType === 'quote') {
        quoteCount += 1;
        continue;
      }
      const total = bill.grandTotal || 0;
      const got = getCollectedAmount(bill);
      billed += total;
      collected += got;
      billCount += 1;
      if ((bill.paymentStatus || 'unpaid') === 'paid') {
        paidCount += 1;
      } else {
        pendingCount += 1;
      }
    }
    return {
      billed,
      collected,
      pending: Math.max(0, billed - collected),
      count: billCount,
      quoteCount,
      paidCount,
      pendingCount,
    };
  }, [monthBills]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthBills.filter((bill) => {
      const isQuote = bill.docType === 'quote';
      if (typeFilter === 'quote' && !isQuote) return false;
      if (typeFilter === 'bill' && isQuote) return false;
      if (typeFilter === 'gst' && (isQuote || !bill.gstEnabled)) return false;
      if (typeFilter === 'memo' && (isQuote || bill.gstEnabled)) return false;
      const st: PaymentStatus = bill.paymentStatus || 'unpaid';
      if (statusFilter !== 'all') {
        if (isQuote || st !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        bill.billNumber.toLowerCase().includes(q) ||
        bill.customerName.toLowerCase().includes(q) ||
        (bill.customerPhone || '').toLowerCase().includes(q) ||
        bill.docTitle.toLowerCase().includes(q) ||
        bill.billDate.toLowerCase().includes(q) ||
        (bill.createdByEmail || '').toLowerCase().includes(q)
      );
    });
  }, [monthBills, searchQuery, typeFilter, statusFilter]);

  const handleQuoteStatusChange = async (billId: string, nextStatus: QuoteStatus) => {
    setUpdatingStatusId(billId);
    try {
      await onUpdateQuoteStatus(billId, nextStatus);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const suffix = monthFilterMode === 'month' ? selectedMonth : 'all-months';
    exportBillsToCsv(filtered, `${firmPrefix}-bills-${suffix}`);
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteBill(id);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleStatusChange = async (bill: SavedBill, nextStatus: PaymentStatus) => {
    if (nextStatus === 'partial') {
      setEditingPartialId(bill.id);
      setPartialDraftAmount(
        bill.paymentStatus === 'partial' && bill.paidAmount > 0 ? String(bill.paidAmount) : ''
      );
      return;
    }
    setEditingPartialId(null);
    setUpdatingStatusId(bill.id);
    try {
      const nextPaid = nextStatus === 'paid' ? bill.grandTotal || 0 : 0;
      await onUpdatePaymentStatus(bill.id, nextStatus, nextPaid);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleSavePartial = async (bill: SavedBill) => {
    const amt = Math.max(0, parseFloat(partialDraftAmount) || 0);
    setUpdatingStatusId(bill.id);
    try {
      await onUpdatePaymentStatus(bill.id, 'partial', Math.min(amt, bill.grandTotal || amt));
      setEditingPartialId(null);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Shared Bill History
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {monthFilterMode === 'month' ? formatMonthLabel(selectedMonth) : 'All Months'}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            {filtered.length} {filtered.length === 1 ? 'record shown' : 'records shown'}
            {bills.length >= 500 && (
              <>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">Showing latest 500 records</span>
              </>
            )}
          </p>
        </div>

        <SwipeCarousel
          className="min-w-0"
          contentClassName="flex items-center gap-2 min-w-max"
          fadeColor="#f4f7fa"
          fadeWidth={20}
          ariaLabel="History actions"
        >
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMonthFilterMode('month');
                setSelectedMonth((m) => shiftMonthKey(m, -1));
              }}
              title="Previous month"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setMonthFilterMode((mode) => (mode === 'month' ? 'all' : 'month'))
              }
              title="Toggle current month vs all months"
              className="px-2.5 py-1 text-xs font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
            >
              {monthFilterMode === 'month' ? formatMonthLabel(selectedMonth) : 'All Months'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMonthFilterMode('month');
                setSelectedMonth((m) => shiftMonthKey(m, 1));
              }}
              title="Next month"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            title="Export filtered rows to CSV for Excel"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0F2D5E] rounded-lg hover:bg-[#15538E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Bill
          </button>
        </SwipeCarousel>
      </div>

      {/* Monthly Revenue Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Total Billed</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1 truncate">
            {formatCurrency(summary.billed, currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-emerald-700">Collected</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-800 mt-1 truncate">
            {formatCurrency(summary.collected, currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-rose-700">Pending Due</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-800 mt-1 truncate">
            {formatCurrency(summary.pending, currency)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Bills Issued</div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#0F2D5E] mt-1">
            {summary.count}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            {summary.paidCount} paid · {summary.pendingCount} pending
            {summary.quoteCount > 0 ? ` · ${summary.quoteCount} ${summary.quoteCount === 1 ? 'quote' : 'quotes'}` : ''}
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by bill no., customer, phone, or date..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1394CC]/30 focus:border-[#1394CC]"
          />
        </div>

        <SwipeCarousel
          className="min-w-0"
          contentClassName="flex items-center gap-2 min-w-max"
          fadeColor="#f4f7fa"
          fadeWidth={24}
          ariaLabel="Bill history filters"
        >
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
            {(
              [
                { id: 'all', label: 'All Status' },
                { id: 'paid', label: 'Paid' },
                { id: 'partial', label: 'Partial' },
                { id: 'unpaid', label: 'Unpaid' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'bill', label: 'Bills' },
                { id: 'quote', label: 'Quotes' },
                { id: 'memo', label: 'Cash Memo' },
                { id: 'gst', label: 'GST' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id);
                  if (tab.id === 'quote') setStatusFilter('all');
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </SwipeCarousel>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="h-4 w-24 bg-slate-200 rounded" />
                <div className="h-4 w-48 bg-slate-100 rounded flex-1 max-w-xs" />
                <div className="h-4 w-20 bg-slate-200 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <FileText className="w-9 h-9 text-slate-300 mx-auto mb-3" />
            <h2 className="text-sm font-semibold text-slate-900">
              {bills.length === 0
                ? 'No saved bills yet'
                : 'No bills match your current month or filters'}
            </h2>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              {bills.length === 0
                ? 'Save your first Cash Memo or Tax Invoice from the editor to view it here.'
                : 'Try switching to All Months or clearing your search keywords.'}
            </p>
            {bills.length === 0 ? (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0F2D5E] rounded-lg hover:bg-[#15538E] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Bill
              </button>
            ) : (
              monthFilterMode === 'month' && (
                <button
                  type="button"
                  onClick={() => setMonthFilterMode('all')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#0F2D5E] bg-[#EFF6FC] rounded-lg hover:bg-[#E1EEF9] transition-colors cursor-pointer"
                >
                  Show All Months
                </button>
              )
            )}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((bill) => {
                const isConfirming = confirmDeleteId === bill.id;
                const isQuote = bill.docType === 'quote';
                const status: PaymentStatus = bill.paymentStatus || 'unpaid';
                const qStatus: QuoteStatus = bill.quoteStatus || 'draft';
                const meta = getThemeMeta(bill.templateId);
                return (
                  <div key={bill.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-bold text-[#0F2D5E] tabular-nums flex items-center gap-2">
                          <span>{bill.billNumber}</span>
                          {isQuote && (
                            <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-sky-800">
                              Quote
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {formatDisplayDate(bill.billDate)} · {bill.docTitle}
                          {isQuote && bill.validUntil ? ` · Valid till ${formatDisplayDate(bill.validUntil)}` : ''}
                          {bill.pageCount > 1 ? ` · ${bill.pageCount}p` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(bill.grandTotal, bill.currencySymbol || '₹')}
                        </div>
                        {!isQuote && status === 'partial' && (
                          <div className="text-[11px] font-mono text-amber-700 tabular-nums">
                            Paid {formatCurrency(bill.paidAmount || 0, bill.currencySymbol || '₹')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-sm text-slate-800 break-words">
                      {bill.customerName || (
                        <span className="text-slate-400 italic">Unnamed customer</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {isQuote ? (
                        <select
                          value={qStatus}
                          disabled={updatingStatusId === bill.id}
                          onChange={(e) =>
                            handleQuoteStatusChange(bill.id, e.target.value as QuoteStatus)
                          }
                          aria-label={`Quote status for ${bill.billNumber}`}
                          className={`text-xs font-semibold px-2 py-1 rounded border cursor-pointer focus:outline-none ${QUOTE_STATUS_STYLE[qStatus]}`}
                        >
                          <option value="draft">Draft</option>
                          <option value="sent">Sent</option>
                          <option value="accepted">Accepted</option>
                        </select>
                      ) : (
                        <select
                          value={status}
                          disabled={updatingStatusId === bill.id}
                          onChange={(e) =>
                            handleStatusChange(bill, e.target.value as PaymentStatus)
                          }
                          aria-label={`Payment status for ${bill.billNumber}`}
                          className={`text-xs font-semibold px-2 py-1 rounded border cursor-pointer focus:outline-none ${STATUS_STYLE[status]}`}
                        >
                          <option value="unpaid">Unpaid</option>
                          <option value="partial">Partial</option>
                          <option value="paid">Paid</option>
                        </select>
                      )}

                      <span className="text-[11px] text-slate-500 truncate">
                        {meta.name}
                        {bill.updatedByEmail ? ` · ${shortEmail(bill.updatedByEmail)}` : ''}
                      </span>
                    </div>

                    {editingPartialId === bill.id && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={partialDraftAmount}
                          onChange={(e) => setPartialDraftAmount(e.target.value)}
                          placeholder={`Paid amount (${bill.currencySymbol || '₹'})`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-amber-300 rounded focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={updatingStatusId === bill.id}
                          onClick={() => handleSavePartial(bill)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-white bg-amber-600 rounded cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPartialId(null)}
                          className="px-2 py-1.5 text-xs text-slate-600 bg-slate-100 rounded cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100">
                      {isConfirming ? (
                        <div className="flex items-center gap-2 w-full justify-end">
                          <span className="text-xs text-red-700 font-medium">Delete bill?</span>
                          <button
                            type="button"
                            disabled={deletingId === bill.id}
                            onClick={() => handleConfirmDelete(bill.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            {deletingId === bill.id ? 'Removing...' : 'Confirm'}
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
                          contentClassName="flex items-center justify-end gap-2 min-w-max"
                          ariaLabel="Bill actions"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenBill(bill)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2D5E] bg-[#EFF6FC] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <PencilLine className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {isQuote ? (
                            <button
                              type="button"
                              onClick={() => onConvertQuoteToBill(bill)}
                              title="Convert quote to bill"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-900 border border-sky-200 bg-sky-50 rounded-md hover:bg-sky-100 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              Convert
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onMakeReceipt(bill)}
                              title="Make payment receipt"
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-emerald-800 border border-emerald-200 bg-emerald-50 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Receipt
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onShareBillWhatsApp(bill)}
                            title="Share via WhatsApp"
                            className="p-1.5 text-emerald-700 border border-emerald-200 bg-emerald-50 rounded-md hover:bg-emerald-100 shrink-0 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateBill(bill)}
                            title="Duplicate"
                            className="p-1.5 text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportBillPdf(bill)}
                            title="Download PDF"
                            className="p-1.5 text-[#1394CC] border border-slate-200 rounded-md hover:bg-slate-50 shrink-0 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(bill.id)}
                            title="Delete"
                            className="p-1.5 text-red-600 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 shrink-0 cursor-pointer"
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
                    <th className="px-4 py-3 whitespace-nowrap">Bill No.</th>
                    <th className="px-4 py-3 whitespace-nowrap">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 whitespace-nowrap">Design &amp; Type</th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Amount</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((bill) => {
                    const isConfirming = confirmDeleteId === bill.id;
                    const isQuote = bill.docType === 'quote';
                    const status: PaymentStatus = bill.paymentStatus || 'unpaid';
                    const qStatus: QuoteStatus = bill.quoteStatus || 'draft';
                    const meta = getThemeMeta(bill.templateId);
                    return (
                      <tr key={bill.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3 font-mono font-semibold text-[#0F2D5E] whitespace-nowrap tabular-nums">
                          <div>{bill.billNumber}</div>
                          {isQuote && (
                            <div className="text-[10px] font-sans font-semibold uppercase tracking-wider text-sky-700 mt-0.5">
                              Quote
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap tabular-nums">
                          <div>{formatDisplayDate(bill.billDate)}</div>
                          {isQuote && bill.validUntil && (
                            <div className="text-[10.5px] text-slate-400 mt-0.5">
                              Valid {formatDisplayDate(bill.validUntil)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-800 max-w-xs">
                          <div className="truncate">
                            {bill.customerName || (
                              <span className="text-slate-400 italic">Unnamed customer</span>
                            )}
                          </div>
                          {bill.updatedByEmail && (
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              Saved by {shortEmail(bill.updatedByEmail)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          <div>
                            {bill.docTitle}
                            {bill.pageCount > 1 ? ` · ${bill.pageCount}p` : ''}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{meta.name}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isQuote ? (
                            <select
                              value={qStatus}
                              disabled={updatingStatusId === bill.id}
                              onChange={(e) =>
                                handleQuoteStatusChange(bill.id, e.target.value as QuoteStatus)
                              }
                              aria-label={`Quote status for ${bill.billNumber}`}
                              className={`text-xs font-semibold px-2 py-0.5 rounded border cursor-pointer focus:outline-none ${QUOTE_STATUS_STYLE[qStatus]}`}
                            >
                              <option value="draft">Draft</option>
                              <option value="sent">Sent</option>
                              <option value="accepted">Accepted</option>
                            </select>
                          ) : editingPartialId === bill.id ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={partialDraftAmount}
                                onChange={(e) => setPartialDraftAmount(e.target.value)}
                                placeholder="Paid"
                                className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-amber-300 rounded focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={updatingStatusId === bill.id}
                                onClick={() => handleSavePartial(bill)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-amber-600 rounded cursor-pointer"
                              >
                                OK
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPartialId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <div>
                              <select
                                value={status}
                                disabled={updatingStatusId === bill.id}
                                onChange={(e) =>
                                  handleStatusChange(bill, e.target.value as PaymentStatus)
                                }
                                aria-label={`Payment status for ${bill.billNumber}`}
                                className={`text-xs font-semibold px-2 py-0.5 rounded border cursor-pointer focus:outline-none ${STATUS_STYLE[status]}`}
                              >
                                <option value="unpaid">Unpaid</option>
                                <option value="partial">Partial</option>
                                <option value="paid">Paid</option>
                              </select>
                              {status === 'partial' && (
                                <div className="text-[10px] font-mono text-amber-700 tabular-nums mt-0.5">
                                  Paid{' '}
                                  {formatCurrency(
                                    bill.paidAmount || 0,
                                    bill.currencySymbol || '₹'
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                          {formatCurrency(bill.grandTotal, bill.currencySymbol || '₹')}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isConfirming ? (
                            <div className="inline-flex items-center gap-2">
                              <span className="text-xs text-red-700 font-medium">Delete?</span>
                              <button
                                type="button"
                                disabled={deletingId === bill.id}
                                onClick={() => handleConfirmDelete(bill.id)}
                                className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                              >
                                {deletingId === bill.id ? 'Removing...' : 'Confirm'}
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
                                onClick={() => onOpenBill(bill)}
                                title="Open & Edit"
                                className="p-1.5 text-slate-500 hover:text-[#0F2D5E] hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              >
                                <PencilLine className="w-4 h-4" />
                              </button>
                              {isQuote ? (
                                <button
                                  type="button"
                                  onClick={() => onConvertQuoteToBill(bill)}
                                  title="Convert Quote to Bill"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded hover:bg-sky-100 transition-colors cursor-pointer mr-0.5"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                  Convert
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onMakeReceipt(bill)}
                                  title="Make payment receipt"
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                                >
                                  <Receipt className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onShareBillWhatsApp(bill)}
                                title="Share via WhatsApp"
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors cursor-pointer"
                              >
                                <Share2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateBill(bill)}
                                title="Duplicate as new bill"
                                className="p-1.5 text-slate-500 hover:text-[#0F2D5E] hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onExportBillPdf(bill)}
                                title="Download PDF"
                                className="p-1.5 text-slate-500 hover:text-[#1394CC] hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(bill.id)}
                                title="Delete bill"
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
  );
};

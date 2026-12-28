import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Search,
  Share2,
  Users,
  X,
} from 'lucide-react';
import {
  BusinessProfile,
  FirmWorkspaceId,
  SavedBill,
  SavedCustomer,
  SavedReceipt,
  SignatureAsset,
} from '../types/billing';
import { formatCurrency, formatDisplayDate, round2 } from '../lib/billingMath';
import {
  CustomerLedgerSummaryRow,
  exportCustomerLedgerToCsv,
  exportCustomerStatementToCsv,
  LedgerTransactionRow,
} from '../lib/csvExport';
import { PAYMENT_MODE_LABELS } from '../lib/defaults';
import { FIRMS, FirmConfig } from '../lib/firms';
import { FirmOverviewSummary, loadFirmOverviewSummary } from '../lib/firestoreService';
import {
  buildWhatsAppDueReminderUrl,
  exportPagesToPdf,
  printPagesReliably,
} from '../lib/pdfExport';
import { StatementSheetSet } from './StatementSheet';
import { SwipeCarousel } from './SwipeCarousel';
import { DcgWordmark } from './BrandWordmark';

interface LedgerViewProps {
  bills: SavedBill[];
  receipts: SavedReceipt[];
  customers: SavedCustomer[];
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  firm: FirmConfig;
  isLoading: boolean;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onSwitchFirm?: (firmId: FirmWorkspaceId) => void;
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

function normalizeCustomerKey(name: string, phone?: string): string {
  const cleanName = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleanName) return cleanName;
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  return digits ? `ph:${digits}` : 'walk-in-customer';
}

function getBillPaidAmount(bill: SavedBill): number {
  const grand = round2(Math.max(0, bill.grandTotal || 0));
  const status = bill.paymentStatus || 'unpaid';
  if (status === 'paid') return grand;
  if (status === 'partial') return round2(Math.min(grand, Math.max(0, bill.paidAmount || 0)));
  return 0;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  bills,
  receipts,
  customers,
  profile,
  signature,
  firm,
  isLoading,
  onNotify,
  onSwitchFirm,
}) => {
  const [subView, setSubView] = useState<'customers' | 'overview'>('customers');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [selectedCustomerKey, setSelectedCustomerKey] = useState<string | null>(null);
  const [statementExporting, setStatementExporting] = useState<'pdf' | 'print' | null>(null);
  const statementPageRefs = useRef<(HTMLDivElement | null)[]>([]);

  // 4-Firm Overview state (lazy loaded when opening the Overview sub-view)
  const [overviewMonth, setOverviewMonth] = useState<string>(() => getCurrentMonthKey());
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewRows, setOverviewRows] = useState<FirmOverviewSummary[] | null>(null);

  const currency = profile.currencySymbol || '₹';

  // Aggregate non-quote bills & receipts per normalized customer
  const ledgerData = useMemo(() => {
    const map = new Map<
      string,
      {
        summary: CustomerLedgerSummaryRow;
        bills: SavedBill[];
        receipts: SavedReceipt[];
        pendingBillNumbers: string[];
      }
    >();

    const directoryByKey = new Map<string, SavedCustomer>();
    for (const c of customers) {
      directoryByKey.set(normalizeCustomerKey(c.name, c.phone), c);
    }

    const ensureEntry = (rawName: string, rawPhone?: string, rawGstin?: string) => {
      const displayName = rawName.trim() || 'Walk-in Customer';
      const key = normalizeCustomerKey(displayName, rawPhone);
      let entry = map.get(key);
      if (!entry) {
        const dir = directoryByKey.get(key);
        entry = {
          summary: {
            key,
            name: dir?.name || displayName,
            phone: dir?.phone || rawPhone || '',
            gstin: dir?.gstin || rawGstin || '',
            billCount: 0,
            receiptCount: 0,
            totalBilled: 0,
            totalPaid: 0,
            balanceDue: 0,
            lastActivityDate: '',
          },
          bills: [],
          receipts: [],
          pendingBillNumbers: [],
        };
        map.set(key, entry);
      } else {
        if (!entry.summary.phone && rawPhone) entry.summary.phone = rawPhone;
        if (!entry.summary.gstin && rawGstin) entry.summary.gstin = rawGstin;
      }
      return entry;
    };

    // Track bills that already have receipts linked so we avoid double-counting payments
    const receiptsByBillId = new Map<string, number>();
    for (const r of receipts) {
      if (r.linkedBillId) {
        receiptsByBillId.set(
          r.linkedBillId,
          round2((receiptsByBillId.get(r.linkedBillId) || 0) + Math.max(0, r.amountReceived || 0))
        );
      }
    }

    for (const bill of bills) {
      if (bill.docType === 'quote') continue;
      const entry = ensureEntry(bill.customerName, bill.customerPhone, bill.customerGstin);
      const grand = round2(Math.max(0, bill.grandTotal || 0));
      const paid = getBillPaidAmount(bill);
      entry.bills.push(bill);
      entry.summary.billCount += 1;
      entry.summary.totalBilled = round2(entry.summary.totalBilled + grand);
      if (grand - paid > 0.01) {
        entry.pendingBillNumbers.push(bill.billNumber);
      }
      if (bill.billDate && bill.billDate > entry.summary.lastActivityDate) {
        entry.summary.lastActivityDate = bill.billDate;
      }
    }

    for (const r of receipts) {
      const entry = ensureEntry(r.receivedFrom, r.customerPhone, r.customerGstin);
      entry.receipts.push(r);
      entry.summary.receiptCount += 1;
      if (r.receiptDate && r.receiptDate > entry.summary.lastActivityDate) {
        entry.summary.lastActivityDate = r.receiptDate;
      }
    }

    // Reconcile paid amount per customer:
    // Use actual receipts sum + any bill-level marked paidAmount not covered by receipts so legacy marked-paid bills stay accurate.
    for (const entry of map.values()) {
      let paidSum = 0;
      for (const r of entry.receipts) {
        paidSum = round2(paidSum + Math.max(0, r.amountReceived || 0));
      }
      for (const b of entry.bills) {
        const billPaid = getBillPaidAmount(b);
        const linkedReceiptPaid = receiptsByBillId.get(b.id) || 0;
        if (billPaid > linkedReceiptPaid + 0.01) {
          paidSum = round2(paidSum + (billPaid - linkedReceiptPaid));
        }
      }
      entry.summary.totalPaid = paidSum;
      entry.summary.balanceDue = round2(Math.max(0, entry.summary.totalBilled - paidSum));
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.summary.balanceDue !== a.summary.balanceDue) {
        return b.summary.balanceDue - a.summary.balanceDue;
      }
      return b.summary.totalBilled - a.summary.totalBilled;
    });
  }, [bills, receipts, customers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledgerData.filter((entry) => {
      if (pendingOnly && entry.summary.balanceDue <= 0.01) return false;
      if (!q) return true;
      return (
        entry.summary.name.toLowerCase().includes(q) ||
        entry.summary.phone.toLowerCase().includes(q) ||
        entry.summary.gstin.toLowerCase().includes(q)
      );
    });
  }, [ledgerData, searchQuery, pendingOnly]);

  const ledgerKpis = useMemo(() => {
    let totalBilled = 0;
    let totalPaid = 0;
    let totalDue = 0;
    let debtorsCount = 0;
    for (const entry of ledgerData) {
      totalBilled = round2(totalBilled + entry.summary.totalBilled);
      totalPaid = round2(totalPaid + entry.summary.totalPaid);
      totalDue = round2(totalDue + entry.summary.balanceDue);
      if (entry.summary.balanceDue > 0.01) debtorsCount += 1;
    }
    return {
      customerCount: ledgerData.length,
      debtorsCount,
      totalBilled,
      totalPaid,
      totalDue,
    };
  }, [ledgerData]);

  const selectedEntry = useMemo(
    () => (selectedCustomerKey ? ledgerData.find((e) => e.summary.key === selectedCustomerKey) || null : null),
    [ledgerData, selectedCustomerKey]
  );

  // Build chronological transactions for the selected customer statement
  const selectedTransactions = useMemo<LedgerTransactionRow[]>(() => {
    if (!selectedEntry) return [];
    const items: {
      id: string;
      date: string;
      order: number;
      type: 'bill' | 'receipt';
      refNo: string;
      particulars: string;
      debit: number;
      credit: number;
    }[] = [];

    const receiptsByBillId = new Map<string, number>();
    for (const r of selectedEntry.receipts) {
      if (r.linkedBillId) {
        receiptsByBillId.set(
          r.linkedBillId,
          round2((receiptsByBillId.get(r.linkedBillId) || 0) + Math.max(0, r.amountReceived || 0))
        );
      }
      items.push({
        id: `rec_${r.id}`,
        date: r.receiptDate || '',
        order: 1,
        type: 'receipt',
        refNo: r.receiptNumber,
        particulars: `${PAYMENT_MODE_LABELS[r.paymentMode] || r.paymentMode}${
          r.linkedBillNumber ? ` · Against ${r.linkedBillNumber}` : r.paymentFor ? ` · ${r.paymentFor}` : ''
        }`,
        debit: 0,
        credit: round2(Math.max(0, r.amountReceived || 0)),
      });
    }

    for (const b of selectedEntry.bills) {
      items.push({
        id: `bill_${b.id}`,
        date: b.billDate || '',
        order: 0,
        type: 'bill',
        refNo: b.billNumber,
        particulars: `${b.docTitle}${b.gstEnabled ? ` (${b.gstRate}% GST)` : ''}`,
        debit: round2(Math.max(0, b.grandTotal || 0)),
        credit: 0,
      });

      const billPaid = getBillPaidAmount(b);
      const linkedReceiptPaid = receiptsByBillId.get(b.id) || 0;
      const directPaidDelta = round2(billPaid - linkedReceiptPaid);
      if (directPaidDelta > 0.01) {
        items.push({
          id: `billpaid_${b.id}`,
          date: b.billDate || '',
          order: 2,
          type: 'receipt',
          refNo: b.billNumber,
          particulars: `Payment recorded on bill (${b.paymentStatus})`,
          debit: 0,
          credit: directPaidDelta,
        });
      }
    }

    items.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
      return a.order - b.order;
    });

    let running = 0;
    return items.map((it) => {
      running = round2(running + it.debit - it.credit);
      return {
        id: it.id,
        date: it.date,
        type: it.type,
        refNo: it.refNo,
        particulars: it.particulars,
        debit: it.debit,
        credit: it.credit,
        runningBalance: running,
      };
    });
  }, [selectedEntry]);

  // Close statement drawer on Escape when not actively exporting
  useEffect(() => {
    if (!selectedEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !statementExporting) {
        setSelectedCustomerKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEntry, statementExporting]);

  // Trigger offscreen Statement PDF export / Print
  useEffect(() => {
    if (!statementExporting || !selectedEntry) return;
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (cancelled) return;
      const nodes = statementPageRefs.current.filter((n): n is HTMLDivElement => n !== null);
      const safeCust = selectedEntry.summary.name.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 28);
      const baseName = `${firm.billPrefix}-Statement-${safeCust || 'Customer'}`;
      try {
        if (!nodes.length) return;
        if (statementExporting === 'pdf') {
          await exportPagesToPdf(nodes, baseName);
          onNotify(`Downloaded ${baseName}.pdf`, 'success');
        } else {
          const printMode = await printPagesReliably(nodes, baseName);
          if (printMode === 'blocked') {
            onNotify('Browser blocked print popup — tap Download PDF to print.', 'info');
          }
        }
      } catch (err) {
        console.error(err);
        onNotify('Could not prepare statement. Please try again.', 'error');
      } finally {
        if (!cancelled) {
          statementPageRefs.current = [];
          setStatementExporting(null);
        }
      }
    };
    const timer = window.setTimeout(run, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [statementExporting, selectedEntry, firm.billPrefix, onNotify]);

  const fetchOverview = useCallback(
    async (monthKey: string) => {
      setOverviewLoading(true);
      setOverviewError(null);
      try {
        const results = await Promise.all(
          FIRMS.map((f) => loadFirmOverviewSummary(f.id, monthKey))
        );
        setOverviewRows(results);
      } catch (err) {
        console.error(err);
        setOverviewError('Could not load cross-firm summary. Check your connection and try again.');
      } finally {
        setOverviewLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (subView === 'overview') {
      void fetchOverview(overviewMonth);
    }
  }, [subView, overviewMonth, fetchOverview]);

  const overviewTotals = useMemo(() => {
    if (!overviewRows) return null;
    return overviewRows.reduce(
      (acc, r) => ({
        totalBilled: round2(acc.totalBilled + r.totalBilled),
        totalCollected: round2(acc.totalCollected + r.totalCollected),
        totalPending: round2(acc.totalPending + r.totalPending),
        monthBilled: round2(acc.monthBilled + r.monthBilled),
        monthCollected: round2(acc.monthCollected + r.monthCollected),
        gstCollected: round2(acc.gstCollected + r.gstCollected),
        billCount: acc.billCount + r.billCount,
        quoteCount: acc.quoteCount + r.quoteCount,
        receiptCount: acc.receiptCount + r.receiptCount,
        receiptsTotal: round2(acc.receiptsTotal + r.receiptsTotal),
        cashTotal: round2(acc.cashTotal + r.cashTotal),
        upiTotal: round2(acc.upiTotal + r.upiTotal),
        bankTotal: round2(acc.bankTotal + r.bankTotal),
        otherTotal: round2(acc.otherTotal + r.otherTotal),
      }),
      {
        totalBilled: 0,
        totalCollected: 0,
        totalPending: 0,
        monthBilled: 0,
        monthCollected: 0,
        gstCollected: 0,
        billCount: 0,
        quoteCount: 0,
        receiptCount: 0,
        receiptsTotal: 0,
        cashTotal: 0,
        upiTotal: 0,
        bankTotal: 0,
        otherTotal: 0,
      }
    );
  }, [overviewRows]);

  const maxFirmBilled = useMemo(() => {
    if (!overviewRows || overviewRows.length === 0) return 1;
    return Math.max(1, ...overviewRows.map((r) => r.totalBilled));
  }, [overviewRows]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* Top Sub-View Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {subView === 'customers' ? 'Customer Ledger' : '4-Firm Overview'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {subView === 'customers'
              ? `${firm.name} · ${ledgerKpis.customerCount} customers · ${ledgerKpis.debtorsCount} with pending dues`
              : `Combined totals across all 4 firms · ${formatMonthLabel(overviewMonth)}`}
          </p>
        </div>

        <SwipeCarousel
          className="min-w-0"
          contentClassName="flex items-center gap-2 min-w-max"
          fadeColor="#f4f7fa"
          fadeWidth={20}
          ariaLabel="Ledger views"
        >
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setSubView('customers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'customers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Customers
            </button>
            <button
              type="button"
              onClick={() => setSubView('overview')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'overview'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              All 4 Firms
            </button>
          </div>
        </SwipeCarousel>
      </div>

      {subView === 'customers' ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-xs font-medium text-slate-500">Total Billed</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1 truncate">
                {formatCurrency(ledgerKpis.totalBilled, currency)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-xs font-medium text-emerald-700">Total Paid</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-800 mt-1 truncate">
                {formatCurrency(ledgerKpis.totalPaid, currency)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-xs font-medium text-rose-700">Total Balance Due</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-800 mt-1 truncate">
                {formatCurrency(ledgerKpis.totalDue, currency)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
              <div className="text-xs font-medium text-slate-500">Pending Customers</div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {ledgerKpis.debtorsCount}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                of {ledgerKpis.customerCount} active
              </div>
            </div>
          </div>

          {/* Search & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer, phone, or GSTIN..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-300"
              />
            </div>

            <SwipeCarousel
              className="min-w-0"
              contentClassName="flex items-center gap-2 min-w-max"
              fadeColor="#f4f7fa"
              fadeWidth={20}
              ariaLabel="Ledger filters and exports"
            >
              <button
                type="button"
                onClick={() => setPendingOnly((p) => !p)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  pendingOnly
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {pendingOnly ? 'Pending Dues Only' : 'Show Pending Only'}
              </button>

              <button
                type="button"
                onClick={() =>
                  exportCustomerLedgerToCsv(
                    filteredCustomers.map((e) => e.summary),
                    `${firm.billPrefix}-customer-ledger`
                  )
                }
                disabled={filteredCustomers.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                Export Ledger CSV
              </button>
            </SwipeCarousel>
          </div>

          {/* Customer Ledger Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {isLoading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Users className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                <div className="text-sm font-semibold text-slate-900">
                  {ledgerData.length === 0
                    ? 'No customer transactions yet'
                    : 'No customers match your filter'}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Save bills or payment receipts to automatically build each customer&apos;s running ledger.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredCustomers.map((entry) => {
                    const row = entry.summary;
                    const hasDue = row.balanceDue > 0.01;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => setSelectedCustomerKey(row.key)}
                        className="w-full text-left p-4 hover:bg-slate-50 transition-colors cursor-pointer space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {row.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              {[
                                row.phone,
                                `${row.billCount} ${row.billCount === 1 ? 'bill' : 'bills'}`,
                                `${row.receiptCount} ${row.receiptCount === 1 ? 'receipt' : 'receipts'}`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div
                              className={`text-sm font-mono font-bold tabular-nums ${
                                hasDue ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {hasDue ? formatCurrency(row.balanceDue, currency) : 'Settled'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                              Billed {formatCurrency(row.totalBilled, currency)}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3 whitespace-nowrap">Activity</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Total Billed</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Total Paid</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Balance Due</th>
                        <th className="px-4 py-3 text-right whitespace-nowrap">Statement</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredCustomers.map((entry) => {
                        const row = entry.summary;
                        const hasDue = row.balanceDue > 0.01;
                        return (
                          <tr
                            key={row.key}
                            onClick={() => setSelectedCustomerKey(row.key)}
                            className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                          >
                            <td className="px-4 py-3 max-w-xs">
                              <div className="font-semibold text-slate-900 truncate">{row.name}</div>
                              {(row.phone || row.gstin) && (
                                <div className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                                  {[row.phone, row.gstin ? `GST: ${row.gstin}` : '']
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              <div>
                                {row.billCount} bills · {row.receiptCount} receipts
                              </div>
                              {row.lastActivityDate && (
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  Last {formatDisplayDate(row.lastActivityDate)}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {formatCurrency(row.totalBilled, currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                              {formatCurrency(row.totalPaid, currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              <span className={hasDue ? 'text-rose-700' : 'text-emerald-700'}>
                                {hasDue ? formatCurrency(row.balanceDue, currency) : 'Settled'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCustomerKey(row.key);
                                }}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                              >
                                View
                              </button>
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
        </>
      ) : (
        /* ALL 4 FIRMS REVENUE & COLLECTIONS OVERVIEW */
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5 w-fit">
              <button
                type="button"
                onClick={() => setOverviewMonth((m) => shiftMonthKey(m, -1))}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                title="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 text-xs font-semibold text-slate-800 whitespace-nowrap">
                {formatMonthLabel(overviewMonth)}
              </span>
              <button
                type="button"
                onClick={() => setOverviewMonth((m) => shiftMonthKey(m, 1))}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                title="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void fetchOverview(overviewMonth)}
              disabled={overviewLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 w-fit cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
              Refresh All 4 Firms
            </button>
          </div>

          {overviewError && (
            <div className="px-4 py-3 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {overviewError}
            </div>
          )}

          {overviewLoading && !overviewRows ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : overviewTotals && overviewRows ? (
            <>
              {/* Combined KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
                  <div className="text-xs font-medium text-slate-500">Combined Billed</div>
                  <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1 truncate">
                    {formatCurrency(overviewTotals.totalBilled, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {formatMonthLabel(overviewMonth)}: {formatCurrency(overviewTotals.monthBilled, currency)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
                  <div className="text-xs font-medium text-emerald-700">Combined Collected</div>
                  <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-800 mt-1 truncate">
                    {formatCurrency(overviewTotals.totalCollected, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {overviewTotals.receiptCount} receipts issued
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
                  <div className="text-xs font-medium text-rose-700">Combined Pending Due</div>
                  <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-rose-800 mt-1 truncate">
                    {formatCurrency(overviewTotals.totalPending, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {overviewTotals.billCount} bills · {overviewTotals.quoteCount} quotes
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
                  <div className="text-xs font-medium text-slate-500">GST Collected</div>
                  <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1 truncate">
                    {formatCurrency(overviewTotals.gstCollected, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    Across GST invoices
                  </div>
                </div>
              </div>

              {/* Payment Mode Breakdown Bar */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Receipt Collections by Mode
                  </h2>
                  <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                    Total {formatCurrency(overviewTotals.receiptsTotal, currency)}
                  </span>
                </div>
                {overviewTotals.receiptsTotal > 0 ? (
                  <>
                    <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100">
                      <div
                        className="h-full bg-emerald-600"
                        style={{
                          width: `${(overviewTotals.upiTotal / overviewTotals.receiptsTotal) * 100}%`,
                        }}
                        title="UPI"
                      />
                      <div
                        className="h-full bg-sky-600"
                        style={{
                          width: `${(overviewTotals.bankTotal / overviewTotals.receiptsTotal) * 100}%`,
                        }}
                        title="Bank Transfer"
                      />
                      <div
                        className="h-full bg-slate-700"
                        style={{
                          width: `${(overviewTotals.cashTotal / overviewTotals.receiptsTotal) * 100}%`,
                        }}
                        title="Cash"
                      />
                      <div
                        className="h-full bg-amber-500"
                        style={{
                          width: `${(overviewTotals.otherTotal / overviewTotals.receiptsTotal) * 100}%`,
                        }}
                        title="Cheque / Card"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 tabular-nums font-mono">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                        UPI: {formatCurrency(overviewTotals.upiTotal, currency)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-sky-600" />
                        Bank: {formatCurrency(overviewTotals.bankTotal, currency)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-slate-700" />
                        Cash: {formatCurrency(overviewTotals.cashTotal, currency)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                        Cheque/Card: {formatCurrency(overviewTotals.otherTotal, currency)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500">
                    No receipts recorded across the 4 firms yet.
                  </p>
                )}
              </div>

              {/* Per-Firm Comparison */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Firm-by-Firm Breakdown
                  </h2>
                  <span className="text-[11px] text-slate-500">Click a firm to switch</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {overviewRows.map((row) => {
                    const fc = FIRMS.find((f) => f.id === row.firmId)!;
                    const barPct = Math.max(2, Math.round((row.totalBilled / maxFirmBilled) * 100));
                    const paidPct =
                      row.totalBilled > 0
                        ? Math.min(100, Math.round((row.totalCollected / row.totalBilled) * 100))
                        : 0;
                    return (
                      <div
                        key={row.firmId}
                        className="p-4 sm:p-5 hover:bg-slate-50/80 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`flex items-center justify-center shrink-0 ${
                                fc.id === 'prokrit'
                                  ? 'w-9 h-9 p-0'
                                  : fc.id === 'dcg'
                                  ? 'w-14 h-9 p-1 rounded-md border border-slate-200 bg-white'
                                  : fc.id === 'aqua-pets'
                                  ? 'w-9 h-9 p-0.5 rounded-md border border-slate-200 bg-white'
                                  : 'w-9 h-9 p-1 rounded-md border border-slate-200 bg-white'
                              }`}
                            >
                              <img
                                src={fc.iconLogoSrc}
                                alt={fc.name}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {fc.id === 'dcg' ? (
                                  <DcgWordmark
                                    surface="light-surface"
                                    heightPx={13}
                                    maxWidth="200px"
                                    align="left"
                                  />
                                ) : (
                                  <span className="text-sm font-bold text-slate-900 truncate">
                                    {fc.name}
                                  </span>
                                )}
                                {fc.id === firm.id && (
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                    Active
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                                {row.billCount} bills · {row.quoteCount} quotes · {row.receiptCount} receipts
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 sm:gap-6 text-right font-mono tabular-nums shrink-0 flex-wrap">
                            <div>
                              <div className="text-[10px] font-sans uppercase text-slate-400">
                                Billed
                              </div>
                              <div className="text-sm font-bold text-slate-900">
                                {formatCurrency(row.totalBilled, currency)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-sans uppercase text-emerald-700">
                                Collected
                              </div>
                              <div className="text-sm font-bold text-emerald-700">
                                {formatCurrency(row.totalCollected, currency)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-sans uppercase text-rose-700">
                                Due
                              </div>
                              <div className="text-sm font-bold text-rose-700">
                                {formatCurrency(row.totalPending, currency)}
                              </div>
                            </div>
                            {onSwitchFirm && fc.id !== firm.id && (
                              <button
                                type="button"
                                onClick={() => onSwitchFirm(fc.id)}
                                className="font-sans px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                              >
                                Open
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Subtle comparison bar */}
                        <div className="mt-3 flex items-center gap-3">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full overflow-hidden flex"
                              style={{ width: `${row.totalBilled > 0 ? barPct : 0}%` }}
                            >
                              <div
                                className="h-full"
                                style={{
                                  width: `${paidPct}%`,
                                  backgroundColor: fc.accentHex,
                                }}
                              />
                              <div
                                className="h-full bg-rose-300"
                                style={{ width: `${Math.max(0, 100 - paidPct)}%` }}
                              />
                            </div>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 w-16 text-right shrink-0">
                            {paidPct}% paid
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Customer Statement Drawer / Modal */}
      {selectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
          onClick={() => setSelectedCustomerKey(null)}
        >
          <div
            className="w-full max-w-2xl bg-white h-full flex flex-col shadow-2xl border-l border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Account Statement · {firm.name}
                </div>
                <h2 className="text-lg font-bold text-slate-900 truncate mt-0.5">
                  {selectedEntry.summary.name}
                </h2>
                <div className="text-xs text-slate-500 font-mono mt-0.5">
                  {[
                    selectedEntry.summary.phone,
                    selectedEntry.summary.gstin ? `GSTIN: ${selectedEntry.summary.gstin}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No phone or GSTIN saved'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerKey(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Metrics */}
            <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] border-b border-slate-200 grid grid-cols-3 gap-3 shrink-0">
              <div>
                <div className="text-[11px] text-slate-500">Total Billed</div>
                <div className="text-sm sm:text-base font-mono font-bold tabular-nums text-slate-900">
                  {formatCurrency(selectedEntry.summary.totalBilled, currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-emerald-700">Total Paid</div>
                <div className="text-sm sm:text-base font-mono font-bold tabular-nums text-emerald-800">
                  {formatCurrency(selectedEntry.summary.totalPaid, currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-rose-700">Balance Due</div>
                <div
                  className={`text-sm sm:text-base font-mono font-bold tabular-nums ${
                    selectedEntry.summary.balanceDue > 0.01 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(selectedEntry.summary.balanceDue, currency)}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 bg-white shrink-0">
              <SwipeCarousel
                fadeColor="#ffffff"
                fadeWidth={20}
                contentClassName="flex items-center gap-2 min-w-max"
                ariaLabel="Statement actions"
              >
                <button
                  type="button"
                  onClick={() => setStatementExporting('pdf')}
                  disabled={statementExporting !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: firm.accentHex }}
                >
                  <Download className="w-3.5 h-3.5" />
                  {statementExporting === 'pdf' ? 'Exporting...' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setStatementExporting('print')}
                  disabled={statementExporting !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {statementExporting === 'print' ? 'Preparing...' : 'Print A4'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportCustomerStatementToCsv(
                      selectedEntry.summary.name,
                      selectedTransactions,
                      `${firm.billPrefix}-statement-${selectedEntry.summary.name.replace(/[^a-zA-Z0-9]+/g, '-')}`
                    )
                  }
                  disabled={selectedTransactions.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  CSV
                </button>
                {selectedEntry.summary.balanceDue > 0.01 && (
                  <a
                    href={buildWhatsAppDueReminderUrl({
                      phone: selectedEntry.summary.phone,
                      businessName: profile.businessName || firm.name,
                      customerName: selectedEntry.summary.name,
                      balanceLabel: formatCurrency(selectedEntry.summary.balanceDue, currency),
                      pendingBillNumbers: selectedEntry.pendingBillNumbers,
                      upiId: profile.upiId,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    WhatsApp Reminder
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </SwipeCarousel>
            </div>

            {/* Transaction List */}
            <div className="flex-1 overflow-y-auto clean-scroll p-4 sm:p-6">
              {selectedTransactions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No transactions recorded for this customer.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="px-3 py-2.5 whitespace-nowrap">Date</th>
                          <th className="px-3 py-2.5 whitespace-nowrap">Ref</th>
                          <th className="px-3 py-2.5">Particulars</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Billed</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Paid</th>
                          <th className="px-3 py-2.5 text-right whitespace-nowrap">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedTransactions.map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-slate-600">
                              {formatDisplayDate(tx.date)}
                            </td>
                            <td
                              className={`px-3 py-2.5 font-mono font-semibold whitespace-nowrap ${
                                tx.type === 'bill' ? 'text-[#0F2D5E]' : 'text-emerald-700'
                              }`}
                            >
                              {tx.refNo}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 min-w-[140px]">
                              {tx.particulars}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {tx.debit > 0 ? formatCurrency(tx.debit, currency) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                              {tx.credit > 0 ? formatCurrency(tx.credit, currency) : '—'}
                            </td>
                            <td
                              className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                tx.runningBalance > 0.01 ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {formatCurrency(tx.runningBalance, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Offscreen A4 Statement render target for PDF & Print */}
      {selectedEntry && statementExporting && (
        <div
          className="no-print fixed -left-[12000px] top-0 pointer-events-none opacity-100"
          aria-hidden="true"
        >
          <StatementSheetSet
            customer={selectedEntry.summary}
            transactions={selectedTransactions}
            profile={profile}
            signature={signature}
            firm={firm}
            pageRefs={statementPageRefs}
          />
        </div>
      )}
    </div>
  );
};

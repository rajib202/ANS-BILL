import { SavedBill, SavedReceipt } from '../types/billing';
import { formatDisplayDate, round2 } from './billingMath';
import { PAYMENT_MODE_LABELS } from './defaults';

/**
 * Safely escapes a single CSV cell and neutralizes spreadsheet formula injection
 * (`=`, `+`, `-`, `@`, tab, CR) while keeping pure numeric cells readable in Excel.
 */
function csvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '""';
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? String(raw) : '0';
  }
  let text = String(raw).replace(/\r?\n/g, ' ').trim();
  if (/^[\s\u00a0\ufeff]*[=+\-@\t\r]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ];
  // UTF-8 BOM guarantees Microsoft Excel renders the ₹ symbol cleanly
  const content = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeName = filename.replace(/[^a-zA-Z0-9_\-.]/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName.endsWith('.csv') ? safeName : `${safeName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBillsToCsv(bills: SavedBill[], filenameBase: string): void {
  const headers = [
    'Type',
    'Document No.',
    'Date',
    'Valid Until',
    'Title',
    'Customer Name',
    'Phone',
    'Customer GSTIN',
    'HSN/SAC Codes',
    'Subtotal',
    'Discount',
    'Taxable Value',
    'GST Mode',
    'GST Rate (%)',
    'CGST',
    'SGST',
    'IGST',
    'Round Off',
    'Grand Total',
    'Status',
    'Paid Amount',
    'Balance Due',
    'Notes',
  ];

  const rows = bills.map((bill) => {
    const isQuote = bill.docType === 'quote';
    const grand = round2(bill.grandTotal || 0);
    const taxable = round2(Math.max(0, (bill.subtotal || 0) - (bill.discountAmount || 0)));
    const gstAmt = bill.gstEnabled ? round2(bill.gstAmount || 0) : 0;
    const cgst = bill.gstEnabled && bill.gstMode === 'CGST_SGST' ? round2(gstAmt / 2) : 0;
    const sgst = bill.gstEnabled && bill.gstMode === 'CGST_SGST' ? round2(gstAmt - cgst) : 0;
    const igst = bill.gstEnabled && bill.gstMode === 'IGST' ? gstAmt : 0;
    const status = bill.paymentStatus || 'unpaid';
    const paid = isQuote
      ? 0
      : status === 'paid'
        ? grand
        : status === 'partial'
          ? round2(Math.min(grand, Math.max(0, bill.paidAmount || 0)))
          : 0;
    const due = isQuote ? 0 : round2(Math.max(0, grand - paid));
    const hsnList = Array.from(
      new Set(
        (bill.items || [])
          .map((it) => String(it.hsnCode || '').trim())
          .filter(Boolean)
      )
    ).join('; ');

    return [
      isQuote ? 'Quotation' : 'Bill',
      bill.billNumber,
      formatDisplayDate(bill.billDate),
      isQuote && bill.validUntil ? formatDisplayDate(bill.validUntil) : '',
      bill.docTitle,
      bill.customerName,
      bill.customerPhone || '',
      bill.customerGstin || '',
      hsnList,
      round2(bill.subtotal || 0),
      round2(bill.discountAmount || 0),
      taxable,
      bill.gstEnabled ? bill.gstMode : 'Non-GST',
      bill.gstEnabled ? bill.gstRate : 0,
      cgst,
      sgst,
      igst,
      round2(bill.roundOff || 0),
      grand,
      isQuote
        ? (bill.quoteStatus || 'draft').toUpperCase()
        : status === 'paid'
          ? 'Paid'
          : status === 'partial'
            ? 'Partial'
            : 'Unpaid',
      paid,
      due,
      bill.notes || '',
    ];
  });

  downloadCsvFile(filenameBase, headers, rows);
}

export function exportReceiptsToCsv(receipts: SavedReceipt[], filenameBase: string): void {
  const headers = [
    'Receipt No.',
    'Date',
    'Received From',
    'Phone',
    'Customer GSTIN',
    'Amount Received',
    'Payment Mode',
    'Reference / UTR',
    'Instrument Date',
    'Payment Towards',
    'Linked Bill No.',
    'Linked Bill Total',
    'Balance After Payment',
    'Notes',
  ];

  const rows = receipts.map((r) => [
    r.receiptNumber,
    formatDisplayDate(r.receiptDate),
    r.receivedFrom,
    r.customerPhone || '',
    r.customerGstin || '',
    round2(r.amountReceived || 0),
    PAYMENT_MODE_LABELS[r.paymentMode] || r.paymentMode,
    r.referenceNo || '',
    r.instrumentDate ? formatDisplayDate(r.instrumentDate) : '',
    r.paymentFor || '',
    r.linkedBillNumber || '',
    round2(r.linkedBillTotal || 0),
    round2(r.balanceAfterPayment || 0),
    r.notes || '',
  ]);

  downloadCsvFile(filenameBase, headers, rows);
}

export interface CustomerLedgerSummaryRow {
  key: string;
  name: string;
  phone: string;
  gstin: string;
  billCount: number;
  receiptCount: number;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
  lastActivityDate: string;
}

export function exportCustomerLedgerToCsv(
  rows: CustomerLedgerSummaryRow[],
  filenameBase: string
): void {
  const headers = [
    'Customer Name',
    'Phone',
    'GSTIN',
    'Bills Count',
    'Receipts Count',
    'Total Billed',
    'Total Paid',
    'Balance Due',
    'Last Activity Date',
  ];

  const csvRows = rows.map((r) => [
    r.name,
    r.phone,
    r.gstin,
    r.billCount,
    r.receiptCount,
    round2(r.totalBilled),
    round2(r.totalPaid),
    round2(r.balanceDue),
    r.lastActivityDate ? formatDisplayDate(r.lastActivityDate) : '',
  ]);

  downloadCsvFile(filenameBase, headers, csvRows);
}

export interface LedgerTransactionRow {
  id: string;
  date: string;
  type: 'bill' | 'receipt';
  refNo: string;
  particulars: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function exportCustomerStatementToCsv(
  customerName: string,
  transactions: LedgerTransactionRow[],
  filenameBase: string
): void {
  const headers = [
    'Customer',
    'Date',
    'Type',
    'Reference No.',
    'Particulars',
    'Billed (Debit)',
    'Paid (Credit)',
    'Running Balance',
  ];

  const rows = transactions.map((tx) => [
    customerName,
    formatDisplayDate(tx.date),
    tx.type === 'bill' ? 'Invoice / Bill' : 'Payment Receipt',
    tx.refNo,
    tx.particulars,
    round2(tx.debit),
    round2(tx.credit),
    round2(tx.runningBalance),
  ]);

  downloadCsvFile(filenameBase, headers, rows);
}

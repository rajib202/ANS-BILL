import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BillDraft,
  BillLineItem,
  BillTemplateId,
  BillTotals,
  BusinessProfile,
  SignatureAsset,
} from '../types/billing';
import {
  formatDisplayDate,
  formatPlainNumber,
  paginateBillItems,
  parseNumeric,
} from '../lib/billingMath';
import { DEFAULT_STAMP_URL, getLogoSrc, normalizeTemplateId } from '../lib/defaults';
import { ThemedFooter, ThemedHeader, ThemedTitleBadge } from './BillThemeGraphics';

interface BillSheetSetProps {
  bill: BillDraft;
  totals: BillTotals;
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  pageRefs?: React.MutableRefObject<(HTMLDivElement | null)[]>;
}

interface ThemeTokens {
  tableHeaderBg: string;
  tableBorder: string;
  rowTint: string;
  innerBorder: string;
  accentText: string;
  summaryBg: string;
  wordsBg: string;
  wordsBorder: string;
  bankBorder: string;
  bankRadius: string;
  totalTopBorder: string;
  headerDivider: string;
  billNoColor: string;
}

function getThemeTokens(id: BillTemplateId): ThemeTokens {
  switch (id) {
    case 'slate-indigo':
      return {
        tableHeaderBg: 'linear-gradient(90deg, #1e293b 0%, #334155 48%, #4f46e5 100%)',
        tableBorder: '#334155',
        rowTint: '#f5f7ff',
        innerBorder: '#cbd5e1',
        accentText: '#4338ca',
        summaryBg: '#f8fafc',
        wordsBg: '#f5f7ff',
        wordsBorder: '#c7d2fe',
        bankBorder: '#334155',
        bankRadius: '8px',
        totalTopBorder: '#1e293b',
        headerDivider: 'rgba(255,255,255,0.45)',
        billNoColor: '#312e81',
      };
    case 'emerald-teal':
      return {
        tableHeaderBg: 'linear-gradient(90deg, #064e3b 0%, #0f766e 52%, #14b8a6 100%)',
        tableBorder: '#065f46',
        rowTint: '#f0fdfa',
        innerBorder: '#a7dcd3',
        accentText: '#0f766e',
        summaryBg: '#f4fbfa',
        wordsBg: '#f0fdfa',
        wordsBorder: '#99f6e4',
        bankBorder: '#065f46',
        bankRadius: '10px',
        totalTopBorder: '#064e3b',
        headerDivider: 'rgba(255,255,255,0.55)',
        billNoColor: '#064e3b',
      };
    case 'charcoal-gold':
      return {
        tableHeaderBg: 'linear-gradient(90deg, #18181b 0%, #27272a 65%, #3f3f46 100%)',
        tableBorder: '#27272a',
        rowTint: '#f8f7f4',
        innerBorder: '#d6d3cb',
        accentText: '#926c2a',
        summaryBg: '#faf8f3',
        wordsBg: '#faf7f0',
        wordsBorder: '#dfcb9f',
        bankBorder: '#b0843c',
        bankRadius: '6px',
        totalTopBorder: '#18181b',
        headerDivider: 'rgba(227,192,123,0.45)',
        billNoColor: '#18181b',
      };
    case 'crimson-navy':
      return {
        tableHeaderBg: 'linear-gradient(90deg, #0f2347 0%, #1e3a6e 50%, #be123c 100%)',
        tableBorder: '#172554',
        rowTint: '#fdf4f5',
        innerBorder: '#d6c6cb',
        accentText: '#9f1239',
        summaryBg: '#fdf8f8',
        wordsBg: '#fdf4f5',
        wordsBorder: '#fecdd3',
        bankBorder: '#0f2347',
        bankRadius: '10px',
        totalTopBorder: '#0f2347',
        headerDivider: 'rgba(255,255,255,0.5)',
        billNoColor: '#0f2347',
      };
    default:
      return {
        tableHeaderBg: 'linear-gradient(90deg, #0d2a5b 0%, #165c96 52%, #1ea2dc 100%)',
        tableBorder: '#163663',
        rowTint: '#eff6fc',
        innerBorder: '#b8c7d8',
        accentText: '#0f2d5e',
        summaryBg: '#f8fbff',
        wordsBg: '#f8fbff',
        wordsBorder: '#cbd5e1',
        bankBorder: '#1b3b68',
        bankRadius: '10px',
        totalTopBorder: '#163663',
        headerDivider: 'rgba(255,255,255,0.65)',
        billNoColor: '#0f2d5e',
      };
  }
}

function renderTermText(term: string, proprietor: string) {
  const prop = proprietor.trim();
  if (prop && term.includes(prop)) {
    const idx = term.indexOf(prop);
    const before = term.slice(0, idx);
    const after = term.slice(idx + prop.length);
    return (
      <>
        {before}
        <strong className="font-bold text-[#0f172a]">{prop}</strong>
        {after}
      </>
    );
  }
  return term;
}

function formatQtyCell(qty: string): string {
  if (!qty || !qty.trim()) return '';
  return qty.trim();
}

function formatRateCell(rate: string): string {
  if (!rate || !rate.trim()) return '';
  const num = parseNumeric(rate);
  if (num === 0) return rate.trim();
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: rate.includes('.') ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(num);
}

export const BillSheetSet: React.FC<BillSheetSetProps> = ({
  bill,
  totals,
  profile,
  signature,
  pageRefs,
}) => {
  const activeTemplateId: BillTemplateId = normalizeTemplateId(
    bill.templateId ?? profile.templateId
  );
  const theme = getThemeTokens(activeTemplateId);

  const hasExtraSummaryRows = bill.discountEnabled || bill.gstEnabled;
  const pages = paginateBillItems(bill.items, hasExtraSummaryRows);
  const totalPages = pages.length;
  const useExactOriginalBadge =
    activeTemplateId === 'original' &&
    bill.docTitle.trim().toUpperCase() === 'BILL / CASH MEMO';
  const currency = bill.currencySymbol || '₹';

  const upiId = (profile.upiId || '').trim();
  const shouldShowQr = Boolean(bill.showUpiQr && upiId);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!shouldShowQr) {
      setUpiQrDataUrl('');
      return;
    }
    let cancelled = false;
    const payee = (profile.upiName || profile.businessName || 'ASSAM NET SOLUTIONS').trim();
    const params = new URLSearchParams({
      pa: upiId,
      pn: payee,
      cu: 'INR',
    });
    if (totals.grandTotal > 0) {
      params.set('am', totals.grandTotal.toFixed(2));
    }
    if (bill.billNumber.trim()) {
      params.set('tn', `Bill ${bill.billNumber.trim()}`);
    }
    const upiUri = `upi://pay?${params.toString()}`;

    QRCode.toDataURL(upiUri, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [shouldShowQr, upiId, profile.upiName, profile.businessName, totals.grandTotal, bill.billNumber]);

  const pageStartIndexes: number[] = [];
  let running = 0;
  for (const pageItems of pages) {
    pageStartIndexes.push(running);
    running += pageItems.length;
  }

  return (
    <div className="flex flex-col items-center gap-8 print-scale-reset">
      {pages.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === totalPages - 1;
        const startIdx = pageStartIndexes[pageIndex];

        let minRows = 0;
        if (totalPages === 1) {
          minRows = hasExtraSummaryRows ? 10 : 15;
        } else if (isLastPage) {
          minRows = Math.max(pageItems.length, hasExtraSummaryRows ? 6 : 8);
        } else {
          minRows = Math.max(pageItems.length, 15);
        }

        const blankCount = Math.max(0, minRows - pageItems.length);
        const rows: (BillLineItem | null)[] = [
          ...pageItems,
          ...Array.from({ length: blankCount }, () => null),
        ];

        const extraLinesCount =
          (isLastPage && hasExtraSummaryRows ? 1 : 0) +
          (isLastPage && bill.discountEnabled && totals.discountAmount > 0 ? 1 : 0) +
          (isLastPage && bill.gstEnabled ? (bill.gstMode === 'CGST_SGST' ? 2 : 1) : 0) +
          (isLastPage && hasExtraSummaryRows && totals.roundOff !== 0 ? 1 : 0);

        // Mathematically guaranteed to fit inside 1123px A4 height so the FULL 126px footer, Terms, and clean round stamp NEVER clip or touch.
        const maxRowsBudget = isLastPage
          ? hasExtraSummaryRows
            ? 336 - extraLinesCount * 22
            : 382
          : 576;
        const rowHeightPx = Math.max(
          20,
          Math.min(isLastPage ? 25.4 : 33, Math.floor((maxRowsBudget / Math.max(1, rows.length)) * 10) / 10)
        );

        const cleanDisplayBillNo = bill.billNumber || '';
        const cleanDisplayDate = formatDisplayDate(bill.billDate);

        return (
          <div
            key={`page-${pageIndex}`}
            ref={(el) => {
              if (pageRefs) pageRefs.current[pageIndex] = el;
            }}
            className="a4-export-page shadow-[0_14px_40px_-14px_rgba(15,45,94,0.25)] ring-1 ring-slate-200/80"
          >
            {/* ================= TOP BRAND HEADER (152px exact) ================= */}
            {activeTemplateId === 'original' ? (
              <div className="relative w-full shrink-0 bg-white" style={{ height: '152px' }}>
                <img
                  src={
                    profile.logoId && profile.logoId !== 'original'
                      ? '/assets/bill/header_bg_nologo.png'
                      : '/assets/bill/header_bg.png'
                  }
                  alt={profile.businessName}
                  className="w-full h-full object-fill block select-none"
                  draggable={false}
                />

                {profile.logoId && profile.logoId !== 'original' && (
                  <img
                    src={getLogoSrc(profile.logoId)}
                    alt={profile.businessName}
                    className="absolute object-contain select-none pointer-events-none"
                    style={{ left: '66px', top: '42px', width: '88px', height: '82px' }}
                    draggable={false}
                  />
                )}

                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="absolute flex flex-col justify-center"
                    style={{ left: '168px', top: '38px', width: '220px', height: '94px' }}
                  >
                      <div
                        className="font-extrabold tracking-tight leading-[1.02] uppercase"
                        style={{
                          color: '#0e2d5f',
                          fontSize: (profile.businessLine1 || '').length > 12 ? '20px' : '23px',
                        }}
                      >
                        {profile.businessLine1 || profile.businessName}
                      </div>
                      {profile.businessLine2 ? (
                        <div
                          className="font-extrabold tracking-tight leading-[1.04] uppercase"
                          style={{
                            color: '#13538e',
                            fontSize: profile.businessLine2.length > 12 ? '20px' : '23px',
                          }}
                        >
                          {profile.businessLine2}
                        </div>
                      ) : null}
                      {profile.tagline ? (
                        <div
                          className="italic font-medium leading-tight mt-1"
                          style={{ color: '#14699e', fontSize: '9.5px' }}
                        >
                          {profile.tagline}
                        </div>
                      ) : null}
                    </div>

                    <div
                      className="absolute flex flex-col justify-center gap-[2px] text-[#0f172a]"
                      style={{ left: '400px', top: '38px', width: '332px', height: '92px' }}
                    >
                      {profile.proprietor ? (
                        <div style={{ fontSize: '12px', lineHeight: 1.26 }}>
                          <span className="font-medium text-[#1e293b]">Proprietor: </span>
                          <span className="font-extrabold uppercase tracking-[0.01em] text-[#0b1526]">
                            {profile.proprietor}
                          </span>
                        </div>
                      ) : null}
                      {profile.address ? (
                        <div
                          className="flex items-center gap-1.5 text-[#1e293b]"
                          style={{ fontSize: '10px', lineHeight: 1.24 }}
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="#134e84" className="shrink-0">
                            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
                          </svg>
                          <span className="truncate">{profile.address}</span>
                        </div>
                      ) : null}
                      {profile.phone ? (
                        <div
                          className="flex items-center gap-1.5 text-[#1e293b]"
                          style={{ fontSize: '9.8px', lineHeight: 1.24 }}
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="#134e84" className="shrink-0">
                            <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
                          </svg>
                          <span className="whitespace-nowrap tabular-nums">Mob: {profile.phone}</span>
                        </div>
                      ) : null}
                      {profile.email ? (
                        <div
                          className="flex items-center gap-1.5 text-[#1e293b]"
                          style={{ fontSize: '9.6px', lineHeight: 1.24 }}
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="#134e84" className="shrink-0">
                            <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
                          </svg>
                          <span className="truncate">Email: {profile.email}</span>
                        </div>
                      ) : null}
                      {profile.gstin ? (
                        <div
                          className="font-semibold text-[#0f2d5e]"
                          style={{ fontSize: '9.4px', lineHeight: 1.2 }}
                        >
                          GSTIN: {profile.gstin}
                        </div>
                      ) : null}
                    </div>
                  </div>
              </div>
            ) : (
              <ThemedHeader templateId={activeTemplateId} profile={profile} />
            )}

            {/* ================= MIDDLE BODY CONTENT (flex-1, min-h-0, generous breathing room) ================= */}
            <div
              className="flex-1 min-h-0 flex flex-col justify-between w-full overflow-hidden"
              style={{ padding: '12px 58px 12px 58px' }}
            >
              <div className="min-h-0">
                {/* Centered Title Badge */}
                <div className="flex justify-center items-center mb-3" style={{ height: '42px' }}>
                  {useExactOriginalBadge ? (
                    <img
                      src="/assets/bill/bill_memo_badge.png"
                      alt="BILL / CASH MEMO"
                      className="block select-none mix-blend-multiply"
                      style={{ height: '42px', width: 'auto' }}
                      draggable={false}
                    />
                  ) : (
                    <ThemedTitleBadge
                      templateId={activeTemplateId}
                      title={bill.docTitle || 'BILL / CASH MEMO'}
                    />
                  )}
                </div>

                {/* Bill Meta Fields */}
                {isFirstPage ? (
                  <div className="mb-3 space-y-2.5 text-[#0f172a]" style={{ fontSize: '12.5px' }}>
                    <div className="flex items-end justify-between gap-8">
                      <div className="flex items-end gap-2" style={{ width: '278px' }}>
                        <span className="font-medium whitespace-nowrap text-[#111827] pb-[2px]">Bill No.</span>
                        <span
                          className="flex-1 border-b pb-[3px] px-2 font-semibold tabular-nums"
                          style={{
                            minHeight: '20px',
                            fontSize: '12.5px',
                            fontFamily: 'JetBrains Mono, monospace',
                            borderColor: theme.tableBorder,
                            color: theme.billNoColor,
                          }}
                        >
                          {cleanDisplayBillNo}
                        </span>
                      </div>
                      <div className="flex items-end gap-2" style={{ width: '238px' }}>
                        <span className="font-medium whitespace-nowrap text-[#111827] pb-[2px]">Date:</span>
                        <span
                          className="flex-1 border-b pb-[3px] px-2 font-medium text-[#0f172a] tabular-nums text-center"
                          style={{
                            minHeight: '20px',
                            fontSize: '12.5px',
                            borderColor: theme.tableBorder,
                          }}
                        >
                          {cleanDisplayDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-end gap-2 w-full">
                      <span className="font-medium whitespace-nowrap text-[#111827] pb-[2px]">
                        Customer Name / Address:
                      </span>
                      <span
                        className="flex-1 border-b pb-[3px] px-2 font-medium text-[#0f172a] truncate"
                        style={{
                          minHeight: '20px',
                          fontSize: '12.5px',
                          borderColor: theme.tableBorder,
                        }}
                      >
                        {bill.customerName}
                        {bill.customerGstin ? (
                          <span
                            className="ml-2 text-[10.5px] font-semibold"
                            style={{ color: theme.accentText }}
                          >
                            (GSTIN: {bill.customerGstin})
                          </span>
                        ) : null}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    className="flex items-center justify-between mb-2 pb-1.5 border-b text-[#334155]"
                    style={{ fontSize: '11.5px', borderColor: theme.innerBorder }}
                  >
                    <div className="truncate pr-4">
                      <span className="font-semibold" style={{ color: theme.accentText }}>
                        Bill No.:{' '}
                      </span>
                      <span className="font-mono font-medium">{cleanDisplayBillNo || '—'}</span>
                      {bill.customerName ? (
                        <>
                          <span className="mx-2 text-slate-400">·</span>
                          <span>{bill.customerName}</span>
                        </>
                      ) : null}
                    </div>
                    <div className="font-medium text-slate-500 whitespace-nowrap">
                      Continued · Page {pageIndex + 1} of {totalPages}
                    </div>
                  </div>
                )}

                {/* Main Item Table */}
                <div
                  className="w-full overflow-hidden"
                  style={{ border: `1.6px solid ${theme.tableBorder}` }}
                >
                  <table className="bill-table">
                    <colgroup>
                      <col style={{ width: '54px' }} />
                      <col style={{ width: '358px' }} />
                      <col style={{ width: '68px' }} />
                      <col style={{ width: '80px' }} />
                      <col style={{ width: '110px' }} />
                    </colgroup>
                    <thead>
                      <tr
                        style={{
                          background: theme.tableHeaderBg,
                          color: '#ffffff',
                          height: '34px',
                        }}
                      >
                        <th
                          className="font-bold text-center"
                          style={{
                            fontSize: '12.5px',
                            borderRight: `1px solid ${theme.headerDivider}`,
                            borderBottom:
                              activeTemplateId === 'charcoal-gold'
                                ? '2px solid #c59d5f'
                                : `1.5px solid ${theme.tableBorder}`,
                          }}
                        >
                          S.No.
                        </th>
                        <th
                          className="font-bold text-center"
                          style={{
                            fontSize: '12.5px',
                            borderRight: `1px solid ${theme.headerDivider}`,
                            borderBottom:
                              activeTemplateId === 'charcoal-gold'
                                ? '2px solid #c59d5f'
                                : `1.5px solid ${theme.tableBorder}`,
                          }}
                        >
                          Description of Services / Particulars
                        </th>
                        <th
                          className="font-bold text-center"
                          style={{
                            fontSize: '12.5px',
                            borderRight: `1px solid ${theme.headerDivider}`,
                            borderBottom:
                              activeTemplateId === 'charcoal-gold'
                                ? '2px solid #c59d5f'
                                : `1.5px solid ${theme.tableBorder}`,
                          }}
                        >
                          Qty
                        </th>
                        <th
                          className="font-bold text-center"
                          style={{
                            fontSize: '12.5px',
                            borderRight: `1px solid ${theme.headerDivider}`,
                            borderBottom:
                              activeTemplateId === 'charcoal-gold'
                                ? '2px solid #c59d5f'
                                : `1.5px solid ${theme.tableBorder}`,
                          }}
                        >
                          Rate
                        </th>
                        <th
                          className="font-bold text-center"
                          style={{
                            fontSize: '12.5px',
                            borderBottom:
                              activeTemplateId === 'charcoal-gold'
                                ? '2px solid #c59d5f'
                                : `1.5px solid ${theme.tableBorder}`,
                          }}
                        >
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((item, idx) => {
                        const rowBg = idx % 2 === 0 ? '#ffffff' : theme.rowTint;
                        const hasAnyText =
                          item &&
                          (item.description.trim() !== '' ||
                            item.qty.trim() !== '' ||
                            item.rate.trim() !== '' ||
                            item.amount > 0);
                        const serialNo = hasAnyText ? startIdx + idx + 1 : '';
                        const rowAmt = item && item.amount > 0 ? formatPlainNumber(item.amount) : '';

                        return (
                          <tr
                            key={item ? item.id : `blank-${pageIndex}-${idx}`}
                            style={{ backgroundColor: rowBg, height: `${rowHeightPx}px` }}
                          >
                            <td
                              className="text-center align-middle tabular-nums text-[#1e293b] font-medium"
                              style={{
                                fontSize: '11.5px',
                                borderRight: `1px solid ${theme.innerBorder}`,
                                borderBottom: `1px solid ${theme.innerBorder}`,
                                padding: '2px 5px',
                              }}
                            >
                              {serialNo}
                            </td>
                            <td
                              className="text-left align-middle text-[#0f172a] break-words"
                              style={{
                                fontSize: '11.5px',
                                lineHeight: 1.25,
                                borderRight: `1px solid ${theme.innerBorder}`,
                                borderBottom: `1px solid ${theme.innerBorder}`,
                                padding: '3px 10px',
                              }}
                            >
                              {item?.description || ''}
                            </td>
                            <td
                              className="text-center align-middle tabular-nums text-[#1e293b]"
                              style={{
                                fontSize: '11.5px',
                                borderRight: `1px solid ${theme.innerBorder}`,
                                borderBottom: `1px solid ${theme.innerBorder}`,
                                padding: '2px 6px',
                              }}
                            >
                              {item ? formatQtyCell(item.qty) : ''}
                            </td>
                            <td
                              className="text-right align-middle tabular-nums text-[#1e293b]"
                              style={{
                                fontSize: '11.5px',
                                borderRight: `1px solid ${theme.innerBorder}`,
                                borderBottom: `1px solid ${theme.innerBorder}`,
                                padding: '2px 9px',
                              }}
                            >
                              {item ? formatRateCell(item.rate) : ''}
                            </td>
                            <td
                              className="text-right align-middle tabular-nums font-medium text-[#0f172a]"
                              style={{
                                fontSize: '11.5px',
                                borderBottom: `1px solid ${theme.innerBorder}`,
                                padding: '2px 10px',
                              }}
                            >
                              {rowAmt}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Optional Discount / GST / Round-off breakdown rows */}
                      {isLastPage && hasExtraSummaryRows && (
                        <>
                          <tr style={{ backgroundColor: theme.summaryBg, height: '23px' }}>
                            <td
                              colSpan={4}
                              className="text-right font-semibold text-[#334155]"
                              style={{
                                fontSize: '11px',
                                padding: '1px 10px',
                                borderRight: `1px solid ${theme.innerBorder}`,
                                borderBottom: `1px solid ${theme.innerBorder}`,
                              }}
                            >
                              Subtotal
                            </td>
                            <td
                              className="text-right tabular-nums font-medium text-[#0f172a]"
                              style={{
                                fontSize: '11px',
                                padding: '1px 9px',
                                borderBottom: `1px solid ${theme.innerBorder}`,
                              }}
                            >
                              {totals.hasAnyNumericValue ? formatPlainNumber(totals.subtotal) : ''}
                            </td>
                          </tr>

                          {bill.discountEnabled && totals.discountAmount > 0 && (
                            <tr style={{ backgroundColor: theme.summaryBg, height: '22px' }}>
                              <td
                                colSpan={4}
                                className="text-right font-medium text-[#334155]"
                                style={{
                                  fontSize: '11px',
                                  padding: '1px 10px',
                                  borderRight: `1px solid ${theme.innerBorder}`,
                                  borderBottom: `1px solid ${theme.innerBorder}`,
                                }}
                              >
                                Discount{' '}
                                {bill.discountType === 'percent' ? `(${bill.discountValue}%)` : ''}
                              </td>
                              <td
                                className="text-right tabular-nums font-medium text-[#0f172a]"
                                style={{
                                  fontSize: '11px',
                                  padding: '1px 9px',
                                  borderBottom: `1px solid ${theme.innerBorder}`,
                                }}
                              >
                                - {formatPlainNumber(totals.discountAmount)}
                              </td>
                            </tr>
                          )}

                          {bill.gstEnabled && bill.gstMode === 'CGST_SGST' && (
                            <>
                              <tr style={{ backgroundColor: theme.summaryBg, height: '22px' }}>
                                <td
                                  colSpan={4}
                                  className="text-right font-medium text-[#334155]"
                                  style={{
                                    fontSize: '11px',
                                    padding: '1px 10px',
                                    borderRight: `1px solid ${theme.innerBorder}`,
                                    borderBottom: `1px solid ${theme.innerBorder}`,
                                  }}
                                >
                                  CGST ({bill.gstRate / 2}%)
                                </td>
                                <td
                                  className="text-right tabular-nums font-medium text-[#0f172a]"
                                  style={{
                                    fontSize: '11px',
                                    padding: '1px 9px',
                                    borderBottom: `1px solid ${theme.innerBorder}`,
                                  }}
                                >
                                  {totals.cgstAmount > 0 ? formatPlainNumber(totals.cgstAmount) : ''}
                                </td>
                              </tr>
                              <tr style={{ backgroundColor: theme.summaryBg, height: '22px' }}>
                                <td
                                  colSpan={4}
                                  className="text-right font-medium text-[#334155]"
                                  style={{
                                    fontSize: '11px',
                                    padding: '1px 10px',
                                    borderRight: `1px solid ${theme.innerBorder}`,
                                    borderBottom: `1px solid ${theme.innerBorder}`,
                                  }}
                                >
                                  SGST ({bill.gstRate / 2}%)
                                </td>
                                <td
                                  className="text-right tabular-nums font-medium text-[#0f172a]"
                                  style={{
                                    fontSize: '11px',
                                    padding: '1px 9px',
                                    borderBottom: `1px solid ${theme.innerBorder}`,
                                  }}
                                >
                                  {totals.sgstAmount > 0 ? formatPlainNumber(totals.sgstAmount) : ''}
                                </td>
                              </tr>
                            </>
                          )}

                          {bill.gstEnabled && bill.gstMode === 'IGST' && (
                            <tr style={{ backgroundColor: theme.summaryBg, height: '22px' }}>
                              <td
                                colSpan={4}
                                className="text-right font-medium text-[#334155]"
                                style={{
                                  fontSize: '11px',
                                  padding: '1px 10px',
                                  borderRight: `1px solid ${theme.innerBorder}`,
                                  borderBottom: `1px solid ${theme.innerBorder}`,
                                }}
                              >
                                IGST ({bill.gstRate}%)
                              </td>
                              <td
                                className="text-right tabular-nums font-medium text-[#0f172a]"
                                style={{
                                  fontSize: '11px',
                                  padding: '1px 9px',
                                  borderBottom: `1px solid ${theme.innerBorder}`,
                                }}
                              >
                                {totals.igstAmount > 0 ? formatPlainNumber(totals.igstAmount) : ''}
                              </td>
                            </tr>
                          )}

                          {totals.roundOff !== 0 && (
                            <tr style={{ backgroundColor: theme.summaryBg, height: '21px' }}>
                              <td
                                colSpan={4}
                                className="text-right font-medium text-[#475569]"
                                style={{
                                  fontSize: '10.5px',
                                  padding: '1px 10px',
                                  borderRight: `1px solid ${theme.innerBorder}`,
                                  borderBottom: `1px solid ${theme.innerBorder}`,
                                }}
                              >
                                Round Off
                              </td>
                              <td
                                className="text-right tabular-nums text-[#334155]"
                                style={{
                                  fontSize: '10.5px',
                                  padding: '1px 9px',
                                  borderBottom: `1px solid ${theme.innerBorder}`,
                                }}
                              >
                                {totals.roundOff > 0
                                  ? `+${totals.roundOff.toFixed(2)}`
                                  : totals.roundOff.toFixed(2)}
                              </td>
                            </tr>
                          )}
                        </>
                      )}

                      {/* Grand Total Row */}
                      {isLastPage ? (
                        <tr style={{ backgroundColor: '#ffffff', height: '35px' }}>
                          <td
                            colSpan={4}
                            className="text-right font-extrabold text-[#0b1526]"
                            style={{
                              fontSize: '13.5px',
                              padding: '4px 12px',
                              borderRight: `1px solid ${theme.totalTopBorder}`,
                              borderTop: `1.5px solid ${theme.totalTopBorder}`,
                            }}
                          >
                            Total
                          </td>
                          <td
                            className="text-right font-extrabold tabular-nums text-[#0b1526]"
                            style={{
                              fontSize: '13px',
                              padding: '4px 10px',
                              borderTop: `1.5px solid ${theme.totalTopBorder}`,
                            }}
                          >
                            {totals.hasAnyNumericValue || totals.grandTotal > 0
                              ? `${currency} ${formatPlainNumber(totals.grandTotal) || '0.00'}`
                              : ''}
                          </td>
                        </tr>
                      ) : (
                        <tr style={{ backgroundColor: theme.summaryBg, height: '28px' }}>
                          <td
                            colSpan={5}
                            className="text-right italic text-[#475569] font-medium"
                            style={{
                              fontSize: '11px',
                              padding: '2px 12px',
                              borderTop: `1px solid ${theme.totalTopBorder}`,
                            }}
                          >
                            Continued on Page {pageIndex + 2}...
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Amount in Words */}
                {isLastPage && bill.showWords && totals.grandTotal > 0 && (
                  <div
                    className="mt-1.5 px-2.5 py-1 rounded text-[#0f172a]"
                    style={{
                      fontSize: '10.5px',
                      lineHeight: 1.25,
                      backgroundColor: theme.wordsBg,
                      border: `1px solid ${theme.wordsBorder}`,
                    }}
                  >
                    <span className="font-bold" style={{ color: theme.accentText }}>
                      Amount in Words:{' '}
                    </span>
                    <span className="font-medium italic">{totals.amountInWords}</span>
                  </div>
                )}

                {/* Optional Bill Note */}
                {isLastPage && bill.notes.trim() && (
                  <div
                    className="mt-1 text-[#334155] truncate"
                    style={{ fontSize: '10px', lineHeight: 1.25 }}
                  >
                    <span className="font-semibold" style={{ color: theme.accentText }}>
                      Note:{' '}
                    </span>
                    {bill.notes}
                  </div>
                )}
              </div>

              {/* ================= BOTTOM BANK, TERMS & SIGNATORY ================= */}
              {isLastPage ? (
                <div className="pt-3 shrink-0">
                  <div className="flex items-stretch justify-between gap-5">
                    <div className="flex flex-col justify-end flex-1 min-w-0">
                      <div className="flex items-stretch gap-2.5">
                        <div
                          className="text-[#0f172a] flex-1 min-w-0"
                          style={{
                            border: `1.5px solid ${theme.bankBorder}`,
                            borderRadius: theme.bankRadius,
                            padding: '9px 12px',
                            maxWidth: shouldShowQr && upiQrDataUrl ? '266px' : '286px',
                            fontSize: '11px',
                            lineHeight: 1.4,
                            backgroundColor: '#ffffff',
                          }}
                        >
                          <div className="font-bold text-[#0b1526] mb-1" style={{ fontSize: '11.8px' }}>
                            Bank Details:
                          </div>
                          <div className="truncate">Bank: {profile.bankName}</div>
                          <div className="tabular-nums truncate">A/C No.: {profile.accountNo}</div>
                          <div className="tabular-nums truncate">IFSC: {profile.ifsc}</div>
                        </div>

                        {shouldShowQr && upiQrDataUrl && (
                          <div
                            className="flex flex-col items-center justify-center shrink-0 bg-white text-center"
                            style={{
                              border: `1.5px solid ${theme.bankBorder}`,
                              borderRadius: theme.bankRadius,
                              padding: '5px 7px',
                              width: '92px',
                            }}
                          >
                            <img
                              src={upiQrDataUrl}
                              alt={`UPI QR ${upiId}`}
                              className="block object-contain"
                              style={{ width: '66px', height: '66px' }}
                              draggable={false}
                            />
                            <div
                              className="font-bold uppercase tracking-wide mt-0.5 whitespace-nowrap"
                              style={{ fontSize: '7.6px', color: theme.accentText, lineHeight: 1.15 }}
                            >
                              Scan to Pay
                            </div>
                          </div>
                        )}
                      </div>

                      {profile.terms.length > 0 && (
                        <div className="mt-2.5 text-[#0f172a]">
                          <div className="font-bold text-[#0b1526] mb-1" style={{ fontSize: '11.2px' }}>
                            Terms &amp; Conditions:
                          </div>
                          <ol className="list-none space-y-[2px]" style={{ fontSize: '9.6px', lineHeight: 1.36 }}>
                            {profile.terms.map((term, i) => (
                              <li key={i} className="pl-1">
                                {i + 1}. {renderTermText(term, profile.proprietor)}
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>

                    <div
                      className="flex flex-col items-center justify-between text-center shrink-0"
                      style={{ width: '276px', paddingTop: '2px', paddingBottom: '2px' }}
                    >
                      <div
                        className="text-[#0b1526] whitespace-nowrap"
                        style={{ fontSize: '11.5px', lineHeight: 1.3, marginBottom: '6px' }}
                      >
                        <span className="font-medium">For </span>
                        <span className="font-extrabold uppercase">
                          {profile.businessName || `${profile.businessLine1} ${profile.businessLine2}`.trim()}
                        </span>
                      </div>

                      <div
                        className="relative flex items-center justify-center w-full"
                        style={{ height: '124px' }}
                      >
                        {bill.showSignature ? (() => {
                          const isDefaultStamp = !signature?.dataUrl;
                          const imgSrc = signature?.dataUrl || DEFAULT_STAMP_URL;
                          const baseWidth = profile.signatureWidth || 120;
                          return (
                            <img
                              src={imgSrc}
                              alt={
                                isDefaultStamp
                                  ? 'Assam Net Solutions Official Stamp & Signature'
                                  : 'Authorized Signature'
                              }
                              className="object-contain select-none mix-blend-multiply pointer-events-none"
                              style={{
                                width: `${Math.min(baseWidth, isDefaultStamp ? 122 : 220)}px`,
                                maxHeight: isDefaultStamp ? '118px' : '112px',
                                transform: `translateY(${profile.signatureOffsetY || 0}px)`,
                              }}
                              draggable={false}
                            />
                          );
                        })() : null}
                      </div>

                      <div
                        className="font-semibold text-[#0f172a] whitespace-nowrap"
                        style={{ fontSize: '11.8px', lineHeight: 1.3, marginTop: '6px' }}
                      >
                        Authorized Signatory
                      </div>
                    </div>
                  </div>
                  {totalPages > 1 && (
                    <div className="text-right text-[9.5px] font-medium text-slate-500 mt-1">
                      Page {pageIndex + 1} of {totalPages}
                    </div>
                  )}
                </div>
              ) : (
                <div className="pt-2 flex justify-end text-[10.5px] font-medium text-slate-500 shrink-0">
                  Page {pageIndex + 1} of {totalPages}
                </div>
              )}
            </div>

            {/* ================= BOTTOM FOOTER ARTWORK (126px exact — ALWAYS 100% VISIBLE) ================= */}
            {activeTemplateId === 'original' ? (
              <div className="relative w-full shrink-0 bg-white" style={{ height: '126px' }}>
                <img
                  src="/assets/bill/footer_full.png"
                  alt="Electrical Services | CCTV Camera Installation | Networking Services | Web Development"
                  className="w-full h-full object-fill block select-none"
                  draggable={false}
                />
              </div>
            ) : (
              <ThemedFooter templateId={activeTemplateId} />
            )}
          </div>
        );
      })}
    </div>
  );
};

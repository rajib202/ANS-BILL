import React from 'react';
import { BusinessProfile, SignatureAsset } from '../types/billing';
import { formatCurrency, formatDisplayDate, formatPlainNumber } from '../lib/billingMath';
import { CustomerLedgerSummaryRow, LedgerTransactionRow } from '../lib/csvExport';
import { DEFAULT_STAMP_URL, getTodayIso } from '../lib/defaults';
import { FirmConfig } from '../lib/firms';
import { getFilledAddressLines } from '../lib/addressLines';
import { DcgWordmark, isDefaultDcgName } from './BrandWordmark';

interface StatementSheetSetProps {
  customer: CustomerLedgerSummaryRow;
  transactions: LedgerTransactionRow[];
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  firm: FirmConfig;
  pageRefs?: React.MutableRefObject<(HTMLDivElement | null)[]>;
}

const FIRST_PAGE_ROWS = 19;
const EXTRA_PAGE_ROWS = 24;

function chunkTransactions(rows: LedgerTransactionRow[], firstPageMax = FIRST_PAGE_ROWS): LedgerTransactionRow[][] {
  if (rows.length <= firstPageMax) return [rows];
  const pages: LedgerTransactionRow[][] = [rows.slice(0, firstPageMax)];
  let cursor = firstPageMax;
  while (cursor < rows.length) {
    pages.push(rows.slice(cursor, cursor + EXTRA_PAGE_ROWS));
    cursor += EXTRA_PAGE_ROWS;
  }
  return pages;
}

export const StatementSheetSet: React.FC<StatementSheetSetProps> = ({
  customer,
  transactions,
  profile,
  signature,
  firm,
  pageRefs,
}) => {
  const addressLineCount = getFilledAddressLines(profile.address).length;
  const firstPageLimit = addressLineCount >= 3 && profile.tagline ? 18 : FIRST_PAGE_ROWS;
  const pages = chunkTransactions(transactions, firstPageLimit);
  const totalPages = pages.length;
  const currency = profile.currencySymbol || '₹';
  const generatedDate = formatDisplayDate(getTodayIso());
  const accent = firm.accentHex;
  const hasCustomSig = Boolean(signature?.dataUrl);
  const showStamp = hasCustomSig || firm.hasDefaultStamp;
  const stampSrc = signature?.dataUrl || firm.defaultStampUrl || DEFAULT_STAMP_URL;

  return (
    <div className="flex flex-col items-center gap-8 print-scale-reset">
      {pages.map((pageRows, pageIndex) => {
        const isFirst = pageIndex === 0;
        const isLast = pageIndex === totalPages - 1;

        return (
          <div
            key={`stmt-page-${pageIndex}`}
            ref={(el) => {
              if (pageRefs) pageRefs.current[pageIndex] = el;
            }}
            className="a4-export-page shadow-[0_14px_40px_-14px_rgba(15,45,94,0.25)] ring-1 ring-slate-200/80 flex flex-col justify-between bg-white text-[#0f172a]"
            style={{ padding: '36px 46px 32px 46px' }}
          >
            {/* Top Brand Header */}
            <div className="flex flex-col flex-1 min-h-0">
              <div
                className="flex items-start justify-between gap-6 pb-4"
                style={{ borderBottom: `2.5px solid ${accent}` }}
              >
                {firm.fullLogoOnlyOnDocs ? (
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <img
                      src={firm.logoSrc}
                      alt={profile.businessName || firm.name}
                      className="object-contain object-left shrink-0 select-none"
                      style={{ width: '204px', height: '56px' }}
                      draggable={false}
                    />
                    <div
                      className="min-w-0 flex-1 pl-3 border-l-2"
                      style={{ borderColor: firm.accentSecondaryHex }}
                    >
                      {profile.tagline && (
                        <div
                          className="font-semibold italic tracking-[0.01em] leading-[1.28]"
                          style={{ color: accent, fontSize: '9.6px' }}
                        >
                          {profile.tagline}
                        </div>
                      )}
                      {getFilledAddressLines(profile.address).length > 0 && (
                        <div className="text-[#334155] mt-1 leading-[1.3] flex flex-col" style={{ fontSize: '10px' }}>
                          {getFilledAddressLines(profile.address).map((line, i) => (
                            <span key={i}>{line}</span>
                          ))}
                        </div>
                      )}
                      <div
                        className="text-[#475569] mt-0.5 tabular-nums"
                        style={{ fontSize: '9.8px' }}
                      >
                        {[
                          profile.phone ? `Mob: ${profile.phone}` : '',
                          profile.email ? profile.email : '',
                          profile.gstin ? `GSTIN: ${profile.gstin}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  </div>
                ) : firm.id === 'dcg' && isDefaultDcgName(profile.businessName || firm.upperName) ? (
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <img
                      src={firm.logoSrc}
                      alt="DCG"
                      className="object-contain object-left shrink-0 select-none"
                      style={{ width: '132px', height: '48px' }}
                      draggable={false}
                    />
                    <div className="min-w-0 flex-1">
                      <DcgWordmark
                        surface="light-surface"
                        heightPx={19}
                        maxWidth="280px"
                        align="left"
                      />
                      {profile.tagline && (
                        <div
                          className="font-semibold italic tracking-[0.01em] mt-1 pl-2 border-l-2 leading-[1.28]"
                          style={{ color: accent, borderColor: firm.accentSecondaryHex, fontSize: '9.6px' }}
                        >
                          {profile.tagline}
                        </div>
                      )}
                      {getFilledAddressLines(profile.address).length > 0 && (
                        <div className="text-[#334155] mt-1 leading-[1.3] flex flex-col" style={{ fontSize: '10px' }}>
                          {getFilledAddressLines(profile.address).map((line, i) => (
                            <span key={i}>{line}</span>
                          ))}
                        </div>
                      )}
                      <div
                        className="text-[#475569] mt-0.5 tabular-nums"
                        style={{ fontSize: '9.8px' }}
                      >
                        {[
                          profile.phone ? `Mob: ${profile.phone}` : '',
                          profile.email ? profile.email : '',
                          profile.gstin ? `GSTIN: ${profile.gstin}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={firm.logoSrc}
                      alt={profile.businessName || firm.name}
                      className="object-contain shrink-0 select-none"
                      style={{ width: '58px', height: '58px' }}
                      draggable={false}
                    />
                    <div className="min-w-0">
                      <div
                        className="font-extrabold uppercase tracking-tight leading-[1.15]"
                        style={{ color: accent, fontSize: '18px' }}
                      >
                        {profile.businessName || firm.upperName}
                      </div>
                      {profile.tagline && (
                        <div
                          className="font-semibold italic tracking-[0.01em] mt-1 pl-2 border-l-2 leading-[1.28]"
                          style={{ color: accent, borderColor: firm.accentSecondaryHex, fontSize: '9.6px' }}
                        >
                          {profile.tagline}
                        </div>
                      )}
                      {getFilledAddressLines(profile.address).length > 0 && (
                        <div className="text-[#334155] mt-1 leading-[1.3] flex flex-col" style={{ fontSize: '10px' }}>
                          {getFilledAddressLines(profile.address).map((line, i) => (
                            <span key={i}>{line}</span>
                          ))}
                        </div>
                      )}
                      <div
                        className="text-[#475569] mt-0.5 tabular-nums"
                        style={{ fontSize: '9.8px' }}
                      >
                        {[
                          profile.phone ? `Mob: ${profile.phone}` : '',
                          profile.email ? profile.email : '',
                          profile.gstin ? `GSTIN: ${profile.gstin}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  </div>
                )}

                <div className="text-right shrink-0">
                  <div
                    className="font-extrabold uppercase tracking-wider leading-[1.2]"
                    style={{ color: accent, fontSize: '13px' }}
                  >
                    Account Statement
                  </div>
                  <div className="text-[#475569] mt-1 tabular-nums" style={{ fontSize: '10px' }}>
                    Date: {generatedDate}
                  </div>
                  {totalPages > 1 && (
                    <div className="text-[#64748b] mt-0.5 tabular-nums" style={{ fontSize: '9.5px' }}>
                      Page {pageIndex + 1} of {totalPages}
                    </div>
                  )}
                </div>
              </div>

              {/* Customer & Summary Strip (First Page Only) */}
              {isFirst ? (
                <div className="mt-4 mb-4 flex items-stretch justify-between gap-4">
                  <div
                    className="flex-1 min-w-0 rounded-md px-3.5 py-2.5"
                    style={{ border: '1px solid #cbd5e1', backgroundColor: '#f8fafc' }}
                  >
                    <div
                      className="uppercase font-semibold tracking-wider text-[#64748b]"
                      style={{ fontSize: '8.5px' }}
                    >
                      Statement For
                    </div>
                    <div
                      className="font-bold text-[#0f172a] mt-0.5 truncate"
                      style={{ fontSize: '13.5px' }}
                    >
                      {customer.name}
                    </div>
                    <div className="text-[#475569] mt-0.5 tabular-nums" style={{ fontSize: '10px' }}>
                      {[
                        customer.phone ? `Ph: ${customer.phone}` : '',
                        customer.gstin ? `GSTIN: ${customer.gstin}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'No phone or GSTIN recorded'}
                    </div>
                  </div>

                  <div
                    className="grid grid-cols-3 rounded-md overflow-hidden shrink-0"
                    style={{ border: '1px solid #cbd5e1', width: '340px' }}
                  >
                    <div className="px-2.5 py-2.5 bg-white border-r border-[#e2e8f0] text-center">
                      <div className="text-[#64748b] font-semibold uppercase" style={{ fontSize: '8px' }}>
                        Total Billed
                      </div>
                      <div
                        className="font-bold font-mono tabular-nums text-[#0f172a] mt-1"
                        style={{ fontSize: '11.5px' }}
                      >
                        {formatCurrency(customer.totalBilled, currency)}
                      </div>
                    </div>
                    <div className="px-2.5 py-2.5 bg-white border-r border-[#e2e8f0] text-center">
                      <div className="text-[#047857] font-semibold uppercase" style={{ fontSize: '8px' }}>
                        Total Paid
                      </div>
                      <div
                        className="font-bold font-mono tabular-nums text-[#065f46] mt-1"
                        style={{ fontSize: '11.5px' }}
                      >
                        {formatCurrency(customer.totalPaid, currency)}
                      </div>
                    </div>
                    <div
                      className="px-2.5 py-2.5 text-center"
                      style={{ backgroundColor: customer.balanceDue > 0 ? '#fff1f2' : '#ecfdf5' }}
                    >
                      <div
                        className="font-semibold uppercase"
                        style={{
                          fontSize: '8px',
                          color: customer.balanceDue > 0 ? '#be123c' : '#047857',
                        }}
                      >
                        Balance Due
                      </div>
                      <div
                        className="font-extrabold font-mono tabular-nums mt-1"
                        style={{
                          fontSize: '11.5px',
                          color: customer.balanceDue > 0 ? '#9f1239' : '#065f46',
                        }}
                      >
                        {formatCurrency(customer.balanceDue, currency)}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-3 mb-3 flex items-center justify-between text-[#475569]" style={{ fontSize: '10px' }}>
                  <span>
                    <strong className="text-[#0f172a]">{customer.name}</strong> · Account Statement (continued)
                  </span>
                  <span className="tabular-nums">
                    Page {pageIndex + 1} of {totalPages}
                  </span>
                </div>
              )}

              {/* Chronological Transactions Table */}
              <div className="w-full overflow-hidden rounded" style={{ border: '1.2px solid #cbd5e1' }}>
                <table className="w-full border-collapse table-fixed">
                  <colgroup>
                    <col style={{ width: '76px' }} />
                    <col style={{ width: '62px' }} />
                    <col style={{ width: '102px' }} />
                    <col style={{ width: '204px' }} />
                    <col style={{ width: '84px' }} />
                    <col style={{ width: '84px' }} />
                    <col style={{ width: '90px' }} />
                  </colgroup>
                  <thead>
                    <tr style={{ backgroundColor: accent, color: '#ffffff', height: '30px' }}>
                      <th className="px-2 text-left font-bold" style={{ fontSize: '9.8px' }}>Date</th>
                      <th className="px-2 text-left font-bold" style={{ fontSize: '9.8px' }}>Type</th>
                      <th className="px-2 text-left font-bold" style={{ fontSize: '9.8px' }}>Ref No.</th>
                      <th className="px-2 text-left font-bold" style={{ fontSize: '9.8px' }}>Particulars</th>
                      <th className="px-2 text-right font-bold" style={{ fontSize: '9.8px' }}>Billed</th>
                      <th className="px-2 text-right font-bold" style={{ fontSize: '9.8px' }}>Paid</th>
                      <th className="px-2 text-right font-bold" style={{ fontSize: '9.8px' }}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-8 text-center text-[#64748b] italic"
                          style={{ fontSize: '10.5px' }}
                        >
                          No recorded bills or receipts for this customer.
                        </td>
                      </tr>
                    ) : (
                      pageRows.map((tx, idx) => (
                        <tr
                          key={tx.id}
                          style={{
                            backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                            borderTop: '1px solid #e2e8f0',
                            height: '28px',
                          }}
                        >
                          <td
                            className="px-2 py-1.5 tabular-nums text-[#334155] whitespace-nowrap"
                            style={{ fontSize: '9.6px' }}
                          >
                            {formatDisplayDate(tx.date)}
                          </td>
                          <td
                            className="px-2 py-1.5 font-semibold whitespace-nowrap"
                            style={{
                              fontSize: '9.2px',
                              color: tx.type === 'bill' ? '#0f2d5e' : '#047857',
                            }}
                          >
                            {tx.type === 'bill' ? 'Bill' : 'Receipt'}
                          </td>
                          <td
                            className="px-2 py-1.5 font-mono tabular-nums text-[#0f172a] truncate"
                            style={{ fontSize: '9.4px' }}
                          >
                            {tx.refNo}
                          </td>
                          <td
                            className="px-2 py-1.5 text-[#334155] truncate"
                            style={{ fontSize: '9.4px' }}
                          >
                            {tx.particulars}
                          </td>
                          <td
                            className="px-2 py-1.5 text-right font-mono tabular-nums text-[#0f172a]"
                            style={{ fontSize: '9.5px' }}
                          >
                            {tx.debit > 0 ? formatPlainNumber(tx.debit) : '—'}
                          </td>
                          <td
                            className="px-2 py-1.5 text-right font-mono tabular-nums text-[#047857]"
                            style={{ fontSize: '9.5px' }}
                          >
                            {tx.credit > 0 ? formatPlainNumber(tx.credit) : '—'}
                          </td>
                          <td
                            className="px-2 py-1.5 text-right font-mono font-semibold tabular-nums"
                            style={{
                              fontSize: '9.5px',
                              color: tx.runningBalance > 0 ? '#9f1239' : '#065f46',
                            }}
                          >
                            {formatPlainNumber(tx.runningBalance) || '0.00'}
                          </td>
                        </tr>
                      ))
                    )}

                    {isLast && (
                      <tr
                        style={{
                          backgroundColor: '#f1f5f9',
                          borderTop: `1.5px solid ${accent}`,
                          height: '32px',
                        }}
                      >
                        <td
                          colSpan={4}
                          className="px-2.5 text-right font-bold text-[#0f172a]"
                          style={{ fontSize: '10.5px' }}
                        >
                          Closing Totals
                        </td>
                        <td
                          className="px-2 text-right font-mono font-bold tabular-nums text-[#0f172a]"
                          style={{ fontSize: '10.2px' }}
                        >
                          {formatPlainNumber(customer.totalBilled) || '0.00'}
                        </td>
                        <td
                          className="px-2 text-right font-mono font-bold tabular-nums text-[#047857]"
                          style={{ fontSize: '10.2px' }}
                        >
                          {formatPlainNumber(customer.totalPaid) || '0.00'}
                        </td>
                        <td
                          className="px-2 text-right font-mono font-extrabold tabular-nums"
                          style={{
                            fontSize: '10.5px',
                            color: customer.balanceDue > 0 ? '#9f1239' : '#065f46',
                          }}
                        >
                          {currency} {formatPlainNumber(customer.balanceDue) || '0.00'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer: Bank Details (when due > 0) + Signatory */}
            <div className="pt-4 mt-4 shrink-0" style={{ borderTop: '1px solid #e2e8f0' }}>
              {isLast ? (
                <div className="flex items-end justify-between gap-6">
                  <div className="text-[#334155] space-y-0.5 flex-1 min-w-0 max-w-[380px] break-words" style={{ fontSize: '10px', lineHeight: 1.4 }}>
                    {customer.balanceDue > 0 && (profile.bankName || profile.upiId) ? (
                      <>
                        <div className="font-bold text-[#0f172a] mb-1" style={{ fontSize: '10.5px' }}>
                          Payment Details (Please clear pending balance):
                        </div>
                        {profile.bankName && (
                          <div className="break-words">
                            Bank: {profile.bankName}
                            {profile.accountNo ? ` · A/C: ${profile.accountNo}` : ''}
                            {profile.ifsc ? ` · IFSC: ${profile.ifsc}` : ''}
                          </div>
                        )}
                        {profile.upiId && (
                          <div className="font-mono break-all">UPI ID: {profile.upiId}</div>
                        )}
                      </>
                    ) : (
                      <div className="text-[#047857] font-semibold">
                        Account settled. Thank you for your business!
                      </div>
                    )}
                    <div className="text-[#94a3b8] pt-1" style={{ fontSize: '8.8px' }}>
                      System-generated account statement · {profile.businessName || firm.name}
                    </div>
                  </div>

                  <div className="text-center shrink-0" style={{ width: '210px' }}>
                    {firm.id === 'dcg' && isDefaultDcgName(profile.businessName || firm.upperName) ? (
                      <div className="text-[#0f172a] font-bold flex items-center justify-center gap-1" style={{ fontSize: '9.8px' }}>
                        <span className="shrink-0">For</span>
                        <DcgWordmark
                          surface="light-surface"
                          heightPx={11}
                          maxWidth="178px"
                          align="left"
                          className="inline-block shrink-0"
                        />
                      </div>
                    ) : (
                      <div className="text-[#0f172a] font-bold truncate" style={{ fontSize: '9.8px' }}>
                        For {(profile.businessName || firm.upperName).toUpperCase()}
                      </div>
                    )}
                    <div className="flex items-center justify-center" style={{ height: '72px' }}>
                      {showStamp && (
                        <img
                          src={stampSrc}
                          alt="Authorized Signatory"
                          className="object-contain select-none mix-blend-multiply"
                          style={{ maxHeight: '66px', maxWidth: '150px' }}
                          draggable={false}
                        />
                      )}
                    </div>
                    <div className="font-semibold text-[#334155]" style={{ fontSize: '9.6px' }}>
                      Authorized Signatory
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[#64748b]" style={{ fontSize: '9px' }}>
                  <span>{profile.businessName || firm.name}</span>
                  <span>Continued on Page {pageIndex + 2}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

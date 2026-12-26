import React from 'react';
import { Scissors } from 'lucide-react';
import {
  BusinessProfile,
  ReceiptCopyLabelMode,
  ReceiptDraft,
  ReceiptPrintLayout,
  SignatureAsset,
} from '../types/billing';
import {
  amountToIndianWords,
  formatCurrency,
  formatDisplayDate,
} from '../lib/billingMath';
import {
  DEFAULT_STAMP_URL,
  getLogoSrc,
  getThemeMeta,
  PAYMENT_MODE_LABELS,
} from '../lib/defaults';
import { FirmConfig } from '../lib/firms';
import { formatSingleLineAddress } from '../lib/addressLines';
import { DcgWordmark, isDefaultDcgName } from './BrandWordmark';

interface ReceiptSheetSetProps {
  receipt: ReceiptDraft;
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  firm: FirmConfig;
  layout: ReceiptPrintLayout;
  copyLabelMode: ReceiptCopyLabelMode;
  pageRef?: React.Ref<HTMLDivElement>;
}

const COPY_LABELS = [
  'ORIGINAL · CUSTOMER COPY',
  'DUPLICATE · ACCOUNTS COPY',
  'TRIPLICATE · OFFICE COPY',
] as const;

interface SingleReceiptSlipProps {
  receipt: ReceiptDraft;
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  firm: FirmConfig;
  copyLabel?: string;
}

const SingleReceiptSlip: React.FC<SingleReceiptSlipProps> = ({
  receipt,
  profile,
  signature,
  firm,
  copyLabel,
}) => {
  const theme = getThemeMeta(receipt.templateId || profile.templateId || firm.defaultTemplateId);
  const accentPrimary = theme.primaryHex || firm.accentHex;
  const accentSecondary = theme.secondaryHex || firm.accentHex;
  const tintBg = theme.rowTintHex || '#f8fafc';
  const symbol = receipt.currencySymbol || profile.currencySymbol || '₹';

  const firmDisplayName = (profile.businessName || firm.upperName).trim().toUpperCase();
  const logoSrc = getLogoSrc(profile.logoId || firm.logoId, firm.id);
  const stampSrc = signature?.dataUrl || firm.defaultStampUrl || DEFAULT_STAMP_URL;

  const amountVal = Math.max(0, Number(receipt.amountReceived) || 0);
  const amountFormatted = formatCurrency(amountVal, symbol);
  const words = receipt.amountInWords?.trim() || amountToIndianWords(amountVal);
  const modeLabel = PAYMENT_MODE_LABELS[receipt.paymentMode] || 'Cash';

  const hasLinkedBill = Boolean(receipt.linkedBillNumber?.trim());
  const linkedBillTotal = Math.max(0, Number(receipt.linkedBillTotal) || 0);
  const balanceDue = Math.max(0, Number(receipt.balanceAfterPayment) || 0);

  const firmNameFontSize =
    firmDisplayName.length > 26 ? 14.5 : firmDisplayName.length > 20 ? 16 : 18;
  const signatoryFirmFontSize =
    firmDisplayName.length > 24 ? 8.8 : firmDisplayName.length > 18 ? 9.4 : 10;
  const amountFontSize =
    amountFormatted.length > 15 ? 16 : amountFormatted.length > 12 ? 19 : 22;

  const contactBits = [
    profile.phone ? `Ph: ${profile.phone}` : '',
    profile.email ? profile.email : '',
  ].filter(Boolean);

  const payerName = receipt.receivedFrom.trim() || '—';
  const payerMeta = [
    receipt.customerPhone?.trim() ? `Ph: ${receipt.customerPhone.trim()}` : '',
    receipt.customerGstin?.trim() ? `GSTIN: ${receipt.customerGstin.trim().toUpperCase()}` : '',
  ].filter(Boolean);

  return (
    <div
      className="relative w-[794px] h-[373px] bg-white overflow-hidden flex flex-col box-border select-none"
      style={{ fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" }}
    >
      {/* Top 4px firm accent stripe */}
      <div
        className="w-full h-[4px] shrink-0"
        style={{
          background: `linear-gradient(90deg, ${accentPrimary} 0%, ${accentSecondary} 100%)`,
        }}
      />

      {/* Header row (70px) — generous breathing room, zero voucher-size text */}
      <div className="h-[70px] shrink-0 px-7 py-2 flex items-center justify-between gap-5 border-b border-slate-200">
        {firm.fullLogoOnlyOnDocs ? (
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="h-[50px] w-[204px] shrink-0 flex items-center justify-start">
              <img
                src={logoSrc}
                alt={firmDisplayName}
                className="w-full h-full object-contain object-left mix-blend-multiply select-none"
                draggable={false}
              />
            </div>
            <div
              className="min-w-0 flex-1 flex flex-col justify-center gap-[3px] pl-3 border-l-2"
              style={{ borderColor: accentSecondary }}
            >
              {profile.tagline && (
                <div
                  className="text-[9.3px] font-semibold italic leading-[1.3] truncate"
                  style={{ color: accentPrimary }}
                >
                  {profile.tagline}
                </div>
              )}
              <div className="text-[9px] text-slate-500 leading-[1.3] truncate">
                {contactBits.join('  ·  ')}
                {profile.gstin ? `  ·  GSTIN: ${profile.gstin}` : ''}
              </div>
            </div>
          </div>
        ) : firm.id === 'dcg' && isDefaultDcgName(firmDisplayName) ? (
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="h-[48px] w-[142px] shrink-0 flex items-center justify-start">
              <img
                src={logoSrc}
                alt="DCG"
                className="w-full h-full object-contain object-left mix-blend-multiply select-none"
                draggable={false}
              />
            </div>
            <div className="min-w-0 flex-1 flex flex-col justify-center gap-[3px]">
              <DcgWordmark
                surface="light-surface"
                heightPx={19}
                maxWidth="280px"
                align="left"
              />
              {profile.tagline && (
                <div
                  className="text-[9px] font-semibold italic leading-[1.28] truncate pl-2 border-l-2"
                  style={{ color: accentPrimary, borderColor: accentSecondary }}
                >
                  {profile.tagline}
                </div>
              )}
              <div className="text-[8.8px] text-slate-500 leading-[1.28] truncate">
                {contactBits.join('  ·  ')}
                {profile.gstin ? `  ·  GSTIN: ${profile.gstin}` : ''}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="h-[46px] w-[60px] shrink-0 flex items-center justify-center">
              <img
                src={logoSrc}
                alt={firmDisplayName}
                className="max-h-[46px] max-w-[60px] object-contain mix-blend-multiply"
              />
            </div>
            <div className="min-w-0 flex-1 flex flex-col justify-center gap-[2px]">
              <div
                className="font-extrabold tracking-tight leading-[1.22] truncate"
                style={{ color: accentPrimary, fontSize: `${firmNameFontSize}px` }}
              >
                {firmDisplayName}
              </div>
              {profile.tagline && (
                <div
                  className="text-[9.3px] font-semibold italic leading-[1.3] truncate pl-2 border-l-2"
                  style={{ color: accentPrimary, borderColor: accentSecondary }}
                >
                  {profile.tagline}
                </div>
              )}
              <div className="text-[9px] text-slate-500 leading-[1.3] truncate">
                {contactBits.join('  ·  ')}
                {profile.gstin ? `  ·  GSTIN: ${profile.gstin}` : ''}
              </div>
            </div>
          </div>
        )}

        <div className="shrink-0 text-right flex flex-col items-end justify-center gap-1.5">
          <div
            className="text-[14px] font-extrabold tracking-[0.12em] uppercase leading-[1.2]"
            style={{ color: accentPrimary }}
          >
            Payment Receipt
          </div>
          <div
            className="h-[2px] w-16 rounded-full"
            style={{ backgroundColor: accentSecondary }}
          />
          {copyLabel && (
            <div className="text-[8.5px] font-semibold tracking-[0.09em] text-slate-500 uppercase whitespace-nowrap leading-[1.2]">
              {copyLabel}
            </div>
          )}
        </div>
      </div>

      {/* Metadata strip (30px) */}
      <div
        className="h-[30px] shrink-0 px-7 border-b border-slate-200 flex items-center justify-between gap-4 text-[10.5px]"
        style={{ backgroundColor: tintBg }}
      >
        <div className="flex items-center gap-5 min-w-0">
          <div className="flex items-center gap-2 whitespace-nowrap leading-none">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
              Receipt No.
            </span>
            <span
              className="font-mono font-bold tabular-nums text-[11px]"
              style={{ color: accentPrimary }}
            >
              {receipt.receiptNumber || '—'}
            </span>
          </div>
          <span className="text-slate-300" aria-hidden="true">|</span>
          <div className="flex items-center gap-2 whitespace-nowrap leading-none">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
              Date
            </span>
            <span className="font-mono font-semibold tabular-nums text-slate-800">
              {formatDisplayDate(receipt.receiptDate) || '—'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 whitespace-nowrap shrink-0 leading-none">
          {hasLinkedBill ? (
            <>
              <span className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                Against Bill No.
              </span>
              <span
                className="font-mono font-bold tabular-nums text-[10.5px]"
                style={{ color: accentPrimary }}
              >
                {receipt.linkedBillNumber}
              </span>
            </>
          ) : (
            <span className="text-[9.5px] font-medium text-slate-400 uppercase tracking-wide">
              Direct Receipt
            </span>
          )}
        </div>
      </div>

      {/* Main receipt body (244px) with subtle firm logo watermark */}
      <div className="relative flex-1 min-h-0 px-7 py-2.5 flex items-stretch overflow-hidden">
        {/* Subtle centered firm logo watermark */}
        <img
          src={logoSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[162px] h-[162px] object-contain opacity-[0.042] mix-blend-multiply"
        />

        {/* Left column (~63%) */}
        <div className="relative z-10 flex-1 min-w-0 pr-6 flex flex-col justify-between">
          <div className="space-y-1.5">
            {/* Received From */}
            <div className="border-b border-dotted border-slate-300 pb-1.5">
              <div className="text-[8.6px] font-semibold uppercase tracking-[0.08em] text-slate-500 leading-[1.2]">
                Received With Thanks From
              </div>
              <div className="flex items-baseline justify-between gap-3 mt-0.5">
                <div className="text-[12.5px] font-bold text-slate-900 leading-[1.32] truncate">
                  {payerName}
                </div>
                {payerMeta.length > 0 && (
                  <div className="text-[8.8px] font-mono text-slate-500 shrink-0 whitespace-nowrap tabular-nums leading-[1.25]">
                    {payerMeta.join(' · ')}
                  </div>
                )}
              </div>
            </div>

            {/* Sum in Words */}
            <div className="border-b border-dotted border-slate-300 pb-1.5">
              <div className="text-[8.6px] font-semibold uppercase tracking-[0.08em] text-slate-500 leading-[1.2]">
                The Sum of Rupees
              </div>
              <div
                className="font-medium italic text-slate-800 leading-[1.34] mt-0.5 break-words"
                style={{ fontSize: words.length > 85 ? '9.6px' : '10.4px' }}
              >
                {words}
              </div>
            </div>

            {/* Payment Purpose / Notes */}
            <div className="border-b border-dotted border-slate-300 pb-1.5">
              <div className="text-[8.6px] font-semibold uppercase tracking-[0.08em] text-slate-500 leading-[1.2]">
                Being Payment Towards
              </div>
              <div className="text-[10.8px] font-medium text-slate-800 leading-[1.32] mt-0.5 truncate">
                {receipt.paymentFor?.trim() ||
                  (hasLinkedBill ? `Payment against Bill No. ${receipt.linkedBillNumber}` : 'Payment received')}
              </div>
              {receipt.notes?.trim() && (
                <div className="text-[9.2px] text-slate-500 leading-[1.3] truncate mt-0.5">
                  Note: {receipt.notes.trim()}
                </div>
              )}
            </div>
          </div>

          {/* Payment Details Strip */}
          <div className="pt-1.5">
            <div className="grid grid-cols-3 gap-3 border border-slate-200 rounded-md px-3 py-1.5 bg-white/90">
              <div className="min-w-0">
                <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-400 leading-[1.25]">
                  Payment Mode
                </div>
                <div className="text-[10.5px] font-bold text-slate-900 leading-[1.35] truncate mt-0.5">
                  {modeLabel}
                </div>
              </div>
              <div className="min-w-0 border-l border-slate-200 pl-3">
                <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-400 leading-[1.25]">
                  Ref / UTR / Cheque
                </div>
                <div className="text-[10px] font-mono font-semibold text-slate-800 leading-[1.35] truncate mt-0.5 tabular-nums">
                  {receipt.referenceNo?.trim() || '—'}
                </div>
              </div>
              <div className="min-w-0 border-l border-slate-200 pl-3">
                <div className="text-[8px] font-semibold uppercase tracking-wider text-slate-400 leading-[1.25]">
                  {receipt.paymentMode === 'cheque' ? 'Cheque Date' : 'Txn Date'}
                </div>
                <div className="text-[10px] font-mono font-semibold text-slate-800 leading-[1.35] truncate mt-0.5 tabular-nums">
                  {receipt.instrumentDate
                    ? formatDisplayDate(receipt.instrumentDate)
                    : formatDisplayDate(receipt.receiptDate) || '—'}
                </div>
              </div>
            </div>

            {hasLinkedBill && linkedBillTotal > 0 && (
              <div className="mt-1.5 flex items-center justify-between gap-3 text-[9.5px] text-slate-600 px-0.5 leading-[1.35] tabular-nums">
                <span className="whitespace-nowrap">
                  Bill Total:{' '}
                  <strong className="font-mono text-slate-800">
                    {formatCurrency(linkedBillTotal, symbol)}
                  </strong>
                </span>
                <span className="whitespace-nowrap">
                  Received:{' '}
                  <strong className="font-mono text-emerald-700">
                    {formatCurrency(amountVal, symbol)}
                  </strong>
                </span>
                <span className="whitespace-nowrap">
                  Balance Due:{' '}
                  <strong
                    className={`font-mono ${
                      balanceDue <= 0.01 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {balanceDue <= 0.01 ? 'NIL (Settled)' : formatCurrency(balanceDue, symbol)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right column (234px fixed): Amount Received box + Stamp & Signatory */}
        <div className="relative z-10 w-[234px] shrink-0 pl-5 border-l border-slate-200 flex flex-col justify-between">
          {/* Amount box */}
          <div
            className="rounded-lg border px-3 py-2.5 text-center"
            style={{
              backgroundColor: tintBg,
              borderColor: accentPrimary,
            }}
          >
            <div
              className="text-[8.5px] font-bold uppercase tracking-[0.12em] leading-[1.25]"
              style={{ color: accentSecondary }}
            >
              Amount Received
            </div>
            <div
              className="font-mono font-extrabold tabular-nums leading-[1.25] mt-1 whitespace-nowrap"
              style={{ color: accentPrimary, fontSize: `${amountFontSize}px` }}
            >
              {amountFormatted}
            </div>
            <div className="mt-1 text-[8px] font-medium text-slate-500 uppercase tracking-wider leading-[1.25]">
              Subject to realization
            </div>
          </div>

          {/* Authorized Signatory + Stamp */}
          <div className="text-center flex flex-col items-center justify-end mt-2">
            {firm.id === 'dcg' && isDefaultDcgName(firmDisplayName) ? (
              <div className="flex items-center justify-center gap-1 max-w-full leading-[1.28]">
                <span className="font-semibold text-[9.2px] shrink-0" style={{ color: accentPrimary }}>
                  For
                </span>
                <DcgWordmark
                  surface="light-surface"
                  heightPx={10}
                  maxWidth="185px"
                  align="left"
                  className="inline-block shrink-0"
                />
              </div>
            ) : (
              <div
                className="font-bold uppercase tracking-wide truncate max-w-full leading-[1.28]"
                style={{ color: accentPrimary, fontSize: `${signatoryFirmFontSize}px` }}
              >
                For {firmDisplayName}
              </div>
            )}
            <div className="h-[68px] w-full flex items-center justify-center my-1">
              {receipt.showStamp && (
                <img
                  src={stampSrc}
                  alt="Authorized Stamp & Signature"
                  className="max-h-[68px] max-w-[162px] object-contain mix-blend-multiply"
                />
              )}
            </div>
            <div className="w-[154px] border-t border-slate-400 pt-1 text-[8.8px] font-semibold text-slate-700 tracking-wide uppercase leading-[1.25]">
              Authorized Signatory
            </div>
          </div>
        </div>
      </div>

      {/* Footer strip (25px) */}
      <div className="h-[25px] shrink-0 px-7 border-t border-slate-200 bg-slate-50/85 flex items-center justify-between gap-4 text-[8.5px] text-slate-500 leading-[1.25]">
        <span className="truncate font-medium">
          Thank you for your payment · Subject to Dibrugarh jurisdiction
        </span>
        {(() => {
          const formattedAddress = formatSingleLineAddress(profile.address);
          if (!formattedAddress) return null;
          return (
            <span className="truncate text-right max-w-[52%]">
              {formattedAddress}
            </span>
          );
        })()}
      </div>
    </div>
  );
};

/**
 * Clean dashed cut seam with a small scissors icon tucked into the left margin.
 * Zero text labels and zero overlap with slip footers or top accent bars.
 */
const CutLineGuide: React.FC = () => (
  <div
    className="relative w-full h-[2px] shrink-0 bg-white flex items-center pointer-events-none select-none z-20"
    aria-hidden="true"
  >
    <div className="w-full border-t border-dashed border-slate-400/90" />
    <div className="absolute left-2 top-1/2 -translate-y-1/2 bg-white px-[2px] text-slate-400 flex items-center justify-center">
      <Scissors className="w-2.5 h-2.5" strokeWidth={1.9} />
    </div>
  </div>
);

export const ReceiptSheetSet: React.FC<ReceiptSheetSetProps> = ({
  receipt,
  profile,
  signature,
  firm,
  layout,
  copyLabelMode,
  pageRef,
}) => {
  const slipCount = layout === 'three-up' ? 3 : 1;

  return (
    <div
      ref={pageRef}
      className="a4-export-page relative w-[794px] h-[1123px] bg-white shadow-[0_12px_36px_-18px_rgba(15,23,42,0.28)] overflow-hidden box-border flex flex-col justify-start"
    >
      {Array.from({ length: slipCount }).map((_, idx) => {
        const copyLabel =
          layout === 'three-up' && copyLabelMode === 'copy-labels'
            ? COPY_LABELS[idx]
            : undefined;
        return (
          <React.Fragment key={idx}>
            <SingleReceiptSlip
              receipt={receipt}
              profile={profile}
              signature={signature}
              firm={firm}
              copyLabel={copyLabel}
            />
            {layout === 'three-up' && idx < 2 && <CutLineGuide />}
          </React.Fragment>
        );
      })}

      {layout === 'single-top' && (
        <>
          <CutLineGuide />
          <div className="flex-1 bg-white" />
        </>
      )}
    </div>
  );
};

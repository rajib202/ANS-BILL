import React, { useState } from 'react';
import { ArrowRight, ChevronDown, LogOut } from 'lucide-react';
import { FirmWorkspaceId } from '../types/billing';
import { FIRMS, getFirmConfig } from '../lib/firms';
import { formatFyBillNumber, getIndianFinancialYearCode } from '../lib/defaults';
import { DcgWordmark } from './BrandWordmark';

interface FirmSelectorScreenProps {
  userEmail: string;
  initialFirmId: FirmWorkspaceId;
  onSelectFirm: (firmId: FirmWorkspaceId) => void;
  onSignOut: () => void;
}

export const FirmSelectorScreen: React.FC<FirmSelectorScreenProps> = ({
  userEmail,
  initialFirmId,
  onSelectFirm,
  onSignOut,
}) => {
  const [selectedId, setSelectedId] = useState<FirmWorkspaceId>(initialFirmId);
  const firm = getFirmConfig(selectedId);
  const currentFy = getIndianFinancialYearCode();
  const sampleBillNo = formatFyBillNumber(currentFy, 101, firm.billPrefix);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA] px-4 py-10">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_18px_48px_-24px_rgba(15,23,42,0.2)]">
        {/* Dynamic active-firm top accent bar */}
        <div
          className="h-1.5 w-full transition-colors duration-200"
          style={{ background: firm.headerGradient }}
        />

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
                Select Your Firm
              </h1>
              <p className="text-xs text-slate-500 mt-1 break-all">
                Signed in as <span className="font-medium text-slate-700">{userEmail}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>

          {/* Firm Selector Dropdown */}
          <div className="space-y-2">
            <label
              htmlFor="firm-selector-dropdown"
              className="block text-xs font-semibold text-slate-700"
            >
              Choose business workspace
            </label>
            <div className="relative">
              <select
                id="firm-selector-dropdown"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value as FirmWorkspaceId)}
                className="w-full appearance-none pl-4 pr-10 py-3 text-sm font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:border-slate-400 transition-shadow cursor-pointer"
                style={{ boxShadow: '0 1px 2px rgba(15,23,42,0.04)' }}
              >
                {FIRMS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.billPrefix})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Selected Firm Preview */}
          <div
            className="rounded-xl border p-4 sm:p-5 transition-colors duration-200 space-y-4"
            style={{
              backgroundColor: firm.accentSoftBg,
              borderColor: firm.accentSoftBorder,
            }}
          >
            <div className="flex items-center gap-4">
              <div
                className={`flex items-center justify-center shrink-0 ${
                  firm.id === 'prokrit'
                    ? 'w-16 h-16 p-0'
                    : firm.id === 'dcg'
                    ? 'w-28 h-16 p-1.5 rounded-xl bg-white border border-slate-200/80'
                    : firm.id === 'aqua-pets'
                    ? 'w-16 h-16 p-0.5 rounded-xl bg-white border border-slate-200/80'
                    : 'w-16 h-16 p-1.5 rounded-xl bg-white border border-slate-200/80'
                }`}
              >
                <img
                  src={firm.iconLogoSrc}
                  alt={firm.name}
                  className="w-full h-full object-contain select-none"
                  draggable={false}
                />
              </div>
              <div className="min-w-0 flex-1">
                {firm.id === 'dcg' ? (
                  <div className="py-0.5">
                    <DcgWordmark
                      surface="light-surface"
                      heightPx={18}
                      maxWidth="280px"
                      align="left"
                    />
                  </div>
                ) : (
                  <div className="text-base font-extrabold text-slate-900 leading-tight truncate">
                    {firm.name}
                  </div>
                )}
                <div className="text-xs text-slate-600 mt-0.5 leading-snug">
                  {firm.tagline}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  {firm.email} · {sampleBillNo}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/70 text-xs text-slate-700 leading-relaxed">
              {firm.services.map((svc, idx) => (
                <React.Fragment key={svc.label}>
                  <span className="font-medium">{svc.label}</span>
                  {idx < firm.services.length - 1 && (
                    <span className="mx-1.5 text-slate-400" aria-hidden="true">
                      ·
                    </span>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Primary Action */}
          <button
            type="button"
            onClick={() => onSelectFirm(selectedId)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white rounded-xl transition-colors cursor-pointer"
            style={{ backgroundColor: firm.accentHex }}
          >
            Open Billing System
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-center text-[11px] text-slate-400">
            Each firm keeps its own separate bills, customers, presets, logo, and FY numbering.
          </p>
        </div>
      </div>
    </div>
  );
};

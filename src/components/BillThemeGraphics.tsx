import React from 'react';
import { BillTemplateId, BusinessProfile } from '../types/billing';
import { FirmConfig, getFirmConfig } from '../lib/firms';

function LocationIcon({ color }: { color: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill={color} className="shrink-0">
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
    </svg>
  );
}

function PhoneIcon({ color }: { color: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill={color} className="shrink-0">
      <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
    </svg>
  );
}

function MailIcon({ color }: { color: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill={color} className="shrink-0">
      <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
    </svg>
  );
}

function ContactBlock({
  profile,
  nameColor,
  textColor,
  iconColor,
  accentColor,
}: {
  profile: BusinessProfile;
  nameColor: string;
  textColor: string;
  iconColor: string;
  accentColor: string;
}) {
  return (
    <div className="flex flex-col justify-center gap-[3px] min-w-0">
      {profile.proprietor && (
        <div className="truncate" style={{ fontSize: '11.5px', lineHeight: 1.34, color: textColor }}>
          <span className="font-medium opacity-85">Proprietor: </span>
          <span className="font-extrabold uppercase tracking-[0.015em]" style={{ color: nameColor }}>
            {profile.proprietor}
          </span>
        </div>
      )}
      {profile.address && (
        <div
          className="flex items-center gap-1.5"
          style={{ fontSize: '9.8px', lineHeight: 1.34, color: textColor }}
        >
          <LocationIcon color={iconColor} />
          <span className="truncate">{profile.address}</span>
        </div>
      )}
      {profile.phone && (
        <div
          className="flex items-center gap-1.5"
          style={{ fontSize: '9.8px', lineHeight: 1.34, color: textColor }}
        >
          <PhoneIcon color={iconColor} />
          <span className="whitespace-nowrap tabular-nums">Mob: {profile.phone}</span>
        </div>
      )}
      {profile.email && (
        <div
          className="flex items-center gap-1.5"
          style={{ fontSize: '9.6px', lineHeight: 1.34, color: textColor }}
        >
          <MailIcon color={iconColor} />
          <span className="truncate">Email: {profile.email}</span>
        </div>
      )}
      {profile.gstin && (
        <div className="font-semibold truncate" style={{ fontSize: '9.4px', lineHeight: 1.32, color: accentColor }}>
          GSTIN: {profile.gstin}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   THEMED HEADERS (152px exact height, 794px width)
   ========================================================= */
export const ThemedHeader: React.FC<{
  templateId: BillTemplateId;
  profile: BusinessProfile;
  firm?: FirmConfig;
}> = ({ templateId, profile, firm: firmProp }) => {
  const firm = firmProp || getFirmConfig('primary');
  const line1 = profile.businessLine1 || profile.businessName;
  const line2 = profile.businessLine2 || '';
  const logoSrc = firm.logoSrc;
  const logoWidth = firm.logoIsSquare ? '68px' : '128px';
  const logoHeight = firm.logoIsSquare ? '64px' : '64px';

  // ---- Signature Theme 1: Aquatic Wave (Aqua Pets Dibrugarh) ----
  if (templateId === 'aquatic-wave') {
    return (
      <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '152px' }}>
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 152" preserveAspectRatio="none">
          <defs>
            <linearGradient id="aqWaveTop" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#064e3b" />
              <stop offset="52%" stopColor="#0e7490" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient id="aqWaveSoft" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ecfeff" />
              <stop offset="100%" stopColor="#d1fae5" />
            </linearGradient>
          </defs>
          <path d="M0,0 L794,0 L794,18 C640,26 450,8 250,20 C130,27 55,16 0,22 Z" fill="url(#aqWaveTop)" />
          <path d="M0,132 C190,121 390,142 595,128 C685,122 745,128 794,125 L794,152 L0,152 Z" fill="url(#aqWaveSoft)" />
          <path d="M0,142 C210,133 420,149 640,138 C710,134 755,138 794,136 L794,152 L0,152 Z" fill="url(#aqWaveTop)" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between gap-4"
          style={{ padding: '24px 50px 24px 48px' }}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0 mix-blend-multiply"
              style={{
                width: firm.id === 'aqua-pets' ? '156px' : logoWidth,
                height: firm.id === 'aqua-pets' ? '68px' : logoHeight,
              }}
              draggable={false}
            />
            {firm.id !== 'aqua-pets' && (
              <div className="min-w-0">
                <div
                  className="font-extrabold uppercase tracking-[-0.02em] leading-[1.12]"
                  style={{ color: '#064e3b', fontSize: line1.length > 12 ? '17.5px' : '21px' }}
                >
                  {line1}
                </div>
                {line2 && (
                  <div
                    className="font-extrabold uppercase tracking-[-0.015em] leading-[1.12]"
                    style={{ color: '#0e7490', fontSize: line2.length > 12 ? '17.5px' : '21px' }}
                  >
                    {line2}
                  </div>
                )}
                {profile.tagline && (
                  <div
                    className="pl-2 border-l-2 border-teal-500/60 font-semibold mt-1 leading-[1.3]"
                    style={{ color: '#0f766e', fontSize: '9px', letterSpacing: '0.01em' }}
                  >
                    {profile.tagline}
                  </div>
                )}
              </div>
            )}
            {firm.id === 'aqua-pets' && profile.tagline && (
              <div
                className="pl-3 border-l-2 border-teal-500/45 min-w-0 max-w-[172px]"
                style={{ color: '#0f766e', fontSize: '9px', lineHeight: 1.32 }}
              >
                <div className="font-bold uppercase text-[8.5px] tracking-[0.08em] text-[#064e3b] mb-0.5">
                  Est. Dibrugarh
                </div>
                <div className="font-semibold italic text-[#0f766e]">{profile.tagline}</div>
              </div>
            )}
          </div>

          <div
            className="pl-4 border-l border-teal-200/80 shrink-0"
            style={{ width: '296px' }}
          >
            <ContactBlock
              profile={profile}
              nameColor="#064e3b"
              textColor="#1e293b"
              iconColor="#0e7490"
              accentColor="#047857"
            />
          </div>
        </div>
      </div>
    );
  }

  // ---- Signature Theme 2: Carbon Motorsport (Dibrugarh Car Graphix) ----
  if (templateId === 'carbon-motorsport') {
    return (
      <div
        className="relative w-full shrink-0 overflow-hidden"
        style={{ height: '152px', background: '#0f172a' }}
      >
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 152" preserveAspectRatio="none">
          <defs>
            <linearGradient id="cmRed" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          {/* Dynamic angled white bay for DCG crisp logo */}
          <polygon points="0,0 426,0 388,152 0,152" fill="#ffffff" />
          {/* Racing crimson slash divider */}
          <polygon points="426,0 442,0 404,152 388,152" fill="url(#cmRed)" />
          <polygon points="450,0 456,0 418,152 412,152" fill="#ef4444" opacity="0.65" />
          {/* Top & bottom speed trims */}
          <rect x="0" y="0" width="794" height="5" fill="url(#cmRed)" />
          <rect x="0" y="146" width="794" height="6" fill="url(#cmRed)" />
          {/* Subtle corner accent */}
          <polygon points="752,0 794,0 794,54" fill="#1e293b" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between"
          style={{ padding: '14px 44px 14px 44px' }}
        >
          <div className="flex items-center gap-2.5 min-w-0" style={{ width: '320px' }}>
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0 mix-blend-multiply"
              style={{ width: firm.id === 'dcg' ? '170px' : logoWidth, height: firm.id === 'dcg' ? '74px' : logoHeight }}
              draggable={false}
            />
            {firm.id === 'dcg' ? (
              profile.tagline && (
                <div
                  className="pl-2.5 border-l-2 border-red-600/70 text-[9px] font-semibold tracking-[0.01em] text-slate-800 leading-[1.32]"
                  style={{ maxWidth: '132px' }}
                >
                  {profile.tagline}
                </div>
              )
            ) : (
              <div className="min-w-0">
                <div
                  className="font-extrabold uppercase tracking-[-0.02em] leading-[1.12]"
                  style={{ color: '#0f172a', fontSize: line1.length > 12 ? '16.5px' : '19.5px' }}
                >
                  {line1}
                </div>
                {line2 && (
                  <div
                    className="font-extrabold uppercase tracking-[-0.015em] leading-[1.12]"
                    style={{ color: '#dc2626', fontSize: line2.length > 12 ? '16.5px' : '19.5px' }}
                  >
                    {line2}
                  </div>
                )}
                {profile.tagline && (
                  <div className="mt-1 pl-2 border-l-2 border-red-600/60 text-[8.8px] font-semibold tracking-[0.01em] text-slate-700 leading-[1.3]">
                    {profile.tagline}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0" style={{ width: '292px' }}>
            <ContactBlock
              profile={profile}
              nameColor="#fca5a5"
              textColor="#f1f5f9"
              iconColor="#ef4444"
              accentColor="#fca5a5"
            />
          </div>
        </div>
      </div>
    );
  }

  // ---- Signature Theme 3: Fresh Emerald (Prokrit Solutions) ----
  if (templateId === 'prokrit-emerald') {
    return (
      <div
        className="relative w-full shrink-0 overflow-hidden bg-white border-b border-emerald-200"
        style={{ height: '152px' }}
      >
        <div
          className="absolute top-0 left-0 right-0"
          style={{
            height: '8px',
            background: 'linear-gradient(90deg, #0f172a 0%, #15803d 55%, #22c55e 100%)',
          }}
        />
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 152" preserveAspectRatio="none">
          <polygon points="436,0 794,0 794,152 414,152" fill="#f0fdf4" />
          <line x1="436" y1="0" x2="414" y2="152" stroke="#86efac" strokeWidth="2" />
          <polygon points="758,0 794,0 794,46" fill="#16a34a" opacity="0.14" />
        </svg>
        <div
          className="absolute bottom-0 left-0"
          style={{ width: '250px', height: '3px', background: '#16a34a' }}
        />

        <div
          className="relative h-full flex items-center justify-between"
          style={{ padding: '16px 48px 12px 48px' }}
        >
          <div className="flex items-center gap-3 min-w-0 pr-3" style={{ maxWidth: '348px' }}>
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0 mix-blend-multiply"
              style={{ width: firm.logoIsSquare ? '68px' : '124px', height: '66px' }}
              draggable={false}
            />
            <div className="min-w-0">
              <div
                className="font-extrabold uppercase tracking-[-0.02em] leading-[1.12]"
                style={{ color: '#0f172a', fontSize: line1.length > 12 ? '18px' : '22px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[-0.015em] leading-[1.12]"
                  style={{ color: '#15803d', fontSize: line2.length > 12 ? '18px' : '21px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div className="pl-2 border-l-2 border-emerald-600/60 text-[9px] font-semibold text-emerald-900/85 mt-1 tracking-[0.01em] leading-[1.3]">
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div className="pl-4 shrink-0" style={{ width: '296px' }}>
            <ContactBlock
              profile={profile}
              nameColor="#14532d"
              textColor="#1e293b"
              iconColor="#16a34a"
              accentColor="#15803d"
            />
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'slate-indigo') {
    return (
      <div
        className="relative w-full shrink-0 overflow-hidden bg-white border-b border-slate-200"
        style={{ height: '152px' }}
      >
        <div
          className="absolute top-0 left-0 right-0"
          style={{
            height: '8px',
            background: 'linear-gradient(90deg, #0f172a 0%, #334155 45%, #4f46e5 100%)',
          }}
        />
        <svg
          className="absolute top-0 right-0 h-full pointer-events-none"
          width="240"
          height="164"
          viewBox="0 0 240 164"
        >
          <polygon points="135,0 240,0 240,164 195,164" fill="#f1f5ff" />
          <polygon points="185,0 240,0 240,95" fill="#e0e7ff" opacity="0.55" />
          <line x1="135" y1="0" x2="195" y2="164" stroke="#c7d2fe" strokeWidth="1.2" />
        </svg>

        <div
          className="absolute bottom-0 left-0"
          style={{ width: '280px', height: '3px', background: '#4f46e5' }}
        />

        <div
          className="relative h-full flex items-center justify-between gap-4"
          style={{ padding: '14px 50px 10px 50px' }}
        >
          <div className="flex items-center gap-3.5 min-w-0 flex-1 pr-2">
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0 mix-blend-multiply"
              style={{ width: logoWidth, height: logoHeight }}
              draggable={false}
            />
            <div className="min-w-0">
              <div
                className="font-extrabold uppercase tracking-[-0.02em] leading-[1.12]"
                style={{ color: '#0f172a', fontSize: line1.length > 12 ? '17.5px' : '21px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[-0.015em] leading-[1.12]"
                  style={{ color: '#4338ca', fontSize: line2.length > 12 ? '17.5px' : '21px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div className="pl-2 border-l-2 border-indigo-500/60 text-[9px] font-semibold text-slate-600 mt-1 tracking-[0.01em] leading-[1.3]">
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div className="pl-5 border-l border-slate-200/90 shrink-0" style={{ width: '296px' }}>
            <ContactBlock
              profile={profile}
              nameColor="#0f172a"
              textColor="#334155"
              iconColor="#4f46e5"
              accentColor="#4338ca"
            />
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'emerald-teal') {
    return (
      <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '152px' }}>
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 794 164" preserveAspectRatio="none">
          <defs>
            <linearGradient id="emTopGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#064e3b" />
              <stop offset="55%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#14b8a6" />
            </linearGradient>
            <linearGradient id="emDarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#022c22" />
              <stop offset="100%" stopColor="#065f46" />
            </linearGradient>
          </defs>
          <polygon points="0,0 794,0 794,28 290,28 258,48 0,48" fill="url(#emTopGrad)" />
          <polygon points="318,0 794,0 794,20 296,20" fill="url(#emDarkGrad)" />
          <polygon points="0,48 40,48 0,92" fill="#0d9488" opacity="0.88" />
          <polygon points="0,92 26,64 26,158 0,158" fill="#064e3b" opacity="0.1" />
          <polygon points="734,28 794,28 794,126" fill="#0d9488" opacity="0.1" />
          <polygon points="760,28 794,28 794,90" fill="url(#emDarkGrad)" />
          <polygon points="0,156 365,156 382,146 794,146 794,164 0,164" fill="url(#emTopGrad)" />
          <line x1="258" y1="36" x2="670" y2="36" stroke="#0d9488" strokeWidth="1.5" opacity="0.55" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between gap-4"
          style={{ padding: '30px 48px 16px 48px' }}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0 mix-blend-multiply"
              style={{ width: logoWidth, height: logoHeight }}
              draggable={false}
            />
            <div className="min-w-0">
              <div
                className="font-extrabold uppercase tracking-[-0.02em] leading-[1.12]"
                style={{ color: '#064e3b', fontSize: line1.length > 12 ? '17.5px' : '21px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[-0.015em] leading-[1.12]"
                  style={{ color: '#0f766e', fontSize: line2.length > 12 ? '17.5px' : '21px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div
                  className="pl-2 border-l-2 border-teal-500/60 font-semibold mt-1 leading-[1.3]"
                  style={{ color: '#0f766e', fontSize: '9px', letterSpacing: '0.01em' }}
                >
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div className="pl-4 border-l border-teal-200/80 shrink-0" style={{ width: '296px' }}>
            <ContactBlock
              profile={profile}
              nameColor="#022c22"
              textColor="#1e293b"
              iconColor="#0f766e"
              accentColor="#065f46"
            />
          </div>
        </div>
      </div>
    );
  }

  if (templateId === 'charcoal-gold') {
    return (
      <div
        className="relative w-full shrink-0 overflow-hidden"
        style={{ height: '152px', background: '#18181b' }}
      >
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 164" preserveAspectRatio="none">
          <defs>
            <linearGradient id="goldTrim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#a67c37" />
              <stop offset="50%" stopColor="#e3c07b" />
              <stop offset="100%" stopColor="#b0843c" />
            </linearGradient>
          </defs>
          <polygon points="710,0 794,0 794,164 748,164" fill="#27272a" opacity="0.5" />
          <rect x="0" y="0" width="794" height="5" fill="url(#goldTrim)" />
          <rect x="0" y="158" width="794" height="6" fill="url(#goldTrim)" />
          <rect x="0" y="153" width="794" height="1" fill="#e3c07b" opacity="0.4" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between gap-4"
          style={{ padding: '12px 52px 12px 48px' }}
        >
          <div className="flex items-center gap-3.5 min-w-0 flex-1 pr-2">
            <div
              className="rounded-xl flex items-center justify-center p-1.5 shrink-0"
              style={{
                width: firm.logoIsSquare ? '68px' : '124px',
                height: '62px',
                background: '#ffffff',
                border: '1.5px solid #c59d5f',
              }}
            >
              <img
                src={logoSrc}
                alt={profile.businessName}
                className="w-full h-full object-contain select-none"
                draggable={false}
              />
            </div>
            <div className="min-w-0">
              <div
                className="font-extrabold uppercase tracking-[0.02em] leading-[1.05]"
                style={{ color: '#ffffff', fontSize: line1.length > 12 ? '17.5px' : '21px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[0.04em] leading-[1.12]"
                  style={{ color: '#e3c07b', fontSize: line2.length > 12 ? '17px' : '20px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div
                  className="pl-2 border-l-2 font-medium mt-1 leading-[1.3]"
                  style={{
                    borderColor: 'rgba(227,192,123,0.65)',
                    color: '#e4e4e7',
                    fontSize: '9px',
                    letterSpacing: '0.015em',
                  }}
                >
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div
            className="pl-5 shrink-0"
            style={{ width: '294px', borderLeft: '1px solid rgba(227,192,123,0.45)' }}
          >
            <ContactBlock
              profile={profile}
              nameColor="#e3c07b"
              textColor="#f4f4f5"
              iconColor="#e3c07b"
              accentColor="#e3c07b"
            />
          </div>
        </div>
      </div>
    );
  }

  // Explicit Classic Blue ('original') header for non-ANS firms so header matches Classic Blue footer
  if (templateId === 'original') {
    return (
      <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '152px' }}>
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 164" preserveAspectRatio="none">
          <defs>
            <linearGradient id="origNavyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0d2a5b" />
              <stop offset="55%" stopColor="#165c96" />
              <stop offset="100%" stopColor="#1ea2dc" />
            </linearGradient>
          </defs>
          <polygon points="0,0 794,0 794,28 290,28 258,46 0,46" fill="url(#origNavyGrad)" />
          <polygon points="0,46 38,46 0,92" fill="#1ea2dc" opacity="0.88" />
          <polygon points="738,28 794,28 794,118" fill="#1ea2dc" opacity="0.1" />
          <polygon points="762,28 794,28 794,86" fill="#0d2a5b" />
          <polygon points="0,156 365,156 382,146 794,146 794,164 0,164" fill="url(#origNavyGrad)" />
          <line x1="258" y1="36" x2="670" y2="36" stroke="#1ea2dc" strokeWidth="1.5" opacity="0.55" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between gap-4"
          style={{ padding: '30px 48px 16px 48px' }}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0 mix-blend-multiply"
              style={{ width: logoWidth, height: logoHeight }}
              draggable={false}
            />
            <div className="min-w-0">
              <div
                className="font-extrabold uppercase tracking-[-0.02em] leading-[1.12]"
                style={{ color: '#0e2d5f', fontSize: line1.length > 12 ? '17.5px' : '21px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[-0.015em] leading-[1.12]"
                  style={{ color: '#13538e', fontSize: line2.length > 12 ? '17.5px' : '21px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div
                  className="pl-2 border-l-2 border-sky-500/65 font-semibold mt-1 leading-[1.3]"
                  style={{ color: '#134e84', fontSize: '9px', letterSpacing: '0.01em' }}
                >
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div className="pl-4 border-l border-sky-200/90 shrink-0" style={{ width: '296px' }}>
            <ContactBlock
              profile={profile}
              nameColor="#0b1526"
              textColor="#1e293b"
              iconColor="#134e84"
              accentColor="#0f2d5e"
            />
          </div>
        </div>
      </div>
    );
  }

  // crimson-navy
  return (
    <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '152px' }}>
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 164" preserveAspectRatio="none">
        <defs>
          <linearGradient id="cnNavyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0f2347" />
            <stop offset="65%" stopColor="#1e3a6e" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id="cnCrimsonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#be123c" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>
        <polygon points="0,0 520,0 480,30 0,30" fill="url(#cnNavyGrad)" />
        <polygon points="496,0 794,0 794,30 456,30" fill="url(#cnCrimsonGrad)" />
        <polygon points="0,30 36,30 0,80" fill="#be123c" />
        <polygon points="756,30 794,30 794,108 742,30" fill="#0f2347" opacity="0.09" />
        <polygon points="764,30 794,30 794,86" fill="#0f2347" />
        <polygon points="0,154 440,154 456,146 794,146 794,164 0,164" fill="#0f2347" />
        <polygon points="0,154 220,154 205,164 0,164" fill="#be123c" />
        <polygon points="456,146 794,146 794,152 446,152" fill="#be123c" />
      </svg>

      <div
        className="relative h-full flex items-center justify-between gap-4"
        style={{ padding: '30px 48px 16px 48px' }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
          <img
            src={logoSrc}
            alt={profile.businessName}
            className="object-contain select-none shrink-0 mix-blend-multiply"
            style={{ width: logoWidth, height: logoHeight }}
            draggable={false}
          />
          <div className="min-w-0">
            <div
              className="font-extrabold uppercase tracking-[-0.02em] leading-[1.06]"
              style={{ color: '#0f2347', fontSize: line1.length > 12 ? '17.5px' : '21px' }}
            >
              {line1}
            </div>
            {line2 && (
              <div
                className="font-extrabold uppercase tracking-[-0.015em] leading-[1.08]"
                style={{ color: '#be123c', fontSize: line2.length > 12 ? '17.5px' : '21px' }}
              >
                {line2}
              </div>
            )}
            {profile.tagline && (
              <div
                className="pl-2 border-l-2 border-rose-600/65 font-semibold mt-1 leading-[1.3]"
                style={{ color: '#334155', fontSize: '9px', letterSpacing: '0.01em' }}
              >
                {profile.tagline}
              </div>
            )}
          </div>
        </div>

        <div className="pl-4 border-l border-rose-200/80 shrink-0" style={{ width: '296px' }}>
          <ContactBlock
            profile={profile}
            nameColor="#0f2347"
            textColor="#1e293b"
            iconColor="#be123c"
            accentColor="#be123c"
          />
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   THEMED TITLE BADGES (Exact slot: 48px tall centered)
   ========================================================= */
export const ThemedTitleBadge: React.FC<{
  templateId: BillTemplateId;
  title: string;
}> = ({ templateId, title }) => {
  const display = (title || 'BILL / CASH MEMO').toUpperCase();

  if (templateId === 'slate-indigo') {
    return (
      <div
        className="inline-flex items-center justify-center px-8 rounded-full border border-indigo-200"
        style={{
          height: '40px',
          background: '#f5f7ff',
          color: '#1e293b',
          fontSize: display.length > 18 ? '14px' : '15.5px',
          fontWeight: 800,
          letterSpacing: '0.1em',
        }}
      >
        <span className="w-2 h-2 rounded-full mr-3 shrink-0" style={{ background: '#4f46e5' }} />
        {display}
        <span className="w-2 h-2 rounded-full ml-3 shrink-0" style={{ background: '#4f46e5' }} />
      </div>
    );
  }

  if (templateId === 'prokrit-emerald') {
    return (
      <div
        className="inline-flex items-center justify-center px-8 rounded-md border border-emerald-300"
        style={{
          height: '38px',
          background: '#f0fdf4',
          color: '#14532d',
          fontSize: display.length > 18 ? '13.5px' : '15px',
          fontWeight: 800,
          letterSpacing: '0.12em',
        }}
      >
        {display}
      </div>
    );
  }

  if (templateId === 'charcoal-gold') {
    return (
      <div
        className="inline-flex items-center justify-center px-9"
        style={{
          height: '40px',
          background: '#18181b',
          border: '1.5px solid #c59d5f',
          borderRadius: '4px',
          color: '#f5e6c8',
          fontSize: display.length > 18 ? '14px' : '15.5px',
          fontWeight: 700,
          letterSpacing: '0.14em',
        }}
      >
        {display}
      </div>
    );
  }

  const stops =
    templateId === 'aquatic-wave'
      ? ['#064e3b', '#0e7490', '#10b981']
      : templateId === 'carbon-motorsport'
      ? ['#0a0a0a', '#262626', '#dc2626']
      : templateId === 'emerald-teal'
      ? ['#064e3b', '#0f766e', '#14b8a6']
      : templateId === 'crimson-navy'
      ? ['#0f2347', '#4c1d45', '#be123c']
      : ['#0e2a5c', '#15639e', '#21a2dd'];

  const gradId = `badgeGrad_${templateId}`;

  return (
    <svg
      width="344"
      height="48"
      viewBox="0 0 344 48"
      xmlns="http://www.w3.org/2000/svg"
      className="block mx-auto"
      aria-label={display}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={stops[0]} />
          <stop offset="52%" stopColor={stops[1]} />
          <stop offset="100%" stopColor={stops[2]} />
        </linearGradient>
      </defs>
      <polygon points="8,42 24,6 36,6 20,42" fill={stops[1]} />
      <path
        d="M 44,6 L 310,6 Q 319,6 315,15 L 303,38 Q 301,42 295,42 L 28,42 L 44,6 Z"
        fill={`url(#${gradId})`}
      />
      <polygon points="308,42 324,6 336,6 320,42" fill={stops[2]} />
      <text
        x="172"
        y="29.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize={display.length >= 20 ? '14.5' : display.length > 16 ? '16' : '19'}
        fontWeight="700"
        letterSpacing={display.length >= 20 ? '0.5' : '0.8'}
      >
        {display}
      </text>
    </svg>
  );
};

/* =========================================================
   THEMED FOOTERS (126px exact height, 794px width)
   ========================================================= */
export const ThemedFooter: React.FC<{
  templateId: BillTemplateId;
  firm?: FirmConfig;
}> = ({ templateId, firm: firmProp }) => {
  const firm = firmProp || getFirmConfig('primary');
  const services = firm.services;
  const allHaveImages = services.every((s) => Boolean(s.img));

  // ---- Signature Footer 1: Aquatic Wave ----
  if (templateId === 'aquatic-wave') {
    return (
      <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '126px' }}>
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 126" preserveAspectRatio="none">
          <defs>
            <linearGradient id="aqFootWave" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#064e3b" />
              <stop offset="50%" stopColor="#0e7490" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <path d="M0,10 C200,0 400,20 600,8 C690,2 745,7 794,10 L794,126 L0,126 Z" fill="#f0fdfa" />
          <path d="M0,116 C210,109 420,122 630,114 C705,111 755,114 794,112 L794,126 L0,126 Z" fill="url(#aqFootWave)" />
        </svg>

        <div className="relative flex flex-col justify-center h-full px-12 pt-3 pb-4">
          {allHaveImages ? (
            <div className="grid grid-cols-4 gap-3.5 max-w-[668px] w-full mx-auto">
              {services.map((svc) => (
                <div
                  key={svc.label}
                  className="rounded-lg overflow-hidden bg-white flex flex-col"
                  style={{
                    height: '82px',
                    border: '1.5px solid #0e7490',
                    boxShadow: '0 2px 6px rgba(6,78,59,0.08)',
                  }}
                >
                  <div className="w-full overflow-hidden shrink-0" style={{ height: '60px' }}>
                    <img
                      src={svc.img}
                      alt={svc.label}
                      className="w-full h-full object-cover block select-none"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="flex-1 flex items-center justify-center px-1.5 text-center font-bold text-[#064e3b] bg-white border-t border-teal-100 whitespace-nowrap overflow-hidden"
                    style={{ fontSize: svc.label.length > 22 ? '8.5px' : '9.4px', lineHeight: 1.1 }}
                  >
                    {svc.label}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3.5 max-w-[668px] w-full mx-auto">
                {services.map((svc, idx) => (
                  <div
                    key={svc.label}
                    className="flex flex-col items-center justify-center text-center py-3 px-2 rounded-lg bg-white border border-teal-300/80"
                  >
                    <div className="text-[9.5px] font-mono font-bold text-[#0e7490] mb-1">
                      0{idx + 1}
                    </div>
                    <div className="text-[11px] font-bold text-[#064e3b] leading-tight">
                      {svc.label}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-center text-[10px] font-semibold text-[#0f766e] tracking-[0.06em] uppercase mt-2.5">
                {firm.footerSummary}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---- Signature Footer 2: Carbon Motorsport ----
  if (templateId === 'carbon-motorsport') {
    return (
      <div
        className="relative w-full shrink-0 flex flex-col justify-between overflow-hidden"
        style={{ height: '126px', background: '#0f172a' }}
      >
        <div
          className="w-full h-[4px]"
          style={{ background: 'linear-gradient(90deg, #991b1b 0%, #dc2626 60%, #ef4444 100%)' }}
        />
        <div className="flex-1 flex flex-col items-center justify-center px-12 py-2">
          {allHaveImages ? (
            <div className="grid grid-cols-4 gap-3.5 w-full max-w-[668px]">
              {services.map((svc) => (
                <div
                  key={svc.label}
                  className="rounded overflow-hidden flex flex-col"
                  style={{
                    height: '84px',
                    background: '#1e293b',
                    border: '1px solid rgba(220,38,38,0.65)',
                    borderTop: '2.5px solid #dc2626',
                  }}
                >
                  <div className="w-full overflow-hidden shrink-0" style={{ height: '59px' }}>
                    <img
                      src={svc.img}
                      alt={svc.label}
                      className="w-full h-full object-cover block select-none"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="flex-1 flex items-center justify-center px-1.5 text-center font-bold text-white tracking-[0.015em] whitespace-nowrap overflow-hidden"
                    style={{ fontSize: svc.label.length > 22 ? '8.5px' : '9.3px', lineHeight: 1.1 }}
                  >
                    {svc.label}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3.5 w-full max-w-[668px]">
                {services.map((svc, idx) => (
                  <div
                    key={svc.label}
                    className="flex flex-col items-center justify-center text-center py-2.5 px-2 rounded"
                    style={{
                      background: '#1e293b',
                      borderTop: '2px solid #dc2626',
                    }}
                  >
                    <span className="text-[9.5px] font-mono font-bold text-red-400 mb-1">
                      0{idx + 1}
                    </span>
                    <span className="text-[11px] font-bold text-white leading-tight tracking-[0.01em]">
                      {svc.label}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 text-[10px] font-semibold text-slate-300 tracking-[0.1em] uppercase">
                {firm.footerSummary}
              </div>
            </>
          )}
        </div>
        <div
          className="w-full h-[6px]"
          style={{ background: 'linear-gradient(90deg, #dc2626 0%, #991b1b 100%)' }}
        />
      </div>
    );
  }

  // ---- Signature Footer 3: Fresh Emerald (Prokrit Solutions) ----
  if (templateId === 'prokrit-emerald') {
    return (
      <div
        className="relative w-full shrink-0 flex flex-col justify-between bg-[#f0fdf4] border-t border-emerald-200"
        style={{ height: '126px' }}
      >
        <div className="flex-1 flex flex-col items-center justify-center px-12 py-2">
          {allHaveImages ? (
            <div className="grid grid-cols-4 gap-3.5 w-full max-w-[668px]">
              {services.map((svc) => (
                <div
                  key={svc.label}
                  className="rounded-lg overflow-hidden bg-white flex flex-col"
                  style={{
                    height: '84px',
                    border: '1.5px solid #16a34a',
                    boxShadow: '0 2px 5px rgba(21,128,61,0.08)',
                  }}
                >
                  <div className="w-full overflow-hidden shrink-0" style={{ height: '60px' }}>
                    <img
                      src={svc.img}
                      alt={svc.label}
                      className="w-full h-full object-cover block select-none"
                      draggable={false}
                    />
                  </div>
                  <div
                    className="flex-1 flex items-center justify-center px-1.5 text-center font-bold text-[#14532d] bg-white border-t border-emerald-100 whitespace-nowrap overflow-hidden"
                    style={{ fontSize: svc.label.length > 22 ? '8.5px' : '9.3px', lineHeight: 1.1 }}
                  >
                    {svc.label}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-3.5 w-full max-w-[668px]">
                {services.map((svc, idx) => (
                  <div
                    key={svc.label}
                    className="flex flex-col items-center justify-center text-center py-2.5 px-2 rounded-lg bg-white border border-emerald-200"
                  >
                    <div className="text-[10px] font-mono font-bold text-[#16a34a] mb-1">
                      0{idx + 1}
                    </div>
                    <div className="text-[10.5px] font-semibold text-slate-900 leading-tight">
                      {svc.label}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 text-[10px] font-medium text-emerald-900/80 tracking-[0.06em] uppercase">
                {firm.footerSummary}
              </div>
            </>
          )}
        </div>
        <div
          className="w-full"
          style={{
            height: '8px',
            background: 'linear-gradient(90deg, #0f172a 0%, #15803d 55%, #22c55e 100%)',
          }}
        />
      </div>
    );
  }

  if (templateId === 'slate-indigo') {
    return (
      <div
        className="relative w-full shrink-0 flex flex-col justify-between bg-[#f8fafc] border-t border-slate-200"
        style={{ height: '126px' }}
      >
        <div className="flex-1 flex flex-col items-center justify-center px-14">
          <div className="grid grid-cols-4 gap-5 w-full max-w-[662px]">
            {services.map((svc, idx) => (
              <div
                key={svc.label}
                className="flex flex-col items-center justify-center text-center py-2.5 px-2 rounded-lg bg-white border border-slate-200/90"
              >
                <div className="text-[10px] font-mono font-semibold mb-1" style={{ color: '#4f46e5' }}>
                  0{idx + 1}
                </div>
                <div className="text-[10.5px] font-semibold text-slate-800 leading-tight">
                  {svc.label}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 text-[10px] font-medium text-slate-500 tracking-[0.06em] uppercase">
            {firm.footerSummary}
          </div>
        </div>
        <div
          className="w-full"
          style={{
            height: '8px',
            background: 'linear-gradient(90deg, #0f172a 0%, #334155 50%, #4f46e5 100%)',
          }}
        />
      </div>
    );
  }

  if (templateId === 'charcoal-gold') {
    return (
      <div
        className="relative w-full shrink-0 flex flex-col justify-between"
        style={{ height: '126px', background: '#18181b' }}
      >
        <div
          className="w-full"
          style={{
            height: '3px',
            background: 'linear-gradient(90deg, #a67c37 0%, #e3c07b 50%, #b0843c 100%)',
          }}
        />
        <div className="flex-1 flex flex-col items-center justify-center px-12">
          <div className="grid grid-cols-4 gap-4 w-full max-w-[662px]">
            {services.map((svc) => (
              <div
                key={svc.label}
                className="flex items-center justify-center text-center py-3 px-2 rounded"
                style={{
                  border: '1px solid rgba(227,192,123,0.45)',
                  background: 'rgba(255,255,255,0.03)',
                }}
              >
                <span
                  className="text-[10.5px] font-semibold leading-tight tracking-[0.02em]"
                  style={{ color: '#f4f4f5' }}
                >
                  {svc.label}
                </span>
              </div>
            ))}
          </div>
          <div
            className="mt-2.5 text-[10px] font-medium tracking-[0.14em] uppercase"
            style={{ color: '#e3c07b' }}
          >
            {firm.tagline}
          </div>
        </div>
        <div className="w-full h-[5px]" style={{ background: '#09090b' }} />
      </div>
    );
  }

  // emerald-teal, crimson-navy, or non-ANS firm using original footer
  const isEmerald = templateId === 'emerald-teal';
  const isOriginalAlt = templateId === 'original';
  const primary = isEmerald ? '#064e3b' : isOriginalAlt ? '#0d2a5b' : '#0f2347';
  const secondary = isEmerald ? '#0d9488' : isOriginalAlt ? '#1ea2dc' : '#be123c';
  const barGrad = isEmerald
    ? 'linear-gradient(90deg, #022c22 0%, #0f766e 55%, #14b8a6 100%)'
    : isOriginalAlt
    ? 'linear-gradient(90deg, #0d2a5b 0%, #165c96 52%, #1ea2dc 100%)'
    : 'linear-gradient(90deg, #0f2347 0%, #1e3a6e 50%, #be123c 100%)';

  return (
    <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '126px' }}>
      <div className="w-full h-[4px]" style={{ background: barGrad }} />

      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 126" preserveAspectRatio="none">
        <polygon points="0,126 0,72 44,126" fill={primary} />
        <polygon points="0,126 30,126 0,96" fill={secondary} opacity="0.85" />
        <polygon points="794,126 794,72 750,126" fill={primary} />
        <polygon points="794,126 764,126 794,96" fill={secondary} opacity="0.85" />
      </svg>

      <div className="relative flex flex-col justify-center h-[114px] pt-2.5 pb-1.5 px-14 gap-2">
        {allHaveImages ? (
          <div className="grid grid-cols-4 gap-3.5 max-w-[662px] w-full mx-auto">
            {services.map((svc) => (
              <div
                key={svc.label}
                className="rounded-lg overflow-hidden bg-white"
                style={{
                  height: '64px',
                  border: `1.8px solid ${secondary}`,
                  boxShadow: '0 2px 5px rgba(15,23,42,0.08)',
                }}
              >
                <img
                  src={svc.img}
                  alt={svc.label}
                  className="w-full h-full object-cover block select-none"
                  draggable={false}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-4 max-w-[662px] w-full mx-auto my-auto">
            {services.map((svc, idx) => (
              <div
                key={svc.label}
                className="rounded-lg bg-white flex flex-col items-center justify-center text-center px-2 py-3"
                style={{ border: `1.5px solid ${secondary}` }}
              >
                <span className="text-[9.5px] font-mono font-bold" style={{ color: secondary }}>
                  0{idx + 1}
                </span>
                <span className="text-[11px] font-bold mt-0.5 leading-tight" style={{ color: primary }}>
                  {svc.label}
                </span>
              </div>
            ))}
          </div>
        )}

        <div
          className="text-center font-semibold tracking-[0.01em] whitespace-nowrap"
          style={{ fontSize: '10.6px', lineHeight: 1.2, color: '#0f172a' }}
        >
          {services.map((svc, idx) => (
            <React.Fragment key={svc.label}>
              <span>{svc.label}</span>
              {idx < services.length - 1 && (
                <span className="mx-1.5 font-normal" style={{ color: secondary }}>
                  |
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-[8px]" style={{ background: barGrad }} />
    </div>
  );
};

/* =========================================================
   MINIATURE THEME CARD PREVIEW (for Settings Theme Picker)
   ========================================================= */
export const MiniThemeThumbnail: React.FC<{
  templateId: BillTemplateId;
  firm?: FirmConfig;
}> = ({ templateId, firm: firmProp }) => {
  const firm = firmProp || getFirmConfig('primary');
  const allHaveImages = firm.services.every((s) => Boolean(s.img));

  if (templateId === 'original' && firm.id === 'primary') {
    return (
      <div className="w-full aspect-[210/297] rounded border border-slate-200 overflow-hidden bg-white flex flex-col justify-between">
        <div className="relative w-full shrink-0 bg-white">
          <img
            src="/assets/bill/header_bg_nologo.png"
            alt="Original header"
            className="w-full h-auto block"
            draggable={false}
          />
          <img
            src={firm.logoSrc}
            alt=""
            className="absolute object-contain pointer-events-none"
            style={{ left: '8%', top: '28%', width: '11%', height: '54%' }}
            draggable={false}
          />
        </div>
        <div className="flex-1 px-2 py-1.5 flex flex-col justify-center gap-1">
          <div className="w-12 h-1.5 mx-auto rounded-full bg-gradient-to-r from-[#0d2a5b] to-[#1ea2dc]" />
          <div className="w-full h-2 rounded-[1px] bg-gradient-to-r from-[#0d2a5b] to-[#1ea2dc]" />
          <div className="w-full h-1.5 bg-[#eff6fc]" />
          <div className="w-full h-1.5 bg-white border-b border-slate-100" />
          <div className="w-full h-1.5 bg-[#eff6fc]" />
          <div className="w-full h-1.5 bg-white border-b border-slate-100" />
        </div>
        <img
          src="/assets/bill/footer_full.png"
          alt="Original footer"
          className="w-full h-auto block"
          draggable={false}
        />
      </div>
    );
  }

  const paletteMap: Record<
    BillTemplateId,
    {
      headerBg: string;
      headerBar: string;
      badge: string;
      tableGrad: string;
      rowTint: string;
      footerBg: string;
      photoBorder?: string;
      darkHeader?: boolean;
    }
  > = {
    original: {
      headerBg: '#ffffff',
      headerBar: 'linear-gradient(90deg, #0d2a5b 0%, #1ea2dc 100%)',
      badge: '#165c96',
      tableGrad: 'linear-gradient(90deg, #0d2a5b 0%, #1ea2dc 100%)',
      rowTint: '#eff6fc',
      footerBg: '#f8fbff',
      photoBorder: '#1ea2dc',
    },
    'aquatic-wave': {
      headerBg: '#ffffff',
      headerBar: 'linear-gradient(90deg, #064e3b 0%, #0e7490 55%, #10b981 100%)',
      badge: '#0e7490',
      tableGrad: 'linear-gradient(90deg, #064e3b 0%, #0e7490 55%, #10b981 100%)',
      rowTint: '#ecfeff',
      footerBg: '#f0fdfa',
      photoBorder: '#0e7490',
    },
    'carbon-motorsport': {
      headerBg: '#0f172a',
      headerBar: 'linear-gradient(90deg, #991b1b 0%, #dc2626 100%)',
      badge: '#dc2626',
      tableGrad: 'linear-gradient(90deg, #0a0a0a 0%, #1f2937 60%, #dc2626 100%)',
      rowTint: '#fef2f2',
      footerBg: '#0f172a',
      photoBorder: '#dc2626',
      darkHeader: true,
    },
    'prokrit-emerald': {
      headerBg: '#ffffff',
      headerBar: 'linear-gradient(90deg, #0f172a 0%, #15803d 55%, #22c55e 100%)',
      badge: '#16a34a',
      tableGrad: 'linear-gradient(90deg, #0f172a 0%, #15803d 55%, #22c55e 100%)',
      rowTint: '#f0fdf4',
      footerBg: '#f0fdf4',
      photoBorder: '#16a34a',
    },
    'slate-indigo': {
      headerBg: '#ffffff',
      headerBar: 'linear-gradient(90deg, #0f172a 0%, #4f46e5 100%)',
      badge: '#e0e7ff',
      tableGrad: 'linear-gradient(90deg, #1e293b 0%, #4f46e5 100%)',
      rowTint: '#f5f7ff',
      footerBg: '#f8fafc',
    },
    'emerald-teal': {
      headerBg: '#ffffff',
      headerBar: 'linear-gradient(90deg, #064e3b 0%, #14b8a6 100%)',
      badge: '#0f766e',
      tableGrad: 'linear-gradient(90deg, #064e3b 0%, #0d9488 100%)',
      rowTint: '#f0fdfa',
      footerBg: '#ecfdf5',
      photoBorder: '#0d9488',
    },
    'charcoal-gold': {
      headerBg: '#18181b',
      headerBar: 'linear-gradient(90deg, #a67c37 0%, #e3c07b 50%, #b0843c 100%)',
      badge: '#18181b',
      tableGrad: 'linear-gradient(90deg, #18181b 0%, #3f3f46 100%)',
      rowTint: '#f8f7f4',
      footerBg: '#18181b',
      darkHeader: true,
    },
    'crimson-navy': {
      headerBg: '#ffffff',
      headerBar: 'linear-gradient(90deg, #0f2347 0%, #be123c 100%)',
      badge: '#be123c',
      tableGrad: 'linear-gradient(90deg, #0f2347 0%, #be123c 100%)',
      rowTint: '#fdf4f5',
      footerBg: '#fff1f2',
      photoBorder: '#be123c',
    },
  };

  const p = paletteMap[templateId];

  return (
    <div className="w-full aspect-[210/297] rounded border border-slate-200 overflow-hidden bg-white flex flex-col justify-between">
      <div className="w-full" style={{ background: p.headerBg }}>
        <div className="h-1.5 w-full" style={{ background: p.headerBar }} />
        <div className="px-2 py-2 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <div className="w-4 h-3.5 rounded bg-white p-0.5 border border-slate-200 shrink-0 flex items-center justify-center">
              <img src={firm.logoSrc} alt="" className="max-w-full max-h-full object-contain" />
            </div>
            <div className="space-y-0.5">
              <div
                className="w-8 h-1 rounded-full"
                style={{
                  background: p.darkHeader
                    ? templateId === 'charcoal-gold'
                      ? '#e3c07b'
                      : '#ffffff'
                    : '#0f172a',
                }}
              />
              <div
                className="w-5 h-0.5 rounded-full"
                style={{ background: p.darkHeader ? '#94a3b8' : '#64748b' }}
              />
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="w-6 h-0.5 bg-slate-400/70 rounded-full" />
            <div className="w-5 h-0.5 bg-slate-300/80 rounded-full" />
          </div>
        </div>
        {templateId === 'charcoal-gold' && (
          <div className="h-0.5 w-full" style={{ background: p.headerBar }} />
        )}
      </div>

      <div className="flex-1 px-2 py-1.5 flex flex-col justify-center gap-1">
        <div
          className="w-10 h-1.5 mx-auto rounded-full"
          style={{
            background: p.badge,
            border: templateId === 'charcoal-gold' ? '1px solid #c59d5f' : 'none',
          }}
        />
        <div className="w-full h-2 rounded-[1px]" style={{ background: p.tableGrad }} />
        <div className="w-full h-1.5" style={{ background: p.rowTint }} />
        <div className="w-full h-1.5 bg-white border-b border-slate-100" />
        <div className="w-full h-1.5" style={{ background: p.rowTint }} />
        <div className="w-full h-1.5 bg-white border-b border-slate-100" />
        <div className="flex justify-between pt-1">
          <div className="w-7 h-3.5 rounded-sm border border-slate-400" />
          <div className="w-6 h-0.5 bg-slate-400 mt-2.5" />
        </div>
      </div>

      <div className="w-full p-1" style={{ background: p.footerBg }}>
        {p.photoBorder && allHaveImages ? (
          <div className="grid grid-cols-4 gap-0.5">
            {firm.services.map((svc) => (
              <div
                key={svc.label}
                className="h-2.5 rounded-[2px] overflow-hidden"
                style={{ border: `0.8px solid ${p.photoBorder}` }}
              >
                <img src={svc.img} alt="" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-2 rounded-[1px]"
                style={{
                  background:
                    templateId === 'charcoal-gold'
                      ? 'rgba(227,192,123,0.28)'
                      : templateId === 'carbon-motorsport'
                      ? '#334155'
                      : '#cbd5e1',
                }}
              />
            ))}
          </div>
        )}
        <div className="h-1 w-full mt-1" style={{ background: p.headerBar }} />
      </div>
    </div>
  );
};

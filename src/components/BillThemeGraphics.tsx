import React from 'react';
import { BillTemplateId, BusinessProfile } from '../types/billing';
import { getLogoSrc } from '../lib/defaults';

const SERVICES = [
  { label: 'Electrical Services', img: '/assets/bill/service_1_electrical.png' },
  { label: 'CCTV Camera Installation', img: '/assets/bill/service_2_cctv.png' },
  { label: 'Networking Services', img: '/assets/bill/service_3_networking.png' },
  { label: 'Web Development', img: '/assets/bill/service_4_web.png' },
];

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
    <div className="flex flex-col justify-center gap-[2px]">
      {profile.proprietor && (
        <div style={{ fontSize: '12px', lineHeight: 1.26, color: textColor }}>
          <span className="font-medium opacity-85">Proprietor: </span>
          <span className="font-extrabold uppercase tracking-[0.015em]" style={{ color: nameColor }}>
            {profile.proprietor}
          </span>
        </div>
      )}
      {profile.address && (
        <div
          className="flex items-center gap-1.5"
          style={{ fontSize: '10px', lineHeight: 1.25, color: textColor }}
        >
          <LocationIcon color={iconColor} />
          <span className="truncate">{profile.address}</span>
        </div>
      )}
      {profile.phone && (
        <div
          className="flex items-center gap-1.5"
          style={{ fontSize: '9.8px', lineHeight: 1.24, color: textColor }}
        >
          <PhoneIcon color={iconColor} />
          <span className="whitespace-nowrap tabular-nums">Mob: {profile.phone}</span>
        </div>
      )}
      {profile.email && (
        <div
          className="flex items-center gap-1.5"
          style={{ fontSize: '9.6px', lineHeight: 1.24, color: textColor }}
        >
          <MailIcon color={iconColor} />
          <span className="truncate">Email: {profile.email}</span>
        </div>
      )}
      {profile.gstin && (
        <div className="font-semibold" style={{ fontSize: '9.6px', lineHeight: 1.2, color: accentColor }}>
          GSTIN: {profile.gstin}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   MODERN THEMED HEADERS (164px exact height, 794px width)
   ========================================================= */
export const ThemedHeader: React.FC<{
  templateId: BillTemplateId;
  profile: BusinessProfile;
}> = ({ templateId, profile }) => {
  const line1 = profile.businessLine1 || profile.businessName;
  const line2 = profile.businessLine2 || '';
  const logoSrc = getLogoSrc(profile.logoId);

  if (templateId === 'slate-indigo') {
    return (
      <div
        className="relative w-full shrink-0 overflow-hidden bg-white border-b border-slate-200"
        style={{ height: '152px' }}
      >
        {/* Top ultra-clean architectural accent stripe */}
        <div
          className="absolute top-0 left-0 right-0"
          style={{
            height: '8px',
            background: 'linear-gradient(90deg, #0f172a 0%, #334155 45%, #4f46e5 100%)',
          }}
        />
        {/* Subtle right geometric corner shape */}
        <svg
          className="absolute top-0 right-0 h-full pointer-events-none"
          width="240"
          height="164"
          viewBox="0 0 240 164"
        >
          <polygon points="95,0 240,0 240,164 165,164" fill="#f1f5ff" />
          <polygon points="150,0 240,0 240,120" fill="#e0e7ff" opacity="0.65" />
          <line x1="95" y1="0" x2="165" y2="164" stroke="#c7d2fe" strokeWidth="1.5" />
        </svg>

        {/* Bottom indigo accent bar on left */}
        <div
          className="absolute bottom-0 left-0"
          style={{ width: '280px', height: '3px', background: '#4f46e5' }}
        />

        <div
          className="relative h-full flex items-center justify-between"
          style={{ padding: '14px 52px 10px 52px' }}
        >
          <div className="flex items-center gap-3.5">
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0"
              style={{ width: '84px', height: '64px' }}
              draggable={false}
            />
            <div>
              <div
                className="font-extrabold uppercase tracking-[-0.02em] leading-[1.06]"
                style={{ color: '#0f172a', fontSize: line1.length > 12 ? '19.5px' : '22.5px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[-0.015em] leading-[1.08]"
                  style={{ color: '#4338ca', fontSize: line2.length > 12 ? '19.5px' : '22.5px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div className="text-[9.5px] font-medium text-slate-500 mt-1.5 tracking-[0.01em]">
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div
            className="pl-5 border-l border-slate-200/90"
            style={{ width: '312px' }}
          >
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
          {/* Top ribbon */}
          <polygon points="0,0 794,0 794,28 290,28 258,48 0,48" fill="url(#emTopGrad)" />
          <polygon points="318,0 794,0 794,20 296,20" fill="url(#emDarkGrad)" />
          {/* Left angled accent */}
          <polygon points="0,48 52,48 0,104" fill="#0d9488" opacity="0.9" />
          <polygon points="0,104 34,68 34,158 0,158" fill="#064e3b" opacity="0.12" />
          {/* Right diagonal geometric accent */}
          <polygon points="695,28 794,28 794,132" fill="#0d9488" opacity="0.16" />
          <polygon points="738,28 794,28 794,100" fill="url(#emDarkGrad)" />
          {/* Bottom framing ribbon */}
          <polygon points="0,156 365,156 382,144 794,144 794,164 0,164" fill="url(#emTopGrad)" />
          <line x1="258" y1="36" x2="670" y2="36" stroke="#0d9488" strokeWidth="1.5" opacity="0.65" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between"
          style={{ padding: '34px 52px 18px 50px' }}
        >
          <div className="flex items-center gap-3">
            <img
              src={logoSrc}
              alt={profile.businessName}
              className="object-contain select-none shrink-0"
              style={{ width: '88px', height: '66px' }}
              draggable={false}
            />
            <div>
              <div
                className="font-extrabold uppercase tracking-[-0.02em] leading-[1.06]"
                style={{ color: '#064e3b', fontSize: line1.length > 12 ? '19.5px' : '22.5px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[-0.015em] leading-[1.08]"
                  style={{ color: '#0f766e', fontSize: line2.length > 12 ? '19.5px' : '22.5px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div className="italic font-medium mt-1.5" style={{ color: '#0d9488', fontSize: '9.5px' }}>
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div style={{ width: '312px' }}>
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
        {/* Brushed gold architectural trims */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 164" preserveAspectRatio="none">
          <defs>
            <linearGradient id="goldTrim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#a67c37" />
              <stop offset="50%" stopColor="#e3c07b" />
              <stop offset="100%" stopColor="#b0843c" />
            </linearGradient>
          </defs>
          <polygon points="560,0 794,0 794,164 650,164" fill="#27272a" opacity="0.55" />
          <line x1="560" y1="0" x2="650" y2="164" stroke="url(#goldTrim)" strokeWidth="1.2" opacity="0.55" />
          <rect x="0" y="0" width="794" height="5" fill="url(#goldTrim)" />
          <rect x="0" y="158" width="794" height="6" fill="url(#goldTrim)" />
          <rect x="0" y="153" width="794" height="1" fill="#e3c07b" opacity="0.4" />
        </svg>

        <div
          className="relative h-full flex items-center justify-between"
          style={{ padding: '12px 58px 12px 52px' }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-[78px] h-[68px] rounded-xl flex items-center justify-center p-1.5 shrink-0"
              style={{ background: '#ffffff', border: '1.5px solid #c59d5f' }}
            >
              <img
                src={logoSrc}
                alt={profile.businessName}
                className="w-full h-full object-contain select-none"
                draggable={false}
              />
            </div>
            <div>
              <div
                className="font-extrabold uppercase tracking-[0.02em] leading-[1.05]"
                style={{ color: '#ffffff', fontSize: line1.length > 12 ? '20px' : '23px' }}
              >
                {line1}
              </div>
              {line2 && (
                <div
                  className="font-extrabold uppercase tracking-[0.04em] leading-[1.06]"
                  style={{ color: '#e3c07b', fontSize: line2.length > 12 ? '19px' : '22px' }}
                >
                  {line2}
                </div>
              )}
              {profile.tagline && (
                <div className="italic font-normal mt-1" style={{ color: '#d4d4d8', fontSize: '9.5px' }}>
                  {profile.tagline}
                </div>
              )}
            </div>
          </div>

          <div
            className="pl-5"
            style={{ width: '305px', borderLeft: '1px solid rgba(227,192,123,0.45)' }}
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

  // crimson-navy
  return (
    <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '152px' }}>
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 794 164" preserveAspectRatio="none">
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
        {/* Top bold navy/crimson ribbons */}
        <polygon points="0,0 520,0 480,32 0,32" fill="url(#cnNavyGrad)" />
        <polygon points="496,0 794,0 794,32 456,32" fill="url(#cnCrimsonGrad)" />
        {/* Sharp angled side blades */}
        <polygon points="0,32 42,32 0,92" fill="#be123c" />
        <polygon points="750,32 794,32 794,116 710,32" fill="#0f2347" opacity="0.16" />
        <polygon points="758,32 794,32 794,94" fill="#0f2347" />
        {/* Bottom dual stripe */}
        <polygon points="0,154 440,154 456,144 794,144 794,164 0,164" fill="#0f2347" />
        <polygon points="0,154 220,154 205,164 0,164" fill="#be123c" />
        <polygon points="456,144 794,144 794,151 446,151" fill="#be123c" />
      </svg>

      <div
        className="relative h-full flex items-center justify-between"
        style={{ padding: '34px 52px 18px 50px' }}
      >
        <div className="flex items-center gap-3">
          <img
            src={logoSrc}
            alt={profile.businessName}
            className="object-contain select-none shrink-0"
            style={{ width: '88px', height: '66px' }}
            draggable={false}
          />
          <div>
            <div
              className="font-extrabold uppercase tracking-[-0.02em] leading-[1.06]"
              style={{ color: '#0f2347', fontSize: line1.length > 12 ? '19.5px' : '22.5px' }}
            >
              {line1}
            </div>
            {line2 && (
              <div
                className="font-extrabold uppercase tracking-[-0.015em] leading-[1.08]"
                style={{ color: '#be123c', fontSize: line2.length > 12 ? '19.5px' : '22.5px' }}
              >
                {line2}
              </div>
            )}
            {profile.tagline && (
              <div className="italic font-medium mt-1.5" style={{ color: '#475569', fontSize: '9.5px' }}>
                {profile.tagline}
              </div>
            )}
          </div>
        </div>

        <div style={{ width: '312px' }}>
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
        <span
          className="w-2 h-2 rounded-full mr-3 shrink-0"
          style={{ background: '#4f46e5' }}
        />
        {display}
        <span
          className="w-2 h-2 rounded-full ml-3 shrink-0"
          style={{ background: '#4f46e5' }}
        />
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

  // Angled parallelogram ribbon for original (custom title), emerald-teal, crimson-navy
  const stops =
    templateId === 'emerald-teal'
      ? ['#064e3b', '#0f766e', '#14b8a6']
      : templateId === 'crimson-navy'
      ? ['#0f2347', '#4c1d45', '#be123c']
      : ['#0e2a5c', '#15639e', '#21a2dd'];

  const gradId = `badgeGrad_${templateId}`;

  return (
    <svg
      width="322"
      height="48"
      viewBox="0 0 322 48"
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
      <polygon points="10,42 26,6 38,6 22,42" fill={stops[1]} />
      <path
        d="M 46,6 L 288,6 Q 297,6 293,15 L 281,38 Q 279,42 273,42 L 30,42 L 46,6 Z"
        fill={`url(#${gradId})`}
      />
      <polygon points="286,42 302,6 314,6 298,42" fill={stops[2]} />
      <text
        x="162"
        y="30"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize={display.length > 18 ? '17' : '19.5'}
        fontWeight="700"
        letterSpacing="0.8"
      >
        {display}
      </text>
    </svg>
  );
};

/* =========================================================
   MODERN THEMED FOOTERS (126px exact height, 794px width)
   ========================================================= */
export const ThemedFooter: React.FC<{ templateId: BillTemplateId }> = ({ templateId }) => {
  if (templateId === 'slate-indigo') {
    return (
      <div
        className="relative w-full shrink-0 flex flex-col justify-between bg-[#f8fafc] border-t border-slate-200"
        style={{ height: '126px' }}
      >
        <div className="flex-1 flex flex-col items-center justify-center px-14">
          <div className="grid grid-cols-4 gap-5 w-full max-w-[662px]">
            {SERVICES.map((svc, idx) => (
              <div
                key={svc.label}
                className="flex flex-col items-center justify-center text-center py-2.5 px-2 rounded-lg bg-white border border-slate-200/90"
              >
                <div
                  className="text-[10px] font-mono font-semibold mb-1"
                  style={{ color: '#4f46e5' }}
                >
                  0{idx + 1}
                </div>
                <div className="text-[10.5px] font-semibold text-slate-800 leading-tight">
                  {svc.label}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 text-[10px] font-medium text-slate-500 tracking-[0.06em] uppercase">
            Electrical · CCTV Security · Enterprise Networking · Web Development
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
            {SERVICES.map((svc) => (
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
            Powering Connectivity &amp; Smart Solutions
          </div>
        </div>
        <div className="w-full h-[5px]" style={{ background: '#09090b' }} />
      </div>
    );
  }

  // Photo-strip modern themes: emerald-teal & crimson-navy
  const isEmerald = templateId === 'emerald-teal';
  const primary = isEmerald ? '#064e3b' : '#0f2347';
  const secondary = isEmerald ? '#0d9488' : '#be123c';
  const barGrad = isEmerald
    ? 'linear-gradient(90deg, #022c22 0%, #0f766e 55%, #14b8a6 100%)'
    : 'linear-gradient(90deg, #0f2347 0%, #1e3a6e 50%, #be123c 100%)';

  return (
    <div className="relative w-full shrink-0 overflow-hidden bg-white" style={{ height: '126px' }}>
      {/* Top thin color stripe */}
      <div className="w-full h-[4px]" style={{ background: barGrad }} />

      {/* Subtle corner geometric triangles */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 794 126" preserveAspectRatio="none">
        <polygon points="0,126 0,58 58,126" fill={primary} />
        <polygon points="0,126 42,126 0,88" fill={secondary} opacity="0.85" />
        <polygon points="794,126 794,58 736,126" fill={primary} />
        <polygon points="794,126 752,126 794,88" fill={secondary} opacity="0.85" />
      </svg>

      {/* 4 Authentic Service Photos framed in theme colors with clean spacing */}
      <div className="relative flex flex-col justify-between h-[114px] pt-2.5 pb-1 px-14">
        <div className="grid grid-cols-4 gap-4 max-w-[662px] w-full mx-auto">
          {SERVICES.map((svc) => (
            <div
              key={svc.label}
              className="rounded-lg overflow-hidden bg-white"
              style={{
                height: '66px',
                border: `2px solid ${secondary}`,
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

        <div
          className="text-center font-semibold tracking-[0.01em] whitespace-nowrap pt-1.5"
          style={{ fontSize: '11.5px', lineHeight: 1.25, color: '#0f172a' }}
        >
          {SERVICES.map((svc, idx) => (
            <React.Fragment key={svc.label}>
              <span>{svc.label}</span>
              {idx < SERVICES.length - 1 && (
                <span className="mx-2 font-normal" style={{ color: secondary }}>
                  |
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Bottom accent bar */}
      <div className="absolute bottom-0 left-0 right-0 h-[8px]" style={{ background: barGrad }} />
    </div>
  );
};

/* =========================================================
   MINIATURE THEME CARD PREVIEW (for Settings Theme Picker)
   ========================================================= */
export const MiniThemeThumbnail: React.FC<{ templateId: BillTemplateId }> = ({ templateId }) => {
  if (templateId === 'original') {
    return (
      <div className="w-full aspect-[210/297] rounded border border-slate-200 overflow-hidden bg-white flex flex-col justify-between">
        <img
          src="/assets/bill/header_full.png"
          alt="Original header"
          className="w-full h-auto block"
          draggable={false}
        />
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
    Exclude<BillTemplateId, 'original'>,
    {
      headerBg: string;
      headerBar: string;
      badge: string;
      tableGrad: string;
      rowTint: string;
      footerBg: string;
      photoBorder?: string;
    }
  > = {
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
      {/* Mini Header */}
      <div className="w-full" style={{ background: p.headerBg }}>
        <div className="h-1.5 w-full" style={{ background: p.headerBar }} />
        <div className="px-2 py-2 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <div className="w-3.5 h-3.5 rounded bg-white p-0.5 border border-slate-200 shrink-0">
              <img src="/assets/bill/logo_mark.png" alt="" className="w-full h-full object-contain" />
            </div>
            <div className="space-y-0.5">
              <div
                className="w-8 h-1 rounded-full"
                style={{ background: templateId === 'charcoal-gold' ? '#e3c07b' : '#0f172a' }}
              />
              <div
                className="w-5 h-0.5 rounded-full"
                style={{ background: templateId === 'charcoal-gold' ? '#a1a1aa' : '#64748b' }}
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

      {/* Mini Body */}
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

      {/* Mini Footer */}
      <div className="w-full p-1" style={{ background: p.footerBg }}>
        {p.photoBorder ? (
          <div className="grid grid-cols-4 gap-0.5">
            {SERVICES.map((svc) => (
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
                  background: templateId === 'charcoal-gold' ? 'rgba(227,192,123,0.25)' : '#e2e8f0',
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

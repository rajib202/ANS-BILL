import React from 'react';
import { AlertCircle, ExternalLink, LogIn, ShieldAlert, X } from 'lucide-react';
import { AuthErrorDetails, isRunningInIframe } from '../lib/firebase';
import { FIRMS } from '../lib/firms';

interface AuthGateProps {
  mode: 'loading' | 'signin' | 'denied';
  deniedEmail?: string | null;
  authBusy: boolean;
  authError?: AuthErrorDetails | null;
  onDismissError?: () => void;
  onSignIn: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  deniedEmail,
  authBusy,
  authError,
  onDismissError,
  onSignIn,
}) => {
  const inIframe = typeof window !== 'undefined' ? isRunningInIframe() : false;
  const currentHref = typeof window !== 'undefined' ? window.location.href : '';

  if (mode === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA] px-4">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center text-sm font-extrabold tracking-tight">
            4F
          </div>
          <div className="text-sm font-medium">Checking authorization...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA] px-4 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_18px_48px_-24px_rgba(15,23,42,0.22)]">
        {/* Multi-firm subtle color accent strip */}
        <div className="h-1.5 w-full grid grid-cols-4">
          <div style={{ backgroundColor: '#0F2D5E' }} />
          <div style={{ backgroundColor: '#0F766E' }} />
          <div style={{ backgroundColor: '#B91C1C' }} />
          <div style={{ backgroundColor: '#15803D' }} />
        </div>

        <div className="p-8 text-center">
          <div className="grid grid-cols-4 gap-2 mb-5">
            {FIRMS.map((firm) => (
              <div
                key={firm.id}
                className={`h-12 flex items-center justify-center ${
                  firm.id === 'prokrit'
                    ? 'p-0'
                    : firm.id === 'aqua-pets'
                    ? 'rounded-lg bg-white border border-slate-200/90 p-0.5'
                    : 'rounded-lg bg-white border border-slate-200/90 p-1.5'
                }`}
                title={firm.name}
              >
                <img
                  src={firm.iconLogoSrc}
                  alt={firm.name}
                  className="w-full h-full object-contain select-none"
                  draggable={false}
                />
              </div>
            ))}
          </div>

          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Business Billing Suite
          </h1>
          <p className="text-xs font-medium text-slate-500 mt-1">
            Assam Net · Aqua Pets · DCG · Prokrit Solutions
          </p>

          <hr className="my-6 border-slate-100" />

          {authError && (
            <div
              role="alert"
              className="mb-5 text-left rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold leading-snug">{authError.message}</p>
                  {authError.hint && (
                    <p className="text-[11px] text-amber-900/90 leading-relaxed break-words">
                      {authError.hint}
                    </p>
                  )}
                  <p className="text-[10px] font-mono text-amber-800/80 pt-0.5">
                    Error code: {authError.code}
                  </p>
                </div>
                {onDismissError && (
                  <button
                    type="button"
                    onClick={onDismissError}
                    title="Dismiss error"
                    className="p-0.5 text-amber-700 hover:text-amber-950 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {inIframe && currentHref && (
                <div className="mt-2.5 pt-2.5 border-t border-amber-200/70">
                  <a
                    href={currentHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:underline"
                  >
                    Open app in a new tab to sign in
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          {mode === 'denied' ? (
            <div className="space-y-4">
              <div className="mx-auto w-11 h-11 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Access Restricted</h2>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {deniedEmail ? (
                    <>
                      <span className="font-mono text-xs text-slate-800 break-all">
                        {deniedEmail}
                      </span>{' '}
                      is not authorized to access this billing suite.
                    </>
                  ) : (
                    'This Google account is not authorized to access this billing suite.'
                  )}
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  Please sign in with one of the 4 authorized business Google accounts.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {authBusy ? 'Opening Google Sign-In...' : 'Try Another Google Account'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Authorized Sign-In Required</h2>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Sign in with an approved Google account, then choose your firm to open its bill
                  generator, history, and settings.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#FFFFFF"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                  />
                </svg>
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
              {inIframe && currentHref && !authError && (
                <p className="text-[11px] text-slate-500">
                  If the Google popup closes immediately,{' '}
                  <a
                    href={currentHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-slate-900 underline"
                  >
                    open in a new tab
                  </a>
                  .
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                Restricted strictly to the 4 approved business accounts.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

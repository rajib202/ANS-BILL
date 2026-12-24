import React from 'react';
import { ShieldAlert, LogIn } from 'lucide-react';

interface AuthGateProps {
  mode: 'loading' | 'signin' | 'denied';
  deniedEmail?: string | null;
  authBusy: boolean;
  onSignIn: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  deniedEmail,
  authBusy,
  onSignIn,
}) => {
  if (mode === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA] px-4">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <img
            src="/assets/bill/logo_mark.png"
            alt="Assam Net Solutions"
            className="w-16 h-14 object-contain"
          />
          <div className="text-sm font-medium">Checking authorization...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA] px-4 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_18px_48px_-24px_rgba(15,45,94,0.28)]">
        {/* Top brand bar matching the original memo */}
        <div
          className="h-2 w-full"
          style={{
            background: 'linear-gradient(90deg, #0d2a5b 0%, #165c96 52%, #1ea2dc 100%)',
          }}
        />

        <div className="p-8 text-center">
          <img
            src="/assets/bill/logo_mark.png"
            alt="Assam Net Solutions"
            className="w-20 h-16 object-contain mx-auto mb-4"
          />

          <h1 className="text-xl font-extrabold tracking-tight text-[#0F2D5E]">
            Assam Net Solutions
          </h1>
          <p className="text-xs font-medium text-[#165c96] mt-0.5">
            Bill / Cash Memo &amp; Invoice Generator
          </p>

          <hr className="my-6 border-slate-100" />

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
                      is not authorized to access this application.
                    </>
                  ) : (
                    'This Google account is not authorized to access this application.'
                  )}
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  Please sign in with an approved Assam Net Solutions account.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2D5E] rounded-lg hover:bg-[#15538E] disabled:opacity-60 transition-colors cursor-pointer"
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
                  Sign in with your approved Google account to access the shared bill generator,
                  history ledger, and business settings.
                </p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2D5E] rounded-lg hover:bg-[#15538E] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#FFFFFF"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                  />
                </svg>
                {authBusy ? 'Signing in...' : 'Sign in with Google'}
              </button>
              <p className="text-[11px] text-slate-400">
                Restricted strictly to authorized business accounts.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

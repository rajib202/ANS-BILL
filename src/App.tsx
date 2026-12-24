import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Share2,
  X,
} from 'lucide-react';
import {
  AppTab,
  BillDraft,
  BusinessProfile,
  PaymentStatus,
  SavedBill,
  SavedCustomer,
  ServicePreset,
  SignatureAsset,
} from './types/billing';
import { isAuthorizedEmail } from './lib/authAllowlist';
import {
  computeBillTotals,
  formatCurrency,
  formatDisplayDate,
  paginateBillItems,
  recalculateItems,
} from './lib/billingMath';
import {
  createBlankItem,
  createDefaultBillDraft,
  DEFAULT_BUSINESS_PROFILE,
  formatBillNumber,
} from './lib/defaults';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  deleteSharedBill,
  deleteSignatureAsset,
  deleteWorkspaceCustomer,
  deleteWorkspacePreset,
  loadSharedWorkspace,
  saveBusinessProfile,
  saveSharedBill,
  saveSignatureAsset,
  saveWorkspaceCustomer,
  saveWorkspacePreset,
  updateBillPaymentStatus,
} from './lib/firestoreService';
import {
  buildWhatsAppShareUrl,
  exportPagesToPdf,
  exportPagesToPdfBlob,
  printPagesReliably,
} from './lib/pdfExport';
import { AuthGate } from './components/AuthGate';
import { BillSheetSet } from './components/BillSheet';
import { BillEditorPanel } from './components/BillEditorPanel';
import { BillHistoryView } from './components/BillHistoryView';
import { SettingsView } from './components/SettingsView';
import { ErrorBoundary } from './components/ErrorBoundary';

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}

function extractFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      detail = parsed.error.trim();
    }
  } catch {
    // Not JSON error payload
  }

  const lower = detail.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return `${fallback}: Permission denied. Ensure you are signed in with an authorized account.`;
  }
  if (lower.includes('failed-precondition') || lower.includes('index')) {
    return `${fallback}: Database query needs setup. Please refresh and try again.`;
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
    return `${fallback}: Network unavailable. Check your internet connection.`;
  }
  if (lower.includes('unauthenticated')) {
    return `${fallback}: Session expired. Please sign in again.`;
  }
  if (detail && detail.length <= 120) {
    return `${fallback}: ${detail}`;
  }
  return fallback;
}

function AppContent() {
  const [activeTab, setActiveTab] = useState<AppTab>('editor');
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [profile, setProfile] = useState<BusinessProfile>(DEFAULT_BUSINESS_PROFILE);
  const [signature, setSignature] = useState<SignatureAsset | null>(null);
  const [draft, setDraft] = useState<BillDraft>(() =>
    createDefaultBillDraft(DEFAULT_BUSINESS_PROFILE)
  );
  const [isDirty, setIsDirty] = useState(false);

  const [savedBills, setSavedBills] = useState<SavedBill[]>([]);
  const [customers, setCustomers] = useState<SavedCustomer[]>([]);
  const [presets, setPresets] = useState<ServicePreset[]>([]);
  const [billsLoading, setBillsLoading] = useState(false);
  const [isSavingBill, setIsSavingBill] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isSharingWhatsApp, setIsSharingWhatsApp] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [fitZoom, setFitZoom] = useState(0.72);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [whatsAppBanner, setWhatsAppBanner] = useState<{
    billNumber: string;
    url: string;
    filename: string;
  } | null>(null);

  const [historyExportBill, setHistoryExportBill] = useState<SavedBill | null>(null);
  const [historyShareBill, setHistoryShareBill] = useState<SavedBill | null>(null);

  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const historyPageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    testConnection();
  }, []);

  // Strict Google Auth & Email Allowlist Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        setUser(null);
        setAuthReady(true);
        return;
      }

      // Immediately reject and sign out any account outside the strict 2-email allowlist
      if (!nextUser.emailVerified || !isAuthorizedEmail(nextUser.email)) {
        const attempted = nextUser.email || null;
        setDeniedEmail(attempted);
        setUser(null);
        setAuthReady(true);
        setSavedBills([]);
        setCustomers([]);
        setPresets([]);
        setProfile(DEFAULT_BUSINESS_PROFILE);
        setSignature(null);
        try {
          await signOut(auth);
        } catch {
          // Ignore sign-out error
        }
        return;
      }

      setDeniedEmail(null);
      setUser(nextUser);
      setAuthReady(true);
      setBillsLoading(true);

      try {
        const data = await loadSharedWorkspace(nextUser.uid, nextUser.email!.toLowerCase());
        setProfile(data.profile);
        setSignature(data.signature);
        setSavedBills(data.bills);
        setCustomers(data.customers);
        setPresets(data.presets);
        setDraft((prev) => {
          if (
            !prev.id &&
            prev.customerName === '' &&
            prev.items.every((i) => !i.description && !i.qty && !i.rate)
          ) {
            return createDefaultBillDraft(data.profile);
          }
          return prev;
        });
      } catch (err) {
        console.error(err);
        showToast(extractFriendlyError(err, 'Could not load workspace'), 'error');
      } finally {
        setBillsLoading(false);
      }
    });
    return unsub;
  }, [showToast]);

  // Responsive fit-to-pane scale for A4 preview
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el || !user) return;
    const updateScale = () => {
      const horizontalPad = el.clientWidth < 640 ? 16 : 48;
      const available = Math.max(240, el.clientWidth - horizontalPad);
      const nextFit = Math.min(1, Math.max(0.3, available / 794));
      setFitZoom(Number(nextFit.toFixed(3)));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeTab, mobilePane, user]);

  const effectiveZoom = manualZoom ?? fitZoom;
  const totals = useMemo(() => computeBillTotals(draft), [draft]);
  const pageCount = useMemo(
    () => paginateBillItems(draft.items, draft.discountEnabled || draft.gstEnabled).length,
    [draft.items, draft.discountEnabled, draft.gstEnabled]
  );

  // Offscreen PDF export for History rows
  useEffect(() => {
    if (!historyExportBill) return;
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (cancelled) return;
      const nodes = historyPageRefs.current.filter((n): n is HTMLDivElement => n !== null);
      if (!nodes.length) return;
      try {
        await exportPagesToPdf(nodes, historyExportBill.billNumber || 'Assam-Net-Bill');
        showToast(`Downloaded ${historyExportBill.billNumber}.pdf`);
      } catch (err) {
        console.error(err);
        showToast('Could not generate PDF. Please try again.', 'error');
      } finally {
        if (!cancelled) {
          historyPageRefs.current = [];
          setHistoryExportBill(null);
        }
      }
    };
    const timer = window.setTimeout(run, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [historyExportBill, showToast]);

  const shareBillNodesViaWhatsApp = useCallback(
    async (
      nodes: HTMLElement[],
      billLike: Pick<
        BillDraft,
        'billNumber' | 'billDate' | 'customerName' | 'customerPhone' | 'currencySymbol' | 'paymentStatus'
      >,
      grandTotal: number
    ) => {
      const filenameBase = billLike.billNumber.trim() || 'Assam-Net-Solutions-Bill';
      const { blob, file, filename } = await exportPagesToPdfBlob(nodes, filenameBase);
      const amountLabel = formatCurrency(grandTotal, billLike.currencySymbol || '₹');
      const waUrl = buildWhatsAppShareUrl({
        phone: billLike.customerPhone,
        businessName: profile.businessName || 'Assam Net Solutions',
        billNumber: billLike.billNumber || 'ANS',
        billDate: formatDisplayDate(billLike.billDate),
        customerName: billLike.customerName,
        amountLabel,
        paymentStatus: billLike.paymentStatus,
        upiId: profile.upiId,
      });

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      const shareText = `Bill ${billLike.billNumber} from ${profile.businessName || 'Assam Net Solutions'} (${amountLabel})`;

      if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({
            files: [file],
            title: `${billLike.billNumber} - ${profile.businessName || 'Assam Net Solutions'}`,
            text: shareText,
          });
          showToast(`Shared ${filename}`);
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.name : '';
          if (msg === 'AbortError') return;
        }
      }

      // Desktop/iframe fallback: download real PDF & show direct wa.me anchor (no window.open)
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);

      setWhatsAppBanner({ billNumber: billLike.billNumber, url: waUrl, filename });
      showToast(`Downloaded ${filename}. Tap "Open WhatsApp" to send.`, 'info');
    },
    [profile.businessName, profile.upiId, showToast]
  );

  // Offscreen PDF WhatsApp share for History rows
  useEffect(() => {
    if (!historyShareBill) return;
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (cancelled) return;
      const nodes = historyPageRefs.current.filter((n): n is HTMLDivElement => n !== null);
      if (!nodes.length) return;
      try {
        await shareBillNodesViaWhatsApp(nodes, historyShareBill, historyShareBill.grandTotal);
      } catch (err) {
        console.error(err);
        showToast('Could not prepare PDF for WhatsApp.', 'error');
      } finally {
        if (!cancelled) {
          historyPageRefs.current = [];
          setHistoryShareBill(null);
        }
      }
    };
    const timer = window.setTimeout(run, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [historyShareBill, shareBillNodesViaWhatsApp, showToast]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const signedEmail = cred.user.email?.toLowerCase();
      if (!cred.user.emailVerified || !isAuthorizedEmail(signedEmail)) {
        setDeniedEmail(cred.user.email || null);
        await signOut(auth);
        showToast('Access restricted to authorized accounts only.', 'error');
        return;
      }
      setDeniedEmail(null);
      showToast(`Signed in as ${signedEmail}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Sign-in failed. Please try again.', 'error');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setDeniedEmail(null);
      setDraft(createDefaultBillDraft(DEFAULT_BUSINESS_PROFILE));
      setIsDirty(false);
      showToast('Signed out', 'info');
    } catch {
      showToast('Could not sign out.', 'error');
    }
  };

  const handleDraftChange = (next: BillDraft) => {
    setDraft(next);
    setIsDirty(true);
  };

  const handleNewBill = () => {
    setDraft(createDefaultBillDraft(profile));
    setIsDirty(false);
    setActiveTab('editor');
    showToast('Ready for a new bill', 'info');
  };

  const handleClearRows = () => {
    setDraft((prev) => ({
      ...prev,
      items: [createBlankItem(0), createBlankItem(1), createBlankItem(2)],
    }));
    setIsDirty(true);
  };

  const handleSaveBill = async () => {
    if (!user || !user.email || !isAuthorizedEmail(user.email)) return;
    if (!draft.billNumber.trim()) {
      showToast('Please enter a Bill No. before saving.', 'error');
      return;
    }
    setIsSavingBill(true);
    try {
      const wasNew = !draft.id;
      const result = await saveSharedBill(user.uid, user.email.toLowerCase(), draft, profile);
      setDraft({
        ...draft,
        id: result.billId,
        templateId: result.savedBill.templateId,
        createdAtMs: result.savedBill.createdAtMs,
        updatedAtMs: result.savedBill.updatedAtMs,
        items: result.savedBill.items,
      });
      setIsDirty(false);

      if (wasNew) {
        setProfile((prev) => ({ ...prev, nextBillNumber: result.nextBillNumber }));
      }
      setSavedBills((prev) => {
        const exists = prev.some((b) => b.id === result.savedBill.id);
        if (exists) {
          return prev.map((b) => (b.id === result.savedBill.id ? result.savedBill : b));
        }
        return [result.savedBill, ...prev];
      });
      showToast(
        wasNew
          ? `Saved ${result.savedBill.billNumber} to shared ledger`
          : `Updated ${result.savedBill.billNumber}`
      );
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Failed to save bill'), 'error');
    } finally {
      setIsSavingBill(false);
    }
  };

  const handleExportPdf = async () => {
    if (activeTab !== 'editor') {
      setActiveTab('editor');
      await new Promise((r) => setTimeout(r, 120));
    }
    const nodes = pageRefs.current
      .slice(0, pageCount)
      .filter((n): n is HTMLDivElement => n !== null);
    if (!nodes.length) {
      showToast('Preview is still loading. Try again in a moment.', 'info');
      return;
    }
    setIsExportingPdf(true);
    try {
      const filename = draft.billNumber.trim() || 'Assam-Net-Solutions-Bill';
      await exportPagesToPdf(nodes, filename);
      showToast(`Exported ${filename}.pdf`);
    } catch (err) {
      console.error(err);
      showToast('PDF export failed. You can also use Print A4.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (isSharingWhatsApp) return;
    if (activeTab !== 'editor') {
      setActiveTab('editor');
      await new Promise((r) => setTimeout(r, 120));
    }
    const nodes = pageRefs.current
      .slice(0, pageCount)
      .filter((n): n is HTMLDivElement => n !== null);
    if (!nodes.length) {
      showToast('Preview is still loading. Try again in a moment.', 'info');
      return;
    }
    setIsSharingWhatsApp(true);
    try {
      await shareBillNodesViaWhatsApp(nodes, draft, totals.grandTotal);
    } catch (err) {
      console.error(err);
      showToast('Could not prepare PDF for WhatsApp.', 'error');
    } finally {
      setIsSharingWhatsApp(false);
    }
  };

  const handlePrint = async () => {
    if (isPrinting) return;
    if (activeTab !== 'editor') {
      setActiveTab('editor');
      await new Promise((r) => setTimeout(r, 180));
    }
    const nodes = pageRefs.current
      .slice(0, pageCount)
      .filter((n): n is HTMLDivElement => n !== null);
    if (!nodes.length) {
      showToast('Preview is still loading. Try again in a moment.', 'info');
      return;
    }
    setIsPrinting(true);
    try {
      const title = draft.billNumber.trim() || 'Assam-Net-Solutions-Bill';
      const mode = await printPagesReliably(nodes, title);
      if (mode === 'native') {
        showToast('Print dialog sent. If blocked on mobile, tap Download PDF.', 'info');
      }
    } catch (err) {
      console.error(err);
      showToast('Could not open print preview. Tap Download PDF to print.', 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleOpenSavedBill = (bill: SavedBill) => {
    setDraft({
      id: bill.id,
      templateId: bill.templateId,
      billNumber: bill.billNumber,
      billDate: bill.billDate,
      docTitle: bill.docTitle,
      customerName: bill.customerName,
      customerPhone: bill.customerPhone || '',
      customerGstin: bill.customerGstin,
      currencySymbol: bill.currencySymbol || profile.currencySymbol,
      items: bill.items.length > 0 ? recalculateItems(bill.items) : [createBlankItem(0)],
      discountEnabled: bill.discountEnabled,
      discountType: bill.discountType,
      discountValue: bill.discountValue,
      gstEnabled: bill.gstEnabled,
      gstMode: bill.gstMode,
      gstRate: bill.gstRate,
      showWords: bill.showWords,
      showSignature: bill.showSignature,
      showUpiQr: Boolean(bill.showUpiQr),
      paymentStatus: bill.paymentStatus || 'unpaid',
      paidAmount: bill.paidAmount || 0,
      notes: bill.notes,
      createdByEmail: bill.createdByEmail,
      updatedByEmail: bill.updatedByEmail,
      createdAtMs: bill.createdAtMs,
      updatedAtMs: bill.updatedAtMs,
    });
    setIsDirty(false);
    setActiveTab('editor');
  };

  const handleDuplicateBill = (bill: SavedBill) => {
    setDraft({
      templateId: bill.templateId,
      billNumber: formatBillNumber(profile.billPrefix, profile.nextBillNumber, profile.padDigits),
      billDate: new Date().toISOString().slice(0, 10),
      docTitle: bill.docTitle,
      customerName: bill.customerName,
      customerPhone: bill.customerPhone || '',
      customerGstin: bill.customerGstin,
      currencySymbol: bill.currencySymbol || profile.currencySymbol,
      items: bill.items.map((it, idx) => ({
        ...it,
        id: createBlankItem(idx).id,
      })),
      discountEnabled: bill.discountEnabled,
      discountType: bill.discountType,
      discountValue: bill.discountValue,
      gstEnabled: bill.gstEnabled,
      gstMode: bill.gstMode,
      gstRate: bill.gstRate,
      showWords: bill.showWords,
      showSignature: bill.showSignature,
      showUpiQr: Boolean(bill.showUpiQr && profile.upiId),
      paymentStatus: 'unpaid',
      paidAmount: 0,
      notes: bill.notes,
    });
    setIsDirty(true);
    setActiveTab('editor');
    showToast('Duplicated into a new bill draft', 'info');
  };

  const handleUpdatePaymentStatus = async (
    billId: string,
    status: PaymentStatus,
    paidAmount: number
  ) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    const prevBills = savedBills;
    setSavedBills((prev) =>
      prev.map((b) =>
        b.id === billId
          ? { ...b, paymentStatus: status, paidAmount, updatedByEmail: user.email!.toLowerCase() }
          : b
      )
    );
    if (draft.id === billId) {
      setDraft((d) => ({ ...d, paymentStatus: status, paidAmount }));
    }
    try {
      await updateBillPaymentStatus(billId, user.email.toLowerCase(), status, paidAmount);
      showToast(`Marked as ${status === 'paid' ? 'Paid' : status === 'partial' ? 'Partial' : 'Unpaid'}`);
    } catch (err) {
      setSavedBills(prevBills);
      showToast(extractFriendlyError(err, 'Could not update status'), 'error');
    }
  };

  const handleSaveCustomer = async (customer: {
    id?: string;
    name: string;
    phone: string;
    gstin: string;
  }) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    try {
      const saved = await saveWorkspaceCustomer(user.uid, user.email.toLowerCase(), customer);
      setCustomers((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        const next = exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
        return next.sort((a, b) => a.name.localeCompare(b.name));
      });
      showToast(`Saved customer "${saved.name}"`);
    } catch (err) {
      showToast(extractFriendlyError(err, 'Could not save customer'), 'error');
    }
  };

  const handleDeleteCustomer = async (customerId: string) => {
    try {
      await deleteWorkspaceCustomer(customerId);
      setCustomers((prev) => prev.filter((c) => c.id !== customerId));
      showToast('Customer removed', 'info');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Could not remove customer'), 'error');
    }
  };

  const handleSavePreset = async (preset: {
    id?: string;
    description: string;
    defaultQty: string;
    defaultRate: string;
  }) => {
    if (!user?.email || !isAuthorizedEmail(user.email)) return;
    try {
      const saved = await saveWorkspacePreset(user.uid, user.email.toLowerCase(), preset);
      setPresets((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        const next = exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
        return next.sort((a, b) => a.description.localeCompare(b.description));
      });
      showToast(`Saved preset "${saved.description}"`);
    } catch (err) {
      showToast(extractFriendlyError(err, 'Could not save preset'), 'error');
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    try {
      await deleteWorkspacePreset(presetId);
      setPresets((prev) => prev.filter((p) => p.id !== presetId));
      showToast('Preset removed', 'info');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Could not remove preset'), 'error');
    }
  };

  const handleDeleteBill = async (billId: string) => {
    if (!user) return;
    try {
      await deleteSharedBill(billId);
      setSavedBills((prev) => prev.filter((b) => b.id !== billId));
      if (draft.id === billId) {
        setDraft((prev) => ({ ...prev, id: undefined }));
        setIsDirty(true);
      }
      showToast('Bill deleted', 'info');
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Could not delete bill'), 'error');
    }
  };

  const handleSaveSettings = async (nextProfile: BusinessProfile) => {
    if (!user || !user.email || !isAuthorizedEmail(user.email)) return;
    setIsSavingSettings(true);
    try {
      await saveBusinessProfile(user.uid, user.email.toLowerCase(), nextProfile);
      const prevTemplate = profile.templateId;
      setProfile(nextProfile);

      // Update current unsaved draft theme if it was following the previous default
      if (!draft.id) {
        setDraft((prev) => ({
          ...prev,
          templateId:
            !prev.templateId || prev.templateId === prevTemplate
              ? nextProfile.templateId
              : prev.templateId,
          currencySymbol: nextProfile.currencySymbol || '₹',
          billNumber:
            prev.billNumber ===
            formatBillNumber(profile.billPrefix, profile.nextBillNumber, profile.padDigits)
              ? formatBillNumber(
                  nextProfile.billPrefix,
                  nextProfile.nextBillNumber,
                  nextProfile.padDigits
                )
              : prev.billNumber,
        }));
      }
      showToast('Settings & theme saved');
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Could not save settings'), 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleUploadSignature = async (dataUrl: string, fileName: string) => {
    if (!user || !user.email || !isAuthorizedEmail(user.email)) return;
    await saveSignatureAsset(user.uid, user.email.toLowerCase(), dataUrl, fileName);
    setSignature({ ownerId: user.uid, dataUrl, fileName });
    showToast('Signature saved to shared workspace');
  };

  const handleDeleteSignature = async () => {
    if (!user) return;
    await deleteSignatureAsset();
    setSignature(null);
    showToast('Restored default official stamp', 'info');
  };

  // STRICT AUTH GATE: Nobody outside the 2 allowlisted verified Google accounts enters the app!
  if (!authReady) {
    return <AuthGate mode="loading" authBusy={false} onSignIn={handleSignIn} />;
  }

  if (!user || !isAuthorizedEmail(user.email)) {
    return (
      <AuthGate
        mode={deniedEmail ? 'denied' : 'signin'}
        deniedEmail={deniedEmail}
        authBusy={authBusy}
        onSignIn={handleSignIn}
      />
    );
  }

  const unscaledPreviewHeight = pageCount * 1123 + Math.max(0, pageCount - 1) * 32;

  return (
    <div className="print-shell min-h-screen flex flex-col bg-[#F4F7FA]">
      {/* Top Navigation Bar — Strictly company name & menus */}
      <header className="no-print h-14 px-3 sm:px-6 bg-white border-b border-slate-200 flex items-center justify-between gap-3 sm:gap-8 shrink-0 z-20">
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className="text-sm sm:text-base font-extrabold tracking-tight text-[#0F2D5E] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Assam Net Solutions
        </button>

        <nav className="flex items-center gap-4 sm:gap-7 text-xs sm:text-sm font-medium h-full">
          {(
            [
              { id: 'editor', label: 'Editor' },
              { id: 'history', label: 'History' },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#0F2D5E] text-[#0F2D5E] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Mobile Editor/Preview Switcher */}
      {activeTab === 'editor' && (
        <div className="no-print lg:hidden px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-center shrink-0">
          <div className="grid grid-cols-2 w-full max-w-sm gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMobilePane('editor')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mobilePane === 'editor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Edit Bill
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mobilePane === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              A4 Preview
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 flex flex-col">
        {activeTab === 'editor' && (
          <div className="print-grid flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[400px_1fr] xl:grid-cols-[420px_1fr]">
            <div
              className={`no-print h-[calc(100vh-56px)] max-lg:h-auto overflow-hidden ${
                mobilePane === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              <BillEditorPanel
                bill={draft}
                totals={totals}
                defaultTemplateId={profile.templateId}
                customers={customers}
                presets={presets}
                hasUpiId={Boolean(profile.upiId?.trim())}
                onChange={handleDraftChange}
                onNewBill={handleNewBill}
                onSaveBill={handleSaveBill}
                onSaveCustomerQuick={handleSaveCustomer}
                onOpenSettings={() => setActiveTab('settings')}
                onClearRows={handleClearRows}
                isSaving={isSavingBill}
                isDirty={isDirty}
                hasSignature={Boolean(signature?.dataUrl)}
                pageCount={pageCount}
              />
            </div>

            <div
              className={`print-root flex flex-col bg-[#E8EEF5] lg:h-[calc(100vh-56px)] min-h-[calc(100vh-109px)] lg:overflow-hidden ${
                mobilePane === 'editor' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <div className="no-print min-h-[44px] px-3 sm:px-4 py-1.5 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap truncate">
                  <span className="hidden sm:inline">A4 Portrait · 210 × 297 mm · </span>
                  <span className="sm:hidden font-medium text-slate-700">A4 · </span>
                  {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <div className="hidden md:inline-flex items-center gap-1 border border-slate-200 bg-white rounded-md px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setManualZoom(Math.max(0.3, Number((effectiveZoom - 0.1).toFixed(2))))
                      }
                      title="Zoom out"
                      className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-mono tabular-nums text-slate-700 w-11 text-center">
                      {Math.round(effectiveZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setManualZoom(Math.min(1.25, Number((effectiveZoom + 0.1).toFixed(2))))
                      }
                      title="Zoom in"
                      className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {manualZoom !== null && (
                      <button
                        type="button"
                        onClick={() => setManualZoom(null)}
                        title="Fit to screen"
                        className="p-1 text-slate-400 hover:text-slate-800 border-l border-slate-200 pl-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveBill}
                    disabled={isSavingBill}
                    title={draft.id ? 'Update saved bill' : 'Save bill to history'}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {isSavingBill ? 'Saving...' : draft.id ? 'Update' : 'Save Bill'}
                    </span>
                    <span className="sm:hidden">{isSavingBill ? '...' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    disabled={isSharingWhatsApp}
                    title="Share PDF via WhatsApp"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {isSharingWhatsApp ? 'Preparing...' : 'WhatsApp'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportPdf}
                    disabled={isExportingPdf}
                    title="Download PDF"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2D5E] rounded-md hover:bg-[#15538E] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {isExportingPdf ? 'Exporting...' : 'Download PDF'}
                    </span>
                    <span className="sm:hidden">{isExportingPdf ? '...' : 'PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint}
                    disabled={isPrinting}
                    title="Print A4"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#0F2D5E] bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {isPrinting ? 'Preparing...' : 'Print'}
                  </button>
                </div>
              </div>

              <div
                ref={previewContainerRef}
                className="flex-1 overflow-auto clean-scroll py-4 sm:py-6 px-2 sm:px-4 flex justify-center items-start print-root"
              >
                <div
                  className="print-scale-reset origin-top transition-transform duration-150 ease-out"
                  style={{
                    transform: `scale(${effectiveZoom})`,
                    marginBottom: `${Math.round((effectiveZoom - 1) * unscaledPreviewHeight)}px`,
                  }}
                >
                  <BillSheetSet
                    bill={draft}
                    totals={totals}
                    profile={profile}
                    signature={signature}
                    pageRefs={pageRefs}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="no-print flex-1 overflow-y-auto clean-scroll">
            <BillHistoryView
              bills={savedBills}
              isLoading={billsLoading}
              onOpenBill={handleOpenSavedBill}
              onDuplicateBill={handleDuplicateBill}
              onExportBillPdf={(bill) => setHistoryExportBill(bill)}
              onShareBillWhatsApp={(bill) => setHistoryShareBill(bill)}
              onUpdatePaymentStatus={handleUpdatePaymentStatus}
              onDeleteBill={handleDeleteBill}
              onCreateNew={handleNewBill}
            />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="no-print flex-1 overflow-y-auto clean-scroll">
            <SettingsView
              key={`${user.uid}_${profile.nextBillNumber}_${profile.templateId}_${profile.logoId || 'original'}_${profile.businessName}_${profile.upiId || ''}_${profile.defaultShowUpiQr ? '1' : '0'}`}
              profile={profile}
              signature={signature}
              customers={customers}
              presets={presets}
              userEmail={user.email || ''}
              onSignOut={handleSignOut}
              onSaveProfile={handleSaveSettings}
              onUploadSignature={handleUploadSignature}
              onDeleteSignature={handleDeleteSignature}
              onSaveCustomer={handleSaveCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onSavePreset={handleSavePreset}
              onDeletePreset={handleDeletePreset}
              isSaving={isSavingSettings}
            />
          </div>
        )}
      </main>

      {(historyExportBill || historyShareBill) && (
        <div
          className="no-print fixed -left-[12000px] top-0 pointer-events-none opacity-100"
          aria-hidden="true"
        >
          <BillSheetSet
            bill={(historyExportBill || historyShareBill)!}
            totals={computeBillTotals((historyExportBill || historyShareBill)!)}
            profile={profile}
            signature={signature}
            pageRefs={historyPageRefs}
          />
        </div>
      )}

      {whatsAppBanner && (
        <div className="no-print fixed bottom-16 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-16 sm:max-w-md z-50 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 shadow-md flex items-center justify-between gap-3">
          <div className="min-w-0 text-xs">
            <div className="font-semibold">PDF ready: {whatsAppBanner.filename}</div>
            <div className="text-emerald-800 mt-0.5">
              Attach the downloaded PDF inside WhatsApp.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={whatsAppBanner.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setWhatsAppBanner(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 whitespace-nowrap"
            >
              Open WhatsApp
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => setWhatsAppBanner(null)}
              title="Dismiss"
              className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-md z-50 px-4 py-2.5 rounded-lg border text-sm font-medium flex items-center gap-2 shadow-sm transition-all ${
            toast.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : toast.tone === 'info'
              ? 'bg-white border-slate-200 text-slate-800'
              : 'bg-[#0F2D5E] border-[#0F2D5E] text-white'
          }`}
        >
          {toast.tone === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span className="break-words">{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

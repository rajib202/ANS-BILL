import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  Grid2x2,
  Loader2,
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
  BusinessCardDraft,
  BusinessProfile,
  CardCutGuideMode,
  CardPrintOrientation,
  CardSheetSideMode,
  FirmWorkspaceId,
  PaymentStatus,
  QuoteStatus,
  ReceiptCopyLabelMode,
  ReceiptDraft,
  ReceiptPrintLayout,
  SavedBill,
  SavedBusinessCard,
  SavedCustomer,
  SavedReceipt,
  ServicePreset,
  SignatureAsset,
} from './types/billing';
import { isAuthorizedEmail } from './lib/authAllowlist';
import {
  amountToIndianWords,
  computeBillTotals,
  formatCurrency,
  formatDisplayDate,
  paginateBillItems,
  recalculateItems,
  round2,
} from './lib/billingMath';
import {
  createBlankItem,
  createDefaultBillDraft,
  createDefaultReceiptDraft,
  getNextBillNumberForFy,
  getNextQuoteNumberForFy,
  getTodayIso,
  PAYMENT_MODE_LABELS,
} from './lib/defaults';
import {
  buildDefaultProfileForFirm,
  FIRMS,
  getDefaultFirmForEmail,
  getFirmConfig,
} from './lib/firms';
import {
  auth,
  AuthErrorDetails,
  ensureAuthPersistence,
  formatAuthError,
  googleProvider,
  testConnection,
} from './lib/firebase';
import {
  deleteSharedBill,
  deleteSignatureAsset,
  deleteWorkspaceBusinessCard,
  deleteWorkspaceCustomer,
  deleteWorkspacePreset,
  deleteWorkspaceReceipt,
  loadSharedWorkspace,
  saveBusinessProfile,
  saveSharedBill,
  saveSignatureAsset,
  saveWorkspaceBusinessCard,
  saveWorkspaceCustomer,
  saveWorkspacePreset,
  saveWorkspaceReceipt,
  updateBillPaymentStatus,
  updateQuoteStatus,
} from './lib/firestoreService';
import {
  buildWhatsAppCardShareUrl,
  createDefaultBusinessCardDraft,
} from './lib/businessCardDefaults';
import {
  captureCardFacePng,
  dataUrlToPngFile,
  downloadCardPng,
  exportSheet25Pdf,
  exportSingleCardPdf,
  printSheet25Pdf,
} from './lib/cardExport';
import {
  buildWhatsAppReceiptShareUrl,
  buildWhatsAppShareUrl,
  exportPagesToPdf,
  exportPagesToPdfBlob,
  printPagesReliably,
} from './lib/pdfExport';
import { AuthGate } from './components/AuthGate';
import { FirmSelectorScreen } from './components/FirmSelectorScreen';
import { BillSheetSet } from './components/BillSheet';
import { BillEditorPanel } from './components/BillEditorPanel';
import { BillHistoryView } from './components/BillHistoryView';
import { BusinessCardsView } from './components/BusinessCardsView';
import { LedgerView } from './components/LedgerView';
import { ReceiptSheetSet } from './components/ReceiptSheet';
import { ReceiptsView } from './components/ReceiptsView';
import { SettingsView } from './components/SettingsView';
import { SwipeCarousel } from './components/SwipeCarousel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DcgWordmark } from './components/BrandWordmark';

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}

function extractFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let detail = raw;
  let opContext = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string | null;
    };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      detail = parsed.error.trim();
      const op = typeof parsed.operationType === 'string' ? parsed.operationType.trim() : '';
      const rawPath = typeof parsed.path === 'string' ? parsed.path.trim() : '';
      if (rawPath) {
        const parts = rawPath.split('/').filter(Boolean);
        const colName = parts.length >= 3 ? parts[2] : parts[parts.length - 1];
        const colLabels: Record<string, string> = {
          businessCards: 'visiting cards',
          bills: 'bills',
          receipts: 'receipts',
          customers: 'customers',
          presets: 'presets',
          settings: 'firm settings',
          assets: 'signature',
        };
        const friendlyCol = colLabels[colName] || colName;
        opContext = op ? ` (${op} on ${friendlyCol})` : ` (${friendlyCol})`;
      } else if (op) {
        opContext = ` (${op})`;
      }
    }
  } catch {
    // Not JSON error payload
  }

  const lower = detail.toLowerCase();
  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return `${fallback}: Daily database quota exceeded. It resets at midnight Pacific.`;
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return `${fallback}: Permission denied${opContext}. Ensure Firestore rules are deployed and you are signed in with an authorized account.`;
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
  if (lower.includes('not-found')) {
    return `${fallback}: Database or document not found. Check your Firebase project configuration.`;
  }
  if (lower.includes('invalid-argument')) {
    return `${fallback}: One or more fields are invalid. Check values and try again.`;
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
  const [authError, setAuthError] = useState<AuthErrorDetails | null>(null);

  const [activeFirmId, setActiveFirmId] = useState<FirmWorkspaceId | null>(null);
  const [firmMenuOpen, setFirmMenuOpen] = useState(false);
  const [pendingSwitchFirmId, setPendingSwitchFirmId] = useState<
    FirmWorkspaceId | 'SELECTOR' | null
  >(null);
  const [pendingDuplicateConfirm, setPendingDuplicateConfirm] = useState<{
    kind: 'bill' | 'quote' | 'receipt';
    number: string;
  } | null>(null);

  const activeFirm = useMemo(
    () => getFirmConfig(activeFirmId || 'primary'),
    [activeFirmId]
  );

  const [profile, setProfile] = useState<BusinessProfile>(() =>
    buildDefaultProfileForFirm('primary')
  );
  const [signature, setSignature] = useState<SignatureAsset | null>(null);
  const [draft, setDraft] = useState<BillDraft>(() =>
    createDefaultBillDraft(buildDefaultProfileForFirm('primary'), [], 'primary')
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isReceiptDirty, setIsReceiptDirty] = useState(false);
  const [isCardDirty, setIsCardDirty] = useState(false);

  const [savedBills, setSavedBills] = useState<SavedBill[]>([]);
  const [receipts, setReceipts] = useState<SavedReceipt[]>([]);
  const [receiptDraft, setReceiptDraft] = useState<ReceiptDraft>(() =>
    createDefaultReceiptDraft(buildDefaultProfileForFirm('primary'), [], 'primary')
  );
  const [receiptPrintLayout, setReceiptPrintLayout] = useState<ReceiptPrintLayout>('single-top');
  const [receiptCopyLabelMode, setReceiptCopyLabelMode] = useState<ReceiptCopyLabelMode>('copy-labels');
  const [syncLinkedBill, setSyncLinkedBill] = useState(true);
  const [isSavingReceipt, setIsSavingReceipt] = useState(false);
  const [isExportingReceiptPdf, setIsExportingReceiptPdf] = useState(false);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState(false);
  const [historyReceiptAction, setHistoryReceiptAction] = useState<{
    receipt: SavedReceipt;
    mode: 'pdf' | 'print' | 'whatsapp';
    layout: ReceiptPrintLayout;
  } | null>(null);

  const [businessCards, setBusinessCards] = useState<SavedBusinessCard[]>([]);
  const [cardDraft, setCardDraft] = useState<BusinessCardDraft>(() =>
    createDefaultBusinessCardDraft(buildDefaultProfileForFirm('primary'), 'primary')
  );
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [isExportingCard, setIsExportingCard] = useState(false);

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
  const firmMenuRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const historyPageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const receiptPageRef = useRef<HTMLDivElement | null>(null);
  const historyReceiptPageRef = useRef<HTMLDivElement | null>(null);
  const cardFrontExportRef = useRef<HTMLDivElement | null>(null);
  const cardBackExportRef = useRef<HTMLDivElement | null>(null);
  const cardSheetFrontExportRef = useRef<HTMLDivElement | null>(null);
  const cardSheetBackExportRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const loadRequestRef = useRef(0);
  const shareReceiptViaWhatsAppRef = useRef<
    ((receiptLike: ReceiptDraft, node: HTMLDivElement | null) => Promise<void>) | null
  >(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    document.title = activeFirmId
      ? `${activeFirm.name} — Billing`
      : 'Business Billing Suite';
  }, [activeFirmId, activeFirm.name]);

  // Close top-bar firm switcher dropdown on outside click / Escape
  useEffect(() => {
    if (!firmMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (firmMenuRef.current && !firmMenuRef.current.contains(e.target as Node)) {
        setFirmMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFirmMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [firmMenuOpen]);

  // Dismiss confirmation dialogs on Escape
  useEffect(() => {
    if (!pendingDuplicateConfirm && !pendingSwitchFirmId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingDuplicateConfirm(null);
        setPendingSwitchFirmId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDuplicateConfirm, pendingSwitchFirmId]);

  const loadFirmWorkspace = useCallback(
    async (firmId: FirmWorkspaceId, targetUser?: User | null) => {
      const currentUser = targetUser ?? user;
      if (!currentUser?.email || !isAuthorizedEmail(currentUser.email)) return;

      const reqId = ++loadRequestRef.current;
      const baseProfile = buildDefaultProfileForFirm(firmId);

      setActiveFirmId(firmId);
      setFirmMenuOpen(false);
      setPendingSwitchFirmId(null);
      setActiveTab('editor');
      setMobilePane('editor');
      setWhatsAppBanner(null);
      setHistoryExportBill(null);
      setHistoryShareBill(null);
      setHistoryReceiptAction(null);

      // Immediately isolate UI state so previous firm's data never flashes
      setSavedBills([]);
      setReceipts([]);
      setBusinessCards([]);
      setCustomers([]);
      setPresets([]);
      setSignature(null);
      setProfile(baseProfile);
      setDraft(createDefaultBillDraft(baseProfile, [], firmId));
      setReceiptDraft(createDefaultReceiptDraft(baseProfile, [], firmId));
      setCardDraft(createDefaultBusinessCardDraft(baseProfile, firmId));
      setSyncLinkedBill(true);
      setIsDirty(false);
      setIsReceiptDirty(false);
      setIsCardDirty(false);
      setBillsLoading(true);

      try {
        const data = await loadSharedWorkspace(
          currentUser.uid,
          currentUser.email.toLowerCase(),
          firmId
        );
        if (loadRequestRef.current !== reqId) return;
        setProfile(data.profile);
        setSignature(data.signature);
        setSavedBills(data.bills);
        setReceipts(data.receipts);
        setBusinessCards(data.businessCards);
        setCustomers(data.customers);
        setPresets(data.presets);
        if (data.warnings.length > 0) {
          showToast(data.warnings[0], 'error');
        }
        setDraft(
          createDefaultBillDraft(
            data.profile,
            data.bills.map((b) => b.billNumber),
            firmId
          )
        );
        setReceiptDraft(
          createDefaultReceiptDraft(
            data.profile,
            data.receipts.map((r) => r.receiptNumber),
            firmId
          )
        );
        setCardDraft(createDefaultBusinessCardDraft(data.profile, firmId));
        setIsDirty(false);
        setIsReceiptDirty(false);
        setIsCardDirty(false);
      } catch (err) {
        if (loadRequestRef.current !== reqId) return;
        console.error(err);
        showToast(extractFriendlyError(err, `Could not load ${getFirmConfig(firmId).name}`), 'error');
      } finally {
        if (loadRequestRef.current === reqId) {
          setBillsLoading(false);
        }
      }
    },
    [user, showToast]
  );

  const requestSwitchFirm = useCallback(
    (target: FirmWorkspaceId | 'SELECTOR') => {
      setFirmMenuOpen(false);
      if (target === activeFirmId) return;
      if (isDirty || isReceiptDirty || isCardDirty) {
        setPendingSwitchFirmId(target);
        return;
      }
      if (target === 'SELECTOR') {
        loadRequestRef.current += 1;
        const base = buildDefaultProfileForFirm('primary');
        setActiveFirmId(null);
        setSavedBills([]);
        setReceipts([]);
        setBusinessCards([]);
        setReceiptDraft(createDefaultReceiptDraft(base, [], 'primary'));
        setCardDraft(createDefaultBusinessCardDraft(base, 'primary'));
        setCustomers([]);
        setPresets([]);
        setSignature(null);
        setIsDirty(false);
        setIsReceiptDirty(false);
        setIsCardDirty(false);
        setWhatsAppBanner(null);
        setHistoryReceiptAction(null);
        setHistoryExportBill(null);
        setHistoryShareBill(null);
        setPendingDuplicateConfirm(null);
        return;
      }
      void loadFirmWorkspace(target);
    },
    [activeFirmId, isDirty, isReceiptDirty, isCardDirty, loadFirmWorkspace]
  );

  const confirmPendingFirmSwitch = () => {
    const target = pendingSwitchFirmId;
    setPendingSwitchFirmId(null);
    if (!target) return;
    if (target === 'SELECTOR') {
      loadRequestRef.current += 1;
      const base = buildDefaultProfileForFirm('primary');
      setActiveFirmId(null);
      setSavedBills([]);
      setReceipts([]);
      setBusinessCards([]);
      setReceiptDraft(createDefaultReceiptDraft(base, [], 'primary'));
      setCardDraft(createDefaultBusinessCardDraft(base, 'primary'));
      setCustomers([]);
      setPresets([]);
      setSignature(null);
      setIsDirty(false);
      setIsReceiptDirty(false);
      setIsCardDirty(false);
      setWhatsAppBanner(null);
      setHistoryReceiptAction(null);
      setHistoryExportBill(null);
      setHistoryShareBill(null);
      setPendingDuplicateConfirm(null);
      return;
    }
    void loadFirmWorkspace(target);
  };

  // Strict Google Auth & Email Allowlist Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!nextUser) {
        loadRequestRef.current += 1;
        const base = buildDefaultProfileForFirm('primary');
        setUser(null);
        setActiveFirmId(null);
        setSavedBills([]);
        setReceipts([]);
        setBusinessCards([]);
        setReceiptDraft(createDefaultReceiptDraft(base, [], 'primary'));
        setCardDraft(createDefaultBusinessCardDraft(base, 'primary'));
        setCustomers([]);
        setPresets([]);
        setSignature(null);
        setWhatsAppBanner(null);
        setHistoryReceiptAction(null);
        setHistoryExportBill(null);
        setHistoryShareBill(null);
        setPendingDuplicateConfirm(null);
        setIsDirty(false);
        setIsReceiptDirty(false);
        setIsCardDirty(false);
        setAuthReady(true);
        return;
      }

      // Immediately reject and sign out any account outside the 4-account allowlist
      if (!nextUser.emailVerified || !isAuthorizedEmail(nextUser.email)) {
        loadRequestRef.current += 1;
        const attempted = nextUser.email || null;
        const base = buildDefaultProfileForFirm('primary');
        setDeniedEmail(attempted);
        setUser(null);
        setActiveFirmId(null);
        setAuthReady(true);
        setSavedBills([]);
        setReceipts([]);
        setBusinessCards([]);
        setReceiptDraft(createDefaultReceiptDraft(base, [], 'primary'));
        setCardDraft(createDefaultBusinessCardDraft(base, 'primary'));
        setCustomers([]);
        setPresets([]);
        setProfile(base);
        setSignature(null);
        setWhatsAppBanner(null);
        setHistoryReceiptAction(null);
        setHistoryExportBill(null);
        setHistoryShareBill(null);
        setPendingDuplicateConfirm(null);
        setIsDirty(false);
        setIsReceiptDirty(false);
        setIsCardDirty(false);
        try {
          await signOut(auth);
        } catch {
          // Ignore sign-out error
        }
        return;
      }

      setDeniedEmail(null);
      setAuthError(null);
      setUser(nextUser);
      setAuthReady(true);
      // Do NOT auto-enter a firm — user chooses from FirmSelectorScreen first
    });
    return unsub;
  }, []);

  // Responsive fit-to-pane scale for A4 preview
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el || !user || !activeFirmId) return;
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
  }, [activeTab, mobilePane, user, activeFirmId]);

  const existingBillNumbers = useMemo(
    () => savedBills.map((b) => b.billNumber),
    [savedBills]
  );
  const nextBillNumberPreview = useMemo(
    () => getNextBillNumberForFy(existingBillNumbers, undefined, activeFirm.billPrefix),
    [existingBillNumbers, activeFirm.billPrefix]
  );
  const effectiveZoom = manualZoom ?? fitZoom;
  const totals = useMemo(() => computeBillTotals(draft), [draft]);
  const pageCount = useMemo(() => {
    const hasExtraSummary = draft.discountEnabled || draft.gstEnabled;
    const extraSummaryLines =
      (hasExtraSummary ? 1 : 0) +
      (draft.discountEnabled && totals.discountAmount > 0 ? 1 : 0) +
      (draft.gstEnabled ? (draft.gstMode === 'CGST_SGST' ? 2 : 1) : 0) +
      (hasExtraSummary && totals.roundOff !== 0 ? 1 : 0);
    return paginateBillItems(draft.items, hasExtraSummary, {
      showHsn: draft.showHsn,
      notes: draft.notes,
      termsCount: profile.terms.length,
      hasAmountInWords: draft.showWords && totals.grandTotal > 0,
      amountWordsLen: totals.amountInWords.length,
      customerNameLen:
        (draft.customerName || '').length + (draft.customerGstin ? draft.customerGstin.length + 12 : 0),
      extraSummaryLines,
    }).length;
  }, [draft, totals, profile.terms.length]);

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
        await exportPagesToPdf(nodes, historyExportBill.billNumber || `${activeFirm.billPrefix}-Bill`);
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
  }, [historyExportBill, activeFirm.billPrefix, showToast]);

  // Offscreen PDF export / Print for Saved Receipts History rows
  useEffect(() => {
    if (!historyReceiptAction) return;
    let cancelled = false;
    const run = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (cancelled) return;
      const node = historyReceiptPageRef.current;
      if (!node) return;
      const { receipt, mode, layout } = historyReceiptAction;
      const baseName = `${receipt.receiptNumber || `${activeFirm.billPrefix}R-Receipt`}${
        layout === 'three-up' ? '-3up' : ''
      }`;
      try {
        if (mode === 'pdf') {
          await exportPagesToPdf([node], baseName);
          showToast(`Downloaded ${baseName}.pdf`);
        } else if (mode === 'whatsapp') {
          if (shareReceiptViaWhatsAppRef.current) {
            await shareReceiptViaWhatsAppRef.current(receipt, node);
          }
        } else {
          const printMode = await printPagesReliably([node], baseName);
          if (printMode === 'blocked') {
            showToast('Print dialog was blocked by browser — tap PDF to download and print.', 'info');
          }
        }
      } catch (err) {
        console.error(err);
        showToast(
          mode === 'pdf'
            ? 'Could not generate receipt PDF.'
            : mode === 'whatsapp'
              ? 'Could not prepare receipt for WhatsApp.'
              : 'Could not prepare receipt for print.',
          'error'
        );
      } finally {
        if (!cancelled) {
          setHistoryReceiptAction(null);
        }
      }
    };
    const timer = window.setTimeout(run, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [historyReceiptAction, activeFirm.billPrefix, showToast]);

  const shareBillNodesViaWhatsApp = useCallback(
    async (
      nodes: HTMLElement[],
      billLike: Pick<
        BillDraft,
        'billNumber' | 'billDate' | 'customerName' | 'customerPhone' | 'currencySymbol' | 'paymentStatus'
      >,
      grandTotal: number
    ) => {
      const filenameBase = billLike.billNumber.trim() || `${activeFirm.billPrefix}-Bill`;
      const { blob, file, filename } = await exportPagesToPdfBlob(nodes, filenameBase);
      const amountLabel = formatCurrency(grandTotal, billLike.currencySymbol || '₹');
      const businessLabel = profile.businessName || activeFirm.name;
      const waUrl = buildWhatsAppShareUrl({
        phone: billLike.customerPhone,
        businessName: businessLabel,
        billNumber: billLike.billNumber || activeFirm.billPrefix,
        billDate: formatDisplayDate(billLike.billDate),
        customerName: billLike.customerName,
        amountLabel,
        paymentStatus: billLike.paymentStatus,
        upiId: profile.upiId,
      });

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      const shareText = `Bill ${billLike.billNumber} from ${businessLabel} (${amountLabel})`;

      if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({
            files: [file],
            title: `${billLike.billNumber} - ${businessLabel}`,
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
    [profile.businessName, profile.upiId, activeFirm.name, activeFirm.billPrefix, showToast]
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
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await ensureAuthPersistence();
      const cred = await signInWithPopup(auth, googleProvider);
      const signedEmail = cred.user.email?.toLowerCase();
      if (!cred.user.emailVerified || !isAuthorizedEmail(signedEmail)) {
        setDeniedEmail(cred.user.email || null);
        await signOut(auth);
        return;
      }
      setDeniedEmail(null);
      setAuthError(null);
      showToast(`Signed in as ${signedEmail}`);
    } catch (err) {
      console.error('Google Sign-In error:', err);
      setAuthError(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      loadRequestRef.current += 1;
      setDeniedEmail(null);
      setActiveFirmId(null);
      setFirmMenuOpen(false);
      setPendingSwitchFirmId(null);
      const base = buildDefaultProfileForFirm('primary');
      setProfile(base);
      setSignature(null);
      setSavedBills([]);
      setReceipts([]);
      setBusinessCards([]);
      setCustomers([]);
      setPresets([]);
      setDraft(createDefaultBillDraft(base, [], 'primary'));
      setReceiptDraft(createDefaultReceiptDraft(base, [], 'primary'));
      setCardDraft(createDefaultBusinessCardDraft(base, 'primary'));
      setWhatsAppBanner(null);
      setHistoryReceiptAction(null);
      setHistoryExportBill(null);
      setHistoryShareBill(null);
      setPendingDuplicateConfirm(null);
      setIsDirty(false);
      setIsReceiptDirty(false);
      setIsCardDirty(false);
      showToast('Signed out', 'info');
    } catch {
      showToast('Could not sign out.', 'error');
    }
  };

  const handleDraftChange = (next: BillDraft) => {
    setDraft(next);
    setIsDirty(true);
  };

  const handleReceiptDraftChange = (next: ReceiptDraft) => {
    setReceiptDraft(next);
    setIsReceiptDirty(true);
  };

  const handleCardDraftChange = (next: BusinessCardDraft) => {
    setCardDraft(next);
    setIsCardDirty(true);
  };

  const handleNewBill = () => {
    if (!activeFirmId) return;
    setDraft(createDefaultBillDraft(profile, existingBillNumbers, activeFirmId));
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

  const performSaveBill = async () => {
    if (!user || !user.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    setIsSavingBill(true);
    try {
      const wasNew = !draft.id;
      const result = await saveSharedBill(
        user.uid,
        user.email.toLowerCase(),
        draft,
        profile,
        activeFirmId
      );
      setDraft({
        ...draft,
        id: result.billId,
        billNumber: result.savedBill.billNumber,
        docType: result.savedBill.docType,
        validUntil: result.savedBill.validUntil,
        quoteStatus: result.savedBill.quoteStatus,
        showHsn: result.savedBill.showHsn,
        templateId: result.savedBill.templateId,
        paymentStatus: result.savedBill.paymentStatus,
        paidAmount: result.savedBill.paidAmount,
        createdAtMs: result.savedBill.createdAtMs,
        updatedAtMs: result.savedBill.updatedAtMs,
        items: result.savedBill.items,
      });
      setIsDirty(false);

      if (wasNew && result.savedBill.docType !== 'quote') {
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
          ? `Saved ${result.savedBill.billNumber} to ${activeFirm.name}`
          : `Updated ${result.savedBill.billNumber}`
      );
    } catch (err) {
      console.error(err);
      showToast(
        extractFriendlyError(err, draft.docType === 'quote' ? 'Failed to save quote' : 'Failed to save bill'),
        'error'
      );
    } finally {
      setIsSavingBill(false);
    }
  };

  const handleSaveBill = async () => {
    if (!user || !user.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    const isQuote = draft.docType === 'quote';
    const trimmedNo = draft.billNumber.trim();
    if (!trimmedNo) {
      showToast(`Please enter a ${isQuote ? 'Quote' : 'Bill'} No. before saving.`, 'error');
      return;
    }
    if (!draft.id) {
      const lower = trimmedNo.toLowerCase();
      const dup = savedBills.some((b) => String(b.billNumber || '').trim().toLowerCase() === lower);
      if (dup) {
        setPendingDuplicateConfirm({
          kind: isQuote ? 'quote' : 'bill',
          number: trimmedNo,
        });
        return;
      }
    }
    await performSaveBill();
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
      const filename = draft.billNumber.trim() || `${activeFirm.billPrefix}-Bill`;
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
      const title = draft.billNumber.trim() || `${activeFirm.billPrefix}-Bill`;
      const mode = await printPagesReliably(nodes, title);
      if (mode === 'blocked') {
        showToast('Print dialog was blocked by browser — tap Download PDF to print.', 'info');
      } else if (mode === 'native') {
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
      docType: bill.docType || 'bill',
      validUntil: bill.validUntil || '',
      quoteStatus: bill.quoteStatus || 'draft',
      showHsn: Boolean(bill.showHsn),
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
    const today = getTodayIso();
    const isQuote = bill.docType === 'quote';
    setDraft({
      templateId: bill.templateId,
      billNumber: isQuote
        ? getNextQuoteNumberForFy(existingBillNumbers, today, activeFirm.billPrefix)
        : getNextBillNumberForFy(existingBillNumbers, today, activeFirm.billPrefix),
      billDate: today,
      docTitle: bill.docTitle,
      docType: isQuote ? 'quote' : 'bill',
      validUntil: isQuote ? bill.validUntil || '' : '',
      quoteStatus: 'draft',
      showHsn: Boolean(bill.showHsn),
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
      showUpiQr: Boolean(!isQuote && bill.showUpiQr && profile.upiId),
      paymentStatus: 'unpaid',
      paidAmount: 0,
      notes: bill.notes,
    });
    setIsDirty(true);
    setActiveTab('editor');
    showToast(isQuote ? 'Duplicated into a new quote draft' : 'Duplicated into a new bill draft', 'info');
  };

  const handleConvertQuoteToBill = (quote: SavedBill) => {
    const today = getTodayIso();
    setDraft({
      templateId: quote.templateId,
      billNumber: getNextBillNumberForFy(existingBillNumbers, today, activeFirm.billPrefix),
      billDate: today,
      docTitle: quote.gstEnabled ? 'TAX INVOICE' : 'INVOICE',
      docType: 'bill',
      validUntil: '',
      quoteStatus: 'draft',
      showHsn: Boolean(quote.showHsn),
      customerName: quote.customerName,
      customerPhone: quote.customerPhone || '',
      customerGstin: quote.customerGstin,
      currencySymbol: quote.currencySymbol || profile.currencySymbol,
      items: quote.items.map((it, idx) => ({
        ...it,
        id: createBlankItem(idx).id,
      })),
      discountEnabled: quote.discountEnabled,
      discountType: quote.discountType,
      discountValue: quote.discountValue,
      gstEnabled: quote.gstEnabled,
      gstMode: quote.gstMode,
      gstRate: quote.gstRate,
      showWords: quote.showWords,
      showSignature: quote.showSignature,
      showUpiQr: Boolean(profile.defaultShowUpiQr && profile.upiId?.trim()),
      paymentStatus: 'unpaid',
      paidAmount: 0,
      notes: quote.notes,
    });
    setIsDirty(true);
    setActiveTab('editor');
    showToast(`Converted ${quote.billNumber} into a new bill draft`, 'info');
  };

  const handleUpdateQuoteStatus = async (billId: string, status: QuoteStatus) => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    const prevBills = savedBills;
    setSavedBills((prev) =>
      prev.map((b) =>
        b.id === billId ? { ...b, quoteStatus: status, updatedByEmail: user.email!.toLowerCase() } : b
      )
    );
    if (draft.id === billId) {
      setDraft((d) => ({ ...d, quoteStatus: status }));
    }
    try {
      await updateQuoteStatus(billId, user.email.toLowerCase(), status, activeFirmId);
      showToast(`Quote marked ${status.charAt(0).toUpperCase() + status.slice(1)}`);
    } catch (err) {
      setSavedBills(prevBills);
      showToast(extractFriendlyError(err, 'Could not update quote status'), 'error');
    }
  };

  const handleUpdatePaymentStatus = async (
    billId: string,
    status: PaymentStatus,
    paidAmount: number
  ) => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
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
      await updateBillPaymentStatus(
        billId,
        user.email.toLowerCase(),
        status,
        paidAmount,
        activeFirmId
      );
      showToast(`Marked as ${status === 'paid' ? 'Paid' : status === 'partial' ? 'Partial' : 'Unpaid'}`);
    } catch (err) {
      setSavedBills(prevBills);
      showToast(extractFriendlyError(err, 'Could not update status'), 'error');
    }
  };

  const existingReceiptNumbers = useMemo(
    () => receipts.map((r) => r.receiptNumber),
    [receipts]
  );

  const handleNewReceipt = useCallback(() => {
    if (!activeFirmId) return;
    setReceiptDraft(createDefaultReceiptDraft(profile, existingReceiptNumbers, activeFirmId));
    setSyncLinkedBill(true);
    setIsReceiptDirty(false);
  }, [profile, existingReceiptNumbers, activeFirmId]);

  const handleMakeReceiptFromBill = useCallback(
    (bill: SavedBill) => {
      if (!activeFirmId) return;
      setReceiptDraft(createDefaultReceiptDraft(profile, existingReceiptNumbers, activeFirmId, bill));
      setSyncLinkedBill(true);
      setIsReceiptDirty(true);
      setActiveTab('receipts');
      showToast(`Receipt ready for ${bill.billNumber}`, 'info');
    },
    [profile, existingReceiptNumbers, activeFirmId, showToast]
  );

  const handleMakeReceiptFromActiveBill = useCallback(() => {
    if (!activeFirmId) return;
    const matchedSaved = draft.id ? savedBills.find((b) => b.id === draft.id) : null;
    if (matchedSaved) {
      handleMakeReceiptFromBill(matchedSaved);
      return;
    }
    const activeTotals = computeBillTotals(draft);
    const total = round2(Math.max(0, activeTotals.grandTotal || 0));
    const alreadyPaid =
      draft.paymentStatus === 'paid'
        ? total
        : draft.paymentStatus === 'partial'
        ? round2(Math.max(0, draft.paidAmount || 0))
        : 0;
    const suggested = round2(Math.max(0, total - alreadyPaid)) || total;
    const nextDraft = createDefaultReceiptDraft(profile, existingReceiptNumbers, activeFirmId);
    setReceiptDraft({
      ...nextDraft,
      templateId: draft.templateId || profile.templateId,
      currencySymbol: draft.currencySymbol || profile.currencySymbol || '₹',
      receivedFrom: draft.customerName || '',
      customerPhone: draft.customerPhone || '',
      customerGstin: draft.customerGstin || '',
      amountReceived: suggested,
      amountInWords: amountToIndianWords(suggested),
      paymentFor: draft.billNumber ? `Payment against Bill No. ${draft.billNumber}` : '',
      linkedBillId: draft.id || '',
      linkedBillNumber: draft.billNumber || '',
      linkedBillTotal: total,
      balanceAfterPayment: round2(Math.max(0, total - alreadyPaid - suggested)),
    });
    setSyncLinkedBill(Boolean(draft.id));
    setIsReceiptDirty(true);
    setActiveTab('receipts');
    showToast('Pre-filled receipt from current bill', 'info');
  }, [activeFirmId, draft, savedBills, profile, existingReceiptNumbers, handleMakeReceiptFromBill, showToast]);

  const handleLinkBillToReceipt = useCallback(
    (bill: SavedBill) => {
      if (!activeFirmId) return;
      const billTotal = round2(Math.max(0, bill.grandTotal || 0));
      const alreadyPaid =
        bill.paymentStatus === 'paid'
          ? billTotal
          : bill.paymentStatus === 'partial'
          ? round2(Math.max(0, bill.paidAmount || 0))
          : 0;
      const due = round2(Math.max(0, billTotal - alreadyPaid));
      const suggested = due > 0 ? due : billTotal;
      setReceiptDraft((prev) => ({
        ...prev,
        templateId: bill.templateId || prev.templateId,
        currencySymbol: bill.currencySymbol || prev.currencySymbol,
        receivedFrom: bill.customerName || prev.receivedFrom,
        customerPhone: bill.customerPhone || prev.customerPhone,
        customerGstin: bill.customerGstin || prev.customerGstin,
        amountReceived: suggested,
        amountInWords: amountToIndianWords(suggested),
        paymentFor: `Payment against Bill No. ${bill.billNumber}`,
        linkedBillId: bill.id,
        linkedBillNumber: bill.billNumber,
        linkedBillTotal: billTotal,
        balanceAfterPayment: round2(Math.max(0, billTotal - alreadyPaid - suggested)),
      }));
      setSyncLinkedBill(true);
      setIsReceiptDirty(true);
    },
    [activeFirmId]
  );

  const handleUnlinkBillFromReceipt = useCallback(() => {
    setReceiptDraft((prev) => ({
      ...prev,
      linkedBillId: '',
      linkedBillNumber: '',
      linkedBillTotal: 0,
      balanceAfterPayment: 0,
    }));
    setIsReceiptDirty(true);
  }, []);

  const performSaveReceipt = async () => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    setIsSavingReceipt(true);
    try {
      const result = await saveWorkspaceReceipt(
        user.uid,
        user.email.toLowerCase(),
        receiptDraft,
        profile,
        activeFirmId,
        Boolean(syncLinkedBill && receiptDraft.linkedBillId)
      );
      setReceipts((prev) => {
        const exists = prev.some((r) => r.id === result.savedReceipt.id);
        const next = exists
          ? prev.map((r) => (r.id === result.savedReceipt.id ? result.savedReceipt : r))
          : [result.savedReceipt, ...prev];
        return next.sort((a, b) => b.createdAtMs - a.createdAtMs);
      });
      setReceiptDraft(result.savedReceipt);
      setIsReceiptDirty(false);
      const allUpdates = result.updatedBillPayments;
      if (allUpdates.length > 0) {
        const updateMap = new Map(allUpdates.map((u) => [u.billId, u]));
        const actorEmail = user.email!.toLowerCase();
        setSavedBills((prev) =>
          prev.map((b) => {
            const match = updateMap.get(b.id);
            return match
              ? {
                  ...b,
                  paymentStatus: match.paymentStatus,
                  paidAmount: match.paidAmount,
                  updatedByEmail: actorEmail,
                }
              : b;
          })
        );
        const draftMatch = draft.id ? updateMap.get(draft.id) : undefined;
        if (draftMatch) {
          setDraft((d) => ({
            ...d,
            paymentStatus: draftMatch.paymentStatus,
            paidAmount: draftMatch.paidAmount,
          }));
        }
      }
      if (result.updatedBillPayment) {
        const { paymentStatus } = result.updatedBillPayment;
        showToast(
          `Saved ${result.savedReceipt.receiptNumber} · Bill marked ${
            paymentStatus === 'paid' ? 'Paid' : paymentStatus === 'partial' ? 'Partial' : 'Unpaid'
          }`
        );
      } else {
        showToast(`Saved receipt ${result.savedReceipt.receiptNumber}`);
      }
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Could not save receipt'), 'error');
    } finally {
      setIsSavingReceipt(false);
    }
  };

  const handleSaveReceipt = async () => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    if (!receiptDraft.receivedFrom.trim()) {
      showToast('Enter the customer / payer name before saving.', 'error');
      return;
    }
    const trimmedNo = receiptDraft.receiptNumber.trim();
    if (!trimmedNo) {
      showToast('Receipt number is required.', 'error');
      return;
    }
    if ((receiptDraft.amountReceived || 0) <= 0) {
      showToast('Enter a receipt amount greater than 0 before saving.', 'error');
      return;
    }
    if (!receiptDraft.id) {
      const lower = trimmedNo.toLowerCase();
      const dup = receipts.some((r) => String(r.receiptNumber || '').trim().toLowerCase() === lower);
      if (dup) {
        setPendingDuplicateConfirm({
          kind: 'receipt',
          number: trimmedNo,
        });
        return;
      }
    }
    await performSaveReceipt();
  };

  const handleOpenSavedReceipt = (receipt: SavedReceipt) => {
    setReceiptDraft(receipt);
    setSyncLinkedBill(Boolean(receipt.linkedBillId));
    setIsReceiptDirty(false);
    setActiveTab('receipts');
  };

  const handleDeleteReceipt = async (receiptId: string) => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    try {
      const result = await deleteWorkspaceReceipt(
        receiptId,
        user.email.toLowerCase(),
        activeFirmId
      );
      setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
      if (receiptDraft.id === receiptId) {
        setReceiptDraft((prev) => ({ ...prev, id: undefined }));
        setIsReceiptDirty(true);
      }
      if (result.updatedBillPayment) {
        const { billId, paymentStatus, paidAmount } = result.updatedBillPayment;
        setSavedBills((prev) =>
          prev.map((b) =>
            b.id === billId
              ? { ...b, paymentStatus, paidAmount, updatedByEmail: user.email!.toLowerCase() }
              : b
          )
        );
        if (draft.id === billId) {
          setDraft((d) => ({ ...d, paymentStatus, paidAmount }));
        }
        showToast(
          `Receipt deleted · Linked bill marked ${
            paymentStatus === 'paid' ? 'Paid' : paymentStatus === 'partial' ? 'Partial' : 'Unpaid'
          }`,
          'info'
        );
      } else {
        showToast('Receipt deleted', 'info');
      }
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Could not delete receipt'), 'error');
    }
  };

  const handleExportReceiptPdf = async () => {
    const node = receiptPageRef.current;
    if (!node) return;
    setIsExportingReceiptPdf(true);
    const filename = `${receiptDraft.receiptNumber || `${activeFirm.billPrefix}R-Receipt`}${
      receiptPrintLayout === 'three-up' ? '-3up' : ''
    }`;
    try {
      await exportPagesToPdf([node], filename);
      showToast(`Downloaded ${filename}.pdf`);
    } catch (err) {
      console.error(err);
      showToast('Could not generate receipt PDF. Please try again.', 'error');
    } finally {
      setIsExportingReceiptPdf(false);
    }
  };

  const handlePrintReceipt = async () => {
    const node = receiptPageRef.current;
    if (!node) return;
    setIsPrintingReceipt(true);
    const title = `${receiptDraft.receiptNumber || `${activeFirm.billPrefix}R-Receipt`}${
      receiptPrintLayout === 'three-up' ? '-3up' : ''
    }`;
    try {
      const mode = await printPagesReliably([node], title);
      if (mode === 'blocked') {
        showToast('Print dialog was blocked by browser — tap Download PDF to print.', 'info');
      }
    } catch (err) {
      console.error(err);
      showToast('Could not prepare receipt for print.', 'error');
    } finally {
      setIsPrintingReceipt(false);
    }
  };

  const shareReceiptViaWhatsApp = useCallback(
    async (receiptLike: ReceiptDraft, node: HTMLDivElement | null) => {
      const filenameBase = `${receiptLike.receiptNumber || `${activeFirm.billPrefix}R-Receipt`}`;
      const amountLabel = formatCurrency(
        receiptLike.amountReceived || 0,
        receiptLike.currencySymbol || profile.currencySymbol || '₹'
      );
      const waUrl = buildWhatsAppReceiptShareUrl({
        phone: receiptLike.customerPhone,
        businessName: profile.businessName || activeFirm.name,
        receiptNumber: receiptLike.receiptNumber || `${activeFirm.billPrefix}R`,
        receiptDate: formatDisplayDate(receiptLike.receiptDate),
        receivedFrom: receiptLike.receivedFrom,
        amountLabel,
        paymentModeLabel: PAYMENT_MODE_LABELS[receiptLike.paymentMode] || 'Cash',
        referenceNo: receiptLike.referenceNo,
        linkedBillNumber: receiptLike.linkedBillNumber,
      });

      if (node) {
        try {
          const { file, filename } = await exportPagesToPdfBlob([node], filenameBase);
          const nav = navigator as Navigator & {
            canShare?: (data: ShareData) => boolean;
          };
          if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
            try {
              await nav.share({
                files: [file],
                title: `Receipt ${receiptLike.receiptNumber}`,
                text: `Payment Receipt ${receiptLike.receiptNumber} (${amountLabel})`,
              });
              showToast('Receipt shared');
              return;
            } catch (shareErr) {
              if (shareErr instanceof Error && shareErr.name === 'AbortError') return;
            }
          }
          const url = URL.createObjectURL(file);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          setWhatsAppBanner({
            billNumber: receiptLike.receiptNumber,
            url: waUrl,
            filename,
          });
          showToast('Receipt PDF downloaded · Open WhatsApp to send');
          return;
        } catch (err) {
          console.error(err);
        }
      }

      showToast('Could not generate receipt PDF. Please try again.', 'error');
    },
    [activeFirm.billPrefix, activeFirm.name, profile.businessName, profile.currencySymbol, showToast]
  );

  useEffect(() => {
    shareReceiptViaWhatsAppRef.current = shareReceiptViaWhatsApp;
  }, [shareReceiptViaWhatsApp]);

  const handleNewBusinessCard = () => {
    if (!activeFirmId) return;
    setCardDraft(createDefaultBusinessCardDraft(profile, activeFirmId));
    setIsCardDirty(false);
    showToast('Ready for a new business card', 'info');
  };

  const handleResetCardServices = () => {
    setCardDraft((prev) => ({
      ...prev,
      services: activeFirm.services.map((s) => s.label).slice(0, 6),
    }));
    setIsCardDirty(true);
    showToast('Services reset to firm defaults', 'info');
  };

  const handleSaveBusinessCard = async () => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    if (!cardDraft.businessName.trim()) {
      showToast('Business name is required to save the card.', 'error');
      return;
    }
    setIsSavingCard(true);
    try {
      const saved = await saveWorkspaceBusinessCard(
        user.uid,
        user.email.toLowerCase(),
        cardDraft,
        activeFirmId
      );
      setBusinessCards((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        const next = exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
        return next.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      });
      setCardDraft(saved);
      setIsCardDirty(false);
      showToast(`Saved card "${saved.label}"`);
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Could not save business card'), 'error');
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleOpenSavedBusinessCard = (card: SavedBusinessCard) => {
    setCardDraft({ ...card });
    setIsCardDirty(false);
    showToast(`Opened "${card.label}"`, 'info');
  };

  const handleDuplicateSavedBusinessCard = (card: SavedBusinessCard) => {
    setCardDraft({
      ...card,
      id: undefined,
      label: `${card.label} (Copy)`.slice(0, 80),
      createdAtMs: undefined,
      updatedAtMs: undefined,
    });
    setIsCardDirty(true);
    showToast('Duplicated card draft — click Save Card to keep it', 'info');
  };

  const handleDeleteSavedBusinessCard = async (card: SavedBusinessCard) => {
    if (!activeFirmId) return;
    try {
      await deleteWorkspaceBusinessCard(card.id, activeFirmId);
      setBusinessCards((prev) => prev.filter((c) => c.id !== card.id));
      if (cardDraft.id === card.id) {
        setCardDraft(createDefaultBusinessCardDraft(profile, activeFirmId));
        setIsCardDirty(false);
      }
      showToast(`Deleted "${card.label}"`, 'info');
    } catch (err) {
      console.error(err);
      showToast(extractFriendlyError(err, 'Could not delete business card'), 'error');
    }
  };

  const handleDownloadCardPng = async (side: 'front' | 'back') => {
    const node = side === 'back' ? cardBackExportRef.current : cardFrontExportRef.current;
    if (!node) {
      showToast('Card preview is not ready yet.', 'error');
      return;
    }
    setIsExportingCard(true);
    try {
      const base = `${cardDraft.businessName || activeFirm.shortName}-Card-${side}`;
      const filename = await downloadCardPng(node, base);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      showToast('Could not export card PNG.', 'error');
    } finally {
      setIsExportingCard(false);
    }
  };

  const handleDownloadSingleCardPdf = async (sideMode: CardSheetSideMode) => {
    setIsExportingCard(true);
    try {
      const base = `${cardDraft.businessName || activeFirm.shortName}-Card`;
      const { blob, filename } = await exportSingleCardPdf(
        { front: cardFrontExportRef.current, back: cardBackExportRef.current },
        sideMode,
        base
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      showToast('Could not export card PDF.', 'error');
    } finally {
      setIsExportingCard(false);
    }
  };

  const handleShareCardWhatsApp = async (side: 'front' | 'back') => {
    const node = side === 'back' ? cardBackExportRef.current : cardFrontExportRef.current;
    const waUrl = buildWhatsAppCardShareUrl(cardDraft);
    const baseName = `${cardDraft.businessName || activeFirm.shortName}-Card-${side}`;
    setIsExportingCard(true);
    try {
      if (node) {
        const pngDataUrl = await captureCardFacePng(node);
        const file = await dataUrlToPngFile(pngDataUrl, `${baseName}.png`);
        const nav = navigator as Navigator & {
          canShare?: (data: ShareData) => boolean;
        };
        if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
          try {
            await nav.share({
              files: [file],
              title: `${cardDraft.businessName} — Business Card`,
              text: `${cardDraft.businessName}${cardDraft.phone ? ` · ${cardDraft.phone}` : ''}`,
            });
            showToast('Business card shared');
            return;
          } catch (shareErr) {
            if (shareErr instanceof Error && shareErr.name === 'AbortError') return;
          }
        }
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setWhatsAppBanner({
          billNumber: `${cardDraft.businessName} Card`,
          url: waUrl,
          filename: file.name,
        });
        showToast('Card image downloaded · Open WhatsApp to send');
        return;
      }
      showToast('Could not prepare card image.', 'error');
    } catch (err) {
      console.error(err);
      showToast('Could not prepare card for WhatsApp.', 'error');
    } finally {
      setIsExportingCard(false);
    }
  };

  const handleExportCardSheet25Pdf = async (
    orientation: CardPrintOrientation,
    cutGuide: CardCutGuideMode,
    sideMode: CardSheetSideMode
  ) => {
    setIsExportingCard(true);
    try {
      const base = `${cardDraft.businessName || activeFirm.shortName}-18x12`;
      const filename = await exportSheet25Pdf({
        frontNode: cardSheetFrontExportRef.current || cardFrontExportRef.current,
        backNode: cardSheetBackExportRef.current || cardBackExportRef.current,
        orientation,
        cutGuide,
        sideMode,
        filenameBase: base,
      });
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      showToast('Could not generate 18×12" print sheet PDF.', 'error');
    } finally {
      setIsExportingCard(false);
    }
  };

  const handlePrintCardSheet25 = async (
    orientation: CardPrintOrientation,
    cutGuide: CardCutGuideMode,
    sideMode: CardSheetSideMode
  ) => {
    setIsExportingCard(true);
    try {
      const mode = await printSheet25Pdf({
        frontNode: cardSheetFrontExportRef.current || cardFrontExportRef.current,
        backNode: cardSheetBackExportRef.current || cardBackExportRef.current,
        orientation,
        cutGuide,
        sideMode,
        title: `${cardDraft.businessName || activeFirm.name} - 18x12 25-Up Cards`,
      });
      if (mode === 'blocked') {
        showToast('Print dialog was blocked by browser — tap Download 18×12" PDF to print.', 'info');
      }
    } catch (err) {
      console.error(err);
      showToast('Could not open 18×12" print preview.', 'error');
    } finally {
      setIsExportingCard(false);
    }
  };

  const handleSaveCustomer = async (customer: {
    id?: string;
    name: string;
    phone: string;
    gstin: string;
  }) => {
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    try {
      const saved = await saveWorkspaceCustomer(
        user.uid,
        user.email.toLowerCase(),
        customer,
        activeFirmId
      );
      setCustomers((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        const next = exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
        return next.sort((a, b) => a.name.localeCompare(b.name));
      });
      showToast(`Saved customer "${saved.name}"`);
    } catch (err) {
      const message = extractFriendlyError(err, 'Could not save customer');
      showToast(message, 'error');
      throw new Error(message);
    }
  };

  const handleDeleteCustomer = async (customerId: string) => {
    if (!activeFirmId) return;
    try {
      await deleteWorkspaceCustomer(customerId, activeFirmId);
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
    if (!user?.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    try {
      const saved = await saveWorkspacePreset(
        user.uid,
        user.email.toLowerCase(),
        preset,
        activeFirmId
      );
      setPresets((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        const next = exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
        return next.sort((a, b) => a.description.localeCompare(b.description));
      });
      showToast(
        preset.id
          ? `Updated saved product "${saved.description}"`
          : `Saved product "${saved.description}"`
      );
    } catch (err) {
      const message = extractFriendlyError(err, 'Could not save preset');
      showToast(message, 'error');
      throw new Error(message);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    if (!activeFirmId) return;
    try {
      await deleteWorkspacePreset(presetId, activeFirmId);
      setPresets((prev) => prev.filter((p) => p.id !== presetId));
      showToast('Preset removed', 'info');
    } catch (err) {
      showToast(extractFriendlyError(err, 'Could not remove preset'), 'error');
    }
  };

  const handleDeleteBill = async (billId: string) => {
    if (!user || !activeFirmId) return;
    try {
      await deleteSharedBill(billId, activeFirmId);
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
    if (!user || !user.email || !isAuthorizedEmail(user.email) || !activeFirmId) return;
    setIsSavingSettings(true);
    try {
      await saveBusinessProfile(user.uid, user.email.toLowerCase(), nextProfile, activeFirmId);
      const prevTemplate = profile.templateId;
      const prevTagline = (profile.tagline || '').trim();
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
        }));
      }

      // Sync unsaved business card draft tagline if it was following the previous profile tagline
      if (!cardDraft.id) {
        const nextTagline = (nextProfile.tagline || activeFirm.tagline).trim();
        setCardDraft((prev) => {
          const curTagline = (prev.tagline || '').trim();
          if (!curTagline || curTagline === prevTagline) {
            return { ...prev, tagline: nextTagline };
          }
          return prev;
        });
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
    if (!user || !user.email || !isAuthorizedEmail(user.email) || !activeFirmId) {
      const message = 'Please sign in with an authorized account to upload a signature.';
      showToast(message, 'error');
      throw new Error(message);
    }
    try {
      await saveSignatureAsset(
        user.uid,
        user.email.toLowerCase(),
        dataUrl,
        fileName,
        activeFirmId
      );
      setSignature({ ownerId: user.uid, dataUrl, fileName });
      showToast('Signature saved to firm workspace');
    } catch (err) {
      console.error(err);
      const message = extractFriendlyError(err, 'Could not save signature');
      showToast(message, 'error');
      throw new Error(message);
    }
  };

  const handleDeleteSignature = async () => {
    if (!user || !activeFirmId) return;
    try {
      await deleteSignatureAsset(activeFirmId);
      setSignature(null);
      showToast(
        activeFirm.hasDefaultStamp ? 'Restored default official stamp' : 'Removed custom signature',
        'info'
      );
    } catch (err) {
      console.error(err);
      const message = extractFriendlyError(err, 'Could not update signature');
      showToast(message, 'error');
      throw new Error(message);
    }
  };

  // STRICT AUTH GATE: Nobody outside the 4 allowlisted verified Google accounts enters the app!
  if (!authReady) {
    return <AuthGate mode="loading" authBusy={false} onSignIn={handleSignIn} />;
  }

  if (!user || !isAuthorizedEmail(user.email)) {
    return (
      <AuthGate
        mode={deniedEmail ? 'denied' : 'signin'}
        deniedEmail={deniedEmail}
        authBusy={authBusy}
        authError={authError}
        onDismissError={() => setAuthError(null)}
        onSignIn={handleSignIn}
      />
    );
  }

  // FIRM SELECTOR STEP: Login -> Firm Selector Dropdown -> Billing System
  if (!activeFirmId) {
    return (
      <FirmSelectorScreen
        userEmail={user.email || ''}
        initialFirmId={getDefaultFirmForEmail(user.email)}
        onSelectFirm={(firmId) => void loadFirmWorkspace(firmId, user)}
        onSignOut={handleSignOut}
      />
    );
  }

  const unscaledPreviewHeight = pageCount * 1123 + Math.max(0, pageCount - 1) * 32;

  return (
    <div
      className={`print-shell min-h-screen flex flex-col bg-[#F4F7FA] overflow-x-clip ${
        activeTab === 'editor' || activeTab === 'cards' || activeTab === 'receipts'
          ? 'lg:h-screen lg:overflow-hidden print:h-auto print:overflow-visible'
          : ''
      }`}
    >
      {/* Top Navigation Bar — Active firm switcher dropdown & clean tabs */}
      <header className="no-print h-14 bg-white border-b border-slate-200 shrink-0 z-30">
        <div className="max-w-[1380px] mx-auto w-full h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
          <div className="relative shrink-0" ref={firmMenuRef}>
            <button
              type="button"
              onClick={() => setFirmMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={firmMenuOpen}
              className="inline-flex items-center gap-2 py-1 pr-1.5 sm:pr-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <img
                src={activeFirm.iconLogoSrc}
                alt={activeFirm.name}
                className={
                  activeFirm.id === 'dcg'
                    ? 'h-7 w-14 object-contain shrink-0'
                    : 'h-8 w-8 object-contain shrink-0'
                }
              />
              {activeFirm.id === 'dcg' ? (
                <DcgWordmark
                  surface="light-surface"
                  className="h-[14px] sm:h-[16px] w-auto max-w-[152px] sm:max-w-[215px]"
                  align="left"
                />
              ) : (
                <span
                  className="text-sm sm:text-base font-extrabold tracking-tight truncate max-w-[132px] sm:max-w-none"
                  style={{ color: activeFirm.accentHex }}
                >
                  {activeFirm.name}
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                  firmMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {firmMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1.5 w-76 bg-white border border-slate-200 rounded-xl shadow-[0_14px_38px_-14px_rgba(15,23,42,0.28)] py-1.5 z-50"
              >
                <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Switch Firm
                </div>
                {FIRMS.map((firm) => {
                  const selected = firm.id === activeFirmId;
                  return (
                    <button
                      key={firm.id}
                      type="button"
                      role="menuitem"
                      onClick={() => requestSwitchFirm(firm.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-slate-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-center shrink-0 ${
                          firm.id === 'prokrit'
                            ? 'w-9 h-9 p-0'
                            : firm.id === 'dcg'
                            ? 'w-12 h-8 p-1 rounded-md bg-white border border-slate-200'
                            : firm.id === 'aqua-pets'
                            ? 'w-9 h-9 p-0.5 rounded-md bg-white border border-slate-200'
                            : 'w-9 h-9 p-1 rounded-md bg-white border border-slate-200'
                        }`}
                      >
                        <img
                          src={firm.iconLogoSrc}
                          alt={firm.name}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        {firm.id === 'dcg' ? (
                          <div className="py-0.5">
                            <DcgWordmark
                              surface="light-surface"
                              heightPx={12}
                              maxWidth="175px"
                              align="left"
                            />
                          </div>
                        ) : (
                          <div className="text-xs font-bold text-slate-900 truncate">{firm.name}</div>
                        )}
                        <div className="text-[11px] font-mono text-slate-500 truncate">
                          {firm.billPrefix} · {firm.categoryLabel}
                        </div>
                      </div>
                      {selected && (
                        <Check
                          className="w-4 h-4 shrink-0"
                          style={{ color: firm.accentHex }}
                        />
                      )}
                    </button>
                  );
                })}
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => requestSwitchFirm('SELECTOR')}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  Firm Selector Screen
                </button>
              </div>
            )}
          </div>

          <SwipeCarousel
            className="flex-1 sm:flex-none h-full"
            contentClassName="flex items-center gap-4 sm:gap-7 text-xs sm:text-sm font-medium h-full sm:justify-end"
            fadeColor="#ffffff"
            fadeWidth={24}
            ariaLabel="Navigation tabs"
          >
            {(
              [
                { id: 'editor', label: 'Invoice' },
                { id: 'receipts', label: 'Receipts' },
                { id: 'cards', label: 'Cards' },
                { id: 'history', label: 'History' },
                { id: 'ledger', label: 'Ledger' },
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
                      ? 'font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                  style={
                    active
                      ? { borderBottomColor: activeFirm.accentHex, color: activeFirm.accentHex }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </SwipeCarousel>
        </div>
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
          <div className="flex-1 min-h-0 flex flex-col lg:px-6 lg:py-4 print:p-0">
            <div className="print-grid flex-1 min-h-0 w-full lg:max-w-[1380px] lg:mx-auto lg:h-full lg:bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-[0_12px_32px_-20px_rgba(15,23,42,0.22)] lg:overflow-hidden print:max-w-none print:rounded-none print:border-0 print:shadow-none grid grid-cols-1 lg:grid-cols-2">
              <div
                className={`no-print min-h-0 lg:h-full max-lg:h-auto overflow-hidden ${
                  mobilePane === 'preview' ? 'hidden lg:block' : 'block'
                }`}
              >
                <BillEditorPanel
                  bill={draft}
                  totals={totals}
                  firm={activeFirm}
                  defaultTemplateId={profile.templateId}
                  customers={customers}
                  presets={presets}
                  existingBillNumbers={existingBillNumbers}
                  hasUpiId={Boolean(profile.upiId?.trim())}
                  onChange={handleDraftChange}
                  onNewBill={handleNewBill}
                  onSaveBill={handleSaveBill}
                  onSaveCustomerQuick={handleSaveCustomer}
                  onSavePresetQuick={handleSavePreset}
                  onOpenSettings={() => setActiveTab('settings')}
                  onClearRows={handleClearRows}
                  onMakeReceipt={handleMakeReceiptFromActiveBill}
                  isSaving={isSavingBill}
                  isDirty={isDirty}
                  hasSignature={Boolean(signature?.dataUrl)}
                  pageCount={pageCount}
                />
              </div>

              <div
                className={`print-root flex flex-col bg-[#E8EEF5] min-h-0 lg:h-full max-lg:min-h-[calc(100vh-109px)] lg:overflow-hidden ${
                  mobilePane === 'editor' ? 'hidden lg:flex' : 'flex'
                }`}
              >
              <div className="no-print min-h-[46px] px-3 sm:px-3.5 py-1.5 bg-white/95 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0 flex items-center">
                  <span className="font-semibold text-slate-800">A4</span>
                  <span className="text-slate-300 mx-1.5" aria-hidden="true">·</span>
                  <span>
                    {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                  </span>
                </div>

                <div
                  className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar lg:overflow-visible justify-end"
                  role="toolbar"
                  aria-label="Bill preview actions"
                >
                  <div className="hidden md:inline-flex items-center h-8 gap-0.5 border border-slate-200 bg-slate-50/60 rounded-md px-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setManualZoom(Math.max(0.3, Number((effectiveZoom - 0.1).toFixed(2))))
                      }
                      title="Zoom out"
                      aria-label="Zoom out"
                      className="h-6 w-6 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-mono font-medium tabular-nums text-slate-700 w-9 text-center">
                      {Math.round(effectiveZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setManualZoom(Math.min(1.25, Number((effectiveZoom + 0.1).toFixed(2))))
                      }
                      title="Zoom in"
                      aria-label="Zoom in"
                      className="h-6 w-6 inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white rounded transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {manualZoom !== null && (
                      <button
                        type="button"
                        onClick={() => setManualZoom(null)}
                        title="Fit to screen"
                        aria-label="Fit to screen"
                        className="h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-white rounded border-l border-slate-200 ml-0.5 pl-1 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <span
                    className="hidden md:block h-4 w-px bg-slate-200 mx-0.5 shrink-0"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onClick={handleSaveBill}
                    disabled={isSavingBill}
                    title={draft.id ? 'Update saved bill' : 'Save bill to history'}
                    className="lg:hidden h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                    aria-label="Share PDF via WhatsApp"
                    className="inline-flex items-center justify-center w-8 h-8 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
                  >
                    {isSharingWhatsApp ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Share2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handlePrint}
                    disabled={isPrinting}
                    title="Print A4"
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ color: activeFirm.accentHex }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{isPrinting ? 'Preparing...' : 'Print'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportPdf}
                    disabled={isExportingPdf}
                    title="Download PDF"
                    className="h-8 inline-flex items-center gap-1.5 px-2.5 xl:px-3 text-xs font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ backgroundColor: activeFirm.accentHex }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">
                      {isExportingPdf ? 'Exporting...' : 'Download PDF'}
                    </span>
                    <span className="xl:hidden">{isExportingPdf ? '...' : 'PDF'}</span>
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
                    firm={activeFirm}
                    pageRefs={pageRefs}
                  />
                </div>
              </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'receipts' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <ReceiptsView
              receiptDraft={receiptDraft}
              onDraftChange={handleReceiptDraftChange}
              receipts={receipts}
              bills={savedBills}
              customers={customers}
              profile={profile}
              signature={signature}
              firm={activeFirm}
              isLoading={billsLoading}
              isSaving={isSavingReceipt}
              isExportingPdf={isExportingReceiptPdf}
              isPrinting={isPrintingReceipt}
              syncLinkedBill={syncLinkedBill}
              onSyncLinkedBillChange={setSyncLinkedBill}
              printLayout={receiptPrintLayout}
              onPrintLayoutChange={setReceiptPrintLayout}
              copyLabelMode={receiptCopyLabelMode}
              onCopyLabelModeChange={setReceiptCopyLabelMode}
              pageRef={receiptPageRef}
              onNewReceipt={handleNewReceipt}
              onLinkBill={handleLinkBillToReceipt}
              onUnlinkBill={handleUnlinkBillFromReceipt}
              onSaveReceipt={handleSaveReceipt}
              onOpenSavedReceipt={handleOpenSavedReceipt}
              onDeleteReceipt={handleDeleteReceipt}
              onExportPdf={handleExportReceiptPdf}
              onPrint={handlePrintReceipt}
              onShareWhatsApp={() => void shareReceiptViaWhatsApp(receiptDraft, receiptPageRef.current)}
              onExportHistoryReceiptPdf={(receipt, layout) =>
                setHistoryReceiptAction({ receipt, mode: 'pdf', layout })
              }
              onPrintHistoryReceipt={(receipt, layout) =>
                setHistoryReceiptAction({ receipt, mode: 'print', layout })
              }
              onShareHistoryReceiptWhatsApp={(receipt) =>
                setHistoryReceiptAction({ receipt, mode: 'whatsapp', layout: 'single-top' })
              }
            />
          </div>
        )}

        {activeTab === 'cards' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <BusinessCardsView
              firm={activeFirm}
              profile={profile}
              customers={customers}
              draft={cardDraft}
              savedCards={businessCards}
              isSaving={isSavingCard}
              isExporting={isExportingCard}
              frontExportRef={cardFrontExportRef}
              backExportRef={cardBackExportRef}
              sheetFrontExportRef={cardSheetFrontExportRef}
              sheetBackExportRef={cardSheetBackExportRef}
              onChangeDraft={handleCardDraftChange}
              onNewCard={handleNewBusinessCard}
              onResetServices={handleResetCardServices}
              onSaveCard={handleSaveBusinessCard}
              onOpenSavedCard={handleOpenSavedBusinessCard}
              onDuplicateSavedCard={handleDuplicateSavedBusinessCard}
              onDeleteSavedCard={handleDeleteSavedBusinessCard}
              onDownloadPng={handleDownloadCardPng}
              onDownloadSinglePdf={handleDownloadSingleCardPdf}
              onShareWhatsApp={handleShareCardWhatsApp}
              onExportSheet25Pdf={handleExportCardSheet25Pdf}
              onPrintSheet25={handlePrintCardSheet25}
              onNotify={showToast}
              onShowWhatsAppBanner={setWhatsAppBanner}
            />
          </div>
        )}

        {activeTab === 'history' && (
          <div className="no-print flex-1 overflow-y-auto clean-scroll">
            <BillHistoryView
              bills={savedBills}
              firmPrefix={activeFirm.billPrefix}
              isLoading={billsLoading}
              onOpenBill={handleOpenSavedBill}
              onDuplicateBill={handleDuplicateBill}
              onExportBillPdf={(bill) => setHistoryExportBill(bill)}
              onShareBillWhatsApp={(bill) => setHistoryShareBill(bill)}
              onUpdatePaymentStatus={handleUpdatePaymentStatus}
              onUpdateQuoteStatus={handleUpdateQuoteStatus}
              onConvertQuoteToBill={handleConvertQuoteToBill}
              onDeleteBill={handleDeleteBill}
              onMakeReceipt={handleMakeReceiptFromBill}
              onCreateNew={handleNewBill}
            />
          </div>
        )}

        {activeTab === 'ledger' && (
          <div className="no-print flex-1 overflow-y-auto clean-scroll">
            <LedgerView
              bills={savedBills}
              receipts={receipts}
              customers={customers}
              profile={profile}
              signature={signature}
              firm={activeFirm}
              isLoading={billsLoading}
              onNotify={showToast}
              onSwitchFirm={(firmId) => requestSwitchFirm(firmId)}
            />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="no-print flex-1 overflow-y-auto clean-scroll">
            <SettingsView
              key={`${activeFirmId}_${user.uid}`}
              profile={profile}
              signature={signature}
              customers={customers}
              presets={presets}
              firm={activeFirm}
              nextBillNumberPreview={nextBillNumberPreview}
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
            firm={activeFirm}
            pageRefs={historyPageRefs}
          />
        </div>
      )}

      {historyReceiptAction && (
        <div
          className="no-print fixed -left-[12000px] top-0 pointer-events-none opacity-100"
          aria-hidden="true"
        >
          <ReceiptSheetSet
            receipt={historyReceiptAction.receipt}
            profile={profile}
            signature={signature}
            firm={activeFirm}
            layout={historyReceiptAction.layout}
            copyLabelMode={receiptCopyLabelMode}
            pageRef={historyReceiptPageRef}
          />
        </div>
      )}

      {whatsAppBanner && (
        <div className="no-print fixed bottom-16 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-16 sm:max-w-md z-50 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 shadow-md flex items-center justify-between gap-3">
          <div className="min-w-0 text-xs">
            <div className="font-semibold">
              {/\.(png|jpg|jpeg|webp)$/i.test(whatsAppBanner.filename) ? 'Image' : 'PDF'} ready:{' '}
              {whatsAppBanner.filename}
            </div>
            <div className="text-emerald-800 mt-0.5">
              Attach the downloaded{' '}
              {/\.(png|jpg|jpeg|webp)$/i.test(whatsAppBanner.filename) ? 'card image' : 'PDF'} inside
              WhatsApp.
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

      {pendingDuplicateConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Duplicate number detected</h3>
              <p className="text-xs text-slate-600 mt-1">
                A {pendingDuplicateConfirm.kind} numbered{' '}
                <strong className="font-mono">{pendingDuplicateConfirm.number}</strong> already
                exists in {activeFirm.name}. Save with this duplicate number anyway?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDuplicateConfirm(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Change Number
              </button>
              <button
                type="button"
                onClick={() => {
                  const kind = pendingDuplicateConfirm.kind;
                  setPendingDuplicateConfirm(null);
                  if (kind === 'receipt') {
                    void performSaveReceipt();
                  } else {
                    void performSaveBill();
                  }
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 rounded-md hover:bg-amber-700 cursor-pointer"
              >
                Save Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingSwitchFirmId && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Unsaved changes</h3>
              <p className="text-xs text-slate-600 mt-1">
                Your current{' '}
                {isDirty ? 'bill' : isReceiptDirty ? 'receipt' : 'business card'} draft for{' '}
                <strong>{activeFirm.name}</strong> has unsaved edits. Discard them and switch firms?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSwitchFirmId(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={confirmPendingFirmSwitch}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700 cursor-pointer"
              >
                Discard &amp; Switch
              </button>
            </div>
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
              : 'text-white border-transparent'
          }`}
          style={
            toast.tone === 'success'
              ? { backgroundColor: activeFirm.accentHex, borderColor: activeFirm.accentHex }
              : undefined
          }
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

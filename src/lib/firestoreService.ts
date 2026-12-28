import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Transaction,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BillDraft,
  BusinessCardDraft,
  BusinessCardTemplateId,
  BusinessProfile,
  CardLayoutMode,
  CardStyleConfig,
  DocType,
  FirmWorkspaceId,
  PaymentMode,
  PaymentStatus,
  QuoteStatus,
  ReceiptDraft,
  SavedBill,
  SavedBusinessCard,
  SavedCustomer,
  SavedReceipt,
  ServicePreset,
  SignatureAsset,
} from '../types/billing';
import { SHARED_WORKSPACE_ID } from './authAllowlist';
import { amountToIndianWords, computeBillTotals, paginateBillItems, recalculateItems, round2 } from './billingMath';
import {
  BILL_FY_START_SEQUENCE,
  getIndianFinancialYearCode,
  normalizeLogoId,
  normalizeTemplateId,
} from './defaults';
import { normalizeCardStyleConfig } from './businessCardDefaults';
import { buildDefaultProfileForFirm, getFirmConfig, isLegacyDefaultTagline } from './firms';
import { joinAddressLines, splitAddressLines } from './addressLines';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function clampStr(val: string, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

function normalizeEmail(email: string): string {
  return clampStr(String(email ?? '').trim().toLowerCase(), 120);
}

function resolveActorUid(uid: string): string {
  const activeUid = auth.currentUser?.uid;
  return typeof activeUid === 'string' && activeUid.trim() ? activeUid.trim() : uid;
}

function resolveActorEmail(actorEmail: string): string {
  const activeEmail = auth.currentUser?.email;
  return normalizeEmail(
    typeof activeEmail === 'string' && activeEmail.trim() ? activeEmail : actorEmail
  );
}

function sanitizeDocId(rawId: string, fallbackPrefix: string): string {
  const cleaned = String(rawId ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

function parseProfileData(
  d: Record<string, unknown>,
  fallbackOwnerId: string,
  workspaceId: FirmWorkspaceId
): BusinessProfile {
  const firm = getFirmConfig(workspaceId);
  const base = buildDefaultProfileForFirm(workspaceId);
  return {
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackOwnerId,
    templateId: normalizeTemplateId(d.templateId, firm.defaultTemplateId),
    logoId: firm.logoId,
    businessName: typeof d.businessName === 'string' ? d.businessName : base.businessName,
    businessLine1: typeof d.businessLine1 === 'string' ? d.businessLine1 : base.businessLine1,
    businessLine2: typeof d.businessLine2 === 'string' ? d.businessLine2 : base.businessLine2,
    tagline:
      typeof d.tagline === 'string'
        ? isLegacyDefaultTagline(workspaceId, d.tagline)
          ? base.tagline
          : d.tagline
        : base.tagline,
    proprietor: typeof d.proprietor === 'string' ? d.proprietor : base.proprietor,
    address: typeof d.address === 'string' ? d.address : base.address,
    phone: typeof d.phone === 'string' ? d.phone : base.phone,
    email: typeof d.email === 'string' ? d.email : base.email,
    bankName: typeof d.bankName === 'string' ? d.bankName : base.bankName,
    accountNo: typeof d.accountNo === 'string' ? d.accountNo : base.accountNo,
    ifsc: typeof d.ifsc === 'string' ? d.ifsc : base.ifsc,
    gstin: typeof d.gstin === 'string' ? d.gstin : '',
    terms: Array.isArray(d.terms) ? d.terms.slice(0, 8).map(String) : [...base.terms],
    defaultTitle: typeof d.defaultTitle === 'string' ? d.defaultTitle : base.defaultTitle,
    billPrefix: firm.billPrefix,
    nextBillNumber:
      typeof d.nextBillNumber === 'number'
        ? Math.max(BILL_FY_START_SEQUENCE, Math.floor(d.nextBillNumber))
        : BILL_FY_START_SEQUENCE,
    padDigits: 3,
    currencySymbol: typeof d.currencySymbol === 'string' ? d.currencySymbol : '₹',
    defaultGstEnabled: Boolean(d.defaultGstEnabled),
    defaultGstRate: typeof d.defaultGstRate === 'number' ? d.defaultGstRate : 18,
    defaultGstMode: d.defaultGstMode === 'IGST' ? 'IGST' : 'CGST_SGST',
    defaultShowWords: d.defaultShowWords !== false,
    defaultShowSignature: d.defaultShowSignature !== false,
    signatureWidth: typeof d.signatureWidth === 'number' ? d.signatureWidth : 120,
    signatureOffsetY: typeof d.signatureOffsetY === 'number' ? d.signatureOffsetY : 0,
    useCustomHeader: Boolean(d.useCustomHeader),
    upiId: typeof d.upiId === 'string' ? d.upiId : '',
    upiName: typeof d.upiName === 'string' ? d.upiName : base.upiName,
    defaultShowUpiQr: Boolean(d.defaultShowUpiQr),
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : undefined,
  };
}

function buildProfilePayload(
  workspaceId: FirmWorkspaceId,
  ownerId: string,
  actorEmail: string,
  profile: BusinessProfile,
  isNew: true
): Record<string, unknown>;
function buildProfilePayload(
  workspaceId: FirmWorkspaceId,
  ownerId: string,
  actorEmail: string,
  profile: BusinessProfile,
  isNew: false
): Record<string, unknown>;
function buildProfilePayload(
  workspaceId: FirmWorkspaceId,
  ownerId: string,
  actorEmail: string,
  profile: BusinessProfile,
  isNew: boolean
): Record<string, unknown> {
  const firm = getFirmConfig(workspaceId);
  const cleanTerms = (Array.isArray(profile.terms) ? profile.terms : [])
    .map((t) => clampStr(String(t ?? '').trim(), 220))
    .filter((t) => t.length > 0)
    .slice(0, 8);

  const line1 = clampStr(String(profile.businessLine1 ?? '').trim(), 50);
  const line2 = clampStr(String(profile.businessLine2 ?? '').trim(), 50);
  const combinedName = clampStr(
    String(profile.businessName ?? '').trim() ||
      [line1, line2].filter(Boolean).join(' ') ||
      firm.upperName,
    100
  );

  const mutableFields = {
    templateId: normalizeTemplateId(profile.templateId, firm.defaultTemplateId),
    logoId: normalizeLogoId(firm.logoId, workspaceId),
    businessName: combinedName,
    businessLine1: line1,
    businessLine2: line2,
    tagline: clampStr(profile.tagline, 120),
    proprietor: clampStr(profile.proprietor, 100),
    address: clampStr(joinAddressLines(...splitAddressLines(profile.address), { trimEmpty: true }), 200),
    phone: clampStr(profile.phone, 40),
    email: clampStr(profile.email, 120),
    bankName: clampStr(profile.bankName, 100),
    accountNo: clampStr(profile.accountNo, 50),
    ifsc: clampStr(String(profile.ifsc ?? '').toUpperCase(), 20),
    gstin: clampStr(String(profile.gstin ?? '').toUpperCase(), 30),
    terms: cleanTerms,
    defaultTitle: clampStr(String(profile.defaultTitle ?? '').trim() || 'BILL / CASH MEMO', 40),
    billPrefix: firm.billPrefix,
    nextBillNumber: Math.floor(clampNum(profile.nextBillNumber, BILL_FY_START_SEQUENCE, 99999999)),
    padDigits: 3,
    currencySymbol: clampStr(String(profile.currencySymbol ?? '').trim() || '₹', 5),
    defaultGstEnabled: Boolean(profile.defaultGstEnabled),
    defaultGstRate: clampNum(profile.defaultGstRate, 0, 100),
    defaultGstMode: profile.defaultGstMode === 'IGST' ? 'IGST' : 'CGST_SGST',
    defaultShowWords: Boolean(profile.defaultShowWords),
    defaultShowSignature: Boolean(profile.defaultShowSignature),
    signatureWidth: clampNum(profile.signatureWidth, 60, 280),
    signatureOffsetY: clampNum(profile.signatureOffsetY, -40, 40),
    useCustomHeader: Boolean(profile.useCustomHeader),
    upiId: clampStr(String(profile.upiId ?? '').trim(), 100),
    upiName: clampStr(String(profile.upiName ?? '').trim(), 100),
    defaultShowUpiQr: Boolean(profile.defaultShowUpiQr),
    updatedByEmail: resolveActorEmail(actorEmail),
    updatedAt: serverTimestamp(),
  };

  if (isNew) {
    return {
      ownerId,
      workspaceId,
      ...mutableFields,
      createdAt: serverTimestamp(),
    };
  }
  return mutableFields;
}

function isTransientFirestoreError(err: unknown): boolean {
  const obj = err as { code?: string; message?: string } | null;
  const code = String(obj?.code ?? '').toLowerCase();
  const msg = String(obj?.message ?? err ?? '').toLowerCase();
  if (code.includes('permission') || msg.includes('permission') || msg.includes('insufficient')) {
    return false;
  }
  if (code.includes('resource-exhausted') || msg.includes('quota')) {
    return false;
  }
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('unavailable')
  );
}

async function withTransientRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (
      retries > 0 &&
      isTransientFirestoreError(err) &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      await new Promise((r) => setTimeout(r, 700));
      return withTransientRetry(fn, retries - 1);
    }
    throw err;
  }
}

/**
 * Loads firm-scoped workspace data without composite-index-requiring orderBy queries.
 * Sorts results client-side by createdAtMs descending.
 */
export async function loadSharedWorkspace(
  uid: string,
  userEmail: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<{
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  bills: SavedBill[];
  receipts: SavedReceipt[];
  businessCards: SavedBusinessCard[];
  customers: SavedCustomer[];
  presets: ServicePreset[];
  warnings: string[];
}> {
  const firm = getFirmConfig(workspaceId);
  const normalizedEmail = normalizeEmail(userEmail);
  const wsProfileRef = doc(db, 'workspaces', workspaceId, 'settings', 'profile');
  const wsSigRef = doc(db, 'workspaces', workspaceId, 'assets', 'signature');
  const wsBillsPath = `workspaces/${workspaceId}/bills`;
  const warnings: string[] = [];

  try {
    const [
      wsProfileSnap,
      wsSigSnap,
      wsBillsSnap,
      wsReceiptsRes,
      wsCardsRes,
      wsCustomersRes,
      wsPresetsRes,
    ] = await Promise.all([
      withTransientRetry(() => getDoc(wsProfileRef)),
      withTransientRetry(() => getDoc(wsSigRef)),
      withTransientRetry(() =>
        getDocs(
          query(
            collection(db, 'workspaces', workspaceId, 'bills'),
            where('workspaceId', '==', workspaceId),
            limit(500)
          )
        )
      ),
      withTransientRetry(() =>
        getDocs(
          query(
            collection(db, 'workspaces', workspaceId, 'receipts'),
            where('workspaceId', '==', workspaceId),
            limit(500)
          )
        )
      )
        .then((snap) => ({ ok: true as const, snap }))
        .catch((err) => {
          console.error('Failed to load payment receipts:', err);
          warnings.push('Could not load payment receipts history (check connection or Firestore rules).');
          return { ok: false as const, snap: null };
        }),
      withTransientRetry(() =>
        getDocs(
          query(
            collection(db, 'workspaces', workspaceId, 'businessCards'),
            where('workspaceId', '==', workspaceId),
            limit(100)
          )
        )
      )
        .then((snap) => ({ ok: true as const, snap }))
        .catch((err) => {
          console.error('Failed to load business cards:', err);
          warnings.push('Could not load saved business cards (check connection or Firestore rules).');
          return { ok: false as const, snap: null };
        }),
      withTransientRetry(() =>
        getDocs(
          query(
            collection(db, 'workspaces', workspaceId, 'customers'),
            where('workspaceId', '==', workspaceId),
            limit(300)
          )
        )
      )
        .then((snap) => ({ ok: true as const, snap }))
        .catch((err) => {
          console.error('Failed to load customers directory:', err);
          warnings.push('Could not load saved customers directory (check connection or Firestore rules).');
          return { ok: false as const, snap: null };
        }),
      withTransientRetry(() =>
        getDocs(
          query(
            collection(db, 'workspaces', workspaceId, 'presets'),
            where('workspaceId', '==', workspaceId),
            limit(150)
          )
        )
      )
        .then((snap) => ({ ok: true as const, snap }))
        .catch((err) => {
          console.error('Failed to load service presets:', err);
          warnings.push('Could not load service item presets (check connection or Firestore rules).');
          return { ok: false as const, snap: null };
        }),
    ]);

    let profile: BusinessProfile;
    let signature: SignatureAsset | null = null;
    let bills: SavedBill[] = wsBillsSnap.docs
      .map((docSnap) => mapBillDoc(docSnap.id, docSnap.data(), uid, normalizedEmail, firm.defaultTemplateId))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    const receipts: SavedReceipt[] = (wsReceiptsRes.snap?.docs || [])
      .map((docSnap) => mapReceiptDoc(docSnap.id, docSnap.data(), uid, normalizedEmail, firm.defaultTemplateId))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    const businessCards: SavedBusinessCard[] = (wsCardsRes.snap?.docs || [])
      .map((docSnap) => mapBusinessCardDoc(docSnap.id, docSnap.data(), uid, workspaceId, normalizedEmail))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    const customers: SavedCustomer[] = (wsCustomersRes.snap?.docs || [])
      .map((docSnap) => mapCustomerDoc(docSnap.id, docSnap.data(), uid))
      .sort((a, b) => a.name.localeCompare(b.name));
    const presets: ServicePreset[] = (wsPresetsRes.snap?.docs || [])
      .map((docSnap) => mapPresetDoc(docSnap.id, docSnap.data(), uid))
      .sort((a, b) => a.description.localeCompare(b.description));

    if (wsProfileSnap.exists()) {
      profile = parseProfileData(wsProfileSnap.data(), uid, workspaceId);
    } else {
      const resolvedUid = resolveActorUid(uid);
      profile = { ...buildDefaultProfileForFirm(workspaceId), ownerId: resolvedUid };
      // One-time legacy migration runs ONLY for Assam Net Solutions (primary)
      if (workspaceId === 'primary') {
        try {
          const legacyProfileSnap = await getDoc(doc(db, 'users', resolvedUid, 'settings', 'profile'));
          if (legacyProfileSnap.exists()) {
            profile = parseProfileData(legacyProfileSnap.data(), resolvedUid, workspaceId);
            await setDoc(
              wsProfileRef,
              buildProfilePayload(workspaceId, resolvedUid, normalizedEmail, profile, true)
            );
          }
        } catch {
          // Ignore when no legacy profile exists
        }
      }
    }

    const safeImageDataUrlRe = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
    if (wsSigSnap.exists()) {
      const sd = wsSigSnap.data();
      if (typeof sd.dataUrl === 'string' && safeImageDataUrlRe.test(sd.dataUrl)) {
        signature = {
          ownerId: typeof sd.ownerId === 'string' ? sd.ownerId : uid,
          dataUrl: sd.dataUrl,
          fileName: typeof sd.fileName === 'string' ? sd.fileName : 'signature.png',
        };
      }
    } else if (workspaceId === 'primary') {
      try {
        const resolvedUid = resolveActorUid(uid);
        const legacySigSnap = await getDoc(doc(db, 'users', resolvedUid, 'assets', 'signature'));
        if (legacySigSnap.exists() && typeof legacySigSnap.data().dataUrl === 'string') {
          const ld = legacySigSnap.data();
          if (ld.dataUrl.length <= 95000 && safeImageDataUrlRe.test(ld.dataUrl)) {
            signature = {
              ownerId: resolvedUid,
              dataUrl: ld.dataUrl,
              fileName: typeof ld.fileName === 'string' ? ld.fileName : 'signature.png',
            };
            await setDoc(wsSigRef, {
              ownerId: resolvedUid,
              workspaceId,
              dataUrl: signature.dataUrl,
              fileName: clampStr(signature.fileName, 120),
              updatedByEmail: resolveActorEmail(normalizedEmail),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch {
        // Ignore when no legacy signature exists
      }
    }

    if (workspaceId === 'primary' && bills.length === 0) {
      try {
        const resolvedUid = resolveActorUid(uid);
        const legacyBillsSnap = await getDocs(
          query(
            collection(db, 'users', resolvedUid, 'bills'),
            where('ownerId', '==', resolvedUid),
            limit(50)
          )
        );
        if (!legacyBillsSnap.empty) {
          const batch = writeBatch(db);
          const migrated: SavedBill[] = [];
          const actorEmailSafe = resolveActorEmail(normalizedEmail);
          for (const snap of legacyBillsSnap.docs) {
            const safeBillId = sanitizeDocId(snap.id, 'bill');
            const mapped = mapBillDoc(safeBillId, snap.data(), resolvedUid, actorEmailSafe, firm.defaultTemplateId);
            migrated.push(mapped);
            const safeItems = (mapped.items || []).slice(0, 100).map((it, idx) => ({
              id: clampStr(String(it.id || `item_${idx + 1}`).replace(/[^a-zA-Z0-9_\-]/g, '_'), 64) || `item_${idx + 1}`,
              description: clampStr(it.description || '', 300),
              hsnCode: clampStr(String(it.hsnCode ?? '').trim().toUpperCase(), 20),
              qty: clampStr(String(it.qty ?? ''), 20),
              rate: clampStr(String(it.rate ?? ''), 20),
              amount: clampNum(it.amount, 0, 1000000000),
            }));
            const safeBillDate = clampStr(
              String(mapped.billDate ?? '').trim() || new Date().toISOString().slice(0, 10),
              20
            );
            const safeBillNumber = clampStr(
              String(mapped.billNumber ?? '').trim() ||
                `${firm.billPrefix}${getIndianFinancialYearCode(safeBillDate)}${BILL_FY_START_SEQUENCE}`,
              40
            );
            const safeDocTitle = clampStr(
              String(mapped.docTitle ?? '').trim() || 'BILL / CASH MEMO',
              40
            );
            const targetRef = doc(db, 'workspaces', workspaceId, 'bills', safeBillId);
            batch.set(targetRef, {
              ownerId: resolvedUid,
              workspaceId,
              templateId: mapped.templateId,
              billNumber: safeBillNumber,
              billDate: safeBillDate,
              docTitle: safeDocTitle,
              customerName: clampStr(mapped.customerName, 300),
              customerGstin: clampStr(mapped.customerGstin, 30),
              currencySymbol: clampStr(String(mapped.currencySymbol ?? '').trim() || '₹', 5),
              items: safeItems,
              subtotal: clampNum(mapped.subtotal, 0, 1000000000),
              discountEnabled: Boolean(mapped.discountEnabled),
              discountType: mapped.discountType === 'percent' ? 'percent' : 'flat',
              discountValue: clampNum(mapped.discountValue, 0, 1000000000),
              discountAmount: clampNum(mapped.discountAmount, 0, 1000000000),
              gstEnabled: Boolean(mapped.gstEnabled),
              gstMode: mapped.gstMode === 'IGST' ? 'IGST' : 'CGST_SGST',
              gstRate: clampNum(mapped.gstRate, 0, 100),
              gstAmount: clampNum(mapped.gstAmount, 0, 1000000000),
              roundOff: clampNum(mapped.roundOff, -1, 1),
              grandTotal: clampNum(mapped.grandTotal, 0, 1000000000),
              amountInWords: clampStr(mapped.amountInWords || '', 300),
              showWords: Boolean(mapped.showWords),
              showSignature: Boolean(mapped.showSignature),
              pageCount: Math.max(1, Math.min(20, Math.round(mapped.pageCount || 1))),
              notes: clampStr(mapped.notes || '', 300),
              createdByEmail: actorEmailSafe,
              updatedByEmail: actorEmailSafe,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          bills = migrated.sort((a, b) => b.createdAtMs - a.createdAtMs);
        }
      } catch {
        // Ignore if no legacy bills
      }
    }

    return { profile, signature, bills, receipts, businessCards, customers, presets, warnings };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsBillsPath);
  }
}

function normalizePaymentStatus(val: unknown): PaymentStatus {
  if (val === 'paid' || val === 'partial' || val === 'unpaid') return val;
  return 'unpaid';
}

function normalizeDocType(val: unknown): DocType {
  return val === 'quote' ? 'quote' : 'bill';
}

function normalizeQuoteStatus(val: unknown): QuoteStatus {
  if (val === 'sent' || val === 'accepted') return val;
  return 'draft';
}

function mapCustomerDoc(
  id: string,
  d: Record<string, unknown>,
  fallbackUid: string
): SavedCustomer {
  return {
    id,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackUid,
    name: String(d.name ?? ''),
    phone: String(d.phone ?? ''),
    gstin: String(d.gstin ?? ''),
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : undefined,
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

function mapPresetDoc(
  id: string,
  d: Record<string, unknown>,
  fallbackUid: string
): ServicePreset {
  return {
    id,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackUid,
    description: String(d.description ?? ''),
    defaultQty: String(d.defaultQty ?? '1'),
    defaultRate: String(d.defaultRate ?? ''),
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : undefined,
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

function mapBillDoc(
  id: string,
  d: Record<string, unknown>,
  fallbackUid: string,
  fallbackEmail: string,
  defaultTemplateId: BusinessProfile['templateId']
): SavedBill {
  const grandTotal = Number(d.grandTotal ?? 0);
  const paymentStatus = normalizePaymentStatus(d.paymentStatus);
  const rawPaid = Number(d.paidAmount ?? (paymentStatus === 'paid' ? grandTotal : 0));
  return {
    id,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackUid,
    templateId: normalizeTemplateId(d.templateId, defaultTemplateId),
    billNumber: String(d.billNumber ?? ''),
    billDate: String(d.billDate ?? ''),
    docTitle: String(d.docTitle ?? 'BILL / CASH MEMO'),
    docType: normalizeDocType(d.docType),
    validUntil: String(d.validUntil ?? ''),
    quoteStatus: normalizeQuoteStatus(d.quoteStatus),
    showHsn: Boolean(d.showHsn),
    customerName: String(d.customerName ?? ''),
    customerPhone: String(d.customerPhone ?? ''),
    customerGstin: String(d.customerGstin ?? ''),
    currencySymbol: String(d.currencySymbol ?? '₹'),
    items: Array.isArray(d.items) ? d.items : [],
    subtotal: Number(d.subtotal ?? 0),
    discountEnabled: Boolean(d.discountEnabled),
    discountType: d.discountType === 'percent' ? 'percent' : 'flat',
    discountValue: Number(d.discountValue ?? 0),
    discountAmount: Number(d.discountAmount ?? 0),
    gstEnabled: Boolean(d.gstEnabled),
    gstMode: d.gstMode === 'IGST' ? 'IGST' : 'CGST_SGST',
    gstRate: Number(d.gstRate ?? 18),
    gstAmount: Number(d.gstAmount ?? 0),
    roundOff: Number(d.roundOff ?? 0),
    grandTotal,
    amountInWords: String(d.amountInWords ?? ''),
    showWords: d.showWords !== false,
    showSignature: d.showSignature !== false,
    showUpiQr: Boolean(d.showUpiQr),
    paymentStatus,
    paidAmount: Number.isFinite(rawPaid) ? Math.max(0, rawPaid) : 0,
    pageCount: Number(d.pageCount ?? 1),
    notes: String(d.notes ?? ''),
    createdByEmail: typeof d.createdByEmail === 'string' ? d.createdByEmail : fallbackEmail,
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : fallbackEmail,
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

const PROFILE_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'templateId',
  'logoId',
  'businessName',
  'businessLine1',
  'businessLine2',
  'tagline',
  'proprietor',
  'address',
  'phone',
  'email',
  'bankName',
  'accountNo',
  'ifsc',
  'gstin',
  'terms',
  'defaultTitle',
  'billPrefix',
  'nextBillNumber',
  'padDigits',
  'currencySymbol',
  'defaultGstEnabled',
  'defaultGstRate',
  'defaultGstMode',
  'defaultShowWords',
  'defaultShowSignature',
  'signatureWidth',
  'signatureOffsetY',
  'useCustomHeader',
  'upiId',
  'upiName',
  'defaultShowUpiQr',
  'updatedByEmail',
  'createdAt',
  'updatedAt',
]);

const SIGNATURE_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'dataUrl',
  'fileName',
  'updatedByEmail',
  'updatedAt',
]);

const BILL_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'templateId',
  'billNumber',
  'billDate',
  'docTitle',
  'docType',
  'validUntil',
  'quoteStatus',
  'showHsn',
  'customerName',
  'customerPhone',
  'customerGstin',
  'currencySymbol',
  'items',
  'subtotal',
  'discountEnabled',
  'discountType',
  'discountValue',
  'discountAmount',
  'gstEnabled',
  'gstMode',
  'gstRate',
  'gstAmount',
  'roundOff',
  'grandTotal',
  'amountInWords',
  'showWords',
  'showSignature',
  'showUpiQr',
  'paymentStatus',
  'paidAmount',
  'pageCount',
  'notes',
  'createdByEmail',
  'updatedByEmail',
  'createdAt',
  'updatedAt',
]);

const CUSTOMER_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'name',
  'phone',
  'gstin',
  'updatedByEmail',
  'createdAt',
  'updatedAt',
]);

const PRESET_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'description',
  'defaultQty',
  'defaultRate',
  'updatedByEmail',
  'createdAt',
  'updatedAt',
]);

const RECEIPT_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'templateId',
  'receiptNumber',
  'receiptDate',
  'currencySymbol',
  'receivedFrom',
  'customerPhone',
  'customerGstin',
  'amountReceived',
  'amountInWords',
  'paymentMode',
  'referenceNo',
  'instrumentDate',
  'paymentFor',
  'notes',
  'linkedBillId',
  'linkedBillNumber',
  'linkedBillTotal',
  'balanceAfterPayment',
  'showStamp',
  'createdByEmail',
  'updatedByEmail',
  'createdAt',
  'updatedAt',
]);

const CARD_ALLOWED_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'label',
  'templateId',
  'accentColor',
  'businessName',
  'tagline',
  'proprietorName',
  'roleTitle',
  'phone',
  'altPhone',
  'email',
  'website',
  'address',
  'gstin',
  'services',
  'cardSideMode',
  'showLogo',
  'showQr',
  'showPhotos',
  'useCustomPhoto',
  'customPhotoDataUrl',
  'customLogoDataUrl',
  'backHeading',
  'styleConfig',
  'createdByEmail',
  'updatedByEmail',
  'createdAt',
  'updatedAt',
]);

const SAFE_DOC_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

function isCleanExistingDoc(
  d: Record<string, unknown>,
  workspaceId: FirmWorkspaceId,
  allowedKeys: Set<string>,
  options: { requireCreatedAt?: boolean; requireCreatedByEmail?: boolean } = {}
): boolean {
  const { requireCreatedAt = true, requireCreatedByEmail = false } = options;
  if (!Object.keys(d).every((k) => allowedKeys.has(k))) return false;
  if (typeof d.ownerId !== 'string' || !SAFE_DOC_ID_RE.test(d.ownerId)) return false;
  if (d.workspaceId !== workspaceId) return false;
  if (requireCreatedAt && !(d.createdAt instanceof Timestamp)) return false;
  if (
    requireCreatedByEmail &&
    (typeof d.createdByEmail !== 'string' ||
      d.createdByEmail.length < 1 ||
      d.createdByEmail.length > 120)
  ) {
    return false;
  }
  return true;
}

function resolveImmutableFieldsForHeal(
  d: Record<string, unknown>,
  resolvedUid: string,
  workspaceId: FirmWorkspaceId,
  normalizedEmail: string,
  options: { includeCreatedAt?: boolean; includeCreatedByEmail?: boolean } = {}
): Record<string, unknown> {
  const { includeCreatedAt = true, includeCreatedByEmail = false } = options;
  const ownerId =
    typeof d.ownerId === 'string' && SAFE_DOC_ID_RE.test(d.ownerId) ? d.ownerId : resolvedUid;
  const res: Record<string, unknown> = {
    ownerId,
    workspaceId,
  };
  if (includeCreatedAt) {
    res.createdAt = d.createdAt instanceof Timestamp ? d.createdAt : serverTimestamp();
  }
  if (includeCreatedByEmail) {
    res.createdByEmail =
      typeof d.createdByEmail === 'string' &&
      d.createdByEmail.length >= 1 &&
      d.createdByEmail.length <= 120
        ? d.createdByEmail
        : normalizedEmail;
  }
  return res;
}

function isExistingProfileValidForFastUpdate(
  p: Record<string, unknown>,
  workspaceId: FirmWorkspaceId,
  expectedLogoId: string,
  expectedBillPrefix: string
): boolean {
  return (
    Object.keys(p).every((k) => PROFILE_ALLOWED_KEYS.has(k)) &&
    typeof p.ownerId === 'string' &&
    SAFE_DOC_ID_RE.test(p.ownerId) &&
    p.workspaceId === workspaceId &&
    typeof p.templateId === 'string' &&
    normalizeTemplateId(p.templateId, 'original') === p.templateId &&
    p.logoId === expectedLogoId &&
    typeof p.businessName === 'string' &&
    p.businessName.length >= 1 &&
    p.businessName.length <= 100 &&
    typeof p.businessLine1 === 'string' &&
    p.businessLine1.length <= 50 &&
    typeof p.businessLine2 === 'string' &&
    p.businessLine2.length <= 50 &&
    typeof p.tagline === 'string' &&
    p.tagline.length <= 120 &&
    typeof p.proprietor === 'string' &&
    p.proprietor.length <= 100 &&
    typeof p.address === 'string' &&
    p.address.length <= 200 &&
    typeof p.phone === 'string' &&
    p.phone.length <= 40 &&
    typeof p.email === 'string' &&
    p.email.length <= 120 &&
    typeof p.bankName === 'string' &&
    p.bankName.length <= 100 &&
    typeof p.accountNo === 'string' &&
    p.accountNo.length <= 50 &&
    typeof p.ifsc === 'string' &&
    p.ifsc.length <= 20 &&
    typeof p.gstin === 'string' &&
    p.gstin.length <= 30 &&
    Array.isArray(p.terms) &&
    p.terms.length <= 8 &&
    p.terms.every((t) => typeof t === 'string' && t.length <= 220) &&
    typeof p.defaultTitle === 'string' &&
    p.defaultTitle.length >= 1 &&
    p.defaultTitle.length <= 40 &&
    p.billPrefix === expectedBillPrefix &&
    typeof p.nextBillNumber === 'number' &&
    Number.isInteger(p.nextBillNumber) &&
    p.nextBillNumber >= 1 &&
    p.nextBillNumber <= 99999999 &&
    typeof p.padDigits === 'number' &&
    Number.isInteger(p.padDigits) &&
    p.padDigits >= 1 &&
    p.padDigits <= 8 &&
    typeof p.currencySymbol === 'string' &&
    p.currencySymbol.length >= 1 &&
    p.currencySymbol.length <= 5 &&
    typeof p.defaultGstEnabled === 'boolean' &&
    typeof p.defaultGstRate === 'number' &&
    p.defaultGstRate >= 0 &&
    p.defaultGstRate <= 100 &&
    (p.defaultGstMode === 'CGST_SGST' || p.defaultGstMode === 'IGST') &&
    typeof p.defaultShowWords === 'boolean' &&
    typeof p.defaultShowSignature === 'boolean' &&
    typeof p.signatureWidth === 'number' &&
    p.signatureWidth >= 60 &&
    p.signatureWidth <= 280 &&
    typeof p.signatureOffsetY === 'number' &&
    p.signatureOffsetY >= -40 &&
    p.signatureOffsetY <= 40 &&
    typeof p.useCustomHeader === 'boolean' &&
    (!('upiId' in p) || (typeof p.upiId === 'string' && p.upiId.length <= 100)) &&
    (!('upiName' in p) || (typeof p.upiName === 'string' && p.upiName.length <= 100)) &&
    (!('defaultShowUpiQr' in p) || typeof p.defaultShowUpiQr === 'boolean') &&
    typeof p.updatedByEmail === 'string' &&
    p.updatedByEmail.length >= 1 &&
    p.updatedByEmail.length <= 120 &&
    p.createdAt instanceof Timestamp &&
    p.updatedAt instanceof Timestamp
  );
}

export async function saveBusinessProfile(
  uid: string,
  actorEmail: string,
  profile: BusinessProfile,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const path = `workspaces/${workspaceId}/settings/profile`;
  const ref = doc(db, 'workspaces', workspaceId, 'settings', 'profile');
  const resolvedUid = resolveActorUid(uid);
  const resolvedEmail = resolveActorEmail(actorEmail);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, buildProfilePayload(workspaceId, resolvedUid, resolvedEmail, profile, true));
      } else {
        const existingData = snap.data();
        const existingOwner =
          typeof existingData.ownerId === 'string' && SAFE_DOC_ID_RE.test(existingData.ownerId)
            ? existingData.ownerId
            : resolvedUid;
        if (isCleanExistingDoc(existingData, workspaceId, PROFILE_ALLOWED_KEYS)) {
          tx.update(
            ref,
            buildProfilePayload(workspaceId, existingOwner, resolvedEmail, profile, false)
          );
        } else {
          tx.set(ref, {
            ...buildProfilePayload(workspaceId, existingOwner, resolvedEmail, profile, false),
            ...resolveImmutableFieldsForHeal(existingData, resolvedUid, workspaceId, resolvedEmail),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSignatureAsset(
  uid: string,
  actorEmail: string,
  dataUrl: string,
  fileName: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const path = `workspaces/${workspaceId}/assets/signature`;
  const ref = doc(db, 'workspaces', workspaceId, 'assets', 'signature');
  const trimmedUrl = String(dataUrl ?? '').trim();
  if (
    !trimmedUrl ||
    trimmedUrl.length > 95000 ||
    !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmedUrl)
  ) {
    throw new Error('Signature image is invalid or exceeds the 95 KB database limit.');
  }
  const resolvedUid = resolveActorUid(uid);
  const normalizedEmail = resolveActorEmail(actorEmail);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const safeFileName = clampStr(fileName || 'signature.png', 120);
      const mutableSig = {
        dataUrl: trimmedUrl,
        fileName: safeFileName,
        updatedByEmail: normalizedEmail,
        updatedAt: serverTimestamp(),
      };
      if (!snap.exists()) {
        tx.set(ref, {
          ownerId: resolvedUid,
          workspaceId,
          ...mutableSig,
        });
      } else {
        const existingData = snap.data();
        if (
          isCleanExistingDoc(existingData, workspaceId, SIGNATURE_ALLOWED_KEYS, {
            requireCreatedAt: false,
          })
        ) {
          tx.update(ref, mutableSig);
        } else {
          tx.set(ref, {
            ...resolveImmutableFieldsForHeal(
              existingData,
              resolvedUid,
              workspaceId,
              normalizedEmail,
              { includeCreatedAt: false }
            ),
            ...mutableSig,
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSignatureAsset(
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const path = `workspaces/${workspaceId}/assets/signature`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'assets', 'signature'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSharedBill(
  uid: string,
  actorEmail: string,
  draft: BillDraft,
  currentProfile: BusinessProfile,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<{ billId: string; nextBillNumber: number; savedBill: SavedBill }> {
  const firm = getFirmConfig(workspaceId);
  const isNew = !draft.id;
  const normalizedEmail = resolveActorEmail(actorEmail);
  const resolvedUid = resolveActorUid(uid);
  const billId = sanitizeDocId(draft.id || '', 'bill');
  const billPath = `workspaces/${workspaceId}/bills/${billId}`;
  const billRef = doc(db, 'workspaces', workspaceId, 'bills', billId);
  const profileRef = doc(db, 'workspaces', workspaceId, 'settings', 'profile');

  const normalizedItems = recalculateItems(draft.items)
    .slice(0, 100)
    .map((it, idx) => ({
      id: clampStr(String(it.id || `row_${idx}`).replace(/[^a-zA-Z0-9_\-]/g, '_'), 64) || `row_${idx}`,
      description: clampStr(it.description, 300),
      hsnCode: clampStr(String(it.hsnCode ?? '').trim().toUpperCase(), 20),
      qty: clampStr(String(it.qty ?? ''), 20),
      rate: clampStr(String(it.rate ?? ''), 20),
      amount: clampNum(it.amount, 0, 1000000000),
    }));

  const docType: DocType = normalizeDocType(draft.docType);
  const quoteStatus: QuoteStatus = normalizeQuoteStatus(draft.quoteStatus);
  const showHsn = Boolean(draft.showHsn);
  const validUntil = clampStr(String(draft.validUntil ?? '').trim(), 20);

  const totals = computeBillTotals({ ...draft, items: normalizedItems });
  const hasSummaryExtras = draft.discountEnabled || draft.gstEnabled;
  const pageCount = Math.min(20, Math.max(1, paginateBillItems(normalizedItems, hasSummaryExtras).length));
  const templateId = normalizeTemplateId(draft.templateId ?? currentProfile.templateId, firm.defaultTemplateId);

  const paymentStatus = normalizePaymentStatus(draft.paymentStatus);
  const normalizedPaidAmount =
    docType === 'quote'
      ? 0
      : paymentStatus === 'paid'
        ? clampNum(totals.grandTotal, 0, 1000000000)
        : paymentStatus === 'unpaid'
          ? 0
          : clampNum(draft.paidAmount, 0, 1000000000);

  const draftBillNumber = clampStr(
    String(draft.billNumber ?? '').trim() ||
      `${firm.billPrefix}${docType === 'quote' ? 'Q' : ''}${getIndianFinancialYearCode(draft.billDate)}${BILL_FY_START_SEQUENCE}`,
    40
  );
  const mutableFields = {
    templateId,
    billNumber: draftBillNumber,
    billDate: clampStr(String(draft.billDate ?? '').trim() || new Date().toISOString().slice(0, 10), 20),
    docTitle: clampStr(
      String(draft.docTitle ?? '').trim() || (docType === 'quote' ? 'QUOTATION' : 'BILL / CASH MEMO'),
      40
    ),
    docType,
    validUntil: docType === 'quote' ? validUntil : '',
    quoteStatus: docType === 'quote' ? quoteStatus : 'draft',
    showHsn,
    customerName: clampStr(draft.customerName, 300),
    customerPhone: clampStr(String(draft.customerPhone ?? '').trim(), 30),
    customerGstin: clampStr(String(draft.customerGstin ?? '').toUpperCase(), 30),
    currencySymbol: clampStr(String(draft.currencySymbol ?? '').trim() || '₹', 5),
    items: normalizedItems,
    subtotal: clampNum(totals.subtotal, 0, 1000000000),
    discountEnabled: Boolean(draft.discountEnabled),
    discountType: draft.discountType === 'percent' ? 'percent' : 'flat',
    discountValue: clampNum(draft.discountValue, 0, 1000000000),
    discountAmount: clampNum(totals.discountAmount, 0, 1000000000),
    gstEnabled: Boolean(draft.gstEnabled),
    gstMode: draft.gstMode === 'IGST' ? 'IGST' : 'CGST_SGST',
    gstRate: clampNum(draft.gstRate, 0, 100),
    gstAmount: clampNum(totals.gstAmount, 0, 1000000000),
    roundOff: clampNum(totals.roundOff, -1, 1),
    grandTotal: clampNum(totals.grandTotal, 0, 1000000000),
    amountInWords: clampStr(totals.amountInWords, 300),
    showWords: Boolean(draft.showWords),
    showSignature: Boolean(draft.showSignature),
    showUpiQr: Boolean(draft.showUpiQr),
    paymentStatus,
    paidAmount: normalizedPaidAmount,
    pageCount,
    notes: clampStr(draft.notes, 300),
    updatedByEmail: normalizedEmail,
    updatedAt: serverTimestamp(),
  };

  let resultingNextSeq = Math.max(BILL_FY_START_SEQUENCE, currentProfile.nextBillNumber || BILL_FY_START_SEQUENCE);
  let storedOwnerId = resolvedUid;
  let storedCreatorEmail = normalizedEmail;
  const currentFyCode = getIndianFinancialYearCode();
  const savedBillFyMatch =
    docType === 'bill'
      ? draftBillNumber.match(new RegExp(`^${firm.billPrefix}${currentFyCode}(\\d+)$`, 'i'))
      : null;
  const savedCurrentFySeq = savedBillFyMatch ? parseInt(savedBillFyMatch[1], 10) : null;

  try {
    if (isNew) {
      await setDoc(billRef, {
        ownerId: resolvedUid,
        workspaceId,
        createdByEmail: normalizedEmail,
        createdAt: serverTimestamp(),
        ...mutableFields,
      });
    } else {
      await runTransaction(db, async (tx) => {
        const existingSnap = await tx.get(billRef);
        if (!existingSnap.exists()) {
          tx.set(billRef, {
            ownerId: resolvedUid,
            workspaceId,
            createdByEmail: normalizedEmail,
            createdAt: serverTimestamp(),
            ...mutableFields,
          });
        } else {
          const ed = existingSnap.data();
          const immutable = resolveImmutableFieldsForHeal(
            ed,
            resolvedUid,
            workspaceId,
            normalizedEmail,
            { includeCreatedAt: true, includeCreatedByEmail: true }
          );
          storedOwnerId = String(immutable.ownerId);
          storedCreatorEmail = String(immutable.createdByEmail);
          if (
            isCleanExistingDoc(ed, workspaceId, BILL_ALLOWED_KEYS, {
              requireCreatedAt: true,
              requireCreatedByEmail: true,
            })
          ) {
            tx.update(billRef, mutableFields);
          } else {
            tx.set(billRef, {
              ...immutable,
              ...mutableFields,
            });
          }
        }
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, billPath);
  }

  // Update the workspace nextBillNumber counter separately so a profile settings
  // issue can never block saving the bill or mask the real failing path.
  if (isNew && docType === 'bill') {
    const profilePath = `workspaces/${workspaceId}/settings/profile`;
    try {
      await runTransaction(db, async (tx) => {
        const profileSnap = await tx.get(profileRef);
        if (profileSnap.exists()) {
          const existingProfile = profileSnap.data();
          const rawExistingSeq = Number(existingProfile.nextBillNumber ?? BILL_FY_START_SEQUENCE);
          const baselineSeq = Number.isFinite(rawExistingSeq)
            ? Math.min(99999999, Math.max(BILL_FY_START_SEQUENCE, Math.floor(rawExistingSeq)))
            : BILL_FY_START_SEQUENCE;
          resultingNextSeq =
            savedCurrentFySeq !== null && Number.isFinite(savedCurrentFySeq)
              ? Math.min(99999999, Math.max(baselineSeq, savedCurrentFySeq + 1))
              : baselineSeq;

          if (
            isExistingProfileValidForFastUpdate(
              existingProfile,
              workspaceId,
              firm.logoId,
              firm.billPrefix
            )
          ) {
            tx.update(profileRef, {
              nextBillNumber: resultingNextSeq,
              updatedByEmail: normalizedEmail,
              updatedAt: serverTimestamp(),
            });
          } else {
            const existingOwner =
              typeof existingProfile.ownerId === 'string' && SAFE_DOC_ID_RE.test(existingProfile.ownerId)
                ? existingProfile.ownerId
                : resolvedUid;
            const healed = parseProfileData(existingProfile, existingOwner, workspaceId);
            const healedPayload = buildProfilePayload(
              workspaceId,
              existingOwner,
              normalizedEmail,
              {
                ...healed,
                logoId: firm.logoId,
                billPrefix: firm.billPrefix,
                padDigits: 3,
                nextBillNumber: resultingNextSeq,
              },
              false
            );
            if (isCleanExistingDoc(existingProfile, workspaceId, PROFILE_ALLOWED_KEYS)) {
              tx.update(profileRef, healedPayload);
            } else {
              tx.set(profileRef, {
                ...healedPayload,
                ...resolveImmutableFieldsForHeal(
                  existingProfile,
                  resolvedUid,
                  workspaceId,
                  normalizedEmail
                ),
              });
            }
          }
        } else {
          resultingNextSeq =
            savedCurrentFySeq !== null && Number.isFinite(savedCurrentFySeq)
              ? Math.min(99999999, Math.max(BILL_FY_START_SEQUENCE, savedCurrentFySeq + 1))
              : BILL_FY_START_SEQUENCE;
          tx.set(
            profileRef,
            buildProfilePayload(
              workspaceId,
              resolvedUid,
              normalizedEmail,
              {
                ...currentProfile,
                logoId: firm.logoId,
                billPrefix: firm.billPrefix,
                padDigits: 3,
                nextBillNumber: resultingNextSeq,
              },
              true
            )
          );
        }
      });
    } catch (profileErr) {
      console.error(`Failed to advance bill sequence at ${profilePath}:`, profileErr);
    }
  }

  const now = Date.now();
  return {
    billId,
    nextBillNumber: resultingNextSeq,
    savedBill: {
      id: billId,
      ownerId: storedOwnerId,
      templateId,
      billNumber: mutableFields.billNumber,
      billDate: mutableFields.billDate,
      docTitle: mutableFields.docTitle,
      docType: mutableFields.docType,
      validUntil: mutableFields.validUntil,
      quoteStatus: mutableFields.quoteStatus,
      showHsn: mutableFields.showHsn,
      customerName: mutableFields.customerName,
      customerPhone: mutableFields.customerPhone,
      customerGstin: mutableFields.customerGstin,
      currencySymbol: mutableFields.currencySymbol,
      items: normalizedItems,
      subtotal: mutableFields.subtotal,
      discountEnabled: mutableFields.discountEnabled,
      discountType: mutableFields.discountType as 'flat' | 'percent',
      discountValue: mutableFields.discountValue,
      discountAmount: mutableFields.discountAmount,
      gstEnabled: mutableFields.gstEnabled,
      gstMode: mutableFields.gstMode as 'CGST_SGST' | 'IGST',
      gstRate: mutableFields.gstRate,
      gstAmount: mutableFields.gstAmount,
      roundOff: mutableFields.roundOff,
      grandTotal: mutableFields.grandTotal,
      amountInWords: mutableFields.amountInWords,
      showWords: mutableFields.showWords,
      showSignature: mutableFields.showSignature,
      showUpiQr: mutableFields.showUpiQr,
      paymentStatus: mutableFields.paymentStatus,
      paidAmount: mutableFields.paidAmount,
      pageCount: mutableFields.pageCount,
      notes: mutableFields.notes,
      createdByEmail: storedCreatorEmail,
      updatedByEmail: normalizedEmail,
      createdAtMs: draft.createdAtMs ?? now,
      updatedAtMs: now,
    },
  };
}

function isBillItemMapValidForRule(it: unknown): boolean {
  if (!it || typeof it !== 'object') return false;
  const item = it as Record<string, unknown>;
  const allowedItemKeys = new Set(['id', 'description', 'hsnCode', 'qty', 'rate', 'amount']);
  if (!Object.keys(item).every((k) => allowedItemKeys.has(k))) return false;
  if (typeof item.id !== 'string' || item.id.length < 1 || item.id.length > 64) return false;
  if (typeof item.description !== 'string' || item.description.length > 300) return false;
  if ('hsnCode' in item && (typeof item.hsnCode !== 'string' || item.hsnCode.length > 20)) return false;
  if (typeof item.qty !== 'string' || item.qty.length > 20) return false;
  if (typeof item.rate !== 'string' || item.rate.length > 20) return false;
  if (
    typeof item.amount !== 'number' ||
    !Number.isFinite(item.amount) ||
    item.amount < 0 ||
    item.amount > 1000000000
  ) {
    return false;
  }
  return true;
}

function isExistingBillValidForPatch(
  bd: Record<string, unknown>,
  workspaceId: FirmWorkspaceId,
  defaultTemplateId: BusinessProfile['templateId']
): boolean {
  if (
    !isCleanExistingDoc(bd, workspaceId, BILL_ALLOWED_KEYS, {
      requireCreatedAt: true,
      requireCreatedByEmail: true,
    })
  ) {
    return false;
  }
  if (typeof bd.templateId !== 'string' || normalizeTemplateId(bd.templateId, defaultTemplateId) !== bd.templateId) {
    return false;
  }
  if (typeof bd.billNumber !== 'string' || bd.billNumber.length < 1 || bd.billNumber.length > 40) return false;
  if (typeof bd.billDate !== 'string' || bd.billDate.length < 1 || bd.billDate.length > 20) return false;
  if (typeof bd.docTitle !== 'string' || bd.docTitle.length < 1 || bd.docTitle.length > 40) return false;
  if ('docType' in bd && bd.docType !== 'bill' && bd.docType !== 'quote') return false;
  if ('validUntil' in bd && (typeof bd.validUntil !== 'string' || bd.validUntil.length > 20)) return false;
  if ('quoteStatus' in bd && bd.quoteStatus !== 'draft' && bd.quoteStatus !== 'sent' && bd.quoteStatus !== 'accepted') {
    return false;
  }
  if ('showHsn' in bd && typeof bd.showHsn !== 'boolean') return false;
  if (typeof bd.customerName !== 'string' || bd.customerName.length > 300) return false;
  if ('customerPhone' in bd && (typeof bd.customerPhone !== 'string' || bd.customerPhone.length > 30)) return false;
  if (typeof bd.customerGstin !== 'string' || bd.customerGstin.length > 30) return false;
  if (typeof bd.currencySymbol !== 'string' || bd.currencySymbol.length < 1 || bd.currencySymbol.length > 5) {
    return false;
  }
  if (!Array.isArray(bd.items) || bd.items.length > 100) return false;
  if (bd.items.length > 0) {
    if (!isBillItemMapValidForRule(bd.items[0]) || !isBillItemMapValidForRule(bd.items[bd.items.length - 1])) {
      return false;
    }
  }
  const isNonNeg = (v: unknown, max: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  if (!isNonNeg(bd.subtotal, 1000000000)) return false;
  if (typeof bd.discountEnabled !== 'boolean') return false;
  if (bd.discountType !== 'flat' && bd.discountType !== 'percent') return false;
  if (!isNonNeg(bd.discountValue, 1000000000) || !isNonNeg(bd.discountAmount, 1000000000)) return false;
  if (typeof bd.gstEnabled !== 'boolean') return false;
  if (bd.gstMode !== 'CGST_SGST' && bd.gstMode !== 'IGST') return false;
  if (!isNonNeg(bd.gstRate, 100) || !isNonNeg(bd.gstAmount, 1000000000)) return false;
  if (typeof bd.roundOff !== 'number' || !Number.isFinite(bd.roundOff) || bd.roundOff < -1 || bd.roundOff > 1) {
    return false;
  }
  if (!isNonNeg(bd.grandTotal, 1000000000)) return false;
  if (typeof bd.amountInWords !== 'string' || bd.amountInWords.length > 300) return false;
  if (typeof bd.showWords !== 'boolean' || typeof bd.showSignature !== 'boolean') return false;
  if ('showUpiQr' in bd && typeof bd.showUpiQr !== 'boolean') return false;
  if ('paymentStatus' in bd && bd.paymentStatus !== 'paid' && bd.paymentStatus !== 'unpaid' && bd.paymentStatus !== 'partial') {
    return false;
  }
  if ('paidAmount' in bd && !isNonNeg(bd.paidAmount, 1000000000)) return false;
  if (
    typeof bd.pageCount !== 'number' ||
    !Number.isInteger(bd.pageCount) ||
    bd.pageCount < 1 ||
    bd.pageCount > 20
  ) {
    return false;
  }
  if (typeof bd.notes !== 'string' || bd.notes.length > 300) return false;
  if (typeof bd.updatedByEmail !== 'string' || bd.updatedByEmail.length < 1 || bd.updatedByEmail.length > 120) {
    return false;
  }
  if (!(bd.updatedAt instanceof Timestamp)) return false;
  return true;
}

function applyBillPatchInTx(
  tx: Transaction,
  billRef: ReturnType<typeof doc>,
  bd: Record<string, unknown>,
  patch: Record<string, unknown>,
  workspaceId: FirmWorkspaceId,
  actorUid: string,
  actorEmail: string
): void {
  const firm = getFirmConfig(workspaceId);
  if (isExistingBillValidForPatch(bd, workspaceId, firm.defaultTemplateId)) {
    tx.update(billRef, patch);
    return;
  }

  const normalizedEmail = resolveActorEmail(actorEmail);
  const resolvedUid = resolveActorUid(actorUid);
  const immutable = resolveImmutableFieldsForHeal(bd, resolvedUid, workspaceId, normalizedEmail, {
    includeCreatedAt: true,
    includeCreatedByEmail: true,
  });
  const mapped = mapBillDoc(
    billRef.id,
    bd,
    resolvedUid,
    normalizedEmail,
    firm.defaultTemplateId
  );
  const safeBillDate =
    clampStr(String(mapped.billDate ?? '').trim() || new Date().toISOString().slice(0, 10), 20);
  const safeBillNumber = clampStr(
    String(mapped.billNumber ?? '').trim() ||
      `${firm.billPrefix}${mapped.docType === 'quote' ? 'Q' : ''}${getIndianFinancialYearCode(safeBillDate)}${BILL_FY_START_SEQUENCE}`,
    40
  );
  const safeItems = (mapped.items || []).slice(0, 100).map((it, idx) => ({
    id:
      clampStr(String(it.id || `row_${idx}`).replace(/[^a-zA-Z0-9_\-]/g, '_'), 64) ||
      `row_${idx}`,
    description: clampStr(it.description || '', 300),
    hsnCode: clampStr(String(it.hsnCode ?? '').trim().toUpperCase(), 20),
    qty: clampStr(String(it.qty ?? ''), 20),
    rate: clampStr(String(it.rate ?? ''), 20),
    amount: clampNum(it.amount, 0, 1000000000),
  }));

  tx.set(billRef, {
    ...immutable,
    templateId: mapped.templateId,
    billNumber: safeBillNumber,
    billDate: safeBillDate,
    docTitle: clampStr(
      String(mapped.docTitle ?? '').trim() ||
        (mapped.docType === 'quote' ? 'QUOTATION' : 'BILL / CASH MEMO'),
      40
    ),
    docType: mapped.docType,
    validUntil: mapped.docType === 'quote' ? clampStr(mapped.validUntil || '', 20) : '',
    quoteStatus: mapped.docType === 'quote' ? mapped.quoteStatus : 'draft',
    showHsn: Boolean(mapped.showHsn),
    customerName: clampStr(mapped.customerName || '', 300),
    customerPhone: clampStr(mapped.customerPhone || '', 30),
    customerGstin: clampStr(String(mapped.customerGstin || '').toUpperCase(), 30),
    currencySymbol: clampStr(String(mapped.currencySymbol ?? '').trim() || '₹', 5),
    items: safeItems,
    subtotal: clampNum(mapped.subtotal, 0, 1000000000),
    discountEnabled: Boolean(mapped.discountEnabled),
    discountType: mapped.discountType === 'percent' ? 'percent' : 'flat',
    discountValue: clampNum(mapped.discountValue, 0, 1000000000),
    discountAmount: clampNum(mapped.discountAmount, 0, 1000000000),
    gstEnabled: Boolean(mapped.gstEnabled),
    gstMode: mapped.gstMode === 'IGST' ? 'IGST' : 'CGST_SGST',
    gstRate: clampNum(mapped.gstRate, 0, 100),
    gstAmount: clampNum(mapped.gstAmount, 0, 1000000000),
    roundOff: clampNum(mapped.roundOff, -1, 1),
    grandTotal: clampNum(mapped.grandTotal, 0, 1000000000),
    amountInWords: clampStr(mapped.amountInWords || '', 300),
    showWords: Boolean(mapped.showWords),
    showSignature: Boolean(mapped.showSignature),
    showUpiQr: Boolean(mapped.showUpiQr),
    paymentStatus: mapped.paymentStatus,
    paidAmount: clampNum(mapped.paidAmount, 0, 1000000000),
    pageCount: Math.max(1, Math.min(20, Math.round(mapped.pageCount || 1))),
    notes: clampStr(mapped.notes || '', 300),
    ...patch,
  });
}

export async function updateBillPaymentStatus(
  billId: string,
  actorEmail: string,
  paymentStatus: PaymentStatus,
  paidAmount: number,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeDocId(billId, 'bill');
  const path = `workspaces/${workspaceId}/bills/${safeId}`;
  const ref = doc(db, 'workspaces', workspaceId, 'bills', safeId);
  const resolvedUid = resolveActorUid('');
  const normalizedEmail = resolveActorEmail(actorEmail);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Bill not found.');
      }
      applyBillPatchInTx(
        tx,
        ref,
        snap.data(),
        {
          paymentStatus,
          paidAmount: clampNum(paidAmount, 0, 1000000000),
          updatedByEmail: normalizedEmail,
          updatedAt: serverTimestamp(),
        },
        workspaceId,
        resolvedUid,
        normalizedEmail
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateQuoteStatus(
  billId: string,
  actorEmail: string,
  quoteStatus: QuoteStatus,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeDocId(billId, 'bill');
  const path = `workspaces/${workspaceId}/bills/${safeId}`;
  const ref = doc(db, 'workspaces', workspaceId, 'bills', safeId);
  const resolvedUid = resolveActorUid('');
  const normalizedEmail = resolveActorEmail(actorEmail);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Quote not found.');
      }
      applyBillPatchInTx(
        tx,
        ref,
        snap.data(),
        {
          quoteStatus,
          updatedByEmail: normalizedEmail,
          updatedAt: serverTimestamp(),
        },
        workspaceId,
        resolvedUid,
        normalizedEmail
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedBill(
  billId: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeDocId(billId, 'bill');
  const path = `workspaces/${workspaceId}/bills/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'bills', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspaceCustomer(
  uid: string,
  actorEmail: string,
  customer: { id?: string; name: string; phone: string; gstin: string },
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<SavedCustomer> {
  const isNew = !customer.id;
  const normalizedEmail = resolveActorEmail(actorEmail);
  const resolvedUid = resolveActorUid(uid);
  const customerId = sanitizeDocId(customer.id || '', 'cust');
  const path = `workspaces/${workspaceId}/customers/${customerId}`;
  const ref = doc(db, 'workspaces', workspaceId, 'customers', customerId);
  const cleanName = clampStr(customer.name.trim(), 300);
  const cleanPhone = clampStr(customer.phone.trim(), 30);
  const cleanGstin = clampStr(customer.gstin.trim().toUpperCase(), 30);
  if (!cleanName) {
    throw new Error('Customer name is required.');
  }

  let storedOwner = resolvedUid;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const mutableCustomer = {
        name: cleanName,
        phone: cleanPhone,
        gstin: cleanGstin,
        updatedByEmail: normalizedEmail,
        updatedAt: serverTimestamp(),
      };
      if (!snap.exists()) {
        tx.set(ref, {
          ownerId: resolvedUid,
          workspaceId,
          ...mutableCustomer,
          createdAt: serverTimestamp(),
        });
      } else {
        const ed = snap.data();
        const immutable = resolveImmutableFieldsForHeal(ed, resolvedUid, workspaceId, normalizedEmail);
        storedOwner = String(immutable.ownerId);
        if (isCleanExistingDoc(ed, workspaceId, CUSTOMER_ALLOWED_KEYS)) {
          tx.update(ref, mutableCustomer);
        } else {
          tx.set(ref, {
            ...immutable,
            ...mutableCustomer,
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }

  const now = Date.now();
  return {
    id: customerId,
    ownerId: storedOwner,
    name: cleanName,
    phone: cleanPhone,
    gstin: cleanGstin,
    updatedByEmail: actorEmail,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function deleteWorkspaceCustomer(
  customerId: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeDocId(customerId, 'cust');
  const path = `workspaces/${workspaceId}/customers/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'customers', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspacePreset(
  uid: string,
  actorEmail: string,
  preset: { id?: string; description: string; defaultQty: string; defaultRate: string },
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<ServicePreset> {
  const isNew = !preset.id;
  const normalizedEmail = resolveActorEmail(actorEmail);
  const resolvedUid = resolveActorUid(uid);
  const presetId = sanitizeDocId(preset.id || '', 'preset');
  const path = `workspaces/${workspaceId}/presets/${presetId}`;
  const ref = doc(db, 'workspaces', workspaceId, 'presets', presetId);
  const cleanDescription = clampStr(preset.description.trim(), 300);
  const cleanQty = clampStr(preset.defaultQty.trim(), 20);
  const cleanRate = clampStr(preset.defaultRate.trim(), 20);
  if (!cleanDescription) {
    throw new Error('Preset description is required.');
  }

  let storedOwner = resolvedUid;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const mutablePreset = {
        description: cleanDescription,
        defaultQty: cleanQty,
        defaultRate: cleanRate,
        updatedByEmail: normalizedEmail,
        updatedAt: serverTimestamp(),
      };
      if (!snap.exists()) {
        tx.set(ref, {
          ownerId: resolvedUid,
          workspaceId,
          ...mutablePreset,
          createdAt: serverTimestamp(),
        });
      } else {
        const ed = snap.data();
        const immutable = resolveImmutableFieldsForHeal(ed, resolvedUid, workspaceId, normalizedEmail);
        storedOwner = String(immutable.ownerId);
        if (isCleanExistingDoc(ed, workspaceId, PRESET_ALLOWED_KEYS)) {
          tx.update(ref, mutablePreset);
        } else {
          tx.set(ref, {
            ...immutable,
            ...mutablePreset,
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }

  const now = Date.now();
  return {
    id: presetId,
    ownerId: storedOwner,
    description: cleanDescription,
    defaultQty: cleanQty,
    defaultRate: cleanRate,
    updatedByEmail: actorEmail,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function deleteWorkspacePreset(
  presetId: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeDocId(presetId, 'preset');
  const path = `workspaces/${workspaceId}/presets/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'presets', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function normalizePaymentMode(val: unknown): PaymentMode {
  if (
    val === 'cash' ||
    val === 'upi' ||
    val === 'bank_transfer' ||
    val === 'cheque' ||
    val === 'card'
  ) {
    return val;
  }
  return 'cash';
}

function mapReceiptDoc(
  id: string,
  d: Record<string, unknown>,
  fallbackUid: string,
  fallbackEmail: string,
  defaultTemplateId: BusinessProfile['templateId']
): SavedReceipt {
  return {
    id,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackUid,
    workspaceId: typeof d.workspaceId === 'string' ? (d.workspaceId as FirmWorkspaceId) : 'primary',
    templateId: normalizeTemplateId(d.templateId, defaultTemplateId),
    receiptNumber: String(d.receiptNumber ?? ''),
    receiptDate: String(d.receiptDate ?? ''),
    currencySymbol: String(d.currencySymbol ?? '₹'),
    receivedFrom: String(d.receivedFrom ?? ''),
    customerPhone: String(d.customerPhone ?? ''),
    customerGstin: String(d.customerGstin ?? ''),
    amountReceived: clampNum(Number(d.amountReceived ?? 0), 0, 1000000000),
    amountInWords: String(d.amountInWords ?? ''),
    paymentMode: normalizePaymentMode(d.paymentMode),
    referenceNo: String(d.referenceNo ?? ''),
    instrumentDate: String(d.instrumentDate ?? ''),
    paymentFor: String(d.paymentFor ?? ''),
    notes: String(d.notes ?? ''),
    linkedBillId: String(d.linkedBillId ?? ''),
    linkedBillNumber: String(d.linkedBillNumber ?? ''),
    linkedBillTotal: clampNum(Number(d.linkedBillTotal ?? 0), 0, 1000000000),
    balanceAfterPayment: clampNum(Number(d.balanceAfterPayment ?? 0), 0, 1000000000),
    showStamp: d.showStamp !== false,
    createdByEmail: typeof d.createdByEmail === 'string' ? d.createdByEmail : fallbackEmail,
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : fallbackEmail,
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export async function saveWorkspaceReceipt(
  uid: string,
  actorEmail: string,
  draft: ReceiptDraft,
  profile: BusinessProfile,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID,
  syncLinkedBill = false
): Promise<{
  savedReceipt: SavedReceipt;
  updatedBillPayment?: { billId: string; paymentStatus: PaymentStatus; paidAmount: number };
  updatedBillPayments: { billId: string; paymentStatus: PaymentStatus; paidAmount: number }[];
}> {
  const firm = getFirmConfig(workspaceId);
  const resolvedUid = resolveActorUid(uid);
  const normalizedEmail = resolveActorEmail(actorEmail);
  const isNew = !draft.id;
  const receiptId = sanitizeDocId(draft.id || '', 'rcpt');
  const receiptPath = `workspaces/${workspaceId}/receipts/${receiptId}`;
  const receiptRef = doc(db, 'workspaces', workspaceId, 'receipts', receiptId);

  const amountReceived = round2(clampNum(draft.amountReceived, 0, 1000000000));
  if (amountReceived <= 0) {
    throw new Error('Receipt amount must be greater than 0.');
  }
  const cleanReceivedFrom = clampStr(draft.receivedFrom.trim(), 300);
  if (!cleanReceivedFrom) {
    throw new Error('Customer / payer name is required.');
  }
  const cleanReceiptNumber = clampStr(draft.receiptNumber.trim(), 40);
  if (!cleanReceiptNumber) {
    throw new Error('Receipt number is required.');
  }

  const linkedBillId = draft.linkedBillId ? sanitizeDocId(draft.linkedBillId, 'bill') : '';
  const linkedBillTotal = round2(clampNum(draft.linkedBillTotal || 0, 0, 1000000000));
  const computedBalance =
    linkedBillTotal > 0 ? round2(Math.max(0, clampNum(draft.balanceAfterPayment, 0, 1000000000))) : 0;

  const templateId = normalizeTemplateId(draft.templateId, profile.templateId || firm.defaultTemplateId);
  const amountInWords = clampStr(amountToIndianWords(amountReceived), 300);

  const mutableFields = {
    templateId,
    receiptNumber: cleanReceiptNumber,
    receiptDate: clampStr(draft.receiptDate.trim() || new Date().toISOString().slice(0, 10), 20),
    currencySymbol: clampStr(String(draft.currencySymbol || profile.currencySymbol || '₹').trim() || '₹', 5),
    receivedFrom: cleanReceivedFrom,
    customerPhone: clampStr(draft.customerPhone.trim(), 30),
    customerGstin: clampStr(draft.customerGstin.trim().toUpperCase(), 30),
    amountReceived,
    amountInWords,
    paymentMode: normalizePaymentMode(draft.paymentMode),
    referenceNo: clampStr(draft.referenceNo.trim(), 80),
    instrumentDate: clampStr(draft.instrumentDate.trim(), 20),
    paymentFor: clampStr(draft.paymentFor.trim(), 240),
    notes: clampStr(draft.notes.trim(), 240),
    linkedBillId: clampStr(linkedBillId, 128),
    linkedBillNumber: clampStr(draft.linkedBillNumber.trim(), 40),
    linkedBillTotal,
    balanceAfterPayment: computedBalance,
    showStamp: draft.showStamp !== false,
    updatedByEmail: normalizedEmail,
    updatedAt: serverTimestamp(),
  };

  let storedOwnerId = resolvedUid;
  let storedCreatorEmail = normalizedEmail;
  let updatedBillPayment: { billId: string; paymentStatus: PaymentStatus; paidAmount: number } | undefined;
  const updatedBillPayments: { billId: string; paymentStatus: PaymentStatus; paidAmount: number }[] = [];

  try {
    await runTransaction(db, async (tx) => {
      // Read phase: fetch all docs before issuing any writes
      const existingSnap = await tx.get(receiptRef);
      const isEditing = existingSnap.exists();
      const prevData = isEditing ? existingSnap.data() : null;
      const prevLinkedBillId =
        prevData && typeof prevData.linkedBillId === 'string' && prevData.linkedBillId.trim()
          ? sanitizeDocId(prevData.linkedBillId.trim(), 'bill')
          : '';
      const prevReceiptAmount = prevData
        ? round2(Math.max(0, Number(prevData.amountReceived ?? 0)))
        : 0;

      const targetBillId = syncLinkedBill && linkedBillId ? linkedBillId : '';
      const billRef = targetBillId
        ? doc(db, 'workspaces', workspaceId, 'bills', targetBillId)
        : null;
      const prevBillRef =
        isEditing && prevLinkedBillId && prevLinkedBillId !== linkedBillId
          ? doc(db, 'workspaces', workspaceId, 'bills', prevLinkedBillId)
          : null;

      const billSnap = billRef ? await tx.get(billRef) : null;
      const prevBillSnap = prevBillRef ? await tx.get(prevBillRef) : null;

      // Write phase
      if (!isEditing) {
        tx.set(receiptRef, {
          ownerId: resolvedUid,
          workspaceId,
          createdByEmail: normalizedEmail,
          createdAt: serverTimestamp(),
          ...mutableFields,
        });
      } else if (prevData) {
        const immutable = resolveImmutableFieldsForHeal(
          prevData,
          resolvedUid,
          workspaceId,
          normalizedEmail,
          { includeCreatedAt: true, includeCreatedByEmail: true }
        );
        storedOwnerId = String(immutable.ownerId);
        storedCreatorEmail = String(immutable.createdByEmail);
        if (
          isCleanExistingDoc(prevData, workspaceId, RECEIPT_ALLOWED_KEYS, {
            requireCreatedAt: true,
            requireCreatedByEmail: true,
          })
        ) {
          tx.update(receiptRef, mutableFields);
        } else {
          tx.set(receiptRef, {
            ...immutable,
            ...mutableFields,
          });
        }
      }

      // If editing and the previous linked bill was unlinked or swapped, revert its paidAmount
      if (prevBillRef && prevBillSnap && prevBillSnap.exists() && prevReceiptAmount > 0) {
        const pbd = prevBillSnap.data();
        const prevBillTotal = round2(Math.max(0, Number(pbd.grandTotal ?? 0)));
        const prevBillPaid =
          pbd.paymentStatus === 'paid'
            ? prevBillTotal
            : pbd.paymentStatus === 'partial'
            ? Math.max(0, Number(pbd.paidAmount ?? 0))
            : 0;
        const revertedPaid = round2(Math.max(0, prevBillPaid - prevReceiptAmount));
        const revertedStatus: PaymentStatus =
          prevBillTotal > 0 && revertedPaid >= prevBillTotal - 0.01
            ? 'paid'
            : revertedPaid > 0
            ? 'partial'
            : 'unpaid';

        applyBillPatchInTx(
          tx,
          prevBillRef,
          pbd,
          {
            paymentStatus: revertedStatus,
            paidAmount: clampNum(revertedPaid, 0, 1000000000),
            updatedByEmail: normalizedEmail,
            updatedAt: serverTimestamp(),
          },
          workspaceId,
          resolvedUid,
          normalizedEmail
        );
        updatedBillPayments.push({
          billId: prevLinkedBillId,
          paymentStatus: revertedStatus,
          paidAmount: revertedPaid,
        });
      }

      // Update the newly/currently linked bill
      if (billRef && billSnap && billSnap.exists()) {
        const bd = billSnap.data();
        const billGrandTotal = round2(Math.max(0, Number(bd.grandTotal ?? linkedBillTotal)));
        const existingPaid =
          bd.paymentStatus === 'paid'
            ? billGrandTotal
            : bd.paymentStatus === 'partial'
            ? Math.max(0, Number(bd.paidAmount ?? 0))
            : 0;
        const sameBillEdit = isEditing && prevLinkedBillId === targetBillId;
        const nextPaidRaw = sameBillEdit
          ? Math.max(0, existingPaid - prevReceiptAmount + amountReceived)
          : existingPaid + amountReceived;
        const nextPaid = round2(Math.min(billGrandTotal || nextPaidRaw, nextPaidRaw));
        const nextStatus: PaymentStatus =
          billGrandTotal > 0 && nextPaid >= billGrandTotal - 0.01
            ? 'paid'
            : nextPaid > 0
            ? 'partial'
            : 'unpaid';

        applyBillPatchInTx(
          tx,
          billRef,
          bd,
          {
            paymentStatus: nextStatus,
            paidAmount: clampNum(nextPaid, 0, 1000000000),
            updatedByEmail: normalizedEmail,
            updatedAt: serverTimestamp(),
          },
          workspaceId,
          resolvedUid,
          normalizedEmail
        );
        updatedBillPayment = {
          billId: targetBillId,
          paymentStatus: nextStatus,
          paidAmount: nextPaid,
        };
        updatedBillPayments.push(updatedBillPayment);
      }
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, receiptPath);
  }

  const now = Date.now();
  return {
    savedReceipt: {
      id: receiptId,
      ownerId: storedOwnerId,
      workspaceId,
      templateId,
      receiptNumber: mutableFields.receiptNumber,
      receiptDate: mutableFields.receiptDate,
      currencySymbol: mutableFields.currencySymbol,
      receivedFrom: mutableFields.receivedFrom,
      customerPhone: mutableFields.customerPhone,
      customerGstin: mutableFields.customerGstin,
      amountReceived: mutableFields.amountReceived,
      amountInWords: mutableFields.amountInWords,
      paymentMode: mutableFields.paymentMode,
      referenceNo: mutableFields.referenceNo,
      instrumentDate: mutableFields.instrumentDate,
      paymentFor: mutableFields.paymentFor,
      notes: mutableFields.notes,
      linkedBillId: mutableFields.linkedBillId,
      linkedBillNumber: mutableFields.linkedBillNumber,
      linkedBillTotal: mutableFields.linkedBillTotal,
      balanceAfterPayment: mutableFields.balanceAfterPayment,
      showStamp: mutableFields.showStamp,
      createdByEmail: storedCreatorEmail,
      updatedByEmail: normalizedEmail,
      createdAtMs: draft.createdAtMs ?? now,
      updatedAtMs: now,
    },
    updatedBillPayment,
    updatedBillPayments,
  };
}

export async function deleteWorkspaceReceipt(
  receiptId: string,
  actorEmail: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<{
  updatedBillPayment?: { billId: string; paymentStatus: PaymentStatus; paidAmount: number };
}> {
  const safeReceiptId = sanitizeDocId(receiptId, 'rcpt');
  const path = `workspaces/${workspaceId}/receipts/${safeReceiptId}`;
  const receiptRef = doc(db, 'workspaces', workspaceId, 'receipts', safeReceiptId);
  const normalizedEmail = resolveActorEmail(actorEmail);
  let updatedBillPayment: { billId: string; paymentStatus: PaymentStatus; paidAmount: number } | undefined;

  try {
    await runTransaction(db, async (tx) => {
      const receiptSnap = await tx.get(receiptRef);
      if (!receiptSnap.exists()) return;

      const rd = receiptSnap.data();
      const rawLinkedBillId = typeof rd.linkedBillId === 'string' ? rd.linkedBillId.trim() : '';
      const linkedBillId =
        rawLinkedBillId && /^[a-zA-Z0-9_\-]{1,128}$/.test(rawLinkedBillId) ? rawLinkedBillId : '';
      const receiptAmount = round2(Math.max(0, Number(rd.amountReceived ?? 0)));

      let billRef = null;
      let billSnap = null;
      if (linkedBillId) {
        billRef = doc(db, 'workspaces', workspaceId, 'bills', linkedBillId);
        billSnap = await tx.get(billRef);
      }

      tx.delete(receiptRef);

      if (billRef && billSnap && billSnap.exists()) {
        const bd = billSnap.data();
        const billGrandTotal = round2(Math.max(0, Number(bd.grandTotal ?? 0)));
        const existingPaid =
          bd.paymentStatus === 'paid'
            ? billGrandTotal
            : bd.paymentStatus === 'partial'
            ? round2(Math.max(0, Number(bd.paidAmount ?? 0)))
            : 0;
        const nextPaid = round2(Math.max(0, existingPaid - receiptAmount));
        const nextStatus: PaymentStatus =
          billGrandTotal > 0 && nextPaid >= billGrandTotal - 0.01
            ? 'paid'
            : nextPaid > 0
            ? 'partial'
            : 'unpaid';

        applyBillPatchInTx(
          tx,
          billRef,
          bd,
          {
            paymentStatus: nextStatus,
            paidAmount: clampNum(nextPaid, 0, 1000000000),
            updatedByEmail: normalizedEmail,
            updatedAt: serverTimestamp(),
          },
          workspaceId,
          resolveActorUid(''),
          normalizedEmail
        );
        updatedBillPayment = {
          billId: linkedBillId,
          paymentStatus: nextStatus,
          paidAmount: nextPaid,
        };
      }
    });
    return { updatedBillPayment };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface FirmOverviewSummary {
  firmId: FirmWorkspaceId;
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  billCount: number;
  quoteCount: number;
  receiptCount: number;
  receiptsTotal: number;
  cashTotal: number;
  upiTotal: number;
  bankTotal: number;
  otherTotal: number;
  monthBilled: number;
  monthCollected: number;
  gstCollected: number;
}

export async function loadFirmOverviewSummary(
  workspaceId: FirmWorkspaceId,
  monthKey: string
): Promise<FirmOverviewSummary> {
  const billsPath = `workspaces/${workspaceId}/bills`;
  let billsSnap;
  let receiptsSnap;
  try {
    [billsSnap, receiptsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'bills'),
          where('workspaceId', '==', workspaceId),
          limit(500)
        )
      ),
      getDocs(
        query(
          collection(db, 'workspaces', workspaceId, 'receipts'),
          where('workspaceId', '==', workspaceId),
          limit(500)
        )
      ),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, billsPath);
  }

  let totalBilled = 0;
  let totalCollected = 0;
  let billCount = 0;
  let quoteCount = 0;
  let monthBilled = 0;
  let monthCollected = 0;
  let gstCollected = 0;

  for (const snap of billsSnap.docs) {
    const d = snap.data();
    if (d.docType === 'quote') {
      quoteCount += 1;
      continue;
    }
    const grand = round2(Math.max(0, Number(d.grandTotal ?? 0)));
    const st = normalizePaymentStatus(d.paymentStatus);
    const paid =
      st === 'paid' ? grand : st === 'partial' ? Math.min(grand, Math.max(0, Number(d.paidAmount ?? 0))) : 0;
    totalBilled = round2(totalBilled + grand);
    totalCollected = round2(totalCollected + paid);
    gstCollected = round2(gstCollected + (d.gstEnabled ? Number(d.gstAmount ?? 0) : 0));
    billCount += 1;
    if (String(d.billDate ?? '').startsWith(monthKey)) {
      monthBilled = round2(monthBilled + grand);
      monthCollected = round2(monthCollected + paid);
    }
  }

  let receiptsTotal = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let bankTotal = 0;
  let otherTotal = 0;

  for (const snap of receiptsSnap.docs) {
    const d = snap.data();
    const amt = round2(Math.max(0, Number(d.amountReceived ?? 0)));
    receiptsTotal = round2(receiptsTotal + amt);
    const mode = normalizePaymentMode(d.paymentMode);
    if (mode === 'cash') cashTotal = round2(cashTotal + amt);
    else if (mode === 'upi') upiTotal = round2(upiTotal + amt);
    else if (mode === 'bank_transfer') bankTotal = round2(bankTotal + amt);
    else otherTotal = round2(otherTotal + amt);
  }

  return {
    firmId: workspaceId,
    totalBilled,
    totalCollected,
    totalPending: round2(Math.max(0, totalBilled - totalCollected)),
    billCount,
    quoteCount,
    receiptCount: receiptsSnap.docs.length,
    receiptsTotal,
    cashTotal,
    upiTotal,
    bankTotal,
    otherTotal,
    monthBilled,
    monthCollected,
    gstCollected,
  };
}

const VALID_CARD_TEMPLATES: BusinessCardTemplateId[] = [
  'executive-split',
  'midnight-corporate',
  'photo-showcase',
  'minimal-studio',
  'architectural-banner',
  'signature-ribbon',
  'aurora-luxe',
  'sunset-ember',
  'oceanic-silk',
  'emerald-noir',
  'rose-gold-velvet',
  'frost-prism',
  'champagne-noir',
  'marble-atelier',
  'royal-sapphire',
  'terracotta-editorial',
  'cyber-carbon',
  'nordic-mono',
];

const SAFE_CARD_IMAGE_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function normalizeCardTemplateId(val: unknown): BusinessCardTemplateId {
  return typeof val === 'string' && VALID_CARD_TEMPLATES.includes(val as BusinessCardTemplateId)
    ? (val as BusinessCardTemplateId)
    : 'executive-split';
}

function sanitizeCardDataUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  if (val.length === 0 || val.length > 95000) return '';
  return SAFE_CARD_IMAGE_URL_RE.test(val) ? val : '';
}

function sanitizeAccentColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
    return val.trim().toUpperCase();
  }
  return HEX_COLOR_RE.test(fallback) ? fallback.toUpperCase() : '#0F2D5E';
}

function mapBusinessCardDoc(
  id: string,
  d: Record<string, unknown>,
  fallbackUid: string,
  workspaceId: FirmWorkspaceId,
  fallbackEmail: string
): SavedBusinessCard {
  const firm = getFirmConfig(workspaceId);
  const rawServices = Array.isArray(d.services) ? d.services : [];
  const services = rawServices
    .slice(0, 6)
    .map((s) => clampStr(String(s ?? ''), 80))
    .filter((s) => s.length > 0);

  return {
    id,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackUid,
    workspaceId,
    label: clampStr(String(d.label ?? `${firm.shortName} Card`), 80) || `${firm.shortName} Card`,
    templateId: normalizeCardTemplateId(d.templateId),
    accentColor: sanitizeAccentColor(d.accentColor, firm.accentHex),
    businessName: clampStr(String(d.businessName ?? firm.upperName), 100) || firm.upperName,
    tagline: (() => {
      const raw = clampStr(String(d.tagline ?? ''), 120);
      return isLegacyDefaultTagline(workspaceId, raw) ? firm.tagline : raw;
    })(),
    proprietorName: clampStr(String(d.proprietorName ?? ''), 100),
    roleTitle: clampStr(String(d.roleTitle ?? ''), 60),
    phone: clampStr(String(d.phone ?? ''), 40),
    altPhone: clampStr(String(d.altPhone ?? ''), 40),
    email: clampStr(String(d.email ?? ''), 120),
    website: clampStr(String(d.website ?? ''), 120),
    address: clampStr(String(d.address ?? ''), 240),
    gstin: clampStr(String(d.gstin ?? ''), 30),
    services,
    cardSideMode: d.cardSideMode === 'front-only' ? 'front-only' : 'front-back',
    showLogo: d.showLogo !== false,
    showQr: d.showQr !== false,
    showPhotos: d.showPhotos !== false,
    useCustomPhoto: Boolean(d.useCustomPhoto),
    customPhotoDataUrl: sanitizeCardDataUrl(d.customPhotoDataUrl),
    customLogoDataUrl: sanitizeCardDataUrl(d.customLogoDataUrl),
    backHeading: clampStr(String(d.backHeading ?? 'Our Services'), 60),
    styleConfig: normalizeCardStyleConfig(d.styleConfig as Partial<CardStyleConfig> | undefined),
    createdByEmail: typeof d.createdByEmail === 'string' ? d.createdByEmail : fallbackEmail,
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : fallbackEmail,
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export async function saveWorkspaceBusinessCard(
  uid: string,
  actorEmail: string,
  draft: BusinessCardDraft,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<SavedBusinessCard> {
  const firm = getFirmConfig(workspaceId);
  const resolvedUid = resolveActorUid(uid);
  const normalizedEmail = resolveActorEmail(actorEmail);
  const isNew = !draft.id;
  const cardId = sanitizeDocId(draft.id || '', 'card');
  const cardPath = `workspaces/${workspaceId}/businessCards/${cardId}`;
  const cardRef = doc(db, 'workspaces', workspaceId, 'businessCards', cardId);

  const businessName = clampStr(draft.businessName.trim(), 100);
  if (!businessName) {
    throw new Error('Business name is required.');
  }
  const label = clampStr(draft.label.trim() || `${businessName} Card`, 80);
  const services = (draft.services || [])
    .map((s) => clampStr(String(s ?? '').trim(), 80))
    .filter(Boolean)
    .slice(0, 6);

  const mutableFields = {
    label,
    templateId: normalizeCardTemplateId(draft.templateId),
    accentColor: sanitizeAccentColor(draft.accentColor, firm.accentHex),
    businessName,
    tagline: clampStr(draft.tagline.trim(), 120),
    proprietorName: clampStr(draft.proprietorName.trim(), 100),
    roleTitle: clampStr(draft.roleTitle.trim(), 60),
    phone: clampStr(draft.phone.trim(), 40),
    altPhone: clampStr(draft.altPhone.trim(), 40),
    email: clampStr(draft.email.trim(), 120),
    website: clampStr(draft.website.trim(), 120),
    address: clampStr(joinAddressLines(...splitAddressLines(draft.address), { trimEmpty: true }), 240),
    gstin: clampStr(draft.gstin.trim().toUpperCase(), 30),
    services,
    cardSideMode: (draft.cardSideMode === 'front-only' ? 'front-only' : 'front-back') as CardLayoutMode,
    showLogo: draft.showLogo !== false,
    showQr: draft.showQr !== false,
    showPhotos: draft.showPhotos !== false,
    useCustomPhoto: Boolean(draft.useCustomPhoto),
    customPhotoDataUrl: sanitizeCardDataUrl(draft.customPhotoDataUrl),
    customLogoDataUrl: sanitizeCardDataUrl(draft.customLogoDataUrl),
    backHeading: clampStr(draft.backHeading.trim() || 'Our Services', 60),
    styleConfig: normalizeCardStyleConfig(draft.styleConfig),
    updatedByEmail: normalizedEmail,
    updatedAt: serverTimestamp(),
  };

  let storedOwnerId = resolvedUid;
  let storedCreatorEmail = normalizedEmail;
  let storedCreatedAtMs = draft.createdAtMs || Date.now();

  try {
    await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(cardRef);
      if (!existingSnap.exists()) {
        tx.set(cardRef, {
          ownerId: resolvedUid,
          workspaceId,
          createdByEmail: normalizedEmail,
          createdAt: serverTimestamp(),
          ...mutableFields,
        });
      } else {
        const ed = existingSnap.data();
        const immutable = resolveImmutableFieldsForHeal(
          ed,
          resolvedUid,
          workspaceId,
          normalizedEmail,
          { includeCreatedAt: true, includeCreatedByEmail: true }
        );
        storedOwnerId = String(immutable.ownerId);
        storedCreatorEmail = String(immutable.createdByEmail);
        storedCreatedAtMs = toMillis(ed.createdAt) || storedCreatedAtMs;
        if (
          isCleanExistingDoc(ed, workspaceId, CARD_ALLOWED_KEYS, {
            requireCreatedAt: true,
            requireCreatedByEmail: true,
          })
        ) {
          tx.update(cardRef, mutableFields);
        } else {
          tx.set(cardRef, {
            ...immutable,
            ...mutableFields,
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, cardPath);
  }

  return {
    id: cardId,
    ownerId: storedOwnerId,
    workspaceId,
    ...mutableFields,
    createdByEmail: storedCreatorEmail,
    updatedByEmail: normalizedEmail,
    createdAtMs: storedCreatedAtMs,
    updatedAtMs: Date.now(),
  };
}

export async function deleteWorkspaceBusinessCard(
  cardId: string,
  workspaceId: FirmWorkspaceId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeDocId(cardId, 'card');
  const cardPath = `workspaces/${workspaceId}/businessCards/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'businessCards', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, cardPath);
  }
}


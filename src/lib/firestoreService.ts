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
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BillDraft,
  BusinessProfile,
  PaymentStatus,
  SavedBill,
  SavedCustomer,
  ServicePreset,
  SignatureAsset,
} from '../types/billing';
import { SHARED_WORKSPACE_ID } from './authAllowlist';
import { computeBillTotals, paginateBillItems, recalculateItems } from './billingMath';
import { DEFAULT_BUSINESS_PROFILE, normalizeLogoId, normalizeTemplateId } from './defaults';
import { db, handleFirestoreError, OperationType } from './firebase';

function clampStr(val: string, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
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

function parseProfileData(d: Record<string, unknown>, fallbackOwnerId: string): BusinessProfile {
  return {
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackOwnerId,
    templateId: normalizeTemplateId(d.templateId),
    logoId: normalizeLogoId(d.logoId),
    businessName: typeof d.businessName === 'string' ? d.businessName : DEFAULT_BUSINESS_PROFILE.businessName,
    businessLine1: typeof d.businessLine1 === 'string' ? d.businessLine1 : DEFAULT_BUSINESS_PROFILE.businessLine1,
    businessLine2: typeof d.businessLine2 === 'string' ? d.businessLine2 : DEFAULT_BUSINESS_PROFILE.businessLine2,
    tagline: typeof d.tagline === 'string' ? d.tagline : DEFAULT_BUSINESS_PROFILE.tagline,
    proprietor: typeof d.proprietor === 'string' ? d.proprietor : DEFAULT_BUSINESS_PROFILE.proprietor,
    address: typeof d.address === 'string' ? d.address : DEFAULT_BUSINESS_PROFILE.address,
    phone: typeof d.phone === 'string' ? d.phone : DEFAULT_BUSINESS_PROFILE.phone,
    email: typeof d.email === 'string' ? d.email : DEFAULT_BUSINESS_PROFILE.email,
    bankName: typeof d.bankName === 'string' ? d.bankName : DEFAULT_BUSINESS_PROFILE.bankName,
    accountNo: typeof d.accountNo === 'string' ? d.accountNo : DEFAULT_BUSINESS_PROFILE.accountNo,
    ifsc: typeof d.ifsc === 'string' ? d.ifsc : DEFAULT_BUSINESS_PROFILE.ifsc,
    gstin: typeof d.gstin === 'string' ? d.gstin : '',
    terms: Array.isArray(d.terms) ? d.terms.slice(0, 8).map(String) : [...DEFAULT_BUSINESS_PROFILE.terms],
    defaultTitle: typeof d.defaultTitle === 'string' ? d.defaultTitle : DEFAULT_BUSINESS_PROFILE.defaultTitle,
    billPrefix: typeof d.billPrefix === 'string' ? d.billPrefix : DEFAULT_BUSINESS_PROFILE.billPrefix,
    nextBillNumber: typeof d.nextBillNumber === 'number' ? d.nextBillNumber : 1,
    padDigits: typeof d.padDigits === 'number' ? d.padDigits : 3,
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
    upiName: typeof d.upiName === 'string' ? d.upiName : DEFAULT_BUSINESS_PROFILE.upiName,
    defaultShowUpiQr: Boolean(d.defaultShowUpiQr),
    updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : undefined,
  };
}

function buildProfilePayload(
  ownerId: string,
  actorEmail: string,
  profile: BusinessProfile,
  isNew: boolean
) {
  const cleanTerms = (Array.isArray(profile.terms) ? profile.terms : [])
    .map((t) => clampStr(String(t ?? '').trim(), 220))
    .filter((t) => t.length > 0)
    .slice(0, 8);

  const line1 = clampStr(String(profile.businessLine1 ?? '').trim(), 50);
  const line2 = clampStr(String(profile.businessLine2 ?? '').trim(), 50);
  const combinedName = clampStr(
    String(profile.businessName ?? '').trim() ||
      [line1, line2].filter(Boolean).join(' ') ||
      'ASSAM NET SOLUTIONS',
    100
  );

  const base = {
    ownerId,
    workspaceId: SHARED_WORKSPACE_ID,
    templateId: normalizeTemplateId(profile.templateId),
    logoId: normalizeLogoId(profile.logoId),
    businessName: combinedName,
    businessLine1: line1,
    businessLine2: line2,
    tagline: clampStr(profile.tagline, 120),
    proprietor: clampStr(profile.proprietor, 100),
    address: clampStr(profile.address, 200),
    phone: clampStr(profile.phone, 40),
    email: clampStr(profile.email, 120),
    bankName: clampStr(profile.bankName, 100),
    accountNo: clampStr(profile.accountNo, 50),
    ifsc: clampStr(String(profile.ifsc ?? '').toUpperCase(), 20),
    gstin: clampStr(String(profile.gstin ?? '').toUpperCase(), 30),
    terms: cleanTerms,
    defaultTitle: clampStr(String(profile.defaultTitle ?? '').trim() || 'BILL / CASH MEMO', 40),
    billPrefix: clampStr(profile.billPrefix, 20),
    nextBillNumber: Math.floor(clampNum(profile.nextBillNumber, 1, 99999999)),
    padDigits: Math.floor(clampNum(profile.padDigits, 1, 8)),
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
    updatedByEmail: clampStr(actorEmail, 120),
    updatedAt: serverTimestamp(),
  };

  return isNew ? { ...base, createdAt: serverTimestamp() } : base;
}

/**
 * Loads shared workspace data without composite-index-requiring orderBy queries.
 * Sorts results client-side by createdAtMs descending.
 */
export async function loadSharedWorkspace(
  uid: string,
  userEmail: string
): Promise<{
  profile: BusinessProfile;
  signature: SignatureAsset | null;
  bills: SavedBill[];
  customers: SavedCustomer[];
  presets: ServicePreset[];
}> {
  const wsProfileRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'settings', 'profile');
  const wsSigRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'assets', 'signature');
  const wsBillsPath = `workspaces/${SHARED_WORKSPACE_ID}/bills`;

  try {
    const [wsProfileSnap, wsSigSnap, wsBillsSnap, wsCustomersSnap, wsPresetsSnap] = await Promise.all([
      getDoc(wsProfileRef),
      getDoc(wsSigRef),
      getDocs(
        query(
          collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'bills'),
          where('workspaceId', '==', SHARED_WORKSPACE_ID),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'customers'),
          where('workspaceId', '==', SHARED_WORKSPACE_ID),
          limit(200)
        )
      ).catch(() => null),
      getDocs(
        query(
          collection(db, 'workspaces', SHARED_WORKSPACE_ID, 'presets'),
          where('workspaceId', '==', SHARED_WORKSPACE_ID),
          limit(100)
        )
      ).catch(() => null),
    ]);

    let profile: BusinessProfile;
    let signature: SignatureAsset | null = null;
    let bills: SavedBill[] = wsBillsSnap.docs
      .map((docSnap) => mapBillDoc(docSnap.id, docSnap.data(), uid, userEmail))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
    const customers: SavedCustomer[] = (wsCustomersSnap?.docs || [])
      .map((docSnap) => mapCustomerDoc(docSnap.id, docSnap.data(), uid))
      .sort((a, b) => a.name.localeCompare(b.name));
    const presets: ServicePreset[] = (wsPresetsSnap?.docs || [])
      .map((docSnap) => mapPresetDoc(docSnap.id, docSnap.data(), uid))
      .sort((a, b) => a.description.localeCompare(b.description));

    if (wsProfileSnap.exists()) {
      profile = parseProfileData(wsProfileSnap.data(), uid);
    } else {
      profile = { ...DEFAULT_BUSINESS_PROFILE, ownerId: uid };
      try {
        const legacyProfileSnap = await getDoc(doc(db, 'users', uid, 'settings', 'profile'));
        if (legacyProfileSnap.exists()) {
          profile = parseProfileData(legacyProfileSnap.data(), uid);
          await setDoc(wsProfileRef, buildProfilePayload(uid, userEmail, profile, true));
        }
      } catch {
        // Ignore when no legacy profile exists
      }
    }

    if (wsSigSnap.exists()) {
      const sd = wsSigSnap.data();
      if (typeof sd.dataUrl === 'string') {
        signature = {
          ownerId: typeof sd.ownerId === 'string' ? sd.ownerId : uid,
          dataUrl: sd.dataUrl,
          fileName: typeof sd.fileName === 'string' ? sd.fileName : 'signature.png',
        };
      }
    } else {
      try {
        const legacySigSnap = await getDoc(doc(db, 'users', uid, 'assets', 'signature'));
        if (legacySigSnap.exists() && typeof legacySigSnap.data().dataUrl === 'string') {
          const ld = legacySigSnap.data();
          signature = {
            ownerId: uid,
            dataUrl: ld.dataUrl,
            fileName: typeof ld.fileName === 'string' ? ld.fileName : 'signature.png',
          };
          await setDoc(wsSigRef, {
            ownerId: uid,
            workspaceId: SHARED_WORKSPACE_ID,
            dataUrl: signature.dataUrl,
            fileName: clampStr(signature.fileName, 120),
            updatedByEmail: clampStr(userEmail, 120),
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignore when no legacy signature exists
      }
    }

    if (bills.length === 0) {
      try {
        const legacyBillsSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'bills'),
            where('ownerId', '==', uid),
            limit(50)
          )
        );
        if (!legacyBillsSnap.empty) {
          const batch = writeBatch(db);
          const migrated: SavedBill[] = [];
          for (const snap of legacyBillsSnap.docs) {
            const mapped = mapBillDoc(snap.id, snap.data(), uid, userEmail);
            migrated.push(mapped);
            const targetRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'bills', snap.id);
            batch.set(targetRef, {
              ownerId: uid,
              workspaceId: SHARED_WORKSPACE_ID,
              templateId: mapped.templateId,
              billNumber: mapped.billNumber,
              billDate: mapped.billDate,
              docTitle: mapped.docTitle,
              customerName: mapped.customerName,
              customerGstin: mapped.customerGstin,
              currencySymbol: mapped.currencySymbol,
              items: mapped.items,
              subtotal: mapped.subtotal,
              discountEnabled: mapped.discountEnabled,
              discountType: mapped.discountType,
              discountValue: mapped.discountValue,
              discountAmount: mapped.discountAmount,
              gstEnabled: mapped.gstEnabled,
              gstMode: mapped.gstMode,
              gstRate: mapped.gstRate,
              gstAmount: mapped.gstAmount,
              roundOff: mapped.roundOff,
              grandTotal: mapped.grandTotal,
              amountInWords: mapped.amountInWords,
              showWords: mapped.showWords,
              showSignature: mapped.showSignature,
              pageCount: mapped.pageCount,
              notes: mapped.notes,
              createdByEmail: clampStr(userEmail, 120),
              updatedByEmail: clampStr(userEmail, 120),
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

    return { profile, signature, bills, customers, presets };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsBillsPath);
  }
}

function normalizePaymentStatus(val: unknown): PaymentStatus {
  if (val === 'paid' || val === 'partial' || val === 'unpaid') return val;
  return 'unpaid';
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
  fallbackEmail: string
): SavedBill {
  const grandTotal = Number(d.grandTotal ?? 0);
  const paymentStatus = normalizePaymentStatus(d.paymentStatus);
  const rawPaid = Number(d.paidAmount ?? (paymentStatus === 'paid' ? grandTotal : 0));
  return {
    id,
    ownerId: typeof d.ownerId === 'string' ? d.ownerId : fallbackUid,
    templateId: normalizeTemplateId(d.templateId),
    billNumber: String(d.billNumber ?? ''),
    billDate: String(d.billDate ?? ''),
    docTitle: String(d.docTitle ?? 'BILL / CASH MEMO'),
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

export async function saveBusinessProfile(
  uid: string,
  actorEmail: string,
  profile: BusinessProfile
): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/settings/profile`;
  const ref = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'settings', 'profile');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, buildProfilePayload(uid, actorEmail, profile, true));
      } else {
        const existingOwner = String(snap.data().ownerId || uid);
        tx.update(ref, buildProfilePayload(existingOwner, actorEmail, profile, false));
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
  fileName: string
): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/assets/signature`;
  const ref = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'assets', 'signature');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const safeFileName = clampStr(fileName || 'signature.png', 120);
      if (!snap.exists()) {
        tx.set(ref, {
          ownerId: uid,
          workspaceId: SHARED_WORKSPACE_ID,
          dataUrl,
          fileName: safeFileName,
          updatedByEmail: clampStr(actorEmail, 120),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(ref, {
          dataUrl,
          fileName: safeFileName,
          updatedByEmail: clampStr(actorEmail, 120),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSignatureAsset(): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/assets/signature`;
  try {
    await deleteDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'assets', 'signature'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSharedBill(
  uid: string,
  actorEmail: string,
  draft: BillDraft,
  currentProfile: BusinessProfile
): Promise<{ billId: string; nextBillNumber: number; savedBill: SavedBill }> {
  const isNew = !draft.id;
  const billId = draft.id || `bill_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const billPath = `workspaces/${SHARED_WORKSPACE_ID}/bills/${billId}`;
  const billRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'bills', billId);
  const profileRef = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'settings', 'profile');

  const normalizedItems = recalculateItems(draft.items)
    .slice(0, 100)
    .map((it, idx) => ({
      id: clampStr(String(it.id || `row_${idx}`).replace(/[^a-zA-Z0-9_\-]/g, '_'), 64) || `row_${idx}`,
      description: clampStr(it.description, 300),
      qty: clampStr(String(it.qty ?? ''), 20),
      rate: clampStr(String(it.rate ?? ''), 20),
      amount: clampNum(it.amount, 0, 1000000000),
    }));

  const totals = computeBillTotals({ ...draft, items: normalizedItems });
  const hasSummaryExtras = draft.discountEnabled || draft.gstEnabled;
  const pageCount = Math.min(20, Math.max(1, paginateBillItems(normalizedItems, hasSummaryExtras).length));
  const templateId = normalizeTemplateId(draft.templateId ?? currentProfile.templateId);

  const paymentStatus = normalizePaymentStatus(draft.paymentStatus);
  const normalizedPaidAmount =
    paymentStatus === 'paid'
      ? clampNum(totals.grandTotal, 0, 1000000000)
      : paymentStatus === 'unpaid'
        ? 0
        : clampNum(draft.paidAmount, 0, 1000000000);

  const mutableFields = {
    templateId,
    billNumber: clampStr(String(draft.billNumber ?? '').trim() || 'ANS-001', 40),
    billDate: clampStr(String(draft.billDate ?? '').trim() || new Date().toISOString().slice(0, 10), 20),
    docTitle: clampStr(String(draft.docTitle ?? '').trim() || 'BILL / CASH MEMO', 40),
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
    updatedByEmail: clampStr(actorEmail, 120),
    updatedAt: serverTimestamp(),
  };

  let resultingNextSeq = currentProfile.nextBillNumber;
  let storedOwnerId = uid;
  let storedCreatorEmail = actorEmail;

  try {
    await runTransaction(db, async (tx) => {
      if (isNew) {
        const profileSnap = await tx.get(profileRef);
        tx.set(billRef, {
          ownerId: uid,
          workspaceId: SHARED_WORKSPACE_ID,
          createdByEmail: clampStr(actorEmail, 120),
          createdAt: serverTimestamp(),
          ...mutableFields,
        });

        if (profileSnap.exists()) {
          const existingSeq = Number(profileSnap.data().nextBillNumber ?? 1);
          resultingNextSeq = Math.min(99999999, Math.max(1, Math.floor(existingSeq) + 1));
          tx.update(profileRef, {
            nextBillNumber: resultingNextSeq,
            updatedByEmail: clampStr(actorEmail, 120),
            updatedAt: serverTimestamp(),
          });
        } else {
          resultingNextSeq = Math.min(
            99999999,
            Math.max(1, Math.floor(currentProfile.nextBillNumber || 1) + 1)
          );
          tx.set(
            profileRef,
            buildProfilePayload(
              uid,
              actorEmail,
              { ...currentProfile, nextBillNumber: resultingNextSeq },
              true
            )
          );
        }
      } else {
        const existingSnap = await tx.get(billRef);
        if (!existingSnap.exists()) {
          tx.set(billRef, {
            ownerId: uid,
            workspaceId: SHARED_WORKSPACE_ID,
            createdByEmail: clampStr(actorEmail, 120),
            createdAt: serverTimestamp(),
            ...mutableFields,
          });
        } else {
          const ed = existingSnap.data();
          storedOwnerId = String(ed.ownerId || uid);
          storedCreatorEmail = String(ed.createdByEmail || actorEmail);
          tx.update(billRef, mutableFields);
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, billPath);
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
      updatedByEmail: actorEmail,
      createdAtMs: draft.createdAtMs ?? now,
      updatedAtMs: now,
    },
  };
}

export async function updateBillPaymentStatus(
  billId: string,
  actorEmail: string,
  paymentStatus: PaymentStatus,
  paidAmount: number
): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/bills/${billId}`;
  const ref = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'bills', billId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Bill not found.');
      }
      tx.update(ref, {
        paymentStatus,
        paidAmount: clampNum(paidAmount, 0, 1000000000),
        updatedByEmail: clampStr(actorEmail, 120),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedBill(billId: string): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/bills/${billId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'bills', billId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspaceCustomer(
  uid: string,
  actorEmail: string,
  customer: { id?: string; name: string; phone: string; gstin: string }
): Promise<SavedCustomer> {
  const isNew = !customer.id;
  const customerId =
    customer.id || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `workspaces/${SHARED_WORKSPACE_ID}/customers/${customerId}`;
  const ref = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'customers', customerId);
  const cleanName = clampStr(customer.name.trim(), 300);
  const cleanPhone = clampStr(customer.phone.trim(), 30);
  const cleanGstin = clampStr(customer.gstin.trim().toUpperCase(), 30);
  if (!cleanName) {
    throw new Error('Customer name is required.');
  }

  let storedOwner = uid;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          ownerId: uid,
          workspaceId: SHARED_WORKSPACE_ID,
          name: cleanName,
          phone: cleanPhone,
          gstin: cleanGstin,
          updatedByEmail: clampStr(actorEmail, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        storedOwner = String(snap.data().ownerId || uid);
        tx.update(ref, {
          name: cleanName,
          phone: cleanPhone,
          gstin: cleanGstin,
          updatedByEmail: clampStr(actorEmail, 120),
          updatedAt: serverTimestamp(),
        });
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

export async function deleteWorkspaceCustomer(customerId: string): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkspacePreset(
  uid: string,
  actorEmail: string,
  preset: { id?: string; description: string; defaultQty: string; defaultRate: string }
): Promise<ServicePreset> {
  const isNew = !preset.id;
  const presetId =
    preset.id || `preset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `workspaces/${SHARED_WORKSPACE_ID}/presets/${presetId}`;
  const ref = doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'presets', presetId);
  const cleanDescription = clampStr(preset.description.trim(), 300);
  const cleanQty = clampStr(preset.defaultQty.trim(), 20);
  const cleanRate = clampStr(preset.defaultRate.trim(), 20);
  if (!cleanDescription) {
    throw new Error('Preset description is required.');
  }

  let storedOwner = uid;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          ownerId: uid,
          workspaceId: SHARED_WORKSPACE_ID,
          description: cleanDescription,
          defaultQty: cleanQty,
          defaultRate: cleanRate,
          updatedByEmail: clampStr(actorEmail, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        storedOwner = String(snap.data().ownerId || uid);
        tx.update(ref, {
          description: cleanDescription,
          defaultQty: cleanQty,
          defaultRate: cleanRate,
          updatedByEmail: clampStr(actorEmail, 120),
          updatedAt: serverTimestamp(),
        });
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

export async function deleteWorkspacePreset(presetId: string): Promise<void> {
  const path = `workspaces/${SHARED_WORKSPACE_ID}/presets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', SHARED_WORKSPACE_ID, 'presets', presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

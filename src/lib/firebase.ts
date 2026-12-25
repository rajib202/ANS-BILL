import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface AuthErrorDetails {
  code: string;
  message: string;
  hint?: string;
}

let persistenceReady = false;

/**
 * Ensures Auth persistence works smoothly even inside embedded preview iframes
 * where third-party localStorage/IndexedDB may be restricted by browser policies.
 */
export async function ensureAuthPersistence(): Promise<void> {
  if (persistenceReady) return;
  try {
    await setPersistence(auth, browserLocalPersistence);
    persistenceReady = true;
    return;
  } catch {
    // Fall back to session storage when local persistence is blocked
  }
  try {
    await setPersistence(auth, browserSessionPersistence);
    persistenceReady = true;
    return;
  } catch {
    // Fall back to in-memory persistence as a last resort
  }
  try {
    await setPersistence(auth, inMemoryPersistence);
  } catch {
    // Continue with default auth instance persistence
  }
  persistenceReady = true;
}

export function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function formatAuthError(error: unknown): AuthErrorDetails {
  const errObj = error as { code?: string; message?: string } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code : 'auth/unknown';
  const rawMsg =
    typeof errObj?.message === 'string'
      ? errObj.message
      : error instanceof Error
      ? error.message
      : String(error ?? '');
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'this domain';
  const inIframe = typeof window !== 'undefined' ? isRunningInIframe() : false;

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        message: 'This app domain is not authorized for Google Sign-In.',
        hint: `Add "${hostname}" to Firebase Console → Authentication → Settings → Authorized domains (project: ${firebaseConfig.projectId}).`,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Your browser blocked the Google Sign-In popup.',
        hint: inIframe
          ? 'Allow popups for this site or click "Open in New Tab" below and sign in there.'
          : 'Allow popups for this site in your browser address bar, then try again.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'The Google Sign-In window closed before sign-in finished.',
        hint: inIframe
          ? 'If it closed automatically, your browser or preview iframe may be blocking third-party sign-in popups. Try "Open in New Tab" below.'
          : `If you did not close it, verify "${hostname}" is in Firebase Authorized domains and third-party cookies/popups are allowed.`,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'A previous sign-in popup was cancelled by a new request.',
        hint: 'Click "Sign in with Google" once and wait for the popup to complete.',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: 'Google Sign-In is disabled in this Firebase project.',
        hint: `Enable Google under Firebase Console → Authentication → Sign-in method (project: ${firebaseConfig.projectId}).`,
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message: 'Browser storage is blocked in this window.',
        hint: inIframe
          ? 'Embedded preview storage is restricted. Use "Open in New Tab" below to sign in.'
          : 'Enable cookies/site storage for this site and reload the page.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error while contacting Google Sign-In.',
        hint: 'Check your internet connection or disable strict ad/tracker blockers for Google Auth.',
      };
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return {
        code,
        message: 'Firebase Authentication is not configured correctly for this project.',
        hint: `Check Authentication setup in Firebase Console for project "${firebaseConfig.projectId}".`,
      };
    default:
      return {
        code,
        message: 'Google Sign-In failed to complete.',
        hint:
          rawMsg && rawMsg.length <= 160
            ? rawMsg
            : inIframe
            ? 'Try opening the app in a new browser tab and signing in again.'
            : 'Please try again in a moment.',
      };
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

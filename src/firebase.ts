import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  getRedirectResult,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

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

const QUOTA_COOLDOWN_STORAGE_KEY = 'dlikon_fs_write_quota_cooldown_v1';
const QUOTA_COOLDOWN_MS = 30 * 60 * 1000;
let inMemoryQuotaExhaustedUntil = 0;
let inMemoryQuotaUtcDay = '';

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isQuotaExhaustedError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof (error as any)?.code === 'string' ? (error as any).code.toLowerCase() : '';
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded')
  );
}

export function markFirestoreWriteQuotaExhausted(_error?: unknown): void {
  const now = Date.now();
  const utcDay = getUtcDayKey();
  inMemoryQuotaExhaustedUntil = now + QUOTA_COOLDOWN_MS;
  inMemoryQuotaUtcDay = utcDay;
  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify({ until: inMemoryQuotaExhaustedUntil, utcDay });
    try {
      window.sessionStorage.setItem(QUOTA_COOLDOWN_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage error
    }
    try {
      window.localStorage.setItem(QUOTA_COOLDOWN_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage error
    }
  }
}

export function resetFirestoreWriteQuotaCooldown(): void {
  inMemoryQuotaExhaustedUntil = 0;
  inMemoryQuotaUtcDay = '';
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    try {
      window.localStorage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }
}

export function isFirestoreWriteQuotaExhausted(): boolean {
  const now = Date.now();
  const currentUtcDay = getUtcDayKey();

  if (inMemoryQuotaExhaustedUntil > 0) {
    if (inMemoryQuotaUtcDay === currentUtcDay && now < inMemoryQuotaExhaustedUntil) {
      return true;
    }
    inMemoryQuotaExhaustedUntil = 0;
    inMemoryQuotaUtcDay = '';
  }

  if (typeof window !== 'undefined') {
    for (const storage of [window.sessionStorage, window.localStorage]) {
      try {
        const raw = storage.getItem(QUOTA_COOLDOWN_STORAGE_KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as { until?: number; utcDay?: string };
        if (
          parsed &&
          parsed.utcDay === currentUtcDay &&
          typeof parsed.until === 'number' &&
          now < parsed.until
        ) {
          inMemoryQuotaExhaustedUntil = parsed.until;
          inMemoryQuotaUtcDay = parsed.utcDay;
          return true;
        }
        storage.removeItem(QUOTA_COOLDOWN_STORAGE_KEY);
      } catch {
        // Ignore parse/storage error
      }
    }
  }

  return false;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isQuotaExhaustedError(error)) {
    markFirestoreWriteQuotaExhausted(error);
  }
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

if (typeof window !== 'undefined') {
  void setPersistence(auth, browserLocalPersistence).catch(() => {});
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let pendingRedirectResultPromise: Promise<{
  user?: User;
  errorMessage?: string;
  unauthorizedDomain?: string;
}> | null = null;

export function resolvePendingGoogleRedirect(): Promise<{
  user?: User;
  errorMessage?: string;
  unauthorizedDomain?: string;
}> {
  if (typeof window === 'undefined') return Promise.resolve({});
  if (!pendingRedirectResultPromise) {
    pendingRedirectResultPromise = getRedirectResult(auth)
      .then((res) => ({ user: res?.user || undefined }))
      .catch((err: any) => {
        const code = err?.code || '';
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        if (code === 'auth/unauthorized-domain') {
          return {
            unauthorizedDomain: hostname,
            errorMessage: `ডোমেইন (${hostname}) Firebase Console-এ অনুমোদিত তালিকায় যুক্ত করতে হবে।`,
          };
        }
        return {
          errorMessage: err?.message || 'গুগল ক্লাউড সিঙ্ক রিডাইরেক্ট সম্পন্ন হয়নি।',
        };
      });
  }
  return pendingRedirectResultPromise;
}

if (typeof window !== 'undefined') {
  void resolvePendingGoogleRedirect();
}

function isRunningInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function isStandalonePwaWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

export async function signInWithGoogleCloudSync(): Promise<{
  ok: boolean;
  user?: User;
  redirecting?: boolean;
  unauthorizedDomain?: string;
  message?: string;
}> {
  const insideIframe = isRunningInsideIframe();
  const isStandalonePwa = isStandalonePwaWindow();

  try {
    await setPersistence(auth, browserLocalPersistence).catch(() => {});

    // Installed Android/iOS standalone PWAs frequently block or break OAuth popups;
    // outside an iframe, signInWithRedirect completes reliably and preserves auth in standalone mode.
    if (isStandalonePwa && !insideIframe) {
      await signInWithRedirect(auth, googleProvider);
      return { ok: true, redirecting: true };
    }

    const result = await signInWithPopup(auth, googleProvider);
    return { ok: true, user: result.user };
  } catch (err: any) {
    const code = err?.code || '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      return {
        ok: false,
        unauthorizedDomain: hostname,
        message: `ডোমেইন (${hostname}) Firebase Console-এ অনুমোদিত তালিকায় যুক্ত করতে হবে।`,
      };
    }

    // Outside AI Studio iframe, fall back to redirect when popup is blocked or unsupported on mobile
    if (
      !insideIframe &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/cancelled-popup-request')
    ) {
      try {
        await signInWithRedirect(auth, googleProvider);
        return { ok: true, redirecting: true };
      } catch (redirErr: any) {
        return {
          ok: false,
          message: redirErr?.message || 'মোবাইল গুগল সাইন-ইন শুরু করা যায়নি।',
        };
      }
    }

    if (code === 'auth/popup-closed-by-user') {
      return { ok: false, message: 'গুগল সাইন-ইন পপআপ বন্ধ করা হয়েছে।' };
    }
    if (code === 'auth/popup-blocked') {
      return {
        ok: false,
        message: 'মোবাইল ব্রাউজার পপ-আপ ব্লক করেছে! ব্রাউজার সেটিংস থেকে Pop-ups Allow করে আবার চাপুন।',
      };
    }
    return {
      ok: false,
      message: err?.message || 'গুগল ক্লাউড সিঙ্ক চালু করা যায়নি।',
    };
  }
}

export async function signOutCloudSync(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User };

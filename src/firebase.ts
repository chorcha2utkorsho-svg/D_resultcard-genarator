import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  getRedirectResult,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = createFirestoreInstance();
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
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void testConnection();
      }, { once: true });
    }
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline') &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const PENDING_REDIRECT_TS_KEY = 'dlikon_pending_google_redirect_ts';
const PENDING_REDIRECT_MAX_AGE_MS = 5 * 60 * 1000;

async function ensureAuthPersistence(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await setPersistence(auth, indexedDBLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      // Ignore persistence fallback error
    }
  }
}

function readAndClearPendingRedirectFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(PENDING_REDIRECT_TS_KEY);
    window.sessionStorage.removeItem(PENDING_REDIRECT_TS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < PENDING_REDIRECT_MAX_AGE_MS;
  } catch {
    return false;
  }
}

function markPendingRedirectFlag(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_REDIRECT_TS_KEY, String(Date.now()));
  } catch {
    // Ignore storage error
  }
}

if (typeof window !== 'undefined') {
  void ensureAuthPersistence();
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
    const hadPendingRedirect = readAndClearPendingRedirectFlag();
    pendingRedirectResultPromise = getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          return { user: res.user };
        }
        if (hadPendingRedirect && !auth.currentUser) {
          return {
            errorMessage:
              'ইনস্টল করা অ্যাপ বা মোবাইল ব্রাউজারে রিডাইরেক্ট সেশন ফিরে আসেনি। নিচের নীল বাটনে আবার ট্যাপ করে পপ-আপ থেকে Gmail নির্বাচন করুন অথবা Chrome ব্রাউজারে খুলে যুক্ত করুন।',
          };
        }
        return {};
      })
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

export async function signInWithGoogleCloudSync(): Promise<{
  ok: boolean;
  user?: User;
  redirecting?: boolean;
  unauthorizedDomain?: string;
  message?: string;
}> {
  const insideIframe = isRunningInsideIframe();

  try {
    await ensureAuthPersistence();

    // Always try popup authentication first (including installed Android/iOS PWAs):
    // signInWithPopup uses window.opener messaging so it succeeds across .run.app origins,
    // whereas signInWithRedirect can be silently dropped by Chrome cross-origin storage partitioning.
    const result = await signInWithPopup(auth, googleProvider);
    readAndClearPendingRedirectFlag();
    return { ok: true, user: result.user };
  } catch (err: any) {
    const code = err?.code || '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      return {
        ok: false,
        unauthorizedDomain: hostname,
        message: `এই ওয়েব ডোমেইন (${hostname}) Firebase Authentication-এ অনুমোদিত নয়। Firebase Console-এ ডোমেইনটি যুক্ত করুন।`,
      };
    }

    // Outside iframe, fall back to redirect only when browser genuinely blocked/rejected popup
    if (
      !insideIframe &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment')
    ) {
      try {
        markPendingRedirectFlag();
        await signInWithRedirect(auth, googleProvider);
        return { ok: true, redirecting: true };
      } catch (redirErr: any) {
        readAndClearPendingRedirectFlag();
        if (redirErr?.code === 'auth/unauthorized-domain') {
          return {
            ok: false,
            unauthorizedDomain: hostname,
            message: `এই ওয়েব ডোমেইন (${hostname}) Firebase Authentication-এ অনুমোদিত নয়। Firebase Console-এ ডোমেইনটি যুক্ত করুন।`,
          };
        }
        return {
          ok: false,
          message: redirErr?.message || 'মোবাইল গুগল সাইন-ইন শুরু করা যায়নি।',
        };
      }
    }

    if (code === 'auth/popup-closed-by-user') {
      return { ok: false, message: 'গুগল সাইন-ইন পপআপ সম্পন্ন হওয়ার আগেই বন্ধ হয়েছে — আবার চাপুন।' };
    }
    if (code === 'auth/cancelled-popup-request') {
      return { ok: false, message: 'একাধিকবার ট্যাপ হয়েছে — একবার ট্যাপ করে পপআপ সম্পন্ন করুন।' };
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
  readAndClearPendingRedirectFlag();
  await signOut(auth);
}

export { onAuthStateChanged };
export type { User };

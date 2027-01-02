import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  limit,
  writeBatch,
  deleteDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  isFirestoreWriteQuotaExhausted,
  isQuotaExhaustedError,
  markFirestoreWriteQuotaExhausted,
  OperationType,
} from '../firebase';
import {
  SchoolClass,
  DailyAttendanceRecord,
  DailyClassDiaryEntry,
  DailyClassDiarySubjectEntry,
  DevicePresenceRecord,
  ExamTerm,
  LibraryMaterial,
  MarkEntrySubmission,
  MarkEntrySubmissionStatus,
  PortalRole,
  SchoolInfo,
  SecurityGatepassLog,
  SignupInvite,
  StaffAccount,
  StaffActivityLog,
  StaffAttendanceRecord,
  StaffCategoryKey,
  StaffLeaveRequest,
  Student,
  StudentDailyTrackingEntry,
  StudentDevelopmentProfile,
  StudentDevelopmentScales,
  StudentTrackingEvent,
  StudentTrackingEventType,
  StudentExamRecord,
  StudentFinalMeritSlip,
  StudentSubjectMark,
  HonorCrestNoticePayload,
  FeeHead,
  FeeInvoice,
  PaymentRecord,
  EntrepreneurProfitPayout,
  StaffRequisition,
  AcademicCalendarEvent,
  ExamRoutine,
  SyllabusItem,
  StudyNote,
  QuestionPaper,
  StudentHandwritingAssessment,
  DreamGalleryPhoto,
} from '../types';
import { normalizeBengaliDigits } from '../utils/bengali';
import { normalizeGuardianPhoneTail } from '../utils/linkedChildren';
import { normalizePartnerDisplayName } from '../utils/staffDirectorySeed';

export const DEFAULT_SCHOOL_ID = 'dlikon_academy';
export const BOOTSTRAP_ADMIN_EMAIL = 'chorcho2utkosho@gmail.com';
export const PRINCIPAL_BOOTSTRAP_EMAIL = 'contact.dlikonmodelacademy@gmail.com';
const MAX_FIRESTORE_PHOTO_LEN = 180000;
const ACADEMIC_QUERY_LIMIT = 5000;

const clampStr = (val: unknown, max: number): string => {
  const s = typeof val === 'string' ? val : String(val ?? '');
  return s.slice(0, max);
};

const safePhotoStr = (val: unknown): string => {
  if (typeof val !== 'string') return '';
  if (val.length <= MAX_FIRESTORE_PHOTO_LEN) return val;
  console.warn('[FirestoreSync] Oversized photo skipped:', val.length);
  return '';
};

const safeId = (val: string): string => {
  const cleaned = val.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
};

function stripImmutableForUpdate(
  payload: Record<string, any>,
  extraImmutableKeys: string[] = []
): Record<string, any> {
  const blocked = new Set(['id', 'ownerUid', 'createdAt', ...extraImmutableKeys]);
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (!blocked.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

function formatShortFirestoreError(error: unknown): string {
  if (!error) return 'অজানা ত্রুটি';
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string; operationType?: string };
    if (parsed && typeof parsed.error === 'string') {
      const msg = parsed.error.slice(0, 140);
      return parsed.path ? `${msg} (${parsed.path})` : msg;
    }
  } catch {
    // Plain error message
  }
  return raw.slice(0, 160);
}

const isValidEmailAddress = (email: string): boolean => {
  const trimmed = email.trim().toLowerCase();
  return (
    trimmed.length >= 5 &&
    trimmed.length <= 160 &&
    /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/.test(trimmed)
  );
};

export interface CloudStaffAccessStatus {
  authorized: boolean;
  isSchoolWideReader: boolean;
  canApproveOrWrite: boolean;
  isAdmin: boolean;
  role: 'admin' | 'principal' | 'official' | 'employee' | 'teacher' | 'guardian' | 'none';
}

export async function checkCloudStaffAccess(
  user: User
): Promise<CloudStaffAccessStatus> {
  if (!user?.emailVerified) {
    return {
      authorized: false,
      isSchoolWideReader: false,
      canApproveOrWrite: false,
      isAdmin: false,
      role: 'none',
    };
  }
  const emailLower = (user.email || '').trim().toLowerCase();
  const cleanUid = safeId(user.uid);

  if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
    return {
      authorized: true,
      isSchoolWideReader: true,
      canApproveOrWrite: true,
      isAdmin: true,
      role: 'admin',
    };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', cleanUid));
    if (adminSnap.exists()) {
      return {
        authorized: true,
        isSchoolWideReader: true,
        canApproveOrWrite: true,
        isAdmin: true,
        role: 'admin',
      };
    }
  } catch {
    // Continue to staff email check
  }

  if (emailLower === PRINCIPAL_BOOTSTRAP_EMAIL) {
    return {
      authorized: true,
      isSchoolWideReader: true,
      canApproveOrWrite: true,
      isAdmin: false,
      role: 'principal',
    };
  }

  if (isValidEmailAddress(emailLower)) {
    try {
      const staffEmailSnap = await getDoc(doc(db, 'authorizedStaffEmails', emailLower));
      if (staffEmailSnap.exists()) {
        const rawRole = String(staffEmailSnap.data()?.role || 'employee');
        const resolvedRole: CloudStaffAccessStatus['role'] =
          rawRole === 'principal' ||
          rawRole === 'official' ||
          rawRole === 'employee' ||
          rawRole === 'teacher'
            ? rawRole
            : 'employee';
        const canWrite = resolvedRole === 'principal' || resolvedRole === 'official';
        return {
          authorized: true,
          isSchoolWideReader: true,
          canApproveOrWrite: canWrite,
          isAdmin: false,
          role: resolvedRole,
        };
      }
    } catch {
      // Non-fatal
    }
  }

  return {
    authorized: false,
    isSchoolWideReader: false,
    canApproveOrWrite: false,
    isAdmin: false,
    role: 'guardian',
  };
}

function fastQuotaHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${input.length}:${(h >>> 0).toString(36)}`;
}

function readLocalJsonMap(key: string): Map<string, string> {
  const map = new Map<string, string>();
  if (typeof window === 'undefined') return map;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return map;
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string') map.set(k, v);
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return map;
}

function writeLocalJsonMap(key: string, map: Map<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    const obj: Record<string, string> = {};
    for (const [k, v] of map.entries()) obj[k] = v;
    window.localStorage.setItem(key, JSON.stringify(obj));
  } catch {
    // Ignore storage write errors
  }
}

const STAFF_EMAIL_CACHE_KEY = 'dlikon_fs_synced_staff_emails_v1';
const syncedStaffEmailRoleCache = readLocalJsonMap(STAFF_EMAIL_CACHE_KEY);

export async function authorizeSingleStaffEmailInFirestore(
  email: string,
  role: 'principal' | 'official' | 'employee' | 'teacher',
  nameBn: string | undefined,
  staffCode: string | undefined,
  adminUser: User
): Promise<{ ok: boolean; error?: string }> {
  if (!adminUser?.emailVerified) {
    return { ok: false, error: 'Google অ্যাকাউন্ট ভেরিফাইড নয়।' };
  }
  const emailLower = email.trim().toLowerCase();
  if (!isValidEmailAddress(emailLower)) {
    return { ok: false, error: 'সঠিক ইমেইল ঠিকানা লিখুন।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(adminUser);
  const isAllowedPrincipalTeacherWrite =
    (access.role === 'principal' || access.role === 'official') &&
    (role === 'employee' || role === 'teacher');
  if (!access.isAdmin && !isAllowedPrincipalTeacherWrite) {
    return { ok: false, error: 'শুধুমাত্র অ্যাডমিন বা প্রিন্সিপাল অনুমোদিত শিক্ষক/স্টাফ ইমেইল যুক্ত করতে পারবেন।' };
  }

  const ref = doc(db, 'authorizedStaffEmails', emailLower);
  const path = `authorizedStaffEmails/${emailLower}`;
  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, any>) : undefined;
    const payload: Record<string, any> = {
      email: emailLower,
      role,
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : safeId(adminUser.uid),
      updatedAt: serverTimestamp(),
      ...(existingData?.createdAt ? { createdAt: existingData.createdAt } : { createdAt: serverTimestamp() }),
    };
    if (nameBn && nameBn.trim()) payload.nameBn = clampStr(nameBn.trim(), 160);
    if (staffCode && staffCode.trim()) payload.staffCode = clampStr(staffCode.trim(), 40);

    if (existingSnap?.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
    syncedStaffEmailRoleCache.set(emailLower, `${role}|${nameBn || ''}|${staffCode || ''}`);
    writeLocalJsonMap(STAFF_EMAIL_CACHE_KEY, syncedStaffEmailRoleCache);
    return { ok: true };
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, error: err?.message || `ত্রুটি (${path})` };
  }
}

export async function syncAuthorizedStaffEmailsToFirestore(
  staffAccounts: StaffAccount[],
  user: User,
  schoolInfo?: SchoolInfo
): Promise<void> {
  if (!user?.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  const access = await checkCloudStaffAccess(user);
  if (!access.isAdmin && access.role !== 'principal') return;

  const targetMap = new Map<
    string,
    { email: string; role: 'principal' | 'official' | 'employee' | 'teacher'; nameBn?: string; staffCode?: string }
  >();

  if (access.isAdmin) {
    targetMap.set(PRINCIPAL_BOOTSTRAP_EMAIL, {
      email: PRINCIPAL_BOOTSTRAP_EMAIL,
      role: 'principal',
      nameBn: 'মিতু আক্তার',
      staffCode: 'DL-PRN-01',
    });

    if (schoolInfo?.email && isValidEmailAddress(schoolInfo.email)) {
      const schoolEmailLower = schoolInfo.email.trim().toLowerCase();
      if (schoolEmailLower !== BOOTSTRAP_ADMIN_EMAIL) {
        targetMap.set(schoolEmailLower, {
          email: schoolEmailLower,
          role: 'principal',
          nameBn: 'অধ্যক্ষ',
        });
      }
    }
  }

  for (const s of staffAccounts || []) {
    if (!s?.email || !isValidEmailAddress(s.email)) continue;
    const lower = s.email.trim().toLowerCase();
    if (lower === BOOTSTRAP_ADMIN_EMAIL) continue;
    const derivedRole: 'principal' | 'official' | 'employee' | 'teacher' =
      s.categoryKey === 'principal'
        ? 'principal'
        : s.role === 'official'
        ? 'official'
        : 'employee';
    if (!access.isAdmin && derivedRole !== 'employee') {
      continue;
    }
    targetMap.set(lower, {
      email: lower,
      role: derivedRole,
      nameBn: s.nameBn,
      staffCode: s.staffCode,
    });
  }

  for (const item of targetMap.values()) {
    if (isFirestoreWriteQuotaExhausted()) break;
    const cacheSig = `${item.role}|${item.nameBn || ''}|${item.staffCode || ''}`;
    if (syncedStaffEmailRoleCache.get(item.email) === cacheSig) continue;
    try {
      const ref = doc(db, 'authorizedStaffEmails', item.email);
      const existingSnap = await getDoc(ref).catch(() => null);
      const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;
      if (
        existingData &&
        existingData.role === item.role &&
        String(existingData.nameBn || '') === String(item.nameBn || '') &&
        String(existingData.staffCode || '') === String(item.staffCode || '')
      ) {
        syncedStaffEmailRoleCache.set(item.email, cacheSig);
        writeLocalJsonMap(STAFF_EMAIL_CACHE_KEY, syncedStaffEmailRoleCache);
        continue;
      }
      await authorizeSingleStaffEmailInFirestore(
        item.email,
        item.role,
        item.nameBn,
        item.staffCode,
        user
      );
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        markFirestoreWriteQuotaExhausted(err);
        break;
      }
    }
  }
}

export interface CloudScannerAuthStatus {
  authorized: boolean;
  isBootstrapAdmin: boolean;
  schoolExists: boolean;
  reason: 'verified_admin' | 'school_owner' | 'not_authorized' | 'unverified';
}

export async function checkCloudScannerAuthorization(
  user: User
): Promise<CloudScannerAuthStatus> {
  if (!user.emailVerified) {
    return {
      authorized: false,
      isBootstrapAdmin: false,
      schoolExists: false,
      reason: 'unverified',
    };
  }
  const cleanUid = safeId(user.uid);
  const isBootstrap = user.email === BOOTSTRAP_ADMIN_EMAIL;
  if (isBootstrap) {
    let schoolExists = false;
    try {
      const snap = await getDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID));
      schoolExists = snap.exists();
    } catch {
      schoolExists = false;
    }
    return {
      authorized: true,
      isBootstrapAdmin: true,
      schoolExists,
      reason: 'verified_admin',
    };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', cleanUid));
    if (adminSnap.exists()) {
      let schoolExists = true;
      try {
        const sSnap = await getDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID));
        schoolExists = sSnap.exists();
      } catch {
        schoolExists = true;
      }
      return {
        authorized: true,
        isBootstrapAdmin: false,
        schoolExists,
        reason: 'verified_admin',
      };
    }
  } catch {
    // Continue to school owner check
  }

  try {
    const ownedSchoolSnap = await getDocs(
      query(collection(db, 'schools'), where('ownerUid', '==', cleanUid), limit(1))
    );
    if (!ownedSchoolSnap.empty) {
      return {
        authorized: true,
        isBootstrapAdmin: false,
        schoolExists: true,
        reason: 'school_owner',
      };
    }
    return {
      authorized: false,
      isBootstrapAdmin: false,
      schoolExists: true,
      reason: 'not_authorized',
    };
  } catch {
    return {
      authorized: false,
      isBootstrapAdmin: false,
      schoolExists: true,
      reason: 'not_authorized',
    };
  }
}

export async function authorizeScannerUidInFirestore(
  scannerUid: string,
  scannerEmail: string | undefined,
  adminUser: User
): Promise<void> {
  if (!adminUser.emailVerified || adminUser.email !== BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('শুধুমাত্র মূল অ্যাডমিন (chorcho2utkosho@gmail.com) অন্য স্ক্যানার অনুমোদন করতে পারবেন।');
  }
  const cleanUid = safeId(scannerUid.trim());
  const path = `admins/${cleanUid}`;
  const ref = doc(db, 'admins', cleanUid);
  const payload: Record<string, any> = {
    uid: cleanUid,
    createdAt: serverTimestamp(),
  };
  if (scannerEmail && scannerEmail.trim()) {
    payload.email = clampStr(scannerEmail.trim(), 200);
  }
  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const mirroredStudentUidsMemo = new Map<string, string>();
let lastMirrorBackfillSignature = '';
let lastMirrorBackfillAtMs = 0;

export function subscribeBootstrapGuardianSubscribersMirror(
  user: User,
  getLocalStudents: () => Student[],
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const startMirror = () => {
    if (cancelled) return;
    const subCol = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianSubscribers');
    const logsCol = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'securityLogs');

    innerUnsub = onSnapshot(
      query(subCol, limit(500)),
      async (snapshot) => {
        if (snapshot.empty || cancelled || isFirestoreWriteQuotaExhausted()) return;
        const localList = getLocalStudents();
        const localById = new Map<string, Student>();
        const portalToStudentIds = new Map<string, string[]>();
        const phoneTailToStudentIds = new Map<string, string[]>();
        for (const s of localList) {
          const cleanId = safeId(s.id);
          localById.set(cleanId, s);
          const rawPortal = typeof s.portalUserId === 'string' && s.portalUserId.trim() ? s.portalUserId.trim() : '';
          if (rawPortal) {
            const pKey = rawPortal.toUpperCase();
            const arr = portalToStudentIds.get(pKey) || [];
            arr.push(cleanId);
            portalToStudentIds.set(pKey, arr);
          }
          const parentPhones = [s.guardianPhone, s.fatherPhone, s.motherPhone, s.emergencyPhone];
          const seenTails = new Set<string>();
          for (const ph of parentPhones) {
            const tail = normalizeGuardianPhoneTail(ph);
            if (!tail || seenTails.has(tail)) continue;
            seenTails.add(tail);
            const arr = phoneTailToStudentIds.get(tail) || [];
            arr.push(cleanId);
            phoneTailToStudentIds.set(tail, arr);
          }
        }

        const byStudent = new Map<string, Set<string>>();
        const byPortal = new Map<string, Set<string>>();
        const addUidToStudentAndSiblings = (sid: string, gUid: string) => {
          if (!byStudent.has(sid)) byStudent.set(sid, new Set<string>());
          byStudent.get(sid)!.add(gUid);
          const stu = localById.get(sid);
          if (!stu) return;
          const parentPhones = [stu.guardianPhone, stu.fatherPhone, stu.motherPhone, stu.emergencyPhone];
          for (const ph of parentPhones) {
            const tail = normalizeGuardianPhoneTail(ph);
            if (!tail) continue;
            const sibIds = phoneTailToStudentIds.get(tail) || [];
            for (const sibId of sibIds) {
              if (!byStudent.has(sibId)) byStudent.set(sibId, new Set<string>());
              byStudent.get(sibId)!.add(gUid);
            }
          }
        };
        for (const d of snapshot.docs) {
          const data = d.data();
          const gUid =
            typeof data.guardianUid === 'string' && data.guardianUid.trim()
              ? safeId(data.guardianUid.trim())
              : '';
          if (!gUid) continue;
          if (typeof data.studentId === 'string' && data.studentId.trim()) {
            const sid = safeId(data.studentId.trim());
            addUidToStudentAndSiblings(sid, gUid);
          }
          if (typeof data.portalUserId === 'string' && data.portalUserId.trim()) {
            const pKey = data.portalUserId.trim().toUpperCase();
            if (!byPortal.has(pKey)) byPortal.set(pKey, new Set<string>());
            byPortal.get(pKey)!.add(gUid);
            const matchedSids = portalToStudentIds.get(pKey) || [];
            for (const sid of matchedSids) {
              addUidToStudentAndSiblings(sid, gUid);
            }
          }
        }

        const changedStudents: string[] = [];
        for (const [sid, uidSet] of byStudent.entries()) {
          if (cancelled || isFirestoreWriteQuotaExhausted()) break;
          const nextUids = Array.from(uidSet).sort().slice(0, 10);
          if (nextUids.length === 0) continue;
          const uidsKey = nextUids.join(',');
          if (mirroredStudentUidsMemo.get(sid) === uidsKey) {
            continue;
          }
          changedStudents.push(`${sid}:${uidsKey}`);
          try {
            const stRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', sid);
            const stSnap = await getDoc(stRef);
            if (!stSnap.exists()) {
              const localStd = localById.get(sid);
              if (localStd) {
                const payload = buildStudentFirestorePayload(
                  { ...localStd, guardianUid: nextUids[0], guardianUids: nextUids },
                  user
                );
                await setDoc(stRef, payload);
              }
            } else {
              const stData = stSnap.data();
              const curUids = Array.from(
                new Set([
                  ...(typeof stData?.guardianUid === 'string' && stData.guardianUid.trim()
                    ? [safeId(stData.guardianUid.trim())]
                    : []),
                  ...(Array.isArray(stData?.guardianUids)
                    ? stData.guardianUids
                        .filter((u: unknown) => typeof u === 'string' && u.trim())
                        .map((u: string) => safeId(u.trim()))
                    : []),
                ])
              );
              const merged = Array.from(new Set([...curUids, ...nextUids])).slice(0, 10);
              const needsUpdate =
                merged.some((u) => !curUids.includes(u)) ||
                (!stData?.guardianUid && merged.length > 0);
              if (needsUpdate) {
                await updateDoc(stRef, {
                  guardianUid: stData?.guardianUid || merged[0],
                  guardianUids: merged,
                  updatedAt: serverTimestamp(),
                });
              }
            }
            mirroredStudentUidsMemo.set(sid, uidsKey);
          } catch (err) {
            if (isQuotaExhaustedError(err)) {
              markFirestoreWriteQuotaExhausted(err);
              break;
            }
          }
        }

        // Backfill recent unacknowledged gatepass logs only when a binding actually changed (or >5 min elapsed)
        const sig = `${changedStudents.length}|${Array.from(byStudent.keys()).sort().join(',')}|${snapshot.size}`;
        const nowMs = Date.now();
        if (
          isFirestoreWriteQuotaExhausted() ||
          (changedStudents.length === 0 && sig === lastMirrorBackfillSignature && nowMs - lastMirrorBackfillAtMs < 5 * 60 * 1000)
        ) {
          return;
        }
        lastMirrorBackfillSignature = sig;
        lastMirrorBackfillAtMs = nowMs;

        try {
          const recentLogsSnap = await getDocs(
            query(logsCol, orderBy('timestamp', 'desc'), limit(35))
          );
          const cutoffMs = Date.now() - 20 * 60 * 1000;
          for (const logDoc of recentLogsSnap.docs) {
            if (cancelled || isFirestoreWriteQuotaExhausted()) break;
            const lData = logDoc.data();
            if (lData?.guardianAcknowledged === true) continue;
            const logMs =
              typeof lData?.serverTimestamp === 'number'
                ? lData.serverTimestamp
                : lData?.createdAt && typeof lData.createdAt.toMillis === 'function'
                ? lData.createdAt.toMillis()
                : new Date(lData?.timestamp || '').getTime() || 0;
            if (logMs < cutoffMs) continue;

            const sid = typeof lData?.studentId === 'string' ? safeId(lData.studentId) : '';
            const pKey =
              typeof lData?.portalUserId === 'string' && lData.portalUserId.trim()
                ? lData.portalUserId.trim().toUpperCase()
                : '';
            const candidateSet = new Set<string>();
            if (sid && byStudent.has(sid)) {
              byStudent.get(sid)!.forEach((u) => candidateSet.add(u));
            }
            if (pKey && byPortal.has(pKey)) {
              byPortal.get(pKey)!.forEach((u) => candidateSet.add(u));
            }
            if (candidateSet.size === 0) continue;

            const existingUids = Array.from(
              new Set([
                ...(typeof lData?.guardianUid === 'string' && lData.guardianUid.trim()
                  ? [safeId(lData.guardianUid.trim())]
                  : []),
                ...(Array.isArray(lData?.guardianUids)
                  ? lData.guardianUids
                      .filter((u: unknown) => typeof u === 'string' && u.trim())
                      .map((u: string) => safeId(u.trim()))
                  : []),
              ])
            );
            const mergedLogUids = Array.from(new Set([...existingUids, ...candidateSet])).slice(0, 10);
            const missingAny =
              mergedLogUids.some((u) => !existingUids.includes(u)) ||
              (!lData?.guardianUid && mergedLogUids.length > 0);
            if (missingAny && !isFirestoreWriteQuotaExhausted()) {
              updateDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'securityLogs', logDoc.id), {
                guardianUid: lData?.guardianUid || mergedLogUids[0],
                guardianUids: mergedLogUids,
                updatedAt: serverTimestamp(),
              }).catch((err) => {
                if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
              });
            }
          }
        } catch {
          // Non-fatal recent scan backfill
        }
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  };

  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    startMirror();
  } else {
    getDoc(doc(db, 'admins', safeId(user.uid)))
      .then((snap) => {
        if (!cancelled && snap.exists()) {
          startMirror();
        }
      })
      .catch(() => {});
  }

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

const GUARDIAN_BOUND_CACHE_KEY = 'dlikon_guardian_bound_cache_v1';
const GUARDIAN_ACCESS_LINKS_CACHE_KEY = 'dlikon_guardian_access_links_cache_v1';
const guardianBoundCache = readLocalJsonMap(GUARDIAN_BOUND_CACHE_KEY);
const guardianAccessLinksCache = readLocalJsonMap(GUARDIAN_ACCESS_LINKS_CACHE_KEY);

export function isGuardianBindingCachedLocally(
  student: Pick<Student, 'id' | 'portalUserId' | 'nameBn'>,
  portalUserId: string,
  uid: string
): boolean {
  const cleanStudentId = safeId(student.id);
  const cleanUid = safeId(uid);
  const bindingId = `${cleanStudentId}__${cleanUid}`;
  const safePortalId = clampStr(portalUserId || student.portalUserId || '', 64);
  const safeStudentName = clampStr(student.nameBn || 'শিক্ষার্থী', 160);
  const expectedSig = `${safePortalId}::${safeStudentName}`;
  return guardianBoundCache.get(bindingId) === expectedSig;
}

export async function registerGuardianSubscription(
  student: Student,
  portalUserId: string,
  user: User,
  options?: { forceRefresh?: boolean }
): Promise<{ bindingId: string; alreadyBound?: boolean }> {
  if (!user.emailVerified) {
    throw new Error('গুগল অ্যাকাউন্টের ইমেইল ভেরিফাইড নয়।');
  }
  const cleanStudentId = safeId(student.id);
  const cleanUid = safeId(user.uid);
  const bindingId = `${cleanStudentId}__${cleanUid}`;
  const path = `schools/${DEFAULT_SCHOOL_ID}/guardianSubscribers/${bindingId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianSubscribers', bindingId);
  const safePortalId = clampStr(portalUserId || student.portalUserId || '', 64);
  const safeStudentName = clampStr(student.nameBn || 'শিক্ষার্থী', 160);
  const bindingSig = `${safePortalId}::${safeStudentName}`;
  const forceRefresh = Boolean(options?.forceRefresh);

  // Skip redundant reads/writes when this device already confirmed this exact binding
  if (!forceRefresh && guardianBoundCache.get(bindingId) === bindingSig) {
    if (!isFirestoreWriteQuotaExhausted()) {
      void ensureGuardianAccessLinksInFirestore(student, user).catch(() => {});
    }
    return { bindingId, alreadyBound: true };
  }

  // Try a read-only check first (even during write-quota cooldown, binding may already exist)
  let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existingSnap = await getDoc(ref);
  } catch {
    try {
      existingSnap = await getDocFromServer(ref);
    } catch {
      existingSnap = null;
    }
  }

  if (existingSnap?.exists()) {
    const existingData = existingSnap.data() as Record<string, any> | undefined;
    const matchesExisting =
      existingData?.portalUserId === safePortalId &&
      existingData?.studentNameBn === safeStudentName;
    if (matchesExisting) {
      guardianBoundCache.set(bindingId, bindingSig);
      writeLocalJsonMap(GUARDIAN_BOUND_CACHE_KEY, guardianBoundCache);
      if (!isFirestoreWriteQuotaExhausted()) {
        await ensureGuardianAccessLinksInFirestore(student, user).catch(() => {});
      }
      return { bindingId, alreadyBound: true };
    }
    if (isFirestoreWriteQuotaExhausted()) {
      guardianBoundCache.set(bindingId, bindingSig);
      writeLocalJsonMap(GUARDIAN_BOUND_CACHE_KEY, guardianBoundCache);
      return { bindingId, alreadyBound: true };
    }
  }

  if (isFirestoreWriteQuotaExhausted()) {
    if (guardianBoundCache.has(bindingId)) {
      return { bindingId, alreadyBound: true };
    }
    throw new Error('RESOURCE_EXHAUSTED: আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে)।');
  }

  try {
    if (existingSnap?.exists()) {
      await updateDoc(ref, {
        portalUserId: safePortalId,
        studentNameBn: safeStudentName,
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await setDoc(ref, {
          id: bindingId,
          studentId: cleanStudentId,
          portalUserId: safePortalId,
          studentNameBn: safeStudentName,
          guardianUid: cleanUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (writeErr: any) {
        const writeMsg = String(writeErr?.message || writeErr?.code || '');
        if (writeMsg.includes('permission-denied') || writeMsg.includes('already-exists')) {
          await updateDoc(ref, {
            portalUserId: safePortalId,
            studentNameBn: safeStudentName,
            updatedAt: serverTimestamp(),
          });
        } else {
          throw writeErr;
        }
      }
    }
    guardianBoundCache.set(bindingId, bindingSig);
    writeLocalJsonMap(GUARDIAN_BOUND_CACHE_KEY, guardianBoundCache);
    await ensureGuardianAccessLinksInFirestore(student, user).catch(() => {});
    return { bindingId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureGuardianAccessLinksInFirestore(
  student: Student,
  user: User
): Promise<void> {
  if (!user?.emailVerified || !student?.id || isFirestoreWriteQuotaExhausted()) return;
  const cleanUid = safeId(user.uid);
  const cleanStudentId = safeId(student.id);
  const cleanClassId = clampStr(student.classId || 'class_1', 64);
  const cleanSection = clampStr(student.section || '', 32);
  const cacheKey = `${cleanUid}__${cleanStudentId}__${cleanClassId}`;
  const cacheVal = cleanSection || '1';
  if (guardianAccessLinksCache.get(cacheKey) === cacheVal) {
    return;
  }

  try {
    const userRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianUsers', cleanUid);
    const userSnap = await getDoc(userRef).catch(() => null);
    const existingUser = userSnap?.exists() ? (userSnap.data() as Record<string, any>) : undefined;
    if (
      !userSnap?.exists() ||
      existingUser?.studentId !== cleanStudentId ||
      existingUser?.classId !== cleanClassId
    ) {
      const userPayload: Record<string, any> = {
        id: cleanUid,
        uid: cleanUid,
        studentId: cleanStudentId,
        classId: cleanClassId,
        ...(cleanSection ? { section: cleanSection } : {}),
        updatedAt: serverTimestamp(),
      };
      if (userSnap?.exists()) {
        await updateDoc(userRef, userPayload);
      } else {
        await setDoc(userRef, {
          ...userPayload,
          createdAt: serverTimestamp(),
        });
      }
    }

    const linkDocId = safeId(`${cleanClassId}__${cleanUid}`);
    const linkRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianClassLinks', linkDocId);
    const linkSnap = await getDoc(linkRef).catch(() => null);
    const existingLink = linkSnap?.exists() ? (linkSnap.data() as Record<string, any>) : undefined;
    // For twins in the same class, keep the existing valid class link instead of overwriting back and forth
    if (!linkSnap?.exists() || existingLink?.classId !== cleanClassId) {
      const linkPayload: Record<string, any> = {
        id: linkDocId,
        classId: cleanClassId,
        studentId: cleanStudentId,
        guardianUid: cleanUid,
        ...(cleanSection ? { section: cleanSection } : {}),
        updatedAt: serverTimestamp(),
      };
      if (linkSnap?.exists()) {
        await updateDoc(linkRef, linkPayload);
      } else {
        await setDoc(linkRef, {
          ...linkPayload,
          createdAt: serverTimestamp(),
        });
      }
    }
    guardianAccessLinksCache.set(cacheKey, cacheVal);
    writeLocalJsonMap(GUARDIAN_ACCESS_LINKS_CACHE_KEY, guardianAccessLinksCache);
  } catch (err) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
  }
}

const ensuredSchoolUids = new Set<string>();
let cachedSchoolOwnerUid: string | null = null;

async function getCachedSchoolOwnerUid(fallbackUid: string): Promise<string> {
  if (cachedSchoolOwnerUid) return cachedSchoolOwnerUid;
  try {
    const schoolSnap = await getDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID));
    if (schoolSnap.exists() && typeof schoolSnap.data()?.ownerUid === 'string') {
      cachedSchoolOwnerUid = safeId(schoolSnap.data()!.ownerUid);
      return cachedSchoolOwnerUid;
    }
  } catch {
    // Non-fatal
  }
  return fallbackUid;
}

const ENSURED_SCHOOL_UIDS_KEY = 'dlikon_fs_ensured_school_uids_v1';
const ensuredSchoolUidMap = readLocalJsonMap(ENSURED_SCHOOL_UIDS_KEY);

export async function ensureSchoolDocument(
  user: User,
  schoolInfo: SchoolInfo,
  options?: { forceCheck?: boolean }
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  const cleanUid = safeId(user.uid);
  const forceCheck = Boolean(options?.forceCheck);
  if (!forceCheck && (ensuredSchoolUids.has(cleanUid) || ensuredSchoolUidMap.has(cleanUid))) {
    ensuredSchoolUids.add(cleanUid);
    return;
  }
  const path = `schools/${DEFAULT_SCHOOL_ID}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID);
  try {
    let snap;
    if (forceCheck) {
      try {
        snap = await getDocFromServer(ref);
      } catch {
        snap = await getDoc(ref);
      }
    } else {
      snap = await getDoc(ref);
    }
    if (!snap.exists()) {
      await setDoc(ref, {
        schoolId: DEFAULT_SCHOOL_ID,
        name: clampStr(schoolInfo.name || 'ডি-লিকন মডেল একাডেমী', 200),
        address: clampStr(schoolInfo.address || '', 300),
        phone: clampStr(schoolInfo.phone || '', 50),
        email: clampStr(schoolInfo.email || '', 150),
        alwaysLockDevices: schoolInfo.alwaysLockDevices !== false,
        developerDataConfirmedLocked: Boolean(schoolInfo.developerDataConfirmedLocked),
        ownerUid: cleanUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cachedSchoolOwnerUid = cleanUid;
    } else if (typeof snap.data()?.ownerUid === 'string') {
      cachedSchoolOwnerUid = safeId(snap.data()!.ownerUid);
    }
    ensuredSchoolUids.add(cleanUid);
    ensuredSchoolUidMap.set(cleanUid, cachedSchoolOwnerUid || cleanUid);
    writeLocalJsonMap(ENSURED_SCHOOL_UIDS_KEY, ensuredSchoolUidMap);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSchoolLockPolicyToFirestore(
  alwaysLockDevices: boolean,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  await ensureSchoolDocument(user, { ...schoolInfo, alwaysLockDevices });
  const path = `schools/${DEFAULT_SCHOOL_ID}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID);
  try {
    await updateDoc(ref, {
      alwaysLockDevices: Boolean(alwaysLockDevices),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDeveloperConfirmLockToFirestore(
  locked: boolean,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  await ensureSchoolDocument(user, { ...schoolInfo, developerDataConfirmedLocked: locked });
  const path = `schools/${DEFAULT_SCHOOL_ID}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID);
  try {
    await updateDoc(ref, {
      developerDataConfirmedLocked: Boolean(locked),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSchoolLockPolicy(
  user: User,
  onPolicy: (alwaysLockDevices: boolean) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (typeof data?.alwaysLockDevices === 'boolean') {
        onPolicy(data.alwaysLockDevices);
      }
    },
    () => {
      // Non-fatal: non-admin guardian sessions rely on backend API or in-person password unlock
    }
  );
}

const cachedAdminScannerByUid = new Map<string, boolean>();

export async function pushSecurityLogToFirestore(
  log: SecurityGatepassLog,
  user: User,
  schoolInfo: SchoolInfo,
  guardianUid?: string,
  extraGuardianUids?: string[]
): Promise<{ guardianCount: number }> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return { guardianCount: 0 };
  await ensureSchoolDocument(user, schoolInfo);

  const cleanLogId = safeId(log.id);
  const cleanStudentId = safeId(log.studentId);
  const path = `schools/${DEFAULT_SCHOOL_ID}/securityLogs/${cleanLogId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'securityLogs', cleanLogId);

  const uidSet = new Set<string>();
  const addValidUid = (candidate: unknown) => {
    if (typeof candidate === 'string' && candidate.trim()) {
      uidSet.add(safeId(candidate.trim()));
    }
  };
  addValidUid(guardianUid);
  if (Array.isArray(extraGuardianUids)) {
    extraGuardianUids.forEach(addValidUid);
  }

  // Pull bound guardian UIDs from cloud student doc (allowed for any authorized admin/owner)
  let studentDocGuardianUids: string[] = [];
  let studentDocExists = false;
  try {
    const stSnap = await getDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId));
    if (stSnap.exists()) {
      studentDocExists = true;
      const stData = stSnap.data();
      addValidUid(stData.guardianUid);
      if (Array.isArray(stData.guardianUids)) {
        studentDocGuardianUids = stData.guardianUids.filter((u: unknown) => typeof u === 'string');
        studentDocGuardianUids.forEach(addValidUid);
      }
    }
  } catch {
    // Non-fatal
  }

  // Cache admin-scanner check per UID to avoid an extra Firestore read on every single ID card scan
  const cleanScannerUid = safeId(user.uid);
  let isAdminScanner = user.email === BOOTSTRAP_ADMIN_EMAIL;
  if (!isAdminScanner) {
    if (cachedAdminScannerByUid.has(cleanScannerUid)) {
      isAdminScanner = cachedAdminScannerByUid.get(cleanScannerUid)!;
    } else {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', cleanScannerUid));
        isAdminScanner = adminSnap.exists();
        cachedAdminScannerByUid.set(cleanScannerUid, isAdminScanner);
      } catch {
        isAdminScanner = false;
      }
    }
  }

  if (isAdminScanner) {
    const subCol = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianSubscribers');
    const discoveredFromSubs: string[] = [];
    try {
      const byStudentSnap = await getDocs(query(subCol, where('studentId', '==', cleanStudentId), limit(10)));
      byStudentSnap.docs.forEach((d) => {
        const gUid = d.data()?.guardianUid;
        if (typeof gUid === 'string' && gUid.trim()) {
          discoveredFromSubs.push(safeId(gUid.trim()));
          addValidUid(gUid);
        }
      });
    } catch {
      // Non-fatal
    }
    if (log.portalUserId) {
      try {
        const byPortalSnap = await getDocs(
          query(subCol, where('portalUserId', '==', clampStr(log.portalUserId, 64)), limit(10))
        );
        byPortalSnap.docs.forEach((d) => {
          const gUid = d.data()?.guardianUid;
          if (typeof gUid === 'string' && gUid.trim()) {
            discoveredFromSubs.push(safeId(gUid.trim()));
            addValidUid(gUid);
          }
        });
      } catch {
        // Non-fatal
      }
    }

    // Opportunistically mirror discovered guardian UIDs back onto students/{studentId}
    if (studentDocExists && discoveredFromSubs.length > 0) {
      const mergedForStudent = Array.from(uidSet).slice(0, 10);
      const missingOnStudent = mergedForStudent.some((u) => !studentDocGuardianUids.includes(u));
      if (missingOnStudent) {
        updateDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId), {
          guardianUid: mergedForStudent[0],
          guardianUids: mergedForStudent,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
  }

  const boundedGuardianUids = Array.from(uidSet).slice(0, 10);

  const payload: Record<string, any> = {
    id: cleanLogId,
    studentId: cleanStudentId,
    studentNameBn: clampStr(log.studentNameBn, 160),
    studentRoll: Number(log.studentRoll) || 0,
    classNameBn: clampStr(log.classNameBn, 80),
    action: log.action === 'exit' ? 'exit' : 'entry',
    timestamp: clampStr(log.timestamp, 64),
    serverTimestamp: typeof log.serverTimestamp === 'number' ? log.serverTimestamp : Date.now(),
    status: log.status === 'flagged' ? 'flagged' : 'verified',
    voiceDispatched: Boolean(log.voiceDispatched),
    smsDispatched: Boolean(log.smsDispatched),
    guardianAcknowledged: Boolean(log.guardianAcknowledged),
    ownerUid: safeId(user.uid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (log.scanPurpose === 'gatepass' || log.scanPurpose === 'exam_attendance') {
    payload.scanPurpose = log.scanPurpose;
  }
  if (log.examDetails) {
    try {
      const serialized = JSON.stringify(log.examDetails);
      if (serialized.length <= 4000) {
        payload.examDetailsJson = serialized;
      }
    } catch {
      // Ignore unserializable examDetails
    }
  }
  if (log.gatepassMeta) {
    try {
      const serialized = JSON.stringify(log.gatepassMeta);
      if (serialized.length <= 2000) {
        payload.gatepassMetaJson = serialized;
      }
    } catch {
      // Ignore unserializable gatepassMeta
    }
  }
  if (log.portalUserId) payload.portalUserId = clampStr(log.portalUserId, 64);
  if (log.classId) payload.classId = clampStr(log.classId, 64);
  if (log.guardianResponse) payload.guardianResponse = clampStr(log.guardianResponse, 300);
  if (log.acknowledgedAt) payload.acknowledgedAt = clampStr(log.acknowledgedAt, 64);
  if (log.acknowledgedBy) payload.acknowledgedBy = clampStr(log.acknowledgedBy, 160);
  if (boundedGuardianUids.length > 0) {
    payload.guardianUid = boundedGuardianUids[0];
    payload.guardianUids = boundedGuardianUids;
  }

  try {
    await setDoc(ref, payload);
    return { guardianCount: boundedGuardianUids.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acknowledgeSecurityLogInFirestore(
  logId: string,
  guardianResponse: string,
  acknowledgedBy: string,
  user: User
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  const cleanLogId = safeId(logId);
  const path = `schools/${DEFAULT_SCHOOL_ID}/securityLogs/${cleanLogId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'securityLogs', cleanLogId);

  try {
    await updateDoc(ref, {
      guardianAcknowledged: true,
      guardianResponse: clampStr(guardianResponse, 300),
      acknowledgedAt: new Date().toISOString().slice(0, 64),
      acknowledgedBy: clampStr(acknowledgedBy || 'অভিভাবক', 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function buildStudentFirestorePayload(
  student: Student,
  user: User,
  existingData?: Record<string, any>,
  explicitClear?: boolean | { avatarUrl?: boolean; fatherAvatarUrl?: boolean; motherAvatarUrl?: boolean; parentsCoupleAvatarUrl?: boolean }
): Record<string, any> {
  const cleanStudentId = safeId(student.id);
  const payload: Record<string, any> = {
    id: cleanStudentId,
    nameBn: clampStr(student.nameBn, 160),
    roll: Number(student.roll) || 0,
    classId: clampStr(student.classId, 64),
    ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : safeId(user.uid),
    createdAt: existingData?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (student.section) payload.section = clampStr(student.section, 32);
  if (student.academicYear) payload.academicYear = clampStr(student.academicYear, 24);
  if (student.portalUserId) payload.portalUserId = clampStr(student.portalUserId, 64);
  if (student.indexNo) payload.indexNo = clampStr(student.indexNo, 64);
  if (student.nameEn) payload.nameEn = clampStr(student.nameEn, 160);
  if (student.dob) payload.dob = clampStr(student.dob, 32);
  if (student.birthRegNo) payload.birthRegNo = clampStr(student.birthRegNo, 40);
  if (student.gender) payload.gender = clampStr(student.gender, 24);
  if (student.bloodGroup) payload.bloodGroup = clampStr(student.bloodGroup, 16);
  if (student.religion) payload.religion = clampStr(student.religion, 40);
  if (student.guardianPhone) payload.guardianPhone = clampStr(student.guardianPhone, 32);
  if (student.guardianName) payload.guardianNameBn = clampStr(student.guardianName, 160);
  if (student.guardianRelation) payload.guardianRelation = clampStr(student.guardianRelation, 40);
  if (student.guardianNid) payload.guardianNid = clampStr(student.guardianNid, 40);
  if (student.emergencyPhone) payload.emergencyPhone = clampStr(student.emergencyPhone, 32);
  if (student.guardianPin) payload.guardianPin = clampStr(student.guardianPin, 32);
  if (student.fatherNameBn) payload.fatherNameBn = clampStr(student.fatherNameBn, 160);
  if (student.fatherNameEn) payload.fatherNameEn = clampStr(student.fatherNameEn, 160);
  if (student.fatherDob) payload.fatherDob = clampStr(student.fatherDob, 32);
  if (student.fatherBirthRegNo) payload.fatherBirthRegNo = clampStr(student.fatherBirthRegNo, 40);
  if (student.fatherNid) payload.fatherNid = clampStr(student.fatherNid, 40);
  if (student.fatherPhone) payload.fatherPhone = clampStr(student.fatherPhone, 32);
  if (student.fatherOccupation) payload.fatherOccupation = clampStr(student.fatherOccupation, 100);
  if (student.motherNameBn) payload.motherNameBn = clampStr(student.motherNameBn, 160);
  if (student.motherNameEn) payload.motherNameEn = clampStr(student.motherNameEn, 160);
  if (student.motherDob) payload.motherDob = clampStr(student.motherDob, 32);
  if (student.motherBirthRegNo) payload.motherBirthRegNo = clampStr(student.motherBirthRegNo, 40);
  if (student.motherNid) payload.motherNid = clampStr(student.motherNid, 40);
  if (student.motherPhone) payload.motherPhone = clampStr(student.motherPhone, 32);
  if (student.motherOccupation) payload.motherOccupation = clampStr(student.motherOccupation, 100);
  if (student.familyNameBn) payload.familyNameBn = clampStr(student.familyNameBn, 160);
  if (student.houseNameBn) payload.houseNameBn = clampStr(student.houseNameBn, 120);
  if (student.paraNameBn) payload.paraNameBn = clampStr(student.paraNameBn, 120);
  if (student.villageNameBn) payload.villageNameBn = clampStr(student.villageNameBn, 120);
  if (student.wardNoBn) payload.wardNoBn = clampStr(student.wardNoBn, 32);
  if (student.unionNameBn) payload.unionNameBn = clampStr(student.unionNameBn, 120);
  if (student.upazilaNameBn) payload.upazilaNameBn = clampStr(student.upazilaNameBn, 120);
  if (student.districtNameBn) payload.districtNameBn = clampStr(student.districtNameBn, 120);
  if (student.presentAddress) payload.presentAddress = clampStr(student.presentAddress, 300);
  if (student.permanentAddress) payload.permanentAddress = clampStr(student.permanentAddress, 300);
  if (student.securityQrCode) payload.securityQrCode = clampStr(student.securityQrCode, 160);
  if (student.idCardIssuedYear) payload.idCardIssuedYear = clampStr(student.idCardIssuedYear, 24);
  if (student.idCardValidUntil) payload.idCardValidUntil = clampStr(student.idCardValidUntil, 32);
  payload.unlockEpoch =
    typeof student.unlockEpoch === 'number' && Number.isFinite(student.unlockEpoch)
      ? Math.max(0, Math.floor(student.unlockEpoch))
      : typeof existingData?.unlockEpoch === 'number'
      ? Math.max(0, Math.floor(existingData.unlockEpoch))
      : 0;
  const resolvedGuardianUid =
    typeof student.guardianUid === 'string' && student.guardianUid.trim()
      ? safeId(student.guardianUid.trim())
      : typeof existingData?.guardianUid === 'string' && existingData.guardianUid.trim()
      ? safeId(existingData.guardianUid.trim())
      : '';
  if (resolvedGuardianUid) payload.guardianUid = resolvedGuardianUid;

  const mergedGuardianUids = new Set<string>();
  if (resolvedGuardianUid) mergedGuardianUids.add(resolvedGuardianUid);
  if (Array.isArray(student.guardianUids)) {
    student.guardianUids.forEach((u: unknown) => {
      if (typeof u === 'string' && u.trim()) mergedGuardianUids.add(safeId(u.trim()));
    });
  }
  if (Array.isArray(existingData?.guardianUids)) {
    existingData.guardianUids.forEach((u: unknown) => {
      if (typeof u === 'string' && u.trim()) mergedGuardianUids.add(safeId(u.trim()));
    });
  }
  if (mergedGuardianUids.size > 0) {
    payload.guardianUids = Array.from(mergedGuardianUids).slice(0, 10);
    if (!payload.guardianUid) {
      payload.guardianUid = payload.guardianUids[0];
    }
  }

  const isCleared = (field: 'avatarUrl' | 'fatherAvatarUrl' | 'motherAvatarUrl' | 'parentsCoupleAvatarUrl') =>
    explicitClear === true || Boolean(explicitClear && typeof explicitClear === 'object' && explicitClear[field]);

  const avatar = safePhotoStr(student.avatarUrl);
  const fatherAvatar = safePhotoStr(student.fatherAvatarUrl);
  const motherAvatar = safePhotoStr(student.motherAvatarUrl);
  const coupleAvatar = safePhotoStr(student.parentsCoupleAvatarUrl);

  const existingAvatar = safePhotoStr(existingData?.avatarUrl);
  const existingFather = safePhotoStr(existingData?.fatherAvatarUrl);
  const existingMother = safePhotoStr(existingData?.motherAvatarUrl);
  const existingCouple = safePhotoStr(existingData?.parentsCoupleAvatarUrl);

  if (avatar) payload.avatarUrl = avatar;
  else if (isCleared('avatarUrl') && existingAvatar) payload.avatarUrl = '';
  else if (existingAvatar) payload.avatarUrl = existingAvatar;

  if (fatherAvatar) payload.fatherAvatarUrl = fatherAvatar;
  else if (isCleared('fatherAvatarUrl') && existingFather) payload.fatherAvatarUrl = '';
  else if (existingFather) payload.fatherAvatarUrl = existingFather;

  if (motherAvatar) payload.motherAvatarUrl = motherAvatar;
  else if (isCleared('motherAvatarUrl') && existingMother) payload.motherAvatarUrl = '';
  else if (existingMother) payload.motherAvatarUrl = existingMother;

  if (coupleAvatar) payload.parentsCoupleAvatarUrl = coupleAvatar;
  else if (isCleared('parentsCoupleAvatarUrl') && existingCouple) payload.parentsCoupleAvatarUrl = '';
  else if (existingCouple) payload.parentsCoupleAvatarUrl = existingCouple;

  const guardianSig = safePhotoStr(student.guardianSignatureUrl);
  const existingGuardianSig = safePhotoStr(existingData?.guardianSignatureUrl);
  if (guardianSig) payload.guardianSignatureUrl = guardianSig;
  else if (student.guardianSignatureUrl === '' && existingGuardianSig) payload.guardianSignatureUrl = '';
  else if (existingGuardianSig) payload.guardianSignatureUrl = existingGuardianSig;

  const photoTimestamp = student.photoUpdatedAt || existingData?.photoUpdatedAt;
  if (photoTimestamp) payload.photoUpdatedAt = clampStr(photoTimestamp, 64);

  const metaTimestamp = student.metaUpdatedAt || existingData?.metaUpdatedAt;
  if (metaTimestamp) payload.metaUpdatedAt = clampStr(metaTimestamp, 64);

  return payload;
}

function areStringArraysEqual(a: unknown, b: unknown): boolean {
  const arrA = Array.isArray(a) ? a.filter((v): v is string => typeof v === 'string') : [];
  const arrB = Array.isArray(b) ? b.filter((v): v is string => typeof v === 'string') : [];
  if (arrA.length !== arrB.length) return false;
  for (let i = 0; i < arrA.length; i++) {
    if (arrA[i] !== arrB[i]) return false;
  }
  return true;
}

function hasStudentRecordChangedInFirestore(
  existingData: Record<string, any> | undefined,
  payload: Record<string, any>
): boolean {
  if (!existingData) return true;
  const keysToCompare = [
    'nameBn', 'nameEn', 'classId', 'section', 'academicYear', 'portalUserId', 'indexNo',
    'dob', 'birthRegNo', 'gender', 'bloodGroup', 'religion',
    'guardianPhone', 'guardianNameBn', 'guardianRelation', 'guardianNid', 'emergencyPhone', 'guardianPin',
    'fatherNameBn', 'fatherNameEn', 'fatherDob', 'fatherBirthRegNo', 'fatherNid', 'fatherPhone', 'fatherOccupation',
    'motherNameBn', 'motherNameEn', 'motherDob', 'motherBirthRegNo', 'motherNid', 'motherPhone', 'motherOccupation',
    'familyNameBn', 'houseNameBn', 'paraNameBn', 'villageNameBn', 'wardNoBn', 'unionNameBn', 'upazilaNameBn', 'districtNameBn',
    'presentAddress', 'permanentAddress', 'securityQrCode', 'idCardIssuedYear', 'idCardValidUntil',
    'guardianUid', 'avatarUrl', 'fatherAvatarUrl', 'motherAvatarUrl', 'parentsCoupleAvatarUrl', 'guardianSignatureUrl',
    'photoUpdatedAt', 'metaUpdatedAt',
  ];
  for (const k of keysToCompare) {
    if (String(existingData[k] || '') !== String(payload[k] || '')) return true;
  }
  if ((Number(existingData.roll) || 0) !== (Number(payload.roll) || 0)) return true;
  if ((Number(existingData.unlockEpoch) || 0) !== (Number(payload.unlockEpoch) || 0)) return true;
  if (!areStringArraysEqual(existingData.guardianUids, payload.guardianUids)) return true;
  return false;
}

export async function syncStudentRecordToFirestore(
  student: Student,
  user: User,
  schoolInfo: SchoolInfo,
  explicitClear?: boolean | { avatarUrl?: boolean; fatherAvatarUrl?: boolean; motherAvatarUrl?: boolean; parentsCoupleAvatarUrl?: boolean }
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  await ensureSchoolDocument(user, schoolInfo);

  const cleanStudentId = safeId(student.id);
  const path = `schools/${DEFAULT_SCHOOL_ID}/students/${cleanStudentId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId);

  try {
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? existingSnap.data() : undefined;
    const payload = buildStudentFirestorePayload(student, user, existingData, explicitClear);

    if (existingSnap.exists()) {
      if (!hasStudentRecordChangedInFirestore(existingData, payload)) {
        return;
      }
      await updateDoc(ref, stripImmutableForUpdate(payload));
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function batchPushStudentsToFirestore(
  students: Student[],
  user: User,
  schoolInfo: SchoolInfo,
  onProgress?: (done: number, total: number) => void,
  preloadedExistingStudents?: Partial<Student>[],
  options?: { forceServerRead?: boolean }
): Promise<{ pushedCount: number; unchangedCount: number; failedCount: number; error?: string }> {
  if (!user.emailVerified || students.length === 0 || isFirestoreWriteQuotaExhausted()) {
    return {
      pushedCount: 0,
      unchangedCount: 0,
      failedCount: isFirestoreWriteQuotaExhausted() ? students.length : 0,
      ...(isFirestoreWriteQuotaExhausted() ? { error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' } : {}),
    };
  }

  try {
    await ensureSchoolDocument(user, schoolInfo, { forceCheck: Boolean(options?.forceServerRead) });
  } catch (err) {
    return {
      pushedCount: 0,
      unchangedCount: 0,
      failedCount: students.length,
      error: formatShortFirestoreError(err),
    };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return {
      pushedCount: 0,
      unchangedCount: 0,
      failedCount: students.length,
      error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।',
    };
  }

  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'students');
  const existingMap = new Map<string, Record<string, any>>();
  const useFreshServerRead = Boolean(options?.forceServerRead);
  if (!useFreshServerRead && preloadedExistingStudents && preloadedExistingStudents.length > 0) {
    for (const s of preloadedExistingStudents) {
      if (s?.id) existingMap.set(safeId(s.id), s as Record<string, any>);
    }
  } else {
    try {
      const snap = useFreshServerRead
        ? await getDocsFromServer(query(colRef, limit(ACADEMIC_QUERY_LIMIT)))
        : await getDocs(query(colRef, limit(ACADEMIC_QUERY_LIMIT)));
      snap.docs.forEach((d) => {
        existingMap.set(d.id, d.data());
      });
    } catch {
      try {
        const fallbackSnap = await getDocs(query(colRef, limit(ACADEMIC_QUERY_LIMIT)));
        fallbackSnap.docs.forEach((d) => {
          existingMap.set(d.id, d.data());
        });
      } catch {
        // Non-fatal: per-doc fallback below handles existing docs safely
      }
    }
  }

  const pendingWrites: {
    student: Student;
    cleanId: string;
    existingData?: Record<string, any>;
    payload: Record<string, any>;
  }[] = [];
  let unchangedCount = 0;

  for (const student of students) {
    if (!student?.id || !String(student.nameBn || '').trim() || !String(student.classId || '').trim()) {
      continue;
    }
    const cleanId = safeId(student.id);
    const existingData = existingMap.get(cleanId);
    const payload = buildStudentFirestorePayload(student, user, existingData);
    if (!existingData || hasStudentRecordChangedInFirestore(existingData, payload)) {
      pendingWrites.push({ student, cleanId, existingData, payload });
    } else {
      unchangedCount++;
    }
  }

  if (pendingWrites.length === 0) {
    onProgress?.(students.length, students.length);
    return { pushedCount: 0, unchangedCount, failedCount: 0 };
  }

  const CHUNK_SIZE = 10;
  let pushedCount = 0;
  let failedCount = 0;
  let firstError: string | undefined;

  for (let i = 0; i < pendingWrites.length; i += CHUNK_SIZE) {
    if (isFirestoreWriteQuotaExhausted()) {
      failedCount += pendingWrites.length - i;
      if (!firstError) firstError = 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।';
      break;
    }
    const chunk = pendingWrites.slice(i, i + CHUNK_SIZE);
    try {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', item.cleanId);
        if (item.existingData) {
          batch.update(ref, stripImmutableForUpdate(item.payload));
        } else {
          batch.set(ref, item.payload);
        }
      }
      await batch.commit();
      pushedCount += chunk.length;
    } catch (batchErr) {
      if (isQuotaExhaustedError(batchErr)) {
        markFirestoreWriteQuotaExhausted(batchErr);
        failedCount += pendingWrites.length - i;
        if (!firstError) firstError = formatShortFirestoreError(batchErr);
        break;
      }
      // Fallback one-by-one if a chunk fails for non-quota reasons
      for (const item of chunk) {
        if (isFirestoreWriteQuotaExhausted()) {
          failedCount++;
          continue;
        }
        try {
          await syncStudentRecordToFirestore(item.student, user, schoolInfo);
          pushedCount++;
        } catch (singleErr) {
          if (isQuotaExhaustedError(singleErr)) {
            markFirestoreWriteQuotaExhausted(singleErr);
          }
          if (!firstError) firstError = formatShortFirestoreError(singleErr);
          failedCount++;
        }
      }
    }
    onProgress?.(Math.min(i + chunk.length, pendingWrites.length), pendingWrites.length);
  }

  return {
    pushedCount,
    unchangedCount,
    failedCount,
    ...(firstError ? { error: firstError } : {}),
  };
}

function mapStudentDocFromFirestore(d: { id: string; data: () => Record<string, any> }): Partial<Student> {
  const data = d.data();
  return {
    id: data.id || d.id,
    nameBn: data.nameBn,
    roll: Number(data.roll) || 0,
    classId: data.classId,
    section: typeof data.section === 'string' && data.section ? data.section : 'ক',
    academicYear: typeof data.academicYear === 'string' && data.academicYear ? data.academicYear : '২০২৬',
    portalUserId: data.portalUserId,
    guardianPhone: data.guardianPhone,
    guardianName: data.guardianNameBn,
    guardianPin: data.guardianPin,
    ...(typeof data.nameEn === 'string' && data.nameEn ? { nameEn: data.nameEn } : {}),
    ...(typeof data.indexNo === 'string' && data.indexNo ? { indexNo: data.indexNo } : {}),
    ...(typeof data.dob === 'string' && data.dob ? { dob: data.dob } : {}),
    ...(typeof data.birthRegNo === 'string' && data.birthRegNo ? { birthRegNo: data.birthRegNo } : {}),
    ...(typeof data.gender === 'string' && data.gender ? { gender: data.gender as Student['gender'] } : {}),
    ...(typeof data.bloodGroup === 'string' && data.bloodGroup ? { bloodGroup: data.bloodGroup } : {}),
    ...(typeof data.religion === 'string' && data.religion ? { religion: data.religion } : {}),
    ...(typeof data.guardianRelation === 'string' && data.guardianRelation ? { guardianRelation: data.guardianRelation as Student['guardianRelation'] } : {}),
    ...(typeof data.guardianNid === 'string' && data.guardianNid ? { guardianNid: data.guardianNid } : {}),
    ...(typeof data.emergencyPhone === 'string' && data.emergencyPhone ? { emergencyPhone: data.emergencyPhone } : {}),
    ...(typeof data.fatherNameBn === 'string' && data.fatherNameBn ? { fatherNameBn: data.fatherNameBn } : {}),
    ...(typeof data.fatherNameEn === 'string' && data.fatherNameEn ? { fatherNameEn: data.fatherNameEn } : {}),
    ...(typeof data.fatherDob === 'string' && data.fatherDob ? { fatherDob: data.fatherDob } : {}),
    ...(typeof data.fatherBirthRegNo === 'string' && data.fatherBirthRegNo ? { fatherBirthRegNo: data.fatherBirthRegNo } : {}),
    ...(typeof data.fatherNid === 'string' && data.fatherNid ? { fatherNid: data.fatherNid } : {}),
    ...(typeof data.fatherPhone === 'string' && data.fatherPhone ? { fatherPhone: data.fatherPhone } : {}),
    ...(typeof data.fatherOccupation === 'string' && data.fatherOccupation ? { fatherOccupation: data.fatherOccupation } : {}),
    ...(typeof data.motherNameBn === 'string' && data.motherNameBn ? { motherNameBn: data.motherNameBn } : {}),
    ...(typeof data.motherNameEn === 'string' && data.motherNameEn ? { motherNameEn: data.motherNameEn } : {}),
    ...(typeof data.motherDob === 'string' && data.motherDob ? { motherDob: data.motherDob } : {}),
    ...(typeof data.motherBirthRegNo === 'string' && data.motherBirthRegNo ? { motherBirthRegNo: data.motherBirthRegNo } : {}),
    ...(typeof data.motherNid === 'string' && data.motherNid ? { motherNid: data.motherNid } : {}),
    ...(typeof data.motherPhone === 'string' && data.motherPhone ? { motherPhone: data.motherPhone } : {}),
    ...(typeof data.motherOccupation === 'string' && data.motherOccupation ? { motherOccupation: data.motherOccupation } : {}),
    ...(typeof data.familyNameBn === 'string' && data.familyNameBn ? { familyNameBn: data.familyNameBn } : {}),
    ...(typeof data.houseNameBn === 'string' && data.houseNameBn ? { houseNameBn: data.houseNameBn } : {}),
    ...(typeof data.paraNameBn === 'string' && data.paraNameBn ? { paraNameBn: data.paraNameBn } : {}),
    ...(typeof data.villageNameBn === 'string' && data.villageNameBn ? { villageNameBn: data.villageNameBn } : {}),
    ...(typeof data.wardNoBn === 'string' && data.wardNoBn ? { wardNoBn: data.wardNoBn } : {}),
    ...(typeof data.unionNameBn === 'string' && data.unionNameBn ? { unionNameBn: data.unionNameBn } : {}),
    ...(typeof data.upazilaNameBn === 'string' && data.upazilaNameBn ? { upazilaNameBn: data.upazilaNameBn } : {}),
    ...(typeof data.districtNameBn === 'string' && data.districtNameBn ? { districtNameBn: data.districtNameBn } : {}),
    ...(typeof data.presentAddress === 'string' && data.presentAddress ? { presentAddress: data.presentAddress } : {}),
    ...(typeof data.permanentAddress === 'string' && data.permanentAddress ? { permanentAddress: data.permanentAddress } : {}),
    ...(typeof data.securityQrCode === 'string' && data.securityQrCode ? { securityQrCode: data.securityQrCode } : {}),
    ...(typeof data.idCardIssuedYear === 'string' && data.idCardIssuedYear ? { idCardIssuedYear: data.idCardIssuedYear } : {}),
    ...(typeof data.idCardValidUntil === 'string' && data.idCardValidUntil ? { idCardValidUntil: data.idCardValidUntil } : {}),
    unlockEpoch: typeof data.unlockEpoch === 'number' ? data.unlockEpoch : 0,
    ...(typeof data.guardianUid === 'string' && data.guardianUid ? { guardianUid: data.guardianUid } : {}),
    ...(Array.isArray(data.guardianUids) ? { guardianUids: data.guardianUids } : {}),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    fatherAvatarUrl: typeof data.fatherAvatarUrl === 'string' ? data.fatherAvatarUrl : undefined,
    motherAvatarUrl: typeof data.motherAvatarUrl === 'string' ? data.motherAvatarUrl : undefined,
    parentsCoupleAvatarUrl:
      typeof data.parentsCoupleAvatarUrl === 'string' ? data.parentsCoupleAvatarUrl : undefined,
    guardianSignatureUrl:
      typeof data.guardianSignatureUrl === 'string' ? data.guardianSignatureUrl : undefined,
    photoUpdatedAt: typeof data.photoUpdatedAt === 'string' ? data.photoUpdatedAt : undefined,
    metaUpdatedAt: typeof data.metaUpdatedAt === 'string' ? data.metaUpdatedAt : undefined,
  };
}

export async function pullStudentsFromFirestore(
  user: User
): Promise<Partial<Student>[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/students`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'students');
  const access = await checkCloudStaffAccess(user);

  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };

  if (access.isSchoolWideReader) {
    const q = query(colRef, limit(ACADEMIC_QUERY_LIMIT));
    try {
      const snap = await runServerFirst(q);
      return snap.docs.map((d) =>
        mapStudentDocFromFirestore({ id: d.id, data: () => d.data() as Record<string, any> })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  const uid = safeId(user.uid);
  const queries = [
    query(colRef, where('ownerUid', '==', uid), limit(250)),
    query(colRef, where('guardianUid', '==', uid), limit(100)),
    query(colRef, where('guardianUids', 'array-contains', uid), limit(100)),
  ];
  const results = await Promise.allSettled(queries.map((q) => runServerFirst(q)));
  const merged = new Map<string, Partial<Student>>();
  let anySucceeded = false;
  let firstError: unknown = null;

  for (const res of results) {
    if (res.status === 'fulfilled') {
      anySucceeded = true;
      for (const d of res.value.docs) {
        const mapped = mapStudentDocFromFirestore({
          id: d.id,
          data: () => d.data() as Record<string, any>,
        });
        if (mapped.id) merged.set(mapped.id, mapped);
      }
    } else if (!firstError) {
      firstError = res.reason;
    }
  }

  if (!anySucceeded && firstError) {
    handleFirestoreError(firstError, OperationType.LIST, path);
  }
  return Array.from(merged.values());
}

export function subscribeCloudStudents(
  user: User,
  onStudents: (students: Partial<Student>[], isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/students`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'students');
  let cancelled = false;
  let innerUnsubs: Unsubscribe[] = [];

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        const q = query(colRef, limit(ACADEMIC_QUERY_LIMIT));
        let isFirst = true;
        innerUnsubs = [
          onSnapshot(
            q,
            (snapshot) => {
              if (cancelled) return;
              onStudents(snapshot.docs.map(mapStudentDocFromFirestore), isFirst);
              isFirst = false;
            },
            reportSnapshotError
          ),
        ];
        return;
      }

      const uid = safeId(user.uid);
      const ownerMap = new Map<string, Partial<Student>>();
      const guardianMap = new Map<string, Partial<Student>>();
      const guardianArrayMap = new Map<string, Partial<Student>>();
      const erroredStreams = new Set<string>();
      let isFirst = true;

      const emitMerged = (streamKey: string) => {
        if (cancelled) return;
        erroredStreams.delete(streamKey);
        const combined = new Map<string, Partial<Student>>();
        for (const map of [ownerMap, guardianMap, guardianArrayMap]) {
          for (const [id, stu] of map.entries()) {
            combined.set(id, stu);
          }
        }
        onStudents(Array.from(combined.values()), isFirst);
        isFirst = false;
      };

      const handleStreamErr = (streamKey: string, err: unknown) => {
        if (cancelled) return;
        if (isQuotaExhaustedError(err)) {
          reportSnapshotError(err);
          return;
        }
        erroredStreams.add(streamKey);
        if (erroredStreams.size >= 3) {
          reportSnapshotError(err);
        }
      };

      innerUnsubs = [
        onSnapshot(
          query(colRef, where('ownerUid', '==', uid), limit(250)),
          (snapshot) => {
            ownerMap.clear();
            for (const d of snapshot.docs) {
              const stu = mapStudentDocFromFirestore(d);
              if (stu.id) ownerMap.set(stu.id, stu);
            }
            emitMerged('owner');
          },
          (err) => handleStreamErr('owner', err)
        ),
        onSnapshot(
          query(colRef, where('guardianUid', '==', uid), limit(100)),
          (snapshot) => {
            guardianMap.clear();
            for (const d of snapshot.docs) {
              const stu = mapStudentDocFromFirestore(d);
              if (stu.id) guardianMap.set(stu.id, stu);
            }
            emitMerged('guardian');
          },
          (err) => handleStreamErr('guardian', err)
        ),
        onSnapshot(
          query(colRef, where('guardianUids', 'array-contains', uid), limit(100)),
          (snapshot) => {
            guardianArrayMap.clear();
            for (const d of snapshot.docs) {
              const stu = mapStudentDocFromFirestore(d);
              if (stu.id) guardianArrayMap.set(stu.id, stu);
            }
            emitMerged('guardianArr');
          },
          (err) => handleStreamErr('guardianArr', err)
        ),
      ];
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    for (const u of innerUnsubs) {
      try {
        u();
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

function mapDreamGalleryPhotoDoc(d: { id: string; data: () => Record<string, any> }): DreamGalleryPhoto | null {
  const data = d.data();
  if (typeof data.imageUrl !== 'string' || !data.imageUrl.trim()) return null;
  return {
    id: typeof data.id === 'string' && data.id ? data.id : d.id,
    careerTag: typeof data.careerTag === 'string' && data.careerTag ? data.careerTag : 'অন্যান্য বিশেষ স্বপ্ন',
    titleBn: typeof data.titleBn === 'string' && data.titleBn ? data.titleBn : 'AI স্বপ্ন-ছবি',
    ...(typeof data.captionBn === 'string' ? { captionBn: data.captionBn } : {}),
    imageUrl: data.imageUrl,
    isAiGenerated: typeof data.isAiGenerated === 'boolean' ? data.isAiGenerated : true,
    createdAt: typeof data.createdAtIso === 'string' && data.createdAtIso ? data.createdAtIso : new Date().toISOString(),
  };
}

export async function syncStudentDreamGalleryToFirestore(
  studentId: string,
  photos: DreamGalleryPhoto[],
  user: User,
  schoolInfo?: SchoolInfo
): Promise<{ syncedCount: number; deletedCount: number; skippedOversized: number }> {
  if (!user?.emailVerified || !studentId || isFirestoreWriteQuotaExhausted()) {
    return { syncedCount: 0, deletedCount: 0, skippedOversized: 0 };
  }
  if (schoolInfo) {
    await ensureSchoolDocument(user, schoolInfo);
  }

  const cleanStudentId = safeId(studentId);
  const colPath = `schools/${DEFAULT_SCHOOL_ID}/students/${cleanStudentId}/dreamGallery`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId, 'dreamGallery');

  try {
    const existingSnap = await getDocs(query(colRef, limit(50)));
    const existingMap = new Map<string, Record<string, any>>();
    existingSnap.docs.forEach((d) => existingMap.set(d.id, d.data()));

    const incomingPhotos = Array.isArray(photos) ? photos.slice(0, 30) : [];
    const desiredIds = new Set<string>();
    let syncedCount = 0;
    let deletedCount = 0;
    let skippedOversized = 0;

    for (const item of incomingPhotos) {
      if (!item || typeof item.imageUrl !== 'string' || !item.imageUrl.trim()) continue;
      if (item.imageUrl.length > MAX_FIRESTORE_PHOTO_LEN) {
        skippedOversized++;
        console.warn('[FirestoreSync] Dream gallery photo too large after compression:', item.id, item.imageUrl.length);
        continue;
      }

      const cleanPhotoId = safeId(item.id || `dream_${Date.now()}`);
      desiredIds.add(cleanPhotoId);
      const existingData = existingMap.get(cleanPhotoId);

      const careerTag = clampStr(item.careerTag || 'অন্যান্য বিশেষ স্বপ্ন', 80);
      const titleBn = clampStr(item.titleBn || 'AI স্বপ্ন-ছবি', 160);
      const captionBn = item.captionBn ? clampStr(item.captionBn, 400) : '';
      const imageUrl = item.imageUrl;
      const isAiGenerated = item.isAiGenerated !== false;
      const createdAtIso = clampStr(item.createdAt || new Date().toISOString(), 64);

      if (
        existingData &&
        String(existingData.careerTag || '') === careerTag &&
        String(existingData.titleBn || '') === titleBn &&
        String(existingData.captionBn || '') === captionBn &&
        String(existingData.imageUrl || '') === imageUrl &&
        Boolean(existingData.isAiGenerated) === isAiGenerated
      ) {
        continue;
      }

      const payload: Record<string, any> = {
        id: cleanPhotoId,
        studentId: cleanStudentId,
        careerTag,
        titleBn,
        ...(captionBn ? { captionBn } : {}),
        imageUrl,
        isAiGenerated,
        createdAtIso,
        ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : safeId(user.uid),
        createdAt: existingData?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const photoRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId, 'dreamGallery', cleanPhotoId);
      if (existingData) {
        await updateDoc(photoRef, stripImmutableForUpdate(payload, ['studentId']));
      } else {
        await setDoc(photoRef, payload);
      }
      syncedCount++;
    }

    for (const existingId of existingMap.keys()) {
      if (!desiredIds.has(existingId)) {
        const photoRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId, 'dreamGallery', existingId);
        await deleteDoc(photoRef);
        deletedCount++;
      }
    }

    return { syncedCount, deletedCount, skippedOversized };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, colPath);
  }
}

export async function pullStudentDreamGalleryFromFirestore(
  studentId: string,
  user: User
): Promise<DreamGalleryPhoto[]> {
  if (!user?.emailVerified || !studentId) return [];
  const cleanStudentId = safeId(studentId);
  const colPath = `schools/${DEFAULT_SCHOOL_ID}/students/${cleanStudentId}/dreamGallery`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId, 'dreamGallery');
  const q = query(colRef, limit(30));

  try {
    let snap;
    try {
      snap = await getDocsFromServer(q);
    } catch {
      snap = await getDocs(q);
    }
    return snap.docs
      .map(mapDreamGalleryPhotoDoc)
      .filter((p): p is DreamGalleryPhoto => Boolean(p))
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export function subscribeStudentDreamGallery(
  studentId: string,
  user: User,
  onPhotos: (photos: DreamGalleryPhoto[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified || !studentId) return () => {};
  const cleanStudentId = safeId(studentId);
  const colPath = `schools/${DEFAULT_SCHOOL_ID}/students/${cleanStudentId}/dreamGallery`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId, 'dreamGallery');
  const q = query(colRef, limit(30));

  return onSnapshot(
    q,
    (snapshot) => {
      const photos = snapshot.docs
        .map(mapDreamGalleryPhotoDoc)
        .filter((p): p is DreamGalleryPhoto => Boolean(p))
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      onPhotos(photos);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (wrappedErr: any) {
        onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
      }
    }
  );
}

export async function deleteStudentsFromFirestore(
  studentIds: string[],
  user: User
): Promise<void> {
  if (!user?.emailVerified || !Array.isArray(studentIds) || studentIds.length === 0 || isFirestoreWriteQuotaExhausted()) {
    return;
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.canApproveOrWrite) return;
  for (const rawId of studentIds) {
    if (!rawId || isFirestoreWriteQuotaExhausted()) continue;
    const cleanId = safeId(rawId);
    try {
      await deleteDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanId));
    } catch (err) {
      if (isQuotaExhaustedError(err)) {
        markFirestoreWriteQuotaExhausted(err);
        break;
      }
    }
  }
}

export function subscribeCloudSecurityLogs(
  user: User,
  onLogs: (logs: SecurityGatepassLog[], isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void,
  options?: { isStaffOrAdmin?: boolean }
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  const path = `schools/${DEFAULT_SCHOOL_ID}/securityLogs`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'securityLogs');

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  const mapDoc = (d: any): SecurityGatepassLog => {
    const data = d.data();
    const fallbackServerTs =
      typeof data.serverTimestamp === 'number'
        ? data.serverTimestamp
        : data.createdAt && typeof data.createdAt.toMillis === 'function'
        ? data.createdAt.toMillis()
        : undefined;
    let parsedExamDetails: SecurityGatepassLog['examDetails'];
    if (typeof data.examDetailsJson === 'string' && data.examDetailsJson.trim()) {
      try {
        parsedExamDetails = JSON.parse(data.examDetailsJson);
      } catch {
        parsedExamDetails = undefined;
      }
    }
    let parsedGatepassMeta: SecurityGatepassLog['gatepassMeta'];
    if (typeof data.gatepassMetaJson === 'string' && data.gatepassMetaJson.trim()) {
      try {
        parsedGatepassMeta = JSON.parse(data.gatepassMetaJson);
      } catch {
        parsedGatepassMeta = undefined;
      }
    }
    return {
      id: data.id || d.id,
      studentId: data.studentId,
      portalUserId: typeof data.portalUserId === 'string' ? data.portalUserId : undefined,
      classId: typeof data.classId === 'string' ? data.classId : undefined,
      studentNameBn: data.studentNameBn,
      studentRoll: Number(data.studentRoll) || 0,
      classNameBn: data.classNameBn,
      action: data.action === 'exit' ? 'exit' : 'entry',
      timestamp: data.timestamp,
      serverTimestamp: fallbackServerTs,
      guardianPhone: '',
      voiceDispatched: Boolean(data.voiceDispatched),
      smsDispatched: Boolean(data.smsDispatched),
      ...(data.scanPurpose === 'exam_attendance' || data.scanPurpose === 'gatepass'
        ? { scanPurpose: data.scanPurpose }
        : {}),
      ...(parsedExamDetails ? { examDetails: parsedExamDetails } : {}),
      ...(parsedGatepassMeta ? { gatepassMeta: parsedGatepassMeta } : {}),
      status: data.status === 'flagged' ? 'flagged' : 'verified',
      guardianAcknowledged: Boolean(data.guardianAcknowledged),
      guardianResponse: data.guardianResponse,
      acknowledgedAt: data.acknowledgedAt,
      acknowledgedBy: data.acknowledgedBy,
    };
  };

  const isAdminUser = user.email === BOOTSTRAP_ADMIN_EMAIL;
  if (isAdminUser) {
    const q = query(colRef, orderBy('timestamp', 'desc'), limit(100));
    let isFirst = true;
    return onSnapshot(
      q,
      (snapshot) => {
        const logs = snapshot.docs.map(mapDoc);
        logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        onLogs(logs, isFirst);
        isFirst = false;
      },
      reportSnapshotError
    );
  }

  const uid = safeId(user.uid);
  const includeOwnerStream = Boolean(options?.isStaffOrAdmin);
  const ownerMap = new Map<string, SecurityGatepassLog>();
  const guardianMap = new Map<string, SecurityGatepassLog>();
  const guardianArrayMap = new Map<string, SecurityGatepassLog>();
  let isFirst = true;

  const streamKeys = includeOwnerStream ? ['owner', 'guardian', 'guardianArr'] : ['guardian', 'guardianArr'];
  const failedStreams = new Set<string>();
  const handleStreamError = (streamKey: string, error: unknown) => {
    failedStreams.add(streamKey);
    if (isQuotaExhaustedError(error) || failedStreams.size >= streamKeys.length) {
      reportSnapshotError(error);
    } else {
      console.warn(`securityLogs (${streamKey}) listener glitch (other streams active):`, error);
    }
  };

  const emitMerged = (streamKey: string) => {
    failedStreams.delete(streamKey);
    const merged = new Map<string, SecurityGatepassLog>();
    for (const [k, v] of ownerMap.entries()) merged.set(k, v);
    for (const [k, v] of guardianMap.entries()) merged.set(k, v);
    for (const [k, v] of guardianArrayMap.entries()) merged.set(k, v);
    const logs = Array.from(merged.values());
    logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    onLogs(logs, isFirst);
    isFirst = false;
  };

  const unsubOwner = includeOwnerStream
    ? onSnapshot(
        query(colRef, where('ownerUid', '==', uid), limit(250)),
        (snapshot) => {
          ownerMap.clear();
          for (const d of snapshot.docs) {
            const log = mapDoc(d);
            ownerMap.set(log.id, log);
          }
          emitMerged('owner');
        },
        (err) => handleStreamError('owner', err)
      )
    : () => {};

  const unsubGuardian = onSnapshot(
    query(colRef, where('guardianUid', '==', uid), limit(250)),
    (snapshot) => {
      guardianMap.clear();
      for (const d of snapshot.docs) {
        const log = mapDoc(d);
        guardianMap.set(log.id, log);
      }
      emitMerged('guardian');
    },
    (err) => handleStreamError('guardian', err)
  );

  const unsubGuardianArray = onSnapshot(
    query(colRef, where('guardianUids', 'array-contains', uid), limit(250)),
    (snapshot) => {
      guardianArrayMap.clear();
      for (const d of snapshot.docs) {
        const log = mapDoc(d);
        guardianArrayMap.set(log.id, log);
      }
      emitMerged('guardianArr');
    },
    (err) => handleStreamError('guardianArr', err)
  );

  return () => {
    unsubOwner();
    unsubGuardian();
    unsubGuardianArray();
  };
}

export async function pullLatestCloudSecurityLogs(
  user: User,
  options?: { isStaffOrAdmin?: boolean }
): Promise<SecurityGatepassLog[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/securityLogs`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'securityLogs');

  const mapDoc = (d: any): SecurityGatepassLog => {
    const data = d.data();
    const fallbackServerTs =
      typeof data.serverTimestamp === 'number'
        ? data.serverTimestamp
        : data.createdAt && typeof data.createdAt.toMillis === 'function'
        ? data.createdAt.toMillis()
        : undefined;
    let parsedExamDetails: SecurityGatepassLog['examDetails'];
    if (typeof data.examDetailsJson === 'string' && data.examDetailsJson.trim()) {
      try {
        parsedExamDetails = JSON.parse(data.examDetailsJson);
      } catch {
        parsedExamDetails = undefined;
      }
    }
    let parsedGatepassMeta: SecurityGatepassLog['gatepassMeta'];
    if (typeof data.gatepassMetaJson === 'string' && data.gatepassMetaJson.trim()) {
      try {
        parsedGatepassMeta = JSON.parse(data.gatepassMetaJson);
      } catch {
        parsedGatepassMeta = undefined;
      }
    }
    return {
      id: data.id || d.id,
      studentId: data.studentId,
      portalUserId: typeof data.portalUserId === 'string' ? data.portalUserId : undefined,
      classId: typeof data.classId === 'string' ? data.classId : undefined,
      studentNameBn: data.studentNameBn,
      studentRoll: Number(data.studentRoll) || 0,
      classNameBn: data.classNameBn,
      action: data.action === 'exit' ? 'exit' : 'entry',
      timestamp: data.timestamp,
      serverTimestamp: fallbackServerTs,
      guardianPhone: '',
      voiceDispatched: Boolean(data.voiceDispatched),
      smsDispatched: Boolean(data.smsDispatched),
      ...(data.scanPurpose === 'exam_attendance' || data.scanPurpose === 'gatepass'
        ? { scanPurpose: data.scanPurpose }
        : {}),
      ...(parsedExamDetails ? { examDetails: parsedExamDetails } : {}),
      ...(parsedGatepassMeta ? { gatepassMeta: parsedGatepassMeta } : {}),
      status: data.status === 'flagged' ? 'flagged' : 'verified',
      guardianAcknowledged: Boolean(data.guardianAcknowledged),
      guardianResponse: data.guardianResponse,
      acknowledgedAt: data.acknowledgedAt,
      acknowledgedBy: data.acknowledgedBy,
    };
  };

  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };

  try {
    if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
      const snap = await runServerFirst(query(colRef, orderBy('timestamp', 'desc'), limit(100)));
      return snap.docs
        .map(mapDoc)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }

    const uid = safeId(user.uid);
    const merged = new Map<string, SecurityGatepassLog>();
    const queries: Promise<Awaited<ReturnType<typeof getDocs>>>[] = [
      runServerFirst(query(colRef, where('guardianUid', '==', uid), limit(250))),
      runServerFirst(query(colRef, where('guardianUids', 'array-contains', uid), limit(250))),
    ];
    if (options?.isStaffOrAdmin) {
      queries.unshift(runServerFirst(query(colRef, where('ownerUid', '==', uid), limit(250))));
    }
    const settled = await Promise.allSettled(queries);
    let anySucceeded = false;
    let firstErr: unknown = null;
    for (const result of settled) {
      if (result.status === 'fulfilled') {
        anySucceeded = true;
        for (const d of result.value.docs) {
          const log = mapDoc(d);
          if (log.id) merged.set(log.id, log);
        }
      } else if (!firstErr) {
        firstErr = result.reason;
      }
    }
    if (!anySucceeded && firstErr) {
      throw firstErr;
    }
    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncLibraryMaterialToFirestore(
  material: LibraryMaterial,
  user: User,
  schoolInfo: SchoolInfo
): Promise<{ ok: boolean; error?: string }> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Google ক্লাউড সাইন ইন প্রয়োজন বা দৈনিক কোটা পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.authorized) {
    return { ok: false, error: 'শুধুমাত্র অনুমোদিত শিক্ষক/কর্মকর্তা ক্লাউডে বই বা নোট আপলোড করতে পারবেন।' };
  }
  if (!material.fileUrl || material.fileUrl.length > 1000) {
    return {
      ok: false,
      error: 'বড় ফাইল সরাসরি ক্লাউডে রাখা যায় না — Google Drive বা NCTB PDF লিংক ব্যবহার করুন।',
    };
  }
  if (access.isAdmin) {
    await ensureSchoolDocument(user, schoolInfo).catch(() => {});
  }

  const cleanId = safeId(material.id);
  const path = `schools/${DEFAULT_SCHOOL_ID}/libraryMaterials/${cleanId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'libraryMaterials', cleanId);
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;

    const payload: Record<string, any> = {
      id: cleanId,
      title: clampStr(material.title, 240),
      category: material.category,
      fileType: material.fileType,
      classId: clampStr(material.classId || 'all', 64),
      fileName: clampStr(material.fileName || 'material.pdf', 240),
      mimeType: clampStr(material.mimeType || 'application/octet-stream', 128),
      fileSizeBytes: Math.max(0, Number(material.fileSizeBytes) || 0),
      fileUrl: clampStr(material.fileUrl, 1000),
      isExternalUrl: Boolean(material.isExternalUrl),
      uploadedBy: clampStr(material.uploadedBy || 'শিক্ষক', 160),
      downloadsCount: Math.max(0, Number(material.downloadsCount) || 0),
      academicYear: clampStr(material.academicYear || '২০২৬', 24),
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
      createdAt: existingData?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (material.description) payload.description = clampStr(material.description, 1500);
    if (material.subjectId) payload.subjectId = clampStr(material.subjectId, 64);
    if (material.subjectNameBn) payload.subjectNameBn = clampStr(material.subjectNameBn, 120);
    if (material.chapter) payload.chapter = clampStr(material.chapter, 160);
    if (material.uploadedByRole === 'official' || material.uploadedByRole === 'employee') {
      payload.uploadedByRole = material.uploadedByRole;
    }

    if (existingSnap?.exists()) {
      await updateDoc(ref, stripImmutableForUpdate(payload));
    } else {
      await setDoc(ref, payload);
    }
    return { ok: true };
  } catch (error: any) {
    if (isQuotaExhaustedError(error)) markFirestoreWriteQuotaExhausted(error);
    return { ok: false, error: error?.message || `ত্রুটি (${path})` };
  }
}

export async function deleteLibraryMaterialFromFirestore(
  materialId: string,
  user: User
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  const cleanId = safeId(materialId);
  const path = `schools/${DEFAULT_SCHOOL_ID}/libraryMaterials/${cleanId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'libraryMaterials', cleanId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapLibraryMaterialDoc(d: any): LibraryMaterial {
  const data = d.data() || {};
  const createdAtIso =
    data.createdAt && typeof data.createdAt.toDate === 'function'
      ? data.createdAt.toDate().toISOString()
      : new Date().toISOString();
  const updatedAtIso =
    data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : createdAtIso;
  return {
    id: data.id || d.id,
    title: data.title || '',
    description: data.description || '',
    category: data.category || 'pdf_lecture',
    fileType: data.fileType || 'pdf',
    classId: data.classId || 'all',
    subjectId: data.subjectId || '',
    subjectNameBn: data.subjectNameBn || '',
    chapter: data.chapter || '',
    fileName: data.fileName || 'material.pdf',
    mimeType: data.mimeType || 'application/pdf',
    fileSizeBytes: Number(data.fileSizeBytes) || 0,
    fileUrl: data.fileUrl || '',
    isExternalUrl: Boolean(data.isExternalUrl),
    uploadedBy: data.uploadedBy || 'শিক্ষক',
    uploadedByRole: data.uploadedByRole,
    downloadsCount: Number(data.downloadsCount) || 0,
    academicYear: data.academicYear || '২০২৬',
    createdAt: createdAtIso,
    updatedAt: updatedAtIso,
  } as LibraryMaterial;
}

export async function pullLibraryMaterialsFromFirestore(
  user: User
): Promise<LibraryMaterial[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/libraryMaterials`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'libraryMaterials');
  const q = query(colRef, orderBy('updatedAt', 'desc'), limit(500));

  try {
    let snap;
    try {
      snap = await getDocsFromServer(q);
    } catch {
      snap = await getDocs(q);
    }
    return snap.docs.map(mapLibraryMaterialDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeCloudLibraryMaterials(
  user: User,
  onMaterials: (items: LibraryMaterial[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/libraryMaterials`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'libraryMaterials');
  return onSnapshot(
    query(colRef, orderBy('updatedAt', 'desc'), limit(500)),
    (snapshot) => {
      onMaterials(snapshot.docs.map(mapLibraryMaterialDoc));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrappedErr: any) {
        onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
      }
    }
  );
}

function mapStaffAttendanceDoc(d: any): StaffAttendanceRecord {
  const data = d.data();
  const fallbackServerTs =
    typeof data.serverTimestamp === 'number'
      ? data.serverTimestamp
      : data.updatedAt && typeof data.updatedAt.toMillis === 'function'
      ? data.updatedAt.toMillis()
      : data.createdAt && typeof data.createdAt.toMillis === 'function'
      ? data.createdAt.toMillis()
      : undefined;
  return {
    id: data.id || d.id,
    staffId: data.staffId,
    ...(typeof data.staffCode === 'string' && data.staffCode ? { staffCode: data.staffCode } : {}),
    staffNameBn: data.staffNameBn || 'এমপ্লয়ী',
    designationBn: data.designationBn || 'শিক্ষক',
    date: data.date,
    checkInTime: data.checkInTime || '',
    ...(typeof data.checkInMs === 'number' ? { checkInMs: data.checkInMs } : {}),
    ...(typeof data.checkOutTime === 'string' && data.checkOutTime ? { checkOutTime: data.checkOutTime } : {}),
    ...(typeof data.checkOutMs === 'number' ? { checkOutMs: data.checkOutMs } : {}),
    ...(typeof data.workedMinutes === 'number' ? { workedMinutes: data.workedMinutes } : {}),
    ...(typeof data.workedDurationBn === 'string' && data.workedDurationBn ? { workedDurationBn: data.workedDurationBn } : {}),
    ...(data.action === 'checkout' || data.action === 'checkin' ? { action: data.action } : {}),
    status: data.status === 'late' || data.status === 'leave' ? data.status : 'present',
    ...(typeof data.note === 'string' && data.note ? { note: data.note } : {}),
    serverTimestamp: fallbackServerTs,
  };
}

export async function pushStaffAttendanceToFirestore(
  record: StaffAttendanceRecord,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;

  const cleanAttId = safeId(record.id);
  const cleanStaffId = safeId(record.staffId);
  const cleanUid = safeId(user.uid);
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffAttendance/${cleanAttId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'staffAttendance', cleanAttId);

  const schoolOwnerUid = await getCachedSchoolOwnerUid(cleanUid);

  let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existingSnap = await getDocFromServer(ref);
  } catch {
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }
  }

  const nowTs = typeof record.serverTimestamp === 'number' ? record.serverTimestamp : Date.now();

  try {
    if (existingSnap?.exists()) {
      const updatePayload: Record<string, any> = {
        status: record.status === 'late' || record.status === 'leave' ? record.status : 'present',
        action: record.action === 'checkout' ? 'checkout' : 'checkin',
        serverTimestamp: nowTs,
        updatedAt: serverTimestamp(),
      };
      if (record.designationBn) updatePayload.designationBn = clampStr(record.designationBn, 120);
      if (record.checkInTime) updatePayload.checkInTime = clampStr(record.checkInTime, 40);
      if (typeof record.checkInMs === 'number' && record.checkInMs >= 0) {
        updatePayload.checkInMs = record.checkInMs;
      }
      if (record.checkOutTime) updatePayload.checkOutTime = clampStr(record.checkOutTime, 40);
      if (typeof record.checkOutMs === 'number' && record.checkOutMs >= 0) {
        updatePayload.checkOutMs = record.checkOutMs;
      }
      if (typeof record.workedMinutes === 'number' && record.workedMinutes >= 0) {
        updatePayload.workedMinutes = Math.min(10080, Math.round(record.workedMinutes));
      }
      if (record.workedDurationBn) {
        updatePayload.workedDurationBn = clampStr(record.workedDurationBn, 80);
      }
      if (typeof record.note === 'string') updatePayload.note = clampStr(record.note, 300);
      await updateDoc(ref, updatePayload);
    } else {
      if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      const createPayload: Record<string, any> = {
        id: cleanAttId,
        staffId: cleanStaffId,
        staffNameBn: clampStr(record.staffNameBn || 'এমপ্লয়ী', 160),
        designationBn: clampStr(record.designationBn || 'শিক্ষক', 120),
        date: clampStr(record.date, 24),
        checkInTime: clampStr(record.checkInTime || '', 40),
        action: record.action === 'checkout' ? 'checkout' : 'checkin',
        status: record.status === 'late' || record.status === 'leave' ? record.status : 'present',
        serverTimestamp: nowTs,
        ownerUid: schoolOwnerUid,
        staffUid: cleanUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (record.staffCode) createPayload.staffCode = clampStr(record.staffCode, 40);
      if (typeof record.checkInMs === 'number' && record.checkInMs >= 0) {
        createPayload.checkInMs = record.checkInMs;
      }
      if (record.checkOutTime) createPayload.checkOutTime = clampStr(record.checkOutTime, 40);
      if (typeof record.checkOutMs === 'number' && record.checkOutMs >= 0) {
        createPayload.checkOutMs = record.checkOutMs;
      }
      if (typeof record.workedMinutes === 'number' && record.workedMinutes >= 0) {
        createPayload.workedMinutes = Math.min(10080, Math.round(record.workedMinutes));
      }
      if (record.workedDurationBn) {
        createPayload.workedDurationBn = clampStr(record.workedDurationBn, 80);
      }
      if (record.note) createPayload.note = clampStr(record.note, 300);
      await setDoc(ref, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCloudStaffAttendance(
  user: User,
  onRecords: (records: StaffAttendanceRecord[], isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffAttendance`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'staffAttendance');

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        let isFirst = true;
        innerUnsub = onSnapshot(
          query(colRef, limit(500)),
          (snapshot) => {
            if (cancelled) return;
            const list = snapshot.docs
              .map(mapStaffAttendanceDoc)
              .sort((a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0));
            onRecords(list, isFirst);
            isFirst = false;
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const ownerMap = new Map<string, StaffAttendanceRecord>();
      const staffMap = new Map<string, StaffAttendanceRecord>();
      let isFirst = true;

      const emitMerged = () => {
        const merged = new Map<string, StaffAttendanceRecord>();
        for (const [k, v] of ownerMap.entries()) merged.set(k, v);
        for (const [k, v] of staffMap.entries()) merged.set(k, v);
        const list = Array.from(merged.values()).sort(
          (a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0)
        );
        onRecords(list, isFirst);
        isFirst = false;
      };

      const unsubOwner = onSnapshot(
        query(colRef, where('ownerUid', '==', uid), limit(200)),
        (snapshot) => {
          ownerMap.clear();
          for (const d of snapshot.docs) {
            const rec = mapStaffAttendanceDoc(d);
            ownerMap.set(rec.id, rec);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      const unsubStaff = onSnapshot(
        query(colRef, where('staffUid', '==', uid), limit(200)),
        (snapshot) => {
          staffMap.clear();
          for (const d of snapshot.docs) {
            const rec = mapStaffAttendanceDoc(d);
            staffMap.set(rec.id, rec);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      innerUnsub = () => {
        unsubOwner();
        unsubStaff();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pullLatestCloudStaffAttendance(
  user: User
): Promise<StaffAttendanceRecord[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffAttendance`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'staffAttendance');

  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };

  try {
    const access = await checkCloudStaffAccess(user);
    if (access.isSchoolWideReader) {
      const snap = await runServerFirst(query(colRef, limit(500)));
      return snap.docs
        .map(mapStaffAttendanceDoc)
        .sort((a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0));
    }

    const uid = safeId(user.uid);
    const merged = new Map<string, StaffAttendanceRecord>();
    const [ownerSnap, staffSnap] = await Promise.all([
      runServerFirst(query(colRef, where('ownerUid', '==', uid), limit(200))),
      runServerFirst(query(colRef, where('staffUid', '==', uid), limit(200))),
    ]);
    for (const snap of [ownerSnap, staffSnap]) {
      for (const d of snap.docs) {
        const rec = mapStaffAttendanceDoc(d);
        if (rec.id) merged.set(rec.id, rec);
      }
    }
    return Array.from(merged.values()).sort(
      (a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncStaffAccountToFirestore(
  staff: StaffAccount,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || isFirestoreWriteQuotaExhausted()) return;
  await ensureSchoolDocument(user, schoolInfo);

  const cleanStaffId = safeId(staff.id);
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffAccounts/${cleanStaffId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'staffAccounts', cleanStaffId);

  try {
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? existingSnap.data() : undefined;
    const payload: Record<string, any> = {
      id: cleanStaffId,
      staffCode: clampStr(staff.staffCode, 40),
      role: staff.role === 'official' ? 'official' : 'employee',
      nameBn: clampStr(staff.nameBn, 160),
      designationBn: clampStr(staff.designationBn || 'শিক্ষক', 120),
      phone: clampStr(staff.phone || '01700000000', 32),
      status: staff.status === 'pending' ? 'pending' : 'active',
      unlockEpoch:
        typeof staff.unlockEpoch === 'number' && Number.isFinite(staff.unlockEpoch)
          ? Math.max(0, Math.floor(staff.unlockEpoch))
          : typeof existingData?.unlockEpoch === 'number'
          ? Math.max(0, Math.floor(existingData.unlockEpoch))
          : 0,
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : safeId(user.uid),
      createdAt: existingData?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (staff.indexNo) payload.indexNo = clampStr(staff.indexNo, 64);
    if (staff.nameEn) payload.nameEn = clampStr(staff.nameEn, 160);
    if (staff.email) payload.email = clampStr(staff.email, 160);
    if (staff.categoryKey) payload.categoryKey = clampStr(staff.categoryKey, 40);
    if (typeof staff.baseMonthlySalary === 'number' && staff.baseMonthlySalary >= 0) {
      payload.baseMonthlySalary = Math.min(10000000, Math.round(staff.baseMonthlySalary));
    }
    if (typeof staff.dailyShiftHours === 'number' && staff.dailyShiftHours >= 1) {
      payload.dailyShiftHours = Math.min(24, Math.max(1, Number(staff.dailyShiftHours)));
    }
    if (typeof staff.overtimeHourlyRate === 'number' && staff.overtimeHourlyRate >= 0) {
      payload.overtimeHourlyRate = Math.min(100000, Math.round(staff.overtimeHourlyRate));
    }
    if (typeof staff.avatarUrl === 'string') {
      const safeAvatar = safePhotoStr(staff.avatarUrl);
      if (safeAvatar || staff.avatarUrl === '') payload.avatarUrl = safeAvatar;
    }
    if (typeof staff.signatureUrl === 'string') {
      const safeSig = safePhotoStr(staff.signatureUrl);
      if (safeSig || staff.signatureUrl === '') payload.signatureUrl = safeSig;
    }
    if (staff.fatherOrHusbandName !== undefined) payload.fatherOrHusbandName = clampStr(staff.fatherOrHusbandName, 160);
    if (staff.motherName !== undefined) payload.motherName = clampStr(staff.motherName, 160);
    if (staff.dateOfBirth !== undefined) payload.dateOfBirth = clampStr(staff.dateOfBirth, 32);
    if (staff.gender !== undefined) payload.gender = clampStr(staff.gender, 24);
    if (staff.bloodGroup !== undefined) payload.bloodGroup = clampStr(staff.bloodGroup, 16);
    if (staff.nidNumber !== undefined) payload.nidNumber = clampStr(staff.nidNumber, 48);
    if (staff.passportNumber !== undefined) payload.passportNumber = clampStr(staff.passportNumber, 48);
    if (staff.nationality !== undefined) payload.nationality = clampStr(staff.nationality, 80);
    if (staff.expatCountry !== undefined) payload.expatCountry = clampStr(staff.expatCountry, 80);
    if (staff.presentAddress !== undefined) payload.presentAddress = clampStr(staff.presentAddress, 300);
    if (staff.permanentAddress !== undefined) payload.permanentAddress = clampStr(staff.permanentAddress, 300);
    if (staff.emergencyContactName !== undefined) payload.emergencyContactName = clampStr(staff.emergencyContactName, 160);
    if (staff.emergencyPhone !== undefined) payload.emergencyPhone = clampStr(staff.emergencyPhone, 32);
    if (staff.qualification !== undefined) payload.qualification = clampStr(staff.qualification, 160);
    if (staff.subjectSpecialty !== undefined) payload.subjectSpecialty = clampStr(staff.subjectSpecialty, 160);
    if (typeof staff.experienceYears === 'number' && Number.isFinite(staff.experienceYears)) {
      payload.experienceYears = Math.max(0, Math.min(80, Number(staff.experienceYears)));
    }
    if (staff.joiningDate !== undefined) payload.joiningDate = clampStr(staff.joiningDate, 32);
    if (staff.bankAccountInfo !== undefined) payload.bankAccountInfo = clampStr(staff.bankAccountInfo, 200);
    if (staff.bioNote !== undefined) payload.bioNote = clampStr(staff.bioNote, 600);
    if (staff.profileUpdatedAt !== undefined) payload.profileUpdatedAt = clampStr(staff.profileUpdatedAt, 64);
    if (typeof staff.isAlsoTeacher === 'boolean') payload.isAlsoTeacher = staff.isAlsoTeacher;
    if (typeof staff.isExpatInvestor === 'boolean') payload.isExpatInvestor = staff.isExpatInvestor;
    if (typeof staff.profitSharePct === 'number' && Number.isFinite(staff.profitSharePct)) {
      payload.profitSharePct = Math.max(0, Math.min(100, Number(staff.profitSharePct)));
    }
    if (existingData?.staffUid) {
      payload.staffUid = safeId(existingData.staffUid);
    }

    if (existingSnap.exists() && existingData) {
      const access = await checkCloudStaffAccess(user);
      const userEmailLower = String(user.email || '').trim().toLowerCase();
      const docEmailLower = String(existingData.email || '').trim().toLowerCase();
      const isSelfOnlyStaffEditor =
        !access.canApproveOrWrite &&
        Boolean(userEmailLower) &&
        (docEmailLower === userEmailLower || existingData.staffUid === safeId(user.uid));

      if (isSelfOnlyStaffEditor) {
        const selfPatch: Record<string, any> = {
          staffUid: safeId(user.uid),
          updatedAt: serverTimestamp(),
        };
        const selfAllowedStringKeys = [
          'nameEn', 'avatarUrl', 'signatureUrl',
          'fatherOrHusbandName', 'motherName', 'dateOfBirth', 'gender', 'bloodGroup',
          'nidNumber', 'passportNumber', 'nationality', 'expatCountry',
          'presentAddress', 'permanentAddress', 'emergencyContactName', 'emergencyPhone',
          'qualification', 'subjectSpecialty', 'joiningDate', 'bankAccountInfo', 'bioNote', 'profileUpdatedAt',
        ];
        for (const k of selfAllowedStringKeys) {
          if (payload[k] !== undefined && String(existingData[k] || '') !== String(payload[k] || '')) {
            selfPatch[k] = payload[k];
          }
        }
        if (
          payload.experienceYears !== undefined &&
          (typeof existingData.experienceYears === 'number' ? existingData.experienceYears : null) !== payload.experienceYears
        ) {
          selfPatch.experienceYears = payload.experienceYears;
        }
        const onlyMetaChanged =
          Object.keys(selfPatch).every((k) => k === 'updatedAt' || (k === 'staffUid' && existingData.staffUid === safeId(user.uid)));
        if (onlyMetaChanged) return;
        await updateDoc(ref, selfPatch);
        return;
      }

      const compareStringKeys = [
        'staffCode', 'indexNo', 'role', 'nameBn', 'nameEn', 'designationBn',
        'categoryKey', 'phone', 'email', 'status', 'avatarUrl', 'signatureUrl',
        'fatherOrHusbandName', 'motherName', 'dateOfBirth', 'gender', 'bloodGroup',
        'nidNumber', 'passportNumber', 'nationality', 'expatCountry',
        'presentAddress', 'permanentAddress', 'emergencyContactName', 'emergencyPhone',
        'qualification', 'subjectSpecialty', 'joiningDate', 'bankAccountInfo', 'bioNote', 'profileUpdatedAt',
      ];
      const stringsSame = compareStringKeys.every(
        (k) => String(existingData[k] || '') === String(payload[k] || '')
      );
      const numbersSame =
        (typeof existingData.baseMonthlySalary === 'number' ? existingData.baseMonthlySalary : null) ===
          (typeof payload.baseMonthlySalary === 'number' ? payload.baseMonthlySalary : null) &&
        (typeof existingData.dailyShiftHours === 'number' ? existingData.dailyShiftHours : null) ===
          (typeof payload.dailyShiftHours === 'number' ? payload.dailyShiftHours : null) &&
        (typeof existingData.overtimeHourlyRate === 'number' ? existingData.overtimeHourlyRate : null) ===
          (typeof payload.overtimeHourlyRate === 'number' ? payload.overtimeHourlyRate : null) &&
        (typeof existingData.experienceYears === 'number' ? existingData.experienceYears : null) ===
          (typeof payload.experienceYears === 'number' ? payload.experienceYears : null) &&
        (typeof existingData.profitSharePct === 'number' ? existingData.profitSharePct : null) ===
          (typeof payload.profitSharePct === 'number' ? payload.profitSharePct : null) &&
        (Number(existingData.unlockEpoch) || 0) === (Number(payload.unlockEpoch) || 0) &&
        Boolean(existingData.isAlsoTeacher) === Boolean(payload.isAlsoTeacher) &&
        Boolean(existingData.isExpatInvestor) === Boolean(payload.isExpatInvestor);
      if (stringsSame && numbersSame) return;
      await updateDoc(ref, stripImmutableForUpdate(payload));
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffAccountFromFirestore(
  staffId: string,
  user: User
): Promise<boolean> {
  if (!user.emailVerified || !staffId) return false;
  const cleanStaffId = safeId(staffId);
  if (cleanStaffId === 'staff_principal_mitu') return false;
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffAccounts/${cleanStaffId}`;
  try {
    await deleteDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'staffAccounts', cleanStaffId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return false;
  }
}

export async function pullStaffAccountsFromFirestore(
  user: User
): Promise<StaffAccount[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffAccounts`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'staffAccounts');
  const access = await checkCloudStaffAccess(user);
  const q = access.isSchoolWideReader
    ? query(colRef, limit(300))
    : query(colRef, where('ownerUid', '==', safeId(user.uid)), limit(200));

  try {
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id || d.id,
        staffCode: data.staffCode || '',
        indexNo: typeof data.indexNo === 'string' && data.indexNo ? data.indexNo : undefined,
        role: data.role === 'official' ? 'official' : 'employee',
        categoryKey: typeof data.categoryKey === 'string' ? (data.categoryKey as StaffCategoryKey) : undefined,
        nameBn:
          normalizePartnerDisplayName(
            data.id || d.id,
            data.staffCode || '',
            data.nameBn
          ) || 'শিক্ষক',
        nameEn: typeof data.nameEn === 'string' ? data.nameEn : undefined,
        designationBn: data.designationBn || 'শিক্ষক',
        baseMonthlySalary: typeof data.baseMonthlySalary === 'number' ? data.baseMonthlySalary : undefined,
        dailyShiftHours: typeof data.dailyShiftHours === 'number' ? data.dailyShiftHours : undefined,
        overtimeHourlyRate: typeof data.overtimeHourlyRate === 'number' ? data.overtimeHourlyRate : undefined,
        phone: data.phone || '',
        email: typeof data.email === 'string' ? data.email : undefined,
        password: '',
        status: data.status === 'pending' ? 'pending' : 'active',
        unlockEpoch: typeof data.unlockEpoch === 'number' ? data.unlockEpoch : 0,
        avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
        signatureUrl: typeof data.signatureUrl === 'string' && data.signatureUrl ? data.signatureUrl : undefined,
        fatherOrHusbandName: typeof data.fatherOrHusbandName === 'string' ? data.fatherOrHusbandName : undefined,
        motherName: typeof data.motherName === 'string' ? data.motherName : undefined,
        dateOfBirth: typeof data.dateOfBirth === 'string' ? data.dateOfBirth : undefined,
        gender: typeof data.gender === 'string' ? (data.gender as StaffAccount['gender']) : undefined,
        bloodGroup: typeof data.bloodGroup === 'string' ? data.bloodGroup : undefined,
        nidNumber: typeof data.nidNumber === 'string' ? data.nidNumber : undefined,
        passportNumber: typeof data.passportNumber === 'string' ? data.passportNumber : undefined,
        nationality: typeof data.nationality === 'string' ? data.nationality : undefined,
        expatCountry: typeof data.expatCountry === 'string' ? data.expatCountry : undefined,
        presentAddress: typeof data.presentAddress === 'string' ? data.presentAddress : undefined,
        permanentAddress: typeof data.permanentAddress === 'string' ? data.permanentAddress : undefined,
        emergencyContactName: typeof data.emergencyContactName === 'string' ? data.emergencyContactName : undefined,
        emergencyPhone: typeof data.emergencyPhone === 'string' ? data.emergencyPhone : undefined,
        qualification: typeof data.qualification === 'string' ? data.qualification : undefined,
        subjectSpecialty: typeof data.subjectSpecialty === 'string' ? data.subjectSpecialty : undefined,
        experienceYears: typeof data.experienceYears === 'number' ? data.experienceYears : undefined,
        joiningDate: typeof data.joiningDate === 'string' ? data.joiningDate : undefined,
        bankAccountInfo: typeof data.bankAccountInfo === 'string' ? data.bankAccountInfo : undefined,
        bioNote: typeof data.bioNote === 'string' ? data.bioNote : undefined,
        profileUpdatedAt: typeof data.profileUpdatedAt === 'string' ? data.profileUpdatedAt : undefined,
        isAlsoTeacher: typeof data.isAlsoTeacher === 'boolean' ? data.isAlsoTeacher : undefined,
        isExpatInvestor: typeof data.isExpatInvestor === 'boolean' ? data.isExpatInvestor : undefined,
        profitSharePct: typeof data.profitSharePct === 'number' ? data.profitSharePct : undefined,
        createdAt:
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapDailyAttendanceDoc(d: any): DailyAttendanceRecord {
  const data = d.data();
  let parsedRecords: DailyAttendanceRecord['records'] = {};
  if (typeof data.recordsJson === 'string' && data.recordsJson.trim()) {
    try {
      const obj = JSON.parse(data.recordsJson);
      if (obj && typeof obj === 'object') {
        parsedRecords = obj;
      }
    } catch {
      parsedRecords = {};
    }
  }
  const updatedAtIso =
    data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  return {
    id: data.id || d.id,
    date: data.date || '',
    academicYear: data.academicYear || '২০২৬',
    classId: data.classId || '',
    section: data.section || 'ক',
    records: parsedRecords,
    updatedAt: updatedAtIso,
  };
}

export async function pushDailyAttendanceToFirestore(
  record: DailyAttendanceRecord,
  totalStudentsInClass: number,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || !record?.id || isFirestoreWriteQuotaExhausted()) return;

  const cleanAttId = safeId(record.id);
  const cleanUid = safeId(user.uid);
  const path = `schools/${DEFAULT_SCHOOL_ID}/dailyAttendance/${cleanAttId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyAttendance', cleanAttId);

  const schoolOwnerUid = await getCachedSchoolOwnerUid(cleanUid);

  const entries = Object.values(record.records || {});
  const presentCount = entries.filter((e) => e?.status === 'present').length;
  const lateCount = entries.filter((e) => e?.status === 'late').length;
  const leaveCount = entries.filter((e) => e?.status === 'leave').length;
  const absentCount = entries.filter((e) => e?.status === 'absent').length;
  const totalStudents = Math.min(10000, Math.max(totalStudentsInClass || 0, entries.length));
  const recordsJson = clampStr(JSON.stringify(record.records || {}), 120000) || '{}';

  let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existingSnap = await getDoc(ref);
  } catch {
    existingSnap = null;
  }

  try {
    const academicYear = clampStr(record.academicYear || '২০২৬', 24);
    const section = clampStr(record.section || 'ক', 32);
    if (existingSnap?.exists()) {
      const existingData = existingSnap.data() as Record<string, any> | undefined;
      if (
        existingData &&
        String(existingData.recordsJson || '{}') === recordsJson &&
        String(existingData.academicYear || '') === academicYear &&
        String(existingData.section || '') === section &&
        Number(existingData.totalStudents || 0) === totalStudents
      ) {
        return;
      }
      await updateDoc(ref, {
        academicYear,
        section,
        presentCount,
        absentCount,
        lateCount,
        leaveCount,
        totalStudents,
        recordsJson,
        updatedByUid: cleanUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      await setDoc(ref, {
        id: cleanAttId,
        date: clampStr(record.date, 24),
        academicYear: clampStr(record.academicYear || '২০২৬', 24),
        classId: clampStr(record.classId, 64),
        section: clampStr(record.section || 'ক', 32),
        presentCount,
        absentCount,
        lateCount,
        leaveCount,
        totalStudents,
        recordsJson,
        ownerUid: schoolOwnerUid,
        updatedByUid: cleanUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCloudDailyAttendance(
  user: User,
  onRecords: (records: DailyAttendanceRecord[], isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  const path = `schools/${DEFAULT_SCHOOL_ID}/dailyAttendance`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyAttendance');
  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      const uid = safeId(user.uid);
      const q = access.isSchoolWideReader
        ? query(colRef, orderBy('updatedAt', 'desc'), limit(500))
        : query(colRef, where('ownerUid', '==', uid), limit(200));
      let isFirst = true;
      innerUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (cancelled) return;
          const list = snapshot.docs.map(mapDailyAttendanceDoc);
          onRecords(list, isFirst);
          isFirst = false;
        },
        reportSnapshotError
      );
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pullLatestCloudDailyAttendance(
  user: User
): Promise<DailyAttendanceRecord[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/dailyAttendance`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyAttendance');
  const access = await checkCloudStaffAccess(user);
  const q = access.isSchoolWideReader
    ? query(colRef, orderBy('updatedAt', 'desc'), limit(500))
    : query(colRef, where('ownerUid', '==', safeId(user.uid)), limit(200));

  try {
    let snap;
    try {
      snap = await getDocsFromServer(q);
    } catch {
      snap = await getDocs(q);
    }
    return snap.docs.map(mapDailyAttendanceDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function pushStaffLeaveToFirestore(
  leave: StaffLeaveRequest,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || !leave?.id || isFirestoreWriteQuotaExhausted()) return;

  const cleanLeaveId = safeId(leave.id);
  const cleanUid = safeId(user.uid);
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffLeaves/${cleanLeaveId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'staffLeaves', cleanLeaveId);

  const schoolOwnerUid = await getCachedSchoolOwnerUid(cleanUid);

  let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existingSnap = await getDocFromServer(ref);
  } catch {
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }
  }

  try {
    if (existingSnap?.exists()) {
      await updateDoc(ref, {
        status: leave.status === 'approved' || leave.status === 'rejected' ? leave.status : 'pending',
        ...(leave.reviewedBy ? { reviewedBy: clampStr(leave.reviewedBy, 160) } : {}),
        ...(leave.reviewNote ? { reviewNote: clampStr(leave.reviewNote, 500) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      const targetStatus =
        leave.status === 'approved' || leave.status === 'rejected' ? leave.status : 'pending';
      await setDoc(ref, {
        id: cleanLeaveId,
        staffId: safeId(leave.staffId),
        ...(leave.staffCode ? { staffCode: clampStr(leave.staffCode, 40) } : {}),
        staffNameBn: clampStr(leave.staffNameBn || 'এমপ্লয়ী', 160),
        designationBn: clampStr(leave.designationBn || 'শিক্ষক', 120),
        startDate: clampStr(leave.startDate, 24),
        endDate: clampStr(leave.endDate, 24),
        daysCount: Math.max(1, Math.min(60, Math.round(leave.daysCount || 1))),
        leaveType: leave.leaveType || 'casual',
        reason: clampStr(leave.reason || 'ব্যক্তিগত কারণ', 500),
        status: 'pending',
        ...(leave.reviewedBy ? { reviewedBy: clampStr(leave.reviewedBy, 160) } : {}),
        ...(leave.reviewNote ? { reviewNote: clampStr(leave.reviewNote, 500) } : {}),
        ownerUid: schoolOwnerUid,
        staffUid: cleanUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (targetStatus !== 'pending') {
        await updateDoc(ref, {
          status: targetStatus,
          ...(leave.reviewedBy ? { reviewedBy: clampStr(leave.reviewedBy, 160) } : {}),
          ...(leave.reviewNote ? { reviewNote: clampStr(leave.reviewNote, 500) } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffLeaveFromFirestore(
  leaveId: string,
  user: User
): Promise<void> {
  if (!user.emailVerified || !leaveId || isFirestoreWriteQuotaExhausted()) return;
  const cleanLeaveId = safeId(leaveId);
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffLeaves/${cleanLeaveId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'staffLeaves', cleanLeaveId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapStaffLeaveDoc(d: { id: string; data: () => Record<string, any> }): StaffLeaveRequest {
  const data = d.data();
  return {
    id: data.id || d.id,
    staffId: data.staffId || '',
    staffCode: data.staffCode || undefined,
    staffNameBn: data.staffNameBn || '',
    designationBn: data.designationBn || 'শিক্ষক',
    startDate: data.startDate || '',
    endDate: data.endDate || '',
    daysCount: Number(data.daysCount) || 1,
    leaveType: data.leaveType || 'casual',
    reason: data.reason || '',
    status: data.status || 'pending',
    reviewedBy: data.reviewedBy || undefined,
    reviewNote: data.reviewNote || undefined,
    createdAt:
      data.createdAt && typeof data.createdAt.toDate === 'function'
        ? data.createdAt.toDate().toISOString()
        : new Date().toISOString(),
    updatedAt:
      data.updatedAt && typeof data.updatedAt.toDate === 'function'
        ? data.updatedAt.toDate().toISOString()
        : new Date().toISOString(),
  };
}

export async function pullStaffLeavesFromFirestore(
  user: User
): Promise<StaffLeaveRequest[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffLeaves`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'staffLeaves');

  try {
    const access = await checkCloudStaffAccess(user);
    if (access.isSchoolWideReader) {
      const snap = await getDocs(query(colRef, limit(300)));
      return snap.docs.map(mapStaffLeaveDoc);
    }
    const uid = safeId(user.uid);
    const [ownerSnap, staffSnap] = await Promise.all([
      getDocs(query(colRef, where('ownerUid', '==', uid), limit(200))),
      getDocs(query(colRef, where('staffUid', '==', uid), limit(200))),
    ]);
    const map = new Map<string, StaffLeaveRequest>();
    for (const snap of [ownerSnap, staffSnap]) {
      for (const d of snap.docs) {
        const mapped = mapStaffLeaveDoc(d);
        map.set(mapped.id, mapped);
      }
    }
    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeCloudStaffLeaves(
  user: User,
  onLeaves: (leaves: StaffLeaveRequest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffLeaves`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'staffLeaves');

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        innerUnsub = onSnapshot(
          query(colRef, limit(300)),
          (snapshot) => {
            if (cancelled) return;
            const list = snapshot.docs
              .map(mapStaffLeaveDoc)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            onLeaves(list);
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const ownerMap = new Map<string, StaffLeaveRequest>();
      const staffMap = new Map<string, StaffLeaveRequest>();

      const emitMerged = () => {
        const merged = new Map<string, StaffLeaveRequest>();
        for (const [k, v] of ownerMap.entries()) merged.set(k, v);
        for (const [k, v] of staffMap.entries()) merged.set(k, v);
        const list = Array.from(merged.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        onLeaves(list);
      };

      const unsubOwner = onSnapshot(
        query(colRef, where('ownerUid', '==', uid), limit(200)),
        (snapshot) => {
          ownerMap.clear();
          for (const d of snapshot.docs) {
            const mapped = mapStaffLeaveDoc(d);
            ownerMap.set(mapped.id, mapped);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      const unsubStaff = onSnapshot(
        query(colRef, where('staffUid', '==', uid), limit(200)),
        (snapshot) => {
          staffMap.clear();
          for (const d of snapshot.docs) {
            const mapped = mapStaffLeaveDoc(d);
            staffMap.set(mapped.id, mapped);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      innerUnsub = () => {
        unsubOwner();
        unsubStaff();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pushStaffActivityToFirestore(
  activity: StaffActivityLog,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || !activity?.id || isFirestoreWriteQuotaExhausted()) return;

  const cleanActId = safeId(activity.id);
  const cleanUid = safeId(user.uid);
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffActivities/${cleanActId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'staffActivities', cleanActId);

  const schoolOwnerUid = await getCachedSchoolOwnerUid(cleanUid);

  try {
    let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }
    if (existingSnap?.exists()) {
      await updateDoc(ref, {
        title: clampStr(activity.title, 200),
        ...(activity.details ? { details: clampStr(activity.details, 1000) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      await setDoc(ref, {
        id: cleanActId,
        staffId: safeId(activity.staffId),
        staffNameBn: clampStr(activity.staffNameBn || 'এমপ্লয়ী', 160),
        designationBn: clampStr(activity.designationBn || 'শিক্ষক', 120),
        categoryKey: clampStr(activity.categoryKey || 'teacher', 40),
        date: clampStr(activity.date, 24),
        title: clampStr(activity.title, 200),
        ...(activity.details ? { details: clampStr(activity.details, 1000) } : {}),
        timestamp: clampStr(activity.timestamp || new Date().toISOString(), 64),
        ownerUid: schoolOwnerUid,
        staffUid: cleanUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pullStaffActivitiesFromFirestore(
  user: User
): Promise<StaffActivityLog[]> {
  if (!user.emailVerified) return [];
  const path = `schools/${DEFAULT_SCHOOL_ID}/staffActivities`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'staffActivities');
  const isAdminUser = user.email === BOOTSTRAP_ADMIN_EMAIL;

  try {
    if (isAdminUser) {
      const snap = await getDocs(query(colRef, limit(200)));
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          staffId: data.staffId || '',
          staffNameBn: data.staffNameBn || '',
          designationBn: data.designationBn || 'শিক্ষক',
          categoryKey: (data.categoryKey || 'teacher') as StaffCategoryKey,
          date: data.date || '',
          title: data.title || '',
          details: data.details || undefined,
          timestamp: data.timestamp || new Date().toISOString(),
        };
      });
    }
    const uid = safeId(user.uid);
    const [ownerSnap, staffSnap] = await Promise.all([
      getDocs(query(colRef, where('ownerUid', '==', uid), limit(200))),
      getDocs(query(colRef, where('staffUid', '==', uid), limit(200))),
    ]);
    const map = new Map<string, StaffActivityLog>();
    for (const snap of [ownerSnap, staffSnap]) {
      for (const d of snap.docs) {
        const data = d.data();
        const id = data.id || d.id;
        map.set(id, {
          id,
          staffId: data.staffId || '',
          staffNameBn: data.staffNameBn || '',
          designationBn: data.designationBn || 'শিক্ষক',
          categoryKey: (data.categoryKey || 'teacher') as StaffCategoryKey,
          date: data.date || '',
          title: data.title || '',
          details: data.details || undefined,
          timestamp: data.timestamp || new Date().toISOString(),
        });
      }
    }
    return Array.from(map.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// REFERRAL INVITES & LIVE DEVICE PRESENCE TELEMETRY
// ============================================================================

export async function pushSignupInviteToFirestore(
  invite: SignupInvite,
  user: User,
  schoolInfo?: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || !invite?.id || isFirestoreWriteQuotaExhausted()) return;
  const cleanInviteId = safeId(invite.id);
  const cleanUid = safeId(user.uid);
  const path = `schools/${DEFAULT_SCHOOL_ID}/signupInvites/${cleanInviteId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'signupInvites', cleanInviteId);

  try {
    if (user.email === BOOTSTRAP_ADMIN_EMAIL && schoolInfo) {
      await ensureSchoolDocument(user, schoolInfo).catch(() => {});
    }
    let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }

    const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, any>) : null;

    const payload: Record<string, any> = {
      id: cleanInviteId,
      token: clampStr(invite.token, 1500),
      role: invite.role === 'official' || invite.role === 'student' ? invite.role : 'employee',
      targetAccountId: clampStr(invite.targetAccountId, 128),
      registeredNameBn: clampStr(invite.registeredNameBn || 'সদস্য', 160),
      indexNo: clampStr(invite.indexNo || invite.accountCode || cleanInviteId, 64),
      accountCode: clampStr(invite.accountCode || invite.indexNo || cleanInviteId, 64),
      status: invite.status === 'used' || invite.status === 'revoked' ? invite.status : 'pending',
      createdAtIso: clampStr(invite.createdAt || new Date().toISOString(), 64),
      expiresAtIso: clampStr(
        invite.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        64
      ),
      ownerUid: existingData?.ownerUid || cleanUid,
      updatedAt: serverTimestamp(),
    };
    if (invite.designationBn) payload.designationBn = clampStr(invite.designationBn, 120);
    if (invite.classId) payload.classId = clampStr(invite.classId, 64);
    if (invite.classNameBn) payload.classNameBn = clampStr(invite.classNameBn, 80);
    if (typeof invite.roll === 'number' && Number.isFinite(invite.roll)) {
      payload.roll = Math.max(0, Math.min(9999, Math.floor(invite.roll)));
    }
    if (invite.recipientPhone) payload.recipientPhone = clampStr(invite.recipientPhone, 32);
    if (invite.recipientEmail) payload.recipientEmail = clampStr(invite.recipientEmail, 160);
    if (invite.usedAt) payload.usedAtIso = clampStr(invite.usedAt, 64);
    if (invite.createdByName) payload.createdByName = clampStr(invite.createdByName, 160);

    if (existingSnap?.exists() && existingData) {
      const unchanged =
        String(existingData.token || '') === String(payload.token || '') &&
        String(existingData.role || '') === String(payload.role || '') &&
        String(existingData.targetAccountId || '') === String(payload.targetAccountId || '') &&
        String(existingData.registeredNameBn || '') === String(payload.registeredNameBn || '') &&
        String(existingData.designationBn || '') === String(payload.designationBn || '') &&
        String(existingData.indexNo || '') === String(payload.indexNo || '') &&
        String(existingData.accountCode || '') === String(payload.accountCode || '') &&
        String(existingData.status || '') === String(payload.status || '') &&
        String(existingData.usedAtIso || '') === String(payload.usedAtIso || '') &&
        String(existingData.recipientPhone || '') === String(payload.recipientPhone || '') &&
        String(existingData.recipientEmail || '') === String(payload.recipientEmail || '') &&
        String(existingData.classId || '') === String(payload.classId || '') &&
        String(existingData.classNameBn || '') === String(payload.classNameBn || '') &&
        (typeof existingData.roll === 'number' ? existingData.roll : null) ===
          (typeof payload.roll === 'number' ? payload.roll : null);
      if (unchanged) return;
      await updateDoc(ref, payload);
    } else {
      try {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } catch (writeErr: any) {
        const writeErrText = `${writeErr?.code || ''} ${writeErr?.message || ''}`.toLowerCase();
        if (writeErrText.includes('permission-denied') || writeErrText.includes('already-exists')) {
          await updateDoc(ref, payload);
        } else {
          throw writeErr;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCloudSignupInvites(
  user: User,
  onInvites: (invites: SignupInvite[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) return () => {};
  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const startSub = () => {
    if (cancelled) return;
    const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'signupInvites');
    const q = query(colRef, limit(300));

    innerUnsub = onSnapshot(
      q,
      (snap) => {
        if (cancelled) return;
        const list: SignupInvite[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            token: data.token || '',
            role: (data.role || 'employee') as PortalRole,
            targetAccountId: data.targetAccountId || '',
            registeredNameBn: normalizePartnerDisplayName(
              data.targetAccountId,
              data.accountCode || data.indexNo,
              data.registeredNameBn
            ),
            ...(data.designationBn ? { designationBn: data.designationBn } : {}),
            indexNo: data.indexNo || '',
            accountCode: data.accountCode || '',
            ...(data.classId ? { classId: data.classId } : {}),
            ...(data.classNameBn ? { classNameBn: data.classNameBn } : {}),
            ...(typeof data.roll === 'number' ? { roll: data.roll } : {}),
            ...(data.recipientPhone ? { recipientPhone: data.recipientPhone } : {}),
            ...(data.recipientEmail ? { recipientEmail: data.recipientEmail } : {}),
            status: (data.status || 'pending') as 'pending' | 'used' | 'revoked',
            createdAt: data.createdAtIso || new Date().toISOString(),
            expiresAt: data.expiresAtIso || new Date().toISOString(),
            ...(data.usedAtIso ? { usedAt: data.usedAtIso } : {}),
            ...(data.createdByName ? { createdByName: data.createdByName } : {}),
          };
        });
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        onInvites(list);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  };

  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    startSub();
  } else {
    getDoc(doc(db, 'admins', safeId(user.uid)))
      .then((snap) => {
        if (!cancelled && snap.exists()) startSub();
      })
      .catch(() => {});
  }

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function upsertDevicePresenceInFirestore(
  presence: {
    accountId: string;
    role: PortalRole;
    portalCode?: string;
    displayName?: string;
    inviteId?: string;
    activatedViaInvite?: boolean;
    activatedAt?: string;
    pwaInstalled?: boolean;
    deviceLocked?: boolean;
    audioUnlocked?: boolean;
    cloudConnected?: boolean;
    devicePlatform?: 'Android' | 'iOS' | 'Desktop';
    lastSeenAt: number;
  },
  user: User
): Promise<void> {
  if (!user.emailVerified || !presence?.accountId || isFirestoreWriteQuotaExhausted()) return;
  const cleanAccountId = safeId(presence.accountId);
  const cleanUid = safeId(user.uid);
  const presenceId = `${cleanAccountId}__${cleanUid}`;
  const path = `schools/${DEFAULT_SCHOOL_ID}/devicePresence/${presenceId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'devicePresence', presenceId);

  const payload: Record<string, any> = {
    role: presence.role === 'official' || presence.role === 'student' ? presence.role : 'employee',
    lastSeenAt: Number.isFinite(presence.lastSeenAt) ? Math.floor(presence.lastSeenAt) : Date.now(),
    cloudConnected: presence.cloudConnected !== false,
    updatedAt: serverTimestamp(),
  };
  if (presence.portalCode) payload.portalCode = clampStr(presence.portalCode, 64);
  const normalizedPresenceName = normalizePartnerDisplayName(
    presence.accountId,
    presence.portalCode,
    presence.displayName
  );
  if (normalizedPresenceName) payload.displayName = clampStr(normalizedPresenceName, 160);
  if (presence.inviteId) payload.inviteId = clampStr(presence.inviteId, 128);
  if (typeof presence.activatedViaInvite === 'boolean') {
    payload.activatedViaInvite = presence.activatedViaInvite;
  }
  if (presence.activatedAt) payload.activatedAt = clampStr(presence.activatedAt, 64);
  if (typeof presence.pwaInstalled === 'boolean') payload.pwaInstalled = presence.pwaInstalled;
  if (typeof presence.deviceLocked === 'boolean') payload.deviceLocked = presence.deviceLocked;
  if (typeof presence.audioUnlocked === 'boolean') payload.audioUnlocked = presence.audioUnlocked;
  if (
    presence.devicePlatform === 'Android' ||
    presence.devicePlatform === 'iOS' ||
    presence.devicePlatform === 'Desktop'
  ) {
    payload.devicePlatform = presence.devicePlatform;
  }

  try {
    let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
    try {
      existingSnap = await getDoc(ref);
    } catch {
      existingSnap = null;
    }

    if (existingSnap?.exists()) {
      const existingData = existingSnap.data() as Record<string, any> | undefined;
      const flagsUnchanged =
        existingData &&
        String(existingData.role || '') === String(payload.role || '') &&
        String(existingData.portalCode || '') === String(payload.portalCode || '') &&
        String(existingData.displayName || '') === String(payload.displayName || '') &&
        String(existingData.inviteId || '') === String(payload.inviteId || '') &&
        Boolean(existingData.activatedViaInvite) === Boolean(payload.activatedViaInvite) &&
        String(existingData.activatedAt || '') === String(payload.activatedAt || '') &&
        Boolean(existingData.pwaInstalled) === Boolean(payload.pwaInstalled) &&
        Boolean(existingData.deviceLocked) === Boolean(payload.deviceLocked) &&
        Boolean(existingData.audioUnlocked) === Boolean(payload.audioUnlocked) &&
        (existingData.cloudConnected !== false) === (payload.cloudConnected !== false) &&
        String(existingData.devicePlatform || '') === String(payload.devicePlatform || '');
      const prevSeenAt = Number(existingData?.lastSeenAt || 0);
      if (flagsUnchanged && Math.abs((payload.lastSeenAt || 0) - prevSeenAt) < 15 * 60 * 1000) {
        return;
      }
      await updateDoc(ref, payload);
    } else {
      try {
        await setDoc(ref, {
          ...payload,
          id: presenceId,
          accountId: cleanAccountId,
          deviceUid: cleanUid,
          createdAt: serverTimestamp(),
        });
      } catch (writeErr: any) {
        const writeErrText = `${writeErr?.code || ''} ${writeErr?.message || ''}`.toLowerCase();
        if (writeErrText.includes('permission-denied') || writeErrText.includes('already-exists')) {
          await updateDoc(ref, payload);
        } else {
          throw writeErr;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCloudDevicePresence(
  user: User,
  onRecords: (records: DevicePresenceRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) return () => {};
  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const startSub = () => {
    if (cancelled) return;
    const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'devicePresence');
    innerUnsub = onSnapshot(
      query(colRef, limit(500)),
      (snap) => {
        if (cancelled) return;
        const list: DevicePresenceRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const updatedAtIso =
            data.updatedAt && typeof data.updatedAt.toDate === 'function'
              ? data.updatedAt.toDate().toISOString()
              : undefined;
          return {
            id: data.id || d.id,
            accountId: data.accountId || '',
            role: (data.role || 'student') as PortalRole,
            portalCode: data.portalCode || undefined,
            displayName:
              normalizePartnerDisplayName(
                data.accountId,
                data.portalCode,
                data.displayName
              ) || undefined,
            deviceUid: data.deviceUid || undefined,
            inviteId: data.inviteId || undefined,
            activatedViaInvite: Boolean(data.activatedViaInvite),
            activatedAt: data.activatedAt || undefined,
            pwaInstalled: Boolean(data.pwaInstalled),
            deviceLocked: Boolean(data.deviceLocked),
            audioUnlocked: Boolean(data.audioUnlocked),
            cloudConnected: data.cloudConnected !== false,
            devicePlatform: data.devicePlatform || undefined,
            lastSeenAt: typeof data.lastSeenAt === 'number' ? data.lastSeenAt : 0,
            updatedAtIso,
          };
        });
        onRecords(list);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  };

  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    startSub();
  } else {
    getDoc(doc(db, 'admins', safeId(user.uid)))
      .then((snap) => {
        if (!cancelled && snap.exists()) startSub();
      })
      .catch(() => {});
  }

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export interface GuardianSubscriberSummary {
  id: string;
  studentId: string;
  portalUserId: string;
  studentNameBn: string;
  guardianUid: string;
  updatedAtMs: number;
}

export function subscribeCloudGuardianSubscribersForAdmin(
  user: User,
  onRecords: (records: GuardianSubscriberSummary[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) return () => {};
  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const startSub = () => {
    if (cancelled) return;
    const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianSubscribers');
    innerUnsub = onSnapshot(
      query(colRef, limit(500)),
      (snap) => {
        if (cancelled) return;
        const list: GuardianSubscriberSummary[] = snap.docs.map((d) => {
          const data = d.data();
          const updatedAtMs =
            data.updatedAt && typeof data.updatedAt.toMillis === 'function'
              ? data.updatedAt.toMillis()
              : data.createdAt && typeof data.createdAt.toMillis === 'function'
              ? data.createdAt.toMillis()
              : 0;
          return {
            id: data.id || d.id,
            studentId: data.studentId || '',
            portalUserId: data.portalUserId || '',
            studentNameBn: data.studentNameBn || '',
            guardianUid: data.guardianUid || '',
            updatedAtMs,
          };
        });
        onRecords(list);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  };

  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    startSub();
  } else {
    getDoc(doc(db, 'admins', safeId(user.uid)))
      .then((snap) => {
        if (!cancelled && snap.exists()) startSub();
      })
      .catch(() => {});
  }

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function upsertFinalMeritSlipInFirestore(
  slip: StudentFinalMeritSlip,
  student: Student | undefined,
  user: User,
  schoolInfo: SchoolInfo
): Promise<void> {
  if (!user.emailVerified || !slip?.id || !slip?.studentId || isFirestoreWriteQuotaExhausted()) {
    return;
  }
  const cleanId = safeId(slip.id);
  const cleanStudentId = safeId(slip.studentId);
  const path = `schools/${DEFAULT_SCHOOL_ID}/finalMeritSlips/${cleanId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'finalMeritSlips', cleanId);

  const uidSet = new Set<string>();
  const addValidUid = (raw: unknown) => {
    if (typeof raw === 'string' && raw.trim()) {
      const cleaned = safeId(raw.trim());
      if (cleaned) uidSet.add(cleaned);
    }
  };
  if (student?.guardianUid) addValidUid(student.guardianUid);

  try {
    const stuSnap = await getDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId));
    if (stuSnap.exists()) {
      const stuData = stuSnap.data();
      addValidUid(stuData?.guardianUid);
      if (Array.isArray(stuData?.guardianUids)) {
        for (const g of stuData.guardianUids) addValidUid(g);
      }
    }
  } catch {
    // Non-fatal
  }

  if (uidSet.size === 0) {
    try {
      const subSnap = await getDocs(
        query(
          collection(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianSubscribers'),
          where('studentId', '==', cleanStudentId),
          limit(10)
        )
      );
      subSnap.docs.forEach((d) => addValidUid(d.data()?.guardianUid));
    } catch {
      // Non-fatal
    }
  }

  const boundedGuardianUids = Array.from(uidSet).slice(0, 10);

  let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
  try {
    existingSnap = await getDoc(ref);
  } catch {
    existingSnap = null;
  }

  const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, any>) : undefined;
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  const payload: Record<string, any> = {
    id: cleanId,
    studentId: cleanStudentId,
    classId: clampStr(slip.classId || student?.classId || 'class_1', 64),
    academicYear: clampStr(slip.academicYear || '২০২৬', 24),
    guardianCommentEnabled: Boolean(slip.guardianCommentEnabled),
    ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
    updatedAt: serverTimestamp(),
  };

  if (slip.section || student?.section) {
    payload.section = clampStr(slip.section || student?.section || '', 32);
  }
  if (typeof slip.sem1TotalOverride === 'number' && Number.isFinite(slip.sem1TotalOverride)) {
    payload.sem1TotalOverride = Math.min(10000, Math.max(0, slip.sem1TotalOverride));
  }
  if (typeof slip.sem2TotalOverride === 'number' && Number.isFinite(slip.sem2TotalOverride)) {
    payload.sem2TotalOverride = Math.min(10000, Math.max(0, slip.sem2TotalOverride));
  }
  if (typeof slip.sem3TotalOverride === 'number' && Number.isFinite(slip.sem3TotalOverride)) {
    payload.sem3TotalOverride = Math.min(10000, Math.max(0, slip.sem3TotalOverride));
  }
  if (slip.prepExams && typeof slip.prepExams === 'object') {
    const cleanPrep: Record<string, number | null | string> = {};
    const prepKeys = ['term1Mid1', 'term1Mid2', 'term2Mid1', 'term2Mid2', 'annualMid1', 'annualMid2'] as const;
    for (const k of prepKeys) {
      const v = slip.prepExams[k];
      if (typeof v === 'number' && Number.isFinite(v)) {
        cleanPrep[k] = Math.min(10000, Math.max(0, v));
      } else if (v === null) {
        cleanPrep[k] = null;
      }
    }
    if (typeof slip.prepExams.updatedAt === 'string' && slip.prepExams.updatedAt.trim()) {
      cleanPrep.updatedAt = clampStr(slip.prepExams.updatedAt, 64);
    }
    if (Object.keys(cleanPrep).length > 0) {
      payload.prepExams = cleanPrep;
    }
  }
  if (slip.meritPositionOverride) {
    payload.meritPositionOverride = clampStr(slip.meritPositionOverride, 32);
  }
  if (slip.nextClassNameBn) {
    payload.nextClassNameBn = clampStr(slip.nextClassNameBn, 80);
  }
  if (slip.nextRollOverride) {
    payload.nextRollOverride = clampStr(slip.nextRollOverride, 32);
  }
  if (slip.teacherComment !== undefined) {
    payload.teacherComment = clampStr(slip.teacherComment, 600);
  }
  if (slip.teacherCommentUpdatedAt) {
    payload.teacherCommentUpdatedAt = clampStr(slip.teacherCommentUpdatedAt, 64);
  }
  if (slip.teacherCommentUpdatedBy) {
    payload.teacherCommentUpdatedBy = clampStr(slip.teacherCommentUpdatedBy, 160);
  }
  if (slip.guardianCommentEnabledAt) {
    payload.guardianCommentEnabledAt = clampStr(slip.guardianCommentEnabledAt, 64);
  }
  if (slip.guardianCommentEnabledBy) {
    payload.guardianCommentEnabledBy = clampStr(slip.guardianCommentEnabledBy, 160);
  }
  if (slip.guardianComment !== undefined) {
    payload.guardianComment = clampStr(slip.guardianComment, 600);
  }
  if (slip.guardianCommentAt) {
    payload.guardianCommentAt = clampStr(slip.guardianCommentAt, 64);
  }
  if (slip.guardianCommentBy) {
    payload.guardianCommentBy = clampStr(slip.guardianCommentBy, 160);
  }
  if (typeof slip.guardianSignatureUrl === 'string') {
    const safeSig = safePhotoStr(slip.guardianSignatureUrl);
    if (safeSig || slip.guardianSignatureUrl === '') payload.guardianSignatureUrl = safeSig;
  }
  if (slip.issueDateBn) {
    payload.issueDateBn = clampStr(slip.issueDateBn, 64);
  }
  if (slip.updatedBy) {
    payload.updatedBy = clampStr(slip.updatedBy, 160);
  }
  if (boundedGuardianUids.length > 0) {
    payload.guardianUid = boundedGuardianUids[0];
    payload.guardianUids = boundedGuardianUids;
  } else if (existingData?.guardianUid) {
    payload.guardianUid = safeId(existingData.guardianUid);
    if (Array.isArray(existingData.guardianUids) && existingData.guardianUids.length > 0) {
      payload.guardianUids = existingData.guardianUids.slice(0, 10);
    }
  }

  try {
    if (existingSnap?.exists()) {
      await updateDoc(ref, stripImmutableForUpdate(payload, ['studentId']));
    } else {
      if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      try {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } catch (setErr) {
        // Fallback if doc already existed on server while pre-read failed
        if (!isQuotaExhaustedError(setErr)) {
          await updateDoc(ref, stripImmutableForUpdate(payload, ['studentId']));
        } else {
          throw setErr;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, existingSnap?.exists() ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateGuardianMeritCommentInFirestore(
  slipId: string,
  guardianComment: string,
  guardianCommentBy: string,
  user: User,
  guardianSignatureUrl?: string
): Promise<void> {
  if (!user.emailVerified || !slipId || isFirestoreWriteQuotaExhausted()) return;
  const cleanId = safeId(slipId);
  const path = `schools/${DEFAULT_SCHOOL_ID}/finalMeritSlips/${cleanId}`;
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'finalMeritSlips', cleanId);

  const patch: Record<string, any> = {
    guardianComment: clampStr(guardianComment, 600),
    guardianCommentBy: clampStr(guardianCommentBy || 'অভিভাবক', 160),
    guardianCommentAt: new Date().toISOString().slice(0, 64),
    updatedAt: serverTimestamp(),
  };
  if (typeof guardianSignatureUrl === 'string') {
    const safeSig = safePhotoStr(guardianSignatureUrl);
    if (safeSig || guardianSignatureUrl === '') {
      patch.guardianSignatureUrl = safeSig;
    }
  }

  try {
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCloudFinalMeritSlips(
  user: User,
  onSlips: (slips: StudentFinalMeritSlip[], isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user.emailVerified) {
    return () => {};
  }
  const path = `schools/${DEFAULT_SCHOOL_ID}/finalMeritSlips`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'finalMeritSlips');

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  const mapDoc = (d: any): StudentFinalMeritSlip => {
    const data = d.data();
    const updatedAtIso =
      data.updatedAt && typeof data.updatedAt.toDate === 'function'
        ? data.updatedAt.toDate().toISOString()
        : new Date().toISOString();
    return {
      id: data.id || d.id,
      studentId: data.studentId || '',
      classId: data.classId || '',
      section: typeof data.section === 'string' ? data.section : undefined,
      academicYear: data.academicYear || '২০২৬',
      sem1TotalOverride: typeof data.sem1TotalOverride === 'number' ? data.sem1TotalOverride : null,
      sem2TotalOverride: typeof data.sem2TotalOverride === 'number' ? data.sem2TotalOverride : null,
      sem3TotalOverride: typeof data.sem3TotalOverride === 'number' ? data.sem3TotalOverride : null,
      ...(data.prepExams && typeof data.prepExams === 'object' ? { prepExams: data.prepExams } : {}),
      meritPositionOverride: typeof data.meritPositionOverride === 'string' ? data.meritPositionOverride : undefined,
      nextClassNameBn: typeof data.nextClassNameBn === 'string' ? data.nextClassNameBn : undefined,
      nextRollOverride: typeof data.nextRollOverride === 'string' ? data.nextRollOverride : undefined,
      teacherComment: typeof data.teacherComment === 'string' ? data.teacherComment : '',
      teacherCommentUpdatedAt: typeof data.teacherCommentUpdatedAt === 'string' ? data.teacherCommentUpdatedAt : undefined,
      teacherCommentUpdatedBy: typeof data.teacherCommentUpdatedBy === 'string' ? data.teacherCommentUpdatedBy : undefined,
      guardianCommentEnabled: Boolean(data.guardianCommentEnabled),
      guardianCommentEnabledAt: typeof data.guardianCommentEnabledAt === 'string' ? data.guardianCommentEnabledAt : undefined,
      guardianCommentEnabledBy: typeof data.guardianCommentEnabledBy === 'string' ? data.guardianCommentEnabledBy : undefined,
      guardianComment: typeof data.guardianComment === 'string' ? data.guardianComment : '',
      guardianCommentAt: typeof data.guardianCommentAt === 'string' ? data.guardianCommentAt : undefined,
      guardianCommentBy: typeof data.guardianCommentBy === 'string' ? data.guardianCommentBy : undefined,
      guardianSignatureUrl:
        typeof data.guardianSignatureUrl === 'string' ? data.guardianSignatureUrl : undefined,
      issueDateBn: typeof data.issueDateBn === 'string' ? data.issueDateBn : undefined,
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      updatedAt: updatedAtIso,
    };
  };

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        let isFirst = true;
        innerUnsub = onSnapshot(
          query(colRef, limit(ACADEMIC_QUERY_LIMIT)),
          (snapshot) => {
            if (cancelled) return;
            const list = snapshot.docs.map(mapDoc);
            onSlips(list, isFirst);
            isFirst = false;
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const ownerMap = new Map<string, StudentFinalMeritSlip>();
      const guardianMap = new Map<string, StudentFinalMeritSlip>();
      const guardianArrayMap = new Map<string, StudentFinalMeritSlip>();
      let isFirst = true;

      const emitMerged = () => {
        const merged = new Map<string, StudentFinalMeritSlip>();
        for (const [k, v] of ownerMap.entries()) merged.set(k, v);
        for (const [k, v] of guardianMap.entries()) merged.set(k, v);
        for (const [k, v] of guardianArrayMap.entries()) merged.set(k, v);
        onSlips(Array.from(merged.values()), isFirst);
        isFirst = false;
      };

      const unsubOwner = onSnapshot(
        query(colRef, where('ownerUid', '==', uid), limit(500)),
        (snapshot) => {
          ownerMap.clear();
          for (const d of snapshot.docs) {
            const slip = mapDoc(d);
            ownerMap.set(slip.id, slip);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      const unsubGuardian = onSnapshot(
        query(colRef, where('guardianUid', '==', uid), limit(500)),
        (snapshot) => {
          guardianMap.clear();
          for (const d of snapshot.docs) {
            const slip = mapDoc(d);
            guardianMap.set(slip.id, slip);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      const unsubGuardianArray = onSnapshot(
        query(colRef, where('guardianUids', 'array-contains', uid), limit(500)),
        (snapshot) => {
          guardianArrayMap.clear();
          for (const d of snapshot.docs) {
            const slip = mapDoc(d);
            guardianArrayMap.set(slip.id, slip);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      innerUnsub = () => {
        unsubOwner();
        unsubGuardian();
        unsubGuardianArray();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function upsertFinalMeritSlipsBatchInFirestore(
  slips: StudentFinalMeritSlip[],
  students: Student[],
  user: User,
  schoolInfo: SchoolInfo
): Promise<{ ok: boolean; writtenCount: number; failedCount: number; error?: string }> {
  if (!user?.emailVerified) {
    return { ok: false, writtenCount: 0, failedCount: slips.length, error: 'Google ক্লাউড সাইন ইন ভেরিফাইড নয়।' };
  }
  if (!Array.isArray(slips) || slips.length === 0) {
    return { ok: true, writtenCount: 0, failedCount: 0 };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, writtenCount: 0, failedCount: slips.length, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }

  const studentById = new Map(students.map((s) => [s.id, s]));
  let writtenCount = 0;
  let failedCount = 0;
  let firstError: string | undefined;

  const CHUNK = 10;
  for (let i = 0; i < slips.length; i += CHUNK) {
    if (isFirestoreWriteQuotaExhausted()) {
      failedCount += slips.length - i;
      break;
    }
    const slice = slips.slice(i, i + CHUNK);
    await Promise.all(
      slice.map(async (slip) => {
        try {
          await upsertFinalMeritSlipInFirestore(slip, studentById.get(slip.studentId), user, schoolInfo);
          writtenCount++;
        } catch (err: any) {
          failedCount++;
          if (!firstError) firstError = err?.message || String(err);
          if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
        }
      })
    );
  }

  return {
    ok: failedCount === 0,
    writtenCount,
    failedCount,
    ...(firstError ? { error: firstError } : {}),
  };
}

function toFirestoreAcademicDocId(rawKey: string): string {
  const input = String(rawKey || '').trim();
  if (!input) return `doc_${Date.now()}`;
  const normalizedDigits = normalizeBengaliDigits(input)
    .replace(/সাধারণ/g, 'gen')
    .replace(/ক/g, 'ka')
    .replace(/খ/g, 'kha')
    .replace(/গ/g, 'ga')
    .replace(/ঘ/g, 'gha');
  const ascii = normalizedDigits.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const needsHash = ascii !== normalizedDigits;
  if (!needsHash && ascii.length <= 128) {
    return ascii;
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = `_${(hash >>> 0).toString(36)}`;
  return safeId(`${ascii.slice(0, Math.max(1, 128 - suffix.length))}${suffix}`);
}

function sanitizeMarksMapForFirestore(
  rawMarks: Record<string, StudentSubjectMark> | undefined
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  if (!rawMarks || typeof rawMarks !== 'object') return out;
  const entries = Object.entries(rawMarks).slice(0, 30);
  for (const [subKey, val] of entries) {
    if (!subKey || !val || typeof val !== 'object') continue;
    const cleanSubId = clampStr(val.subjectId || subKey, 64);
    if (!cleanSubId) continue;
    const cleanEntry: Record<string, unknown> = {
      subjectId: cleanSubId,
      examMarks:
        typeof val.examMarks === 'number' && Number.isFinite(val.examMarks)
          ? Math.min(1000, Math.max(0, val.examMarks))
          : null,
      calcMarks80:
        typeof val.calcMarks80 === 'number' && Number.isFinite(val.calcMarks80)
          ? Math.min(1000, Math.max(0, val.calcMarks80))
          : null,
      monthlyMarks20:
        typeof val.monthlyMarks20 === 'number' && Number.isFinite(val.monthlyMarks20)
          ? Math.min(100, Math.max(0, val.monthlyMarks20))
          : null,
      totalMarks:
        typeof val.totalMarks === 'number' && Number.isFinite(val.totalMarks)
          ? Math.min(1000, Math.max(0, val.totalMarks))
          : null,
      letterGrade: clampStr(val.letterGrade || 'F', 8),
      gradePoint:
        typeof val.gradePoint === 'number' && Number.isFinite(val.gradePoint)
          ? Math.min(5, Math.max(0, val.gradePoint))
          : 0,
    };
    if (typeof val.updatedAt === 'string' && val.updatedAt.trim()) {
      cleanEntry.updatedAt = clampStr(val.updatedAt, 64);
    }
    if (typeof val.updatedBy === 'string' && val.updatedBy.trim()) {
      cleanEntry.updatedBy = clampStr(val.updatedBy, 120);
    }
    out[cleanSubId] = cleanEntry;
  }
  return out;
}

async function resolveBoundGuardianUidsForStudent(
  cleanStudentId: string,
  studentHint?: Partial<Student> | null
): Promise<string[]> {
  const uidSet = new Set<string>();
  const addValidUid = (candidate: unknown) => {
    if (typeof candidate === 'string' && candidate.trim()) {
      uidSet.add(safeId(candidate.trim()));
    }
  };
  if (studentHint?.guardianUid) addValidUid(studentHint.guardianUid);
  if (Array.isArray(studentHint?.guardianUids)) {
    for (const g of studentHint.guardianUids) addValidUid(g);
  }

  try {
    const stuSnap = await getDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'students', cleanStudentId));
    if (stuSnap.exists()) {
      const stuData = (stuSnap.data() || {}) as Record<string, any>;
      addValidUid(stuData.guardianUid);
      if (Array.isArray(stuData.guardianUids)) {
        for (const g of stuData.guardianUids) addValidUid(g);
      }
    }
  } catch {
    // Non-fatal
  }

  if (uidSet.size === 0) {
    try {
      const subSnap = await getDocs(
        query(
          collection(db, 'schools', DEFAULT_SCHOOL_ID, 'guardianSubscribers'),
          where('studentId', '==', cleanStudentId),
          limit(10)
        )
      );
      subSnap.docs.forEach((d) => addValidUid((d.data() || {})?.guardianUid));
    } catch {
      // Non-fatal
    }
  }

  return Array.from(uidSet).slice(0, 10);
}

export async function upsertExamRecordsInFirestore(
  records: StudentExamRecord[],
  user: User,
  schoolInfo: SchoolInfo,
  studentsHint?: Student[]
): Promise<{ ok: boolean; writtenCount: number; failedCount?: number; error?: string }> {
  if (!user?.emailVerified) {
    return { ok: false, writtenCount: 0, error: 'Google ক্লাউড সাইন ইন ভেরিফাইড নয়।' };
  }
  if (!Array.isArray(records) || records.length === 0) {
    return { ok: true, writtenCount: 0, failedCount: 0 };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, writtenCount: 0, failedCount: records.length, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }

  const deduped = new Map<string, StudentExamRecord>();
  for (const r of records) {
    if (!r || !r.id || !r.studentId || !r.examId || !r.academicYear || !r.classId) continue;
    deduped.set(r.id, r);
  }
  const uniqueList = Array.from(deduped.values());
  if (uniqueList.length === 0) return { ok: true, writtenCount: 0, failedCount: 0 };

  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    await ensureSchoolDocument(user, schoolInfo).catch(() => {});
  }
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));
  const studentHintMap = new Map<string, Student>();
  if (Array.isArray(studentsHint)) {
    for (const s of studentsHint) {
      if (s?.id) studentHintMap.set(safeId(s.id), s);
    }
  }
  const guardianCache = new Map<string, string[]>();
  let writtenCount = 0;
  let failedCount = 0;
  let firstError: string | undefined;

  const CHUNK = 12;
  for (let i = 0; i < uniqueList.length; i += CHUNK) {
    if (isFirestoreWriteQuotaExhausted()) {
      failedCount += uniqueList.length - i;
      break;
    }
    const slice = uniqueList.slice(i, i + CHUNK);
    await Promise.all(
      slice.map(async (rec) => {
        const docId = toFirestoreAcademicDocId(rec.id);
        const cleanStudentId = safeId(rec.studentId);
        const path = `schools/${DEFAULT_SCHOOL_ID}/examRecords/${docId}`;
        const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'examRecords', docId);

        let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
        try {
          existingSnap = await getDoc(ref);
        } catch {
          existingSnap = null;
        }
        const existingData = existingSnap?.exists()
          ? (existingSnap.data() as Record<string, any>)
          : undefined;

        let boundedGuardianUids = guardianCache.get(cleanStudentId);
        if (!boundedGuardianUids) {
          boundedGuardianUids = await resolveBoundGuardianUidsForStudent(
            cleanStudentId,
            studentHintMap.get(cleanStudentId)
          );
          guardianCache.set(cleanStudentId, boundedGuardianUids);
        }

        const cleanMarks = sanitizeMarksMapForFirestore(rec.marks);
        const payload: Record<string, any> = {
          id: docId,
          recordKey: clampStr(rec.id, 160),
          studentId: cleanStudentId,
          examId: clampStr(rec.examId, 64),
          academicYear: clampStr(rec.academicYear, 24),
          classId: clampStr(rec.classId, 64),
          section: clampStr(rec.section || '', 32),
          marks: cleanMarks,
          ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
          updatedAt: serverTimestamp(),
        };

        if (typeof rec.workingDays === 'number' && Number.isFinite(rec.workingDays)) {
          payload.workingDays = Math.min(366, Math.max(0, Math.round(rec.workingDays)));
        }
        if (typeof rec.attendance === 'number' && Number.isFinite(rec.attendance)) {
          payload.attendance = Math.min(366, Math.max(0, Math.round(rec.attendance)));
        }
        if (rec.teacherRemarks !== undefined) {
          payload.teacherRemarks = clampStr(rec.teacherRemarks, 600);
        }
        if (rec.updatedBy) {
          payload.updatedBy = clampStr(rec.updatedBy, 160);
        }
        if (rec.metaUpdatedAt) {
          payload.metaUpdatedAt = clampStr(rec.metaUpdatedAt, 64);
        }
        if (rec.updatedAt) {
          payload.clientUpdatedAt = clampStr(rec.updatedAt, 64);
        }
        if (boundedGuardianUids.length > 0) {
          payload.guardianUid = boundedGuardianUids[0];
          payload.guardianUids = boundedGuardianUids;
        } else if (existingData?.guardianUid) {
          payload.guardianUid = safeId(existingData.guardianUid);
          if (Array.isArray(existingData.guardianUids) && existingData.guardianUids.length > 0) {
            payload.guardianUids = existingData.guardianUids.slice(0, 10);
          }
        }

        if (
          existingData &&
          String(existingData.clientUpdatedAt || '') === String(payload.clientUpdatedAt || '') &&
          String(existingData.metaUpdatedAt || '') === String(payload.metaUpdatedAt || '') &&
          Number(existingData.workingDays ?? -1) === Number(payload.workingDays ?? -1) &&
          Number(existingData.attendance ?? -1) === Number(payload.attendance ?? -1) &&
          String(existingData.teacherRemarks || '') === String(payload.teacherRemarks || '') &&
          String(existingData.guardianUid || '') === String(payload.guardianUid || '') &&
          JSON.stringify(existingData.marks || {}) === JSON.stringify(cleanMarks)
        ) {
          writtenCount++;
          return;
        }

        try {
          if (existingSnap?.exists()) {
            await updateDoc(ref, stripImmutableForUpdate(payload, ['studentId']));
          } else {
            try {
              await setDoc(ref, {
                ...payload,
                createdAt: serverTimestamp(),
              });
            } catch (setErr) {
              if (!isQuotaExhaustedError(setErr)) {
                await updateDoc(ref, stripImmutableForUpdate(payload, ['studentId']));
              } else {
                throw setErr;
              }
            }
          }
          writtenCount++;
        } catch (error: any) {
          failedCount++;
          if (isQuotaExhaustedError(error)) {
            markFirestoreWriteQuotaExhausted(error);
          }
          if (!firstError) {
            firstError = formatShortFirestoreError(error);
          }
        }
      })
    );
  }

  return {
    ok: failedCount === 0,
    writtenCount,
    failedCount,
    ...(firstError ? { error: firstError } : {}),
  };
}

function mapExamRecordDocFromFirestore(d: any): StudentExamRecord {
  const data = (d.data() || {}) as Record<string, any>;
  const updatedAtIso =
    typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
      ? data.clientUpdatedAt
      : data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : undefined;
  const recordId =
    typeof data.recordKey === 'string' && data.recordKey.trim()
      ? data.recordKey
      : data.id || d.id;
  return {
    id: recordId,
    studentId: data.studentId || '',
    examId: data.examId || '',
    academicYear: data.academicYear || '২০২৬',
    classId: data.classId || '',
    section: typeof data.section === 'string' ? data.section : '',
    marks: data.marks && typeof data.marks === 'object' ? data.marks : {},
    ...(typeof data.workingDays === 'number' ? { workingDays: data.workingDays } : {}),
    ...(typeof data.attendance === 'number' ? { attendance: data.attendance } : {}),
    teacherRemarks: typeof data.teacherRemarks === 'string' ? data.teacherRemarks : '',
    ...(typeof data.updatedBy === 'string' ? { updatedBy: data.updatedBy } : {}),
    ...(typeof data.metaUpdatedAt === 'string' ? { metaUpdatedAt: data.metaUpdatedAt } : {}),
    ...(updatedAtIso ? { updatedAt: updatedAtIso } : {}),
  };
}

export function subscribeCloudExamRecords(
  user: User,
  onRecords: (recordsMap: Record<string, StudentExamRecord>, isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/examRecords`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'examRecords');

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        let isFirst = true;
        innerUnsub = onSnapshot(
          query(colRef, limit(ACADEMIC_QUERY_LIMIT)),
          (snapshot) => {
            if (cancelled) return;
            const nextMap: Record<string, StudentExamRecord> = {};
            for (const d of snapshot.docs) {
              const rec = mapExamRecordDocFromFirestore(d);
              if (rec.id && rec.studentId) {
                nextMap[rec.id] = rec;
              }
            }
            onRecords(nextMap, isFirst);
            isFirst = false;
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const ownerMap = new Map<string, StudentExamRecord>();
      const guardianMap = new Map<string, StudentExamRecord>();
      const guardianArrMap = new Map<string, StudentExamRecord>();
      let isFirst = true;

      const emitMerged = () => {
        if (cancelled) return;
        const merged: Record<string, StudentExamRecord> = {};
        for (const [k, v] of ownerMap.entries()) merged[k] = v;
        for (const [k, v] of guardianMap.entries()) merged[k] = v;
        for (const [k, v] of guardianArrMap.entries()) merged[k] = v;
        onRecords(merged, isFirst);
        isFirst = false;
      };

      const unsubOwner = onSnapshot(
        query(colRef, where('ownerUid', '==', uid), limit(500)),
        (snapshot) => {
          ownerMap.clear();
          for (const d of snapshot.docs) {
            const rec = mapExamRecordDocFromFirestore(d);
            if (rec.id && rec.studentId) ownerMap.set(rec.id, rec);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      const unsubGuardian = onSnapshot(
        query(colRef, where('guardianUid', '==', uid), limit(500)),
        (snapshot) => {
          guardianMap.clear();
          for (const d of snapshot.docs) {
            const rec = mapExamRecordDocFromFirestore(d);
            if (rec.id && rec.studentId) guardianMap.set(rec.id, rec);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      const unsubGuardianArr = onSnapshot(
        query(colRef, where('guardianUids', 'array-contains', uid), limit(500)),
        (snapshot) => {
          guardianArrMap.clear();
          for (const d of snapshot.docs) {
            const rec = mapExamRecordDocFromFirestore(d);
            if (rec.id && rec.studentId) guardianArrMap.set(rec.id, rec);
          }
          emitMerged();
        },
        reportSnapshotError
      );

      innerUnsub = () => {
        unsubOwner();
        unsubGuardian();
        unsubGuardianArr();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function upsertMarkSubmissionsInFirestore(
  submissions: MarkEntrySubmission[],
  user: User,
  schoolInfo: SchoolInfo
): Promise<{ ok: boolean; writtenCount: number; failedCount?: number; error?: string }> {
  if (!user?.emailVerified) {
    return { ok: false, writtenCount: 0, error: 'Google ক্লাউড সাইন ইন ভেরিফাইড নয়।' };
  }
  if (!Array.isArray(submissions) || submissions.length === 0) {
    return { ok: true, writtenCount: 0, failedCount: 0 };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, writtenCount: 0, failedCount: submissions.length, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }

  const deduped = new Map<string, MarkEntrySubmission>();
  for (const s of submissions) {
    if (!s || !s.id || !s.examId || !s.academicYear || !s.classId || !s.subjectId) continue;
    deduped.set(s.id, s);
  }
  const uniqueList = Array.from(deduped.values());
  if (uniqueList.length === 0) return { ok: true, writtenCount: 0, failedCount: 0 };

  if (user.email === BOOTSTRAP_ADMIN_EMAIL) {
    await ensureSchoolDocument(user, schoolInfo).catch(() => {});
  }
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));
  let writtenCount = 0;
  let failedCount = 0;
  let firstError: string | undefined;

  const CHUNK = 12;
  for (let i = 0; i < uniqueList.length; i += CHUNK) {
    if (isFirestoreWriteQuotaExhausted()) {
      failedCount += uniqueList.length - i;
      break;
    }
    const slice = uniqueList.slice(i, i + CHUNK);
    await Promise.all(
      slice.map(async (sub) => {
        const docId = toFirestoreAcademicDocId(sub.id);
        const path = `schools/${DEFAULT_SCHOOL_ID}/markEntrySubmissions/${docId}`;
        const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'markEntrySubmissions', docId);

        let existingSnap: Awaited<ReturnType<typeof getDoc>> | null = null;
        try {
          existingSnap = await getDoc(ref);
        } catch {
          existingSnap = null;
        }
        const existingData = existingSnap?.exists()
          ? (existingSnap.data() as Record<string, any>)
          : undefined;

        const validStatus: MarkEntrySubmissionStatus =
          sub.status === 'approved' || sub.status === 'disapproved'
            ? sub.status
            : 'pending_approval';

        const payload: Record<string, any> = {
          id: docId,
          submissionKey: clampStr(sub.id, 200),
          examId: clampStr(sub.examId, 64),
          academicYear: clampStr(sub.academicYear, 24),
          classId: clampStr(sub.classId, 64),
          section: clampStr(sub.section || '', 32),
          subjectId: clampStr(sub.subjectId, 64),
          teacherStaffId: clampStr(sub.teacherStaffId || '', 128),
          teacherNameBn: clampStr(sub.teacherNameBn || 'শিক্ষক', 160),
          enteredCount: Math.min(10000, Math.max(0, Math.round(Number(sub.enteredCount) || 0))),
          totalStudents: Math.min(10000, Math.max(0, Math.round(Number(sub.totalStudents) || 0))),
          status: validStatus,
          submittedAt: clampStr(sub.submittedAt || new Date().toISOString(), 64),
          ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
          updatedAt: serverTimestamp(),
        };

        if (sub.subjectNameBn) payload.subjectNameBn = clampStr(sub.subjectNameBn, 120);
        if (sub.classNameBn) payload.classNameBn = clampStr(sub.classNameBn, 80);
        if (sub.examNameBn) payload.examNameBn = clampStr(sub.examNameBn, 120);
        if (sub.teacherStaffCode) payload.teacherStaffCode = clampStr(sub.teacherStaffCode, 64);
        if (sub.updatedAt) payload.clientUpdatedAt = clampStr(sub.updatedAt, 64);
        if (sub.teacherNote !== undefined) payload.teacherNote = clampStr(sub.teacherNote, 500);
        if (sub.principalDecisionAt) payload.principalDecisionAt = clampStr(sub.principalDecisionAt, 64);
        if (sub.principalNameBn) payload.principalNameBn = clampStr(sub.principalNameBn, 160);
        if (sub.principalStaffCode) payload.principalStaffCode = clampStr(sub.principalStaffCode, 64);
        if (sub.principalComment !== undefined) payload.principalComment = clampStr(sub.principalComment, 600);

        if (
          existingData &&
          String(existingData.clientUpdatedAt || '') === String(payload.clientUpdatedAt || '') &&
          String(existingData.status || '') === String(payload.status || '') &&
          Number(existingData.enteredCount || 0) === Number(payload.enteredCount || 0) &&
          Number(existingData.totalStudents || 0) === Number(payload.totalStudents || 0) &&
          String(existingData.principalDecisionAt || '') === String(payload.principalDecisionAt || '') &&
          String(existingData.principalComment || '') === String(payload.principalComment || '')
        ) {
          writtenCount++;
          return;
        }

        try {
          if (existingSnap?.exists()) {
            await updateDoc(ref, stripImmutableForUpdate(payload));
          } else {
            try {
              await setDoc(ref, {
                ...payload,
                createdAt: serverTimestamp(),
              });
            } catch (setErr) {
              if (!isQuotaExhaustedError(setErr)) {
                await updateDoc(ref, stripImmutableForUpdate(payload));
              } else {
                throw setErr;
              }
            }
          }
          writtenCount++;
        } catch (error: any) {
          failedCount++;
          if (isQuotaExhaustedError(error)) {
            markFirestoreWriteQuotaExhausted(error);
          }
          if (!firstError) {
            firstError = formatShortFirestoreError(error);
          }
        }
      })
    );
  }

  return {
    ok: failedCount === 0,
    writtenCount,
    failedCount,
    ...(firstError ? { error: firstError } : {}),
  };
}

function mapMarkSubmissionDocFromFirestore(d: any): MarkEntrySubmission {
  const data = d.data();
  const updatedAtIso =
    typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
      ? data.clientUpdatedAt
      : data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  const subKey =
    typeof data.submissionKey === 'string' && data.submissionKey.trim()
      ? data.submissionKey
      : data.id || d.id;
  const statusVal: MarkEntrySubmissionStatus =
    data.status === 'approved' || data.status === 'disapproved'
      ? data.status
      : 'pending_approval';
  return {
    id: subKey,
    examId: data.examId || '',
    academicYear: data.academicYear || '২০২৬',
    classId: data.classId || '',
    section: typeof data.section === 'string' ? data.section : '',
    subjectId: data.subjectId || '',
    ...(typeof data.subjectNameBn === 'string' ? { subjectNameBn: data.subjectNameBn } : {}),
    ...(typeof data.classNameBn === 'string' ? { classNameBn: data.classNameBn } : {}),
    ...(typeof data.examNameBn === 'string' ? { examNameBn: data.examNameBn } : {}),
    teacherStaffId: data.teacherStaffId || '',
    ...(typeof data.teacherStaffCode === 'string' ? { teacherStaffCode: data.teacherStaffCode } : {}),
    teacherNameBn: data.teacherNameBn || 'শিক্ষক',
    enteredCount: typeof data.enteredCount === 'number' ? data.enteredCount : 0,
    totalStudents: typeof data.totalStudents === 'number' ? data.totalStudents : 0,
    status: statusVal,
    submittedAt: data.submittedAt || updatedAtIso,
    updatedAt: updatedAtIso,
    ...(typeof data.teacherNote === 'string' ? { teacherNote: data.teacherNote } : {}),
    ...(typeof data.principalDecisionAt === 'string' ? { principalDecisionAt: data.principalDecisionAt } : {}),
    ...(typeof data.principalNameBn === 'string' ? { principalNameBn: data.principalNameBn } : {}),
    ...(typeof data.principalStaffCode === 'string' ? { principalStaffCode: data.principalStaffCode } : {}),
    ...(typeof data.principalComment === 'string' ? { principalComment: data.principalComment } : {}),
  };
}

export function subscribeCloudMarkEntrySubmissions(
  user: User,
  onSubmissions: (subsMap: Record<string, MarkEntrySubmission>, isInitialSnapshot: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/markEntrySubmissions`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'markEntrySubmissions');

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      const q = access.isSchoolWideReader
        ? query(colRef, limit(ACADEMIC_QUERY_LIMIT))
        : query(colRef, where('ownerUid', '==', safeId(user.uid)), limit(500));
      let isFirst = true;
      innerUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (cancelled) return;
          const nextMap: Record<string, MarkEntrySubmission> = {};
          for (const d of snapshot.docs) {
            const sub = mapMarkSubmissionDocFromFirestore(d);
            if (sub.id && sub.examId && sub.classId && sub.subjectId) {
              nextMap[sub.id] = sub;
            }
          }
          onSubmissions(nextMap, isFirst);
          isFirst = false;
        },
        reportSnapshotError
      );
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

// ============================================================================
// SCHOOL CORE CONFIG SYNC (CLASSES / SUBJECTS / EXAM TERMS / SCHOOL PROFILE)
// ============================================================================

const CONFIG_HASH_CACHE_KEY = 'dlikon_fs_cfg_hash_v1';
const configHashCache = readLocalJsonMap(CONFIG_HASH_CACHE_KEY);
let lastSyncedCoreConfigSignature = configHashCache.get('core') || '';
let lastSyncedSchoolInfoSignature = configHashCache.get('info') || '';

function sanitizeSchoolInfoForSyncMeta(info: SchoolInfo): SchoolInfo {
  const safeLogo = typeof info.logoUrl === 'string' && info.logoUrl.length <= 200000 ? info.logoUrl : undefined;
  const safeSig =
    typeof info.principalSignatureUrl === 'string' && info.principalSignatureUrl.length <= 200000
      ? info.principalSignatureUrl
      : undefined;
  const safeSeal = typeof info.sealUrl === 'string' && info.sealUrl.length <= 200000 ? info.sealUrl : undefined;
  return {
    ...info,
    ...(safeLogo ? { logoUrl: safeLogo } : {}),
    ...(safeSig ? { principalSignatureUrl: safeSig } : {}),
    ...(safeSeal ? { sealUrl: safeSeal } : {}),
  };
}

export async function upsertSchoolConfigInFirestore(
  classes: SchoolClass[],
  examTerms: ExamTerm[],
  schoolInfo: SchoolInfo,
  user: User,
  updatedBy?: string,
  options?: { force?: boolean }
): Promise<{ ok: boolean; coreWritten: boolean; infoWritten: boolean; error?: string }> {
  if (!user?.emailVerified) {
    return { ok: false, coreWritten: false, infoWritten: false, error: 'Google অ্যাকাউন্ট ভেরিফাইড নয়।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, coreWritten: false, infoWritten: false, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.canApproveOrWrite) {
    return { ok: false, coreWritten: false, infoWritten: false, error: 'এই অ্যাকাউন্টের কনফিগারেশন লেখার অনুমতি নেই।' };
  }

  const force = Boolean(options?.force);
  if (access.isAdmin) {
    try {
      await ensureSchoolDocument(user, schoolInfo, { forceCheck: force });
    } catch (err) {
      return {
        ok: false,
        coreWritten: false,
        infoWritten: false,
        error: formatShortFirestoreError(err),
      };
    }
  }
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));
  const nowIso = new Date().toISOString().slice(0, 64);
  let coreWritten = false;
  let infoWritten = false;
  let firstError: string | undefined;

  const classesJson = clampStr(JSON.stringify(classes || []), 450000);
  const examTermsJson = clampStr(JSON.stringify(examTerms || []), 30000);
  const coreSig = fastQuotaHash(`${classesJson}|${examTermsJson}`);

  if (force || coreSig !== lastSyncedCoreConfigSignature) {
    const coreRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', 'coreConfig');
    try {
      const existingSnap = force
        ? await getDocFromServer(coreRef).catch(() => getDoc(coreRef).catch(() => null))
        : await getDoc(coreRef).catch(() => null);
      const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;
      if (
        !existingData ||
        existingData.classesJson !== classesJson ||
        existingData.examTermsJson !== examTermsJson
      ) {
        const updateFields: Record<string, any> = {
          classesJson,
          examTermsJson,
          updatedBy: clampStr(updatedBy || user.email || 'Admin', 160),
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        };
        if (existingSnap?.exists()) {
          await updateDoc(coreRef, updateFields);
        } else {
          try {
            await setDoc(coreRef, {
              id: 'coreConfig',
              ...updateFields,
              ownerUid: schoolOwnerUid,
              createdAt: serverTimestamp(),
            });
          } catch (setErr) {
            if (!isQuotaExhaustedError(setErr)) {
              await updateDoc(coreRef, updateFields);
            } else {
              throw setErr;
            }
          }
        }
        coreWritten = true;
      }
      lastSyncedCoreConfigSignature = coreSig;
      configHashCache.set('core', coreSig);
      writeLocalJsonMap(CONFIG_HASH_CACHE_KEY, configHashCache);
    } catch (err) {
      if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
      if (!firstError) firstError = formatShortFirestoreError(err);
    }
  }

  let safeInfoJson = JSON.stringify(sanitizeSchoolInfoForSyncMeta(schoolInfo));
  if (safeInfoJson.length >= 599000) {
    const compactInfo: SchoolInfo = {
      ...schoolInfo,
      logoUrl: undefined,
      principalSignatureUrl: undefined,
      sealUrl: undefined,
    };
    safeInfoJson = clampStr(JSON.stringify(compactInfo), 600000);
  }
  const infoSig = fastQuotaHash(safeInfoJson);

  if (force || infoSig !== lastSyncedSchoolInfoSignature) {
    const infoRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', 'schoolInfo');
    try {
      const existingSnap = force
        ? await getDocFromServer(infoRef).catch(() => getDoc(infoRef).catch(() => null))
        : await getDoc(infoRef).catch(() => null);
      const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;
      if (!existingData || existingData.schoolInfoJson !== safeInfoJson) {
        const updateFields: Record<string, any> = {
          schoolInfoJson: safeInfoJson,
          updatedBy: clampStr(updatedBy || user.email || 'Admin', 160),
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        };
        if (existingSnap?.exists()) {
          await updateDoc(infoRef, updateFields);
        } else {
          try {
            await setDoc(infoRef, {
              id: 'schoolInfo',
              ...updateFields,
              ownerUid: schoolOwnerUid,
              createdAt: serverTimestamp(),
            });
          } catch (setErr) {
            if (!isQuotaExhaustedError(setErr)) {
              await updateDoc(infoRef, updateFields);
            } else {
              throw setErr;
            }
          }
        }
        infoWritten = true;
      }
      lastSyncedSchoolInfoSignature = infoSig;
      configHashCache.set('info', infoSig);
      writeLocalJsonMap(CONFIG_HASH_CACHE_KEY, configHashCache);
    } catch (err) {
      if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
      if (!firstError) firstError = formatShortFirestoreError(err);
    }
  }

  return {
    ok: !firstError,
    coreWritten,
    infoWritten,
    ...(firstError ? { error: firstError } : {}),
  };
}

export interface PulledSchoolConfig {
  classes?: SchoolClass[];
  examTerms?: ExamTerm[];
  schoolInfo?: SchoolInfo;
}

export interface OperationalCloudSnapshot {
  feeHeads: FeeHead[];
  feeInvoices: FeeInvoice[];
  feeReceipts: PaymentRecord[];
  entrepreneurPayouts: EntrepreneurProfitPayout[];
  staffRequisitions: StaffRequisition[];
  calendarEvents: AcademicCalendarEvent[];
  examRoutines: ExamRoutine[];
  syllabi: SyllabusItem[];
  notes: StudyNote[];
  questionPapers: QuestionPaper[];
  handwritingAssessments: StudentHandwritingAssessment[];
}

function compactArrayForSyncMeta<T>(items: T[], maxBytes: number): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const raw = JSON.stringify(items);
  if (raw.length <= maxBytes) return items;
  // Strip heavy base64 data URLs if any item carries an attachment too large for syncMeta
  const slimmed = items.map((item) => {
    if (!item || typeof item !== 'object') return item;
    const copy = { ...(item as Record<string, unknown>) };
    for (const key of ['fileDataUrl', 'attachmentDataUrl', 'imageUrl', 'photoUrl']) {
      const val = copy[key];
      if (typeof val === 'string' && val.length > 4000) {
        delete copy[key];
      }
    }
    return copy as T;
  });
  return slimmed;
}

async function writeSyncMetaBucket(params: {
  docId: string;
  payloadObj: Record<string, unknown>;
  user: User;
  schoolOwnerUid: string;
  updatedBy?: string;
}): Promise<{ ok: boolean; written: boolean; error?: string }> {
  const { docId, payloadObj, user, schoolOwnerUid, updatedBy } = params;
  const serialized = JSON.stringify(payloadObj);
  if (serialized.length > 680000) {
    return {
      ok: false,
      written: false,
      error: `${docId} ডেটা সীমার চেয়ে বড় (${Math.round(serialized.length / 1024)} KB)।`,
    };
  }
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', docId);
  const nowIso = new Date().toISOString().slice(0, 64);
  try {
    const existingSnap = await getDocFromServer(ref).catch(() => getDoc(ref).catch(() => null));
    const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;
    if (existingData && existingData.payloadJson === serialized) {
      return { ok: true, written: false };
    }
    const updateFields: Record<string, any> = {
      payloadJson: serialized,
      payloadPart: 0,
      payloadTotal: 1,
      updatedBy: clampStr(updatedBy || user.email || 'Admin', 160),
      updatedAtIso: nowIso,
      updatedAt: serverTimestamp(),
    };
    if (existingSnap?.exists()) {
      await updateDoc(ref, updateFields);
    } else {
      try {
        await setDoc(ref, {
          id: docId,
          ...updateFields,
          ownerUid: schoolOwnerUid,
          createdAt: serverTimestamp(),
        });
      } catch (setErr) {
        if (!isQuotaExhaustedError(setErr)) {
          await updateDoc(ref, updateFields);
        } else {
          throw setErr;
        }
      }
    }
    return { ok: true, written: true };
  } catch (err) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, written: false, error: formatShortFirestoreError(err) };
  }
}

export async function pushOperationalSnapshotToFirestore(
  snapshot: OperationalCloudSnapshot,
  user: User,
  schoolInfo: SchoolInfo,
  updatedBy?: string
): Promise<{ ok: boolean; writtenDocs: number; failedDocs: number; error?: string }> {
  if (!user?.emailVerified) {
    return { ok: false, writtenDocs: 0, failedDocs: 1, error: 'Google অ্যাকাউন্ট ভেরিফাইড নয়।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, writtenDocs: 0, failedDocs: 1, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.canApproveOrWrite) {
    return { ok: false, writtenDocs: 0, failedDocs: 1, error: 'অপারেশনাল ডেটা লেখার অনুমতি নেই।' };
  }
  if (access.isAdmin) {
    try {
      await ensureSchoolDocument(user, schoolInfo);
    } catch (err) {
      return { ok: false, writtenDocs: 0, failedDocs: 1, error: formatShortFirestoreError(err) };
    }
  }
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  const buckets: { docId: string; payloadObj: Record<string, unknown> }[] = [
    {
      docId: 'ops_fees',
      payloadObj: {
        feeHeads: snapshot.feeHeads || [],
        feeInvoices: snapshot.feeInvoices || [],
        feeReceipts: snapshot.feeReceipts || [],
        entrepreneurPayouts: snapshot.entrepreneurPayouts || [],
        staffRequisitions: snapshot.staffRequisitions || [],
      },
    },
    {
      docId: 'ops_schedule',
      payloadObj: {
        calendarEvents: snapshot.calendarEvents || [],
        examRoutines: snapshot.examRoutines || [],
        syllabi: compactArrayForSyncMeta(snapshot.syllabi || [], 180000),
        notes: compactArrayForSyncMeta(snapshot.notes || [], 180000),
        questionPapers: compactArrayForSyncMeta(snapshot.questionPapers || [], 220000),
      },
    },
    {
      docId: 'ops_tracking',
      payloadObj: {
        handwritingAssessments: snapshot.handwritingAssessments || [],
      },
    },
  ];

  let writtenDocs = 0;
  let failedDocs = 0;
  let firstError: string | undefined;

  for (const bucket of buckets) {
    if (isFirestoreWriteQuotaExhausted()) {
      failedDocs++;
      if (!firstError) firstError = 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।';
      break;
    }
    const res = await writeSyncMetaBucket({
      docId: bucket.docId,
      payloadObj: bucket.payloadObj,
      user,
      schoolOwnerUid,
      updatedBy,
    });
    if (res.ok) {
      if (res.written) writtenDocs++;
    } else {
      failedDocs++;
      if (!firstError) firstError = res.error;
    }
  }

  return {
    ok: failedDocs === 0,
    writtenDocs,
    failedDocs,
    ...(firstError ? { error: firstError } : {}),
  };
}

export async function pullOperationalSnapshotFromFirestore(
  user: User,
  options?: { forceServer?: boolean }
): Promise<{ ok: boolean; data: Partial<OperationalCloudSnapshot>; error?: string }> {
  if (!user?.emailVerified) return { ok: false, data: {} };
  const access = await checkCloudStaffAccess(user);
  if (!access.isSchoolWideReader) {
    return { ok: false, data: {}, error: 'অননুমোদিত অ্যাকাউন্ট' };
  }

  const readBucket = async (docId: string): Promise<Record<string, unknown> | null> => {
    const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', docId);
    try {
      const snap = options?.forceServer
        ? await getDocFromServer(ref).catch(() => getDoc(ref))
        : await getDoc(ref);
      if (!snap.exists()) return null;
      const raw = snap.data()?.payloadJson;
      if (typeof raw !== 'string' || !raw.trim()) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };

  const [fees, schedule, tracking] = await Promise.all([
    readBucket('ops_fees'),
    readBucket('ops_schedule'),
    readBucket('ops_tracking'),
  ]);

  const data: Partial<OperationalCloudSnapshot> = {};
  if (fees) {
    if (Array.isArray(fees.feeHeads)) data.feeHeads = fees.feeHeads as FeeHead[];
    if (Array.isArray(fees.feeInvoices)) data.feeInvoices = fees.feeInvoices as FeeInvoice[];
    if (Array.isArray(fees.feeReceipts)) data.feeReceipts = fees.feeReceipts as PaymentRecord[];
    if (Array.isArray(fees.entrepreneurPayouts)) {
      data.entrepreneurPayouts = fees.entrepreneurPayouts as EntrepreneurProfitPayout[];
    }
    if (Array.isArray(fees.staffRequisitions)) {
      data.staffRequisitions = fees.staffRequisitions as StaffRequisition[];
    }
  }
  if (schedule) {
    if (Array.isArray(schedule.calendarEvents)) {
      data.calendarEvents = schedule.calendarEvents as AcademicCalendarEvent[];
    }
    if (Array.isArray(schedule.examRoutines)) {
      data.examRoutines = schedule.examRoutines as ExamRoutine[];
    }
    if (Array.isArray(schedule.syllabi)) data.syllabi = schedule.syllabi as SyllabusItem[];
    if (Array.isArray(schedule.notes)) data.notes = schedule.notes as StudyNote[];
    if (Array.isArray(schedule.questionPapers)) {
      data.questionPapers = schedule.questionPapers as QuestionPaper[];
    }
  }
  if (tracking) {
    if (Array.isArray(tracking.handwritingAssessments)) {
      data.handwritingAssessments = tracking.handwritingAssessments as StudentHandwritingAssessment[];
    }
  }

  return { ok: true, data };
}

export async function pullSchoolConfigFromFirestore(
  user: User,
  options?: { forceServer?: boolean }
): Promise<PulledSchoolConfig> {
  if (!user?.emailVerified) return {};
  const access = await checkCloudStaffAccess(user);

  const result: PulledSchoolConfig = {};
  const readDocCacheFirst = async (ref: ReturnType<typeof doc>) => {
    try {
      if (options?.forceServer) {
        try {
          return await getDocFromServer(ref);
        } catch {
          return await getDoc(ref);
        }
      }
      return await getDoc(ref);
    } catch {
      return null;
    }
  };

  try {
    const [coreSnap, infoSnap] = await Promise.all([
      access.isSchoolWideReader
        ? readDocCacheFirst(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', 'coreConfig')).catch(() => null)
        : Promise.resolve(null),
      readDocCacheFirst(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', 'schoolInfo')).catch(() => null),
    ]);

    if (coreSnap?.exists()) {
      const data = (coreSnap.data() || {}) as Record<string, any>;
      if (typeof data.classesJson === 'string' && data.classesJson.trim()) {
        const parsedClasses = JSON.parse(data.classesJson);
        if (Array.isArray(parsedClasses) && parsedClasses.length > 0) {
          result.classes = parsedClasses;
        }
      }
      if (typeof data.examTermsJson === 'string' && data.examTermsJson.trim()) {
        const parsedTerms = JSON.parse(data.examTermsJson);
        if (Array.isArray(parsedTerms) && parsedTerms.length > 0) {
          result.examTerms = parsedTerms;
        }
      }
    }

    if (infoSnap?.exists()) {
      const data = (infoSnap.data() || {}) as Record<string, any>;
      if (typeof data.schoolInfoJson === 'string' && data.schoolInfoJson.trim()) {
        const parsedInfo = JSON.parse(data.schoolInfoJson);
        if (parsedInfo && typeof parsedInfo === 'object' && parsedInfo.name) {
          result.schoolInfo = parsedInfo;
        }
      }
    }
  } catch {
    // Non-fatal
  }

  return result;
}

export function subscribeCloudSchoolConfig(
  user: User,
  onConfig: (cfg: PulledSchoolConfig) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  let cancelled = false;
  let unsubCore: Unsubscribe = () => {};
  let unsubInfo: Unsubscribe = () => {};

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;

      if (access.isSchoolWideReader) {
        unsubCore = onSnapshot(
          doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', 'coreConfig'),
          (snap) => {
            if (cancelled || !snap.exists()) return;
            const data = (snap.data() || {}) as Record<string, any>;
            const out: PulledSchoolConfig = {};
            try {
              if (typeof data.classesJson === 'string' && data.classesJson.trim()) {
                const parsed = JSON.parse(data.classesJson);
                if (Array.isArray(parsed) && parsed.length > 0) out.classes = parsed;
              }
              if (typeof data.examTermsJson === 'string' && data.examTermsJson.trim()) {
                const parsed = JSON.parse(data.examTermsJson);
                if (Array.isArray(parsed) && parsed.length > 0) out.examTerms = parsed;
              }
            } catch {
              // Ignore malformed JSON
            }
            if (out.classes || out.examTerms) {
              onConfig(out);
            }
          },
          () => {}
        );
      }

      unsubInfo = onSnapshot(
        doc(db, 'schools', DEFAULT_SCHOOL_ID, 'syncMeta', 'schoolInfo'),
        (snap) => {
          if (cancelled || !snap.exists()) return;
          const data = (snap.data() || {}) as Record<string, any>;
          try {
            if (typeof data.schoolInfoJson === 'string' && data.schoolInfoJson.trim()) {
              const parsed = JSON.parse(data.schoolInfoJson);
              if (parsed && typeof parsed === 'object' && parsed.name) {
                onConfig({ schoolInfo: parsed });
              }
            }
          } catch {
            // Ignore malformed JSON
          }
        },
        () => {}
      );
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    unsubCore();
    unsubInfo();
  };
}

export async function pullAllAcademicDataFromFirestore(user: User): Promise<{
  ok: boolean;
  accessDenied?: boolean;
  error?: string;
  config: PulledSchoolConfig;
  students: Partial<Student>[];
  staffAccounts: StaffAccount[];
  examRecords: Record<string, StudentExamRecord>;
  markEntrySubmissions: Record<string, MarkEntrySubmission>;
  finalMeritSlips: StudentFinalMeritSlip[];
  operationalSnapshot?: Partial<OperationalCloudSnapshot>;
}> {
  if (!user?.emailVerified) {
    return {
      ok: false,
      error: 'Google অ্যাকাউন্ট ভেরিফাইড নয়।',
      config: {},
      students: [],
      staffAccounts: [],
      examRecords: {},
      markEntrySubmissions: {},
      finalMeritSlips: [],
    };
  }

  const access = await checkCloudStaffAccess(user);
  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };

  const uid = safeId(user.uid);
  const examCol = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'examRecords');
  const subCol = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'markEntrySubmissions');
  const slipCol = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'finalMeritSlips');

  const [
    config,
    students,
    staffAccounts,
    examOwnerSnap,
    examGuardianSnap,
    examGuardianArrSnap,
    subSnap,
    slipOwnerSnap,
    slipGuardianSnap,
    slipGuardianArrSnap,
    opsRes,
  ] = await Promise.all([
    pullSchoolConfigFromFirestore(user, { forceServer: true }).catch(() => ({} as PulledSchoolConfig)),
    pullStudentsFromFirestore(user).catch(() => [] as Partial<Student>[]),
    pullStaffAccountsFromFirestore(user).catch(() => [] as StaffAccount[]),
    runServerFirst(
      access.isSchoolWideReader
        ? query(examCol, limit(ACADEMIC_QUERY_LIMIT))
        : query(examCol, where('ownerUid', '==', uid), limit(500))
    ).catch(() => null),
    !access.isSchoolWideReader
      ? runServerFirst(query(examCol, where('guardianUid', '==', uid), limit(500))).catch(() => null)
      : Promise.resolve(null),
    !access.isSchoolWideReader
      ? runServerFirst(query(examCol, where('guardianUids', 'array-contains', uid), limit(500))).catch(() => null)
      : Promise.resolve(null),
    access.isSchoolWideReader
      ? runServerFirst(query(subCol, limit(ACADEMIC_QUERY_LIMIT))).catch(() => null)
      : runServerFirst(query(subCol, where('ownerUid', '==', uid), limit(500))).catch(() => null),
    runServerFirst(
      access.isSchoolWideReader
        ? query(slipCol, limit(ACADEMIC_QUERY_LIMIT))
        : query(slipCol, where('ownerUid', '==', uid), limit(500))
    ).catch(() => null),
    !access.isSchoolWideReader
      ? runServerFirst(query(slipCol, where('guardianUid', '==', uid), limit(500))).catch(() => null)
      : Promise.resolve(null),
    !access.isSchoolWideReader
      ? runServerFirst(query(slipCol, where('guardianUids', 'array-contains', uid), limit(500))).catch(() => null)
      : Promise.resolve(null),
    access.isSchoolWideReader
      ? pullOperationalSnapshotFromFirestore(user, { forceServer: true }).catch(() => ({ ok: false, data: {} }))
      : Promise.resolve({ ok: false, data: {} as Partial<OperationalCloudSnapshot> }),
  ]);

  const examRecords: Record<string, StudentExamRecord> = {};
  for (const snap of [examOwnerSnap, examGuardianSnap, examGuardianArrSnap]) {
    if (!snap) continue;
    for (const d of snap.docs) {
      const rec = mapExamRecordDocFromFirestore(d);
      if (rec.id && rec.studentId) examRecords[rec.id] = rec;
    }
  }

  const markEntrySubmissions: Record<string, MarkEntrySubmission> = {};
  if (subSnap) {
    for (const d of subSnap.docs) {
      const sub = mapMarkSubmissionDocFromFirestore(d);
      if (sub.id && sub.examId && sub.classId && sub.subjectId) {
        markEntrySubmissions[sub.id] = sub;
      }
    }
  }

  const slipMap = new Map<string, StudentFinalMeritSlip>();
  for (const snap of [slipOwnerSnap, slipGuardianSnap, slipGuardianArrSnap]) {
    if (!snap) continue;
    for (const d of snap.docs) {
      const data = (d.data() || {}) as Record<string, any>;
      const updatedAtIso =
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString();
      const slipId = data.id || d.id;
      slipMap.set(slipId, {
        id: slipId,
        studentId: data.studentId || '',
        classId: data.classId || '',
        section: typeof data.section === 'string' ? data.section : undefined,
        academicYear: data.academicYear || '২০২৬',
        sem1TotalOverride: typeof data.sem1TotalOverride === 'number' ? data.sem1TotalOverride : null,
        sem2TotalOverride: typeof data.sem2TotalOverride === 'number' ? data.sem2TotalOverride : null,
        sem3TotalOverride: typeof data.sem3TotalOverride === 'number' ? data.sem3TotalOverride : null,
        ...(data.prepExams && typeof data.prepExams === 'object' ? { prepExams: data.prepExams } : {}),
        meritPositionOverride: typeof data.meritPositionOverride === 'string' ? data.meritPositionOverride : undefined,
        nextClassNameBn: typeof data.nextClassNameBn === 'string' ? data.nextClassNameBn : undefined,
        nextRollOverride: typeof data.nextRollOverride === 'string' ? data.nextRollOverride : undefined,
        teacherComment: typeof data.teacherComment === 'string' ? data.teacherComment : '',
        teacherCommentUpdatedAt: typeof data.teacherCommentUpdatedAt === 'string' ? data.teacherCommentUpdatedAt : undefined,
        teacherCommentUpdatedBy: typeof data.teacherCommentUpdatedBy === 'string' ? data.teacherCommentUpdatedBy : undefined,
        guardianCommentEnabled: Boolean(data.guardianCommentEnabled),
        guardianCommentEnabledAt: typeof data.guardianCommentEnabledAt === 'string' ? data.guardianCommentEnabledAt : undefined,
        guardianCommentEnabledBy: typeof data.guardianCommentEnabledBy === 'string' ? data.guardianCommentEnabledBy : undefined,
        guardianComment: typeof data.guardianComment === 'string' ? data.guardianComment : '',
        guardianCommentAt: typeof data.guardianCommentAt === 'string' ? data.guardianCommentAt : undefined,
        guardianCommentBy: typeof data.guardianCommentBy === 'string' ? data.guardianCommentBy : undefined,
        guardianSignatureUrl:
          typeof data.guardianSignatureUrl === 'string' ? data.guardianSignatureUrl : undefined,
        issueDateBn: typeof data.issueDateBn === 'string' ? data.issueDateBn : undefined,
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        updatedAt: updatedAtIso,
      });
    }
  }
  const finalMeritSlips = Array.from(slipMap.values());

  return {
    ok: access.isSchoolWideReader || Boolean(examOwnerSnap || examGuardianSnap || slipOwnerSnap || slipGuardianSnap),
    accessDenied: !access.authorized,
    ...(!access.authorized
      ? {
          error: `এই Google অ্যাকাউন্টটি (${user.email || ''}) এখনো অনুমোদিত স্টাফ তালিকায় নেই। আপনার এই Gmail ঠিকানাটি অ্যাডমিনকে দিন — তিনি ‘সেন্ট্রাল কন্ট্রোল’-এ অনুমোদন করলেই আপনি নিজের Gmail দিয়েই সাইন ইন করতে পারবেন।`,
        }
      : {}),
    config,
    students,
    staffAccounts,
    examRecords,
    markEntrySubmissions,
    finalMeritSlips,
    ...(opsRes.ok ? { operationalSnapshot: opsRes.data } : {}),
  };
}

// ============================================================================
// STUDENT DAILY 4-POINT CHECKLIST & DAILY CLASS DIARY SYNC
// ============================================================================

function mapDailyTrackerDocFromFirestore(d: any): StudentDailyTrackingEntry | null {
  const data = (d.data() || {}) as Record<string, any>;
  const key = typeof data.trackerKey === 'string' && data.trackerKey.trim() ? data.trackerKey : data.id || d.id;
  if (!key || !data.studentId || !data.date || !data.classId) return null;
  const updatedAtIso =
    typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
      ? data.clientUpdatedAt
      : data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  return {
    key,
    date: data.date,
    studentId: data.studentId,
    classId: data.classId,
    ...(typeof data.section === 'string' ? { section: data.section } : {}),
    ...(typeof data.jadurKagojBrought === 'boolean' ? { jadurKagojBrought: data.jadurKagojBrought } : {}),
    ...(typeof data.jadurKagojCompleted === 'boolean' ? { jadurKagojCompleted: data.jadurKagojCompleted } : {}),
    ...(typeof data.jadurKagojMissed === 'boolean' ? { jadurKagojMissed: data.jadurKagojMissed } : {}),
    ...(typeof data.jadurKagojDataEntered === 'boolean' ? { jadurKagojDataEntered: data.jadurKagojDataEntered } : {}),
    ...(typeof data.jadurKagojDataEnteredBy === 'string' ? { jadurKagojDataEnteredBy: data.jadurKagojDataEnteredBy } : {}),
    ...(typeof data.jadurKagojDataEnteredAt === 'string' ? { jadurKagojDataEnteredAt: data.jadurKagojDataEnteredAt } : {}),
    ...(data.lessonStatus === 'passed' || data.lessonStatus === 'missed' ? { lessonStatus: data.lessonStatus } : {}),
    ...(data.homeworkStatus === 'done' || data.homeworkStatus === 'missed' ? { homeworkStatus: data.homeworkStatus } : {}),
    ...(typeof data.handwritingStatus === 'string' ? { handwritingStatus: data.handwritingStatus as any } : {}),
    ...(typeof data.handwritingHomeworkSubmitted === 'boolean'
      ? { handwritingHomeworkSubmitted: data.handwritingHomeworkSubmitted }
      : {}),
    ...(typeof data.arrivedLate === 'boolean' ? { arrivedLate: data.arrivedLate } : {}),
    ...(typeof data.attendedPt === 'boolean' ? { attendedPt: data.attendedPt } : {}),
    ...(typeof data.positivePrep === 'boolean' ? { positivePrep: data.positivePrep } : {}),
    ...(typeof data.teacherId === 'string' ? { teacherId: data.teacherId } : {}),
    ...(typeof data.teacherNameBn === 'string' ? { teacherNameBn: data.teacherNameBn } : {}),
    ...(typeof data.subjectNameBn === 'string' ? { subjectNameBn: data.subjectNameBn } : {}),
    ...(typeof data.noteBn === 'string' ? { noteBn: data.noteBn } : {}),
    updatedAt: updatedAtIso,
  };
}

export async function upsertStudentDailyTrackerToFirestore(
  entry: StudentDailyTrackingEntry,
  user: User,
  schoolInfo: SchoolInfo,
  studentHint?: Student | null
): Promise<{ ok: boolean; error?: string }> {
  if (!user?.emailVerified || !entry?.key || !entry.studentId || !entry.date || !entry.classId) {
    return { ok: false, error: 'অসম্পূর্ণ ট্র্যাকার তথ্য বা ক্লাউড সাইন ইন প্রয়োজন।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }

  const access = await checkCloudStaffAccess(user);
  if (!access.authorized) {
    return { ok: false, error: 'শুধুমাত্র অনুমোদিত শিক্ষক/অ্যাডমিন ক্লাউডে দৈনিক চেকলিস্ট সেভ করতে পারবেন।' };
  }

  const docId = toFirestoreAcademicDocId(entry.key);
  const cleanStudentId = safeId(entry.studentId);
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'studentDailyTrackers', docId);
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, any>) : undefined;
    const boundedGuardianUids = await resolveBoundGuardianUidsForStudent(cleanStudentId, studentHint);

    const payload: Record<string, any> = {
      id: docId,
      trackerKey: clampStr(entry.key, 180),
      date: clampStr(entry.date, 24),
      studentId: cleanStudentId,
      classId: clampStr(entry.classId, 64),
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
      teacherUid: safeId(user.uid),
      clientUpdatedAt: clampStr(entry.updatedAt || new Date().toISOString(), 64),
      updatedAt: serverTimestamp(),
    };

    if (entry.section) payload.section = clampStr(entry.section, 32);
    if (typeof entry.jadurKagojBrought === 'boolean') payload.jadurKagojBrought = entry.jadurKagojBrought;
    if (typeof entry.jadurKagojCompleted === 'boolean') payload.jadurKagojCompleted = entry.jadurKagojCompleted;
    if (typeof entry.jadurKagojMissed === 'boolean') payload.jadurKagojMissed = entry.jadurKagojMissed;
    if (typeof entry.jadurKagojDataEntered === 'boolean') payload.jadurKagojDataEntered = entry.jadurKagojDataEntered;
    if (entry.jadurKagojDataEnteredBy) payload.jadurKagojDataEnteredBy = clampStr(entry.jadurKagojDataEnteredBy, 160);
    if (entry.jadurKagojDataEnteredAt) payload.jadurKagojDataEnteredAt = clampStr(entry.jadurKagojDataEnteredAt, 64);
    if (entry.lessonStatus) payload.lessonStatus = entry.lessonStatus;
    if (entry.homeworkStatus) payload.homeworkStatus = entry.homeworkStatus;
    if (entry.handwritingStatus) payload.handwritingStatus = clampStr(entry.handwritingStatus, 40);
    if (typeof entry.handwritingHomeworkSubmitted === 'boolean') {
      payload.handwritingHomeworkSubmitted = entry.handwritingHomeworkSubmitted;
    }
    if (typeof entry.arrivedLate === 'boolean') payload.arrivedLate = entry.arrivedLate;
    if (typeof entry.attendedPt === 'boolean') payload.attendedPt = entry.attendedPt;
    if (typeof entry.positivePrep === 'boolean') payload.positivePrep = entry.positivePrep;
    if (entry.teacherId) payload.teacherId = clampStr(entry.teacherId, 128);
    if (entry.teacherNameBn) payload.teacherNameBn = clampStr(entry.teacherNameBn, 160);
    if (entry.subjectNameBn) payload.subjectNameBn = clampStr(entry.subjectNameBn, 120);
    if (entry.noteBn !== undefined) payload.noteBn = clampStr(entry.noteBn, 600);

    if (boundedGuardianUids.length > 0) {
      payload.guardianUid = boundedGuardianUids[0];
      payload.guardianUids = boundedGuardianUids;
    } else if (existingData?.guardianUid) {
      payload.guardianUid = safeId(existingData.guardianUid);
      if (Array.isArray(existingData.guardianUids) && existingData.guardianUids.length > 0) {
        payload.guardianUids = existingData.guardianUids.slice(0, 10);
      }
    }

    if (existingSnap?.exists()) {
      await updateDoc(ref, payload);
    } else {
      if (access.isAdmin) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, error: err?.message || 'দৈনিক চেকলিস্ট ক্লাউড সিঙ্ক ব্যর্থ।' };
  }
}

export function subscribeCloudStudentDailyTrackers(
  user: User,
  onTrackers: (trackersMap: Record<string, StudentDailyTrackingEntry>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/studentDailyTrackers`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'studentDailyTrackers');

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        innerUnsub = onSnapshot(
          query(colRef, orderBy('updatedAt', 'desc'), limit(1500)),
          (snapshot) => {
            if (cancelled) return;
            const out: Record<string, StudentDailyTrackingEntry> = {};
            for (const d of snapshot.docs) {
              const entry = mapDailyTrackerDocFromFirestore(d);
              if (entry) out[entry.key] = entry;
            }
            onTrackers(out);
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const map1 = new Map<string, StudentDailyTrackingEntry>();
      const map2 = new Map<string, StudentDailyTrackingEntry>();
      const map3 = new Map<string, StudentDailyTrackingEntry>();
      const emit = () => {
        if (cancelled) return;
        const merged: Record<string, StudentDailyTrackingEntry> = {};
        for (const [k, v] of map1.entries()) merged[k] = v;
        for (const [k, v] of map2.entries()) merged[k] = v;
        for (const [k, v] of map3.entries()) merged[k] = v;
        onTrackers(merged);
      };

      const u1 = onSnapshot(
        query(colRef, where('guardianUid', '==', uid), limit(400)),
        (snap) => {
          map1.clear();
          snap.docs.forEach((d) => {
            const e = mapDailyTrackerDocFromFirestore(d);
            if (e) map1.set(e.key, e);
          });
          emit();
        },
        reportSnapshotError
      );
      const u2 = onSnapshot(
        query(colRef, where('guardianUids', 'array-contains', uid), limit(400)),
        (snap) => {
          map2.clear();
          snap.docs.forEach((d) => {
            const e = mapDailyTrackerDocFromFirestore(d);
            if (e) map2.set(e.key, e);
          });
          emit();
        },
        reportSnapshotError
      );
      const u3 = onSnapshot(
        query(colRef, where('teacherUid', '==', uid), limit(400)),
        (snap) => {
          map3.clear();
          snap.docs.forEach((d) => {
            const e = mapDailyTrackerDocFromFirestore(d);
            if (e) map3.set(e.key, e);
          });
          emit();
        },
        reportSnapshotError
      );

      innerUnsub = () => {
        u1();
        u2();
        u3();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pullLatestCloudStudentDailyTrackers(
  user: User
): Promise<Record<string, StudentDailyTrackingEntry>> {
  if (!user?.emailVerified) return {};
  const access = await checkCloudStaffAccess(user);
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'studentDailyTrackers');
  const out: Record<string, StudentDailyTrackingEntry> = {};
  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };
  try {
    if (access.isSchoolWideReader) {
      const snap = await runServerFirst(query(colRef, orderBy('updatedAt', 'desc'), limit(1500)));
      snap.docs.forEach((d) => {
        const e = mapDailyTrackerDocFromFirestore(d);
        if (e) out[e.key] = e;
      });
    } else {
      const uid = safeId(user.uid);
      const [s1, s2] = await Promise.all([
        runServerFirst(query(colRef, where('guardianUid', '==', uid), limit(400))).catch(() => null),
        runServerFirst(query(colRef, where('guardianUids', 'array-contains', uid), limit(400))).catch(() => null),
      ]);
      for (const s of [s1, s2]) {
        s?.docs.forEach((d) => {
          const e = mapDailyTrackerDocFromFirestore(d);
          if (e) out[e.key] = e;
        });
      }
    }
  } catch {
    // Non-fatal
  }
  return out;
}

function mapStudentDevelopmentProfileDocFromFirestore(d: any): StudentDevelopmentProfile | null {
  const data = (d.data() || {}) as Record<string, any>;
  const studentId = typeof data.studentId === 'string' && data.studentId.trim() ? data.studentId : data.id || d.id;
  if (!studentId) return null;
  let scales: StudentDevelopmentScales = {
    lessonPrep: 3,
    handwriting: 3,
    readingLetter: 3,
    homework: 3,
    jadurKagoj: 3,
    focusBehavior: 3,
  };
  if (typeof data.scalesJson === 'string' && data.scalesJson.trim()) {
    try {
      const parsed = JSON.parse(data.scalesJson);
      if (parsed && typeof parsed === 'object') {
        scales = { ...scales, ...parsed };
      }
    } catch {
      // keep default
    }
  }
  let targets: StudentDevelopmentProfile['targets'] = {};
  if (typeof data.targetsJson === 'string' && data.targetsJson.trim()) {
    try {
      const parsed = JSON.parse(data.targetsJson);
      if (parsed && typeof parsed === 'object') {
        targets = parsed;
      }
    } catch {
      targets = {};
    }
  }
  const updatedAtIso =
    typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
      ? data.clientUpdatedAt
      : data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  return {
    studentId,
    scales,
    targets,
    positiveHighlightCount:
      typeof data.positiveHighlightCount === 'number' && Number.isFinite(data.positiveHighlightCount)
        ? data.positiveHighlightCount
        : 0,
    ...(typeof data.lastPositiveNoteBn === 'string' ? { lastPositiveNoteBn: data.lastPositiveNoteBn } : {}),
    ...(typeof data.lastPositiveBy === 'string' ? { lastPositiveBy: data.lastPositiveBy } : {}),
    ...(typeof data.lastPositiveAt === 'string' ? { lastPositiveAt: data.lastPositiveAt } : {}),
    ...(typeof data.teacherGoalNoteBn === 'string' ? { teacherGoalNoteBn: data.teacherGoalNoteBn } : {}),
    ...(typeof data.updatedBy === 'string' ? { updatedBy: data.updatedBy } : {}),
    updatedAt: updatedAtIso,
  };
}

export async function upsertStudentDevelopmentProfileToFirestore(
  profile: StudentDevelopmentProfile,
  user: User,
  schoolInfo: SchoolInfo,
  studentHint?: Student | null
): Promise<{ ok: boolean; error?: string }> {
  if (!user?.emailVerified || !profile?.studentId) {
    return { ok: false, error: 'Google অ্যাকাউন্ট ভেরিফাইড নয় বা শিক্ষার্থীর তথ্য অসম্পূর্ণ।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.authorized) {
    return { ok: false, error: 'শুধুমাত্র অনুমোদিত শিক্ষক/অ্যাডমিন ক্লাউডে শিক্ষার্থীর প্রোফাইল সেভ করতে পারবেন।' };
  }
  const docId = safeId(profile.studentId);
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'studentDevelopmentProfiles', docId);
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, any>) : undefined;
    const boundedGuardianUids = await resolveBoundGuardianUidsForStudent(docId, studentHint);

    const payload: Record<string, any> = {
      id: docId,
      studentId: docId,
      scalesJson: clampStr(JSON.stringify(profile.scales || {}), 2000),
      targetsJson: clampStr(JSON.stringify(profile.targets || {}), 12000),
      positiveHighlightCount: Math.max(0, Math.min(100000, Number(profile.positiveHighlightCount || 0))),
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
      teacherUid: safeId(user.uid),
      clientUpdatedAt: clampStr(profile.updatedAt || new Date().toISOString(), 64),
      updatedAt: serverTimestamp(),
    };
    if (profile.lastPositiveNoteBn !== undefined) payload.lastPositiveNoteBn = clampStr(profile.lastPositiveNoteBn, 600);
    if (profile.lastPositiveBy !== undefined) payload.lastPositiveBy = clampStr(profile.lastPositiveBy, 160);
    if (profile.lastPositiveAt !== undefined) payload.lastPositiveAt = clampStr(profile.lastPositiveAt, 64);
    if (profile.teacherGoalNoteBn !== undefined) payload.teacherGoalNoteBn = clampStr(profile.teacherGoalNoteBn, 1000);
    if (profile.updatedBy !== undefined) payload.updatedBy = clampStr(profile.updatedBy, 160);

    if (boundedGuardianUids.length > 0) {
      payload.guardianUid = boundedGuardianUids[0];
      payload.guardianUids = boundedGuardianUids;
    } else if (existingData?.guardianUid) {
      payload.guardianUid = safeId(existingData.guardianUid);
      if (Array.isArray(existingData.guardianUids) && existingData.guardianUids.length > 0) {
        payload.guardianUids = existingData.guardianUids.slice(0, 10);
      }
    }

    if (existingSnap?.exists()) {
      await updateDoc(ref, payload);
    } else {
      if (access.isAdmin) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, error: err?.message || 'শিক্ষার্থীর প্রোফাইল ক্লাউড সিঙ্ক ব্যর্থ।' };
  }
}

export function subscribeCloudStudentDevelopmentProfiles(
  user: User,
  onProfiles: (profilesMap: Record<string, StudentDevelopmentProfile>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/studentDevelopmentProfiles`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'studentDevelopmentProfiles');
  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        innerUnsub = onSnapshot(
          query(colRef, orderBy('updatedAt', 'desc'), limit(600)),
          (snapshot) => {
            if (cancelled) return;
            const out: Record<string, StudentDevelopmentProfile> = {};
            for (const d of snapshot.docs) {
              const p = mapStudentDevelopmentProfileDocFromFirestore(d);
              if (p) out[p.studentId] = p;
            }
            onProfiles(out);
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const map1 = new Map<string, StudentDevelopmentProfile>();
      const map2 = new Map<string, StudentDevelopmentProfile>();
      const emit = () => {
        if (cancelled) return;
        const merged: Record<string, StudentDevelopmentProfile> = {};
        for (const [k, v] of map1.entries()) merged[k] = v;
        for (const [k, v] of map2.entries()) merged[k] = v;
        onProfiles(merged);
      };
      const u1 = onSnapshot(
        query(colRef, where('guardianUid', '==', uid), limit(50)),
        (snap) => {
          map1.clear();
          snap.docs.forEach((d) => {
            const p = mapStudentDevelopmentProfileDocFromFirestore(d);
            if (p) map1.set(p.studentId, p);
          });
          emit();
        },
        reportSnapshotError
      );
      const u2 = onSnapshot(
        query(colRef, where('guardianUids', 'array-contains', uid), limit(50)),
        (snap) => {
          map2.clear();
          snap.docs.forEach((d) => {
            const p = mapStudentDevelopmentProfileDocFromFirestore(d);
            if (p) map2.set(p.studentId, p);
          });
          emit();
        },
        reportSnapshotError
      );
      innerUnsub = () => {
        u1();
        u2();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pullLatestCloudStudentDevelopmentProfiles(
  user: User
): Promise<Record<string, StudentDevelopmentProfile>> {
  if (!user?.emailVerified) return {};
  const access = await checkCloudStaffAccess(user);
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'studentDevelopmentProfiles');
  const out: Record<string, StudentDevelopmentProfile> = {};
  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };
  try {
    if (access.isSchoolWideReader) {
      const snap = await runServerFirst(query(colRef, orderBy('updatedAt', 'desc'), limit(600)));
      snap.docs.forEach((d) => {
        const p = mapStudentDevelopmentProfileDocFromFirestore(d);
        if (p) out[p.studentId] = p;
      });
    } else {
      const uid = safeId(user.uid);
      const [s1, s2] = await Promise.all([
        runServerFirst(query(colRef, where('guardianUid', '==', uid), limit(50))).catch(() => null),
        runServerFirst(query(colRef, where('guardianUids', 'array-contains', uid), limit(50))).catch(() => null),
      ]);
      for (const s of [s1, s2]) {
        s?.docs.forEach((d) => {
          const p = mapStudentDevelopmentProfileDocFromFirestore(d);
          if (p) out[p.studentId] = p;
        });
      }
    }
  } catch {
    // Non-fatal
  }
  return out;
}

function mapStudentTrackingEventDocFromFirestore(d: any): StudentTrackingEvent | null {
  const data = (d.data() || {}) as Record<string, any>;
  const id = typeof data.id === 'string' && data.id.trim() ? data.id : d.id;
  if (!id || !data.studentId || !data.date || !data.eventType || !data.summaryBn) return null;
  const createdAtIso =
    typeof data.clientCreatedAt === 'string' && data.clientCreatedAt.trim()
      ? data.clientCreatedAt
      : data.createdAt && typeof data.createdAt.toDate === 'function'
      ? data.createdAt.toDate().toISOString()
      : new Date().toISOString();
  return {
    id,
    date: String(data.date),
    studentId: String(data.studentId),
    classId: String(data.classId || ''),
    ...(typeof data.section === 'string' ? { section: data.section } : {}),
    eventType: String(data.eventType) as StudentTrackingEventType,
    summaryBn: String(data.summaryBn),
    ...(typeof data.subjectNameBn === 'string' ? { subjectNameBn: data.subjectNameBn } : {}),
    ...(typeof data.noteBn === 'string' ? { noteBn: data.noteBn } : {}),
    ...(typeof data.teacherId === 'string' ? { teacherId: data.teacherId } : {}),
    teacherNameBn: String(data.teacherNameBn || 'শ্রেণি শিক্ষক'),
    createdAt: createdAtIso,
  };
}

export async function createStudentTrackingEventInFirestore(
  event: StudentTrackingEvent,
  user: User,
  schoolInfo: SchoolInfo,
  studentHint?: Student | null
): Promise<{ ok: boolean; error?: string }> {
  if (!user?.emailVerified || !event?.id || !event.studentId) {
    return { ok: false, error: 'Google অ্যাকাউন্ট ভেরিফাইড নয় বা ইভেন্ট তথ্য অসম্পূর্ণ।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.authorized) {
    return { ok: false, error: 'শুধুমাত্র অনুমোদিত শিক্ষক/অ্যাডমিন ক্লাউডে ইভেন্ট রেকর্ড করতে পারবেন।' };
  }
  const docId = safeId(event.id);
  const cleanStudentId = safeId(event.studentId);
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'studentTrackingEvents', docId);
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  try {
    const boundedGuardianUids = await resolveBoundGuardianUidsForStudent(cleanStudentId, studentHint);
    const payload: Record<string, any> = {
      id: docId,
      date: clampStr(event.date, 24),
      studentId: cleanStudentId,
      classId: clampStr(event.classId, 64),
      eventType: clampStr(event.eventType, 64),
      summaryBn: clampStr(event.summaryBn, 500),
      teacherNameBn: clampStr(event.teacherNameBn || 'শ্রেণি শিক্ষক', 160),
      ownerUid: schoolOwnerUid,
      teacherUid: safeId(user.uid),
      clientCreatedAt: clampStr(event.createdAt || new Date().toISOString(), 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (event.section) payload.section = clampStr(event.section, 32);
    if (event.subjectNameBn) payload.subjectNameBn = clampStr(event.subjectNameBn, 120);
    if (event.noteBn !== undefined) payload.noteBn = clampStr(event.noteBn, 600);
    if (event.teacherId) payload.teacherId = clampStr(event.teacherId, 128);
    if (boundedGuardianUids.length > 0) {
      payload.guardianUid = boundedGuardianUids[0];
      payload.guardianUids = boundedGuardianUids;
    }

    if (access.isAdmin) {
      await ensureSchoolDocument(user, schoolInfo).catch(() => {});
    }
    await setDoc(ref, payload);
    return { ok: true };
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, error: err?.message || 'ট্র্যাকিং ইভেন্ট ক্লাউড সিঙ্ক ব্যর্থ।' };
  }
}

export function subscribeCloudStudentTrackingEvents(
  user: User,
  onEvents: (events: StudentTrackingEvent[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/studentTrackingEvents`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'studentTrackingEvents');
  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      if (access.isSchoolWideReader) {
        innerUnsub = onSnapshot(
          query(colRef, orderBy('createdAt', 'desc'), limit(300)),
          (snapshot) => {
            if (cancelled) return;
            const list: StudentTrackingEvent[] = [];
            for (const d of snapshot.docs) {
              const e = mapStudentTrackingEventDocFromFirestore(d);
              if (e) list.push(e);
            }
            onEvents(list);
          },
          reportSnapshotError
        );
        return;
      }

      const uid = safeId(user.uid);
      const map1 = new Map<string, StudentTrackingEvent>();
      const map2 = new Map<string, StudentTrackingEvent>();
      const emit = () => {
        if (cancelled) return;
        const merged = new Map<string, StudentTrackingEvent>();
        for (const [k, v] of map1.entries()) merged.set(k, v);
        for (const [k, v] of map2.entries()) merged.set(k, v);
        const list = Array.from(merged.values()).sort((a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || '')
        );
        onEvents(list);
      };
      const u1 = onSnapshot(
        query(colRef, where('guardianUid', '==', uid), limit(150)),
        (snap) => {
          map1.clear();
          snap.docs.forEach((d) => {
            const e = mapStudentTrackingEventDocFromFirestore(d);
            if (e) map1.set(e.id, e);
          });
          emit();
        },
        reportSnapshotError
      );
      const u2 = onSnapshot(
        query(colRef, where('guardianUids', 'array-contains', uid), limit(150)),
        (snap) => {
          map2.clear();
          snap.docs.forEach((d) => {
            const e = mapStudentTrackingEventDocFromFirestore(d);
            if (e) map2.set(e.id, e);
          });
          emit();
        },
        reportSnapshotError
      );
      innerUnsub = () => {
        u1();
        u2();
      };
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pullLatestCloudStudentTrackingEvents(
  user: User
): Promise<StudentTrackingEvent[]> {
  if (!user?.emailVerified) return [];
  const access = await checkCloudStaffAccess(user);
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'studentTrackingEvents');
  const map = new Map<string, StudentTrackingEvent>();
  const runServerFirst = async (q: ReturnType<typeof query>) => {
    try {
      return await getDocsFromServer(q);
    } catch {
      return await getDocs(q);
    }
  };
  try {
    if (access.isSchoolWideReader) {
      const snap = await runServerFirst(query(colRef, orderBy('createdAt', 'desc'), limit(300)));
      snap.docs.forEach((d) => {
        const e = mapStudentTrackingEventDocFromFirestore(d);
        if (e) map.set(e.id, e);
      });
    } else {
      const uid = safeId(user.uid);
      const [s1, s2] = await Promise.all([
        runServerFirst(query(colRef, where('guardianUid', '==', uid), limit(150))).catch(() => null),
        runServerFirst(query(colRef, where('guardianUids', 'array-contains', uid), limit(150))).catch(() => null),
      ]);
      for (const s of [s1, s2]) {
        s?.docs.forEach((d) => {
          const e = mapStudentTrackingEventDocFromFirestore(d);
          if (e) map.set(e.id, e);
        });
      }
    }
  } catch {
    // Non-fatal
  }
  return Array.from(map.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

function mapDailyDiaryDocFromFirestore(d: any): DailyClassDiaryEntry | null {
  const data = (d.data() || {}) as Record<string, any>;
  const id = typeof data.diaryKey === 'string' && data.diaryKey.trim() ? data.diaryKey : data.id || d.id;
  if (!id || !data.date || !data.classId) return null;
  let subjects: DailyClassDiarySubjectEntry[] = [];
  if (typeof data.subjectsJson === 'string' && data.subjectsJson.trim()) {
    try {
      const parsed = JSON.parse(data.subjectsJson);
      if (Array.isArray(parsed)) subjects = parsed;
    } catch {
      subjects = [];
    }
  }
  const updatedAtIso =
    typeof data.clientUpdatedAt === 'string' && data.clientUpdatedAt.trim()
      ? data.clientUpdatedAt
      : data.updatedAt && typeof data.updatedAt.toDate === 'function'
      ? data.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  const createdAtIso =
    typeof data.clientCreatedAt === 'string' && data.clientCreatedAt.trim()
      ? data.clientCreatedAt
      : updatedAtIso;
  return {
    id,
    date: data.date,
    academicYear: data.academicYear || '২০২৬',
    classId: data.classId,
    ...(typeof data.section === 'string' ? { section: data.section } : {}),
    subjects,
    ...(typeof data.generalNoteBn === 'string' ? { generalNoteBn: data.generalNoteBn } : {}),
    ...(typeof data.teacherId === 'string' ? { teacherId: data.teacherId } : {}),
    teacherNameBn: data.teacherNameBn || 'শ্রেণি শিক্ষক',
    createdAt: createdAtIso,
    updatedAt: updatedAtIso,
  };
}

export async function upsertDailyDiaryToFirestore(
  entry: DailyClassDiaryEntry,
  user: User,
  schoolInfo: SchoolInfo
): Promise<{ ok: boolean; error?: string }> {
  if (!user?.emailVerified || !entry?.id || !entry.date || !entry.classId) {
    return { ok: false, error: 'অসম্পূর্ণ ডাইরী তথ্য বা ক্লাউড সাইন ইন প্রয়োজন।' };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।' };
  }
  const access = await checkCloudStaffAccess(user);
  if (!access.authorized) {
    return { ok: false, error: 'শুধুমাত্র অনুমোদিত শিক্ষক/অ্যাডমিন প্রতিদিনের ডাইরী ক্লাউডে সংরক্ষণ করতে পারবেন।' };
  }

  const docId = toFirestoreAcademicDocId(entry.id);
  const ref = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyDiaries', docId);
  const schoolOwnerUid = await getCachedSchoolOwnerUid(safeId(user.uid));

  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    const existingData = existingSnap?.exists() ? (existingSnap.data() as Record<string, any>) : undefined;
    const subjectsClean = (Array.isArray(entry.subjects) ? entry.subjects : []).slice(0, 30);
    const payload: Record<string, any> = {
      id: docId,
      diaryKey: clampStr(entry.id, 160),
      date: clampStr(entry.date, 24),
      academicYear: clampStr(entry.academicYear || '২০২৬', 24),
      classId: clampStr(entry.classId, 64),
      section: clampStr(entry.section || 'all', 32),
      subjectsJson: clampStr(JSON.stringify(subjectsClean), 60000),
      teacherNameBn: clampStr(entry.teacherNameBn || 'শ্রেণি শিক্ষক', 160),
      teacherUid: safeId(user.uid),
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
      clientCreatedAt: clampStr(entry.createdAt || new Date().toISOString(), 64),
      clientUpdatedAt: clampStr(entry.updatedAt || new Date().toISOString(), 64),
      updatedAt: serverTimestamp(),
    };
    if (entry.generalNoteBn !== undefined) payload.generalNoteBn = clampStr(entry.generalNoteBn, 1500);
    if (entry.teacherId) payload.teacherId = clampStr(entry.teacherId, 128);

    if (existingSnap?.exists()) {
      await updateDoc(ref, payload);
    } else {
      if (access.isAdmin) {
        await ensureSchoolDocument(user, schoolInfo).catch(() => {});
      }
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (err: any) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, error: err?.message || 'ডাইরী ক্লাউড সিঙ্ক ব্যর্থ।' };
  }
}

export async function deleteDailyDiaryFromFirestore(
  diaryId: string,
  user: User
): Promise<{ ok: boolean; error?: string }> {
  if (!user?.emailVerified || !diaryId || isFirestoreWriteQuotaExhausted()) {
    return { ok: false };
  }
  const docId = toFirestoreAcademicDocId(diaryId);
  try {
    await deleteDoc(doc(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyDiaries', docId));
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'ডাইরী মুছতে সমস্যা হয়েছে।' };
  }
}

export function subscribeCloudDailyDiaries(
  user: User,
  options: { studentClassId?: string },
  onDiaries: (list: DailyClassDiaryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!user?.emailVerified) return () => {};
  const path = `schools/${DEFAULT_SCHOOL_ID}/dailyDiaries`;
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyDiaries');

  let cancelled = false;
  let innerUnsub: Unsubscribe = () => {};

  const reportSnapshotError = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, path);
    } catch (wrappedErr: any) {
      onError?.(wrappedErr instanceof Error ? wrappedErr : new Error(String(error)));
    }
  };

  checkCloudStaffAccess(user)
    .then((access) => {
      if (cancelled) return;
      const targetClassId = options?.studentClassId?.trim();
      const q = access.isSchoolWideReader
        ? query(colRef, orderBy('updatedAt', 'desc'), limit(500))
        : targetClassId
        ? query(colRef, where('classId', '==', targetClassId), limit(250))
        : null;
      if (!q) return;

      innerUnsub = onSnapshot(
        q,
        (snapshot) => {
          if (cancelled) return;
          const items: DailyClassDiaryEntry[] = [];
          for (const d of snapshot.docs) {
            const entry = mapDailyDiaryDocFromFirestore(d);
            if (entry) items.push(entry);
          }
          onDiaries(items);
        },
        reportSnapshotError
      );
    })
    .catch(() => {});

  return () => {
    cancelled = true;
    innerUnsub();
  };
}

export async function pullLatestCloudDailyDiaries(
  user: User,
  studentClassId?: string
): Promise<DailyClassDiaryEntry[]> {
  if (!user?.emailVerified) return [];
  const access = await checkCloudStaffAccess(user);
  const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, 'dailyDiaries');
  const q = access.isSchoolWideReader
    ? query(colRef, orderBy('updatedAt', 'desc'), limit(500))
    : studentClassId
    ? query(colRef, where('classId', '==', studentClassId.trim()), limit(250))
    : null;
  if (!q) return [];
  try {
    let snap;
    try {
      snap = await getDocsFromServer(q);
    } catch {
      snap = await getDocs(q);
    }
    const items: DailyClassDiaryEntry[] = [];
    snap.docs.forEach((d) => {
      const e = mapDailyDiaryDocFromFirestore(d);
      if (e) items.push(e);
    });
    return items;
  } catch {
    return [];
  }
}

export async function upsertPublicHonorCrestNoticeInFirestore(
  notice: HonorCrestNoticePayload | null,
  user: User
): Promise<boolean> {
  if (!user?.emailVerified || isFirestoreWriteQuotaExhausted()) return false;
  const noticeRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'publicNotices', 'honor_crest');
  const schoolOwnerUid = safeId(user.uid);
  const nowIso = new Date().toISOString();
  try {
    const existingSnap = await getDoc(noticeRef).catch(() => null);
    const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;
    const payloadJson = JSON.stringify(notice || null).slice(0, 118000);
    const payload: Record<string, any> = {
      id: 'honor_crest',
      payloadJson,
      publishedBy: clampStr(notice?.publishedBy || user.email || 'Admin', 160),
      updatedAtIso: nowIso,
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
      updatedAt: serverTimestamp(),
      ...(existingData?.createdAt ? { createdAt: existingData.createdAt } : { createdAt: serverTimestamp() }),
    };
    if (existingSnap?.exists()) {
      await updateDoc(noticeRef, payload);
    } else {
      await setDoc(noticeRef, payload);
    }
    return true;
  } catch (err) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return false;
  }
}

export async function fetchPublicHonorCrestNoticeFromFirestore(): Promise<HonorCrestNoticePayload | null> {
  try {
    const noticeRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'publicNotices', 'honor_crest');
    const snap = await getDoc(noticeRef);
    if (!snap?.exists()) return null;
    const data = snap.data() as Record<string, any>;
    if (typeof data?.payloadJson === 'string' && data.payloadJson.trim()) {
      const parsed = JSON.parse(data.payloadJson);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.groups)) {
        return parsed as HonorCrestNoticePayload;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function upsertAssemblyBellConfigInFirestore(
  config: import('../data/schoolBellAndAssemblySchedule').SchoolAssemblyAndBellConfig,
  user: User
): Promise<{ ok: boolean; error?: string }> {
  if (!user?.emailVerified || isFirestoreWriteQuotaExhausted()) {
    return { ok: false, error: 'Google ক্লাউড সাইন ইন প্রয়োজন বা দৈনিক কোটা পূর্ণ।' };
  }
  const noticeRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'publicNotices', 'assembly_bell_schedule');
  const schoolOwnerUid = safeId(user.uid);
  const nowIso = new Date().toISOString();
  try {
    const existingSnap = await getDoc(noticeRef).catch(() => null);
    const existingData = existingSnap?.exists() ? existingSnap.data() : undefined;
    const payloadJson = JSON.stringify(config).slice(0, 118000);
    const payload: Record<string, any> = {
      id: 'assembly_bell_schedule',
      payloadJson,
      publishedBy: clampStr(config.updatedBy || config.roster?.updatedBy || user.email || 'প্রিন্সিপাল', 160),
      updatedAtIso: nowIso,
      ownerUid: existingData?.ownerUid ? safeId(existingData.ownerUid) : schoolOwnerUid,
      updatedAt: serverTimestamp(),
      ...(existingData?.createdAt ? { createdAt: existingData.createdAt } : { createdAt: serverTimestamp() }),
    };
    if (existingSnap?.exists()) {
      await updateDoc(noticeRef, payload);
    } else {
      await setDoc(noticeRef, payload);
    }
    return { ok: true };
  } catch (err) {
    if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
    return { ok: false, error: err instanceof Error ? err.message : 'ক্লাউডে সংরক্ষণ ব্যর্থ হয়েছে।' };
  }
}

export async function fetchAssemblyBellConfigFromFirestore(): Promise<
  import('../data/schoolBellAndAssemblySchedule').SchoolAssemblyAndBellConfig | null
> {
  try {
    const noticeRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'publicNotices', 'assembly_bell_schedule');
    const snap = await getDoc(noticeRef);
    if (!snap?.exists()) return null;
    const data = snap.data() as Record<string, any>;
    if (typeof data?.payloadJson === 'string' && data.payloadJson.trim()) {
      const parsed = JSON.parse(data.payloadJson);
      if (parsed && typeof parsed === 'object' && parsed.roster && Array.isArray(parsed.bellSchedule)) {
        return parsed as import('../data/schoolBellAndAssemblySchedule').SchoolAssemblyAndBellConfig;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeAssemblyBellConfig(
  onUpdate: (
    config: import('../data/schoolBellAndAssemblySchedule').SchoolAssemblyAndBellConfig
  ) => void
): () => void {
  const noticeRef = doc(db, 'schools', DEFAULT_SCHOOL_ID, 'publicNotices', 'assembly_bell_schedule');
  return onSnapshot(
    noticeRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, any>;
      if (typeof data?.payloadJson === 'string' && data.payloadJson.trim()) {
        try {
          const parsed = JSON.parse(data.payloadJson);
          if (parsed && typeof parsed === 'object' && parsed.roster && Array.isArray(parsed.bellSchedule)) {
            onUpdate(parsed as import('../data/schoolBellAndAssemblySchedule').SchoolAssemblyAndBellConfig);
          }
        } catch {
          // ignore malformed payload
        }
      }
    },
    () => {
      // ignore transient listener errors
    }
  );
}

export async function pruneExtraAcademicDocsFromFirestore(params: {
  keepExamRecordIds: string[];
  keepSubmissionIds: string[];
  keepMeritSlipIds: string[];
  user: User;
}): Promise<{
  ok: boolean;
  deletedExamCount: number;
  deletedSubCount: number;
  deletedSlipCount: number;
  error?: string;
}> {
  const { keepExamRecordIds, keepSubmissionIds, keepMeritSlipIds, user } = params;
  if (!user?.emailVerified || user.email !== BOOTSTRAP_ADMIN_EMAIL) {
    return { ok: true, deletedExamCount: 0, deletedSubCount: 0, deletedSlipCount: 0 };
  }
  if (isFirestoreWriteQuotaExhausted()) {
    return {
      ok: false,
      deletedExamCount: 0,
      deletedSubCount: 0,
      deletedSlipCount: 0,
      error: 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ।',
    };
  }

  let deletedExamCount = 0;
  let deletedSubCount = 0;
  let deletedSlipCount = 0;
  let firstError: string | undefined;

  const pruneCollection = async (
    colName: 'examRecords' | 'markEntrySubmissions' | 'finalMeritSlips',
    keepIds: string[]
  ): Promise<number> => {
    // Safety guard: never wipe a collection when the School PC list is empty
    if (!Array.isArray(keepIds) || keepIds.length === 0) return 0;
    if (isFirestoreWriteQuotaExhausted()) return 0;

    const keepDocIds = new Set(keepIds.map((raw) => toFirestoreAcademicDocId(raw)));
    const colRef = collection(db, 'schools', DEFAULT_SCHOOL_ID, colName);
    let snap;
    try {
      snap = await getDocsFromServer(query(colRef, limit(ACADEMIC_QUERY_LIMIT)));
    } catch {
      try {
        snap = await getDocs(query(colRef, limit(ACADEMIC_QUERY_LIMIT)));
      } catch (err: any) {
        if (!firstError) firstError = err?.message || `${colName} তালিকা পড়তে ব্যর্থ হয়েছে।`;
        return 0;
      }
    }

    const extraRefs = snap.docs
      .filter((d) => !keepDocIds.has(d.id))
      .map((d) => doc(db, 'schools', DEFAULT_SCHOOL_ID, colName, d.id));

    let deleted = 0;
    const CHUNK = 10;
    for (let i = 0; i < extraRefs.length; i += CHUNK) {
      if (isFirestoreWriteQuotaExhausted()) break;
      const slice = extraRefs.slice(i, i + CHUNK);
      await Promise.all(
        slice.map(async (ref) => {
          try {
            await deleteDoc(ref);
            deleted++;
          } catch (err: any) {
            if (isQuotaExhaustedError(err)) {
              markFirestoreWriteQuotaExhausted(err);
            }
            if (!firstError) firstError = err?.message || `${colName} মুছতে ব্যর্থ হয়েছে।`;
          }
        })
      );
    }
    return deleted;
  };

  deletedExamCount = await pruneCollection('examRecords', keepExamRecordIds);
  deletedSubCount = await pruneCollection('markEntrySubmissions', keepSubmissionIds);
  deletedSlipCount = await pruneCollection('finalMeritSlips', keepMeritSlipIds);

  return {
    ok: !firstError && !isFirestoreWriteQuotaExhausted(),
    deletedExamCount,
    deletedSubCount,
    deletedSlipCount,
    ...(firstError ? { error: firstError } : {}),
  };
}



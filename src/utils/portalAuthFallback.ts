import {
  PortalAuthSession,
  PortalRole,
  SchoolClass,
  SchoolInfo,
  StaffAccount,
  StaffActivityLog,
  StaffAttendanceRecord,
  StaffLeaveRequest,
  StaffRequisition,
  Student,
} from '../types';
import { INITIAL_STUDENTS } from '../data/defaultData';
import { getStudentPortalId, normalizeBengaliDigits } from './bengali';
import { CANONICAL_STAFF_ROSTER, mergeCanonicalStaffRoster } from './staffDirectorySeed';
import {
  getDesignationMeta,
  isDeveloperOfficialAccount,
  isTeacherReadOnlyAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from './staffDesignations';
import { ensureUniqueStudentCredentials } from './credentialGenerator';
import { resolveLinkedChildrenForAccount } from './linkedChildren';
import { parseJsonApiResponse } from './apiResponse';

const LOCAL_STAFF_KEY = 'dlikon_local_staff_accounts_v2';
const LOCAL_STAFF_ATT_KEY = 'dlikon_local_staff_attendance_v1';
const LOCAL_STAFF_LEAVES_KEY = 'dlikon_local_staff_leaves_v1';
const LOCAL_STAFF_REQUISITIONS_KEY = 'dlikon_local_staff_requisitions_v1';
const LOCAL_STAFF_ACTIVITIES_KEY = 'dlikon_local_staff_activities_v1';

export const DEFAULT_STARTER_STAFF: StaffAccount[] = CANONICAL_STAFF_ROSTER;

export function getLocalStaffAccounts(): StaffAccount[] {
  try {
    const raw =
      localStorage.getItem(LOCAL_STAFF_KEY) ||
      localStorage.getItem('dlikon_local_staff_accounts_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return mergeCanonicalStaffRoster(parsed);
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return CANONICAL_STAFF_ROSTER;
}

export function saveLocalStaffAccounts(accounts: StaffAccount[]): void {
  try {
    localStorage.setItem(LOCAL_STAFF_KEY, JSON.stringify(mergeCanonicalStaffRoster(accounts)));
  } catch {
    // Ignore storage write errors
  }
}

export function getLocalStaffAttendance(): StaffAttendanceRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_ATT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveLocalStaffAttendance(records: StaffAttendanceRecord[]): void {
  try {
    localStorage.setItem(LOCAL_STAFF_ATT_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors
  }
}

export function getLocalStaffLeaves(): StaffLeaveRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_LEAVES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveLocalStaffLeaves(leaves: StaffLeaveRequest[]): void {
  try {
    localStorage.setItem(LOCAL_STAFF_LEAVES_KEY, JSON.stringify(leaves));
  } catch {
    // Ignore storage write errors
  }
}

export function getLocalStaffRequisitions(): StaffRequisition[] {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_REQUISITIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveLocalStaffRequisitions(requisitions: StaffRequisition[]): void {
  try {
    localStorage.setItem(LOCAL_STAFF_REQUISITIONS_KEY, JSON.stringify(requisitions));
  } catch {
    // Ignore storage write errors
  }
}

export function getLocalStaffActivities(): StaffActivityLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_ACTIVITIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export function saveLocalStaffActivities(activities: StaffActivityLog[]): void {
  try {
    localStorage.setItem(LOCAL_STAFF_ACTIVITIES_KEY, JSON.stringify(activities));
  } catch {
    // Ignore storage write errors
  }
}

export async function safeFetchJson(
  url: string,
  options?: RequestInit,
  timeoutMs = 7000
): Promise<{
  reachable: boolean;
  ok: boolean;
  status: number;
  data: any;
  authRedirected?: boolean;
  staticHostNoBackend?: boolean;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    clearTimeout(timer);
    const parsed = await parseJsonApiResponse<any>(res);
    if (parsed.authRedirected) {
      return {
        reachable: false,
        ok: false,
        status: parsed.status,
        data: null,
        authRedirected: true,
      };
    }
    if (parsed.staticHostNoBackend) {
      return {
        reachable: false,
        ok: false,
        status: parsed.status,
        data: null,
        staticHostNoBackend: true,
      };
    }
    if (parsed.responseKind === 'http_error' && !parsed.data) {
      return { reachable: false, ok: false, status: parsed.status, data: null };
    }
    return { reachable: true, ok: parsed.ok, status: parsed.status, data: parsed.data };
  } catch {
    clearTimeout(timer);
    return { reachable: false, ok: false, status: 0, data: null };
  }
}

export function getOfficialAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const raw = localStorage.getItem('dlikon_portal_auth_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed?.role === 'official' &&
        typeof parsed?.sessionToken === 'string' &&
        parsed.sessionToken
      ) {
        headers.Authorization = `Bearer ${parsed.sessionToken}`;
        return headers;
      }
    }
    for (const lockKey of ['dlikon_locked_device_v2', 'dlikon_locked_device_v1']) {
      const lockedRaw = localStorage.getItem(lockKey);
      if (!lockedRaw) continue;
      const lockedParsed = JSON.parse(lockedRaw);
      const lockedSession = lockedParsed?.session;
      if (
        lockedSession?.role === 'official' &&
        typeof lockedSession?.sessionToken === 'string' &&
        lockedSession.sessionToken
      ) {
        headers.Authorization = `Bearer ${lockedSession.sessionToken}`;
        return headers;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return headers;
}

export function getStaffOrOfficialAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const raw = localStorage.getItem('dlikon_portal_auth_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        (parsed?.role === 'official' || parsed?.role === 'employee') &&
        typeof parsed?.sessionToken === 'string' &&
        parsed.sessionToken
      ) {
        headers.Authorization = `Bearer ${parsed.sessionToken}`;
        return headers;
      }
    }
    for (const lockKey of ['dlikon_locked_device_v2', 'dlikon_locked_device_v1']) {
      const lockedRaw = localStorage.getItem(lockKey);
      if (!lockedRaw) continue;
      const lockedParsed = JSON.parse(lockedRaw);
      const lockedSession = lockedParsed?.session;
      if (
        (lockedSession?.role === 'official' || lockedSession?.role === 'employee') &&
        typeof lockedSession?.sessionToken === 'string' &&
        lockedSession.sessionToken
      ) {
        headers.Authorization = `Bearer ${lockedSession.sessionToken}`;
        return headers;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return headers;
}

export function getActivePortalSession(): PortalAuthSession | null {
  try {
    const raw = localStorage.getItem('dlikon_portal_auth_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as PortalAuthSession;
    }
    for (const lockKey of ['dlikon_locked_device_v2', 'dlikon_locked_device_v1']) {
      const lockedRaw = localStorage.getItem(lockKey);
      if (!lockedRaw) continue;
      const lockedParsed = JSON.parse(lockedRaw);
      if (lockedParsed?.session && typeof lockedParsed.session === 'object') {
        return lockedParsed.session as PortalAuthSession;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function isCurrentSessionDeveloper(): boolean {
  const session = getActivePortalSession();
  if (!session || session.role !== 'official') return false;
  return isDeveloperOfficialAccount(session);
}

export function isCoreDataLockedForActiveSession(schoolInfo?: Partial<SchoolInfo> | null): boolean {
  if (!schoolInfo?.developerDataConfirmedLocked) return false;
  return !isCurrentSessionDeveloper();
}

export function isActiveSessionTeacherReadOnly(): boolean {
  const session = getActivePortalSession();
  return session ? isTeacherReadOnlyAccount(session) : false;
}

const collapseSpaces = (val: string): string =>
  val.replace(/\s+/g, ' ').trim().toLowerCase();

const stripNonAlnumUpper = (val: string): string =>
  normalizeBengaliDigits(val).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

const normalizeStudentCodeUnpadded = (val: string): string => {
  const clean = normalizeBengaliDigits(val).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.replace(/^(DL[A-Z]+)0+(\d+)$/, '$1$2');
};

function findStaffAccountMatch(
  accounts: StaffAccount[],
  roleFilter: 'official' | 'employee' | 'any',
  normId: string
): StaffAccount | undefined {
  const collapsedId = collapseSpaces(normId);
  const compactId = stripNonAlnumUpper(normId);
  const cleanIdDigits = normId.replace(/\D/g, '');
  const scoped = roleFilter === 'any' ? accounts : accounts.filter((a) => a.role === roleFilter);

  // 1) Exact code / compact code / email / alias / exact name / phone match
  const direct = scoped.find((acc) => {
    const codeMatch = acc.staffCode.toLowerCase() === collapsedId;
    const compactCodeMatch = compactId.length >= 4 && stripNonAlnumUpper(acc.staffCode) === compactId;
    const indexMatch =
      Boolean(acc.indexNo) &&
      (acc.indexNo!.trim().toLowerCase() === collapsedId ||
        (compactId.length >= 2 && stripNonAlnumUpper(acc.indexNo!) === compactId));
    const emailMatch = acc.email && acc.email.trim().toLowerCase() === collapsedId;
    const nameMatch = acc.nameBn && collapseSpaces(acc.nameBn) === collapsedId;
    const cleanAccDigits = normalizeBengaliDigits(acc.phone || '').replace(/\D/g, '');
    const phoneMatch =
      cleanIdDigits.length >= 6 &&
      cleanAccDigits.length >= 6 &&
      cleanAccDigits.endsWith(cleanIdDigits.slice(-8));
    const adminAlias =
      acc.role === 'official' &&
      (collapsedId === 'admin' || collapsedId === 'dl-admin' || compactId === 'DLADMIN') &&
      (acc.staffCode.toLowerCase() === 'dl-prn-01' || acc.staffCode.toLowerCase() === 'dl-admin');
    const legacyEmpAlias =
      acc.role === 'employee' &&
      (collapsedId === 'dl-emp-01' || compactId === 'DLEMP01') &&
      acc.staffCode.toLowerCase() === 'dl-tch-01';
    return (
      codeMatch ||
      compactCodeMatch ||
      indexMatch ||
      emailMatch ||
      phoneMatch ||
      nameMatch ||
      adminAlias ||
      legacyEmpAlias
    );
  });
  if (direct) return direct;

  // 2) Unique partial name or unique designation match (only when query >= 2 chars and unambiguous)
  if (collapsedId.length >= 2 && cleanIdDigits.length < 6) {
    const partialNameMatches = scoped.filter(
      (acc) => acc.nameBn && collapseSpaces(acc.nameBn).includes(collapsedId)
    );
    if (partialNameMatches.length === 1) return partialNameMatches[0];

    const designationMatches = scoped.filter((acc) => {
      const des = collapseSpaces(normalizeStaffDesignation(acc.designationBn));
      return des === collapsedId || (collapsedId.length >= 3 && des.includes(collapsedId));
    });
    if (designationMatches.length === 1) return designationMatches[0];
  }

  return undefined;
}

export function authenticateLocally(params: {
  role: PortalRole;
  identifier: string;
  password: string;
  classId?: string;
  students: Student[];
  classes: SchoolClass[];
  staffAccounts?: StaffAccount[];
}): {
  success: boolean;
  message?: string;
  suggestedRole?: PortalRole;
  session?: PortalAuthSession;
  student?: Student;
} {
  const { role, identifier, password, classId, classes } = params;
  const rawPool = params.students && params.students.length > 0 ? params.students : INITIAL_STUDENTS;
  const studentPool = ensureUniqueStudentCredentials(rawPool);

  const cleanInvisible = (s: string) => s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '');
  const rawId = cleanInvisible(identifier).trim();
  const normId = collapseSpaces(normalizeBengaliDigits(rawId));
  const normPass = cleanInvisible(normalizeBengaliDigits(password)).trim();

  if (!rawId || !normPass) {
    return { success: false, message: 'ইউজার আইডি/মোবাইল এবং পাসওয়ার্ড দিন।' };
  }

  const accounts =
    params.staffAccounts && params.staffAccounts.length > 0
      ? mergeCanonicalStaffRoster(params.staffAccounts)
      : getLocalStaffAccounts();

  if (role === 'official' || role === 'employee') {
    const matched = findStaffAccountMatch(accounts, role, normId);

    if (!matched) {
      const otherRole: PortalRole = role === 'official' ? 'employee' : 'official';
      const matchedOtherRole = findStaffAccountMatch(accounts, otherRole, normId);
      if (matchedOtherRole) {
        const portalTitle = otherRole === 'official' ? 'অফিসিয়াল' : 'এমপ্লয়ী ও শিক্ষক';
        return {
          success: false,
          suggestedRole: otherRole,
          message: `${matchedOtherRole.nameBn} (${matchedOtherRole.staffCode}) অ্যাকাউন্টটি '${portalTitle}' পোর্টালের অধীনে রয়েছে। উপরের '${portalTitle}' ট্যাবে ক্লিক করে সাইন ইন করুন।`,
        };
      }
      return {
        success: false,
        message:
          role === 'official'
            ? 'সঠিক অফিসিয়াল আইডি (যেমন: DL-PRN-01, DL-DIR-01, DL-VP-01), নাম বা মোবাইল পাওয়া যায়নি।'
            : 'সঠিক এমপ্লয়ী আইডি (যেমন: DL-TCH-01, DL-ACC-01, DL-DPT-01, DL-AYA-01, DL-NG-01), নাম বা মোবাইল পাওয়া যায়নি।',
      };
    }

    if (matched.status === 'pending') {
      return { success: false, message: 'আপনার অ্যাকাউন্টটি অফিসিয়াল অনুমোদনের অপেক্ষায় রয়েছে।' };
    }

    const expected = normalizeBengaliDigits(matched.password || '').trim();
    if (normPass !== expected && normPass.toLowerCase() !== expected.toLowerCase()) {
      return {
        success: false,
        message: `পাসওয়ার্ড সঠিক নয়! (${matched.staffCode} অ্যাকাউন্টের জন্য অফিস প্রদত্ত সঠিক পাসওয়ার্ড দিন)`,
      };
    }

    const normalizedDes = normalizeStaffDesignation(matched.designationBn);
    const meta = getDesignationMeta(normalizedDes);
    const linkedChildren = resolveLinkedChildrenForAccount({
      students: studentPool,
      classes: Array.isArray(classes) ? classes : [],
      staffAccount: matched,
    });
    return {
      success: true,
      session: {
        role: matched.role,
        accountId: matched.id,
        displayName: matched.nameBn,
        subLabel: normalizedDes,
        staffCode: matched.staffCode,
        indexNo: matched.indexNo,
        designationBn: normalizedDes,
        categoryKey: resolveStaffCategoryKey(matched, meta.labelBn),
        lockVersion: typeof matched.unlockEpoch === 'number' ? matched.unlockEpoch : 0,
        ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
        ...(matched.isAlsoTeacher ? { isAlsoTeacher: true } : {}),
        ...(matched.isExpatInvestor ? { isExpatInvestor: true } : {}),
        ...(typeof matched.profitSharePct === 'number' ? { profitSharePct: matched.profitSharePct } : {}),
      },
    };
  }

  // Student local auth
  const pool = classId && classId !== 'all' ? studentPool.filter((s) => s.classId === classId) : studentPool;
  const cleanDigits = normId.replace(/\D/g, '');
  const compactQuery = stripNonAlnumUpper(normId);
  const unpaddedQuery = normalizeStudentCodeUnpadded(normId);

  let matchedStudent = studentPool.find((s) => {
    const pCode = getStudentPortalId(s);
    return (
      stripNonAlnumUpper(pCode) === compactQuery ||
      normalizeStudentCodeUnpadded(pCode) === unpaddedQuery ||
      s.id.toLowerCase() === normId ||
      (s.securityQrCode && s.securityQrCode.toLowerCase() === normId)
    );
  });

  if (!matchedStudent && cleanDigits.length >= 6) {
    matchedStudent = pool.find((s) =>
      [s.guardianPhone, s.fatherPhone, s.motherPhone, s.emergencyPhone].some(
        (ph) => ph && normalizeBengaliDigits(ph).replace(/\D/g, '').endsWith(cleanDigits.slice(-8))
      )
    );
  }

  if (!matchedStudent && cleanDigits.length > 0 && cleanDigits.length <= 3 && !normId.includes('-')) {
    const rollMatches = pool.filter((s) => String(s.roll) === String(Number(cleanDigits)));
    if (rollMatches.length > 1 && (!classId || classId === 'all')) {
      return {
        success: false,
        message: `রোল ${cleanDigits} একাধিক শ্রেণিতে রয়েছে! অনুগ্রহ করে আপনার সন্তানের নির্দিষ্ট শ্রেণি সিলেক্ট করুন অথবা ইউনিক আইডি (যেমন: DL-C4-01) দিন।`,
      };
    }
    matchedStudent = rollMatches[0];
  }

  // Student name match (exact first, then unambiguous partial)
  if (!matchedStudent && normId.length >= 2 && cleanDigits.length === 0) {
    const exactNameMatches = pool.filter((s) => collapseSpaces(s.nameBn) === normId);
    if (exactNameMatches.length === 1) {
      matchedStudent = exactNameMatches[0];
    } else if (exactNameMatches.length > 1) {
      return {
        success: false,
        message: `"${rawId}" নামে একাধিক শ্রেণিতে শিক্ষার্থী রয়েছে! অনুগ্রহ করে উপর থেকে শ্রেণি নির্বাচন করুন অথবা ইউনিক আইডি দিন।`,
      };
    } else {
      const partialMatches = pool.filter((s) => collapseSpaces(s.nameBn).includes(normId));
      if (partialMatches.length === 1) {
        matchedStudent = partialMatches[0];
      } else if (partialMatches.length > 1) {
        return {
          success: false,
          message: `"${rawId}" নামে ${partialMatches.length} জন শিক্ষার্থী রয়েছে! অনুগ্রহ করে নির্দিষ্ট শ্রেণি সিলেক্ট করুন অথবা ইউনিক আইডি (যেমন: DL-C4-01) দিন।`,
        };
      }
    }
  }

  if (!matchedStudent) {
    const matchedStaff = findStaffAccountMatch(accounts, 'any', normId);
    if (matchedStaff) {
      const portalTitle = matchedStaff.role === 'official' ? 'অফিসিয়াল' : 'এমপ্লয়ী ও শিক্ষক';
      return {
        success: false,
        suggestedRole: matchedStaff.role,
        message: `এই আইডি/নাম (${matchedStaff.staffCode}) '${portalTitle}' পোর্টালের অধীনে রয়েছে। অনুগ্রহ করে উপরের '${portalTitle}' ট্যাবে ক্লিক করে সাইন ইন করুন।`,
      };
    }
    return {
      success: false,
      message: 'প্রদত্ত ইউনিক আইডি, শ্রেণি, রোল বা মোবাইল নম্বরের কোনো শিক্ষার্থী পাওয়া যায়নি।',
    };
  }

  const expectedPin = normalizeBengaliDigits(matchedStudent.guardianPin || '').toLowerCase();
  if (!expectedPin || normPass.toLowerCase() !== expectedPin) {
    const portalId = getStudentPortalId(matchedStudent);
    if (normPass === '1234' || normPass === '123456') {
      return {
        success: false,
        message: `নিরাপত্তা নীতির কারণে পুরোনো ডিফল্ট পিন '${normPass}' বন্ধ করা হয়েছে। ${portalId}-এর অফিস প্রদত্ত ৬-ডিজিট ইউনিক পিন দিন অথবা 'সাইন আপ -> পাসওয়ার্ড সেট' ট্যাব থেকে শ্রেণি, রোল ও মোবাইল দিয়ে নতুন পিন সেট করুন।`,
      };
    }
    return {
      success: false,
      message: `ভুল পাসওয়ার্ড/পিন কোড! (${portalId}) অফিস থেকে প্রদত্ত ৬-ডিজিট ইউনিক পাসওয়ার্ড দিন অথবা 'সাইন আপ -> পাসওয়ার্ড সেট' ব্যবহার করুন।`,
    };
  }

  const clsObj = Array.isArray(classes) ? classes.find((c) => c.id === matchedStudent!.classId) : undefined;
  const linkedChildren = resolveLinkedChildrenForAccount({
    students: studentPool,
    classes: Array.isArray(classes) ? classes : [],
    primaryStudent: matchedStudent,
  });
  return {
    success: true,
    session: {
      role: 'student',
      accountId: matchedStudent.id,
      displayName: matchedStudent.nameBn,
      subLabel: `${clsObj?.nameBn || matchedStudent.classId} • রোল ${matchedStudent.roll}`,
      staffCode: getStudentPortalId(matchedStudent),
      lockVersion: typeof matchedStudent.unlockEpoch === 'number' ? matchedStudent.unlockEpoch : 0,
      ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
    },
    student: matchedStudent,
  };
}

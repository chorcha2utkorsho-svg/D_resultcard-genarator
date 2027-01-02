import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  isCanonicalMokhlesEntrepreneurDuplicate,
  isCanonicalPrincipalDuplicate,
  mergeCanonicalStaffRoster,
  normalizePartnerDisplayName,
} from './src/utils/staffDirectorySeed.ts';
import {
  getDesignationMeta,
  isDeveloperOfficialAccount,
  isPrincipalAccount,
  isTeacherReadOnlyAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from './src/utils/staffDesignations.ts';
import {
  ensureUniqueStudentCredentials,
  generateStaffPassword,
  generateUniquePin6,
  isWeakOrDefaultPin,
} from './src/utils/credentialGenerator.ts';
import { computeExamDetailsForScan, isExamQrPayload } from './src/utils/examRoutine.ts';
import {
  evaluateStudentIdCardValidity,
  stripQrExpirySuffix,
} from './src/utils/idCardValidity.ts';
import { resolveLinkedChildrenForAccount } from './src/utils/linkedChildren.ts';
import {
  decodePortableInviteToken,
  encodePortableInviteToken,
} from './src/utils/inviteToken.ts';
import {
  isValidStaffImageRef,
  mergeStaffProfileFields,
} from './src/utils/staffProfile.ts';
import {
  mergeExamRecordsMaps,
  mergeStudentExamRecord,
  normalizeAcademicYearKey,
  normalizeAndComputeSubjectMark,
  parseSyncTimestampMs,
} from './src/utils/examRecordsMerge.ts';
import { normalizeSchoolClassesSubjects } from './src/utils/classSubjectsNormalize.ts';
import {
  mergeFinalMeritSlip,
  mergeFinalMeritSlipsMap,
} from './src/utils/finalMeritSlip.ts';
import {
  buildMarkSubmissionId,
  computeLiveSubjectMarkStats,
  mergeMarkEntrySubmission,
  mergeMarkEntrySubmissionsMap,
} from './src/utils/markApproval.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'school_database.json');
const DB_BAK_FILE = path.join(DATA_DIR, 'school_database.json.bak');
const SESSION_SECRET_FILE = path.join(DATA_DIR, '.session_secret');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    if (fs.existsSync(DB_FILE)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
        if (typeof parsed?._sessionSecret === 'string' && parsed._sessionSecret.length >= 32) {
          fs.writeFileSync(SESSION_SECRET_FILE, parsed._sessionSecret, { mode: 0o600 });
          return parsed._sessionSecret;
        }
      } catch {
        // Ignore DB secret read error
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const RUNTIME_SESSION_SECRET = getOrCreateSessionSecret();

function issueOfficialSessionToken(accountId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      accountId,
      role: 'official',
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function issueStaffSessionToken(accountId: string, role: 'official' | 'employee'): string {
  const payload = Buffer.from(
    JSON.stringify({
      accountId,
      role,
      exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

const TEACHER_READ_ONLY_MESSAGE =
  'আপাতত সকল শিক্ষক আইডি শুধুমাত্র দেখার মোডে (Read-Only) রয়েছে — অফিস পিসি ছাড়া এডিট বা সেভ করা যাবে না।';

function verifyStaffSessionToken(
  req: express.Request,
  staffAccounts: any[]
):
  | { ok: true; accountId: string; role: 'official' | 'employee'; isTeacherReadOnly: boolean }
  | { ok: false; message: string } {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      message: 'সেশন যাচাই হয়নি। অনুগ্রহ করে পুনরায় সাইন ইন করুন।',
    };
  }
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) {
    return { ok: false, message: 'অবৈধ সেশন টোকেন।' };
  }
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', RUNTIME_SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return {
      ok: false,
      message: 'সেশনের মেয়াদ বা স্বাক্ষর মেলেনি। পুনরায় সাইন ইন করুন।',
    };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !parsed ||
      (parsed.role !== 'official' && parsed.role !== 'employee') ||
      !parsed.accountId ||
      Number(parsed.exp) < Date.now()
    ) {
      return { ok: false, message: 'সেশনের মেয়াদ শেষ হয়েছে। পুনরায় সাইন ইন করুন।' };
    }
    const matched = staffAccounts.find(
      (a: any) => a && a.id === parsed.accountId && a.status !== 'pending'
    );
    if (!matched) {
      return { ok: false, message: 'অ্যাকাউন্ট অনুমোদিত নয়।' };
    }
    return {
      ok: true,
      accountId: matched.id,
      role: matched.role === 'official' ? 'official' : 'employee',
      isTeacherReadOnly: isTeacherReadOnlyAccount(matched),
    };
  } catch {
    return { ok: false, message: 'সেশন পার্স করা যায়নি।' };
  }
}

function verifyOfficialSessionToken(
  req: express.Request,
  staffAccounts: any[]
): { ok: true; accountId: string } | { ok: false; message: string } {
  const checked = verifyStaffSessionToken(req, staffAccounts);
  if (!checked.ok) return checked;
  if (checked.role !== 'official') {
    return {
      ok: false,
      message: 'অফিসিয়াল অ্যাডমিন সেশন যাচাই হয়নি। অনুগ্রহ করে অফিসিয়াল আইডি দিয়ে পুনরায় সাইন ইন করুন।',
    };
  }
  return { ok: true, accountId: checked.accountId };
}

const DEVELOPER_CONFIRM_LOCK_MESSAGE =
  '⛔ ডেভেলপার কর্তৃক সকল তথ্য যাচাই ও চূড়ান্ত রিড-অনলি লক সক্রিয় রয়েছে — এখন কেউ কোনো মূল তথ্য পরিবর্তন করতে পারবে না, শুধুমাত্র দেখা ও প্রিন্ট করা যাবে।';

function getAuthenticatedStaffAccountServer(
  req: express.Request,
  staffAccounts: any[]
): any | null {
  const checked = verifyStaffSessionToken(req, staffAccounts);
  if (!checked.ok) return null;
  return staffAccounts.find((a: any) => a && a.id === checked.accountId) || null;
}

function isDeveloperConfirmLockedForRequest(
  req: express.Request,
  db: any,
  staffAccounts: any[]
): { locked: boolean; message?: string } {
  if (db?.schoolInfo?.developerDataConfirmedLocked !== true) {
    return { locked: false };
  }
  const caller = getAuthenticatedStaffAccountServer(req, staffAccounts);
  if (caller && isDeveloperOfficialAccount(caller)) {
    return { locked: false };
  }
  return {
    locked: true,
    message: DEVELOPER_CONFIRM_LOCK_MESSAGE,
  };
}

function isSalaryAdminAccountServer(acc: any): boolean {
  if (!acc) return false;
  return Boolean(isDeveloperOfficialAccount(acc) || isPrincipalAccount(acc));
}

function redactStaffSalariesForRequest(
  req: express.Request,
  staffAccounts: any[]
): any[] {
  if (!Array.isArray(staffAccounts)) return [];
  const caller = getAuthenticatedStaffAccountServer(req, staffAccounts);
  if (caller && isSalaryAdminAccountServer(caller)) {
    return staffAccounts;
  }
  const callerId = caller?.id || '';
  return staffAccounts.map((acc: any) => {
    if (!acc || typeof acc !== 'object') return acc;
    if (callerId && acc.id === callerId) {
      return acc;
    }
    const {
      baseMonthlySalary: _omitSalary,
      overtimeHourlyRate: _omitOt,
      ...rest
    } = acc;
    return rest;
  });
}

// In-memory cache for fast response and concurrency safety
let memoryDb: any = null;

function normalizeInviteRecordNameServer(inv: any, staffAccounts?: any[]): any {
  if (!inv || typeof inv !== 'object') return inv;
  const matchedStaff =
    inv.role !== 'student' && Array.isArray(staffAccounts)
      ? staffAccounts.find(
          (a: any) =>
            a &&
            ((inv.targetAccountId && a.id === inv.targetAccountId) ||
              (inv.accountCode && a.staffCode === inv.accountCode))
        )
      : undefined;
  const nextName =
    normalizePartnerDisplayName(
      matchedStaff?.id || inv.targetAccountId,
      matchedStaff?.staffCode || inv.accountCode || inv.indexNo,
      matchedStaff?.nameBn || inv.registeredNameBn
    ) || inv.registeredNameBn;
  if (nextName && nextName !== inv.registeredNameBn) {
    return { ...inv, registeredNameBn: nextName };
  }
  return inv;
}

function normalizePresenceRecordNameServer(p: any, staffAccounts?: any[]): any {
  if (!p || typeof p !== 'object') return p;
  const matchedStaff =
    p.role !== 'student' && Array.isArray(staffAccounts)
      ? staffAccounts.find(
          (a: any) =>
            a &&
            ((p.accountId && a.id === p.accountId) ||
              (p.portalCode && a.staffCode === p.portalCode))
        )
      : undefined;
  const nextName =
    normalizePartnerDisplayName(
      matchedStaff?.id || p.accountId,
      matchedStaff?.staffCode || p.portalCode,
      matchedStaff?.nameBn || p.displayName
    ) || p.displayName;
  if (nextName && nextName !== p.displayName) {
    return { ...p, displayName: nextName };
  }
  return p;
}

function findInviteIndexByTokenOrDecodedId(invites: any[], rawToken: string): number {
  const exactIdx = invites.findIndex(
    (inv: any) => inv && typeof inv.token === 'string' && inv.token === rawToken
  );
  if (exactIdx !== -1) return exactIdx;
  const decoded = decodePortableInviteToken(rawToken);
  if (decoded.valid && decoded.payload?.id) {
    return invites.findIndex((inv: any) => inv && inv.id === decoded.payload!.id);
  }
  return -1;
}

function normalizeServerDb(db: any): any {
  if (!db || typeof db !== 'object') return db;
  const schoolInfo = {
    ...(db.schoolInfo && typeof db.schoolInfo === 'object' ? db.schoolInfo : {}),
    alwaysLockDevices:
      db.schoolInfo && typeof db.schoolInfo.alwaysLockDevices === 'boolean'
        ? db.schoolInfo.alwaysLockDevices
        : true,
  };
  const students = Array.isArray(db.students)
    ? ensureUniqueStudentCredentials(
        db.students.map((s: any) =>
          s && typeof s === 'object'
            ? {
                ...s,
                unlockEpoch: Number.isFinite(Number(s.unlockEpoch)) ? Number(s.unlockEpoch) : 0,
              }
            : s
        )
      )
    : db.students;
  const staffAccounts = mergeCanonicalStaffRoster(
    Array.isArray(db.staffAccounts) ? db.staffAccounts : []
  );
  const signupInvites = Array.isArray(db.signupInvites)
    ? db.signupInvites.map((inv: any) => normalizeInviteRecordNameServer(inv, staffAccounts))
    : db.signupInvites;
  const devicePresence = Array.isArray(db.devicePresence)
    ? db.devicePresence.map((p: any) => normalizePresenceRecordNameServer(p, staffAccounts))
    : db.devicePresence;
  const studentDailyTrackers =
    db.studentDailyTrackers &&
    typeof db.studentDailyTrackers === 'object' &&
    !Array.isArray(db.studentDailyTrackers)
      ? db.studentDailyTrackers
      : {};
  const studentTrackingEvents = Array.isArray(db.studentTrackingEvents)
    ? db.studentTrackingEvents
    : [];
  const studentDevelopmentProfiles =
    db.studentDevelopmentProfiles &&
    typeof db.studentDevelopmentProfiles === 'object' &&
    !Array.isArray(db.studentDevelopmentProfiles)
      ? db.studentDevelopmentProfiles
      : {};
  const finalMeritSlips =
    db.finalMeritSlips &&
    typeof db.finalMeritSlips === 'object' &&
    !Array.isArray(db.finalMeritSlips)
      ? db.finalMeritSlips
      : {};
  const dailyDiaries =
    db.dailyDiaries &&
    typeof db.dailyDiaries === 'object' &&
    !Array.isArray(db.dailyDiaries)
      ? db.dailyDiaries
      : {};
  const deletedDailyDiaryIds = Array.isArray(db.deletedDailyDiaryIds)
    ? db.deletedDailyDiaryIds.filter((id: any) => typeof id === 'string').slice(-200)
    : [];
  const classes = Array.isArray(db.classes)
    ? normalizeSchoolClassesSubjects(db.classes)
    : db.classes;
  const examRecords =
    db.examRecords && typeof db.examRecords === 'object' && !Array.isArray(db.examRecords)
      ? mergeExamRecordsMaps(undefined, db.examRecords)
      : {};
  const rawSubs =
    db.markEntrySubmissions &&
    typeof db.markEntrySubmissions === 'object' &&
    !Array.isArray(db.markEntrySubmissions)
      ? mergeMarkEntrySubmissionsMap(undefined, db.markEntrySubmissions)
      : {};
  const studentsForStats = Array.isArray(students) ? students : [];
  const markEntrySubmissions: Record<string, any> = {};
  for (const [subKey, sub] of Object.entries(rawSubs)) {
    if (!sub || typeof sub !== 'object') continue;
    const stats = computeLiveSubjectMarkStats({
      students: studentsForStats,
      examRecords,
      examId: sub.examId,
      academicYear: sub.academicYear,
      classId: sub.classId,
      section: sub.section,
      subjectId: sub.subjectId,
    });
    markEntrySubmissions[subKey] =
      stats.enteredCount > 0 || stats.totalStudents > 0
        ? {
            ...sub,
            enteredCount: Math.max(Number(sub.enteredCount) || 0, stats.enteredCount),
            totalStudents: stats.totalStudents || Number(sub.totalStudents) || 0,
          }
        : sub;
  }
  return {
    ...db,
    schoolInfo,
    ...(classes !== undefined ? { classes } : {}),
    ...(students !== undefined ? { students } : {}),
    examRecords,
    markEntrySubmissions,
    staffAccounts,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    finalMeritSlips,
    dailyDiaries,
    deletedDailyDiaryIds,
    ...(signupInvites !== undefined ? { signupInvites } : {}),
    ...(devicePresence !== undefined ? { devicePresence } : {}),
  };
}

function loadDatabaseFromFile(): any {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      if (raw && raw.trim().length > 0) {
        memoryDb = normalizeServerDb(JSON.parse(raw));
        return memoryDb;
      }
    }
  } catch (err) {
    console.error('[Server DB] Error reading database file:', err);
    try {
      if (fs.existsSync(DB_BAK_FILE)) {
        const rawBak = fs.readFileSync(DB_BAK_FILE, 'utf-8');
        memoryDb = normalizeServerDb(JSON.parse(rawBak));
        return memoryDb;
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

const BACKUP_DIR = path.join(DATA_DIR, 'backups');
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

let lastBackupTimeMs = 0;
let lastBackupSignature = '';

function countStudentsWithPhotos(students: any[]): number {
  if (!Array.isArray(students)) return 0;
  let count = 0;
  for (const s of students) {
    if (
      s &&
      (isValidImageRef(s.avatarUrl) ||
        isValidImageRef(s.fatherAvatarUrl) ||
        isValidImageRef(s.motherAvatarUrl) ||
        isValidImageRef(s.parentsCoupleAvatarUrl))
    ) {
      count++;
    }
  }
  return count;
}

function isValidImageRef(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) {
    if (trimmed.startsWith('data:image/svg+xml')) return trimmed.length >= 30;
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) return false;
    return trimmed.slice(commaIdx + 1).length >= 24;
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('blob:')
  ) && trimmed.length >= 5;
}

function buildRelationKey(student: any): string {
  if (!student) return '';
  const cls = String(student.classId || '').trim().toLowerCase();
  const roll = Number(student.roll ?? 0);
  if (!cls || !Number.isFinite(roll) || roll <= 0) return '';
  return `${cls}::${roll}`;
}

function syncStudentPhotoRegistry(
  students: any[],
  existingRegistry?: Record<string, any>
): Record<string, any> {
  const registry: Record<string, any> =
    existingRegistry && typeof existingRegistry === 'object' ? { ...existingRegistry } : {};
  const nowIso = new Date().toISOString();

  if (!Array.isArray(students)) return registry;
  for (const s of students) {
    if (!s || !s.id) continue;
    const hasAvatar = isValidImageRef(s.avatarUrl);
    const hasFather = isValidImageRef(s.fatherAvatarUrl);
    const hasMother = isValidImageRef(s.motherAvatarUrl);
    const hasCouple = isValidImageRef(s.parentsCoupleAvatarUrl);
    if (hasAvatar || hasFather || hasMother || hasCouple) {
      const prevEntry = registry[s.id] || {};
      registry[s.id] = {
        studentId: s.id,
        classId: s.classId || prevEntry.classId || '',
        roll: Number(s.roll ?? prevEntry.roll ?? 0),
        section: s.section || prevEntry.section || '',
        nameBn: s.nameBn || prevEntry.nameBn || '',
        avatarUrl: hasAvatar ? s.avatarUrl : '',
        fatherAvatarUrl: hasFather ? s.fatherAvatarUrl : '',
        motherAvatarUrl: hasMother ? s.motherAvatarUrl : '',
        parentsCoupleAvatarUrl: hasCouple ? s.parentsCoupleAvatarUrl : '',
        photoUpdatedAt: s.photoUpdatedAt || prevEntry.photoUpdatedAt || nowIso,
        updatedAt: nowIso,
      };
    } else if (registry[s.id] && s._explicitPhotoClear === true) {
      delete registry[s.id];
    }
  }
  return registry;
}

function reconcileStudentWithRegistry(
  incStd: any,
  srvStd: any | undefined,
  registry: Record<string, any>,
  relationMap?: Map<string, any>,
  explicitClearOverride?: any
): { student: any; protectedCount: number } {
  if (!incStd || !incStd.id) return { student: incStd, protectedCount: 0 };
  const relKey = buildRelationKey(incStd);
  const regEntry = registry[incStd.id] || (relKey && relationMap ? relationMap.get(relKey) : undefined);
  const explicitClear = explicitClearOverride ?? incStd._explicitPhotoClear;
  const isStripped = Boolean(incStd._photosStripped);

  const incTime = new Date(incStd.photoUpdatedAt || 0).getTime() || 0;
  const srvTime =
    Math.max(
      new Date(srvStd?.photoUpdatedAt || 0).getTime() || 0,
      new Date(regEntry?.photoUpdatedAt || 0).getTime() || 0
    ) || 0;

  let protectedCount = 0;

  const isFieldCleared = (
    field: 'avatarUrl' | 'fatherAvatarUrl' | 'motherAvatarUrl' | 'parentsCoupleAvatarUrl'
  ): boolean => {
    if (explicitClear === true) return true;
    if (explicitClear && typeof explicitClear === 'object') {
      return Boolean(explicitClear[field]);
    }
    return false;
  };

  const resolveField = (
    field: 'avatarUrl' | 'fatherAvatarUrl' | 'motherAvatarUrl' | 'parentsCoupleAvatarUrl'
  ): string => {
    const incVal = isValidImageRef(incStd[field]) ? String(incStd[field]).trim() : '';
    const srvVal = isValidImageRef(srvStd?.[field]) ? String(srvStd[field]).trim() : '';
    const regVal = isValidImageRef(regEntry?.[field]) ? String(regEntry[field]).trim() : '';
    const existingBest = srvVal || regVal;

    if (isFieldCleared(field)) {
      if (regEntry && registry[incStd.id]) {
        registry[incStd.id] = { ...registry[incStd.id], [field]: '' };
      }
      return '';
    }

    if (isStripped && !incVal && existingBest) {
      protectedCount++;
      return existingBest;
    }

    if (!incVal && existingBest) {
      protectedCount++;
      return existingBest;
    }

    if (incVal && existingBest && srvTime > incTime && incTime > 0) {
      protectedCount++;
      return existingBest;
    }

    return incVal || existingBest || '';
  };

  const mergedAvatar = resolveField('avatarUrl');
  const mergedFather = resolveField('fatherAvatarUrl');
  const mergedMother = resolveField('motherAvatarUrl');
  const mergedCouple = resolveField('parentsCoupleAvatarUrl');
  const mergedPhotoUpdatedAt =
    incTime > srvTime
      ? incStd.photoUpdatedAt
      : srvStd?.photoUpdatedAt || regEntry?.photoUpdatedAt || incStd.photoUpdatedAt;

  const explicitDreamClear = Boolean(incStd._explicitDreamGalleryClear);
  const mergedDreamGallery = explicitDreamClear
    ? Array.isArray(incStd.dreamGallery)
      ? incStd.dreamGallery
      : []
    : Array.isArray(incStd.dreamGallery) && incStd.dreamGallery.length > 0
    ? incStd.dreamGallery
    : Array.isArray(srvStd?.dreamGallery) && srvStd.dreamGallery.length > 0
    ? srvStd.dreamGallery
    : incStd.dreamGallery || srvStd?.dreamGallery;

  const clean = { ...(srvStd || {}), ...incStd };
  delete clean._photosStripped;
  delete clean._explicitPhotoClear;
  delete clean._explicitDreamGalleryClear;

  const finalStd = {
    ...clean,
    avatarUrl: mergedAvatar,
    fatherAvatarUrl: mergedFather,
    motherAvatarUrl: mergedMother,
    parentsCoupleAvatarUrl: mergedCouple,
    ...(mergedDreamGallery !== undefined ? { dreamGallery: mergedDreamGallery } : {}),
    ...(mergedPhotoUpdatedAt ? { photoUpdatedAt: mergedPhotoUpdatedAt } : {}),
    portalUserId: incStd.portalUserId || srvStd?.portalUserId,
    guardianPin: incStd.guardianPin || srvStd?.guardianPin,
    securityQrCode:
      incStd.securityQrCode ||
      srvStd?.securityQrCode ||
      `DLIKON-SEC-${String(clean.classId || 'CLS').toUpperCase()}-${clean.roll ?? 0}-${String(clean.id).slice(-4).toUpperCase()}`,
  };

  return { student: finalStd, protectedCount };
}

let backupDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastBackupPhotoCount = -1;

function createTimestampedBackup(data: any) {
  try {
    if (!data || !Array.isArray(data.students) || data.students.length === 0) return;

    const photoCount = countStudentsWithPhotos(data.students);
    const totalAvatarBytes = data.students.reduce(
      (sum: number, s: any) =>
        sum +
        (s?.avatarUrl?.length || 0) +
        (s?.fatherAvatarUrl?.length || 0) +
        (s?.motherAvatarUrl?.length || 0) +
        (s?.parentsCoupleAvatarUrl?.length || 0),
      0
    );
    const signature = `${data.students.length}:${photoCount}:${totalAvatarBytes}:${Object.keys(data.examRecords || {}).length}:${(data.feeReceipts || []).length}`;
    const now = Date.now();

    // Prevent 15-second sync polling from overwriting all 40 backup slots in 10 minutes
    const signatureChanged = signature !== lastBackupSignature;
    const elapsedMs = now - lastBackupTimeMs;
    if (!signatureChanged && elapsedMs < 10 * 60 * 1000) {
      return;
    }

    lastBackupSignature = signature;
    lastBackupTimeMs = now;
    lastBackupPhotoCount = photoCount;

    const timestamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `school_db_${timestamp}.json`);
    fs.writeFileSync(backupFile, JSON.stringify(data), 'utf-8');

    // Keep last 40 backups
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.startsWith('school_db_') && f.endsWith('.json'))
      .sort();
    if (files.length > 40) {
      files.slice(0, files.length - 40).forEach((f) => {
        try {
          fs.unlinkSync(path.join(BACKUP_DIR, f));
        } catch {
          // Ignore
        }
      });
    }
  } catch (e) {
    console.warn('[Server Backup] Could not create timestamped backup:', e);
  }
}

function scheduleTimestampedBackup(immediate = false) {
  if (!memoryDb || !Array.isArray(memoryDb.students) || memoryDb.students.length === 0) return;
  const currentPhotoCount = countStudentsWithPhotos(memoryDb.students);
  const bigJump = lastBackupPhotoCount >= 0 && Math.abs(currentPhotoCount - lastBackupPhotoCount) >= 10;
  if (immediate || bigJump) {
    if (backupDebounceTimer) {
      clearTimeout(backupDebounceTimer);
      backupDebounceTimer = null;
    }
    createTimestampedBackup(memoryDb);
    return;
  }
  if (backupDebounceTimer) clearTimeout(backupDebounceTimer);
  backupDebounceTimer = setTimeout(() => {
    backupDebounceTimer = null;
    if (memoryDb) createTimestampedBackup(memoryDb);
  }, 2500);
}

function saveDatabaseToFile(data: any, options?: { skipBackup?: boolean; immediateBackup?: boolean }): boolean {
  try {
    memoryDb = data;
    const tempFile = `${DB_FILE}.tmp.${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const serialized = JSON.stringify(data, null, 2);

    fs.writeFileSync(tempFile, serialized, 'utf-8');

    // Backup current before replacing
    if (fs.existsSync(DB_FILE)) {
      try {
        fs.copyFileSync(DB_FILE, DB_BAK_FILE);
      } catch {
        // Non-fatal
      }
    }

    fs.renameSync(tempFile, DB_FILE);

    // Create timestamped snapshot (throttled during rapid sequential photo chunks)
    if (!options?.skipBackup && Array.isArray(data.students) && data.students.length > 0) {
      scheduleTimestampedBackup(Boolean(options?.immediateBackup));
    }

    return true;
  } catch (err) {
    console.error('[Server DB] Error writing database file:', err);
    return false;
  }
}

// Initial load
loadDatabaseFromFile();

function computeMarksVersionStamp(db: any): string {
  if (!db || typeof db !== 'object') return '0:0:0:';
  const recCount =
    db.examRecords && typeof db.examRecords === 'object' && !Array.isArray(db.examRecords)
      ? Object.keys(db.examRecords).length
      : 0;
  const subCount =
    db.markEntrySubmissions &&
    typeof db.markEntrySubmissions === 'object' &&
    !Array.isArray(db.markEntrySubmissions)
      ? Object.keys(db.markEntrySubmissions).length
      : 0;
  const slipCount =
    db.finalMeritSlips &&
    typeof db.finalMeritSlips === 'object' &&
    !Array.isArray(db.finalMeritSlips)
      ? Object.keys(db.finalMeritSlips).length
      : 0;
  const ts = db._marksLastUpdated || db._lastUpdated || '';
  return `${recCount}:${subCount}:${slipCount}:${ts}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Allow cross-origin / reverse-proxied requests to Gatepass & School APIs without CORS friction
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  // Support large payloads (for passport photos, signatures, and batch student records)
  app.use(express.json({ limit: '60mb' }));
  app.use(express.urlencoded({ extended: true, limit: '60mb' }));
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && req.path.startsWith('/api/')) {
      const status = typeof err.status === 'number' ? err.status : 400;
      return res.status(status).json({
        success: false,
        code: status === 413 || err.type === 'entity.too.large' ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON_PAYLOAD',
        message:
          status === 413 || err.type === 'entity.too.large'
            ? 'রিকোয়েস্ট সাইজ সীমা ছাড়িয়েছে; অনুগ্রহ করে ছোট ব্যাচে পাঠান।'
            : 'অনুরোধকৃত JSON ডেটা সঠিকভাবে পড়া যায়নি।',
      });
    }
    return next(err);
  });

  // Privacy Protection: Prevent search engine crawlers from indexing student or guardian data
  app.use((_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  });

  // =========================================================================
  // REAL-TIME GATEPASS MULTI-DEVICE PUSH HUB (WebSocket + SSE)
  // =========================================================================
  const SERVER_INSTANCE_ID = `srv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  interface GatepassWsClient {
    ws: WebSocket;
    studentId: string;
    portalId: string;
    classId: string;
    roll: number | null;
    role: string;
    isAlive: boolean;
  }
  interface GatepassSseClient {
    res: express.Response;
    studentId: string;
    portalId: string;
    classId: string;
    roll: number | null;
    role: string;
  }

  const gatepassWsClients = new Set<GatepassWsClient>();
  const gatepassSseClients = new Set<GatepassSseClient>();
  const recentGuardianPolls = new Map<
    string,
    { studentId: string; portalId: string; classId: string; roll: number | null; lastSeenMs: number }
  >();

  const pruneRecentGuardianPolls = () => {
    const cutoff = Date.now() - 28000;
    for (const [k, entry] of recentGuardianPolls.entries()) {
      if (entry.lastSeenMs < cutoff) {
        recentGuardianPolls.delete(k);
      }
    }
  };

  const countActiveGuardianSubscribers = (log: any): number => {
    if (!log) return 0;
    pruneRecentGuardianPolls();
    let count = 0;
    const matchedKeys = new Set<string>();

    for (const client of gatepassWsClients) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        client.role === 'student' &&
        shouldDeliverToSubscriber(client, log)
      ) {
        count++;
        matchedKeys.add(
          `${client.studentId}|${client.portalId}|${client.classId}|${client.roll ?? ''}`
        );
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'student' && shouldDeliverToSubscriber(sseClient, log)) {
        const key = `${sseClient.studentId}|${sseClient.portalId}|${sseClient.classId}|${sseClient.roll ?? ''}`;
        if (!matchedKeys.has(key)) {
          count++;
          matchedKeys.add(key);
        }
      }
    }

    for (const [pollKey, entry] of recentGuardianPolls.entries()) {
      if (
        !matchedKeys.has(pollKey) &&
        logMatchesTargetStudent(log, entry.studentId, entry.portalId, entry.classId, entry.roll)
      ) {
        count++;
        matchedKeys.add(pollKey);
      }
    }

    return count;
  };

  const computePortalIdQuick = (s: any): string => {
    if (s?.portalUserId && String(s.portalUserId).trim()) {
      return String(s.portalUserId).trim().toUpperCase();
    }
    const classCodeMap: Record<string, string> = {
      class_play: 'PL',
      class_nursery: 'NU',
      class_kg: 'KG',
      class_1: 'C1',
      class_2: 'C2',
      class_3: 'C3',
      class_4: 'C4',
      class_5: 'C5',
      class_6: 'C6',
      class_7: 'C7',
      class_8: 'C8',
      class_9: 'C9',
      class_10: 'C10',
    };
    const cls = String(s?.classId || '');
    const clsCode = classCodeMap[cls] || cls.replace('class_', '').toUpperCase().slice(0, 3) || 'ST';
    const rollStr = String(s?.roll ?? s?.studentRoll ?? 0).padStart(2, '0');
    return `DL-${clsCode}-${rollStr}`;
  };

  const getSchoolTodayDateStr = (isoTimestamp?: string): string => {
    const dt = isoTimestamp ? new Date(isoTimestamp) : new Date();
    const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(safeDt);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback
    }
    return safeDt.toISOString().split('T')[0];
  };

  const getSchoolTimeLabelBn = (isoTimestamp?: string): string => {
    const dt = isoTimestamp ? new Date(isoTimestamp) : new Date();
    const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
    try {
      return safeDt.toLocaleTimeString('bn-BD', {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return safeDt.toTimeString().slice(0, 5);
    }
  };

  const logMatchesTargetStudent = (
    log: any,
    targetStudentId?: string,
    targetPortalId?: string,
    targetClassId?: string,
    targetRoll?: number | null
  ): boolean => {
    if (!log) return false;
    const cleanStdId = (targetStudentId || '').trim();
    const cleanPortal = (targetPortalId || '').trim().toUpperCase();
    const cleanClassId = (targetClassId || '').trim();
    const hasRoll = typeof targetRoll === 'number' && !Number.isNaN(targetRoll) && targetRoll > 0;
    if (!cleanStdId && !cleanPortal && !(cleanClassId && hasRoll)) return true;
    if (cleanStdId && log.studentId === cleanStdId) return true;
    if (cleanPortal) {
      const logPortal = (log.portalUserId || computePortalIdQuick(log)).trim().toUpperCase();
      if (logPortal && logPortal === cleanPortal) return true;
    }
    if (cleanClassId && hasRoll && log.classId === cleanClassId && Number(log.studentRoll) === Number(targetRoll)) {
      return true;
    }
    return false;
  };

  const shouldDeliverToSubscriber = (
    sub: { studentId: string; portalId?: string; classId?: string; roll?: number | null; role: string },
    log: any
  ): boolean => {
    if (!log || !log.studentId) return false;
    if (
      sub.role === 'official' ||
      sub.role === 'employee' ||
      (!sub.studentId && !sub.portalId && !(sub.classId && sub.roll))
    ) {
      return true;
    }
    return logMatchesTargetStudent(log, sub.studentId, sub.portalId, sub.classId, sub.roll);
  };

  const broadcastGatepassEvent = (
    eventType: 'gatepass:scan' | 'gatepass:acknowledge',
    log: any,
    extra: Record<string, any> = {}
  ) => {
    const payloadObj = {
      type: eventType,
      log,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
      ...extra,
    };
    const serialized = JSON.stringify(payloadObj);

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && shouldDeliverToSubscriber(client, log)) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket; heartbeat cleans it up
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (shouldDeliverToSubscriber(sseClient, log)) {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const toBengaliDigitsServer = (val: number | string): string => {
    const map = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return String(val).replace(/[0-9]/g, (d) => map[parseInt(d, 10)] || d);
  };

  const formatDurationBnServer = (totalMinutes: number): string => {
    const mins = Math.max(0, Math.round(totalMinutes));
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hours === 0) return `${toBengaliDigitsServer(rem)} মিনিট`;
    if (rem === 0) return `${toBengaliDigitsServer(hours)} ঘণ্টা`;
    return `${toBengaliDigitsServer(hours)} ঘণ্টা ${toBengaliDigitsServer(rem)} মিনিট`;
  };

  const computeStaffAttendanceSummary = (
    accounts: any[],
    attendanceList: any[],
    targetDate?: string
  ): { totalStaffCount: number; presentCount: number; pendingCount: number; date: string } => {
    const dateStr = targetDate || getSchoolTodayDateStr();
    const activeStaff = accounts.filter((a) => a && a.status !== 'pending');
    const todayRecords = attendanceList.filter((r) => r && r.date === dateStr);
    const presentIds = new Set(todayRecords.filter((r) => r.staffId).map((r) => r.staffId));
    const presentCount = presentIds.size;
    const totalStaffCount = Math.max(activeStaff.length, presentCount);
    const pendingCount = Math.max(0, totalStaffCount - presentCount);
    return { totalStaffCount, presentCount, pendingCount, date: dateStr };
  };

  const getTodayStudentAttendanceList = (db: any, dateStr?: string): any[] => {
    const target = dateStr || getSchoolTodayDateStr();
    const attMap = db?.attendanceRecords;
    if (!attMap || typeof attMap !== 'object') return [];
    return Object.values(attMap).filter((rec: any) => rec && rec.date === target);
  };

  const broadcastStaffAttendanceEvent = (
    record: any,
    action: 'checkin' | 'checkout',
    summary: { totalStaffCount: number; presentCount: number; pendingCount: number }
  ) => {
    const payloadObj = {
      type: 'staff:attendance',
      action,
      record,
      totalStaffCount: summary.totalStaffCount,
      presentCount: summary.presentCount,
      pendingCount: summary.pendingCount,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    };
    const serialized = JSON.stringify(payloadObj);

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && client.role === 'official') {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastAttendanceUpdateEvent = (attendanceRecord: any) => {
    if (!attendanceRecord || !attendanceRecord.id) return;
    const serialized = JSON.stringify({
      type: 'attendance:updated',
      attendanceRecord,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && (client.role === 'official' || client.role === 'employee')) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official' || sseClient.role === 'employee') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastMarksUpdatedEvent = (
    records: Record<string, any>,
    meta?: { updatedBy?: string; senderClientId?: string; markEntrySubmissions?: Record<string, any> }
  ) => {
    if (!records || typeof records !== 'object' || Object.keys(records).length === 0) return;
    const serialized = JSON.stringify({
      type: 'marks:updated',
      records,
      ...(meta?.markEntrySubmissions && Object.keys(meta.markEntrySubmissions).length > 0
        ? { markEntrySubmissions: meta.markEntrySubmissions }
        : {}),
      updatedBy: meta?.updatedBy || 'শিক্ষক',
      senderClientId: meta?.senderClientId || '',
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && (client.role === 'official' || client.role === 'employee')) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official' || sseClient.role === 'employee') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastMarkSubmissionsUpdatedEvent = (
    submissions: Record<string, any>,
    action: 'submitted' | 'approved' | 'disapproved' | 'updated',
    meta?: { updatedBy?: string }
  ) => {
    if (!submissions || typeof submissions !== 'object' || Object.keys(submissions).length === 0) return;
    const serialized = JSON.stringify({
      type: 'mark_submissions:updated',
      action,
      submissions,
      updatedBy: meta?.updatedBy || 'অধ্যক্ষ',
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && (client.role === 'official' || client.role === 'employee')) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official' || sseClient.role === 'employee') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastStudentTrackingEvent = (update: {
    dailyEntry?: any;
    event?: any;
    profile?: any;
    handwritingAssessment?: any;
    studentId?: string;
  }) => {
    const serialized = JSON.stringify({
      type: 'student_tracking:updated',
      ...update,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.role === 'official' ||
          client.role === 'employee' ||
          (client.role === 'student' && (!update.studentId || client.studentId === update.studentId)))
      ) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (
        sseClient.role === 'official' ||
        sseClient.role === 'employee' ||
        (sseClient.role === 'student' && (!update.studentId || sseClient.studentId === update.studentId))
      ) {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastFinalMeritUpdatedEvent = (slipsMap: Record<string, any>, updatedBy?: string) => {
    const serialized = JSON.stringify({
      type: 'final_merit:updated',
      slips: slipsMap,
      updatedBy,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });
    const targetedStudentIds = new Set(
      Object.values(slipsMap)
        .map((s: any) => s?.studentId)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    );

    for (const client of gatepassWsClients) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.role === 'official' ||
          client.role === 'employee' ||
          (client.role === 'student' && client.studentId && targetedStudentIds.has(client.studentId)))
      ) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (
        sseClient.role === 'official' ||
        sseClient.role === 'employee' ||
        (sseClient.role === 'student' &&
          sseClient.studentId &&
          targetedStudentIds.has(sseClient.studentId))
      ) {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastDailyDiaryEvent = (
    diaryOrId: any,
    action: 'upsert' | 'delete'
  ) => {
    const targetClassId =
      action === 'upsert' && diaryOrId && typeof diaryOrId === 'object'
        ? String(diaryOrId.classId || '')
        : '';
    const diaryId =
      typeof diaryOrId === 'string' ? diaryOrId : String(diaryOrId?.id || '');
    const serialized = JSON.stringify({
      type: 'daily_diary:updated',
      action,
      diary: action === 'upsert' ? diaryOrId : null,
      diaryId,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    const canReceiveDiary = (client: { role: string; classId?: string }) => {
      if (client.role === 'official' || client.role === 'employee') return true;
      if (client.role === 'student') {
        return !targetClassId || !client.classId || client.classId === targetClassId;
      }
      return false;
    };

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && canReceiveDiary(client)) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (canReceiveDiary(sseClient)) {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastSchoolInfoUpdatedEvent = (schoolInfoPatch: Record<string, any>) => {
    const serialized = JSON.stringify({
      type: 'school_info:updated',
      schoolInfoPatch,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      try {
        sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
      } catch {
        gatepassSseClients.delete(sseClient);
      }
    }
  };

  const broadcastScannerDelegationEvent = (delegation: {
    authorizedGateScannerIds: string[];
    gateScannerDelegationUpdatedAt: string;
    gateScannerDelegationUpdatedBy: string;
    gateScannerDelegationNote?: string;
  }) => {
    const serialized = JSON.stringify({
      type: 'staff:scanner_delegation',
      ...delegation,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (client.ws.readyState === WebSocket.OPEN && (client.role === 'official' || client.role === 'employee')) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official' || sseClient.role === 'employee') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastStaffLeavesEvent = (
    staffLeaves: any[],
    action: 'submitted' | 'approved' | 'rejected' | 'cancelled',
    leave?: any
  ) => {
    const serialized = JSON.stringify({
      type: 'staff:leaves',
      action,
      leave: leave || null,
      staffLeaves,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.role === 'official' || client.role === 'employee')
      ) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official' || sseClient.role === 'employee') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  const broadcastStaffRequisitionsEvent = (
    staffRequisitions: any[],
    action: 'submitted' | 'approved' | 'rejected' | 'cancelled',
    requisition?: any
  ) => {
    const serialized = JSON.stringify({
      type: 'staff:requisitions',
      action,
      requisition: requisition || null,
      staffRequisitions,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
    });

    for (const client of gatepassWsClients) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.role === 'official' || client.role === 'employee')
      ) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket
        }
      }
    }

    for (const sseClient of gatepassSseClients) {
      if (sseClient.role === 'official' || sseClient.role === 'employee') {
        try {
          sseClient.res.write(`event: gatepass\ndata: ${serialized}\n\n`);
        } catch {
          gatepassSseClients.delete(sseClient);
        }
      }
    }
  };

  // =========================================================================
  // API ROUTES
  // =========================================================================

  // Never cache real-time security gatepass responses across mobile proxies
  app.use('/api/security', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Top-level session cookie refresh endpoint (forces AI Studio IAP / cookie check and returns safely)
  app.get('/api/security/refresh-session', (req, res) => {
    const rawTarget = typeof req.query.redirect === 'string' ? req.query.redirect.trim() : '/';
    const safeTarget =
      rawTarget.startsWith('/') && !rawTarget.startsWith('//') && !rawTarget.startsWith('/\\')
        ? rawTarget
        : '/';
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.redirect(302, safeTarget);
  });

  // Security WebSocket/SSE/Polling diagnostic health endpoint
  app.get('/api/security/health', (_req, res) => {
    pruneRecentGuardianPolls();
    const onlineGuardianMap = new Map<string, { studentId: string; portalId: string; classId?: string; roll?: number | null; transport: string }>();
    const makeGuardianKey = (c: { studentId?: string; portalId?: string; classId?: string; roll?: number | null }) =>
      c.studentId || c.portalId || (c.classId && c.roll ? `${c.classId}::${c.roll}` : '');

    for (const c of gatepassWsClients) {
      const key = makeGuardianKey(c);
      if (c.ws.readyState === WebSocket.OPEN && c.role === 'student' && key) {
        onlineGuardianMap.set(key, {
          studentId: c.studentId,
          portalId: c.portalId,
          classId: c.classId,
          roll: c.roll,
          transport: 'ws',
        });
      }
    }
    for (const c of gatepassSseClients) {
      const key = makeGuardianKey(c);
      if (c.role === 'student' && key && !onlineGuardianMap.has(key)) {
        onlineGuardianMap.set(key, {
          studentId: c.studentId,
          portalId: c.portalId,
          classId: c.classId,
          roll: c.roll,
          transport: 'sse',
        });
      }
    }
    for (const p of recentGuardianPolls.values()) {
      const key = makeGuardianKey(p);
      if (key && !onlineGuardianMap.has(key)) {
        onlineGuardianMap.set(key, {
          studentId: p.studentId,
          portalId: p.portalId,
          classId: p.classId,
          roll: p.roll,
          transport: 'poll',
        });
      }
    }
    res.json({
      success: true,
      serverTime: Date.now(),
      serverInstanceId: SERVER_INSTANCE_ID,
      activeWsClients: gatepassWsClients.size,
      activeSseClients: gatepassSseClients.size,
      recentPollersCount: recentGuardianPolls.size,
      onlineGuardians: Array.from(onlineGuardianMap.values()),
    });
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const studentsList = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
    res.json({
      status: 'ok',
      time: new Date().toISOString(),
      serverInstanceId: SERVER_INSTANCE_ID,
      studentCount: studentsList.length,
      photoCount: countStudentsWithPhotos(studentsList),
      hasSavedData: !!memoryDb,
    });
  });

  // GET complete school database
  app.get('/api/school-data', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (!memoryDb) {
      loadDatabaseFromFile();
    }
    if (memoryDb) {
      memoryDb = normalizeServerDb(memoryDb);
      const {
        signupInvites: _omittedInvites,
        devicePresence: _omittedPresence,
        passwordResetRequests: _omittedResetRequests,
        teacherLessonPlans: _omittedLessonPlans,
        teacherClassroomMastery: _omittedClassroomMastery,
        _sessionSecret: _omittedSecret,
        ...publicDbSnapshot
      } = memoryDb;
      const safeStaff = redactStaffSalariesForRequest(
        req,
        Array.isArray(publicDbSnapshot.staffAccounts) ? publicDbSnapshot.staffAccounts : []
      );
      return res.json({
        success: true,
        exists: true,
        data: {
          ...publicDbSnapshot,
          staffAccounts: safeStaff,
        },
        lastUpdated: memoryDb._lastUpdated || null,
      });
    }
    return res.json({
      success: true,
      exists: false,
      data: null,
    });
  });

  // POST save / synchronize complete school database
  app.post('/api/school-data', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      if (req.headers.authorization) {
        const authCheck = verifyStaffSessionToken(req, accounts);
        if (authCheck.ok && authCheck.isTeacherReadOnly) {
          return res.status(403).json({
            success: false,
            code: 'TEACHER_READ_ONLY_MODE',
            message: TEACHER_READ_ONLY_MESSAGE,
          });
        }
      }
      const devLock = isDeveloperConfirmLockedForRequest(req, memoryDb, accounts);
      if (devLock.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLock.message,
        });
      }
      const callerAccount = getAuthenticatedStaffAccountServer(req, accounts);
      const isCallerDeveloper = Boolean(callerAccount && isDeveloperOfficialAccount(callerAccount));
      const incoming = req.body;
      if (!incoming || typeof incoming !== 'object') {
        return res.status(400).json({ success: false, message: 'Invalid payload' });
      }

      const existingRegistry: Record<string, any> =
        memoryDb?.studentPhotoRegistry && typeof memoryDb.studentPhotoRegistry === 'object'
          ? { ...memoryDb.studentPhotoRegistry }
          : {};
      const registryRelationMap = new Map<string, any>();
      for (const entry of Object.values(existingRegistry)) {
        const rk = buildRelationKey(entry);
        if (rk && (isValidImageRef(entry?.avatarUrl) || isValidImageRef(entry?.fatherAvatarUrl) || isValidImageRef(entry?.motherAvatarUrl) || isValidImageRef(entry?.parentsCoupleAvatarUrl))) {
          registryRelationMap.set(rk, entry);
        }
      }

      // Protection: If incoming students is empty, but server already has students,
      // DO NOT erase server students unless explicitly requested via clear-all endpoint!
      let studentsToSave = incoming.students;
      if (
        (!Array.isArray(studentsToSave) || studentsToSave.length === 0) &&
        Array.isArray(memoryDb?.students) &&
        memoryDb.students.length > 0 &&
        !incoming.isExplicitClear
      ) {
        console.warn('[Server DB Safeguard] Preserved existing students against accidental empty sync');
        studentsToSave = memoryDb.students;
      } else if (Array.isArray(studentsToSave) && Array.isArray(memoryDb?.students) && !incoming.isExplicitClear) {
        // Smart merge per-student personal dashboard fields + relational photo registry protection
        const serverStdMap = new Map<string, any>();
        const serverRelMap = new Map<string, any>();
        for (const s of memoryDb.students) {
          if (s && s.id) {
            serverStdMap.set(s.id, s);
            const rk = buildRelationKey(s);
            if (rk && (isValidImageRef(s.avatarUrl) || isValidImageRef(s.fatherAvatarUrl) || isValidImageRef(s.motherAvatarUrl) || isValidImageRef(s.parentsCoupleAvatarUrl))) {
              serverRelMap.set(rk, s);
            }
          }
        }
        const deletedIdSet = new Set<string>(
          Array.isArray(incoming.deletedStudentIds)
            ? incoming.deletedStudentIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
            : []
        );
        const incomingSeenIds = new Set<string>();
        studentsToSave = studentsToSave.map((incStd: any) => {
          if (!incStd || !incStd.id) return incStd;
          incomingSeenIds.add(incStd.id);
          const rk = buildRelationKey(incStd);
          const srvStd = serverStdMap.get(incStd.id) || (rk ? serverRelMap.get(rk) : undefined);

          const incMetaMs = Date.parse(incStd.metaUpdatedAt || incStd.photoUpdatedAt || '') || 0;
          const srvMetaMs = Date.parse(srvStd?.metaUpdatedAt || srvStd?.photoUpdatedAt || '') || 0;
          const serverHasNewerMeta = Boolean(srvStd && srvMetaMs > incMetaMs && incMetaMs > 0);
          // Protect fresh server edits if an older browser tab pushes a stale snapshot
          const baseIncoming = serverHasNewerMeta ? { ...incStd, ...srvStd, id: incStd.id } : incStd;

          const mergedFuturePlan =
            incStd.futurePlan && srvStd?.futurePlan
              ? new Date(srvStd.futurePlan.updatedAt || 0).getTime() > new Date(incStd.futurePlan.updatedAt || 0).getTime()
                ? srvStd.futurePlan
                : incStd.futurePlan
              : incStd.futurePlan || srvStd?.futurePlan;
          const mergedAchievements =
            Array.isArray(incStd.achievements) && incStd.achievements.length > 0
              ? incStd.achievements
              : Array.isArray(srvStd?.achievements)
              ? srvStd.achievements
              : undefined;
          const mergedMonerBari =
            incStd.monerBari && srvStd?.monerBari
              ? new Date(srvStd.monerBari.updatedAt || 0).getTime() > new Date(incStd.monerBari.updatedAt || 0).getTime()
                ? srvStd.monerBari
                : incStd.monerBari
              : incStd.monerBari || srvStd?.monerBari;
          const mergedTimeManagement =
            incStd.timeManagement && srvStd?.timeManagement
              ? new Date(srvStd.timeManagement.updatedAt || 0).getTime() > new Date(incStd.timeManagement.updatedAt || 0).getTime()
                ? srvStd.timeManagement
                : incStd.timeManagement
              : incStd.timeManagement || srvStd?.timeManagement;
          const mergedAcademicRoadmap =
            incStd.academicRoadmap && srvStd?.academicRoadmap
              ? new Date(srvStd.academicRoadmap.updatedAt || 0).getTime() > new Date(incStd.academicRoadmap.updatedAt || 0).getTime()
                ? srvStd.academicRoadmap
                : incStd.academicRoadmap
              : incStd.academicRoadmap || srvStd?.academicRoadmap;

          const { student: reconciled } = reconcileStudentWithRegistry(
            baseIncoming,
            srvStd,
            existingRegistry,
            registryRelationMap
          );

          const bestMetaUpdatedAt =
            srvMetaMs > incMetaMs ? srvStd?.metaUpdatedAt : incStd.metaUpdatedAt || srvStd?.metaUpdatedAt;

          return {
            ...reconciled,
            ...(bestMetaUpdatedAt ? { metaUpdatedAt: bestMetaUpdatedAt } : {}),
            futurePlan: mergedFuturePlan,
            achievements: mergedAchievements,
            monerBari: mergedMonerBari,
            timeManagement: mergedTimeManagement,
            academicRoadmap: mergedAcademicRoadmap,
          };
        });

        // Preserve recently added server students (e.g., from another device) that an older tab did not know about
        for (const srvStd of memoryDb.students) {
          if (!srvStd || !srvStd.id || incomingSeenIds.has(srvStd.id) || deletedIdSet.has(srvStd.id)) continue;
          const srvMetaMs = Date.parse(srvStd.metaUpdatedAt || srvStd.photoUpdatedAt || '') || 0;
          if (srvMetaMs > 0 && Date.now() - srvMetaMs < 7 * 24 * 60 * 60 * 1000) {
            studentsToSave.push(srvStd);
          }
        }
      }

      // Smart merge securityLogs so guardian responses and new scans from other devices are never lost
      const serverLogs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
      const incomingLogs: any[] = Array.isArray(incoming.securityLogs) ? incoming.securityLogs : [];
      let mergedSecurityLogs = incomingLogs;

      if (!incoming.isExplicitClearLogs) {
        const logMap = new Map<string, any>();
        for (const sl of serverLogs) {
          if (sl && sl.id) logMap.set(sl.id, sl);
        }
        const mergeNowMs = Date.now();
        for (const il of incomingLogs) {
          if (il && il.id) {
            const existing = logMap.get(il.id);
            if (existing) {
              logMap.set(il.id, {
                ...il,
                ...existing,
                serverTimestamp:
                  typeof existing.serverTimestamp === 'number'
                    ? existing.serverTimestamp
                    : typeof il.serverTimestamp === 'number'
                    ? il.serverTimestamp
                    : mergeNowMs,
                guardianAcknowledged: Boolean(existing.guardianAcknowledged || il.guardianAcknowledged),
                acknowledgedAt: existing.acknowledgedAt || il.acknowledgedAt,
                guardianResponse: existing.guardianResponse || il.guardianResponse,
                acknowledgedBy: existing.acknowledgedBy || il.acknowledgedBy,
              });
            } else {
              logMap.set(il.id, {
                ...il,
                serverTimestamp:
                  typeof il.serverTimestamp === 'number' ? il.serverTimestamp : mergeNowMs,
              });
            }
          }
        }
        mergedSecurityLogs = Array.from(logMap.values())
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 1000);
      }

      const existingStaffAccounts = Array.isArray(memoryDb?.staffAccounts) ? memoryDb.staffAccounts : [];
      const incomingStaffAccounts = Array.isArray(incoming.staffAccounts) ? incoming.staffAccounts : [];
      const callerCanEditSalaries = Boolean(callerAccount && isSalaryAdminAccountServer(callerAccount));
      const combinedStaffMap = new Map<string, any>();
      for (const prevAcc of existingStaffAccounts) {
        if (prevAcc && prevAcc.id) combinedStaffMap.set(prevAcc.id, prevAcc);
      }
      for (const incAcc of incomingStaffAccounts) {
        if (!incAcc || !incAcc.id) continue;
        const prevAcc = combinedStaffMap.get(incAcc.id);
        const safeIncoming = callerCanEditSalaries
          ? incAcc
          : {
              ...incAcc,
              baseMonthlySalary:
                typeof prevAcc?.baseMonthlySalary === 'number' ? prevAcc.baseMonthlySalary : 0,
              overtimeHourlyRate:
                typeof prevAcc?.overtimeHourlyRate === 'number' ? prevAcc.overtimeHourlyRate : 0,
            };
        combinedStaffMap.set(
          incAcc.id,
          prevAcc ? mergeStaffProfileFields(prevAcc, safeIncoming) : safeIncoming
        );
      }
      const mergedStaffAccounts = mergeCanonicalStaffRoster(
        combinedStaffMap.size > 0 ? Array.from(combinedStaffMap.values()) : existingStaffAccounts
      );

      const existingStaffAttendance = Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
      const incomingStaffAttendance = Array.isArray(incoming.staffAttendance) ? incoming.staffAttendance : existingStaffAttendance;

      const existingStaffLeaves = Array.isArray(memoryDb?.staffLeaves) ? memoryDb.staffLeaves : [];
      const incomingStaffLeaves = Array.isArray(incoming.staffLeaves) ? incoming.staffLeaves : existingStaffLeaves;

      const existingStaffReqs = Array.isArray(memoryDb?.staffRequisitions) ? memoryDb.staffRequisitions : [];
      const incomingStaffReqs = Array.isArray(incoming.staffRequisitions) ? incoming.staffRequisitions : [];
      const reqMap = new Map<string, any>();
      for (const r of existingStaffReqs) {
        if (r && r.id) reqMap.set(r.id, r);
      }
      for (const r of incomingStaffReqs) {
        if (r && r.id) {
          const prev = reqMap.get(r.id);
          // Protect official certificate requisitions from unverified/client-side approval spoofing via /api/database sync
          if (r.category === 'certificate' || prev?.category === 'certificate') {
            if (prev) continue;
            reqMap.set(r.id, { ...r, status: 'pending' });
            continue;
          }
          const prevTs = prev?.updatedAt ? Date.parse(prev.updatedAt) : 0;
          const nextTs = r?.updatedAt ? Date.parse(r.updatedAt) : 0;
          if (!prev || nextTs >= prevTs) reqMap.set(r.id, r);
        }
      }
      const mergedStaffRequisitions = Array.from(reqMap.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );

      const existingStaffActivities = Array.isArray(memoryDb?.staffActivities) ? memoryDb.staffActivities : [];
      const incomingStaffActivities = Array.isArray(incoming.staffActivities) ? incoming.staffActivities : existingStaffActivities;

      const existingAdmissionReqs = Array.isArray(memoryDb?.admissionRequests) ? memoryDb.admissionRequests : [];
      const incomingAdmissionReqs = Array.isArray(incoming.admissionRequests) ? incoming.admissionRequests : existingAdmissionReqs;

      // Smart merge libraryMaterials so uploaded files & download counters from other clients are preserved
      const serverLib: any[] = Array.isArray(memoryDb?.libraryMaterials) ? memoryDb.libraryMaterials : [];
      const incomingLib: any[] = Array.isArray(incoming.libraryMaterials) ? incoming.libraryMaterials : [];
      const libMap = new Map<string, any>();
      for (const sl of serverLib) {
        if (sl && sl.id) libMap.set(sl.id, sl);
      }
      for (const il of incomingLib) {
        if (il && il.id) {
          const ex = libMap.get(il.id);
          if (ex) {
            const exUpdated = new Date(ex.updatedAt || 0).getTime();
            const ilUpdated = new Date(il.updatedAt || 0).getTime();
            const chosen = ilUpdated >= exUpdated ? il : ex;
            libMap.set(il.id, {
              ...chosen,
              downloadsCount: Math.max(Number(ex.downloadsCount) || 0, Number(il.downloadsCount) || 0),
            });
          } else {
            libMap.set(il.id, il);
          }
        }
      }
      const mergedLibraryMaterials = Array.from(libMap.values()).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

      const existingScannerAuditLogs: any[] = Array.isArray(memoryDb?.scannerAuditLogs)
        ? memoryDb.scannerAuditLogs
        : [];

      const normalizedIncomingStudents = Array.isArray(studentsToSave)
        ? ensureUniqueStudentCredentials(
            studentsToSave.map((s: any) =>
              s && typeof s === 'object'
                ? {
                    ...s,
                    unlockEpoch: Number.isFinite(Number(s.unlockEpoch)) ? Number(s.unlockEpoch) : 0,
                  }
                : s
            )
          )
        : [];

      const updatedPhotoRegistry = syncStudentPhotoRegistry(normalizedIncomingStudents, existingRegistry);
      const hasAuthoritativeLockPolicy =
        typeof memoryDb?.schoolInfo?.alwaysLockDevices === 'boolean';
      const resolvedSchoolInfo = {
        ...(memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {}),
        ...(incoming.schoolInfo && typeof incoming.schoolInfo === 'object' ? incoming.schoolInfo : {}),
        alwaysLockDevices: hasAuthoritativeLockPolicy
          ? memoryDb.schoolInfo.alwaysLockDevices
          : typeof incoming.schoolInfo?.alwaysLockDevices === 'boolean'
          ? incoming.schoolInfo.alwaysLockDevices
          : true,
        lockUpdatedAt:
          memoryDb?.schoolInfo?.lockUpdatedAt || incoming.schoolInfo?.lockUpdatedAt || undefined,
        developerDataConfirmedLocked: isCallerDeveloper
          ? typeof incoming.schoolInfo?.developerDataConfirmedLocked === 'boolean'
            ? incoming.schoolInfo.developerDataConfirmedLocked
            : Boolean(memoryDb?.schoolInfo?.developerDataConfirmedLocked)
          : Boolean(memoryDb?.schoolInfo?.developerDataConfirmedLocked),
        developerDataConfirmedAt: isCallerDeveloper
          ? incoming.schoolInfo?.developerDataConfirmedAt || memoryDb?.schoolInfo?.developerDataConfirmedAt
          : memoryDb?.schoolInfo?.developerDataConfirmedAt,
        developerDataConfirmedBy: isCallerDeveloper
          ? incoming.schoolInfo?.developerDataConfirmedBy || memoryDb?.schoolInfo?.developerDataConfirmedBy
          : memoryDb?.schoolInfo?.developerDataConfirmedBy,
      };

      const existingExamRoutines: any[] = Array.isArray(memoryDb?.examRoutines)
        ? memoryDb.examRoutines
        : [];
      const incomingExamRoutines: any[] | null = Array.isArray(incoming.examRoutines)
        ? incoming.examRoutines
        : null;
      const mergedExamRoutines =
        incomingExamRoutines === null
          ? existingExamRoutines
          : incomingExamRoutines.length === 0 && existingExamRoutines.length > 0 && !incoming.isExplicitClearExamRoutines
          ? existingExamRoutines
          : incomingExamRoutines;

      const existingPayouts: any[] = Array.isArray(memoryDb?.entrepreneurPayouts)
        ? memoryDb.entrepreneurPayouts
        : [];
      const incomingPayouts: any[] | null = Array.isArray(incoming.entrepreneurPayouts)
        ? incoming.entrepreneurPayouts
        : null;
      const mergedEntrepreneurPayouts =
        incomingPayouts === null
          ? existingPayouts
          : incomingPayouts.length === 0 && existingPayouts.length > 0 && !incoming.isExplicitClearPayouts
          ? existingPayouts
          : incomingPayouts;

      const existingHandwriting: Record<string, any> =
        memoryDb?.handwritingAssessments &&
        typeof memoryDb.handwritingAssessments === 'object' &&
        !Array.isArray(memoryDb.handwritingAssessments)
          ? memoryDb.handwritingAssessments
          : {};
      const incomingHandwriting: Record<string, any> | null =
        incoming.handwritingAssessments &&
        typeof incoming.handwritingAssessments === 'object' &&
        !Array.isArray(incoming.handwritingAssessments)
          ? incoming.handwritingAssessments
          : null;
      const mergedHandwritingAssessments: Record<string, any> = { ...existingHandwriting };
      if (incomingHandwriting) {
        for (const [stdId, item] of Object.entries(incomingHandwriting)) {
          if (!item || typeof item !== 'object') continue;
          const prevItem = mergedHandwritingAssessments[stdId];
          const prevTs = prevItem?.updatedAt ? Date.parse(prevItem.updatedAt) : 0;
          const nextTs = item?.updatedAt ? Date.parse(item.updatedAt) : 0;
          if (!prevItem || nextTs >= prevTs) {
            mergedHandwritingAssessments[stdId] = item;
          }
        }
      }

      // Smart merge Student Daily Trackers (key: `${date}__${studentId}`)
      const existingDailyTrackers: Record<string, any> =
        memoryDb?.studentDailyTrackers &&
        typeof memoryDb.studentDailyTrackers === 'object' &&
        !Array.isArray(memoryDb.studentDailyTrackers)
          ? memoryDb.studentDailyTrackers
          : {};
      const incomingDailyTrackers: Record<string, any> | null =
        incoming.studentDailyTrackers &&
        typeof incoming.studentDailyTrackers === 'object' &&
        !Array.isArray(incoming.studentDailyTrackers)
          ? incoming.studentDailyTrackers
          : null;
      const mergedStudentDailyTrackers: Record<string, any> = { ...existingDailyTrackers };
      if (incomingDailyTrackers) {
        for (const [k, item] of Object.entries(incomingDailyTrackers)) {
          if (!item || typeof item !== 'object') continue;
          const prevItem = mergedStudentDailyTrackers[k];
          const prevTs = prevItem?.updatedAt ? Date.parse(prevItem.updatedAt) : 0;
          const nextTs = item?.updatedAt ? Date.parse(item.updatedAt) : 0;
          if (!prevItem || nextTs >= prevTs) {
            mergedStudentDailyTrackers[k] = item;
          }
        }
      }

      // Smart merge Student Development Profiles (key: studentId)
      const existingDevProfiles: Record<string, any> =
        memoryDb?.studentDevelopmentProfiles &&
        typeof memoryDb.studentDevelopmentProfiles === 'object' &&
        !Array.isArray(memoryDb.studentDevelopmentProfiles)
          ? memoryDb.studentDevelopmentProfiles
          : {};
      const incomingDevProfiles: Record<string, any> | null =
        incoming.studentDevelopmentProfiles &&
        typeof incoming.studentDevelopmentProfiles === 'object' &&
        !Array.isArray(incoming.studentDevelopmentProfiles)
          ? incoming.studentDevelopmentProfiles
          : null;
      const mergedStudentDevProfiles: Record<string, any> = { ...existingDevProfiles };
      if (incomingDevProfiles) {
        for (const [stdId, item] of Object.entries(incomingDevProfiles)) {
          if (!item || typeof item !== 'object') continue;
          const prevItem = mergedStudentDevProfiles[stdId];
          const prevTs = prevItem?.updatedAt ? Date.parse(prevItem.updatedAt) : 0;
          const nextTs = item?.updatedAt ? Date.parse(item.updatedAt) : 0;
          if (!prevItem || nextTs >= prevTs) {
            mergedStudentDevProfiles[stdId] = item;
          }
        }
      }

      // Smart merge Student Tracking Events (deduplicated by id, newest first, capped at 2500)
      const existingTrackingEvents: any[] = Array.isArray(memoryDb?.studentTrackingEvents)
        ? memoryDb.studentTrackingEvents
        : [];
      const incomingTrackingEvents: any[] = Array.isArray(incoming.studentTrackingEvents)
        ? incoming.studentTrackingEvents
        : [];
      const trackingEventMap = new Map<string, any>();
      for (const ev of existingTrackingEvents) {
        if (ev && ev.id) trackingEventMap.set(ev.id, ev);
      }
      for (const ev of incomingTrackingEvents) {
        if (ev && ev.id) trackingEventMap.set(ev.id, ev);
      }
      const mergedStudentTrackingEvents = Array.from(trackingEventMap.values())
        .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))
        .slice(0, 2500);

      const reconciledCalendarEvents = Array.isArray(incoming.calendarEvents)
        ? incoming.calendarEvents.map((ev: any) =>
            ev &&
            ev.id === 'evt_2026_20' &&
            ev.startDate === '2026-12-25' &&
            ev.endDate === '2026-12-31'
              ? { ...ev, endDate: '2026-12-29' }
              : ev
          )
        : incoming.calendarEvents;

      const existingExamRecords: Record<string, any> =
        memoryDb?.examRecords &&
        typeof memoryDb.examRecords === 'object' &&
        !Array.isArray(memoryDb.examRecords)
          ? memoryDb.examRecords
          : {};
      const incomingExamRecords: Record<string, any> | null =
        incoming.examRecords &&
        typeof incoming.examRecords === 'object' &&
        !Array.isArray(incoming.examRecords)
          ? incoming.examRecords
          : null;
      const mergedExamRecords = incomingExamRecords
        ? incoming.isExplicitClearExamRecords
          ? {}
          : mergeExamRecordsMaps(existingExamRecords, incomingExamRecords)
        : existingExamRecords;

      const existingFinalMeritSlips: Record<string, any> =
        memoryDb?.finalMeritSlips &&
        typeof memoryDb.finalMeritSlips === 'object' &&
        !Array.isArray(memoryDb.finalMeritSlips)
          ? memoryDb.finalMeritSlips
          : {};
      const incomingFinalMeritSlips: Record<string, any> | null =
        incoming.finalMeritSlips &&
        typeof incoming.finalMeritSlips === 'object' &&
        !Array.isArray(incoming.finalMeritSlips)
          ? incoming.finalMeritSlips
          : null;
      const mergedFinalMeritSlips = incomingFinalMeritSlips
        ? mergeFinalMeritSlipsMap(existingFinalMeritSlips, incomingFinalMeritSlips)
        : existingFinalMeritSlips;

      // Protect mark entry Principal approvals from client-side spoofing via /api/school-data
      const existingMarkEntrySubmissions: Record<string, any> =
        memoryDb?.markEntrySubmissions &&
        typeof memoryDb.markEntrySubmissions === 'object' &&
        !Array.isArray(memoryDb.markEntrySubmissions)
          ? memoryDb.markEntrySubmissions
          : {};
      const incomingMarkEntrySubmissionsRaw: Record<string, any> | null =
        incoming.markEntrySubmissions &&
        typeof incoming.markEntrySubmissions === 'object' &&
        !Array.isArray(incoming.markEntrySubmissions)
          ? incoming.markEntrySubmissions
          : null;
      const sanitizedIncomingSubmissions: Record<string, any> = {};
      if (incomingMarkEntrySubmissionsRaw) {
        for (const [subKey, subVal] of Object.entries(incomingMarkEntrySubmissionsRaw)) {
          if (!subKey || !subVal || typeof subVal !== 'object') continue;
          const prevSub = existingMarkEntrySubmissions[subKey];
          if (prevSub) {
            sanitizedIncomingSubmissions[subKey] = prevSub;
          } else {
            sanitizedIncomingSubmissions[subKey] = {
              ...(subVal as any),
              status: 'pending_approval',
              principalDecisionAt: undefined,
              principalNameBn: undefined,
              principalStaffCode: undefined,
            };
          }
        }
      }
      const mergedMarkEntrySubmissions = incomingMarkEntrySubmissionsRaw
        ? mergeMarkEntrySubmissionsMap(existingMarkEntrySubmissions, sanitizedIncomingSubmissions)
        : existingMarkEntrySubmissions;

      const deletedDiarySet = new Set<string>(
        Array.isArray(memoryDb?.deletedDailyDiaryIds) ? memoryDb.deletedDailyDiaryIds : []
      );
      const existingDailyDiaries: Record<string, any> =
        memoryDb?.dailyDiaries &&
        typeof memoryDb.dailyDiaries === 'object' &&
        !Array.isArray(memoryDb.dailyDiaries)
          ? memoryDb.dailyDiaries
          : {};
      const incomingDailyDiaries: Record<string, any> | null =
        incoming.dailyDiaries &&
        typeof incoming.dailyDiaries === 'object' &&
        !Array.isArray(incoming.dailyDiaries)
          ? incoming.dailyDiaries
          : null;
      const mergedDailyDiaries: Record<string, any> = { ...existingDailyDiaries };
      if (incomingDailyDiaries) {
        for (const [dk, item] of Object.entries(incomingDailyDiaries)) {
          if (!item || typeof item !== 'object' || deletedDiarySet.has(dk)) continue;
          const prevItem = mergedDailyDiaries[dk];
          const prevTs = prevItem?.updatedAt ? Date.parse(prevItem.updatedAt) : 0;
          const nextTs = item?.updatedAt ? Date.parse(item.updatedAt) : 0;
          if (!prevItem || nextTs >= prevTs) {
            mergedDailyDiaries[dk] = item;
          }
        }
      }

      const normalizedIncomingClasses = Array.isArray(incoming.classes)
        ? normalizeSchoolClassesSubjects(incoming.classes)
        : incoming.classes;

        const academicChanged =
          Boolean(incomingExamRecords && !incoming.isExplicitClearExamRecords) ||
          Boolean(incomingMarkEntrySubmissionsRaw) ||
          Boolean(incomingFinalMeritSlips);
        const nowIsoSchoolData = new Date().toISOString();

        const payload = {
          ...incoming,
          ...(Array.isArray(normalizedIncomingClasses) ? { classes: normalizedIncomingClasses } : {}),
          ...(Array.isArray(reconciledCalendarEvents) ? { calendarEvents: reconciledCalendarEvents } : {}),
          schoolInfo: resolvedSchoolInfo,
          students: normalizedIncomingStudents,
          studentPhotoRegistry: updatedPhotoRegistry,
          examRecords: mergedExamRecords,
          finalMeritSlips: mergedFinalMeritSlips,
          markEntrySubmissions: mergedMarkEntrySubmissions,
          dailyDiaries: mergedDailyDiaries,
          deletedDailyDiaryIds: Array.from(deletedDiarySet).slice(-200),
          securityLogs: mergedSecurityLogs,
          scannerAuditLogs: incoming.isExplicitClearScannerAudit
            ? []
            : existingScannerAuditLogs,
          examRoutines: mergedExamRoutines,
          entrepreneurPayouts: mergedEntrepreneurPayouts,
          handwritingAssessments: mergedHandwritingAssessments,
          studentDailyTrackers: mergedStudentDailyTrackers,
          studentDevelopmentProfiles: mergedStudentDevProfiles,
          studentTrackingEvents: mergedStudentTrackingEvents,
          libraryMaterials:
            incomingLib.length === 0 && serverLib.length > 0 && !incoming.isExplicitClearLibrary
              ? serverLib
              : mergedLibraryMaterials,
          staffAccounts: mergedStaffAccounts,
          staffAttendance: incomingStaffAttendance.length > 0 ? incomingStaffAttendance : existingStaffAttendance,
          staffLeaves: incomingStaffLeaves.length > 0 ? incomingStaffLeaves : existingStaffLeaves,
          staffRequisitions: mergedStaffRequisitions,
          staffActivities: incomingStaffActivities.length > 0 ? incomingStaffActivities : existingStaffActivities,
          admissionRequests: incomingAdmissionReqs.length > 0 ? incomingAdmissionReqs : existingAdmissionReqs,
          signupInvites: Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [],
          devicePresence: Array.isArray(memoryDb?.devicePresence) ? memoryDb.devicePresence : [],
          _sessionSecret: RUNTIME_SESSION_SECRET,
          _lastUpdated: nowIsoSchoolData,
          _marksLastUpdated: academicChanged
            ? nowIsoSchoolData
            : memoryDb?._marksLastUpdated || nowIsoSchoolData,
        };

      const saved = saveDatabaseToFile(payload);
      if (saved) {
        // Push any changed examRecords merged during full-DB sync so other devices update immediately
        if (incomingExamRecords && !incoming.isExplicitClearExamRecords) {
          const diffExamRecords: Record<string, any> = {};
          for (const [recId, mergedRec] of Object.entries(mergedExamRecords)) {
            if (JSON.stringify(existingExamRecords[recId]) !== JSON.stringify(mergedRec)) {
              diffExamRecords[recId] = mergedRec;
            }
          }
          if (Object.keys(diffExamRecords).length > 0) {
            broadcastMarksUpdatedEvent(diffExamRecords, { updatedBy: 'ক্লাউড সিঙ্ক' });
          }
        }

        // Also push any brand-new security scan logs merged during general DB sync
        const existingLogIds = new Set(serverLogs.map((l: any) => l?.id).filter(Boolean));
        const newlyMergedLogs = (payload.securityLogs || []).filter(
          (l: any) => l && l.id && !existingLogIds.has(l.id)
        );
        for (const freshLog of newlyMergedLogs) {
          broadcastGatepassEvent('gatepass:scan', freshLog);
        }

        return res.json({
          success: true,
          message: 'Saved to central school database',
          lastUpdated: payload._lastUpdated,
          studentCount: payload.students?.length ?? 0,
        });
      } else {
        return res.status(500).json({ success: false, message: 'Failed to write to disk' });
      }
    } catch (err: any) {
      console.error('[Server API] Save error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // Quick endpoint to update students specifically (relational image preservation across upsert/replace)
  app.post('/api/students/bulk', (req, res) => {
    try {
      const { students, mode, classId } = req.body;
      if (!Array.isArray(students)) {
        return res.status(400).json({ success: false, message: 'Students array required' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accountsBulk = ensureStarterStaffAccounts(memoryDb);
      const devLockBulk = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsBulk);
      if (devLockBulk.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockBulk.message,
        });
      }

      let currentStudents = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const existingRegistry: Record<string, any> =
        memoryDb?.studentPhotoRegistry && typeof memoryDb.studentPhotoRegistry === 'object'
          ? { ...memoryDb.studentPhotoRegistry }
          : syncStudentPhotoRegistry(currentStudents);

      const relMap = new Map<string, any>();
      const idMap = new Map<string, any>();
      for (const cs of currentStudents) {
        if (!cs) continue;
        if (cs.id) idMap.set(cs.id, cs);
        const rk = buildRelationKey(cs);
        if (rk && (isValidImageRef(cs.avatarUrl) || isValidImageRef(cs.fatherAvatarUrl) || isValidImageRef(cs.motherAvatarUrl) || isValidImageRef(cs.parentsCoupleAvatarUrl))) {
          relMap.set(rk, cs);
        }
      }
      for (const entry of Object.values(existingRegistry)) {
        const rk = buildRelationKey(entry);
        if (rk && !relMap.has(rk) && (isValidImageRef(entry?.avatarUrl) || isValidImageRef(entry?.fatherAvatarUrl) || isValidImageRef(entry?.motherAvatarUrl) || isValidImageRef(entry?.parentsCoupleAvatarUrl))) {
          relMap.set(rk, entry);
        }
      }

      const reconciledIncoming = students.map((inc: any) => {
        if (!inc) return inc;
        const rk = buildRelationKey(inc);
        const srvMatch = (inc.id && idMap.get(inc.id)) || (rk ? relMap.get(rk) : undefined);
        return reconcileStudentWithRegistry(inc, srvMatch, existingRegistry, relMap).student;
      });

      if (mode === 'replace') {
        if (classId) {
          currentStudents = currentStudents.filter((s: any) => s.classId !== classId);
        } else {
          currentStudents = [];
        }
        currentStudents = [...currentStudents, ...reconciledIncoming];
      } else if (mode === 'upsert') {
        const studentMap = new Map();
        currentStudents.forEach((s: any) => studentMap.set(s.id, s));
        reconciledIncoming.forEach((s: any) => studentMap.set(s.id, s));
        currentStudents = Array.from(studentMap.values());
      } else {
        // Append
        currentStudents = [...currentStudents, ...reconciledIncoming];
      }

      const normalizedStudents = ensureUniqueStudentCredentials(currentStudents);

      const updatedDb = {
        ...(memoryDb || {}),
        students: normalizedStudents,
        studentPhotoRegistry: syncStudentPhotoRegistry(normalizedStudents, existingRegistry),
        _lastUpdated: new Date().toISOString(),
      };

      saveDatabaseToFile(updatedDb);
      return res.json({
        success: true,
        count: currentStudents.length,
        photoCount: countStudentsWithPhotos(currentStudents),
        message: 'Students synced to central database with image integrity preserved',
      });
    } catch (err: any) {
      console.error('[Server API] Students bulk error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // Update individual student profile / photos / futurePlan / achievements / password
  app.post('/api/student/profile-update', (req, res) => {
    try {
      const { studentId, updates, explicitPhotoClear } = req.body;
      if (!studentId || !updates || typeof updates !== 'object') {
        return res.status(400).json({ success: false, message: 'studentId and updates required' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const personalPortfolioOnlyKeys = new Set([
        'monerBari',
        'timeManagement',
        'futurePlan',
        'achievements',
        'dreamGallery',
        'academicRoadmap',
        'guardianSignatureUrl',
        'updatedAt',
      ]);
      const updateKeys = Object.keys(updates).filter((k) => k !== 'id');
      const isPersonalPortfolioOnly =
        updateKeys.length > 0 && updateKeys.every((k) => personalPortfolioOnlyKeys.has(k));
      if (!isPersonalPortfolioOnly) {
        const accountsProf = ensureStarterStaffAccounts(memoryDb);
        const devLockProf = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsProf);
        if (devLockProf.locked) {
          return res.status(403).json({
            success: false,
            code: 'DEVELOPER_CONFIRMED_LOCKED',
            message: devLockProf.message,
          });
        }
      }

      const hasPhotoUpdate =
        Object.prototype.hasOwnProperty.call(updates, 'avatarUrl') ||
        Object.prototype.hasOwnProperty.call(updates, 'fatherAvatarUrl') ||
        Object.prototype.hasOwnProperty.call(updates, 'motherAvatarUrl') ||
        Object.prototype.hasOwnProperty.call(updates, 'parentsCoupleAvatarUrl');

      const sanitizedUpdates: Record<string, any> = { ...updates };
      if (Object.prototype.hasOwnProperty.call(sanitizedUpdates, 'guardianSignatureUrl')) {
        const rawSig = sanitizedUpdates.guardianSignatureUrl;
        if (rawSig === '' || rawSig === null) {
          sanitizedUpdates.guardianSignatureUrl = '';
        } else if (
          typeof rawSig === 'string' &&
          rawSig.length <= 180000 &&
          isValidStaffImageRef(rawSig)
        ) {
          sanitizedUpdates.guardianSignatureUrl = rawSig.trim();
        } else {
          delete sanitizedUpdates.guardianSignatureUrl;
        }
      }

      const effectiveExplicitClear = explicitPhotoClear ?? sanitizedUpdates._explicitPhotoClear;
      const nowIsoStamp = new Date().toISOString();
      const stampedUpdates: Record<string, any> = {
        ...sanitizedUpdates,
        metaUpdatedAt: sanitizedUpdates.metaUpdatedAt || nowIsoStamp,
        ...(hasPhotoUpdate ? { photoUpdatedAt: sanitizedUpdates.photoUpdatedAt || nowIsoStamp } : {}),
      };
      delete stampedUpdates._photosStripped;
      delete stampedUpdates._explicitPhotoClear;

      const existingRegistry: Record<string, any> =
        memoryDb?.studentPhotoRegistry && typeof memoryDb.studentPhotoRegistry === 'object'
          ? { ...memoryDb.studentPhotoRegistry }
          : {};
      const currentStudents: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      let updatedStudent: any = null;
      let protectedFieldsCount = 0;

      const nextStudents = currentStudents.map((s) => {
        if (s.id === studentId) {
          const { student: mergedStd, protectedCount } = reconcileStudentWithRegistry(
            { ...s, ...stampedUpdates, id: s.id },
            s,
            existingRegistry,
            undefined,
            effectiveExplicitClear
          );
          protectedFieldsCount += protectedCount;
          updatedStudent = mergedStd;
          return updatedStudent;
        }
        return s;
      });

      // Upsert if student was just added on client before 1s debounced sync arrived
      if (!updatedStudent && stampedUpdates.nameBn && stampedUpdates.classId) {
        const { student: mergedNew } = reconcileStudentWithRegistry(
          { ...stampedUpdates, id: studentId },
          undefined,
          existingRegistry,
          undefined,
          effectiveExplicitClear
        );
        updatedStudent = mergedNew;
        nextStudents.push(updatedStudent);
      }

      if (!updatedStudent) {
        return res.status(404).json({ success: false, message: 'Student not found' });
      }

      const normalizedNextStudents = ensureUniqueStudentCredentials(nextStudents);
      updatedStudent = normalizedNextStudents.find((s) => s.id === studentId) || updatedStudent;
      const updatedRegistry = syncStudentPhotoRegistry([updatedStudent], existingRegistry);

      const updatedDb = {
        ...(memoryDb || {}),
        students: normalizedNextStudents,
        studentPhotoRegistry: updatedRegistry,
        _lastUpdated: new Date().toISOString(),
      };

      const saved = saveDatabaseToFile(updatedDb);
      if (!saved) {
        return res.status(500).json({ success: false, message: 'Failed to persist student profile to disk' });
      }
      return res.json({
        success: true,
        message: 'শিক্ষার্থীর প্রোফাইল ও ছবি সফলভাবে সংরক্ষিত হয়েছে',
        student: updatedStudent,
        photoCount: countStudentsWithPhotos(nextStudents),
        protectedFieldsCount,
      });
    } catch (err: any) {
      console.error('[Server API] Student profile update error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // Chunked batch photo upload endpoint (avoids HTTP proxy payload size limits when uploading 176+ photos)
  app.post('/api/students/batch-photos', (req, res) => {
    try {
      const { items } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, message: 'Photo items array required' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accountsPhotos = ensureStarterStaffAccounts(memoryDb);
      const devLockPhotos = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsPhotos);
      if (devLockPhotos.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockPhotos.message,
        });
      }

      const existingRegistry: Record<string, any> =
        memoryDb?.studentPhotoRegistry && typeof memoryDb.studentPhotoRegistry === 'object'
          ? { ...memoryDb.studentPhotoRegistry }
          : {};

      const itemMap = new Map<string, any>();
      for (const it of items) {
        if (it && it.id) {
          itemMap.set(it.id, it);
        }
      }

      let updatedCount = 0;
      const currentStudents: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const seenIds = new Set<string>();
      const nextStudents = currentStudents.map((s) => {
        if (s?.id) seenIds.add(s.id);
        const inc = itemMap.get(s.id);
        if (!inc) return s;

        const { student: reconciled } = reconcileStudentWithRegistry(
          {
            ...s,
            ...(inc.avatarUrl !== undefined ? { avatarUrl: inc.avatarUrl } : {}),
            ...(inc.fatherAvatarUrl !== undefined ? { fatherAvatarUrl: inc.fatherAvatarUrl } : {}),
            ...(inc.motherAvatarUrl !== undefined ? { motherAvatarUrl: inc.motherAvatarUrl } : {}),
            ...(inc.parentsCoupleAvatarUrl !== undefined
              ? { parentsCoupleAvatarUrl: inc.parentsCoupleAvatarUrl }
              : {}),
            photoUpdatedAt: inc.photoUpdatedAt || s.photoUpdatedAt || new Date().toISOString(),
          },
          s,
          existingRegistry,
          undefined,
          inc.explicitClear ?? inc._explicitPhotoClear
        );

        if (
          reconciled.avatarUrl !== s.avatarUrl ||
          reconciled.fatherAvatarUrl !== s.fatherAvatarUrl ||
          reconciled.motherAvatarUrl !== s.motherAvatarUrl ||
          reconciled.parentsCoupleAvatarUrl !== s.parentsCoupleAvatarUrl
        ) {
          updatedCount++;
        }
        return reconciled;
      });

      // Also upsert any newly created student with photos if missing on server
      for (const inc of items) {
        if (inc && inc.id && !seenIds.has(inc.id) && inc.studentRecord && inc.studentRecord.nameBn && inc.studentRecord.classId) {
          const cleanRec = reconcileStudentWithRegistry(
            { ...inc.studentRecord, id: inc.id },
            undefined,
            existingRegistry
          ).student;
          nextStudents.push(cleanRec);
          updatedCount++;
        }
      }

      const updatedRegistry = syncStudentPhotoRegistry(nextStudents, existingRegistry);

      const updatedDb = {
        ...(memoryDb || {}),
        students: nextStudents,
        studentPhotoRegistry: updatedRegistry,
        _lastUpdated: new Date().toISOString(),
      };

      const saved = saveDatabaseToFile(updatedDb);
      if (!saved) {
        return res.status(500).json({ success: false, message: 'Failed to persist chunked photos' });
      }

      return res.json({
        success: true,
        updatedCount,
        photoCount: countStudentsWithPhotos(nextStudents),
        lastUpdated: updatedDb._lastUpdated,
      });
    } catch (err: any) {
      console.error('[Server API] Batch photo upload error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // Atomic Academic Year Rollover & Rollback (updates classId/roll/section/academicYear + schoolInfo transition record with immediate backup)
  app.post('/api/academic-rollover', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          message: authCheck.message || 'সেশন রোলওভারের জন্য অফিসিয়াল (প্রিন্সিপাল বা ডেভেলপার) অনুমোদন প্রয়োজন।',
        });
      }
      const devLock = isDeveloperConfirmLockedForRequest(req, memoryDb, accounts);
      if (devLock.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLock.message,
        });
      }

      const { targetYear, transitionRecord, items } = req.body || {};
      const cleanTargetYear = String(targetYear || transitionRecord?.targetYear || '').trim();
      if (!cleanTargetYear || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'সঠিক শিক্ষাবর্ষ ও শিক্ষার্থীদের তালিকা প্রয়োজন।',
        });
      }

      const itemMap = new Map<string, any>();
      for (const it of items) {
        if (it && typeof it.studentId === 'string' && it.studentId.trim()) {
          itemMap.set(it.studentId.trim(), it);
        }
      }
      if (itemMap.size === 0) {
        return res.status(400).json({
          success: false,
          message: 'উন্নীত করার মতো কোনো বৈধ শিক্ষার্থী পাওয়া যায়নি।',
        });
      }

      const rolloverStampIso =
        typeof transitionRecord?.promotedAt === 'string' && !Number.isNaN(Date.parse(transitionRecord.promotedAt))
          ? transitionRecord.promotedAt
          : new Date().toISOString();
      const currentStudents: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      let updatedCount = 0;
      const nextStudents = currentStudents.map((stu) => {
        const plan = stu?.id ? itemMap.get(stu.id) : undefined;
        if (!plan) return stu;
        const isGrad = Boolean(plan.graduated || plan.toClassId === 'graduated');
        const nextClassId = isGrad ? stu.classId : String(plan.toClassId || stu.classId).trim();
        const nextRollNum = Number(plan.toRoll);
        const nextRoll = Number.isFinite(nextRollNum) && nextRollNum > 0 ? nextRollNum : stu.roll;
        const nextSection = String(plan.toSection || stu.section || 'ক').trim();
        updatedCount += 1;
        return {
          ...stu,
          classId: nextClassId,
          roll: nextRoll,
          section: nextSection,
          academicYear: cleanTargetYear,
          metaUpdatedAt: rolloverStampIso,
        };
      });

      const nextSchoolInfo = {
        ...(memoryDb?.schoolInfo || {}),
        activeAcademicYear: cleanTargetYear,
        academicSessionTransition: transitionRecord || null,
      };

      const updatedDb = {
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        students: nextStudents,
        _lastUpdated: new Date().toISOString(),
      };

      const saved = saveDatabaseToFile(updatedDb, { immediateBackup: true });
      if (!saved) {
        return res.status(500).json({ success: false, message: 'রোলওভার সংরক্ষণ করা যায়নি।' });
      }

      return res.json({
        success: true,
        updatedCount,
        activeAcademicYear: cleanTargetYear,
        lastUpdated: updatedDb._lastUpdated,
      });
    } catch (err: any) {
      console.error('[Server API] Academic rollover error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Rollover error' });
    }
  });

  app.post('/api/academic-rollover/rollback', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          message: authCheck.message || 'পূর্বাবস্থায় ফেরাতে অফিসিয়াল অনুমোদন প্রয়োজন।',
        });
      }
      const devLock = isDeveloperConfirmLockedForRequest(req, memoryDb, accounts);
      if (devLock.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLock.message,
        });
      }

      const tr = memoryDb?.schoolInfo?.academicSessionTransition || req.body?.transitionRecord;
      if (!tr || !Array.isArray(tr.items) || tr.items.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'পূর্বাবস্থায় ফেরার মতো কোনো সেশন রোলওভার রেকর্ড পাওয়া যায়নি।',
        });
      }

      const restoreYear = String(tr.sourceYear || req.body?.sourceYear || '২০২৬').trim();
      const prevMap = new Map<string, any>(
        tr.items.filter((it: any) => it?.studentId).map((it: any) => [it.studentId, it])
      );

      const rollbackStampIso = new Date().toISOString();
      let restoredCount = 0;
      const currentStudents: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const nextStudents = currentStudents.map((stu) => {
        const old = stu?.id ? prevMap.get(stu.id) : undefined;
        if (!old) return stu;
        restoredCount += 1;
        return {
          ...stu,
          classId: String(old.fromClassId || stu.classId).trim(),
          roll: Number(old.fromRoll) > 0 ? Number(old.fromRoll) : stu.roll,
          section: String(old.fromSection || stu.section || 'ক').trim(),
          academicYear: restoreYear,
          metaUpdatedAt: rollbackStampIso,
        };
      });

      const nextSchoolInfo = {
        ...(memoryDb?.schoolInfo || {}),
        activeAcademicYear: restoreYear,
        academicSessionTransition: null,
      };

      const updatedDb = {
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        students: nextStudents,
        _lastUpdated: new Date().toISOString(),
      };

      const saved = saveDatabaseToFile(updatedDb, { immediateBackup: true });
      if (!saved) {
        return res.status(500).json({ success: false, message: 'পূর্বাবস্থায় ফেরানো যায়নি।' });
      }

      return res.json({
        success: true,
        restoredCount,
        activeAcademicYear: restoreYear,
        lastUpdated: updatedDb._lastUpdated,
      });
    } catch (err: any) {
      console.error('[Server API] Academic rollover rollback error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Rollback error' });
    }
  });

  // Audit & Repair Relational Photo Integrity (Play..Class 8 focus)
  const buildPhotoIntegrityAudit = (repair = false) => {
    if (!memoryDb) {
      loadDatabaseFromFile();
    }
    const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
    const currentStudents: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
    const existingRegistry: Record<string, any> =
      memoryDb?.studentPhotoRegistry && typeof memoryDb.studentPhotoRegistry === 'object'
        ? { ...memoryDb.studentPhotoRegistry }
        : {};

    const relationMap = new Map<string, any>();
    for (const entry of Object.values(existingRegistry)) {
      const rk = buildRelationKey(entry);
      if (rk && (isValidImageRef(entry?.avatarUrl) || isValidImageRef(entry?.fatherAvatarUrl) || isValidImageRef(entry?.motherAvatarUrl) || isValidImageRef(entry?.parentsCoupleAvatarUrl))) {
        relationMap.set(rk, entry);
      }
    }

    let repairedCount = 0;
    let protectedCount = 0;
    const repairedStudents = currentStudents.map((s) => {
      const { student: reconciled, protectedCount: pCount } = reconcileStudentWithRegistry(
        s,
        s,
        existingRegistry,
        relationMap
      );
      if (pCount > 0) {
        repairedCount++;
        protectedCount += pCount;
      }
      return reconciled;
    });

    const syncedRegistry = syncStudentPhotoRegistry(repairedStudents, existingRegistry);

    if (repair && (repairedCount > 0 || !memoryDb?.studentPhotoRegistry)) {
      const updatedDb = {
        ...(memoryDb || {}),
        students: repairedStudents,
        studentPhotoRegistry: syncedRegistry,
        _lastUpdated: new Date().toISOString(),
      };
      saveDatabaseToFile(updatedDb, { skipBackup: repairedCount === 0 });
    }

    const activeList = repair ? repairedStudents : currentStudents;
    const perClass = classesList.map((cls: any) => {
      const list = activeList.filter((s: any) => s.classId === cls.id);
      return {
        classId: cls.id,
        classNameBn: cls.nameBn || cls.id,
        totalStudents: list.length,
        withStudentPhoto: list.filter((s: any) => isValidImageRef(s.avatarUrl)).length,
        withFatherPhoto: list.filter((s: any) => isValidImageRef(s.fatherAvatarUrl)).length,
        withMotherPhoto: list.filter((s: any) => isValidImageRef(s.motherAvatarUrl)).length,
      };
    });

    const class1To8Ids = new Set(['class_1', 'class_2', 'class_3', 'class_4', 'class_5', 'class_6', 'class_7', 'class_8', 'class_9', 'class_10']);
    const class1To8List = activeList.filter((s: any) => class1To8Ids.has(s.classId));

    return {
      success: true,
      checkedAt: new Date().toISOString(),
      totalStudents: activeList.length,
      totalWithStudentPhoto: activeList.filter((s: any) => isValidImageRef(s.avatarUrl)).length,
      totalRegistryEntries: Object.keys(syncedRegistry).length,
      repairedCount,
      protectedCount,
      class1To8TotalStudents: class1To8List.length,
      class1To8WithStudentPhoto: class1To8List.filter((s: any) => isValidImageRef(s.avatarUrl)).length,
      perClass,
    };
  };

  app.get('/api/students/photo-integrity', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      return res.json(buildPhotoIntegrityAudit(false));
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Integrity check failed' });
    }
  });

  app.post('/api/students/verify-photo-integrity', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      return res.json(buildPhotoIntegrityAudit(true));
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Integrity repair failed' });
    }
  });

  // Dedicated endpoint to clear all student records (for preparing fresh imports)
  app.post('/api/students/clear-all', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accountsClear = ensureStarterStaffAccounts(memoryDb);
      const devLockClear = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsClear);
      if (devLockClear.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockClear.message,
        });
      }
      const updatedDb = {
        ...(memoryDb || {}),
        students: [],
        examRecords: {},
        attendanceRecords: {},
        feeInvoices: [],
        feeReceipts: [],
        securityLogs: [],
        _lastUpdated: new Date().toISOString(),
      };

      saveDatabaseToFile(updatedDb);
      return res.json({
        success: true,
        message: 'সকল ডেমো শিক্ষার্থী ও সংশ্লিষ্ট রেকর্ড সফলভাবে মুছে ফেলা হয়েছে',
        studentCount: 0,
      });
    } catch (err: any) {
      console.error('[Server API] Clear all students error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // =========================================================================
  // REAL-TIME SECURITY GATEPASS & GUARDIAN AUDIO ALARM ENDPOINTS
  // =========================================================================

  // POST new scan event from school gate (logs scan + marks today's attendance present + broadcasts live)
  app.post('/api/security/scan', (req, res) => {
    try {
      const { log } = req.body;
      if (!log || !log.studentId) {
        return res.status(400).json({ success: false, message: 'Valid gatepass log required' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }

      const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const rawExamPortalExtract = (() => {
        const rawCandidates = [log.rawQrPayload, log.securityQrCode, log.studentId]
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
        for (const candidate of rawCandidates) {
          const m = candidate.trim().match(/^DLIKON-EXAM\|([^|\s]+)/i);
          if (m && m[1]) return m[1].trim().toUpperCase();
        }
        return '';
      })();

      const matchedStudent =
        studentsList.find((s) => s && s.id === log.studentId) ||
        (rawExamPortalExtract
          ? studentsList.find(
              (s) =>
                s &&
                (s.id === rawExamPortalExtract ||
                  computePortalIdQuick(s) === rawExamPortalExtract)
            )
          : undefined) ||
        (log.portalUserId
          ? studentsList.find(
              (s) => s && computePortalIdQuick(s) === String(log.portalUserId).trim().toUpperCase()
            )
          : undefined) ||
        (log.securityQrCode
          ? studentsList.find(
              (s) =>
                s &&
                s.securityQrCode &&
                stripQrExpirySuffix(String(s.securityQrCode)).toUpperCase() ===
                  stripQrExpirySuffix(String(log.securityQrCode)).toUpperCase()
            )
          : undefined) ||
        (log.classId && log.studentRoll !== undefined
          ? studentsList.find(
              (s) => s && s.classId === log.classId && Number(s.roll) === Number(log.studentRoll)
            )
          : undefined);

      const resolvedStudentId = matchedStudent?.id || log.studentId;
      const resolvedClassId = matchedStudent?.classId || log.classId || '';
      const resolvedSection = matchedStudent?.section || log.section || 'ক';
      const resolvedAcademicYear = matchedStudent?.academicYear || '২০২৬';
      const resolvedPortalId =
        log.portalUserId ||
        (matchedStudent ? computePortalIdQuick(matchedStudent) : computePortalIdQuick(log));

      const resolvedRollNum =
        matchedStudent?.roll !== undefined
          ? Number(matchedStudent.roll)
          : log.studentRoll !== undefined && log.studentRoll !== null
          ? Number(log.studentRoll)
          : log.studentRoll;

      const scanIso = log.timestamp || new Date().toISOString();
      const isExamAttendanceScan =
        log.scanPurpose === 'exam_attendance' ||
        Boolean(rawExamPortalExtract) ||
        isExamQrPayload(String(log.rawQrPayload || log.securityQrCode || ''));

      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const classObj = classesList.find((c) => c && c.id === resolvedClassId);
      const resolvedClassNameBn = log.classNameBn || classObj?.nameBn || 'শ্রেণি';
      const resolvedStudentNameBn = matchedStudent?.nameBn || log.studentNameBn || 'শিক্ষার্থী';

      const rawScannedCardPayload = String(log.rawQrPayload || log.securityQrCode || '');
      const cardValidity = evaluateStudentIdCardValidity(
        matchedStudent || {
          id: resolvedStudentId,
          nameBn: resolvedStudentNameBn,
          classId: resolvedClassId,
          roll: Number.isFinite(resolvedRollNum) ? Number(resolvedRollNum) : 0,
          academicYear: resolvedAcademicYear,
          securityQrCode: log.securityQrCode,
        },
        {
          rawScannedPayload: rawScannedCardPayload,
          isExamAttendanceQr: isExamAttendanceScan,
        }
      );

      if (!cardValidity.isValid) {
        return res.status(403).json({
          success: false,
          expired: true,
          reasonCode: cardValidity.reasonCode,
          expiryIso: cardValidity.expiryIso,
          expiryDateBn: cardValidity.expiryDateBn,
          cardYearBn: cardValidity.cardYearBn,
          message: cardValidity.messageBn,
        });
      }

      let resolvedExamDetails = log.examDetails || undefined;
      if (isExamAttendanceScan && !resolvedExamDetails) {
        const routines: any[] = Array.isArray(memoryDb?.examRoutines) ? memoryDb.examRoutines : [];
        resolvedExamDetails = computeExamDetailsForScan(
          {
            id: resolvedStudentId,
            nameBn: resolvedStudentNameBn,
            classId: resolvedClassId,
            roll: Number.isFinite(resolvedRollNum) ? Number(resolvedRollNum) : 1,
          },
          routines,
          {
            classes: classesList,
            classNameBn: resolvedClassNameBn,
            scanIso,
          }
        ) || undefined;
      }

      const savedLog = {
        ...log,
        studentId: resolvedStudentId,
        studentNameBn: resolvedStudentNameBn,
        classNameBn: resolvedClassNameBn,
        portalUserId: resolvedPortalId,
        ...(isExamAttendanceScan ? { scanPurpose: 'exam_attendance' } : {}),
        ...(resolvedExamDetails ? { examDetails: resolvedExamDetails } : {}),
        ...(Number.isFinite(resolvedRollNum) ? { studentRoll: resolvedRollNum } : {}),
        ...(resolvedClassId ? { classId: resolvedClassId } : {}),
        ...(resolvedSection ? { section: resolvedSection } : {}),
        serverTimestamp: Date.now(),
      };

      const existingLogs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
      const withoutDup = existingLogs.filter((l) => l.id !== savedLog.id);
      // Prepend new log and keep latest 1000 logs
      const updatedLogs = [savedLog, ...withoutDup].slice(0, 1000);

      // Automatically persist daily attendance ('present') into main DB attendanceRecords
      const currentAttendance: Record<string, any> =
        memoryDb?.attendanceRecords && typeof memoryDb.attendanceRecords === 'object'
          ? { ...memoryDb.attendanceRecords }
          : {};
      let updatedAttendanceRecord: any = null;

      if (resolvedClassId) {
        const todayDate = getSchoolTodayDateStr(scanIso);
        const timeLabel = getSchoolTimeLabelBn(scanIso);
        const actionTag = isExamAttendanceScan
          ? `পরীক্ষা উপস্থিতি QR স্ক্যান${resolvedExamDetails?.subjectNameBn ? ` (${resolvedExamDetails.subjectNameBn})` : ''}`
          : savedLog.action === 'exit'
          ? 'প্রস্থান স্ক্যান'
          : 'ডিজিটাল গেটপাস স্ক্যান';
        const candidateKeys = [
          `${resolvedClassId}_${resolvedSection || 'all'}_${todayDate}`,
          `${resolvedClassId}_${resolvedSection}_${todayDate}`,
          `${resolvedClassId}__${todayDate}`,
          `${resolvedClassId}_all_${todayDate}`,
        ];
        const existingKey =
          candidateKeys.find((k) => Boolean(currentAttendance[k])) ||
          Object.keys(currentAttendance).find((k) => {
            const r = currentAttendance[k];
            return (
              r &&
              r.classId === resolvedClassId &&
              r.date === todayDate &&
              (!r.section || r.section === resolvedSection)
            );
          }) ||
          candidateKeys[0];

        const existingRec = currentAttendance[existingKey] || {
          id: existingKey,
          date: todayDate,
          academicYear: resolvedAcademicYear,
          classId: resolvedClassId,
          section: resolvedSection,
          records: {},
          updatedAt: scanIso,
        };

        const prevEntry = existingRec.records?.[resolvedStudentId];
        const nextStatus =
          prevEntry && (prevEntry.status === 'late' || prevEntry.status === 'leave')
            ? prevEntry.status
            : 'present';
        const scanRemark = `${actionTag} • ${timeLabel}`;
        const nextRemarks =
          prevEntry?.remarks && prevEntry.remarks.includes('স্ক্যান')
            ? `${prevEntry.remarks.split('|')[0].trim()} | ${scanRemark}`
            : prevEntry?.remarks
            ? `${scanRemark} (${prevEntry.remarks})`
            : scanRemark;

        updatedAttendanceRecord = {
          ...existingRec,
          records: {
            ...(existingRec.records || {}),
            [resolvedStudentId]: {
              status: nextStatus,
              remarks: nextRemarks,
            },
          },
          updatedAt: new Date().toISOString(),
        };
        currentAttendance[existingKey] = updatedAttendanceRecord;
      }

      const updatedDb = {
        ...(memoryDb || {}),
        securityLogs: updatedLogs,
        attendanceRecords: currentAttendance,
        _lastSecurityEvent: savedLog,
        _lastUpdated: new Date().toISOString(),
      };

      saveDatabaseToFile(updatedDb);
      broadcastGatepassEvent('gatepass:scan', savedLog, {
        ...(updatedAttendanceRecord ? { attendanceRecord: updatedAttendanceRecord } : {}),
      });
      const deliveredLiveSubscribers = countActiveGuardianSubscribers(savedLog);

      return res.json({
        success: true,
        message: 'Gatepass scan logged, attendance saved, and synced across all devices',
        log: savedLog,
        attendanceRecord: updatedAttendanceRecord,
        deliveredLiveSubscribers,
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      console.error('[Server API] Security scan log error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // POST record student Salam etiquette response ('ওয়ালাইকুমুস সালাম') on scan log
  app.post('/api/security/etiquette', (req, res) => {
    try {
      const { logId, studentId, replyText } = req.body || {};
      if (!logId && !studentId) {
        return res.status(400).json({ success: false, message: 'logId or studentId required' });
      }
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const existingLogs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
      const reply = String(replyText || 'ওয়ালাইকুমুস সালাম ওয়া রাহমাতুল্লাহ').trim();
      let updatedTarget: any = null;
      const updatedLogs = existingLogs.map((l) => {
        if (!updatedTarget && ((logId && l.id === logId) || (!logId && studentId && l.studentId === studentId))) {
          updatedTarget = {
            ...l,
            studentEtiquetteReply: reply,
            updatedServerTimestamp: Date.now(),
          };
          return updatedTarget;
        }
        return l;
      });
      if (!updatedTarget) {
        return res.json({ success: true, message: 'Etiquette noted locally' });
      }
      saveDatabaseToFile({
        ...(memoryDb || {}),
        securityLogs: updatedLogs,
        _lastUpdated: new Date().toISOString(),
      });
      return res.json({ success: true, log: updatedTarget });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // POST guardian acknowledgement / response (counted in central database)
  app.post('/api/security/acknowledge', (req, res) => {
    try {
      const { logId, studentId, guardianResponse, acknowledgedBy } = req.body;
      if (!logId && !studentId) {
        return res.status(400).json({ success: false, message: 'logId or studentId required' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }

      const existingLogs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
      let updatedTarget: any = null;
      const ackNowMs = Date.now();
      const ackTime = new Date(ackNowMs).toISOString();
      const responseText = (guardianResponse && String(guardianResponse).trim()) || 'মেসেজ শুনেছি ও নিশ্চিত করলাম';

      const updatedLogs = existingLogs.map((l) => {
        if (!updatedTarget && ((logId && l.id === logId) || (!logId && studentId && l.studentId === studentId))) {
          updatedTarget = {
            ...l,
            guardianAcknowledged: true,
            acknowledgedAt: ackTime,
            guardianResponse: responseText,
            acknowledgedBy: acknowledgedBy || 'অভিভাবক',
            updatedServerTimestamp: ackNowMs,
          };
          return updatedTarget;
        }
        return l;
      });

      if (!updatedTarget) {
        return res.status(404).json({ success: false, message: 'Target security log not found' });
      }

      const updatedDb = {
        ...(memoryDb || {}),
        securityLogs: updatedLogs,
        _lastUpdated: ackTime,
      };

      saveDatabaseToFile(updatedDb);

      const totalAcknowledgedCount = updatedLogs.filter((l) => l.guardianAcknowledged).length;
      broadcastGatepassEvent('gatepass:acknowledge', updatedTarget, { totalAcknowledgedCount });

      return res.json({
        success: true,
        message: 'Guardian response recorded in school database',
        log: updatedTarget,
        totalAcknowledgedCount,
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      console.error('[Server API] Security acknowledge error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // Real-time Server-Sent Events (SSE) stream fallback for gatepass notifications
  app.get('/api/security/stream', (req, res) => {
    const studentId = String(req.query.studentId || '').trim();
    const portalId = String(req.query.portalId || '').trim().toUpperCase();
    const classId = String(req.query.classId || '').trim();
    const rollRaw = Number(req.query.roll);
    const roll = !Number.isNaN(rollRaw) && rollRaw > 0 ? rollRaw : null;
    const role = String(req.query.role || 'student').trim();

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    const clientEntry: GatepassSseClient = { res, studentId, portalId, classId, roll, role };
    gatepassSseClients.add(clientEntry);

    if (!memoryDb) {
      loadDatabaseFromFile();
    }
    const logs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
    const recentLogs =
      studentId || portalId || (classId && roll)
        ? logs.filter((l) => logMatchesTargetStudent(l, studentId, portalId, classId, roll)).slice(0, 10)
        : logs.slice(0, 20);

    const accounts = role === 'official' ? ensureStarterStaffAccounts(memoryDb) : [];
    const allStaffAtt: any[] =
      role === 'official' && Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
    const todayDateStr = getSchoolTodayDateStr();
    const todayStaffAtt =
      role === 'official' ? allStaffAtt.filter((r) => r && r.date === todayDateStr).slice(0, 50) : undefined;
    const staffSummary =
      role === 'official'
        ? computeStaffAttendanceSummary(accounts, allStaffAtt, todayDateStr)
        : undefined;
    const todayStudentAttendance =
      role === 'official' ? getTodayStudentAttendanceList(memoryDb, todayDateStr) : undefined;

    try {
      res.write(
        `event: gatepass\ndata: ${JSON.stringify({
          type: 'gatepass:init',
          serverTime: Date.now(),
          serverInstanceId: SERVER_INSTANCE_ID,
          logs: recentLogs,
          ...(role === 'official' || role === 'employee'
            ? {
                marksVersion: computeMarksVersionStamp(memoryDb),
                authorizedGateScannerIds: Array.isArray(memoryDb?.schoolInfo?.authorizedGateScannerIds)
                  ? memoryDb.schoolInfo.authorizedGateScannerIds
                  : [],
                gateScannerDelegationUpdatedAt: memoryDb?.schoolInfo?.gateScannerDelegationUpdatedAt || '',
                gateScannerDelegationUpdatedBy: memoryDb?.schoolInfo?.gateScannerDelegationUpdatedBy || '',
              }
            : {}),
          ...(role === 'official'
            ? {
                staffAccounts: accounts,
                staffAttendance: todayStaffAtt,
                staffSummary,
                todayStudentAttendance,
              }
            : {}),
        })}\n\n`
      );
    } catch {
      gatepassSseClients.delete(clientEntry);
      return;
    }

    const heartbeat = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        gatepassSseClients.delete(clientEntry);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      gatepassSseClients.delete(clientEntry);
    });
  });

  // GET latest security logs since a timestamp, optionally filtered for a student
  app.get('/api/security/latest-logs', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }

      const since = Number(req.query.since) || 0;
      const studentId = String(req.query.studentId || '').trim();
      const portalId = String(req.query.portalId || '').trim().toUpperCase();
      const classId = String(req.query.classId || '').trim();
      const rollRaw = Number(req.query.roll);
      const roll = !Number.isNaN(rollRaw) && rollRaw > 0 ? rollRaw : null;
      const role = String(req.query.role || '').trim();

      if (role === 'student' && (studentId || portalId || (classId && roll))) {
        const pollKey = `${studentId}|${portalId}|${classId}|${roll ?? ''}`;
        recentGuardianPolls.set(pollKey, {
          studentId,
          portalId,
          classId,
          roll,
          lastSeenMs: Date.now(),
        });
      }

      const logs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
      const todayDateStr = getSchoolTodayDateStr();
      const hasStudentTarget = Boolean(studentId || portalId || (classId && roll));

      const filtered = logs.filter((l) => {
        const logTime =
          typeof l.serverTimestamp === 'number'
            ? l.serverTimestamp
            : typeof l.timestamp === 'number'
            ? l.timestamp
            : new Date(l.timestamp).getTime() || 0;
        const updatedTime = typeof l.updatedServerTimestamp === 'number' ? l.updatedServerTimestamp : 0;
        const effectiveTime = Math.max(logTime, updatedTime);
        const matchesStudent = hasStudentTarget
          ? logMatchesTargetStudent(l, studentId, portalId, classId, roll)
          : true;
        if (!matchesStudent) return false;
        const isTodayUnacknowledgedForStudent =
          role === 'student' &&
          hasStudentTarget &&
          !l.guardianAcknowledged &&
          getSchoolTodayDateStr(l.timestamp) === todayDateStr;
        const matchesTime = since > 0 ? effectiveTime > since || isTodayUnacknowledgedForStudent : true;
        return matchesTime;
      });

      const totalAcknowledgedCount = logs.filter((l) => l.guardianAcknowledged).length;
      const accounts = role === 'official' ? ensureStarterStaffAccounts(memoryDb) : [];
      const allStaffAtt: any[] =
        role === 'official' && Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
      const todayStaffAtt =
        role === 'official' ? allStaffAtt.filter((r) => r && r.date === todayDateStr).slice(0, 50) : undefined;
      const staffSummary =
        role === 'official'
          ? computeStaffAttendanceSummary(accounts, allStaffAtt, todayDateStr)
          : undefined;
      const todayStudentAttendance =
        role === 'official' ? getTodayStudentAttendanceList(memoryDb, todayDateStr) : undefined;

      return res.json({
        success: true,
        logs: filtered,
        allLogsCount: logs.length,
        totalAcknowledgedCount,
        ...(role === 'official' || role === 'employee'
          ? { marksVersion: computeMarksVersionStamp(memoryDb) }
          : {}),
        ...(role === 'official'
          ? {
              staffAccounts: accounts,
              staffAttendance: todayStaffAtt,
              staffSummary,
              todayStudentAttendance,
            }
          : {}),
        serverTime: Date.now(),
        serverInstanceId: SERVER_INSTANCE_ID,
        lastEvent: memoryDb?._lastSecurityEvent || null,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message });
    }
  });

  // GET persistent QR scanner audit events (all matched, ambiguous, and rejected scans)
  app.get('/api/security/scanner-audit', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }

      const allLogs: any[] = Array.isArray(memoryDb?.scannerAuditLogs)
        ? memoryDb.scannerAuditLogs
        : [];
      const outcome = String(req.query.outcome || 'all').trim();
      const source = String(req.query.source || 'all').trim();
      const q = String(req.query.q || '').trim().toLowerCase();
      const limit = Math.min(Math.max(Number(req.query.limit) || 250, 1), 500);

      const stats = {
        total: allLogs.length,
        matched: allLogs.filter((l) => l?.outcome === 'matched').length,
        ambiguous: allLogs.filter((l) => l?.outcome === 'ambiguous').length,
        rejected: allLogs.filter((l) => l?.outcome === 'rejected').length,
      };

      const filtered = allLogs.filter((entry) => {
        if (outcome !== 'all' && entry?.outcome !== outcome) return false;
        if (source !== 'all' && entry?.source !== source) return false;
        if (q) {
          const hay = [
            entry?.rawPayload,
            entry?.extractedToken,
            entry?.matchRuleOrReason,
            entry?.diagnosticNote,
            entry?.resolvedStudentNameBn,
            entry?.resolvedStudentId,
            entry?.resolvedPortalId,
            entry?.resolvedClassNameBn,
            ...(Array.isArray(entry?.ambiguousCandidates)
              ? entry.ambiguousCandidates.map((c: any) => `${c?.nameBn || ''} ${c?.portalId || ''}`)
              : []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      return res.json({
        success: true,
        logs: filtered.slice(0, limit),
        totalCount: allLogs.length,
        filteredCount: filtered.length,
        stats,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // POST a new QR scanner audit event (matched, ambiguous, or rejected)
  app.post('/api/security/scanner-audit', (req, res) => {
    try {
      const event = req.body?.event;
      if (!event || typeof event !== 'object' || !event.outcome || typeof event.rawPayload !== 'string') {
        return res.status(400).json({ success: false, message: 'Valid scanner audit event required' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }

      const savedEvent = {
        ...event,
        id:
          event.id ||
          `scanaudit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        timestamp: event.timestamp || new Date().toISOString(),
        serverTimestamp: Date.now(),
      };

      const existingLogs: any[] = Array.isArray(memoryDb?.scannerAuditLogs)
        ? memoryDb.scannerAuditLogs
        : [];
      const withoutDup = existingLogs.filter((l) => l?.id !== savedEvent.id);
      const updatedLogs = [savedEvent, ...withoutDup].slice(0, 500);

      const updatedDb = {
        ...(memoryDb || {}),
        scannerAuditLogs: updatedLogs,
        _lastUpdated: new Date().toISOString(),
      };

      saveDatabaseToFile(updatedDb);

      return res.json({
        success: true,
        event: savedEvent,
        totalCount: updatedLogs.length,
      });
    } catch (err: any) {
      console.error('[Server API] Scanner audit log error:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // DELETE all recorded QR scanner audit events
  app.delete('/api/security/scanner-audit', (_req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const updatedDb = {
        ...(memoryDb || {}),
        scannerAuditLogs: [],
        _lastUpdated: new Date().toISOString(),
      };
      saveDatabaseToFile(updatedDb);
      return res.json({ success: true, message: 'Scanner audit logs cleared' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Server error' });
    }
  });

  // Bengali TTS audio endpoint (MP3) for reliable mobile Chrome / iOS Safari HTML5 <audio> playback
  const ttsAudioCache = new Map<string, Buffer>();
  const splitBengaliTtsChunks = (input: string, maxLen = 155): string[] => {
    const cleaned = input.replace(/\s+/g, ' ').trim();
    if (!cleaned) return [];
    const sentences = cleaned
      .split(/(?<=[।?!.])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const result: string[] = [];
    for (const sentence of sentences) {
      if (sentence.length <= maxLen) {
        result.push(sentence);
        continue;
      }
      const words = sentence.split(/\s+/);
      let current = '';
      for (const word of words) {
        if ((current + ' ' + word).trim().length <= maxLen) {
          current = (current + ' ' + word).trim();
        } else {
          if (current) result.push(current);
          current = word.length > maxLen ? word.slice(0, maxLen) : word;
        }
      }
      if (current) result.push(current);
    }
    return result.length > 0 ? result : [cleaned.slice(0, maxLen)];
  };

  const inFlightTtsRequests = new Map<string, Promise<Buffer>>();

  app.get('/api/tts/bn', async (req, res) => {
    try {
      const rawText = typeof req.query.text === 'string' ? req.query.text : '';
      const cleaned = rawText.replace(/\s+/g, ' ').trim().slice(0, 1500);
      if (!cleaned) {
        return res.status(400).json({ success: false, message: 'text parameter required' });
      }

      const cached = ttsAudioCache.get(cleaned);
      if (cached && cached.length > 0) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Length', String(cached.length));
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(cached);
      }

      let synthesisPromise = inFlightTtsRequests.get(cleaned);
      if (!synthesisPromise) {
        synthesisPromise = (async (): Promise<Buffer> => {
          const chunks = splitBengaliTtsChunks(cleaned, 155);
          const fetchChunkWithRetry = async (chunk: string): Promise<Buffer> => {
            const urls = [
              `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=bn&q=${encodeURIComponent(chunk)}`,
              `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=bn&q=${encodeURIComponent(chunk)}`,
            ];
            let lastErr: any = null;
            for (const ttsUrl of urls) {
              for (let attempt = 0; attempt < 2; attempt++) {
                try {
                  const upstream = await fetch(ttsUrl, {
                    headers: {
                      'User-Agent':
                        'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
                    },
                  });
                  if (!upstream.ok) {
                    throw new Error(`TTS upstream HTTP ${upstream.status}`);
                  }
                  const arrBuf = await upstream.arrayBuffer();
                  const buf = Buffer.from(arrBuf);
                  if (buf.length > 0) return buf;
                  throw new Error('Empty upstream TTS chunk');
                } catch (err) {
                  lastErr = err;
                  if (attempt === 0) {
                    await new Promise((r) => setTimeout(r, 200));
                  }
                }
              }
            }
            throw lastErr || new Error('TTS chunk fetch failed');
          };

          const audioBuffers = await Promise.all(chunks.map((chunk) => fetchChunkWithRetry(chunk)));

          const stripLeadingId3v2 = (buf: Buffer): Buffer => {
            if (buf.length >= 10 && buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
              const tagSize =
                ((buf[6] & 0x7f) << 21) |
                ((buf[7] & 0x7f) << 14) |
                ((buf[8] & 0x7f) << 7) |
                (buf[9] & 0x7f);
              const totalHeader = 10 + tagSize;
              if (totalHeader < buf.length) {
                return buf.subarray(totalHeader);
              }
            }
            return buf;
          };

          const cleanedAudioBuffers = audioBuffers.map((buf, idx) =>
            idx === 0 ? buf : stripLeadingId3v2(buf)
          );
          const mergedAudio = Buffer.concat(cleanedAudioBuffers);
          if (mergedAudio.length === 0) {
            throw new Error('Empty TTS response');
          }

          if (ttsAudioCache.size >= 200) {
            const oldestKey = ttsAudioCache.keys().next().value;
            if (oldestKey) ttsAudioCache.delete(oldestKey);
          }
          ttsAudioCache.set(cleaned, mergedAudio);
          return mergedAudio;
        })();
        inFlightTtsRequests.set(cleaned, synthesisPromise);
        synthesisPromise.finally(() => {
          inFlightTtsRequests.delete(cleaned);
        });
      }

      const mergedAudio = await synthesisPromise;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(mergedAudio.length));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(mergedAudio);
    } catch (err: any) {
      console.warn('[TTS BN] Upstream fetch failed:', err?.message || err);
      return res.status(502).json({ success: false, message: 'TTS synthesis unavailable' });
    }
  });

  // GET list of available server backups
  app.get('/api/backups/list', (_req, res) => {
    try {
      if (!fs.existsSync(BACKUP_DIR)) {
        return res.json({ success: true, backups: [] });
      }
      const files = fs
        .readdirSync(BACKUP_DIR)
        .filter((f) => f.startsWith('school_db_') && f.endsWith('.json'))
        .sort()
        .reverse()
        .map((f) => {
          const stats = fs.statSync(path.join(BACKUP_DIR, f));
          return {
            filename: f,
            createdAt: stats.mtime.toISOString(),
            size: stats.size,
          };
        });
      return res.json({ success: true, backups: files });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message });
    }
  });

  // POST restore from a server backup
  app.post('/api/backups/restore', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accountsRestore = ensureStarterStaffAccounts(memoryDb);
      const devLockRestore = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsRestore);
      if (devLockRestore.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockRestore.message,
        });
      }
      const { filename } = req.body;
      if (!filename || typeof filename !== 'string') {
        return res.status(400).json({ success: false, message: 'Filename required' });
      }
      const safeFilename = path.basename(filename);
      const targetPath = path.join(BACKUP_DIR, safeFilename);
      if (!fs.existsSync(targetPath)) {
        return res.status(404).json({ success: false, message: 'Backup file not found' });
      }
      const raw = fs.readFileSync(targetPath, 'utf-8');
      const data = JSON.parse(raw);
      saveDatabaseToFile({
        ...data,
        signupInvites:
          Array.isArray(data.signupInvites) && data.signupInvites.length > 0
            ? data.signupInvites
            : Array.isArray(memoryDb?.signupInvites)
            ? memoryDb.signupInvites
            : [],
        devicePresence:
          Array.isArray(data.devicePresence) && data.devicePresence.length > 0
            ? data.devicePresence
            : Array.isArray(memoryDb?.devicePresence)
            ? memoryDb.devicePresence
            : [],
      });
      return res.json({
        success: true,
        message: 'সফলভাবে ব্যাকআপ থেকে ডেটা পুনরুদ্ধার করা হয়েছে',
        studentCount: data.students?.length ?? 0,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message });
    }
  });

  // =========================================================================
  // 3-PORTAL ROLE AUTHENTICATION, SIGN-UP & STAFF WORKSPACE ENDPOINTS
  // =========================================================================

  const normalizeDigitsServer = (val: any): string => {
    if (val === null || val === undefined) return '';
    const map: Record<string, string> = {
      '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
      '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
    };
    return String(val).replace(/[০-৯]/g, (d) => map[d] || d).trim();
  };

  const getStudentPortalIdServer = (student: any): string => {
    if (student?.portalUserId && String(student.portalUserId).trim()) {
      return String(student.portalUserId).trim().toUpperCase();
    }
    const classCodeMap: Record<string, string> = {
      class_play: 'PL',
      class_nursery: 'NU',
      class_kg: 'KG',
      class_1: 'C1',
      class_2: 'C2',
      class_3: 'C3',
      class_4: 'C4',
      class_5: 'C5',
      class_6: 'C6',
      class_7: 'C7',
      class_8: 'C8',
      class_9: 'C9',
      class_10: 'C10',
    };
    const cls = String(student?.classId || '');
    const clsCode = classCodeMap[cls] || cls.replace('class_', '').toUpperCase().slice(0, 3) || 'ST';
    const rollStr = String(student?.roll || 0).padStart(2, '0');
    return `DL-${clsCode}-${rollStr}`;
  };

  const ensureStarterStaffAccounts = (db: any): any[] => {
    const existing: any[] = Array.isArray(db?.staffAccounts) ? db.staffAccounts : [];
    return mergeCanonicalStaffRoster(existing);
  };

  const collapseSpacesServer = (val: string): string =>
    val.replace(/\s+/g, ' ').trim().toLowerCase();

  const stripNonAlnumUpperServer = (val: any): string =>
    normalizeDigitsServer(val).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

  const normalizeStudentCodeUnpaddedServer = (val: any): string => {
    const clean = stripNonAlnumUpperServer(val);
    return clean.replace(/^(DL[A-Z]+)0+(\d+)$/, '$1$2');
  };

  const findStaffMatchServer = (accounts: any[], roleFilter: 'official' | 'employee' | 'any', normId: string) => {
    const collapsedId = collapseSpacesServer(normId);
    const compactId = stripNonAlnumUpperServer(normId);
    const cleanDigits = normId.replace(/\D/g, '');
    const scoped = roleFilter === 'any' ? accounts : accounts.filter((a: any) => a && a.role === roleFilter);

    const direct = scoped.find((acc: any) => {
      const codeMatch = String(acc.staffCode || '').toLowerCase() === collapsedId;
      const compactCodeMatch =
        compactId.length >= 4 && stripNonAlnumUpperServer(acc.staffCode) === compactId;
      const indexMatch =
        Boolean(acc.indexNo) &&
        (String(acc.indexNo).trim().toLowerCase() === collapsedId ||
          (compactId.length >= 2 && stripNonAlnumUpperServer(acc.indexNo) === compactId));
      const emailMatch = acc.email && String(acc.email).trim().toLowerCase() === collapsedId;
      const nameMatch = acc.nameBn && collapseSpacesServer(String(acc.nameBn)) === collapsedId;
      const cleanAccDigits = normalizeDigitsServer(acc.phone || '').replace(/\D/g, '');
      const phoneMatch =
        cleanDigits.length >= 6 &&
        cleanAccDigits.length >= 6 &&
        cleanAccDigits.endsWith(cleanDigits.slice(-8));
      const adminAlias =
        acc.role === 'official' &&
        (collapsedId === 'admin' || collapsedId === 'dl-admin' || compactId === 'DLADMIN') &&
        (String(acc.staffCode).toLowerCase() === 'dl-prn-01' || String(acc.staffCode).toLowerCase() === 'dl-admin');
      const legacyEmpAlias =
        acc.role === 'employee' &&
        (collapsedId === 'dl-emp-01' || compactId === 'DLEMP01') &&
        String(acc.staffCode).toLowerCase() === 'dl-tch-01';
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

    if (collapsedId.length >= 2 && cleanDigits.length < 6) {
      const partialNameMatches = scoped.filter(
        (acc: any) => acc.nameBn && collapseSpacesServer(String(acc.nameBn)).includes(collapsedId)
      );
      if (partialNameMatches.length === 1) return partialNameMatches[0];

      const designationMatches = scoped.filter((acc: any) => {
        const des = collapseSpacesServer(normalizeStaffDesignation(acc.designationBn));
        return des === collapsedId || (collapsedId.length >= 3 && des.includes(collapsedId));
      });
      if (designationMatches.length === 1) return designationMatches[0];
    }

    return undefined;
  };

  // POST login for Official / Employee / Student
  app.post('/api/auth/login', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { role, identifier, password, classId } = req.body || {};
      const cleanInvisible = (s: string) => s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, '');
      const rawId = cleanInvisible(String(identifier || '')).trim();
      const normId = collapseSpacesServer(normalizeDigitsServer(rawId));
      const normPass = cleanInvisible(normalizeDigitsServer(String(password || ''))).trim();

      if (!rawId || !normPass) {
        return res.status(400).json({ success: false, message: 'ইউজার আইডি/মোবাইল এবং পাসওয়ার্ড দিন।' });
      }

      const existingRawStaff: any[] = Array.isArray(memoryDb?.staffAccounts) ? memoryDb.staffAccounts : [];
      const accounts = ensureStarterStaffAccounts(memoryDb);
      if (existingRawStaff.length !== accounts.length || existingRawStaff.some((e: any, i: number) => e?.id !== accounts[i]?.id)) {
        saveDatabaseToFile({ ...(memoryDb || {}), staffAccounts: accounts }, { skipBackup: true });
      }

      if (role === 'official' || role === 'employee') {
        const matched = findStaffMatchServer(accounts, role, normId);

        if (!matched) {
          const otherRole = role === 'official' ? 'employee' : 'official';
          const matchedOtherRole = findStaffMatchServer(accounts, otherRole, normId);
          if (matchedOtherRole) {
            const portalTitle = otherRole === 'official' ? 'অফিসিয়াল' : 'এমপ্লয়ী ও শিক্ষক';
            return res.status(401).json({
              success: false,
              suggestedRole: otherRole,
              message: `${matchedOtherRole.nameBn} (${matchedOtherRole.staffCode}) অ্যাকাউন্টটি '${portalTitle}' পোর্টালের অধীনে রয়েছে। উপরের '${portalTitle}' ট্যাবে ক্লিক করে সাইন ইন করুন।`,
            });
          }
          return res.status(401).json({
            success: false,
            message: role === 'official'
              ? 'সঠিক অফিসিয়াল আইডি (যেমন: DL-PRN-01, DL-DIR-01, DL-VP-01), নাম বা মোবাইল পাওয়া যায়নি।'
              : 'সঠিক এমপ্লয়ী আইডি (যেমন: DL-TCH-01, DL-ACC-01, DL-DPT-01, DL-AYA-01, DL-NG-01), নাম বা মোবাইল পাওয়া যায়নি। নতুন হলে সাইন আপ করুন।',
          });
        }
        if (matched.status === 'pending') {
          return res.status(403).json({
            success: false,
            message: 'আপনার অ্যাকাউন্টটি অফিসিয়াল অনুমোদনের অপেক্ষায় রয়েছে।',
          });
        }
        const expected = normalizeDigitsServer(matched.password || '').trim();
        if (normPass !== expected && normPass.toLowerCase() !== expected.toLowerCase()) {
          return res.status(401).json({
            success: false,
            message: `পাসওয়ার্ড সঠিক নয়! (${matched.staffCode} অ্যাকাউন্টের জন্য অফিস প্রদত্ত সঠিক পাসওয়ার্ড দিন)`,
          });
        }

        const safeStaff = { ...matched };
        delete safeStaff.password;
        const normalizedDes = normalizeStaffDesignation(matched.designationBn);
        const categoryKey = resolveStaffCategoryKey(matched, normalizedDes);
        const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;
        const officialToken =
          matched.role === 'official'
            ? issueOfficialSessionToken(matched.id)
            : issueStaffSessionToken(matched.id, 'employee');
        const linkedChildren = resolveLinkedChildrenForAccount({
          students: Array.isArray(memoryDb?.students) ? memoryDb.students : [],
          classes: Array.isArray(memoryDb?.classes) ? memoryDb.classes : [],
          staffAccount: matched,
        });
        return res.json({
          success: true,
          alwaysLockDevices,
          session: {
            role: matched.role,
            accountId: matched.id,
            displayName: matched.nameBn,
            subLabel: normalizedDes,
            staffCode: matched.staffCode,
            indexNo: matched.indexNo,
            designationBn: normalizedDes,
            categoryKey,
            lockVersion: Number.isFinite(Number(matched.unlockEpoch)) ? Number(matched.unlockEpoch) : 0,
            ...(officialToken ? { sessionToken: officialToken } : {}),
            ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
            ...(matched.isAlsoTeacher ? { isAlsoTeacher: true } : {}),
            ...(matched.isExpatInvestor ? { isExpatInvestor: true } : {}),
            ...(typeof matched.profitSharePct === 'number' ? { profitSharePct: matched.profitSharePct } : {}),
          },
          staff: safeStaff,
        });
      }

      if (role === 'student') {
        const rawStudentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
        const studentsList = ensureUniqueStudentCredentials(rawStudentsList);
        if (
          rawStudentsList.length === studentsList.length &&
          studentsList.some((s, i) => s?.guardianPin !== rawStudentsList[i]?.guardianPin || s?.portalUserId !== rawStudentsList[i]?.portalUserId)
        ) {
          saveDatabaseToFile({ ...(memoryDb || {}), students: studentsList }, { skipBackup: true });
        }
        const pool = classId && classId !== 'all'
          ? studentsList.filter((s) => s.classId === classId)
          : studentsList;

        const cleanDigits = normId.replace(/\D/g, '');
        const compactQuery = stripNonAlnumUpperServer(normId);
        const unpaddedQuery = normalizeStudentCodeUnpaddedServer(normId);

        let matchedStudent = studentsList.find((s) => {
          const pCode = getStudentPortalIdServer(s);
          const idxMatch =
            Boolean(s.indexNo) &&
            (String(s.indexNo).trim().toLowerCase() === normId ||
              (compactQuery.length >= 2 && stripNonAlnumUpperServer(s.indexNo) === compactQuery));
          return (
            stripNonAlnumUpperServer(pCode) === compactQuery ||
            normalizeStudentCodeUnpaddedServer(pCode) === unpaddedQuery ||
            idxMatch ||
            String(s.id).toLowerCase() === normId ||
            (s.securityQrCode && String(s.securityQrCode).toLowerCase() === normId)
          );
        });

        if (!matchedStudent && cleanDigits.length >= 6) {
          matchedStudent = pool.find((s) =>
            [s.guardianPhone, s.fatherPhone, s.motherPhone, s.emergencyPhone].some(
              (ph) => ph && normalizeDigitsServer(ph).replace(/\D/g, '').endsWith(cleanDigits.slice(-8))
            )
          );
        }

        if (!matchedStudent && cleanDigits.length > 0 && cleanDigits.length <= 3 && !normId.includes('-')) {
          const rollMatches = pool.filter((s) => String(s.roll) === String(Number(cleanDigits)));
          if (rollMatches.length > 1 && (!classId || classId === 'all')) {
            return res.status(400).json({
              success: false,
              message: `রোল ${cleanDigits} একাধিক শ্রেণিতে রয়েছে! অনুগ্রহ করে আপনার সন্তানের নির্দিষ্ট শ্রেণি সিলেক্ট করুন অথবা ইউনিক আইডি (যেমন: DL-C4-01) দিন।`,
            });
          }
          matchedStudent = rollMatches[0];
        }

        if (!matchedStudent && normId.length >= 2 && cleanDigits.length === 0) {
          const exactNameMatches = pool.filter((s) => s.nameBn && collapseSpacesServer(String(s.nameBn)) === normId);
          if (exactNameMatches.length === 1) {
            matchedStudent = exactNameMatches[0];
          } else if (exactNameMatches.length > 1) {
            return res.status(400).json({
              success: false,
              message: `"${rawId}" নামে একাধিক শ্রেণিতে শিক্ষার্থী রয়েছে! অনুগ্রহ করে উপর থেকে শ্রেণি নির্বাচন করুন অথবা ইউনিক আইডি দিন।`,
            });
          } else {
            const partialMatches = pool.filter((s) => s.nameBn && collapseSpacesServer(String(s.nameBn)).includes(normId));
            if (partialMatches.length === 1) {
              matchedStudent = partialMatches[0];
            } else if (partialMatches.length > 1) {
              return res.status(400).json({
                success: false,
                message: `"${rawId}" নামে ${partialMatches.length} জন শিক্ষার্থী রয়েছে! অনুগ্রহ করে নির্দিষ্ট শ্রেণি সিলেক্ট করুন অথবা ইউনিক আইডি (যেমন: DL-C4-01) দিন।`,
              });
            }
          }
        }

        if (!matchedStudent) {
          const matchedStaff = findStaffMatchServer(accounts, 'any', normId);
          if (matchedStaff) {
            const portalTitle = matchedStaff.role === 'official' ? 'অফিসিয়াল' : 'এমপ্লয়ী ও শিক্ষক';
            return res.status(404).json({
              success: false,
              suggestedRole: matchedStaff.role,
              message: `এই আইডি/নাম (${matchedStaff.staffCode}) '${portalTitle}' পোর্টালের অধীনে রয়েছে। অনুগ্রহ করে উপরের '${portalTitle}' ট্যাবে ক্লিক করে সাইন ইন করুন।`,
            });
          }
          return res.status(404).json({
            success: false,
            message: 'প্রদত্ত ইউনিক আইডি, শ্রেণি, রোল বা মোবাইল নম্বরের কোনো শিক্ষার্থী পাওয়া যায়নি।',
          });
        }

        const expectedPin = normalizeDigitsServer(matchedStudent.guardianPin || '').toLowerCase();
        if (!expectedPin || normPass.toLowerCase() !== expectedPin) {
          const portalCode = getStudentPortalIdServer(matchedStudent);
          if (normPass === '1234' || normPass === '123456') {
            return res.status(401).json({
              success: false,
              message: `নিরাপত্তা নীতির কারণে পুরোনো ডিফল্ট পিন '${normPass}' বন্ধ করা হয়েছে। ${portalCode}-এর অফিস প্রদত্ত ৬-ডিজিট ইউনিক পিন দিন অথবা 'সাইন আপ -> পাসওয়ার্ড সেট' ট্যাব থেকে শ্রেণি, রোল ও মোবাইল দিয়ে নতুন পিন সেট করুন।`,
            });
          }
          return res.status(401).json({
            success: false,
            message: `ভুল পাসওয়ার্ড/পিন কোড! (${portalCode}) স্কুল অফিস থেকে প্রদত্ত আপনার ৬-ডিজিট ইউনিক পাসওয়ার্ড দিন অথবা 'সাইন আপ -> পাসওয়ার্ড সেট' ব্যবহার করুন।`,
          });
        }

        const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
        const clsObj = classesList.find((c) => c.id === matchedStudent.classId);
        const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;
        const linkedChildren = resolveLinkedChildrenForAccount({
          students: studentsList,
          classes: classesList,
          primaryStudent: matchedStudent,
        });

        return res.json({
          success: true,
          alwaysLockDevices,
          session: {
            role: 'student',
            accountId: matchedStudent.id,
            displayName: matchedStudent.nameBn,
            subLabel: `${clsObj?.nameBn || matchedStudent.classId} • রোল ${matchedStudent.roll}`,
            staffCode: getStudentPortalIdServer(matchedStudent),
            lockVersion: Number.isFinite(Number(matchedStudent.unlockEpoch)) ? Number(matchedStudent.unlockEpoch) : 0,
            ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
          },
          student: matchedStudent,
        });
      }

      return res.status(400).json({ success: false, message: 'অবৈধ পোর্টাল ভূমিকা।' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Login error' });
    }
  });

  // POST Sign Up / Create Official or Employee account (Official Admin Only — prevents open unauthorized registration)
  app.post('/api/auth/register-staff', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(403).json({
          success: false,
          code: 'INVITE_REQUIRED',
          message:
            'নিরাপত্তার স্বার্থে উন্মুক্ত স্টাফ সাইন আপ বন্ধ রাখা হয়েছে। অনুগ্রহ করে স্কুল অফিস থেকে আপনার নাম ও ইনডেক্স নম্বর অনুযায়ী প্রেরিত ব্যক্তিগত ইনভাইট লিংক ব্যবহার করুন।',
        });
      }

      const {
        role,
        nameBn,
        designationBn,
        phone,
        email,
        password,
        department,
        assignedClassIds,
        indexNo,
        isAlsoTeacher,
        isExpatInvestor,
        profitSharePct,
        linkedStudentIds,
      } = req.body || {};

      if (!nameBn || !phone || !password) {
        return res.status(400).json({ success: false, message: 'নাম, মোবাইল নম্বর ও পাসওয়ার্ড আবশ্যক।' });
      }
      if (String(password).trim().length < 4) {
        return res.status(400).json({ success: false, message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      }

      const normDesCheck = normalizeStaffDesignation(designationBn || '');
      const desMetaCheck = getDesignationMeta(normDesCheck);
      if (
        desMetaCheck.key === 'principal' &&
        isCanonicalPrincipalDuplicate({
          id: 'new_candidate',
          staffCode: 'DL-PRN-02',
          nameBn: String(nameBn || '').trim(),
          designationBn: desMetaCheck.labelBn,
          categoryKey: desMetaCheck.key,
          role: role === 'official' ? 'official' : 'employee',
        })
      ) {
        return res.status(409).json({
          success: false,
          message: 'প্রিন্সিপাল মিতু আক্তার (DL-PRN-01)-এর আইডি ইতিমধ্যেই বিদ্যমান রয়েছে। দ্বিতীয় আইডি তৈরি করা যাবে না।',
        });
      }
      if (
        desMetaCheck.key === 'education_entrepreneur' &&
        isCanonicalMokhlesEntrepreneurDuplicate({
          id: 'new_candidate',
          staffCode: 'DL-DIR-06',
          nameBn: String(nameBn || '').trim(),
          designationBn: desMetaCheck.labelBn,
          categoryKey: desMetaCheck.key,
          role: role === 'official' ? 'official' : 'employee',
        })
      ) {
        return res.status(409).json({
          success: false,
          message: 'শিক্ষা উদ্যোক্তা মোখলেসুর রহমান (DL-DIR-03)-এর আইডি ইতিমধ্যেই বিদ্যমান রয়েছে। দ্বিতীয় আইডি তৈরি করা যাবে না।',
        });
      }

      const cleanPhone = normalizeDigitsServer(phone).replace(/\D/g, '');
      const duplicate = accounts.find(
        (a: any) =>
          a.role === role &&
          ((cleanPhone.length >= 6 && normalizeDigitsServer(a.phone || '').replace(/\D/g, '').endsWith(cleanPhone.slice(-8))) ||
            (email && a.email && String(a.email).toLowerCase() === String(email).trim().toLowerCase()))
      );
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: `এই মোবাইল বা ই-মেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট (${duplicate.staffCode}) রয়েছে! সাইন ইন করুন।`,
        });
      }

      const countForRole = accounts.filter((a: any) => a.role === role).length + 1;
      const prefix = role === 'official' ? 'DL-OFF' : 'DL-EMP';
      const staffCode = `${prefix}-${String(countForRole).padStart(2, '0')}`;

      const normalizedDesignation = normalizeStaffDesignation(
        designationBn || (role === 'official' ? 'সহ অধ্যক্ষ' : 'শিক্ষক')
      );
      const desMeta = getDesignationMeta(normalizedDesignation);
      const newStaff = {
        id: `staff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        staffCode,
        ...(indexNo ? { indexNo: String(indexNo).trim() } : {}),
        role: (role === 'official' ? 'official' : 'employee') as 'official' | 'employee',
        categoryKey: desMeta.key,
        nameBn: String(nameBn).trim(),
        designationBn: desMeta.labelBn,
        phone: String(phone).trim(),
        email: email ? String(email).trim() : '',
        password: String(password).trim(),
        department: department || desMeta.defaultDepartment,
        assignedClassIds: Array.isArray(assignedClassIds) && assignedClassIds.length > 0
          ? assignedClassIds
          : ['class_play', 'class_nursery', 'class_1', 'class_2', 'class_3', 'class_4', 'class_5'],
        baseMonthlySalary: desMeta.defaultBaseSalary,
        dailyShiftHours: desMeta.defaultShiftHours,
        overtimeHourlyRate: desMeta.defaultOvertimeRatePerHour,
        ...(typeof isAlsoTeacher === 'boolean' ? { isAlsoTeacher } : {}),
        ...(typeof isExpatInvestor === 'boolean' ? { isExpatInvestor } : {}),
        ...(Number.isFinite(Number(profitSharePct)) ? { profitSharePct: Math.max(0, Math.min(100, Number(profitSharePct))) } : {}),
        ...(Array.isArray(linkedStudentIds) ? { linkedStudentIds: linkedStudentIds.filter(Boolean) } : {}),
        status: 'active' as const,
        createdAt: new Date().toISOString(),
      };

      const nextAccounts = [...accounts, newStaff];
      saveDatabaseToFile({
        ...(memoryDb || {}),
        staffAccounts: nextAccounts,
        _lastUpdated: new Date().toISOString(),
      });

      const safeStaff = { ...newStaff };
      delete (safeStaff as any).password;
      const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;
      const officialToken =
        newStaff.role === 'official'
          ? issueOfficialSessionToken(newStaff.id)
          : issueStaffSessionToken(newStaff.id, 'employee');
      const linkedChildren = resolveLinkedChildrenForAccount({
        students: Array.isArray(memoryDb?.students) ? memoryDb.students : [],
        classes: Array.isArray(memoryDb?.classes) ? memoryDb.classes : [],
        staffAccount: newStaff,
      });

      return res.json({
        success: true,
        alwaysLockDevices,
        message: 'নিবন্ধন সফলভাবে সম্পন্ন হয়েছে!',
        session: {
          role: newStaff.role,
          accountId: newStaff.id,
          displayName: newStaff.nameBn,
          subLabel: newStaff.designationBn,
          staffCode: newStaff.staffCode,
          designationBn: newStaff.designationBn,
          categoryKey: newStaff.categoryKey,
          ...(officialToken ? { sessionToken: officialToken } : {}),
          ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
          ...(newStaff.isAlsoTeacher ? { isAlsoTeacher: true } : {}),
          ...(newStaff.isExpatInvestor ? { isExpatInvestor: true } : {}),
          ...(typeof newStaff.profitSharePct === 'number' ? { profitSharePct: newStaff.profitSharePct } : {}),
        },
        staff: safeStaff,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Registration error' });
    }
  });

  // POST Activate Student Account / Set Personal Password
  app.post('/api/auth/activate-student', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { classId, roll, guardianPhone, newPassword } = req.body || {};
      if (!classId || !roll || !newPassword || String(newPassword).trim().length < 4) {
        return res.status(400).json({
          success: false,
          message: 'শ্রেণি, রোল নম্বর এবং কমপক্ষে ৪ অক্ষরের নতুন পাসওয়ার্ড দিন।',
        });
      }
      if (isWeakOrDefaultPin(String(newPassword).trim())) {
        return res.status(400).json({
          success: false,
          message: 'অতিরিক্ত সহজ বা ডিফল্ট পিন (যেমন 1234) ব্যবহার করা যাবে না — অন্য নিরাপদ পিন দিন।',
        });
      }

      const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const rollNum = Number(normalizeDigitsServer(roll));
      const idx = studentsList.findIndex(
        (s) => s.classId === classId && Number(s.roll) === rollNum
      );

      if (idx === -1) {
        return res.status(404).json({
          success: false,
          message: 'উক্ত শ্রেণি ও রোলের কোনো নিবন্ধিত শিক্ষার্থী পাওয়া যায়নি। নতুন শিক্ষার্থী হলে নিচের ভর্তি আবেদন ফর্ম পূরণ করুন।',
        });
      }

      const student = studentsList[idx];
      const cleanInputPhone = normalizeDigitsServer(guardianPhone || '').replace(/\D/g, '');
      const knownPhones = [student.guardianPhone, student.fatherPhone, student.motherPhone, student.emergencyPhone]
        .filter(Boolean)
        .map((p: string) => normalizeDigitsServer(p).replace(/\D/g, ''))
        .filter((digits: string) => digits.length >= 6);

      if (knownPhones.length === 0) {
        return res.status(403).json({
          success: false,
          message:
            'নিরাপত্তার স্বার্থে নিবন্ধিত মোবাইল নম্বর না থাকলে সরাসরি পাসওয়ার্ড সেট করা যাবে না। অনুগ্রহ করে স্কুল অফিস থেকে আপনার ব্যক্তিগত ইনভাইট লিংক নিন।',
        });
      }

      if (cleanInputPhone.length < 8) {
        return res.status(400).json({
          success: false,
          message: 'অভিভাবকের সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।',
        });
      }

      const phoneMatched = knownPhones.some((kp: string) => kp.endsWith(cleanInputPhone.slice(-8)));
      if (!phoneMatched) {
        return res.status(403).json({
          success: false,
          message: 'অভিভাবকের মোবাইল নম্বর শিক্ষার্থীর রেকর্ডের সাথে মেলেনি! সঠিক নম্বর দিন অথবা অফিস থেকে ব্যক্তিগত ইনভাইট লিংক নিন।',
        });
      }

      const portalCode = getStudentPortalIdServer(student);
      const currentUnlockEpoch = Number.isFinite(Number(student.unlockEpoch)) ? Number(student.unlockEpoch) : 0;
      const updatedStudent = {
        ...student,
        portalUserId: portalCode,
        guardianPin: String(newPassword).trim(),
        guardianPhone: student.guardianPhone || (guardianPhone ? String(guardianPhone).trim() : ''),
        unlockEpoch: currentUnlockEpoch,
      };

      const nextStudents = [...studentsList];
      nextStudents[idx] = updatedStudent;

      saveDatabaseToFile({
        ...(memoryDb || {}),
        students: nextStudents,
        _lastUpdated: new Date().toISOString(),
      });

      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const clsObj = classesList.find((c) => c.id === updatedStudent.classId);
      const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;
      const linkedChildren = resolveLinkedChildrenForAccount({
        students: nextStudents,
        classes: classesList,
        primaryStudent: updatedStudent,
      });

      return res.json({
        success: true,
        alwaysLockDevices,
        message: 'শিক্ষার্থীর পোর্টাল অ্যাকাউন্ট সক্রিয় ও পাসওয়ার্ড সেট হয়েছে!',
        session: {
          role: 'student',
          accountId: updatedStudent.id,
          displayName: updatedStudent.nameBn,
          subLabel: `${clsObj?.nameBn || updatedStudent.classId} • রোল ${updatedStudent.roll}`,
          staffCode: portalCode,
          lockVersion: currentUnlockEpoch,
          ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
        },
        student: updatedStudent,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Activation error' });
    }
  });

  // POST New Student Admission Signup Request (for unregistered students)
  app.post('/api/auth/request-student-signup', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { studentNameBn, classId, desiredRoll, guardianNameBn, guardianPhone, password } = req.body || {};
      if (!studentNameBn || !classId || !guardianNameBn || !guardianPhone || !password) {
        return res.status(400).json({ success: false, message: 'শিক্ষার্থীর নাম, শ্রেণি, অভিভাবকের নাম, মোবাইল ও পাসওয়ার্ড দিন।' });
      }

      const existingReqs: any[] = Array.isArray(memoryDb?.admissionRequests) ? memoryDb.admissionRequests : [];
      const newReq = {
        id: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        studentNameBn: String(studentNameBn).trim(),
        classId: String(classId),
        desiredRoll: desiredRoll ? Number(normalizeDigitsServer(desiredRoll)) : undefined,
        guardianNameBn: String(guardianNameBn).trim(),
        guardianPhone: String(guardianPhone).trim(),
        password: String(password).trim(),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      saveDatabaseToFile({
        ...(memoryDb || {}),
        admissionRequests: [newReq, ...existingReqs],
        _lastUpdated: new Date().toISOString(),
      });

      return res.json({
        success: true,
        message: 'ভর্তি ও অ্যাকাউন্ট আবেদন জমা হয়েছে! অফিসিয়াল অ্যাডমিন অনুমোদন করলে লগইন করতে পারবেন।',
        request: newReq,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Signup request error' });
    }
  });

  // 0) Verify Official Session Token validity
  app.get('/api/auth/verify-official-session', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      return res.json({ success: true, accountId: authCheck.accountId });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Session check error' });
    }
  });

  // 0b) Verify Staff or Official Session Token validity (used by teachers & staff before syncing marks)
  app.get('/api/auth/verify-staff-session', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'STAFF_AUTH_REQUIRED', message: authCheck.message });
      }
      return res.json({ success: true, accountId: authCheck.accountId, role: authCheck.role });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Staff session check error' });
    }
  });

  // ==================== INVITE-ONLY ISOLATED SIGNUP SYSTEM ====================
  // 1) Admin List Invites
  app.get('/api/auth/invites', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const isOfficial = authCheck.role === 'official';
      const allInvites: any[] = (Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : []).map(
        (inv: any) => normalizeInviteRecordNameServer(inv, staffPool)
      );
      const invites = isOfficial ? allInvites : allInvites.filter((inv: any) => inv?.role === 'student');
      const allPresence: any[] = (
        Array.isArray(memoryDb?.devicePresence) ? memoryDb.devicePresence : []
      ).map((p: any) => normalizePresenceRecordNameServer(p, staffPool));
      const devicePresence = isOfficial
        ? allPresence
        : allPresence.filter((p: any) => p?.role === 'student');
      return res.json({ success: true, invites, devicePresence });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error loading invites' });
    }
  });

  // 2) Admin Create Personal Invite Link (Role + Registered Name + Index Number)
  app.post('/api/auth/invites/create', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }

      const {
        role: rawRole,
        targetAccountId,
        registeredNameBn,
        indexNo: rawIndexNo,
        classId,
        roll,
        recipientPhone,
        recipientEmail,
        expiresInDays,
      } = req.body || {};

      const role = rawRole === 'official' || rawRole === 'student' ? rawRole : 'employee';
      if (authCheck.role !== 'official' && role !== 'student') {
        return res.status(403).json({
          success: false,
          message: 'শিক্ষক ড্যাশবোর্ড থেকে শুধুমাত্র শিক্ষার্থী ও অভিভাবকের অ্যাপ লিংক তৈরি করা যাবে।',
        });
      }
      const cleanName = String(registeredNameBn || '').trim();
      const cleanIndex = String(rawIndexNo || '').trim();
      const nowIso = new Date().toISOString();

      let matchedId = '';
      let finalName = cleanName;
      let finalDesignation = '';
      let finalAccountCode = '';
      let finalIndexNo = cleanIndex;
      let finalClassId: string | undefined = undefined;
      let finalClassNameBn: string | undefined = undefined;
      let finalRoll: number | undefined = undefined;
      let finalPhone = String(recipientPhone || '').trim();
      let finalEmail = String(recipientEmail || '').trim();

      if (role === 'official' || role === 'employee') {
        const matchedStaff =
          (targetAccountId
            ? staffPool.find((a: any) => a && a.id === String(targetAccountId).trim() && a.role === role)
            : undefined) ||
          staffPool.find((a: any) => {
            if (!a || a.role !== role) return false;
            const byIndex =
              cleanIndex &&
              (String(a.indexNo || '').trim().toLowerCase() === cleanIndex.toLowerCase() ||
                String(a.staffCode || '').trim().toLowerCase() === cleanIndex.toLowerCase());
            const byName =
              cleanName && collapseSpacesServer(String(a.nameBn || '')) === collapseSpacesServer(cleanName);
            return Boolean((byIndex && (!cleanName || byName)) || (!cleanIndex && byName));
          });

        if (!matchedStaff) {
          return res.status(404).json({
            success: false,
            message:
              'বিদ্যালয়ে রেজিস্টর্ডকৃত এই ভূমিকা, নাম ও ইনডেক্স নম্বরের কোনো কর্মকর্তা বা শিক্ষক পাওয়া যায়নি। প্রথমে তালিকা থেকে সঠিক ব্যক্তি নির্বাচন করুন বা স্টাফ তালিকায় নিবন্ধন করুন।',
          });
        }

        matchedId = matchedStaff.id;
        finalName = matchedStaff.nameBn || cleanName;
        finalDesignation = normalizeStaffDesignation(matchedStaff.designationBn);
        finalAccountCode = matchedStaff.staffCode;
        finalIndexNo = cleanIndex || String(matchedStaff.indexNo || '').trim() || matchedStaff.staffCode;
        finalPhone = finalPhone || matchedStaff.phone || '';
        finalEmail = finalEmail || matchedStaff.email || '';

        // Persist updated indexNo on staff record if newly provided
        if (cleanIndex && cleanIndex !== matchedStaff.indexNo) {
          const nextAccounts = staffPool.map((a: any) =>
            a && a.id === matchedStaff.id ? { ...a, indexNo: cleanIndex } : a
          );
          memoryDb = { ...(memoryDb || {}), staffAccounts: nextAccounts };
        }
      } else {
        const studentsList: any[] = ensureUniqueStudentCredentials(
          Array.isArray(memoryDb?.students) ? memoryDb.students : []
        );
        const rollNum = roll !== undefined && roll !== '' ? Number(normalizeDigitsServer(roll)) : NaN;
        const matchedStudent =
          (targetAccountId
            ? studentsList.find((s: any) => s && s.id === String(targetAccountId).trim())
            : undefined) ||
          studentsList.find((s: any) => {
            if (!s) return false;
            const pCode = getStudentPortalIdServer(s);
            const byIndex =
              cleanIndex &&
              (String(s.indexNo || '').trim().toLowerCase() === cleanIndex.toLowerCase() ||
                pCode.toLowerCase() === cleanIndex.toLowerCase());
            const byClassRoll =
              classId && Number.isFinite(rollNum) && s.classId === classId && Number(s.roll) === rollNum;
            const byName =
              cleanName && collapseSpacesServer(String(s.nameBn || '')) === collapseSpacesServer(cleanName);
            return Boolean(byIndex || byClassRoll || (byName && (!classId || s.classId === classId)));
          });

        if (!matchedStudent) {
          return res.status(404).json({
            success: false,
            message:
              'বিদ্যালয়ে রেজিস্টর্ডকৃত এই নাম, শ্রেণি বা ইনডেক্স নম্বরের কোনো শিক্ষার্থী পাওয়া যায়নি।',
          });
        }

        const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
        const clsObj = classesList.find((c: any) => c.id === matchedStudent.classId);
        const portalCode = getStudentPortalIdServer(matchedStudent);

        matchedId = matchedStudent.id;
        finalName = matchedStudent.nameBn || cleanName;
        finalClassId = matchedStudent.classId;
        finalClassNameBn = clsObj?.nameBn || matchedStudent.classId;
        finalRoll = Number(matchedStudent.roll);
        finalDesignation = `${finalClassNameBn} · রোল ${finalRoll}`;
        finalAccountCode = portalCode;
        finalIndexNo = cleanIndex || String(matchedStudent.indexNo || '').trim() || portalCode;
        finalPhone =
          finalPhone || matchedStudent.guardianPhone || matchedStudent.fatherPhone || matchedStudent.motherPhone || '';

        if (cleanIndex && cleanIndex !== matchedStudent.indexNo) {
          const nextStudents = studentsList.map((s: any) =>
            s && s.id === matchedStudent.id ? { ...s, indexNo: cleanIndex } : s
          );
          memoryDb = { ...(memoryDb || {}), students: nextStudents };
        }
      }

      const days = Math.min(90, Math.max(1, Number(expiresInDays) || 14));
      const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      const creatorStaff = staffPool.find((a: any) => a.id === authCheck.accountId);
      const inviteId = `inv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const token = encodePortableInviteToken({
        id: inviteId,
        role,
        targetAccountId: matchedId,
        registeredNameBn: finalName,
        designationBn: finalDesignation,
        indexNo: finalIndexNo,
        accountCode: finalAccountCode,
        classId: finalClassId,
        classNameBn: finalClassNameBn,
        roll: finalRoll,
        schoolName: memoryDb?.schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
        expiresInDays: days,
      });

      const newInvite = {
        id: inviteId,
        token,
        role,
        targetAccountId: matchedId,
        registeredNameBn: finalName,
        designationBn: finalDesignation,
        indexNo: finalIndexNo,
        accountCode: finalAccountCode,
        ...(finalClassId ? { classId: finalClassId } : {}),
        ...(finalClassNameBn ? { classNameBn: finalClassNameBn } : {}),
        ...(typeof finalRoll === 'number' ? { roll: finalRoll } : {}),
        ...(finalPhone ? { recipientPhone: finalPhone } : {}),
        ...(finalEmail ? { recipientEmail: finalEmail } : {}),
        status: 'pending',
        createdAt: nowIso,
        expiresAt,
        createdByName: creatorStaff?.nameBn || 'অফিস অ্যাডমিন',
      };

      const existingInvites: any[] = Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [];
      const nextInvites = [newInvite, ...existingInvites].slice(0, 500);

      saveDatabaseToFile({
        ...(memoryDb || {}),
        signupInvites: nextInvites,
        _lastUpdated: nowIso,
      });

      return res.json({
        success: true,
        invite: newInvite,
        invites:
          authCheck.role === 'official'
            ? nextInvites
            : nextInvites.filter((inv: any) => inv?.role === 'student'),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error creating invite link' });
    }
  });

  // 3) Admin Revoke Pending Invite Link
  app.post('/api/auth/invites/revoke', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const inviteId = String(req.body?.inviteId || '').trim();
      if (!inviteId) {
        return res.status(400).json({ success: false, message: 'inviteId required' });
      }
      const existingInvites: any[] = Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [];
      const targetInvite = existingInvites.find((inv: any) => inv && inv.id === inviteId);
      if (authCheck.role !== 'official' && (!targetInvite || targetInvite.role !== 'student')) {
        return res.status(403).json({
          success: false,
          message: 'শিক্ষকরা শুধুমাত্র শিক্ষার্থী ও অভিভাবকের লিংক বাতিল করতে পারবেন।',
        });
      }
      const nextInvites = existingInvites.map((inv: any) =>
        inv && inv.id === inviteId ? { ...inv, status: 'revoked' } : inv
      );
      saveDatabaseToFile({
        ...(memoryDb || {}),
        signupInvites: nextInvites,
        _lastUpdated: new Date().toISOString(),
      });
      return res.json({
        success: true,
        invites:
          authCheck.role === 'official'
            ? nextInvites
            : nextInvites.filter((inv: any) => inv?.role === 'student'),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error revoking invite' });
    }
  });

  // 3a) Public Password Reset Request Submission (neutral response; never leaks account existence)
  app.post('/api/auth/request-password-reset', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const rawPortal = String(req.body?.portalRole || 'employee').trim();
      const portalRole =
        rawPortal === 'student' || rawPortal === 'official' ? rawPortal : 'employee';
      const identifier = String(req.body?.identifier || '').trim().slice(0, 120);
      const contactPhone = normalizeDigitsServer(String(req.body?.contactPhone || ''))
        .replace(/[^\d+\-\s()]/g, '')
        .trim()
        .slice(0, 32);
      const note = String(req.body?.note || '').trim().slice(0, 300);

      if (identifier.length < 2) {
        return res.status(400).json({
          success: false,
          message: 'অনুগ্রহ করে আপনার আইডি, নাম অথবা মোবাইল নম্বর লিখুন।',
        });
      }

      const neutralMessage =
        'আপনার পাসওয়ার্ড রিসেটের অনুরোধটি অফিস অ্যাডমিনের কাছে পাঠানো হয়েছে। যাচাই শেষে দ্রুত নতুন রিসেট লিংক বা পিন জানানো হবে।';

      const normId = collapseSpacesServer(normalizeDigitsServer(identifier)).toLowerCase();
      const phoneTail = contactPhone.replace(/\D/g, '').slice(-10);
      const idPhoneTail = normalizeDigitsServer(identifier).replace(/\D/g, '').slice(-10);

      const existingReqs: any[] = Array.isArray(memoryDb?.passwordResetRequests)
        ? memoryDb.passwordResetRequests
        : [];
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      // Basic dedupe/rate-limit: ignore duplicate pending request for same identifier within 15 minutes
      const hasRecentDuplicate = existingReqs.some(
        (r: any) =>
          r &&
          r.status === 'pending' &&
          r.portalRole === portalRole &&
          collapseSpacesServer(normalizeDigitsServer(String(r.identifier || ''))).toLowerCase() ===
            normId &&
          nowMs - (Date.parse(String(r.createdAt || '')) || 0) < 15 * 60 * 1000
      );
      if (hasRecentDuplicate) {
        return res.json({ success: true, message: neutralMessage });
      }

      // Soft global cap on pending submissions per hour from unauthenticated route
      const recentHourCount = existingReqs.filter(
        (r: any) => r && nowMs - (Date.parse(String(r.createdAt || '')) || 0) < 60 * 60 * 1000
      ).length;
      if (recentHourCount >= 40) {
        return res.status(429).json({
          success: false,
          message:
            'এই মুহূর্তে অনেকগুলো অনুরোধ জমা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন অথবা সরাসরি অফিসে কল করুন।',
        });
      }

      // Best-effort server-side account match for admin convenience only (never returned to caller)
      let matchedAccountType: 'staff' | 'student' | undefined;
      let matchedAccountId: string | undefined;
      let matchedNameBn: string | undefined;
      let matchedAccountCode: string | undefined;
      let matchedRole: 'employee' | 'official' | 'student' | undefined;

      if (portalRole === 'employee' || portalRole === 'official') {
        const staffPool = ensureStarterStaffAccounts(memoryDb);
        const matchStaff = staffPool.find((a: any) => {
          if (!a) return false;
          const code = String(a.staffCode || '').trim().toLowerCase();
          const idx = String(a.indexNo || '').trim().toLowerCase();
          const name = collapseSpacesServer(String(a.nameBn || '')).toLowerCase();
          const sPhone = normalizeDigitsServer(String(a.phone || '')).replace(/\D/g, '').slice(-10);
          return Boolean(
            (code && code === normId) ||
              (idx && idx === normId) ||
              (name && name === normId) ||
              (idPhoneTail.length >= 10 && sPhone && sPhone === idPhoneTail) ||
              (phoneTail.length >= 10 && sPhone && sPhone === phoneTail)
          );
        });
        if (matchStaff) {
          matchedAccountType = 'staff';
          matchedAccountId = matchStaff.id;
          matchedNameBn = matchStaff.nameBn;
          matchedAccountCode = matchStaff.staffCode;
          matchedRole = matchStaff.role === 'official' ? 'official' : 'employee';
        }
      } else {
        const studentsList: any[] = ensureUniqueStudentCredentials(
          Array.isArray(memoryDb?.students) ? memoryDb.students : []
        );
        const matchStd = studentsList.find((s: any) => {
          if (!s) return false;
          const pCode = getStudentPortalIdServer(s).toLowerCase();
          const idx = String(s.indexNo || '').trim().toLowerCase();
          const name = collapseSpacesServer(String(s.nameBn || '')).toLowerCase();
          const gPhone = normalizeDigitsServer(
            String(s.guardianPhone || s.fatherPhone || s.motherPhone || '')
          )
            .replace(/\D/g, '')
            .slice(-10);
          return Boolean(
            (pCode && pCode === normId) ||
              (idx && idx === normId) ||
              (name && name === normId) ||
              (idPhoneTail.length >= 10 && gPhone && gPhone === idPhoneTail) ||
              (phoneTail.length >= 10 && gPhone && gPhone === phoneTail)
          );
        });
        if (matchStd) {
          matchedAccountType = 'student';
          matchedAccountId = matchStd.id;
          matchedNameBn = matchStd.nameBn;
          matchedAccountCode = getStudentPortalIdServer(matchStd);
          matchedRole = 'student';
        }
      }

      const newReq = {
        id: `pwreq_${nowMs}_${crypto.randomBytes(3).toString('hex')}`,
        portalRole,
        identifier,
        ...(contactPhone ? { contactPhone } : {}),
        ...(note ? { note } : {}),
        ...(matchedAccountType ? { matchedAccountType } : {}),
        ...(matchedAccountId ? { matchedAccountId } : {}),
        ...(matchedNameBn ? { matchedNameBn } : {}),
        ...(matchedAccountCode ? { matchedAccountCode } : {}),
        ...(matchedRole ? { matchedRole } : {}),
        status: 'pending',
        createdAt: nowIso,
      };

      const nextReqs = [newReq, ...existingReqs].slice(0, 200);
      saveDatabaseToFile({
        ...(memoryDb || {}),
        passwordResetRequests: nextReqs,
        _lastUpdated: nowIso,
      });

      return res.json({ success: true, message: neutralMessage });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: 'অনুরোধ পাঠাতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন বা অফিসে যোগাযোগ করুন।',
      });
    }
  });

  // 3a-ii) Official List Password Reset Requests
  app.get('/api/auth/password-reset-requests', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok || authCheck.role !== 'official') {
        return res.status(authCheck.ok ? 403 : 401).json({
          success: false,
          code: authCheck.ok ? 'OFFICIAL_REQUIRED' : 'AUTH_REQUIRED',
          message: 'শুধুমাত্র অফিসিয়াল অ্যাডমিন পাসওয়ার্ড রিসেট অনুরোধ দেখতে পারবেন।',
        });
      }
      const requests: any[] = Array.isArray(memoryDb?.passwordResetRequests)
        ? memoryDb.passwordResetRequests
        : [];
      return res.json({
        success: true,
        requests: requests.slice(0, 100),
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Error loading password reset requests',
      });
    }
  });

  // 3a-iii) Official Resolve / Dismiss Password Reset Request
  app.post('/api/auth/password-reset-requests/resolve', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok || authCheck.role !== 'official') {
        return res.status(authCheck.ok ? 403 : 401).json({
          success: false,
          code: authCheck.ok ? 'OFFICIAL_REQUIRED' : 'AUTH_REQUIRED',
          message: 'শুধুমাত্র অফিসিয়াল অ্যাডমিন অনুরোধ নিষ্পত্তি করতে পারবেন।',
        });
      }
      const requestId = String(req.body?.requestId || '').trim();
      const nextStatus = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
      if (!requestId) {
        return res.status(400).json({ success: false, message: 'requestId required' });
      }
      const actor = staffPool.find((a: any) => a && a.id === authCheck.accountId);
      const nowIso = new Date().toISOString();
      const existingReqs: any[] = Array.isArray(memoryDb?.passwordResetRequests)
        ? memoryDb.passwordResetRequests
        : [];
      let found = false;
      const nextReqs = existingReqs.map((r: any) => {
        if (r && r.id === requestId) {
          found = true;
          return {
            ...r,
            status: nextStatus,
            resolvedAt: nowIso,
            resolvedByName: actor?.nameBn || 'অফিস অ্যাডমিন',
          };
        }
        return r;
      });
      if (!found) {
        return res.status(404).json({ success: false, message: 'অনুরোধটি পাওয়া যায়নি।' });
      }
      saveDatabaseToFile({
        ...(memoryDb || {}),
        passwordResetRequests: nextReqs,
        _lastUpdated: nowIso,
      });
      return res.json({ success: true, requests: nextReqs.slice(0, 100) });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Error resolving password reset request',
      });
    }
  });

  // 3b) Admin Sync Local / Cloud / Imported Invites into Server Database
  app.post('/api/auth/invites/sync', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const isOfficialSync = authCheck.role === 'official';
      const incomingRaw: any[] = (Array.isArray(req.body?.invites) ? req.body.invites : []).filter(
        (raw: any) => isOfficialSync || raw?.role === 'student'
      );
      const incomingPresenceRaw: any[] = (
        Array.isArray(req.body?.devicePresence) ? req.body.devicePresence : []
      ).filter((raw: any) => isOfficialSync || raw?.role === 'student');
      const incomingGuardianSubsRaw: any[] = Array.isArray(req.body?.guardianSubscribers)
        ? req.body.guardianSubscribers
        : [];
      const existingInvites: any[] = Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [];
      const byId = new Map<string, any>();
      const rankStatus = (st?: string) => (st === 'revoked' ? 3 : st === 'used' ? 2 : 1);

      for (const item of existingInvites) {
        if (item && typeof item.id === 'string' && item.id) {
          byId.set(item.id, normalizeInviteRecordNameServer(item, staffPool));
        }
      }

      let addedCount = 0;
      let updatedCount = 0;
      for (const raw of incomingRaw.slice(0, 300)) {
        if (!raw || typeof raw !== 'object') continue;
        const id = String(raw.id || '').trim();
        const role = raw.role === 'official' || raw.role === 'student' ? raw.role : 'employee';
        const registeredNameBn =
          role === 'student'
            ? String(raw.registeredNameBn || '').trim()
            : normalizePartnerDisplayName(
                raw.targetAccountId || id,
                raw.accountCode || raw.indexNo,
                String(raw.registeredNameBn || '').trim()
              );
        const indexNo = String(raw.indexNo || raw.accountCode || '').trim();
        if (!id || !registeredNameBn || !indexNo) continue;

        const status = raw.status === 'used' || raw.status === 'revoked' ? raw.status : 'pending';
        const rawToken = String(raw.token || '').trim();
        const token =
          rawToken ||
          encodePortableInviteToken({
            id,
            role,
            targetAccountId: String(raw.targetAccountId || id),
            registeredNameBn,
            ...(raw.designationBn ? { designationBn: String(raw.designationBn) } : {}),
            indexNo,
            accountCode: String(raw.accountCode || indexNo),
            ...(raw.classId ? { classId: String(raw.classId) } : {}),
            ...(raw.classNameBn ? { classNameBn: String(raw.classNameBn) } : {}),
            ...(typeof raw.roll === 'number' && Number.isFinite(raw.roll) ? { roll: raw.roll } : {}),
            schoolName: memoryDb?.schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
          });
        const normalized = normalizeInviteRecordNameServer(
          {
            id,
            token,
            role,
            targetAccountId: String(raw.targetAccountId || id),
            registeredNameBn,
            ...(raw.designationBn ? { designationBn: String(raw.designationBn) } : {}),
            indexNo,
            accountCode: String(raw.accountCode || indexNo),
            ...(raw.classId ? { classId: String(raw.classId) } : {}),
            ...(raw.classNameBn ? { classNameBn: String(raw.classNameBn) } : {}),
            ...(typeof raw.roll === 'number' && Number.isFinite(raw.roll) ? { roll: raw.roll } : {}),
            ...(raw.recipientPhone ? { recipientPhone: String(raw.recipientPhone) } : {}),
            ...(raw.recipientEmail ? { recipientEmail: String(raw.recipientEmail) } : {}),
            status,
            createdAt: String(raw.createdAt || new Date().toISOString()),
            expiresAt: String(raw.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()),
            ...(raw.usedAt ? { usedAt: String(raw.usedAt) } : {}),
            ...(raw.createdByName ? { createdByName: String(raw.createdByName) } : {}),
          },
          staffPool
        );

        const prev = byId.get(id);
        if (!prev) {
          byId.set(id, normalized);
          addedCount++;
        } else {
          const useIncomingStatus = rankStatus(normalized.status) >= rankStatus(prev.status);
          const merged = normalizeInviteRecordNameServer(
            {
              ...prev,
              ...normalized,
              token: rawToken || prev.token || normalized.token,
              status: useIncomingStatus ? normalized.status : prev.status,
              usedAt: normalized.usedAt || prev.usedAt,
            },
            staffPool
          );
          if (
            merged.status !== prev.status ||
            merged.registeredNameBn !== prev.registeredNameBn ||
            (!prev.usedAt && merged.usedAt)
          ) {
            updatedCount++;
          }
          byId.set(id, merged);
        }
      }

      const nextInvites = Array.from(byId.values())
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 500);

      // Also merge devicePresence & guardianSubscribers telemetry from Cloud Sync
      const existingPresence: any[] = Array.isArray(memoryDb?.devicePresence) ? memoryDb.devicePresence : [];
      const presenceByAccount = new Map<string, any>();
      for (const rawItem of existingPresence) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const p = normalizePresenceRecordNameServer(rawItem, staffPool);
        const key = String(p.accountId || p.id || '').trim();
        if (!key) continue;
        const prev = presenceByAccount.get(key);
        if (!prev) {
          presenceByAccount.set(key, p);
        } else {
          presenceByAccount.set(
            key,
            normalizePresenceRecordNameServer(
              {
                ...prev,
                ...p,
                pwaInstalled: Boolean(prev.pwaInstalled || p.pwaInstalled),
                deviceLocked: Boolean(prev.deviceLocked ?? p.deviceLocked),
                audioUnlocked: Boolean(prev.audioUnlocked || p.audioUnlocked),
                cloudConnected: Boolean(prev.cloudConnected || p.cloudConnected),
                activatedViaInvite: Boolean(prev.activatedViaInvite || p.activatedViaInvite),
                lastSeenAt: Math.max(Number(prev.lastSeenAt || 0), Number(p.lastSeenAt || 0)),
              },
              staffPool
            )
          );
        }
      }

      const derivedGuardianPresence = incomingGuardianSubsRaw
        .filter((sub: any) => sub && typeof sub.studentId === 'string' && sub.studentId.trim())
        .map((sub: any) => ({
          id: `${String(sub.studentId).trim()}__cloudsub`,
          accountId: String(sub.studentId).trim(),
          role: 'student',
          portalCode: String(sub.portalUserId || '').trim(),
          displayName: String(sub.studentNameBn || '').trim(),
          cloudConnected: true,
          lastSeenAt: Number(sub.updatedAtMs || 0),
        }));

      let presenceChangedCount = 0;
      for (const rawP of [...incomingPresenceRaw, ...derivedGuardianPresence].slice(0, 600)) {
        if (!rawP || typeof rawP !== 'object') continue;
        const accountId = String(rawP.accountId || '').trim().slice(0, 128);
        const roleRaw = String(rawP.role || '').trim();
        if (!accountId || !['student', 'employee', 'official'].includes(roleRaw)) continue;
        const prev = presenceByAccount.get(accountId);
        const merged = normalizePresenceRecordNameServer(
          {
            ...(prev || {}),
            id: String(rawP.id || prev?.id || `${accountId}__server`).slice(0, 160),
            accountId,
            role: roleRaw,
            portalCode: String(rawP.portalCode || prev?.portalCode || '').slice(0, 64),
            displayName: String(rawP.displayName || prev?.displayName || '').slice(0, 160),
            ...(rawP.inviteId || prev?.inviteId
              ? { inviteId: String(rawP.inviteId || prev?.inviteId).slice(0, 128) }
              : {}),
            activatedViaInvite: Boolean(rawP.activatedViaInvite || prev?.activatedViaInvite),
            ...(rawP.activatedAt || prev?.activatedAt
              ? { activatedAt: String(rawP.activatedAt || prev?.activatedAt).slice(0, 64) }
              : {}),
            pwaInstalled: Boolean(rawP.pwaInstalled || prev?.pwaInstalled),
            deviceLocked: Boolean(rawP.deviceLocked ?? prev?.deviceLocked),
            audioUnlocked: Boolean(rawP.audioUnlocked || prev?.audioUnlocked),
            cloudConnected: Boolean(rawP.cloudConnected || prev?.cloudConnected),
            devicePlatform:
              rawP.devicePlatform === 'Android' ||
              rawP.devicePlatform === 'iOS' ||
              rawP.devicePlatform === 'Desktop'
                ? rawP.devicePlatform
                : prev?.devicePlatform || 'Desktop',
            lastSeenAt: Math.max(Number(prev?.lastSeenAt || 0), Number(rawP.lastSeenAt || 0)),
            updatedAtIso: rawP.updatedAtIso || prev?.updatedAtIso || new Date().toISOString(),
          },
          staffPool
        );
        if (
          !prev ||
          merged.lastSeenAt > Number(prev.lastSeenAt || 0) ||
          merged.displayName !== prev.displayName ||
          merged.pwaInstalled !== Boolean(prev.pwaInstalled) ||
          merged.audioUnlocked !== Boolean(prev.audioUnlocked) ||
          merged.cloudConnected !== Boolean(prev.cloudConnected) ||
          merged.activatedViaInvite !== Boolean(prev.activatedViaInvite)
        ) {
          presenceChangedCount++;
        }
        presenceByAccount.set(accountId, merged);
      }

      const nextPresence = Array.from(presenceByAccount.values())
        .sort((a, b) => Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0))
        .slice(0, 600);

      if (addedCount > 0 || updatedCount > 0 || presenceChangedCount > 0) {
        saveDatabaseToFile(
          {
            ...(memoryDb || {}),
            signupInvites: nextInvites,
            devicePresence: nextPresence,
            _lastUpdated: new Date().toISOString(),
          },
          { skipBackup: addedCount === 0 && updatedCount === 0 }
        );
      }

      return res.json({
        success: true,
        addedCount,
        updatedCount,
        presenceChangedCount,
        invites: isOfficialSync ? nextInvites : nextInvites.filter((inv: any) => inv?.role === 'student'),
        devicePresence: isOfficialSync
          ? nextPresence
          : nextPresence.filter((p: any) => p?.role === 'student'),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error syncing invites' });
    }
  });

  // 4) Public Isolated Verification of a Single Invite Token (Zero leak of other users/boards)
  app.get('/api/auth/invites/verify', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (!memoryDb) loadDatabaseFromFile();
      const rawToken = String(req.query.token || '').trim();
      if (!rawToken || rawToken.length < 16) {
        return res.status(400).json({
          success: false,
          status: 'invalid',
          message: 'অবৈধ বা অসম্পূর্ণ সাইন-আপ লিংক। অনুগ্রহ করে স্কুল অফিস থেকে সঠিক লিংক সংগ্রহ করুন।',
        });
      }

      const invites: any[] = Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [];
      const matchedIdx = findInviteIndexByTokenOrDecodedId(invites, rawToken);
      const rawMatched = matchedIdx !== -1 ? invites[matchedIdx] : null;
      if (!rawMatched) {
        return res.status(404).json({
          success: false,
          status: 'invalid',
          message: 'এই সাইন-আপ লিংকটি সঠিক নয় অথবা বাতিল হয়েছে।',
        });
      }
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const matched = normalizeInviteRecordNameServer(rawMatched, staffPool);
      if (matched.status === 'revoked') {
        return res.status(403).json({
          success: false,
          status: 'revoked',
          message: 'স্কুল অফিস কর্তৃক এই আমন্ত্রণ লিংকটি বাতিল করা হয়েছে।',
        });
      }
      if (matched.status !== 'used' && matched.expiresAt && Date.now() > Date.parse(matched.expiresAt)) {
        return res.status(410).json({
          success: false,
          status: 'expired',
          message: 'এই সাইন-আপ লিংকের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে অফিস থেকে নতুন লিংক নিন।',
        });
      }

      return res.json({
        success: true,
        invite: {
          id: matched.id,
          status: matched.status,
          role: matched.role,
          targetAccountId: matched.targetAccountId,
          registeredNameBn: matched.registeredNameBn,
          designationBn: matched.designationBn || '',
          indexNo: matched.indexNo,
          accountCode: matched.accountCode,
          classNameBn: matched.classNameBn || '',
          roll: matched.roll,
          schoolName: memoryDb?.schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
          usedAt: matched.usedAt || null,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Invite verification error' });
    }
  });

  // 5) Public Isolated Password Creation Completion (Binds ONLY password to pre-registered ID, marks invite used)
  app.post('/api/auth/invites/complete', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const rawToken = String(req.body?.token || '').trim();
      const rawPass = normalizeDigitsServer(String(req.body?.newPassword || '')).trim();

      if (!rawToken || rawToken.length < 16) {
        return res.status(400).json({ success: false, message: 'অবৈধ আমন্ত্রণ টোকেন।' });
      }
      if (rawPass.length < 4) {
        return res.status(400).json({ success: false, message: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
      }
      if (isWeakOrDefaultPin(rawPass)) {
        return res.status(400).json({
          success: false,
          message: 'অতিরিক্ত সহজ পাসওয়ার্ড (যেমন 1234 বা 123456) ব্যবহার করা যাবে না। অন্য একটি নিরাপদ পাসওয়ার্ড দিন।',
        });
      }

      const invites: any[] = Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [];
      const invIdx = findInviteIndexByTokenOrDecodedId(invites, rawToken);
      if (invIdx === -1) {
        return res.status(404).json({ success: false, message: 'আমন্ত্রণ লিংকটি পাওয়া যায়নি।' });
      }
      const invite = invites[invIdx];
      if (invite.status === 'revoked') {
        return res.status(403).json({ success: false, message: 'এই আমন্ত্রণ লিংকটি বাতিল করা হয়েছে।' });
      }
      if (invite.status === 'used') {
        return res.status(409).json({
          success: false,
          code: 'INVITE_ALREADY_USED',
          message: 'এই আমন্ত্রণ লিংকটি ইতিমধ্যেই ব্যবহৃত হয়েছে! আপনি আপনার তৈরিকৃত পাসওয়ার্ড দিয়ে নিচে থেকে সরাসরি সাইন ইন করতে পারেন।',
        });
      }
      if (invite.expiresAt && Date.now() > Date.parse(invite.expiresAt)) {
        return res.status(410).json({ success: false, message: 'এই লিংকের মেয়াদ শেষ হয়েছে।' });
      }

      const nowIso = new Date().toISOString();
      const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;

      if (invite.role === 'official' || invite.role === 'employee') {
        const accounts = ensureStarterStaffAccounts(memoryDb);
        const stIdx = accounts.findIndex(
          (a: any) => a && (a.id === invite.targetAccountId || a.staffCode === invite.accountCode)
        );
        if (stIdx === -1) {
          return res.status(404).json({ success: false, message: 'নিবন্ধিত স্টাফ অ্যাকাউন্টটি আর সক্রিয় নেই।' });
        }
        const targetStaff = accounts[stIdx];
        const normalizedStaffName =
          normalizePartnerDisplayName(
            targetStaff.id,
            targetStaff.staffCode || invite.accountCode,
            targetStaff.nameBn
          ) || targetStaff.nameBn;
        const updatedStaff = {
          ...targetStaff,
          nameBn: normalizedStaffName,
          password: rawPass,
          indexNo: invite.indexNo || targetStaff.indexNo || targetStaff.staffCode,
          status: 'active',
        };
        const nextAccounts = [...accounts];
        nextAccounts[stIdx] = updatedStaff;

        const nextInvites = [...invites];
        nextInvites[invIdx] = {
          ...invite,
          registeredNameBn: normalizedStaffName,
          status: 'used',
          usedAt: nowIso,
        };
        const prevPresence: any[] = Array.isArray(memoryDb?.devicePresence) ? memoryDb.devicePresence : [];
        const presenceKey = `${updatedStaff.id}__server`;
        const nextPresence = [
          {
            id: presenceKey,
            accountId: updatedStaff.id,
            role: updatedStaff.role,
            portalCode: updatedStaff.staffCode,
            displayName: updatedStaff.nameBn,
            inviteId: invite.id,
            activatedViaInvite: true,
            activatedAt: nowIso,
            deviceLocked: alwaysLockDevices,
            lastSeenAt: Date.now(),
            updatedAtIso: nowIso,
          },
          ...prevPresence.filter((p: any) => p?.id !== presenceKey),
        ].slice(0, 600);

        const prevResetReqs: any[] = Array.isArray(memoryDb?.passwordResetRequests)
          ? memoryDb.passwordResetRequests
          : [];
        const nextResetReqs = prevResetReqs.map((r: any) =>
          r && r.status === 'pending' && r.matchedAccountId === updatedStaff.id
            ? {
                ...r,
                status: 'resolved',
                resolvedAt: nowIso,
                resolvedByName: 'রিসেট লিংক ব্যবহৃত',
              }
            : r
        );

        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffAccounts: nextAccounts,
          signupInvites: nextInvites,
          devicePresence: nextPresence,
          passwordResetRequests: nextResetReqs,
          _lastUpdated: nowIso,
        });

        const safeStaff = { ...updatedStaff };
        delete (safeStaff as any).password;
        const normalizedDes = normalizeStaffDesignation(updatedStaff.designationBn);
        const categoryKey = resolveStaffCategoryKey(updatedStaff, normalizedDes);
        const officialToken =
          updatedStaff.role === 'official'
            ? issueOfficialSessionToken(updatedStaff.id)
            : issueStaffSessionToken(updatedStaff.id, 'employee');
        const linkedChildren = resolveLinkedChildrenForAccount({
          students: Array.isArray(memoryDb?.students) ? memoryDb.students : [],
          classes: Array.isArray(memoryDb?.classes) ? memoryDb.classes : [],
          staffAccount: updatedStaff,
        });

        return res.json({
          success: true,
          alwaysLockDevices,
          message: 'পাসওয়ার্ড সফলভাবে সেট হয়েছে! আপনার ব্যক্তিগত ড্যাশবোর্ডে প্রবেশ করছেন।',
          session: {
            role: updatedStaff.role,
            accountId: updatedStaff.id,
            displayName: updatedStaff.nameBn,
            subLabel: normalizedDes,
            staffCode: updatedStaff.staffCode,
            indexNo: updatedStaff.indexNo,
            designationBn: normalizedDes,
            categoryKey,
            lockVersion: Number.isFinite(Number(updatedStaff.unlockEpoch)) ? Number(updatedStaff.unlockEpoch) : 0,
            ...(officialToken ? { sessionToken: officialToken } : {}),
            ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
            ...(updatedStaff.isAlsoTeacher ? { isAlsoTeacher: true } : {}),
            ...(updatedStaff.isExpatInvestor ? { isExpatInvestor: true } : {}),
            ...(typeof updatedStaff.profitSharePct === 'number' ? { profitSharePct: updatedStaff.profitSharePct } : {}),
          },
          staff: safeStaff,
        });
      }

      // Student invite completion
      const studentsList: any[] = ensureUniqueStudentCredentials(
        Array.isArray(memoryDb?.students) ? memoryDb.students : []
      );
      const stdIdx = studentsList.findIndex((s: any) => s && s.id === invite.targetAccountId);
      if (stdIdx === -1) {
        return res.status(404).json({ success: false, message: 'নিবন্ধিত শিক্ষার্থী রেকর্ডটি পাওয়া যায়নি।' });
      }
      const targetStd = studentsList[stdIdx];
      const portalCode = getStudentPortalIdServer(targetStd);
      const updatedStd = {
        ...targetStd,
        portalUserId: portalCode,
        indexNo: invite.indexNo || targetStd.indexNo || portalCode,
        guardianPin: rawPass,
      };
      const nextStudents = [...studentsList];
      nextStudents[stdIdx] = updatedStd;

      const nextInvites = [...invites];
      nextInvites[invIdx] = { ...invite, status: 'used', usedAt: nowIso };
      const prevPresence: any[] = Array.isArray(memoryDb?.devicePresence) ? memoryDb.devicePresence : [];
      const presenceKey = `${updatedStd.id}__server`;
      const nextPresence = [
        {
          id: presenceKey,
          accountId: updatedStd.id,
          role: 'student',
          portalCode,
          displayName: updatedStd.nameBn,
          inviteId: invite.id,
          activatedViaInvite: true,
          activatedAt: nowIso,
          deviceLocked: alwaysLockDevices,
          lastSeenAt: Date.now(),
          updatedAtIso: nowIso,
        },
        ...prevPresence.filter((p: any) => p?.id !== presenceKey),
      ].slice(0, 600);

      const prevStdResetReqs: any[] = Array.isArray(memoryDb?.passwordResetRequests)
        ? memoryDb.passwordResetRequests
        : [];
      const nextStdResetReqs = prevStdResetReqs.map((r: any) =>
        r && r.status === 'pending' && r.matchedAccountId === updatedStd.id
          ? {
              ...r,
              status: 'resolved',
              resolvedAt: nowIso,
              resolvedByName: 'রিসেট লিংক ব্যবহৃত',
            }
          : r
      );

      saveDatabaseToFile({
        ...(memoryDb || {}),
        students: nextStudents,
        signupInvites: nextInvites,
        devicePresence: nextPresence,
        passwordResetRequests: nextStdResetReqs,
        _lastUpdated: nowIso,
      });

      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const clsObj = classesList.find((c: any) => c.id === updatedStd.classId);
      const linkedChildren = resolveLinkedChildrenForAccount({
        students: nextStudents,
        classes: classesList,
        primaryStudent: updatedStd,
      });

      return res.json({
        success: true,
        alwaysLockDevices,
        message: 'পাসওয়ার্ড সফলভাবে সেট হয়েছে! আপনার ড্যাশবোর্ডে প্রবেশ করছেন।',
        session: {
          role: 'student',
          accountId: updatedStd.id,
          displayName: updatedStd.nameBn,
          subLabel: `${clsObj?.nameBn || updatedStd.classId} • রোল ${updatedStd.roll}`,
          staffCode: portalCode,
          indexNo: updatedStd.indexNo,
          lockVersion: Number.isFinite(Number(updatedStd.unlockEpoch)) ? Number(updatedStd.unlockEpoch) : 0,
          ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
        },
        student: updatedStd,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Invite completion error' });
    }
  });

  // 6) Isolated Single-Account Sign-In via already-used Invite Link (Never exposes other accounts or main board)
  app.post('/api/auth/invites/signin-locked', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const rawToken = String(req.body?.token || '').trim();
      const rawPass = normalizeDigitsServer(String(req.body?.password || '')).trim();
      if (!rawToken || !rawPass) {
        return res.status(400).json({ success: false, message: 'পাসওয়ার্ড দিন।' });
      }

      const invites: any[] = Array.isArray(memoryDb?.signupInvites) ? memoryDb.signupInvites : [];
      const invIdx = findInviteIndexByTokenOrDecodedId(invites, rawToken);
      const invite = invIdx !== -1 ? invites[invIdx] : null;
      if (!invite || invite.status === 'revoked') {
        return res.status(403).json({ success: false, message: 'অবৈধ বা বাতিলকৃত লিংক।' });
      }

      const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;

      if (invite.role === 'official' || invite.role === 'employee') {
        const accounts = ensureStarterStaffAccounts(memoryDb);
        const rawMatched = accounts.find(
          (a: any) => a && (a.id === invite.targetAccountId || a.staffCode === invite.accountCode)
        );
        if (!rawMatched) {
          return res.status(404).json({ success: false, message: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
        }
        const matched = {
          ...rawMatched,
          nameBn:
            normalizePartnerDisplayName(
              rawMatched.id,
              rawMatched.staffCode || invite.accountCode,
              rawMatched.nameBn
            ) || rawMatched.nameBn,
        };
        const expected = normalizeDigitsServer(matched.password || '').trim();
        if (rawPass !== expected && rawPass.toLowerCase() !== expected.toLowerCase()) {
          return res.status(401).json({ success: false, message: 'ভুল পাসওয়ার্ড! অনুগ্রহ করে সঠিক পাসওয়ার্ড দিন।' });
        }
        const safeStaff = { ...matched };
        delete (safeStaff as any).password;
        const normalizedDes = normalizeStaffDesignation(matched.designationBn);
        const categoryKey = resolveStaffCategoryKey(matched, normalizedDes);
        const officialToken =
          matched.role === 'official'
            ? issueOfficialSessionToken(matched.id)
            : issueStaffSessionToken(matched.id, 'employee');
        const linkedChildren = resolveLinkedChildrenForAccount({
          students: Array.isArray(memoryDb?.students) ? memoryDb.students : [],
          classes: Array.isArray(memoryDb?.classes) ? memoryDb.classes : [],
          staffAccount: matched,
        });
        return res.json({
          success: true,
          alwaysLockDevices,
          session: {
            role: matched.role,
            accountId: matched.id,
            displayName: matched.nameBn,
            subLabel: normalizedDes,
            staffCode: matched.staffCode,
            indexNo: matched.indexNo || invite.indexNo,
            designationBn: normalizedDes,
            categoryKey,
            lockVersion: Number.isFinite(Number(matched.unlockEpoch)) ? Number(matched.unlockEpoch) : 0,
            ...(officialToken ? { sessionToken: officialToken } : {}),
            ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
            ...(matched.isAlsoTeacher ? { isAlsoTeacher: true } : {}),
            ...(matched.isExpatInvestor ? { isExpatInvestor: true } : {}),
            ...(typeof matched.profitSharePct === 'number' ? { profitSharePct: matched.profitSharePct } : {}),
          },
          staff: safeStaff,
        });
      }

      const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const matchedStudent = studentsList.find((s: any) => s && s.id === invite.targetAccountId);
      if (!matchedStudent) {
        return res.status(404).json({ success: false, message: 'শিক্ষার্থী অ্যাকাউন্ট পাওয়া যায়নি।' });
      }
      const expectedPin = normalizeDigitsServer(matchedStudent.guardianPin || '').trim();
      if (rawPass.toLowerCase() !== expectedPin.toLowerCase()) {
        return res.status(401).json({ success: false, message: 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।' });
      }
      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const clsObj = classesList.find((c: any) => c.id === matchedStudent.classId);
      const linkedChildren = resolveLinkedChildrenForAccount({
        students: studentsList,
        classes: classesList,
        primaryStudent: matchedStudent,
      });
      return res.json({
        success: true,
        alwaysLockDevices,
        session: {
          role: 'student',
          accountId: matchedStudent.id,
          displayName: matchedStudent.nameBn,
          subLabel: `${clsObj?.nameBn || matchedStudent.classId} • রোল ${matchedStudent.roll}`,
          staffCode: getStudentPortalIdServer(matchedStudent),
          indexNo: matchedStudent.indexNo || invite.indexNo,
          lockVersion: Number.isFinite(Number(matchedStudent.unlockEpoch)) ? Number(matchedStudent.unlockEpoch) : 0,
          ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
        },
        student: matchedStudent,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Sign in error' });
    }
  });

  // 7) Device setup & active heartbeat telemetry (PWA install, lock, audio unlock, live presence)
  app.post('/api/auth/device-telemetry', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accountId = String(req.body?.accountId || '').trim().slice(0, 128);
      const roleRaw = String(req.body?.role || '').trim();
      if (!accountId || !['student', 'employee', 'official'].includes(roleRaw)) {
        return res.status(400).json({ success: false, message: 'Valid accountId and role required' });
      }
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const prevPresence: any[] = Array.isArray(memoryDb?.devicePresence) ? memoryDb.devicePresence : [];
      const presenceId = `${accountId}__server`;
      const existing = prevPresence.find((p: any) => p?.id === presenceId) || {};
      const entry = normalizePresenceRecordNameServer(
        {
          ...existing,
          id: presenceId,
          accountId,
          role: roleRaw,
          portalCode: String(req.body?.portalCode || existing.portalCode || '').slice(0, 64),
          displayName: String(req.body?.displayName || existing.displayName || '').slice(0, 160),
        ...(req.body?.inviteId || existing.inviteId
          ? { inviteId: String(req.body?.inviteId || existing.inviteId).slice(0, 128) }
          : {}),
        activatedViaInvite: Boolean(req.body?.activatedViaInvite || existing.activatedViaInvite),
        ...(req.body?.activatedAt || existing.activatedAt
          ? { activatedAt: String(req.body?.activatedAt || existing.activatedAt).slice(0, 64) }
          : {}),
        pwaInstalled: Boolean(req.body?.pwaInstalled || existing.pwaInstalled),
        deviceLocked: Boolean(req.body?.deviceLocked ?? existing.deviceLocked),
        audioUnlocked: Boolean(req.body?.audioUnlocked || existing.audioUnlocked),
        cloudConnected: Boolean(req.body?.cloudConnected || existing.cloudConnected),
        devicePlatform:
          req.body?.devicePlatform === 'Android' ||
          req.body?.devicePlatform === 'iOS' ||
          req.body?.devicePlatform === 'Desktop'
            ? req.body.devicePlatform
            : existing.devicePlatform || 'Desktop',
        lastSeenAt: nowMs,
        updatedAtIso: nowIso,
      },
      Array.isArray(memoryDb?.staffAccounts) ? memoryDb.staffAccounts : undefined
      );
      const nextPresence = [entry, ...prevPresence.filter((p: any) => p?.id !== presenceId)].slice(0, 600);
      saveDatabaseToFile(
        {
          ...(memoryDb || {}),
          devicePresence: nextPresence,
        },
        { skipBackup: true }
      );
      return res.json({ success: true, presence: entry });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Telemetry error' });
    }
  });

  // GET Staff accounts, staff attendance, leaves, activities & pending admission requests
  app.get('/api/staff/overview', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const existingRaw: any[] = Array.isArray(memoryDb?.staffAccounts) ? memoryDb.staffAccounts : [];
      const accounts = ensureStarterStaffAccounts(memoryDb);
      if (
        existingRaw.length !== accounts.length ||
        existingRaw.some((e: any, i: number) => e?.id !== accounts[i]?.id)
      ) {
        saveDatabaseToFile({ ...(memoryDb || {}), staffAccounts: accounts }, { skipBackup: true });
      }
      const staffAttendance: any[] = Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
      const staffLeaves: any[] = Array.isArray(memoryDb?.staffLeaves) ? memoryDb.staffLeaves : [];
      const staffRequisitions: any[] = Array.isArray(memoryDb?.staffRequisitions) ? memoryDb.staffRequisitions : [];
      const staffActivities: any[] = Array.isArray(memoryDb?.staffActivities) ? memoryDb.staffActivities : [];
      const admissionRequests: any[] = Array.isArray(memoryDb?.admissionRequests) ? memoryDb.admissionRequests : [];
      const summary = computeStaffAttendanceSummary(accounts, staffAttendance);
      const schoolInfoObj = memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {};
      const visibleAccounts = redactStaffSalariesForRequest(req, accounts);
      return res.json({
        success: true,
        alwaysLockDevices: schoolInfoObj.alwaysLockDevices !== false,
        authorizedGateScannerIds: Array.isArray(schoolInfoObj.authorizedGateScannerIds)
          ? schoolInfoObj.authorizedGateScannerIds
          : [],
        gateScannerDelegationUpdatedAt: schoolInfoObj.gateScannerDelegationUpdatedAt || '',
        gateScannerDelegationUpdatedBy: schoolInfoObj.gateScannerDelegationUpdatedBy || '',
        gateScannerDelegationNote: schoolInfoObj.gateScannerDelegationNote || '',
        staffAccounts: visibleAccounts,
        staffAttendance,
        staffLeaves,
        staffRequisitions,
        staffActivities,
        admissionRequests,
        summary,
        serverTime: Date.now(),
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error fetching staff overview' });
    }
  });

  // POST Principal/Developer grants, revokes, or transfers delegated gate-scanner authority
  app.post('/api/staff/scanner-delegation', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(403).json({
          success: false,
          code: 'OFFICIAL_AUTH_REQUIRED',
          message: '⛔ নিরাপত্তা নীতি: গেট স্ক্যানার অনুমোদন পরিবর্তনের জন্য অফিসিয়াল অ্যাডমিন সেশন প্রয়োজন।',
        });
      }

      const callerAccount = accounts.find((a: any) => a.id === authCheck.accountId);
      const canDelegate =
        Boolean(callerAccount) &&
        callerAccount.role === 'official' &&
        (isPrincipalAccount(callerAccount) || isDeveloperOfficialAccount(callerAccount));
      if (!canDelegate || !callerAccount) {
        return res.status(403).json({
          success: false,
          code: 'PRINCIPAL_ONLY',
          message: '⛔ নিরাপত্তা নীতি: কেবল প্রিন্সিপাল বা মূল অ্যাডমিন শিক্ষক-স্টাফদের গেট স্ক্যানার অনুমোদন দিতে বা বাতিল করতে পারেন।',
        });
      }

      const { action, targetStaffId, note } = req.body || {};
      const validAction =
        action === 'grant' || action === 'revoke' || action === 'replace' || action === 'clear_all'
          ? action
          : null;
      if (!validAction) {
        return res.status(400).json({ success: false, message: 'অকার্যকর অ্যাকশন' });
      }

      const currentInfo = memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {};
      const existingIds: string[] = Array.isArray(currentInfo.authorizedGateScannerIds)
        ? currentInfo.authorizedGateScannerIds.filter((id: any) => typeof id === 'string' && Boolean(id.trim()))
        : [];

      let nextIds: string[] = [...existingIds];
      if (validAction === 'clear_all') {
        nextIds = [];
      } else {
        const cleanTargetId = typeof targetStaffId === 'string' ? targetStaffId.trim() : '';
        if (!cleanTargetId) {
          return res.status(400).json({ success: false, message: 'শিক্ষক বা স্টাফ নির্বাচন করুন।' });
        }
        const targetStaff = accounts.find((a: any) => a.id === cleanTargetId && a.status !== 'pending');
        if (!targetStaff) {
          return res.status(404).json({ success: false, message: 'নির্বাচিত সক্রিয় শিক্ষক/স্টাফ পাওয়া যায়নি।' });
        }
        if (validAction === 'grant') {
          if (!nextIds.includes(cleanTargetId)) nextIds.push(cleanTargetId);
        } else if (validAction === 'revoke') {
          nextIds = nextIds.filter((id) => id !== cleanTargetId);
        } else if (validAction === 'replace') {
          nextIds = [cleanTargetId];
        }
      }

      // Filter only existing active account IDs and deduplicate
      const validAccountSet = new Set(accounts.filter((a: any) => a.status !== 'pending').map((a: any) => a.id));
      nextIds = Array.from(new Set(nextIds)).filter((id) => validAccountSet.has(id));

      const updatedAt = new Date().toISOString();
      const updatedBy = callerAccount.nameBn || 'প্রিন্সিপাল';
      const cleanNote = typeof note === 'string' ? note.trim().slice(0, 180) : '';

      const nextSchoolInfo = {
        ...currentInfo,
        authorizedGateScannerIds: nextIds,
        gateScannerDelegationUpdatedAt: updatedAt,
        gateScannerDelegationUpdatedBy: updatedBy,
        gateScannerDelegationNote: cleanNote,
      };

      saveDatabaseToFile({
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        _lastUpdated: updatedAt,
      });

      broadcastScannerDelegationEvent({
        authorizedGateScannerIds: nextIds,
        gateScannerDelegationUpdatedAt: updatedAt,
        gateScannerDelegationUpdatedBy: updatedBy,
        gateScannerDelegationNote: cleanNote,
      });

      const authorizedStaffNamesBn = nextIds
        .map((id) => accounts.find((a: any) => a.id === id)?.nameBn)
        .filter(Boolean);

      return res.json({
        success: true,
        schoolInfo: nextSchoolInfo,
        authorizedGateScannerIds: nextIds,
        authorizedStaffNamesBn,
        serverTime: Date.now(),
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Delegation update failed' });
    }
  });

  // POST Record Employee / Official Check-in / Check-out with Principal OR Delegated Gate Scanner enforcement
  app.post('/api/staff/attendance', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(403).json({
          success: false,
          code: 'OFFICIAL_AUTH_REQUIRED',
          message:
            '⛔ নিরাপত্তা নীতি: শিক্ষক বা কর্মচারীর ব্যক্তিগত ড্যাশবোর্ড থেকে হাজিরা দেওয়া নিষিদ্ধ। শুধুমাত্র প্রিন্সিপাল বা প্রিন্সিপাল কর্তৃক অনুমোদিত গেট স্ক্যানার থেকে হাজিরা গ্রহণযোগ্য।',
        });
      }

      const callerAccount = accounts.find((a: any) => a.id === authCheck.accountId);
      const delegatedIds: string[] = Array.isArray(memoryDb?.schoolInfo?.authorizedGateScannerIds)
        ? memoryDb.schoolInfo.authorizedGateScannerIds
        : [];
      const isPrincipalOrDev =
        Boolean(callerAccount) &&
        callerAccount.role === 'official' &&
        (isPrincipalAccount(callerAccount) || isDeveloperOfficialAccount(callerAccount));
      const isDelegatedScanner =
        Boolean(callerAccount) &&
        callerAccount.status !== 'pending' &&
        delegatedIds.includes(callerAccount.id);

      if ((!isPrincipalOrDev && !isDelegatedScanner) || !callerAccount) {
        return res.status(403).json({
          success: false,
          code: 'GATE_AUTHORITY_REQUIRED',
          message:
            '⛔ নিরাপত্তা নীতি: আপনার অ্যাকাউন্টে শিক্ষক/স্টাফ হাজিরা স্ক্যানের অনুমোদন নেই। কেবল প্রিন্সিপাল বা প্রিন্সিপাল কর্তৃক অনুমোদিত গেট স্ক্যানার থেকেই হাজিরা গ্রহণযোগ্য।',
        });
      }

      const {
        staffId,
        staffCode,
        staffNameBn,
        designationBn,
        action,
        note,
        date: requestedDate,
        verificationSource: rawVerificationSource,
      } = req.body || {};
      if (!staffId) {
        return res.status(400).json({ success: false, message: 'staffId required' });
      }

      // Delegated teacher/staff MUST submit from gate QR scanner, never 1-click official dashboard
      if (!isPrincipalOrDev && rawVerificationSource !== 'gate_qr_scanner' && rawVerificationSource !== 'delegated_gate_scanner') {
        return res.status(403).json({
          success: false,
          code: 'SCANNER_REQUIRED',
          message: '⛔ নিরাপত্তা নীতি: অনুমোদিত গেট স্ক্যানার ছাড়া ড্যাশবোর্ড থেকে সরাসরি হাজিরা দেওয়া যাবে না।',
        });
      }

      const matchedAccount = accounts.find(
        (a: any) => a.id === staffId || (staffCode && a.staffCode === staffCode)
      );
      const verificationSource: 'gate_qr_scanner' | 'official_dashboard' | 'delegated_gate_scanner' =
        !isPrincipalOrDev
          ? 'delegated_gate_scanner'
          : rawVerificationSource === 'gate_qr_scanner'
          ? 'gate_qr_scanner'
          : 'official_dashboard';
      const resolvedAction: 'checkin' | 'checkout' = action === 'checkout' ? 'checkout' : 'checkin';
      const today = typeof requestedDate === 'string' && requestedDate.trim() ? requestedDate.trim() : getSchoolTodayDateStr();
      const nowTime = getSchoolTimeLabelBn();
      const nowMs = Date.now();
      const recordId = `${staffId}_${today}`;

      const list: any[] = Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
      let existingIdx = list.findIndex((r) => r.id === recordId);

      // Overnight shift support (e.g. নৈশ প্রহরী checks in last night and checks out this morning)
      if (existingIdx === -1 && resolvedAction === 'checkout') {
        const openOvernightIdx = list.findIndex(
          (r) =>
            r &&
            r.staffId === staffId &&
            !r.checkOutTime &&
            typeof r.checkInMs === 'number' &&
            nowMs - r.checkInMs > 0 &&
            nowMs - r.checkInMs <= 18 * 3600 * 1000
        );
        if (openOvernightIdx !== -1) {
          existingIdx = openOvernightIdx;
        }
      }

      let savedRecord: any;
      let nextList = [...list];

      if (existingIdx !== -1) {
        const prev = list[existingIdx];
        const effectiveCheckInMs =
          typeof prev.checkInMs === 'number' && prev.checkInMs > 0 ? prev.checkInMs : nowMs;
        const nextWorkedMinutes =
          resolvedAction === 'checkout'
            ? Math.max(0, Math.round((nowMs - effectiveCheckInMs) / 60000))
            : prev.workedMinutes;
        const nextWorkedDurationBn =
          resolvedAction === 'checkout'
            ? formatDurationBnServer(nextWorkedMinutes || 0)
            : prev.workedDurationBn;

        savedRecord = {
          ...prev,
          staffCode: staffCode || matchedAccount?.staffCode || prev.staffCode || '',
          staffNameBn: staffNameBn || matchedAccount?.nameBn || prev.staffNameBn || 'এমপ্লয়ী',
          designationBn: normalizeStaffDesignation(
            designationBn || matchedAccount?.designationBn || prev.designationBn || 'শিক্ষক'
          ),
          checkInTime: prev.checkInTime || nowTime,
          checkInMs: effectiveCheckInMs,
          ...(resolvedAction === 'checkout'
            ? {
                checkOutTime: nowTime,
                checkOutMs: nowMs,
                workedMinutes: nextWorkedMinutes,
                workedDurationBn: nextWorkedDurationBn,
              }
            : {}),
          action: resolvedAction,
          note: note ?? prev.note ?? '',
          verificationSource,
          verifiedByAccountId: callerAccount.id,
          verifiedByNameBn: callerAccount.nameBn,
          serverTimestamp: nowMs,
        };
        nextList[existingIdx] = savedRecord;
      } else {
        savedRecord = {
          id: recordId,
          staffId,
          staffCode: staffCode || matchedAccount?.staffCode || '',
          staffNameBn: staffNameBn || matchedAccount?.nameBn || 'এমপ্লয়ী',
          designationBn: normalizeStaffDesignation(
            designationBn || matchedAccount?.designationBn || 'শিক্ষক'
          ),
          date: today,
          checkInTime: nowTime,
          checkInMs: nowMs,
          ...(resolvedAction === 'checkout'
            ? {
                checkOutTime: nowTime,
                checkOutMs: nowMs,
                workedMinutes: 0,
                workedDurationBn: formatDurationBnServer(0),
              }
            : {}),
          action: resolvedAction,
          status: 'present',
          note: note || '',
          verificationSource,
          verifiedByAccountId: callerAccount.id,
          verifiedByNameBn: callerAccount.nameBn,
          serverTimestamp: nowMs,
        };
        nextList = [savedRecord, ...nextList];
      }

      saveDatabaseToFile({
        ...(memoryDb || {}),
        staffAttendance: nextList.slice(0, 500),
        _lastUpdated: new Date().toISOString(),
      });

      const summary = computeStaffAttendanceSummary(accounts, nextList, today);
      broadcastStaffAttendanceEvent(savedRecord, resolvedAction, summary);

      return res.json({
        success: true,
        record: savedRecord,
        staffAttendance: nextList.slice(0, 500),
        summary,
        serverTime: nowMs,
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Attendance error' });
    }
  });

  // POST Staff Leave Requests (submit, review/approve/reject, or cancel pending)
  app.post('/api/staff/leaves', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { type, payload } = req.body || {};
      const leaves: any[] = Array.isArray(memoryDb?.staffLeaves) ? memoryDb.staffLeaves : [];

      if (type === 'submit_leave') {
        if (!payload?.staffId || !payload?.startDate || !payload?.endDate || !payload?.reason) {
          return res.status(400).json({ success: false, message: 'ছুটির তারিখ ও কারণ আবশ্যক।' });
        }
        const startMs = Date.parse(`${payload.startDate}T00:00:00Z`);
        const endMs = Date.parse(`${payload.endDate}T00:00:00Z`);
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
          return res
            .status(400)
            .json({ success: false, message: 'শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা পরের হতে হবে।' });
        }
        const daysCount = Math.min(60, Math.floor((endMs - startMs) / 86400000) + 1);
        const nowIso = new Date().toISOString();
        const leaveObj = {
          id: payload.id || `leave_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          staffId: String(payload.staffId),
          staffCode: payload.staffCode ? String(payload.staffCode) : '',
          staffNameBn: String(payload.staffNameBn || 'এমপ্লয়ী'),
          designationBn: normalizeStaffDesignation(payload.designationBn),
          startDate: String(payload.startDate),
          endDate: String(payload.endDate),
          daysCount,
          leaveType: ['casual', 'sick', 'earned', 'emergency'].includes(payload.leaveType)
            ? payload.leaveType
            : 'casual',
          reason: String(payload.reason).trim().slice(0, 500),
          status: 'pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const nextLeaves = [leaveObj, ...leaves].slice(0, 500);
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffLeaves: nextLeaves,
          _lastUpdated: nowIso,
        });
        broadcastStaffLeavesEvent(nextLeaves, 'submitted', leaveObj);
        return res.json({ success: true, leave: leaveObj, staffLeaves: nextLeaves });
      }

      if (type === 'review_leave') {
        const { leaveId, status, reviewedBy, reviewNote } = payload || {};
        if (!leaveId || !['approved', 'rejected'].includes(status)) {
          return res.status(400).json({ success: false, message: 'বৈধ leaveId ও status দিন।' });
        }
        const cleanNote =
          typeof reviewNote === 'string' && reviewNote.trim()
            ? reviewNote.trim().slice(0, 500)
            : undefined;
        const nowIso = new Date().toISOString();
        let updatedLeave: any = null;
        const nextLeaves = leaves.map((l) => {
          if (l.id === leaveId) {
            updatedLeave = {
              ...l,
              status,
              reviewedBy: reviewedBy || 'প্রিন্সিপাল',
              ...(cleanNote ? { reviewNote: cleanNote } : { reviewNote: undefined }),
              updatedAt: nowIso,
            };
            return updatedLeave;
          }
          return l;
        });
        if (!updatedLeave) {
          return res.status(404).json({ success: false, message: 'ছুটির আবেদন পাওয়া যায়নি।' });
        }
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffLeaves: nextLeaves,
          _lastUpdated: nowIso,
        });
        broadcastStaffLeavesEvent(nextLeaves, status, updatedLeave);
        return res.json({ success: true, leave: updatedLeave, staffLeaves: nextLeaves });
      }

      if (type === 'cancel_leave') {
        const { leaveId, staffId } = payload || {};
        if (!leaveId) {
          return res.status(400).json({ success: false, message: 'leaveId আবশ্যক।' });
        }
        const target = leaves.find((l) => l.id === leaveId);
        if (!target) {
          return res.status(404).json({ success: false, message: 'ছুটির আবেদন পাওয়া যায়নি।' });
        }
        if (staffId && target.staffId !== String(staffId)) {
          return res.status(403).json({ success: false, message: 'অন্য স্টাফের আবেদন প্রত্যাহার করা যাবে না।' });
        }
        if (target.status !== 'pending') {
          return res
            .status(400)
            .json({ success: false, message: 'ইতিমধ্যে পর্যালোচিত ছুটির আবেদন প্রত্যাহার করা যাবে না।' });
        }
        const nowIso = new Date().toISOString();
        const nextLeaves = leaves.filter((l) => l.id !== leaveId);
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffLeaves: nextLeaves,
          _lastUpdated: nowIso,
        });
        broadcastStaffLeavesEvent(nextLeaves, 'cancelled', target);
        return res.json({ success: true, leaveId, staffLeaves: nextLeaves });
      }

      return res.status(400).json({ success: false, message: 'Unknown leave action' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Leave error' });
    }
  });

  // POST Management & Certificate Requisitions (authenticated staff/official submit & cancel; Principal-only review/approval)
  app.post('/api/staff/requisitions', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'STAFF_AUTH_REQUIRED',
          message: authCheck.message,
        });
      }
      const callerAccount = accounts.find((a: any) => a.id === authCheck.accountId);
      if (!callerAccount) {
        return res.status(401).json({
          success: false,
          code: 'STAFF_AUTH_REQUIRED',
          message: 'অ্যাকাউন্ট পাওয়া যায়নি।',
        });
      }
      const callerIsPrincipal =
        authCheck.role === 'official' &&
        (isPrincipalAccount(callerAccount) || isDeveloperOfficialAccount(callerAccount));

      const { type, payload } = req.body || {};
      const list: any[] = Array.isArray(memoryDb?.staffRequisitions) ? memoryDb.staffRequisitions : [];

      const validCertTypes = ['experience', 'service', 'character', 'partner_recognition'];
      const sanitizeCertDetails = (raw: any, existing?: any) => {
        if (!raw || typeof raw !== 'object') return existing;
        const certType = validCertTypes.includes(raw.certificateType)
          ? raw.certificateType
          : validCertTypes.includes(existing?.certificateType)
          ? existing.certificateType
          : 'experience';
        const cleanDate =
          typeof raw.issueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.issueDate.trim())
            ? raw.issueDate.trim()
            : existing?.issueDate;
        return {
          ...(existing || {}),
          certificateType: certType,
          ...(typeof raw.purposeBn === 'string' && raw.purposeBn.trim()
            ? { purposeBn: raw.purposeBn.trim().slice(0, 300) }
            : existing?.purposeBn
            ? { purposeBn: existing.purposeBn }
            : {}),
          ...(typeof raw.refNo === 'string' && raw.refNo.trim()
            ? { refNo: raw.refNo.trim().slice(0, 80) }
            : existing?.refNo
            ? { refNo: existing.refNo }
            : {}),
          ...(cleanDate ? { issueDate: cleanDate } : {}),
          ...(typeof raw.bodyText === 'string' && raw.bodyText.trim()
            ? { bodyText: raw.bodyText.trim().slice(0, 2200) }
            : existing?.bodyText
            ? { bodyText: existing.bodyText }
            : {}),
          includePhoto:
            typeof raw.includePhoto === 'boolean'
              ? raw.includePhoto
              : existing?.includePhoto !== false,
        };
      };

      if (type === 'submit_requisition') {
        if (!payload?.title || !payload?.description) {
          return res.status(400).json({ success: false, message: 'রিকুইজিশনের শিরোনাম ও বিবরণ আবশ্যক।' });
        }
        const requestedTargetId =
          callerIsPrincipal && typeof payload.requestedByStaffId === 'string' && payload.requestedByStaffId.trim()
            ? payload.requestedByStaffId.trim()
            : callerAccount.id;
        const targetStaff =
          accounts.find((a: any) => a.id === requestedTargetId && a.status !== 'pending') || callerAccount;

        if (!callerIsPrincipal && payload.requestedByStaffId && payload.requestedByStaffId !== callerAccount.id) {
          return res.status(403).json({
            success: false,
            code: 'OWNERSHIP_MISMATCH',
            message: 'অন্য স্টাফের নামে রিকুইজিশন জমা দেওয়া যাবে না।',
          });
        }

        const nowIso = new Date().toISOString();
        const validCategories = ['recruitment', 'purchase', 'maintenance', 'budget_other', 'certificate'];
        const category = validCategories.includes(payload.category) ? payload.category : 'purchase';
        const parsedCost = Number(payload.estimatedCost);

        const certDetails =
          category === 'certificate'
            ? sanitizeCertDetails(payload.certificateDetails, {
                certificateType: 'experience',
                includePhoto: true,
              })
            : undefined;
        // Strip any client-supplied approval metadata on submission
        if (certDetails) {
          delete certDetails.approvedAt;
          delete certDetails.approvedByPrincipalName;
          delete certDetails.approvedByStaffCode;
        }

        const reqObj = {
          id:
            typeof payload.id === 'string' && /^req_[a-zA-Z0-9_]{4,50}$/.test(payload.id)
              ? payload.id
              : `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          category,
          title: String(payload.title).trim().slice(0, 200),
          description: String(payload.description).trim().slice(0, 1000),
          ...(category !== 'certificate' && Number.isFinite(parsedCost) && parsedCost > 0
            ? { estimatedCost: Math.round(parsedCost) }
            : {}),
          urgency: payload.urgency === 'urgent' ? 'urgent' : 'normal',
          requestedByStaffId: targetStaff.id,
          requestedByNameBn: targetStaff.nameBn || String(payload.requestedByNameBn || 'স্টাফ'),
          requestedByDesignationBn: normalizeStaffDesignation(targetStaff.designationBn),
          requestedByStaffCode: targetStaff.staffCode || '',
          status: 'pending',
          ...(certDetails ? { certificateDetails: certDetails } : {}),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const nextList = [reqObj, ...list].slice(0, 500);
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffRequisitions: nextList,
          _lastUpdated: nowIso,
        });
        broadcastStaffRequisitionsEvent(nextList, 'submitted', reqObj);
        return res.json({ success: true, requisition: reqObj, staffRequisitions: nextList });
      }

      if (type === 'review_requisition') {
        if (!callerIsPrincipal) {
          return res.status(403).json({
            success: false,
            code: 'PRINCIPAL_ONLY',
            message:
              '⛔ নিরাপত্তা নীতি: কেবল অধ্যক্ষ (প্রিন্সিপাল) প্রত্যয়নপত্র ও প্রাতিষ্ঠানিক রিকুইজিশন অনুমোদন বা প্রত্যাখ্যান করতে পারেন।',
          });
        }
        const { requisitionId, status, reviewedByNameBn, reviewNote, certificateDetails } = payload || {};
        if (!requisitionId || !['approved', 'rejected'].includes(status)) {
          return res.status(400).json({ success: false, message: 'বৈধ requisitionId ও status দিন।' });
        }
        const cleanNote =
          typeof reviewNote === 'string' && reviewNote.trim()
            ? reviewNote.trim().slice(0, 500)
            : undefined;
        const nowIso = new Date().toISOString();
        const activePrincipal =
          accounts.find((a: any) => isPrincipalAccount(a) && a.status !== 'pending') || callerAccount;
        const principalCleanName =
          isPrincipalAccount(callerAccount)
            ? callerAccount.nameBn
            : (typeof reviewedByNameBn === 'string' && reviewedByNameBn.trim()
                ? reviewedByNameBn.replace(/\s*\([^)]*\)\s*$/, '').trim()
                : '') || activePrincipal.nameBn;

        let updatedReq: any = null;
        const nextList = list.map((item) => {
          if (item.id === requisitionId) {
            let nextCertDetails = item.certificateDetails;
            if (item.category === 'certificate') {
              nextCertDetails = sanitizeCertDetails(certificateDetails, item.certificateDetails || {});
              if (status === 'approved') {
                const staffRec = accounts.find((a: any) => a.id === item.requestedByStaffId);
                const todayDhaka = new Intl.DateTimeFormat('en-CA', {
                  timeZone: 'Asia/Dhaka',
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                }).format(new Date());
                const fallbackRef = `DLMA/CERT/${todayDhaka.slice(0, 4)}/${String(
                  staffRec?.staffCode || item.requestedByStaffCode || 'STAFF'
                ).replace(/[^A-Z0-9]/gi, '')}`;
                nextCertDetails = {
                  ...nextCertDetails,
                  refNo: nextCertDetails.refNo || fallbackRef,
                  issueDate: nextCertDetails.issueDate || todayDhaka,
                  approvedAt: nowIso,
                  approvedByPrincipalName: principalCleanName,
                  approvedByStaffCode: activePrincipal.staffCode || callerAccount.staffCode || '',
                };
              } else {
                delete nextCertDetails.approvedAt;
                delete nextCertDetails.approvedByPrincipalName;
                delete nextCertDetails.approvedByStaffCode;
              }
            }
            updatedReq = {
              ...item,
              status,
              reviewedByNameBn:
                typeof reviewedByNameBn === 'string' && reviewedByNameBn.trim()
                  ? reviewedByNameBn.trim().slice(0, 120)
                  : `${principalCleanName} (প্রিন্সিপাল)`,
              ...(cleanNote ? { reviewNote: cleanNote } : { reviewNote: undefined }),
              ...(nextCertDetails ? { certificateDetails: nextCertDetails } : {}),
              updatedAt: nowIso,
            };
            return updatedReq;
          }
          return item;
        });
        if (!updatedReq) {
          return res.status(404).json({ success: false, message: 'রিকুইজিশন পাওয়া যায়নি।' });
        }
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffRequisitions: nextList,
          _lastUpdated: nowIso,
        });
        broadcastStaffRequisitionsEvent(nextList, status, updatedReq);
        return res.json({ success: true, requisition: updatedReq, staffRequisitions: nextList });
      }

      if (type === 'cancel_requisition') {
        const { requisitionId } = payload || {};
        if (!requisitionId) {
          return res.status(400).json({ success: false, message: 'requisitionId আবশ্যক।' });
        }
        const target = list.find((r) => r.id === requisitionId);
        if (!target) {
          return res.status(404).json({ success: false, message: 'রিকুইজিশন পাওয়া যায়নি।' });
        }
        if (target.requestedByStaffId !== callerAccount.id && !callerIsPrincipal) {
          return res.status(403).json({
            success: false,
            message: 'অন্যের রিকুইজিশন বাতিল করা যাবে না।',
          });
        }
        if (target.status !== 'pending') {
          return res.status(400).json({ success: false, message: 'পর্যালোচিত রিকুইজিশন প্রত্যাহার করা যাবে না।' });
        }
        const nowIso = new Date().toISOString();
        const nextList = list.filter((r) => r.id !== requisitionId);
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffRequisitions: nextList,
          _lastUpdated: nowIso,
        });
        broadcastStaffRequisitionsEvent(nextList, 'cancelled', target);
        return res.json({ success: true, requisitionId, staffRequisitions: nextList });
      }

      return res.status(400).json({ success: false, message: 'Unknown requisition action' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Requisition error' });
    }
  });

  // Teacher-to-Developer Result & Merit Correction Comments (persisted in school_database.json)
  app.get('/api/result-review-comments', (req, res) => {
    try {
      const db = memoryDb || loadDatabaseFromFile() || {};
      const list: any[] = Array.isArray(db.resultReviewComments) ? db.resultReviewComments : [];
      const scopeFilter = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';
      const classFilter = typeof req.query.classId === 'string' ? req.query.classId.trim() : '';
      const filtered = list
        .filter((item) => {
          if (!item || typeof item !== 'object') return false;
          if (scopeFilter && item.scope !== scopeFilter) return false;
          if (classFilter && item.classId && item.classId !== classFilter) return false;
          return true;
        })
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      return res.json({ success: true, comments: filtered });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Comments load error' });
    }
  });

  app.post('/api/result-review-comments', (req, res) => {
    try {
      const body = req.body || {};
      const commentText = typeof body.comment === 'string' ? body.comment.trim().slice(0, 800) : '';
      if (!commentText) {
        return res.status(400).json({ success: false, message: 'মন্তব্যের লেখা খালি রাখা যাবে না।' });
      }
      const allowedScopes = new Set(['final_merit_slip', 'notice_board_result', 'general_result']);
      const scope = allowedScopes.has(body.scope) ? body.scope : 'final_merit_slip';
      const nowIso = new Date().toISOString();
      const db = memoryDb || loadDatabaseFromFile() || {};
      const list: any[] = Array.isArray(db.resultReviewComments) ? db.resultReviewComments : [];
      const newItem = {
        id: `rrc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        scope,
        classId: typeof body.classId === 'string' ? body.classId.trim().slice(0, 64) : '',
        classNameBn: typeof body.classNameBn === 'string' ? body.classNameBn.trim().slice(0, 80) : '',
        academicYear: typeof body.academicYear === 'string' ? body.academicYear.trim().slice(0, 32) : '',
        studentId: typeof body.studentId === 'string' ? body.studentId.trim().slice(0, 80) : '',
        studentNameBn: typeof body.studentNameBn === 'string' ? body.studentNameBn.trim().slice(0, 120) : '',
        roll: typeof body.roll === 'string' ? body.roll.trim().slice(0, 24) : '',
        comment: commentText,
        authorNameBn: typeof body.authorNameBn === 'string' && body.authorNameBn.trim()
          ? body.authorNameBn.trim().slice(0, 100)
          : 'শিক্ষক',
        authorRole: typeof body.authorRole === 'string' ? body.authorRole.trim().slice(0, 40) : 'employee',
        authorDesignationBn: typeof body.authorDesignationBn === 'string'
          ? body.authorDesignationBn.trim().slice(0, 80)
          : 'শিক্ষক',
        status: 'open',
        createdAt: nowIso,
      };
      const nextList = [newItem, ...list].slice(0, 500);
      saveDatabaseToFile({
        ...(memoryDb || db),
        resultReviewComments: nextList,
        _lastUpdated: nowIso,
      });
      return res.json({ success: true, comment: newItem, comments: nextList });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Comment save error' });
    }
  });

  app.patch('/api/result-review-comments/:id', (req, res) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const body = req.body || {};
      const nextStatus = body.status === 'resolved' ? 'resolved' : 'open';
      const reply = typeof body.developerReply === 'string' ? body.developerReply.trim().slice(0, 400) : undefined;
      const nowIso = new Date().toISOString();
      const db = memoryDb || loadDatabaseFromFile() || {};
      const list: any[] = Array.isArray(db.resultReviewComments) ? db.resultReviewComments : [];
      let updated: any = null;
      const nextList = list.map((item) => {
        if (item?.id !== targetId) return item;
        updated = {
          ...item,
          status: nextStatus,
          ...(reply !== undefined ? { developerReply: reply, repliedAt: nowIso } : {}),
        };
        return updated;
      });
      if (!updated) {
        return res.status(404).json({ success: false, message: 'মন্তব্যটি পাওয়া যায়নি।' });
      }
      saveDatabaseToFile({
        ...(memoryDb || db),
        resultReviewComments: nextList,
        _lastUpdated: nowIso,
      });
      return res.json({ success: true, comment: updated });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Comment update error' });
    }
  });

  app.delete('/api/result-review-comments/:id', (req, res) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const nowIso = new Date().toISOString();
      const db = memoryDb || loadDatabaseFromFile() || {};
      const list: any[] = Array.isArray(db.resultReviewComments) ? db.resultReviewComments : [];
      const nextList = list.filter((item) => item?.id !== targetId);
      saveDatabaseToFile({
        ...(memoryDb || db),
        resultReviewComments: nextList,
        _lastUpdated: nowIso,
      });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Comment delete error' });
    }
  });

  // POST Staff Daily Category Activity Log
  app.post('/api/staff/activities', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { type, payload } = req.body || {};
      const activities: any[] = Array.isArray(memoryDb?.staffActivities) ? memoryDb.staffActivities : [];

      if (type === 'add_activity') {
        if (!payload?.staffId || !payload?.title) {
          return res.status(400).json({ success: false, message: 'কার্যক্রমের শিরোনাম আবশ্যক।' });
        }
        const nowIso = new Date().toISOString();
        const actObj = {
          id: payload.id || `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          staffId: String(payload.staffId),
          staffNameBn: String(payload.staffNameBn || 'এমপ্লয়ী'),
          designationBn: normalizeStaffDesignation(payload.designationBn),
          categoryKey: resolveStaffCategoryKey(
            { categoryKey: payload.categoryKey, designationBn: payload.designationBn, role: 'employee' },
            payload.designationBn
          ),
          date: payload.date || getSchoolTodayDateStr(),
          title: String(payload.title).trim(),
          details: payload.details ? String(payload.details).trim() : '',
          timestamp: payload.timestamp || nowIso,
        };
        const nextActivities = [actObj, ...activities].slice(0, 800);
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffActivities: nextActivities,
          _lastUpdated: nowIso,
        });
        return res.json({ success: true, activity: actObj, staffActivities: nextActivities });
      }

      if (type === 'delete_activity') {
        const nextActivities = activities.filter((a) => a.id !== payload?.activityId);
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffActivities: nextActivities,
          _lastUpdated: new Date().toISOString(),
        });
        return res.json({ success: true, staffActivities: nextActivities });
      }

      return res.status(400).json({ success: false, message: 'Unknown activity action' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Activity error' });
    }
  });

  // POST Persist Class-wise Daily Student Attendance immediately & broadcast to real-time dashboards
  app.post('/api/attendance/daily', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accountsAtt = ensureStarterStaffAccounts(memoryDb);
      if (req.headers.authorization) {
        const authCheck = verifyStaffSessionToken(req, accountsAtt);
        if (authCheck.ok && authCheck.isTeacherReadOnly) {
          return res.status(403).json({
            success: false,
            code: 'TEACHER_READ_ONLY_MODE',
            message: TEACHER_READ_ONLY_MESSAGE,
          });
        }
      }
      const devLockAtt = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsAtt);
      if (devLockAtt.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockAtt.message,
        });
      }
      const record = req.body?.record;
      if (!record || !record.id || !record.classId || !record.date) {
        return res.status(400).json({ success: false, message: 'Valid DailyAttendanceRecord required' });
      }
      const savedRecord = {
        ...record,
        updatedAt: record.updatedAt || new Date().toISOString(),
      };
      const currentAttendance: Record<string, any> =
        memoryDb?.attendanceRecords && typeof memoryDb.attendanceRecords === 'object'
          ? { ...memoryDb.attendanceRecords }
          : {};
      currentAttendance[savedRecord.id] = savedRecord;

      saveDatabaseToFile({
        ...(memoryDb || {}),
        attendanceRecords: currentAttendance,
        _lastUpdated: new Date().toISOString(),
      });

      broadcastAttendanceUpdateEvent(savedRecord);

      return res.json({
        success: true,
        record: savedRecord,
        serverTime: Date.now(),
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Daily attendance save error' });
    }
  });

  // POST Atomic Multi-Device Mark Entry Save & Real-Time Broadcast
  app.post(['/api/marks/save', '/api/marks/save/'], (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'STAFF_AUTH_REQUIRED',
          message: authCheck.message,
        });
      }
      if (authCheck.isTeacherReadOnly) {
        return res.status(403).json({
          success: false,
          code: 'TEACHER_READ_ONLY_MODE',
          message: TEACHER_READ_ONLY_MESSAGE,
        });
      }
      const devLockMarks = isDeveloperConfirmLockedForRequest(req, memoryDb, accounts);
      if (devLockMarks.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockMarks.message,
        });
      }

      const rawBody = req.body;
      let updatesRaw: any[] | null = Array.isArray(rawBody)
        ? rawBody
        : Array.isArray(rawBody?.updates)
        ? rawBody.updates
        : Array.isArray(rawBody?.entries)
        ? rawBody.entries
        : null;
      if (!updatesRaw && rawBody?.records && typeof rawBody.records === 'object' && !Array.isArray(rawBody.records)) {
        updatesRaw = [];
        for (const rec of Object.values(rawBody.records) as any[]) {
          if (!rec || typeof rec !== 'object') continue;
          const baseMarks = rec.marks && typeof rec.marks === 'object' ? rec.marks : {};
          for (const [subId, m] of Object.entries(baseMarks)) {
            updatesRaw.push({
              studentId: rec.studentId,
              examId: rec.examId,
              academicYear: rec.academicYear,
              classId: rec.classId,
              section: rec.section,
              subjectId: subId,
              markData: m,
            });
          }
          if (rec.workingDays !== undefined || rec.attendance !== undefined || typeof rec.teacherRemarks === 'string') {
            updatesRaw.push({
              studentId: rec.studentId,
              examId: rec.examId,
              academicYear: rec.academicYear,
              classId: rec.classId,
              section: rec.section,
              meta: {
                workingDays: rec.workingDays,
                attendance: rec.attendance,
                teacherRemarks: rec.teacherRemarks,
                metaUpdatedAt: rec.metaUpdatedAt || rec.updatedAt,
              },
            });
          }
        }
      }
      if (!Array.isArray(updatesRaw) || updatesRaw.length === 0) {
        return res.status(400).json({
          success: false,
          code: 'EMPTY_UPDATES',
          message: 'কমপক্ষে একটি নম্বরের আপডেট প্রয়োজন।',
        });
      }
      if (updatesRaw.length > 2500) {
        return res.status(400).json({
          success: false,
          code: 'BATCH_LIMIT_EXCEEDED',
          message: 'একবারে সর্বোচ্চ ২৫০০টি এন্ট্রি পাঠানো যাবে।',
        });
      }

      const actor = accounts.find((a: any) => a && a.id === authCheck.accountId);
      const updatedBy = actor?.nameBn || (authCheck.role === 'official' ? 'অফিসিয়াল অ্যাডমিন' : 'শিক্ষক');
      const senderClientId =
        typeof req.body?.senderClientId === 'string'
          ? req.body.senderClientId.trim().slice(0, 64)
          : '';

      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const studentLookupMap = new Map<string, any>();
      for (const st of studentsList) {
        if (st && st.id) studentLookupMap.set(String(st.id).trim(), st);
      }
      const examTermsList: any[] = Array.isArray(memoryDb?.examTerms) ? memoryDb.examTerms : [];
      const defaultYearStr =
        normalizeAcademicYearKey(memoryDb?.schoolInfo?.academicYear || '২০২৬') || '২০২৬';
      const strTrim = (val: any): string =>
        typeof val === 'string' || typeof val === 'number' ? String(val).trim() : '';
      const parseNumMark = (val: any): number | null | undefined => {
        if (val === undefined) return undefined;
        if (val === null || val === '') return null;
        const normalized = normalizeDigitsServer(String(val)).trim();
        if (!normalized) return null;
        const n = Number(normalized);
        return Number.isFinite(n) ? n : null;
      };

      const resolveDeltaFields = (item: any) => {
        let studentId = strTrim(item.studentId);
        let examId = strTrim(item.examId);
        let academicYear = strTrim(item.academicYear);
        let classId = strTrim(item.classId);
        let section = strTrim(item.section);
        let subjectId = strTrim(item.subjectId);

        const rawKey = strTrim(item.key);
        const keyParts = rawKey.includes('::') ? rawKey.split('::') : [];
        const rawRecId = strTrim(item.recordId) || keyParts[0] || '';
        if (!subjectId && keyParts[1] && keyParts[1] !== '__meta__') {
          subjectId = keyParts[1].trim();
        }
        if (rawRecId && (!studentId || !examId || !academicYear)) {
          const knownExam = examTermsList.find(
            (t: any) => t?.id && rawRecId.includes(`_${String(t.id).trim()}_`)
          );
          if (knownExam) {
            const token = `_${String(knownExam.id).trim()}_`;
            const idx = rawRecId.indexOf(token);
            if (!studentId) studentId = rawRecId.slice(0, idx).trim();
            if (!examId) examId = String(knownExam.id).trim();
            if (!academicYear) academicYear = rawRecId.slice(idx + token.length).trim();
          } else {
            const parts = rawRecId.split('_');
            if (parts.length >= 3) {
              if (!academicYear) academicYear = parts[parts.length - 1].trim();
              if (!examId) examId = parts[parts.length - 2].trim();
              if (!studentId) studentId = parts.slice(0, parts.length - 2).join('_').trim();
            }
          }
        }
        academicYear = normalizeAcademicYearKey(academicYear) || defaultYearStr;
        const matchedStu = studentId ? studentLookupMap.get(studentId) : null;
        if (!classId && matchedStu?.classId) classId = strTrim(matchedStu.classId);
        if (!section && matchedStu?.section) section = strTrim(matchedStu.section);
        return { studentId, examId, academicYear, classId, section, subjectId };
      };

      const currentExamRecords: Record<string, any> =
        memoryDb?.examRecords &&
        typeof memoryDb.examRecords === 'object' &&
        !Array.isArray(memoryDb.examRecords)
          ? { ...memoryDb.examRecords }
          : {};

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const changedRecords: Record<string, any> = {};
      const touchedGroupMap = new Map<
        string,
        { examId: string; academicYear: string; classId: string; section: string; subjectId: string }
      >();
      let appliedCount = 0;
      let rejectedCount = 0;

      for (const item of updatesRaw) {
        if (!item || typeof item !== 'object') {
          rejectedCount++;
          continue;
        }
        const { studentId, examId, academicYear, classId, section, subjectId } = resolveDeltaFields(item);
        if (!studentId || !examId || !academicYear || !classId) {
          rejectedCount++;
          continue;
        }

        const recordId = `${studentId}_${examId}_${academicYear}`;
        const prevRec = changedRecords[recordId] || currentExamRecords[recordId] || {
          id: recordId,
          studentId,
          examId,
          academicYear,
          classId,
          section,
          marks: {},
          teacherRemarks: '',
        };

        const clsObj = classesList.find((c: any) => c && c.id === classId);
        const subjectsList: any[] = Array.isArray(clsObj?.defaultSubjects) ? clsObj.defaultSubjects : [];

        let nextMarks = { ...(prevRec.marks && typeof prevRec.marks === 'object' ? prevRec.marks : {}) };
        let recChanged = false;
        const markPayload =
          item.markData && typeof item.markData === 'object'
            ? item.markData
            : item.marks && typeof item.marks === 'object'
            ? item.marks
            : null;

        if (subjectId && markPayload) {
          const subjectObj = subjectsList.find((s: any) => s && s.id === subjectId) || null;
          const prevSubMark = nextMarks[subjectId];
          const incomingTsMs = Math.min(nowMs + 5000, parseSyncTimestampMs(markPayload.updatedAt) || nowMs);
          const existingTsMs = parseSyncTimestampMs(prevSubMark?.updatedAt);

          if (existingTsMs === 0 || incomingTsMs >= existingTsMs) {
            const parsedExam = parseNumMark(
              markPayload.examMarks !== undefined ? markPayload.examMarks : markPayload.obtainedMarks
            );
            const parsedMonthly = parseNumMark(markPayload.monthlyMarks20);
            const resolvedExam = parsedExam !== undefined ? parsedExam : prevSubMark?.examMarks ?? null;
            const resolvedMonthly = parsedMonthly !== undefined ? parsedMonthly : prevSubMark?.monthlyMarks20 ?? null;

            const normalizedSubMark = normalizeAndComputeSubjectMark({
              subjectId,
              examMarks: resolvedExam,
              monthlyMarks20: resolvedMonthly,
              subject: subjectObj,
              updatedAt: new Date(incomingTsMs).toISOString(),
              updatedBy,
            });
            nextMarks[subjectId] = normalizedSubMark;
            recChanged = true;
          }
        }

        let nextWorkingDays = prevRec.workingDays;
        let nextAttendance = prevRec.attendance;
        let nextRemarks = prevRec.teacherRemarks ?? '';
        let nextMetaUpdatedAt = prevRec.metaUpdatedAt;

        if (item.meta && typeof item.meta === 'object') {
          const incomingMetaTsMs = Math.min(nowMs + 5000, parseSyncTimestampMs(item.meta.metaUpdatedAt) || nowMs);
          const existingMetaTsMs = parseSyncTimestampMs(prevRec.metaUpdatedAt);
          if (existingMetaTsMs === 0 || incomingMetaTsMs >= existingMetaTsMs) {
            const parsedWorking = parseNumMark(item.meta.workingDays);
            if (parsedWorking !== undefined && parsedWorking !== null) {
              nextWorkingDays = Math.min(366, Math.max(0, Math.round(parsedWorking)));
              recChanged = true;
            }
            const parsedAtt = parseNumMark(item.meta.attendance);
            if (parsedAtt !== undefined && parsedAtt !== null) {
              nextAttendance = Math.min(366, Math.max(0, Math.round(parsedAtt)));
              recChanged = true;
            }
            if (typeof item.meta.teacherRemarks === 'string') {
              nextRemarks = item.meta.teacherRemarks.slice(0, 500);
              recChanged = true;
            }
            nextMetaUpdatedAt = new Date(incomingMetaTsMs).toISOString();
          }
        }

        const candidateRec = {
          ...prevRec,
          id: recordId,
          studentId,
          examId,
          academicYear,
          classId,
          section: section || prevRec.section || '',
          marks: nextMarks,
          ...(nextWorkingDays !== undefined ? { workingDays: nextWorkingDays } : {}),
          ...(nextAttendance !== undefined ? { attendance: nextAttendance } : {}),
          teacherRemarks: nextRemarks,
          ...(nextMetaUpdatedAt ? { metaUpdatedAt: nextMetaUpdatedAt } : {}),
          updatedAt: nowIso,
          updatedBy,
        };

        const mergedRec = mergeStudentExamRecord(currentExamRecords[recordId], candidateRec) || candidateRec;
        currentExamRecords[recordId] = mergedRec;
        changedRecords[recordId] = mergedRec;
        if (recChanged) {
          appliedCount++;
        }
        if (subjectId) {
          const subKey = buildMarkSubmissionId({ examId, academicYear, classId, section, subjectId });
          if (!touchedGroupMap.has(subKey)) {
            touchedGroupMap.set(subKey, { examId, academicYear, classId, section, subjectId });
          }
        }
      }

      if (Object.keys(changedRecords).length === 0) {
        return res.status(400).json({
          success: false,
          code: 'NO_VALID_RECORDS',
          rejectedCount,
          message: 'কোনো বৈধ নম্বর ডেটা পাওয়া যায়নি।',
        });
      }

      // Automatically track live subject mark-entry submissions for Principal approval & Admin visibility
      const existingSubmissions: Record<string, any> =
        memoryDb?.markEntrySubmissions &&
        typeof memoryDb.markEntrySubmissions === 'object' &&
        !Array.isArray(memoryDb.markEntrySubmissions)
          ? { ...memoryDb.markEntrySubmissions }
          : {};

      const changedSubmissions: Record<string, any> = {};
      for (const [subKey, grp] of touchedGroupMap.entries()) {
        const clsObj = classesList.find((c: any) => c && c.id === grp.classId);
        const subObj = Array.isArray(clsObj?.defaultSubjects)
          ? clsObj.defaultSubjects.find((s: any) => s && s.id === grp.subjectId)
          : null;
        const termObj = examTermsList.find((t: any) => t && t.id === grp.examId);
        const liveStats = computeLiveSubjectMarkStats({
          students: studentsList,
          examRecords: currentExamRecords,
          examId: grp.examId,
          academicYear: grp.academicYear,
          classId: grp.classId,
          section: grp.section,
          subjectId: grp.subjectId,
        });
        const prevSub = existingSubmissions[subKey];
        const nextSubmission = mergeMarkEntrySubmission(prevSub, {
          id: subKey,
          examId: grp.examId,
          academicYear: grp.academicYear,
          classId: grp.classId,
          section: grp.section,
          subjectId: grp.subjectId,
          subjectNameBn: subObj?.nameBn || prevSub?.subjectNameBn || grp.subjectId,
          classNameBn: clsObj?.nameBn || prevSub?.classNameBn || grp.classId,
          examNameBn: termObj?.nameBn || prevSub?.examNameBn || grp.examId,
          teacherStaffId: authCheck.accountId,
          teacherStaffCode: actor?.staffCode || prevSub?.teacherStaffCode || '',
          teacherNameBn: updatedBy,
          enteredCount: liveStats.enteredCount,
          totalStudents: liveStats.totalStudents,
          // Any mark modification resets approval back to pending_approval so unverified marks cannot be printed
          status: 'pending_approval',
          submittedAt: prevSub?.submittedAt || nowIso,
          updatedAt: nowIso,
          ...(prevSub?.teacherNote ? { teacherNote: prevSub.teacherNote } : {}),
        });
        existingSubmissions[subKey] = nextSubmission;
        changedSubmissions[subKey] = nextSubmission;
      }

      const savedOk = saveDatabaseToFile(
        {
          ...(memoryDb || {}),
          examRecords: currentExamRecords,
          markEntrySubmissions: existingSubmissions,
          _lastUpdated: nowIso,
          _marksLastUpdated: nowIso,
        },
        { skipBackup: true }
      );

      if (!savedOk) {
        return res.status(500).json({
          success: false,
          message: 'সার্ভারে নম্বর সংরক্ষণ করতে সমস্যা হয়েছে।',
        });
      }

      broadcastMarksUpdatedEvent(changedRecords, {
        updatedBy,
        senderClientId,
        markEntrySubmissions: changedSubmissions,
      });

      return res.json({
        success: true,
        savedCount: appliedCount || Object.keys(changedRecords).length,
        records: changedRecords,
        markEntrySubmissions: changedSubmissions,
        marksVersion: computeMarksVersionStamp(memoryDb),
        updatedBy,
        serverTime: Date.now(),
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      console.error('[Marks Save API] Error:', err);
      return res.status(500).json({
        success: false,
        message: err?.message || 'সার্ভারে নম্বর সংরক্ষণ করতে ত্রুটি হয়েছে।',
      });
    }
  });

  app.all(['/api/marks/save', '/api/marks/save/'], (req, res) => {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      success: false,
      code: 'METHOD_NOT_ALLOWED',
      expectedMethod: 'POST',
      receivedMethod: req.method,
      endpoint: req.originalUrl,
      message: `এই এন্ডপয়েন্টে কেবল POST মেথড অনুমোদিত (পাওয়া গেছে: ${req.method})।`,
    });
  });

  // Lightweight live sync endpoint for academic marks, approvals & merit slips (no base64 photos or logs bloat)
  app.get('/api/marks/sync', (_req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      const examRecords =
        memoryDb?.examRecords &&
        typeof memoryDb.examRecords === 'object' &&
        !Array.isArray(memoryDb.examRecords)
          ? memoryDb.examRecords
          : {};
      const markEntrySubmissions =
        memoryDb?.markEntrySubmissions &&
        typeof memoryDb.markEntrySubmissions === 'object' &&
        !Array.isArray(memoryDb.markEntrySubmissions)
          ? memoryDb.markEntrySubmissions
          : {};
      const finalMeritSlips =
        memoryDb?.finalMeritSlips &&
        typeof memoryDb.finalMeritSlips === 'object' &&
        !Array.isArray(memoryDb.finalMeritSlips)
          ? memoryDb.finalMeritSlips
          : {};
      return res.json({
        success: true,
        examRecords,
        markEntrySubmissions,
        finalMeritSlips,
        marksVersion: computeMarksVersionStamp(memoryDb),
        serverTime: Date.now(),
        serverInstanceId: SERVER_INSTANCE_ID,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'মার্কস সিঙ্ক ডেটা লোড করতে ত্রুটি হয়েছে।',
      });
    }
  });

  // Explicit Teacher Mark-Entry Submission for Principal Approval
  app.post('/api/marks/submission/submit', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'STAFF_AUTH_REQUIRED',
          message: authCheck.message,
        });
      }
      if (authCheck.isTeacherReadOnly) {
        return res.status(403).json({
          success: false,
          code: 'TEACHER_READ_ONLY_MODE',
          message: TEACHER_READ_ONLY_MESSAGE,
        });
      }
      const devLockSubmit = isDeveloperConfirmLockedForRequest(req, memoryDb, accounts);
      if (devLockSubmit.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockSubmit.message,
        });
      }

      const actor = accounts.find((a: any) => a && a.id === authCheck.accountId);
      const actorName = actor?.nameBn || (authCheck.role === 'official' ? 'অফিসিয়াল' : 'শিক্ষক');

      const examId = String(req.body?.examId || '').trim();
      const academicYear = String(req.body?.academicYear || '').trim();
      const classId = String(req.body?.classId || '').trim();
      const section = String(req.body?.section || '').trim();
      const subjectId = String(req.body?.subjectId || '').trim();
      const teacherNote =
        typeof req.body?.teacherNote === 'string' && req.body.teacherNote.trim()
          ? req.body.teacherNote.trim().slice(0, 400)
          : undefined;

      if (!examId || !academicYear || !classId || !subjectId) {
        return res.status(400).json({
          success: false,
          message: 'পরীক্ষা, শিক্ষাবর্ষ, শ্রেণি ও বিষয় নির্বাচন আবশ্যক।',
        });
      }

      const subKey = buildMarkSubmissionId({ examId, academicYear, classId, section, subjectId });
      const existingSubmissions: Record<string, any> =
        memoryDb?.markEntrySubmissions &&
        typeof memoryDb.markEntrySubmissions === 'object' &&
        !Array.isArray(memoryDb.markEntrySubmissions)
          ? { ...memoryDb.markEntrySubmissions }
          : {};
      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const examTermsList: any[] = Array.isArray(memoryDb?.examTerms) ? memoryDb.examTerms : [];
      const currentExamRecords: Record<string, any> =
        memoryDb?.examRecords && typeof memoryDb.examRecords === 'object' ? memoryDb.examRecords : {};

      const clsObj = classesList.find((c: any) => c && c.id === classId);
      const subObj = Array.isArray(clsObj?.defaultSubjects)
        ? clsObj.defaultSubjects.find((s: any) => s && s.id === subjectId)
        : null;
      const termObj = examTermsList.find((t: any) => t && t.id === examId);

      const liveStats = computeLiveSubjectMarkStats({
        students: studentsList,
        examRecords: currentExamRecords,
        examId,
        academicYear,
        classId,
        section,
        subjectId,
      });

      const nowIso = new Date().toISOString();
      const prevSub = existingSubmissions[subKey];
      const nextSub = mergeMarkEntrySubmission(prevSub, {
        id: subKey,
        examId,
        academicYear,
        classId,
        section,
        subjectId,
        subjectNameBn: subObj?.nameBn || prevSub?.subjectNameBn || subjectId,
        classNameBn: clsObj?.nameBn || prevSub?.classNameBn || classId,
        examNameBn: termObj?.nameBn || prevSub?.examNameBn || examId,
        teacherStaffId: authCheck.accountId,
        teacherStaffCode: actor?.staffCode || prevSub?.teacherStaffCode || '',
        teacherNameBn: actorName,
        enteredCount: liveStats.enteredCount,
        totalStudents: liveStats.totalStudents,
        status: 'pending_approval',
        submittedAt: nowIso,
        updatedAt: nowIso,
        ...(teacherNote ? { teacherNote } : {}),
      });

      existingSubmissions[subKey] = nextSub;
      const savedOk = saveDatabaseToFile({
        ...(memoryDb || {}),
        markEntrySubmissions: existingSubmissions,
        _lastUpdated: nowIso,
        _marksLastUpdated: nowIso,
      });

      if (!savedOk) {
        return res.status(500).json({ success: false, message: 'সার্ভারে সংরক্ষণ ব্যর্থ হয়েছে।' });
      }

      const delta = { [subKey]: nextSub };
      broadcastMarkSubmissionsUpdatedEvent(delta, 'submitted', { updatedBy: actorName });

      return res.json({
        success: true,
        submission: nextSub,
        markEntrySubmissions: delta,
        marksVersion: computeMarksVersionStamp(memoryDb),
        serverTime: Date.now(),
      });
    } catch (err: any) {
      console.error('[Marks Submission Submit Error]', err);
      return res.status(500).json({ success: false, message: err?.message || 'সার্ভার ত্রুটি।' });
    }
  });

  // Exclusive Principal Review (Approve / Disapprove) for Teacher Mark Entries
  app.post('/api/marks/submission/review', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'STAFF_AUTH_REQUIRED',
          message: authCheck.message,
        });
      }

      const callerAccount = accounts.find((a: any) => a && a.id === authCheck.accountId);
      if (!callerAccount || !isPrincipalAccount(callerAccount)) {
        return res.status(403).json({
          success: false,
          code: 'PRINCIPAL_ONLY',
          message:
            '⛔ নিরাপত্তা নীতি: কেবল অধ্যক্ষ (প্রিন্সিপাল) মহোদয় শিক্ষকদের মার্ক এন্ট্রি অনুমোদন (Approve) বা প্রত্যাখ্যান (Disapprove) করতে পারেন।',
        });
      }
      const devLockReview = isDeveloperConfirmLockedForRequest(req, memoryDb, accounts);
      if (devLockReview.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockReview.message,
        });
      }

      const status = req.body?.status;
      if (status !== 'approved' && status !== 'disapproved') {
        return res.status(400).json({
          success: false,
          message: 'বৈধ সিদ্ধান্ত (approved বা disapproved) নির্বাচন করুন।',
        });
      }

      const principalComment =
        typeof req.body?.principalComment === 'string' && req.body.principalComment.trim()
          ? req.body.principalComment.trim().slice(0, 500)
          : undefined;

      const itemsToReview: Array<{
        submissionId?: string;
        examId?: string;
        academicYear?: string;
        classId?: string;
        section?: string;
        subjectId?: string;
      }> = Array.isArray(req.body?.items) && req.body.items.length > 0
        ? req.body.items
        : [
            {
              submissionId: req.body?.submissionId,
              examId: req.body?.examId,
              academicYear: req.body?.academicYear,
              classId: req.body?.classId,
              section: req.body?.section,
              subjectId: req.body?.subjectId,
            },
          ];

      const existingSubmissions: Record<string, any> =
        memoryDb?.markEntrySubmissions &&
        typeof memoryDb.markEntrySubmissions === 'object' &&
        !Array.isArray(memoryDb.markEntrySubmissions)
          ? { ...memoryDb.markEntrySubmissions }
          : {};
      const classesList: any[] = Array.isArray(memoryDb?.classes) ? memoryDb.classes : [];
      const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
      const examTermsList: any[] = Array.isArray(memoryDb?.examTerms) ? memoryDb.examTerms : [];
      const currentExamRecords: Record<string, any> =
        memoryDb?.examRecords && typeof memoryDb.examRecords === 'object' ? memoryDb.examRecords : {};

      const nowIso = new Date().toISOString();
      const principalNameBn = `${callerAccount.nameBn || 'অধ্যক্ষ'} (প্রিন্সিপাল)`;
      const updatedMap: Record<string, any> = {};

      for (const rawItem of itemsToReview) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const explicitId = typeof rawItem.submissionId === 'string' ? rawItem.submissionId.trim() : '';
        const existing = explicitId ? existingSubmissions[explicitId] : undefined;

        const examId = String(rawItem.examId || existing?.examId || '').trim();
        const academicYear = String(rawItem.academicYear || existing?.academicYear || '').trim();
        const classId = String(rawItem.classId || existing?.classId || '').trim();
        const section = String(rawItem.section ?? existing?.section ?? '').trim();
        const subjectId = String(rawItem.subjectId || existing?.subjectId || '').trim();

        const targetId =
          explicitId ||
          (examId && academicYear && classId && subjectId
            ? buildMarkSubmissionId({ examId, academicYear, classId, section, subjectId })
            : '');

        if (!targetId) continue;

        const baseRec = existing || {
          id: targetId,
          examId,
          academicYear,
          classId,
          section,
          subjectId,
          teacherStaffId: '',
          teacherNameBn: 'শিক্ষক',
          submittedAt: nowIso,
        };

        const clsObj = classesList.find((c: any) => c && c.id === baseRec.classId);
        const subObj = Array.isArray(clsObj?.defaultSubjects)
          ? clsObj.defaultSubjects.find((s: any) => s && s.id === baseRec.subjectId)
          : null;
        const termObj = examTermsList.find((t: any) => t && t.id === baseRec.examId);
        const liveStats = computeLiveSubjectMarkStats({
          students: studentsList,
          examRecords: currentExamRecords,
          examId: baseRec.examId,
          academicYear: baseRec.academicYear,
          classId: baseRec.classId,
          section: baseRec.section,
          subjectId: baseRec.subjectId,
        });

        const reviewedSub = {
          ...baseRec,
          subjectNameBn: baseRec.subjectNameBn || subObj?.nameBn || baseRec.subjectId,
          classNameBn: baseRec.classNameBn || clsObj?.nameBn || baseRec.classId,
          examNameBn: baseRec.examNameBn || termObj?.nameBn || baseRec.examId,
          teacherNameBn: baseRec.teacherNameBn || liveStats.lastUpdatedBy || 'শিক্ষক',
          enteredCount: liveStats.enteredCount,
          totalStudents: liveStats.totalStudents,
          status,
          principalDecisionAt: nowIso,
          principalNameBn,
          principalStaffCode: callerAccount.staffCode || '',
          ...(principalComment ? { principalComment } : { principalComment: undefined }),
          updatedAt: nowIso,
        };

        existingSubmissions[targetId] = reviewedSub;
        updatedMap[targetId] = reviewedSub;
      }

      if (Object.keys(updatedMap).length === 0) {
        return res.status(400).json({
          success: false,
          message: 'অনুমোদনের জন্য কোনো বৈধ মার্ক এন্ট্রি রেকর্ড পাওয়া যায়নি।',
        });
      }

      const savedOk = saveDatabaseToFile({
        ...(memoryDb || {}),
        markEntrySubmissions: existingSubmissions,
        _lastUpdated: nowIso,
        _marksLastUpdated: nowIso,
      });

      if (!savedOk) {
        return res.status(500).json({ success: false, message: 'সার্ভারে সিদ্ধান্ত সংরক্ষণ ব্যর্থ হয়েছে।' });
      }

      broadcastMarkSubmissionsUpdatedEvent(updatedMap, status, {
        updatedBy: principalNameBn,
      });

      return res.json({
        success: true,
        status,
        markEntrySubmissions: updatedMap,
        reviewedCount: Object.keys(updatedMap).length,
        marksVersion: computeMarksVersionStamp(memoryDb),
        serverTime: Date.now(),
      });
    } catch (err: any) {
      console.error('[Marks Submission Review Error]', err);
      return res.status(500).json({
        success: false,
        message: err?.message || 'অনুমোদন প্রক্রিয়ায় সার্ভার ত্রুটি হয়েছে।',
      });
    }
  });

  // POST Persist Classroom Jadur Kagoj, Lesson Evaluation, Target Flag, or Student Development Scale immediately & broadcast
  app.post('/api/student-tracking/action', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      // Daily 4-point classroom checklist & positive student tracking remain ALWAYS enabled for classroom teachers
      // even when core marks/data are locked in read-only mode.
      const { dailyEntry, event, profile, handwritingAssessment, studentId } = req.body || {};
      if (!dailyEntry && !event && !profile && !handwritingAssessment) {
        return res.status(400).json({ success: false, message: 'At least one student tracking payload is required' });
      }

      const nextDailyTrackers: Record<string, any> =
        memoryDb?.studentDailyTrackers && typeof memoryDb.studentDailyTrackers === 'object'
          ? { ...memoryDb.studentDailyTrackers }
          : {};
      let savedDailyEntry: any = null;
      if (dailyEntry && typeof dailyEntry === 'object' && dailyEntry.key) {
        const prev = nextDailyTrackers[dailyEntry.key] || {};
        savedDailyEntry = {
          ...prev,
          ...dailyEntry,
          updatedAt: dailyEntry.updatedAt || new Date().toISOString(),
        };
        nextDailyTrackers[dailyEntry.key] = savedDailyEntry;
      }

      const nextDevProfiles: Record<string, any> =
        memoryDb?.studentDevelopmentProfiles && typeof memoryDb.studentDevelopmentProfiles === 'object'
          ? { ...memoryDb.studentDevelopmentProfiles }
          : {};
      let savedProfile: any = null;
      if (profile && typeof profile === 'object' && profile.studentId) {
        const prev = nextDevProfiles[profile.studentId] || {};
        savedProfile = {
          ...prev,
          ...profile,
          updatedAt: profile.updatedAt || new Date().toISOString(),
        };
        nextDevProfiles[profile.studentId] = savedProfile;
      }

      const existingEvents: any[] = Array.isArray(memoryDb?.studentTrackingEvents)
        ? [...memoryDb.studentTrackingEvents]
        : [];
      let savedEvent: any = null;
      if (event && typeof event === 'object' && event.id) {
        savedEvent = {
          ...event,
          createdAt: event.createdAt || new Date().toISOString(),
        };
        const filtered = existingEvents.filter((e) => e && e.id !== savedEvent.id);
        filtered.unshift(savedEvent);
        existingEvents.splice(0, existingEvents.length, ...filtered.slice(0, 2500));
      }

      const nextHandwriting: Record<string, any> =
        memoryDb?.handwritingAssessments && typeof memoryDb.handwritingAssessments === 'object'
          ? { ...memoryDb.handwritingAssessments }
          : {};
      let savedHandwriting: any = null;
      if (handwritingAssessment && typeof handwritingAssessment === 'object' && handwritingAssessment.studentId) {
        savedHandwriting = {
          ...handwritingAssessment,
          updatedAt: handwritingAssessment.updatedAt || new Date().toISOString(),
        };
        nextHandwriting[handwritingAssessment.studentId] = savedHandwriting;
      }

      saveDatabaseToFile({
        ...(memoryDb || {}),
        studentDailyTrackers: nextDailyTrackers,
        studentDevelopmentProfiles: nextDevProfiles,
        studentTrackingEvents: existingEvents,
        handwritingAssessments: nextHandwriting,
        _lastUpdated: new Date().toISOString(),
      });

      const resolvedStudentId =
        studentId ||
        savedDailyEntry?.studentId ||
        savedProfile?.studentId ||
        savedEvent?.studentId ||
        savedHandwriting?.studentId;

      broadcastStudentTrackingEvent({
        dailyEntry: savedDailyEntry,
        event: savedEvent,
        profile: savedProfile,
        handwritingAssessment: savedHandwriting,
        studentId: resolvedStudentId,
      });

      return res.json({
        success: true,
        dailyEntry: savedDailyEntry,
        event: savedEvent,
        profile: savedProfile,
        handwritingAssessment: savedHandwriting,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Student tracking action error' });
    }
  });

  // POST Persist Daily Class Diary (প্রতিদিনের ডাইরী) for chronological display on Guardian Roadmap
  app.post('/api/daily-diary/save', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const raw = req.body?.diary || req.body;
      if (!raw || typeof raw !== 'object' || !raw.date || !raw.classId) {
        return res.status(400).json({
          success: false,
          message: 'তারিখ ও শ্রেণি উল্লেখ করে ডাইরী সংরক্ষণ করুন।',
        });
      }
      const dateStr = String(raw.date).trim().slice(0, 20);
      const classIdStr = String(raw.classId).trim().slice(0, 64);
      const sectionStr = raw.section ? String(raw.section).trim().slice(0, 24) : '';
      const diaryId =
        typeof raw.id === 'string' && raw.id.trim()
          ? raw.id.trim().slice(0, 128)
          : `${dateStr}__${classIdStr}__${sectionStr || 'all'}`;
      const nowIso = new Date().toISOString();
      const subjects = Array.isArray(raw.subjects)
        ? raw.subjects
            .filter((s: any) => s && typeof s === 'object' && s.subjectNameBn)
            .slice(0, 20)
            .map((s: any) => ({
              ...(s.subjectId ? { subjectId: String(s.subjectId).slice(0, 64) } : {}),
              subjectNameBn: String(s.subjectNameBn).trim().slice(0, 120),
              classWorkBn: typeof s.classWorkBn === 'string' ? s.classWorkBn.trim().slice(0, 800) : '',
              homeworkBn: typeof s.homeworkBn === 'string' ? s.homeworkBn.trim().slice(0, 800) : '',
              ...(typeof s.noteBn === 'string' && s.noteBn.trim()
                ? { noteBn: s.noteBn.trim().slice(0, 400) }
                : {}),
            }))
        : [];
      const prevDiaries: Record<string, any> =
        memoryDb?.dailyDiaries && typeof memoryDb.dailyDiaries === 'object'
          ? { ...memoryDb.dailyDiaries }
          : {};
      const existing = prevDiaries[diaryId];
      const savedDiary = {
        id: diaryId,
        date: dateStr,
        classId: classIdStr,
        ...(sectionStr ? { section: sectionStr } : {}),
        ...(raw.academicYear ? { academicYear: String(raw.academicYear).slice(0, 20) } : {}),
        subjects,
        ...(typeof raw.generalNoteBn === 'string' && raw.generalNoteBn.trim()
          ? { generalNoteBn: raw.generalNoteBn.trim().slice(0, 1000) }
          : {}),
        ...(raw.teacherId ? { teacherId: String(raw.teacherId).slice(0, 64) } : {}),
        teacherNameBn: String(raw.teacherNameBn || existing?.teacherNameBn || 'শ্রেণি শিক্ষক')
          .trim()
          .slice(0, 120),
        createdAt: existing?.createdAt || raw.createdAt || nowIso,
        updatedAt: nowIso,
      };
      prevDiaries[diaryId] = savedDiary;
      const deletedIds: string[] = Array.isArray(memoryDb?.deletedDailyDiaryIds)
        ? memoryDb.deletedDailyDiaryIds.filter((id: string) => id !== diaryId)
        : [];

      saveDatabaseToFile({
        ...(memoryDb || {}),
        dailyDiaries: prevDiaries,
        deletedDailyDiaryIds: deletedIds,
        _lastUpdated: nowIso,
      });

      broadcastDailyDiaryEvent(savedDiary, 'upsert');

      return res.json({
        success: true,
        diary: savedDiary,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Daily diary save error' });
    }
  });

  app.post('/api/daily-diary/delete', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const diaryId = String(req.body?.diaryId || '').trim();
      if (!diaryId) {
        return res.status(400).json({ success: false, message: 'diaryId required' });
      }
      const prevDiaries: Record<string, any> =
        memoryDb?.dailyDiaries && typeof memoryDb.dailyDiaries === 'object'
          ? { ...memoryDb.dailyDiaries }
          : {};
      delete prevDiaries[diaryId];
      const deletedIds: string[] = Array.isArray(memoryDb?.deletedDailyDiaryIds)
        ? Array.from(new Set([...memoryDb.deletedDailyDiaryIds, diaryId])).slice(-200)
        : [diaryId];

      saveDatabaseToFile({
        ...(memoryDb || {}),
        dailyDiaries: prevDiaries,
        deletedDailyDiaryIds: deletedIds,
        _lastUpdated: new Date().toISOString(),
      });

      broadcastDailyDiaryEvent(diaryId, 'delete');

      return res.json({ success: true, diaryId, serverTime: Date.now() });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Daily diary delete error' });
    }
  });

  // ===== TEACHER CLASSROOM MANAGEMENT & LESSON PLAN MASTERY SYSTEM =====
  app.get('/api/teacher-mastery/state', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'AUTH_REQUIRED',
          message: authCheck.message,
        });
      }
      const allPlans: any[] = Array.isArray(memoryDb?.teacherLessonPlans)
        ? memoryDb.teacherLessonPlans
        : [];
      const allProgress: Record<string, any> =
        memoryDb?.teacherClassroomMastery &&
        typeof memoryDb.teacherClassroomMastery === 'object' &&
        !Array.isArray(memoryDb.teacherClassroomMastery)
          ? memoryDb.teacherClassroomMastery
          : {};

      const isOfficial = authCheck.role === 'official';
      const visiblePlans = isOfficial
        ? allPlans
        : allPlans.filter(
            (p: any) =>
              p && (p.teacherId === authCheck.accountId || p.reviewStatus === 'exemplary')
          );
      const visibleProgress = isOfficial
        ? allProgress
        : allProgress[authCheck.accountId]
        ? { [authCheck.accountId]: allProgress[authCheck.accountId] }
        : {};

      return res.json({
        success: true,
        lessonPlans: visiblePlans.slice(0, 400),
        progressByTeacher: visibleProgress,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Error loading teacher mastery data',
      });
    }
  });

  app.post('/api/teacher-mastery/lesson-plans/save', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'AUTH_REQUIRED',
          message: authCheck.message,
        });
      }
      const raw = req.body?.plan;
      if (!raw || typeof raw !== 'object') {
        return res.status(400).json({ success: false, message: 'লেসন প্ল্যানের তথ্য পাওয়া যায়নি।' });
      }
      const planId = String(raw.id || `lp_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`)
        .trim()
        .slice(0, 90);
      const allPlans: any[] = Array.isArray(memoryDb?.teacherLessonPlans)
        ? [...memoryDb.teacherLessonPlans]
        : [];
      const existingIdx = allPlans.findIndex((p: any) => p && p.id === planId);
      const existing = existingIdx >= 0 ? allPlans[existingIdx] : null;
      const isOfficial = authCheck.role === 'official';

      if (existing && existing.teacherId !== authCheck.accountId && !isOfficial) {
        return res.status(403).json({
          success: false,
          message: 'শুধুমাত্র নিজের লেসন প্ল্যান সম্পাদনা করা যাবে।',
        });
      }

      const actor = staffPool.find((a: any) => a && a.id === authCheck.accountId);
      const nowIso = new Date().toISOString();
      const cleanStatus = ['planned', 'completed', 'partial', 'reteach'].includes(raw.status)
        ? raw.status
        : 'planned';

      const sanitizedPlan = {
        id: planId,
        teacherId: existing?.teacherId || (isOfficial && raw.teacherId ? String(raw.teacherId).slice(0, 80) : authCheck.accountId),
        teacherNameBn: String(
          existing?.teacherNameBn || actor?.nameBn || raw.teacherNameBn || 'শিক্ষক'
        )
          .trim()
          .slice(0, 120),
        ...(actor?.designationBn || existing?.teacherDesignationBn
          ? {
              teacherDesignationBn: String(
                existing?.teacherDesignationBn || actor?.designationBn || ''
              ).slice(0, 80),
            }
          : {}),
        date: String(raw.date || nowIso.slice(0, 10)).slice(0, 16),
        classId: String(raw.classId || '').slice(0, 64),
        classNameBn: String(raw.classNameBn || '').trim().slice(0, 80),
        ...(raw.section ? { section: String(raw.section).trim().slice(0, 32) } : {}),
        subjectNameBn: String(raw.subjectNameBn || '').trim().slice(0, 120),
        periodNo: Math.max(1, Math.min(12, Number(raw.periodNo) || 1)),
        durationMinutes: Math.max(15, Math.min(120, Number(raw.durationMinutes) || 40)),
        chapterTitleBn: String(raw.chapterTitleBn || '').trim().slice(0, 220),
        learningObjectiveBn: String(raw.learningObjectiveBn || '').trim().slice(0, 500),
        materials: Array.isArray(raw.materials)
          ? raw.materials.slice(0, 15).map((m: any) => String(m || '').trim().slice(0, 60)).filter(Boolean)
          : [],
        attachedStrategyIds: Array.isArray(raw.attachedStrategyIds)
          ? raw.attachedStrategyIds.slice(0, 10).map((s: any) => String(s || '').trim().slice(0, 60)).filter(Boolean)
          : [],
        warmupMinutes: Math.max(0, Math.min(40, Number(raw.warmupMinutes) || 0)),
        warmupPlanBn: String(raw.warmupPlanBn || '').trim().slice(0, 800),
        instructionMinutes: Math.max(0, Math.min(80, Number(raw.instructionMinutes) || 0)),
        instructionPlanBn: String(raw.instructionPlanBn || '').trim().slice(0, 1200),
        practiceMinutes: Math.max(0, Math.min(80, Number(raw.practiceMinutes) || 0)),
        practicePlanBn: String(raw.practicePlanBn || '').trim().slice(0, 1200),
        assessmentMinutes: Math.max(0, Math.min(40, Number(raw.assessmentMinutes) || 0)),
        assessmentPlanBn: String(raw.assessmentPlanBn || '').trim().slice(0, 800),
        homeworkBn: String(raw.homeworkBn || '').trim().slice(0, 600),
        supportNoteBn: String(raw.supportNoteBn || '').trim().slice(0, 600),
        ...(raw.extensionNoteBn ? { extensionNoteBn: String(raw.extensionNoteBn).trim().slice(0, 500) } : {}),
        status: cleanStatus,
        ...(typeof raw.engagementRating === 'number'
          ? { engagementRating: Math.max(1, Math.min(5, Math.round(raw.engagementRating))) }
          : {}),
        ...(raw.reflectionNoteBn ? { reflectionNoteBn: String(raw.reflectionNoteBn).trim().slice(0, 800) } : {}),
        // Preserve official mentor review metadata on teacher edits
        ...(existing?.reviewStatus ? { reviewStatus: existing.reviewStatus } : {}),
        ...(existing?.mentorFeedbackBn ? { mentorFeedbackBn: existing.mentorFeedbackBn } : {}),
        ...(existing?.reviewedByNameBn ? { reviewedByNameBn: existing.reviewedByNameBn } : {}),
        ...(existing?.reviewedAt ? { reviewedAt: existing.reviewedAt } : {}),
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      if (existingIdx >= 0) {
        allPlans[existingIdx] = sanitizedPlan;
      } else {
        allPlans.unshift(sanitizedPlan);
      }

      saveDatabaseToFile({
        ...(memoryDb || {}),
        teacherLessonPlans: allPlans.slice(0, 600),
        _lastUpdated: nowIso,
      });

      return res.json({ success: true, plan: sanitizedPlan });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Error saving lesson plan',
      });
    }
  });

  app.post('/api/teacher-mastery/lesson-plans/delete', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const planId = String(req.body?.planId || '').trim();
      if (!planId) {
        return res.status(400).json({ success: false, message: 'planId required' });
      }
      const allPlans: any[] = Array.isArray(memoryDb?.teacherLessonPlans)
        ? memoryDb.teacherLessonPlans
        : [];
      const target = allPlans.find((p: any) => p && p.id === planId);
      if (target && target.teacherId !== authCheck.accountId && authCheck.role !== 'official') {
        return res.status(403).json({
          success: false,
          message: 'শুধুমাত্র নিজের লেসন প্ল্যান মুছে ফেলা যাবে।',
        });
      }
      const nextPlans = allPlans.filter((p: any) => p && p.id !== planId);
      saveDatabaseToFile({
        ...(memoryDb || {}),
        teacherLessonPlans: nextPlans,
        _lastUpdated: new Date().toISOString(),
      });
      return res.json({ success: true, planId });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error deleting lesson plan' });
    }
  });

  app.post('/api/teacher-mastery/lesson-plans/review', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok || authCheck.role !== 'official') {
        return res.status(authCheck.ok ? 403 : 401).json({
          success: false,
          code: authCheck.ok ? 'OFFICIAL_REQUIRED' : 'AUTH_REQUIRED',
          message: 'শুধুমাত্র প্রিন্সিপাল বা অফিসিয়াল অ্যাডমিন লেসন প্ল্যানে মেন্টর মন্তব্য দিতে পারবেন।',
        });
      }
      const planId = String(req.body?.planId || '').trim();
      const reviewStatus = ['pending', 'reviewed', 'exemplary', 'needs_followup'].includes(
        req.body?.reviewStatus
      )
        ? req.body.reviewStatus
        : 'reviewed';
      const mentorFeedbackBn = String(req.body?.mentorFeedbackBn || '').trim().slice(0, 600);
      const allPlans: any[] = Array.isArray(memoryDb?.teacherLessonPlans)
        ? [...memoryDb.teacherLessonPlans]
        : [];
      const idx = allPlans.findIndex((p: any) => p && p.id === planId);
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'লেসন প্ল্যানটি পাওয়া যায়নি।' });
      }
      const actor = staffPool.find((a: any) => a && a.id === authCheck.accountId);
      const nowIso = new Date().toISOString();
      const updated = {
        ...allPlans[idx],
        reviewStatus,
        mentorFeedbackBn,
        reviewedByNameBn: actor?.nameBn || 'প্রিন্সিপাল',
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
      allPlans[idx] = updated;
      saveDatabaseToFile({
        ...(memoryDb || {}),
        teacherLessonPlans: allPlans,
        _lastUpdated: nowIso,
      });
      return res.json({ success: true, plan: updated });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error reviewing lesson plan' });
    }
  });

  app.post('/api/teacher-mastery/classroom-progress/save', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const raw = req.body?.progress;
      if (!raw || typeof raw !== 'object') {
        return res.status(400).json({ success: false, message: 'progress object required' });
      }
      const actor = staffPool.find((a: any) => a && a.id === authCheck.accountId);
      const tid = authCheck.accountId;
      const nowIso = new Date().toISOString();

      const sanitized = {
        teacherId: tid,
        teacherNameBn: String(actor?.nameBn || raw.teacherNameBn || 'শিক্ষক').slice(0, 120),
        appliedIds: Array.isArray(raw.appliedIds)
          ? Array.from(new Set(raw.appliedIds.map((x: any) => String(x || '').slice(0, 60)).filter(Boolean))).slice(0, 100)
          : [],
        masteredIds: Array.isArray(raw.masteredIds)
          ? Array.from(new Set(raw.masteredIds.map((x: any) => String(x || '').slice(0, 60)).filter(Boolean))).slice(0, 100)
          : [],
        bookmarkedIds: Array.isArray(raw.bookmarkedIds)
          ? Array.from(new Set(raw.bookmarkedIds.map((x: any) => String(x || '').slice(0, 60)).filter(Boolean))).slice(0, 100)
          : [],
        practiceLogs: Array.isArray(raw.practiceLogs)
          ? raw.practiceLogs.slice(0, 120).map((lg: any) => ({
              id: String(lg?.id || `pl_${Date.now()}`).slice(0, 60),
              techniqueId: String(lg?.techniqueId || '').slice(0, 60),
              date: String(lg?.date || nowIso.slice(0, 10)).slice(0, 16),
              ...(lg?.classNameBn ? { classNameBn: String(lg.classNameBn).slice(0, 80) } : {}),
              noteBn: String(lg?.noteBn || '').trim().slice(0, 500),
              rating: Math.max(1, Math.min(5, Math.round(Number(lg?.rating) || 4))),
            }))
          : [],
        updatedAt: nowIso,
      };

      const prevMap: Record<string, any> =
        memoryDb?.teacherClassroomMastery &&
        typeof memoryDb.teacherClassroomMastery === 'object' &&
        !Array.isArray(memoryDb.teacherClassroomMastery)
          ? { ...memoryDb.teacherClassroomMastery }
          : {};
      prevMap[tid] = sanitized;

      saveDatabaseToFile({
        ...(memoryDb || {}),
        teacherClassroomMastery: prevMap,
        _lastUpdated: nowIso,
      });

      return res.json({ success: true, progress: sanitized });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Error saving progress' });
    }
  });

  // POST Developer "Verify & Confirm Global Read-Only Lock" toggle
  app.post('/api/developer/confirm-lock', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, message: authCheck.message });
      }
      const caller = accounts.find((a: any) => a && a.id === authCheck.accountId);
      if (!caller || !isDeveloperOfficialAccount(caller)) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_ONLY',
          message: '⛔ শুধুমাত্র ডেভেলপার অ্যাকাউন্ট চূড়ান্ত রিড-অনলি লক পরিবর্তন করতে পারবে।',
        });
      }
      const locked = Boolean(req.body?.locked);
      const nowIso = new Date().toISOString();
      const byName = String(caller.nameBn || 'ডেভেলপার').trim();
      const nextSchoolInfo = {
        ...(memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {}),
        developerDataConfirmedLocked: locked,
        developerDataConfirmedAt: nowIso,
        developerDataConfirmedBy: byName,
      };
      saveDatabaseToFile({
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        _lastUpdated: nowIso,
      });
      const patch = {
        developerDataConfirmedLocked: locked,
        developerDataConfirmedAt: nowIso,
        developerDataConfirmedBy: byName,
      };
      broadcastSchoolInfoUpdatedEvent(patch);
      return res.json({
        success: true,
        schoolInfo: nextSchoolInfo,
        patch,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Developer lock toggle error' });
    }
  });

  // POST Admin/Developer permission toggle for Exam Results visibility on Guardian Human Development Roadmap
  app.post('/api/guardian-roadmap/results-permission', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, message: authCheck.message });
      }
      const caller = accounts.find((a: any) => a && a.id === authCheck.accountId);
      const enabled = Boolean(req.body?.enabled);
      const allowedExamIds = Array.isArray(req.body?.allowedExamIds)
        ? req.body.allowedExamIds
            .filter((x: any) => typeof x === 'string' && x.trim().length > 0)
            .map((x: string) => x.trim())
            .slice(0, 30)
        : [];
      const nowIso = new Date().toISOString();
      const byName = String(caller?.nameBn || 'অ্যাডমিন').trim();
      const nextSchoolInfo = {
        ...(memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {}),
        guardianRoadmapResultsEnabled: enabled,
        guardianRoadmapAllowedExamIds: allowedExamIds,
        guardianRoadmapResultsUpdatedAt: nowIso,
        guardianRoadmapResultsUpdatedBy: byName,
      };
      saveDatabaseToFile({
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        _lastUpdated: nowIso,
      });
      const patch = {
        guardianRoadmapResultsEnabled: enabled,
        guardianRoadmapAllowedExamIds: allowedExamIds,
        guardianRoadmapResultsUpdatedAt: nowIso,
        guardianRoadmapResultsUpdatedBy: byName,
      };
      broadcastSchoolInfoUpdatedEvent(patch);
      return res.json({
        success: true,
        schoolInfo: nextSchoolInfo,
        patch,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Permission toggle error' });
    }
  });

  // POST Approved ID Card Design Template (accessible to Officials/Developer even during Read-Only Lock)
  const ALLOWED_ID_CARD_TEMPLATES = new Set([
    'royal_gold',
    'emerald_heritage',
    'crimson_scholar',
    'modern_azure',
    'obsidian_executive',
    'sunrise_academic',
  ]);
  app.post('/api/id-card-template/approve', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, message: authCheck.message });
      }
      const rawTemplateId = String(req.body?.templateId || '').trim();
      if (!ALLOWED_ID_CARD_TEMPLATES.has(rawTemplateId)) {
        return res.status(400).json({
          success: false,
          message: 'অবৈধ আইডি কার্ড ডিজাইন টেমপ্লেট।',
        });
      }
      const caller = accounts.find((a: any) => a && a.id === authCheck.accountId);
      const nowIso = new Date().toISOString();
      const byName = String(caller?.nameBn || req.body?.updatedBy || 'ডেভেলপার').trim();
      const nextSchoolInfo = {
        ...(memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {}),
        approvedIdCardTemplate: rawTemplateId,
        approvedIdCardTemplateUpdatedAt: nowIso,
        approvedIdCardTemplateUpdatedBy: byName,
      };
      saveDatabaseToFile({
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        _lastUpdated: nowIso,
      });
      const patch = {
        approvedIdCardTemplate: rawTemplateId,
        approvedIdCardTemplateUpdatedAt: nowIso,
        approvedIdCardTemplateUpdatedBy: byName,
      };
      broadcastSchoolInfoUpdatedEvent(patch);
      return res.json({
        success: true,
        schoolInfo: nextSchoolInfo,
        patch,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'ID card template approval error',
      });
    }
  });

  // GET & POST Honor Crest Award Notice Board for Common Dashboard (accessible to Officials even during Read-Only Lock)
  app.get('/api/notice-board/honor-crest', (_req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const info = memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {};
      return res.json({
        success: true,
        honorCrestNotice: info.honorCrestNotice || null,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Notice fetch error' });
    }
  });

  app.post('/api/notice-board/honor-crest', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, message: authCheck.message });
      }
      const caller = accounts.find((a: any) => a && a.id === authCheck.accountId);
      const nowIso = new Date().toISOString();
      const byName = String(caller?.nameBn || 'প্রশাসন').trim();
      const rawNotice = req.body?.honorCrestNotice || null;

      let cleanNotice: any = null;
      if (rawNotice && typeof rawNotice === 'object') {
        cleanNotice = {
          ...rawNotice,
          isPublished: Boolean(rawNotice.isPublished),
          publishedAt: rawNotice.publishedAt || nowIso,
          publishedBy: rawNotice.publishedBy || byName,
        };
      }

      const nextSchoolInfo = {
        ...(memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {}),
        honorCrestNotice: cleanNotice,
      };
      saveDatabaseToFile({
        ...(memoryDb || {}),
        schoolInfo: nextSchoolInfo,
        _lastUpdated: nowIso,
      });
      const patch = { honorCrestNotice: cleanNotice };
      broadcastSchoolInfoUpdatedEvent(patch);
      return res.json({
        success: true,
        schoolInfo: nextSchoolInfo,
        honorCrestNotice: cleanNotice,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Notice publish error' });
    }
  });

  // POST Persist Final Merit & Promotion Slips immediately & broadcast live across Teacher / Official / Guardian portals
  app.post('/api/final-merit-slips/save', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { slips, actorRole, updatedBy } = req.body || {};
      const accountsMerit = ensureStarterStaffAccounts(memoryDb);
      if (actorRole !== 'guardian' && req.headers.authorization) {
        const authCheck = verifyStaffSessionToken(req, accountsMerit);
        if (authCheck.ok && authCheck.isTeacherReadOnly) {
          return res.status(403).json({
            success: false,
            code: 'TEACHER_READ_ONLY_MODE',
            message: TEACHER_READ_ONLY_MESSAGE,
          });
        }
      }
      if (actorRole !== 'guardian') {
        const devLockMerit = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsMerit);
        if (devLockMerit.locked) {
          return res.status(403).json({
            success: false,
            code: 'DEVELOPER_CONFIRMED_LOCKED',
            message: devLockMerit.message,
          });
        }
      }
      const list: any[] = Array.isArray(slips)
        ? slips
        : slips && typeof slips === 'object'
        ? Object.values(slips)
        : [];
      if (list.length === 0) {
        return res.status(400).json({ success: false, message: 'No final merit slips provided' });
      }

      const existingSlips: Record<string, any> =
        memoryDb?.finalMeritSlips &&
        typeof memoryDb.finalMeritSlips === 'object' &&
        !Array.isArray(memoryDb.finalMeritSlips)
          ? { ...memoryDb.finalMeritSlips }
          : {};

      const nowIso = new Date().toISOString();
      const updatedMap: Record<string, any> = {};

      for (const item of list) {
        if (!item || typeof item !== 'object' || !item.id || !item.studentId) continue;
        const prev = existingSlips[item.id];
        if (actorRole === 'guardian') {
          if (!prev || !prev.guardianCommentEnabled) continue;
          const cleanGuardianComment = String(item.guardianComment || '').trim().slice(0, 600);
          const hasSigField = Object.prototype.hasOwnProperty.call(item, 'guardianSignatureUrl');
          const cleanGuardianSig =
            hasSigField && item.guardianSignatureUrl === ''
              ? ''
              : hasSigField &&
                typeof item.guardianSignatureUrl === 'string' &&
                item.guardianSignatureUrl.length <= 180000 &&
                isValidStaffImageRef(item.guardianSignatureUrl)
              ? item.guardianSignatureUrl.trim()
              : undefined;
          if (!cleanGuardianComment && !cleanGuardianSig) continue;
          const nextItem = mergeFinalMeritSlip(prev, {
            ...prev,
            ...(cleanGuardianComment ? { guardianComment: cleanGuardianComment } : {}),
            ...(cleanGuardianSig !== undefined ? { guardianSignatureUrl: cleanGuardianSig } : {}),
            guardianCommentAt: item.guardianCommentAt || nowIso,
            guardianCommentBy: String(item.guardianCommentBy || updatedBy || 'অভিভাবক').slice(0, 160),
            updatedAt: nowIso,
          });
          existingSlips[item.id] = nextItem;
          updatedMap[item.id] = nextItem;
        } else {
          const nextItem = mergeFinalMeritSlip(prev, {
            ...item,
            updatedBy: String(item.updatedBy || updatedBy || 'শিক্ষক').slice(0, 160),
            updatedAt: item.updatedAt || nowIso,
          });
          existingSlips[item.id] = nextItem;
          updatedMap[item.id] = nextItem;
        }
      }

      if (Object.keys(updatedMap).length === 0) {
        return res.status(403).json({
          success: false,
          message:
            actorRole === 'guardian'
              ? 'অভিভাবকের মন্তব্যের ঘর এখনো সক্রিয় করা হয়নি।'
              : 'বৈধ তথ্য পাওয়া যায়নি।',
        });
      }

      saveDatabaseToFile({
        ...(memoryDb || {}),
        finalMeritSlips: existingSlips,
        _lastUpdated: nowIso,
        _marksLastUpdated: nowIso,
      });

      broadcastFinalMeritUpdatedEvent(updatedMap, updatedBy);

      return res.json({
        success: true,
        savedCount: Object.keys(updatedMap).length,
        slips: updatedMap,
        marksVersion: computeMarksVersionStamp(memoryDb),
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Final merit save error' });
    }
  });

  // POST Official Management of Staff Accounts & Admission Requests
  app.post('/api/staff/manage', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const { type, payload } = req.body || {};
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const requests: any[] = Array.isArray(memoryDb?.admissionRequests) ? memoryDb.admissionRequests : [];

      if (type === 'upsert_staff') {
        const idx = accounts.findIndex((a: any) => a.id === payload?.id);
        const existing = idx !== -1 ? accounts[idx] : {};
        const callerAcc = getAuthenticatedStaffAccountServer(req, accounts);
        const callerCanEditSalary = Boolean(callerAcc && isSalaryAdminAccountServer(callerAcc));
        const sanitizedIncomingPayload = callerCanEditSalary
          ? (payload || {})
          : {
              ...(payload || {}),
              baseMonthlySalary:
                typeof existing?.baseMonthlySalary === 'number' ? existing.baseMonthlySalary : 0,
              overtimeHourlyRate:
                typeof existing?.overtimeHourlyRate === 'number' ? existing.overtimeHourlyRate : 0,
            };
        const mergedInput = mergeStaffProfileFields(existing, sanitizedIncomingPayload);
        const normalizedDes = normalizeStaffDesignation(mergedInput.designationBn);
        const desMeta = getDesignationMeta(normalizedDes);
        const enrichedPayload = {
          ...mergedInput,
          designationBn: normalizedDes,
          categoryKey: resolveStaffCategoryKey(mergedInput as any, normalizedDes),
          role: mergedInput.role || desMeta.defaultRole,
          unlockEpoch: Number.isFinite(Number(mergedInput.unlockEpoch))
            ? Number(mergedInput.unlockEpoch)
            : 0,
          ...(typeof sanitizedIncomingPayload?.baseMonthlySalary === 'number'
            ? { baseMonthlySalary: Math.max(0, Math.round(sanitizedIncomingPayload.baseMonthlySalary)) }
            : { baseMonthlySalary: typeof existing?.baseMonthlySalary === 'number' ? existing.baseMonthlySalary : 0 }),
          ...(typeof sanitizedIncomingPayload?.overtimeHourlyRate === 'number'
            ? { overtimeHourlyRate: Math.max(0, Math.round(sanitizedIncomingPayload.overtimeHourlyRate)) }
            : { overtimeHourlyRate: typeof existing?.overtimeHourlyRate === 'number' ? existing.overtimeHourlyRate : 0 }),
          ...(typeof payload?.isAlsoTeacher === 'boolean' ? { isAlsoTeacher: payload.isAlsoTeacher } : {}),
          ...(typeof payload?.isExpatInvestor === 'boolean' ? { isExpatInvestor: payload.isExpatInvestor } : {}),
          ...(payload?.profitSharePct !== undefined && Number.isFinite(Number(payload.profitSharePct))
            ? { profitSharePct: Math.max(0, Math.min(100, Number(payload.profitSharePct))) }
            : {}),
          ...(Array.isArray(payload?.linkedStudentIds)
            ? { linkedStudentIds: payload.linkedStudentIds.filter((x: any) => typeof x === 'string' && x.trim()) }
            : {}),
        };
        const nextAccounts = idx !== -1
          ? accounts.map((a: any, i: number) => (i === idx ? enrichedPayload : a))
          : [...accounts, enrichedPayload];
        saveDatabaseToFile({ ...(memoryDb || {}), staffAccounts: nextAccounts, _lastUpdated: new Date().toISOString() });
        return res.json({
          success: true,
          staffAccounts: redactStaffSalariesForRequest(req, nextAccounts),
        });
      }

      if (type === 'delete_staff') {
        const nextAccounts = accounts.filter((a: any) => a.id !== payload.id);
        saveDatabaseToFile({ ...(memoryDb || {}), staffAccounts: nextAccounts, _lastUpdated: new Date().toISOString() });
        return res.json({ success: true, staffAccounts: nextAccounts });
      }

      if (type === 'approve_admission') {
        const targetReq = requests.find((r) => r.id === payload.requestId);
        if (!targetReq) {
          return res.status(404).json({ success: false, message: 'Request not found' });
        }
        const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
        const classStudents = studentsList.filter((s) => s.classId === targetReq.classId);
        const maxRoll = classStudents.reduce((max, s) => Math.max(max, Number(s.roll) || 0), 0);
        const assignedRoll = targetReq.desiredRoll || maxRoll + 1;
        const usedPins = new Set<string>(
          studentsList.map((s) => String(s?.guardianPin || '').trim()).filter(Boolean)
        );
        const safeRequestedPass = targetReq.password ? String(targetReq.password).trim() : '';
        const assignedPin =
          safeRequestedPass && !isWeakOrDefaultPin(safeRequestedPass)
            ? safeRequestedPass
            : generateUniquePin6(usedPins, `${targetReq.classId}-${assignedRoll}-${targetReq.studentNameBn}`);

        const newStudent: any = {
          id: `std_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          nameBn: targetReq.studentNameBn,
          roll: assignedRoll,
          classId: targetReq.classId,
          section: 'ক',
          academicYear: '২০২৬',
          fatherNameBn: targetReq.guardianNameBn,
          guardianName: targetReq.guardianNameBn,
          guardianPhone: targetReq.guardianPhone,
          fatherPhone: targetReq.guardianPhone,
          guardianPin: assignedPin,
          unlockEpoch: 0,
        };
        newStudent.portalUserId = getStudentPortalIdServer(newStudent);

        const nextStudents = ensureUniqueStudentCredentials([...studentsList, newStudent]);
        const nextRequests = requests.map((r) => (r.id === payload.requestId ? { ...r, status: 'approved' } : r));

        saveDatabaseToFile({
          ...(memoryDb || {}),
          students: nextStudents,
          admissionRequests: nextRequests,
          _lastUpdated: new Date().toISOString(),
        });

        const created = nextStudents.find((s) => s.id === newStudent.id) || newStudent;
        return res.json({ success: true, student: created, admissionRequests: nextRequests });
      }

      if (type === 'reject_admission') {
        const nextRequests = requests.map((r) => (r.id === payload.requestId ? { ...r, status: 'rejected' } : r));
        saveDatabaseToFile({ ...(memoryDb || {}), admissionRequests: nextRequests, _lastUpdated: new Date().toISOString() });
        return res.json({ success: true, admissionRequests: nextRequests });
      }

      return res.status(400).json({ success: false, message: 'Unknown staff management action' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Staff management error' });
    }
  });

  // POST Update Complete Staff / Principal / Teacher / Partner / Expat Profile (Single Source of Truth)
  app.post('/api/staff/profile', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyStaffSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }

      const { staffId, profile, clearAvatar, clearSignature } = req.body || {};
      const targetId = String(staffId || profile?.id || '').trim();
      if (!targetId) {
        return res.status(400).json({ success: false, message: 'staffId আবশ্যক।' });
      }
      if (authCheck.role !== 'official' && authCheck.accountId !== targetId) {
        return res.status(403).json({
          success: false,
          message: 'আপনি শুধুমাত্র আপনার নিজের প্রোফাইল আপডেট করতে পারবেন।',
        });
      }

      const idx = accounts.findIndex((a: any) => a.id === targetId);
      if (idx === -1) {
        return res.status(404).json({ success: false, message: 'সংশ্লিষ্ট স্টাফ বা পার্টনার পাওয়া যায়নি।' });
      }

      const existing = accounts[idx];
      const rawProfile = profile && typeof profile === 'object' ? profile : {};
      const allowedTextFields = [
        'nameBn', 'nameEn', 'email', 'phone', 'indexNo',
        'fatherOrHusbandName', 'motherName', 'dateOfBirth', 'gender', 'bloodGroup',
        'nidNumber', 'passportNumber', 'nationality', 'expatCountry',
        'presentAddress', 'permanentAddress', 'emergencyContactName', 'emergencyPhone',
        'qualification', 'subjectSpecialty', 'joiningDate', 'bankAccountInfo', 'bioNote',
      ];
      const sanitizedPatch: Record<string, any> = {
        profileUpdatedAt: new Date().toISOString(),
      };
      for (const field of allowedTextFields) {
        if (Object.prototype.hasOwnProperty.call(rawProfile, field)) {
          const val = rawProfile[field];
          sanitizedPatch[field] = typeof val === 'string' ? val.trim() : '';
        }
      }
      if (typeof rawProfile.experienceYears === 'number' && Number.isFinite(rawProfile.experienceYears)) {
        sanitizedPatch.experienceYears = Math.max(0, Math.min(80, Math.round(rawProfile.experienceYears)));
      } else if (rawProfile.experienceYears === '' || rawProfile.experienceYears === null) {
        sanitizedPatch.experienceYears = undefined;
      }

      if (clearAvatar) {
        sanitizedPatch.avatarUrl = '';
      } else if (typeof rawProfile.avatarUrl === 'string' && isValidStaffImageRef(rawProfile.avatarUrl)) {
        sanitizedPatch.avatarUrl = rawProfile.avatarUrl;
      }

      if (clearSignature) {
        sanitizedPatch.signatureUrl = '';
      } else if (typeof rawProfile.signatureUrl === 'string' && isValidStaffImageRef(rawProfile.signatureUrl)) {
        sanitizedPatch.signatureUrl = rawProfile.signatureUrl;
      }

      // Only officials can modify designation/isAlsoTeacher/expat metadata via profile update
      if (authCheck.role === 'official') {
        if (typeof rawProfile.designationBn === 'string' && rawProfile.designationBn.trim()) {
          const normalizedDes = normalizeStaffDesignation(rawProfile.designationBn);
          sanitizedPatch.designationBn = normalizedDes;
          sanitizedPatch.categoryKey = resolveStaffCategoryKey(
            { ...existing, ...sanitizedPatch },
            normalizedDes
          );
        }
        if (typeof rawProfile.isAlsoTeacher === 'boolean') {
          sanitizedPatch.isAlsoTeacher = rawProfile.isAlsoTeacher;
        }
        if (typeof rawProfile.isExpatInvestor === 'boolean') {
          sanitizedPatch.isExpatInvestor = rawProfile.isExpatInvestor;
        }
      }

      const mergedStaff = mergeStaffProfileFields(existing, sanitizedPatch, {
        explicitClearAvatar: Boolean(clearAvatar),
        explicitClearSignature: Boolean(clearSignature),
      });
      const finalStaff = {
        ...existing,
        ...mergedStaff,
        ...sanitizedPatch,
        id: existing.id,
        staffCode: existing.staffCode,
        password: existing.password,
        role: existing.role,
        status: existing.status,
      };

      const nextAccounts = accounts.map((a: any, i: number) => (i === idx ? finalStaff : a));
      let nextSchoolInfo = memoryDb?.schoolInfo;
      const isPrincipal =
        finalStaff.categoryKey === 'principal' ||
        finalStaff.id === 'staff_principal_mitu' ||
        String(finalStaff.designationBn || '').includes('প্রিন্সিপাল');
      if (isPrincipal && (clearSignature || typeof sanitizedPatch.signatureUrl === 'string')) {
        nextSchoolInfo = {
          ...(memoryDb?.schoolInfo || {}),
          principalSignatureUrl: clearSignature ? '' : finalStaff.signatureUrl || '',
        };
      }

      saveDatabaseToFile({
        ...(memoryDb || {}),
        ...(nextSchoolInfo ? { schoolInfo: nextSchoolInfo } : {}),
        staffAccounts: nextAccounts,
        _lastUpdated: new Date().toISOString(),
      });

      return res.json({
        success: true,
        staff: finalStaff,
        staffAccounts: nextAccounts,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Staff profile save error' });
    }
  });

  // POST Create a Brand-New Distinct Staff / Teacher / Entrepreneur / Expat Profile
  app.post('/api/staff/profile/create', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const accounts = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, accounts);
      if (!authCheck.ok) {
        return res.status(401).json({
          success: false,
          code: 'AUTH_REQUIRED',
          message: authCheck.message || 'নতুন সদস্য বা উদ্যোক্তা যোগ করতে অফিসিয়াল সাইন ইন প্রয়োজন।',
        });
      }

      const rawProfile = req.body?.profile && typeof req.body.profile === 'object' ? req.body.profile : req.body || {};
      const nameBn = typeof rawProfile.nameBn === 'string' ? rawProfile.nameBn.trim() : '';
      if (!nameBn) {
        return res.status(400).json({ success: false, message: 'সদস্যের পূর্ণ বাংলা নাম অবশ্যই দিতে হবে।' });
      }

      const normalizedDes = normalizeStaffDesignation(rawProfile.designationBn || 'শিক্ষক');
      const desMeta = getDesignationMeta(normalizedDes);
      const resolvedRole: 'official' | 'employee' =
        desMeta.key === 'education_entrepreneur' ||
        desMeta.key === 'principal' ||
        desMeta.key === 'vice_principal' ||
        rawProfile.role === 'official'
          ? 'official'
          : 'employee';

      if (
        desMeta.key === 'principal' &&
        isCanonicalPrincipalDuplicate({
          id: 'new_candidate',
          staffCode: 'DL-PRN-02',
          nameBn,
          designationBn: desMeta.labelBn,
          categoryKey: desMeta.key,
          role: resolvedRole,
        })
      ) {
        return res.status(409).json({
          success: false,
          message: 'প্রিন্সিপাল মিতু আক্তার (DL-PRN-01)-এর আইডি ইতিমধ্যেই বিদ্যমান রয়েছে। দ্বিতীয় আইডি তৈরি করা যাবে না।',
        });
      }
      if (
        desMeta.key === 'education_entrepreneur' &&
        isCanonicalMokhlesEntrepreneurDuplicate({
          id: 'new_candidate',
          staffCode: 'DL-DIR-06',
          nameBn,
          designationBn: desMeta.labelBn,
          categoryKey: desMeta.key,
          role: resolvedRole,
        })
      ) {
        return res.status(409).json({
          success: false,
          message: 'শিক্ষা উদ্যোক্তা মোখলেসুর রহমান (DL-DIR-03)-এর আইডি ইতিমধ্যেই বিদ্যমান রয়েছে। দ্বিতীয় আইডি তৈরি করা যাবে না।',
        });
      }

      const prefixByCategory: Record<string, string> = {
        education_entrepreneur: 'DL-DIR',
        principal: 'DL-PRN',
        vice_principal: 'DL-VP',
        accountant_clerk: 'DL-ACC',
        teacher: 'DL-TCH',
        office_assistant: 'DL-DPT',
        ayah: 'DL-AYA',
        night_guard: 'DL-NG',
      };
      const codePrefix = prefixByCategory[desMeta.key] || (resolvedRole === 'official' ? 'DL-OFF' : 'DL-EMP');
      const existingCodes = new Set(accounts.map((a: any) => String(a?.staffCode || '').trim().toUpperCase()));
      let seqNum = accounts.filter((a: any) => String(a?.staffCode || '').toUpperCase().startsWith(codePrefix)).length + 1;
      let staffCode = `${codePrefix}-${String(seqNum).padStart(2, '0')}`;
      while (existingCodes.has(staffCode.toUpperCase())) {
        seqNum += 1;
        staffCode = `${codePrefix}-${String(seqNum).padStart(2, '0')}`;
      }

      const usedPasswords = new Set(accounts.map((a: any) => String(a?.password || '').trim().toUpperCase()));
      const rawPwd = typeof rawProfile.password === 'string' ? rawProfile.password.trim() : '';
      const resolvedPassword = rawPwd.length >= 4 ? rawPwd : generateStaffPassword(staffCode, usedPasswords);

      const allowedTextFields = [
        'nameEn', 'email', 'phone', 'indexNo',
        'fatherOrHusbandName', 'motherName', 'dateOfBirth', 'gender', 'bloodGroup',
        'nidNumber', 'passportNumber', 'nationality', 'expatCountry',
        'presentAddress', 'permanentAddress', 'emergencyContactName', 'emergencyPhone',
        'qualification', 'subjectSpecialty', 'joiningDate', 'bankAccountInfo', 'bioNote',
      ];
      const extraFields: Record<string, any> = {};
      for (const field of allowedTextFields) {
        if (typeof rawProfile[field] === 'string' && rawProfile[field].trim()) {
          extraFields[field] = rawProfile[field].trim();
        }
      }
      if (typeof rawProfile.experienceYears === 'number' && Number.isFinite(rawProfile.experienceYears)) {
        extraFields.experienceYears = Math.max(0, Math.min(80, Math.round(rawProfile.experienceYears)));
      }
      if (typeof rawProfile.avatarUrl === 'string' && isValidStaffImageRef(rawProfile.avatarUrl)) {
        extraFields.avatarUrl = rawProfile.avatarUrl;
      }
      if (typeof rawProfile.signatureUrl === 'string' && isValidStaffImageRef(rawProfile.signatureUrl)) {
        extraFields.signatureUrl = rawProfile.signatureUrl;
      }

      const nowIso = new Date().toISOString();
      const newStaff = {
        id: `staff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        staffCode,
        role: resolvedRole,
        categoryKey: desMeta.key,
        nameBn,
        designationBn: desMeta.labelBn,
        phone: typeof rawProfile.phone === 'string' ? rawProfile.phone.trim() : '',
        email: typeof rawProfile.email === 'string' ? rawProfile.email.trim() : '',
        password: resolvedPassword,
        department: desMeta.defaultDepartment,
        assignedClassIds: ['class_play', 'class_nursery', 'class_1', 'class_2', 'class_3', 'class_4', 'class_5'],
        baseMonthlySalary: desMeta.defaultBaseSalary,
        dailyShiftHours: desMeta.defaultShiftHours,
        overtimeHourlyRate: desMeta.defaultOvertimeRatePerHour,
        ...(typeof rawProfile.isExpatInvestor === 'boolean' ? { isExpatInvestor: rawProfile.isExpatInvestor } : {}),
        ...(typeof rawProfile.isAlsoTeacher === 'boolean' ? { isAlsoTeacher: rawProfile.isAlsoTeacher } : {}),
        ...(Number.isFinite(Number(rawProfile.profitSharePct))
          ? { profitSharePct: Math.max(0, Math.min(100, Number(rawProfile.profitSharePct))) }
          : {}),
        status: 'active' as const,
        unlockEpoch: 0,
        createdAt: nowIso,
        profileUpdatedAt: nowIso,
        ...extraFields,
      };

      const nextAccounts = [...accounts, newStaff];
      saveDatabaseToFile({
        ...(memoryDb || {}),
        staffAccounts: nextAccounts,
        _lastUpdated: nowIso,
      });

      return res.json({
        success: true,
        staff: newStaff,
        staffAccounts: nextAccounts,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Staff profile create error' });
    }
  });

  // GET Check Device Lock Status & Remote Unlock Epoch for a locked smartphone
  app.get('/api/auth/device-lock-status', (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (!memoryDb) loadDatabaseFromFile();
      const role = String(req.query.role || 'student').trim();
      const accountId = String(req.query.accountId || '').trim();
      const alwaysLockDevices = memoryDb?.schoolInfo?.alwaysLockDevices !== false;

      let unlockEpoch = 0;
      if (accountId) {
        if (role === 'student') {
          const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
          const found = studentsList.find((s) => s && s.id === accountId);
          unlockEpoch = Number.isFinite(Number(found?.unlockEpoch)) ? Number(found.unlockEpoch) : 0;
        } else {
          const accounts = ensureStarterStaffAccounts(memoryDb);
          const found = accounts.find((a) => a && a.id === accountId);
          unlockEpoch = Number.isFinite(Number(found?.unlockEpoch)) ? Number(found.unlockEpoch) : 0;
        }
      }

      return res.json({
        success: true,
        alwaysLockDevices,
        unlockEpoch,
        serverTime: Date.now(),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Lock status check failed' });
    }
  });

  // POST Verify Principal / Education Entrepreneur Password ONLY for In-Person Smartphone Unlock
  app.post('/api/auth/verify-office-unlock', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const rawPassword = String(req.body?.password || '');
      const normPass = normalizeDigitsServer(rawPassword).trim();
      if (!normPass) {
        return res.status(400).json({ success: false, message: 'অফিস প্রিন্সিপাল/উদ্যোক্তা পাসওয়ার্ড দিন।' });
      }

      const accounts = ensureStarterStaffAccounts(memoryDb);
      const isOfficeAuthorizer = (acc: any): boolean => {
        if (!acc || acc.status === 'pending' || acc.role !== 'official') return false;
        const cat = String(acc.categoryKey || '');
        const code = String(acc.staffCode || '').toUpperCase();
        return (
          cat === 'principal' ||
          cat === 'education_entrepreneur' ||
          acc.id === 'staff_principal_mitu' ||
          code === 'DL-PRN-01'
        );
      };

      const verifier = accounts.find((acc: any) => {
        if (!isOfficeAuthorizer(acc)) return false;
        const expected = normalizeDigitsServer(acc.password || '').trim();
        return expected.length > 0 && (normPass === expected || normPass.toLowerCase() === expected.toLowerCase());
      });

      if (!verifier) {
        return res.status(401).json({
          success: false,
          message: 'অফিস প্রিন্সিপাল বা শিক্ষা উদ্যোক্তার পাসওয়ার্ড মেলেনি!',
        });
      }

      return res.json({
        success: true,
        verifiedBy: {
          id: verifier.id,
          nameBn: verifier.nameBn,
          designationBn: normalizeStaffDesignation(verifier.designationBn),
          staffCode: verifier.staffCode,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Verification failed' });
    }
  });

  // POST Admin Device Lock Policy, Remote Unlock, & Credential Regeneration Controls
  app.post('/api/auth/device-lock', (req, res) => {
    try {
      if (!memoryDb) loadDatabaseFromFile();
      const staffPool = ensureStarterStaffAccounts(memoryDb);
      const authCheck = verifyOfficialSessionToken(req, staffPool);
      if (!authCheck.ok) {
        return res.status(401).json({ success: false, code: 'AUTH_REQUIRED', message: authCheck.message });
      }
      const { action, payload } = req.body || {};
      const nowIso = new Date().toISOString();

      if (action === 'set_global_policy') {
        const alwaysLockDevices = Boolean(payload?.alwaysLockDevices);
        const nextInfo = {
          ...(memoryDb?.schoolInfo && typeof memoryDb.schoolInfo === 'object' ? memoryDb.schoolInfo : {}),
          alwaysLockDevices,
          lockUpdatedAt: nowIso,
        };
        saveDatabaseToFile({
          ...(memoryDb || {}),
          schoolInfo: nextInfo,
          _lastUpdated: nowIso,
        });
        return res.json({
          success: true,
          alwaysLockDevices,
          lockUpdatedAt: nowIso,
        });
      }

      if (action === 'remote_unlock_account') {
        const targetType = payload?.targetType === 'staff' ? 'staff' : 'student';
        const accountId = String(payload?.accountId || '').trim();
        if (!accountId) {
          return res.status(400).json({ success: false, message: 'accountId required' });
        }

        if (targetType === 'staff') {
          const accounts = ensureStarterStaffAccounts(memoryDb);
          let newEpoch = 1;
          const nextAccounts = accounts.map((a: any) => {
            if (a && a.id === accountId) {
              newEpoch = (Number.isFinite(Number(a.unlockEpoch)) ? Number(a.unlockEpoch) : 0) + 1;
              return { ...a, unlockEpoch: newEpoch };
            }
            return a;
          });
          saveDatabaseToFile({
            ...(memoryDb || {}),
            staffAccounts: nextAccounts,
            _lastUpdated: nowIso,
          });
          return res.json({ success: true, targetType: 'staff', accountId, unlockEpoch: newEpoch, staffAccounts: nextAccounts });
        }

        const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
        let newEpoch = 1;
        const nextStudents = studentsList.map((s: any) => {
          if (s && s.id === accountId) {
            newEpoch = (Number.isFinite(Number(s.unlockEpoch)) ? Number(s.unlockEpoch) : 0) + 1;
            return { ...s, unlockEpoch: newEpoch };
          }
          return s;
        });
        saveDatabaseToFile({
          ...(memoryDb || {}),
          students: nextStudents,
          _lastUpdated: nowIso,
        });
        return res.json({ success: true, targetType: 'student', accountId, unlockEpoch: newEpoch, students: nextStudents });
      }

      if (action === 'regenerate_staff_password') {
        const staffId = String(payload?.staffId || '').trim();
        if (!staffId) {
          return res.status(400).json({ success: false, message: 'staffId required' });
        }
        const accounts = ensureStarterStaffAccounts(memoryDb);
        const usedPasswords = new Set<string>(
          accounts.filter((a: any) => a?.id !== staffId).map((a: any) => String(a?.password || '').trim())
        );
        let updatedStaff: any = null;
        const nextAccounts = accounts.map((a: any) => {
          if (a && a.id === staffId) {
            const nextPass = generateStaffPassword(a, usedPasswords);
            updatedStaff = { ...a, password: nextPass };
            return updatedStaff;
          }
          return a;
        });
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffAccounts: nextAccounts,
          _lastUpdated: nowIso,
        });
        return res.json({ success: true, staff: updatedStaff, staffAccounts: nextAccounts });
      }

      if (action === 'regenerate_all_staff_passwords') {
        const accounts = ensureStarterStaffAccounts(memoryDb);
        const principalAcc = accounts.find(
          (a: any) => a && (a.id === 'staff_principal_mitu' || String(a.staffCode || '').toUpperCase() === 'DL-PRN-01')
        );
        const usedPasswords = new Set<string>(
          principalAcc?.password ? [String(principalAcc.password).trim()] : ['admin123']
        );
        const nextAccounts = accounts.map((a: any) => {
          if (!a) return a;
          if (a.id === 'staff_principal_mitu' || String(a.staffCode || '').toUpperCase() === 'DL-PRN-01') {
            return a;
          }
          const nextPass = generateStaffPassword(a, usedPasswords);
          return { ...a, password: nextPass };
        });
        saveDatabaseToFile({
          ...(memoryDb || {}),
          staffAccounts: nextAccounts,
          _lastUpdated: nowIso,
        });
        return res.json({ success: true, staffAccounts: nextAccounts });
      }

      if (action === 'regenerate_student_pin') {
        const studentId = String(payload?.studentId || '').trim();
        if (!studentId) {
          return res.status(400).json({ success: false, message: 'studentId required' });
        }
        const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
        const usedPins = new Set<string>(
          studentsList.filter((s: any) => s?.id !== studentId).map((s: any) => String(s?.guardianPin || '').trim())
        );
        let updatedStudent: any = null;
        const nextStudents = ensureUniqueStudentCredentials(
          studentsList.map((s: any) => {
            if (s && s.id === studentId) {
              const newPin = generateUniquePin6(usedPins, `${s.id}-${Date.now()}-${Math.random()}`);
              updatedStudent = { ...s, guardianPin: newPin };
              return updatedStudent;
            }
            return s;
          })
        );
        saveDatabaseToFile({
          ...(memoryDb || {}),
          students: nextStudents,
          _lastUpdated: nowIso,
        });
        return res.json({ success: true, student: updatedStudent, students: nextStudents });
      }

      if (action === 'regenerate_all_student_pins') {
        const classIdFilter = payload?.classId && payload.classId !== 'all' ? String(payload.classId) : null;
        const studentsList: any[] = Array.isArray(memoryDb?.students) ? memoryDb.students : [];
        const usedPins = new Set<string>();
        if (classIdFilter) {
          for (const s of studentsList) {
            if (s && s.classId !== classIdFilter && s.guardianPin) {
              usedPins.add(String(s.guardianPin).trim());
            }
          }
        }
        let updatedCount = 0;
        const nextStudents = ensureUniqueStudentCredentials(
          studentsList.map((s: any, idx: number) => {
            if (!s) return s;
            if (classIdFilter && s.classId !== classIdFilter) return s;
            updatedCount++;
            const newPin = generateUniquePin6(usedPins, `${s.id}-${idx}-${Date.now()}`);
            return { ...s, guardianPin: newPin };
          })
        );
        saveDatabaseToFile({
          ...(memoryDb || {}),
          students: nextStudents,
          _lastUpdated: nowIso,
        });
        return res.json({ success: true, students: nextStudents, updatedCount });
      }

      return res.status(400).json({ success: false, message: 'Unknown device-lock action' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Device lock action error' });
    }
  });

  // =========================================================================
  // DYNAMIC PER-STUDENT PWA APP ICON & MANIFEST ENDPOINTS
  // Allows a student's passport-size photo to serve as smartphone home icon
  // =========================================================================
  const PWA_ICON_DIR = path.join(DATA_DIR, 'pwa-icons');
  if (!fs.existsSync(PWA_ICON_DIR)) {
    fs.mkdirSync(PWA_ICON_DIR, { recursive: true });
  }

  const sanitizeStudentPathId = (rawId: string): string =>
    rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'student';

  const decodeDataUrlBuffer = (dataUrl: string): { mime: string; buffer: Buffer } | null => {
    if (typeof dataUrl !== 'string') return null;
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) return null;
    try {
      return {
        mime: match[1],
        buffer: Buffer.from(match[2], 'base64'),
      };
    } catch {
      return null;
    }
  };

  app.post('/api/student-icon/:studentId', (req, res) => {
    try {
      const studentId = req.params.studentId;
      const safeId = sanitizeStudentPathId(studentId);
      const { icon192, icon512, maskable512, apple180 } = req.body || {};

      const studentDir = path.join(PWA_ICON_DIR, safeId);
      if (!fs.existsSync(studentDir)) {
        fs.mkdirSync(studentDir, { recursive: true });
      }

      const targets: { dataUrl: unknown; fileName: string }[] = [
        { dataUrl: icon192, fileName: '192.png' },
        { dataUrl: icon512, fileName: '512.png' },
        { dataUrl: maskable512, fileName: 'maskable-512.png' },
        { dataUrl: apple180, fileName: 'apple-touch-icon.png' },
      ];

      let written = 0;
      for (const item of targets) {
        if (typeof item.dataUrl !== 'string') continue;
        const decoded = decodeDataUrlBuffer(item.dataUrl);
        if (decoded && decoded.buffer.length > 0 && decoded.buffer.length <= 5 * 1024 * 1024) {
          fs.writeFileSync(path.join(studentDir, item.fileName), decoded.buffer);
          written += 1;
        }
      }

      return res.json({ success: true, written });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Icon save failed' });
    }
  });

  app.get('/api/student-icon/:studentId/:fileName', (req, res) => {
    const allowedFiles = new Set(['192.png', '512.png', 'maskable-512.png', 'apple-touch-icon.png']);
    const fileName = req.params.fileName;
    if (!allowedFiles.has(fileName)) {
      return res.status(404).end();
    }

    const studentId = req.params.studentId;
    const safeId = sanitizeStudentPathId(studentId);
    const cachedFile = path.join(PWA_ICON_DIR, safeId, fileName);

    res.setHeader('Cache-Control', 'no-cache, max-age=0');

    if (fs.existsSync(cachedFile)) {
      res.setHeader('Content-Type', 'image/png');
      return res.sendFile(cachedFile);
    }

    // Final fallback to academy default exact-dimension PNG icon until personalized canvas PNG is uploaded
    const publicFallbackName =
      fileName === '192.png'
        ? 'pwa-192x192.png'
        : fileName === 'maskable-512.png'
        ? 'pwa-maskable-512x512.png'
        : fileName === 'apple-touch-icon.png'
        ? 'apple-touch-icon.png'
        : 'pwa-512x512.png';

    const publicFile = path.join(__dirname, 'public', publicFallbackName);
    if (fs.existsSync(publicFile)) {
      res.setHeader('Content-Type', 'image/png');
      return res.sendFile(publicFile);
    }

    return res.status(404).end();
  });

  app.get('/api/student-manifest/:studentId', (req, res) => {
    if (!memoryDb) {
      loadDatabaseFromFile();
    }
    const studentId = req.params.studentId;
    const matchedStudent = Array.isArray(memoryDb?.students)
      ? memoryDb.students.find((s: any) => s && s.id === studentId)
      : null;

    const studentName = (matchedStudent?.nameBn || '').trim();
    let shortName = 'ডি-লিকন';
    if (studentName) {
      if (studentName.length <= 12) {
        shortName = studentName;
      } else {
        const parts = studentName.split(/\s+/);
        if (parts[0] && parts[0].length <= 12) {
          shortName =
            parts[1] && `${parts[0]} ${parts[1]}`.length <= 12
              ? `${parts[0]} ${parts[1]}`
              : parts[0];
        } else {
          shortName = studentName.slice(0, 12);
        }
      }
    }

    const versionQuery = typeof req.query.v === 'string' && req.query.v ? `?v=${encodeURIComponent(req.query.v)}` : '';
    const encodedId = encodeURIComponent(studentId);
    const startUrl = `/?guardian=${encodedId}&locked=1`;

    const manifestPayload = {
      id: startUrl,
      name: studentName ? `${studentName} — ডি-লিকন ড্যাশবোর্ড` : 'ডি-লিকন মডেল একাডেমী',
      short_name: shortName,
      description: studentName
        ? `${studentName}-এর ব্যক্তিগত শিক্ষার্থী ও অভিভাবক ড্যাশবোর্ড`
        : 'ডি-লিকন মডেল একাডেমী - ডিজিটাল রেজাল্ট ও অভিভাবক পোর্টাল',
      theme_color: '#091e42',
      background_color: '#091e42',
      display: 'standalone',
      start_url: startUrl,
      scope: '/',
      icons: [
        {
          src: `/api/student-icon/${encodedId}/192.png${versionQuery}`,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: `/api/student-icon/${encodedId}/512.png${versionQuery}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: `/api/student-icon/${encodedId}/maskable-512.png${versionQuery}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    };

    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.json(manifestPayload);
  });

  // =========================================================================
  // DIGITAL LIBRARY FILE UPLOAD, STREAMING, DOWNLOAD & METADATA ENDPOINTS
  // Stores uploaded PDFs, e-books, docs, slides & images safely on server disk
  // =========================================================================
  const LIBRARY_DIR = path.join(DATA_DIR, 'library_files');
  if (!fs.existsSync(LIBRARY_DIR)) {
    fs.mkdirSync(LIBRARY_DIR, { recursive: true });
  }

  const sanitizeLibraryId = (raw: string): string =>
    raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) || `lib_${Date.now()}`;

  const sanitizeLibraryFileName = (raw: string): string => {
    const base = path.basename(raw || 'material.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    return base.slice(0, 120) || 'material.pdf';
  };

  const decodeGenericDataUrl = (dataUrl: string): { mime: string; buffer: Buffer } | null => {
    if (typeof dataUrl !== 'string') return null;
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    try {
      return {
        mime: match[1].trim(),
        buffer: Buffer.from(match[2], 'base64'),
      };
    } catch {
      return null;
    }
  };

  const buildStarterPdfBuffer = (heading: string, lines: string[]): Buffer => {
    const escapePdfText = (txt: string) =>
      txt.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

    const textOps: string[] = [
      'BT',
      '/F1 18 Tf',
      '50 760 Td',
      `(${escapePdfText('D-Likon Model Academy - Digital Library')}) Tj`,
      '/F1 13 Tf',
      '0 -28 Td',
      `(${escapePdfText(heading)}) Tj`,
      '/F1 11 Tf',
      '0 -24 Td',
    ];
    for (const line of lines) {
      textOps.push(`(${escapePdfText(line)}) Tj`);
      textOps.push('0 -18 Td');
    }
    textOps.push('ET');
    const streamContent = textOps.join('\n');

    const obj1 = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
    const obj2 = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
    const obj3 =
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n';
    const obj4 = `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`;
    const obj5 = '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';

    const header = '%PDF-1.4\n';
    const offsets: number[] = [0];
    let body = header;
    for (const obj of [obj1, obj2, obj3, obj4, obj5]) {
      offsets.push(Buffer.byteLength(body, 'utf8'));
      body += obj;
    }
    const xrefStart = Buffer.byteLength(body, 'utf8');
    let xref = `xref\n0 6\n0000000000 65535 f \n`;
    for (let i = 1; i <= 5; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    return Buffer.from(body + xref + trailer, 'utf8');
  };

  const STARTER_PDF_CONTENT: Record<string, { fileName: string; heading: string; lines: string[] }> = {
    lib_starter_bangla_4: {
      fileName: 'bangla-class-4-ebook.pdf',
      heading: 'Class 4 Bangla E-Book & Study Guide (2026)',
      lines: [
        'Subject: Bangla | Class: Class 4 | Academic Year: 2026',
        'Includes chapter summaries, vocabulary exercises, and creative questions.',
        '1. Read each chapter carefully and practice word meanings.',
        '2. Complete all short questions and grammar exercises in your notebook.',
        'Uploaded by: Head Teacher, D-Likon Model Academy',
      ],
    },
    lib_starter_math_guide: {
      fileName: 'math-fraction-lecture.pdf',
      heading: 'Primary Mathematics Lecture Sheet - Fractions & Geometry',
      lines: [
        'Subject: Mathematics | Class: Class 4 | Chapter: Fractions, HCF & LCM',
        'Key Topics Covered:',
        '- Proper, Improper, and Mixed Fractions conversion',
        '- Addition and Subtraction of Fractions with Step-by-Step Examples',
        '- Prime Factorization Method for HCF and LCM',
        '- Practice Worksheet for Term Exam Preparation',
      ],
    },
    lib_starter_english_grammar: {
      fileName: 'english-grammar-handbook.pdf',
      heading: 'English Grammar & Vocabulary Handbook (All Classes)',
      lines: [
        'Subject: English | Scope: All Classes | Academic Year: 2026',
        'Essential Grammar Checklist:',
        '1. Parts of Speech (Noun, Pronoun, Verb, Adjective, Adverb)',
        '2. 12 Basic Tenses with Affirmative, Negative & Interrogative Forms',
        '3. Sentence Structure & Punctuation Rules',
        '4. Daily Vocabulary & Short Paragraph Templates',
      ],
    },
  };

  const findLibraryDiskFile = (materialId: string): string | null => {
    const safeId = sanitizeLibraryId(materialId);
    const prefix = `${safeId}__`;
    try {
      const files = fs.readdirSync(LIBRARY_DIR);
      const match = files.find((f) => f.startsWith(prefix));
      if (match) {
        return path.join(LIBRARY_DIR, path.basename(match));
      }
    } catch {
      // Ignore
    }
    return null;
  };

  const inferMimeFromExt = (fileName: string): string => {
    const ext = path.extname(fileName).toLowerCase();
    if (ext === '.pdf') return 'application/pdf';
    if (ext === '.epub') return 'application/epub+zip';
    if (ext === '.mobi') return 'application/x-mobipocket-ebook';
    if (ext === '.doc') return 'application/msword';
    if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === '.ppt') return 'application/vnd.ms-powerpoint';
    if (ext === '.pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (ext === '.xls') return 'application/vnd.ms-excel';
    if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (ext === '.txt') return 'text/plain; charset=utf-8';
    if (ext === '.png') return 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.webp') return 'image/webp';
    return 'application/octet-stream';
  };

  app.get('/api/library', (_req, res) => {
    if (!memoryDb) {
      loadDatabaseFromFile();
    }
    const items = Array.isArray(memoryDb?.libraryMaterials) ? memoryDb.libraryMaterials : [];
    return res.json({ success: true, items });
  });

  app.post('/api/library/upload', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accountsLib = ensureStarterStaffAccounts(memoryDb);
      if (req.headers.authorization) {
        const authCheck = verifyStaffSessionToken(req, accountsLib);
        if (authCheck.ok && authCheck.isTeacherReadOnly) {
          return res.status(403).json({
            success: false,
            code: 'TEACHER_READ_ONLY_MODE',
            message: TEACHER_READ_ONLY_MESSAGE,
          });
        }
      }
      const devLockLib = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsLib);
      if (devLockLib.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockLib.message,
        });
      }
      const {
        id,
        title,
        description,
        category,
        fileType,
        classId,
        subjectId,
        subjectNameBn,
        chapter,
        fileName,
        mimeType,
        fileSizeBytes,
        fileDataUrl,
        externalUrl,
        uploadedBy,
        uploadedByRole,
        academicYear,
      } = req.body || {};

      if (uploadedByRole === 'teacher') {
        return res.status(403).json({
          success: false,
          code: 'TEACHER_READ_ONLY_MODE',
          message: TEACHER_READ_ONLY_MESSAGE,
        });
      }

      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ success: false, message: 'মেটেরিয়ালের শিরোনাম আবশ্যক' });
      }

      const materialId = sanitizeLibraryId(id || `lib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const nowIso = new Date().toISOString();

      let finalFileName = sanitizeLibraryFileName(fileName || 'resource.pdf');
      let finalMime = typeof mimeType === 'string' && mimeType ? mimeType : inferMimeFromExt(finalFileName);
      let finalSize = Number(fileSizeBytes) || 0;
      let finalUrl = '';
      let isExternalUrl = false;

      if (typeof fileDataUrl === 'string' && fileDataUrl.startsWith('data:')) {
        const decoded = decodeGenericDataUrl(fileDataUrl);
        if (!decoded || decoded.buffer.length === 0) {
          return res.status(400).json({ success: false, message: 'ফাইল ডেটা সঠিকভাবে পড়া যায়নি' });
        }
        if (decoded.buffer.length > 42 * 1024 * 1024) {
          return res.status(413).json({ success: false, message: 'ফাইলটি ৪২ মেগাবাইটের বেশি হতে পারবে না' });
        }

        const diskFilePath = path.join(LIBRARY_DIR, `${materialId}__${finalFileName}`);
        fs.writeFileSync(diskFilePath, decoded.buffer);
        finalMime = decoded.mime || finalMime;
        finalSize = decoded.buffer.length;
        finalUrl = `/api/library/file/${encodeURIComponent(materialId)}/${encodeURIComponent(finalFileName)}`;
      } else if (typeof externalUrl === 'string' && externalUrl.trim()) {
        const trimmedUrl = externalUrl.trim();
        if (!/^https?:\/\//i.test(trimmedUrl)) {
          return res.status(400).json({ success: false, message: 'সঠিক http:// বা https:// লিংক দিন' });
        }
        finalUrl = trimmedUrl;
        isExternalUrl = true;
        finalFileName = sanitizeLibraryFileName(fileName || 'external-link');
        finalMime = mimeType || 'text/html';
      } else {
        return res.status(400).json({ success: false, message: 'অনুগ্রহ করে একটি ফাইল আপলোড করুন অথবা লিংক দিন' });
      }

      const material = {
        id: materialId,
        title: title.trim().slice(0, 240),
        description: typeof description === 'string' ? description.trim().slice(0, 1500) : '',
        category: category || 'pdf_lecture',
        fileType: fileType || (isExternalUrl ? 'link' : 'pdf'),
        classId: classId || 'all',
        subjectId: typeof subjectId === 'string' ? subjectId : '',
        subjectNameBn: typeof subjectNameBn === 'string' ? subjectNameBn : '',
        chapter: typeof chapter === 'string' ? chapter.trim().slice(0, 160) : '',
        fileName: finalFileName,
        mimeType: finalMime,
        fileSizeBytes: finalSize,
        fileUrl: finalUrl,
        isExternalUrl,
        uploadedBy: typeof uploadedBy === 'string' && uploadedBy.trim() ? uploadedBy.trim() : 'শিক্ষক',
        uploadedByRole: uploadedByRole === 'employee' ? 'employee' : 'official',
        downloadsCount: 0,
        academicYear: academicYear || '২০২৬',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const currentItems: any[] = Array.isArray(memoryDb?.libraryMaterials) ? memoryDb.libraryMaterials : [];
      const nextItems = [material, ...currentItems.filter((item) => item && item.id !== materialId)];

      saveDatabaseToFile({
        ...(memoryDb || {}),
        libraryMaterials: nextItems,
        _lastUpdated: nowIso,
      });

      return res.json({ success: true, material });
    } catch (err: any) {
      console.error('[Library Upload Error]:', err);
      return res.status(500).json({ success: false, message: err?.message || 'Library upload error' });
    }
  });

  app.put('/api/library/:id', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accountsLibPut = ensureStarterStaffAccounts(memoryDb);
      const devLockLibPut = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsLibPut);
      if (devLockLibPut.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockLibPut.message,
        });
      }
      const targetId = req.params.id;
      const updates = req.body || {};
      const currentItems: any[] = Array.isArray(memoryDb?.libraryMaterials) ? memoryDb.libraryMaterials : [];
      let updatedItem: any = null;
      const nowIso = new Date().toISOString();

      const nextItems = currentItems.map((item) => {
        if (item && item.id === targetId) {
          updatedItem = {
            ...item,
            ...(typeof updates.title === 'string' && updates.title.trim() ? { title: updates.title.trim().slice(0, 240) } : {}),
            ...(typeof updates.description === 'string' ? { description: updates.description.trim().slice(0, 1500) } : {}),
            ...(typeof updates.category === 'string' ? { category: updates.category } : {}),
            ...(typeof updates.classId === 'string' ? { classId: updates.classId } : {}),
            ...(typeof updates.subjectId === 'string' ? { subjectId: updates.subjectId } : {}),
            ...(typeof updates.subjectNameBn === 'string' ? { subjectNameBn: updates.subjectNameBn } : {}),
            ...(typeof updates.chapter === 'string' ? { chapter: updates.chapter.trim().slice(0, 160) } : {}),
            ...(typeof updates.academicYear === 'string' ? { academicYear: updates.academicYear } : {}),
            updatedAt: nowIso,
          };
          return updatedItem;
        }
        return item;
      });

      if (!updatedItem) {
        return res.status(404).json({ success: false, message: 'Material not found' });
      }

      saveDatabaseToFile({
        ...(memoryDb || {}),
        libraryMaterials: nextItems,
        _lastUpdated: nowIso,
      });

      return res.json({ success: true, material: updatedItem });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Update failed' });
    }
  });

  app.post('/api/library/:id/download', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const targetId = req.params.id;
      const currentItems: any[] = Array.isArray(memoryDb?.libraryMaterials) ? memoryDb.libraryMaterials : [];
      let found: any = null;

      const nextItems = currentItems.map((item) => {
        if (item && item.id === targetId) {
          found = {
            ...item,
            downloadsCount: (Number(item.downloadsCount) || 0) + 1,
          };
          return found;
        }
        return item;
      });

      if (found) {
        saveDatabaseToFile({
          ...(memoryDb || {}),
          libraryMaterials: nextItems,
          _lastUpdated: new Date().toISOString(),
        });
        return res.json({ success: true, downloadsCount: found.downloadsCount });
      }

      return res.json({ success: true, downloadsCount: 1 });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Download count failed' });
    }
  });

  app.delete('/api/library/:id', (req, res) => {
    try {
      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const accountsLibDel = ensureStarterStaffAccounts(memoryDb);
      const devLockLibDel = isDeveloperConfirmLockedForRequest(req, memoryDb, accountsLibDel);
      if (devLockLibDel.locked) {
        return res.status(403).json({
          success: false,
          code: 'DEVELOPER_CONFIRMED_LOCKED',
          message: devLockLibDel.message,
        });
      }
      const targetId = req.params.id;
      const safeId = sanitizeLibraryId(targetId);

      // Delete matching files from disk
      try {
        const files = fs.readdirSync(LIBRARY_DIR);
        for (const f of files) {
          if (f.startsWith(`${safeId}__`)) {
            fs.unlinkSync(path.join(LIBRARY_DIR, f));
          }
        }
      } catch {
        // Non-fatal
      }

      const currentItems: any[] = Array.isArray(memoryDb?.libraryMaterials) ? memoryDb.libraryMaterials : [];
      const nextItems = currentItems.filter((item) => item && item.id !== targetId);

      saveDatabaseToFile({
        ...(memoryDb || {}),
        libraryMaterials: nextItems,
        _lastUpdated: new Date().toISOString(),
      });

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Delete failed' });
    }
  });

  app.get('/api/library/file/:id/:fileName', (req, res) => {
    try {
      const materialId = req.params.id;
      const reqFileName = sanitizeLibraryFileName(req.params.fileName);
      let diskFile = findLibraryDiskFile(materialId);

      // Lazy-create starter curriculum PDF on disk if requested
      if (!diskFile && STARTER_PDF_CONTENT[materialId]) {
        const starter = STARTER_PDF_CONTENT[materialId];
        const safeId = sanitizeLibraryId(materialId);
        const generatedPath = path.join(LIBRARY_DIR, `${safeId}__${starter.fileName}`);
        const pdfBuf = buildStarterPdfBuffer(starter.heading, starter.lines);
        fs.writeFileSync(generatedPath, pdfBuf);
        diskFile = generatedPath;
      }

      if (!diskFile || !fs.existsSync(diskFile)) {
        return res.status(404).json({ success: false, message: 'File not found on server' });
      }

      if (!memoryDb) {
        loadDatabaseFromFile();
      }
      const meta = Array.isArray(memoryDb?.libraryMaterials)
        ? memoryDb.libraryMaterials.find((item: any) => item && item.id === materialId)
        : null;

      const contentType = meta?.mimeType || inferMimeFromExt(diskFile);
      const isDownload = req.query.download === '1' || req.query.download === 'true';
      const cleanDownloadName = sanitizeLibraryFileName(meta?.fileName || reqFileName);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${cleanDownloadName}"`
      );
      return res.sendFile(diskFile);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'File serve error' });
    }
  });

  // =========================================================================
  const httpServer = http.createServer(app);

  // Attach dedicated WebSocket server on /ws/gatepass for instant cross-device gatepass voice alerts
  const gatepassWss = new WebSocketServer({ noServer: true });

  gatepassWss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    let urlObj: URL | null = null;
    try {
      urlObj = new URL(req.url || '/ws/gatepass', 'http://localhost');
    } catch {
      urlObj = null;
    }

    const rawRoll = Number(urlObj?.searchParams.get('roll'));
    const clientEntry: GatepassWsClient = {
      ws,
      studentId: urlObj?.searchParams.get('studentId')?.trim() || '',
      portalId: urlObj?.searchParams.get('portalId')?.trim().toUpperCase() || '',
      classId: urlObj?.searchParams.get('classId')?.trim() || '',
      roll: !Number.isNaN(rawRoll) && rawRoll > 0 ? rawRoll : null,
      role: urlObj?.searchParams.get('role')?.trim() || 'student',
      isAlive: true,
    };
    gatepassWsClients.add(clientEntry);

    if (!memoryDb) {
      loadDatabaseFromFile();
    }
    const logs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
    const recentLogs =
      clientEntry.studentId || clientEntry.portalId || (clientEntry.classId && clientEntry.roll)
        ? logs
            .filter((l) =>
              logMatchesTargetStudent(
                l,
                clientEntry.studentId,
                clientEntry.portalId,
                clientEntry.classId,
                clientEntry.roll
              )
            )
            .slice(0, 10)
        : logs.slice(0, 20);

    const wsInitAccounts = clientEntry.role === 'official' ? ensureStarterStaffAccounts(memoryDb) : [];
    const wsInitAllStaffAtt: any[] =
      clientEntry.role === 'official' && Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
    const wsTodayDateStr = getSchoolTodayDateStr();
    const wsInitStaffAtt =
      clientEntry.role === 'official'
        ? wsInitAllStaffAtt.filter((r) => r && r.date === wsTodayDateStr).slice(0, 50)
        : undefined;
    const wsInitStaffSummary =
      clientEntry.role === 'official'
        ? computeStaffAttendanceSummary(wsInitAccounts, wsInitAllStaffAtt, wsTodayDateStr)
        : undefined;
    const wsInitStudentAtt =
      clientEntry.role === 'official'
        ? getTodayStudentAttendanceList(memoryDb, wsTodayDateStr)
        : undefined;

    try {
      ws.send(
        JSON.stringify({
          type: 'gatepass:init',
          serverTime: Date.now(),
          serverInstanceId: SERVER_INSTANCE_ID,
          logs: recentLogs,
          ...(clientEntry.role === 'official' || clientEntry.role === 'employee'
            ? {
                marksVersion: computeMarksVersionStamp(memoryDb),
                authorizedGateScannerIds: Array.isArray(memoryDb?.schoolInfo?.authorizedGateScannerIds)
                  ? memoryDb.schoolInfo.authorizedGateScannerIds
                  : [],
                gateScannerDelegationUpdatedAt: memoryDb?.schoolInfo?.gateScannerDelegationUpdatedAt || '',
                gateScannerDelegationUpdatedBy: memoryDb?.schoolInfo?.gateScannerDelegationUpdatedBy || '',
              }
            : {}),
          ...(clientEntry.role === 'official'
            ? {
                staffAccounts: wsInitAccounts,
                staffAttendance: wsInitStaffAtt,
                staffSummary: wsInitStaffSummary,
                todayStudentAttendance: wsInitStudentAtt,
              }
            : {}),
        })
      );
    } catch {
      // Ignore send error
    }

    ws.on('pong', () => {
      clientEntry.isAlive = true;
    });

    ws.on('message', (rawMsg) => {
      clientEntry.isAlive = true;
      try {
        const parsed = JSON.parse(String(rawMsg));
        if (parsed && parsed.type === 'subscribe') {
          clientEntry.studentId = String(parsed.studentId || '').trim();
          clientEntry.portalId = String(parsed.portalId || '').trim().toUpperCase();
          clientEntry.classId = String(parsed.classId || '').trim();
          const pRoll = Number(parsed.roll);
          clientEntry.roll = !Number.isNaN(pRoll) && pRoll > 0 ? pRoll : null;
          clientEntry.role = String(parsed.role || clientEntry.role).trim();
          const currentLogs: any[] = Array.isArray(memoryDb?.securityLogs) ? memoryDb.securityLogs : [];
          const subLogs =
            clientEntry.studentId || clientEntry.portalId || (clientEntry.classId && clientEntry.roll)
              ? currentLogs
                  .filter((l) =>
                    logMatchesTargetStudent(
                      l,
                      clientEntry.studentId,
                      clientEntry.portalId,
                      clientEntry.classId,
                      clientEntry.roll
                    )
                  )
                  .slice(0, 10)
              : currentLogs.slice(0, 20);
          const subAccounts = clientEntry.role === 'official' ? ensureStarterStaffAccounts(memoryDb) : [];
          const subStaffAttAll: any[] =
            clientEntry.role === 'official' && Array.isArray(memoryDb?.staffAttendance) ? memoryDb.staffAttendance : [];
          const subDate = getSchoolTodayDateStr();
          ws.send(
            JSON.stringify({
              type: 'gatepass:init',
              serverTime: Date.now(),
              serverInstanceId: SERVER_INSTANCE_ID,
              logs: subLogs,
              ...(clientEntry.role === 'official' || clientEntry.role === 'employee'
                ? {
                    marksVersion: computeMarksVersionStamp(memoryDb),
                    authorizedGateScannerIds: Array.isArray(memoryDb?.schoolInfo?.authorizedGateScannerIds)
                      ? memoryDb.schoolInfo.authorizedGateScannerIds
                      : [],
                    gateScannerDelegationUpdatedAt: memoryDb?.schoolInfo?.gateScannerDelegationUpdatedAt || '',
                    gateScannerDelegationUpdatedBy: memoryDb?.schoolInfo?.gateScannerDelegationUpdatedBy || '',
                  }
                : {}),
              ...(clientEntry.role === 'official'
                ? {
                    staffAccounts: subAccounts,
                    staffAttendance: subStaffAttAll.filter((r) => r && r.date === subDate).slice(0, 50),
                    staffSummary: computeStaffAttendanceSummary(subAccounts, subStaffAttAll, subDate),
                    todayStudentAttendance: getTodayStudentAttendanceList(memoryDb, subDate),
                  }
                : {}),
            })
          );
        } else if (parsed && parsed.type === 'ping') {
          ws.send(
            JSON.stringify({
              type: 'pong',
              serverTime: Date.now(),
              serverInstanceId: SERVER_INSTANCE_ID,
              clientSentAt: typeof parsed.clientSentAt === 'number' ? parsed.clientSentAt : null,
            })
          );
        }
      } catch {
        // Ignore malformed WS message
      }
    });

    ws.on('close', () => {
      gatepassWsClients.delete(clientEntry);
    });
    ws.on('error', () => {
      gatepassWsClients.delete(clientEntry);
    });
  });

  const wsHeartbeatTimer = setInterval(() => {
    for (const client of gatepassWsClients) {
      if (!client.isAlive) {
        try {
          client.ws.terminate();
        } catch {}
        gatepassWsClients.delete(client);
        continue;
      }
      client.isAlive = false;
      try {
        client.ws.ping();
      } catch {
        gatepassWsClients.delete(client);
      }
    }
  }, 25000);
  wsHeartbeatTimer.unref?.();

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      if (reqUrl.pathname === '/ws/gatepass') {
        gatepassWss.handleUpgrade(request, socket, head, (ws) => {
          gatepassWss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  // Guard: ensure unmatched /api/* routes always return JSON 404 rather than HTML SPA fallback
  app.use('/api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.status(404).json({
      success: false,
      code: 'API_ROUTE_NOT_FOUND',
      message: 'অনুরোধকৃত API রুট পাওয়া যায়নি।',
    });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE / STATIC PROD SERVING
  // =========================================================================
  const distPath = path.join(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distPath, 'index.html'));
  let useViteDev = !IS_PROD;
  let viteCreateServer: ((opts: any) => Promise<any>) | null = null;

  if (useViteDev) {
    try {
      const vitePkg = await import('vite');
      viteCreateServer = vitePkg.createServer;
    } catch {
      useViteDev = false;
    }
  }

  if (useViteDev && viteCreateServer) {
    const isHmrDisabled = process.env.DISABLE_HMR === 'true' || process.env.ENABLE_HMR !== 'true';

    // When HMR is disabled, Vite still injects /@vite/client which attempts a WebSocket handshake
    // that fails behind preview reverse-proxies ("WebSocket closed without opened.").
    // Serve a compatible no-WebSocket client shim so CSS/module helpers work with zero WS errors.
    if (isHmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
      });
    }

    const vite = await viteCreateServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (
        req.method === 'GET' &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/ws/') &&
        (req.path === '/' || !req.path.includes('.'))
      ) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    if (!hasDistBuild) {
      console.warn('[Server] Warning: dist/index.html not found in production/static mode.');
    }
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('sw-student-icon.js') ||
            filePath.endsWith('.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] D-Likon Model Academy full-stack server running on http://0.0.0.0:${PORT}`);
    console.log(`[Server] Database file location: ${DB_FILE}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});

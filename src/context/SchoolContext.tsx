import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  SchoolInfo,
  IdCardTemplateId,
  SchoolClass,
  Student,
  StudentExamRecord,
  ExamTerm,
  CalculatedStudentResult,
  SyllabusItem,
  StudyNote,
  QuestionPaper,
  Subject,
  StudentSubjectMark,
  SMSLog,
  SMSGatewayConfig,
  AttendanceStatus,
  DailyAttendanceRecord,
  StudentAttendanceSummary,
  AcademicCalendarEvent,
  FeeHead,
  FeeInvoice,
  PaymentRecord,
  StudentDueSummary,
  PaymentMethod,
  FeeInvoiceStatus,
  StudentFeeBillItem,
  SecurityGatepassLog,
  LibraryMaterial,
  LibraryCategory,
  LibraryFileType,
  ExplicitPhotoClearFlags,
  StudentPhotoRegistryEntry,
  PhotoIntegrityReport,
  StaffAccount,
  StaffActivityLog,
  StaffAttendanceRecord,
  StaffAttendanceRealtimeEvent,
  StaffLeaveRequest,
  StaffLeaveType,
  StaffRequisition,
  RequisitionCategory,
  ExamRoutine,
  EntrepreneurProfitPayout,
  StudentHandwritingAssessment,
  HandwritingGradeStatus,
  StudentDailyTrackingEntry,
  StudentTrackingEvent,
  StudentTrackingEventType,
  StudentDevelopmentProfile,
  StudentDevelopmentScales,
  StudentTargetAreaKey,
  SignupInvite,
  DevicePresenceRecord,
  StudentFinalMeritSlip,
  PrepExamMarks,
  MarkEntrySubmission,
  MarkEntrySubmissionStatus,
  DailyClassDiarySubjectEntry,
  DailyClassDiaryEntry,
  HonorCrestNoticePayload,
  AcademicSessionPromotionItem,
  AcademicSessionTransitionRecord,
  BookDistributionStudentEntry,
  BookDistributionYearState,
} from '../types';
import {
  DEFAULT_DEVELOPMENT_SCALES,
  TARGET_AREA_META,
  clampScale,
  computeJadurKagojScaleFromStats,
} from '../utils/studentDevelopment';
import { idbSet, idbGet } from '../utils/indexedDbStorage';
import { compressImageBase64, compressPhotoForCloud } from '../utils/imageCompressor';
import {
  auditAndRepairLocalStudentPhotos,
  buildStudentRelationKey,
  CLASS_1_TO_8_IDS,
  isValidImageReference,
  reconcileStudentPhotoReferences,
} from '../utils/studentPhotoIntegrity';
import {
  getCloudPendingStudentOutboxEntries,
  getPendingStudentMutationCount,
  getPendingStudentTombstones,
  getServerPendingStudentOutboxEntries,
  getStudentOutboxEntry,
  hydrateStudentOutboxFromIdb,
  isStudentTombstoned,
  markStudentOutboxConfirmed,
  markStudentTombstoneConfirmed,
  mergeStudentMetadataByTimestamp,
  recordStudentDeleteTombstones,
  recordStudentUpsertOutbox,
  subscribeStudentMutationStore,
} from '../utils/studentMutationStore';
import {
  DEFAULT_SCHOOL_INFO,
  DEFAULT_CLASSES,
  DEFAULT_EXAM_TERMS,
  INITIAL_STUDENTS,
  INITIAL_EXAM_RECORDS,
  INITIAL_SYLLABI,
  INITIAL_NOTES,
  INITIAL_QUESTION_PAPERS,
  INITIAL_ATTENDANCE_RECORDS,
  INITIAL_CALENDAR_EVENTS,
  reconcileDefaultCalendarEvents,
  DEFAULT_FEE_HEADS,
  INITIAL_FEE_INVOICES,
  INITIAL_PAYMENT_RECEIPTS,
  INITIAL_LIBRARY_MATERIALS,
} from '../data/defaultData';
import {
  calculateGrade,
  formatGpa,
  getOverallGradeFromGpa,
  getStudentPortalId,
  toBengaliOrdinal,
  toBengaliNumber,
  normalizeBengaliDigits,
} from '../utils/bengali';
import { numberToBengaliWords } from '../utils/bengaliWords';
import {
  auth,
  isFirestoreWriteQuotaExhausted,
  isQuotaExhaustedError,
  markFirestoreWriteQuotaExhausted,
  resetFirestoreWriteQuotaCooldown,
  onAuthStateChanged,
  resolvePendingGoogleRedirect,
  signInWithGoogleCloudSync,
  signOutCloudSync,
  User,
} from '../firebase';
import {
  acknowledgeSecurityLogInFirestore,
  authorizeScannerUidInFirestore,
  batchPushStudentsToFirestore,
  checkCloudStaffAccess,
  CloudStaffAccessStatus,
  deleteLibraryMaterialFromFirestore,
  deleteStaffLeaveFromFirestore,
  deleteStudentsFromFirestore,
  ensureSchoolDocument,
  pullAllAcademicDataFromFirestore,
  pullLatestCloudDailyAttendance,
  pullLatestCloudSecurityLogs,
  pullLatestCloudStaffAttendance,
  pullLibraryMaterialsFromFirestore,
  pullSchoolConfigFromFirestore,
  pullStaffAccountsFromFirestore,
  pullStaffActivitiesFromFirestore,
  pullStaffLeavesFromFirestore,
  pullStudentsFromFirestore,
  pushDailyAttendanceToFirestore,
  pushSecurityLogToFirestore,
  pushStaffActivityToFirestore,
  pushStaffAttendanceToFirestore,
  pushStaffLeaveToFirestore,
  isGuardianBindingCachedLocally,
  registerGuardianSubscription,
  subscribeBootstrapGuardianSubscribersMirror,
  subscribeCloudDailyAttendance,
  subscribeCloudSchoolConfig,
  subscribeCloudSecurityLogs,
  subscribeCloudStaffAttendance,
  subscribeCloudStaffLeaves,
  subscribeCloudStudents,
  subscribeCloudLibraryMaterials,
  subscribeSchoolLockPolicy,
  syncAuthorizedStaffEmailsToFirestore,
  syncLibraryMaterialToFirestore,
  syncSchoolLockPolicyToFirestore,
  syncStaffAccountToFirestore,
  deleteStaffAccountFromFirestore,
  syncStudentDreamGalleryToFirestore,
  syncStudentRecordToFirestore,
  GuardianSubscriberSummary,
  pushSignupInviteToFirestore,
  subscribeCloudSignupInvites,
  subscribeCloudDevicePresence,
  subscribeCloudGuardianSubscribersForAdmin,
  upsertFinalMeritSlipInFirestore,
  upsertFinalMeritSlipsBatchInFirestore,
  updateGuardianMeritCommentInFirestore,
  subscribeCloudFinalMeritSlips,
  upsertExamRecordsInFirestore,
  subscribeCloudExamRecords,
  upsertMarkSubmissionsInFirestore,
  subscribeCloudMarkEntrySubmissions,
  upsertSchoolConfigInFirestore,
  syncDeveloperConfirmLockToFirestore,
  upsertStudentDailyTrackerToFirestore,
  subscribeCloudStudentDailyTrackers,
  pullLatestCloudStudentDailyTrackers,
  upsertStudentDevelopmentProfileToFirestore,
  subscribeCloudStudentDevelopmentProfiles,
  pullLatestCloudStudentDevelopmentProfiles,
  createStudentTrackingEventInFirestore,
  subscribeCloudStudentTrackingEvents,
  pullLatestCloudStudentTrackingEvents,
  upsertDailyDiaryToFirestore,
  deleteDailyDiaryFromFirestore,
  subscribeCloudDailyDiaries,
  pullLatestCloudDailyDiaries,
  upsertPublicHonorCrestNoticeInFirestore,
  fetchPublicHonorCrestNoticeFromFirestore,
  pruneExtraAcademicDocsFromFirestore,
  OperationalCloudSnapshot,
  pushOperationalSnapshotToFirestore,
  pullOperationalSnapshotFromFirestore,
} from '../services/firestoreSyncService';
import { parseJsonApiResponse } from '../utils/apiResponse';
import {
  getLocalSignupInvites,
  mergeSignupInviteLists,
  normalizeSignupInviteDisplay,
  saveLocalSignupInvites,
} from '../utils/inviteToken';
import {
  getActivePortalSession,
  getLocalStaffAccounts,
  getLocalStaffActivities,
  getLocalStaffAttendance,
  getLocalStaffLeaves,
  getLocalStaffRequisitions,
  getOfficialAuthHeaders,
  getStaffOrOfficialAuthHeaders,
  isActiveSessionTeacherReadOnly,
  isCoreDataLockedForActiveSession,
  safeFetchJson,
  saveLocalStaffAccounts,
  saveLocalStaffActivities,
  saveLocalStaffAttendance,
  saveLocalStaffLeaves,
  saveLocalStaffRequisitions,
} from '../utils/portalAuthFallback';
import {
  computeStaffWorkedMinutes,
  formatWorkedDurationBn,
  getDhakaTodayIso,
  getDesignationMeta,
  hasStaffCardScanAuthority,
  isDeveloperOfficialAccount,
  isPrincipalAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import {
  isCanonicalMokhlesEntrepreneurDuplicate,
  isCanonicalPrincipalDuplicate,
  mergeCanonicalStaffRoster,
} from '../utils/staffDirectorySeed';
import {
  ensureUniqueStudentCredentials,
  generateStaffPassword,
  generateUniquePin6,
  isWeakOrDefaultPin,
} from '../utils/credentialGenerator';
import {
  buildStudentIdentityKey,
  deduplicateStudentsList,
  mergeStudentRecordsPreserveWinner,
} from '../utils/studentDedupe';
import {
  computeSubjectMarksSplit,
  mergeExamRecordsMaps,
  mergeStudentExamRecord,
  normalizeAcademicYearKey,
  normalizeAndComputeSubjectMark,
  roundMarkClean,
} from '../utils/examRecordsMerge';
import {
  normalizeSchoolClassesSubjects,
  reconcileClass7OrphanExamMarks,
} from '../utils/classSubjectsNormalize';
import {
  buildFinalMeritSlipId,
  mergeFinalMeritSlip,
  mergeFinalMeritSlipsMap,
} from '../utils/finalMeritSlip';
import {
  buildMarkSubmissionId,
  mergeMarkEntrySubmission,
  mergeMarkEntrySubmissionsMap,
} from '../utils/markApproval';

export interface PendingMarkDelta {
  key: string; // `${recordId}::${subjectId || '__meta__'}`
  recordId: string;
  studentId: string;
  examId: string;
  academicYear: string;
  classId: string;
  section: string;
  subjectId?: string;
  markData?: {
    examMarks?: number | null;
    monthlyMarks20?: number | null;
    updatedAt: string;
  };
  meta?: {
    workingDays?: number;
    attendance?: number;
    teacherRemarks?: string;
    metaUpdatedAt: string;
  };
}

const PENDING_MARKS_QUEUE_KEY = 'dlikon_pending_marks_queue_v1';
const FAILED_MARKS_BACKUP_KEY = 'dlikon_failed_marks_backup_v1';
const SAFE_MARKS_BATCH_SIZE = 50;

const BN_DIGIT_CHARS = '০১২৩৪৫৬৭৮৯';
function normalizeDigitsForSync(val: any): string {
  const raw = typeof val === 'string' || typeof val === 'number' ? String(val) : '';
  return raw.replace(/[০-৯]/g, (ch) => String(BN_DIGIT_CHARS.indexOf(ch)));
}

function parseOptionalMarkNum(val: any): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const cleaned = normalizeDigitsForSync(val).trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function readQuarantinedMarksBackup(): Array<{ item: any; reason: string; backedUpAt: string }> {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAILED_MARKS_BACKUP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendQuarantinedMarkBackup(item: any, reason: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const existing = readQuarantinedMarksBackup();
    existing.push({
      item,
      reason: String(reason || 'HTTP 400'),
      backedUpAt: new Date().toISOString(),
    });
    const capped = existing.slice(-2000);
    localStorage.setItem(FAILED_MARKS_BACKUP_KEY, JSON.stringify(capped));
    return capped.length;
  } catch {
    return 0;
  }
}

function repairAndNormalizePendingDelta(
  raw: any,
  studentsList?: Student[],
  examTermsList?: ExamTerm[],
  defaultYear = '২০২৬'
): PendingMarkDelta | null {
  if (!raw || typeof raw !== 'object') return null;
  const str = (v: any) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

  let studentId = str(raw.studentId);
  let examId = str(raw.examId);
  let academicYear = str(raw.academicYear);
  let classId = str(raw.classId);
  let section = str(raw.section);
  let subjectId = str(raw.subjectId);

  const rawKey = str(raw.key);
  const keyParts = rawKey.includes('::') ? rawKey.split('::') : [];
  const rawRecordId = str(raw.recordId) || keyParts[0] || '';
  if (!subjectId && keyParts[1] && keyParts[1] !== '__meta__') {
    subjectId = keyParts[1].trim();
  }

  if (rawRecordId && (!studentId || !examId || !academicYear)) {
    const knownExam = Array.isArray(examTermsList)
      ? examTermsList.find((t) => t?.id && rawRecordId.includes(`_${t.id.trim()}_`))
      : undefined;
    if (knownExam) {
      const token = `_${knownExam.id.trim()}_`;
      const idx = rawRecordId.indexOf(token);
      if (!studentId) studentId = rawRecordId.slice(0, idx).trim();
      if (!examId) examId = knownExam.id.trim();
      if (!academicYear) academicYear = rawRecordId.slice(idx + token.length).trim();
    } else {
      const parts = rawRecordId.split('_');
      if (parts.length >= 3) {
        if (!academicYear) academicYear = parts[parts.length - 1].trim();
        if (!examId) examId = parts[parts.length - 2].trim();
        if (!studentId) studentId = parts.slice(0, parts.length - 2).join('_').trim();
      }
    }
  }

  academicYear = normalizeAcademicYearKey(academicYear || defaultYear) || '২০২৬';
  if (studentId && Array.isArray(studentsList)) {
    const stu = studentsList.find((s) => s && s.id === studentId);
    if (stu) {
      if (!classId && stu.classId) classId = str(stu.classId);
      if (!section && stu.section) section = str(stu.section);
    }
  }

  if (!studentId || !examId || !academicYear || !classId) return null;

  const markSrc =
    raw.markData && typeof raw.markData === 'object'
      ? raw.markData
      : raw.marks && typeof raw.marks === 'object'
      ? raw.marks
      : null;

  let normalizedMarkData: PendingMarkDelta['markData'] | undefined;
  if (subjectId && markSrc) {
    const parsedExam = parseOptionalMarkNum(
      markSrc.examMarks !== undefined ? markSrc.examMarks : markSrc.obtainedMarks
    );
    const parsedMonthly = parseOptionalMarkNum(markSrc.monthlyMarks20);
    if (parsedExam !== undefined || parsedMonthly !== undefined) {
      normalizedMarkData = {
        ...(parsedExam !== undefined ? { examMarks: parsedExam } : {}),
        ...(parsedMonthly !== undefined ? { monthlyMarks20: parsedMonthly } : {}),
        updatedAt: typeof markSrc.updatedAt === 'string' && markSrc.updatedAt ? markSrc.updatedAt : new Date().toISOString(),
      };
    }
  }

  let normalizedMeta: PendingMarkDelta['meta'] | undefined;
  if (raw.meta && typeof raw.meta === 'object') {
    const workingDays = parseOptionalMarkNum(raw.meta.workingDays);
    const attendance = parseOptionalMarkNum(raw.meta.attendance);
    const hasRemarks = typeof raw.meta.teacherRemarks === 'string';
    if (
      (workingDays !== undefined && workingDays !== null) ||
      (attendance !== undefined && attendance !== null) ||
      hasRemarks
    ) {
      normalizedMeta = {
        ...(workingDays !== undefined && workingDays !== null ? { workingDays } : {}),
        ...(attendance !== undefined && attendance !== null ? { attendance } : {}),
        ...(hasRemarks ? { teacherRemarks: String(raw.meta.teacherRemarks) } : {}),
        metaUpdatedAt:
          typeof raw.meta.metaUpdatedAt === 'string' && raw.meta.metaUpdatedAt
            ? raw.meta.metaUpdatedAt
            : new Date().toISOString(),
      };
    }
  }

  if (!normalizedMarkData && !normalizedMeta) return null;

  const recordId = `${studentId}_${examId}_${academicYear}`;
  const key = rawKey || `${recordId}::${normalizedMarkData && subjectId ? subjectId : '__meta__'}`;

  return {
    key,
    recordId,
    studentId,
    examId,
    academicYear,
    classId,
    section,
    ...(normalizedMarkData && subjectId ? { subjectId, markData: normalizedMarkData } : {}),
    ...(normalizedMeta ? { meta: normalizedMeta } : {}),
  };
}

function readInitialPendingMarksQueue(): Map<string, PendingMarkDelta> {
  const map = new Map<string, PendingMarkDelta>();
  if (typeof window === 'undefined') return map;
  try {
    const raw = localStorage.getItem(PENDING_MARKS_QUEUE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const repaired = repairAndNormalizePendingDelta(item);
        if (repaired) {
          map.set(repaired.key, repaired);
        } else if (item && typeof item === 'object') {
          // Keep raw item in queue so runtime repair with full students/examTerms can try again without losing data
          const fallbackKey =
            (typeof item.key === 'string' && item.key.trim()) ||
            `legacy_${map.size}_${Date.now()}`;
          map.set(fallbackKey, { ...item, key: fallbackKey });
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return map;
}

function getActiveActorDisplayName(): string {
  if (typeof window === 'undefined') return 'শিক্ষক';
  try {
    const raw = localStorage.getItem('dlikon_portal_auth_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.displayName) return String(parsed.displayName);
    }
    for (const lockKey of ['dlikon_locked_device_v2', 'dlikon_locked_device_v1']) {
      const lockedRaw = localStorage.getItem(lockKey);
      if (!lockedRaw) continue;
      const locked = JSON.parse(lockedRaw);
      if (locked?.session?.displayName) return String(locked.session.displayName);
    }
  } catch {
    // Ignore
  }
  return 'শিক্ষক';
}

interface SchoolContextType {
  schoolInfo: SchoolInfo;
  updateSchoolInfo: (info: Partial<SchoolInfo>) => void;
  approveIdCardTemplate: (
    templateId: IdCardTemplateId
  ) => Promise<{ ok: boolean; message: string; schoolInfo?: SchoolInfo }>;
  classes: SchoolClass[];
  updateClasses: (classes: SchoolClass[]) => void;
  updateClassSubjects: (classId: string, subjects: Subject[]) => void;
  addSubjectToClass: (classId: string, subjectData: Omit<Subject, 'id' | 'classId'>) => Subject;
  addSubjectToMultipleClasses: (classIds: string[], subjectData: Omit<Subject, 'id' | 'classId'>) => void;
  updateSubjectInClass: (classId: string, subject: Subject) => void;
  deleteSubjectFromClass: (classId: string, subjectId: string) => void;
  reorderClassSubjects: (classId: string, subjects: Subject[]) => void;
  copySubjectsBetweenClasses: (sourceClassId: string, targetClassId: string, mode?: 'replace' | 'append') => void;
  resetClassSubjectsToDefault: (classId: string) => void;
  examTerms: ExamTerm[];
  students: Student[];
  addStudent: (student: Omit<Student, 'id'>) => Student;
  addStudentWithCloudConfirm: (student: Omit<Student, 'id'>) => Promise<{
    ok: boolean;
    student?: Student;
    cloudSaved: boolean;
    serverSaved: boolean;
    error?: string;
  }>;
  updateStudent: (
    student: Student,
    options?: { explicitPhotoClear?: ExplicitPhotoClearFlags; explicitDreamGalleryClear?: boolean }
  ) => Promise<boolean>;
  updateStudentPhoto: (
    studentId: string,
    role: 'student' | 'father' | 'mother' | 'parents_couple',
    base64: string
  ) => Promise<{ ok: boolean; avatarUrl: string; message: string }>;
  batchUpdateStudentPhotos: (
    items: {
      id: string;
      avatarUrl?: string;
      fatherAvatarUrl?: string;
      motherAvatarUrl?: string;
      parentsCoupleAvatarUrl?: string;
      photoUpdatedAt?: string;
    }[]
  ) => Promise<{ ok: boolean; updatedCount: number; message: string }>;
  deleteStudent: (studentId: string) => void;
  bulkImportStudents: (
    students: Omit<Student, 'id'>[],
    options?: {
      mode?: 'append' | 'upsert' | 'replace';
      targetClassId?: string;
      targetClassIds?: string[];
      targetSection?: string;
    }
  ) => number;
  moveStudentsToClass: (studentIds: string[], targetClassId: string, targetSection?: string) => number;
  deleteStudentsByClass: (classId: string, section?: string) => number;
  deleteMultipleStudents: (studentIds: string[]) => number;
  examRecords: Record<string, StudentExamRecord>;
  marksSyncStatus: 'idle' | 'pending' | 'syncing' | 'synced' | 'error';
  marksSyncFailureKind: 'auth_redirect' | 'auth_token' | 'static_no_cloud' | 'network' | 'server' | null;
  pendingMarksCount: number;
  quarantinedMarksCount: number;
  pendingStudentSyncCount: number;
  flushPendingStudentMutations: () => Promise<{ ok: boolean; syncedCount: number; error?: string }>;
  marksSyncError: string | null;
  lastMarksSyncedAt: string | null;
  lastRemoteMarksUpdate: { at: number; updatedBy?: string; recordIds: string[] } | null;
  flushPendingMarksSync: (
    explicitUpdates?: PendingMarkDelta[]
  ) => Promise<{ ok: boolean; savedCount: number; message?: string; failureKind?: string }>;
  syncAcademicMarksFromServer: () => Promise<boolean>;
  exportPendingMarksBackup: () => number;
  upsertExamRecordsFromServer: (
    recordsMap: Record<string, StudentExamRecord>,
    options?: {
      suppressAutoPush?: boolean;
      isRemoteBroadcast?: boolean;
      updatedBy?: string;
      senderClientId?: string;
    }
  ) => void;
  saveMarkRecord: (
    studentId: string,
    examId: string,
    academicYear: string,
    classId: string,
    section: string,
    subjectId: string,
    markData: Partial<StudentSubjectMark>,
    meta?: { workingDays?: number; attendance?: number; teacherRemarks?: string }
  ) => void;
  bulkSaveSubjectMarks: (
    examId: string,
    academicYear: string,
    classId: string,
    section: string,
    subjectId: string,
    studentMarks: { studentId: string; examMarks: number | null; monthlyMarks20: number | null }[]
  ) => void;
  getCalculatedResultsForClass: (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ) => CalculatedStudentResult[];
  syllabi: SyllabusItem[];
  addSyllabus: (item: Omit<SyllabusItem, 'id' | 'createdAt'>) => void;
  deleteSyllabus: (id: string) => void;
  notes: StudyNote[];
  addNote: (note: Omit<StudyNote, 'id' | 'createdAt'>) => void;
  deleteNote: (id: string) => void;
  questionPapers: QuestionPaper[];
  addQuestionPaper: (paper: Omit<QuestionPaper, 'id' | 'createdAt'>) => void;
  deleteQuestionPaper: (id: string) => void;
  // Digital Library Module
  libraryMaterials: LibraryMaterial[];
  uploadLibraryMaterial: (params: {
    title: string;
    description?: string;
    category: LibraryCategory;
    fileType: LibraryFileType;
    classId: string;
    subjectId?: string;
    subjectNameBn?: string;
    chapter?: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    fileDataUrl?: string;
    externalUrl?: string;
    uploadedBy: string;
    uploadedByRole?: 'official' | 'employee';
    academicYear: string;
  }) => Promise<{ success: boolean; material?: LibraryMaterial; message?: string }>;
  updateLibraryMaterial: (
    id: string,
    updates: Partial<
      Pick<
        LibraryMaterial,
        'title' | 'description' | 'category' | 'classId' | 'subjectId' | 'subjectNameBn' | 'chapter' | 'academicYear'
      >
    >
  ) => Promise<{ success: boolean; message?: string }>;
  deleteLibraryMaterial: (id: string) => Promise<void>;
  trackLibraryDownload: (id: string) => Promise<void>;
  exportDatabaseBackup: () => void;
  importDatabaseBackup: (jsonContent: string) => { success: boolean; message: string };
  resetToDefaultData: () => void;
  selectedYear: string;
  setSelectedYear: (year: string) => void;
  selectedExamId: string;
  setSelectedExamId: (examId: string) => void;
  selectedClassId: string;
  setSelectedClassId: (classId: string) => void;
  selectedSection: string;
  setSelectedSection: (sec: string) => void;
  smsLogs: SMSLog[];
  addSMSLog: (log: Omit<SMSLog, 'id' | 'sentAt'>) => void;
  deleteSMSLog: (id: string) => void;
  clearSMSLogs: () => void;
  smsGatewayConfig: SMSGatewayConfig;
  updateSMSGatewayConfig: (cfg: Partial<SMSGatewayConfig>) => void;
  sendSingleSMS: (
    phone: string,
    messageText: string,
    recipientName: string,
    meta?: {
      roll?: number;
      className?: string;
      messageType?: SMSLog['messageType'];
      channel?: SMSLog['channel'];
    }
  ) => Promise<{ success: boolean; message: string }>;
  sendBatchSMS: (
    items: {
      phone: string;
      text: string;
      recipientName: string;
      roll?: number;
      className?: string;
    }[],
    messageType: SMSLog['messageType']
  ) => Promise<{ sentCount: number; failedCount: number }>;
  // Attendance Module
  attendanceRecords: Record<string, DailyAttendanceRecord>;
  saveDailyAttendance: (
    classId: string,
    section: string,
    date: string,
    academicYear: string,
    records: Record<string, { status: AttendanceStatus; remarks?: string }>
  ) => void;
  markStudentAttendanceFromScan: (
    student: Pick<Student, 'id' | 'classId' | 'section' | 'academicYear'>,
    action: 'entry' | 'exit',
    timestampIso?: string
  ) => { date: string; classId: string; section: string };
  upsertAttendanceRecordFromServer: (
    record: DailyAttendanceRecord,
    options?: { suppressAutoPush?: boolean }
  ) => void;
  getDailyAttendance: (classId: string, section: string, date: string) => DailyAttendanceRecord | undefined;
  getMonthlyAttendance: (
    classId: string,
    section: string,
    year: string,
    month: number
  ) => {
    daysInMonth: number[];
    recordsByDate: Record<string, DailyAttendanceRecord>;
    summaries: StudentAttendanceSummary[];
    classAveragePercentage: number;
    totalWorkingDays: number;
  };
  calculateStudentAttendanceMetrics: (
    studentId: string,
    classId: string,
    academicYear: string
  ) => {
    totalWorkingDays: number;
    presentDays: number;
    absentDays: number;
    lateDays: number;
    leaveDays: number;
    percentage: number;
  };
  syncAttendanceToExamRecords: (
    classId: string,
    examId: string,
    academicYear: string,
    workingDaysOverride?: number
  ) => { updatedCount: number };
  saveBatchTermAttendance: (params: {
    examId: string;
    academicYear: string;
    classId: string;
    entries: Array<{
      studentId: string;
      section?: string;
      workingDays?: number;
      attendance?: number;
    }>;
  }) => Promise<{ savedCount: number; synced: boolean; message?: string }>;
  // Academic Calendar Module
  calendarEvents: AcademicCalendarEvent[];
  addCalendarEvent: (event: Omit<AcademicCalendarEvent, 'id'>) => AcademicCalendarEvent;
  updateCalendarEvent: (event: AcademicCalendarEvent) => void;
  deleteCalendarEvent: (eventId: string) => void;
  resetCalendarEvents: () => void;
  // Exam Routines Module (for Admit Card QR Attendance & Guardian Schedule Alerts)
  examRoutines: ExamRoutine[];
  upsertExamRoutine: (routine: Omit<ExamRoutine, 'updatedAt'> & { updatedAt?: string }) => ExamRoutine;
  deleteExamRoutine: (routineId: string) => void;
  // Student Fees, Dues & Receipts Module
  feeHeads: FeeHead[];
  updateFeeHeads: (heads: FeeHead[]) => void;
  feeInvoices: FeeInvoice[];
  createFeeInvoice: (invoice: Omit<FeeInvoice, 'id' | 'createdAt' | 'dueAmount' | 'status'> & { id?: string }) => FeeInvoice;
  updateFeeInvoice: (invoice: FeeInvoice) => void;
  deleteFeeInvoice: (id: string) => void;
  generateClassMonthlyBill: (params: {
    classId: string;
    section?: string;
    academicYear: string;
    title: string;
    billMonthYear: string;
    headIds: string[];
    dueDate: string;
    customFine?: number;
  }) => { createdCount: number };
  feeReceipts: PaymentRecord[];
  collectFeePayment: (params: {
    studentId: string;
    invoiceId?: string;
    paidAmount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
    collectedBy: string;
    notes?: string;
    itemsBreakdown?: { nameBn: string; amount: number }[];
  }) => PaymentRecord;
  deletePaymentReceipt: (id: string) => void;
  getStudentDueSummary: (studentId: string) => StudentDueSummary | null;
  getClassDueOverview: (
    classId: string,
    section?: string
  ) => {
    totalBilled: number;
    totalCollected: number;
    totalDue: number;
    collectionRate: number;
    studentCount: number;
    dueStudentCount: number;
  };
  // Digital Security & Gatepass Module
  securityLogs: SecurityGatepassLog[];
  addSecurityLog: (
    log: Omit<SecurityGatepassLog, 'id' | 'timestamp'> & { id?: string; timestamp?: string },
    options?: { suppressAutoPush?: boolean }
  ) => SecurityGatepassLog;
  updateSecurityLogEtiquette: (logId: string, replyText: string) => Promise<void>;
  acknowledgeSecurityLog: (
    logId: string,
    guardianResponse: string,
    acknowledgedBy?: string
  ) => Promise<void>;
  clearSecurityLogs: () => void;
  clearAllStudents: () => Promise<void>;
  scanAndRecoverBrowserData: () => Promise<{ studentCount: number; recoveredPhotoCount?: number; message: string }>;
  verifyAndRepairPhotoIntegrity: () => Promise<PhotoIntegrityReport>;
  // Multi-Device Server Synchronization
  isServerSyncing: boolean;
  serverSyncStatus: 'synced' | 'syncing' | 'offline' | 'error';
  syncErrorMessage: string | null;
  lastSyncedTime: string;
  forceServerSync: () => Promise<void>;
  seedParentDetailsForClass: (classId: string) => number;
  // Real-time Firebase Cloud Sync (works across Vercel, PC & mobile PWA)
  cloudUser: User | null;
  cloudSyncError: string | null;
  cloudUnauthorizedDomain: string | null;
  cloudPushAuthorized: boolean | null;
  cloudStaffAccess: CloudStaffAccessStatus;
  cloudConnectionStatus: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  cloudGuardianBindingState: {
    status: 'idle' | 'binding' | 'bound' | 'needs_official_init' | 'error';
    studentId?: string;
    error?: string;
  };
  isCloudPhotoSyncing: boolean;
  cloudPhotoSyncProgress: { done: number; total: number } | null;
  connectCloudSync: () => Promise<boolean>;
  reconnectCloudSync: () => Promise<void>;
  disconnectCloudSync: () => Promise<void>;
  syncAllPhotosToCloud: () => Promise<{ ok: boolean; pushedCount: number; pulledCount: number; message: string }>;
  registerGuardianCloudSubscription: (
    student: Student,
    options?: { forceRefresh?: boolean }
  ) => Promise<{
    ok: boolean;
    status: 'bound' | 'needs_official_init' | 'error';
    error?: string;
    quotaExhausted?: boolean;
  }>;
  authorizeScannerUid: (scannerUid: string, scannerEmail?: string) => Promise<{ ok: boolean; message: string }>;
  broadcastSecurityLogToCloud: (
    log: SecurityGatepassLog
  ) => Promise<{ ok: boolean; guardianCount?: number; error?: string; quotaExhausted?: boolean }>;
  pullCloudSecurityLogsNow: () => Promise<SecurityGatepassLog[]>;
  cloudSignupInvites: SignupInvite[];
  cloudDevicePresence: DevicePresenceRecord[];
  cloudGuardianSubscribers: GuardianSubscriberSummary[];
  // Real-time Teacher & Staff Attendance, Leaves, Activities & Payroll Config
  staffAccounts: StaffAccount[];
  staffAttendance: StaffAttendanceRecord[];
  staffLeaves: StaffLeaveRequest[];
  staffRequisitions: StaffRequisition[];
  staffActivities: StaffActivityLog[];
  latestStaffConfirmation: StaffAttendanceRealtimeEvent | null;
  staffConfirmationFeed: StaffAttendanceRealtimeEvent[];
  setStaffAccountsList: (accounts: StaffAccount[]) => void;
  setStaffAttendanceList: (records: StaffAttendanceRecord[]) => void;
  setStaffLeavesList: (leaves: StaffLeaveRequest[]) => void;
  setStaffRequisitionsList: (requisitions: StaffRequisition[]) => void;
  refreshStaffOverview: () => Promise<void>;
  recordRealtimeStaffAttendance: (
    record: StaffAttendanceRecord,
    action?: 'checkin' | 'checkout',
    summaryMeta?: { totalStaffCount?: number; presentCount?: number; pendingCount?: number }
  ) => void;
  recordStaffAttendanceAction: (
    staff: Pick<StaffAccount, 'id' | 'staffCode' | 'nameBn' | 'designationBn'>,
    action: 'checkin' | 'checkout',
    verificationSource?: 'gate_qr_scanner' | 'official_dashboard' | 'delegated_gate_scanner'
  ) => Promise<StaffAttendanceRecord | null>;
  submitStaffLeave: (params: {
    staffId: string;
    staffCode?: string;
    staffNameBn: string;
    designationBn: string;
    startDate: string;
    endDate: string;
    leaveType: StaffLeaveType;
    reason: string;
  }) => Promise<StaffLeaveRequest | null>;
  reviewStaffLeave: (
    leaveId: string,
    status: 'approved' | 'rejected',
    reviewedBy?: string,
    reviewNote?: string
  ) => Promise<StaffLeaveRequest | null>;
  cancelStaffLeave: (leaveId: string, staffId?: string) => Promise<boolean>;
  submitStaffRequisition: (params: {
    category: RequisitionCategory;
    title: string;
    description: string;
    estimatedCost?: number;
    urgency: 'normal' | 'urgent';
    requestedByStaffId: string;
    requestedByNameBn: string;
    requestedByDesignationBn: string;
    requestedByStaffCode?: string;
    certificateDetails?: import('../types').StaffCertificateDetails;
  }) => Promise<StaffRequisition | null>;
  reviewStaffRequisition: (
    requisitionId: string,
    status: 'approved' | 'rejected',
    reviewedByNameBn?: string,
    reviewNote?: string,
    certificateDetails?: import('../types').StaffCertificateDetails
  ) => Promise<StaffRequisition | null>;
  cancelStaffRequisition: (requisitionId: string, staffId?: string) => Promise<boolean>;
  addStaffActivity: (params: {
    staffId: string;
    staffNameBn: string;
    designationBn: string;
    date?: string;
    title: string;
    details?: string;
  }) => Promise<StaffActivityLog | null>;
  deleteStaffActivity: (activityId: string) => Promise<void>;
  updateStaffAccountConfig: (
    staffId: string,
    patch: Partial<
      Pick<
        StaffAccount,
        | 'nameBn'
        | 'nameEn'
        | 'phone'
        | 'email'
        | 'indexNo'
        | 'password'
        | 'designationBn'
        | 'baseMonthlySalary'
        | 'dailyShiftHours'
        | 'overtimeHourlyRate'
        | 'status'
        | 'unlockEpoch'
        | 'avatarUrl'
        | 'signatureUrl'
        | 'fatherOrHusbandName'
        | 'motherName'
        | 'dateOfBirth'
        | 'gender'
        | 'bloodGroup'
        | 'nidNumber'
        | 'passportNumber'
        | 'nationality'
        | 'expatCountry'
        | 'presentAddress'
        | 'permanentAddress'
        | 'emergencyContactName'
        | 'emergencyPhone'
        | 'qualification'
        | 'subjectSpecialty'
        | 'experienceYears'
        | 'joiningDate'
        | 'bankAccountInfo'
        | 'bioNote'
        | 'profileUpdatedAt'
        | 'isAlsoTeacher'
        | 'isExpatInvestor'
        | 'profitSharePct'
        | 'linkedStudentIds'
      >
    >
  ) => Promise<StaffAccount | null>;
  updateStaffProfile: (
    staffId: string,
    profilePatch: Partial<StaffAccount>,
    options?: { clearAvatar?: boolean; clearSignature?: boolean }
  ) => Promise<StaffAccount | null>;
  createStaffProfile: (profileData: Partial<StaffAccount>) => Promise<StaffAccount | null>;
  entrepreneurPayouts: EntrepreneurProfitPayout[];
  addEntrepreneurPayout: (
    payout: Omit<EntrepreneurProfitPayout, 'id' | 'createdAt'>
  ) => EntrepreneurProfitPayout;
  deleteEntrepreneurPayout: (payoutId: string) => void;
  handwritingAssessments: Record<string, StudentHandwritingAssessment>;
  updateHandwritingAssessment: (
    studentId: string,
    assessment: Omit<StudentHandwritingAssessment, 'studentId' | 'updatedAt'> & { updatedAt?: string }
  ) => StudentHandwritingAssessment;
  bulkUpdateHandwritingAssessments: (
    items: Array<Omit<StudentHandwritingAssessment, 'updatedAt'> & { updatedAt?: string }>
  ) => void;
  studentDailyTrackers: Record<string, StudentDailyTrackingEntry>;
  studentTrackingEvents: StudentTrackingEvent[];
  studentDevelopmentProfiles: Record<string, StudentDevelopmentProfile>;
  updateStudentDailyTracking: (params: {
    date: string;
    studentId: string;
    classId: string;
    section?: string;
    patch: Partial<StudentDailyTrackingEntry>;
    eventType?: StudentTrackingEventType;
    eventSummaryBn?: string;
    teacherId?: string;
    teacherNameBn: string;
    subjectNameBn?: string;
    noteBn?: string;
    syncHandwriting?: HandwritingGradeStatus | null;
    autoTarget?: StudentTargetAreaKey | null;
    autoResolveTarget?: StudentTargetAreaKey | null;
  }) => Promise<{ ok: boolean; cloudSynced: boolean; serverSynced: boolean; error?: string }>;
  updateStudentDevelopmentScales: (params: {
    studentId: string;
    classId: string;
    scales: StudentDevelopmentScales;
    teacherGoalNoteBn?: string;
    teacherId?: string;
    teacherNameBn: string;
  }) => Promise<{ ok: boolean; cloudSynced: boolean; serverSynced: boolean; error?: string }>;
  toggleStudentTargetFlag: (params: {
    studentId: string;
    classId: string;
    area: StudentTargetAreaKey;
    active: boolean;
    noteBn?: string;
    teacherId?: string;
    teacherNameBn: string;
  }) => Promise<{ ok: boolean; cloudSynced: boolean; serverSynced: boolean; error?: string }>;
  applyStudentTrackingUpdateFromServer: (payload: {
    dailyEntry?: StudentDailyTrackingEntry | null;
    event?: StudentTrackingEvent | null;
    profile?: StudentDevelopmentProfile | null;
    handwritingAssessment?: StudentHandwritingAssessment | null;
  }) => void;
  dailyDiaries: Record<string, DailyClassDiaryEntry>;
  saveDailyClassDiary: (params: {
    id?: string;
    date: string;
    academicYear: string;
    classId: string;
    section?: string;
    subjects: DailyClassDiarySubjectEntry[];
    generalNoteBn?: string;
    teacherId?: string;
    teacherNameBn: string;
  }) => Promise<{ ok: boolean; diary?: DailyClassDiaryEntry; message?: string }>;
  deleteDailyClassDiary: (diaryId: string) => Promise<{ ok: boolean; message?: string }>;
  applyDailyDiaryEventFromServer: (payload: {
    action: 'saved' | 'deleted';
    diary?: DailyClassDiaryEntry | null;
    diaryId?: string;
  }) => void;
  applySchoolInfoPatchFromServer: (patch: Partial<SchoolInfo>) => void;
  toggleDeveloperDataConfirmLock: (
    locked: boolean
  ) => Promise<{ ok: boolean; locked: boolean; message: string }>;
  publishSchoolPcDataToCloudAndLock: () => Promise<{
    ok: boolean;
    message: string;
    stats?: {
      studentsPushed: number;
      studentsFailed: number;
      examsWritten: number;
      subsWritten: number;
      slipsWritten: number;
      staffPushed: number;
      attendancePushed: number;
      opsDocsWritten: number;
      prunedCount: number;
    };
  }>;
  pullFullCloudDataNow: () => Promise<{
    ok: boolean;
    message: string;
    counts?: {
      students: number;
      examRecords: number;
      submissions: number;
      meritSlips: number;
      staff: number;
    };
  }>;
  updateGuardianRoadmapResultPermission: (params: {
    enabled: boolean;
    allowedExamIds: string[];
  }) => Promise<{ ok: boolean; message: string; schoolInfo?: SchoolInfo }>;
  publishHonorCrestNotice: (
    notice: HonorCrestNoticePayload | null
  ) => Promise<{ ok: boolean; message: string; schoolInfo?: SchoolInfo }>;
  executeAcademicYearRollover: (params: {
    sourceYear: string;
    targetYear: string;
    items: AcademicSessionPromotionItem[];
    keepClass8AsGraduated?: boolean;
  }) => Promise<{ ok: boolean; message: string; promotedCount: number; graduatedCount: number }>;
  rollbackAcademicYearTransition: () => Promise<{ ok: boolean; message: string }>;
  saveBookDistributionBatch: (params: {
    targetYear: string;
    classId: string;
    responsibleTeacher?: string;
    studentUpdates: Array<{
      studentId: string;
      fatherNameBn?: string;
      motherNameBn?: string;
      guardianPhone?: string;
      studentReceived?: boolean;
      guardianReceived?: boolean;
      note?: string;
    }>;
  }) => Promise<{ ok: boolean; message: string; updatedStudents: number }>;
  pullLatestCloudDailyDiaries: (user: User | null, classId?: string) => Promise<void>;
  pullLatestCloudStudentDailyTrackers: (user: User | null) => Promise<void>;
  finalMeritSlips: Record<string, StudentFinalMeritSlip>;
  applyFinalMeritSlipsFromServer: (
    slipsMap: Record<string, StudentFinalMeritSlip>,
    options?: { suppressAutoPush?: boolean }
  ) => void;
  saveFinalMeritSlip: (params: {
    studentId: string;
    classId: string;
    section?: string;
    academicYear: string;
    sem1TotalOverride?: number | null;
    sem2TotalOverride?: number | null;
    sem3TotalOverride?: number | null;
    prepExams?: PrepExamMarks;
    meritPositionOverride?: string;
    nextClassNameBn?: string;
    nextRollOverride?: string;
    teacherComment?: string;
    guardianCommentEnabled?: boolean;
    issueDateBn?: string;
    updatedBy?: string;
  }) => Promise<StudentFinalMeritSlip>;
  saveBatchFinalMeritSlips: (
    items: Array<{
      studentId: string;
      classId: string;
      section?: string;
      academicYear: string;
      sem1TotalOverride?: number | null;
      sem2TotalOverride?: number | null;
      sem3TotalOverride?: number | null;
      prepExams?: PrepExamMarks;
      teacherComment?: string;
      updatedBy?: string;
    }>
  ) => Promise<number>;
  bulkToggleGuardianCommentForClass: (params: {
    classId: string;
    section?: string;
    academicYear: string;
    enabled: boolean;
    updatedBy?: string;
  }) => Promise<number>;
  submitGuardianFinalMeritComment: (params: {
    studentId: string;
    classId: string;
    section?: string;
    academicYear: string;
    guardianComment: string;
    guardianCommentBy?: string;
    guardianSignatureUrl?: string;
  }) => Promise<{ ok: boolean; message: string; slip?: StudentFinalMeritSlip }>;
  markEntrySubmissions: Record<string, MarkEntrySubmission>;
  upsertMarkSubmissionsFromServer: (
    submissionsMap: Record<string, MarkEntrySubmission>,
    options?: { suppressAutoPush?: boolean }
  ) => void;
  submitMarkEntryForApproval: (params: {
    examId: string;
    academicYear: string;
    classId: string;
    section?: string;
    subjectId: string;
    teacherNote?: string;
  }) => Promise<{ ok: boolean; message: string; submission?: MarkEntrySubmission }>;
  reviewMarkEntrySubmissions: (params: {
    status: Extract<MarkEntrySubmissionStatus, 'approved' | 'disapproved'>;
    principalComment?: string;
    items: Array<{
      submissionId?: string;
      examId?: string;
      academicYear?: string;
      classId?: string;
      section?: string;
      subjectId?: string;
    }>;
  }) => Promise<{ ok: boolean; message: string; updatedCount?: number; submissions?: Record<string, MarkEntrySubmission> }>;
  dismissStaffConfirmation: () => void;
  applyScannerDelegationFromServer: (delegation: {
    authorizedGateScannerIds?: string[];
    gateScannerDelegationUpdatedAt?: string;
    gateScannerDelegationUpdatedBy?: string;
    gateScannerDelegationNote?: string;
  }) => void;
  updateGateScannerDelegation: (params: {
    action: 'grant' | 'revoke' | 'replace' | 'clear_all';
    targetStaffId?: string;
    note?: string;
  }) => Promise<{ ok: boolean; message?: string; authorizedGateScannerIds?: string[] }>;
  toggleGlobalDeviceLock: (alwaysLocked: boolean) => Promise<boolean>;
  remoteUnlockAccount: (targetType: 'staff' | 'student', accountId: string) => Promise<number | null>;
  regenerateStaffPasswords: (staffId?: string) => Promise<StaffAccount[]>;
  regenerateStudentPins: (options?: { studentId?: string; classId?: string }) => Promise<Student[]>;
}

const STORAGE_KEY = 'dlikon_academy_db_v1';

const SchoolContext = createContext<SchoolContextType | undefined>(undefined);

export const SchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Load saved state or default
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_info`);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_SCHOOL_INFO,
          ...parsed,
          alwaysLockDevices:
            typeof parsed.alwaysLockDevices === 'boolean' ? parsed.alwaysLockDevices : true,
        };
      }
      return DEFAULT_SCHOOL_INFO;
    } catch {
      return DEFAULT_SCHOOL_INFO;
    }
  });

  const [classes, setClasses] = useState<SchoolClass[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_classes`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeSchoolClassesSubjects(parsed);
        }
      }
      return normalizeSchoolClassesSubjects(DEFAULT_CLASSES);
    } catch {
      return normalizeSchoolClassesSubjects(DEFAULT_CLASSES);
    }
  });

  const [examTerms, setExamTerms] = useState<ExamTerm[]>(DEFAULT_EXAM_TERMS);

  const [students, setStudents] = useState<Student[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_students`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed.filter((s: Student) => !['std_4_01', 'std_4_02', 'std_4_03', 'std_4_04', 'std_4_05'].includes(s.id));
          if (cleaned.length > 0) return ensureUniqueStudentCredentials(cleaned);
        }
      }
      return ensureUniqueStudentCredentials(INITIAL_STUDENTS);
    } catch {
      return ensureUniqueStudentCredentials(INITIAL_STUDENTS);
    }
  });

  const [examRecords, setExamRecords] = useState<Record<string, StudentExamRecord>>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_exam_records`);
      if (saved) {
        const parsed = JSON.parse(saved);
        const cleaned: Record<string, StudentExamRecord> = {};
        Object.entries(parsed).forEach(([k, v]: [string, any]) => {
          if (v && v.studentId && !['std_4_01', 'std_4_02', 'std_4_03', 'std_4_04', 'std_4_05'].includes(v.studentId)) {
            cleaned[k] = v;
          }
        });
        return mergeExamRecordsMaps(null, cleaned);
      }
      return {};
    } catch {
      return {};
    }
  });

  const [syllabi, setSyllabi] = useState<SyllabusItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_syllabi`);
      return saved ? JSON.parse(saved) : INITIAL_SYLLABI;
    } catch {
      return INITIAL_SYLLABI;
    }
  });

  const [notes, setNotes] = useState<StudyNote[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_notes`);
      return saved ? JSON.parse(saved) : INITIAL_NOTES;
    } catch {
      return INITIAL_NOTES;
    }
  });

  const [questionPapers, setQuestionPapers] = useState<QuestionPaper[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_question_papers`);
      return saved ? JSON.parse(saved) : INITIAL_QUESTION_PAPERS;
    } catch {
      return INITIAL_QUESTION_PAPERS;
    }
  });

  const [libraryMaterials, setLibraryMaterials] = useState<LibraryMaterial[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_library_materials`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return INITIAL_LIBRARY_MATERIALS;
    } catch {
      return INITIAL_LIBRARY_MATERIALS;
    }
  });

  const [smsLogs, setSmsLogs] = useState<SMSLog[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_sms_logs`);
      return saved ? JSON.parse(saved) : [
        {
          id: 'sms_log_1',
          recipientPhone: '01712345678',
          recipientName: 'আফরিন জাহান নুহা (অভিভাবক)',
          studentRoll: 1,
          className: 'চতুর্থ শ্রেণি',
          messageType: 'result',
          messageText: 'ডি-লিকন মডেল একাডেমী: প্রিয় অভিভাবক, আপনার সন্তান আফরিন জাহান নুহা (রোল: ০১, ৪র্থ শ্রেণি), ২য় সাময়িক পরীক্ষা ২০২৬-এ মোট নম্বর: ৫৭৩/৬০০, GPA: 5.00 (গ্রেড: A+), মেধাক্রম: ১ম (উত্তীর্ণ)। বিস্তারিত প্রোগ্রেস কার্ড স্কুলে সংরক্ষিত। - প্রধান শিক্ষক।',
          sentAt: '2026-09-23 11:30 AM',
          status: 'delivered',
          channel: 'device_sms',
        },
        {
          id: 'sms_log_2',
          recipientPhone: '01812345679',
          recipientName: 'তানভীর আহমেদ মাহিন (অভিভাবক)',
          studentRoll: 2,
          className: 'চতুর্থ শ্রেণি',
          messageType: 'result',
          messageText: 'ডি-লিকন মডেল একাডেমী: প্রিয় অভিভাবক, আপনার সন্তান তানভীর আহমেদ মাহিন (রোল: ০২, ৪র্থ শ্রেণি), ২য় সাময়িক পরীক্ষা ২০২৬-এ মোট নম্বর: ৫৫৪/৬০০, GPA: 5.00 (গ্রেড: A+), মেধাক্রম: ২য় (উত্তীর্ণ)। বিস্তারিত প্রোগ্রেস কার্ড স্কুলে সংরক্ষিত। - প্রধান শিক্ষক।',
          sentAt: '2026-09-23 11:32 AM',
          status: 'delivered',
          channel: 'device_sms',
        },
      ];
    } catch {
      return [];
    }
  });

  const [smsGatewayConfig, setSmsGatewayConfig] = useState<SMSGatewayConfig>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_sms_config`);
      return saved ? JSON.parse(saved) : {
        provider: 'device_sms',
        senderId: 'DLIKON_MA',
        apiKey: '',
        webhookUrl: '',
        balance: 250,
        autoLog: true,
      };
    } catch {
      return {
        provider: 'device_sms',
        senderId: 'DLIKON_MA',
        apiKey: '',
        webhookUrl: '',
        balance: 250,
        autoLog: true,
      };
    }
  });

  const [attendanceRecords, setAttendanceRecords] = useState<Record<string, DailyAttendanceRecord>>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_attendance`);
      return saved ? JSON.parse(saved) : INITIAL_ATTENDANCE_RECORDS;
    } catch {
      return INITIAL_ATTENDANCE_RECORDS;
    }
  });

  const [calendarEvents, setCalendarEvents] = useState<AcademicCalendarEvent[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_calendar_events`);
      return saved ? reconcileDefaultCalendarEvents(JSON.parse(saved)) : INITIAL_CALENDAR_EVENTS;
    } catch {
      return INITIAL_CALENDAR_EVENTS;
    }
  });

  const [examRoutines, setExamRoutines] = useState<ExamRoutine[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_exam_routines`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Student Fees, Invoices & Receipts State
  const [feeHeads, setFeeHeads] = useState<FeeHead[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_fee_heads`);
      return saved ? JSON.parse(saved) : DEFAULT_FEE_HEADS;
    } catch {
      return DEFAULT_FEE_HEADS;
    }
  });

  const [feeInvoices, setFeeInvoices] = useState<FeeInvoice[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_fee_invoices`);
      return saved ? JSON.parse(saved) : INITIAL_FEE_INVOICES;
    } catch {
      return INITIAL_FEE_INVOICES;
    }
  });

  const [feeReceipts, setFeeReceipts] = useState<PaymentRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_fee_receipts`);
      return saved ? JSON.parse(saved) : INITIAL_PAYMENT_RECEIPTS;
    } catch {
      return INITIAL_PAYMENT_RECEIPTS;
    }
  });

  const [securityLogs, setSecurityLogs] = useState<SecurityGatepassLog[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_security_logs`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() => getLocalStaffAccounts());
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendanceRecord[]>(() =>
    getLocalStaffAttendance()
  );
  const [staffLeaves, setStaffLeaves] = useState<StaffLeaveRequest[]>(() => getLocalStaffLeaves());
  const [staffRequisitions, setStaffRequisitions] = useState<StaffRequisition[]>(() =>
    getLocalStaffRequisitions()
  );
  const [staffActivities, setStaffActivities] = useState<StaffActivityLog[]>(() =>
    getLocalStaffActivities()
  );
  const [entrepreneurPayouts, setEntrepreneurPayouts] = useState<EntrepreneurProfitPayout[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_entrepreneur_payouts`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [handwritingAssessments, setHandwritingAssessments] = useState<
    Record<string, StudentHandwritingAssessment>
  >(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_handwriting_assessments`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [studentDailyTrackers, setStudentDailyTrackers] = useState<
    Record<string, StudentDailyTrackingEntry>
  >(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_student_daily_trackers`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [dailyDiaries, setDailyDiaries] = useState<Record<string, DailyClassDiaryEntry>>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_daily_diaries_v1`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const deletedDailyDiaryIdsRef = useRef<Set<string>>(new Set());
  const [studentTrackingEvents, setStudentTrackingEvents] = useState<StudentTrackingEvent[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_student_tracking_events`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [studentDevelopmentProfiles, setStudentDevelopmentProfiles] = useState<
    Record<string, StudentDevelopmentProfile>
  >(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_student_development_profiles`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [finalMeritSlips, setFinalMeritSlips] = useState<
    Record<string, StudentFinalMeritSlip>
  >(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_final_merit_slips`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [markEntrySubmissions, setMarkEntrySubmissions] = useState<
    Record<string, MarkEntrySubmission>
  >(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_mark_entry_submissions`);
      return saved ? mergeMarkEntrySubmissionsMap(null, JSON.parse(saved)) : {};
    } catch {
      return {};
    }
  });
  const [latestStaffConfirmation, setLatestStaffConfirmation] =
    useState<StaffAttendanceRealtimeEvent | null>(null);
  const [staffConfirmationFeed, setStaffConfirmationFeed] = useState<StaffAttendanceRealtimeEvent[]>([]);
  const seenStaffEventIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = typeof window !== 'undefined' ? sessionStorage.getItem('dlikon_seen_staff_att_events_v1') : null;
        const parsed = raw ? JSON.parse(raw) : [];
        return new Set<string>(Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []);
      } catch {
        return new Set<string>();
      }
    })()
  );
  const hasStaffCloudBaselineRef = useRef<boolean>(false);

  // Global Filter selections
  const [selectedYear, setSelectedYear] = useState<string>(() => {
    try {
      const savedInfo = localStorage.getItem(`${STORAGE_KEY}_info`);
      if (savedInfo) {
        const parsed = JSON.parse(savedInfo);
        if (parsed?.activeAcademicYear && typeof parsed.activeAcademicYear === 'string') {
          return parsed.activeAcademicYear.trim() || '২০২৬';
        }
      }
    } catch {
      // ignore
    }
    return '২০২৬';
  });
  const lastAppliedActiveYearRef = useRef<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('term_2');
  const [selectedClassId, setSelectedClassId] = useState<string>('class_4');
  const [selectedSection, setSelectedSection] = useState<string>('ক');

  useEffect(() => {
    const activeYr = (schoolInfo.activeAcademicYear || '').trim();
    if (activeYr && activeYr !== lastAppliedActiveYearRef.current) {
      lastAppliedActiveYearRef.current = activeYr;
      setSelectedYear(activeYr);
    }
  }, [schoolInfo.activeAcademicYear]);

  // Persistence effects
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_fee_heads`, JSON.stringify(feeHeads));
    } catch (e) {
      console.error('Failed to save fee heads', e);
    }
  }, [feeHeads]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_fee_invoices`, JSON.stringify(feeInvoices));
    } catch (e) {
      console.error('Failed to save fee invoices', e);
    }
  }, [feeInvoices]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_fee_receipts`, JSON.stringify(feeReceipts));
    } catch (e) {
      console.error('Failed to save fee receipts', e);
    }
  }, [feeReceipts]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_calendar_events`, JSON.stringify(calendarEvents));
    } catch (e) {
      console.error('Failed to save calendar events', e);
    }
  }, [calendarEvents]);

  useEffect(() => {
    idbSet(`${STORAGE_KEY}_exam_routines`, examRoutines);
    try {
      localStorage.setItem(`${STORAGE_KEY}_exam_routines`, JSON.stringify(examRoutines));
    } catch (e) {
      console.error('Failed to save exam routines', e);
    }
  }, [examRoutines]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_entrepreneur_payouts`, JSON.stringify(entrepreneurPayouts));
    } catch (e) {
      console.error('Failed to save entrepreneur payouts', e);
    }
  }, [entrepreneurPayouts]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_handwriting_assessments`,
        JSON.stringify(handwritingAssessments)
      );
    } catch (e) {
      console.error('Failed to save handwriting assessments', e);
    }
  }, [handwritingAssessments]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_student_daily_trackers`,
        JSON.stringify(studentDailyTrackers)
      );
    } catch (e) {
      console.error('Failed to save student daily trackers', e);
    }
  }, [studentDailyTrackers]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_daily_diaries_v1`, JSON.stringify(dailyDiaries));
    } catch (e) {
      console.error('Failed to save daily diaries', e);
    }
  }, [dailyDiaries]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_student_tracking_events`,
        JSON.stringify(studentTrackingEvents.slice(0, 1500))
      );
    } catch (e) {
      console.error('Failed to save student tracking events', e);
    }
  }, [studentTrackingEvents]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_student_development_profiles`,
        JSON.stringify(studentDevelopmentProfiles)
      );
    } catch (e) {
      console.error('Failed to save student development profiles', e);
    }
  }, [studentDevelopmentProfiles]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_final_merit_slips`,
        JSON.stringify(finalMeritSlips)
      );
    } catch (e) {
      console.error('Failed to save final merit slips', e);
    }
  }, [finalMeritSlips]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `${STORAGE_KEY}_mark_entry_submissions`,
        JSON.stringify(markEntrySubmissions)
      );
    } catch (e) {
      console.error('Failed to save mark entry submissions', e);
    }
  }, [markEntrySubmissions]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_attendance`, JSON.stringify(attendanceRecords));
    } catch (e) {
      console.error('Failed to save attendance records', e);
    }
  }, [attendanceRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_sms_logs`, JSON.stringify(smsLogs));
    } catch (e) {
      console.error('Failed to save sms logs', e);
    }
  }, [smsLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_sms_config`, JSON.stringify(smsGatewayConfig));
    } catch (e) {
      console.error('Failed to save sms config', e);
    }
  }, [smsGatewayConfig]);

  // Persistence effects
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(schoolInfo));
    } catch (e) {
      console.error('Failed to save school info', e);
    }
  }, [schoolInfo]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_classes`, JSON.stringify(classes));
    } catch (e) {
      console.error('Failed to save classes', e);
    }
  }, [classes]);

  const [isIdbInitialized, setIsIdbInitialized] = useState(false);
  const [isServerSyncing, setIsServerSyncing] = useState<boolean>(false);
  const [serverSyncStatus, setServerSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'error'>('syncing');
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');
  const lastSyncTimestampRef = useRef<number>(0);
  const isInitialServerLoadDone = useRef<boolean>(false);
  const suppressNextAutoPushRef = useRef<boolean>(false);
  const isPushingRef = useRef<boolean>(false);
  const hasAutoSyncedCloudSessionRef = useRef<string | null>(null);
  const clientInstanceIdRef = useRef<string>(
    `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
  );
  const pendingMarksQueueRef = useRef<Map<string, PendingMarkDelta>>(
    readInitialPendingMarksQueue()
  );
  const marksFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFlushingMarksRef = useRef<boolean>(false);
  const isSyncingAcademicMarksRef = useRef<boolean>(false);
  const cloudKnownExamIdsRef = useRef<Map<string, string>>(new Map());
  const cloudKnownSubmissionIdsRef = useRef<Map<string, string>>(new Map());
  const cloudKnownSlipIdsRef = useRef<Map<string, string>>(new Map());
  const marksFlushPromiseRef = useRef<
    Promise<{ ok: boolean; savedCount: number; message?: string }> | null
  >(null);
  const [marksSyncStatus, setMarksSyncStatus] = useState<
    'idle' | 'pending' | 'syncing' | 'synced' | 'error'
  >(() => (pendingMarksQueueRef.current.size > 0 ? 'pending' : 'idle'));
  const [marksSyncFailureKind, setMarksSyncFailureKind] = useState<
    'auth_redirect' | 'auth_token' | 'static_no_cloud' | 'network' | 'server' | null
  >(null);
  const [pendingMarksCount, setPendingMarksCount] = useState<number>(
    () => pendingMarksQueueRef.current.size
  );
  const [pendingStudentSyncCount, setPendingStudentSyncCount] = useState<number>(
    () => getPendingStudentMutationCount()
  );
  const isFlushingStudentMutationsRef = useRef<boolean>(false);
  const [quarantinedMarksCount, setQuarantinedMarksCount] = useState<number>(
    () => readQuarantinedMarksBackup().length
  );
  const [marksSyncError, setMarksSyncError] = useState<string | null>(null);
  const [lastMarksSyncedAt, setLastMarksSyncedAt] = useState<string | null>(null);
  const [lastRemoteMarksUpdate, setLastRemoteMarksUpdate] = useState<{
    at: number;
    updatedBy?: string;
    recordIds: string[];
  } | null>(null);
  // Track confirmed server photo signatures & in-flight local uploads so background polls never wipe Class 1-8 photos
  const syncedServerPhotoSigRef = useRef<Map<string, string>>(new Map());
  const recentLocalPhotoUploadsRef = useRef<
    Map<
      string,
      {
        avatarUrl?: string;
        fatherAvatarUrl?: string;
        motherAvatarUrl?: string;
        parentsCoupleAvatarUrl?: string;
        photoUpdatedAt: string;
        updatedAtMs: number;
        explicitlyCleared?: {
          avatarUrl?: boolean;
          fatherAvatarUrl?: boolean;
          motherAvatarUrl?: boolean;
          parentsCoupleAvatarUrl?: boolean;
        };
      }
    >
  >(new Map());
  const recentLocalStudentAddsRef = useRef<
    Map<
      string,
      {
        student: Student;
        updatedAtMs: number;
        cloudConfirmed: boolean;
        serverConfirmed: boolean;
      }
    >
  >(new Map());
  const inFlightPhotoSyncCountRef = useRef<number>(0);
  const lastLocalPhotoMutationTimeRef = useRef<number>(0);
  const studentPhotoMapRef = useRef<Record<string, StudentPhotoRegistryEntry>>({});

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const cloudUserRef = useRef<User | null>(null);
  cloudUserRef.current = cloudUser;
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudUnauthorizedDomain, setCloudUnauthorizedDomain] = useState<string | null>(null);
  const [cloudPushAuthorized, setCloudPushAuthorized] = useState<boolean | null>(null);
  const [cloudStaffAccess, setCloudStaffAccess] = useState<CloudStaffAccessStatus>({
    authorized: false,
    isSchoolWideReader: false,
    canApproveOrWrite: false,
    isAdmin: false,
    role: 'none',
  });
  const cloudStaffAccessRef = useRef<CloudStaffAccessStatus>(cloudStaffAccess);
  cloudStaffAccessRef.current = cloudStaffAccess;
  const skipNextCloudConfigPushRef = useRef<boolean>(false);
  const lastLocalClassesMutationRef = useRef<number>(0);
  const recentlyDeletedStudentIdsRef = useRef<Set<string>>(new Set());
  const [cloudConnectionStatus, setCloudConnectionStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  >('idle');
  const [cloudReconnectNonce, setCloudReconnectNonce] = useState<number>(0);
  const cloudReconnectAttemptsRef = useRef<number>(0);
  const cloudConnectionStatusRef = useRef<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'>('idle');
  cloudConnectionStatusRef.current = cloudConnectionStatus;
  const [cloudGuardianBindingState, setCloudGuardianBindingState] = useState<{
    status: 'idle' | 'binding' | 'bound' | 'needs_official_init' | 'error';
    studentId?: string;
    error?: string;
  }>({ status: 'idle' });
  const setCloudGuardianBindingStateIfChanged = useCallback(
    (next: {
      status: 'idle' | 'binding' | 'bound' | 'needs_official_init' | 'error';
      studentId?: string;
      error?: string;
    }) => {
      setCloudGuardianBindingState((prev) =>
        prev.status === next.status && prev.studentId === next.studentId && prev.error === next.error
          ? prev
          : next
      );
    },
    []
  );
  const [isCloudPhotoSyncing, setIsCloudPhotoSyncing] = useState<boolean>(false);
  const [cloudPhotoSyncProgress, setCloudPhotoSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [cloudSignupInvites, setCloudSignupInvites] = useState<SignupInvite[]>([]);
  const hasCloudInvitesBaselineRef = useRef<boolean>(false);
  const [cloudDevicePresence, setCloudDevicePresence] = useState<DevicePresenceRecord[]>([]);
  const [cloudGuardianSubscribers, setCloudGuardianSubscribers] = useState<GuardianSubscriberSummary[]>([]);
  const lastReferralServerSyncSigRef = useRef<string>('');
  const [officialSessionSignal, setOfficialSessionSignal] = useState<number>(0);

  useEffect(() => {
    let active = true;
    resolvePendingGoogleRedirect().then((redir) => {
      if (!active) return;
      if (redir.unauthorizedDomain && !auth.currentUser) {
        setCloudUnauthorizedDomain(redir.unauthorizedDomain);
      }
      if (redir.errorMessage && !auth.currentUser) {
        setCloudSyncError(redir.errorMessage);
      }
    });
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      cloudReconnectAttemptsRef.current = 0;
      if (user) {
        setCloudSyncError(
          isFirestoreWriteQuotaExhausted()
            ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
            : null
        );
        setCloudUnauthorizedDomain(null);
        setCloudConnectionStatus(user.emailVerified ? 'connecting' : 'idle');
      } else {
        hasAutoSyncedCloudSessionRef.current = null;
        hasCloudInvitesBaselineRef.current = false;
        setCloudPushAuthorized(null);
        setCloudStaffAccess({
          authorized: false,
          isSchoolWideReader: false,
          canApproveOrWrite: false,
          isAdmin: false,
          role: 'none',
        });
        setCloudConnectionStatus('idle');
        setCloudGuardianBindingStateIfChanged({ status: 'idle' });
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const mergeCloudStudentPhotos = useCallback((cloudRecords: Partial<Student>[]): { pulledCount: number; mergedList: Student[]; pulledStudents: Student[] } => {
    if (!cloudRecords || cloudRecords.length === 0) {
      return { pulledCount: 0, mergedList: latestStateRef.current.students, pulledStudents: [] };
    }
    const cloudMap = new Map<string, Partial<Student>>();
    for (const cr of cloudRecords) {
      if (!cr || !cr.id) continue;
      if (['std_4_01', 'std_4_02', 'std_4_03', 'std_4_04', 'std_4_05'].includes(cr.id)) continue;
      if (cr.classId === 'class_kg') continue;
      if (recentlyDeletedStudentIdsRef.current.has(cr.id) || isStudentTombstoned(cr.id)) continue;
      const pendingAdd = recentLocalStudentAddsRef.current.get(cr.id);
      if (pendingAdd) {
        pendingAdd.cloudConfirmed = true;
        if (pendingAdd.serverConfirmed || Date.now() - pendingAdd.updatedAtMs > 120_000) {
          recentLocalStudentAddsRef.current.delete(cr.id);
        }
      }
      cloudMap.set(cr.id, cr);
    }

    let pulledCount = 0;
    const pulledStudents: Student[] = [];
    const currentList = latestStateRef.current.students;
    const seenIds = new Set<string>();
    const preferCloudMeta = !cloudStaffAccessRef.current.isAdmin;

    const mergedExisting = currentList
      .filter((localStd) => !isStudentTombstoned(localStd.id))
      .map((localStd) => {
        seenIds.add(localStd.id);
        const cloudStd = cloudMap.get(localStd.id);
        if (!cloudStd) return localStd;

        const outboxEntry = getStudentOutboxEntry(localStd.id);
        const { merged: mergedStd, changed } = mergeStudentMetadataByTimestamp(localStd, cloudStd, {
          outboxEntry,
          preferRemoteWhenTied: preferCloudMeta,
        });

        if (!changed) return localStd;
        pulledCount++;
        pulledStudents.push(mergedStd);
        return mergedStd;
      });

    // Ensure any pending local outbox students missing from currentList are preserved
    for (const entry of getCloudPendingStudentOutboxEntries()) {
      const s = entry.student;
      if (!s?.id || seenIds.has(s.id) || isStudentTombstoned(s.id)) continue;
      seenIds.add(s.id);
      mergedExisting.push(s);
    }

    const localIdentityMap = new Map<string, number>();
    for (let i = 0; i < mergedExisting.length; i++) {
      const key = buildStudentIdentityKey(mergedExisting[i]);
      if (key && !localIdentityMap.has(key)) {
        localIdentityMap.set(key, i);
      }
    }

    const addedCloudStudents: Student[] = [];
    const addedIdentityMap = new Map<string, number>();
    for (const cloudStd of cloudMap.values()) {
      if (!cloudStd.id || seenIds.has(cloudStd.id) || isStudentTombstoned(cloudStd.id)) continue;
      if (!cloudStd.nameBn || !cloudStd.classId) continue;

      const identityKey = buildStudentIdentityKey(cloudStd);
      if (identityKey && localIdentityMap.has(identityKey)) {
        const localIdx = localIdentityMap.get(identityKey)!;
        const target = mergedExisting[localIdx];
        const outboxEntry = getStudentOutboxEntry(target.id);
        const { merged: mergedTarget, changed: mergedChanged } = mergeStudentMetadataByTimestamp(
          target,
          cloudStd,
          { outboxEntry, preferRemoteWhenTied: preferCloudMeta }
        );
        if (mergedChanged) {
          mergedExisting[localIdx] = mergedTarget;
          pulledStudents.push(mergedTarget);
          pulledCount++;
        }
        continue;
      }

      const constructed: Student = {
        ...cloudStd,
        id: cloudStd.id,
        nameBn: cloudStd.nameBn,
        roll: Number(cloudStd.roll) || 1,
        classId: cloudStd.classId,
        section: cloudStd.section || '',
        academicYear: cloudStd.academicYear || '২০২৬',
        guardianPhone: cloudStd.guardianPhone || '',
        guardianName: cloudStd.guardianName || '',
        ...(isValidImageReference(cloudStd.avatarUrl) ? { avatarUrl: cloudStd.avatarUrl } : {}),
        ...(isValidImageReference(cloudStd.fatherAvatarUrl) ? { fatherAvatarUrl: cloudStd.fatherAvatarUrl } : {}),
        ...(isValidImageReference(cloudStd.motherAvatarUrl) ? { motherAvatarUrl: cloudStd.motherAvatarUrl } : {}),
        ...(isValidImageReference(cloudStd.parentsCoupleAvatarUrl)
          ? { parentsCoupleAvatarUrl: cloudStd.parentsCoupleAvatarUrl }
          : {}),
        ...(Array.isArray(cloudStd.dreamGallery) && cloudStd.dreamGallery.length > 0
          ? { dreamGallery: cloudStd.dreamGallery }
          : {}),
        ...(cloudStd.photoUpdatedAt ? { photoUpdatedAt: cloudStd.photoUpdatedAt } : {}),
        ...(cloudStd.metaUpdatedAt ? { metaUpdatedAt: cloudStd.metaUpdatedAt } : {}),
      };

      if (identityKey && addedIdentityMap.has(identityKey)) {
        const addedIdx = addedIdentityMap.get(identityKey)!;
        addedCloudStudents[addedIdx] = mergeStudentRecordsPreserveWinner(
          addedCloudStudents[addedIdx],
          constructed
        );
        continue;
      }

      if (identityKey) {
        addedIdentityMap.set(identityKey, addedCloudStudents.length);
      }
      addedCloudStudents.push(constructed);
      pulledStudents.push(constructed);
      pulledCount++;
    }

    const dedupeRes = deduplicateStudentsList([...mergedExisting, ...addedCloudStudents], {
      examRecords: latestStateRef.current.examRecords,
      finalMeritSlips: latestStateRef.current.finalMeritSlips,
      attendanceRecords: latestStateRef.current.attendanceRecords,
    });
    const shouldUpdate = pulledCount > 0 || dedupeRes.removedIds.length > 0;
    const mergedList = shouldUpdate
      ? ensureUniqueStudentCredentials(dedupeRes.deduped)
      : currentList;

    if (shouldUpdate) {
      suppressNextAutoPushRef.current = true;
      setStudents(mergedList);
      idbSet(`${STORAGE_KEY}_students`, mergedList);
      const nextMap: Record<string, StudentPhotoRegistryEntry> = { ...studentPhotoMapRef.current };
      const nowIso = new Date().toISOString();
      for (const ps of mergedList) {
        if (
          ps &&
          ps.id &&
          (isValidImageReference(ps.avatarUrl) ||
            isValidImageReference(ps.fatherAvatarUrl) ||
            isValidImageReference(ps.motherAvatarUrl) ||
            isValidImageReference(ps.parentsCoupleAvatarUrl))
        ) {
          nextMap[ps.id] = {
            studentId: ps.id,
            classId: ps.classId,
            roll: ps.roll,
            section: ps.section,
            nameBn: ps.nameBn,
            ...(isValidImageReference(ps.avatarUrl) ? { avatarUrl: ps.avatarUrl } : {}),
            ...(isValidImageReference(ps.fatherAvatarUrl) ? { fatherAvatarUrl: ps.fatherAvatarUrl } : {}),
            ...(isValidImageReference(ps.motherAvatarUrl) ? { motherAvatarUrl: ps.motherAvatarUrl } : {}),
            ...(isValidImageReference(ps.parentsCoupleAvatarUrl)
              ? { parentsCoupleAvatarUrl: ps.parentsCoupleAvatarUrl }
              : {}),
            photoUpdatedAt: ps.photoUpdatedAt || nowIso,
            updatedAt: nowIso,
          };
        }
      }
      studentPhotoMapRef.current = nextMap;
      idbSet(`${STORAGE_KEY}_student_photos_map`, nextMap);
    }

    return { pulledCount, mergedList, pulledStudents };
  }, []);

  const syncAllPhotosToCloudWithUser = useCallback(
    async (
      targetUser: User | null,
      preloadedCloudStudents?: Partial<Student>[]
    ): Promise<{ ok: boolean; pushedCount: number; pulledCount: number; message: string }> => {
      if (!targetUser || !targetUser.emailVerified) {
        return {
          ok: false,
          pushedCount: 0,
          pulledCount: 0,
          message: 'প্রথমে উপরের "ক্লাউড সিঙ্ক চালু" বাটনে ক্লিক করে গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
        };
      }
      if (isFirestoreWriteQuotaExhausted()) {
        const quotaMsg =
          'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।';
        setCloudSyncError(quotaMsg);
        return { ok: false, pushedCount: 0, pulledCount: 0, message: quotaMsg };
      }

      setIsCloudPhotoSyncing(true);
      setCloudSyncError(null);
      try {
        const staffAccess = await checkCloudStaffAccess(targetUser);
        if (staffAccess.isAdmin) {
          await ensureSchoolDocument(targetUser, latestStateRef.current.schoolInfo);
        }

        // Step 1: Reuse preloaded cloud students when available to avoid double full-collection reads
        let pulledCount = 0;
        let workingStudents = latestStateRef.current.students;
        let existingCloudRecords: Partial<Student>[] | undefined =
          preloadedCloudStudents && preloadedCloudStudents.length > 0
            ? preloadedCloudStudents
            : undefined;
        try {
          const cloudRecords = existingCloudRecords || (await pullStudentsFromFirestore(targetUser));
          existingCloudRecords = cloudRecords;
          const mergedRes = mergeCloudStudentPhotos(cloudRecords);
          pulledCount = mergedRes.pulledCount;
          workingStudents = mergedRes.mergedList;
          if (mergedRes.pulledStudents.length > 0) {
            for (let i = 0; i < mergedRes.pulledStudents.length; i += 8) {
              const chunk = mergedRes.pulledStudents.slice(i, i + 8).map((s) => ({
                id: s.id,
                avatarUrl: s.avatarUrl || '',
                fatherAvatarUrl: s.fatherAvatarUrl || '',
                motherAvatarUrl: s.motherAvatarUrl || '',
                photoUpdatedAt: s.photoUpdatedAt || new Date().toISOString(),
                studentRecord: s,
              }));
              await fetch('/api/students/batch-photos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: chunk }),
              }).catch(() => {});
            }
          }
        } catch (pullErr) {
          console.warn('Firestore pull warning (proceeding with push):', pullErr);
        }

        // Step 2: Push ONLY changed student records + photos to Firestore (reusing existing snapshot map)
        let pushedCount = 0;
        let failedCount = 0;
        if (staffAccess.canApproveOrWrite && !isActiveSessionTeacherReadOnly()) {
          const pushRes = await batchPushStudentsToFirestore(
            workingStudents,
            targetUser,
            latestStateRef.current.schoolInfo,
            (done, total) => setCloudPhotoSyncProgress({ done, total }),
            existingCloudRecords
          );
          pushedCount = pushRes.pushedCount;
          failedCount = pushRes.failedCount;
        }

        setCloudPhotoSyncProgress(null);
        setLastSyncedTime(
          new Date().toLocaleTimeString('bn-BD', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );

        const photoTotal = workingStudents.filter(
          (s) => Boolean(s.avatarUrl || s.fatherAvatarUrl || s.motherAvatarUrl)
        ).length;

        if (isFirestoreWriteQuotaExhausted()) {
          const quotaMsg =
            'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।';
          setCloudSyncError(quotaMsg);
          return { ok: false, pushedCount, pulledCount, message: quotaMsg };
        }

        return {
          ok: failedCount === 0,
          pushedCount,
          pulledCount,
          message:
            pushedCount > 0 || pulledCount > 0
              ? `✓ ক্লাউডে ${toBengaliNumber(pushedCount)} জন শিক্ষার্থীর পরিবর্তিত তথ্য (${toBengaliNumber(photoTotal)}টি ছবিসহ) সংরক্ষিত হয়েছে${pulledCount > 0 ? ` এবং ${toBengaliNumber(pulledCount)}টি ছবি ক্লাউড থেকে পুনরুদ্ধার হয়েছে` : ''}।`
              : `✓ সকল ${toBengaliNumber(workingStudents.length)} জন শিক্ষার্থীর তথ্য ইতিমধ্যেই ক্লাউডের সাথে আপডেটেড রয়েছে।`,
        };
      } catch (err: any) {
        if (isQuotaExhaustedError(err)) {
          markFirestoreWriteQuotaExhausted(err);
        }
        const msg = isFirestoreWriteQuotaExhausted()
          ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
          : err?.message || 'ক্লাউডে ছবি সিঙ্ক করতে সমস্যা হয়েছে।';
        setCloudSyncError(msg);
        return { ok: false, pushedCount: 0, pulledCount: 0, message: msg };
      } finally {
        setIsCloudPhotoSyncing(false);
        setCloudPhotoSyncProgress(null);
      }
    },
    [mergeCloudStudentPhotos]
  );

  const syncAllPhotosToCloud = useCallback(async () => {
    return syncAllPhotosToCloudWithUser(cloudUser);
  }, [cloudUser, syncAllPhotosToCloudWithUser]);

  const mergeCloudSecurityLogsIntoState = useCallback((cloudLogs: SecurityGatepassLog[]) => {
    if (!cloudLogs || cloudLogs.length === 0) return;
    setSecurityLogs((prev) => {
      const mergedMap = new Map<string, SecurityGatepassLog>();
      for (const item of prev) {
        if (item && item.id) mergedMap.set(item.id, item);
      }
      let changed = false;
      for (const item of cloudLogs) {
        if (item && item.id) {
          const existing = mergedMap.get(item.id);
          if (existing) {
            const mergedItem: SecurityGatepassLog = {
              ...existing,
              ...item,
              portalUserId: item.portalUserId || existing.portalUserId,
              classId: item.classId || existing.classId,
              guardianPhone: existing.guardianPhone || item.guardianPhone,
              guardianAcknowledged: Boolean(existing.guardianAcknowledged || item.guardianAcknowledged),
              acknowledgedAt: item.acknowledgedAt || existing.acknowledgedAt,
              guardianResponse: item.guardianResponse || existing.guardianResponse,
              acknowledgedBy: item.acknowledgedBy || existing.acknowledgedBy,
            };
            if (JSON.stringify(existing) !== JSON.stringify(mergedItem)) {
              mergedMap.set(item.id, mergedItem);
              changed = true;
            }
          } else {
            mergedMap.set(item.id, item);
            changed = true;
          }
        }
      }
      if (!changed) return prev;
      return Array.from(mergedMap.values())
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 1000);
    });
  }, []);

  const cloudPushAuthorizedRef = useRef<boolean | null>(null);
  cloudPushAuthorizedRef.current = cloudPushAuthorized;

  const setStaffAccountsList = useCallback((accounts: StaffAccount[]) => {
    const merged = mergeCanonicalStaffRoster(accounts);
    setStaffAccounts(merged);
    saveLocalStaffAccounts(merged);
  }, []);

  const setStaffAttendanceList = useCallback((records: StaffAttendanceRecord[]) => {
    setStaffAttendance(records);
    saveLocalStaffAttendance(records);
  }, []);

  const mergeCloudStaffAttendanceIntoState = useCallback((incoming: StaffAttendanceRecord[]) => {
    if (!incoming || incoming.length === 0) return;
    setStaffAttendance((prev) => {
      const map = new Map<string, StaffAttendanceRecord>();
      for (const r of prev) {
        if (r && r.id) map.set(r.id, r);
      }
      for (const item of incoming) {
        if (!item || !item.id) continue;
        const ex = map.get(item.id);
        if (!ex) {
          map.set(item.id, item);
        } else {
          const exTs = ex.serverTimestamp || 0;
          const inTs = item.serverTimestamp || 0;
          map.set(item.id, {
            ...ex,
            ...item,
            checkInTime: item.checkInTime || ex.checkInTime,
            checkOutTime: item.checkOutTime || ex.checkOutTime,
            serverTimestamp: Math.max(exTs, inTs),
          });
        }
      }
      const next = Array.from(map.values())
        .sort((a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0) || b.date.localeCompare(a.date))
        .slice(0, 500);
      saveLocalStaffAttendance(next);
      return next;
    });
  }, []);

  const staffAccountsRef = useRef(staffAccounts);
  staffAccountsRef.current = staffAccounts;
  const staffAttendanceRef = useRef(staffAttendance);
  staffAttendanceRef.current = staffAttendance;
  const staffLeavesRef = useRef(staffLeaves);
  staffLeavesRef.current = staffLeaves;
  const staffActivitiesRef = useRef(staffActivities);
  staffActivitiesRef.current = staffActivities;

  const computeTodayStaffCounts = useCallback(
    (
      accountsList: StaffAccount[],
      attendanceList: StaffAttendanceRecord[],
      dateStr: string
    ): { totalStaffCount: number; presentCount: number; pendingCount: number } => {
      const activeStaff = accountsList.filter(
        (a) => a && a.status !== 'pending'
      );
      const todayRecords = attendanceList.filter((r) => r && r.date === dateStr);
      const presentStaffIds = new Set(
        todayRecords
          .filter((r) => Boolean(r.staffId))
          .map((r) => r.staffId)
      );
      const presentCount = presentStaffIds.size;
      const totalStaffCount = Math.max(activeStaff.length, presentCount);
      const pendingCount = Math.max(0, totalStaffCount - presentCount);
      return { totalStaffCount, presentCount, pendingCount };
    },
    []
  );

  const recordRealtimeStaffAttendance = useCallback(
    (
      record: StaffAttendanceRecord,
      explicitAction?: 'checkin' | 'checkout',
      summaryMeta?: { totalStaffCount?: number; presentCount?: number; pendingCount?: number }
    ) => {
      if (!record || !record.id) return;
      const resolvedAction: 'checkin' | 'checkout' =
        explicitAction ||
        record.action ||
        (record.checkOutTime ? 'checkout' : 'checkin');
      const timeStampLabel =
        resolvedAction === 'checkout' ? record.checkOutTime || record.checkInTime : record.checkInTime;
      const eventId = `${record.id}::${resolvedAction}::${timeStampLabel || ''}`;

      // Merge record into state cleanly including work duration metadata
      const prevAtt = staffAttendanceRef.current;
      const nextMap = new Map<string, StaffAttendanceRecord>();
      for (const item of prevAtt) {
        if (item?.id) nextMap.set(item.id, item);
      }
      const existing = nextMap.get(record.id);
      const mergedRecBase: StaffAttendanceRecord = existing
        ? {
            ...existing,
            ...record,
            designationBn: normalizeStaffDesignation(record.designationBn || existing.designationBn),
            checkInTime: record.checkInTime || existing.checkInTime,
            checkInMs: record.checkInMs ?? existing.checkInMs,
            checkOutTime: record.checkOutTime || existing.checkOutTime,
            checkOutMs: record.checkOutMs ?? existing.checkOutMs,
            workedMinutes: record.workedMinutes ?? existing.workedMinutes,
            workedDurationBn: record.workedDurationBn || existing.workedDurationBn,
            action: resolvedAction,
            serverTimestamp: Math.max(record.serverTimestamp || 0, existing.serverTimestamp || 0),
          }
        : {
            ...record,
            designationBn: normalizeStaffDesignation(record.designationBn),
            action: resolvedAction,
          };

      let mergedRec = mergedRecBase;
      if (resolvedAction === 'checkout' && !mergedRec.workedDurationBn) {
        const calc = computeStaffWorkedMinutes(mergedRec);
        mergedRec = {
          ...mergedRec,
          ...(calc.checkInMs ? { checkInMs: calc.checkInMs } : {}),
          ...(calc.checkOutMs ? { checkOutMs: calc.checkOutMs } : {}),
          workedMinutes: calc.minutes,
          workedDurationBn: formatWorkedDurationBn(calc.minutes),
        };
      }

      nextMap.set(record.id, mergedRec);
      const nextAttList = Array.from(nextMap.values())
        .sort((a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0) || b.date.localeCompare(a.date))
        .slice(0, 500);
      setStaffAttendance(nextAttList);
      saveLocalStaffAttendance(nextAttList);

      if (seenStaffEventIdsRef.current.has(eventId)) {
        return;
      }
      seenStaffEventIdsRef.current.add(eventId);
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(
            'dlikon_seen_staff_att_events_v1',
            JSON.stringify(Array.from(seenStaffEventIdsRef.current).slice(-200))
          );
        }
      } catch {
        // Ignore storage quota errors
      }

      const fallbackCounts = computeTodayStaffCounts(
        staffAccountsRef.current,
        nextAttList,
        record.date
      );
      const totalStaffCount =
        typeof summaryMeta?.totalStaffCount === 'number'
          ? summaryMeta.totalStaffCount
          : fallbackCounts.totalStaffCount;
      const presentCount =
        typeof summaryMeta?.presentCount === 'number'
          ? summaryMeta.presentCount
          : fallbackCounts.presentCount;
      const pendingCount =
        typeof summaryMeta?.pendingCount === 'number'
          ? summaryMeta.pendingCount
          : fallbackCounts.pendingCount;

      const designation = normalizeStaffDesignation(mergedRec.designationBn || 'শিক্ষক');
      const name = (mergedRec.staffNameBn || 'দায়িত্বশীল').trim();
      const timePhrase = timeStampLabel ? ` (সময়: ${timeStampLabel})` : '';
      const actionVerb = resolvedAction === 'checkout' ? 'প্রস্থান করেছেন' : 'প্রবেশ করেছেন';
      const durationSuffix =
        resolvedAction === 'checkout' && mergedRec.workedDurationBn
          ? ` — মোট কর্মঘণ্টা: ${mergedRec.workedDurationBn}`
          : '';
      const messageBn = `এইমাত্র ${designation} পদে দায়িত্বশীল ${name} ${actionVerb}${timePhrase}${durationSuffix}। মোট উপস্থিতির সংখ্যা ${toBengaliNumber(presentCount)} জন, অপেক্ষমান সংখ্যা ${toBengaliNumber(pendingCount)} জন।`;

      const eventObj: StaffAttendanceRealtimeEvent = {
        eventId,
        action: resolvedAction,
        record: mergedRec,
        totalStaffCount,
        presentCount,
        pendingCount,
        messageBn,
        receivedAt: Date.now(),
      };
      setLatestStaffConfirmation(eventObj);
      setStaffConfirmationFeed((prev) =>
        [eventObj, ...prev.filter((p) => p.eventId !== eventId)].slice(0, 20)
      );
    },
    [computeTodayStaffCounts]
  );

  const recordStaffAttendanceAction = useCallback(
    async (
      staff: Pick<StaffAccount, 'id' | 'staffCode' | 'nameBn' | 'designationBn'>,
      action: 'checkin' | 'checkout',
      verificationSource: 'gate_qr_scanner' | 'official_dashboard' | 'delegated_gate_scanner' = 'official_dashboard'
    ): Promise<StaffAttendanceRecord | null> => {
      if (!staff?.id) return null;
      const todayIso = getDhakaTodayIso();
      const normalizedDesignation = normalizeStaffDesignation(staff.designationBn);
      const nowMs = Date.now();
      const res = await safeFetchJson('/api/staff/attendance', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({
          staffId: staff.id,
          staffCode: staff.staffCode,
          staffNameBn: staff.nameBn,
          designationBn: normalizedDesignation,
          action,
          verificationSource,
        }),
      });

      let savedRecord: StaffAttendanceRecord | null = null;
      let summaryMeta:
        | { totalStaffCount?: number; presentCount?: number; pendingCount?: number }
        | undefined;

      if (res.reachable && res.ok && res.data?.success) {
        const updatedList: StaffAttendanceRecord[] = res.data.staffAttendance || [];
        savedRecord = res.data.record || null;
        summaryMeta = res.data.summary;
        if (updatedList.length > 0) {
          setStaffAttendance(updatedList);
          saveLocalStaffAttendance(updatedList);
        }
      } else if (res.reachable && !res.ok) {
        // Fail closed on server authorization/authority rejection (401/403)
        return null;
      } else {
        // Offline fallback ONLY permitted for Principal, Developer Official, or Principal-delegated gate scanner (QR scan only)
        let isAuthorizedOfflineGate = false;
        try {
          const rawSession = localStorage.getItem('dlikon_portal_auth_session_v1');
          const parsedSession = rawSession ? JSON.parse(rawSession) : null;
          const rawLocked = localStorage.getItem('dlikon_locked_device_v1');
          const parsedLocked = rawLocked ? JSON.parse(rawLocked) : null;
          const candidateSession =
            (parsedSession?.role === 'official' || parsedSession?.role === 'employee') &&
            parsedSession?.sessionToken
              ? parsedSession
              : (parsedLocked?.session?.role === 'official' || parsedLocked?.session?.role === 'employee') &&
                parsedLocked?.session?.sessionToken
              ? parsedLocked.session
              : null;
          if (candidateSession) {
            const matchedStaff = staffAccountsRef.current.find(
              (a) => a.id === candidateSession.accountId
            );
            const checkTarget = matchedStaff || {
              id: candidateSession.accountId,
              accountId: candidateSession.accountId,
              staffCode: candidateSession.staffCode,
              categoryKey: candidateSession.categoryKey,
              designationBn: candidateSession.designationBn || candidateSession.subLabel,
              role: candidateSession.role,
            };
            const hasFullAuth =
              candidateSession.role === 'official' &&
              (isPrincipalAccount(checkTarget) || isDeveloperOfficialAccount(checkTarget));
            const hasDelegatedQrAuth =
              (verificationSource === 'gate_qr_scanner' || verificationSource === 'delegated_gate_scanner') &&
              hasStaffCardScanAuthority(checkTarget, latestStateRef.current.schoolInfo);
            isAuthorizedOfflineGate = hasFullAuth || hasDelegatedQrAuth;
          }
        } catch {
          isAuthorizedOfflineGate = false;
        }
        if (!isAuthorizedOfflineGate) {
          return null;
        }

        const nowStr = new Date(nowMs).toLocaleTimeString('bn-BD', {
          timeZone: 'Asia/Dhaka',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        const baseList =
          staffAttendanceRef.current.length > 0
            ? staffAttendanceRef.current
            : getLocalStaffAttendance();
        const existingIdx = baseList.findIndex(
          (r) => r.staffId === staff.id && r.date === todayIso
        );
        const nextList = [...baseList];
        if (existingIdx !== -1) {
          const prevRec = nextList[existingIdx];
          const checkInMs =
            typeof prevRec.checkInMs === 'number' && prevRec.checkInMs > 0
              ? prevRec.checkInMs
              : computeStaffWorkedMinutes(prevRec, nowMs).checkInMs ?? nowMs;
          const checkOutMs = action === 'checkout' ? nowMs : prevRec.checkOutMs;
          const workedMinutes =
            action === 'checkout' && checkInMs
              ? Math.max(0, Math.round((nowMs - checkInMs) / 60000))
              : prevRec.workedMinutes;
          const workedDurationBn =
            typeof workedMinutes === 'number'
              ? formatWorkedDurationBn(workedMinutes)
              : prevRec.workedDurationBn;
          savedRecord = {
            ...prevRec,
            staffCode: staff.staffCode || prevRec.staffCode,
            designationBn: normalizedDesignation,
            checkInTime: action === 'checkin' ? prevRec.checkInTime || nowStr : prevRec.checkInTime,
            checkInMs,
            ...(action === 'checkout'
              ? { checkOutTime: nowStr, checkOutMs, workedMinutes, workedDurationBn }
              : {}),
            action,
            serverTimestamp: nowMs,
          };
          nextList[existingIdx] = savedRecord;
        } else {
          savedRecord = {
            id: `${staff.id}_${todayIso}`,
            staffId: staff.id,
            staffCode: staff.staffCode,
            staffNameBn: staff.nameBn,
            designationBn: normalizedDesignation,
            date: todayIso,
            checkInTime: nowStr,
            checkInMs: nowMs,
            ...(action === 'checkout'
              ? {
                  checkOutTime: nowStr,
                  checkOutMs: nowMs,
                  workedMinutes: 0,
                  workedDurationBn: formatWorkedDurationBn(0),
                }
              : {}),
            action,
            status: 'present',
            serverTimestamp: nowMs,
          };
          nextList.unshift(savedRecord);
        }
        setStaffAttendance(nextList);
        saveLocalStaffAttendance(nextList);
      }

      if (savedRecord) {
        recordRealtimeStaffAttendance(savedRecord, action, summaryMeta);
        try {
          if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
            const ch = new BroadcastChannel('dlikon_gatepass_live');
            ch.postMessage({
              type: 'staff:attendance',
              action,
              record: savedRecord,
              totalStaffCount: summaryMeta?.totalStaffCount,
              presentCount: summaryMeta?.presentCount,
              pendingCount: summaryMeta?.pendingCount,
              serverTime: Date.now(),
            });
            ch.close();
          }
        } catch {
          // Ignore BroadcastChannel error
        }
        const activeCloudUser = cloudUserRef.current;
        if (activeCloudUser && activeCloudUser.emailVerified) {
          void pushStaffAttendanceToFirestore(
            savedRecord,
            activeCloudUser,
            latestStateRef.current.schoolInfo
          ).catch(() => {});
        }
      }

      return savedRecord;
    },
    [recordRealtimeStaffAttendance]
  );

  const dismissStaffConfirmation = useCallback(() => {
    setLatestStaffConfirmation(null);
  }, []);

  const setStaffLeavesList = useCallback((leaves: StaffLeaveRequest[]) => {
    if (!Array.isArray(leaves)) return;
    const sorted = [...leaves].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setStaffLeaves(sorted);
    saveLocalStaffLeaves(sorted);
  }, []);

  const broadcastStaffLeavesLocal = useCallback((nextLeaves: StaffLeaveRequest[], action: string) => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    try {
      const ch = new BroadcastChannel('dlikon_gatepass_live');
      ch.postMessage({
        type: 'staff:leaves',
        action,
        staffLeaves: nextLeaves,
        serverTime: Date.now(),
      });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  const submitStaffLeave = useCallback(
    async (params: {
      staffId: string;
      staffCode?: string;
      staffNameBn: string;
      designationBn: string;
      startDate: string;
      endDate: string;
      leaveType: StaffLeaveType;
      reason: string;
    }): Promise<StaffLeaveRequest | null> => {
      if (!params.staffId || !params.startDate || !params.endDate || !params.reason.trim()) {
        return null;
      }
      const startMs = Date.parse(`${params.startDate}T00:00:00Z`);
      const endMs = Date.parse(`${params.endDate}T00:00:00Z`);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
        return null;
      }
      const daysCount = Math.min(60, Math.floor((endMs - startMs) / 86400000) + 1);
      const nowIso = new Date().toISOString();
      const draft: StaffLeaveRequest = {
        id: `leave_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        staffId: params.staffId,
        staffCode: params.staffCode,
        staffNameBn: params.staffNameBn,
        designationBn: normalizeStaffDesignation(params.designationBn),
        startDate: params.startDate,
        endDate: params.endDate,
        daysCount,
        leaveType: params.leaveType,
        reason: params.reason.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const res = await safeFetchJson('/api/staff/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'submit_leave', payload: draft }),
      });

      const savedLeave: StaffLeaveRequest =
        res.reachable && res.ok && res.data?.leave ? res.data.leave : draft;

      if (res.reachable && res.ok && Array.isArray(res.data?.staffLeaves)) {
        setStaffLeaves(res.data.staffLeaves);
        saveLocalStaffLeaves(res.data.staffLeaves);
        broadcastStaffLeavesLocal(res.data.staffLeaves, 'submitted');
      } else {
        setStaffLeaves((prev) => {
          const next = [savedLeave, ...prev].slice(0, 500);
          saveLocalStaffLeaves(next);
          broadcastStaffLeavesLocal(next, 'submitted');
          return next;
        });
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        void pushStaffLeaveToFirestore(
          savedLeave,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }

      return savedLeave;
    },
    [broadcastStaffLeavesLocal]
  );

  const reviewStaffLeave = useCallback(
    async (
      leaveId: string,
      status: 'approved' | 'rejected',
      reviewedBy = 'প্রিন্সিপাল',
      reviewNote?: string
    ): Promise<StaffLeaveRequest | null> => {
      if (!leaveId) return null;
      const cleanNote =
        typeof reviewNote === 'string' && reviewNote.trim()
          ? reviewNote.trim().slice(0, 500)
          : undefined;
      const res = await safeFetchJson('/api/staff/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'review_leave',
          payload: { leaveId, status, reviewedBy, ...(cleanNote ? { reviewNote: cleanNote } : {}) },
        }),
      });

      let updatedLeave: StaffLeaveRequest | null = null;
      if (res.reachable && res.ok && Array.isArray(res.data?.staffLeaves)) {
        updatedLeave = res.data.leave || null;
        setStaffLeaves(res.data.staffLeaves);
        saveLocalStaffLeaves(res.data.staffLeaves);
        broadcastStaffLeavesLocal(res.data.staffLeaves, status);
      } else {
        const nowIso = new Date().toISOString();
        setStaffLeaves((prev) => {
          const next = prev.map((l) => {
            if (l.id === leaveId) {
              updatedLeave = {
                ...l,
                status,
                reviewedBy,
                ...(cleanNote ? { reviewNote: cleanNote } : {}),
                updatedAt: nowIso,
              };
              return updatedLeave;
            }
            return l;
          });
          saveLocalStaffLeaves(next);
          broadcastStaffLeavesLocal(next, status);
          return next;
        });
      }

      const activeCloudUser = cloudUserRef.current;
      if (updatedLeave && activeCloudUser && activeCloudUser.emailVerified) {
        void pushStaffLeaveToFirestore(
          updatedLeave,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }
      return updatedLeave;
    },
    [broadcastStaffLeavesLocal]
  );

  const cancelStaffLeave = useCallback(
    async (leaveId: string, staffId?: string): Promise<boolean> => {
      if (!leaveId) return false;
      const res = await safeFetchJson('/api/staff/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'cancel_leave',
          payload: { leaveId, ...(staffId ? { staffId } : {}) },
        }),
      });

      if (res.reachable && res.ok && Array.isArray(res.data?.staffLeaves)) {
        setStaffLeaves(res.data.staffLeaves);
        saveLocalStaffLeaves(res.data.staffLeaves);
        broadcastStaffLeavesLocal(res.data.staffLeaves, 'cancelled');
      } else if (res.reachable && !res.ok) {
        return false;
      } else {
        let removed = false;
        setStaffLeaves((prev) => {
          const target = prev.find((l) => l.id === leaveId);
          if (!target || target.status !== 'pending' || (staffId && target.staffId !== staffId)) {
            return prev;
          }
          removed = true;
          const next = prev.filter((l) => l.id !== leaveId);
          saveLocalStaffLeaves(next);
          broadcastStaffLeavesLocal(next, 'cancelled');
          return next;
        });
        if (!removed) return false;
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        void deleteStaffLeaveFromFirestore(leaveId, activeCloudUser).catch(() => {});
      }
      return true;
    },
    [broadcastStaffLeavesLocal]
  );

  const setStaffRequisitionsList = useCallback((reqs: StaffRequisition[]) => {
    const sorted = [...reqs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setStaffRequisitions(sorted);
    saveLocalStaffRequisitions(sorted);
  }, []);

  const broadcastStaffRequisitionsLocal = useCallback(
    (nextReqs: StaffRequisition[], action: string) => {
      if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
      try {
        const ch = new BroadcastChannel('dlikon_gatepass_live');
        ch.postMessage({
          type: 'staff:requisitions',
          action,
          staffRequisitions: nextReqs,
          serverTime: Date.now(),
        });
        ch.close();
      } catch {
        // Ignore BroadcastChannel errors
      }
    },
    []
  );

  const submitStaffRequisition = useCallback(
    async (params: {
      category: RequisitionCategory;
      title: string;
      description: string;
      estimatedCost?: number;
      urgency: 'normal' | 'urgent';
      requestedByStaffId: string;
      requestedByNameBn: string;
      requestedByDesignationBn: string;
      requestedByStaffCode?: string;
      certificateDetails?: import('../types').StaffCertificateDetails;
    }): Promise<StaffRequisition | null> => {
      if (!params.requestedByStaffId || !params.title.trim() || !params.description.trim()) {
        return null;
      }
      const nowIso = new Date().toISOString();
      const draft: StaffRequisition = {
        id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        category: params.category,
        title: params.title.trim(),
        description: params.description.trim(),
        ...(typeof params.estimatedCost === 'number' && params.estimatedCost > 0
          ? { estimatedCost: Math.round(params.estimatedCost) }
          : {}),
        urgency: params.urgency === 'urgent' ? 'urgent' : 'normal',
        requestedByStaffId: params.requestedByStaffId,
        requestedByNameBn: params.requestedByNameBn,
        requestedByDesignationBn: normalizeStaffDesignation(params.requestedByDesignationBn),
        requestedByStaffCode: params.requestedByStaffCode,
        ...(params.category === 'certificate' && params.certificateDetails
          ? { certificateDetails: params.certificateDetails }
          : {}),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const res = await safeFetchJson('/api/staff/requisitions', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({ type: 'submit_requisition', payload: draft }),
      });

      if (res.reachable && !res.ok) {
        return null;
      }

      const savedReq: StaffRequisition =
        res.reachable && res.ok && res.data?.requisition ? res.data.requisition : draft;

      if (res.reachable && res.ok && Array.isArray(res.data?.staffRequisitions)) {
        setStaffRequisitions(res.data.staffRequisitions);
        saveLocalStaffRequisitions(res.data.staffRequisitions);
        broadcastStaffRequisitionsLocal(res.data.staffRequisitions, 'submitted');
      } else if (!res.reachable) {
        setStaffRequisitions((prev) => {
          const next = [savedReq, ...prev].slice(0, 500);
          saveLocalStaffRequisitions(next);
          broadcastStaffRequisitionsLocal(next, 'submitted');
          return next;
        });
      }
      return savedReq;
    },
    [broadcastStaffRequisitionsLocal]
  );

  const reviewStaffRequisition = useCallback(
    async (
      requisitionId: string,
      status: 'approved' | 'rejected',
      reviewedByNameBn = 'প্রিন্সিপাল',
      reviewNote?: string,
      certificateDetails?: import('../types').StaffCertificateDetails
    ): Promise<StaffRequisition | null> => {
      if (!requisitionId) return null;
      const cleanNote =
        typeof reviewNote === 'string' && reviewNote.trim()
          ? reviewNote.trim().slice(0, 500)
          : undefined;
      const res = await safeFetchJson('/api/staff/requisitions', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({
          type: 'review_requisition',
          payload: {
            requisitionId,
            status,
            reviewedByNameBn,
            ...(cleanNote ? { reviewNote: cleanNote } : {}),
            ...(certificateDetails ? { certificateDetails } : {}),
          },
        }),
      });

      if (res.reachable && !res.ok) {
        return null;
      }

      let updatedReq: StaffRequisition | null = null;
      if (res.reachable && res.ok && Array.isArray(res.data?.staffRequisitions)) {
        updatedReq = res.data.requisition || null;
        setStaffRequisitions(res.data.staffRequisitions);
        saveLocalStaffRequisitions(res.data.staffRequisitions);
        broadcastStaffRequisitionsLocal(res.data.staffRequisitions, status);
      } else if (!res.reachable) {
        const nowIso = new Date().toISOString();
        setStaffRequisitions((prev) => {
          const next = prev.map((r) => {
            if (r.id === requisitionId) {
              // Do not fake official certificate approvals offline
              if (r.category === 'certificate') {
                return r;
              }
              updatedReq = {
                ...r,
                status,
                reviewedByNameBn,
                ...(cleanNote ? { reviewNote: cleanNote } : {}),
                updatedAt: nowIso,
              };
              return updatedReq;
            }
            return r;
          });
          saveLocalStaffRequisitions(next);
          broadcastStaffRequisitionsLocal(next, status);
          return next;
        });
      }
      return updatedReq;
    },
    [broadcastStaffRequisitionsLocal]
  );

  const cancelStaffRequisition = useCallback(
    async (requisitionId: string, staffId?: string): Promise<boolean> => {
      if (!requisitionId) return false;
      const res = await safeFetchJson('/api/staff/requisitions', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({
          type: 'cancel_requisition',
          payload: { requisitionId, ...(staffId ? { staffId } : {}) },
        }),
      });

      if (res.reachable && res.ok && Array.isArray(res.data?.staffRequisitions)) {
        setStaffRequisitions(res.data.staffRequisitions);
        saveLocalStaffRequisitions(res.data.staffRequisitions);
        broadcastStaffRequisitionsLocal(res.data.staffRequisitions, 'cancelled');
      } else if (res.reachable && !res.ok) {
        return false;
      } else {
        let removed = false;
        setStaffRequisitions((prev) => {
          const target = prev.find((r) => r.id === requisitionId);
          if (
            !target ||
            target.status !== 'pending' ||
            (staffId && target.requestedByStaffId !== staffId)
          ) {
            return prev;
          }
          removed = true;
          const next = prev.filter((r) => r.id !== requisitionId);
          saveLocalStaffRequisitions(next);
          broadcastStaffRequisitionsLocal(next, 'cancelled');
          return next;
        });
        if (!removed) return false;
      }
      return true;
    },
    [broadcastStaffRequisitionsLocal]
  );

  const addStaffActivity = useCallback(
    async (params: {
      staffId: string;
      staffNameBn: string;
      designationBn: string;
      date?: string;
      title: string;
      details?: string;
    }): Promise<StaffActivityLog | null> => {
      if (!params.staffId || !params.title.trim()) return null;
      const nowIso = new Date().toISOString();
      const normalizedDes = normalizeStaffDesignation(params.designationBn);
      const draft: StaffActivityLog = {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        staffId: params.staffId,
        staffNameBn: params.staffNameBn,
        designationBn: normalizedDes,
        categoryKey: resolveStaffCategoryKey(
          { designationBn: normalizedDes, role: 'employee' },
          normalizedDes
        ),
        date: params.date || getDhakaTodayIso(),
        title: params.title.trim(),
        details: params.details?.trim() || '',
        timestamp: nowIso,
      };

      const res = await safeFetchJson('/api/staff/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'add_activity', payload: draft }),
      });

      const savedAct: StaffActivityLog =
        res.reachable && res.ok && res.data?.activity ? res.data.activity : draft;

      if (res.reachable && res.ok && Array.isArray(res.data?.staffActivities)) {
        setStaffActivities(res.data.staffActivities);
        saveLocalStaffActivities(res.data.staffActivities);
      } else {
        setStaffActivities((prev) => {
          const next = [savedAct, ...prev].slice(0, 800);
          saveLocalStaffActivities(next);
          return next;
        });
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        void pushStaffActivityToFirestore(
          savedAct,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }
      return savedAct;
    },
    []
  );

  const deleteStaffActivity = useCallback(async (activityId: string): Promise<void> => {
    if (!activityId) return;
    const res = await safeFetchJson('/api/staff/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'delete_activity', payload: { activityId } }),
    });
    if (res.reachable && res.ok && Array.isArray(res.data?.staffActivities)) {
      setStaffActivities(res.data.staffActivities);
      saveLocalStaffActivities(res.data.staffActivities);
    } else {
      setStaffActivities((prev) => {
        const next = prev.filter((a) => a.id !== activityId);
        saveLocalStaffActivities(next);
        return next;
      });
    }
  }, []);

  const getAnyStaffAuthHeaders = (): Record<string, string> => {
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
        }
      }
    } catch {
      // Ignore storage read issues
    }
    return headers;
  };

  const updateStaffAccountConfig = useCallback(
    async (
      staffId: string,
      patch: Partial<
        Pick<
          StaffAccount,
          | 'nameBn'
          | 'nameEn'
          | 'phone'
          | 'email'
          | 'indexNo'
          | 'password'
          | 'designationBn'
          | 'baseMonthlySalary'
          | 'dailyShiftHours'
          | 'overtimeHourlyRate'
          | 'status'
          | 'unlockEpoch'
          | 'avatarUrl'
          | 'signatureUrl'
          | 'fatherOrHusbandName'
          | 'motherName'
          | 'dateOfBirth'
          | 'gender'
          | 'bloodGroup'
          | 'nidNumber'
          | 'passportNumber'
          | 'nationality'
          | 'expatCountry'
          | 'presentAddress'
          | 'permanentAddress'
          | 'emergencyContactName'
          | 'emergencyPhone'
          | 'qualification'
          | 'subjectSpecialty'
          | 'experienceYears'
          | 'joiningDate'
          | 'bankAccountInfo'
          | 'bioNote'
          | 'profileUpdatedAt'
          | 'isAlsoTeacher'
          | 'isExpatInvestor'
          | 'profitSharePct'
          | 'linkedStudentIds'
        >
      >
    ): Promise<StaffAccount | null> => {
      const target = staffAccountsRef.current.find((s) => s.id === staffId);
      if (!target) return null;
      const updatedStaff: StaffAccount = {
        ...target,
        ...patch,
        designationBn: normalizeStaffDesignation(patch.designationBn || target.designationBn),
        categoryKey: resolveStaffCategoryKey(
          { ...target, ...patch },
          patch.designationBn || target.designationBn
        ),
      };

      const res = await safeFetchJson('/api/staff/manage', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({ type: 'upsert_staff', payload: updatedStaff }),
      });

      if (res.reachable && res.ok && Array.isArray(res.data?.staffAccounts)) {
        const merged = mergeCanonicalStaffRoster(res.data.staffAccounts);
        setStaffAccounts(merged);
        saveLocalStaffAccounts(merged);
      } else {
        const nextList = staffAccountsRef.current.map((s) =>
          s.id === staffId ? updatedStaff : s
        );
        const merged = mergeCanonicalStaffRoster(nextList);
        setStaffAccounts(merged);
        saveLocalStaffAccounts(merged);
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        void syncStaffAccountToFirestore(
          updatedStaff,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
        if (updatedStaff.email && updatedStaff.status !== 'pending') {
          void syncAuthorizedStaffEmailsToFirestore(
            [updatedStaff],
            activeCloudUser,
            latestStateRef.current.schoolInfo
          ).catch(() => {});
        }
      }

      return updatedStaff;
    },
    []
  );

  const updateStaffProfile = useCallback(
    async (
      staffId: string,
      profilePatch: Partial<StaffAccount>,
      options?: { clearAvatar?: boolean; clearSignature?: boolean }
    ): Promise<StaffAccount | null> => {
      const target = staffAccountsRef.current.find((s) => s.id === staffId);
      if (!target) return null;
      const nowIso = new Date().toISOString();
      const updatedStaff: StaffAccount = {
        ...target,
        ...profilePatch,
        ...(options?.clearAvatar ? { avatarUrl: '' } : {}),
        ...(options?.clearSignature ? { signatureUrl: '' } : {}),
        profileUpdatedAt: profilePatch.profileUpdatedAt || nowIso,
        designationBn: normalizeStaffDesignation(profilePatch.designationBn || target.designationBn),
        categoryKey: resolveStaffCategoryKey(
          { ...target, ...profilePatch },
          profilePatch.designationBn || target.designationBn
        ),
      };

      const res = await safeFetchJson('/api/staff/profile', {
        method: 'POST',
        headers: getAnyStaffAuthHeaders(),
        body: JSON.stringify({
          staffId,
          profile: updatedStaff,
          clearAvatar: Boolean(options?.clearAvatar),
          clearSignature: Boolean(options?.clearSignature),
        }),
      });

      let finalStaff = updatedStaff;
      if (res.reachable && res.ok && Array.isArray(res.data?.staffAccounts)) {
        const merged = mergeCanonicalStaffRoster(res.data.staffAccounts);
        setStaffAccounts(merged);
        saveLocalStaffAccounts(merged);
        finalStaff = merged.find((s) => s.id === staffId) || updatedStaff;
      } else {
        const nextList = staffAccountsRef.current.map((s) =>
          s.id === staffId ? updatedStaff : s
        );
        const merged = mergeCanonicalStaffRoster(nextList);
        setStaffAccounts(merged);
        saveLocalStaffAccounts(merged);
        finalStaff = merged.find((s) => s.id === staffId) || updatedStaff;
      }

      // Sync Principal digital signature cleanly into schoolInfo if updated on Principal profile
      const isPrincipal =
        finalStaff.categoryKey === 'principal' ||
        finalStaff.id === 'staff_principal_mitu' ||
        String(finalStaff.designationBn || '').includes('প্রিন্সিপাল');
      if (
        isPrincipal &&
        (profilePatch.signatureUrl !== undefined || options?.clearSignature)
      ) {
        const nextSig = options?.clearSignature ? '' : finalStaff.signatureUrl || '';
        setSchoolInfo((prev) => {
          const nextInfo = { ...prev, principalSignatureUrl: nextSig };
          try {
            localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(nextInfo));
          } catch {
            // Ignore local storage error
          }
          return nextInfo;
        });
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        void syncStaffAccountToFirestore(
          finalStaff,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }

      return finalStaff;
    },
    []
  );

  const createStaffProfile = useCallback(
    async (profileData: Partial<StaffAccount>): Promise<StaffAccount | null> => {
      const cleanNameBn = String(profileData.nameBn || '').trim();
      if (!cleanNameBn) {
        throw new Error('সদস্যের পূর্ণ বাংলা নাম অবশ্যই দিতে হবে।');
      }

      const normalizedDes = normalizeStaffDesignation(profileData.designationBn || 'শিক্ষক');
      const desMeta = getDesignationMeta(normalizedDes);
      const resolvedRole: 'official' | 'employee' =
        desMeta.key === 'education_entrepreneur' ||
        desMeta.key === 'principal' ||
        desMeta.key === 'vice_principal' ||
        profileData.role === 'official'
          ? 'official'
          : 'employee';

      if (
        desMeta.key === 'principal' &&
        isCanonicalPrincipalDuplicate({
          id: 'new_candidate',
          staffCode: 'DL-PRN-02',
          nameBn: cleanNameBn,
          designationBn: desMeta.labelBn,
          categoryKey: desMeta.key,
          role: resolvedRole,
        })
      ) {
        throw new Error(
          'প্রিন্সিপাল মিতু আক্তার (DL-PRN-01)-এর আইডি ইতিমধ্যেই বিদ্যমান রয়েছে। নতুন করে দ্বিতীয় আইডি তৈরি করা যাবে না।'
        );
      }

      if (
        desMeta.key === 'education_entrepreneur' &&
        isCanonicalMokhlesEntrepreneurDuplicate({
          id: 'new_candidate',
          staffCode: 'DL-DIR-06',
          nameBn: cleanNameBn,
          designationBn: desMeta.labelBn,
          categoryKey: desMeta.key,
          role: resolvedRole,
        })
      ) {
        throw new Error(
          'শিক্ষা উদ্যোক্তা মোখলেসুর রহমান (DL-DIR-03)-এর আইডি ইতিমধ্যেই বিদ্যমান রয়েছে। নতুন করে দ্বিতীয় আইডি তৈরি করা যাবে না।'
        );
      }

      const res = await safeFetchJson('/api/staff/profile/create', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({
          profile: {
            ...profileData,
            nameBn: cleanNameBn,
            designationBn: desMeta.labelBn,
            role: resolvedRole,
          },
        }),
      });

      let createdStaff: StaffAccount | null = null;

      if (res.reachable) {
        if (!res.ok || !res.data?.success) {
          throw new Error(res.data?.message || 'নতুন প্রোফাইল তৈরি করা যায়নি।');
        }
        if (Array.isArray(res.data.staffAccounts)) {
          const merged = mergeCanonicalStaffRoster(res.data.staffAccounts);
          setStaffAccounts(merged);
          saveLocalStaffAccounts(merged);
          createdStaff =
            merged.find((s) => s.id === res.data.staff?.id) ||
            (res.data.staff as StaffAccount) ||
            null;
        }
      } else {
        const current = staffAccountsRef.current;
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
        const codePrefix =
          prefixByCategory[desMeta.key] || (resolvedRole === 'official' ? 'DL-OFF' : 'DL-EMP');
        const existingCodes = new Set(
          current.map((a) => String(a.staffCode || '').trim().toUpperCase())
        );
        let seqNum =
          current.filter((a) => String(a.staffCode || '').toUpperCase().startsWith(codePrefix))
            .length + 1;
        let staffCode = `${codePrefix}-${String(seqNum).padStart(2, '0')}`;
        while (existingCodes.has(staffCode.toUpperCase())) {
          seqNum += 1;
          staffCode = `${codePrefix}-${String(seqNum).padStart(2, '0')}`;
        }
        const usedPasswords = new Set(
          current.map((a) => String(a.password || '').trim().toUpperCase())
        );
        const rawPwd = String(profileData.password || '').trim();
        const resolvedPwd =
          rawPwd.length >= 4 ? rawPwd : generateStaffPassword(staffCode, usedPasswords);
        const nowIso = new Date().toISOString();

        createdStaff = {
          ...profileData,
          id: `staff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          staffCode,
          role: resolvedRole,
          categoryKey: desMeta.key,
          nameBn: cleanNameBn,
          designationBn: desMeta.labelBn,
          phone: String(profileData.phone || '').trim(),
          email: String(profileData.email || '').trim(),
          password: resolvedPwd,
          department: desMeta.defaultDepartment,
          assignedClassIds: [
            'class_play',
            'class_nursery',
            'class_1',
            'class_2',
            'class_3',
            'class_4',
            'class_5',
          ],
          baseMonthlySalary: desMeta.defaultBaseSalary,
          dailyShiftHours: desMeta.defaultShiftHours,
          overtimeHourlyRate: desMeta.defaultOvertimeRatePerHour,
          status: 'active',
          unlockEpoch: 0,
          createdAt: nowIso,
          profileUpdatedAt: nowIso,
        };

        const merged = mergeCanonicalStaffRoster([...current, createdStaff]);
        setStaffAccounts(merged);
        saveLocalStaffAccounts(merged);
        createdStaff = merged.find((s) => s.id === createdStaff!.id) || createdStaff;
      }

      if (createdStaff) {
        const activeCloudUser = cloudUserRef.current;
        if (activeCloudUser && activeCloudUser.emailVerified) {
          void syncStaffAccountToFirestore(
            createdStaff,
            activeCloudUser,
            latestStateRef.current.schoolInfo
          ).catch(() => {});
        }
      }

      return createdStaff;
    },
    []
  );

  const addEntrepreneurPayout = useCallback(
    (payout: Omit<EntrepreneurProfitPayout, 'id' | 'createdAt'>): EntrepreneurProfitPayout => {
      const entry: EntrepreneurProfitPayout = {
        ...payout,
        id: `payout_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setEntrepreneurPayouts((prev) => [entry, ...prev]);
      return entry;
    },
    []
  );

  const deleteEntrepreneurPayout = useCallback((payoutId: string) => {
    setEntrepreneurPayouts((prev) => prev.filter((p) => p.id !== payoutId));
  }, []);

  const updateHandwritingAssessment = useCallback(
    (
      studentId: string,
      assessment: Omit<StudentHandwritingAssessment, 'studentId' | 'updatedAt'> & { updatedAt?: string }
    ): StudentHandwritingAssessment => {
      const entry: StudentHandwritingAssessment = {
        ...assessment,
        studentId,
        updatedAt: assessment.updatedAt || new Date().toISOString(),
      };
      setHandwritingAssessments((prev) => ({
        ...prev,
        [studentId]: entry,
      }));
      return entry;
    },
    []
  );

  const bulkUpdateHandwritingAssessments = useCallback(
    (items: Array<Omit<StudentHandwritingAssessment, 'updatedAt'> & { updatedAt?: string }>) => {
      if (!items.length) return;
      const nowIso = new Date().toISOString();
      setHandwritingAssessments((prev) => {
        const next = { ...prev };
        for (const item of items) {
          if (!item.studentId) continue;
          next[item.studentId] = {
            ...item,
            updatedAt: item.updatedAt || nowIso,
          };
        }
        return next;
      });
    },
    []
  );

  const applyStudentTrackingUpdateFromServer = useCallback(
    (payload: {
      dailyEntry?: StudentDailyTrackingEntry | null;
      event?: StudentTrackingEvent | null;
      profile?: StudentDevelopmentProfile | null;
      handwritingAssessment?: StudentHandwritingAssessment | null;
    }) => {
      if (!payload) return;
      if (payload.dailyEntry?.key) {
        suppressNextAutoPushRef.current = true;
        setStudentDailyTrackers((prev) => ({
          ...prev,
          [payload.dailyEntry!.key]: payload.dailyEntry!,
        }));
      }
      if (payload.profile?.studentId) {
        suppressNextAutoPushRef.current = true;
        setStudentDevelopmentProfiles((prev) => ({
          ...prev,
          [payload.profile!.studentId]: payload.profile!,
        }));
      }
      if (payload.event?.id) {
        suppressNextAutoPushRef.current = true;
        setStudentTrackingEvents((prev) => {
          const filtered = prev.filter((e) => e.id !== payload.event!.id);
          return [payload.event!, ...filtered].slice(0, 2500);
        });
      }
      if (payload.handwritingAssessment?.studentId) {
        suppressNextAutoPushRef.current = true;
        setHandwritingAssessments((prev) => ({
          ...prev,
          [payload.handwritingAssessment!.studentId]: payload.handwritingAssessment!,
        }));
      }
    },
    []
  );

  const applyFinalMeritSlipsFromServer = useCallback(
    (
      slipsMap: Record<string, StudentFinalMeritSlip>,
      options?: { suppressAutoPush?: boolean }
    ) => {
      if (!slipsMap || typeof slipsMap !== 'object') return;
      if (options?.suppressAutoPush) {
        suppressNextAutoPushRef.current = true;
      }
      setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, slipsMap));
    },
    []
  );

  const broadcastFinalMeritSlipsLocally = useCallback(
    (slipsMap: Record<string, StudentFinalMeritSlip>) => {
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'final_merit:updated',
            slips: slipsMap,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore BroadcastChannel errors
      }
    },
    []
  );

  const upsertMarkSubmissionsFromServer = useCallback(
    (
      submissionsMap: Record<string, MarkEntrySubmission>,
      options?: { suppressAutoPush?: boolean }
    ) => {
      if (!submissionsMap || typeof submissionsMap !== 'object') return;
      if (options?.suppressAutoPush) {
        suppressNextAutoPushRef.current = true;
      }
      setMarkEntrySubmissions((prev) => mergeMarkEntrySubmissionsMap(prev, submissionsMap));
    },
    []
  );

  const broadcastMarkSubmissionsLocally = useCallback(
    (
      submissionsMap: Record<string, MarkEntrySubmission>,
      action: 'submitted' | 'approved' | 'disapproved'
    ) => {
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'mark_submissions:updated',
            submissions: submissionsMap,
            action,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore BroadcastChannel errors
      }
    },
    []
  );

  const submitMarkEntryForApproval = useCallback(
    async (params: {
      examId: string;
      academicYear: string;
      classId: string;
      section?: string;
      subjectId: string;
      teacherNote?: string;
    }): Promise<{ ok: boolean; message: string; submission?: MarkEntrySubmission }> => {
      if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
        return {
          ok: false,
          message: isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
            ? 'ডেভেলপার কর্তৃক সকল তথ্য যাচাই ও চূড়ান্ত নিশ্চিত (Read-Only Lock) করা হয়েছে।'
            : 'আপাতত সকল শিক্ষক আইডি শুধুমাত্র দেখার মোডে (Read-Only) রয়েছে — অফিস পিসি ছাড়া জমা বা এডিট করা যাবে না।',
        };
      }
      try {
        // Flush any buffered mark edits first so server stats & records are 100% up-to-date
        if (pendingMarksQueueRef.current.size > 0) {
          await flushPendingMarksSync();
        }
        const res = await fetch('/api/marks/submission/submit', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: getStaffOrOfficialAuthHeaders(),
          body: JSON.stringify({
            examId: params.examId,
            academicYear: params.academicYear,
            classId: params.classId,
            section: params.section || '',
            subjectId: params.subjectId,
            teacherNote: params.teacherNote || '',
          }),
        });
        const parsed = await parseJsonApiResponse<any>(res);

        if (parsed.ok && parsed.data?.success) {
          const submissionsDelta = parsed.data.markEntrySubmissions;
          if (submissionsDelta && typeof submissionsDelta === 'object') {
            upsertMarkSubmissionsFromServer(submissionsDelta, { suppressAutoPush: true });
            broadcastMarkSubmissionsLocally(submissionsDelta, 'submitted');
            if (cloudUserRef.current?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
              void upsertMarkSubmissionsInFirestore(
                Object.values(submissionsDelta) as MarkEntrySubmission[],
                cloudUserRef.current,
                latestStateRef.current.schoolInfo
              ).catch(() => {});
            }
          }
          return {
            ok: true,
            message: 'মার্ক এন্ট্রি অধ্যক্ষ মহোদয়ের পর্যবেক্ষণ ও অনুমোদনের জন্য জমা দেওয়া হয়েছে।',
            submission: parsed.data.submission,
          };
        }

        // Static SPA host fallback via verified Cloud Firestore
        if (
          (parsed.staticHostNoBackend || parsed.status === 404 || parsed.status === 405) &&
          cloudUserRef.current?.emailVerified &&
          !isFirestoreWriteQuotaExhausted()
        ) {
          const stateSnap = latestStateRef.current;
          const nowIso = new Date().toISOString();
          const actorName = getActiveActorDisplayName();
          const subKey = buildMarkSubmissionId({
            examId: params.examId,
            academicYear: params.academicYear,
            classId: params.classId,
            section: params.section || '',
            subjectId: params.subjectId,
          });
          const clsObj = stateSnap.classes.find((c) => c.id === params.classId);
          const subObj = clsObj?.defaultSubjects.find((s) => s.id === params.subjectId);
          const termObj = examTerms.find((t) => t.id === params.examId);
          const classStudents = stateSnap.students.filter(
            (s) =>
              s.classId === params.classId &&
              (!params.section || params.section === 'all' || s.section === params.section)
          );
          let enteredCount = 0;
          for (const stu of classStudents) {
            const rec = stateSnap.examRecords[`${stu.id}_${params.examId}_${params.academicYear}`];
            const m = rec?.marks?.[params.subjectId];
            if (m && (m.examMarks !== null || m.monthlyMarks20 !== null)) {
              enteredCount++;
            }
          }
          const prevSub = stateSnap.markEntrySubmissions[subKey];
          const nextSub = mergeMarkEntrySubmission(prevSub, {
            id: subKey,
            examId: params.examId,
            academicYear: params.academicYear,
            classId: params.classId,
            section: params.section || '',
            subjectId: params.subjectId,
            subjectNameBn: subObj?.nameBn || prevSub?.subjectNameBn || params.subjectId,
            classNameBn: clsObj?.nameBn || prevSub?.classNameBn || params.classId,
            examNameBn: termObj?.nameBn || prevSub?.examNameBn || params.examId,
            teacherStaffId: prevSub?.teacherStaffId || 'cloud_teacher',
            teacherNameBn: actorName,
            enteredCount,
            totalStudents: classStudents.length,
            status: 'pending_approval',
            submittedAt: nowIso,
            updatedAt: nowIso,
            ...(params.teacherNote ? { teacherNote: params.teacherNote } : {}),
          });
          await upsertMarkSubmissionsInFirestore([nextSub], cloudUserRef.current, stateSnap.schoolInfo);
          const delta = { [subKey]: nextSub };
          upsertMarkSubmissionsFromServer(delta, { suppressAutoPush: true });
          broadcastMarkSubmissionsLocally(delta, 'submitted');
          return {
            ok: true,
            message: 'মার্ক এন্ট্রি ক্লাউডে অধ্যক্ষ মহোদয়ের অনুমোদনের জন্য জমা হয়েছে।',
            submission: nextSub,
          };
        }

        if (parsed.authRedirected) {
          return {
            ok: false,
            message: 'ব্রাউজার সেশন নবায়ন প্রয়োজন — পেজটি একবার রিলোড করে পুনরায় জমা দিন।',
          };
        }
        if (parsed.status === 401) {
          return {
            ok: false,
            message: 'সেশন যাচাই হয়নি — অনুগ্রহ করে এক বার লগআউট করে পুনরায় সাইন ইন করুন।',
          };
        }
        return {
          ok: false,
          message: parsed.data?.message || parsed.error || 'অধ্যক্ষের অনুমোদনের জন্য জমা দেওয়া যায়নি।',
        };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'সার্ভারে সংযোগ পাওয়া যায়নি।',
        };
      }
    },
    [upsertMarkSubmissionsFromServer, broadcastMarkSubmissionsLocally, examTerms]
  );

  const reviewMarkEntrySubmissions = useCallback(
    async (params: {
      status: Extract<MarkEntrySubmissionStatus, 'approved' | 'disapproved'>;
      principalComment?: string;
      items: Array<{
        submissionId?: string;
        examId?: string;
        academicYear?: string;
        classId?: string;
        section?: string;
        subjectId?: string;
      }>;
    }): Promise<{
      ok: boolean;
      message: string;
      updatedCount?: number;
      submissions?: Record<string, MarkEntrySubmission>;
    }> => {
      try {
        if (isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
          return {
            ok: false,
            message: 'ডেভেলপার কর্তৃক সকল তথ্য যাচাই ও চূড়ান্ত নিশ্চিত (Read-Only Lock) করা হয়েছে।',
          };
        }
        const res = await fetch('/api/marks/submission/review', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: getOfficialAuthHeaders(),
          body: JSON.stringify({
            status: params.status,
            principalComment: params.principalComment || '',
            items: params.items,
          }),
        });
        const parsed = await parseJsonApiResponse<any>(res);
        if (parsed.ok && parsed.data?.success) {
          const reviewedSubs = parsed.data.markEntrySubmissions;
          if (reviewedSubs && typeof reviewedSubs === 'object') {
            upsertMarkSubmissionsFromServer(reviewedSubs, { suppressAutoPush: true });
            broadcastMarkSubmissionsLocally(
              reviewedSubs,
              params.status === 'approved' ? 'approved' : 'disapproved'
            );
            if (cloudUserRef.current?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
              void upsertMarkSubmissionsInFirestore(
                Object.values(reviewedSubs) as MarkEntrySubmission[],
                cloudUserRef.current,
                latestStateRef.current.schoolInfo
              ).catch(() => {});
            }
          }
          return {
            ok: true,
            message:
              params.status === 'approved'
                ? 'মার্ক এন্ট্রি সফলভাবে অনুমোদিত (Approved) হয়েছে!'
                : 'মার্ক এন্ট্রি সংশোধনের জন্য ফেরত (Disapproved) পাঠানো হয়েছে।',
            updatedCount: parsed.data.updatedCount,
            submissions: reviewedSubs,
          };
        }

        if (parsed.staticHostNoBackend || parsed.status === 404 || parsed.status === 405) {
          if (!cloudUserRef.current?.emailVerified) {
            return {
              ok: false,
              message:
                'ক্লাউড সিঙ্ক চালু নেই — সিদ্ধান্ত সংরক্ষণের জন্য উপরের "ক্লাউড সিঙ্ক চালু" বাটনে ক্লিক করে প্রিন্সিপাল Gmail দিয়ে সাইন ইন করুন।',
            };
          }
          if (isFirestoreWriteQuotaExhausted()) {
            return {
              ok: false,
              message: 'আজকের Firebase ক্লাউড রাইট কোটা সাময়িকভাবে পূর্ণ হয়েছে।',
            };
          }
          const stateSnap = latestStateRef.current;
          const nowIso = new Date().toISOString();
          const principalNameBn = getActiveActorDisplayName();
          const updatedMap: Record<string, MarkEntrySubmission> = {};
          for (const item of params.items) {
            const subId =
              item.submissionId ||
              (item.examId && item.academicYear && item.classId && item.subjectId
                ? buildMarkSubmissionId({
                    examId: item.examId,
                    academicYear: item.academicYear,
                    classId: item.classId,
                    section: item.section || '',
                    subjectId: item.subjectId,
                  })
                : '');
            if (!subId) continue;
            const existing = stateSnap.markEntrySubmissions[subId];
            if (existing) {
              updatedMap[subId] = {
                ...existing,
                status: params.status,
                principalDecisionAt: nowIso,
                principalNameBn,
                ...(params.principalComment ? { principalComment: params.principalComment } : {}),
                updatedAt: nowIso,
              };
            } else if (item.examId && item.academicYear && item.classId && item.subjectId) {
              const clsObj = stateSnap.classes.find((c) => c.id === item.classId);
              const subObj = clsObj?.defaultSubjects.find((s) => s.id === item.subjectId);
              const termObj = examTerms.find((t) => t.id === item.examId);
              const normYr = normalizeAcademicYearKey(item.academicYear) || '২০২৬';
              const classStudents = stateSnap.students.filter(
                (s) =>
                  s.classId === item.classId &&
                  (!item.section || item.section === 'all' || s.section === item.section) &&
                  (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normYr)
              );
              let enteredCount = 0;
              let teacherUpdatedBy = '';
              for (const stu of classStudents) {
                const rec = stateSnap.examRecords[`${stu.id}_${item.examId}_${normYr}`];
                const m = rec?.marks?.[item.subjectId];
                if (m && (m.examMarks !== null || m.monthlyMarks20 !== null)) {
                  enteredCount++;
                  if (!teacherUpdatedBy && (m.updatedBy || rec?.updatedBy)) {
                    teacherUpdatedBy = m.updatedBy || rec?.updatedBy || '';
                  }
                }
              }
              updatedMap[subId] = {
                id: subId,
                examId: item.examId,
                academicYear: normYr,
                classId: item.classId,
                section: item.section || '',
                subjectId: item.subjectId,
                subjectNameBn: subObj?.nameBn || item.subjectId,
                classNameBn: clsObj?.nameBn || item.classId,
                examNameBn: termObj?.nameBn || item.examId,
                teacherStaffId: 'cloud_teacher',
                teacherNameBn: teacherUpdatedBy || 'শিক্ষক / অফিস পিসি',
                enteredCount,
                totalStudents: classStudents.length,
                status: params.status,
                submittedAt: nowIso,
                principalDecisionAt: nowIso,
                principalNameBn,
                ...(params.principalComment ? { principalComment: params.principalComment } : {}),
                updatedAt: nowIso,
              };
            }
          }
          const updatedList = Object.values(updatedMap);
          if (updatedList.length > 0) {
            const fsRes = await upsertMarkSubmissionsInFirestore(
              updatedList,
              cloudUserRef.current,
              stateSnap.schoolInfo
            );
            if (!fsRes.ok) {
              return {
                ok: false,
                message:
                  fsRes.error ||
                  'ক্লাউডে অনুমোদন সংরক্ষণ করা যায়নি — অনুগ্রহ করে প্রিন্সিপাল Gmail দিয়ে ক্লাউড সিঙ্ক চালু আছে কিনা দেখুন।',
              };
            }
            upsertMarkSubmissionsFromServer(updatedMap, { suppressAutoPush: true });
            broadcastMarkSubmissionsLocally(
              updatedMap,
              params.status === 'approved' ? 'approved' : 'disapproved'
            );
            return {
              ok: true,
              message:
                params.status === 'approved'
                  ? 'মার্ক এন্ট্রি ক্লাউডে অনুমোদিত (Approved) হয়েছে!'
                  : 'মার্ক এন্ট্রি সংশোধনের জন্য ফেরত (Disapproved) পাঠানো হয়েছে।',
              updatedCount: updatedList.length,
              submissions: updatedMap,
            };
          }
        }

        if (parsed.authRedirected) {
          return {
            ok: false,
            message: 'ব্রাউজার সেশন নবায়ন প্রয়োজন — পেজটি একবার রিলোড করে আবার চেষ্টা করুন।',
          };
        }
        return {
          ok: false,
          message: parsed.data?.message || parsed.error || 'সিদ্ধান্ত সংরক্ষণ করা যায়নি।',
        };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'সার্ভারে সংযোগ পাওয়া যায়নি।',
        };
      }
    },
    [upsertMarkSubmissionsFromServer, broadcastMarkSubmissionsLocally, examTerms]
  );

  const saveFinalMeritSlip = useCallback(
    async (params: {
      studentId: string;
      classId: string;
      section?: string;
      academicYear: string;
      sem1TotalOverride?: number | null;
      sem2TotalOverride?: number | null;
      sem3TotalOverride?: number | null;
      prepExams?: PrepExamMarks;
      meritPositionOverride?: string;
      nextClassNameBn?: string;
      nextRollOverride?: string;
      teacherComment?: string;
      guardianCommentEnabled?: boolean;
      issueDateBn?: string;
      updatedBy?: string;
    }): Promise<StudentFinalMeritSlip> => {
      const slipId = buildFinalMeritSlipId(params.studentId, params.academicYear);
      const existing = latestStateRef.current.finalMeritSlips[slipId];
      if (
        isActiveSessionTeacherReadOnly() ||
        isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
      ) {
        return (
          existing || {
            id: slipId,
            studentId: params.studentId,
            classId: params.classId,
            academicYear: params.academicYear,
            updatedAt: new Date().toISOString(),
          }
        );
      }
      const nowIso = new Date().toISOString();
      const actorName = params.updatedBy?.trim() || getActiveActorDisplayName();

      const mergedPrepExams: PrepExamMarks | undefined = params.prepExams
        ? {
            ...(existing?.prepExams || {}),
            ...params.prepExams,
            updatedAt: nowIso,
          }
        : existing?.prepExams;

      const nextSlip: StudentFinalMeritSlip = {
        ...(existing || {}),
        id: slipId,
        studentId: params.studentId,
        classId: params.classId,
        ...(params.section !== undefined ? { section: params.section } : {}),
        academicYear: params.academicYear,
        ...(params.sem1TotalOverride !== undefined
          ? { sem1TotalOverride: params.sem1TotalOverride }
          : {}),
        ...(params.sem2TotalOverride !== undefined
          ? { sem2TotalOverride: params.sem2TotalOverride }
          : {}),
        ...(params.sem3TotalOverride !== undefined
          ? { sem3TotalOverride: params.sem3TotalOverride }
          : {}),
        ...(mergedPrepExams ? { prepExams: mergedPrepExams } : {}),
        ...(params.meritPositionOverride !== undefined
          ? { meritPositionOverride: params.meritPositionOverride }
          : {}),
        ...(params.nextClassNameBn !== undefined
          ? { nextClassNameBn: params.nextClassNameBn }
          : {}),
        ...(params.nextRollOverride !== undefined
          ? { nextRollOverride: params.nextRollOverride }
          : {}),
        ...(params.teacherComment !== undefined
          ? {
              teacherComment: params.teacherComment,
              teacherCommentUpdatedAt: nowIso,
              teacherCommentUpdatedBy: actorName,
            }
          : {}),
        guardianCommentEnabled:
          params.guardianCommentEnabled !== undefined
            ? Boolean(params.guardianCommentEnabled)
            : Boolean(existing?.guardianCommentEnabled),
        ...(params.guardianCommentEnabled !== undefined
          ? {
              guardianCommentEnabledAt: nowIso,
              guardianCommentEnabledBy: actorName,
            }
          : {}),
        ...(params.issueDateBn !== undefined ? { issueDateBn: params.issueDateBn } : {}),
        updatedBy: actorName,
        updatedAt: nowIso,
      };

      const merged = mergeFinalMeritSlip(existing, nextSlip);

      setFinalMeritSlips((prev) => ({
        ...prev,
        [slipId]: mergeFinalMeritSlip(prev[slipId], merged),
      }));

      broadcastFinalMeritSlipsLocally({ [slipId]: merged });

      const headers = {
        'Content-Type': 'application/json',
        ...getStaffOrOfficialAuthHeaders(),
      };
      await safeFetchJson('/api/final-merit-slips/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          slips: [merged],
          actorRole: 'staff',
          updatedBy: actorName,
        }),
      }).catch(() => {});

      if (cloudUser?.emailVerified) {
        const studentObj = latestStateRef.current.students.find((s) => s.id === params.studentId);
        void upsertFinalMeritSlipInFirestore(
          merged,
          studentObj,
          cloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }

      return merged;
    },
    [broadcastFinalMeritSlipsLocally, cloudUser]
  );

  const saveBatchFinalMeritSlips = useCallback(
    async (
      items: Array<{
        studentId: string;
        classId: string;
        section?: string;
        academicYear: string;
        sem1TotalOverride?: number | null;
        sem2TotalOverride?: number | null;
        sem3TotalOverride?: number | null;
        prepExams?: PrepExamMarks;
        teacherComment?: string;
        updatedBy?: string;
      }>
    ): Promise<number> => {
      if (
        isActiveSessionTeacherReadOnly() ||
        isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
      ) {
        return 0;
      }
      if (!Array.isArray(items) || items.length === 0) return 0;
      const nowIso = new Date().toISOString();
      const updatedMap: Record<string, StudentFinalMeritSlip> = {};
      let firstActor = getActiveActorDisplayName();

      for (const params of items) {
        if (!params.studentId || !params.classId) continue;
        const actorName = params.updatedBy?.trim() || firstActor;
        firstActor = actorName;
        const slipId = buildFinalMeritSlipId(params.studentId, params.academicYear);
        const existing = latestStateRef.current.finalMeritSlips[slipId];

        const mergedPrepExams: PrepExamMarks | undefined = params.prepExams
          ? {
              ...(existing?.prepExams || {}),
              ...params.prepExams,
              updatedAt: nowIso,
            }
          : existing?.prepExams;

        const nextSlip: StudentFinalMeritSlip = {
          ...(existing || {}),
          id: slipId,
          studentId: params.studentId,
          classId: params.classId,
          ...(params.section !== undefined ? { section: params.section } : {}),
          academicYear: params.academicYear,
          ...(params.sem1TotalOverride !== undefined
            ? { sem1TotalOverride: params.sem1TotalOverride }
            : {}),
          ...(params.sem2TotalOverride !== undefined
            ? { sem2TotalOverride: params.sem2TotalOverride }
            : {}),
          ...(params.sem3TotalOverride !== undefined
            ? { sem3TotalOverride: params.sem3TotalOverride }
            : {}),
          ...(mergedPrepExams ? { prepExams: mergedPrepExams } : {}),
          ...(params.teacherComment !== undefined
            ? {
                teacherComment: params.teacherComment,
                teacherCommentUpdatedAt: nowIso,
                teacherCommentUpdatedBy: actorName,
              }
            : {}),
          ...(existing?.guardianCommentEnabled !== undefined
            ? { guardianCommentEnabled: Boolean(existing.guardianCommentEnabled) }
            : {}),
          updatedBy: actorName,
          updatedAt: nowIso,
        };
        updatedMap[slipId] = mergeFinalMeritSlip(existing, nextSlip);
      }

      const slipList = Object.values(updatedMap);
      if (slipList.length === 0) return 0;

      setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, updatedMap));
      broadcastFinalMeritSlipsLocally(updatedMap);

      const headers = {
        'Content-Type': 'application/json',
        ...getStaffOrOfficialAuthHeaders(),
      };
      const res = await safeFetchJson('/api/final-merit-slips/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          slips: slipList,
          actorRole: 'staff',
          updatedBy: firstActor,
        }),
      });

      let cloudSyncedOnStatic = false;
      if (
        cloudUser?.emailVerified &&
        cloudStaffAccessRef.current.canApproveOrWrite &&
        !isFirestoreWriteQuotaExhausted()
      ) {
        const fsRes = await upsertFinalMeritSlipsBatchInFirestore(
          slipList,
          latestStateRef.current.students,
          cloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => ({ ok: false }));
        cloudSyncedOnStatic = Boolean(fsRes.ok);
      }

      if (res.authRedirected) {
        setMarksSyncFailureKind('auth_redirect');
        setMarksSyncStatus('error');
        setMarksSyncError(
          'ব্রাউজার সেশন নবায়ন প্রয়োজন — "সেশন রিফ্রেশ ও সিঙ্ক" বাটনে চাপুন বা পেজ রিলোড দিন।'
        );
      } else if (!res.reachable || !res.ok) {
        if (res.staticHostNoBackend && cloudSyncedOnStatic) {
          setMarksSyncFailureKind(null);
          setMarksSyncError(null);
          setMarksSyncStatus('synced');
          setLastMarksSyncedAt(
            new Date().toLocaleTimeString('bn-BD', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
        } else {
          const failureKind =
            res.status === 401
              ? 'auth_token'
              : res.staticHostNoBackend
              ? 'static_no_cloud'
              : res.reachable
              ? 'server'
              : 'network';
          setMarksSyncFailureKind(failureKind);
          setMarksSyncStatus('error');
          setMarksSyncError(
            res.status === 401
              ? res.data?.message || 'লগইন সেশন যাচাই হয়নি — পুনরায় লগইন করে আবার সেভ করুন।'
              : res.data?.message || 'সার্ভারে বার্ষিক হাজিরা/মেধা স্লিপ সেভ করা যায়নি।'
          );
        }
      } else {
        setMarksSyncFailureKind(null);
        setMarksSyncError(null);
        setMarksSyncStatus('synced');
        setLastMarksSyncedAt(
          new Date().toLocaleTimeString('bn-BD', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      }

      return slipList.length;
    },
    [broadcastFinalMeritSlipsLocally, cloudUser]
  );

  const bulkToggleGuardianCommentForClass = useCallback(
    async (params: {
      classId: string;
      section?: string;
      academicYear: string;
      enabled: boolean;
      updatedBy?: string;
    }): Promise<number> => {
      if (
        isActiveSessionTeacherReadOnly() ||
        isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
      ) {
        return 0;
      }
      const nowIso = new Date().toISOString();
      const actorName = params.updatedBy?.trim() || getActiveActorDisplayName();
      const classStudents = latestStateRef.current.students.filter(
        (s) =>
          s.classId === params.classId &&
          (!params.section || params.section === 'all' || s.section === params.section) &&
          (!s.academicYear || s.academicYear === params.academicYear)
      );
      if (classStudents.length === 0) return 0;

      const updatedMap: Record<string, StudentFinalMeritSlip> = {};
      for (const stu of classStudents) {
        const slipId = buildFinalMeritSlipId(stu.id, params.academicYear);
        const existing = latestStateRef.current.finalMeritSlips[slipId];
        const nextSlip: StudentFinalMeritSlip = {
          ...(existing || {}),
          id: slipId,
          studentId: stu.id,
          classId: params.classId,
          ...(stu.section ? { section: stu.section } : {}),
          academicYear: params.academicYear,
          guardianCommentEnabled: Boolean(params.enabled),
          guardianCommentEnabledAt: nowIso,
          guardianCommentEnabledBy: actorName,
          updatedBy: actorName,
          updatedAt: nowIso,
        };
        updatedMap[slipId] = mergeFinalMeritSlip(existing, nextSlip);
      }

      setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, updatedMap));
      broadcastFinalMeritSlipsLocally(updatedMap);

      const slipList = Object.values(updatedMap);
      const headers = {
        'Content-Type': 'application/json',
        ...getStaffOrOfficialAuthHeaders(),
      };
      await safeFetchJson('/api/final-merit-slips/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          slips: slipList,
          actorRole: 'staff',
          updatedBy: actorName,
        }),
      }).catch(() => {});

      if (
        cloudUser?.emailVerified &&
        cloudStaffAccessRef.current.canApproveOrWrite &&
        !isFirestoreWriteQuotaExhausted()
      ) {
        void upsertFinalMeritSlipsBatchInFirestore(
          slipList,
          classStudents,
          cloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }

      return slipList.length;
    },
    [broadcastFinalMeritSlipsLocally, cloudUser]
  );

  const submitGuardianFinalMeritComment = useCallback(
    async (params: {
      studentId: string;
      classId: string;
      section?: string;
      academicYear: string;
      guardianComment: string;
      guardianCommentBy?: string;
      guardianSignatureUrl?: string;
    }): Promise<{ ok: boolean; message: string; slip?: StudentFinalMeritSlip }> => {
      const slipId = buildFinalMeritSlipId(params.studentId, params.academicYear);
      const existing = latestStateRef.current.finalMeritSlips[slipId];
      if (!existing?.guardianCommentEnabled) {
        return {
          ok: false,
          message: 'শ্রেণি শিক্ষক এখনো অভিভাবকের মন্তব্যের ঘর সক্রিয় করেননি।',
        };
      }
      const cleanComment = (params.guardianComment || '').trim().slice(0, 600);
      const cleanSig =
        typeof params.guardianSignatureUrl === 'string' && params.guardianSignatureUrl.trim()
          ? params.guardianSignatureUrl.trim()
          : '';
      if (!cleanComment && !cleanSig) {
        return {
          ok: false,
          message: 'অনুগ্রহ করে অভিভাবকের মন্তব্য লিখুন অথবা আঙুল দিয়ে স্বাক্ষর করুন।',
        };
      }

      const nowIso = new Date().toISOString();
      const actorName = (params.guardianCommentBy || 'অভিভাবক').trim().slice(0, 160);
      const nextSlip: StudentFinalMeritSlip = {
        ...existing,
        id: slipId,
        studentId: params.studentId,
        classId: params.classId || existing.classId,
        ...(params.section ? { section: params.section } : {}),
        academicYear: params.academicYear,
        guardianCommentEnabled: true,
        guardianComment: cleanComment || existing.guardianComment || '',
        ...(params.guardianSignatureUrl !== undefined
          ? { guardianSignatureUrl: cleanSig }
          : {}),
        guardianCommentAt: nowIso,
        guardianCommentBy: actorName,
        updatedAt: nowIso,
      };

      setFinalMeritSlips((prev) => ({
        ...prev,
        [slipId]: mergeFinalMeritSlip(prev[slipId], nextSlip),
      }));

      broadcastFinalMeritSlipsLocally({ [slipId]: nextSlip });

      await safeFetchJson('/api/final-merit-slips/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slips: [nextSlip],
          actorRole: 'guardian',
          updatedBy: actorName,
        }),
      }).catch(() => {});

      if (cloudUser?.emailVerified) {
        void updateGuardianMeritCommentInFirestore(
          slipId,
          nextSlip.guardianComment || '',
          actorName,
          cloudUser,
          params.guardianSignatureUrl !== undefined ? cleanSig : undefined
        ).catch(() => {});
      }

      return {
        ok: true,
        message: cleanSig
          ? 'অভিভাবকের মন্তব্য ও স্বাক্ষর সফলভাবে সংরক্ষিত হয়েছে ও শ্রেণি শিক্ষকের নিকট পৌঁছে গেছে।'
          : 'অভিভাবকের মন্তব্য সফলভাবে সংরক্ষিত হয়েছে ও শ্রেণি শিক্ষকের নিকট পৌঁছে গেছে।',
        slip: nextSlip,
      };
    },
    [broadcastFinalMeritSlipsLocally, cloudUser]
  );

  const pushStudentTrackingAction = useCallback(
    async (actionPayload: {
      dailyEntry?: StudentDailyTrackingEntry;
      event?: StudentTrackingEvent;
      profile?: StudentDevelopmentProfile;
      handwritingAssessment?: StudentHandwritingAssessment;
      studentId?: string;
    }): Promise<{ ok: boolean; cloudSynced: boolean; serverSynced: boolean; error?: string }> => {
      // Classroom 4-point daily checklist stays unlocked even during Teacher Read-Only or Developer Confirm Lock
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'student_tracking:updated',
            ...actionPayload,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore BroadcastChannel error
      }

      let serverSynced = false;
      try {
        const res = await safeFetchJson('/api/student-tracking/action', {
          method: 'POST',
          headers: getStaffOrOfficialAuthHeaders(),
          body: JSON.stringify(actionPayload),
        });
        serverSynced = Boolean(res && (res as { ok?: boolean }).ok !== false);
      } catch {
        serverSynced = false;
      }

      const activeCloudUser = cloudUserRef.current;
      let cloudSynced = false;
      let cloudError: string | undefined;

      if (!activeCloudUser?.emailVerified) {
        cloudError = 'ক্লাউড সিঙ্কের জন্য অনুমোদিত Google (Gmail) অ্যাকাউন্টে সাইন ইন করুন।';
      } else if (isFirestoreWriteQuotaExhausted()) {
        cloudError = 'Firebase দৈনিক কোটা সাময়িকভাবে পূর্ণ — লোকাল ডিভাইসে সংরক্ষিত হয়েছে।';
      } else {
        const targetStudentId =
          actionPayload.studentId ||
          actionPayload.dailyEntry?.studentId ||
          actionPayload.profile?.studentId ||
          actionPayload.event?.studentId;
        const stuHint = targetStudentId
          ? latestStateRef.current.students.find((s) => s.id === targetStudentId) || null
          : null;
        const schoolInfoSnap = latestStateRef.current.schoolInfo;

        const tasks: Array<Promise<{ ok: boolean; error?: string }>> = [];
        if (actionPayload.dailyEntry) {
          tasks.push(
            upsertStudentDailyTrackerToFirestore(
              actionPayload.dailyEntry,
              activeCloudUser,
              schoolInfoSnap,
              stuHint
            )
          );
        }
        if (actionPayload.profile) {
          tasks.push(
            upsertStudentDevelopmentProfileToFirestore(
              actionPayload.profile,
              activeCloudUser,
              schoolInfoSnap,
              stuHint
            )
          );
        }
        if (actionPayload.event) {
          tasks.push(
            createStudentTrackingEventInFirestore(
              actionPayload.event,
              activeCloudUser,
              schoolInfoSnap,
              stuHint
            )
          );
        }

        if (tasks.length > 0) {
          const results = await Promise.all(
            tasks.map((p) =>
              p.catch((err: any) => ({
                ok: false,
                error: err?.message || 'ক্লাউড সিঙ্ক ব্যর্থ হয়েছে।',
              }))
            )
          );
          const failed = results.find((r) => !r.ok);
          cloudSynced = results.every((r) => r.ok);
          if (failed) {
            cloudError = failed.error || 'ক্লাউডে সংরক্ষণ করা যায়নি।';
          }
        }
      }

      return {
        ok: true,
        cloudSynced,
        serverSynced,
        ...(cloudError ? { error: cloudError } : {}),
      };
    },
    []
  );

  const updateStudentDailyTracking = useCallback(
    async (params: {
      date: string;
      studentId: string;
      classId: string;
      section?: string;
      patch: Partial<StudentDailyTrackingEntry>;
      eventType?: StudentTrackingEventType;
      eventSummaryBn?: string;
      teacherId?: string;
      teacherNameBn: string;
      subjectNameBn?: string;
      noteBn?: string;
      syncHandwriting?: HandwritingGradeStatus | null;
      autoTarget?: StudentTargetAreaKey | null;
      autoResolveTarget?: StudentTargetAreaKey | null;
    }) => {
      // Intentionally unlocked for classroom teachers even under global read-only / Developer confirm lock
      const nowIso = new Date().toISOString();
      const key = `${params.date}__${params.studentId}`;
      const existingDaily = latestStateRef.current.studentDailyTrackers[key];
      const nextDaily: StudentDailyTrackingEntry = {
        ...(existingDaily || {}),
        key,
        date: params.date,
        studentId: params.studentId,
        classId: params.classId,
        ...(params.section ? { section: params.section } : existingDaily?.section ? { section: existingDaily.section } : {}),
        ...params.patch,
        teacherId: params.teacherId || existingDaily?.teacherId,
        teacherNameBn: params.teacherNameBn || existingDaily?.teacherNameBn,
        ...(params.subjectNameBn !== undefined ? { subjectNameBn: params.subjectNameBn } : {}),
        ...(params.noteBn !== undefined ? { noteBn: params.noteBn } : {}),
        updatedAt: nowIso,
      };

      setStudentDailyTrackers((prev) => ({
        ...prev,
        [key]: nextDaily,
      }));

      let nextEvent: StudentTrackingEvent | undefined;
      if (params.eventType && params.eventSummaryBn) {
        nextEvent = {
          id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          date: params.date,
          studentId: params.studentId,
          classId: params.classId,
          ...(params.section ? { section: params.section } : {}),
          eventType: params.eventType,
          summaryBn: params.eventSummaryBn,
          ...(params.subjectNameBn ? { subjectNameBn: params.subjectNameBn } : {}),
          ...(params.noteBn ? { noteBn: params.noteBn } : {}),
          ...(params.teacherId ? { teacherId: params.teacherId } : {}),
          teacherNameBn: params.teacherNameBn,
          createdAt: nowIso,
        };
        setStudentTrackingEvents((prev) => [nextEvent!, ...prev].slice(0, 2500));
      }

      let nextHandwriting: StudentHandwritingAssessment | undefined;
      if (params.syncHandwriting) {
        const existingHw = latestStateRef.current.handwritingAssessments[params.studentId];
        const scoreMap: Record<HandwritingGradeStatus, number> = {
          below_standard: 4,
          needs_improvement: 5.5,
          satisfactory: 7.5,
          excellent: 9.5,
        };
        nextHandwriting = {
          studentId: params.studentId,
          status: params.syncHandwriting,
          scoreOutOf10: scoreMap[params.syncHandwriting],
          noteBn:
            params.noteBn ||
            existingHw?.noteBn ||
            (params.syncHandwriting === 'below_standard'
              ? 'শ্রেণিশিক্ষক কর্তৃক হাতের লেখা টার্গেট নির্ধারিত'
              : params.syncHandwriting === 'needs_improvement'
              ? 'হাতের লেখায় নিয়মিত চর্চা প্রয়োজন'
              : 'হাতের লেখা মানসম্মত'),
          assessedBy: params.teacherNameBn,
          updatedAt: nowIso,
        };
        setHandwritingAssessments((prev) => ({
          ...prev,
          [params.studentId]: nextHandwriting!,
        }));
      }

      const jadurTouched =
        params.patch.jadurKagojMissed !== undefined ||
        params.patch.jadurKagojBrought !== undefined ||
        params.patch.jadurKagojCompleted !== undefined;

      let nextProfile: StudentDevelopmentProfile | undefined;
      if (
        jadurTouched ||
        params.autoTarget ||
        params.autoResolveTarget ||
        params.patch.positivePrep === true ||
        params.syncHandwriting
      ) {
        const existingProf = latestStateRef.current.studentDevelopmentProfiles[params.studentId];
        const scales: StudentDevelopmentScales = {
          ...DEFAULT_DEVELOPMENT_SCALES,
          ...(existingProf?.scales || {}),
        };
        const targets = { ...(existingProf?.targets || {}) };

        if (jadurTouched) {
          const allStudentEntries: StudentDailyTrackingEntry[] = [];
          const mergedMap: Record<string, StudentDailyTrackingEntry> = {
            ...latestStateRef.current.studentDailyTrackers,
            [key]: nextDaily,
          };
          Object.values(mergedMap).forEach((entry) => {
            if (entry && entry.studentId === params.studentId) {
              allStudentEntries.push(entry);
            }
          });
          let broughtCount = 0;
          let completedCount = 0;
          let missedCount = 0;
          const timeline: Array<{ date: string; state: 'brought' | 'missed' }> = [];
          allStudentEntries.forEach((e) => {
            if (e.jadurKagojBrought) {
              broughtCount += 1;
              timeline.push({ date: e.date, state: 'brought' });
            } else if (e.jadurKagojMissed) {
              missedCount += 1;
              timeline.push({ date: e.date, state: 'missed' });
            }
            if (e.jadurKagojCompleted) completedCount += 1;
          });
          timeline.sort((a, b) => b.date.localeCompare(a.date));
          let consecutiveMissed = 0;
          for (const row of timeline) {
            if (row.state === 'missed') consecutiveMissed += 1;
            else break;
          }
          const latestWasMissed = Boolean(nextDaily.jadurKagojMissed && !nextDaily.jadurKagojBrought);
          scales.jadurKagoj = computeJadurKagojScaleFromStats({
            broughtCount,
            completedCount,
            missedCount,
            consecutiveMissed,
            latestWasMissed,
          });

          if (latestWasMissed) {
            const prevTarget = targets.jadur_kagoj;
            const namesSet = new Set(prevTarget?.flaggedByNames || []);
            if (params.teacherNameBn) namesSet.add(params.teacherNameBn);
            const idsSet = new Set(prevTarget?.flaggedByIds || []);
            if (params.teacherId) idsSet.add(params.teacherId);
            targets.jadur_kagoj = {
              area: 'jadur_kagoj',
              active: true,
              flaggedByIds: Array.from(idsSet),
              flaggedByNames: Array.from(namesSet),
              noteBn:
                params.noteBn ||
                `${params.date} তারিখে যাদুর কাগজ জমা দেয়নি (মোট না আনা: ${missedCount} দিন) — অন্যান্য বই-খাতার সাথে প্রতিদিন আনা বাধ্যতামূলক।`,
              flaggedAt: prevTarget?.active ? prevTarget.flaggedAt : nowIso,
            };
          } else if (
            nextDaily.jadurKagojBrought &&
            missedCount === 0 &&
            targets.jadur_kagoj?.active
          ) {
            targets.jadur_kagoj = {
              ...targets.jadur_kagoj,
              active: false,
              resolvedAt: nowIso,
              resolvedByNameBn: params.teacherNameBn,
            };
          }
        }

        if (params.autoTarget) {
          const prevTarget = targets[params.autoTarget];
          const namesSet = new Set(prevTarget?.flaggedByNames || []);
          if (params.teacherNameBn) namesSet.add(params.teacherNameBn);
          const idsSet = new Set(prevTarget?.flaggedByIds || []);
          if (params.teacherId) idsSet.add(params.teacherId);
          targets[params.autoTarget] = {
            area: params.autoTarget,
            active: true,
            flaggedByIds: Array.from(idsSet),
            flaggedByNames: Array.from(namesSet),
            noteBn: params.noteBn || prevTarget?.noteBn || TARGET_AREA_META[params.autoTarget].teacherActionBn,
            flaggedAt: prevTarget?.active ? prevTarget.flaggedAt : nowIso,
          };
          if (params.autoTarget === 'handwriting') scales.handwriting = Math.min(scales.handwriting, 2);
          if (params.autoTarget === 'lesson_gap') scales.lessonPrep = Math.min(scales.lessonPrep, 2);
          if (params.autoTarget === 'homework') scales.homework = Math.min(scales.homework, 2);
          if (params.autoTarget === 'jadur_kagoj') scales.jadurKagoj = Math.min(scales.jadurKagoj, 2);
        }

        if (params.autoResolveTarget && targets[params.autoResolveTarget]) {
          targets[params.autoResolveTarget] = {
            ...targets[params.autoResolveTarget]!,
            active: false,
            resolvedAt: nowIso,
            resolvedByNameBn: params.teacherNameBn,
          };
          if (params.autoResolveTarget === 'handwriting') scales.handwriting = Math.max(scales.handwriting, 4);
          if (params.autoResolveTarget === 'lesson_gap') scales.lessonPrep = Math.max(scales.lessonPrep, 4);
          if (params.autoResolveTarget === 'homework') scales.homework = Math.max(scales.homework, 4);
          if (params.autoResolveTarget === 'jadur_kagoj') scales.jadurKagoj = Math.max(scales.jadurKagoj, 4);
        }

        if (params.syncHandwriting === 'satisfactory' || params.syncHandwriting === 'excellent') {
          scales.handwriting = params.syncHandwriting === 'excellent' ? 5 : 4;
        }

        nextProfile = {
          studentId: params.studentId,
          scales,
          targets,
          positiveHighlightCount:
            (existingProf?.positiveHighlightCount || 0) + (params.patch.positivePrep === true ? 1 : 0),
          lastPositiveNoteBn:
            params.patch.positivePrep === true
              ? params.noteBn || 'শ্রেণিতে চমৎকার পাঠ প্রস্তুতি দেখিয়েছে'
              : existingProf?.lastPositiveNoteBn,
          lastPositiveBy:
            params.patch.positivePrep === true ? params.teacherNameBn : existingProf?.lastPositiveBy,
          lastPositiveAt:
            params.patch.positivePrep === true ? nowIso : existingProf?.lastPositiveAt,
          teacherGoalNoteBn: existingProf?.teacherGoalNoteBn,
          updatedBy: params.teacherNameBn,
          updatedAt: nowIso,
        };
        setStudentDevelopmentProfiles((prev) => ({
          ...prev,
          [params.studentId]: nextProfile!,
        }));
      }

      return await pushStudentTrackingAction({
        dailyEntry: nextDaily,
        event: nextEvent,
        profile: nextProfile,
        handwritingAssessment: nextHandwriting,
        studentId: params.studentId,
      });
    },
    [pushStudentTrackingAction]
  );

  const updateStudentDevelopmentScales = useCallback(
    async (params: {
      studentId: string;
      classId: string;
      scales: StudentDevelopmentScales;
      teacherGoalNoteBn?: string;
      teacherId?: string;
      teacherNameBn: string;
    }) => {
      const nowIso = new Date().toISOString();
      const existingProf = latestStateRef.current.studentDevelopmentProfiles[params.studentId];
      const clampedScales: StudentDevelopmentScales = {
        lessonPrep: clampScale(params.scales.lessonPrep),
        handwriting: clampScale(params.scales.handwriting),
        readingLetter: clampScale(
          params.scales.readingLetter ?? existingProf?.scales?.readingLetter ?? 3
        ),
        homework: clampScale(params.scales.homework),
        jadurKagoj: clampScale(params.scales.jadurKagoj),
        focusBehavior: clampScale(params.scales.focusBehavior),
      };
      const nextProfile: StudentDevelopmentProfile = {
        studentId: params.studentId,
        scales: clampedScales,
        targets: existingProf?.targets || {},
        positiveHighlightCount: existingProf?.positiveHighlightCount || 0,
        lastPositiveNoteBn: existingProf?.lastPositiveNoteBn,
        lastPositiveBy: existingProf?.lastPositiveBy,
        lastPositiveAt: existingProf?.lastPositiveAt,
        teacherGoalNoteBn:
          params.teacherGoalNoteBn !== undefined
            ? params.teacherGoalNoteBn
            : existingProf?.teacherGoalNoteBn,
        updatedBy: params.teacherNameBn,
        updatedAt: nowIso,
      };
      setStudentDevelopmentProfiles((prev) => ({
        ...prev,
        [params.studentId]: nextProfile,
      }));

      const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      const nextEvent: StudentTrackingEvent = {
        id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: todayStr,
        studentId: params.studentId,
        classId: params.classId,
        eventType: 'scale_updated',
        summaryBn: 'দক্ষতা স্কেল (হাতের লেখা, রিডিং, শিষ্টাচারসহ) হালনাগাদ হয়েছে',
        noteBn: params.teacherGoalNoteBn,
        teacherId: params.teacherId,
        teacherNameBn: params.teacherNameBn,
        createdAt: nowIso,
      };
      setStudentTrackingEvents((prev) => [nextEvent, ...prev].slice(0, 2500));

      return await pushStudentTrackingAction({
        profile: nextProfile,
        event: nextEvent,
        studentId: params.studentId,
      });
    },
    [pushStudentTrackingAction]
  );

  const toggleStudentTargetFlag = useCallback(
    async (params: {
      studentId: string;
      classId: string;
      area: StudentTargetAreaKey;
      active: boolean;
      noteBn?: string;
      teacherId?: string;
      teacherNameBn: string;
    }) => {
      const nowIso = new Date().toISOString();
      const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      const existingProf = latestStateRef.current.studentDevelopmentProfiles[params.studentId];
      const scales: StudentDevelopmentScales = {
        ...DEFAULT_DEVELOPMENT_SCALES,
        ...(existingProf?.scales || {}),
      };
      const targets = { ...(existingProf?.targets || {}) };
      const prevFlag = targets[params.area];

      if (params.active) {
        const namesSet = new Set(prevFlag?.flaggedByNames || []);
        if (params.teacherNameBn) namesSet.add(params.teacherNameBn);
        const idsSet = new Set(prevFlag?.flaggedByIds || []);
        if (params.teacherId) idsSet.add(params.teacherId);
        targets[params.area] = {
          area: params.area,
          active: true,
          flaggedByIds: Array.from(idsSet),
          flaggedByNames: Array.from(namesSet),
          noteBn: params.noteBn || prevFlag?.noteBn || TARGET_AREA_META[params.area].teacherActionBn,
          flaggedAt: prevFlag?.active ? prevFlag.flaggedAt : nowIso,
        };
      } else {
        targets[params.area] = {
          area: params.area,
          active: false,
          flaggedByIds: prevFlag?.flaggedByIds || [],
          flaggedByNames: prevFlag?.flaggedByNames || [],
          noteBn: params.noteBn || prevFlag?.noteBn,
          flaggedAt: prevFlag?.flaggedAt || nowIso,
          resolvedAt: nowIso,
          resolvedByNameBn: params.teacherNameBn,
        };
      }

      const nextProfile: StudentDevelopmentProfile = {
        studentId: params.studentId,
        scales,
        targets,
        positiveHighlightCount: existingProf?.positiveHighlightCount || 0,
        lastPositiveNoteBn: existingProf?.lastPositiveNoteBn,
        lastPositiveBy: existingProf?.lastPositiveBy,
        lastPositiveAt: existingProf?.lastPositiveAt,
        teacherGoalNoteBn: existingProf?.teacherGoalNoteBn,
        updatedBy: params.teacherNameBn,
        updatedAt: nowIso,
      };
      setStudentDevelopmentProfiles((prev) => ({
        ...prev,
        [params.studentId]: nextProfile,
      }));

      let nextHandwriting: StudentHandwritingAssessment | undefined;
      if (params.area === 'handwriting') {
        nextHandwriting = {
          studentId: params.studentId,
          status: params.active ? 'below_standard' : 'satisfactory',
          scoreOutOf10: params.active ? 4 : 8,
          noteBn:
            params.noteBn ||
            (params.active
              ? 'হাতের লেখা টার্গেট গ্রুপে যুক্ত হয়েছে'
              : 'হাতের লেখার উন্নতি সম্পন্ন ও মান-উত্তীর্ণ'),
          assessedBy: params.teacherNameBn,
          updatedAt: nowIso,
        };
        setHandwritingAssessments((prev) => ({
          ...prev,
          [params.studentId]: nextHandwriting!,
        }));
      }

      const meta = TARGET_AREA_META[params.area];
      const nextEvent: StudentTrackingEvent = {
        id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: todayStr,
        studentId: params.studentId,
        classId: params.classId,
        eventType: params.active ? 'target_added' : 'target_resolved',
        summaryBn: params.active
          ? `${meta.labelBn} নির্ধারিত হয়েছে`
          : `${meta.labelBn} সম্পন্ন ও উন্নতি নিশ্চিত হয়েছে ✓`,
        noteBn: params.noteBn,
        teacherId: params.teacherId,
        teacherNameBn: params.teacherNameBn,
        createdAt: nowIso,
      };
      setStudentTrackingEvents((prev) => [nextEvent, ...prev].slice(0, 2500));

      return await pushStudentTrackingAction({
        profile: nextProfile,
        event: nextEvent,
        handwritingAssessment: nextHandwriting,
        studentId: params.studentId,
      });
    },
    [pushStudentTrackingAction]
  );

  const applyDailyDiaryEventFromServer = useCallback(
    (payload: {
      action: 'saved' | 'deleted';
      diary?: DailyClassDiaryEntry | null;
      diaryId?: string;
    }) => {
      if (!payload) return;
      if (payload.action === 'deleted') {
        const delId = payload.diaryId || payload.diary?.id;
        if (!delId) return;
        deletedDailyDiaryIdsRef.current.add(delId);
        suppressNextAutoPushRef.current = true;
        setDailyDiaries((prev) => {
          if (!prev[delId]) return prev;
          const next = { ...prev };
          delete next[delId];
          return next;
        });
        return;
      }
      if (payload.diary?.id) {
        deletedDailyDiaryIdsRef.current.delete(payload.diary.id);
        suppressNextAutoPushRef.current = true;
        setDailyDiaries((prev) => {
          const existing = prev[payload.diary!.id];
          const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
          const incomingMs = payload.diary?.updatedAt ? Date.parse(payload.diary.updatedAt) || 0 : 0;
          if (existing && existingMs > incomingMs) return prev;
          return {
            ...prev,
            [payload.diary!.id]: payload.diary!,
          };
        });
      }
    },
    []
  );

  const applySchoolInfoPatchFromServer = useCallback((patch: Partial<SchoolInfo>) => {
    if (!patch || typeof patch !== 'object') return;
    suppressNextAutoPushRef.current = true;
    skipNextCloudConfigPushRef.current = true;
    setSchoolInfo((prev) => {
      const next = { ...prev, ...patch };
      if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
      try {
        localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const saveDailyClassDiary = useCallback(
    async (params: {
      id?: string;
      date: string;
      academicYear: string;
      classId: string;
      section?: string;
      subjects: DailyClassDiarySubjectEntry[];
      generalNoteBn?: string;
      teacherId?: string;
      teacherNameBn: string;
    }): Promise<{ ok: boolean; diary?: DailyClassDiaryEntry; message?: string }> => {
      const cleanDate = (params.date || '').trim();
      const cleanClassId = (params.classId || '').trim();
      const cleanSection = (params.section || '').trim();
      if (!cleanDate || !cleanClassId) {
        return { ok: false, message: 'তারিখ ও শ্রেণি নির্বাচন করুন।' };
      }
      const nowIso = new Date().toISOString();
      const diaryId =
        (params.id || '').trim() ||
        `${cleanDate}__${cleanClassId}__${cleanSection || 'all'}`;
      const existing = latestStateRef.current.dailyDiaries[diaryId];
      const normalizedSubjects: DailyClassDiarySubjectEntry[] = (params.subjects || [])
        .filter((s) => s && (s.subjectNameBn || s.classWorkBn || s.homeWorkBn || s.lessonNoteBn))
        .map((s) => ({
          ...(s.subjectId ? { subjectId: s.subjectId } : {}),
          subjectNameBn: (s.subjectNameBn || 'সাধারণ বিষয়').trim(),
          ...(s.classWorkBn !== undefined ? { classWorkBn: s.classWorkBn.trim() } : {}),
          ...(s.homeWorkBn !== undefined ? { homeWorkBn: s.homeWorkBn.trim() } : {}),
          ...(s.lessonNoteBn !== undefined ? { lessonNoteBn: s.lessonNoteBn.trim() } : {}),
        }));

      const nextDiary: DailyClassDiaryEntry = {
        id: diaryId,
        date: cleanDate,
        academicYear: (params.academicYear || '২০২৬').trim(),
        classId: cleanClassId,
        ...(cleanSection ? { section: cleanSection } : {}),
        subjects: normalizedSubjects,
        ...(params.generalNoteBn !== undefined ? { generalNoteBn: params.generalNoteBn.trim() } : {}),
        ...(params.teacherId ? { teacherId: params.teacherId } : {}),
        teacherNameBn: (params.teacherNameBn || getActiveActorDisplayName()).trim(),
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      deletedDailyDiaryIdsRef.current.delete(diaryId);
      setDailyDiaries((prev) => ({
        ...prev,
        [diaryId]: nextDiary,
      }));

      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'daily_diary:updated',
            action: 'saved',
            diary: nextDiary,
            diaryId,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore BroadcastChannel error
      }

      const apiRes = await safeFetchJson('/api/daily-diary/save', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({ diary: nextDiary }),
      });

      const activeCloudUser = cloudUserRef.current;
      let cloudOk = false;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        const fsRes = await upsertDailyDiaryToFirestore(
          nextDiary,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => ({ ok: false }));
        cloudOk = Boolean(fsRes?.ok);
      }

      if (apiRes.reachable && apiRes.ok && apiRes.data?.diary) {
        applyDailyDiaryEventFromServer({ action: 'saved', diary: apiRes.data.diary });
        return {
          ok: true,
          diary: apiRes.data.diary,
          message: 'প্রতিদিনের ডাইরী সফলভাবে সংরক্ষিত ও অভিভাবক ড্যাশবোর্ডে প্রকাশিত হয়েছে।',
        };
      }
      if (apiRes.staticHostNoBackend && cloudOk) {
        return {
          ok: true,
          diary: nextDiary,
          message: 'প্রতিদিনের ডাইরী Google ক্লাউডের মাধ্যমে অভিভাবক ড্যাশবোর্ডে প্রকাশিত হয়েছে।',
        };
      }
      if (apiRes.reachable && !apiRes.ok) {
        return {
          ok: cloudOk,
          diary: nextDiary,
          message:
            apiRes.data?.message ||
            (cloudOk
              ? 'ক্লাউডে সংরক্ষিত হয়েছে।'
              : 'ডাইরী সার্ভারে সংরক্ষণ করা যায়নি — অনুগ্রহ করে পুনরায় চেষ্টা করুন।'),
        };
      }

      return {
        ok: true,
        diary: nextDiary,
        message: 'ডাইরী স্থানীয়ভাবে সংরক্ষিত হয়েছে।',
      };
    },
    [applyDailyDiaryEventFromServer]
  );

  const deleteDailyClassDiary = useCallback(
    async (diaryId: string): Promise<{ ok: boolean; message?: string }> => {
      if (!diaryId) return { ok: false, message: 'ডাইরী আইডি পাওয়া যায়নি।' };
      deletedDailyDiaryIdsRef.current.add(diaryId);
      setDailyDiaries((prev) => {
        const next = { ...prev };
        delete next[diaryId];
        return next;
      });
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'daily_diary:updated',
            action: 'deleted',
            diaryId,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore BroadcastChannel error
      }

      await safeFetchJson('/api/daily-diary/delete', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({ diaryId }),
      }).catch(() => {});

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        await deleteDailyDiaryFromFirestore(diaryId, activeCloudUser).catch(() => {});
      }
      return { ok: true, message: 'ডাইরী মুছে ফেলা হয়েছে।' };
    },
    []
  );

  const toggleDeveloperDataConfirmLock = useCallback(
    async (locked: boolean): Promise<{ ok: boolean; locked: boolean; message: string }> => {
      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();
      const res = await safeFetchJson('/api/developer/confirm-lock', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({ locked: Boolean(locked), updatedBy: actorName }),
      });

      if (res.reachable && !res.ok && !res.staticHostNoBackend) {
        return {
          ok: false,
          locked: Boolean(latestStateRef.current.schoolInfo.developerDataConfirmedLocked),
          message:
            res.data?.message ||
            'শুধুমাত্র ডেভেলপার অ্যাকাউন্ট থেকে তথ্য যাচাই ও Read-Only লক পরিবর্তন করা যাবে।',
        };
      }

      const patch: Partial<SchoolInfo> =
        res.reachable && res.ok && res.data?.schoolInfo
          ? {
              developerDataConfirmedLocked: Boolean(res.data.schoolInfo.developerDataConfirmedLocked),
              developerDataConfirmedAt: res.data.schoolInfo.developerDataConfirmedAt || nowIso,
              developerDataConfirmedBy: res.data.schoolInfo.developerDataConfirmedBy || actorName,
            }
          : {
              developerDataConfirmedLocked: Boolean(locked),
              developerDataConfirmedAt: nowIso,
              developerDataConfirmedBy: actorName,
            };

      applySchoolInfoPatchFromServer(patch);
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'school_info:updated',
            schoolInfoPatch: patch,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore
      }

      const nextSchoolInfo: SchoolInfo = {
        ...latestStateRef.current.schoolInfo,
        ...patch,
      };
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        await Promise.all([
          syncDeveloperConfirmLockToFirestore(Boolean(patch.developerDataConfirmedLocked), activeCloudUser, nextSchoolInfo).catch(() => {}),
          upsertSchoolConfigInFirestore(
            latestStateRef.current.classes,
            latestExamMetaRef.current.examTerms,
            nextSchoolInfo,
            activeCloudUser,
            actorName
          ).catch(() => {}),
        ]);
      }

      return {
        ok: true,
        locked: Boolean(patch.developerDataConfirmedLocked),
        message: patch.developerDataConfirmedLocked
          ? 'সব তথ্য যাচাই ও চূড়ান্ত নিশ্চিত হয়েছে — এখন থেকে ডেভেলপার ছাড়া অন্য সবার জন্য মূল তথ্য Read-Only।'
          : 'ডেভেলপার Read-Only লক খোলা হয়েছে — এখন অনুমোদিতরা তথ্য সম্পাদনা করতে পারবেন।',
      };
    },
    [applySchoolInfoPatchFromServer]
  );

  const applyPulledOperationalSnapshot = useCallback(
    (ops?: Partial<OperationalCloudSnapshot> | null) => {
      if (!ops || typeof ops !== 'object') return;
      let touched = false;
      if (Array.isArray(ops.feeHeads) && ops.feeHeads.length > 0) {
        touched = true;
        setFeeHeads(ops.feeHeads);
      }
      if (Array.isArray(ops.feeInvoices) && ops.feeInvoices.length > 0) {
        touched = true;
        setFeeInvoices(ops.feeInvoices);
      }
      if (Array.isArray(ops.feeReceipts) && ops.feeReceipts.length > 0) {
        touched = true;
        setFeeReceipts(ops.feeReceipts);
      }
      if (Array.isArray(ops.entrepreneurPayouts) && ops.entrepreneurPayouts.length > 0) {
        touched = true;
        setEntrepreneurPayouts(ops.entrepreneurPayouts);
      }
      if (Array.isArray(ops.staffRequisitions) && ops.staffRequisitions.length > 0) {
        touched = true;
        setStaffRequisitions(ops.staffRequisitions);
      }
      if (Array.isArray(ops.calendarEvents) && ops.calendarEvents.length > 0) {
        touched = true;
        setCalendarEvents(ops.calendarEvents);
      }
      if (Array.isArray(ops.examRoutines) && ops.examRoutines.length > 0) {
        touched = true;
        setExamRoutines(ops.examRoutines);
      }
      if (Array.isArray(ops.syllabi) && ops.syllabi.length > 0) {
        touched = true;
        setSyllabi(ops.syllabi);
      }
      if (Array.isArray(ops.notes) && ops.notes.length > 0) {
        touched = true;
        setNotes(ops.notes);
      }
      if (Array.isArray(ops.questionPapers) && ops.questionPapers.length > 0) {
        touched = true;
        setQuestionPapers(ops.questionPapers);
      }
      if (Array.isArray(ops.handwritingAssessments) && ops.handwritingAssessments.length > 0) {
        const hwMap: Record<string, StudentHandwritingAssessment> = {};
        for (const item of ops.handwritingAssessments) {
          if (item && item.studentId) {
            hwMap[item.studentId] = item;
          }
        }
        if (Object.keys(hwMap).length > 0) {
          touched = true;
          setHandwritingAssessments((prev) => ({ ...prev, ...hwMap }));
        }
      }
      if (touched) {
        suppressNextAutoPushRef.current = true;
      }
    },
    []
  );

  const publishSchoolPcDataToCloudAndLock = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
    stats?: {
      studentsPushed: number;
      studentsFailed: number;
      examsWritten: number;
      subsWritten: number;
      slipsWritten: number;
      staffPushed: number;
      attendancePushed: number;
      opsDocsWritten: number;
      prunedCount: number;
    };
  }> => {
    const activeUser = cloudUserRef.current;
    if (!activeUser || !activeUser.emailVerified) {
      return {
        ok: false,
        message:
          'প্রথমে উপরের "ক্লাউড সিঙ্ক চালু" বাটনে ক্লিক করে মূল অ্যাডমিন Google অ্যাকাউন্ট (chorcho2utkosho@gmail.com) দিয়ে সাইন ইন করুন।',
      };
    }

    // Clear stale local quota cooldown so the freshly reset daily Firestore quota can be used
    resetFirestoreWriteQuotaCooldown();
    setCloudSyncError(null);
    setIsCloudPhotoSyncing(true);

    const coreErrors: string[] = [];
    const warnings: string[] = [];
    let studentsPushed = 0;
    let studentsFailed = 0;
    let staffPushed = 0;
    let staffFailed = 0;
    let attendancePushed = 0;
    let attendanceFailed = 0;
    let opsDocsWritten = 0;
    let prunedCount = 0;
    let examsWritten = 0;
    let subsWritten = 0;
    let slipsWritten = 0;

    try {
      const access = await checkCloudStaffAccess(activeUser);
      setCloudStaffAccess(access);
      setCloudPushAuthorized(access.authorized);
      if (!access.isAdmin) {
        return {
          ok: false,
          message: `চূড়ান্ত পুশ ও Read-Only লক শুধুমাত্র মূল অ্যাডমিন অ্যাকাউন্ট (chorcho2utkosho@gmail.com) থেকে করা যাবে। বর্তমানে সাইন ইন করা আছে: ${activeUser.email || 'অজানা'}`,
        };
      }

      const snap = latestStateRef.current;
      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();
      const nextSchoolInfo: SchoolInfo = {
        ...snap.schoolInfo,
        developerDataConfirmedLocked: true,
        developerDataConfirmedAt: nowIso,
        developerDataConfirmedBy: actorName,
      };

      // 1) Push to local school Express server if reachable so server JSON matches School PC
      await pushToServer().catch(() => {});

      // 2) Ensure school document & authorized staff email list (fail fast if school doc cannot be written)
      try {
        await ensureSchoolDocument(activeUser, nextSchoolInfo, { forceCheck: true });
      } catch (err: any) {
        if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
        const reason = err?.message || 'মূল স্কুল ডকুমেন্ট তৈরি/যাচাই করা যায়নি।';
        setCloudSyncError(reason);
        return {
          ok: false,
          message: `ক্লাউড সংযোগ ব্যর্থ হয়েছে: ${reason}`,
        };
      }

      try {
        await syncAuthorizedStaffEmailsToFirestore(
          staffAccountsRef.current,
          activeUser,
          nextSchoolInfo
        );
      } catch (err: any) {
        if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
        warnings.push(`অনুমোদিত ইমেইল তালিকা: ${err?.message || 'ব্যর্থ'}`);
      }

      // 3) Sync authoritative staff list (includes renamed মোঃ খোকন / DL-DIR-07)
      const staffList = Array.isArray(staffAccountsRef.current) ? staffAccountsRef.current : [];
      let firstStaffErr = '';
      if (staffList.length > 0 && !isFirestoreWriteQuotaExhausted()) {
        for (const st of staffList) {
          if (isFirestoreWriteQuotaExhausted()) break;
          try {
            await syncStaffAccountToFirestore(st, activeUser, nextSchoolInfo);
            staffPushed++;
          } catch (err: any) {
            staffFailed++;
            if (isQuotaExhaustedError(err)) markFirestoreWriteQuotaExhausted(err);
            if (!firstStaffErr) firstStaffErr = err?.message || 'স্টাফ আপডেট ব্যর্থ';
          }
        }
        if (staffFailed > 0) {
          warnings.push(`স্টাফ তালিকা (${toBengaliNumber(staffFailed)}টি ব্যর্থ): ${firstStaffErr}`);
        }
      }

      // 4) Deduplicate & push School PC students directly with fresh server read (avoids stale immutable createdAt errors)
      const dedupePushRes = deduplicateStudentsList(snap.students, {
        examRecords: snap.examRecords,
        finalMeritSlips: snap.finalMeritSlips,
        attendanceRecords: snap.attendanceRecords,
      });
      const canonicalStudents = dedupePushRes.deduped;
      if (dedupePushRes.removedIds.length > 0) {
        suppressNextAutoPushRef.current = true;
        setStudents(canonicalStudents);
        idbSet(`${STORAGE_KEY}_students`, canonicalStudents);
      }

      if (canonicalStudents.length > 0 && !isFirestoreWriteQuotaExhausted()) {
        const stuRes = await batchPushStudentsToFirestore(
          canonicalStudents,
          activeUser,
          nextSchoolInfo,
          (done, total) => setCloudPhotoSyncProgress({ done, total }),
          undefined,
          { forceServerRead: true }
        );
        studentsPushed = stuRes.pushedCount;
        studentsFailed = stuRes.failedCount;
        if (stuRes.failedCount > 0 || stuRes.error) {
          coreErrors.push(
            `শিক্ষার্থী (${toBengaliNumber(stuRes.failedCount)}টি ব্যর্থ): ${stuRes.error || 'আপডেট ত্রুটি'}`
          );
        }

        // Remove duplicate cloud student docs that share identity with canonical students and carry no exam marks
        if (stuRes.failedCount === 0 && !isFirestoreWriteQuotaExhausted()) {
          try {
            const canonicalIds = new Set(canonicalStudents.map((s) => s.id));
            const canonicalIdentityKeys = new Set(
              canonicalStudents.map((s) => buildStudentIdentityKey(s)).filter(Boolean)
            );
            const examReferencedIds = new Set(
              Object.values(snap.examRecords || {})
                .filter((r) => r && r.studentId)
                .map((r) => r.studentId)
            );
            const cloudDocs = await pullStudentsFromFirestore(activeUser);
            const duplicateCloudIds = cloudDocs
              .filter((cs) => {
                if (!cs?.id || canonicalIds.has(cs.id) || examReferencedIds.has(cs.id)) return false;
                const key = buildStudentIdentityKey(cs);
                return Boolean(key && canonicalIdentityKeys.has(key));
              })
              .map((cs) => cs.id as string);
            if (duplicateCloudIds.length > 0) {
              await deleteStudentsFromFirestore(duplicateCloudIds, activeUser);
              prunedCount += duplicateCloudIds.length;
            }
          } catch {
            // Non-fatal: client-side dedupe already prevents duplicate rows from showing
          }
        }
      }

      // 5) Overwrite academic records, submissions, and merit slips from School PC snapshot
      const allExamRecords = Object.values(snap.examRecords || {}).filter(
        (r): r is StudentExamRecord => Boolean(r && r.id && r.studentId)
      );
      const allSubs = Object.values(snap.markEntrySubmissions || {}).filter(
        (s): s is MarkEntrySubmission => Boolean(s && s.id && s.examId && s.classId && s.subjectId)
      );
      const allSlips = Object.values(snap.finalMeritSlips || {}).filter(
        (sl): sl is StudentFinalMeritSlip => Boolean(sl && sl.id && sl.studentId)
      );

      const examRes =
        allExamRecords.length > 0 && !isFirestoreWriteQuotaExhausted()
          ? await upsertExamRecordsInFirestore(allExamRecords, activeUser, nextSchoolInfo, snap.students)
          : { ok: true, writtenCount: 0, failedCount: 0 };
      examsWritten = examRes.writtenCount;
      if (!examRes.ok || (examRes.failedCount || 0) > 0) {
        coreErrors.push(
          `নম্বর শিট (${toBengaliNumber(examRes.failedCount || 0)}টি ব্যর্থ): ${examRes.error || 'আপলোড ব্যর্থ'}`
        );
      }

      const subRes =
        allSubs.length > 0 && !isFirestoreWriteQuotaExhausted()
          ? await upsertMarkSubmissionsInFirestore(allSubs, activeUser, nextSchoolInfo)
          : { ok: true, writtenCount: 0, failedCount: 0 };
      subsWritten = subRes.writtenCount;
      if (!subRes.ok || (subRes.failedCount || 0) > 0) {
        coreErrors.push(
          `নম্বর সাবমিশন (${toBengaliNumber(subRes.failedCount || 0)}টি ব্যর্থ): ${subRes.error || 'আপলোড ব্যর্থ'}`
        );
      }

      const slipRes =
        allSlips.length > 0 && !isFirestoreWriteQuotaExhausted()
          ? await upsertFinalMeritSlipsBatchInFirestore(allSlips, snap.students, activeUser, nextSchoolInfo)
          : { ok: true, writtenCount: 0, failedCount: 0 };
      slipsWritten = slipRes.writtenCount;
      if (!slipRes.ok || (slipRes.failedCount || 0) > 0) {
        coreErrors.push(
          `চূড়ান্ত মেরিট (${toBengaliNumber(slipRes.failedCount || 0)}টি ব্যর্থ): ${slipRes.error || 'আপলোড ব্যর্থ'}`
        );
      }

      // 6) Push attendance, diaries, trackers, library, staff attendance/leaves/activities
      const pushBatchItem = async (items: Array<() => Promise<void>>, label: string) => {
        let localOk = 0;
        let localFail = 0;
        let firstErr = '';
        for (let i = 0; i < items.length; i += 6) {
          if (isFirestoreWriteQuotaExhausted()) {
            warnings.push(`${label}: কোটা পূর্ণ`);
            break;
          }
          const slice = items.slice(i, i + 6);
          const settled = await Promise.allSettled(slice.map((fn) => fn()));
          for (const r of settled) {
            if (r.status === 'fulfilled') {
              localOk++;
            } else {
              localFail++;
              const e: any = r.reason;
              if (isQuotaExhaustedError(e)) markFirestoreWriteQuotaExhausted(e);
              if (!firstErr) firstErr = e?.message || 'লেখা যায়নি';
            }
          }
        }
        if (localFail > 0) {
          warnings.push(`${label} (${toBengaliNumber(localFail)}টি ব্যর্থ): ${firstErr}`);
        }
        return { ok: localOk, fail: localFail };
      };

      const dailyAttList = Object.values(snap.attendanceRecords || {}).filter(
        (r): r is DailyAttendanceRecord => Boolean(r && r.id && r.date)
      );
      const classCountMap = new Map<string, number>();
      for (const st of snap.students) {
        classCountMap.set(st.classId, (classCountMap.get(st.classId) || 0) + 1);
      }
      const dailyAttRes = await pushBatchItem(
        dailyAttList.map(
          (rec) => () =>
            pushDailyAttendanceToFirestore(
              rec,
              classCountMap.get(rec.classId) || 0,
              activeUser,
              nextSchoolInfo
            )
        ),
        'শিক্ষার্থী হাজিরা'
      );
      attendancePushed += dailyAttRes.ok;
      attendanceFailed += dailyAttRes.fail;

      const staffAttList = (Array.isArray(staffAttendanceRef.current) ? staffAttendanceRef.current : []).filter(
        (r) => Boolean(r && r.id && r.staffId)
      );
      const staffAttRes = await pushBatchItem(
        staffAttList.map((rec) => () => pushStaffAttendanceToFirestore(rec, activeUser, nextSchoolInfo)),
        'স্টাফ হাজিরা'
      );
      attendancePushed += staffAttRes.ok;
      attendanceFailed += staffAttRes.fail;

      const leaveList = (Array.isArray(staffLeavesRef.current) ? staffLeavesRef.current : []).filter(
        (l) => Boolean(l && l.id)
      );
      await pushBatchItem(
        leaveList.map((lv) => () => pushStaffLeaveToFirestore(lv, activeUser, nextSchoolInfo)),
        'ছুটির আবেদন'
      );

      const activityList = (Array.isArray(staffActivitiesRef.current) ? staffActivitiesRef.current : [])
        .filter((a) => Boolean(a && a.id))
        .slice(0, 120);
      await pushBatchItem(
        activityList.map((act) => () => pushStaffActivityToFirestore(act, activeUser, nextSchoolInfo)),
        'কার্যক্রম লগ'
      );

      const trackerList = Object.values(snap.studentDailyTrackers || {}).filter(
        (t): t is StudentDailyTrackingEntry => Boolean(t && t.key && t.studentId && t.date && t.classId)
      );
      const stuMap = new Map<string, Student>(snap.students.map((s) => [s.id, s]));
      await pushBatchItem(
        trackerList.map((tr) => async () => {
          const r = await upsertStudentDailyTrackerToFirestore(
            tr,
            activeUser,
            nextSchoolInfo,
            stuMap.get(tr.studentId) || null
          );
          if (!r.ok) throw new Error(r.error || 'ট্র্যাকার সেভ ব্যর্থ');
        }),
        'দৈনিক ট্র্যাকার'
      );

      const diaryList = Object.values(snap.dailyDiaries || {}).filter(
        (d): d is DailyClassDiaryEntry => Boolean(d && d.id && d.date && d.classId)
      );
      await pushBatchItem(
        diaryList.map((dy) => async () => {
          const r = await upsertDailyDiaryToFirestore(dy, activeUser, nextSchoolInfo);
          if (!r.ok) throw new Error(r.error || 'ডাইরী সেভ ব্যর্থ');
        }),
        'শ্রেণি ডাইরী'
      );

      const libList = (Array.isArray(snap.libraryMaterials) ? snap.libraryMaterials : []).filter(
        (m) => Boolean(m && m.id && m.fileUrl && m.fileUrl.length <= 1000)
      );
      await pushBatchItem(
        libList.map((mat) => async () => {
          const r = await syncLibraryMaterialToFirestore(mat, activeUser, nextSchoolInfo);
          if (!r.ok) throw new Error(r.error || 'লাইব্রেরি সিঙ্ক ব্যর্থ');
        }),
        'লাইব্রেরি'
      );

      // 7) Push operational snapshot (fees, receipts, payouts, requisitions, calendar, routines, syllabi, notes, question papers, handwriting)
      if (!isFirestoreWriteQuotaExhausted()) {
        const opsRes = await pushOperationalSnapshotToFirestore(
          {
            feeHeads: snap.feeHeads || [],
            feeInvoices: snap.feeInvoices || [],
            feeReceipts: snap.feeReceipts || [],
            entrepreneurPayouts: snap.entrepreneurPayouts || [],
            staffRequisitions: snap.staffRequisitions || [],
            calendarEvents: snap.calendarEvents || [],
            examRoutines: snap.examRoutines || [],
            syllabi: snap.syllabi || [],
            notes: snap.notes || [],
            questionPapers: snap.questionPapers || [],
            handwritingAssessments: Object.values(snap.handwritingAssessments || {}),
          },
          activeUser,
          nextSchoolInfo,
          actorName
        );
        opsDocsWritten = opsRes.writtenDocs;
        if (!opsRes.ok) {
          warnings.push(`অপারেশনাল ডেটা (ফি/রুটিন/সিলেবাস): ${opsRes.error || 'আপলোড ব্যর্থ'}`);
        }
      }

      // 8) Prune extra/conflicting teacher entries ONLY if all core academic uploads succeeded
      if (examRes.ok && subRes.ok && slipRes.ok && !isFirestoreWriteQuotaExhausted()) {
        const pruneRes = await pruneExtraAcademicDocsFromFirestore({
          keepExamRecordIds: allExamRecords.map((r) => r.id),
          keepSubmissionIds: allSubs.map((s) => s.id),
          keepMeritSlipIds: allSlips.map((sl) => sl.id),
          user: activeUser,
        });
        if (pruneRes.ok) {
          prunedCount +=
            pruneRes.deletedExamCount + pruneRes.deletedSubCount + pruneRes.deletedSlipCount;
        } else if (pruneRes.error) {
          warnings.push(`বাড়তি এন্ট্রি বাতিল: ${pruneRes.error}`);
        }
      }

      // 9) Push authoritative config with force:true (surfaces real errors)
      const cfgRes = await upsertSchoolConfigInFirestore(
        snap.classes,
        latestExamMetaRef.current.examTerms,
        nextSchoolInfo,
        activeUser,
        actorName,
        { force: true }
      );
      if (!cfgRes.ok) {
        coreErrors.push(`কনফিগ ও কাঠামো: ${cfgRes.error || 'আপডেট ব্যর্থ'}`);
      }

      const stats = {
        studentsPushed,
        studentsFailed,
        examsWritten,
        subsWritten,
        slipsWritten,
        staffPushed,
        attendancePushed,
        opsDocsWritten,
        prunedCount,
      };

      const countsLine =
        `শিক্ষার্থী: ${toBengaliNumber(studentsPushed)} (মোট ${toBengaliNumber(snap.students.length)}), ` +
        `নম্বর শিট: ${toBengaliNumber(examsWritten)}, ` +
        `সাবমিশন: ${toBengaliNumber(subsWritten)}, ` +
        `মেরিট: ${toBengaliNumber(slipsWritten)}, ` +
        `স্টাফ: ${toBengaliNumber(staffPushed)}, ` +
        `হাজিরা: ${toBengaliNumber(attendancePushed)}, ` +
        `অপারেশনাল প্যাকেট: ${toBengaliNumber(opsDocsWritten)}` +
        (prunedCount > 0 ? `, বাতিলকৃত বাড়তি: ${toBengaliNumber(prunedCount)}` : '');

      if (isFirestoreWriteQuotaExhausted()) {
        const quotaMsg =
          `Firebase ক্লাউড রাইট কোটা সাময়িকভাবে পূর্ণ হয়েছে — Read-Only লক চালু করা হয়নি।\n` +
          `যতটুকু গেছে: ${countsLine}`;
        setCloudSyncError(quotaMsg);
        return { ok: false, message: quotaMsg, stats };
      }

      // CRITICAL: Only lock Read-Only and report success when ALL core steps succeeded with zero failures
      if (coreErrors.length > 0) {
        const failMsg =
          `⚠ চূড়ান্ত পুশ সম্পূর্ণ হয়নি — Read-Only লক চালু করা হয়নি।\n` +
          `ব্যর্থ অংশ: ${coreErrors.join(' | ')}\n` +
          `আপলোড হিসাব: ${countsLine}` +
          (warnings.length > 0 ? `\nসতর্কতা: ${warnings.join(' | ')}` : '');
        setCloudSyncError(failMsg);
        return { ok: false, message: failMsg, stats };
      }

      await syncDeveloperConfirmLockToFirestore(true, activeUser, nextSchoolInfo);
      await toggleDeveloperDataConfirmLock(true).catch(() => {});

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(`dlikon_auto_academic_cloud_sync_v3:${activeUser.uid}`);
        } catch {
          // Ignore storage error
        }
      }

      setLastSyncedTime(
        new Date().toLocaleTimeString('bn-BD', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );

      const summary =
        `✓ বিদ্যালয়ের পিসির মূল তথ্য ক্লাউডে সফলভাবে প্রকাশিত হয়েছে এবং Read-Only লক চালু করা হয়েছে!\n` +
        `আপলোড হিসাব: ${countsLine}` +
        (warnings.length > 0 ? `\nআংশিক সতর্কতা: ${warnings.join(' | ')}` : '');

      return { ok: true, message: summary, stats };
    } catch (err: any) {
      if (isQuotaExhaustedError(err)) {
        markFirestoreWriteQuotaExhausted(err);
      }
      const msg = isFirestoreWriteQuotaExhausted()
        ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে — লোকাল সার্ভারে সকল তথ্য নিরাপদ আছে।'
        : err?.message || 'ক্লাউডে চূড়ান্ত তথ্য প্রকাশ করতে সমস্যা হয়েছে।';
      setCloudSyncError(msg);
      return { ok: false, message: msg };
    } finally {
      setIsCloudPhotoSyncing(false);
      setCloudPhotoSyncProgress(null);
    }
  }, [toggleDeveloperDataConfirmLock]);

  const pullFullCloudDataNow = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
    counts?: {
      students: number;
      examRecords: number;
      submissions: number;
      meritSlips: number;
      staff: number;
    };
  }> => {
    const activeUser = cloudUserRef.current;
    if (!activeUser || !activeUser.emailVerified) {
      return {
        ok: false,
        message: 'ক্লাউড থেকে ডেটা আনতে প্রথমে উপরের বাটন থেকে অনুমোদিত Google অ্যাকাউন্টে সাইন ইন করুন।',
      };
    }

    setCloudSyncError(null);
    try {
      const access = await checkCloudStaffAccess(activeUser);
      setCloudStaffAccess(access);
      setCloudPushAuthorized(access.authorized);
      if (!access.authorized) {
        const deniedMsg = `এই ইমেইল (${activeUser.email || 'অজানা'}) অনুমোদিত স্টাফ তালিকায় নেই, তাই ভেতরের ডেটা পড়া যায়নি। অনুমোদিত Gmail দিয়ে সাইন ইন করুন।`;
        setCloudSyncError(deniedMsg);
        return { ok: false, message: deniedMsg };
      }

      const pulled = await pullAllAcademicDataFromFirestore(activeUser);
      if (!pulled.ok) {
        const errMsg = pulled.error || 'ক্লাউড থেকে ডেটা আনা যায়নি।';
        setCloudSyncError(errMsg);
        return { ok: false, message: errMsg };
      }

      if (Array.isArray(pulled.config?.classes) && pulled.config.classes.length > 0) {
        const normalizedClasses = normalizeSchoolClassesSubjects(pulled.config.classes);
        skipNextCloudConfigPushRef.current = true;
        suppressNextAutoPushRef.current = true;
        setClasses(normalizedClasses);
      }
      if (Array.isArray(pulled.config?.examTerms) && pulled.config.examTerms.length > 0) {
        skipNextCloudConfigPushRef.current = true;
        setExamTerms(pulled.config.examTerms);
      }
      if (pulled.config?.schoolInfo && pulled.config.schoolInfo.name) {
        skipNextCloudConfigPushRef.current = true;
        suppressNextAutoPushRef.current = true;
        setSchoolInfo((prev) => ({ ...prev, ...pulled.config.schoolInfo }));
      }
      if (pulled.students.length > 0) {
        mergeCloudStudentPhotos(pulled.students);
      }
      if (pulled.staffAccounts.length > 0) {
        const staffById = new Map<string, StaffAccount>(
          staffAccountsRef.current.map((s) => [s.id, s])
        );
        for (const cs of pulled.staffAccounts) {
          if (!cs?.id) continue;
          const ex = staffById.get(cs.id);
          staffById.set(cs.id, ex ? { ...ex, ...cs, password: ex.password } : cs);
        }
        const mergedStaff = mergeCanonicalStaffRoster(Array.from(staffById.values()));
        saveLocalStaffAccounts(mergedStaff);
        setStaffAccounts(mergedStaff);
      }
      if (Object.keys(pulled.examRecords).length > 0) {
        for (const [id, rec] of Object.entries(pulled.examRecords)) {
          if (id && rec) cloudKnownExamIdsRef.current.set(id, rec.updatedAt || '');
        }
        suppressNextAutoPushRef.current = true;
        setExamRecords((prev) => mergeExamRecordsMaps(prev, pulled.examRecords));
      }
      if (Object.keys(pulled.markEntrySubmissions).length > 0) {
        for (const [id, sub] of Object.entries(pulled.markEntrySubmissions)) {
          if (id && sub) cloudKnownSubmissionIdsRef.current.set(id, sub.updatedAt || sub.submittedAt || '');
        }
        suppressNextAutoPushRef.current = true;
        setMarkEntrySubmissions((prev) =>
          mergeMarkEntrySubmissionsMap(prev, pulled.markEntrySubmissions)
        );
      }
      if (pulled.finalMeritSlips.length > 0) {
        const slipsMap: Record<string, StudentFinalMeritSlip> = {};
        for (const slip of pulled.finalMeritSlips) {
          if (slip?.id) {
            slipsMap[slip.id] = slip;
            cloudKnownSlipIdsRef.current.set(slip.id, slip.updatedAt || '');
          }
        }
        suppressNextAutoPushRef.current = true;
        setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, slipsMap));
      }
      if (pulled.operationalSnapshot) {
        applyPulledOperationalSnapshot(pulled.operationalSnapshot);
      }

      // Also refresh live operational collections
      const [dailyAtt, staffAtt, leaves, acts, trackers, diaries, libMats] = await Promise.all([
        pullLatestCloudDailyAttendance(activeUser).catch(() => []),
        pullLatestCloudStaffAttendance(activeUser).catch(() => []),
        pullStaffLeavesFromFirestore(activeUser).catch(() => []),
        pullStaffActivitiesFromFirestore(activeUser).catch(() => []),
        pullLatestCloudStudentDailyTrackers(activeUser).catch(() => ({} as Record<string, StudentDailyTrackingEntry>)),
        pullLatestCloudDailyDiaries(activeUser).catch(() => []),
        pullLibraryMaterialsFromFirestore(activeUser).catch(() => []),
      ]);

      if (dailyAtt.length > 0) {
        suppressNextAutoPushRef.current = true;
        setAttendanceRecords((prev) => {
          const next = { ...prev };
          for (const rec of dailyAtt) {
            if (!rec?.id || !rec?.records) continue;
            next[rec.id] = next[rec.id]
              ? { ...next[rec.id], ...rec, records: { ...(next[rec.id].records || {}), ...rec.records } }
              : rec;
          }
          return next;
        });
      }
      if (staffAtt.length > 0) {
        mergeCloudStaffAttendanceIntoState(staffAtt);
      }
      if (leaves.length > 0) {
        setStaffLeaves((prev) => {
          const byId = new Map<string, StaffLeaveRequest>(prev.map((l) => [l.id, l]));
          for (const cl of leaves) if (cl?.id) byId.set(cl.id, cl);
          const merged = Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          saveLocalStaffLeaves(merged);
          return merged;
        });
      }
      if (acts.length > 0) {
        setStaffActivities((prev) => {
          const byId = new Map<string, StaffActivityLog>(prev.map((a) => [a.id, a]));
          for (const ca of acts) if (ca?.id) byId.set(ca.id, ca);
          const merged = Array.from(byId.values()).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
          saveLocalStaffActivities(merged);
          return merged;
        });
      }
      if (trackers && Object.keys(trackers).length > 0) {
        suppressNextAutoPushRef.current = true;
        setStudentDailyTrackers((prev) => ({ ...prev, ...trackers }));
      }
      if (diaries.length > 0) {
        suppressNextAutoPushRef.current = true;
        setDailyDiaries((prev) => {
          const next = { ...prev };
          for (const d of diaries) {
            if (d?.id && !deletedDailyDiaryIdsRef.current.has(d.id)) next[d.id] = d;
          }
          return next;
        });
      }
      if (libMats.length > 0) {
        setLibraryMaterials((prev) => {
          const merged = new Map<string, LibraryMaterial>(prev.map((m) => [m.id, m]));
          for (const cm of libMats) if (cm?.id) merged.set(cm.id, cm);
          return Array.from(merged.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }

      setCloudConnectionStatus('connected');
      setServerSyncStatus('synced');
      setSyncErrorMessage(null);
      setLastSyncedTime(
        new Date().toLocaleTimeString('bn-BD', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );

      const counts = {
        students: pulled.students.length,
        examRecords: Object.keys(pulled.examRecords).length,
        submissions: Object.keys(pulled.markEntrySubmissions).length,
        meritSlips: pulled.finalMeritSlips.length,
        staff: pulled.staffAccounts.length,
      };
      return {
        ok: true,
        counts,
        message:
          `✓ ক্লাউড থেকে সর্বশেষ ডেটা আনা হয়েছে! ` +
          `(শিক্ষার্থী: ${toBengaliNumber(counts.students)}, নম্বর শিট: ${toBengaliNumber(counts.examRecords)}, ` +
          `সাবমিশন: ${toBengaliNumber(counts.submissions)}, মেরিট: ${toBengaliNumber(counts.meritSlips)}, স্টাফ: ${toBengaliNumber(counts.staff)})`,
      };
    } catch (err: any) {
      const msg = err?.message || 'ক্লাউড থেকে ডেটা আনতে সমস্যা হয়েছে।';
      setCloudSyncError(msg);
      return { ok: false, message: msg };
    }
  }, [applyPulledOperationalSnapshot, mergeCloudStudentPhotos, mergeCloudStaffAttendanceIntoState]);

  const updateGuardianRoadmapResultPermission = useCallback(
    async (params: {
      enabled: boolean;
      allowedExamIds: string[];
    }): Promise<{ ok: boolean; message: string; schoolInfo?: SchoolInfo }> => {
      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();
      const cleanIds = Array.from(
        new Set(
          (Array.isArray(params.allowedExamIds) ? params.allowedExamIds : [])
            .map((id) => String(id || '').trim())
            .filter(Boolean)
        )
      );

      const res = await safeFetchJson('/api/guardian-roadmap/results-permission', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({
          enabled: Boolean(params.enabled),
          allowedExamIds: cleanIds,
          updatedBy: actorName,
        }),
      });

      if (res.reachable && !res.ok && !res.staticHostNoBackend) {
        return {
          ok: false,
          message:
            res.data?.message ||
            'শুধুমাত্র অ্যাডমিন/অফিশিয়াল অভিভাবক রোডম্যাপের রেজাল্ট অনুমোদন পরিবর্তন করতে পারবেন।',
        };
      }

      const patch: Partial<SchoolInfo> =
        res.reachable && res.ok && res.data?.schoolInfo
          ? {
              guardianRoadmapResultsEnabled: Boolean(res.data.schoolInfo.guardianRoadmapResultsEnabled),
              guardianRoadmapAllowedExamIds: Array.isArray(res.data.schoolInfo.guardianRoadmapAllowedExamIds)
                ? res.data.schoolInfo.guardianRoadmapAllowedExamIds
                : cleanIds,
              guardianRoadmapResultsUpdatedAt: res.data.schoolInfo.guardianRoadmapResultsUpdatedAt || nowIso,
              guardianRoadmapResultsUpdatedBy: res.data.schoolInfo.guardianRoadmapResultsUpdatedBy || actorName,
            }
          : {
              guardianRoadmapResultsEnabled: Boolean(params.enabled),
              guardianRoadmapAllowedExamIds: cleanIds,
              guardianRoadmapResultsUpdatedAt: nowIso,
              guardianRoadmapResultsUpdatedBy: actorName,
            };

      applySchoolInfoPatchFromServer(patch);
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'school_info:updated',
            schoolInfoPatch: patch,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore
      }

      const nextSchoolInfo: SchoolInfo = {
        ...latestStateRef.current.schoolInfo,
        ...patch,
      };
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        await upsertSchoolConfigInFirestore(
          latestStateRef.current.classes,
          latestExamMetaRef.current.examTerms,
          nextSchoolInfo,
          activeCloudUser,
          actorName
        ).catch(() => {});
      }

      return {
        ok: true,
        schoolInfo: nextSchoolInfo,
        message: patch.guardianRoadmapResultsEnabled
          ? `অভিভাবক রোডম্যাপে নির্বাচিত পরীক্ষার ফলাফল দৃশ্যমান করার অনুমোদন সংরক্ষিত হয়েছে (${cleanIds.length}টি পরীক্ষা)।`
          : 'অভিভাবক রোডম্যাপে সকল পরীক্ষার ফলাফল প্রদর্শন বন্ধ রাখা হয়েছে।',
      };
    },
    [applySchoolInfoPatchFromServer]
  );

  const approveIdCardTemplate = useCallback(
    async (
      templateId: IdCardTemplateId
    ): Promise<{ ok: boolean; message: string; schoolInfo?: SchoolInfo }> => {
      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();
      const res = await safeFetchJson('/api/id-card-template/approve', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({
          templateId,
          updatedBy: actorName,
        }),
      });
      if (res.reachable && !res.ok && !res.staticHostNoBackend) {
        return {
          ok: false,
          message:
            res.data?.message ||
            'শুধুমাত্র অ্যাডমিন/ডেভেলপার আইডি কার্ড ডিজাইন অনুমোদন করতে পারবেন।',
        };
      }
      const patch: Partial<SchoolInfo> =
        res.reachable && res.ok && res.data?.schoolInfo
          ? {
              approvedIdCardTemplate: res.data.schoolInfo.approvedIdCardTemplate || templateId,
              approvedIdCardTemplateUpdatedAt:
                res.data.schoolInfo.approvedIdCardTemplateUpdatedAt || nowIso,
              approvedIdCardTemplateUpdatedBy:
                res.data.schoolInfo.approvedIdCardTemplateUpdatedBy || actorName,
            }
          : {
              approvedIdCardTemplate: templateId,
              approvedIdCardTemplateUpdatedAt: nowIso,
              approvedIdCardTemplateUpdatedBy: actorName,
            };

      applySchoolInfoPatchFromServer(patch);
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'school_info:updated',
            schoolInfoPatch: patch,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore
      }

      const nextSchoolInfo: SchoolInfo = {
        ...latestStateRef.current.schoolInfo,
        ...patch,
      };
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        await upsertSchoolConfigInFirestore(
          latestStateRef.current.classes,
          latestExamMetaRef.current.examTerms,
          nextSchoolInfo,
          activeCloudUser,
          actorName
        ).catch(() => {});
      }

      return {
        ok: true,
        schoolInfo: nextSchoolInfo,
        message: 'নতুন আইডি কার্ড ডিজাইন অনুমোদিত হয়েছে — সকল শিক্ষার্থী ও স্টাফের কার্ডে সাথে সাথেই যুক্ত হয়েছে ✓',
      };
    },
    [applySchoolInfoPatchFromServer]
  );

  const publishHonorCrestNotice = useCallback(
    async (
      notice: HonorCrestNoticePayload | null
    ): Promise<{ ok: boolean; message: string; schoolInfo?: SchoolInfo }> => {
      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();
      const payloadNotice: HonorCrestNoticePayload | null = notice
        ? {
            ...notice,
            isPublished: Boolean(notice.isPublished),
            publishedAt: nowIso,
            publishedBy: notice.publishedBy || actorName,
          }
        : null;

      const res = await safeFetchJson('/api/notice-board/honor-crest', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({
          honorCrestNotice: payloadNotice,
        }),
      });

      if (res.reachable && !res.ok && !res.staticHostNoBackend) {
        return {
          ok: false,
          message:
            res.data?.message ||
            'শুধুমাত্র অফিসিয়াল অ্যাডমিন বা প্রিন্সিপাল নোটিশ বোর্ডে তালিকা প্রকাশ করতে পারবেন।',
        };
      }

      const resolvedNotice: HonorCrestNoticePayload | null =
        res.reachable && res.ok && res.data && 'honorCrestNotice' in res.data
          ? res.data.honorCrestNotice
          : payloadNotice;

      const patch: Partial<SchoolInfo> = { honorCrestNotice: resolvedNotice };
      applySchoolInfoPatchFromServer(patch);
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const ch = new BroadcastChannel('dlikon_gatepass_live');
          ch.postMessage({
            type: 'school_info:updated',
            schoolInfoPatch: patch,
            serverTime: Date.now(),
          });
          ch.close();
        }
      } catch {
        // Ignore
      }

      const nextSchoolInfo: SchoolInfo = {
        ...latestStateRef.current.schoolInfo,
        ...patch,
      };
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        await Promise.all([
          upsertSchoolConfigInFirestore(
            latestStateRef.current.classes,
            latestExamMetaRef.current.examTerms,
            nextSchoolInfo,
            activeCloudUser,
            actorName
          ).catch(() => false),
          upsertPublicHonorCrestNoticeInFirestore(resolvedNotice, activeCloudUser).catch(() => false),
        ]);
      }

      return {
        ok: true,
        schoolInfo: nextSchoolInfo,
        message: resolvedNotice?.isPublished
          ? `সম্মাননা ক্রেস্ট তালিকা (${resolvedNotice.totalRecipients} জন) কমন ড্যাশবোর্ডের নোটিশ বোর্ডে প্রকাশিত হয়েছে!`
          : 'সম্মাননা ক্রেস্ট নোটিশ বোর্ড থেকে সরানো হয়েছে।',
      };
    },
    [applySchoolInfoPatchFromServer]
  );

  const executeAcademicYearRollover = useCallback(
    async (params: {
      sourceYear: string;
      targetYear: string;
      items: AcademicSessionPromotionItem[];
      keepClass8AsGraduated?: boolean;
    }): Promise<{ ok: boolean; message: string; promotedCount: number; graduatedCount: number }> => {
      const sourceYear = (params.sourceYear || '২০২৬').trim();
      const targetYear = (params.targetYear || '২০২৭').trim();
      const itemMap = new Map(params.items.map((it) => [it.studentId, it]));
      if (itemMap.size === 0) {
        return {
          ok: false,
          message: 'উন্নীত করার জন্য কোনো শিক্ষার্থী নির্বাচিত নেই।',
          promotedCount: 0,
          graduatedCount: 0,
        };
      }

      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();
      let promotedCount = 0;
      let graduatedCount = 0;
      let retainedCount = 0;
      const recordedItems: AcademicSessionPromotionItem[] = [];
      const changedStudents: Student[] = [];

      const nextStudents = latestStateRef.current.students.map((stu) => {
        const plan = itemMap.get(stu.id);
        if (!plan) return stu;

        const isGrad = Boolean(plan.graduated || plan.toClassId === 'graduated');
        const nextClassId = isGrad ? stu.classId : plan.toClassId;
        const nextRoll = plan.toRoll > 0 ? plan.toRoll : stu.roll;
        const nextSection = (plan.toSection || stu.section || 'ক').trim();

        if (isGrad) graduatedCount++;
        else if (nextClassId === stu.classId && plan.fromClassId === stu.classId) retainedCount++;
        else promotedCount++;

        recordedItems.push({
          ...plan,
          fromClassId: stu.classId,
          fromRoll: Number(stu.roll) || 0,
          fromSection: (stu.section || 'ক').trim(),
          toClassId: nextClassId,
          toRoll: nextRoll,
          toSection: nextSection,
          graduated: isGrad,
        });

        const updated: Student = {
          ...stu,
          classId: nextClassId,
          roll: nextRoll,
          section: nextSection,
          academicYear: targetYear,
          metaUpdatedAt: nowIso,
        };
        changedStudents.push(updated);
        return updated;
      });

      const transitionRecord: AcademicSessionTransitionRecord = {
        sourceYear,
        targetYear,
        promotedAt: nowIso,
        promotedBy: actorName,
        totalStudents: recordedItems.length,
        promotedCount,
        graduatedCount,
        retainedCount,
        items: recordedItems,
      };

      const infoPatch: Partial<SchoolInfo> = {
        activeAcademicYear: targetYear,
        academicSessionTransition: transitionRecord,
      };

      const nextSchoolInfo: SchoolInfo = {
        ...latestStateRef.current.schoolInfo,
        ...infoPatch,
      };

      if (changedStudents.length > 0) {
        recordStudentUpsertOutbox(changedStudents);
      }

      setStudents(nextStudents);
      try {
        idbSet(`${STORAGE_KEY}_students`, nextStudents);
      } catch {
        // ignore
      }
      setSchoolInfo(nextSchoolInfo);
      try {
        localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(nextSchoolInfo));
      } catch {
        // ignore
      }
      lastAppliedActiveYearRef.current = targetYear;
      setSelectedYear(targetYear);

      // Persist updated student classes/rolls/academicYear + schoolInfo transition atomically on Express server
      let serverRolloverOk = false;
      try {
        const res = await fetch('/api/academic-rollover', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getOfficialAuthHeaders(),
          },
          body: JSON.stringify({
            targetYear,
            transitionRecord,
            items: recordedItems,
          }),
        });
        if (res.ok) {
          serverRolloverOk = true;
          if (changedStudents.length > 0) {
            markStudentOutboxConfirmed(
              changedStudents.map((s) => s.id),
              'server'
            );
          }
        } else {
          console.warn('Academic rollover server sync status:', res.status);
        }
      } catch (err) {
        console.warn('Academic rollover server sync warning:', err);
      }

      // Sync to Firestore if signed in
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        const [, pushRes] = await Promise.all([
          upsertSchoolConfigInFirestore(
            latestStateRef.current.classes,
            latestExamMetaRef.current.examTerms,
            nextSchoolInfo,
            activeCloudUser,
            actorName,
            { force: true }
          ).catch(() => false),
          batchPushStudentsToFirestore(
            changedStudents,
            activeCloudUser,
            nextSchoolInfo
          ).catch(() => null),
        ]);
        if (pushRes && pushRes.failedCount === 0 && changedStudents.length > 0) {
          markStudentOutboxConfirmed(
            changedStudents.map((s) => s.id),
            'cloud',
            { removeWhenCloudConfirmed: !serverRolloverOk }
          );
        }
      }

      return {
        ok: true,
        promotedCount,
        graduatedCount,
        message: `${recordedItems.length} জন শিক্ষার্থীকে ${targetYear} শিক্ষাবর্ষে বিন্যস্ত করে নতুন শিক্ষাবর্ষ চালু করা হয়েছে! (${promotedCount} জন উত্তীর্ণ, ${graduatedCount} জন বিদায়ী)।`,
      };
    },
    []
  );

  const rollbackAcademicYearTransition = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const tr = latestStateRef.current.schoolInfo.academicSessionTransition;
    if (!tr || !Array.isArray(tr.items) || tr.items.length === 0) {
      return { ok: false, message: 'পূর্বাবস্থায় ফেরার মতো কোনো সেশন রোলওভার রেকর্ড পাওয়া যায়নি।' };
    }
    const prevMap = new Map(tr.items.map((it) => [it.studentId, it]));
    const nowIso = new Date().toISOString();
    const actorName = getActiveActorDisplayName();
    const revertedStudents: Student[] = [];

    const nextStudents = latestStateRef.current.students.map((stu) => {
      const old = prevMap.get(stu.id);
      if (!old) return stu;
      const restored: Student = {
        ...stu,
        classId: old.fromClassId,
        roll: old.fromRoll,
        section: old.fromSection || stu.section || 'ক',
        academicYear: tr.sourceYear || '২০২৬',
        metaUpdatedAt: nowIso,
      };
      revertedStudents.push(restored);
      return restored;
    });

    const nextSchoolInfo: SchoolInfo = {
      ...latestStateRef.current.schoolInfo,
      activeAcademicYear: tr.sourceYear || '২০২৬',
      academicSessionTransition: null,
    };

    if (revertedStudents.length > 0) {
      recordStudentUpsertOutbox(revertedStudents);
    }

    setStudents(nextStudents);
    try {
      idbSet(`${STORAGE_KEY}_students`, nextStudents);
    } catch {
      // ignore
    }
    setSchoolInfo(nextSchoolInfo);
    try {
      localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(nextSchoolInfo));
    } catch {
      // ignore
    }
    lastAppliedActiveYearRef.current = tr.sourceYear || '২০২৬';
    setSelectedYear(tr.sourceYear || '২০২৬');

    let serverRollbackOk = false;
    try {
      const res = await fetch('/api/academic-rollover/rollback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getOfficialAuthHeaders(),
        },
        body: JSON.stringify({
          sourceYear: tr.sourceYear || '২০২৬',
          transitionRecord: tr,
        }),
      });
      if (res.ok) {
        serverRollbackOk = true;
        if (revertedStudents.length > 0) {
          markStudentOutboxConfirmed(
            revertedStudents.map((s) => s.id),
            'server'
          );
        }
      } else {
        console.warn('Academic rollover rollback server sync status:', res.status);
      }
    } catch {
      // ignore
    }

    const activeCloudUser = cloudUserRef.current;
    if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
      const [, pushRes] = await Promise.all([
        upsertSchoolConfigInFirestore(
          latestStateRef.current.classes,
          latestExamMetaRef.current.examTerms,
          nextSchoolInfo,
          activeCloudUser,
          actorName,
          { force: true }
        ).catch(() => false),
        batchPushStudentsToFirestore(
          revertedStudents,
          activeCloudUser,
          nextSchoolInfo
        ).catch(() => null),
      ]);
      if (pushRes && pushRes.failedCount === 0 && revertedStudents.length > 0) {
        markStudentOutboxConfirmed(
          revertedStudents.map((s) => s.id),
          'cloud',
          { removeWhenCloudConfirmed: !serverRollbackOk }
        );
      }
    }

    return {
      ok: true,
      message: `${revertedStudents.length} জন শিক্ষার্থীকে সফলভাবে ${tr.sourceYear || '২০২৬'} শিক্ষাবর্ষের পূর্বের শ্রেণি ও রোলে ফিরিয়ে আনা হয়েছে।`,
    };
  }, []);

  const saveBookDistributionBatch = useCallback(
    async (params: {
      targetYear: string;
      classId: string;
      responsibleTeacher?: string;
      studentUpdates: Array<{
        studentId: string;
        fatherNameBn?: string;
        motherNameBn?: string;
        guardianPhone?: string;
        studentReceived?: boolean;
        guardianReceived?: boolean;
        note?: string;
      }>;
    }): Promise<{ ok: boolean; message: string; updatedStudents: number }> => {
      const targetYear = (params.targetYear || '২০২৭').trim();
      const nowIso = new Date().toISOString();
      const actorName = getActiveActorDisplayName();

      const updateMap = new Map(params.studentUpdates.map((u) => [u.studentId, u]));
      const changedStudents: Student[] = [];

      const nextStudents = latestStateRef.current.students.map((stu) => {
        const upd = updateMap.get(stu.id);
        if (!upd) return stu;
        const nextFather =
          upd.fatherNameBn !== undefined ? upd.fatherNameBn.trim() : stu.fatherNameBn;
        const nextMother =
          upd.motherNameBn !== undefined ? upd.motherNameBn.trim() : stu.motherNameBn;
        const nextPhone =
          upd.guardianPhone !== undefined ? upd.guardianPhone.trim() : stu.guardianPhone;
        const changed =
          (nextFather || '') !== (stu.fatherNameBn || '') ||
          (nextMother || '') !== (stu.motherNameBn || '') ||
          (nextPhone || '') !== (stu.guardianPhone || '');
        if (!changed) return stu;
        const nextStu: Student = {
          ...stu,
          fatherNameBn: nextFather || '',
          motherNameBn: nextMother || '',
          guardianPhone: nextPhone || '',
          ...(nextFather ? { fatherName: nextFather } : {}),
          ...(nextMother ? { motherName: nextMother } : {}),
        };
        changedStudents.push(nextStu);
        return nextStu;
      });

      const prevAll = latestStateRef.current.schoolInfo.bookDistributionState || {};
      const prevYear: BookDistributionYearState = prevAll[targetYear] || {
        targetYear,
        responsibleByClass: {},
        entries: {},
      };

      const nextEntries: Record<string, BookDistributionStudentEntry> = {
        ...(prevYear.entries || {}),
      };
      for (const upd of params.studentUpdates) {
        if (
          upd.studentReceived !== undefined ||
          upd.guardianReceived !== undefined ||
          upd.note !== undefined
        ) {
          nextEntries[upd.studentId] = {
            ...(nextEntries[upd.studentId] || {}),
            ...(upd.studentReceived !== undefined
              ? { studentReceived: Boolean(upd.studentReceived) }
              : {}),
            ...(upd.guardianReceived !== undefined
              ? { guardianReceived: Boolean(upd.guardianReceived) }
              : {}),
            ...(upd.note !== undefined ? { note: upd.note.trim() } : {}),
            updatedAt: nowIso,
          };
        }
      }

      const nextYearState: BookDistributionYearState = {
        targetYear,
        responsibleByClass: {
          ...(prevYear.responsibleByClass || {}),
          ...(params.responsibleTeacher !== undefined
            ? { [params.classId]: params.responsibleTeacher.trim() }
            : {}),
        },
        entries: nextEntries,
        updatedAt: nowIso,
      };

      const nextSchoolInfo: SchoolInfo = {
        ...latestStateRef.current.schoolInfo,
        bookDistributionState: {
          ...prevAll,
          [targetYear]: nextYearState,
        },
      };

      if (changedStudents.length > 0) {
        setStudents(nextStudents);
        try {
          idbSet(`${STORAGE_KEY}_students`, nextStudents);
        } catch {
          // ignore
        }
      }
      setSchoolInfo(nextSchoolInfo);
      try {
        localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(nextSchoolInfo));
      } catch {
        // ignore
      }

      if (changedStudents.length > 0) {
        try {
          await fetch('/api/students/batch-photos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              items: changedStudents.map((s) => ({
                id: s.id,
                avatarUrl: s.avatarUrl || '',
                fatherAvatarUrl: s.fatherAvatarUrl || '',
                motherAvatarUrl: s.motherAvatarUrl || '',
                parentsCoupleAvatarUrl: s.parentsCoupleAvatarUrl || '',
                photoUpdatedAt: s.photoUpdatedAt || nowIso,
                studentRecord: s,
              })),
            }),
          });
        } catch {
          // ignore
        }
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        await Promise.all([
          upsertSchoolConfigInFirestore(
            latestStateRef.current.classes,
            latestExamMetaRef.current.examTerms,
            nextSchoolInfo,
            activeCloudUser,
            actorName,
            { force: true }
          ).catch(() => false),
          changedStudents.length > 0
            ? batchPushStudentsToFirestore(
                changedStudents,
                activeCloudUser,
                nextSchoolInfo
              ).catch(() => false)
            : Promise.resolve(false),
        ]);
      }

      return {
        ok: true,
        updatedStudents: changedStudents.length,
        message: `বই বিতরণী তথ্য সংরক্ষিত হয়েছে! (${changedStudents.length} জন শিক্ষার্থীর অভিভাবক/মোবাইল তথ্য আপডেট করা হয়েছে)।`,
      };
    },
    []
  );

  const toggleGlobalDeviceLock = useCallback(async (alwaysLocked: boolean): Promise<boolean> => {
    const nowIso = new Date().toISOString();
    const currentLocked = latestStateRef.current.schoolInfo.alwaysLockDevices !== false;
    const res = await safeFetchJson('/api/auth/device-lock', {
      method: 'POST',
      headers: getOfficialAuthHeaders(),
      body: JSON.stringify({
        action: 'set_global_policy',
        payload: { alwaysLockDevices: alwaysLocked },
      }),
    });
    if (res.reachable && !res.ok) {
      return currentLocked;
    }
    const resolvedVal =
      res.reachable && res.ok && typeof res.data?.alwaysLockDevices === 'boolean'
        ? res.data.alwaysLockDevices
        : alwaysLocked;
    const lockUpdatedAt = res.data?.lockUpdatedAt || nowIso;

    setSchoolInfo((prev) => {
      const next = {
        ...prev,
        alwaysLockDevices: resolvedVal,
        lockUpdatedAt,
      };
      try {
        localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(next));
      } catch {
        // Ignore storage write error
      }
      return next;
    });

    const activeCloudUser = cloudUserRef.current;
    if (activeCloudUser && activeCloudUser.emailVerified) {
      void syncSchoolLockPolicyToFirestore(
        resolvedVal,
        activeCloudUser,
        { ...latestStateRef.current.schoolInfo, alwaysLockDevices: resolvedVal }
      ).catch(() => {});
    }
    return resolvedVal;
  }, []);

  const remoteUnlockAccount = useCallback(
    async (targetType: 'staff' | 'student', accountId: string): Promise<number | null> => {
      if (!accountId) return null;
      const res = await safeFetchJson('/api/auth/device-lock', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({
          action: 'remote_unlock_account',
          payload: { targetType, accountId },
        }),
      });
      if (res.reachable && !res.ok) {
        return null;
      }

      if (targetType === 'staff') {
        let nextEpoch = typeof res.data?.unlockEpoch === 'number' ? res.data.unlockEpoch : 1;
        const baseAccounts =
          res.reachable && res.ok && Array.isArray(res.data?.staffAccounts)
            ? mergeCanonicalStaffRoster(res.data.staffAccounts)
            : staffAccountsRef.current.map((a) => {
                if (a.id === accountId) {
                  nextEpoch = (Number.isFinite(Number(a.unlockEpoch)) ? Number(a.unlockEpoch) : 0) + 1;
                  return { ...a, unlockEpoch: nextEpoch };
                }
                return a;
              });
        setStaffAccounts(baseAccounts);
        saveLocalStaffAccounts(baseAccounts);
        const updatedAcc = baseAccounts.find((a) => a.id === accountId);
        const activeCloudUser = cloudUserRef.current;
        if (updatedAcc && activeCloudUser && activeCloudUser.emailVerified) {
          void syncStaffAccountToFirestore(
            updatedAcc,
            activeCloudUser,
            latestStateRef.current.schoolInfo
          ).catch(() => {});
        }
        return nextEpoch;
      }

      let nextStdEpoch = typeof res.data?.unlockEpoch === 'number' ? res.data.unlockEpoch : 1;
      let updatedStudentObj: Student | null = null;
      if (res.reachable && res.ok && Array.isArray(res.data?.students)) {
        const normalized = ensureUniqueStudentCredentials(res.data.students as Student[]);
        updatedStudentObj = normalized.find((s) => s.id === accountId) || null;
        if (updatedStudentObj && typeof updatedStudentObj.unlockEpoch === 'number') {
          nextStdEpoch = updatedStudentObj.unlockEpoch;
        }
        suppressNextAutoPushRef.current = true;
        setStudents(normalized);
        idbSet(`${STORAGE_KEY}_students`, normalized);
      } else {
        setStudents((prev) => {
          const next = prev.map((s) => {
            if (s.id === accountId) {
              nextStdEpoch = (Number.isFinite(Number(s.unlockEpoch)) ? Number(s.unlockEpoch) : 0) + 1;
              updatedStudentObj = { ...s, unlockEpoch: nextStdEpoch };
              return updatedStudentObj;
            }
            return s;
          });
          idbSet(`${STORAGE_KEY}_students`, next);
          return next;
        });
      }
      const activeCloudUser = cloudUserRef.current;
      if (updatedStudentObj && activeCloudUser && activeCloudUser.emailVerified) {
        void syncStudentRecordToFirestore(
          updatedStudentObj,
          activeCloudUser,
          latestStateRef.current.schoolInfo
        ).catch(() => {});
      }
      return nextStdEpoch;
    },
    []
  );

  const regenerateStaffPasswords = useCallback(async (staffId?: string): Promise<StaffAccount[]> => {
    const action = staffId ? 'regenerate_staff_password' : 'regenerate_all_staff_passwords';
    const res = await safeFetchJson('/api/auth/device-lock', {
      method: 'POST',
      headers: getOfficialAuthHeaders(),
      body: JSON.stringify({
        action,
        payload: staffId ? { staffId } : {},
      }),
    });
    if (res.reachable && !res.ok) {
      return staffAccountsRef.current;
    }

    if (res.reachable && res.ok && Array.isArray(res.data?.staffAccounts)) {
      const merged = mergeCanonicalStaffRoster(res.data.staffAccounts);
      setStaffAccounts(merged);
      saveLocalStaffAccounts(merged);
      return merged;
    }

    const current = staffAccountsRef.current;
    const principalAcc = current.find(
      (a) => a.id === 'staff_principal_mitu' || String(a.staffCode || '').toUpperCase() === 'DL-PRN-01'
    );
    const usedPasswords = new Set<string>(
      staffId
        ? current.filter((a) => a.id !== staffId).map((a) => String(a.password || '').trim())
        : principalAcc?.password
        ? [String(principalAcc.password).trim()]
        : ['admin123']
    );
    const nextList = current.map((a) => {
      if (staffId) {
        if (a.id !== staffId) return a;
        return { ...a, password: generateStaffPassword(a, usedPasswords) };
      }
      if (a.id === 'staff_principal_mitu' || String(a.staffCode || '').toUpperCase() === 'DL-PRN-01') {
        return a;
      }
      return { ...a, password: generateStaffPassword(a, usedPasswords) };
    });
    setStaffAccounts(nextList);
    saveLocalStaffAccounts(nextList);
    return nextList;
  }, []);

  const regenerateStudentPins = useCallback(
    async (options?: { studentId?: string; classId?: string }): Promise<Student[]> => {
      const studentId = options?.studentId;
      const classId = options?.classId;
      const action = studentId ? 'regenerate_student_pin' : 'regenerate_all_student_pins';
      const res = await safeFetchJson('/api/auth/device-lock', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({
          action,
          payload: studentId ? { studentId } : { classId: classId || 'all' },
        }),
      });
      if (res.reachable && !res.ok) {
        return latestStateRef.current.students;
      }

      if (res.reachable && res.ok && Array.isArray(res.data?.students)) {
        const normalized = ensureUniqueStudentCredentials(res.data.students as Student[]);
        suppressNextAutoPushRef.current = true;
        setStudents(normalized);
        idbSet(`${STORAGE_KEY}_students`, normalized);
        return normalized;
      }

      let updatedList: Student[] = [];
      setStudents((prev) => {
        const usedPins = new Set<string>();
        if (studentId) {
          for (const s of prev) {
            if (s.id !== studentId && s.guardianPin) usedPins.add(String(s.guardianPin).trim());
          }
        } else if (classId && classId !== 'all') {
          for (const s of prev) {
            if (s.classId !== classId && s.guardianPin) usedPins.add(String(s.guardianPin).trim());
          }
        }
        updatedList = ensureUniqueStudentCredentials(
          prev.map((s, idx) => {
            if (studentId) {
              if (s.id !== studentId) return s;
              return { ...s, guardianPin: generateUniquePin6(usedPins, `${s.id}-${Date.now()}-${idx}`) };
            }
            if (classId && classId !== 'all' && s.classId !== classId) return s;
            return { ...s, guardianPin: generateUniquePin6(usedPins, `${s.id}-${Date.now()}-${idx}`) };
          })
        );
        idbSet(`${STORAGE_KEY}_students`, updatedList);
        return updatedList;
      });
      return updatedList;
    },
    []
  );

  const applyScannerDelegationFromServer = useCallback(
    (delegation: {
      authorizedGateScannerIds?: string[];
      gateScannerDelegationUpdatedAt?: string;
      gateScannerDelegationUpdatedBy?: string;
      gateScannerDelegationNote?: string;
    }) => {
      const nextIds = Array.isArray(delegation.authorizedGateScannerIds)
        ? delegation.authorizedGateScannerIds
        : [];
      const curInfo = latestStateRef.current.schoolInfo;
      if (
        JSON.stringify(curInfo.authorizedGateScannerIds || []) === JSON.stringify(nextIds) &&
        (curInfo.gateScannerDelegationUpdatedAt || '') === (delegation.gateScannerDelegationUpdatedAt || '')
      ) {
        return;
      }
      suppressNextAutoPushRef.current = true;
      setSchoolInfo((prev) => ({
        ...prev,
        authorizedGateScannerIds: nextIds,
        ...(delegation.gateScannerDelegationUpdatedAt !== undefined
          ? { gateScannerDelegationUpdatedAt: delegation.gateScannerDelegationUpdatedAt }
          : {}),
        ...(delegation.gateScannerDelegationUpdatedBy !== undefined
          ? { gateScannerDelegationUpdatedBy: delegation.gateScannerDelegationUpdatedBy }
          : {}),
        ...(delegation.gateScannerDelegationNote !== undefined
          ? { gateScannerDelegationNote: delegation.gateScannerDelegationNote }
          : {}),
      }));
    },
    []
  );

  const updateGateScannerDelegation = useCallback(
    async (params: {
      action: 'grant' | 'revoke' | 'replace' | 'clear_all';
      targetStaffId?: string;
      note?: string;
    }): Promise<{ ok: boolean; message?: string; authorizedGateScannerIds?: string[] }> => {
      const res = await safeFetchJson('/api/staff/scanner-delegation', {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify(params),
      });
      if (res.reachable && res.ok && res.data?.success) {
        const nextIds = Array.isArray(res.data.authorizedGateScannerIds)
          ? res.data.authorizedGateScannerIds
          : [];
        applyScannerDelegationFromServer({
          authorizedGateScannerIds: nextIds,
          gateScannerDelegationUpdatedAt:
            res.data.schoolInfo?.gateScannerDelegationUpdatedAt || new Date().toISOString(),
          gateScannerDelegationUpdatedBy: res.data.schoolInfo?.gateScannerDelegationUpdatedBy,
          gateScannerDelegationNote: res.data.schoolInfo?.gateScannerDelegationNote,
        });
        return { ok: true, authorizedGateScannerIds: nextIds };
      }
      return {
        ok: false,
        message: res.data?.message || 'স্ক্যানার অনুমোদন হালনাগাদ করা যায়নি।',
      };
    },
    [applyScannerDelegationFromServer]
  );

  const refreshStaffOverview = useCallback(async () => {
    const res = await safeFetchJson('/api/staff/overview', {
      headers: getStaffOrOfficialAuthHeaders(),
    });
    if (res.reachable && res.ok && res.data?.success) {
      if (Array.isArray(res.data.staffAccounts)) {
        const merged = mergeCanonicalStaffRoster(res.data.staffAccounts);
        setStaffAccounts(merged);
        saveLocalStaffAccounts(merged);
      }
      if (Array.isArray(res.data.staffAttendance)) {
        mergeCloudStaffAttendanceIntoState(res.data.staffAttendance);
      }
      if (Array.isArray(res.data.staffLeaves)) {
        setStaffLeaves(res.data.staffLeaves);
        saveLocalStaffLeaves(res.data.staffLeaves);
      }
      if (Array.isArray(res.data.staffRequisitions)) {
        setStaffRequisitions(res.data.staffRequisitions);
        saveLocalStaffRequisitions(res.data.staffRequisitions);
      }
      if (Array.isArray(res.data.staffActivities)) {
        setStaffActivities(res.data.staffActivities);
        saveLocalStaffActivities(res.data.staffActivities);
      }
      if (Array.isArray(res.data.authorizedGateScannerIds)) {
        applyScannerDelegationFromServer({
          authorizedGateScannerIds: res.data.authorizedGateScannerIds,
          gateScannerDelegationUpdatedAt: res.data.gateScannerDelegationUpdatedAt,
          gateScannerDelegationUpdatedBy: res.data.gateScannerDelegationUpdatedBy,
          gateScannerDelegationNote: res.data.gateScannerDelegationNote,
        });
      }
    }
  }, [mergeCloudStaffAttendanceIntoState, applyScannerDelegationFromServer]);

  useEffect(() => {
    void refreshStaffOverview();
  }, [refreshStaffOverview]);

  useEffect(() => {
    if (!cloudUser || !cloudUser.emailVerified) {
      hasStaffCloudBaselineRef.current = false;
      setCloudSignupInvites((prev) => (prev.length === 0 ? prev : []));
      setCloudDevicePresence((prev) => (prev.length === 0 ? prev : []));
      setCloudGuardianSubscribers((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    hasStaffCloudBaselineRef.current = false;

    setCloudConnectionStatus(cloudReconnectAttemptsRef.current > 0 ? 'reconnecting' : 'connecting');

    const scheduleCloudReconnect = () => {
      if (cancelled || reconnectTimer) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setCloudConnectionStatus('reconnecting');
        return;
      }
      cloudReconnectAttemptsRef.current += 1;
      const attempt = cloudReconnectAttemptsRef.current;
      const backoffScheduleMs = [2000, 4000, 8000, 15000, 30000];
      const delayMs = backoffScheduleMs[Math.min(attempt - 1, backoffScheduleMs.length - 1)];
      setCloudConnectionStatus('reconnecting');
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!cancelled) {
          setCloudReconnectNonce((n) => n + 1);
        }
      }, delayMs);
    };

    let unsubLockPolicy: () => void = () => {};
    let unsubStudentsCloud: () => void = () => {};
    let unsubSchoolConfigCloud: () => void = () => {};
    let academicBackfillTimer: ReturnType<typeof setTimeout> | null = null;
    const applyPulledSchoolConfig = (cfg: {
      classes?: SchoolClass[];
      examTerms?: ExamTerm[];
      schoolInfo?: SchoolInfo;
    }) => {
      if (cancelled) return;
      if (Array.isArray(cfg.classes) && cfg.classes.length > 0) {
        const recentLocalClassEdit = Date.now() - lastLocalClassesMutationRef.current < 10000;
        if (!recentLocalClassEdit) {
          const normalizedClasses = normalizeSchoolClassesSubjects(cfg.classes);
          if (JSON.stringify(latestStateRef.current.classes) !== JSON.stringify(normalizedClasses)) {
            skipNextCloudConfigPushRef.current = true;
            suppressNextAutoPushRef.current = true;
            setClasses(normalizedClasses);
          }
        }
      }
      if (Array.isArray(cfg.examTerms) && cfg.examTerms.length > 0) {
        if (JSON.stringify(latestExamMetaRef.current.examTerms) !== JSON.stringify(cfg.examTerms)) {
          skipNextCloudConfigPushRef.current = true;
          setExamTerms(cfg.examTerms);
        }
      }
      if (cfg.schoolInfo && cfg.schoolInfo.name) {
        const curInfo = latestStateRef.current.schoolInfo;
        const nextInfo: SchoolInfo = {
          ...curInfo,
          ...cfg.schoolInfo,
          alwaysLockDevices:
            typeof cfg.schoolInfo.alwaysLockDevices === 'boolean'
              ? cfg.schoolInfo.alwaysLockDevices
              : curInfo.alwaysLockDevices,
        };
        if (JSON.stringify(curInfo) !== JSON.stringify(nextInfo)) {
          skipNextCloudConfigPushRef.current = true;
          suppressNextAutoPushRef.current = true;
          setSchoolInfo(nextInfo);
          try {
            localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(nextInfo));
          } catch {
            // Ignore storage error
          }
        }
      }
    };

    const runAuthorizationAndSync = () => {
      checkCloudStaffAccess(cloudUser)
        .then((staffAccess) => {
          if (cancelled) return;
          setCloudStaffAccess(staffAccess);
          cloudPushAuthorizedRef.current = staffAccess.authorized;
          setCloudPushAuthorized(staffAccess.authorized);
          if (!staffAccess.authorized) {
            setCloudSyncError(
              `এই Google অ্যাকাউন্ট (${cloudUser.email || 'অজানা'}) অনুমোদিত স্টাফ তালিকায় নেই — শুধু কাঠামো দেখা যাবে, ভেতরের ডেটা পড়তে অনুমোদিত Gmail দিয়ে সাইন ইন করুন।`
            );
            pullSchoolConfigFromFirestore(cloudUser)
              .then((cfg) => applyPulledSchoolConfig(cfg))
              .catch(() => {});
          }
          if (staffAccess.authorized) {
            setCloudConnectionStatus('connected');
            setServerSyncStatus('synced');
            setSyncErrorMessage(null);
            setCloudSyncError(null);

            unsubLockPolicy();
            unsubLockPolicy = subscribeSchoolLockPolicy(cloudUser, (alwaysLocked) => {
              if (cancelled) return;
              setSchoolInfo((prev) => {
                if ((prev.alwaysLockDevices !== false) === alwaysLocked) return prev;
                const next = { ...prev, alwaysLockDevices: alwaysLocked };
                try {
                  localStorage.setItem(`${STORAGE_KEY}_info`, JSON.stringify(next));
                } catch {
                  // Ignore storage error
                }
                return next;
              });
            });

            pullSchoolConfigFromFirestore(cloudUser)
              .then((cfg) => applyPulledSchoolConfig(cfg))
              .catch(() => {});
            pullOperationalSnapshotFromFirestore(cloudUser)
              .then((opsRes) => {
                if (!cancelled && opsRes.ok && opsRes.data) {
                  applyPulledOperationalSnapshot(opsRes.data);
                }
              })
              .catch(() => {});

            if (staffAccess.isAdmin || staffAccess.role === 'principal') {
              if (staffAccess.isAdmin) {
                ensureSchoolDocument(cloudUser, latestStateRef.current.schoolInfo).catch(() => {});
              }
              void syncAuthorizedStaffEmailsToFirestore(
                staffAccountsRef.current,
                cloudUser,
                latestStateRef.current.schoolInfo
              ).catch(() => {});
            }

            const cloudStudentsPromise = pullStudentsFromFirestore(cloudUser)
              .then((cloudStudents) => {
                if (!cancelled && cloudStudents.length > 0) {
                  mergeCloudStudentPhotos(cloudStudents);
                }
                return cloudStudents;
              })
              .catch(() => [] as Partial<Student>[]);

            pullStaffAccountsFromFirestore(cloudUser)
              .then((cloudStaff) => {
                if (cancelled || cloudStaff.length === 0) return;
                const staffById = new Map<string, StaffAccount>(
                  staffAccountsRef.current.map((s) => [s.id, s])
                );
                for (const cs of cloudStaff) {
                  if (!cs?.id) continue;
                  const ex = staffById.get(cs.id);
                  staffById.set(cs.id, ex ? { ...ex, ...cs, password: ex.password } : cs);
                }
                const merged = mergeCanonicalStaffRoster(Array.from(staffById.values()));
                saveLocalStaffAccounts(merged);
                setStaffAccounts(merged);

                if (staffAccess.isAdmin && !isFirestoreWriteQuotaExhausted()) {
                  const duplicatePrincipalsInCloud = cloudStaff.filter((cs) =>
                    isCanonicalPrincipalDuplicate(cs)
                  );
                  if (duplicatePrincipalsInCloud.length > 0) {
                    const canonicalPrincipal = merged.find(
                      (m) => m.id === 'staff_principal_mitu'
                    );
                    if (canonicalPrincipal) {
                      void syncStaffAccountToFirestore(
                        canonicalPrincipal,
                        cloudUser,
                        latestStateRef.current.schoolInfo
                      ).catch(() => {});
                    }
                    for (const dupPrn of duplicatePrincipalsInCloud) {
                      void deleteStaffAccountFromFirestore(dupPrn.id, cloudUser).catch(() => {});
                    }
                  }
                  const duplicateMokhlesInCloud = cloudStaff.filter((cs) =>
                    isCanonicalMokhlesEntrepreneurDuplicate(cs)
                  );
                  if (duplicateMokhlesInCloud.length > 0) {
                    const canonicalMokhles = merged.find((m) => m.id === 'staff_ent_mokhles');
                    if (canonicalMokhles) {
                      void syncStaffAccountToFirestore(
                        canonicalMokhles,
                        cloudUser,
                        latestStateRef.current.schoolInfo
                      ).catch(() => {});
                    }
                    for (const dupMkh of duplicateMokhlesInCloud) {
                      void deleteStaffAccountFromFirestore(dupMkh.id, cloudUser).catch(() => {});
                    }
                  }
                  for (const partnerId of ['staff_ent_mosharraf', 'staff_ent_altaf', 'staff_ent_mokhles']) {
                    const cloudPartner = cloudStaff.find((s) => s?.id === partnerId);
                    const mergedPartner = merged.find((s) => s?.id === partnerId);
                    if (
                      mergedPartner &&
                      (!cloudPartner ||
                        cloudPartner.nameBn !== mergedPartner.nameBn ||
                        cloudPartner.designationBn !== mergedPartner.designationBn ||
                        cloudPartner.staffCode !== mergedPartner.staffCode)
                    ) {
                      void syncStaffAccountToFirestore(
                        mergedPartner,
                        cloudUser,
                        latestStateRef.current.schoolInfo
                      ).catch(() => {});
                    }
                  }
                }
              })
              .catch(() => {});
            pullStaffLeavesFromFirestore(cloudUser)
              .then((cloudLeaves) => {
                if (cancelled || cloudLeaves.length === 0) return;
                setStaffLeaves((prev) => {
                  const byId = new Map<string, StaffLeaveRequest>();
                  for (const l of prev) if (l?.id) byId.set(l.id, l);
                  for (const cl of cloudLeaves) {
                    if (!cl?.id) continue;
                    const ex = byId.get(cl.id);
                    if (!ex || new Date(cl.updatedAt).getTime() >= new Date(ex.updatedAt).getTime()) {
                      byId.set(cl.id, cl);
                    }
                  }
                  const merged = Array.from(byId.values()).sort((a, b) =>
                    b.createdAt.localeCompare(a.createdAt)
                  );
                  saveLocalStaffLeaves(merged);
                  return merged;
                });
              })
              .catch(() => {});
            pullStaffActivitiesFromFirestore(cloudUser)
              .then((cloudActs) => {
                if (cancelled || cloudActs.length === 0) return;
                setStaffActivities((prev) => {
                  const byId = new Map<string, StaffActivityLog>();
                  for (const a of prev) if (a?.id) byId.set(a.id, a);
                  for (const ca of cloudActs) {
                    if (ca?.id) byId.set(ca.id, ca);
                  }
                  const merged = Array.from(byId.values()).sort((a, b) =>
                    b.timestamp.localeCompare(a.timestamp)
                  );
                  saveLocalStaffActivities(merged);
                  return merged;
                });
              })
              .catch(() => {});
            pullLibraryMaterialsFromFirestore(cloudUser)
              .then((cloudMats) => {
                if (cancelled || cloudMats.length === 0) return;
                setLibraryMaterials((prev) => {
                  const merged = new Map<string, LibraryMaterial>();
                  for (const item of prev) merged.set(item.id, item);
                  for (const cm of cloudMats) {
                    const ex = merged.get(cm.id);
                    if (!ex || new Date(cm.updatedAt).getTime() > new Date(ex.updatedAt).getTime()) {
                      merged.set(cm.id, {
                        ...cm,
                        downloadsCount: Math.max(cm.downloadsCount || 0, ex?.downloadsCount || 0),
                      });
                    }
                  }
                  return Array.from(merged.values()).sort(
                    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
                  );
                });
              })
              .catch(() => {});

            if (hasAutoSyncedCloudSessionRef.current !== cloudUser.uid) {
              hasAutoSyncedCloudSessionRef.current = cloudUser.uid;
                const canWriteCloud =
                  staffAccess.canApproveOrWrite &&
                  !isActiveSessionTeacherReadOnly() &&
                  !isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo);
              if (canWriteCloud) {
                const COOLDOWN_24H_MS = 24 * 60 * 60 * 1000;
                const photoSyncKey = `dlikon_auto_photo_sync_v2:${cloudUser.uid}`;
                let photoSyncRecent = false;
                if (typeof window !== 'undefined') {
                  try {
                    const lastMs = Number(window.localStorage.getItem(photoSyncKey) || '0');
                    photoSyncRecent = Number.isFinite(lastMs) && Date.now() - lastMs < COOLDOWN_24H_MS;
                  } catch {
                    photoSyncRecent = false;
                  }
                }
                if (!photoSyncRecent && !isFirestoreWriteQuotaExhausted()) {
                  cloudStudentsPromise
                    .then((preloaded) =>
                      syncAllPhotosToCloudWithUser(cloudUser, preloaded.length > 0 ? preloaded : undefined)
                    )
                    .then((res) => {
                      if (res.ok && typeof window !== 'undefined') {
                        try {
                          window.localStorage.setItem(photoSyncKey, String(Date.now()));
                        } catch {
                          // Ignore storage error
                        }
                      }
                    })
                    .catch(() => {});
                }

                const academicSyncKey = `dlikon_auto_academic_cloud_sync_v3:${cloudUser.uid}`;
                const buildAcademicDigest = () => {
                  const s = latestStateRef.current;
                  const recList = Object.values(s.examRecords || {});
                  const subList = Object.values(s.markEntrySubmissions || {});
                  const slipList = Object.values(s.finalMeritSlips || {});
                  const maxRec = recList.reduce((m, r) => (r?.updatedAt && r.updatedAt > m ? r.updatedAt : m), '');
                  const maxSub = subList.reduce((m, r) => {
                    const t = r?.updatedAt || r?.submittedAt || '';
                    return t > m ? t : m;
                  }, '');
                  const maxSlip = slipList.reduce((m, r) => (r?.updatedAt && r.updatedAt > m ? r.updatedAt : m), '');
                  return `${recList.length}:${maxRec}|${subList.length}:${maxSub}|${slipList.length}:${maxSlip}`;
                };
                const currentDigest = buildAcademicDigest();
                let academicAlreadySynced = false;
                if (typeof window !== 'undefined') {
                  try {
                    const raw = window.localStorage.getItem(academicSyncKey);
                    if (raw) {
                      const parsed = JSON.parse(raw) as { ts?: number; digest?: string };
                      if (
                        parsed?.digest === currentDigest &&
                        typeof parsed.ts === 'number' &&
                        Date.now() - parsed.ts < COOLDOWN_24H_MS
                      ) {
                        academicAlreadySynced = true;
                      }
                    }
                  } catch {
                    academicAlreadySynced = false;
                  }
                }
                if (!academicAlreadySynced && !isFirestoreWriteQuotaExhausted()) {
                  academicBackfillTimer = setTimeout(async () => {
                    academicBackfillTimer = null;
                    if (
                      cancelled ||
                      isFirestoreWriteQuotaExhausted() ||
                      isActiveSessionTeacherReadOnly() ||
                      isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
                    ) {
                      return;
                    }
                    const snap = latestStateRef.current;
                    const recordsToBackfill: StudentExamRecord[] = [];
                    for (const rec of Object.values(snap.examRecords || {})) {
                      if (!rec?.id || !rec?.studentId) continue;
                      const knownTs = cloudKnownExamIdsRef.current.get(rec.id);
                      const localMs = Date.parse(rec.updatedAt || '') || 0;
                      const knownMs = knownTs ? Date.parse(knownTs) || 0 : 0;
                      if (knownTs === undefined || localMs > knownMs) {
                        recordsToBackfill.push(rec);
                      }
                    }

                    const subsToBackfill: MarkEntrySubmission[] = [];
                    for (const sub of Object.values(snap.markEntrySubmissions || {})) {
                      if (!sub?.id || !sub?.examId || !sub?.classId || !sub?.subjectId) continue;
                      const knownTs = cloudKnownSubmissionIdsRef.current.get(sub.id);
                      const localMs = Date.parse(sub.updatedAt || sub.submittedAt || '') || 0;
                      const knownMs = knownTs ? Date.parse(knownTs) || 0 : 0;
                      if (knownTs === undefined || localMs > knownMs) {
                        subsToBackfill.push(sub);
                      }
                    }

                    const slipsToBackfill: StudentFinalMeritSlip[] = [];
                    for (const slip of Object.values(snap.finalMeritSlips || {})) {
                      if (!slip?.id || !slip?.studentId) continue;
                      const knownTs = cloudKnownSlipIdsRef.current.get(slip.id);
                      const localMs = Date.parse(slip.updatedAt || '') || 0;
                      const knownMs = knownTs ? Date.parse(knownTs) || 0 : 0;
                      if (knownTs === undefined || localMs > knownMs) {
                        slipsToBackfill.push(slip);
                      }
                    }

                    try {
                      await upsertSchoolConfigInFirestore(
                        snap.classes,
                        latestExamMetaRef.current.examTerms,
                        snap.schoolInfo,
                        cloudUser
                      );
                      const results = await Promise.all([
                        recordsToBackfill.length > 0
                          ? upsertExamRecordsInFirestore(
                              recordsToBackfill,
                              cloudUser,
                              snap.schoolInfo,
                              snap.students
                            )
                          : Promise.resolve({ ok: true }),
                        subsToBackfill.length > 0
                          ? upsertMarkSubmissionsInFirestore(subsToBackfill, cloudUser, snap.schoolInfo)
                          : Promise.resolve({ ok: true }),
                        slipsToBackfill.length > 0
                          ? upsertFinalMeritSlipsBatchInFirestore(
                              slipsToBackfill,
                              snap.students,
                              cloudUser,
                              snap.schoolInfo
                            )
                          : Promise.resolve({ ok: true }),
                      ]);
                      const allOk = results.every((r) => Boolean(r?.ok)) && !isFirestoreWriteQuotaExhausted();
                      if (allOk && typeof window !== 'undefined') {
                        try {
                          window.localStorage.setItem(
                            academicSyncKey,
                            JSON.stringify({ ts: Date.now(), digest: buildAcademicDigest() })
                          );
                        } catch {
                          // Ignore storage error
                        }
                      }
                    } catch {
                      // Leave unset so next wake/refresh retries cleanly
                    }
                  }, 10000);
                }
              }
            }
          }
        })
        .catch(() => {
          if (!cancelled) setCloudPushAuthorized(false);
        });
    };

    runAuthorizationAndSync();

    const reportCloudReadError = (label: string, err: unknown) => {
      if (cancelled) return;
      if (isQuotaExhaustedError(err)) {
        markFirestoreWriteQuotaExhausted(err);
        setCloudSyncError('আজকের Firebase ক্লাউড কোটা পূর্ণ হয়েছে — লোকাল ডেটা সচল আছে।');
        return;
      }
      const code = String((err as any)?.code || '').toLowerCase();
      if (code.includes('permission-denied')) {
        setCloudSyncError(
          `ক্লাউড ডেটা পড়তে অনুমতি পাওয়া যায়নি (${label})। অনুমোদিত Google অ্যাকাউন্ট (${cloudUser.email || 'অজানা'}) দিয়ে সাইন ইন আছেন কি না যাচাই করুন।`
        );
      }
    };

    unsubStudentsCloud = subscribeCloudStudents(
      cloudUser,
      (cloudStudents) => {
        if (cancelled || cloudStudents.length === 0) return;
        mergeCloudStudentPhotos(cloudStudents);
      },
      (err) => reportCloudReadError('শিক্ষার্থী', err)
    );

    unsubSchoolConfigCloud = subscribeCloudSchoolConfig(cloudUser, (cfg) => {
      applyPulledSchoolConfig(cfg);
    });

    const unsubMirror = subscribeBootstrapGuardianSubscribersMirror(
      cloudUser,
      () =>
        latestStateRef.current.students.map((s) => ({
          ...s,
          portalUserId: getStudentPortalId(s),
        })),
      (err) => {
        if (isQuotaExhaustedError(err) || isFirestoreWriteQuotaExhausted()) {
          markFirestoreWriteQuotaExhausted(err);
          if (!cancelled) {
            setCloudSyncError(
              'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
            );
          }
          return;
        }
        scheduleCloudReconnect();
      }
    );

    const unsub = subscribeCloudSecurityLogs(
      cloudUser,
      (cloudLogs) => {
        if (cancelled) return;
        cloudReconnectAttemptsRef.current = 0;
        setCloudSyncError(
          isFirestoreWriteQuotaExhausted()
            ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
            : null
        );
        setCloudConnectionStatus('connected');
        setServerSyncStatus('synced');
        setLastSyncedTime(
          new Date().toLocaleTimeString('bn-BD', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        mergeCloudSecurityLogsIntoState(cloudLogs);
      },
      (err) => {
        if (cancelled) return;
        if (isQuotaExhaustedError(err) || isFirestoreWriteQuotaExhausted()) {
          markFirestoreWriteQuotaExhausted(err);
          setCloudSyncError(
            'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
          );
          return;
        }
        const msg = err?.message || '';
        if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
          setCloudSyncError('ক্লাউড সিঙ্ক পাঠ/শুনতে অনুমতি সমস্যা হয়েছে — স্বয়ংক্রিয়ভাবে পুনরায় চেষ্টা চলছে।');
        } else {
          setCloudSyncError('Google ক্লাউড সংযোগ সাময়িক বিচ্ছিন্ন — স্বয়ংক্রিয়ভাবে পুনরায় যুক্ত হচ্ছে...');
        }
        scheduleCloudReconnect();
      },
      { isStaffOrAdmin: cloudPushAuthorizedRef.current === true }
    );

    const unsubStaffAtt = subscribeCloudStaffAttendance(
      cloudUser,
      (records, isInitialSnapshot) => {
        if (cancelled) return;
        const wasBaselineDone = hasStaffCloudBaselineRef.current;
        hasStaffCloudBaselineRef.current = true;
        if (isInitialSnapshot || !wasBaselineDone) {
          for (const rec of records) {
            if (!rec?.id) continue;
            const act: 'checkin' | 'checkout' = rec.action || (rec.checkOutTime ? 'checkout' : 'checkin');
            const tsLabel = act === 'checkout' ? rec.checkOutTime || rec.checkInTime : rec.checkInTime;
            seenStaffEventIdsRef.current.add(`${rec.id}::${act}::${tsLabel || ''}`);
          }
          mergeCloudStaffAttendanceIntoState(records);
          return;
        }
        const nowMs = Date.now();
        for (const rec of records) {
          const recTs = rec.serverTimestamp || 0;
          if (recTs > nowMs - 20 * 60 * 1000) {
            recordRealtimeStaffAttendance(rec, rec.action);
          } else {
            mergeCloudStaffAttendanceIntoState([rec]);
          }
        }
      },
      () => {
        // Non-fatal: security logs stream drives reconnect backoff
      }
    );

    const unsubDailyAtt = subscribeCloudDailyAttendance(
      cloudUser,
      (cloudRecords) => {
        if (cancelled || cloudRecords.length === 0) return;
        suppressNextAutoPushRef.current = true;
        setAttendanceRecords((prev) => {
          const next = { ...prev };
          for (const incoming of cloudRecords) {
            if (!incoming?.id || !incoming?.records) continue;
            const existing = next[incoming.id];
            next[incoming.id] = existing
              ? {
                  ...existing,
                  ...incoming,
                  records: {
                    ...(existing.records || {}),
                    ...incoming.records,
                  },
                }
              : incoming;
          }
          return next;
        });
      },
      () => {
        // Non-fatal
      }
    );

    // School lock policy listener is attached inside runAuthorizationAndSync only for authorized/owner accounts

    const unsubStaffLeaves = subscribeCloudStaffLeaves(
      cloudUser,
      (cloudLeaves) => {
        if (cancelled || cloudLeaves.length === 0) return;
        setStaffLeaves((prev) => {
          const byId = new Map<string, StaffLeaveRequest>();
          for (const l of prev) if (l?.id) byId.set(l.id, l);
          for (const cl of cloudLeaves) {
            if (!cl?.id) continue;
            const ex = byId.get(cl.id);
            if (!ex || new Date(cl.updatedAt).getTime() >= new Date(ex.updatedAt).getTime()) {
              byId.set(cl.id, cl);
            }
          }
          const merged = Array.from(byId.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
          saveLocalStaffLeaves(merged);
          return merged;
        });
      },
      () => {
        // Non-fatal
      }
    );

    hasCloudInvitesBaselineRef.current = false;
    const unsubInvitesCloud = subscribeCloudSignupInvites(
      cloudUser,
      (list) => {
        if (!cancelled) {
          hasCloudInvitesBaselineRef.current = true;
          setCloudSignupInvites((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
        }
      },
      () => {}
    );

    const unsubPresenceCloud = subscribeCloudDevicePresence(
      cloudUser,
      (list) => {
        if (!cancelled) {
          setCloudDevicePresence((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
        }
      },
      () => {}
    );

    const unsubGuardianSubsCloud = subscribeCloudGuardianSubscribersForAdmin(
      cloudUser,
      (list) => {
        if (!cancelled) {
          setCloudGuardianSubscribers((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
        }
      },
      () => {}
    );

    const unsubFinalMeritSlips = subscribeCloudFinalMeritSlips(
      cloudUser,
      (slipsList) => {
        if (cancelled) return;
        for (const item of slipsList) {
          if (item && item.id) {
            cloudKnownSlipIdsRef.current.set(item.id, item.updatedAt || '');
          }
        }
        if (slipsList.length === 0) return;
        const incomingMap: Record<string, StudentFinalMeritSlip> = {};
        for (const item of slipsList) {
          if (item && item.id) incomingMap[item.id] = item;
        }
        suppressNextAutoPushRef.current = true;
        setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, incomingMap));
      },
      (err) => reportCloudReadError('মেরিট শিট', err)
    );

    const unsubExamRecords = subscribeCloudExamRecords(
      cloudUser,
      (recordsMap) => {
        if (cancelled) return;
        for (const [id, rec] of Object.entries(recordsMap)) {
          if (id && rec) {
            cloudKnownExamIdsRef.current.set(id, rec.updatedAt || '');
          }
        }
        if (Object.keys(recordsMap).length === 0) return;
        suppressNextAutoPushRef.current = true;
        setExamRecords((prev) => {
          const merged = mergeExamRecordsMaps(prev, recordsMap);
          return JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged;
        });
      },
      (err) => reportCloudReadError('নম্বর শিট', err)
    );

    const unsubMarkSubmissions = subscribeCloudMarkEntrySubmissions(
      cloudUser,
      (subsMap) => {
        if (cancelled) return;
        for (const [id, sub] of Object.entries(subsMap)) {
          if (id && sub) {
            cloudKnownSubmissionIdsRef.current.set(id, sub.updatedAt || sub.submittedAt || '');
          }
        }
        if (Object.keys(subsMap).length === 0) return;
        suppressNextAutoPushRef.current = true;
        setMarkEntrySubmissions((prev) => mergeMarkEntrySubmissionsMap(prev, subsMap));
      },
      (err) => reportCloudReadError('নম্বর সাবমিশন', err)
    );

    const mergeDailyTrackersIntoState = (incomingMap: Record<string, StudentDailyTrackingEntry>) => {
      if (cancelled || !incomingMap || Object.keys(incomingMap).length === 0) return;
      suppressNextAutoPushRef.current = true;
      setStudentDailyTrackers((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [k, incoming] of Object.entries(incomingMap)) {
          if (!incoming?.key) continue;
          const existing = next[k];
          const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
          const incomingMs = incoming.updatedAt ? Date.parse(incoming.updatedAt) || 0 : 0;
          if (!existing || incomingMs >= existingMs) {
            if (JSON.stringify(existing) !== JSON.stringify(incoming)) {
              next[k] = incoming;
              changed = true;
            }
          }
        }
        return changed ? next : prev;
      });
    };

    const mergeDailyDiariesListIntoState = (items: DailyClassDiaryEntry[]) => {
      if (cancelled || !Array.isArray(items) || items.length === 0) return;
      suppressNextAutoPushRef.current = true;
      setDailyDiaries((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const item of items) {
          if (!item?.id || deletedDailyDiaryIdsRef.current.has(item.id)) continue;
          const existing = next[item.id];
          const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
          const incomingMs = item.updatedAt ? Date.parse(item.updatedAt) || 0 : 0;
          if (!existing || incomingMs >= existingMs) {
            if (JSON.stringify(existing) !== JSON.stringify(item)) {
              next[item.id] = item;
              changed = true;
            }
          }
        }
        return changed ? next : prev;
      });
    };

    const resolveActiveGuardianClassId = (): string | undefined => {
      const sess = getActivePortalSession();
      if (sess?.role !== 'student') return undefined;
      const stu = latestStateRef.current.students.find((s) => s.id === sess.accountId);
      return stu?.classId || undefined;
    };

    const mergeDevelopmentProfilesIntoState = (
      incomingMap: Record<string, StudentDevelopmentProfile>
    ) => {
      if (cancelled || !incomingMap || Object.keys(incomingMap).length === 0) return;
      suppressNextAutoPushRef.current = true;
      setStudentDevelopmentProfiles((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [k, incoming] of Object.entries(incomingMap)) {
          if (!incoming?.studentId) continue;
          const existing = next[k];
          const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
          const incomingMs = incoming.updatedAt ? Date.parse(incoming.updatedAt) || 0 : 0;
          if (!existing || incomingMs >= existingMs) {
            if (JSON.stringify(existing) !== JSON.stringify(incoming)) {
              next[k] = incoming;
              changed = true;
            }
          }
        }
        return changed ? next : prev;
      });
    };

    const mergeTrackingEventsIntoState = (incomingList: StudentTrackingEvent[]) => {
      if (cancelled || !Array.isArray(incomingList) || incomingList.length === 0) return;
      suppressNextAutoPushRef.current = true;
      setStudentTrackingEvents((prev) => {
        const byId = new Map<string, StudentTrackingEvent>();
        for (const ev of prev) if (ev?.id) byId.set(ev.id, ev);
        let added = false;
        for (const ev of incomingList) {
          if (!ev?.id) continue;
          if (!byId.has(ev.id)) {
            byId.set(ev.id, ev);
            added = true;
          }
        }
        if (!added) return prev;
        return Array.from(byId.values())
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, 2500);
      });
    };

    const unsubDailyTrackers = subscribeCloudStudentDailyTrackers(
      cloudUser,
      (trackersMap) => mergeDailyTrackersIntoState(trackersMap),
      (err) => reportCloudReadError('দৈনিক ট্র্যাকার', err)
    );

    const unsubDevelopmentProfiles = subscribeCloudStudentDevelopmentProfiles(
      cloudUser,
      (profilesMap) => mergeDevelopmentProfilesIntoState(profilesMap),
      (err) => reportCloudReadError('শিক্ষার্থী দক্ষতা প্রোফাইল', err)
    );

    const unsubTrackingEvents = subscribeCloudStudentTrackingEvents(
      cloudUser,
      (eventsList) => mergeTrackingEventsIntoState(eventsList),
      (err) => reportCloudReadError('শ্রেণি ট্র্যাকিং লগ', err)
    );

    const unsubLibraryMaterials = subscribeCloudLibraryMaterials(
      cloudUser,
      (cloudItems) => {
        if (cancelled || !Array.isArray(cloudItems) || cloudItems.length === 0) return;
        suppressNextAutoPushRef.current = true;
        setLibraryMaterials((prev) => {
          const byId = new Map<string, LibraryMaterial>();
          for (const item of prev) if (item?.id) byId.set(item.id, item);
          let changed = false;
          for (const incoming of cloudItems) {
            if (!incoming?.id) continue;
            const existing = byId.get(incoming.id);
            const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
            const incomingMs = incoming.updatedAt ? Date.parse(incoming.updatedAt) || 0 : 0;
            if (!existing || incomingMs >= existingMs) {
              if (JSON.stringify(existing) !== JSON.stringify(incoming)) {
                byId.set(incoming.id, incoming);
                changed = true;
              }
            }
          }
          if (!changed) return prev;
          return Array.from(byId.values()).sort((a, b) =>
            (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
          );
        });
      },
      (err) => reportCloudReadError('ডিজিটাল লাইব্রেরি', err)
    );

    const unsubDailyDiaries = subscribeCloudDailyDiaries(
      cloudUser,
      { studentClassId: resolveActiveGuardianClassId() },
      (diariesList) => mergeDailyDiariesListIntoState(diariesList),
      (err) => reportCloudReadError('শ্রেণি ডাইরী', err)
    );

    // Immediate catch-up pull in case scans occurred while offline or waking from sleep
    pullLatestCloudSecurityLogs(cloudUser)
      .then((logs) => {
        if (cancelled) return;
        mergeCloudSecurityLogsIntoState(logs);
      })
      .catch(() => {});

    pullLatestCloudStaffAttendance(cloudUser)
      .then((recs) => {
        if (cancelled) return;
        mergeCloudStaffAttendanceIntoState(recs);
      })
      .catch(() => {});

    pullLatestCloudDailyAttendance(cloudUser)
      .then((recs) => {
        if (cancelled || recs.length === 0) return;
        suppressNextAutoPushRef.current = true;
        setAttendanceRecords((prev) => {
          const next = { ...prev };
          for (const incoming of recs) {
            if (!incoming?.id || !incoming?.records) continue;
            const existing = next[incoming.id];
            next[incoming.id] = existing
              ? {
                  ...existing,
                  ...incoming,
                  records: {
                    ...(existing.records || {}),
                    ...incoming.records,
                  },
                }
              : incoming;
          }
          return next;
        });
      })
      .catch(() => {});

    pullLatestCloudStudentDailyTrackers(cloudUser)
      .then((trackersMap) => mergeDailyTrackersIntoState(trackersMap))
      .catch(() => {});

    pullLatestCloudStudentDevelopmentProfiles(cloudUser)
      .then((profilesMap) => mergeDevelopmentProfilesIntoState(profilesMap))
      .catch(() => {});

    pullLatestCloudStudentTrackingEvents(cloudUser)
      .then((eventsList) => mergeTrackingEventsIntoState(eventsList))
      .catch(() => {});

    pullLatestCloudDailyDiaries(cloudUser, resolveActiveGuardianClassId())
      .then((diariesList) => mergeDailyDiariesListIntoState(diariesList))
      .catch(() => {});

    const handleCloudOnline = () => {
      if (cancelled) return;
      cloudReconnectAttemptsRef.current = 0;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      setCloudSyncError(null);
      setCloudConnectionStatus('reconnecting');
      setCloudReconnectNonce((n) => n + 1);
    };

    const handleCloudOffline = () => {
      if (cancelled) return;
      setCloudConnectionStatus('reconnecting');
      setCloudSyncError('ইন্টারনেট বিচ্ছিন্ন — সংযোগ ফিরলেই স্বয়ংক্রিয়ভাবে যুক্ত হবে...');
    };

    const handleCloudWake = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (cloudPushAuthorizedRef.current !== true) {
        runAuthorizationAndSync();
      }
      if (
        cloudConnectionStatusRef.current === 'reconnecting' ||
        cloudConnectionStatusRef.current === 'error'
      ) {
        cloudReconnectAttemptsRef.current = 0;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        setCloudReconnectNonce((n) => n + 1);
      } else {
        pullLatestCloudSecurityLogs(cloudUser, {
          isStaffOrAdmin: cloudPushAuthorizedRef.current === true,
        })
          .then((logs) => {
            if (!cancelled) {
              setCloudConnectionStatus('connected');
              setCloudSyncError(
                isFirestoreWriteQuotaExhausted()
                  ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
                  : null
              );
              mergeCloudSecurityLogsIntoState(logs);
            }
          })
          .catch((err) => {
            if (!isQuotaExhaustedError(err)) {
              scheduleCloudReconnect();
            }
          });
        pullLatestCloudStaffAttendance(cloudUser)
          .then((recs) => {
            if (!cancelled) mergeCloudStaffAttendanceIntoState(recs);
          })
          .catch(() => {});
        pullLatestCloudDailyAttendance(cloudUser)
          .then((recs) => {
            if (cancelled || recs.length === 0) return;
            suppressNextAutoPushRef.current = true;
            setAttendanceRecords((prev) => {
              const next = { ...prev };
              for (const incoming of recs) {
                if (!incoming?.id || !incoming?.records) continue;
                const existing = next[incoming.id];
                next[incoming.id] = existing
                  ? {
                      ...existing,
                      ...incoming,
                      records: {
                        ...(existing.records || {}),
                        ...incoming.records,
                      },
                    }
                  : incoming;
              }
              return next;
            });
          })
          .catch(() => {});
        pullLatestCloudStudentDailyTrackers(cloudUser)
          .then((trackersMap) => mergeDailyTrackersIntoState(trackersMap))
          .catch(() => {});
        pullLatestCloudStudentDevelopmentProfiles(cloudUser)
          .then((profilesMap) => mergeDevelopmentProfilesIntoState(profilesMap))
          .catch(() => {});
        pullLatestCloudStudentTrackingEvents(cloudUser)
          .then((eventsList) => mergeTrackingEventsIntoState(eventsList))
          .catch(() => {});
        pullLatestCloudDailyDiaries(cloudUser, resolveActiveGuardianClassId())
          .then((diariesList) => mergeDailyDiariesListIntoState(diariesList))
          .catch(() => {});
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleCloudOnline);
      window.addEventListener('offline', handleCloudOffline);
      window.addEventListener('focus', handleCloudWake);
      document.addEventListener('visibilitychange', handleCloudWake);
    }

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (academicBackfillTimer) clearTimeout(academicBackfillTimer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleCloudOnline);
        window.removeEventListener('offline', handleCloudOffline);
        window.removeEventListener('focus', handleCloudWake);
        document.removeEventListener('visibilitychange', handleCloudWake);
      }
      unsub();
      unsubMirror();
      unsubStaffAtt();
      unsubDailyAtt();
      unsubStaffLeaves();
      unsubLockPolicy();
      unsubStudentsCloud();
      unsubSchoolConfigCloud();
      unsubInvitesCloud();
      unsubPresenceCloud();
      unsubGuardianSubsCloud();
      unsubFinalMeritSlips();
      unsubExamRecords();
      unsubMarkSubmissions();
      unsubDailyTrackers();
      unsubDevelopmentProfiles();
      unsubTrackingEvents();
      unsubLibraryMaterials();
      unsubDailyDiaries();
    };
  }, [
    cloudUser,
    cloudReconnectNonce,
    syncAllPhotosToCloudWithUser,
    mergeCloudStudentPhotos,
    mergeCloudSecurityLogsIntoState,
    mergeCloudStaffAttendanceIntoState,
    recordRealtimeStaffAttendance,
  ]);

  // Dedicated re-subscription for guardian daily diaries once student classId resolves after mount
  const activeGuardianStudentClassId = useMemo(() => {
    const sess = getActivePortalSession();
    if (sess?.role !== 'student') return '';
    const stu = students.find((s) => s.id === sess.accountId);
    return stu?.classId || '';
  }, [students]);

  useEffect(() => {
    if (!cloudUser?.emailVerified || !activeGuardianStudentClassId) return;
    let cancelled = false;
    const mergeDiaries = (items: DailyClassDiaryEntry[]) => {
      if (cancelled || !Array.isArray(items) || items.length === 0) return;
      suppressNextAutoPushRef.current = true;
      setDailyDiaries((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const item of items) {
          if (!item?.id || deletedDailyDiaryIdsRef.current.has(item.id)) continue;
          const existing = next[item.id];
          const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
          const incomingMs = item.updatedAt ? Date.parse(item.updatedAt) || 0 : 0;
          if (!existing || incomingMs >= existingMs) {
            if (JSON.stringify(existing) !== JSON.stringify(item)) {
              next[item.id] = item;
              changed = true;
            }
          }
        }
        return changed ? next : prev;
      });
    };
    const unsub = subscribeCloudDailyDiaries(
      cloudUser,
      { studentClassId: activeGuardianStudentClassId },
      mergeDiaries
    );
    pullLatestCloudDailyDiaries(cloudUser, activeGuardianStudentClassId)
      .then(mergeDiaries)
      .catch(() => {});
    return () => {
      cancelled = true;
      unsub();
    };
  }, [cloudUser, activeGuardianStudentClassId]);

  // Debounced push of classes, examTerms & schoolInfo config to Firestore when Admin/Principal updates them
  useEffect(() => {
    if (!isInitialServerLoadDone.current) return;
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(schoolInfo)) return;
    if (!cloudUser?.emailVerified || !cloudStaffAccess.canApproveOrWrite) return;
    if (isFirestoreWriteQuotaExhausted()) return;
    if (skipNextCloudConfigPushRef.current) {
      skipNextCloudConfigPushRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void upsertSchoolConfigInFirestore(
        classes,
        examTerms,
        schoolInfo,
        cloudUser
      ).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [classes, examTerms, schoolInfo, cloudUser, cloudStaffAccess.canApproveOrWrite]);

  // Listen for official portal login / session updates to trigger immediate server referral sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSessionUpdated = () => setOfficialSessionSignal((n) => n + 1);
    window.addEventListener('dlikon-official-session-updated', onSessionUpdated);
    return () => window.removeEventListener('dlikon-official-session-updated', onSessionUpdated);
  }, []);

  // Keep localStorage + Express server + Firestore aligned for referral invites & device presence
  useEffect(() => {
    const localList = getLocalSignupInvites();
    const mergedInvites = mergeSignupInviteLists(localList, cloudSignupInvites);
    if (mergedInvites.length > 0 && cloudSignupInvites.length > 0) {
      saveLocalSignupInvites(mergedInvites);
    }

    if (
      cloudUser?.emailVerified &&
      hasCloudInvitesBaselineRef.current &&
      !isFirestoreWriteQuotaExhausted() &&
      mergedInvites.length > 0
    ) {
      const cloudById = new Map(cloudSignupInvites.map((c) => [c.id, c]));
      for (const rawInv of mergedInvites.slice(0, 100)) {
        if (!rawInv?.id) continue;
        const inv = normalizeSignupInviteDisplay(rawInv);
        const cm = cloudById.get(inv.id);
        if (
          !cm ||
          cm.registeredNameBn !== inv.registeredNameBn ||
          (inv.status === 'used' && cm.status === 'pending') ||
          (inv.status === 'revoked' && cm.status !== 'revoked')
        ) {
          void pushSignupInviteToFirestore(inv, cloudUser, latestStateRef.current.schoolInfo).catch(() => {});
        }
      }
    }

    const headers = getOfficialAuthHeaders();
    if (!headers.Authorization) return;
    if (
      mergedInvites.length === 0 &&
      cloudDevicePresence.length === 0 &&
      cloudGuardianSubscribers.length === 0
    ) {
      return;
    }

    const sig = `${headers.Authorization.slice(-12)}|${mergedInvites.map((i) => `${i.id}:${i.status}:${i.registeredNameBn}`).join(',')}|p:${cloudDevicePresence.length}:${cloudDevicePresence.reduce((m, p) => Math.max(m, p.lastSeenAt || 0), 0)}|g:${cloudGuardianSubscribers.length}`;
    if (sig === lastReferralServerSyncSigRef.current) return;
    lastReferralServerSyncSigRef.current = sig;

    void safeFetchJson(
      '/api/auth/invites/sync',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          invites: mergedInvites,
          devicePresence: cloudDevicePresence,
          guardianSubscribers: cloudGuardianSubscribers,
        }),
      },
      12000
    ).then((res) => {
      if (!res.reachable || !res.ok) {
        lastReferralServerSyncSigRef.current = '';
      }
    });
  }, [
    cloudUser,
    cloudSignupInvites,
    cloudDevicePresence,
    cloudGuardianSubscribers,
    officialSessionSignal,
  ]);

  const registerGuardianCloudSubscription = useCallback(
    async (
      student: Student,
      options?: { forceRefresh?: boolean }
    ): Promise<{
      ok: boolean;
      status: 'bound' | 'needs_official_init' | 'error';
      error?: string;
      quotaExhausted?: boolean;
    }> => {
      if (!cloudUser || !cloudUser.emailVerified) {
        return { ok: false, status: 'error', error: 'গুগল ক্লাউড সিঙ্ক যুক্ত নেই।' };
      }
      const portalId = getStudentPortalId(student);
      const alreadyCached =
        !options?.forceRefresh && isGuardianBindingCachedLocally(student, portalId, cloudUser.uid);
      if (alreadyCached) {
        setCloudGuardianBindingStateIfChanged({ status: 'bound', studentId: student.id });
        if (!isFirestoreWriteQuotaExhausted()) {
          void registerGuardianSubscription(student, portalId, cloudUser).catch(() => {});
        }
        return { ok: true, status: 'bound' };
      }
      setCloudGuardianBindingStateIfChanged({ status: 'binding', studentId: student.id });
      try {
        await registerGuardianSubscription(student, portalId, cloudUser, options);
        setCloudGuardianBindingStateIfChanged({ status: 'bound', studentId: student.id });
        setCloudSyncError(
          isFirestoreWriteQuotaExhausted()
            ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
            : null
        );
        return { ok: true, status: 'bound' };
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (isQuotaExhaustedError(err) || msg.includes('RESOURCE_EXHAUSTED') || isFirestoreWriteQuotaExhausted()) {
          const reason =
            'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভারে লাইভ অ্যালার্ম সচল আছে।';
          setCloudGuardianBindingStateIfChanged({
            status: 'error',
            studentId: student.id,
            error: reason,
          });
          setCloudSyncError(reason);
          return { ok: false, status: 'error', error: reason, quotaExhausted: true };
        }
        if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
          const reason =
            'স্কুলের অফিস স্ক্যানার ফোন থেকে প্রথমবার "Google ক্লাউড পুশ" চালু করলেই এই অভিভাবক ডিভাইস স্বয়ংক্রিয়ভাবে যুক্ত হবে।';
          setCloudGuardianBindingStateIfChanged({
            status: 'needs_official_init',
            studentId: student.id,
            error: reason,
          });
          return { ok: false, status: 'needs_official_init', error: reason };
        }
        const isOfflineErr =
          msg.includes('offline') ||
          msg.includes('unavailable') ||
          msg.includes('network') ||
          (typeof navigator !== 'undefined' && navigator.onLine === false);
        const errText = isOfflineErr
          ? 'ইন্টারনেট সংযোগ বিচ্ছিন্ন — নেটওয়ার্ক ফিরলেই ডিভাইসটি স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
          : 'অভিভাবক ডিভাইস ক্লাউডে যুক্ত করতে সমস্যা হয়েছে — স্বয়ংক্রিয়ভাবে পুনরায় চেষ্টা চলছে।';
        setCloudGuardianBindingStateIfChanged({
          status: 'error',
          studentId: student.id,
          error: errText,
        });
        return { ok: false, status: 'error', error: errText };
      }
    },
    [cloudUser, setCloudGuardianBindingStateIfChanged]
  );

  const reconnectCloudSync = useCallback(async (): Promise<void> => {
    cloudReconnectAttemptsRef.current = 0;
    if (!isFirestoreWriteQuotaExhausted()) {
      setCloudSyncError(null);
    }
    if (!cloudUser || !cloudUser.emailVerified) {
      setCloudConnectionStatus('idle');
      return;
    }
    setCloudConnectionStatus('reconnecting');
    setCloudReconnectNonce((n) => n + 1);
    try {
      const logs = await pullLatestCloudSecurityLogs(cloudUser, {
        isStaffOrAdmin: cloudPushAuthorizedRef.current === true,
      });
      mergeCloudSecurityLogsIntoState(logs);
      setCloudConnectionStatus('connected');
      setCloudSyncError(
        isFirestoreWriteQuotaExhausted()
          ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
          : null
      );
    } catch {
      // Auto-retry effect will handle reconnect loop
    }
  }, [cloudUser, mergeCloudSecurityLogsIntoState]);

  const authorizeScannerUid = useCallback(
    async (scannerUid: string, scannerEmail?: string): Promise<{ ok: boolean; message: string }> => {
      if (!cloudUser || !cloudUser.emailVerified) {
        return { ok: false, message: 'প্রথমে মূল অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।' };
      }
      const trimmedUid = scannerUid.trim();
      if (!trimmedUid) {
        return { ok: false, message: 'স্ক্যানার ফোনের UID লিখুন।' };
      }
      try {
        await authorizeScannerUidInFirestore(trimmedUid, scannerEmail, cloudUser);
        return {
          ok: true,
          message: `✓ স্ক্যানার UID (${trimmedUid.slice(0, 8)}...) সফলভাবে অনুমোদিত হয়েছে!`,
        };
      } catch (err: any) {
        return {
          ok: false,
          message: err?.message || 'স্ক্যানার অনুমোদন করতে ব্যর্থ হয়েছে।',
        };
      }
    },
    [cloudUser]
  );

  const connectCloudSync = useCallback(async (): Promise<boolean> => {
    setCloudSyncError(null);
    setCloudUnauthorizedDomain(null);
    const res = await signInWithGoogleCloudSync();
    if (res.redirecting) {
      return true;
    }
    if (!res.ok) {
      setCloudSyncError(res.message || 'ক্লাউড সিঙ্ক ব্যর্থ হয়েছে।');
      if (res.unauthorizedDomain) {
        setCloudUnauthorizedDomain(res.unauthorizedDomain);
      }
      return false;
    }
    if (res.user) {
      try {
        const staffAccess = await checkCloudStaffAccess(res.user);
        setCloudStaffAccess(staffAccess);
        setCloudPushAuthorized(staffAccess.authorized);
        if (staffAccess.authorized) {
          if (staffAccess.isAdmin) {
            await ensureSchoolDocument(res.user, latestStateRef.current.schoolInfo).catch(() => {});
            await syncAuthorizedStaffEmailsToFirestore(
              staffAccountsRef.current,
              res.user,
              latestStateRef.current.schoolInfo
            ).catch(() => {});
          }
          hasAutoSyncedCloudSessionRef.current = res.user.uid;
          await syncAllPhotosToCloudWithUser(res.user).catch(() => {});
        }
      } catch {
        setCloudPushAuthorized(false);
      }
    }
    return true;
  }, [syncAllPhotosToCloudWithUser]);

  const disconnectCloudSync = useCallback(async (): Promise<void> => {
    hasAutoSyncedCloudSessionRef.current = null;
    setCloudPushAuthorized(null);
    setCloudStaffAccess({
      authorized: false,
      isSchoolWideReader: false,
      canApproveOrWrite: false,
      isAdmin: false,
      role: 'none',
    });
    setCloudGuardianBindingStateIfChanged({ status: 'idle' });
    await signOutCloudSync();
  }, []);

  // Keep a reference to latest state so pushToServer doesn't need to recreate on every render
  const latestStateRef = useRef({
    schoolInfo,
    classes,
    students,
    examRecords,
    syllabi,
    notes,
    questionPapers,
    libraryMaterials,
    smsLogs,
    smsGatewayConfig,
    attendanceRecords,
    calendarEvents,
    examRoutines,
    entrepreneurPayouts,
    handwritingAssessments,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    dailyDiaries,
    finalMeritSlips,
    markEntrySubmissions,
    staffRequisitions,
    feeHeads,
    feeInvoices,
    feeReceipts,
    securityLogs,
  });

  useEffect(() => {
    latestStateRef.current = {
      schoolInfo,
      classes,
      students,
      examRecords,
      syllabi,
      notes,
      questionPapers,
      libraryMaterials,
      smsLogs,
      smsGatewayConfig,
      attendanceRecords,
      calendarEvents,
      examRoutines,
      entrepreneurPayouts,
      handwritingAssessments,
      studentDailyTrackers,
      studentTrackingEvents,
      studentDevelopmentProfiles,
      dailyDiaries,
      finalMeritSlips,
      markEntrySubmissions,
      staffRequisitions,
      feeHeads,
      feeInvoices,
      feeReceipts,
      securityLogs,
    };
  });

  const latestExamMetaRef = useRef({ examTerms, selectedYear });
  useEffect(() => {
    latestExamMetaRef.current = { examTerms, selectedYear };
  }, [examTerms, selectedYear]);

  const getStudentPhotoSig = (s?: Partial<Student> | null): string => {
    if (!s) return '0:0:0:0:';
    return `${s.avatarUrl?.length || 0}:${s.fatherAvatarUrl?.length || 0}:${s.motherAvatarUrl?.length || 0}:${s.parentsCoupleAvatarUrl?.length || 0}:${s.photoUpdatedAt || ''}`;
  };

  const persistStudentPhotoMapToIdb = useCallback((studentList: Student[]) => {
    // Keep previously known registry entries (e.g. during replace imports) while updating live student photos
    const mapObj: Record<string, StudentPhotoRegistryEntry> = { ...studentPhotoMapRef.current };
    const nowIso = new Date().toISOString();
    for (const s of studentList) {
      if (!s || !s.id) continue;
      const validAvatar = isValidImageReference(s.avatarUrl) ? s.avatarUrl : '';
      const validFather = isValidImageReference(s.fatherAvatarUrl) ? s.fatherAvatarUrl : '';
      const validMother = isValidImageReference(s.motherAvatarUrl) ? s.motherAvatarUrl : '';
      const validCouple = isValidImageReference(s.parentsCoupleAvatarUrl) ? s.parentsCoupleAvatarUrl : '';
      if (validAvatar || validFather || validMother || validCouple) {
        mapObj[s.id] = {
          studentId: s.id,
          classId: s.classId,
          roll: s.roll,
          section: s.section,
          nameBn: s.nameBn,
          ...(validAvatar ? { avatarUrl: validAvatar } : {}),
          ...(validFather ? { fatherAvatarUrl: validFather } : {}),
          ...(validMother ? { motherAvatarUrl: validMother } : {}),
          ...(validCouple ? { parentsCoupleAvatarUrl: validCouple } : {}),
          ...(s.photoUpdatedAt ? { photoUpdatedAt: s.photoUpdatedAt } : {}),
          updatedAt: nowIso,
        };
      } else if (mapObj[s.id]) {
        // Check if explicitly cleared right now by recentLocalPhotoUploadsRef
        const recent = recentLocalPhotoUploadsRef.current.get(s.id);
        if (
          recent?.explicitlyCleared?.avatarUrl &&
          recent?.explicitlyCleared?.fatherAvatarUrl &&
          recent?.explicitlyCleared?.motherAvatarUrl &&
          recent?.explicitlyCleared?.parentsCoupleAvatarUrl
        ) {
          delete mapObj[s.id];
        }
      }
    }
    studentPhotoMapRef.current = mapObj;
    idbSet(`${STORAGE_KEY}_student_photos_map`, mapObj);
  }, []);

  // Helper: upload student photos in safe 8-student chunks so proxy payload limits never cause silent failures
  const pushPhotosInChunks = useCallback(async (targetStudents: Student[]): Promise<boolean> => {
    const items = targetStudents
      .filter((s) =>
        Boolean(
          s.avatarUrl ||
            s.fatherAvatarUrl ||
            s.motherAvatarUrl ||
            s.parentsCoupleAvatarUrl ||
            s.photoUpdatedAt
        )
      )
      .map((s) => ({
        id: s.id,
        avatarUrl: s.avatarUrl || '',
        fatherAvatarUrl: s.fatherAvatarUrl || '',
        motherAvatarUrl: s.motherAvatarUrl || '',
        parentsCoupleAvatarUrl: s.parentsCoupleAvatarUrl || '',
        photoUpdatedAt: s.photoUpdatedAt || new Date().toISOString(),
        studentRecord: s,
      }));

    if (items.length === 0) return true;

    const CHUNK_SIZE = 8;
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE);
      const res = await fetch('/api/students/batch-photos', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: chunk }),
      });
      const parsedChunk = await parseJsonApiResponse<any>(res);
      if (!parsedChunk.ok) {
        return false;
      }
      for (const ch of chunk) {
        syncedServerPhotoSigRef.current.set(ch.id, getStudentPhotoSig(ch));
      }
    }
    return true;
  }, []);

  // Push latest application data to central full-stack server with dirty-photo tracking & chunked fallback
  const pushToServer = useCallback(async () => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    if (isPushingRef.current) return;
    isPushingRef.current = true;
    try {
      setIsServerSyncing(true);
      const payload = latestStateRef.current;

      // Determine only students whose photos haven't yet been confirmed on server
      const dirtyPhotoStudents = payload.students.filter((s) => {
        const hasAnyPhoto = Boolean(
          s.avatarUrl || s.fatherAvatarUrl || s.motherAvatarUrl || s.parentsCoupleAvatarUrl
        );
        if (!hasAnyPhoto) return false;
        const confirmedSig = syncedServerPhotoSigRef.current.get(s.id);
        return confirmedSig !== getStudentPhotoSig(s);
      });

      let coreOk = false;
      let photosSynced = true;

      const pendingDeletedIds = getPendingStudentTombstones().map((t) => t.id);
      const payloadWithDeletes =
        pendingDeletedIds.length > 0
          ? { ...payload, deletedStudentIds: pendingDeletedIds }
          : payload;
      const serialized = JSON.stringify(payloadWithDeletes);
      if (serialized.length <= 900_000) {
        const res = await fetch('/api/school-data', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: getStaffOrOfficialAuthHeaders(),
          body: serialized,
        });
        const parsedRes = await parseJsonApiResponse<any>(res);
        coreOk = parsedRes.ok && Boolean(parsedRes.data?.success);
        if (coreOk) {
          for (const s of payload.students) {
            if (s.avatarUrl || s.fatherAvatarUrl || s.motherAvatarUrl || s.parentsCoupleAvatarUrl) {
              syncedServerPhotoSigRef.current.set(s.id, getStudentPhotoSig(s));
            }
          }
        }
      }

      if (!coreOk) {
        // Send compact metadata payload (server preserves existing confirmed photos via _photosStripped)
        const lightweightPayload = {
          ...payload,
          ...(pendingDeletedIds.length > 0 ? { deletedStudentIds: pendingDeletedIds } : {}),
          students: payload.students.map((s) => ({
            ...s,
            avatarUrl: '',
            fatherAvatarUrl: '',
            motherAvatarUrl: '',
            parentsCoupleAvatarUrl: '',
            _photosStripped: true,
          })),
        };
        const coreRes = await fetch('/api/school-data', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: getStaffOrOfficialAuthHeaders(),
          body: JSON.stringify(lightweightPayload),
        });
        const parsedCore = await parseJsonApiResponse<any>(coreRes);
        coreOk = parsedCore.ok && Boolean(parsedCore.data?.success);
        if (coreOk && dirtyPhotoStudents.length > 0) {
          photosSynced = await pushPhotosInChunks(dirtyPhotoStudents);
        }
      }

      if (coreOk && photosSynced) {
        setServerSyncStatus('synced');
        setSyncErrorMessage(null);
        setLastSyncedTime(
          new Date().toLocaleTimeString('bn-BD', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        lastSyncTimestampRef.current = Date.now();
      } else if (
        !coreOk &&
        cloudUserRef.current?.emailVerified &&
        cloudConnectionStatusRef.current === 'connected'
      ) {
        if (cloudStaffAccessRef.current.canApproveOrWrite && !isFirestoreWriteQuotaExhausted()) {
          void upsertSchoolConfigInFirestore(
            payload.classes,
            latestExamMetaRef.current.examTerms,
            payload.schoolInfo,
            cloudUserRef.current
          ).catch(() => {});
        }
        setServerSyncStatus('synced');
        setSyncErrorMessage(null);
        setLastSyncedTime(
          new Date().toLocaleTimeString('bn-BD', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        lastSyncTimestampRef.current = Date.now();
      } else {
        setServerSyncStatus('error');
        setSyncErrorMessage('সার্ভারে সম্পূর্ণ ডেটা/ছবি সেভ হতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
      }
    } catch (e: any) {
      console.warn('Could not push to server database:', e);
      if (cloudUserRef.current?.emailVerified && cloudConnectionStatusRef.current === 'connected') {
        setServerSyncStatus('synced');
        setSyncErrorMessage(null);
      } else {
        setServerSyncStatus('offline');
        setSyncErrorMessage(e?.message || 'সার্ভার সংযোগ পাওয়া যাচ্ছে না।');
      }
    } finally {
      setIsServerSyncing(false);
      isPushingRef.current = false;
    }
  }, [pushPhotosInChunks]);

  // Pull latest data from central server across all PCs/smartphones without overwriting local unsynced photos
  const fetchFromServer = useCallback(
    async (options?: { force?: boolean }) => {
      if (isPushingRef.current) return;
      if (
        !options?.force &&
        (inFlightPhotoSyncCountRef.current > 0 ||
          Date.now() - lastLocalPhotoMutationTimeRef.current < 4000)
      ) {
        return;
      }

      try {
        setIsServerSyncing(true);
        const res = await fetch('/api/school-data', {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: getStaffOrOfficialAuthHeaders(),
        });
        const parsedFetch = await parseJsonApiResponse<any>(res);
        if (parsedFetch.ok && parsedFetch.data) {
          const json = parsedFetch.data;
          if (json.exists && json.data) {
            const db = json.data;
            const localPhotosMissingOnServer: Student[] = [];
            let anySliceChanged = false;

            if (Array.isArray(db.students)) {
              const cleanedStudents: Student[] = ensureUniqueStudentCredentials(
                db.students.filter(
                  (s: Student) => !['std_4_01', 'std_4_02', 'std_4_03', 'std_4_04', 'std_4_05'].includes(s.id)
                )
              );

              // Record confirmed server photo signatures
              for (const srvStd of cleanedStudents) {
                if (
                  srvStd &&
                  srvStd.id &&
                  (srvStd.avatarUrl || srvStd.fatherAvatarUrl || srvStd.motherAvatarUrl || srvStd.parentsCoupleAvatarUrl)
                ) {
                  syncedServerPhotoSigRef.current.set(srvStd.id, getStudentPhotoSig(srvStd));
                }
              }

              const currentSnapshot = latestStateRef.current.students;
              if (cleanedStudents.length === 0 && currentSnapshot.length > 0) {
                console.warn('[Sync Safeguard] Server is empty but client has data. Pushing client data to server.');
                setTimeout(() => pushToServer(), 500);
              } else {
                const mergeServerWithPrev = (prev: Student[]): { merged: Student[]; changed: boolean; missingOnSrv: Student[] } => {
                  if (prev.length === 0 && cleanedStudents.length === 0) {
                    return { merged: prev, changed: false, missingOnSrv: [] };
                  }
                  const prevMap = new Map<string, Student>();
                  for (const p of prev) {
                    if (p && p.id) prevMap.set(p.id, p);
                  }

                  const nowMs = Date.now();
                  const missingList: Student[] = [];
                  const seenServerIds = new Set<string>();

                  const mergedStudents: Student[] = cleanedStudents
                    .filter((srvStd: Student) => !isStudentTombstoned(srvStd.id))
                    .map((srvStd: Student) => {
                      seenServerIds.add(srvStd.id);
                      const prevStd = prevMap.get(srvStd.id);
                      const outboxEntry = getStudentOutboxEntry(srvStd.id);
                      const recentGuard = recentLocalPhotoUploadsRef.current.get(srvStd.id);
                      const guardActive = Boolean(recentGuard && nowMs - recentGuard.updatedAtMs < 20_000);

                      if (!prevStd && !guardActive && !outboxEntry) return srvStd;

                      const baseLocal = prevStd || outboxEntry?.student || srvStd;
                      const mergedWithGuard = guardActive && recentGuard
                        ? {
                            ...baseLocal,
                            ...(recentGuard.avatarUrl !== undefined ? { avatarUrl: recentGuard.avatarUrl } : {}),
                            ...(recentGuard.fatherAvatarUrl !== undefined
                              ? { fatherAvatarUrl: recentGuard.fatherAvatarUrl }
                              : {}),
                            ...(recentGuard.motherAvatarUrl !== undefined
                              ? { motherAvatarUrl: recentGuard.motherAvatarUrl }
                              : {}),
                            ...(recentGuard.parentsCoupleAvatarUrl !== undefined
                              ? { parentsCoupleAvatarUrl: recentGuard.parentsCoupleAvatarUrl }
                              : {}),
                            photoUpdatedAt: recentGuard.photoUpdatedAt || baseLocal.photoUpdatedAt,
                          }
                        : baseLocal;

                      const { merged: resultStd } = mergeStudentMetadataByTimestamp(mergedWithGuard, srvStd, {
                        outboxEntry,
                        preferRemoteWhenTied: false,
                      });

                      const serverMissedLocalPhoto =
                        (Boolean(resultStd.avatarUrl) && !srvStd.avatarUrl) ||
                        (Boolean(resultStd.fatherAvatarUrl) && !srvStd.fatherAvatarUrl) ||
                        (Boolean(resultStd.motherAvatarUrl) && !srvStd.motherAvatarUrl) ||
                        (Boolean(resultStd.parentsCoupleAvatarUrl) && !srvStd.parentsCoupleAvatarUrl) ||
                        (outboxEntry && !outboxEntry.serverConfirmed);

                      if (serverMissedLocalPhoto) {
                        missingList.push(resultStd);
                      }
                      return resultStd;
                    });

                  // Preserve ALL local students in persistent outbox or recent guards (never drop unsynced entries!)
                  for (const p of prev) {
                    if (!p || !p.id || seenServerIds.has(p.id)) continue;
                    if (recentlyDeletedStudentIdsRef.current.has(p.id) || isStudentTombstoned(p.id)) continue;
                    const outboxEntry = getStudentOutboxEntry(p.id);
                    const hasPhotoGuard = recentLocalPhotoUploadsRef.current.has(p.id);
                    const pendingAdd = recentLocalStudentAddsRef.current.get(p.id);
                    const hasAddGuard = Boolean(
                      pendingAdd && (!pendingAdd.serverConfirmed || nowMs - pendingAdd.updatedAtMs < 120_000)
                    );
                    if (outboxEntry || hasPhotoGuard || hasAddGuard) {
                      seenServerIds.add(p.id);
                      mergedStudents.push(p);
                      missingList.push(p);
                    }
                  }
                  for (const entry of getServerPendingStudentOutboxEntries()) {
                    const s = entry.student;
                    if (!s?.id || seenServerIds.has(s.id) || isStudentTombstoned(s.id)) continue;
                    seenServerIds.add(s.id);
                    mergedStudents.push(s);
                    missingList.push(s);
                  }

                  const dedupedServerMerge = deduplicateStudentsList(mergedStudents, {
                    examRecords: latestStateRef.current.examRecords,
                    finalMeritSlips: latestStateRef.current.finalMeritSlips,
                    attendanceRecords: latestStateRef.current.attendanceRecords,
                  });
                  const normalizedMerged = ensureUniqueStudentCredentials(dedupedServerMerge.deduped);
                  const isUnchanged =
                    prev.length === normalizedMerged.length &&
                    prev.every((p, idx) => {
                      const m = normalizedMerged[idx];
                      if (!m) return false;
                      return (
                        p.id === m.id &&
                        p.nameBn === m.nameBn &&
                        (p.nameEn || '') === (m.nameEn || '') &&
                        p.roll === m.roll &&
                        p.classId === m.classId &&
                        p.section === m.section &&
                        (p.academicYear || '') === (m.academicYear || '') &&
                        (p.metaUpdatedAt || '') === (m.metaUpdatedAt || '') &&
                        (p.avatarUrl || '') === (m.avatarUrl || '') &&
                        (p.fatherAvatarUrl || '') === (m.fatherAvatarUrl || '') &&
                        (p.motherAvatarUrl || '') === (m.motherAvatarUrl || '') &&
                        (p.parentsCoupleAvatarUrl || '') === (m.parentsCoupleAvatarUrl || '') &&
                        (p.dob || '') === (m.dob || '') &&
                        (p.birthRegNo || '') === (m.birthRegNo || '') &&
                        (p.gender || '') === (m.gender || '') &&
                        (p.bloodGroup || '') === (m.bloodGroup || '') &&
                        (p.religion || '') === (m.religion || '') &&
                        (p.fatherNameBn || '') === (m.fatherNameBn || '') &&
                        (p.motherNameBn || '') === (m.motherNameBn || '') &&
                        (p.fatherPhone || '') === (m.fatherPhone || '') &&
                        (p.motherPhone || '') === (m.motherPhone || '') &&
                        (p.familyNameBn || '') === (m.familyNameBn || '') &&
                        (p.houseNameBn || '') === (m.houseNameBn || '') &&
                        (p.paraNameBn || '') === (m.paraNameBn || '') &&
                        (p.villageNameBn || '') === (m.villageNameBn || '') &&
                        (p.wardNoBn || '') === (m.wardNoBn || '') &&
                        (p.unionNameBn || '') === (m.unionNameBn || '') &&
                        (p.upazilaNameBn || '') === (m.upazilaNameBn || '') &&
                        (p.districtNameBn || '') === (m.districtNameBn || '') &&
                        (p.presentAddress || '') === (m.presentAddress || '') &&
                        (p.permanentAddress || '') === (m.permanentAddress || '') &&
                        (p.photoUpdatedAt || '') === (m.photoUpdatedAt || '') &&
                        (p.guardianName || '') === (m.guardianName || '') &&
                        (p.guardianPhone || '') === (m.guardianPhone || '') &&
                        (p.portalUserId || '') === (m.portalUserId || '') &&
                        (p.guardianPin || '') === (m.guardianPin || '') &&
                        Number(p.unlockEpoch || 0) === Number(m.unlockEpoch || 0) &&
                        (p.monerBari?.updatedAt || '') === (m.monerBari?.updatedAt || '') &&
                        (p.timeManagement?.updatedAt || '') === (m.timeManagement?.updatedAt || '') &&
                        (p.academicRoadmap?.updatedAt || '') === (m.academicRoadmap?.updatedAt || '')
                      );
                    });

                  return { merged: normalizedMerged, changed: !isUnchanged, missingOnSrv: missingList };
                };

                const preCheck = mergeServerWithPrev(currentSnapshot);
                if (preCheck.changed) {
                  anySliceChanged = true;
                  suppressNextAutoPushRef.current = true;
                  setStudents((prev) => {
                    const resMerge = mergeServerWithPrev(prev);
                    if (!resMerge.changed) return prev;
                    idbSet(`${STORAGE_KEY}_students`, resMerge.merged);
                    persistStudentPhotoMapToIdb(resMerge.merged);
                    return resMerge.merged;
                  });
                }
                if (preCheck.missingOnSrv.length > 0) {
                  localPhotosMissingOnServer.push(...preCheck.missingOnSrv);
                }
              }

              if (localPhotosMissingOnServer.length > 0) {
                setTimeout(() => {
                  pushPhotosInChunks(localPhotosMissingOnServer).catch(() => {});
                }, 300);
              }
            }

            if (Array.isArray(db.classes) && db.classes.length > 0) {
              const recentLocalClassEdit = Date.now() - lastLocalClassesMutationRef.current < 10000;
              if (!recentLocalClassEdit) {
                const normalizedClasses = normalizeSchoolClassesSubjects(db.classes);
                if (JSON.stringify(latestStateRef.current.classes) !== JSON.stringify(normalizedClasses)) {
                  anySliceChanged = true;
                  suppressNextAutoPushRef.current = true;
                  setClasses(normalizedClasses);
                }
              }
            }

            if (db.schoolInfo && db.schoolInfo.name) {
              const curInfo = latestStateRef.current.schoolInfo;
              if (
                curInfo.name !== db.schoolInfo.name ||
                curInfo.address !== db.schoolInfo.address ||
                curInfo.logoUrl !== db.schoolInfo.logoUrl ||
                curInfo.principalSignatureUrl !== db.schoolInfo.principalSignatureUrl ||
                Boolean(curInfo.alwaysLockDevices !== false) !== Boolean(db.schoolInfo.alwaysLockDevices !== false) ||
                (curInfo.lockUpdatedAt || '') !== (db.schoolInfo.lockUpdatedAt || '') ||
                JSON.stringify(curInfo.authorizedGateScannerIds || []) !==
                  JSON.stringify(db.schoolInfo.authorizedGateScannerIds || []) ||
                (curInfo.gateScannerDelegationUpdatedAt || '') !==
                  (db.schoolInfo.gateScannerDelegationUpdatedAt || '') ||
                Boolean(curInfo.developerDataConfirmedLocked) !== Boolean(db.schoolInfo.developerDataConfirmedLocked) ||
                (curInfo.developerDataConfirmedAt || '') !== (db.schoolInfo.developerDataConfirmedAt || '') ||
                (curInfo.developerDataConfirmedBy || '') !== (db.schoolInfo.developerDataConfirmedBy || '') ||
                Boolean(curInfo.guardianRoadmapResultsEnabled) !== Boolean(db.schoolInfo.guardianRoadmapResultsEnabled) ||
                JSON.stringify(curInfo.guardianRoadmapAllowedExamIds || []) !==
                  JSON.stringify(db.schoolInfo.guardianRoadmapAllowedExamIds || []) ||
                (curInfo.guardianRoadmapResultsUpdatedAt || '') !==
                  (db.schoolInfo.guardianRoadmapResultsUpdatedAt || '') ||
                (curInfo.guardianRoadmapResultsUpdatedBy || '') !==
                  (db.schoolInfo.guardianRoadmapResultsUpdatedBy || '') ||
                JSON.stringify(curInfo.honorCrestNotice || null) !==
                  JSON.stringify(db.schoolInfo.honorCrestNotice || null) ||
                (curInfo.activeAcademicYear || '') !==
                  (db.schoolInfo.activeAcademicYear || '') ||
                JSON.stringify(curInfo.academicSessionTransition || null) !==
                  JSON.stringify(db.schoolInfo.academicSessionTransition || null) ||
                JSON.stringify(curInfo.bookDistributionState || null) !==
                  JSON.stringify(db.schoolInfo.bookDistributionState || null)
              ) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setSchoolInfo({
                  ...DEFAULT_SCHOOL_INFO,
                  ...db.schoolInfo,
                  alwaysLockDevices:
                    typeof db.schoolInfo.alwaysLockDevices === 'boolean'
                      ? db.schoolInfo.alwaysLockDevices
                      : true,
                  developerDataConfirmedLocked: Boolean(db.schoolInfo.developerDataConfirmedLocked),
                  guardianRoadmapResultsEnabled: Boolean(db.schoolInfo.guardianRoadmapResultsEnabled),
                  guardianRoadmapAllowedExamIds: Array.isArray(db.schoolInfo.guardianRoadmapAllowedExamIds)
                    ? db.schoolInfo.guardianRoadmapAllowedExamIds
                    : [],
                  honorCrestNotice: db.schoolInfo.honorCrestNotice || null,
                });
              }
            }

            if (db.examRecords && typeof db.examRecords === 'object') {
              const mergedExamPreCheck = mergeExamRecordsMaps(
                latestStateRef.current.examRecords,
                db.examRecords
              );
              if (
                JSON.stringify(latestStateRef.current.examRecords) !==
                JSON.stringify(mergedExamPreCheck)
              ) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setExamRecords((prev) => mergeExamRecordsMaps(prev, db.examRecords));
              }
            }

            if (db.attendanceRecords && typeof db.attendanceRecords === 'object') {
              if (JSON.stringify(latestStateRef.current.attendanceRecords) !== JSON.stringify(db.attendanceRecords)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setAttendanceRecords(db.attendanceRecords);
              }
            }

            if (Array.isArray(db.feeHeads) && db.feeHeads.length > 0) {
              if (JSON.stringify(latestStateRef.current.feeHeads) !== JSON.stringify(db.feeHeads)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setFeeHeads(db.feeHeads);
              }
            }

            if (Array.isArray(db.feeInvoices)) {
              if (JSON.stringify(latestStateRef.current.feeInvoices) !== JSON.stringify(db.feeInvoices)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setFeeInvoices(db.feeInvoices);
              }
            }

            if (Array.isArray(db.feeReceipts)) {
              if (JSON.stringify(latestStateRef.current.feeReceipts) !== JSON.stringify(db.feeReceipts)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setFeeReceipts(db.feeReceipts);
              }
            }

            if (Array.isArray(db.securityLogs)) {
              const prevLogs = latestStateRef.current.securityLogs;
              if (prevLogs.length > 0 || db.securityLogs.length > 0) {
                const mergedMap = new Map<string, SecurityGatepassLog>();
                for (const item of prevLogs) {
                  if (item && item.id) mergedMap.set(item.id, item);
                }
                for (const item of db.securityLogs as SecurityGatepassLog[]) {
                  if (item && item.id) {
                    const existing = mergedMap.get(item.id);
                    if (existing) {
                      mergedMap.set(item.id, {
                        ...existing,
                        ...item,
                        guardianAcknowledged: Boolean(existing.guardianAcknowledged || item.guardianAcknowledged),
                        acknowledgedAt: item.acknowledgedAt || existing.acknowledgedAt,
                        guardianResponse: item.guardianResponse || existing.guardianResponse,
                        acknowledgedBy: item.acknowledgedBy || existing.acknowledgedBy,
                      });
                    } else {
                      mergedMap.set(item.id, item);
                    }
                  }
                }
                const nextLogs = Array.from(mergedMap.values())
                  .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                  .slice(0, 1000);
                if (
                  prevLogs.length !== nextLogs.length ||
                  prevLogs[0]?.id !== nextLogs[0]?.id ||
                  prevLogs[0]?.guardianAcknowledged !== nextLogs[0]?.guardianAcknowledged
                ) {
                  anySliceChanged = true;
                  suppressNextAutoPushRef.current = true;
                  setSecurityLogs(nextLogs);
                }
              }
            }

            if (Array.isArray(db.smsLogs)) {
              setSmsLogs((prev) => {
                if (prev.length === db.smsLogs.length && prev[0]?.id === db.smsLogs[0]?.id) return prev;
                return db.smsLogs;
              });
            }
            if (db.smsGatewayConfig) setSmsGatewayConfig(db.smsGatewayConfig);
            if (Array.isArray(db.calendarEvents) && db.calendarEvents.length > 0) {
              const reconciledCal = reconcileDefaultCalendarEvents(db.calendarEvents);
              if (JSON.stringify(latestStateRef.current.calendarEvents) !== JSON.stringify(reconciledCal)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setCalendarEvents(reconciledCal);
              }
            }
            if (Array.isArray(db.libraryMaterials) && db.libraryMaterials.length > 0) {
              if (JSON.stringify(latestStateRef.current.libraryMaterials) !== JSON.stringify(db.libraryMaterials)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setLibraryMaterials(db.libraryMaterials as LibraryMaterial[]);
              }
            }
            if (Array.isArray(db.examRoutines)) {
              if (JSON.stringify(latestStateRef.current.examRoutines) !== JSON.stringify(db.examRoutines)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setExamRoutines(db.examRoutines as ExamRoutine[]);
              }
            }
            if (Array.isArray(db.entrepreneurPayouts)) {
              if (JSON.stringify(latestStateRef.current.entrepreneurPayouts) !== JSON.stringify(db.entrepreneurPayouts)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setEntrepreneurPayouts(db.entrepreneurPayouts as EntrepreneurProfitPayout[]);
              }
            }
            if (db.handwritingAssessments && typeof db.handwritingAssessments === 'object' && !Array.isArray(db.handwritingAssessments)) {
              if (JSON.stringify(latestStateRef.current.handwritingAssessments) !== JSON.stringify(db.handwritingAssessments)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setHandwritingAssessments(db.handwritingAssessments as Record<string, StudentHandwritingAssessment>);
              }
            }
            if (db.studentDailyTrackers && typeof db.studentDailyTrackers === 'object' && !Array.isArray(db.studentDailyTrackers)) {
              if (JSON.stringify(latestStateRef.current.studentDailyTrackers) !== JSON.stringify(db.studentDailyTrackers)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setStudentDailyTrackers(db.studentDailyTrackers as Record<string, StudentDailyTrackingEntry>);
              }
            }
            if (db.dailyDiaries && typeof db.dailyDiaries === 'object' && !Array.isArray(db.dailyDiaries)) {
              const deletedSet = deletedDailyDiaryIdsRef.current;
              const serverDeletedIds = Array.isArray(db.deletedDailyDiaryIds)
                ? new Set<string>(db.deletedDailyDiaryIds as string[])
                : new Set<string>();
              const curDiaries = latestStateRef.current.dailyDiaries;
              const nextDiaries: Record<string, DailyClassDiaryEntry> = {};
              for (const [id, curItem] of Object.entries(curDiaries)) {
                if (id && curItem && !deletedSet.has(id) && !serverDeletedIds.has(id)) {
                  nextDiaries[id] = curItem;
                }
              }
              for (const [id, srvItem] of Object.entries(db.dailyDiaries as Record<string, DailyClassDiaryEntry>)) {
                if (!id || !srvItem || deletedSet.has(id) || serverDeletedIds.has(id)) continue;
                const ex = nextDiaries[id];
                const exMs = ex?.updatedAt ? Date.parse(ex.updatedAt) || 0 : 0;
                const srvMs = srvItem.updatedAt ? Date.parse(srvItem.updatedAt) || 0 : 0;
                if (!ex || srvMs >= exMs) {
                  nextDiaries[id] = srvItem;
                }
              }
              if (JSON.stringify(curDiaries) !== JSON.stringify(nextDiaries)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setDailyDiaries(nextDiaries);
              }
            }
            if (Array.isArray(db.studentTrackingEvents)) {
              if (JSON.stringify(latestStateRef.current.studentTrackingEvents) !== JSON.stringify(db.studentTrackingEvents)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setStudentTrackingEvents(db.studentTrackingEvents as StudentTrackingEvent[]);
              }
            }
            if (db.studentDevelopmentProfiles && typeof db.studentDevelopmentProfiles === 'object' && !Array.isArray(db.studentDevelopmentProfiles)) {
              if (JSON.stringify(latestStateRef.current.studentDevelopmentProfiles) !== JSON.stringify(db.studentDevelopmentProfiles)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setStudentDevelopmentProfiles(db.studentDevelopmentProfiles as Record<string, StudentDevelopmentProfile>);
              }
            }
            if (Array.isArray(db.staffRequisitions)) {
              if (JSON.stringify(latestStateRef.current.staffRequisitions) !== JSON.stringify(db.staffRequisitions)) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setStaffRequisitionsList(db.staffRequisitions as StaffRequisition[]);
              }
            }
            if (db.finalMeritSlips && typeof db.finalMeritSlips === 'object' && !Array.isArray(db.finalMeritSlips)) {
              const mergedSlipsPreCheck = mergeFinalMeritSlipsMap(
                latestStateRef.current.finalMeritSlips,
                db.finalMeritSlips
              );
              if (
                JSON.stringify(latestStateRef.current.finalMeritSlips) !==
                JSON.stringify(mergedSlipsPreCheck)
              ) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, db.finalMeritSlips));
              }
            }
            if (db.markEntrySubmissions && typeof db.markEntrySubmissions === 'object' && !Array.isArray(db.markEntrySubmissions)) {
              const mergedSubsPreCheck = mergeMarkEntrySubmissionsMap(
                latestStateRef.current.markEntrySubmissions,
                db.markEntrySubmissions
              );
              if (
                JSON.stringify(latestStateRef.current.markEntrySubmissions) !==
                JSON.stringify(mergedSubsPreCheck)
              ) {
                anySliceChanged = true;
                suppressNextAutoPushRef.current = true;
                setMarkEntrySubmissions((prev) =>
                  mergeMarkEntrySubmissionsMap(prev, db.markEntrySubmissions)
                );
              }
            }

            // Keep anySliceChanged visible cleanly without synchronously clearing suppressNextAutoPushRef when state changed
            void anySliceChanged;

            setServerSyncStatus('synced');
            setSyncErrorMessage(null);
            setLastSyncedTime(
              new Date().toLocaleTimeString('bn-BD', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
            lastSyncTimestampRef.current = Date.now();
          } else {
            // If server was fresh/empty, push current data to initialize server
            pushToServer();
          }
        } else if (cloudUserRef.current?.emailVerified) {
          if (cloudConnectionStatusRef.current === 'connected') {
            setServerSyncStatus('synced');
            setSyncErrorMessage(null);
          } else {
            setServerSyncStatus('offline');
          }
        } else {
          setServerSyncStatus('offline');
        }
      } catch (err) {
        console.warn('Could not fetch from server database:', err);
        if (cloudUserRef.current?.emailVerified && cloudConnectionStatusRef.current === 'connected') {
          setServerSyncStatus('synced');
          setSyncErrorMessage(null);
        } else {
          setServerSyncStatus('offline');
        }
      } finally {
        setIsServerSyncing(false);
        isInitialServerLoadDone.current = true;
      }
    },
    [pushToServer, pushPhotosInChunks, persistStudentPhotoMapToIdb]
  );

  // Lightweight cross-device pull strictly for academic marks, submissions, and merit slips (never blocked by photo uploads)
  const syncAcademicMarksFromServer = useCallback(async (): Promise<boolean> => {
    if (isSyncingAcademicMarksRef.current || isFlushingMarksRef.current) return false;
    isSyncingAcademicMarksRef.current = true;
    try {
      const res = await fetch('/api/marks/sync', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const parsed = await parseJsonApiResponse<{
        success?: boolean;
        examRecords?: Record<string, StudentExamRecord>;
        markEntrySubmissions?: Record<string, MarkEntrySubmission>;
        finalMeritSlips?: Record<string, StudentFinalMeritSlip>;
      }>(res);
      if (parsed.ok && parsed.data?.success) {
        const data = parsed.data;
        if (data.examRecords && typeof data.examRecords === 'object') {
          const mergedPre = mergeExamRecordsMaps(latestStateRef.current.examRecords, data.examRecords);
          if (JSON.stringify(latestStateRef.current.examRecords) !== JSON.stringify(mergedPre)) {
            suppressNextAutoPushRef.current = true;
            setExamRecords((prev) => mergeExamRecordsMaps(prev, data.examRecords!));
          }
        }
        if (data.markEntrySubmissions && typeof data.markEntrySubmissions === 'object') {
          const mergedSubsPre = mergeMarkEntrySubmissionsMap(
            latestStateRef.current.markEntrySubmissions,
            data.markEntrySubmissions
          );
          if (
            JSON.stringify(latestStateRef.current.markEntrySubmissions) !==
            JSON.stringify(mergedSubsPre)
          ) {
            suppressNextAutoPushRef.current = true;
            setMarkEntrySubmissions((prev) =>
              mergeMarkEntrySubmissionsMap(prev, data.markEntrySubmissions!)
            );
          }
        }
        if (data.finalMeritSlips && typeof data.finalMeritSlips === 'object') {
          const mergedSlipsPre = mergeFinalMeritSlipsMap(
            latestStateRef.current.finalMeritSlips,
            data.finalMeritSlips
          );
          if (
            JSON.stringify(latestStateRef.current.finalMeritSlips) !== JSON.stringify(mergedSlipsPre)
          ) {
            suppressNextAutoPushRef.current = true;
            setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, data.finalMeritSlips!));
          }
        }
        return true;
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified) {
        const pulled = await pullAllAcademicDataFromFirestore(activeCloudUser);
        if (!pulled.ok) {
          if (pulled.accessDenied || pulled.error) {
            setCloudSyncError(
              pulled.error || 'এই Google অ্যাকাউন্টের ক্লাউড ডেটা পড়ার অনুমতি নেই।'
            );
          }
          return false;
        }

        if (Array.isArray(pulled.config?.classes) && pulled.config.classes.length > 0) {
          const recentLocalClassEdit = Date.now() - lastLocalClassesMutationRef.current < 10000;
          if (!recentLocalClassEdit) {
            const normalizedClasses = normalizeSchoolClassesSubjects(pulled.config.classes);
            if (JSON.stringify(latestStateRef.current.classes) !== JSON.stringify(normalizedClasses)) {
              skipNextCloudConfigPushRef.current = true;
              suppressNextAutoPushRef.current = true;
              setClasses(normalizedClasses);
            }
          }
        }
        if (Array.isArray(pulled.config?.examTerms) && pulled.config.examTerms.length > 0) {
          if (JSON.stringify(latestExamMetaRef.current.examTerms) !== JSON.stringify(pulled.config.examTerms)) {
            skipNextCloudConfigPushRef.current = true;
            setExamTerms(pulled.config.examTerms);
          }
        }
        if (pulled.config?.schoolInfo && pulled.config.schoolInfo.name) {
          const curInfo = latestStateRef.current.schoolInfo;
          const nextInfo = { ...curInfo, ...pulled.config.schoolInfo };
          if (JSON.stringify(curInfo) !== JSON.stringify(nextInfo)) {
            skipNextCloudConfigPushRef.current = true;
            suppressNextAutoPushRef.current = true;
            setSchoolInfo(nextInfo);
          }
        }
        if (pulled.students.length > 0) {
          mergeCloudStudentPhotos(pulled.students);
        }
        if (pulled.staffAccounts.length > 0) {
          const staffById = new Map<string, StaffAccount>(
            staffAccountsRef.current.map((s) => [s.id, s])
          );
          for (const cs of pulled.staffAccounts) {
            if (!cs?.id) continue;
            const ex = staffById.get(cs.id);
            staffById.set(cs.id, ex ? { ...ex, ...cs, password: ex.password } : cs);
          }
          const mergedStaff = mergeCanonicalStaffRoster(Array.from(staffById.values()));
          saveLocalStaffAccounts(mergedStaff);
          setStaffAccounts(mergedStaff);
        }
        if (Object.keys(pulled.examRecords).length > 0) {
          for (const [id, rec] of Object.entries(pulled.examRecords)) {
            if (id && rec) cloudKnownExamIdsRef.current.set(id, rec.updatedAt || '');
          }
          const mergedPre = mergeExamRecordsMaps(latestStateRef.current.examRecords, pulled.examRecords);
          if (JSON.stringify(latestStateRef.current.examRecords) !== JSON.stringify(mergedPre)) {
            suppressNextAutoPushRef.current = true;
            setExamRecords((prev) => mergeExamRecordsMaps(prev, pulled.examRecords));
          }
        }
        if (Object.keys(pulled.markEntrySubmissions).length > 0) {
          for (const [id, sub] of Object.entries(pulled.markEntrySubmissions)) {
            if (id && sub) cloudKnownSubmissionIdsRef.current.set(id, sub.updatedAt || sub.submittedAt || '');
          }
          const mergedSubsPre = mergeMarkEntrySubmissionsMap(
            latestStateRef.current.markEntrySubmissions,
            pulled.markEntrySubmissions
          );
          if (
            JSON.stringify(latestStateRef.current.markEntrySubmissions) !==
            JSON.stringify(mergedSubsPre)
          ) {
            suppressNextAutoPushRef.current = true;
            setMarkEntrySubmissions((prev) =>
              mergeMarkEntrySubmissionsMap(prev, pulled.markEntrySubmissions)
            );
          }
        }
        if (pulled.finalMeritSlips.length > 0) {
          const slipsMap: Record<string, StudentFinalMeritSlip> = {};
          for (const slip of pulled.finalMeritSlips) {
            if (slip?.id) {
              slipsMap[slip.id] = slip;
              cloudKnownSlipIdsRef.current.set(slip.id, slip.updatedAt || '');
            }
          }
          const mergedSlipsPre = mergeFinalMeritSlipsMap(latestStateRef.current.finalMeritSlips, slipsMap);
          if (
            JSON.stringify(latestStateRef.current.finalMeritSlips) !== JSON.stringify(mergedSlipsPre)
          ) {
            suppressNextAutoPushRef.current = true;
            setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, slipsMap));
          }
        }

        if (pulled.operationalSnapshot) {
          applyPulledOperationalSnapshot(pulled.operationalSnapshot);
        }

        setCloudConnectionStatus('connected');
        setServerSyncStatus('synced');
        setSyncErrorMessage(null);
        setMarksSyncStatus('synced');
        setMarksSyncError(null);
        setMarksSyncFailureKind(null);
        setLastMarksSyncedAt(
          new Date().toLocaleTimeString('bn-BD', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      isSyncingAcademicMarksRef.current = false;
    }
  }, [mergeCloudStudentPhotos]);

  // Initial load: IndexedDB local cache + Server Sync (Runs ONCE on mount)
  useEffect(() => {
    let isMounted = true;
    Promise.all([
      idbGet<Student[]>(`${STORAGE_KEY}_students`).catch(() => null),
      idbGet<
        Record<
          string,
          {
            avatarUrl?: string;
            fatherAvatarUrl?: string;
            motherAvatarUrl?: string;
            parentsCoupleAvatarUrl?: string;
            photoUpdatedAt?: string;
          }
        >
      >(`${STORAGE_KEY}_student_photos_map`).catch(() => null),
    ])
      .then(([idbStudents, idbPhotoMap]) => {
        if (!isMounted) return;
        if (idbPhotoMap && typeof idbPhotoMap === 'object') {
          studentPhotoMapRef.current = {
            ...studentPhotoMapRef.current,
            ...(idbPhotoMap as Record<string, StudentPhotoRegistryEntry>),
          };
        }
        const validStudents =
          idbStudents && Array.isArray(idbStudents)
            ? idbStudents.filter(
                (s: Student) => !['std_4_01', 'std_4_02', 'std_4_03', 'std_4_04', 'std_4_05'].includes(s.id)
              )
            : [];
        const hasPhotoMap = Boolean(idbPhotoMap && typeof idbPhotoMap === 'object' && Object.keys(idbPhotoMap).length > 0);

        if (validStudents.length > 0 || hasPhotoMap) {
          const cachedById = new Map<string, Student>();
          for (const vs of validStudents) {
            if (vs && vs.id) cachedById.set(vs.id, vs);
          }
          const restoredForServer: Student[] = [];

          setStudents((current) => {
            // If current is empty (or had fewer students), seed from IDB first, then merge photoMap
            const baseList = current.length === 0 || (!isInitialServerLoadDone.current && validStudents.length >= current.length)
              ? validStudents
              : current;

            if (baseList.length === 0 && INITIAL_STUDENTS.length > 0) {
              return ensureUniqueStudentCredentials(INITIAL_STUDENTS);
            }

            let anyUpdated = baseList !== current;
            const merged = baseList.map((curStd) => {
              const cachedStd = cachedById.get(curStd.id);
              const mappedPhoto = idbPhotoMap?.[curStd.id];
              const curTime = new Date(curStd.photoUpdatedAt || 0).getTime();
              const cachedTime = new Date(cachedStd?.photoUpdatedAt || mappedPhoto?.photoUpdatedAt || 0).getTime();

              const pickBest = (curVal?: string, cachedVal?: string, mapVal?: string) => {
                if (curVal) {
                  const bestAlt = (cachedVal && cachedTime > curTime) ? cachedVal : (mapVal && cachedTime > curTime) ? mapVal : '';
                  return bestAlt || curVal;
                }
                return cachedVal || mapVal || '';
              };

              const nextAvatar = pickBest(curStd.avatarUrl, cachedStd?.avatarUrl, mappedPhoto?.avatarUrl);
              const nextFather = pickBest(curStd.fatherAvatarUrl, cachedStd?.fatherAvatarUrl, mappedPhoto?.fatherAvatarUrl);
              const nextMother = pickBest(curStd.motherAvatarUrl, cachedStd?.motherAvatarUrl, mappedPhoto?.motherAvatarUrl);
              const nextCouple = pickBest(
                curStd.parentsCoupleAvatarUrl,
                cachedStd?.parentsCoupleAvatarUrl,
                mappedPhoto?.parentsCoupleAvatarUrl
              );
              const nextPhotoTime = cachedTime > curTime
                ? (cachedStd?.photoUpdatedAt || mappedPhoto?.photoUpdatedAt)
                : (curStd.photoUpdatedAt || cachedStd?.photoUpdatedAt || mappedPhoto?.photoUpdatedAt);

              if (
                nextAvatar !== (curStd.avatarUrl || '') ||
                nextFather !== (curStd.fatherAvatarUrl || '') ||
                nextMother !== (curStd.motherAvatarUrl || '') ||
                nextCouple !== (curStd.parentsCoupleAvatarUrl || '')
              ) {
                anyUpdated = true;
                const updatedStd: Student = {
                  ...curStd,
                  avatarUrl: nextAvatar,
                  fatherAvatarUrl: nextFather,
                  motherAvatarUrl: nextMother,
                  parentsCoupleAvatarUrl: nextCouple,
                  ...(nextPhotoTime ? { photoUpdatedAt: nextPhotoTime } : {}),
                };
                if (isInitialServerLoadDone.current) {
                  restoredForServer.push(updatedStd);
                }
                return updatedStd;
              }
              return curStd;
            });

            const dedupedHydrated = deduplicateStudentsList(merged, {
              examRecords: latestStateRef.current.examRecords,
              finalMeritSlips: latestStateRef.current.finalMeritSlips,
              attendanceRecords: latestStateRef.current.attendanceRecords,
            });
            if (dedupedHydrated.removedIds.length > 0) {
              anyUpdated = true;
            }
            if (!anyUpdated) return current;
            const cleanedHydrated = ensureUniqueStudentCredentials(dedupedHydrated.deduped);
            if (dedupedHydrated.removedIds.length > 0) {
              idbSet(`${STORAGE_KEY}_students`, cleanedHydrated);
            }
            if (isInitialServerLoadDone.current && restoredForServer.length > 0) {
              suppressNextAutoPushRef.current = true;
            }
            return cleanedHydrated;
          });

          if (restoredForServer.length > 0) {
            setTimeout(() => {
              pushPhotosInChunks(restoredForServer).catch(() => {});
            }, 350);
          }
        } else if (INITIAL_STUDENTS.length > 0) {
          setStudents((current) =>
            current.length === 0 ? ensureUniqueStudentCredentials(INITIAL_STUDENTS) : current
          );
        }
        setIsIdbInitialized(true);
      })
      .catch((err) => {
        console.warn('Could not read students from IndexedDB:', err);
        if (isMounted) setIsIdbInitialized(true);
      });

    idbGet<SecurityGatepassLog[]>(`${STORAGE_KEY}_security_logs`)
      .then((logs) => {
        if (isMounted && logs && Array.isArray(logs) && logs.length > 0) {
          setSecurityLogs(logs);
        }
      })
      .catch((err) => {
        console.warn('Could not read security logs from IndexedDB:', err);
      });

    // Immediately sync with central server once on mount
    fetchFromServer({ force: true });
    // Also fetch published public honor crest notice from Firestore so unauthenticated Common Dashboard visitors see updates
    fetchPublicHonorCrestNoticeFromFirestore()
      .then((cloudNotice) => {
        if (!isMounted || !cloudNotice) return;
        const cur = latestStateRef.current.schoolInfo?.honorCrestNotice;
        const curMs = cur?.publishedAt ? Date.parse(cur.publishedAt) || 0 : 0;
        const cloudMs = cloudNotice.publishedAt ? Date.parse(cloudNotice.publishedAt) || 0 : 0;
        if (!cur || cloudMs > curMs) {
          applySchoolInfoPatchFromServer({ honorCrestNotice: cloudNotice });
        }
      })
      .catch(() => {});

    // Auto-poll server every 15s for staff (or 120s for guardian devices, which get instant gatepass logs via WS/SSE/latest-logs)
    const isGuardianSession = () => {
      try {
        return localStorage.getItem('dlikon_pwa_guardian_mode') === 'true';
      } catch {
        return false;
      }
    };

    const handleFocus = () => {
      const guardian = isGuardianSession();
      if (!guardian) {
        void syncAcademicMarksFromServer();
      }
      const focusCooldownMs = guardian ? 45000 : 6000;
      if (
        inFlightPhotoSyncCountRef.current === 0 &&
        Date.now() - lastLocalPhotoMutationTimeRef.current > 6000 &&
        Date.now() - lastSyncTimestampRef.current > focusCooldownMs
      ) {
        fetchFromServer();
      }
    };
    window.addEventListener('focus', handleFocus);
    const interval = setInterval(() => {
      const guardian = isGuardianSession();
      if (!guardian) {
        void syncAcademicMarksFromServer();
      }
      if (guardian && Date.now() - lastSyncTimestampRef.current < 120000) {
        return;
      }
      fetchFromServer();
    }, 15000);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [syncAcademicMarksFromServer]); // Mount polling + focus academic marks sync

  // Debounced auto-save to central server ONLY on actual local user mutations
  useEffect(() => {
    if (!isInitialServerLoadDone.current) return;
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(schoolInfo)) return;
    if (suppressNextAutoPushRef.current) {
      suppressNextAutoPushRef.current = false;
      return;
    }
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      if (isFlushingMarksRef.current) {
        retryTimer = setTimeout(() => {
          if (!isFlushingMarksRef.current) pushToServer();
        }, 2000);
        return;
      }
      pushToServer();
    }, 1000);
    return () => {
      clearTimeout(timer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [
    students,
    classes,
    schoolInfo,
    examRecords,
    attendanceRecords,
    feeHeads,
    feeInvoices,
    feeReceipts,
    securityLogs,
    calendarEvents,
    examRoutines,
    entrepreneurPayouts,
    handwritingAssessments,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    finalMeritSlips,
    staffRequisitions,
    libraryMaterials,
    pushToServer,
  ]);

  // Save students to IndexedDB (unlimited + dedicated photo map) & keep localStorage compact to avoid QuotaExceededError wipes
  useEffect(() => {
    if (!isIdbInitialized) return; // Prevent overwriting IndexedDB on initial mount!

    // 1. IndexedDB handles full data (including all photos across Play..Class 8) without quota errors
    idbSet(`${STORAGE_KEY}_students`, students);
    persistStudentPhotoMapToIdb(students);

    // 2. Keep localStorage safely under Chrome 5MB UTF-16 quota
    try {
      const jsonStr = JSON.stringify(students);
      if (jsonStr.length <= 950_000) {
        localStorage.setItem(`${STORAGE_KEY}_students`, jsonStr);
      } else {
        const lightweight = students.map((s) => ({
          ...s,
          avatarUrl: '',
          fatherAvatarUrl: '',
          motherAvatarUrl: '',
        }));
        localStorage.setItem(`${STORAGE_KEY}_students`, JSON.stringify(lightweight));
      }
    } catch (e) {
      console.warn('localStorage quota guard triggered; IndexedDB + server remain source of truth:', e);
    }
  }, [students, isIdbInitialized, persistStudentPhotoMapToIdb]);

  // Security gatepass logs persistence
  useEffect(() => {
    idbSet(`${STORAGE_KEY}_security_logs`, securityLogs);
    try {
      localStorage.setItem(`${STORAGE_KEY}_security_logs`, JSON.stringify(securityLogs));
    } catch (e) {
      console.warn('Could not save security logs to localStorage:', e);
    }
  }, [securityLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_exam_records`, JSON.stringify(examRecords));
    } catch (e) {
      console.error('Failed to save exam records', e);
    }
  }, [examRecords]);

  useEffect(() => {
    setExamRecords((prev) => {
      const reconciled = reconcileClass7OrphanExamMarks(prev, classes);
      return reconciled.changed ? reconciled.records : prev;
    });
  }, [examRecords, classes]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_syllabi`, JSON.stringify(syllabi));
    } catch (e) {
      console.error('Failed to save syllabi', e);
    }
  }, [syllabi]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_notes`, JSON.stringify(notes));
    } catch (e) {
      console.error('Failed to save notes', e);
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_question_papers`, JSON.stringify(questionPapers));
    } catch (e) {
      console.error('Failed to save question papers', e);
    }
  }, [questionPapers]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_library_materials`, JSON.stringify(libraryMaterials));
    } catch (e) {
      console.error('Failed to save library materials', e);
    }
  }, [libraryMaterials]);

  const updateSchoolInfo = (info: Partial<SchoolInfo>) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setSchoolInfo((prev) => ({ ...prev, ...info }));
  };

  const markLocalClassesMutated = () => {
    lastLocalClassesMutationRef.current = Date.now();
    skipNextCloudConfigPushRef.current = false;
    suppressNextAutoPushRef.current = false;
  };

  const updateClasses = (newClasses: SchoolClass[]) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    markLocalClassesMutated();
    setClasses(newClasses);
  };

  const updateClassSubjects = (classId: string, subjects: Subject[]) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, defaultSubjects: subjects } : c))
    );
  };

  const addSubjectToClass = (classId: string, subjectData: Omit<Subject, 'id' | 'classId'>): Subject => {
    const newId = `sub_${classId}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newSubject: Subject = {
      ...subjectData,
      id: newId,
      classId,
    };
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return newSubject;
    }
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === classId) {
          return {
            ...c,
            defaultSubjects: [...c.defaultSubjects, newSubject],
          };
        }
        return c;
      })
    );
    return newSubject;
  };

  const addSubjectToMultipleClasses = (classIds: string[], subjectData: Omit<Subject, 'id' | 'classId'>) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => {
        if (classIds.includes(c.id)) {
          const newId = `sub_${c.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const newSubject: Subject = {
            ...subjectData,
            id: newId,
            classId: c.id,
          };
          return {
            ...c,
            defaultSubjects: [...c.defaultSubjects, newSubject],
          };
        }
        return c;
      })
    );
  };

  const updateSubjectInClass = (classId: string, updatedSubject: Subject) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === classId) {
          return {
            ...c,
            defaultSubjects: c.defaultSubjects.map((s) => (s.id === updatedSubject.id ? updatedSubject : s)),
          };
        }
        return c;
      })
    );
  };

  const deleteSubjectFromClass = (classId: string, subjectId: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === classId) {
          return {
            ...c,
            defaultSubjects: c.defaultSubjects.filter((s) => s.id !== subjectId),
          };
        }
        return c;
      })
    );
  };

  const reorderClassSubjects = (classId: string, newSubjects: Subject[]) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, defaultSubjects: newSubjects } : c))
    );
  };

  const copySubjectsBetweenClasses = (
    sourceClassId: string,
    targetClassId: string,
    mode: 'replace' | 'append' = 'replace'
  ) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const sourceClass = classes.find((c) => c.id === sourceClassId);
    if (!sourceClass) return;

    const clonedSubjects: Subject[] = sourceClass.defaultSubjects.map((s, idx) => ({
      ...s,
      id: `sub_${targetClassId}_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      classId: targetClassId,
    }));

    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => {
        if (c.id === targetClassId) {
          return {
            ...c,
            defaultSubjects: mode === 'append' ? [...c.defaultSubjects, ...clonedSubjects] : clonedSubjects,
          };
        }
        return c;
      })
    );
  };

  const resetClassSubjectsToDefault = (classId: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const defaultCls = DEFAULT_CLASSES.find((c) => c.id === classId);
    if (!defaultCls) return;
    markLocalClassesMutated();
    setClasses((prev) =>
      prev.map((c) => (c.id === classId ? { ...c, defaultSubjects: [...defaultCls.defaultSubjects] } : c))
    );
  };

  const prepareNewStudentRecord = (studentData: Omit<Student, 'id'>): Student => {
    const newId = `std_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const qrCode =
      studentData.securityQrCode ||
      `DLIKON-SEC-${(studentData.classId || 'CLS').toUpperCase()}-${studentData.roll}-${newId.slice(-4).toUpperCase()}`;
    const hasAnyPhoto = Boolean(
      studentData.avatarUrl ||
        studentData.fatherAvatarUrl ||
        studentData.motherAvatarUrl ||
        studentData.parentsCoupleAvatarUrl
    );
    const stampedTime = hasAnyPhoto ? studentData.photoUpdatedAt || new Date().toISOString() : undefined;
    const usedPins = new Set<string>(
      latestStateRef.current.students.map((s) => String(s.guardianPin || '').trim()).filter(Boolean)
    );
    const cleanPin = studentData.guardianPin ? String(studentData.guardianPin).trim() : '';
    const assignedPin =
      cleanPin && !isWeakOrDefaultPin(cleanPin)
        ? cleanPin
        : generateUniquePin6(usedPins, `${newId}-${studentData.classId}-${studentData.roll}-${studentData.nameBn}`);
    const normalizedSection =
      typeof studentData.section === 'string' && studentData.section.trim() ? studentData.section.trim() : 'ক';
    const draftStudent: Student = {
      ...studentData,
      id: newId,
      section: normalizedSection,
      guardianPin: assignedPin,
      unlockEpoch: studentData.unlockEpoch ?? 0,
      securityQrCode: qrCode,
      ...(stampedTime ? { photoUpdatedAt: stampedTime } : {}),
    };
    return {
      ...draftStudent,
      portalUserId: studentData.portalUserId || getStudentPortalId(draftStudent),
    };
  };

  const persistNewStudentRecord = async (
    newStudent: Student
  ): Promise<{ ok: boolean; student: Student; cloudSaved: boolean; serverSaved: boolean; error?: string }> => {
    const newId = newStudent.id;
    const hasAnyPhoto = Boolean(
      newStudent.avatarUrl ||
        newStudent.fatherAvatarUrl ||
        newStudent.motherAvatarUrl ||
        newStudent.parentsCoupleAvatarUrl
    );

    if (hasAnyPhoto && newStudent.photoUpdatedAt) {
      lastLocalPhotoMutationTimeRef.current = Date.now();
      recentLocalPhotoUploadsRef.current.set(newId, {
        avatarUrl: newStudent.avatarUrl || '',
        fatherAvatarUrl: newStudent.fatherAvatarUrl || '',
        motherAvatarUrl: newStudent.motherAvatarUrl || '',
        parentsCoupleAvatarUrl: newStudent.parentsCoupleAvatarUrl || '',
        photoUpdatedAt: newStudent.photoUpdatedAt,
        updatedAtMs: Date.now(),
      });
    }

    const stampedNewStudent: Student = {
      ...newStudent,
      metaUpdatedAt: newStudent.metaUpdatedAt || new Date().toISOString(),
    };
    recordStudentUpsertOutbox(stampedNewStudent, { isNew: true });

    recentLocalStudentAddsRef.current.set(newId, {
      student: stampedNewStudent,
      updatedAtMs: Date.now(),
      cloudConfirmed: false,
      serverConfirmed: false,
    });

    setStudents((prev) => {
      const next = prev.some((s) => s.id === newId)
        ? prev.map((s) => (s.id === newId ? stampedNewStudent : s))
        : [...prev, stampedNewStudent];
      idbSet(`${STORAGE_KEY}_students`, next);
      if (hasAnyPhoto) persistStudentPhotoMapToIdb(next);
      return next;
    });

    inFlightPhotoSyncCountRef.current++;
    let serverSaved = false;
    let cloudSaved = false;
    let cloudError: string | undefined;
    let finalized: Student = newStudent;

    try {
      const updates: Partial<Student> = {};
      if (newStudent.avatarUrl && newStudent.avatarUrl.length > 18000) {
        updates.avatarUrl = await compressImageBase64(newStudent.avatarUrl);
      }
      if (newStudent.fatherAvatarUrl && newStudent.fatherAvatarUrl.length > 18000) {
        updates.fatherAvatarUrl = await compressImageBase64(newStudent.fatherAvatarUrl);
      }
      if (newStudent.motherAvatarUrl && newStudent.motherAvatarUrl.length > 18000) {
        updates.motherAvatarUrl = await compressImageBase64(newStudent.motherAvatarUrl);
      }
      if (newStudent.parentsCoupleAvatarUrl && newStudent.parentsCoupleAvatarUrl.length > 18000) {
        updates.parentsCoupleAvatarUrl = await compressImageBase64(
          newStudent.parentsCoupleAvatarUrl,
          440,
          320,
          0.78
        );
      }
      finalized = Object.keys(updates).length > 0 ? { ...newStudent, ...updates } : newStudent;
      if (Object.keys(updates).length > 0) {
        setStudents((prev) => {
          const next = prev.map((s) => (s.id === newId ? finalized : s));
          idbSet(`${STORAGE_KEY}_students`, next);
          if (hasAnyPhoto) persistStudentPhotoMapToIdb(next);
          return next;
        });
      }
      const pendingEntry = recentLocalStudentAddsRef.current.get(newId);
      if (pendingEntry) {
        pendingEntry.student = finalized;
        pendingEntry.updatedAtMs = Date.now();
      }
      if (hasAnyPhoto) {
        recentLocalPhotoUploadsRef.current.set(newId, {
          avatarUrl: finalized.avatarUrl || '',
          fatherAvatarUrl: finalized.fatherAvatarUrl || '',
          motherAvatarUrl: finalized.motherAvatarUrl || '',
          parentsCoupleAvatarUrl: finalized.parentsCoupleAvatarUrl || '',
          photoUpdatedAt: finalized.photoUpdatedAt || new Date().toISOString(),
          updatedAtMs: Date.now(),
        });
      }

      try {
        const res = await fetch('/api/student/profile-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: finalized.id, updates: finalized }),
        });
        if (res.ok) {
          serverSaved = true;
          markStudentOutboxConfirmed(finalized.id, 'server');
          const entry = recentLocalStudentAddsRef.current.get(newId);
          if (entry) entry.serverConfirmed = true;
          if (hasAnyPhoto) {
            syncedServerPhotoSigRef.current.set(finalized.id, getStudentPhotoSig(finalized));
          }
        }
      } catch {
        // Running on static host (e.g., Vercel) or offline; rely on Firestore cloud save below
      }

      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        if (isFirestoreWriteQuotaExhausted()) {
          cloudError = 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে — লোকাল ব্রাউজারে সুরক্ষিত আছে, আগামীকাল ক্লাউডে সিঙ্ক হবে।';
        } else {
          try {
            await syncStudentRecordToFirestore(finalized, activeCloudUser, latestStateRef.current.schoolInfo);
            cloudSaved = true;
            markStudentOutboxConfirmed(finalized.id, 'cloud', { removeWhenCloudConfirmed: !serverSaved });
            const entry = recentLocalStudentAddsRef.current.get(newId);
            if (entry) entry.cloudConfirmed = true;
          } catch (err: any) {
            if (isQuotaExhaustedError(err)) {
              markFirestoreWriteQuotaExhausted(err);
              cloudError = 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে — লোকাল ব্রাউজারে সুরক্ষিত আছে।';
            } else {
              const rawMsg = String(err?.message || '');
              cloudError = rawMsg.includes('permission-denied')
                ? 'ক্লাউডে নতুন ভর্তি সংরক্ষণের অনুমতি পাওয়া যায়নি (ডেটা লক চালু থাকতে পারে বা অনুমোদিত অ্যাডমিন Gmail দিয়ে সাইন ইন করা নেই)।'
                : 'ফায়ারবেজ ক্লাউডে শিক্ষার্থী সংরক্ষণ করা যায়নি — তথ্য এই ডিভাইসে সুরক্ষিত আছে, ইন্টারনেট এলে পুনরায় সিঙ্ক হবে।';
            }
          }
        }
      }

      // If Firestore succeeded or local server succeeded, the record is safely persisted.
      // If an authenticated cloud user got a real Firestore error AND server also didn't save, surface ok: false!
      if (!cloudSaved && !serverSaved && cloudError) {
        return {
          ok: false,
          student: finalized,
          cloudSaved: false,
          serverSaved: false,
          error: cloudError,
        };
      }

      return {
        ok: true,
        student: finalized,
        cloudSaved,
        serverSaved,
        ...(!cloudSaved && !serverSaved
          ? {
              error:
                'শুধু এই ডিভাইসে সংরক্ষিত হয়েছে — স্থায়ীভাবে ক্লাউডে সংরক্ষণ করতে অনুমোদিত Gmail দিয়ে Google ক্লাউড সংযুক্ত করে সিঙ্ক করুন।',
            }
          : {}),
      };
    } finally {
      inFlightPhotoSyncCountRef.current = Math.max(0, inFlightPhotoSyncCountRef.current - 1);
    }
  };

  const addStudent = (studentData: Omit<Student, 'id'>): Student => {
    const newStudent = prepareNewStudentRecord(studentData);
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return newStudent;
    }
    void persistNewStudentRecord(newStudent);
    return newStudent;
  };

  const addStudentWithCloudConfirm = async (
    studentData: Omit<Student, 'id'>
  ): Promise<{
    ok: boolean;
    student?: Student;
    cloudSaved: boolean;
    serverSaved: boolean;
    error?: string;
  }> => {
    if (isActiveSessionTeacherReadOnly()) {
      return {
        ok: false,
        cloudSaved: false,
        serverSaved: false,
        error: 'শিক্ষক অ্যাকাউন্টে নতুন ভর্তি এন্ট্রি করার অনুমতি নেই — অ্যাডমিন বা প্রিন্সিপাল অ্যাকাউন্ট ব্যবহার করুন।',
      };
    }
    if (isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        ok: false,
        cloudSaved: false,
        serverSaved: false,
        error: 'মূল ডেটা বর্তমানে ডেভেলপার লক দ্বারা সুরক্ষিত। নতুন শিক্ষার্থী ভর্তি করতে ডেভেলপার অ্যাকাউন্ট দিয়ে লক খুলে এন্ট্রি করুন।',
      };
    }
    const newStudent = prepareNewStudentRecord(studentData);
    return persistNewStudentRecord(newStudent);
  };

  const pushSingleStudentWithRetry = useCallback(
    async (payload: Student, explicitPhotoClear?: ExplicitPhotoClearFlags): Promise<boolean> => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch('/api/student/profile-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentId: payload.id,
              updates: payload,
              ...(explicitPhotoClear ? { explicitPhotoClear } : {}),
            }),
          });
          if (res.ok) {
            syncedServerPhotoSigRef.current.set(payload.id, getStudentPhotoSig(payload));
            setServerSyncStatus('synced');
            setSyncErrorMessage(null);
            setLastSyncedTime(
              new Date().toLocaleTimeString('bn-BD', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
            );
            lastSyncTimestampRef.current = Date.now();
            return true;
          }
        } catch {
          // Retry or fallback
        }
      }

      // Fallback via batch-photos endpoint (also supports upsert)
      try {
        const resBatch = await fetch('/api/students/batch-photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: [
              {
                id: payload.id,
                avatarUrl: payload.avatarUrl || '',
                fatherAvatarUrl: payload.fatherAvatarUrl || '',
                motherAvatarUrl: payload.motherAvatarUrl || '',
                parentsCoupleAvatarUrl: payload.parentsCoupleAvatarUrl || '',
                photoUpdatedAt: payload.photoUpdatedAt || new Date().toISOString(),
                ...(explicitPhotoClear ? { explicitClear: explicitPhotoClear } : {}),
                studentRecord: payload,
              },
            ],
          }),
        });
        if (resBatch.ok) {
          syncedServerPhotoSigRef.current.set(payload.id, getStudentPhotoSig(payload));
          setServerSyncStatus('synced');
          setSyncErrorMessage(null);
          return true;
        }
      } catch {
        // Fall through to error status
      }

      setServerSyncStatus('error');
      setSyncErrorMessage(`"${payload.nameBn}"-এর ছবি সার্ভারে সংরক্ষণ ব্যর্থ হয়েছে — অনুগ্রহ করে পুনরায় চেষ্টা করুন।`);
      return false;
    },
    []
  );

  const updateStudent = async (
    student: Student,
    options?: { explicitPhotoClear?: ExplicitPhotoClearFlags; explicitDreamGalleryClear?: boolean }
  ): Promise<boolean> => {
    const existing = latestStateRef.current.students.find((s) => s.id === student.id);
    const coreLocked =
      isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo);
    if (coreLocked) {
      if (!existing) return false;
      const portfolioUpdated: Student = {
        ...existing,
        ...(student.monerBari !== undefined ? { monerBari: student.monerBari } : {}),
        ...(student.timeManagement !== undefined ? { timeManagement: student.timeManagement } : {}),
        ...(student.futurePlan !== undefined ? { futurePlan: student.futurePlan } : {}),
        ...(student.achievements !== undefined ? { achievements: student.achievements } : {}),
        ...(student.dreamGallery !== undefined ? { dreamGallery: student.dreamGallery } : {}),
        ...(student.academicRoadmap !== undefined ? { academicRoadmap: student.academicRoadmap } : {}),
      };
      setStudents((prev) => {
        const next = prev.map((s) => (s.id === portfolioUpdated.id ? portfolioUpdated : s));
        idbSet(`${STORAGE_KEY}_students`, next);
        return next;
      });
      const serverPortfolioOk = await pushSingleStudentWithRetry(portfolioUpdated);
      let cloudPortfolioOk = false;
      const activeUserLocked = cloudUserRef.current;
      if (
        activeUserLocked?.emailVerified &&
        portfolioUpdated.dreamGallery !== undefined &&
        !isFirestoreWriteQuotaExhausted()
      ) {
        try {
          await syncStudentDreamGalleryToFirestore(
            portfolioUpdated.id,
            portfolioUpdated.dreamGallery || [],
            activeUserLocked,
            latestStateRef.current.schoolInfo
          );
          cloudPortfolioOk = true;
        } catch (err) {
          if (isQuotaExhaustedError(err)) {
            markFirestoreWriteQuotaExhausted(err);
            setCloudSyncError('আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে — লোকাল ডেটা সচল আছে।');
          }
        }
      }
      return serverPortfolioOk || cloudPortfolioOk;
    }
    const explicitClear = options?.explicitPhotoClear;
    const explicitDreamClear = Boolean(options?.explicitDreamGalleryClear);

    inFlightPhotoSyncCountRef.current++;
    try {
      const compAvatar =
        isValidImageReference(student.avatarUrl) && student.avatarUrl.length > 18000
          ? await compressPhotoForCloud(student.avatarUrl, 240, 300, 0.74, 150000)
          : student.avatarUrl;
      const compFather =
        isValidImageReference(student.fatherAvatarUrl) && student.fatherAvatarUrl.length > 18000
          ? await compressPhotoForCloud(student.fatherAvatarUrl, 240, 300, 0.74, 150000)
          : student.fatherAvatarUrl;
      const compMother =
        isValidImageReference(student.motherAvatarUrl) && student.motherAvatarUrl.length > 18000
          ? await compressPhotoForCloud(student.motherAvatarUrl, 240, 300, 0.74, 150000)
          : student.motherAvatarUrl;
      const compCouple =
        isValidImageReference(student.parentsCoupleAvatarUrl) && student.parentsCoupleAvatarUrl.length > 18000
          ? await compressPhotoForCloud(student.parentsCoupleAvatarUrl, 440, 320, 0.76, 150000)
          : student.parentsCoupleAvatarUrl;

      const latestExisting = latestStateRef.current.students.find((s) => s.id === student.id) || existing;
      const regEntry = studentPhotoMapRef.current[student.id];

      const incomingNormalized: Student = {
        ...student,
        avatarUrl: compAvatar,
        fatherAvatarUrl: compFather,
        motherAvatarUrl: compMother,
        parentsCoupleAvatarUrl: compCouple,
        ...(explicitDreamClear ? ({ _explicitDreamGalleryClear: true } as any) : {}),
      };

      const { student: finalStudent } = reconcileStudentPhotoReferences(
        incomingNormalized,
        latestExisting,
        regEntry,
        { explicitClear }
      );
      if (explicitDreamClear && (!student.dreamGallery || student.dreamGallery.length === 0)) {
        finalStudent.dreamGallery = [];
      }

      const photosModified =
        (finalStudent.avatarUrl || '') !== (latestExisting?.avatarUrl || '') ||
        (finalStudent.fatherAvatarUrl || '') !== (latestExisting?.fatherAvatarUrl || '') ||
        (finalStudent.motherAvatarUrl || '') !== (latestExisting?.motherAvatarUrl || '') ||
        (finalStudent.parentsCoupleAvatarUrl || '') !== (latestExisting?.parentsCoupleAvatarUrl || '');

      const prevDreamSig = (latestExisting?.dreamGallery || []).map((p) => `${p.id}:${p.imageUrl?.length || 0}`).join('|');
      const nextDreamSig = (finalStudent.dreamGallery || []).map((p) => `${p.id}:${p.imageUrl?.length || 0}`).join('|');
      const dreamGalleryModified =
        explicitDreamClear || (student.dreamGallery !== undefined && prevDreamSig !== nextDreamSig);

      const nowIso = new Date().toISOString();
      // ALWAYS stamp metaUpdatedAt on every profile/roll/class/register edit so stale snapshots never revert it!
      finalStudent.metaUpdatedAt = nowIso;
      if (photosModified) {
        finalStudent.photoUpdatedAt = nowIso;
        lastLocalPhotoMutationTimeRef.current = Date.now();
        recentLocalPhotoUploadsRef.current.set(finalStudent.id, {
          avatarUrl: finalStudent.avatarUrl || '',
          fatherAvatarUrl: finalStudent.fatherAvatarUrl || '',
          motherAvatarUrl: finalStudent.motherAvatarUrl || '',
          parentsCoupleAvatarUrl: finalStudent.parentsCoupleAvatarUrl || '',
          photoUpdatedAt: nowIso,
          updatedAtMs: Date.now(),
          explicitlyCleared: {
            avatarUrl: Boolean(explicitClear?.avatarUrl && !finalStudent.avatarUrl),
            fatherAvatarUrl: Boolean(explicitClear?.fatherAvatarUrl && !finalStudent.fatherAvatarUrl),
            motherAvatarUrl: Boolean(explicitClear?.motherAvatarUrl && !finalStudent.motherAvatarUrl),
            parentsCoupleAvatarUrl: Boolean(
              explicitClear?.parentsCoupleAvatarUrl && !finalStudent.parentsCoupleAvatarUrl
            ),
          },
        });
      }

      // Immediately persist into durable outbox before network calls
      recordStudentUpsertOutbox(finalStudent, {
        ...(explicitClear ? { explicitPhotoClear: explicitClear as Record<string, boolean> } : {}),
        ...(explicitDreamClear ? { explicitDreamGalleryClear: true } : {}),
      });

      // Update registry cache synchronously (honoring explicit clear if set)
      if (
        finalStudent.avatarUrl ||
        finalStudent.fatherAvatarUrl ||
        finalStudent.motherAvatarUrl ||
        finalStudent.parentsCoupleAvatarUrl
      ) {
        studentPhotoMapRef.current[finalStudent.id] = {
          studentId: finalStudent.id,
          classId: finalStudent.classId,
          roll: finalStudent.roll,
          section: finalStudent.section,
          nameBn: finalStudent.nameBn,
          ...(finalStudent.avatarUrl ? { avatarUrl: finalStudent.avatarUrl } : {}),
          ...(finalStudent.fatherAvatarUrl ? { fatherAvatarUrl: finalStudent.fatherAvatarUrl } : {}),
          ...(finalStudent.motherAvatarUrl ? { motherAvatarUrl: finalStudent.motherAvatarUrl } : {}),
          ...(finalStudent.parentsCoupleAvatarUrl
            ? { parentsCoupleAvatarUrl: finalStudent.parentsCoupleAvatarUrl }
            : {}),
          photoUpdatedAt: finalStudent.photoUpdatedAt,
          updatedAt: nowIso,
        };
      } else if (
        explicitClear?.avatarUrl ||
        explicitClear?.fatherAvatarUrl ||
        explicitClear?.motherAvatarUrl ||
        explicitClear?.parentsCoupleAvatarUrl
      ) {
        delete studentPhotoMapRef.current[finalStudent.id];
      }

      setStudents((prev) => {
        const exists = prev.some((s) => s.id === finalStudent.id);
        const next = exists
          ? prev.map((s) => (s.id === finalStudent.id ? finalStudent : s))
          : [...prev, finalStudent];
        idbSet(`${STORAGE_KEY}_students`, next);
        persistStudentPhotoMapToIdb(next);
        return next;
      });

      const serverSavedOk = await pushSingleStudentWithRetry(
        explicitDreamClear ? ({ ...finalStudent, _explicitDreamGalleryClear: true } as any) : finalStudent,
        explicitClear
      );
      if (serverSavedOk) {
        markStudentOutboxConfirmed(finalStudent.id, 'server');
      }

      let cloudSavedOk = false;
      let cloudErrText: string | null = null;
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        if (isFirestoreWriteQuotaExhausted()) {
          cloudErrText =
            'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — আপনার পরিবর্তন এই ডিভাইসে সুরক্ষিত আছে, রিসেট হবে না।';
        } else {
          try {
            await syncStudentRecordToFirestore(
              finalStudent,
              activeCloudUser,
              latestStateRef.current.schoolInfo,
              explicitClear
            );
            let dreamSkipped = 0;
            if (dreamGalleryModified || (Array.isArray(finalStudent.dreamGallery) && finalStudent.dreamGallery.length > 0)) {
              const dreamRes = await syncStudentDreamGalleryToFirestore(
                finalStudent.id,
                finalStudent.dreamGallery || [],
                activeCloudUser,
                latestStateRef.current.schoolInfo
              );
              dreamSkipped = dreamRes.skippedOversized;
            }
            if (dreamSkipped > 0) {
              cloudErrText = `${toBengaliNumber(dreamSkipped)}টি AI ছবি অতিরিক্ত বড় হওয়ায় ক্লাউডে আপলোড করা যায়নি — অনুগ্রহ করে ছোট/কমপ্রেস করা ছবি দিন।`;
            } else {
              cloudSavedOk = true;
              markStudentOutboxConfirmed(finalStudent.id, 'cloud', { removeWhenCloudConfirmed: !serverSavedOk });
            }
          } catch (err: any) {
            if (isQuotaExhaustedError(err)) {
              markFirestoreWriteQuotaExhausted(err);
              cloudErrText =
                'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — আপনার পরিবর্তন এই ডিভাইসে সুরক্ষিত আছে, রিসেট হবে না।';
            } else {
              const rawMsg = String(err?.message || '');
              cloudErrText = rawMsg.includes('permission-denied')
                ? 'ক্লাউডে তথ্য সংরক্ষণের অনুমতি পাওয়া যায়নি (ডেটা লক চালু থাকতে পারে বা অনুমোদিত অ্যাডমিন Gmail দিয়ে সাইন ইন করা নেই)।'
                : 'ফায়ারবেজ ক্লাউডে তথ্য সংরক্ষণ ব্যর্থ হয়েছে — পরিবর্তন এই ডিভাইসে সুরক্ষিত আছে, পুনরায় চেষ্টা করুন।';
            }
          }
        }
      }

      if (cloudErrText) {
        setCloudSyncError(cloudErrText);
        setSyncErrorMessage(cloudErrText);
      } else if (cloudSavedOk) {
        setCloudSyncError(null);
        setSyncErrorMessage(null);
        setServerSyncStatus('synced');
      }

      if (cloudSavedOk) return true;
      if (serverSavedOk && !cloudErrText) return true;
      return false;
    } finally {
      inFlightPhotoSyncCountRef.current = Math.max(0, inFlightPhotoSyncCountRef.current - 1);
    }
  };

  const updateStudentPhoto = async (
    studentId: string,
    role: 'student' | 'father' | 'mother' | 'parents_couple',
    base64: string
  ): Promise<{ ok: boolean; avatarUrl: string; message: string }> => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        ok: false,
        avatarUrl: base64 || '',
        message: 'ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) থাকায় ছবি পরিবর্তন করা যাবে না।',
      };
    }
    lastLocalPhotoMutationTimeRef.current = Date.now();
    inFlightPhotoSyncCountRef.current++;
    try {
      const sanitizedInput = base64 && isValidImageReference(base64) ? base64 : '';
      const compressed = sanitizedInput
        ? role === 'parents_couple'
          ? await compressPhotoForCloud(sanitizedInput, 440, 320, 0.76, 150000)
          : await compressPhotoForCloud(sanitizedInput, 240, 300, 0.74, 150000)
        : '';
      const photoUpdatedAt = new Date().toISOString();
      const fieldKey =
        role === 'student'
          ? 'avatarUrl'
          : role === 'father'
          ? 'fatherAvatarUrl'
          : role === 'mother'
          ? 'motherAvatarUrl'
          : 'parentsCoupleAvatarUrl';

      const currentLatest = latestStateRef.current.students.find((s) => s.id === studentId);
      if (!currentLatest) {
        return { ok: false, avatarUrl: compressed, message: 'শিক্ষার্থী পাওয়া যায়নি।' };
      }

      const explicitFieldClear: ExplicitPhotoClearFlags | undefined = !compressed ? { [fieldKey]: true } : undefined;
      const prevGuard = recentLocalPhotoUploadsRef.current.get(studentId);
      recentLocalPhotoUploadsRef.current.set(studentId, {
        avatarUrl: role === 'student' ? compressed : prevGuard?.avatarUrl ?? currentLatest.avatarUrl ?? '',
        fatherAvatarUrl: role === 'father' ? compressed : prevGuard?.fatherAvatarUrl ?? currentLatest.fatherAvatarUrl ?? '',
        motherAvatarUrl: role === 'mother' ? compressed : prevGuard?.motherAvatarUrl ?? currentLatest.motherAvatarUrl ?? '',
        parentsCoupleAvatarUrl:
          role === 'parents_couple'
            ? compressed
            : prevGuard?.parentsCoupleAvatarUrl ?? currentLatest.parentsCoupleAvatarUrl ?? '',
        photoUpdatedAt,
        updatedAtMs: Date.now(),
        explicitlyCleared: {
          ...(prevGuard?.explicitlyCleared || {}),
          [fieldKey]: !compressed,
        },
      });

      const { student: updatedStudent } = reconcileStudentPhotoReferences(
        {
          ...currentLatest,
          [fieldKey]: compressed,
          photoUpdatedAt,
        },
        currentLatest,
        studentPhotoMapRef.current[studentId],
        { explicitClear: explicitFieldClear }
      );

      setStudents((prev) => {
        const next = prev.map((s) => (s.id === studentId ? updatedStudent : s));
        idbSet(`${STORAGE_KEY}_students`, next);
        persistStudentPhotoMapToIdb(next);
        return next;
      });

      const serverSavedOk = await pushSingleStudentWithRetry(updatedStudent, explicitFieldClear);
      let cloudSavedOk = false;
      let cloudErrMsg = '';
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser && activeCloudUser.emailVerified) {
        if (isFirestoreWriteQuotaExhausted()) {
          cloudErrMsg = 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে)';
        } else {
          try {
            await syncStudentRecordToFirestore(
              updatedStudent,
              activeCloudUser,
              latestStateRef.current.schoolInfo,
              explicitFieldClear
            );
            cloudSavedOk = true;
          } catch (err) {
            if (isQuotaExhaustedError(err)) {
              markFirestoreWriteQuotaExhausted(err);
              cloudErrMsg = 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে';
            } else {
              cloudErrMsg = 'ফায়ারবেজ ক্লাউডে ছবি আপলোড ব্যর্থ হয়েছে';
            }
          }
        }
      }

      const finalOk = cloudSavedOk || (serverSavedOk && !cloudErrMsg);
      return {
        ok: finalOk,
        avatarUrl: compressed,
        message: cloudSavedOk
          ? `✓ "${updatedStudent.nameBn}"-এর ছবি ফায়ারবেজ ক্লাউডে স্থায়ীভাবে সংরক্ষিত হয়েছে`
          : finalOk
          ? `✓ "${updatedStudent.nameBn}"-এর ছবি সার্ভারে স্থায়ীভাবে সংরক্ষিত হয়েছে`
          : `⚠ "${updatedStudent.nameBn}"-এর ছবি সংরক্ষণ হয়নি${cloudErrMsg ? ` — ${cloudErrMsg}` : ' — ইন্টারনেট বা সার্ভার চেক করুন'}`,
      };
    } finally {
      inFlightPhotoSyncCountRef.current = Math.max(0, inFlightPhotoSyncCountRef.current - 1);
    }
  };

  const batchUpdateStudentPhotos = async (
    items: {
      id: string;
      avatarUrl?: string;
      fatherAvatarUrl?: string;
      motherAvatarUrl?: string;
      parentsCoupleAvatarUrl?: string;
      photoUpdatedAt?: string;
    }[]
  ): Promise<{ ok: boolean; updatedCount: number; message: string }> => {
    if (!items || items.length === 0) {
      return { ok: true, updatedCount: 0, message: 'কোনো ছবি নির্বাচন করা হয়নি।' };
    }
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        ok: false,
        updatedCount: 0,
        message: 'ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) থাকায় ছবি পরিবর্তন করা যাবে না।',
      };
    }
    lastLocalPhotoMutationTimeRef.current = Date.now();
    inFlightPhotoSyncCountRef.current++;
    try {
      const nowIso = new Date().toISOString();
      const itemMap = new Map<string, (typeof items)[0]>();
      for (const it of items) {
        if (it && it.id) {
          const ts = it.photoUpdatedAt || nowIso;
          itemMap.set(it.id, { ...it, photoUpdatedAt: ts });
          recentLocalPhotoUploadsRef.current.set(it.id, {
            avatarUrl: it.avatarUrl,
            fatherAvatarUrl: it.fatherAvatarUrl,
            motherAvatarUrl: it.motherAvatarUrl,
            parentsCoupleAvatarUrl: it.parentsCoupleAvatarUrl,
            photoUpdatedAt: ts,
            updatedAtMs: Date.now(),
          });
        }
      }

      let changedStudents: Student[] = [];
      setStudents((prev) => {
        const next = prev.map((s) => {
          const inc = itemMap.get(s.id);
          if (!inc) return s;
          const { student: upd } = reconcileStudentPhotoReferences(
            {
              ...s,
              ...(inc.avatarUrl !== undefined ? { avatarUrl: inc.avatarUrl } : {}),
              ...(inc.fatherAvatarUrl !== undefined ? { fatherAvatarUrl: inc.fatherAvatarUrl } : {}),
              ...(inc.motherAvatarUrl !== undefined ? { motherAvatarUrl: inc.motherAvatarUrl } : {}),
              ...(inc.parentsCoupleAvatarUrl !== undefined
                ? { parentsCoupleAvatarUrl: inc.parentsCoupleAvatarUrl }
                : {}),
              photoUpdatedAt: inc.photoUpdatedAt || nowIso,
            },
            s,
            studentPhotoMapRef.current[s.id]
          );
          changedStudents.push(upd);
          return upd;
        });
        idbSet(`${STORAGE_KEY}_students`, next);
        persistStudentPhotoMapToIdb(next);
        return next;
      });

      // Fallback compute if state updater is batched
      if (changedStudents.length === 0) {
        changedStudents = latestStateRef.current.students
          .filter((s) => itemMap.has(s.id))
          .map((s) => {
            const inc = itemMap.get(s.id)!;
            return reconcileStudentPhotoReferences(
              {
                ...s,
                ...(inc.avatarUrl !== undefined ? { avatarUrl: inc.avatarUrl } : {}),
                ...(inc.fatherAvatarUrl !== undefined ? { fatherAvatarUrl: inc.fatherAvatarUrl } : {}),
                ...(inc.motherAvatarUrl !== undefined ? { motherAvatarUrl: inc.motherAvatarUrl } : {}),
                ...(inc.parentsCoupleAvatarUrl !== undefined
                  ? { parentsCoupleAvatarUrl: inc.parentsCoupleAvatarUrl }
                  : {}),
                photoUpdatedAt: inc.photoUpdatedAt || nowIso,
              },
              s,
              studentPhotoMapRef.current[s.id]
            ).student;
          });
      }

      const ok = await pushPhotosInChunks(changedStudents);
      if (ok) {
        setServerSyncStatus('synced');
        setSyncErrorMessage(null);
      } else {
        setServerSyncStatus('error');
        setSyncErrorMessage('সার্ভারে সব ছবি সেভ হতে পারেনি। পুনরায় চেষ্টা করুন।');
      }

      return {
        ok,
        updatedCount: changedStudents.length,
        message: ok
          ? `✓ ${toBengaliNumber(changedStudents.length)} জন শিক্ষার্থীর ছবি সার্ভারে স্থায়ীভাবে সংরক্ষিত হয়েছে`
          : '⚠ সার্ভারে সব ছবি সংরক্ষিত হতে সমস্যা হয়েছে',
      };
    } finally {
      inFlightPhotoSyncCountRef.current = Math.max(0, inFlightPhotoSyncCountRef.current - 1);
    }
  };

  const deleteStudent = (studentId: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    recentlyDeletedStudentIdsRef.current.add(studentId);
    recentLocalStudentAddsRef.current.delete(studentId);
    recordStudentDeleteTombstones([studentId]);
    setStudents((prev) => {
      const next = prev.filter((s) => s.id !== studentId);
      idbSet(`${STORAGE_KEY}_students`, next);
      return next;
    });
    const activeCloudUser = cloudUserRef.current;
    if (
      activeCloudUser?.emailVerified &&
      cloudStaffAccessRef.current.canApproveOrWrite &&
      !isFirestoreWriteQuotaExhausted()
    ) {
      void deleteStudentsFromFirestore([studentId], activeCloudUser)
        .then(() => markStudentTombstoneConfirmed([studentId], 'cloud', { removeWhenCloudConfirmed: true }))
        .catch(() => {});
    }
  };

  const addSecurityLog = useCallback(
    (
      logData: Omit<SecurityGatepassLog, 'id' | 'timestamp'> & { id?: string; timestamp?: string },
      options?: { suppressAutoPush?: boolean }
    ): SecurityGatepassLog => {
      const newLog: SecurityGatepassLog = {
        ...logData,
        id: logData.id || `seclog_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: logData.timestamp || new Date().toISOString(),
      };
      if (options?.suppressAutoPush) {
        suppressNextAutoPushRef.current = true;
      }
      setSecurityLogs((prev) => {
        const existingIdx = prev.findIndex((l) => l.id === newLog.id);
        if (existingIdx >= 0) {
          const cur = prev[existingIdx];
          const mergedLog: SecurityGatepassLog = {
            ...cur,
            ...newLog,
            portalUserId: newLog.portalUserId || cur.portalUserId,
            classId: newLog.classId || cur.classId,
            section: newLog.section || cur.section,
            studentEtiquetteReply: newLog.studentEtiquetteReply || cur.studentEtiquetteReply,
            guardianAcknowledged: Boolean(cur.guardianAcknowledged || newLog.guardianAcknowledged),
            acknowledgedAt: newLog.acknowledgedAt || cur.acknowledgedAt,
            guardianResponse: newLog.guardianResponse || cur.guardianResponse,
            acknowledgedBy: newLog.acknowledgedBy || cur.acknowledgedBy,
          };
          if (
            cur.action === mergedLog.action &&
            cur.timestamp === mergedLog.timestamp &&
            cur.portalUserId === mergedLog.portalUserId &&
            cur.classId === mergedLog.classId &&
            cur.section === mergedLog.section &&
            cur.studentEtiquetteReply === mergedLog.studentEtiquetteReply &&
            cur.guardianAcknowledged === mergedLog.guardianAcknowledged &&
            cur.acknowledgedAt === mergedLog.acknowledgedAt &&
            cur.guardianResponse === mergedLog.guardianResponse &&
            cur.acknowledgedBy === mergedLog.acknowledgedBy &&
            cur.serverTimestamp === mergedLog.serverTimestamp
          ) {
            return prev;
          }
          const updated = [...prev];
          updated[existingIdx] = mergedLog;
          return updated;
        }
        return [newLog, ...prev].slice(0, 1000);
      });
      return newLog;
    },
    []
  );

  const updateSecurityLogEtiquette = useCallback(async (logId: string, replyText: string) => {
    const cleanReply = replyText.trim() || 'ওয়ালাইকুমুস সালাম ওয়া রাহমাতুল্লাহ';
    setSecurityLogs((prev) =>
      prev.map((l) => (l.id === logId ? { ...l, studentEtiquetteReply: cleanReply } : l))
    );
    try {
      await fetch('/api/security/etiquette', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId, studentEtiquetteReply: cleanReply }),
      });
    } catch {
      // Non-fatal
    }
  }, []);

  const broadcastSecurityLogToCloud = useCallback(
    async (
      log: SecurityGatepassLog
    ): Promise<{ ok: boolean; guardianCount?: number; error?: string; quotaExhausted?: boolean }> => {
      if (!cloudUser || !cloudUser.emailVerified) {
        return { ok: false, error: 'Google ক্লাউড পুশ চালু নেই।' };
      }
      if (isFirestoreWriteQuotaExhausted()) {
        const quotaMsg =
          'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভারে লাইভ অ্যালার্ম সচল আছে, তবে দূরবর্তী ক্লাউড পুশ স্থগিত।';
        setCloudSyncError(quotaMsg);
        return { ok: false, guardianCount: 0, error: quotaMsg, quotaExhausted: true };
      }
      const matchedStudent = latestStateRef.current.students.find(
        (s) =>
          s.id === log.studentId ||
          (log.portalUserId && getStudentPortalId(s).toUpperCase() === log.portalUserId.toUpperCase()) ||
          (log.classId && s.classId === log.classId && Number(s.roll) === Number(log.studentRoll))
      );
      try {
        const res = await pushSecurityLogToFirestore(
          log,
          cloudUser,
          latestStateRef.current.schoolInfo,
          matchedStudent?.guardianUid,
          matchedStudent?.guardianUids
        );
        return { ok: true, guardianCount: res.guardianCount };
      } catch (err: any) {
        console.warn('Firestore security log push warning:', err);
        const msg = err?.message || '';
        const isQuota = isQuotaExhaustedError(err) || isFirestoreWriteQuotaExhausted();
        const friendlyError = isQuota
          ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — দূরবর্তী ক্লাউড পুশ স্থগিত।'
          : msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')
          ? `এই ফোনের Gmail (${cloudUser.email}) এখনো স্ক্যানার হিসেবে অনুমোদিত নয় — অভিভাবকের ফোনে ক্লাউড মেসেজ যায়নি।`
          : 'Google ক্লাউডে স্ক্যান পাঠাতে সমস্যা হয়েছে।';
        setCloudSyncError(friendlyError);
        return { ok: false, error: friendlyError, ...(isQuota ? { quotaExhausted: true } : {}) };
      }
    },
    [cloudUser]
  );

  const pullCloudSecurityLogsNow = useCallback(async (): Promise<SecurityGatepassLog[]> => {
    if (!cloudUser || !cloudUser.emailVerified) return [];
    try {
      const cloudLogs = await pullLatestCloudSecurityLogs(cloudUser, {
        isStaffOrAdmin: cloudPushAuthorizedRef.current === true,
      });
      mergeCloudSecurityLogsIntoState(cloudLogs);
      setCloudConnectionStatus('connected');
      setCloudSyncError(
        isFirestoreWriteQuotaExhausted()
          ? 'আজকের Firebase ক্লাউড রাইট কোটা পূর্ণ হয়েছে (আগামীকাল রিসেট হবে) — লোকাল সার্ভার ও ব্রাউজারে সকল কার্যক্রম সচল আছে।'
          : null
      );
      return cloudLogs;
    } catch {
      return [];
    }
  }, [cloudUser, mergeCloudSecurityLogsIntoState]);

  const acknowledgeSecurityLog = useCallback(
    async (logId: string, guardianResponse: string, acknowledgedBy?: string) => {
      const ackTime = new Date().toISOString();
      const responseText = guardianResponse.trim() || 'মেসেজ শুনেছি ও নিশ্চিত করলাম';
      let targetStudentId = '';

      setSecurityLogs((prev) =>
        prev.map((l) => {
          if (l.id === logId) {
            targetStudentId = l.studentId;
            return {
              ...l,
              guardianAcknowledged: true,
              acknowledgedAt: ackTime,
              guardianResponse: responseText,
              acknowledgedBy: acknowledgedBy || 'অভিভাবক',
            };
          }
          return l;
        })
      );

      if (cloudUser && cloudUser.emailVerified) {
        acknowledgeSecurityLogInFirestore(
          logId,
          responseText,
          acknowledgedBy || 'অভিভাবক',
          cloudUser
        ).catch((err) => console.warn('Firestore ack sync warning:', err));
      }

      try {
        await fetch('/api/security/acknowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            logId,
            studentId: targetStudentId,
            guardianResponse: responseText,
            acknowledgedBy: acknowledgedBy || 'অভিভাবক',
          }),
        });
      } catch (err) {
        console.warn('Could not sync guardian acknowledgement to server:', err);
      }
    },
    [cloudUser]
  );

  const clearSecurityLogs = () => {
    setSecurityLogs([]);
  };

  const bulkImportStudents = (
    newStudentsData: Omit<Student, 'id'>[],
    options?: {
      mode?: 'append' | 'upsert' | 'replace';
      targetClassId?: string;
      targetClassIds?: string[];
      targetSection?: string;
    }
  ): number => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return 0;
    const mode = options?.mode || 'append';
    const targetClassId = options?.targetClassId;
    const targetClassIds = options?.targetClassIds;
    const targetSection = options?.targetSection;

    setStudents((prev) => {
      // Build relational photo lookup BEFORE mutating/replacing so Play..Class 8 photos are NEVER lost on re-import
      const relPhotoIndex = new Map<string, Partial<StudentPhotoRegistryEntry>>();
      for (const entry of Object.values(studentPhotoMapRef.current)) {
        const rk = buildStudentRelationKey({ classId: entry.classId, roll: entry.roll }, false);
        if (rk && (isValidImageReference(entry.avatarUrl) || isValidImageReference(entry.fatherAvatarUrl) || isValidImageReference(entry.motherAvatarUrl))) {
          relPhotoIndex.set(rk, entry);
        }
      }
      for (const existingStd of prev) {
        const rk = buildStudentRelationKey(existingStd, false);
        if (
          rk &&
          (isValidImageReference(existingStd.avatarUrl) ||
            isValidImageReference(existingStd.fatherAvatarUrl) ||
            isValidImageReference(existingStd.motherAvatarUrl))
        ) {
          relPhotoIndex.set(rk, {
            studentId: existingStd.id,
            classId: existingStd.classId,
            roll: existingStd.roll,
            section: existingStd.section,
            nameBn: existingStd.nameBn,
            avatarUrl: existingStd.avatarUrl,
            fatherAvatarUrl: existingStd.fatherAvatarUrl,
            motherAvatarUrl: existingStd.motherAvatarUrl,
            photoUpdatedAt: existingStd.photoUpdatedAt,
          });
        }
      }

      let baseList = [...prev];

      if (mode === 'replace') {
        const classesToRemove = new Set<string>();
        if (targetClassId) {
          classesToRemove.add(targetClassId);
        } else if (targetClassIds && targetClassIds.length > 0) {
          targetClassIds.forEach((id) => classesToRemove.add(id));
        } else {
          // Detect all classes present in incoming students
          newStudentsData.forEach((s) => {
            if (s.classId) classesToRemove.add(s.classId);
          });
        }

        if (classesToRemove.size > 0) {
          baseList = baseList.filter((s) => {
            if (classesToRemove.has(s.classId)) {
              if (targetSection) {
                return s.section !== targetSection;
              }
              return false;
            }
            return true;
          });
        }
      }

      if (mode === 'upsert') {
        const toAdd: Student[] = [];
        newStudentsData.forEach((item, idx) => {
          const existingIdx = baseList.findIndex(
            (s) =>
              s.classId === item.classId &&
              s.roll === item.roll &&
              (!item.section || !s.section || s.section === item.section)
          );
          if (existingIdx >= 0) {
            const existingRow = baseList[existingIdx];
            const rk = buildStudentRelationKey(existingRow, false);
            const regEntry = studentPhotoMapRef.current[existingRow.id] || (rk ? relPhotoIndex.get(rk) : undefined);
            baseList[existingIdx] = reconcileStudentPhotoReferences(
              { ...item, id: existingRow.id },
              existingRow,
              regEntry
            ).student;
          } else {
            const rk = buildStudentRelationKey(item, false);
            const regEntry = rk ? relPhotoIndex.get(rk) : undefined;
            const resolvedId = regEntry?.studentId || `std_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`;
            toAdd.push(
              reconcileStudentPhotoReferences({ ...item, id: resolvedId }, undefined, regEntry).student
            );
          }
        });
        const merged = ensureUniqueStudentCredentials([...baseList, ...toAdd]);
        idbSet(`${STORAGE_KEY}_students`, merged);
        persistStudentPhotoMapToIdb(merged);
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const stampedUpserts: Student[] = merged.map((s) => ({
          ...s,
          metaUpdatedAt: s.metaUpdatedAt || nowIso,
        }));
        const dirtyForOutbox = toAdd.map((s) => ({ ...s, metaUpdatedAt: nowIso }));
        if (dirtyForOutbox.length > 0) {
          recordStudentUpsertOutbox(dirtyForOutbox, { isNew: true });
        }
        for (const s of dirtyForOutbox) {
          recentLocalStudentAddsRef.current.set(s.id, {
            student: s,
            updatedAtMs: nowMs,
            cloudConfirmed: false,
            serverConfirmed: false,
          });
        }
        const activeCloudUser = cloudUserRef.current;
        if (dirtyForOutbox.length > 0 && activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
          void batchPushStudentsToFirestore(dirtyForOutbox, activeCloudUser, latestStateRef.current.schoolInfo)
            .then((res) => {
              if (res.failedCount === 0) {
                markStudentOutboxConfirmed(dirtyForOutbox.map((s) => s.id), 'cloud');
              }
            })
            .catch(() => {});
        }
        return stampedUpserts;
      }

      // Default append or replace: reconcile with relation registry if photos exist for (classId, roll)
      const nowIsoCreated = new Date().toISOString();
      const created: Student[] = newStudentsData.map((data, idx) => {
        const rk = buildStudentRelationKey(data, false);
        const regEntry = rk ? relPhotoIndex.get(rk) : undefined;
        const resolvedId =
          mode === 'replace' && regEntry?.studentId
            ? regEntry.studentId
            : `std_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`;
        return {
          ...reconcileStudentPhotoReferences({ ...data, id: resolvedId }, undefined, regEntry).student,
          metaUpdatedAt: nowIsoCreated,
        };
      });
      const next = ensureUniqueStudentCredentials([...baseList, ...created]);
      idbSet(`${STORAGE_KEY}_students`, next);
      persistStudentPhotoMapToIdb(next);
      const nowMs = Date.now();
      recordStudentUpsertOutbox(created, { isNew: true });
      for (const s of created) {
        recentLocalStudentAddsRef.current.set(s.id, {
          student: s,
          updatedAtMs: nowMs,
          cloudConfirmed: false,
          serverConfirmed: false,
        });
      }
      const activeCloudUser = cloudUserRef.current;
      if (created.length > 0 && activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        void batchPushStudentsToFirestore(created, activeCloudUser, latestStateRef.current.schoolInfo)
          .then((res) => {
            if (res.failedCount === 0) {
              markStudentOutboxConfirmed(created.map((s) => s.id), 'cloud');
            }
          })
          .catch(() => {});
      }
      return next;
    });

    return newStudentsData.length;
  };

  const moveStudentsToClass = (studentIds: string[], targetClassId: string, targetSection?: string): number => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return 0;
    const idSet = new Set(studentIds);
    const nowIso = new Date().toISOString();
    const movedList: Student[] = [];
    setStudents((prev) => {
      const next = prev.map((s) => {
        if (idSet.has(s.id)) {
          const moved: Student = {
            ...reconcileStudentPhotoReferences(
              {
                ...s,
                classId: targetClassId,
                ...(targetSection !== undefined ? { section: targetSection } : {}),
              },
              s,
              studentPhotoMapRef.current[s.id]
            ).student,
            metaUpdatedAt: nowIso,
          };
          movedList.push(moved);
          return moved;
        }
        return s;
      });
      idbSet(`${STORAGE_KEY}_students`, next);
      persistStudentPhotoMapToIdb(next);
      return next;
    });
    if (movedList.length > 0) {
      recordStudentUpsertOutbox(movedList);
      const activeCloudUser = cloudUserRef.current;
      if (activeCloudUser?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
        void batchPushStudentsToFirestore(movedList, activeCloudUser, latestStateRef.current.schoolInfo)
          .then((res) => {
            if (res.failedCount === 0) {
              markStudentOutboxConfirmed(movedList.map((s) => s.id), 'cloud');
            }
          })
          .catch(() => {});
      }
    }
    return movedList.length;
  };

  const deleteStudentsByClass = (classId: string, section?: string): number => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return 0;
    const deletedIds: string[] = [];
    setStudents((prev) => {
      const remaining = prev.filter((s) => {
        const matches = s.classId === classId && (!section || s.section === section);
        if (matches) {
          deletedIds.push(s.id);
          recentlyDeletedStudentIdsRef.current.add(s.id);
        }
        return !matches;
      });
      idbSet(`${STORAGE_KEY}_students`, remaining);
      return remaining;
    });
    if (deletedIds.length > 0) {
      recordStudentDeleteTombstones(deletedIds);
      const activeCloudUser = cloudUserRef.current;
      if (
        activeCloudUser?.emailVerified &&
        cloudStaffAccessRef.current.canApproveOrWrite &&
        !isFirestoreWriteQuotaExhausted()
      ) {
        void deleteStudentsFromFirestore(deletedIds, activeCloudUser)
          .then(() => markStudentTombstoneConfirmed(deletedIds, 'cloud', { removeWhenCloudConfirmed: true }))
          .catch(() => {});
      }
    }
    return deletedIds.length;
  };

  const deleteMultipleStudents = (studentIds: string[]): number => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return 0;
    const idSet = new Set(studentIds);
    const deletedIds: string[] = [];
    setStudents((prev) => {
      const remaining = prev.filter((s) => {
        if (idSet.has(s.id)) {
          deletedIds.push(s.id);
          recentlyDeletedStudentIdsRef.current.add(s.id);
          return false;
        }
        return true;
      });
      idbSet(`${STORAGE_KEY}_students`, remaining);
      return remaining;
    });
    if (deletedIds.length > 0) {
      recordStudentDeleteTombstones(deletedIds);
      const activeCloudUser = cloudUserRef.current;
      if (
        activeCloudUser?.emailVerified &&
        cloudStaffAccessRef.current.canApproveOrWrite &&
        !isFirestoreWriteQuotaExhausted()
      ) {
        void deleteStudentsFromFirestore(deletedIds, activeCloudUser)
          .then(() => markStudentTombstoneConfirmed(deletedIds, 'cloud', { removeWhenCloudConfirmed: true }))
          .catch(() => {});
      }
    }
    return deletedIds.length;
  };

  const flushPendingStudentMutations = useCallback(async (): Promise<{
    ok: boolean;
    syncedCount: number;
    error?: string;
  }> => {
    if (isFlushingStudentMutationsRef.current) {
      return { ok: true, syncedCount: 0 };
    }
    isFlushingStudentMutationsRef.current = true;
    try {
      await hydrateStudentOutboxFromIdb();
      const cloudPending = getCloudPendingStudentOutboxEntries();
      const serverPending = getServerPendingStudentOutboxEntries();
      const tombstonesPending = getPendingStudentTombstones();
      const activeCloudUser = cloudUserRef.current;
      let syncedCount = 0;
      let firstError: string | undefined;

      // 1. Flush pending edits/adds to Express server (if available)
      if (serverPending.length > 0) {
        for (const entry of serverPending) {
          try {
            const res = await fetch('/api/student/profile-update', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                studentId: entry.student.id,
                updates: entry.explicitDreamGalleryClear
                  ? { ...entry.student, _explicitDreamGalleryClear: true }
                  : entry.student,
                ...(entry.explicitPhotoClear ? { explicitPhotoClear: entry.explicitPhotoClear } : {}),
              }),
            });
            if (res.ok) {
              markStudentOutboxConfirmed(entry.student.id, 'server');
              syncedCount++;
            }
          } catch {
            // Static host or offline — rely on Firestore cloud flush below
            break;
          }
        }
      }

      // 2. Flush pending edits/adds & tombstones to Firebase Firestore
      if (activeCloudUser?.emailVerified) {
        if (isFirestoreWriteQuotaExhausted()) {
          firstError = 'আজকের Firebase দৈনিক রাইট কোটা পূর্ণ হয়েছে — সকল পরিবর্তন এই ডিভাইসে সুরক্ষিত আছে।';
        } else {
          if (cloudPending.length > 0) {
            try {
              const pushRes = await batchPushStudentsToFirestore(
                cloudPending.map((e) => e.student),
                activeCloudUser,
                latestStateRef.current.schoolInfo
              );
              if (pushRes.failedCount === 0) {
                const confirmedIds = cloudPending.map((e) => e.student.id);
                markStudentOutboxConfirmed(confirmedIds, 'cloud', { removeWhenCloudConfirmed: true });
                syncedCount += pushRes.pushedCount || confirmedIds.length;
                for (const entry of cloudPending) {
                  if (Array.isArray(entry.student.dreamGallery) && entry.student.dreamGallery.length > 0) {
                    await syncStudentDreamGalleryToFirestore(
                      entry.student.id,
                      entry.student.dreamGallery,
                      activeCloudUser,
                      latestStateRef.current.schoolInfo
                    ).catch(() => {});
                  }
                }
              } else {
                firstError = pushRes.error || 'কিছু শিক্ষার্থীর তথ্য ক্লাউডে সিঙ্ক হয়নি।';
              }
            } catch (err: any) {
              if (isQuotaExhaustedError(err)) {
                markFirestoreWriteQuotaExhausted(err);
                firstError = 'আজকের Firebase দৈনিক রাইট কোটা পূর্ণ হয়েছে — পরিবর্তন এই ডিভাইসে সুরক্ষিত আছে।';
              } else {
                firstError = 'ফায়ারবেজ ক্লাউডে সিঙ্ক করা যায়নি — ইন্টারনেট যাচাই করে পুনরায় চেষ্টা করুন।';
              }
            }
          }

          if (tombstonesPending.length > 0 && !isFirestoreWriteQuotaExhausted()) {
            try {
              const delIds = tombstonesPending.map((t) => t.id);
              await deleteStudentsFromFirestore(delIds, activeCloudUser);
              markStudentTombstoneConfirmed(delIds, 'cloud', { removeWhenCloudConfirmed: true });
              syncedCount += delIds.length;
            } catch (err: any) {
              if (isQuotaExhaustedError(err)) {
                markFirestoreWriteQuotaExhausted(err);
              }
              if (!firstError) firstError = 'মুছে ফেলা শিক্ষার্থীর তালিকা ক্লাউডে আপডেট করা যায়নি।';
            }
          }
        }
      } else if (cloudPending.length > 0 || tombstonesPending.length > 0) {
        firstError = 'ক্লাউডে স্থায়ীভাবে সংরক্ষণ করতে অনুমোদিত অ্যাডমিন Gmail দিয়ে সাইন ইন করুন।';
      }

      const nextPendingCount = getPendingStudentMutationCount();
      setPendingStudentSyncCount((prev) => (prev === nextPendingCount ? prev : nextPendingCount));
      return { ok: !firstError, syncedCount, ...(firstError ? { error: firstError } : {}) };
    } finally {
      isFlushingStudentMutationsRef.current = false;
    }
  }, []);

  // Hydrate persistent student outbox & auto-flush on mount, reconnect, and focus
  useEffect(() => {
    void hydrateStudentOutboxFromIdb().then(() => {
      const nextCount = getPendingStudentMutationCount();
      setPendingStudentSyncCount((prev) => (prev === nextCount ? prev : nextCount));
    });
    const unsub = subscribeStudentMutationStore(() => {
      const nextCount = getPendingStudentMutationCount();
      setPendingStudentSyncCount((prev) => (prev === nextCount ? prev : nextCount));
    });
    const handleOnline = () => {
      if (getPendingStudentMutationCount() > 0) {
        void flushPendingStudentMutations();
      }
    };
    const handleFocus = () => {
      if (getPendingStudentMutationCount() > 0) {
        void flushPendingStudentMutations();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    return () => {
      unsub();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
    };
  }, [flushPendingStudentMutations]);

  // Automatically flush any queued student edits whenever an authorized admin signs into Google Cloud
  useEffect(() => {
    if (!cloudUser?.emailVerified || !cloudStaffAccess.canApproveOrWrite) return;
    if (getPendingStudentMutationCount() > 0 && !isFirestoreWriteQuotaExhausted()) {
      void flushPendingStudentMutations();
    }
  }, [cloudUser?.uid, cloudUser?.emailVerified, cloudStaffAccess.canApproveOrWrite, flushPendingStudentMutations]);

  const persistPendingMarksQueue = useCallback(() => {
    const items = Array.from(pendingMarksQueueRef.current.values());
    setPendingMarksCount(items.length);
    if (typeof window !== 'undefined') {
      try {
        if (items.length === 0) {
          localStorage.removeItem(PENDING_MARKS_QUEUE_KEY);
        } else {
          localStorage.setItem(PENDING_MARKS_QUEUE_KEY, JSON.stringify(items));
        }
      } catch {
        // Ignore storage write errors
      }
    }
  }, []);

  const upsertExamRecordsFromServer = useCallback(
    (
      recordsMap: Record<string, StudentExamRecord>,
      options?: {
        suppressAutoPush?: boolean;
        isRemoteBroadcast?: boolean;
        updatedBy?: string;
        senderClientId?: string;
      }
    ) => {
      if (!recordsMap || typeof recordsMap !== 'object') return;
      const incomingKeys = Object.keys(recordsMap);
      if (incomingKeys.length === 0) return;

      if (options?.suppressAutoPush) {
        suppressNextAutoPushRef.current = true;
      }

      setExamRecords((prev) => {
        const merged = mergeExamRecordsMaps(prev, recordsMap);
        if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
        return merged;
      });

      if (
        options?.isRemoteBroadcast &&
        (!options.senderClientId || options.senderClientId !== clientInstanceIdRef.current)
      ) {
        setLastRemoteMarksUpdate({
          at: Date.now(),
          updatedBy: options.updatedBy,
          recordIds: incomingKeys,
        });
      }
    },
    []
  );

  const enqueueDeltasIntoRef = useCallback(
    (deltas: PendingMarkDelta[]) => {
      for (const d of deltas) {
        if (!d || !d.key) continue;
        const existing = pendingMarksQueueRef.current.get(d.key);
        if (!existing) {
          pendingMarksQueueRef.current.set(d.key, d);
        } else {
          pendingMarksQueueRef.current.set(d.key, {
            ...existing,
            ...d,
            markData:
              d.markData || existing.markData
                ? {
                    ...(existing.markData || {}),
                    ...(d.markData || {}),
                    updatedAt: d.markData?.updatedAt || existing.markData?.updatedAt || new Date().toISOString(),
                  }
                : undefined,
            meta:
              d.meta || existing.meta
                ? {
                    ...(existing.meta || {}),
                    ...(d.meta || {}),
                    metaUpdatedAt:
                      d.meta?.metaUpdatedAt || existing.meta?.metaUpdatedAt || new Date().toISOString(),
                  }
                : undefined,
          });
        }
      }
      persistPendingMarksQueue();
    },
    [persistPendingMarksQueue]
  );

  const flushPendingMarksSync = useCallback(
    async (
      explicitUpdates?: PendingMarkDelta[]
    ): Promise<{ ok: boolean; savedCount: number; message?: string; failureKind?: string }> => {
      if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
        // Teacher devices & Developer-confirmed Read-Only devices never push queued mark edits over confirmed server data
        if (marksFlushTimerRef.current) {
          clearTimeout(marksFlushTimerRef.current);
          marksFlushTimerRef.current = null;
        }
        setMarksSyncFailureKind(null);
        setMarksSyncError(null);
        setMarksSyncStatus('synced');
        return { ok: true, savedCount: 0 };
      }
      if (explicitUpdates && explicitUpdates.length > 0) {
        enqueueDeltasIntoRef(explicitUpdates);
      }
      if (marksFlushTimerRef.current) {
        clearTimeout(marksFlushTimerRef.current);
        marksFlushTimerRef.current = null;
      }

      // Repair legacy/malformed queued items using full students & examTerms lookup; quarantine only truly unrepairable items without data loss
      let queueNormalized = false;
      const snapStudents = latestStateRef.current.students || [];
      const snapExamTerms = latestExamMetaRef.current.examTerms || [];
      const snapYear = normalizeAcademicYearKey(latestExamMetaRef.current.selectedYear) || '২০২৬';
      for (const [k, rawItem] of pendingMarksQueueRef.current.entries()) {
        const repaired = repairAndNormalizePendingDelta(rawItem, snapStudents, snapExamTerms, snapYear);
        if (!repaired) {
          const nextQCount = appendQuarantinedMarkBackup(rawItem, 'অসম্পূর্ণ আইডি/নম্বর ফরম্যাট');
          setQuarantinedMarksCount(nextQCount);
          pendingMarksQueueRef.current.delete(k);
          queueNormalized = true;
        } else if (
          repaired.key !== k ||
          repaired.studentId !== rawItem.studentId ||
          repaired.classId !== rawItem.classId ||
          repaired.academicYear !== rawItem.academicYear
        ) {
          pendingMarksQueueRef.current.delete(k);
          pendingMarksQueueRef.current.set(repaired.key, repaired);
          queueNormalized = true;
        }
      }
      if (queueNormalized) {
        persistPendingMarksQueue();
      }

      if (pendingMarksQueueRef.current.size === 0) {
        setMarksSyncFailureKind(null);
        setMarksSyncError(null);
        return { ok: true, savedCount: 0 };
      }
      if (marksFlushPromiseRef.current) {
        await marksFlushPromiseRef.current;
        if (pendingMarksQueueRef.current.size === 0) {
          return { ok: true, savedCount: 0 };
        }
      }

      const buildExamRecordsFromBatch = (batch: PendingMarkDelta[]): StudentExamRecord[] => {
        const snapRecords = latestStateRef.current.examRecords || {};
        const snapClasses = latestStateRef.current.classes || [];
        const byRecordId = new Map<string, StudentExamRecord>();
        const actorDisplay = getActiveActorDisplayName();
        for (const delta of batch) {
          if (!delta.recordId || !delta.studentId || !delta.examId || !delta.academicYear || !delta.classId) {
            continue;
          }
          const base = byRecordId.get(delta.recordId) || snapRecords[delta.recordId] || {
            id: delta.recordId,
            studentId: delta.studentId,
            examId: delta.examId,
            academicYear: delta.academicYear,
            classId: delta.classId,
            section: delta.section || '',
            marks: {},
            teacherRemarks: '',
          };
          const clsObj = snapClasses.find((c) => c.id === delta.classId);
          const subObj = delta.subjectId
            ? clsObj?.defaultSubjects.find((s) => s.id === delta.subjectId) || null
            : null;
          const nextMarks: Record<string, StudentSubjectMark> = {
            ...(base.marks && typeof base.marks === 'object' ? base.marks : {}),
          };
          if (delta.subjectId && delta.markData) {
            const prevSub = nextMarks[delta.subjectId];
            nextMarks[delta.subjectId] = normalizeAndComputeSubjectMark({
              subjectId: delta.subjectId,
              examMarks: delta.markData.examMarks ?? prevSub?.examMarks ?? null,
              monthlyMarks20: delta.markData.monthlyMarks20 ?? prevSub?.monthlyMarks20 ?? null,
              subject: subObj,
              updatedAt: delta.markData.updatedAt || prevSub?.updatedAt,
              updatedBy: actorDisplay,
            });
          }
          byRecordId.set(delta.recordId, {
            ...base,
            id: delta.recordId,
            studentId: delta.studentId,
            examId: delta.examId,
            academicYear: delta.academicYear,
            classId: delta.classId,
            section: delta.section || base.section || '',
            marks: nextMarks,
            ...(delta.meta?.workingDays !== undefined
              ? { workingDays: delta.meta.workingDays }
              : base.workingDays !== undefined
              ? { workingDays: base.workingDays }
              : {}),
            ...(delta.meta?.attendance !== undefined
              ? { attendance: delta.meta.attendance }
              : base.attendance !== undefined
              ? { attendance: base.attendance }
              : {}),
            teacherRemarks:
              delta.meta?.teacherRemarks !== undefined
                ? delta.meta.teacherRemarks
                : base.teacherRemarks || '',
            ...(delta.meta?.metaUpdatedAt
              ? { metaUpdatedAt: delta.meta.metaUpdatedAt }
              : base.metaUpdatedAt
              ? { metaUpdatedAt: base.metaUpdatedAt }
              : {}),
            updatedAt: new Date().toISOString(),
            updatedBy: actorDisplay,
          });
        }
        return Array.from(byRecordId.values());
      };

      const postBatchWithRetry = async (batch: PendingMarkDelta[]) => {
        const headers = getStaffOrOfficialAuthHeaders();
        const body = JSON.stringify({
          updates: batch,
          senderClientId: clientInstanceIdRef.current,
        });
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetch('/api/marks/save', {
              method: 'POST',
              credentials: 'same-origin',
              cache: 'no-store',
              headers,
              body,
            });
            const parsed = await parseJsonApiResponse<any>(res);
            if (!parsed.ok && [502, 503, 504].includes(parsed.status) && attempt === 0) {
              await new Promise((r) => setTimeout(r, 500));
              continue;
            }
            return parsed;
          } catch (fetchErr) {
            if (attempt === 0 && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
              await new Promise((r) => setTimeout(r, 500));
              continue;
            }
            throw fetchErr;
          }
        }
        throw new Error('সার্ভার থেকে উত্তর পাওয়া যায়নি।');
      };

      const syncBatchViaSchoolDataFallback = async (
        recordsToSave: StudentExamRecord[]
      ): Promise<{ ok: boolean; status: number; message?: string }> => {
        if (recordsToSave.length === 0) return { ok: false, status: 400 };
        try {
          const snap = latestStateRef.current;
          const batchRecsMap: Record<string, StudentExamRecord> = {};
          for (const rec of recordsToSave) {
            if (rec?.id) batchRecsMap[rec.id] = rec;
          }
          const mergedFallbackExamRecords = mergeExamRecordsMaps(
            snap.examRecords || {},
            batchRecsMap
          );
          const lightweightPayload = {
            ...snap,
            students: (snap.students || []).map((s) => ({
              ...s,
              avatarUrl: '',
              fatherAvatarUrl: '',
              motherAvatarUrl: '',
              parentsCoupleAvatarUrl: '',
              _photosStripped: true,
            })),
            examRecords: mergedFallbackExamRecords,
          };
          const fallbackRes = await fetch('/api/school-data', {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: getStaffOrOfficialAuthHeaders(),
            body: JSON.stringify(lightweightPayload),
          });
          const parsedFallback = await parseJsonApiResponse<any>(fallbackRes);
          return {
            ok: parsedFallback.ok && Boolean(parsedFallback.data?.success),
            status: parsedFallback.status,
            message: parsedFallback.data?.message || parsedFallback.error || undefined,
          };
        } catch (err: any) {
          return { ok: false, status: 0, message: err?.message || undefined };
        }
      };

      const runFlush = async (): Promise<{
        ok: boolean;
        savedCount: number;
        message?: string;
        failureKind?: string;
      }> => {
        isFlushingMarksRef.current = true;
        setMarksSyncStatus('syncing');
        setMarksSyncError(null);
        setMarksSyncFailureKind(null);
        let totalSaved = 0;

        try {
          const allQueued = Array.from(pendingMarksQueueRef.current.values());
          const chunkQueue: PendingMarkDelta[][] = [];
          for (let i = 0; i < allQueued.length; i += SAFE_MARKS_BATCH_SIZE) {
            chunkQueue.push(allQueued.slice(i, i + SAFE_MARKS_BATCH_SIZE));
          }
          let quarantinedInRun = 0;

          while (chunkQueue.length > 0) {
            const batch = chunkQueue.shift()!;
            if (batch.length === 0) continue;
            const sentTimestamps = new Map<
              string,
              { markUpdatedAt?: string; metaUpdatedAt?: string }
            >();
            for (const item of batch) {
              sentTimestamps.set(item.key, {
                markUpdatedAt: item.markData?.updatedAt,
                metaUpdatedAt: item.meta?.metaUpdatedAt,
              });
            }

            const clearProcessedBatch = () => {
              for (const item of batch) {
                const latestInQueue = pendingMarksQueueRef.current.get(item.key);
                const sentMeta = sentTimestamps.get(item.key);
                if (!latestInQueue) continue;
                const sameMarkTs =
                  (latestInQueue.markData?.updatedAt || '') === (sentMeta?.markUpdatedAt || '');
                const sameMetaTs =
                  (latestInQueue.meta?.metaUpdatedAt || '') === (sentMeta?.metaUpdatedAt || '');
                if (sameMarkTs && sameMetaTs) {
                  pendingMarksQueueRef.current.delete(item.key);
                }
              }
              persistPendingMarksQueue();
            };

            const parsed = await postBatchWithRetry(batch);

            if (!parsed.ok || !parsed.data?.success) {
              const cloudUserActive = cloudUserRef.current;
              const recordsToCloud = buildExamRecordsFromBatch(batch);

              if (parsed.staticHostNoBackend) {
                let cloudErrorMsg = '';
                if (cloudUserActive?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
                  try {
                    const fsRes = await upsertExamRecordsInFirestore(
                      recordsToCloud,
                      cloudUserActive,
                      latestStateRef.current.schoolInfo,
                      latestStateRef.current.students
                    );
                    if (fsRes.ok) {
                      clearProcessedBatch();
                      totalSaved += batch.length;
                      continue;
                    }
                    cloudErrorMsg = fsRes.error || '';
                  } catch (err: any) {
                    cloudErrorMsg = err?.message || '';
                  }
                }
                const errMsg =
                  cloudErrorMsg ||
                  'এই হোস্টিংয়ে কেন্দ্রীয় সার্ভার চালু নেই — উপরে Google ক্লাউড সিঙ্ক যুক্ত করুন অথবা মূল অ্যাপ লিংক ব্যবহার করুন।';
                setMarksSyncFailureKind('static_no_cloud');
                setMarksSyncStatus('error');
                setMarksSyncError(errMsg);
                return { ok: false, savedCount: totalSaved, message: errMsg, failureKind: 'static_no_cloud' };
              }

              // If /api/marks/save returns 404 or 405 (e.g., older published host or proxy method rewrite),
              // seamlessly fall back to Firestore + POST /api/school-data so queued marks never remain stuck.
              if (parsed.status === 404 || parsed.status === 405) {
                let fsFallbackOk = false;
                if (cloudUserActive?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
                  try {
                    const fsRes = await upsertExamRecordsInFirestore(
                      recordsToCloud,
                      cloudUserActive,
                      latestStateRef.current.schoolInfo,
                      latestStateRef.current.students
                    );
                    fsFallbackOk = Boolean(fsRes.ok);
                  } catch {
                    fsFallbackOk = false;
                  }
                }
                const schoolDataFallback = await syncBatchViaSchoolDataFallback(recordsToCloud);
                if (schoolDataFallback.ok || fsFallbackOk) {
                  const localRecsMap: Record<string, StudentExamRecord> = {};
                  for (const rec of recordsToCloud) {
                    if (rec?.id) localRecsMap[rec.id] = rec;
                  }
                  if (Object.keys(localRecsMap).length > 0) {
                    upsertExamRecordsFromServer(localRecsMap, { suppressAutoPush: true });
                  }
                  clearProcessedBatch();
                  totalSaved += batch.length;
                  continue;
                }
                const routeErrMsg =
                  parsed.status === 405
                    ? `এন্ডপয়েন্ট /api/marks/save-এ POST মেথডের বদলে অন্য মেথড গেছে (HTTP 405)। পেজ রিলোড করে আবার চেষ্টা করুন।`
                    : `এন্ডপয়েন্ট /api/marks/save পাওয়া যায়নি (HTTP 404) — ব্যাকএন্ড রুট বা শেয়ার করা অ্যাপ সংস্করণ আপডেট নেই। পেজ রিলোড বা অ্যাপ পুনরায় পাবলিশ করুন।`;
                setMarksSyncFailureKind('server');
                setMarksSyncStatus('error');
                setMarksSyncError(routeErrMsg);
                return { ok: false, savedCount: totalSaved, message: routeErrMsg, failureKind: 'server' };
              }

              // Still back up safely to Cloud Firestore if connected while Express session refreshes
              if (cloudUserActive?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
                void upsertExamRecordsInFirestore(
                  recordsToCloud,
                  cloudUserActive,
                  latestStateRef.current.schoolInfo,
                  latestStateRef.current.students
                ).catch(() => {});
              }

              if (parsed.authRedirected) {
                const errMsg =
                  'ব্রাউজার সেশন নবায়ন প্রয়োজন — "সেশন রিফ্রেশ ও সিঙ্ক" বাটনে চাপুন বা পেজ রিলোড দিন।';
                setMarksSyncFailureKind('auth_redirect');
                setMarksSyncStatus('error');
                setMarksSyncError(errMsg);
                return { ok: false, savedCount: totalSaved, message: errMsg, failureKind: 'auth_redirect' };
              }

              if (parsed.status === 401) {
                const errMsg =
                  parsed.data?.message ||
                  'লগইন সেশন যাচাই হয়নি — অনুগ্রহ করে পুনরায় লগইন করে আবার সিঙ্ক করুন।';
                setMarksSyncFailureKind('auth_token');
                setMarksSyncStatus('error');
                setMarksSyncError(errMsg);
                return { ok: false, savedCount: totalSaved, message: errMsg, failureKind: 'auth_token' };
              }

              // Zero-loss HTTP 400 / 413 handling: recursively bisect batch so valid entries never stay wedged,
              // and quarantine any single rejected entry in localStorage backup rather than deleting data.
              if (parsed.status === 400 || parsed.status === 413) {
                if (batch.length > 1) {
                  const mid = Math.ceil(batch.length / 2);
                  chunkQueue.unshift(batch.slice(mid));
                  chunkQueue.unshift(batch.slice(0, mid));
                  continue;
                }
                const reason =
                  parsed.data?.message || parsed.error || `HTTP ${parsed.status}`;
                const nextQCount = appendQuarantinedMarkBackup(batch[0], reason);
                setQuarantinedMarksCount(nextQCount);
                quarantinedInRun++;
                clearProcessedBatch();
                continue;
              }

              const statusTag = parsed.status ? ` (HTTP ${parsed.status})` : '';
              const errMsg =
                (parsed.data?.message ||
                  parsed.error ||
                  'সার্ভারে নম্বর পাঠানো যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।') + statusTag;
              setMarksSyncFailureKind('server');
              setMarksSyncStatus('error');
              setMarksSyncError(errMsg);
              return { ok: false, savedCount: totalSaved, message: errMsg, failureKind: 'server' };
            }

            clearProcessedBatch();

            const json = parsed.data;
            if (json.markEntrySubmissions && typeof json.markEntrySubmissions === 'object') {
              upsertMarkSubmissionsFromServer(json.markEntrySubmissions, { suppressAutoPush: true });
            }

            if (json.records && typeof json.records === 'object') {
              upsertExamRecordsFromServer(json.records, { suppressAutoPush: true });
              try {
                if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
                  const ch = new BroadcastChannel('dlikon_gatepass_live');
                  ch.postMessage({
                    type: 'marks:updated',
                    records: json.records,
                    markEntrySubmissions: json.markEntrySubmissions || undefined,
                    updatedBy: json.updatedBy || getActiveActorDisplayName(),
                    senderClientId: clientInstanceIdRef.current,
                    serverTime: json.serverTime || Date.now(),
                  });
                  ch.close();
                }
              } catch {
                // Ignore BroadcastChannel error
              }
            }

            // Non-blocking backup to Cloud Firestore when connected (no cross-origin token forwarding)
            const cloudUserActive = cloudUserRef.current;
            if (cloudUserActive?.emailVerified && !isFirestoreWriteQuotaExhausted()) {
              const savedRecList =
                json.records && typeof json.records === 'object'
                  ? (Object.values(json.records) as StudentExamRecord[])
                  : buildExamRecordsFromBatch(batch);
              void upsertExamRecordsInFirestore(
                savedRecList,
                cloudUserActive,
                latestStateRef.current.schoolInfo,
                latestStateRef.current.students
              ).catch(() => {});
              if (json.markEntrySubmissions && typeof json.markEntrySubmissions === 'object') {
                void upsertMarkSubmissionsInFirestore(
                  Object.values(json.markEntrySubmissions) as MarkEntrySubmission[],
                  cloudUserActive,
                  latestStateRef.current.schoolInfo
                ).catch(() => {});
              }
            }

            totalSaved += Number(json.savedCount) || batch.length;
          }

          if (quarantinedInRun > 0 && totalSaved === 0) {
            const warnMsg = `${quarantinedInRun}টি অসামঞ্জস্যপূর্ণ এন্ট্রি নিরাপদ ব্যাকআপে সরানো হয়েছে — চাইলে JSON ব্যাকআপ ডাউনলোড করতে পারেন।`;
            setMarksSyncFailureKind('server');
            setMarksSyncStatus('error');
            setMarksSyncError(warnMsg);
            return { ok: false, savedCount: 0, message: warnMsg, failureKind: 'server' };
          }

          setLastMarksSyncedAt(
            new Date().toLocaleTimeString('bn-BD', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
          setMarksSyncFailureKind(null);
          setMarksSyncError(null);
          setMarksSyncStatus('synced');
          return { ok: true, savedCount: totalSaved };
        } catch (err: any) {
          const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
          const offlineMsg = isOffline
            ? 'ইন্টারনেট বিচ্ছিন্ন — নম্বর ফোনে জমা আছে, সংযোগ ফিরলেই অটো সিঙ্ক হবে।'
            : err?.message || 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।';
          setMarksSyncFailureKind('network');
          setMarksSyncStatus('error');
          setMarksSyncError(offlineMsg);
          return { ok: false, savedCount: totalSaved, message: offlineMsg, failureKind: 'network' };
        } finally {
          isFlushingMarksRef.current = false;
          marksFlushPromiseRef.current = null;
        }
      };

      const p = runFlush();
      marksFlushPromiseRef.current = p;
      return p;
    },
    [
      enqueueDeltasIntoRef,
      persistPendingMarksQueue,
      upsertExamRecordsFromServer,
      upsertMarkSubmissionsFromServer,
    ]
  );

  const enqueueMarkDeltaAndScheduleSync = useCallback(
    (deltas: PendingMarkDelta[]) => {
      if (!deltas || deltas.length === 0) return;
      enqueueDeltasIntoRef(deltas);
      setMarksSyncStatus('pending');
      setMarksSyncFailureKind(null);
      setMarksSyncError(null);
      if (marksFlushTimerRef.current) {
        clearTimeout(marksFlushTimerRef.current);
      }
      marksFlushTimerRef.current = setTimeout(() => {
        marksFlushTimerRef.current = null;
        void flushPendingMarksSync();
      }, 350);
    },
    [enqueueDeltasIntoRef, flushPendingMarksSync]
  );

  // Flush queued marks on reconnect, mount, or page close (keepalive)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (pendingMarksQueueRef.current.size > 0) {
      const bootTimer = setTimeout(() => {
        void flushPendingMarksSync();
      }, 900);
      return () => clearTimeout(bootTimer);
    }
  }, [flushPendingMarksSync]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      if (pendingMarksQueueRef.current.size > 0) {
        void flushPendingMarksSync();
      }
    };
    const handlePageExit = () => {
      if (pendingMarksQueueRef.current.size === 0) return;
      const batch = Array.from(pendingMarksQueueRef.current.values()).slice(0, SAFE_MARKS_BATCH_SIZE);
      try {
        void fetch('/api/marks/save', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: getStaffOrOfficialAuthHeaders(),
          body: JSON.stringify({
            updates: batch,
            senderClientId: clientInstanceIdRef.current,
          }),
          keepalive: true,
        });
      } catch {
        // Ignore keepalive failure on unload
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handlePageExit();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('pagehide', handlePageExit);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('pagehide', handlePageExit);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (marksFlushTimerRef.current) {
        clearTimeout(marksFlushTimerRef.current);
      }
    };
  }, [flushPendingMarksSync]);

  const saveMarkRecord = (
    studentId: string,
    examId: string,
    academicYear: string,
    classId: string,
    section: string,
    subjectId: string,
    markData: Partial<StudentSubjectMark>,
    meta?: { workingDays?: number; attendance?: number; teacherRemarks?: string }
  ) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
    const recordId = `${studentId}_${examId}_${normYear}`;
    const nowIso = new Date().toISOString();
    const actorName = getActiveActorDisplayName();
    const currentClass = classes.find((c) => c.id === classId);
    const subject = currentClass?.defaultSubjects.find((s) => s.id === subjectId) || null;
    const existingRecSnapshot = examRecords[recordId];
    const existingSubSnapshot = subjectId ? existingRecSnapshot?.marks?.[subjectId] : undefined;

    const hasSubjectMarkPatch =
      Boolean(subjectId) &&
      (markData.examMarks !== undefined || markData.monthlyMarks20 !== undefined);
    const hasMetaPatch =
      Boolean(meta) &&
      (meta?.workingDays !== undefined ||
        meta?.attendance !== undefined ||
        meta?.teacherRemarks !== undefined);

    const resolvedExamMarks =
      markData.examMarks !== undefined
        ? markData.examMarks
        : existingSubSnapshot?.examMarks ?? null;
    const resolvedMonthlyMarks =
      markData.monthlyMarks20 !== undefined
        ? markData.monthlyMarks20
        : existingSubSnapshot?.monthlyMarks20 ?? null;

    if (hasSubjectMarkPatch || hasMetaPatch) {
      suppressNextAutoPushRef.current = true;
    }

    setExamRecords((prev) => {
      const existing = prev[recordId] || {
        id: recordId,
        studentId,
        examId,
        academicYear: normYear,
        classId,
        section,
        marks: {},
        teacherRemarks: '',
      };

      const safeExistingMarks =
        existing.marks && typeof existing.marks === 'object' ? existing.marks : {};
      const currentSubjectMark = subjectId ? safeExistingMarks[subjectId] : undefined;
      const nextExam =
        markData.examMarks !== undefined
          ? markData.examMarks
          : currentSubjectMark?.examMarks ?? null;
      const nextMonthly =
        markData.monthlyMarks20 !== undefined
          ? markData.monthlyMarks20
          : currentSubjectMark?.monthlyMarks20 ?? null;

      const updatedMark: StudentSubjectMark | null = subjectId
        ? normalizeAndComputeSubjectMark({
            subjectId,
            examMarks: nextExam,
            monthlyMarks20: nextMonthly,
            subject,
            updatedAt: hasSubjectMarkPatch ? nowIso : currentSubjectMark?.updatedAt,
            updatedBy: hasSubjectMarkPatch ? actorName : currentSubjectMark?.updatedBy,
          })
        : null;

      return {
        ...prev,
        [recordId]: {
          ...existing,
          academicYear: normYear,
          workingDays: meta?.workingDays !== undefined ? meta.workingDays : existing.workingDays,
          attendance: meta?.attendance !== undefined ? meta.attendance : existing.attendance,
          teacherRemarks:
            meta?.teacherRemarks !== undefined ? meta.teacherRemarks : existing.teacherRemarks,
          metaUpdatedAt: hasMetaPatch ? nowIso : existing.metaUpdatedAt,
          updatedAt: nowIso,
          updatedBy: actorName,
          marks:
            subjectId && updatedMark
              ? {
                  ...existing.marks,
                  [subjectId]: updatedMark,
                }
              : existing.marks,
        },
      };
    });

    const deltasToEnqueue: PendingMarkDelta[] = [];
    if (hasSubjectMarkPatch && subjectId) {
      deltasToEnqueue.push({
        key: `${recordId}::${subjectId}`,
        recordId,
        studentId,
        examId,
        academicYear: normYear,
        classId,
        section,
        subjectId,
        markData: {
          examMarks: resolvedExamMarks,
          monthlyMarks20: resolvedMonthlyMarks,
          updatedAt: nowIso,
        },
      });
    }
    if (hasMetaPatch && meta) {
      deltasToEnqueue.push({
        key: `${recordId}::__meta__`,
        recordId,
        studentId,
        examId,
        academicYear: normYear,
        classId,
        section,
        meta: {
          ...(meta.workingDays !== undefined ? { workingDays: meta.workingDays } : {}),
          ...(meta.attendance !== undefined ? { attendance: meta.attendance } : {}),
          ...(meta.teacherRemarks !== undefined ? { teacherRemarks: meta.teacherRemarks } : {}),
          metaUpdatedAt: nowIso,
        },
      });
    }

    if (hasSubjectMarkPatch && subjectId) {
      const subKey = buildMarkSubmissionId({ examId, academicYear: normYear, classId, section, subjectId });
      setMarkEntrySubmissions((prev) => {
        const cur = prev[subKey];
        if (!cur) return prev;
        return {
          ...prev,
          [subKey]: mergeMarkEntrySubmission(cur, {
            ...cur,
            status: 'pending_approval',
            teacherNameBn: actorName || cur.teacherNameBn,
            updatedAt: nowIso,
          }),
        };
      });
    }

    if (deltasToEnqueue.length > 0) {
      enqueueMarkDeltaAndScheduleSync(deltasToEnqueue);
    }
  };

  const bulkSaveSubjectMarks = (
    examId: string,
    academicYear: string,
    classId: string,
    section: string,
    subjectId: string,
    studentMarks: { studentId: string; examMarks: number | null; monthlyMarks20: number | null }[]
  ) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
    const currentClass = classes.find((c) => c.id === classId);
    const subject = currentClass?.defaultSubjects.find((s) => s.id === subjectId) || null;
    const nowIso = new Date().toISOString();
    const actorName = getActiveActorDisplayName();

    if (studentMarks.length > 0) {
      suppressNextAutoPushRef.current = true;
    }

    setExamRecords((prev) => {
      const nextRecords = { ...prev };

      studentMarks.forEach((sm) => {
        const recordId = `${sm.studentId}_${examId}_${normYear}`;
        const existing = nextRecords[recordId] || {
          id: recordId,
          studentId: sm.studentId,
          examId,
          academicYear: normYear,
          classId,
          section,
          marks: {},
          teacherRemarks: '',
        };

        const updatedSubjectMark = normalizeAndComputeSubjectMark({
          subjectId,
          examMarks: sm.examMarks,
          monthlyMarks20: sm.monthlyMarks20,
          subject,
          updatedAt: nowIso,
          updatedBy: actorName,
        });

        nextRecords[recordId] = {
          ...existing,
          academicYear: normYear,
          updatedAt: nowIso,
          updatedBy: actorName,
          marks: {
            ...existing.marks,
            [subjectId]: updatedSubjectMark,
          },
        };
      });

      return nextRecords;
    });

    const deltas: PendingMarkDelta[] = studentMarks.map((sm) => {
      const recordId = `${sm.studentId}_${examId}_${normYear}`;
      return {
        key: `${recordId}::${subjectId}`,
        recordId,
        studentId: sm.studentId,
        examId,
        academicYear: normYear,
        classId,
        section,
        subjectId,
        markData: {
          examMarks: sm.examMarks,
          monthlyMarks20: sm.monthlyMarks20,
          updatedAt: nowIso,
        },
      };
    });

    if (deltas.length > 0) {
      const subKey = buildMarkSubmissionId({ examId, academicYear: normYear, classId, section, subjectId });
      setMarkEntrySubmissions((prev) => {
        const cur = prev[subKey];
        if (!cur) return prev;
        return {
          ...prev,
          [subKey]: mergeMarkEntrySubmission(cur, {
            ...cur,
            status: 'pending_approval',
            teacherNameBn: actorName || cur.teacherNameBn,
            updatedAt: nowIso,
          }),
        };
      });
      enqueueMarkDeltaAndScheduleSync(deltas);
    }
  };

  const calculateStudentAttendanceMetrics = (
    studentId: string,
    classId: string,
    academicYear: string
  ) => {
    let totalWorkingDays = 0;
    let presentDays = 0;
    let absentDays = 0;
    let lateDays = 0;
    let leaveDays = 0;

    Object.values(attendanceRecords).forEach((rec) => {
      if (rec.classId === classId && rec.academicYear === academicYear) {
        const studentRec = rec.records[studentId];
        if (studentRec) {
          totalWorkingDays++;
          if (studentRec.status === 'present') {
            presentDays++;
          } else if (studentRec.status === 'late') {
            lateDays++;
            presentDays++;
          } else if (studentRec.status === 'leave') {
            leaveDays++;
          } else if (studentRec.status === 'absent') {
            absentDays++;
          }
        }
      }
    });

    const percentage = totalWorkingDays > 0 ? parseFloat(((presentDays / totalWorkingDays) * 100).toFixed(1)) : 100;

    return {
      totalWorkingDays,
      presentDays,
      absentDays,
      lateDays,
      leaveDays,
      percentage,
    };
  };

  const saveDailyAttendance = (
    classId: string,
    section: string,
    date: string,
    academicYear: string,
    records: Record<string, { status: AttendanceStatus; remarks?: string }>
  ) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const id = `${classId}_${section || 'all'}_${date}`;
    const newRecord: DailyAttendanceRecord = {
      id,
      date,
      academicYear,
      classId,
      section: section || '',
      records,
      updatedAt: new Date().toISOString(),
    };
    setAttendanceRecords((prev) => ({
      ...prev,
      [id]: newRecord,
    }));

    // Instant cross-tab broadcast + permanent Express DB & Firestore persistence
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const ch = new BroadcastChannel('dlikon_gatepass_live');
        ch.postMessage({
          type: 'attendance:updated',
          attendanceRecord: newRecord,
          serverTime: Date.now(),
        });
        ch.close();
      }
    } catch {
      // Ignore BroadcastChannel error
    }

    void safeFetchJson('/api/attendance/daily', {
      method: 'POST',
      headers: getStaffOrOfficialAuthHeaders(),
      body: JSON.stringify({ record: newRecord }),
    }).catch(() => {});

    const activeCloudUser = cloudUserRef.current;
    if (activeCloudUser && activeCloudUser.emailVerified) {
      const classStudentCount = latestStateRef.current.students.filter(
        (s) => s.classId === classId && (!section || (s.section || 'ক') === section)
      ).length;
      void pushDailyAttendanceToFirestore(
        newRecord,
        classStudentCount,
        activeCloudUser,
        latestStateRef.current.schoolInfo
      ).catch(() => {});
    }
  };

  const upsertAttendanceRecordFromServer = useCallback(
    (incoming: DailyAttendanceRecord, options?: { suppressAutoPush?: boolean }) => {
      if (!incoming || !incoming.id || !incoming.records) return;
      if (options?.suppressAutoPush) {
        suppressNextAutoPushRef.current = true;
      }
      setAttendanceRecords((prev) => {
        const existing = prev[incoming.id];
        return {
          ...prev,
          [incoming.id]: {
            ...existing,
            ...incoming,
            records: {
              ...(existing?.records || {}),
              ...incoming.records,
            },
          },
        };
      });
    },
    []
  );

  const markStudentAttendanceFromScan = useCallback(
    (
      student: Pick<Student, 'id' | 'classId' | 'section' | 'academicYear'>,
      action: 'entry' | 'exit',
      timestampIso?: string
    ) => {
      const dt = timestampIso ? new Date(timestampIso) : new Date();
      let dateStr = '';
      try {
        dateStr = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Dhaka',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(dt);
      } catch {
        dateStr = dt.toISOString().split('T')[0];
      }
      let timeLabel = '';
      try {
        timeLabel = dt.toLocaleTimeString('bn-BD', {
          timeZone: 'Asia/Dhaka',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
      } catch {
        timeLabel = dt.toLocaleTimeString('bn-BD');
      }

      const sec = student.section || 'ক';
      const recId = `${student.classId}_${sec || 'all'}_${dateStr}`;
      const remarkText =
        action === 'exit'
          ? `গেটপাস স্ক্যান (প্রস্থান ${timeLabel})`
          : `ডিজিটাল গেটপাস স্ক্যান (উপস্থিত ${timeLabel})`;

      setAttendanceRecords((prev) => {
        const existing = prev[recId];
        const prevEntry = existing?.records?.[student.id];
        return {
          ...prev,
          [recId]: {
            id: recId,
            date: dateStr,
            academicYear: student.academicYear || '২০২৬',
            classId: student.classId,
            section: sec,
            records: {
              ...(existing?.records || {}),
              [student.id]: {
                status: prevEntry?.status === 'late' ? 'late' : 'present',
                remarks:
                  action === 'exit' && prevEntry?.remarks?.includes('উপস্থিত')
                    ? `${prevEntry.remarks} · প্রস্থান ${timeLabel}`
                    : remarkText,
              },
            },
            updatedAt: new Date().toISOString(),
          },
        };
      });

      return { date: dateStr, classId: student.classId, section: sec };
    },
    []
  );

  const getDailyAttendance = (classId: string, section: string, date: string): DailyAttendanceRecord | undefined => {
    if (!section) {
      const matching = Object.values(attendanceRecords).filter(
        (r) => r.classId === classId && r.date === date
      );
      if (matching.length === 0) return undefined;
      if (matching.length === 1) return matching[0];
      const mergedRecords: Record<string, { status: AttendanceStatus; remarks?: string }> = {};
      matching.forEach((rec) => {
        Object.assign(mergedRecords, rec.records || {});
      });
      return {
        ...matching[0],
        id: `${classId}_all_${date}`,
        section: '',
        records: mergedRecords,
      };
    }

    const mergedRecords: Record<string, { status: AttendanceStatus; remarks?: string }> = {};
    let baseRecord: DailyAttendanceRecord | undefined;

    const candidates = [
      attendanceRecords[`${classId}_all_${date}`],
      attendanceRecords[`${classId}__${date}`],
      attendanceRecords[`${classId}_${section}_${date}`],
      ...Object.values(attendanceRecords).filter(
        (r) => r.classId === classId && r.date === date && r.section === section
      ),
    ];

    candidates.forEach((rec) => {
      if (!rec) return;
      if (!baseRecord) baseRecord = rec;
      Object.assign(mergedRecords, rec.records || {});
    });

    if (!baseRecord) return undefined;
    return {
      ...baseRecord,
      records: mergedRecords,
    };
  };

  const getMonthlyAttendance = (
    classId: string,
    section: string,
    year: string,
    month: number
  ) => {
    const normalizedYear = year.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d).toString());
    const yearNum = parseInt(normalizedYear, 10) || new Date().getFullYear();

    const daysInMonthCount = new Date(yearNum, month, 0).getDate();
    const daysInMonth = Array.from({ length: daysInMonthCount }, (_, i) => i + 1);

    const classStudents = students
      .filter((s) => s.classId === classId && (!section || s.section === section))
      .sort((a, b) => a.roll - b.roll);

    const monthStr = month < 10 ? `0${month}` : `${month}`;

    const recordsByDate: Record<string, DailyAttendanceRecord> = {};
    const workingDaysSet = new Set<string>();

    Object.values(attendanceRecords).forEach((rec) => {
      if (rec.classId === classId && (!section || !rec.section || rec.section === section)) {
        if (rec.date.startsWith(`${yearNum}-${monthStr}`)) {
          recordsByDate[rec.date] = rec;
          workingDaysSet.add(rec.date);
        }
      }
    });

    const totalWorkingDays = workingDaysSet.size;

    const summaries: StudentAttendanceSummary[] = classStudents.map((std) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      let leave = 0;

      workingDaysSet.forEach((dateStr) => {
        const rec = recordsByDate[dateStr];
        const entry = rec?.records[std.id];
        if (entry) {
          if (entry.status === 'present') present++;
          else if (entry.status === 'late') {
            late++;
            present++;
          } else if (entry.status === 'leave') leave++;
          else if (entry.status === 'absent') absent++;
        } else {
          absent++;
        }
      });

      const percentage = totalWorkingDays > 0 ? parseFloat(((present / totalWorkingDays) * 100).toFixed(1)) : 100;

      return {
        studentId: std.id,
        student: std,
        totalWorkingDays,
        presentDays: present,
        absentDays: absent,
        lateDays: late,
        leaveDays: leave,
        percentage,
        isEligible: percentage >= 75,
      };
    });

    const classAvg = summaries.length > 0
      ? parseFloat((summaries.reduce((acc, s) => acc + s.percentage, 0) / summaries.length).toFixed(1))
      : 0;

    return {
      daysInMonth,
      recordsByDate,
      summaries,
      classAveragePercentage: classAvg,
      totalWorkingDays,
    };
  };

  const syncAttendanceToExamRecords = (
    classId: string,
    examId: string,
    academicYear: string,
    workingDaysOverride?: number
  ) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return { updatedCount: 0 };
    const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
    let updatedCount = 0;
    const nowIso = new Date().toISOString();
    const actorName = getActiveActorDisplayName();
    const deltas: PendingMarkDelta[] = [];
    const classStudents = students.filter((s) => s.classId === classId);

    setExamRecords((prev) => {
      const next = { ...prev };

      classStudents.forEach((std) => {
        const metrics = calculateStudentAttendanceMetrics(std.id, classId, normYear);
        const recordId = `${std.id}_${examId}_${normYear}`;
        const existing = next[recordId];

        const workingDays =
          workingDaysOverride !== undefined
            ? workingDaysOverride
            : metrics.totalWorkingDays > 0
            ? metrics.totalWorkingDays
            : existing?.workingDays;
        const attendance =
          metrics.totalWorkingDays > 0 ? metrics.presentDays : existing?.attendance;

        if (existing) {
          next[recordId] = {
            ...existing,
            academicYear: normYear,
            ...(workingDays !== undefined ? { workingDays } : {}),
            ...(attendance !== undefined ? { attendance } : {}),
            metaUpdatedAt: nowIso,
            updatedAt: nowIso,
            updatedBy: actorName,
          };
          updatedCount++;
        } else if (workingDays !== undefined || attendance !== undefined) {
          next[recordId] = {
            id: recordId,
            studentId: std.id,
            examId,
            academicYear: normYear,
            classId,
            section: std.section || 'ক',
            marks: {},
            ...(workingDays !== undefined ? { workingDays } : {}),
            ...(attendance !== undefined ? { attendance } : {}),
            teacherRemarks: '',
            metaUpdatedAt: nowIso,
            updatedAt: nowIso,
            updatedBy: actorName,
          };
          updatedCount++;
        }

        if (workingDays !== undefined || attendance !== undefined) {
          deltas.push({
            key: `${recordId}::__meta__`,
            recordId,
            studentId: std.id,
            examId,
            academicYear: normYear,
            classId,
            section: std.section || 'ক',
            meta: {
              ...(workingDays !== undefined ? { workingDays } : {}),
              ...(attendance !== undefined ? { attendance } : {}),
              metaUpdatedAt: nowIso,
            },
          });
        }
      });

      return next;
    });

    if (deltas.length > 0) {
      enqueueMarkDeltaAndScheduleSync(deltas);
    }

    return { updatedCount };
  };

  const saveBatchTermAttendance = async (params: {
    examId: string;
    academicYear: string;
    classId: string;
    entries: Array<{
      studentId: string;
      section?: string;
      workingDays?: number;
      attendance?: number;
    }>;
  }): Promise<{ savedCount: number; synced: boolean; message?: string }> => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        savedCount: 0,
        synced: false,
        message: isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
          ? 'ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) করা হয়েছে।'
          : 'আপাতত সকল শিক্ষক আইডি শুধুমাত্র দেখার মোডে (Read-Only) রয়েছে — অফিস পিসি ছাড়া এডিট বা সেভ করা যাবে না।',
      };
    }
    const { examId, academicYear, classId, entries } = params;
    if (!Array.isArray(entries) || entries.length === 0) {
      return { savedCount: 0, synced: true };
    }

    const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
    const nowIso = new Date().toISOString();
    const actorName = getActiveActorDisplayName();
    const deltas: PendingMarkDelta[] = [];

    if (entries.some((e) => Boolean(e?.studentId))) {
      suppressNextAutoPushRef.current = true;
    }

    setExamRecords((prev) => {
      const next = { ...prev };
      for (const item of entries) {
        if (!item.studentId) continue;
        const recordId = `${item.studentId}_${examId}_${normYear}`;
        const existing = next[recordId] || {
          id: recordId,
          studentId: item.studentId,
          examId,
          academicYear: normYear,
          classId,
          section: item.section || 'ক',
          marks: {},
          teacherRemarks: '',
        };
        const workingDaysVal =
          item.workingDays !== undefined && Number.isFinite(item.workingDays)
            ? Math.min(366, Math.max(0, Math.round(item.workingDays)))
            : existing.workingDays;
        const rawAttendanceVal =
          item.attendance !== undefined && Number.isFinite(item.attendance)
            ? Math.min(366, Math.max(0, Math.round(item.attendance)))
            : existing.attendance;
        const attendanceVal =
          workingDaysVal !== undefined && rawAttendanceVal !== undefined
            ? Math.min(workingDaysVal, rawAttendanceVal)
            : rawAttendanceVal;

        next[recordId] = {
          ...existing,
          academicYear: normYear,
          ...(workingDaysVal !== undefined ? { workingDays: workingDaysVal } : {}),
          ...(attendanceVal !== undefined ? { attendance: attendanceVal } : {}),
          metaUpdatedAt: nowIso,
          updatedAt: nowIso,
          updatedBy: actorName,
        };

        deltas.push({
          key: `${recordId}::__meta__`,
          recordId,
          studentId: item.studentId,
          examId,
          academicYear: normYear,
          classId,
          section: item.section || existing.section || 'ক',
          meta: {
            ...(workingDaysVal !== undefined ? { workingDays: workingDaysVal } : {}),
            ...(attendanceVal !== undefined ? { attendance: attendanceVal } : {}),
            metaUpdatedAt: nowIso,
          },
        });
      }
      return next;
    });

    if (deltas.length > 0) {
      const flushRes = await flushPendingMarksSync(deltas);
      return {
        savedCount: deltas.length,
        synced: flushRes.ok,
        message: flushRes.message,
      };
    }

    return { savedCount: 0, synced: true };
  };

  const addCalendarEvent = (eventData: Omit<AcademicCalendarEvent, 'id'>): AcademicCalendarEvent => {
    const newEvent: AcademicCalendarEvent = {
      ...eventData,
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    };
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return newEvent;
    }
    setCalendarEvents((prev) => [...prev, newEvent]);
    return newEvent;
  };

  const updateCalendarEvent = (updatedEvent: AcademicCalendarEvent) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setCalendarEvents((prev) =>
      prev.map((e) => (e.id === updatedEvent.id ? updatedEvent : e))
    );
  };

  const deleteCalendarEvent = (eventId: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setCalendarEvents((prev) => prev.filter((e) => e.id !== eventId));
  };

  const resetCalendarEvents = () => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setCalendarEvents(INITIAL_CALENDAR_EVENTS);
  };

  const upsertExamRoutine = (
    routineData: Omit<ExamRoutine, 'updatedAt'> & { updatedAt?: string }
  ): ExamRoutine => {
    const saved: ExamRoutine = {
      ...routineData,
      updatedAt: routineData.updatedAt || new Date().toISOString(),
    };
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return saved;
    }
    setExamRoutines((prev) => {
      const idx = prev.findIndex((r) => r.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
    return saved;
  };

  const deleteExamRoutine = (routineId: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setExamRoutines((prev) => prev.filter((r) => r.id !== routineId));
  };

  // ==================== STUDENT FEES & DUES IMPLEMENTATION ====================
  const updateFeeHeads = (heads: FeeHead[]) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setFeeHeads(heads);
  };

  const createFeeInvoice = (
    invoiceData: Omit<FeeInvoice, 'id' | 'createdAt' | 'dueAmount' | 'status'> & { id?: string }
  ): FeeInvoice => {
    const id = invoiceData.id || `inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const subtotal = invoiceData.items.reduce((sum, item) => sum + (item.netAmount ?? item.amount ?? 0), 0);
    const waiverTotal = invoiceData.waiverTotal || invoiceData.items.reduce((sum, item) => sum + (item.waiver || 0), 0);
    const fineAmount = invoiceData.fineAmount || 0;
    const previousDue = invoiceData.previousDue || 0;
    const totalPayable = invoiceData.totalPayable ?? (subtotal + previousDue + fineAmount);
    const paidAmount = invoiceData.paidAmount || 0;
    const dueAmount = Math.max(0, totalPayable - paidAmount);
    const status: FeeInvoiceStatus = dueAmount === 0 ? 'paid' : (paidAmount > 0 ? 'partial' : 'unpaid');

    const newInvoice: FeeInvoice = {
      ...invoiceData,
      id,
      subtotal,
      waiverTotal,
      fineAmount,
      previousDue,
      totalPayable,
      paidAmount,
      dueAmount,
      status,
      createdAt: new Date().toISOString().split('T')[0],
    };

    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return newInvoice;
    }

    setFeeInvoices((prev) => [newInvoice, ...prev]);
    return newInvoice;
  };

  const updateFeeInvoice = (updatedInvoice: FeeInvoice) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const totalPayable = (updatedInvoice.subtotal || 0) + (updatedInvoice.previousDue || 0) + (updatedInvoice.fineAmount || 0);
    const dueAmount = Math.max(0, totalPayable - (updatedInvoice.paidAmount || 0));
    const status: FeeInvoiceStatus = dueAmount === 0 ? 'paid' : ((updatedInvoice.paidAmount || 0) > 0 ? 'partial' : 'unpaid');

    const finalInvoice: FeeInvoice = {
      ...updatedInvoice,
      totalPayable,
      dueAmount,
      status,
    };

    setFeeInvoices((prev) => prev.map((inv) => (inv.id === finalInvoice.id ? finalInvoice : inv)));
  };

  const deleteFeeInvoice = (id: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setFeeInvoices((prev) => prev.filter((inv) => inv.id !== id));
  };

  const generateClassMonthlyBill = (params: {
    classId: string;
    section?: string;
    academicYear: string;
    title: string;
    billMonthYear: string;
    headIds: string[];
    dueDate: string;
    customFine?: number;
  }): { createdCount: number } => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return { createdCount: 0 };
    }
    const classStudents = students.filter(
      (s) => s.classId === params.classId && (!params.section || s.section === params.section)
    );

    const selectedHeads = feeHeads.filter((h) => params.headIds.includes(h.id));
    if (classStudents.length === 0 || selectedHeads.length === 0) {
      return { createdCount: 0 };
    }

    const fine = params.customFine || 0;
    const newInvoices: FeeInvoice[] = [];

    classStudents.forEach((student, index) => {
      const priorInvoices = feeInvoices.filter((inv) => inv.studentId === student.id);
      const studentPreviousDue = priorInvoices.reduce((sum, inv) => sum + (inv.dueAmount || 0), 0);

      const items: StudentFeeBillItem[] = selectedHeads.map((head) => ({
        headId: head.id,
        nameBn: head.nameBn,
        month: head.isMonthly ? params.billMonthYear : undefined,
        amount: head.defaultAmount,
        waiver: 0,
        netAmount: head.defaultAmount,
      }));

      const subtotal = items.reduce((sum, it) => sum + it.netAmount, 0);
      const totalPayable = subtotal + studentPreviousDue + fine;
      const yrCode = params.academicYear.replace(/[^0-9]/g, '').slice(-2) || '26';
      const rollStr = student.roll < 10 ? `0${student.roll}` : `${student.roll}`;
      const invoiceNumber = `INV-${yrCode}-${rollStr}${String(index + 1).padStart(2, '0')}`;

      const newInv: FeeInvoice = {
        id: `inv_${Date.now()}_${student.id}_${index}`,
        invoiceNumber,
        studentId: student.id,
        studentNameBn: student.nameBn,
        studentRoll: student.roll,
        classId: student.classId,
        section: student.section,
        academicYear: params.academicYear,
        title: params.title,
        billMonthYear: params.billMonthYear,
        items,
        subtotal,
        previousDue: studentPreviousDue,
        waiverTotal: 0,
        fineAmount: fine,
        totalPayable,
        paidAmount: 0,
        dueAmount: totalPayable,
        status: 'unpaid',
        dueDate: params.dueDate,
        createdAt: new Date().toISOString().split('T')[0],
      };

      newInvoices.push(newInv);
    });

    setFeeInvoices((prev) => [...newInvoices, ...prev]);
    return { createdCount: newInvoices.length };
  };

  const collectFeePayment = (params: {
    studentId: string;
    invoiceId?: string;
    paidAmount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
    collectedBy: string;
    notes?: string;
    itemsBreakdown?: { nameBn: string; amount: number }[];
  }): PaymentRecord => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      throw new Error('ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) থাকায় ফি সংগ্রহ করা যাবে না।');
    }
    const student = students.find((s) => s.id === params.studentId);
    if (!student) {
      throw new Error('শিক্ষার্থী খুঁজে পাওয়া যায়নি');
    }

    const paymentAmount = Math.max(0, Number(params.paidAmount) || 0);
    const now = new Date();
    const paymentDateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const studentInvoices = feeInvoices.filter((inv) => inv.studentId === params.studentId);
    const previousTotalDue = studentInvoices.reduce((sum, inv) => sum + (inv.dueAmount || 0), 0);

    let amountLeftToApply = paymentAmount;
    let updatedInvoices = [...feeInvoices];

    // Deduct from specified invoice first
    if (params.invoiceId) {
      updatedInvoices = updatedInvoices.map((inv) => {
        if (inv.id === params.invoiceId && amountLeftToApply > 0) {
          const deduction = Math.min(inv.dueAmount, amountLeftToApply);
          const newPaid = inv.paidAmount + deduction;
          const newDue = Math.max(0, inv.totalPayable - newPaid);
          amountLeftToApply -= deduction;
          return {
            ...inv,
            paidAmount: newPaid,
            dueAmount: newDue,
            status: newDue === 0 ? ('paid' as FeeInvoiceStatus) : ('partial' as FeeInvoiceStatus),
            lastPaymentDate: paymentDateStr,
          };
        }
        return inv;
      });
    }

    // Deduct remaining from any unpaid invoices of this student
    if (amountLeftToApply > 0) {
      updatedInvoices = updatedInvoices.map((inv) => {
        if (inv.studentId === params.studentId && inv.dueAmount > 0 && amountLeftToApply > 0) {
          const deduction = Math.min(inv.dueAmount, amountLeftToApply);
          const newPaid = inv.paidAmount + deduction;
          const newDue = Math.max(0, inv.totalPayable - newPaid);
          amountLeftToApply -= deduction;
          return {
            ...inv,
            paidAmount: newPaid,
            dueAmount: newDue,
            status: newDue === 0 ? ('paid' as FeeInvoiceStatus) : ('partial' as FeeInvoiceStatus),
            lastPaymentDate: paymentDateStr,
          };
        }
        return inv;
      });
    }

    setFeeInvoices(updatedInvoices);

    const studentInvoicesAfter = updatedInvoices.filter((inv) => inv.studentId === params.studentId);
    const remainingDue = studentInvoicesAfter.reduce((sum, inv) => sum + (inv.dueAmount || 0), 0);

    const receiptNum = `MR-26-${String(feeReceipts.length + 1001).padStart(4, '0')}`;
    const words = numberToBengaliWords(paymentAmount);

    const newReceipt: PaymentRecord = {
      id: `rec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      receiptNumber: receiptNum,
      invoiceId: params.invoiceId,
      studentId: student.id,
      studentNameBn: student.nameBn,
      studentRoll: student.roll,
      classId: student.classId,
      section: student.section,
      academicYear: student.academicYear || selectedYear,
      paidAmount: paymentAmount,
      amountInWordsBn: words,
      paymentDate: paymentDateStr,
      paymentMethod: params.paymentMethod,
      transactionRef: params.transactionRef,
      collectedBy: params.collectedBy || 'হিসাব সহকারী',
      previousTotalDue,
      remainingDue,
      itemsBreakdown: params.itemsBreakdown && params.itemsBreakdown.length > 0
        ? params.itemsBreakdown
        : [{ nameBn: 'মাসিক বেতন ও ফি বাবদ গ্রহণ', amount: paymentAmount }],
      notes: params.notes,
    };

    setFeeReceipts((prev) => [newReceipt, ...prev]);
    return newReceipt;
  };

  const deletePaymentReceipt = (id: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setFeeReceipts((prev) => prev.filter((r) => r.id !== id));
  };

  const getStudentDueSummary = (studentId: string): StudentDueSummary | null => {
    const student = students.find((s) => s.id === studentId);
    if (!student) return null;

    const invoices = feeInvoices.filter((inv) => inv.studentId === studentId);
    const receipts = feeReceipts.filter((rec) => rec.studentId === studentId);

    const totalBilled = invoices.reduce((sum, inv) => sum + (inv.totalPayable || 0), 0);
    const totalPaid = invoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);
    const totalDue = invoices.reduce((sum, inv) => sum + (inv.dueAmount || 0), 0);

    const status: FeeInvoiceStatus = totalDue === 0 ? 'paid' : (totalPaid > 0 ? 'partial' : 'unpaid');
    const lastPaymentDate = receipts.length > 0 ? receipts[0].paymentDate : undefined;

    return {
      student,
      totalBilled,
      totalPaid,
      totalDue,
      invoices,
      receipts,
      status,
      lastPaymentDate,
    };
  };

  const getClassDueOverview = (
    classId: string,
    section?: string
  ) => {
    const classStudents = students.filter(
      (s) => s.classId === classId && (!section || s.section === section)
    );
    const studentIds = new Set(classStudents.map((s) => s.id));

    const relevantInvoices = feeInvoices.filter((inv) => studentIds.has(inv.studentId));
    const totalBilled = relevantInvoices.reduce((sum, inv) => sum + (inv.totalPayable || 0), 0);
    const totalCollected = relevantInvoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);
    const totalDue = relevantInvoices.reduce((sum, inv) => sum + (inv.dueAmount || 0), 0);
    const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 100;

    const dueStudents = new Set(
      relevantInvoices.filter((inv) => inv.dueAmount > 0).map((inv) => inv.studentId)
    );

    return {
      totalBilled,
      totalCollected,
      totalDue,
      collectionRate,
      studentCount: classStudents.length,
      dueStudentCount: dueStudents.size,
    };
  };

  const getCalculatedResultsForClass = (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ): CalculatedStudentResult[] => {
    const currentClass = classes.find((c) => c.id === classId);
    if (!currentClass) return [];
    const subjects = currentClass.defaultSubjects || [];
    const examTerm = examTerms.find((e) => e.id === examId);
    const examTitle = examTerm ? examTerm.nameBn : 'পরীক্ষার ফলাফল';

    const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
    const asciiYear = normalizeBengaliDigits(normYear);
    const getRecordForStudentTerm = (studentId: string, targetExamId: string) => {
      const recBn = examRecords[`${studentId}_${targetExamId}_${normYear}`];
      const recAscii =
        asciiYear !== normYear ? examRecords[`${studentId}_${targetExamId}_${asciiYear}`] : undefined;
      return mergeStudentExamRecord(recAscii, recBn);
    };
    const getRecordForStudent = (studentId: string) => getRecordForStudentTerm(studentId, examId);
    const computeTermAutoTotal = (studentId: string, targetExamId: string): number | null => {
      const rec = getRecordForStudentTerm(studentId, targetExamId);
      if (!rec?.marks) return null;
      let hasMark = false;
      let total = 0;
      subjects.forEach((sub) => {
        const sm = rec.marks?.[sub.id];
        const m =
          sm?.examMarks !== null && sm?.examMarks !== undefined
            ? computeSubjectMarksSplit(
                sm.examMarks,
                sm.monthlyMarks20 ?? null,
                sub.hasMonthlyExam !== false
              ).totalMarks
            : sm?.totalMarks ?? null;
        if (m !== null && m !== undefined) {
          hasMark = true;
          total = roundMarkClean(total + m);
        }
      });
      return hasMark ? total : null;
    };

    // Filter students belonging to this class & section
    const classStudents = students
      .filter((s) => s.classId === classId && (!section || s.section === section))
      .sort((a, b) => a.roll - b.roll);

    // First pass: Calculate class highest marks for each subject
    const subjectHighestMarks: Record<string, number> = {};
    subjects.forEach((sub) => {
      let maxMark = 0;
      classStudents.forEach((std) => {
        const rec = getRecordForStudent(std.id);
        const sm = rec?.marks?.[sub.id];
        const m =
          sm?.examMarks !== null && sm?.examMarks !== undefined
            ? computeSubjectMarksSplit(
                sm.examMarks,
                sm.monthlyMarks20 ?? null,
                sub.hasMonthlyExam !== false
              ).totalMarks
            : sm?.totalMarks ?? null;
        if (m !== null && m !== undefined && m > maxMark) {
          maxMark = m;
        }
      });
      subjectHighestMarks[sub.id] = maxMark > 0 ? roundMarkClean(maxMark) : sub.fullMarks;
    });

    // Second pass: Calculate each student's result
    const resultsWithoutMerit: Omit<CalculatedStudentResult, 'meritPosition' | 'meritPositionBn'>[] = classStudents.map(
      (student) => {
        const record = getRecordForStudent(student.id);
        const slipRec =
          finalMeritSlips[buildFinalMeritSlipId(student.id, normYear)] ||
          finalMeritSlips[buildFinalMeritSlipId(student.id, academicYear)] ||
          (asciiYear !== normYear
            ? finalMeritSlips[buildFinalMeritSlipId(student.id, asciiYear)]
            : undefined);

        let totalFullMarks = 0;
        let grandTotalObtained = 0;
        let totalGradePoints = 0;
        let hasFailed = false;
        let hasSubjectMarks = false;

        const subjectRows = subjects.map((sub) => {
          totalFullMarks += sub.fullMarks;
          const subjectMark = record?.marks?.[sub.id];

          const obtainedMarks = subjectMark?.examMarks ?? null;
          const monthly20 = subjectMark?.monthlyMarks20 ?? null;
          const computedSplit =
            obtainedMarks !== null && obtainedMarks !== undefined
              ? computeSubjectMarksSplit(
                  obtainedMarks,
                  monthly20,
                  sub.hasMonthlyExam !== false
                )
              : {
                  calcMarks80: subjectMark?.calcMarks80 ?? null,
                  totalMarks: subjectMark?.totalMarks ?? null,
                };
          const marks80 = computedSplit.calcMarks80;
          const totalObtained = computedSplit.totalMarks;
          const classHighest = subjectHighestMarks[sub.id] || sub.fullMarks;

          let letterGrade = '-';
          let gradePoint = 0;

          if (totalObtained !== null && totalObtained !== undefined) {
            hasSubjectMarks = true;
            grandTotalObtained = roundMarkClean(grandTotalObtained + totalObtained);
            const res = calculateGrade(totalObtained, sub.fullMarks);
            letterGrade = res.letterGrade;
            gradePoint = res.gradePoint;
            if (res.letterGrade === 'F') {
              hasFailed = true;
            }
          }

          totalGradePoints += gradePoint;

          return {
            subject: sub,
            fullMarks: sub.fullMarks,
            obtainedMarks,
            marks80,
            monthly20,
            totalObtained,
            classHighest,
            letterGrade,
            gradePoint,
          };
        });

        const termTotalOverrideRaw =
          examId === 'term_1'
            ? slipRec?.sem1TotalOverride
            : examId === 'term_2'
            ? slipRec?.sem2TotalOverride
            : examId === 'term_annual'
            ? slipRec?.sem3TotalOverride
            : undefined;
        const hasTermTotalOverride =
          termTotalOverrideRaw !== undefined &&
          termTotalOverrideRaw !== null &&
          Number.isFinite(Number(termTotalOverrideRaw));
        const isTotalMarksOnly = !hasSubjectMarks && hasTermTotalOverride;
        const hasAnyMarks = hasSubjectMarks || hasTermTotalOverride;

        const subjectCount = subjects.length || 1;
        let finalGpa: number;
        let overallGrade: string;
        if (isTotalMarksOnly) {
          grandTotalObtained = roundMarkClean(Number(termTotalOverrideRaw));
          const aggScale = totalFullMarks > 0 ? totalFullMarks : 100;
          const aggRes = calculateGrade(grandTotalObtained, aggScale);
          finalGpa = aggRes.gradePoint;
          overallGrade = aggRes.letterGrade;
          hasFailed = aggRes.letterGrade === 'F';
        } else {
          const gpaValue = subjects.length > 0 ? parseFloat((totalGradePoints / subjectCount).toFixed(2)) : 0;
          finalGpa = hasFailed ? 0.0 : gpaValue;
          overallGrade = hasFailed ? 'F' : getOverallGradeFromGpa(finalGpa);
        }

        const averageMarks =
          totalFullMarks > 0 ? parseFloat(((grandTotalObtained / totalFullMarks) * 100).toFixed(1)) : 0;

        const sem1TotalObtained =
          slipRec?.sem1TotalOverride !== undefined && slipRec?.sem1TotalOverride !== null
            ? roundMarkClean(slipRec.sem1TotalOverride)
            : examId === 'term_1' && hasSubjectMarks
            ? grandTotalObtained
            : computeTermAutoTotal(student.id, 'term_1');
        const sem2TotalObtained =
          slipRec?.sem2TotalOverride !== undefined && slipRec?.sem2TotalOverride !== null
            ? roundMarkClean(slipRec.sem2TotalOverride)
            : examId === 'term_2' && hasSubjectMarks
            ? grandTotalObtained
            : computeTermAutoTotal(student.id, 'term_2');
        const sem3TotalObtained =
          slipRec?.sem3TotalOverride !== undefined && slipRec?.sem3TotalOverride !== null
            ? roundMarkClean(slipRec.sem3TotalOverride)
            : examId === 'term_annual' && hasSubjectMarks
            ? grandTotalObtained
            : computeTermAutoTotal(student.id, 'term_annual');

        const attMetrics = calculateStudentAttendanceMetrics(student.id, classId, normYear);
        const hasAttendanceRecorded =
          record?.workingDays !== undefined ||
          record?.attendance !== undefined ||
          attMetrics.totalWorkingDays > 0;
        const totalWorkingDays =
          record?.workingDays !== undefined
            ? record.workingDays
            : attMetrics.totalWorkingDays > 0
            ? attMetrics.totalWorkingDays
            : 0;
        const attendanceDays =
          record?.attendance !== undefined
            ? record.attendance
            : attMetrics.totalWorkingDays > 0
            ? attMetrics.presentDays
            : 0;
        const absenceDays = totalWorkingDays > 0 ? Math.max(0, totalWorkingDays - attendanceDays) : 0;

        const prepExams = slipRec?.prepExams;
        const prepMid1 =
          examId === 'term_1'
            ? prepExams?.term1Mid1 ?? null
            : examId === 'term_2'
            ? prepExams?.term2Mid1 ?? null
            : examId === 'term_annual'
            ? prepExams?.annualMid1 ?? null
            : null;
        const prepMid2 =
          examId === 'term_1'
            ? prepExams?.term1Mid2 ?? null
            : examId === 'term_2'
            ? prepExams?.term2Mid2 ?? null
            : examId === 'term_annual'
            ? prepExams?.annualMid2 ?? null
            : null;

        const teacherRemarks =
          record?.teacherRemarks ||
          (finalGpa >= 4.5
            ? 'অত্যন্ত প্রশংসনীয় ও চমৎকার ফলাফল। এই ধারাবাহিকতা ধরে রাখো।'
            : finalGpa >= 3.5
            ? 'ভালো ফলাফল হয়েছে। আরো নিয়মিত পাঠাভ্যাস করলে আরও ভালো করবে।'
            : 'পড়াশোনায় আরো যত্নবান ও ক্লাসে নিয়মিত হতে হবে।');

        return {
          student,
          examTitle,
          academicYear,
          subjectRows,
          totalFullMarks,
          grandTotalObtained,
          averageMarks,
          gpa: finalGpa,
          overallGrade,
          totalWorkingDays,
          attendanceDays,
          absenceDays,
          hasAttendanceRecorded,
          hasAnyMarks,
          isTotalMarksOnly,
          sem1TotalObtained,
          sem2TotalObtained,
          sem3TotalObtained,
          prepMid1,
          prepMid2,
          teacherRemarks,
          isPassed: !hasFailed,
        };
      }
    );

    // Third pass: Sort for merit position (Evaluated first, then Highest GPA, Highest Grand Total, Roll)
    const sortedForMerit = [...resultsWithoutMerit].sort((a, b) => {
      if (Boolean(b.hasAnyMarks) !== Boolean(a.hasAnyMarks)) {
        return b.hasAnyMarks ? 1 : -1;
      }
      if (b.gpa !== a.gpa) return b.gpa - a.gpa;
      if (b.grandTotalObtained !== a.grandTotalObtained) return b.grandTotalObtained - a.grandTotalObtained;
      return a.student.roll - b.student.roll;
    });

    const meritMap = new Map<string, number>();
    sortedForMerit.forEach((res, index) => {
      meritMap.set(res.student.id, index + 1);
    });

    // Return in student roll order with merit positions attached
    return resultsWithoutMerit.map((res) => {
      const position = meritMap.get(res.student.id) || 1;
      return {
        ...res,
        meritPosition: position,
        meritPositionBn: res.hasAnyMarks ? toBengaliOrdinal(position) : '—',
      };
    });
  };

  const addSyllabus = (item: Omit<SyllabusItem, 'id' | 'createdAt'>) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const newItem: SyllabusItem = {
      ...item,
      id: `syl_${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setSyllabi((prev) => [newItem, ...prev]);
  };

  const deleteSyllabus = (id: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setSyllabi((prev) => prev.filter((s) => s.id !== id));
  };

  const addNote = (note: Omit<StudyNote, 'id' | 'createdAt'>) => {
    const newId = `note_${Date.now()}`;
    const createdDate = new Date().toISOString().split('T')[0];
    const newNote: StudyNote = {
      ...note,
      id: newId,
      createdAt: createdDate,
    };
    setNotes((prev) => [newNote, ...prev]);

    // Auto-publish submitted note into Specialized Digital Library (accessible & printable by everyone)
    const matchedClass = latestStateRef.current.classes.find((c) => c.id === note.classId);
    const matchedSub = matchedClass?.defaultSubjects.find((s) => s.id === note.subjectId);
    const nowIso = new Date().toISOString();
    const mirroredMaterial: LibraryMaterial = {
      id: `lib_${newId}`,
      title: note.title.trim().slice(0, 240),
      description: String(note.content || '').trim().slice(0, 1450),
      category: 'notes',
      fileType: 'document',
      classId: note.classId || 'all',
      subjectId: note.subjectId || '',
      subjectNameBn: matchedSub?.nameBn || '',
      chapter: (note.chapter || '').trim().slice(0, 160),
      fileName: `note_${newId}.txt`,
      mimeType: 'text/plain',
      fileSizeBytes: Math.max(0, note.content.length),
      fileUrl: `https://d-resultcard-genarator.vercel.app/#teacher-note-${newId}`,
      isExternalUrl: false,
      uploadedBy: (note.authorTeacher || 'শ্রেণি শিক্ষক').trim().slice(0, 160),
      uploadedByRole: 'employee',
      downloadsCount: 0,
      academicYear: selectedYear || '২০২৬',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setLibraryMaterials((prev) => [
      mirroredMaterial,
      ...prev.filter((m) => m.id !== mirroredMaterial.id),
    ]);
    if (cloudUser?.emailVerified) {
      void syncLibraryMaterialToFirestore(
        mirroredMaterial,
        cloudUser,
        latestStateRef.current.schoolInfo
      ).catch(() => {});
    }
  };

  const deleteNote = (id: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setNotes((prev) => prev.filter((n) => n.id !== id));
    const mirroredId = `lib_${id}`;
    setLibraryMaterials((prev) => prev.filter((m) => m.id !== mirroredId));
    if (cloudUser?.emailVerified) {
      void deleteLibraryMaterialFromFirestore(mirroredId, cloudUser).catch(() => {});
    }
  };

  const addQuestionPaper = (paper: Omit<QuestionPaper, 'id' | 'createdAt'>) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    const newPaper: QuestionPaper = {
      ...paper,
      id: `qp_${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setQuestionPapers((prev) => [newPaper, ...prev]);
  };

  const deleteQuestionPaper = (id: string) => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setQuestionPapers((prev) => prev.filter((p) => p.id !== id));
  };

  const uploadLibraryMaterial = async (params: {
    title: string;
    description?: string;
    category: LibraryCategory;
    fileType: LibraryFileType;
    classId: string;
    subjectId?: string;
    subjectNameBn?: string;
    chapter?: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    fileDataUrl?: string;
    externalUrl?: string;
    uploadedBy: string;
    uploadedByRole?: 'official' | 'employee';
    academicYear: string;
  }): Promise<{ success: boolean; material?: LibraryMaterial; message?: string }> => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        success: false,
        message: isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)
          ? 'ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) থাকায় লাইব্রেরিতে আপলোড করা যাবে না।'
          : 'আপাতত সকল শিক্ষক আইডি শুধুমাত্র দেখার মোডে (Read-Only) রয়েছে — অফিস পিসি ছাড়া আপলোড করা যাবে না।',
      };
    }
    const newId = `lib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    try {
      const res = await fetch('/api/library/upload', {
        method: 'POST',
        headers: getStaffOrOfficialAuthHeaders(),
        body: JSON.stringify({
          id: newId,
          ...params,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json.material) {
        return {
          success: false,
          message: json?.message || 'সার্ভারে ফাইল আপলোড করতে সমস্যা হয়েছে।',
        };
      }
      const savedMaterial = json.material as LibraryMaterial;
      suppressNextAutoPushRef.current = true;
      setLibraryMaterials((prev) => [savedMaterial, ...prev.filter((m) => m.id !== savedMaterial.id)]);
      if (cloudUser && cloudUser.emailVerified) {
        syncLibraryMaterialToFirestore(savedMaterial, cloudUser, latestStateRef.current.schoolInfo).catch(() => {});
      }
      return { success: true, material: savedMaterial };
    } catch (err: any) {
      // Offline / serverless fallback when external URL is used or small local file
      if (params.externalUrl || (params.fileDataUrl && params.fileDataUrl.length < 300_000)) {
        const fallbackMaterial: LibraryMaterial = {
          id: newId,
          title: params.title.trim(),
          description: params.description?.trim() || '',
          category: params.category,
          fileType: params.fileType,
          classId: params.classId || 'all',
          subjectId: params.subjectId || '',
          subjectNameBn: params.subjectNameBn || '',
          chapter: params.chapter?.trim() || '',
          fileName: params.fileName,
          mimeType: params.mimeType,
          fileSizeBytes: params.fileSizeBytes,
          fileUrl: params.externalUrl || params.fileDataUrl || '',
          isExternalUrl: Boolean(params.externalUrl),
          uploadedBy: params.uploadedBy || 'শিক্ষক',
          uploadedByRole: params.uploadedByRole || 'employee',
          downloadsCount: 0,
          academicYear: params.academicYear || '২০২৬',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLibraryMaterials((prev) => [fallbackMaterial, ...prev]);
        if (cloudUser?.emailVerified && fallbackMaterial.fileUrl.length <= 1000) {
          const cloudRes = await syncLibraryMaterialToFirestore(
            fallbackMaterial,
            cloudUser,
            latestStateRef.current.schoolInfo
          ).catch(() => ({ ok: false, error: 'ক্লাউড সিঙ্ক ব্যর্থ।' }));
          if (!cloudRes.ok) {
            return {
              success: true,
              material: fallbackMaterial,
              message: `লোকালভাবে সংরক্ষিত হয়েছে, তবে ক্লাউডে সিঙ্ক হয়নি (${cloudRes.error || 'Google সাইন ইন যাচাই করুন'})।`,
            };
          }
        }
        return { success: true, material: fallbackMaterial };
      }
      return {
        success: false,
        message: err?.message || 'ফাইল আপলোড সম্পন্ন করা যায়নি।',
      };
    }
  };

  const updateLibraryMaterial = async (
    id: string,
    updates: Partial<
      Pick<
        LibraryMaterial,
        'title' | 'description' | 'category' | 'classId' | 'subjectId' | 'subjectNameBn' | 'chapter' | 'academicYear'
      >
    >
  ): Promise<{ success: boolean; message?: string }> => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        success: false,
        message: 'ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) থাকায় পরিবর্তন করা যাবে না।',
      };
    }
    const nowIso = new Date().toISOString();
    let updatedMaterial: LibraryMaterial | null = null;
    setLibraryMaterials((prev) =>
      prev.map((m) => {
        if (m.id === id) {
          updatedMaterial = { ...m, ...updates, updatedAt: nowIso };
          return updatedMaterial;
        }
        return m;
      })
    );
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        suppressNextAutoPushRef.current = true;
      }
    } catch {
      // Auto-sync will persist state
    }
    if (updatedMaterial && cloudUser && cloudUser.emailVerified) {
      syncLibraryMaterialToFirestore(updatedMaterial, cloudUser, latestStateRef.current.schoolInfo).catch(() => {});
    }
    return { success: true };
  };

  const deleteLibraryMaterial = async (id: string): Promise<void> => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setLibraryMaterials((prev) => prev.filter((m) => m.id !== id));
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        suppressNextAutoPushRef.current = true;
      }
    } catch {
      // Non-fatal
    }
    if (cloudUser && cloudUser.emailVerified) {
      deleteLibraryMaterialFromFirestore(id, cloudUser).catch(() => {});
    }
  };

  const trackLibraryDownload = async (id: string): Promise<void> => {
    let nextMat: LibraryMaterial | null = null;
    setLibraryMaterials((prev) =>
      prev.map((m) => {
        if (m.id === id) {
          nextMat = { ...m, downloadsCount: (m.downloadsCount || 0) + 1 };
          return nextMat;
        }
        return m;
      })
    );
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(id)}/download`, {
        method: 'POST',
      });
      if (res.ok) {
        suppressNextAutoPushRef.current = true;
      }
    } catch {
      // Non-fatal
    }
    if (nextMat && cloudUser && cloudUser.emailVerified) {
      syncLibraryMaterialToFirestore(nextMat, cloudUser, latestStateRef.current.schoolInfo).catch(() => {});
    }
  };

  const addSMSLog = (log: Omit<SMSLog, 'id' | 'sentAt'>) => {
    const newLog: SMSLog = {
      ...log,
      id: `sms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      sentAt: new Date().toLocaleString('bn-BD', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setSmsLogs((prev) => [newLog, ...prev]);
  };

  const deleteSMSLog = (id: string) => {
    setSmsLogs((prev) => prev.filter((l) => l.id !== id));
  };

  const clearSMSLogs = () => {
    setSmsLogs([]);
  };

  const updateSMSGatewayConfig = (cfg: Partial<SMSGatewayConfig>) => {
    setSmsGatewayConfig((prev) => ({ ...prev, ...cfg }));
  };

  const sendSingleSMS = async (
    phone: string,
    messageText: string,
    recipientName: string,
    meta?: {
      roll?: number;
      className?: string;
      messageType?: SMSLog['messageType'];
      channel?: SMSLog['channel'];
    }
  ): Promise<{ success: boolean; message: string }> => {
    const channel = meta?.channel || (smsGatewayConfig.provider === 'device_sms' ? 'device_sms' : 'gateway');
    const msgType = meta?.messageType || 'notice';

    if (channel === 'device_sms') {
      const cleanPhone = phone.replace(/[\s\-\+\(\)]/g, '');
      const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
      const smsUri = isIOS
        ? `sms:${cleanPhone}&body=${encodeURIComponent(messageText)}`
        : `sms:${cleanPhone}?body=${encodeURIComponent(messageText)}`;

      try {
        window.location.href = smsUri;
      } catch {
        // Fallback or preview
      }

      addSMSLog({
        recipientPhone: phone,
        recipientName,
        studentRoll: meta?.roll,
        className: meta?.className,
        messageType: msgType,
        messageText,
        status: 'sent',
        channel: 'device_sms',
      });

      return { success: true, message: 'ফোনের মেসেজিং অ্যাপ ওপেন করা হয়েছে' };
    }

    if (channel === 'whatsapp') {
      let cleanPhone = phone.replace(/[\s\-\+\(\)]/g, '');
      if (cleanPhone.startsWith('0')) cleanPhone = '88' + cleanPhone;
      window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`, '_blank');

      addSMSLog({
        recipientPhone: phone,
        recipientName,
        studentRoll: meta?.roll,
        className: meta?.className,
        messageType: msgType,
        messageText,
        status: 'sent',
        channel: 'whatsapp',
      });

      return { success: true, message: 'হোয়াটসঅ্যাপে চ্যাট চালু করা হয়েছে' };
    }

    // Gateway mode
    try {
      if (smsGatewayConfig.webhookUrl) {
        await fetch(smsGatewayConfig.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apiKey: smsGatewayConfig.apiKey,
            senderId: smsGatewayConfig.senderId,
            to: phone,
            message: messageText,
          }),
        }).catch(() => {});
      }

      setSmsGatewayConfig((prev) => ({
        ...prev,
        balance: Math.max(0, (prev.balance || 0) - 1),
      }));

      addSMSLog({
        recipientPhone: phone,
        recipientName,
        studentRoll: meta?.roll,
        className: meta?.className,
        messageType: msgType,
        messageText,
        status: 'delivered',
        channel: 'gateway',
      });

      return { success: true, message: 'এসএমএস সফলভাবে প্রেরিত হয়েছে' };
    } catch {
      return { success: false, message: 'এসএমএস পাঠাতে সমস্যা হয়েছে' };
    }
  };

  const sendBatchSMS = async (
    items: {
      phone: string;
      text: string;
      recipientName: string;
      roll?: number;
      className?: string;
    }[],
    messageType: SMSLog['messageType']
  ): Promise<{ sentCount: number; failedCount: number }> => {
    let sentCount = 0;
    let failedCount = 0;
    const nowStr = new Date().toLocaleString('bn-BD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const newLogs: SMSLog[] = [];

    for (const item of items) {
      if (!item.phone || item.phone.trim().length < 10) {
        failedCount++;
        continue;
      }

      newLogs.push({
        id: `sms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        recipientPhone: item.phone,
        recipientName: item.recipientName,
        studentRoll: item.roll,
        className: item.className,
        messageType,
        messageText: item.text,
        sentAt: nowStr,
        status: 'delivered',
        channel: smsGatewayConfig.provider === 'device_sms' ? 'device_sms' : 'gateway',
      });
      sentCount++;
    }

    if (newLogs.length > 0) {
      setSmsLogs((prev) => [...newLogs, ...prev]);
      if (smsGatewayConfig.provider !== 'device_sms') {
        setSmsGatewayConfig((prev) => ({
          ...prev,
          balance: Math.max(0, (prev.balance || 0) - sentCount),
        }));
      }
    }

    return { sentCount, failedCount };
  };

  const exportDatabaseBackup = () => {
    const backupData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      schoolInfo,
      classes,
      examTerms,
      students,
      examRecords,
      syllabi,
      notes,
      questionPapers,
      libraryMaterials,
      smsLogs,
      smsGatewayConfig,
      attendanceRecords,
      calendarEvents,
      feeHeads,
      feeInvoices,
      feeReceipts,
      finalMeritSlips,
      markEntrySubmissions,
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dlikon_academy_backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportPendingMarksBackup = (): number => {
    const activePending = Array.from(pendingMarksQueueRef.current.values());
    const quarantined = readQuarantinedMarksBackup();
    const payload = {
      exportedAt: new Date().toISOString(),
      pendingCount: activePending.length,
      quarantinedCount: quarantined.length,
      pendingUpdates: activePending,
      quarantinedUpdates: quarantined,
      examRecordsSnapshot: latestStateRef.current.examRecords || {},
    };
    const totalCount = activePending.length + quarantined.length;
    if (typeof window !== 'undefined') {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dlikon_marks_queue_backup_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
    return totalCount;
  };

  const importDatabaseBackup = (jsonContent: string): { success: boolean; message: string } => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      return {
        success: false,
        message: 'ডেভেলপার কর্তৃক সকল তথ্য চূড়ান্ত নিশ্চিত (Read-Only Lock) থাকায় ব্যাকআপ রিস্টোর করা যাবে না।',
      };
    }
    try {
      const data = JSON.parse(jsonContent);
      if (!data.schoolInfo && !data.students) {
        return { success: false, message: 'অকার্যকর ব্যাকআপ ফাইল। সঠিক ফাইল নির্বাচন করুন।' };
      }

      if (data.schoolInfo) setSchoolInfo(data.schoolInfo);
      if (Array.isArray(data.classes)) setClasses(normalizeSchoolClassesSubjects(data.classes));
      if (Array.isArray(data.students)) setStudents(data.students);
      if (data.examRecords) setExamRecords(data.examRecords);
      if (Array.isArray(data.syllabi)) setSyllabi(data.syllabi);
      if (Array.isArray(data.notes)) setNotes(data.notes);
      if (Array.isArray(data.questionPapers)) setQuestionPapers(data.questionPapers);
      if (Array.isArray(data.libraryMaterials)) setLibraryMaterials(data.libraryMaterials);
      if (Array.isArray(data.smsLogs)) setSmsLogs(data.smsLogs);
      if (data.smsGatewayConfig) setSmsGatewayConfig(data.smsGatewayConfig);
      if (data.attendanceRecords) setAttendanceRecords(data.attendanceRecords);
      if (Array.isArray(data.calendarEvents)) setCalendarEvents(reconcileDefaultCalendarEvents(data.calendarEvents));
      if (Array.isArray(data.feeHeads)) setFeeHeads(data.feeHeads);
      if (Array.isArray(data.feeInvoices)) setFeeInvoices(data.feeInvoices);
      if (Array.isArray(data.feeReceipts)) setFeeReceipts(data.feeReceipts);
      if (data.finalMeritSlips && typeof data.finalMeritSlips === 'object') {
        setFinalMeritSlips((prev) => mergeFinalMeritSlipsMap(prev, data.finalMeritSlips));
      }
      if (data.markEntrySubmissions && typeof data.markEntrySubmissions === 'object') {
        setMarkEntrySubmissions((prev) =>
          mergeMarkEntrySubmissionsMap(prev, data.markEntrySubmissions)
        );
      }

      return { success: true, message: 'ডাটাবেস সফলভাবে রিস্টোর করা হয়েছে!' };
    } catch (e: any) {
      return { success: false, message: `ত্রুটি: ${e?.message || 'ব্যাকআপ ফাইলটি পড়তে ব্যর্থ হয়েছে'}` };
    }
  };

  const forceServerSync = async (): Promise<void> => {
    if (!isActiveSessionTeacherReadOnly() && !isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) {
      await pushToServer();
    }
    await fetchFromServer({ force: true });
    const activeUser = cloudUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      const access = await checkCloudStaffAccess(activeUser);
      setCloudStaffAccess(access);
      setCloudPushAuthorized(access.authorized);
      if (
        access.canApproveOrWrite &&
        !isActiveSessionTeacherReadOnly() &&
        !isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo) &&
        !isFirestoreWriteQuotaExhausted()
      ) {
        const snap = latestStateRef.current;
        if (access.isAdmin) {
          await syncAuthorizedStaffEmailsToFirestore(
            staffAccountsRef.current,
            activeUser,
            snap.schoolInfo
          ).catch(() => {});
        }
        await upsertSchoolConfigInFirestore(
          snap.classes,
          latestExamMetaRef.current.examTerms,
          snap.schoolInfo,
          activeUser
        ).catch(() => {});
        await syncAllPhotosToCloudWithUser(activeUser).catch(() => {});
        const allRecords = Object.values(snap.examRecords || {});
        if (allRecords.length > 0) {
          await upsertExamRecordsInFirestore(
            allRecords,
            activeUser,
            snap.schoolInfo,
            snap.students
          ).catch(() => {});
        }
        const allSubs = Object.values(snap.markEntrySubmissions || {});
        if (allSubs.length > 0) {
          await upsertMarkSubmissionsInFirestore(allSubs, activeUser, snap.schoolInfo).catch(() => {});
        }
        const allSlips = Object.values(snap.finalMeritSlips || {});
        if (allSlips.length > 0) {
          await upsertFinalMeritSlipsBatchInFirestore(
            allSlips,
            snap.students,
            activeUser,
            snap.schoolInfo
          ).catch(() => {});
        }
        if (access.isAdmin) {
          for (const st of staffAccountsRef.current || []) {
            if (!st?.id || isFirestoreWriteQuotaExhausted()) continue;
            await syncStaffAccountToFirestore(st, activeUser, snap.schoolInfo).catch(() => {});
          }
        }
      }
      if (access.isSchoolWideReader) {
        const cloudStaff = await pullStaffAccountsFromFirestore(activeUser).catch(() => []);
        if (cloudStaff.length > 0) {
          const staffById = new Map<string, StaffAccount>(
            staffAccountsRef.current.map((s) => [s.id, s])
          );
          for (const cs of cloudStaff) {
            if (!cs?.id) continue;
            const ex = staffById.get(cs.id);
            staffById.set(cs.id, ex ? { ...ex, ...cs, password: ex.password } : cs);
          }
          const mergedStaff = mergeCanonicalStaffRoster(Array.from(staffById.values()));
          saveLocalStaffAccounts(mergedStaff);
          setStaffAccounts(mergedStaff);
        }
      }
      await syncAcademicMarksFromServer();
      const sess = getActivePortalSession();
      const stuCls =
        sess?.role === 'student'
          ? latestStateRef.current.students.find((s) => s.id === sess.accountId)?.classId
          : undefined;
      const [pulledTrackers, pulledDiaries] = await Promise.all([
        pullLatestCloudStudentDailyTrackers(activeUser).catch(() => ({})),
        pullLatestCloudDailyDiaries(activeUser, stuCls).catch(() => []),
      ]);
      if (pulledTrackers && Object.keys(pulledTrackers).length > 0) {
        setStudentDailyTrackers((prev) => ({ ...prev, ...pulledTrackers }));
      }
      if (Array.isArray(pulledDiaries) && pulledDiaries.length > 0) {
        setDailyDiaries((prev) => {
          const next = { ...prev };
          for (const d of pulledDiaries) {
            if (d?.id && !deletedDailyDiaryIdsRef.current.has(d.id)) {
              next[d.id] = d;
            }
          }
          return next;
        });
      }
    }
  };

  const verifyAndRepairPhotoIntegrity = useCallback(async (): Promise<PhotoIntegrityReport> => {
    const currentStudents = latestStateRef.current.students;
    const currentClasses = latestStateRef.current.classes;

    // 1. Local audit & repair from IndexedDB photo map (by ID + (classId, roll) relation)
    const idbPhotoMap = await idbGet<Record<string, StudentPhotoRegistryEntry>>(
      `${STORAGE_KEY}_student_photos_map`
    ).catch(() => null);

    if (idbPhotoMap && typeof idbPhotoMap === 'object') {
      studentPhotoMapRef.current = { ...studentPhotoMapRef.current, ...idbPhotoMap };
    }

    const localAudit = auditAndRepairLocalStudentPhotos(
      currentStudents,
      currentClasses,
      studentPhotoMapRef.current
    );

    let mergedStudents = localAudit.repairedStudents;
    let totalRepaired = localAudit.repairedCount;
    let totalProtected = 0;
    let serverVerified = false;
    let totalRegistryEntries = Object.keys(studentPhotoMapRef.current).length;

    // 2. Push any locally repaired photos up, then run server-side relational verification/repair
    try {
      if (localAudit.repairedCount > 0) {
        const repairedItems = mergedStudents.filter(
          (s, idx) =>
            (s.avatarUrl || '') !== (currentStudents[idx]?.avatarUrl || '') ||
            (s.fatherAvatarUrl || '') !== (currentStudents[idx]?.fatherAvatarUrl || '') ||
            (s.motherAvatarUrl || '') !== (currentStudents[idx]?.motherAvatarUrl || '') ||
            (s.parentsCoupleAvatarUrl || '') !== (currentStudents[idx]?.parentsCoupleAvatarUrl || '')
        );
        if (repairedItems.length > 0) {
          await pushPhotosInChunks(repairedItems).catch(() => {});
        }
      }

      const res = await fetch('/api/students/verify-photo-integrity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        serverVerified = true;
        const srvReport = await res.json();
        totalRepaired += Number(srvReport.repairedCount || 0);
        totalProtected += Number(srvReport.protectedCount || 0);
        totalRegistryEntries = Math.max(
          totalRegistryEntries,
          Number(srvReport.totalRegistryEntries || 0)
        );
      }

      // Pull fresh server student snapshot and merge safely without losing local photos
      const dbRes = await fetch('/api/school-data', { cache: 'no-store' });
      if (dbRes.ok) {
        const dbJson = await dbRes.json();
        const srvStudents: Student[] = Array.isArray(dbJson?.data?.students) ? dbJson.data.students : [];
        if (srvStudents.length > 0) {
          const srvById = new Map<string, Student>();
          const srvByRel = new Map<string, Student>();
          for (const ss of srvStudents) {
            if (ss?.id) srvById.set(ss.id, ss);
            const rk = buildStudentRelationKey(ss, false);
            if (rk) srvByRel.set(rk, ss);
          }
          mergedStudents = mergedStudents.map((loc) => {
            const srvMatch = srvById.get(loc.id) || srvByRel.get(buildStudentRelationKey(loc, false));
            const resRec = reconcileStudentPhotoReferences(loc, srvMatch, studentPhotoMapRef.current[loc.id]);
            if (
              resRec.protectedFields.length > 0 &&
              (srvMatch?.avatarUrl ||
                srvMatch?.fatherAvatarUrl ||
                srvMatch?.motherAvatarUrl ||
                srvMatch?.parentsCoupleAvatarUrl)
            ) {
              totalProtected += resRec.protectedFields.length;
            }
            return resRec.student;
          });
        }
      }
    } catch {
      // Offline/local fallback still valid
    }

    const finalAudit = auditAndRepairLocalStudentPhotos(
      mergedStudents,
      currentClasses,
      studentPhotoMapRef.current
    );

    suppressNextAutoPushRef.current = true;
    setStudents(finalAudit.repairedStudents);
    await idbSet(`${STORAGE_KEY}_students`, finalAudit.repairedStudents);
    persistStudentPhotoMapToIdb(finalAudit.repairedStudents);

    const totalWithStudentPhoto = finalAudit.repairedStudents.filter((s) =>
      isValidImageReference(s.avatarUrl)
    ).length;
    const class1To8List = finalAudit.repairedStudents.filter((s) => CLASS_1_TO_8_IDS.has(s.classId));
    const class1To8WithStudentPhoto = class1To8List.filter((s) =>
      isValidImageReference(s.avatarUrl)
    ).length;

    const message = serverVerified
      ? `✓ ১ম–১০ম শ্রেণিসহ মোট ${toBengaliNumber(finalAudit.repairedStudents.length)} জন শিক্ষার্থীর ছবির ডাটাবেস সম্পর্ক যাচাই সম্পন্ন (${toBengaliNumber(class1To8WithStudentPhoto)}/${toBengaliNumber(class1To8List.length)} জন ১ম–১০ম শ্রেণির ছবি সুরক্ষিত${totalRepaired > 0 ? `, ${toBengaliNumber(totalRepaired)}টি পুনরুদ্ধার` : ''})।`
      : `লোকাল ইনডেক্সডডিবি থেকে ছবির সম্পর্ক যাচাই সম্পন্ন (${toBengaliNumber(class1To8WithStudentPhoto)}/${toBengaliNumber(class1To8List.length)} জন ১ম–১০ম শ্রেণির ছবি)।`;

    return {
      checkedAt: new Date().toISOString(),
      totalStudents: finalAudit.repairedStudents.length,
      totalWithStudentPhoto,
      totalRegistryEntries: Math.max(totalRegistryEntries, Object.keys(studentPhotoMapRef.current).length),
      repairedCount: totalRepaired,
      protectedCount: totalProtected,
      class1To8TotalStudents: class1To8List.length,
      class1To8WithStudentPhoto,
      perClass: finalAudit.perClass,
      serverVerified,
      message,
    };
  }, [persistStudentPhotoMapToIdb, pushPhotosInChunks]);

  const seedParentDetailsForClass = (classId: string): number => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return 0;
    const sampleParents = [
      { father: 'মোঃ আবুল কাশেম', fatherEn: 'Md. Abul Kashem', mother: 'নাসরিন জাহান', motherEn: 'Nasrin Jahan', phone: '01712345678', nid: '1984261529100012' },
      { father: 'আনিসুর রহমান', fatherEn: 'Anisur Rahman', mother: 'শাহানাজ পারভীন', motherEn: 'Shahanaj Parvin', phone: '01812345679', nid: '1982261529100088' },
      { father: 'মোঃ মোজাম্মেল হক', fatherEn: 'Md. Mozammel Haque', mother: 'রাবেয়া খাতুন', motherEn: 'Rabeya Khatun', phone: '01912345680', nid: '1985261529100091' },
      { father: 'মোঃ সেলিম হোসেন', fatherEn: 'Md. Selim Hossain', mother: 'শিরিনা আক্তার', motherEn: 'Shirina Akter', phone: '01734567890', nid: '1983261529100055' },
      { father: 'নুরুল ইসলাম', fatherEn: 'Nurul Islam', mother: 'জাহানারা বেগম', motherEn: 'Jahanara Begum', phone: '01623456781', nid: '1981261529100042' },
      { father: 'মোঃ আব্দুল বাতেন', fatherEn: 'Md. Abdul Baten', mother: 'খালেদা আক্তার', motherEn: 'Khaleda Akter', phone: '01512345682', nid: '1986261529100077' },
      { father: 'মোঃ সিরাজুল ইসলাম', fatherEn: 'Md. Sirajul Islam', mother: 'ফারহানা আক্তার', motherEn: 'Farhana Akter', phone: '01711223344', nid: '1987261529100033' },
      { father: 'জহিরুল ইসলাম', fatherEn: 'Zahirul Islam', mother: 'রোকেয়া বেগম', motherEn: 'Rokeya Begum', phone: '01811223355', nid: '1980261529100019' },
      { father: 'মোঃ রফিকুল ইসলাম', fatherEn: 'Md. Rafiqul Islam', mother: 'মরিয়ম আক্তার', motherEn: 'Morium Akter', phone: '01911223366', nid: '1988261529100064' },
      { father: 'কবীর হোসেন', fatherEn: 'Kabir Hossain', mother: 'তাসলিমা খাতুন', motherEn: 'Taslima Khatun', phone: '01611223377', nid: '1984261529100028' },
    ];

    let updatedCount = 0;
    setStudents((prev) => {
      const updated = prev.map((s, idx) => {
        if (s.classId === classId) {
          const sample = sampleParents[idx % sampleParents.length];
          const hasFather = Boolean(s.fatherNameBn?.trim() || s.fatherName?.trim());
          const hasMother = Boolean(s.motherNameBn?.trim() || s.motherName?.trim());
          const hasPhone = Boolean(s.fatherPhone?.trim() || s.guardianPhone?.trim());

          if (!hasFather || !hasMother || !hasPhone) {
            updatedCount++;
            const fName = s.fatherNameBn || s.fatherName || sample.father;
            const mName = s.motherNameBn || s.motherName || sample.mother;
            const phone = s.fatherPhone || s.guardianPhone || sample.phone;
            return reconcileStudentPhotoReferences(
              {
                ...s,
                fatherName: fName,
                fatherNameBn: fName,
                fatherNameEn: s.fatherNameEn || sample.fatherEn,
                fatherNid: s.fatherNid || sample.nid,
                fatherPhone: phone,
                motherName: mName,
                motherNameBn: mName,
                motherNameEn: s.motherNameEn || sample.motherEn,
                motherNid: s.motherNid || sample.nid.slice(0, -2) + '99',
                motherPhone: s.motherPhone || phone,
                guardianName: s.guardianName || fName,
                guardianPhone: phone,
                presentAddress: s.presentAddress || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।',
              },
              s,
              studentPhotoMapRef.current[s.id]
            ).student;
          }
        }
        return s;
      });
      idbSet(`${STORAGE_KEY}_students`, updated);
      persistStudentPhotoMapToIdb(updated);
      return updated;
    });

    return updatedCount;
  };

  const clearAllStudents = async () => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setStudents([]);
    setExamRecords({});
    setAttendanceRecords({});
    setFeeInvoices([]);
    setFeeReceipts([]);
    setSecurityLogs([]);

    try {
      localStorage.removeItem(`${STORAGE_KEY}_students`);
      localStorage.removeItem(`${STORAGE_KEY}_exam_records`);
      localStorage.removeItem(`${STORAGE_KEY}_attendance`);
      localStorage.removeItem(`${STORAGE_KEY}_fee_invoices`);
      localStorage.removeItem(`${STORAGE_KEY}_fee_receipts`);
      localStorage.removeItem(`${STORAGE_KEY}_security_logs`);
      await idbSet(`${STORAGE_KEY}_students`, []);
      await idbSet(`${STORAGE_KEY}_security_logs`, []);
    } catch (e) {
      console.warn('Error clearing local storage caches:', e);
    }

    try {
      await fetch('/api/students/clear-all', { method: 'POST' });
      setServerSyncStatus('synced');
      setLastSyncedTime(new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (e) {
      console.warn('Error calling /api/students/clear-all:', e);
    }
  };

  const scanAndRecoverBrowserData = async (): Promise<{ studentCount: number; recoveredPhotoCount?: number; message: string }> => {
    const candidates: Student[][] = [];

    const collectValidStudents = (rawList: any[]) => {
      const studentItems = rawList.filter(
        (item: any) => item && typeof item === 'object' && item.nameBn && (item.roll !== undefined || item.classId)
      );
      if (studentItems.length > 0) {
        const nonDemo = studentItems.filter(
          (s: Student) => !['std_4_01', 'std_4_02', 'std_4_03', 'std_4_04', 'std_4_05'].includes(s.id)
        );
        if (nonDemo.length > 0) candidates.push(nonDemo);
      }
    };

    // 1. Scan all localStorage keys
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) collectValidStudents(parsed);
        } catch {
          // Ignore non-JSON
        }
      }
    } catch (e) {
      console.warn('Error scanning localStorage:', e);
    }

    // 2. Scan IndexedDB
    try {
      const idbData = await idbGet<Student[]>(`${STORAGE_KEY}_students`);
      if (idbData && Array.isArray(idbData)) collectValidStudents(idbData);
    } catch (e) {
      console.warn('Error reading IndexedDB during recovery:', e);
    }

    // 3. Scan sessionStorage
    try {
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (!key) continue;
        try {
          const raw = sessionStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) collectValidStudents(parsed);
        } catch {
          // Ignore
        }
      }
    } catch (e) {
      console.warn('Error scanning sessionStorage:', e);
    }

    if (candidates.length > 0) {
      // Merge recovered records + any cached photos with current students
      const currentList = latestStateRef.current.students;
      const baseMap = new Map<string, Student>();
      currentList.forEach((s) => baseMap.set(s.id, s));

      let recoveredPhotoCount = 0;
      let addedStudentCount = 0;

      for (const batch of candidates) {
        for (const item of batch) {
          const existing = baseMap.get(item.id);
          if (!existing) {
            baseMap.set(item.id, item);
            addedStudentCount++;
            if (item.avatarUrl || item.fatherAvatarUrl || item.motherAvatarUrl || item.parentsCoupleAvatarUrl) {
              recoveredPhotoCount++;
            }
          } else {
            let photoFound = false;
            const nextAvatar = existing.avatarUrl || item.avatarUrl || '';
            const nextFather = existing.fatherAvatarUrl || item.fatherAvatarUrl || '';
            const nextMother = existing.motherAvatarUrl || item.motherAvatarUrl || '';
            const nextCouple = existing.parentsCoupleAvatarUrl || item.parentsCoupleAvatarUrl || '';
            if (
              (!existing.avatarUrl && item.avatarUrl) ||
              (!existing.fatherAvatarUrl && item.fatherAvatarUrl) ||
              (!existing.motherAvatarUrl && item.motherAvatarUrl) ||
              (!existing.parentsCoupleAvatarUrl && item.parentsCoupleAvatarUrl)
            ) {
              photoFound = true;
              recoveredPhotoCount++;
            }
            if (photoFound) {
              baseMap.set(item.id, {
                ...existing,
                avatarUrl: nextAvatar,
                fatherAvatarUrl: nextFather,
                motherAvatarUrl: nextMother,
                parentsCoupleAvatarUrl: nextCouple,
                photoUpdatedAt: existing.photoUpdatedAt || item.photoUpdatedAt || new Date().toISOString(),
              });
            }
          }
        }
      }

      const recovered = Array.from(baseMap.values());
      setStudents(recovered);
      await idbSet(`${STORAGE_KEY}_students`, recovered);
      await pushPhotosInChunks(recovered).catch(() => {});

      if (cloudUser && cloudUser.emailVerified && recoveredPhotoCount > 0) {
        batchPushStudentsToFirestore(recovered, cloudUser, latestStateRef.current.schoolInfo).catch(() => {});
      }

      return {
        studentCount: recovered.length,
        recoveredPhotoCount,
        message:
          recoveredPhotoCount > 0 || addedStudentCount > 0
            ? `ব্রাউজার ক্যাশ থেকে ${toBengaliNumber(recoveredPhotoCount)}টি হারানো ছবি ও ${toBengaliNumber(recovered.length)} জন শিক্ষার্থীর তথ্য উদ্ধার করে সার্ভারে সংরক্ষিত হয়েছে!`
            : `বর্তমানে ব্রাউজার ক্যাশে অতিরিক্ত কোনো হারানো ছবি পাওয়া যায়নি (সর্বমোট ${toBengaliNumber(recovered.length)} জন শিক্ষার্থী রয়েছে)।`,
      };
    }

    return {
      studentCount: 0,
      recoveredPhotoCount: 0,
      message: 'এই ব্রাউজারে পূর্বের সংরক্ষিত কোনো বাড়তি ছবি বা রেকর্ড পাওয়া যায়নি।',
    };
  };

  const resetToDefaultData = () => {
    if (isActiveSessionTeacherReadOnly() || isCoreDataLockedForActiveSession(latestStateRef.current.schoolInfo)) return;
    setSchoolInfo(DEFAULT_SCHOOL_INFO);
    setClasses(DEFAULT_CLASSES);
    setStudents(INITIAL_STUDENTS);
    const initialMap: Record<string, StudentExamRecord> = {};
    INITIAL_EXAM_RECORDS.forEach((rec) => {
      initialMap[rec.id] = rec;
    });
    setExamRecords(initialMap);
    setSyllabi(INITIAL_SYLLABI);
    setNotes(INITIAL_NOTES);
    setQuestionPapers(INITIAL_QUESTION_PAPERS);
    setLibraryMaterials(INITIAL_LIBRARY_MATERIALS);
    setAttendanceRecords(INITIAL_ATTENDANCE_RECORDS);
    setCalendarEvents(INITIAL_CALENDAR_EVENTS);
    setFeeHeads(DEFAULT_FEE_HEADS);
    setFeeInvoices(INITIAL_FEE_INVOICES);
    setFeeReceipts(INITIAL_PAYMENT_RECEIPTS);
    setFinalMeritSlips({});
  };

  const pullLatestCloudDailyDiariesAction = useCallback(async (user: User | null, classId?: string) => {
    if (!user) return;
    const items = await pullLatestCloudDailyDiaries(user, classId).catch(() => []);
    if (!Array.isArray(items) || items.length === 0) return;
    suppressNextAutoPushRef.current = true;
    setDailyDiaries((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const item of items) {
        if (!item?.id || deletedDailyDiaryIdsRef.current.has(item.id)) continue;
        const existing = next[item.id];
        const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
        const incomingMs = item.updatedAt ? Date.parse(item.updatedAt) || 0 : 0;
        if (!existing || incomingMs >= existingMs) {
          if (JSON.stringify(existing) !== JSON.stringify(item)) {
            next[item.id] = item;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const pullLatestCloudStudentDailyTrackersAction = useCallback(async (user: User | null) => {
    if (!user) return;
    const incomingMap = await pullLatestCloudStudentDailyTrackers(user).catch(() => ({}));
    if (!incomingMap || Object.keys(incomingMap).length === 0) return;
    suppressNextAutoPushRef.current = true;
    setStudentDailyTrackers((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [k, incoming] of Object.entries(incomingMap)) {
        if (!incoming?.key) continue;
        const existing = next[k];
        const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
        const incomingMs = incoming.updatedAt ? Date.parse(incoming.updatedAt) || 0 : 0;
        if (!existing || incomingMs >= existingMs) {
          if (JSON.stringify(existing) !== JSON.stringify(incoming)) {
            next[k] = incoming;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, []);

  return (
    <SchoolContext.Provider
      value={{
        schoolInfo,
        updateSchoolInfo,
        approveIdCardTemplate,
        classes,
        updateClasses,
        updateClassSubjects,
        addSubjectToClass,
        addSubjectToMultipleClasses,
        updateSubjectInClass,
        deleteSubjectFromClass,
        reorderClassSubjects,
        copySubjectsBetweenClasses,
        resetClassSubjectsToDefault,
        examTerms,
        students,
        addStudent,
        addStudentWithCloudConfirm,
        updateStudent,
        updateStudentPhoto,
        batchUpdateStudentPhotos,
        deleteStudent,
        bulkImportStudents,
        moveStudentsToClass,
        deleteStudentsByClass,
        deleteMultipleStudents,
        examRecords,
        marksSyncStatus,
        marksSyncFailureKind,
        pendingMarksCount,
        quarantinedMarksCount,
        pendingStudentSyncCount,
        flushPendingStudentMutations,
        marksSyncError,
        lastMarksSyncedAt,
        lastRemoteMarksUpdate,
        flushPendingMarksSync,
        syncAcademicMarksFromServer,
        exportPendingMarksBackup,
        upsertExamRecordsFromServer,
        saveMarkRecord,
        bulkSaveSubjectMarks,
        getCalculatedResultsForClass,
        syllabi,
        addSyllabus,
        deleteSyllabus,
        notes,
        addNote,
        deleteNote,
        questionPapers,
        addQuestionPaper,
        deleteQuestionPaper,
        libraryMaterials,
        uploadLibraryMaterial,
        updateLibraryMaterial,
        deleteLibraryMaterial,
        trackLibraryDownload,
        exportDatabaseBackup,
        importDatabaseBackup,
        resetToDefaultData,
        selectedYear,
        setSelectedYear,
        selectedExamId,
        setSelectedExamId,
        selectedClassId,
        setSelectedClassId,
        selectedSection,
        setSelectedSection,
        smsLogs,
        addSMSLog,
        deleteSMSLog,
        clearSMSLogs,
        smsGatewayConfig,
        updateSMSGatewayConfig,
        sendSingleSMS,
        sendBatchSMS,
        attendanceRecords,
        saveDailyAttendance,
        markStudentAttendanceFromScan,
        upsertAttendanceRecordFromServer,
        getDailyAttendance,
        getMonthlyAttendance,
        calculateStudentAttendanceMetrics,
        syncAttendanceToExamRecords,
        calendarEvents,
        addCalendarEvent,
        updateCalendarEvent,
        deleteCalendarEvent,
        resetCalendarEvents,
        examRoutines,
        upsertExamRoutine,
        deleteExamRoutine,
        feeHeads,
        updateFeeHeads,
        feeInvoices,
        createFeeInvoice,
        updateFeeInvoice,
        deleteFeeInvoice,
        generateClassMonthlyBill,
        feeReceipts,
        collectFeePayment,
        deletePaymentReceipt,
        getStudentDueSummary,
        getClassDueOverview,
        securityLogs,
        addSecurityLog,
        updateSecurityLogEtiquette,
        acknowledgeSecurityLog,
        clearSecurityLogs,
        isServerSyncing,
        serverSyncStatus,
        syncErrorMessage,
        lastSyncedTime,
        forceServerSync,
        seedParentDetailsForClass,
        clearAllStudents,
        scanAndRecoverBrowserData,
        verifyAndRepairPhotoIntegrity,
        cloudUser,
        cloudSyncError,
        cloudUnauthorizedDomain,
        cloudPushAuthorized,
        cloudStaffAccess,
        cloudConnectionStatus,
        cloudGuardianBindingState,
        isCloudPhotoSyncing,
        cloudPhotoSyncProgress,
        connectCloudSync,
        reconnectCloudSync,
        disconnectCloudSync,
        syncAllPhotosToCloud,
        registerGuardianCloudSubscription,
        authorizeScannerUid,
        broadcastSecurityLogToCloud,
        pullCloudSecurityLogsNow,
        cloudSignupInvites,
        cloudDevicePresence,
        cloudGuardianSubscribers,
        staffAccounts,
        staffAttendance,
        staffLeaves,
        staffRequisitions,
        staffActivities,
        latestStaffConfirmation,
        staffConfirmationFeed,
        setStaffAccountsList,
        setStaffAttendanceList,
        setStaffLeavesList,
        setStaffRequisitionsList,
        refreshStaffOverview,
        recordRealtimeStaffAttendance,
        recordStaffAttendanceAction,
        submitStaffLeave,
        reviewStaffLeave,
        cancelStaffLeave,
        submitStaffRequisition,
        reviewStaffRequisition,
        cancelStaffRequisition,
        addStaffActivity,
        deleteStaffActivity,
        updateStaffAccountConfig,
        updateStaffProfile,
        createStaffProfile,
        entrepreneurPayouts,
        addEntrepreneurPayout,
        deleteEntrepreneurPayout,
        handwritingAssessments,
        updateHandwritingAssessment,
        bulkUpdateHandwritingAssessments,
        studentDailyTrackers,
        studentTrackingEvents,
        studentDevelopmentProfiles,
        updateStudentDailyTracking,
        updateStudentDevelopmentScales,
        toggleStudentTargetFlag,
        applyStudentTrackingUpdateFromServer,
        dailyDiaries,
        saveDailyClassDiary,
        deleteDailyClassDiary,
        applyDailyDiaryEventFromServer,
        applySchoolInfoPatchFromServer,
        toggleDeveloperDataConfirmLock,
        publishSchoolPcDataToCloudAndLock,
        pullFullCloudDataNow,
        updateGuardianRoadmapResultPermission,
        publishHonorCrestNotice,
        executeAcademicYearRollover,
        rollbackAcademicYearTransition,
        saveBookDistributionBatch,
        pullLatestCloudDailyDiaries: pullLatestCloudDailyDiariesAction,
        pullLatestCloudStudentDailyTrackers: pullLatestCloudStudentDailyTrackersAction,
        finalMeritSlips,
        applyFinalMeritSlipsFromServer,
        saveFinalMeritSlip,
        saveBatchFinalMeritSlips,
        saveBatchTermAttendance,
        bulkToggleGuardianCommentForClass,
        submitGuardianFinalMeritComment,
        markEntrySubmissions,
        upsertMarkSubmissionsFromServer,
        submitMarkEntryForApproval,
        reviewMarkEntrySubmissions,
        dismissStaffConfirmation,
        applyScannerDelegationFromServer,
        updateGateScannerDelegation,
        toggleGlobalDeviceLock,
        remoteUnlockAccount,
        regenerateStaffPasswords,
        regenerateStudentPins,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
};

export const useSchool = () => {
  const context = useContext(SchoolContext);
  if (!context) {
    throw new Error('useSchool must be used within a SchoolProvider');
  }
  return context;
};

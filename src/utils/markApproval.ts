import {
  ExamTerm,
  MarkEntrySubmission,
  MarkEntrySubmissionStatus,
  SchoolClass,
  Student,
  StudentExamRecord,
} from '../types';
import { mergeStudentExamRecord, normalizeAcademicYearKey } from './examRecordsMerge';

function toAsciiYear(year: string): string {
  const map: Record<string, string> = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  };
  return String(year || '').replace(/[০-৯]/g, (c) => map[c] || c);
}

export function buildMarkSubmissionId(params: {
  examId: string;
  academicYear: string;
  classId: string;
  section?: string;
  subjectId: string;
}): string {
  const sec = (params.section || '').trim() || 'all';
  const normYear = normalizeAcademicYearKey(params.academicYear) || '২০২৬';
  return `${params.examId}__${normYear}__${params.classId}__${sec}__${params.subjectId}`;
}

function parseIsoMs(ts?: string): number {
  if (!ts) return 0;
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : 0;
}

export function mergeMarkEntrySubmission(
  existing: MarkEntrySubmission | undefined,
  incoming: MarkEntrySubmission
): MarkEntrySubmission {
  if (!existing) return incoming;
  const exMs = Math.max(parseIsoMs(existing.updatedAt), parseIsoMs(existing.principalDecisionAt));
  const inMs = Math.max(parseIsoMs(incoming.updatedAt), parseIsoMs(incoming.principalDecisionAt));
  const newer = inMs >= exMs ? incoming : existing;
  const older = newer === incoming ? existing : incoming;

  const exDecMs = parseIsoMs(existing.principalDecisionAt);
  const inDecMs = parseIsoMs(incoming.principalDecisionAt);

  // If newer was updated strictly after the other's decision (e.g., teacher edited marks -> pending_approval), keep newer's status
  const status = newer.status;
  const keepPrincipalDecision =
    status === 'approved' || status === 'disapproved'
      ? inDecMs >= exDecMs
        ? incoming
        : existing
      : null;

  return {
    ...older,
    ...newer,
    status,
    enteredCount: Math.max(0, Number(newer.enteredCount) || 0),
    totalStudents: Math.max(0, Number(newer.totalStudents) || Number(older.totalStudents) || 0),
    teacherNote: newer.teacherNote ?? older.teacherNote,
    principalDecisionAt: keepPrincipalDecision
      ? keepPrincipalDecision.principalDecisionAt
      : newer.principalDecisionAt || older.principalDecisionAt,
    principalNameBn: keepPrincipalDecision
      ? keepPrincipalDecision.principalNameBn
      : newer.principalNameBn || older.principalNameBn,
    principalStaffCode: keepPrincipalDecision
      ? keepPrincipalDecision.principalStaffCode
      : newer.principalStaffCode || older.principalStaffCode,
    principalComment:
      status === 'approved' || status === 'disapproved'
        ? newer.principalComment ?? older.principalComment
        : older.principalComment,
  };
}

export function mergeMarkEntrySubmissionsMap(
  baseMap?: Record<string, MarkEntrySubmission> | null,
  incomingMap?: Record<string, MarkEntrySubmission> | null
): Record<string, MarkEntrySubmission> {
  const result: Record<string, MarkEntrySubmission> = {};
  const foldSubmissions = (src?: Record<string, MarkEntrySubmission> | null) => {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return;
    for (const [id, item] of Object.entries(src)) {
      if (!id || !item || typeof item !== 'object' || !item.subjectId || !item.classId) continue;
      const normYear = normalizeAcademicYearKey(item.academicYear) || '২০২৬';
      const canonicalId = buildMarkSubmissionId({
        examId: item.examId,
        academicYear: normYear,
        classId: item.classId,
        section: item.section,
        subjectId: item.subjectId,
      });
      const canonicalItem: MarkEntrySubmission = {
        ...item,
        id: canonicalId,
        academicYear: normYear,
      };
      result[canonicalId] = mergeMarkEntrySubmission(result[canonicalId], canonicalItem);
    }
  };
  foldSubmissions(baseMap);
  foldSubmissions(incomingMap);
  return result;
}

export interface LiveSubjectMarkStats {
  enteredCount: number;
  totalStudents: number;
  percentage: number;
  lastUpdatedAt: string;
  lastUpdatedBy: string;
}

export function computeLiveSubjectMarkStats(params: {
  students: Student[];
  examRecords: Record<string, StudentExamRecord>;
  examId: string;
  academicYear: string;
  classId: string;
  section?: string;
  subjectId: string;
}): LiveSubjectMarkStats {
  const { students, examRecords, examId, academicYear, classId, section, subjectId } = params;
  const normalizedSec = (section || '').trim();
  const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
  const asciiYear = toAsciiYear(normYear);
  const targetStudents = students.filter(
    (s) =>
      s.classId === classId &&
      (!normalizedSec || normalizedSec === 'all' || s.section === normalizedSec) &&
      (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normYear)
  );

  let enteredCount = 0;
  let latestMs = 0;
  let lastUpdatedAt = '';
  let lastUpdatedBy = '';

  for (const stu of targetStudents) {
    const recBn = examRecords[`${stu.id}_${examId}_${normYear}`];
    const recEn = asciiYear !== normYear ? examRecords[`${stu.id}_${examId}_${asciiYear}`] : undefined;
    const rec = recBn && recEn ? mergeStudentExamRecord(recEn, recBn) : recBn || recEn;
    const subMark = rec?.marks?.[subjectId];
    if (subMark && (subMark.examMarks !== null && subMark.examMarks !== undefined)) {
      enteredCount += 1;
    } else if (subMark && subMark.monthlyMarks20 !== null && subMark.monthlyMarks20 !== undefined) {
      enteredCount += 1;
    }

    const markTs = parseIsoMs(subMark?.updatedAt || rec?.updatedAt);
    if (markTs > latestMs) {
      latestMs = markTs;
      lastUpdatedAt = subMark?.updatedAt || rec?.updatedAt || '';
      lastUpdatedBy = subMark?.updatedBy || rec?.updatedBy || '';
    }
  }

  const totalStudents = targetStudents.length;
  const percentage = totalStudents > 0 ? Math.round((enteredCount / totalStudents) * 100) : 0;

  return {
    enteredCount,
    totalStudents,
    percentage,
    lastUpdatedAt,
    lastUpdatedBy,
  };
}

export function findMatchingMarkSubmission(params: {
  markEntrySubmissions: Record<string, MarkEntrySubmission>;
  examId: string;
  academicYear: string;
  classId: string;
  section?: string;
  subjectId: string;
}): MarkEntrySubmission | null {
  const { markEntrySubmissions, examId, academicYear, classId, section, subjectId } = params;
  if (!markEntrySubmissions) return null;
  const sec = (section || '').trim();
  const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
  const exactId = buildMarkSubmissionId({ examId, academicYear: normYear, classId, section: sec, subjectId });
  if (markEntrySubmissions[exactId]) return markEntrySubmissions[exactId];

  const allId = buildMarkSubmissionId({ examId, academicYear: normYear, classId, section: 'all', subjectId });
  if (markEntrySubmissions[allId]) return markEntrySubmissions[allId];

  const candidates = Object.values(markEntrySubmissions).filter(
    (sub) =>
      sub &&
      sub.examId === examId &&
      normalizeAcademicYearKey(sub.academicYear) === normYear &&
      sub.classId === classId &&
      sub.subjectId === subjectId &&
      (!sec || sec === 'all' || !sub.section || sub.section === 'all' || sub.section === sec)
  );
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => parseIsoMs(b.updatedAt) - parseIsoMs(a.updatedAt))[0];
}

export interface ClassExamApprovalSummary {
  totalSubjects: number;
  approvedCount: number;
  pendingCount: number;
  disapprovedCount: number;
  notStartedCount: number;
  approvedSubjectNames: string[];
  pendingSubjectNames: string[];
  disapprovedSubjectNames: string[];
  notStartedSubjectNames: string[];
  isApprovedForPrint: boolean;
  latestPrincipalNameBn?: string;
  latestPrincipalComment?: string;
  latestDecisionAt?: string;
  statusMessageBn: string;
}

export function evaluateClassExamApprovalForPrint(params: {
  classes: SchoolClass[];
  students: Student[];
  examTerms?: ExamTerm[];
  examRecords: Record<string, StudentExamRecord>;
  markEntrySubmissions: Record<string, MarkEntrySubmission>;
  examId: string;
  academicYear: string;
  classId: string;
  section?: string;
}): ClassExamApprovalSummary {
  const { classes, students, examRecords, markEntrySubmissions, examId, academicYear, classId, section } = params;
  const cls = classes.find((c) => c.id === classId);
  const subjects = cls?.defaultSubjects || [];

  const approvedSubjectNames: string[] = [];
  const pendingSubjectNames: string[] = [];
  const disapprovedSubjectNames: string[] = [];
  const notStartedSubjectNames: string[] = [];

  let latestDecisionMs = 0;
  let latestPrincipalNameBn: string | undefined;
  let latestPrincipalComment: string | undefined;
  let latestDecisionAt: string | undefined;

  for (const sub of subjects) {
    const liveStats = computeLiveSubjectMarkStats({
      students,
      examRecords,
      examId,
      academicYear,
      classId,
      section,
      subjectId: sub.id,
    });
    const submission = findMatchingMarkSubmission({
      markEntrySubmissions,
      examId,
      academicYear,
      classId,
      section,
      subjectId: sub.id,
    });

    if (submission) {
      if (submission.status === 'approved') {
        approvedSubjectNames.push(sub.nameBn);
      } else if (submission.status === 'disapproved') {
        disapprovedSubjectNames.push(sub.nameBn);
      } else {
        pendingSubjectNames.push(sub.nameBn);
      }
      const dMs = parseIsoMs(submission.principalDecisionAt);
      if (dMs > latestDecisionMs) {
        latestDecisionMs = dMs;
        latestPrincipalNameBn = submission.principalNameBn;
        latestPrincipalComment = submission.principalComment;
        latestDecisionAt = submission.principalDecisionAt;
      }
    } else if (liveStats.enteredCount > 0) {
      pendingSubjectNames.push(sub.nameBn);
    } else {
      notStartedSubjectNames.push(sub.nameBn);
    }
  }

  const isApprovedForPrint =
    approvedSubjectNames.length > 0 &&
    pendingSubjectNames.length === 0 &&
    disapprovedSubjectNames.length === 0;

  let statusMessageBn = '';
  if (disapprovedSubjectNames.length > 0) {
    statusMessageBn = `অধ্যক্ষ মহোদয় সংশোধনের জন্য ফেরত পাঠিয়েছেন: ${disapprovedSubjectNames.join(', ')}`;
  } else if (pendingSubjectNames.length > 0) {
    statusMessageBn = `অধ্যক্ষের অনুমোদনের অপেক্ষায়: ${pendingSubjectNames.join(', ')}`;
  } else if (approvedSubjectNames.length === 0) {
    statusMessageBn = 'এই শ্রেণির নম্বর এখনো অধ্যক্ষ মহোদয়ের দ্বারা অনুমোদিত হয়নি।';
  } else if (notStartedSubjectNames.length > 0) {
    statusMessageBn = `এন্ট্রিকৃত ${approvedSubjectNames.length}টি বিষয় অধ্যক্ষ কর্তৃক অনুমোদিত (বাকি ${notStartedSubjectNames.length}টি বিষয়ে এখনো নম্বর এন্ট্রি হয়নি)।`;
  } else {
    statusMessageBn = 'সকল বিষয় অধ্যক্ষ মহোদয় কর্তৃক অনুমোদিত — প্রিন্ট ও পিডিএফ ডাউনলোড সচল।';
  }

  return {
    totalSubjects: subjects.length,
    approvedCount: approvedSubjectNames.length,
    pendingCount: pendingSubjectNames.length,
    disapprovedCount: disapprovedSubjectNames.length,
    notStartedCount: notStartedSubjectNames.length,
    approvedSubjectNames,
    pendingSubjectNames,
    disapprovedSubjectNames,
    notStartedSubjectNames,
    isApprovedForPrint,
    latestPrincipalNameBn,
    latestPrincipalComment,
    latestDecisionAt,
    statusMessageBn,
  };
}

export function evaluateFinalMeritApprovalForPrint(params: {
  classes: SchoolClass[];
  students: Student[];
  examTerms: ExamTerm[];
  examRecords: Record<string, StudentExamRecord>;
  markEntrySubmissions: Record<string, MarkEntrySubmission>;
  academicYear: string;
  classId: string;
  section?: string;
}): {
  isApprovedForPrint: boolean;
  approvedCount: number;
  pendingCount: number;
  disapprovedCount: number;
  statusMessageBn: string;
} {
  const { classes, students, examTerms, examRecords, markEntrySubmissions, academicYear, classId, section } = params;
  const termIds =
    examTerms.length > 0
      ? examTerms.map((t) => t.id)
      : ['term_1', 'term_2', 'term_annual'];

  let approvedCount = 0;
  let pendingCount = 0;
  let disapprovedCount = 0;

  for (const examId of termIds) {
    const res = evaluateClassExamApprovalForPrint({
      classes,
      students,
      examRecords,
      markEntrySubmissions,
      examId,
      academicYear,
      classId,
      section,
    });
    approvedCount += res.approvedCount;
    pendingCount += res.pendingCount;
    disapprovedCount += res.disapprovedCount;
  }

  const isApprovedForPrint =
    approvedCount > 0 && pendingCount === 0 && disapprovedCount === 0;

  let statusMessageBn = '';
  if (disapprovedCount > 0) {
    statusMessageBn = `অধ্যক্ষ মহোদয় ${disapprovedCount}টি বিষয়ের নম্বর সংশোধনের জন্য ফেরত পাঠিয়েছেন — অনুমোদন না হওয়া পর্যন্ত প্রিন্ট/পিডিএফ বন্ধ।`;
  } else if (pendingCount > 0) {
    statusMessageBn = `এখনো ${pendingCount}টি বিষয়ের নম্বর অধ্যক্ষের অনুমোদনের অপেক্ষায় রয়েছে — অনুমোদনের পর প্রিন্ট/পিডিএফ সচল হবে।`;
  } else if (approvedCount === 0) {
    statusMessageBn = 'অধ্যক্ষ মহোদয় এই শ্রেণির নম্বর এখনো অনুমোদন করেননি — অনুমোদনের পরই প্রিন্ট বা পিডিএফ ডাউনলোড করা যাবে।';
  } else {
    statusMessageBn = 'অধ্যক্ষ মহোদয় কর্তৃক অনুমোদিত — প্রিন্ট ও পিডিএফ ডাউনলোড সচল।';
  }

  return {
    isApprovedForPrint,
    approvedCount,
    pendingCount,
    disapprovedCount,
    statusMessageBn,
  };
}

export const MARK_SUBMISSION_STATUS_META: Record<
  MarkEntrySubmissionStatus,
  { labelBn: string; shortBn: string; badgeClass: string; borderClass: string }
> = {
  pending_approval: {
    labelBn: 'অধ্যক্ষের অনুমোদনের অপেক্ষায়',
    shortBn: 'অপেক্ষমান',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
    borderClass: 'border-amber-300 bg-amber-50/35',
  },
  approved: {
    labelBn: 'অধ্যক্ষ কর্তৃক অনুমোদিত',
    shortBn: 'অনুমোদিত',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    borderClass: 'border-emerald-200 bg-emerald-50/25',
  },
  disapproved: {
    labelBn: 'সংশোধনের জন্য ফেরত (Disapproved)',
    shortBn: 'ফেরত / ডি-অ্যাপ্রুভড',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-300',
    borderClass: 'border-rose-300 bg-rose-50/35',
  },
};

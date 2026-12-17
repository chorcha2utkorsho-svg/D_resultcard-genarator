import {
  CalculatedStudentResult,
  FinalMeritStudentSummary,
  SchoolClass,
  Student,
  StudentFinalMeritSlip,
} from '../types';
import {
  normalizeBengaliDigits,
  toBengaliNumber,
  toBengaliOrdinal,
  toBengaliRoll,
} from './bengali';
import { normalizeAcademicYearKey, roundMarkClean } from './examRecordsMerge';

export const COMMON_TEACHER_REMARKS_BN: string[] = [
  'অত্যন্ত মেধাবী ও মনোযোগী। সারাবছর প্রশংসনীয় ফলাফল অর্জন করেছে।',
  'ধারাবাহিকভাবে ভালো ফলাফল করেছে। নিয়মিত অনুশীলনে আরও উন্নতি সম্ভব।',
  'ভদ্র, শৃঙ্খলাপরায়ণ ও শ্রেণিকক্ষে সক্রিয়। পরবর্তী শ্রেণির জন্য শুভকামনা।',
  'পড়াশোনায় আরও যত্নবান এবং বাসায় অভিভাবকের তদারকি বাড়ানো প্রয়োজন।',
  'গণিত ও ইংরেজি বিষয়ে অতিরিক্ত অনুশীলন করলে ফলাফল আরও ভালো হবে।',
  'হাতের লেখা সুন্দর ও উপস্থাপনা প্রশংসনীয়; নিয়মিত উপস্থিতি বজায় রাখতে হবে।',
  'সকল পরীক্ষায় সন্তোষজনক অগ্রগতি দেখিয়েছে। আগামী শ্রেণিতে আরও ভালো করবে বলে আশা করি।',
  'উপস্থিতি ও বাড়ির কাজে নিয়মিত হলে আগামী শিক্ষাবর্ষে শীর্ষ মেধাতালিকায় স্থান পাবে।',
];

const NEXT_CLASS_MAP: Record<string, string> = {
  class_play: 'নার্সারি শ্রেণি',
  class_nursery: '১ম শ্রেণি',
  class_1: '২য় শ্রেণি',
  class_2: '৩য় শ্রেণি',
  class_3: '৪র্থ শ্রেণি',
  class_4: '৫ম শ্রেণি',
  class_5: '৬ষ্ঠ শ্রেণি',
  class_6: '৭ম শ্রেণি',
  class_7: '৮ম শ্রেণি',
  class_8: '৯ম শ্রেণি (উত্তীর্ণ)',
};

export function getNextClassLabelBn(classId: string, fallbackClasses?: SchoolClass[]): string {
  if (NEXT_CLASS_MAP[classId]) return NEXT_CLASS_MAP[classId];
  if (Array.isArray(fallbackClasses) && fallbackClasses.length > 0) {
    const sorted = [...fallbackClasses].sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99));
    const idx = sorted.findIndex((c) => c.id === classId);
    if (idx !== -1 && idx + 1 < sorted.length) {
      return sorted[idx + 1].nameBn;
    }
  }
  return 'পরবর্তী শ্রেণি';
}

export function buildFinalMeritSlipId(studentId: string, academicYear: string): string {
  return `${studentId}_${academicYear || '2026'}`;
}

export function parseOptionalNumericInput(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const normalized = String(val)
    .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d).toString())
    .trim();
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? roundMarkClean(num) : null;
}

function parseIsoMs(ts?: string): number {
  if (!ts) return 0;
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : 0;
}

export function mergeFinalMeritSlip(
  existing: StudentFinalMeritSlip | undefined,
  incoming: StudentFinalMeritSlip
): StudentFinalMeritSlip {
  if (!existing) return incoming;
  const existingTotalMs = parseIsoMs(existing.updatedAt);
  const incomingTotalMs = parseIsoMs(incoming.updatedAt);
  const base = incomingTotalMs >= existingTotalMs ? incoming : existing;
  const other = base === incoming ? existing : incoming;

  const hasIncomingTeacher = incoming.teacherComment !== undefined;
  const hasExistingTeacher = existing.teacherComment !== undefined;
  const existingTeacherMs = parseIsoMs(existing.teacherCommentUpdatedAt || existing.updatedAt);
  const incomingTeacherMs = parseIsoMs(incoming.teacherCommentUpdatedAt || incoming.updatedAt);
  const teacherSrc =
    hasIncomingTeacher && !hasExistingTeacher
      ? incoming
      : !hasIncomingTeacher && hasExistingTeacher
      ? existing
      : hasIncomingTeacher && incomingTeacherMs >= existingTeacherMs
      ? incoming
      : existing;

  const hasIncomingEnable = incoming.guardianCommentEnabled !== undefined;
  const hasExistingEnable = existing.guardianCommentEnabled !== undefined;
  const existingEnableMs = parseIsoMs(existing.guardianCommentEnabledAt || existing.updatedAt);
  const incomingEnableMs = parseIsoMs(incoming.guardianCommentEnabledAt || incoming.updatedAt);
  const enableSrc =
    hasIncomingEnable && !hasExistingEnable
      ? incoming
      : !hasIncomingEnable && hasExistingEnable
      ? existing
      : hasIncomingEnable && incomingEnableMs >= existingEnableMs
      ? incoming
      : existing;

  const existingGuardianMs = parseIsoMs(existing.guardianCommentAt);
  const incomingGuardianMs = parseIsoMs(incoming.guardianCommentAt);
  const guardianSrc =
    incomingGuardianMs > existingGuardianMs
      ? incoming
      : existingGuardianMs > incomingGuardianMs
      ? existing
      : (incoming.guardianComment || '').trim()
      ? incoming
      : existing;

  const existingPrepMs = parseIsoMs(existing.prepExams?.updatedAt || existing.updatedAt);
  const incomingPrepMs = parseIsoMs(incoming.prepExams?.updatedAt || incoming.updatedAt);
  const prepOlder = incomingPrepMs >= existingPrepMs ? existing.prepExams : incoming.prepExams;
  const prepNewer = incomingPrepMs >= existingPrepMs ? incoming.prepExams : existing.prepExams;
  const pickPrepField = <K extends keyof NonNullable<StudentFinalMeritSlip['prepExams']>>(k: K) => {
    if (prepNewer && k in prepNewer && prepNewer[k] !== undefined) return prepNewer[k];
    if (prepOlder && k in prepOlder) return prepOlder[k];
    return undefined;
  };
  const mergedPrep =
    prepOlder || prepNewer
      ? {
          term1Mid1: pickPrepField('term1Mid1'),
          term1Mid2: pickPrepField('term1Mid2'),
          term2Mid1: pickPrepField('term2Mid1'),
          term2Mid2: pickPrepField('term2Mid2'),
          annualMid1: pickPrepField('annualMid1'),
          annualMid2: pickPrepField('annualMid2'),
          updatedAt: prepNewer?.updatedAt || prepOlder?.updatedAt,
        }
      : undefined;

  const merged: Record<string, any> = { ...other };
  for (const [k, v] of Object.entries(base)) {
    if (v !== undefined) {
      merged[k] = v;
    }
  }

  return {
    ...(merged as StudentFinalMeritSlip),
    ...(mergedPrep ? { prepExams: mergedPrep } : {}),
    teacherComment: teacherSrc.teacherComment ?? existing.teacherComment ?? '',
    teacherCommentUpdatedAt: teacherSrc.teacherCommentUpdatedAt || existing.teacherCommentUpdatedAt,
    teacherCommentUpdatedBy: teacherSrc.teacherCommentUpdatedBy || existing.teacherCommentUpdatedBy,
    guardianCommentEnabled: Boolean(enableSrc.guardianCommentEnabled),
    guardianCommentEnabledAt: enableSrc.guardianCommentEnabledAt || existing.guardianCommentEnabledAt,
    guardianCommentEnabledBy: enableSrc.guardianCommentEnabledBy || existing.guardianCommentEnabledBy,
    guardianComment: guardianSrc.guardianComment ?? existing.guardianComment ?? '',
    guardianCommentAt: guardianSrc.guardianCommentAt || existing.guardianCommentAt,
    guardianCommentBy: guardianSrc.guardianCommentBy || existing.guardianCommentBy,
    updatedAt:
      incomingTotalMs >= existingTotalMs
        ? incoming.updatedAt || existing.updatedAt
        : existing.updatedAt || incoming.updatedAt,
  };
}

export function mergeFinalMeritSlipsMap(
  existingMap: Record<string, StudentFinalMeritSlip> | undefined,
  incomingMap: Record<string, StudentFinalMeritSlip> | undefined
): Record<string, StudentFinalMeritSlip> {
  const next: Record<string, StudentFinalMeritSlip> = { ...(existingMap || {}) };
  if (!incomingMap || typeof incomingMap !== 'object') return next;
  for (const [key, item] of Object.entries(incomingMap)) {
    if (!item || !item.studentId) continue;
    next[key] = mergeFinalMeritSlip(next[key], item);
  }
  return next;
}

function getExamTermObtainedTotal(res: CalculatedStudentResult | undefined): number | null {
  if (!res || !Array.isArray(res.subjectRows)) return null;
  const hasAnyMark = res.subjectRows.some(
    (sr) => sr.totalObtained !== null && sr.totalObtained !== undefined
  );
  if (!hasAnyMark) return null;
  return roundMarkClean(res.grandTotalObtained);
}

export function computeClassFinalMeritSummaries(params: {
  students: Student[];
  classId: string;
  section: string;
  academicYear: string;
  classes: SchoolClass[];
  finalMeritSlips: Record<string, StudentFinalMeritSlip>;
  getCalculatedResultsForClass: (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ) => CalculatedStudentResult[];
}): FinalMeritStudentSummary[] {
  const {
    students,
    classId,
    section,
    academicYear,
    classes,
    finalMeritSlips,
    getCalculatedResultsForClass,
  } = params;

  const normYear = normalizeAcademicYearKey(academicYear) || '২০২৬';
  const asciiYear = normalizeBengaliDigits(normYear);

  const classStudents = students
    .filter(
      (s) =>
        s.classId === classId &&
        (!section || section === 'all' || s.section === section) &&
        (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normYear)
    )
    .sort((a, b) => (Number(a.roll) || 0) - (Number(b.roll) || 0));

  if (classStudents.length === 0) return [];

  const term1Results = getCalculatedResultsForClass(classId, section, 'term_1', academicYear);
  const term2Results = getCalculatedResultsForClass(classId, section, 'term_2', academicYear);
  const term3Results = getCalculatedResultsForClass(classId, section, 'term_annual', academicYear);

  const term1Map = new Map(term1Results.map((r) => [r.student.id, r]));
  const term2Map = new Map(term2Results.map((r) => [r.student.id, r]));
  const term3Map = new Map(term3Results.map((r) => [r.student.id, r]));

  const defaultNextClass = getNextClassLabelBn(classId, classes);

  const rawRows = classStudents.map((student) => {
    const slip =
      finalMeritSlips[buildFinalMeritSlipId(student.id, normYear)] ||
      finalMeritSlips[buildFinalMeritSlipId(student.id, academicYear)] ||
      (asciiYear !== normYear
        ? finalMeritSlips[buildFinalMeritSlipId(student.id, asciiYear)]
        : undefined) ||
      null;

    const r1 = term1Map.get(student.id);
    const r2 = term2Map.get(student.id);
    const r3 = term3Map.get(student.id);

    const sem1Auto = getExamTermObtainedTotal(r1);
    const sem2Auto = getExamTermObtainedTotal(r2);
    const sem3Auto = getExamTermObtainedTotal(r3);

    const sem1Value =
      slip?.sem1TotalOverride !== undefined && slip?.sem1TotalOverride !== null
        ? roundMarkClean(slip.sem1TotalOverride)
        : sem1Auto;
    const sem2Value =
      slip?.sem2TotalOverride !== undefined && slip?.sem2TotalOverride !== null
        ? roundMarkClean(slip.sem2TotalOverride)
        : sem2Auto;
    const sem3Value =
      slip?.sem3TotalOverride !== undefined && slip?.sem3TotalOverride !== null
        ? roundMarkClean(slip.sem3TotalOverride)
        : sem3Auto;

    const hasAnySem = sem1Value !== null || sem2Value !== null || sem3Value !== null;
    const grandTotal = hasAnySem
      ? roundMarkClean((sem1Value ?? 0) + (sem2Value ?? 0) + (sem3Value ?? 0))
      : null;

    const fallbackRemark =
      (r3?.teacherRemarks &&
      r3.teacherRemarks !== 'উন্নতির জন্য আরও মনোযোগী ও নিয়মিত হতে হবে।' &&
      r3.teacherRemarks !== 'অসাধারণ কৃতিত্ব! পরীক্ষার ফলাফল অত্যন্ত সন্তোষজনক।'
        ? r3.teacherRemarks
        : '') ||
      '';

    return {
      student,
      slip,
      sem1Auto,
      sem2Auto,
      sem3Auto,
      sem1Value,
      sem2Value,
      sem3Value,
      grandTotal,
      fallbackRemark,
    };
  });

  // Rank students who have cumulative marks
  const rankedList = rawRows
    .filter((r) => r.grandTotal !== null)
    .sort((a, b) => {
      const diff = (b.grandTotal ?? 0) - (a.grandTotal ?? 0);
      if (Math.abs(diff) > 0.001) return diff;
      const sem3Diff = (b.sem3Value ?? 0) - (a.sem3Value ?? 0);
      if (Math.abs(sem3Diff) > 0.001) return sem3Diff;
      return (Number(a.student.roll) || 0) - (Number(b.student.roll) || 0);
    });

  const rankByStudentId = new Map<string, number>();
  rankedList.forEach((item, index) => {
    rankByStudentId.set(item.student.id, index + 1);
  });

  return rawRows.map((row) => {
    const autoMeritPosition = rankByStudentId.get(row.student.id) ?? null;
    const autoMeritPositionBn = autoMeritPosition ? toBengaliOrdinal(autoMeritPosition) : '-';
    const meritPositionDisplay =
      (row.slip?.meritPositionOverride || '').trim() || autoMeritPositionBn;
    const autoNextRollBn = autoMeritPosition ? toBengaliRoll(autoMeritPosition) : '';
    const nextRollDisplay =
      (row.slip?.nextRollOverride || '').trim() || autoNextRollBn || '-';
    const nextClassDisplay =
      (row.slip?.nextClassNameBn || '').trim() || defaultNextClass;

    const teacherComment =
      row.slip?.teacherComment !== undefined
        ? row.slip.teacherComment
        : row.fallbackRemark;

    return {
      student: row.student,
      slip: row.slip,
      sem1Auto: row.sem1Auto,
      sem2Auto: row.sem2Auto,
      sem3Auto: row.sem3Auto,
      sem1Value: row.sem1Value,
      sem2Value: row.sem2Value,
      sem3Value: row.sem3Value,
      grandTotal: row.grandTotal,
      autoMeritPosition,
      autoMeritPositionBn,
      meritPositionDisplay,
      nextClassDisplay,
      autoNextRollBn,
      nextRollDisplay,
      teacherComment,
      guardianCommentEnabled: Boolean(row.slip?.guardianCommentEnabled),
      guardianComment: row.slip?.guardianComment || '',
    };
  });
}

export function formatSlipMarkDisplay(val: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  return toBengaliNumber(roundMarkClean(val));
}

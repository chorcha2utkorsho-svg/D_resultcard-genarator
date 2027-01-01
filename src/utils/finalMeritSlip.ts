import {
  CalculatedStudentResult,
  FinalMeritStudentSummary,
  SchoolClass,
  Student,
  StudentFinalMeritSlip,
} from '../types';
import {
  calculateGrade,
  getOverallGradeFromGpa,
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
  class_9: '১০ম শ্রেণি (উত্তীর্ণ)',
  class_10: '১০ম উত্তীর্ণ (বিদায়ী / এসএসসি)',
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
    guardianSignatureUrl:
      guardianSrc.guardianSignatureUrl !== undefined
        ? guardianSrc.guardianSignatureUrl
        : existing.guardianSignatureUrl,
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

export function inferTermEffectiveFullMarks(rawFullMarks: number, maxObtainedInClass: number): number {
  const base = rawFullMarks > 0 ? rawFullMarks : 100;
  if (maxObtainedInClass <= base) return base;
  return Math.ceil(maxObtainedInClass / 50) * 50;
}

export interface CombinedAnnualStudentAnalytics {
  student: Student;
  sem1Value: number | null;
  sem2Value: number | null;
  sem3Value: number | null;
  grandTotalObtained: number;
  combinedFullMarks: number;
  percentage: number;
  gpa: number;
  overallGrade: string;
  isPassed: boolean;
  meritPosition: number;
  meritPositionDisplay: string;
  annualResult: CalculatedStudentResult | null;
}

export function computeCombinedAnnualAnalyticsForClass(params: {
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
}): {
  items: CombinedAnnualStudentAnalytics[];
  classCombinedFullMarks: number;
  hasAnyTerm1: boolean;
  hasAnyTerm2: boolean;
  hasAnyTerm3: boolean;
} {
  const {
    students,
    classId,
    section,
    academicYear,
    classes,
    finalMeritSlips,
    getCalculatedResultsForClass,
  } = params;

  const summaries = computeClassFinalMeritSummaries({
    students,
    classId,
    section,
    academicYear,
    classes,
    finalMeritSlips,
    getCalculatedResultsForClass,
  });

  if (summaries.length === 0) {
    return {
      items: [],
      classCombinedFullMarks: 0,
      hasAnyTerm1: false,
      hasAnyTerm2: false,
      hasAnyTerm3: false,
    };
  }

  const t1List = getCalculatedResultsForClass(classId, section, 'term_1', academicYear);
  const t2List = getCalculatedResultsForClass(classId, section, 'term_2', academicYear);
  const t3List = getCalculatedResultsForClass(classId, section, 'term_annual', academicYear);

  const t1Map = new Map(t1List.map((r) => [r.student.id, r]));
  const t2Map = new Map(t2List.map((r) => [r.student.id, r]));
  const t3Map = new Map(t3List.map((r) => [r.student.id, r]));

  const baseRawFull =
    t3List[0]?.totalFullMarks || t2List[0]?.totalFullMarks || t1List[0]?.totalFullMarks || 0;

  const maxSem1 = Math.max(0, ...summaries.map((s) => s.sem1Value ?? 0));
  const maxSem2 = Math.max(0, ...summaries.map((s) => s.sem2Value ?? 0));
  const maxSem3 = Math.max(0, ...summaries.map((s) => s.sem3Value ?? 0));

  const hasAnyTerm1 = summaries.some((s) => s.sem1Value !== null);
  const hasAnyTerm2 = summaries.some((s) => s.sem2Value !== null);
  const hasAnyTerm3 = summaries.some((s) => s.sem3Value !== null);

  const effFull1 = hasAnyTerm1
    ? inferTermEffectiveFullMarks(t1List[0]?.totalFullMarks || baseRawFull, maxSem1)
    : 0;
  const effFull2 = hasAnyTerm2
    ? inferTermEffectiveFullMarks(t2List[0]?.totalFullMarks || baseRawFull, maxSem2)
    : 0;
  const effFull3 = hasAnyTerm3
    ? inferTermEffectiveFullMarks(t3List[0]?.totalFullMarks || baseRawFull, maxSem3)
    : 0;

  const classCombinedFullMarks = roundMarkClean(effFull1 + effFull2 + effFull3);

  const items: CombinedAnnualStudentAnalytics[] = summaries
    .filter((s) => s.grandTotal !== null)
    .map((s, idx) => {
      const grandTotalObtained = roundMarkClean(s.grandTotal ?? 0);
      const r1 = t1Map.get(s.student.id) || null;
      const r2 = t2Map.get(s.student.id) || null;
      const r3 = t3Map.get(s.student.id) || null;

      const combinedFullMarks = classCombinedFullMarks > 0 ? classCombinedFullMarks : effFull3 || baseRawFull || 100;
      const rawPct = combinedFullMarks > 0 ? (grandTotalObtained / combinedFullMarks) * 100 : 0;
      const percentage = Number(Math.min(100, Math.max(0, rawPct)).toFixed(1));

      const annualEvaluated = Boolean(r3 && (r3.hasAnyMarks || r3.subjectRows.some((sr) => sr.totalObtained !== null)));
      const term1Evaluated = s.sem1Value !== null;
      const term2Evaluated = s.sem2Value !== null;

      let isPassed = percentage >= 33;
      if (annualEvaluated && r3 && !r3.isPassed) {
        isPassed = false;
      } else if (!annualEvaluated) {
        if (r2?.hasAnyMarks && !r2.isPassed && !r1?.isPassed) {
          isPassed = false;
        }
      }

      const termGpas: number[] = [];
      if (term1Evaluated && s.sem1Value !== null) {
        if (r1?.hasAnyMarks && !r1.isTotalMarksOnly) {
          termGpas.push(r1.gpa);
        } else {
          termGpas.push(calculateGrade(s.sem1Value, effFull1 || baseRawFull || 100).gradePoint);
        }
      }
      if (term2Evaluated && s.sem2Value !== null) {
        if (r2?.hasAnyMarks && !r2.isTotalMarksOnly) {
          termGpas.push(r2.gpa);
        } else {
          termGpas.push(calculateGrade(s.sem2Value, effFull2 || baseRawFull || 100).gradePoint);
        }
      }
      if ((annualEvaluated || s.sem3Value !== null) && s.sem3Value !== null) {
        if (r3?.hasAnyMarks && !r3.isTotalMarksOnly) {
          termGpas.push(r3.gpa);
        } else {
          termGpas.push(calculateGrade(s.sem3Value, effFull3 || baseRawFull || 100).gradePoint);
        }
      }

      const avgTermGpa =
        termGpas.length > 0
          ? Number((termGpas.reduce((a, b) => a + b, 0) / termGpas.length).toFixed(2))
          : 0;
      const gpa = isPassed ? avgTermGpa : 0;
      const overallGrade = isPassed ? getOverallGradeFromGpa(gpa) : 'F';

      return {
        student: s.student,
        sem1Value: s.sem1Value,
        sem2Value: s.sem2Value,
        sem3Value: s.sem3Value,
        grandTotalObtained,
        combinedFullMarks,
        percentage,
        gpa,
        overallGrade,
        isPassed,
        meritPosition: s.autoMeritPosition ?? idx + 1,
        meritPositionDisplay: s.meritPositionDisplay || toBengaliOrdinal(idx + 1),
        annualResult: r3,
      };
    })
    .sort((a, b) => a.meritPosition - b.meritPosition);

  return {
    items,
    classCombinedFullMarks,
    hasAnyTerm1,
    hasAnyTerm2,
    hasAnyTerm3,
  };
}

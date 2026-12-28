import {
  AcademicSessionTransitionRecord,
  CalculatedStudentResult,
  SchoolClass,
  SchoolInfo,
  Student,
  StudentFinalMeritSlip,
} from '../types';
import {
  computeClassFinalMeritSummaries,
  computeCombinedAnnualAnalyticsForClass,
} from './finalMeritSlip';
import { normalizeAcademicYearKey } from './examRecordsMerge';
import { deduplicateStudentsList } from './studentDedupe';
import { normalizeBengaliDigits, toBengaliNumber } from './bengali';

export const NEXT_CLASS_ID_MAP: Record<string, string> = {
  class_play: 'class_nursery',
  class_nursery: 'class_1',
  class_1: 'class_2',
  class_2: 'class_3',
  class_3: 'class_4',
  class_4: 'class_5',
  class_5: 'class_6',
  class_6: 'class_7',
  class_7: 'class_8',
  class_8: 'class_9',
  class_9: 'class_10',
  class_10: 'graduated',
};

export const GRADUATED_CLASS_ID = 'graduated';
export const GRADUATED_CLASS_LABEL_BN = '১০ম উত্তীর্ণ (বিদায়ী / এসএসসি)';

export function getNextAcademicYearBn(yearBn?: string): string {
  const norm = normalizeAcademicYearKey(yearBn || '২০২৬') || '২০২৬';
  const ascii = parseInt(normalizeBengaliDigits(norm), 10);
  if (!Number.isFinite(ascii) || ascii < 2000 || ascii > 2100) return '২০২৭';
  return toBengaliNumber(ascii + 1);
}

export function getNextClassId(classId: string, classes: SchoolClass[]): string {
  if (NEXT_CLASS_ID_MAP[classId]) return NEXT_CLASS_ID_MAP[classId];
  const sorted = [...classes].sort(
    (a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)
  );
  const idx = sorted.findIndex((c) => c.id === classId);
  if (idx !== -1 && idx + 1 < sorted.length) {
    return sorted[idx + 1].id;
  }
  return GRADUATED_CLASS_ID;
}

export function resolveClassIdFromLabel(
  labelBn: string | undefined,
  classes: SchoolClass[]
): string | null {
  const clean = (labelBn || '').trim().replace(/\s+/g, '');
  if (!clean) return null;
  if (
    clean.includes('বিদায়ী') ||
    clean.includes('বিদায়') ||
    clean.includes('এসএসসি') ||
    clean.toLowerCase().includes('ssc') ||
    clean.includes('১০মউত্তীর্ণ') ||
    clean.includes('দশমউত্তীর্ণ')
  ) {
    return GRADUATED_CLASS_ID;
  }
  if (clean.includes('৯ম') || clean.includes('নবম')) {
    return classes.find((c) => c.id === 'class_9')?.id || 'class_9';
  }
  if (clean.includes('১০ম') || clean.includes('দশম')) {
    return classes.find((c) => c.id === 'class_10')?.id || 'class_10';
  }
  for (const cls of classes) {
    const cClean = (cls.nameBn || '').trim().replace(/\s+/g, '');
    if (cClean && (clean === cClean || clean.includes(cClean) || cClean.includes(clean))) {
      return cls.id;
    }
  }
  return null;
}

export interface PromotionPlanRow {
  student: Student;
  fromClassId: string;
  fromClassNameBn: string;
  fromRoll: number;
  fromSection: string;
  toClassId: string;
  toClassNameBn: string;
  toRoll: number;
  toSection: string;
  meritPosition: number | null;
  grandTotal: number | null;
  isPassed: boolean;
  graduated: boolean;
  skip: boolean;
}

export function getClassDisplayLabel(classId: string, classes: SchoolClass[]): string {
  if (classId === GRADUATED_CLASS_ID) return GRADUATED_CLASS_LABEL_BN;
  const found = classes.find((c) => c.id === classId);
  return found?.nameBn || classId;
}

export function buildSchoolPromotionPlan(params: {
  students: Student[];
  classes: SchoolClass[];
  sourceYear: string;
  examRecords?: Record<string, any>;
  finalMeritSlips: Record<string, StudentFinalMeritSlip>;
  getCalculatedResultsForClass: (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ) => CalculatedStudentResult[];
}): PromotionPlanRow[] {
  const {
    students,
    classes,
    sourceYear,
    examRecords,
    finalMeritSlips,
    getCalculatedResultsForClass,
  } = params;

  const normSource = normalizeAcademicYearKey(sourceYear) || '২০২৬';
  const sortedClasses = [...classes].sort(
    (a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)
  );
  const deduped = deduplicateStudentsList(students, {
    examRecords,
    finalMeritSlips,
  }).deduped;

  const rawPlan: PromotionPlanRow[] = [];

  for (const cls of sortedClasses) {
    const classStudents = deduped.filter(
      (s) =>
        s.classId === cls.id &&
        (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normSource)
    );
    if (classStudents.length === 0) continue;

    const summaries = computeClassFinalMeritSummaries({
      students: deduped,
      classId: cls.id,
      section: '',
      academicYear: normSource,
      classes: sortedClasses,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });

    const analytics = computeCombinedAnnualAnalyticsForClass({
      students: deduped,
      classId: cls.id,
      section: '',
      academicYear: normSource,
      classes: sortedClasses,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });
    const analyticsMap = new Map(analytics.items.map((a) => [a.student.id, a]));

    const defaultTargetClassId = getNextClassId(cls.id, sortedClasses);

    // Order by merit position first, then previous roll for students without marks
    const ordered = [...summaries].sort((a, b) => {
      const aPos = a.autoMeritPosition ?? 999999;
      const bPos = b.autoMeritPosition ?? 999999;
      if (aPos !== bPos) return aPos - bPos;
      return (Number(a.student.roll) || 0) - (Number(b.student.roll) || 0);
    });

    ordered.forEach((summary, idx) => {
      const s = summary.student;
      const an = analyticsMap.get(s.id);
      const overrideTargetClassId = summary.slip?.nextClassNameBn
        ? resolveClassIdFromLabel(summary.slip.nextClassNameBn, sortedClasses)
        : null;
      const toClassId = overrideTargetClassId || defaultTargetClassId;
      const isGraduated = toClassId === GRADUATED_CLASS_ID;
      const parsedOverrideRoll = summary.slip?.nextRollOverride
        ? parseInt(normalizeBengaliDigits(summary.slip.nextRollOverride), 10)
        : NaN;
      const autoRoll = idx + 1;
      const toRoll =
        Number.isFinite(parsedOverrideRoll) && parsedOverrideRoll > 0
          ? parsedOverrideRoll
          : autoRoll;

      rawPlan.push({
        student: s,
        fromClassId: cls.id,
        fromClassNameBn: cls.nameBn,
        fromRoll: Number(s.roll) || 0,
        fromSection: (s.section || 'ক').trim(),
        toClassId,
        toClassNameBn: getClassDisplayLabel(toClassId, sortedClasses),
        toRoll,
        toSection: (s.section || 'ক').trim(),
        meritPosition: summary.autoMeritPosition,
        grandTotal: summary.grandTotal,
        isPassed: summary.grandTotal !== null ? Boolean(an ? an.isPassed : true) : true,
        graduated: isGraduated,
        skip: false,
      });
    });
  }

  // Ensure sequential collision-free display per target class when auto-ordered
  const targetGroups = new Map<string, PromotionPlanRow[]>();
  for (const row of rawPlan) {
    const bucket = targetGroups.get(row.toClassId) || [];
    bucket.push(row);
    targetGroups.set(row.toClassId, bucket);
  }
  const normalized: PromotionPlanRow[] = [];
  for (const [, rows] of targetGroups.entries()) {
    rows.sort((a, b) => {
      if (a.toRoll !== b.toRoll) return a.toRoll - b.toRoll;
      const aPos = a.meritPosition ?? 999999;
      const bPos = b.meritPosition ?? 999999;
      if (aPos !== bPos) return aPos - bPos;
      return a.fromRoll - b.fromRoll;
    });
    normalized.push(...rows);
  }
  return normalized;
}

export interface BookDistributionRow {
  studentId: string;
  student: Student;
  targetClassId: string;
  targetClassNameBn: string;
  roll: number;
  nameBn: string;
  section: string;
  fatherNameBn: string;
  motherNameBn: string;
  mobile: string;
  fromClassNameBn?: string;
  fromRoll?: number;
  meritPosition?: number | null;
  grandTotal?: number | null;
  graduated?: boolean;
}

export function buildBookDistributionRowsByClass(params: {
  students: Student[];
  classes: SchoolClass[];
  schoolInfo: SchoolInfo;
  targetYear: string;
  sourceYear: string;
  examRecords?: Record<string, any>;
  finalMeritSlips: Record<string, StudentFinalMeritSlip>;
  getCalculatedResultsForClass: (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ) => CalculatedStudentResult[];
}): {
  mode: 'live_target_year' | 'projected_from_source';
  classOrder: Array<{ id: string; nameBn: string; count: number; isGraduated?: boolean }>;
  rowsByClass: Record<string, BookDistributionRow[]>;
} {
  const {
    students,
    classes,
    schoolInfo,
    targetYear,
    sourceYear,
    examRecords,
    finalMeritSlips,
    getCalculatedResultsForClass,
  } = params;

  const normTarget = normalizeAcademicYearKey(targetYear) || '২০২৭';
  const normSource = normalizeAcademicYearKey(sourceYear) || '২০২৬';
  const sortedClasses = [...classes].sort(
    (a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)
  );
  const deduped = deduplicateStudentsList(students, {
    examRecords,
    finalMeritSlips,
  }).deduped;

  const targetStudents = deduped.filter(
    (s) => normalizeAcademicYearKey(s.academicYear || '') === normTarget
  );

  const transition: AcademicSessionTransitionRecord | null | undefined =
    schoolInfo.academicSessionTransition;
  const transitionMap = new Map(
    (transition?.items || []).map((item) => [item.studentId, item])
  );

  const rowsByClass: Record<string, BookDistributionRow[]> = {};
  let mode: 'live_target_year' | 'projected_from_source' = 'projected_from_source';

  if (targetStudents.length > 0) {
    mode = 'live_target_year';
    for (const s of targetStudents) {
      const tr = transitionMap.get(s.id);
      const isGrad = Boolean(tr?.graduated);
      const bucketId = isGrad ? GRADUATED_CLASS_ID : s.classId;
      const mobile =
        (s.guardianPhone || s.fatherPhone || s.motherPhone || '').trim();
      const row: BookDistributionRow = {
        studentId: s.id,
        student: s,
        targetClassId: bucketId,
        targetClassNameBn: getClassDisplayLabel(bucketId, sortedClasses),
        roll: Number(s.roll) || 0,
        nameBn: s.nameBn || '',
        section: (s.section || 'ক').trim(),
        fatherNameBn: (s.fatherNameBn || s.fatherName || '').trim(),
        motherNameBn: (s.motherNameBn || s.motherName || '').trim(),
        mobile,
        fromClassNameBn: tr
          ? getClassDisplayLabel(tr.fromClassId, sortedClasses)
          : undefined,
        fromRoll: tr?.fromRoll,
        meritPosition: tr?.meritPosition ?? null,
        grandTotal: tr?.grandTotal ?? null,
        graduated: isGrad,
      };
      if (!rowsByClass[bucketId]) rowsByClass[bucketId] = [];
      rowsByClass[bucketId].push(row);
    }
  } else {
    const plan = buildSchoolPromotionPlan({
      students: deduped,
      classes: sortedClasses,
      sourceYear: normSource,
      examRecords,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });
    for (const item of plan) {
      const s = item.student;
      const mobile =
        (s.guardianPhone || s.fatherPhone || s.motherPhone || '').trim();
      const row: BookDistributionRow = {
        studentId: s.id,
        student: s,
        targetClassId: item.toClassId,
        targetClassNameBn: item.toClassNameBn,
        roll: item.toRoll,
        nameBn: s.nameBn || '',
        section: item.toSection,
        fatherNameBn: (s.fatherNameBn || s.fatherName || '').trim(),
        motherNameBn: (s.motherNameBn || s.motherName || '').trim(),
        mobile,
        fromClassNameBn: item.fromClassNameBn,
        fromRoll: item.fromRoll,
        meritPosition: item.meritPosition,
        grandTotal: item.grandTotal,
        graduated: item.graduated,
      };
      if (!rowsByClass[item.toClassId]) rowsByClass[item.toClassId] = [];
      rowsByClass[item.toClassId].push(row);
    }
  }

  for (const key of Object.keys(rowsByClass)) {
    rowsByClass[key].sort((a, b) => a.roll - b.roll);
  }

  const classOrder: Array<{
    id: string;
    nameBn: string;
    count: number;
    isGraduated?: boolean;
  }> = [];

  for (const cls of sortedClasses) {
    const count = rowsByClass[cls.id]?.length || 0;
    if (count > 0) {
      classOrder.push({ id: cls.id, nameBn: cls.nameBn, count });
    }
  }
  if ((rowsByClass[GRADUATED_CLASS_ID]?.length || 0) > 0) {
    classOrder.push({
      id: GRADUATED_CLASS_ID,
      nameBn: GRADUATED_CLASS_LABEL_BN,
      count: rowsByClass[GRADUATED_CLASS_ID].length,
      isGraduated: true,
    });
  }

  return { mode, classOrder, rowsByClass };
}

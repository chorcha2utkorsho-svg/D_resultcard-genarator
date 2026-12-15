import type { StudentExamRecord, StudentSubjectMark, Subject } from '../types';

export function parseSyncTimestampMs(iso?: string | null): number {
  if (!iso || typeof iso !== 'string') return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

const BN_YEAR_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function normalizeAcademicYearKey(year?: string | number | null): string {
  if (year === null || year === undefined) return '';
  const trimmed = String(year).trim();
  if (!trimmed) return '';
  return trimmed.replace(/[0-9]/g, (d) => BN_YEAR_DIGITS[parseInt(d, 10)] || d);
}

export function calculateSubjectGrade(
  marks: number | null | undefined,
  fullMarks = 100
): { letterGrade: string; gradePoint: number } {
  if (marks === null || marks === undefined || Number.isNaN(marks)) {
    return { letterGrade: '-', gradePoint: 0 };
  }
  const percentage = fullMarks > 0 ? (marks / fullMarks) * 100 : marks;
  if (percentage >= 80) return { letterGrade: 'A+', gradePoint: 5.0 };
  if (percentage >= 70) return { letterGrade: 'A', gradePoint: 4.0 };
  if (percentage >= 60) return { letterGrade: 'A-', gradePoint: 3.5 };
  if (percentage >= 50) return { letterGrade: 'B', gradePoint: 3.0 };
  if (percentage >= 40) return { letterGrade: 'C', gradePoint: 2.0 };
  if (percentage >= 33) return { letterGrade: 'D', gradePoint: 1.0 };
  return { letterGrade: 'F', gradePoint: 0.0 };
}

export function roundMarkClean(val: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export function computeSubjectMarksSplit(
  examMarks: number | null | undefined,
  monthlyMarks20: number | null | undefined,
  hasMonthly = true
): { calcMarks80: number | null; totalMarks: number | null } {
  if (examMarks === null || examMarks === undefined || examMarks === ('' as unknown as number)) {
    return { calcMarks80: null, totalMarks: null };
  }
  const numExam = Number(examMarks);
  if (!Number.isFinite(numExam)) {
    return { calcMarks80: null, totalMarks: null };
  }
  if (!hasMonthly) {
    const clean = roundMarkClean(numExam);
    return { calcMarks80: clean, totalMarks: clean };
  }
  const calcMarks80 = parseFloat(((numExam * 80) / 100).toFixed(1));
  const numMonthly =
    monthlyMarks20 !== null &&
    monthlyMarks20 !== undefined &&
    monthlyMarks20 !== ('' as unknown as number) &&
    Number.isFinite(Number(monthlyMarks20))
      ? Number(monthlyMarks20)
      : 0;
  const totalMarks = roundMarkClean(calcMarks80 + numMonthly);
  return { calcMarks80, totalMarks };
}

export function normalizeAndComputeSubjectMark(params: {
  subjectId: string;
  examMarks: number | null | undefined;
  monthlyMarks20: number | null | undefined;
  subject?: Pick<Subject, 'fullMarks' | 'hasMonthlyExam'> | null;
  updatedAt?: string;
  updatedBy?: string;
}): StudentSubjectMark {
  const { subjectId, subject, updatedAt, updatedBy } = params;
  const fullMarks =
    subject && typeof subject.fullMarks === 'number' && subject.fullMarks > 0
      ? subject.fullMarks
      : 100;
  const hasMonthly = subject ? subject.hasMonthlyExam !== false : true;

  let examMarks: number | null = null;
  if (params.examMarks !== null && params.examMarks !== undefined && params.examMarks !== ('' as any)) {
    const n = Number(params.examMarks);
    if (Number.isFinite(n)) {
      examMarks = Math.min(fullMarks, Math.max(0, roundMarkClean(n)));
    }
  }

  let monthlyMarks20: number | null = null;
  if (
    hasMonthly &&
    params.monthlyMarks20 !== null &&
    params.monthlyMarks20 !== undefined &&
    params.monthlyMarks20 !== ('' as any)
  ) {
    const n = Number(params.monthlyMarks20);
    if (Number.isFinite(n)) {
      monthlyMarks20 = Math.min(20, Math.max(0, roundMarkClean(n)));
    }
  }

  const { calcMarks80, totalMarks } = computeSubjectMarksSplit(examMarks, monthlyMarks20, hasMonthly);

  const { letterGrade, gradePoint } = calculateSubjectGrade(totalMarks, fullMarks);

  return {
    subjectId,
    examMarks,
    calcMarks80,
    monthlyMarks20,
    totalMarks,
    letterGrade,
    gradePoint,
    ...(updatedAt ? { updatedAt } : {}),
    ...(updatedBy ? { updatedBy } : {}),
  };
}

function hasAnySubjectMarkValue(mark?: Partial<StudentSubjectMark> | null): boolean {
  if (!mark || typeof mark !== 'object') return false;
  return (
    (mark.examMarks !== null && mark.examMarks !== undefined) ||
    (mark.monthlyMarks20 !== null && mark.monthlyMarks20 !== undefined) ||
    (mark.totalMarks !== null && mark.totalMarks !== undefined)
  );
}

/**
 * Merges two subject-mark entries without letting stale snapshots overwrite newer edits.
 */
export function mergeSubjectMark(
  existing?: StudentSubjectMark | null,
  incoming?: StudentSubjectMark | null
): StudentSubjectMark | undefined {
  if (!existing && !incoming) return undefined;
  if (!existing) return incoming || undefined;
  if (!incoming) return existing;

  const exTs = parseSyncTimestampMs(existing.updatedAt);
  const inTs = parseSyncTimestampMs(incoming.updatedAt);

  // If both carry edit timestamps, latest timestamp wins cleanly
  if (exTs > 0 && inTs > 0) {
    return inTs >= exTs ? incoming : existing;
  }

  // If only incoming has an explicit timestamp, incoming is a tracked fresh edit
  if (inTs > 0 && exTs === 0) {
    return incoming;
  }

  // If existing has a timestamp and incoming has none, protect existing from stale untagged syncs
  if (exTs > 0 && inTs === 0) {
    return existing;
  }

  // Legacy fallback (neither has timestamps): never wipe a populated mark with an empty placeholder
  if (hasAnySubjectMarkValue(existing) && !hasAnySubjectMarkValue(incoming)) {
    return existing;
  }

  return incoming;
}

/**
 * Merges two StudentExamRecord objects at subject granularity and metadata granularity.
 * Teacher A editing Bangla and Teacher B editing English for the same student will BOTH be preserved.
 */
export function mergeStudentExamRecord(
  existing?: StudentExamRecord | null,
  incoming?: StudentExamRecord | null
): StudentExamRecord | undefined {
  if (!existing && !incoming) return undefined;
  if (!existing) return incoming || undefined;
  if (!incoming) return existing;

  const exMarks = existing.marks && typeof existing.marks === 'object' ? existing.marks : {};
  const inMarks = incoming.marks && typeof incoming.marks === 'object' ? incoming.marks : {};
  const subjectKeys = new Set<string>([...Object.keys(exMarks), ...Object.keys(inMarks)]);

  const mergedMarks: Record<string, StudentSubjectMark> = {};
  let newestTimestampMs = Math.max(
    parseSyncTimestampMs(existing.updatedAt),
    parseSyncTimestampMs(incoming.updatedAt),
    parseSyncTimestampMs(existing.metaUpdatedAt),
    parseSyncTimestampMs(incoming.metaUpdatedAt)
  );

  for (const subId of subjectKeys) {
    if (!subId) continue;
    const mergedSub = mergeSubjectMark(exMarks[subId], inMarks[subId]);
    if (mergedSub) {
      mergedMarks[subId] = mergedSub;
      const subTs = parseSyncTimestampMs(mergedSub.updatedAt);
      if (subTs > newestTimestampMs) {
        newestTimestampMs = subTs;
      }
    }
  }

  const exMetaTs = parseSyncTimestampMs(existing.metaUpdatedAt);
  const inMetaTs = parseSyncTimestampMs(incoming.metaUpdatedAt);

  let workingDays = existing.workingDays;
  let attendance = existing.attendance;
  let teacherRemarks = existing.teacherRemarks;
  let metaUpdatedAt = existing.metaUpdatedAt;

  const takeIncomingMeta =
    (inMetaTs > 0 && exMetaTs === 0) ||
    (inMetaTs > 0 && inMetaTs >= exMetaTs) ||
    (inMetaTs === 0 &&
      exMetaTs === 0 &&
      (Boolean(incoming.teacherRemarks) ||
        incoming.workingDays !== undefined ||
        incoming.attendance !== undefined));

  if (takeIncomingMeta) {
    if (incoming.workingDays !== undefined) workingDays = incoming.workingDays;
    if (incoming.attendance !== undefined) attendance = incoming.attendance;
    if (incoming.teacherRemarks !== undefined && (inMetaTs > 0 || incoming.teacherRemarks !== '' || !existing.teacherRemarks)) {
      teacherRemarks = incoming.teacherRemarks;
    }
    if (incoming.metaUpdatedAt) {
      metaUpdatedAt = incoming.metaUpdatedAt;
    }
  }

  const updatedAt = newestTimestampMs > 0 ? new Date(newestTimestampMs).toISOString() : incoming.updatedAt || existing.updatedAt;

  return {
    id: incoming.id || existing.id,
    studentId: incoming.studentId || existing.studentId,
    examId: incoming.examId || existing.examId,
    academicYear: incoming.academicYear || existing.academicYear,
    classId: incoming.classId || existing.classId,
    section: incoming.section !== undefined ? incoming.section : existing.section,
    marks: mergedMarks,
    ...(workingDays !== undefined ? { workingDays } : {}),
    ...(attendance !== undefined ? { attendance } : {}),
    teacherRemarks: teacherRemarks ?? '',
    ...(metaUpdatedAt ? { metaUpdatedAt } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    ...(incoming.updatedBy || existing.updatedBy
      ? { updatedBy: incoming.updatedBy || existing.updatedBy }
      : {}),
  };
}

function canonicalizeExamRecordEntry(
  rawKey: string,
  rawRec?: StudentExamRecord | null
): { key: string; rec: StudentExamRecord } | null {
  if (!rawKey || !rawRec || typeof rawRec !== 'object') return null;
  const normYear = normalizeAcademicYearKey(rawRec.academicYear);
  let canonicalKey = rawKey.trim();
  if (rawRec.studentId && rawRec.examId && normYear) {
    canonicalKey = `${rawRec.studentId}_${rawRec.examId}_${normYear}`;
  } else {
    canonicalKey = canonicalKey.replace(/_([0-9]{4})$/, (_, y) => `_${normalizeAcademicYearKey(y)}`);
  }
  const canonicalRec: StudentExamRecord = {
    ...rawRec,
    id: canonicalKey,
    ...(normYear ? { academicYear: normYear } : {}),
  };
  return { key: canonicalKey, rec: canonicalRec };
}

/**
 * Merges two full examRecords maps (`recordId -> StudentExamRecord`) without destructive overwrites,
 * and unifies English/Bengali academic year keys (e.g., `2026` -> `২০২৬`).
 */
export function mergeExamRecordsMaps(
  baseMap?: Record<string, StudentExamRecord> | null,
  incomingMap?: Record<string, StudentExamRecord> | null
): Record<string, StudentExamRecord> {
  const safeBase =
    baseMap && typeof baseMap === 'object' && !Array.isArray(baseMap) ? baseMap : {};
  const safeIncoming =
    incomingMap && typeof incomingMap === 'object' && !Array.isArray(incomingMap)
      ? incomingMap
      : {};

  const result: Record<string, StudentExamRecord> = {};

  const foldMap = (src: Record<string, StudentExamRecord>) => {
    for (const [key, val] of Object.entries(src)) {
      const normalized = canonicalizeExamRecordEntry(key, val);
      if (!normalized) continue;
      const merged = mergeStudentExamRecord(result[normalized.key], normalized.rec);
      if (merged) {
        result[normalized.key] = merged;
      }
    }
  };

  foldMap(safeBase);
  foldMap(safeIncoming);

  return result;
}

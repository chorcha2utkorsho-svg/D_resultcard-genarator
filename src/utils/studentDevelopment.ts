import {
  DailyAttendanceRecord,
  HandwritingGradeStatus,
  StudentDailyTrackingEntry,
  StudentDevelopmentProfile,
  StudentDevelopmentScales,
  StudentHandwritingAssessment,
  StudentTargetAreaKey,
  StudentTargetFlag,
  StudentTrackingEvent,
} from '../types';

export const DEFAULT_DEVELOPMENT_SCALES: StudentDevelopmentScales = {
  lessonPrep: 3,
  handwriting: 3,
  readingLetter: 3,
  homework: 3,
  jadurKagoj: 3,
  focusBehavior: 3,
};

export interface TargetAreaMeta {
  key: StudentTargetAreaKey;
  labelBn: string;
  shortLabelBn: string;
  teacherActionBn: string;
  guardianTipBn: string;
  badgeClass: string;
}

export const TARGET_AREA_META: Record<StudentTargetAreaKey, TargetAreaMeta> = {
  handwriting: {
    key: 'handwriting',
    labelBn: 'হাতের লেখা উন্নয়ন টার্গেট',
    shortLabelBn: 'হাতের লেখা',
    teacherActionBn: 'প্রতি ক্লাসে খাতার ৫ লাইন হাতের লেখা ও বর্ণের গড়ন যাচাই করুন।',
    guardianTipBn: 'বাসায় প্রতিদিন বাংলা ও ইংরেজি ১ পৃষ্ঠা পরিষ্কার হাতের লেখা অনুশীলন করান।',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  reading_letter: {
    key: 'reading_letter',
    labelBn: 'রিডিং ও অক্ষরজ্ঞান দুর্বল টার্গেট',
    shortLabelBn: 'রিডিং/অক্ষরজ্ঞান',
    teacherActionBn: 'প্রতি ক্লাসে ৫ মিনিট আলাদা করে অক্ষর চেনা ও উচ্চস্বরে রিডিং অনুশীলন করান।',
    guardianTipBn: 'বাসায় প্রতিদিন ১০–১৫ মিনিট অক্ষর কার্ড ও পাঠ্যবইয়ের ছোট বাক্য জোরে পড়ান।',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
  },
  lesson_gap: {
    key: 'lesson_gap',
    labelBn: 'দৈনিক পড়া প্রস্তুতি টার্গেট',
    shortLabelBn: 'পড়া বাকি',
    teacherActionBn: 'ক্লাসের শুরুতে মৌখিক ও লিখিত পড়া ধরে ঘাটতি পূরণ নিশ্চিত করুন।',
    guardianTipBn: 'সন্ধ্যার রুটিনে আগামীকালের পাঠ পড়া ও মুখস্থ যাচাই করে খাতায় স্বাক্ষর দিন।',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  homework: {
    key: 'homework',
    labelBn: 'হোমওয়ার্ক নিয়মিতকরণ টার্গেট',
    shortLabelBn: 'হোমওয়ার্ক',
    teacherActionBn: 'প্রতিটি পিরিয়ডে বাড়ির কাজ খাতা পরীক্ষা করে তারিখসহ মন্তব্য লিখুন।',
    guardianTipBn: 'জাদুর কাগজ দেখে প্রতিদিন রাতের আগেই সকল বিষয়ের হোমওয়ার্ক শেষ করতে সহায়তা করুন।',
    badgeClass: 'bg-orange-50 text-orange-900 border-orange-200',
  },
  jadur_kagoj: {
    key: 'jadur_kagoj',
    labelBn: 'জাদুর কাগজ (রুটিন) শৃঙ্খলা ও জমা টার্গেট',
    shortLabelBn: 'জাদুর কাগজ',
    teacherActionBn:
      'প্রতিদিন ক্লাসে যাদুর কাগজ জমা ও ডেটা এন্ট্রির পর ফেরত নেওয়া নিশ্চিত করুন; না আনলে সাথে সাথে "আনেনি ✗" চিহ্নিত করুন।',
    guardianTipBn:
      'প্রতিদিন রাতে স্কুল ব্যাগে অন্যান্য বই-খাতার পাশাপাশি যাদুর কাগজ গুছিয়ে দেওয়া ও স্বাক্ষর নিশ্চিত করুন।',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  focus: {
    key: 'focus',
    labelBn: 'শিষ্টাচার, মনোযোগ ও আচরণ টার্গেট',
    shortLabelBn: 'শিষ্টাচার/আচরণ',
    teacherActionBn: 'ধাক্কা দেওয়া, গালি দেওয়া বা অমনোযোগিতার বিষয়ে নম্রভাবে বুঝিয়ে ইতিবাচক আচরণে উৎসাহিত করুন।',
    guardianTipBn: 'বাসায় সহপাঠীদের প্রতি ভদ্র আচরণ, ভালো কথা বলা ও পর্যাপ্ত ঘুম/শৃঙ্খলার অভ্যাস গড়ুন।',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
};

export const SCALE_AXIS_META: Array<{
  key: keyof StudentDevelopmentScales;
  labelBn: string;
  descBn: string;
}> = [
  { key: 'lessonPrep', labelBn: 'দৈনিক পড়া ও পাঠ প্রস্তুতি', descBn: 'ক্লাসে পড়া বলা ও অংশগ্রহণ' },
  { key: 'handwriting', labelBn: 'হাতের লেখার মান', descBn: 'বর্ণের গড়ন, পরিচ্ছন্নতা ও গতি' },
  { key: 'readingLetter', labelBn: 'রিডিং ও অক্ষরজ্ঞান', descBn: 'অক্ষর চেনা, উচ্চারণ ও সাবলীল পড়া' },
  { key: 'homework', labelBn: 'হোমওয়ার্ক নিয়মানুবর্তিতা', descBn: 'নির্ধারিত বাড়ির কাজ সম্পন্ন করা' },
  {
    key: 'jadurKagoj',
    labelBn: 'জাদুর কাগজ ও রুটিন অনুসরণ',
    descBn: 'প্রতিদিন জমা, সঠিকভাবে পূরণ ও ডেটা এন্ট্রি ফেরত (না আনলে স্কেল কমে)',
  },
  { key: 'focusBehavior', labelBn: 'শিষ্টাচার, মনোযোগ ও আচরণ', descBn: 'ভদ্রতা, সহপাঠীদের প্রতি আচরণ ও শ্রেণি শৃঙ্খলা' },
];

export const SCALE_LEVEL_LABELS: Record<number, string> = {
  1: 'জরুরি সহায়তা',
  2: 'উন্নতি প্রয়োজন',
  3: 'স্বাভাবিক',
  4: 'ভালো',
  5: 'চমৎকার',
};

export function computeReadinessScore(scales?: Partial<StudentDevelopmentScales> | null): number {
  const s = { ...DEFAULT_DEVELOPMENT_SCALES, ...(scales || {}) };
  const total =
    clampScale(s.lessonPrep) +
    clampScale(s.handwriting) +
    clampScale(s.readingLetter ?? DEFAULT_DEVELOPMENT_SCALES.readingLetter) +
    clampScale(s.homework) +
    clampScale(s.jadurKagoj) +
    clampScale(s.focusBehavior);
  return Math.round((total / 30) * 100);
}

export function clampScale(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 3;
  return Math.min(5, Math.max(1, Math.round(n)));
}

export function getActiveTargetsList(
  profile?: StudentDevelopmentProfile | null,
  handwriting?: StudentHandwritingAssessment | null
): StudentTargetFlag[] {
  const map: Partial<Record<StudentTargetAreaKey, StudentTargetFlag>> = {
    ...(profile?.targets || {}),
  };

  // Keep handwriting target mirrored if handwritingAssessments marks below_standard/needs_improvement and not explicitly resolved after
  if (
    handwriting &&
    (handwriting.status === 'below_standard' || handwriting.status === 'needs_improvement')
  ) {
    const existing = map.handwriting;
    const hwTs = Date.parse(handwriting.updatedAt || '0') || 0;
    const resolvedTs = existing?.resolvedAt ? Date.parse(existing.resolvedAt) : 0;
    if (!existing || (!existing.active && hwTs > resolvedTs)) {
      map.handwriting = {
        area: 'handwriting',
        active: true,
        flaggedByIds: [],
        flaggedByNames: handwriting.assessedBy ? [handwriting.assessedBy] : ['শিক্ষক/প্রশাসন'],
        noteBn: handwriting.noteBn || 'হাতের লেখায় বিশেষ অনুশীলন প্রয়োজন',
        flaggedAt: handwriting.updatedAt || new Date().toISOString(),
      };
    }
  }

  return Object.values(map).filter((t): t is StudentTargetFlag => Boolean(t && t.active));
}

export function computeJadurKagojScaleFromStats(params: {
  broughtCount: number;
  completedCount: number;
  missedCount: number;
  consecutiveMissed: number;
  latestWasMissed?: boolean;
}): number {
  const { broughtCount, completedCount, missedCount, consecutiveMissed, latestWasMissed } = params;
  const totalTracked = broughtCount + missedCount;
  if (totalTracked === 0) return 3;

  const compliancePct = Math.round((broughtCount / totalTracked) * 100);

  // Strict daily accountability: missing Jadur Kagoj directly reduces the 5-axis scale
  if (latestWasMissed || consecutiveMissed > 0) {
    if (consecutiveMissed >= 2 || missedCount >= 3 || compliancePct < 50) {
      return 1; // জরুরি সহায়তা
    }
    return 2; // উন্নতি প্রয়োজন (একদিন আনেনি)
  }

  if (missedCount >= 3 && compliancePct < 65) return 1;
  if (missedCount >= 2 && compliancePct < 75) return 2;
  if (missedCount >= 1 && compliancePct < 80) return 2;

  if (missedCount === 0 && broughtCount >= 3 && completedCount >= Math.max(2, broughtCount - 1)) {
    return 5; // চমৎকার নিয়মিততা
  }
  if (compliancePct >= 85 && completedCount >= 1) {
    return 4; // ভালো
  }
  return 3; // স্বাভাবিক
}

export interface StudentCumulativeTrackingStats {
  attendancePresentDays: number;
  attendanceTotalRecordedDays: number;
  jadurKagojBroughtCount: number;
  jadurKagojCompletedCount: number;
  jadurKagojMissedCount: number;
  jadurKagojDataEnteredCount: number;
  jadurKagojConsecutiveMissed: number;
  jadurKagojCompliancePct: number | null;
  jadurKagojMissedDates: string[];
  lessonPassedCount: number;
  lessonMissedCount: number;
  homeworkDoneCount: number;
  homeworkMissedCount: number;
  positivePrepCount: number;
  scales: StudentDevelopmentScales;
  readinessPct: number;
  activeTargets: StudentTargetFlag[];
  handwritingStatus?: HandwritingGradeStatus;
  recentEvents: StudentTrackingEvent[];
}

export function computeStudentCumulativeStats(params: {
  studentId: string;
  studentDailyTrackers: Record<string, StudentDailyTrackingEntry>;
  studentTrackingEvents: StudentTrackingEvent[];
  studentDevelopmentProfiles: Record<string, StudentDevelopmentProfile>;
  attendanceRecords: Record<string, DailyAttendanceRecord>;
  handwritingAssessments: Record<string, StudentHandwritingAssessment>;
}): StudentCumulativeTrackingStats {
  const {
    studentId,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    attendanceRecords,
    handwritingAssessments,
  } = params;

  let attendancePresentDays = 0;
  let attendanceTotalRecordedDays = 0;
  const seenAttDates = new Set<string>();
  Object.values(attendanceRecords || {}).forEach((rec) => {
    if (!rec || !rec.date || !rec.records) return;
    const entry = rec.records[studentId];
    if (!entry) return;
    if (seenAttDates.has(rec.date)) return;
    seenAttDates.add(rec.date);
    attendanceTotalRecordedDays += 1;
    if (entry.status === 'present' || entry.status === 'late') {
      attendancePresentDays += 1;
    }
  });

  const broughtDates = new Set<string>();
  const completedDates = new Set<string>();
  const missedDates = new Set<string>();
  const dataEnteredDates = new Set<string>();
  const jadurTimeline: Array<{ date: string; state: 'brought' | 'missed' }> = [];
  let lessonPassedCount = 0;
  let lessonMissedCount = 0;
  let homeworkDoneCount = 0;
  let homeworkMissedCount = 0;
  let positivePrepCount = 0;

  Object.values(studentDailyTrackers || {}).forEach((entry) => {
    if (!entry || entry.studentId !== studentId) return;
    if (entry.jadurKagojBrought) {
      broughtDates.add(entry.date);
      jadurTimeline.push({ date: entry.date, state: 'brought' });
    } else if (entry.jadurKagojMissed) {
      missedDates.add(entry.date);
      jadurTimeline.push({ date: entry.date, state: 'missed' });
    }
    if (entry.jadurKagojCompleted) completedDates.add(entry.date);
    if (entry.jadurKagojDataEntered) dataEnteredDates.add(entry.date);
    if (entry.lessonStatus === 'passed') lessonPassedCount += 1;
    if (entry.lessonStatus === 'missed') lessonMissedCount += 1;
    if (entry.homeworkStatus === 'done') homeworkDoneCount += 1;
    if (entry.homeworkStatus === 'missed') homeworkMissedCount += 1;
    if (entry.positivePrep) positivePrepCount += 1;
  });

  jadurTimeline.sort((a, b) => b.date.localeCompare(a.date));
  let jadurKagojConsecutiveMissed = 0;
  for (const row of jadurTimeline) {
    if (row.state === 'missed') {
      jadurKagojConsecutiveMissed += 1;
    } else {
      break;
    }
  }
  const jadurKagojMissedDates = Array.from(missedDates).sort((a, b) => b.localeCompare(a));
  const totalJadurTracked = broughtDates.size + missedDates.size;
  const jadurKagojCompliancePct =
    totalJadurTracked > 0 ? Math.round((broughtDates.size / totalJadurTracked) * 100) : null;

  const recentEvents = (studentTrackingEvents || [])
    .filter((ev) => ev && ev.studentId === studentId)
    .sort((a, b) => Date.parse(b.createdAt || '0') - Date.parse(a.createdAt || '0'));

  const profile = studentDevelopmentProfiles?.[studentId] || null;
  const hw = handwritingAssessments?.[studentId] || null;
  const scales: StudentDevelopmentScales = {
    ...DEFAULT_DEVELOPMENT_SCALES,
    ...(profile?.scales || {}),
  };

  if (profile && typeof profile.positiveHighlightCount === 'number') {
    positivePrepCount = Math.max(positivePrepCount, profile.positiveHighlightCount);
  }

  return {
    attendancePresentDays,
    attendanceTotalRecordedDays,
    jadurKagojBroughtCount: broughtDates.size,
    jadurKagojCompletedCount: completedDates.size,
    jadurKagojMissedCount: missedDates.size,
    jadurKagojDataEnteredCount: dataEnteredDates.size,
    jadurKagojConsecutiveMissed,
    jadurKagojCompliancePct,
    jadurKagojMissedDates,
    lessonPassedCount,
    lessonMissedCount,
    homeworkDoneCount,
    homeworkMissedCount,
    positivePrepCount,
    scales,
    readinessPct: computeReadinessScore(scales),
    activeTargets: getActiveTargetsList(profile, hw),
    handwritingStatus: hw?.status,
    recentEvents,
  };
}

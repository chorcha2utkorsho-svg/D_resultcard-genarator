import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Edit2,
  FileText,
  Filter,
  MessageCircle,
  MessageSquare,
  PenTool,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  WifiOff,
  X,
  XCircle,
  Eye,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import {
  AttendanceStatus,
  DailyClassDiaryEntry,
  DailyClassDiarySubjectEntry,
  HandwritingGradeStatus,
  Student,
  StudentDevelopmentScales,
  StudentTargetAreaKey,
} from '../types';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import {
  DEFAULT_DEVELOPMENT_SCALES,
  SCALE_AXIS_META,
  SCALE_LEVEL_LABELS,
  TARGET_AREA_META,
  computeJadurKagojScaleFromStats,
  computeReadinessScore,
  computeStudentCumulativeStats,
} from '../utils/studentDevelopment';
import {
  createDeviceSmsUrl,
  createWhatsAppUrl,
  generateUnpreparedLessonSMS,
  isValidBDMobile,
} from '../utils/smsHelper';

interface TeacherStudentDevelopmentHubProps {
  teacherId?: string;
  teacherNameBn: string;
  assignedClassIds?: string[];
  isDualRole?: boolean;
  readOnly?: boolean;
}

type HubWorkMode =
  | 'daily_checklist'
  | 'daily_diary'
  | 'attendance_jadur'
  | 'evaluation_no_attendance';
type HubFilterKey =
  | 'all'
  | 'targeted'
  | 'lesson_missed'
  | 'behavior_alert'
  | 'reading_letter'
  | 'jadur_missed'
  | 'jadur_pending'
  | 'handwriting_target'
  | 'positive_prep';

const ATTENDANCE_BUTTONS: Array<{
  status: AttendanceStatus;
  label: string;
  activeClass: string;
}> = [
  {
    status: 'present',
    label: 'উপস্থিত',
    activeClass: 'bg-emerald-700 text-white border-emerald-700',
  },
  {
    status: 'absent',
    label: 'অনুপস্থিত',
    activeClass: 'bg-rose-700 text-white border-rose-700',
  },
  {
    status: 'late',
    label: 'বিলম্ব',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    status: 'leave',
    label: 'ছুটি',
    activeClass: 'bg-slate-700 text-white border-slate-700',
  },
];

const StudentAvatarThumb: React.FC<{ student: Student; sizeClass?: string }> = ({
  student,
  sizeClass = 'w-11 h-11',
}) => {
  const [failed, setFailed] = useState(false);
  const initial = (student.nameBn || 'শ').trim().slice(0, 1);
  return (
    <div
      className={`${sizeClass} rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0`}
    >
      {student.avatarUrl && !failed ? (
        <img
          src={student.avatarUrl}
          alt={student.nameBn}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="font-bold text-sm text-slate-700 select-none">{initial}</span>
      )}
    </div>
  );
};

export const TeacherStudentDevelopmentHub: React.FC<TeacherStudentDevelopmentHubProps> = ({
  teacherId,
  teacherNameBn,
  assignedClassIds = [],
  isDualRole = false,
  readOnly = false,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    selectedYear,
    attendanceRecords,
    getDailyAttendance,
    saveDailyAttendance,
    handwritingAssessments,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    updateStudentDailyTracking,
    updateStudentDevelopmentScales,
    toggleStudentTargetFlag,
    dailyDiaries,
    saveDailyClassDiary,
    deleteDailyClassDiary,
    cloudUser,
    cloudSyncError,
    pullLatestCloudDailyDiaries,
    pullLatestCloudStudentDailyTrackers,
  } = useSchool();

  const todayIso = getDhakaTodayIso();

  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)),
    [classes]
  );

  const defaultClassId = useMemo(() => {
    if (assignedClassIds.length > 0) {
      const assignedMatch = sortedClasses.find((c) => assignedClassIds.includes(c.id));
      if (assignedMatch) return assignedMatch.id;
    }
    const populated = sortedClasses.find((c) =>
      students.some((s) => s.classId === c.id)
    );
    return populated?.id || sortedClasses[0]?.id || 'class_4';
  }, [assignedClassIds, sortedClasses, students]);

  const [activeClassId, setActiveClassId] = useState<string>(defaultClassId);
  const [activeSection, setActiveSection] = useState<string>('all');
  const [activeDate, setActiveDate] = useState<string>(todayIso);
  const [activeSubject, setActiveSubject] = useState<string>('');
  const [workMode, setWorkMode] = useState<HubWorkMode>('daily_checklist');
  const [filterKey, setFilterKey] = useState<HubFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [busyStudentKey, setBusyStudentKey] = useState<string | null>(null);

  // Local Attendance Draft for Selected Class + Section + Date
  const [attendanceDraft, setAttendanceDraft] = useState<
    Record<string, { status: AttendanceStatus; remarks?: string }>
  >({});
  const [attendanceDirty, setAttendanceDirty] = useState(false);

  // Quick Note draft per student
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Daily Class Diary (প্রতিদিনের ডাইরী) editor state
  const [diarySubjectsDraft, setDiarySubjectsDraft] = useState<DailyClassDiarySubjectEntry[]>([]);
  const [diaryGeneralNote, setDiaryGeneralNote] = useState<string>('');
  const [isSavingDiary, setIsSavingDiary] = useState<boolean>(false);
  const [deletingDiaryId, setDeletingDiaryId] = useState<string | null>(null);

  // Individual 360° Student Scaling & Target Drawer state
  const [inspectedStudentId, setInspectedStudentId] = useState<string | null>(null);
  const [scaleDraft, setScaleDraft] = useState<StudentDevelopmentScales>(DEFAULT_DEVELOPMENT_SCALES);
  const [goalNoteDraft, setGoalNoteDraft] = useState<string>('');
  const [targetNoteInput, setTargetNoteInput] = useState<string>('');
  const [isSavingScales, setIsSavingScales] = useState(false);

  // Inline quick 1–5 scale strip & behavior preset picker (no modal needed)
  const [expandedScaleStudentId, setExpandedScaleStudentId] = useState<string | null>(null);
  const [behaviorPickerStudentId, setBehaviorPickerStudentId] = useState<string | null>(null);

  // Instant guardian communication modal for unprepared lessons & honest sync warning
  const [lastCloudSyncIssue, setLastCloudSyncIssue] = useState<string | null>(null);
  const [missedAlertDraft, setMissedAlertDraft] = useState<{
    student: Student;
    phone: string;
    message: string;
    cloudSynced: boolean;
    syncError?: string;
    subjectName?: string;
    date: string;
  } | null>(null);
  const [copiedMissedMsg, setCopiedMissedMsg] = useState(false);

  useEffect(() => {
    if (!sortedClasses.some((c) => c.id === activeClassId) && defaultClassId) {
      setActiveClassId(defaultClassId);
    }
  }, [sortedClasses, activeClassId, defaultClassId]);

  const activeClassObj = useMemo(
    () => sortedClasses.find((c) => c.id === activeClassId) || null,
    [sortedClasses, activeClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClassId)
        .filter((s) => activeSection === 'all' || (s.section || 'ক') === activeSection)
        .sort((a, b) => Number(a.roll) - Number(b.roll)),
    [students, activeClassId, activeSection]
  );

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    students
      .filter((s) => s.classId === activeClassId)
      .forEach((s) => set.add(s.section || 'ক'));
    return Array.from(set).sort();
  }, [students, activeClassId]);

  // Sync Attendance draft from central records whenever class/section/date changes
  const persistedAttendanceRecord = useMemo(() => {
    if (activeSection !== 'all') {
      return getDailyAttendance(activeClassId, activeSection, activeDate);
    }
    return (
      getDailyAttendance(activeClassId, 'all', activeDate) ||
      getDailyAttendance(activeClassId, 'ক', activeDate)
    );
  }, [getDailyAttendance, activeClassId, activeSection, activeDate, attendanceRecords]);

  useEffect(() => {
    const nextDraft: Record<string, { status: AttendanceStatus; remarks?: string }> = {};
    for (const std of classStudents) {
      const sectionKey = activeSection === 'all' ? std.section || 'ক' : activeSection;
      const recForSec =
        persistedAttendanceRecord || getDailyAttendance(activeClassId, sectionKey, activeDate);
      const entry = recForSec?.records?.[std.id];
      if (entry) {
        nextDraft[std.id] = entry;
      }
    }
    setAttendanceDraft(nextDraft);
    setAttendanceDirty(false);
  }, [activeClassId, activeSection, activeDate, classStudents.length, persistedAttendanceRecord]);

  // Pull latest cloud daily diaries & trackers when signed in or class changes
  useEffect(() => {
    if (!cloudUser?.emailVerified) return;
    void pullLatestCloudDailyDiaries(cloudUser, activeClassId);
    void pullLatestCloudStudentDailyTrackers(cloudUser);
  }, [
    cloudUser?.uid,
    cloudUser?.emailVerified,
    activeClassId,
    pullLatestCloudDailyDiaries,
    pullLatestCloudStudentDailyTrackers,
  ]);

  const activeDiaryKey = `${activeDate}__${activeClassId}__${activeSection || 'all'}`;
  const existingDiaryForSelection = dailyDiaries[activeDiaryKey] || null;

  useEffect(() => {
    if (existingDiaryForSelection) {
      setDiarySubjectsDraft(
        (existingDiaryForSelection.subjects || []).map((s) => ({
          subjectId: s.subjectId,
          subjectNameBn: s.subjectNameBn,
          classWorkBn: s.classWorkBn || '',
          homeWorkBn: s.homeWorkBn || '',
          lessonNoteBn: s.lessonNoteBn || '',
        }))
      );
      setDiaryGeneralNote(existingDiaryForSelection.generalNoteBn || '');
    } else {
      const defaults = (activeClassObj?.defaultSubjects || []).map((sub) => ({
        subjectId: sub.id,
        subjectNameBn: sub.nameBn,
        classWorkBn: '',
        homeWorkBn: '',
        lessonNoteBn: '',
      }));
      setDiarySubjectsDraft(
        defaults.length > 0
          ? defaults
          : [
              {
                subjectId: 'general',
                subjectNameBn: 'বাংলা',
                classWorkBn: '',
                homeWorkBn: '',
                lessonNoteBn: '',
              },
            ]
      );
      setDiaryGeneralNote('');
    }
  }, [activeDiaryKey, existingDiaryForSelection, activeClassObj]);

  const classDiaryHistory = useMemo(() => {
    return Object.values(dailyDiaries || {})
      .filter((d) => d && d.classId === activeClassId)
      .filter(
        (d) =>
          activeSection === 'all' ||
          !d.section ||
          d.section === 'all' ||
          d.section === activeSection
      )
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
      );
  }, [dailyDiaries, activeClassId, activeSection]);

  const studentStatsMap = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof computeStudentCumulativeStats>
    >();
    for (const std of classStudents) {
      map.set(
        std.id,
        computeStudentCumulativeStats({
          studentId: std.id,
          studentDailyTrackers,
          studentTrackingEvents,
          studentDevelopmentProfiles,
          attendanceRecords,
          handwritingAssessments,
        })
      );
    }
    return map;
  }, [
    classStudents,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    attendanceRecords,
    handwritingAssessments,
  ]);

  const classDailySummary = useMemo(() => {
    let attMarked = 0;
    let presentCount = 0;
    let jadurBroughtToday = 0;
    let jadurCompletedToday = 0;
    let jadurMissedToday = 0;
    let jadurReturnedToday = 0;
    let lessonMissedToday = 0;
    let positivePrepToday = 0;
    let targetedStudentsCount = 0;
    let behaviorTargetCount = 0;
    let readingLetterTargetCount = 0;

    for (const std of classStudents) {
      const attStatus = attendanceDraft[std.id]?.status;
      if (attStatus) {
        attMarked += 1;
        if (attStatus === 'present' || attStatus === 'late') presentCount += 1;
      }
      const daily = studentDailyTrackers[`${activeDate}__${std.id}`];
      if (daily?.jadurKagojBrought) jadurBroughtToday += 1;
      if (daily?.jadurKagojCompleted) jadurCompletedToday += 1;
      if (daily?.jadurKagojMissed && !daily?.jadurKagojBrought) jadurMissedToday += 1;
      if (daily?.jadurKagojDataEntered) jadurReturnedToday += 1;
      if (daily?.lessonStatus === 'missed') lessonMissedToday += 1;
      if (daily?.positivePrep) positivePrepToday += 1;
      const stats = studentStatsMap.get(std.id);
      if (stats && stats.activeTargets.length > 0) targetedStudentsCount += 1;
      if (stats && stats.activeTargets.some((t) => t.area === 'focus')) behaviorTargetCount += 1;
      if (stats && stats.activeTargets.some((t) => t.area === 'reading_letter')) {
        readingLetterTargetCount += 1;
      }
    }

    return {
      total: classStudents.length,
      attMarked,
      presentCount,
      jadurBroughtToday,
      jadurCompletedToday,
      jadurMissedToday,
      jadurReturnedToday,
      lessonMissedToday,
      positivePrepToday,
      targetedStudentsCount,
      behaviorTargetCount,
      readingLetterTargetCount,
    };
  }, [classStudents, attendanceDraft, studentDailyTrackers, activeDate, studentStatsMap]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classStudents.filter((std) => {
      if (
        q &&
        !std.nameBn.toLowerCase().includes(q) &&
        !String(std.roll).includes(q)
      ) {
        return false;
      }
      const daily = studentDailyTrackers[`${activeDate}__${std.id}`];
      const stats = studentStatsMap.get(std.id);
      if (filterKey === 'targeted') return Boolean(stats && stats.activeTargets.length > 0);
      if (filterKey === 'lesson_missed') return daily?.lessonStatus === 'missed';
      if (filterKey === 'behavior_alert') {
        return Boolean(stats?.activeTargets.some((t) => t.area === 'focus'));
      }
      if (filterKey === 'reading_letter') {
        return Boolean(stats?.activeTargets.some((t) => t.area === 'reading_letter'));
      }
      if (filterKey === 'jadur_missed') {
        return Boolean((daily?.jadurKagojMissed && !daily?.jadurKagojBrought) || (stats && stats.jadurKagojMissedCount > 0));
      }
      if (filterKey === 'jadur_pending') {
        return !daily?.jadurKagojBrought || !daily?.jadurKagojCompleted;
      }
      if (filterKey === 'handwriting_target') {
        return Boolean(
          stats?.activeTargets.some((t) => t.area === 'handwriting') ||
            stats?.handwritingStatus === 'below_standard' ||
            stats?.handwritingStatus === 'needs_improvement'
        );
      }
      if (filterKey === 'positive_prep') return Boolean(daily?.positivePrep);
      return true;
    });
  }, [classStudents, searchQuery, filterKey, studentDailyTrackers, activeDate, studentStatsMap]);

  const showFeedback = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => {
      setActionFeedback((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  const handleSetAttendanceStatus = (studentId: string, status: AttendanceStatus) => {
    setAttendanceDraft((prev) => ({
      ...prev,
      [studentId]: { ...prev[studentId], status },
    }));
    setAttendanceDirty(true);
  };

  const handleMarkAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; remarks?: string }> = {
      ...attendanceDraft,
    };
    for (const std of classStudents) {
      if (!next[std.id]?.status) {
        next[std.id] = { status: 'present' };
      }
    }
    setAttendanceDraft(next);
    setAttendanceDirty(true);
  };

  const handleSaveClassAttendance = () => {
    if (classStudents.length === 0) return;
    if (activeSection !== 'all') {
      saveDailyAttendance(activeClassId, activeSection, activeDate, selectedYear, attendanceDraft);
    } else {
      // Group by student section so Section-wise AttendanceView stays 100% compatible
      const bySection = new Map<string, Record<string, { status: AttendanceStatus; remarks?: string }>>();
      for (const std of classStudents) {
        const sec = std.section || 'ক';
        if (!bySection.has(sec)) bySection.set(sec, {});
        if (attendanceDraft[std.id]) {
          bySection.get(sec)![std.id] = attendanceDraft[std.id];
        }
      }
      if (bySection.size === 0) {
        saveDailyAttendance(activeClassId, 'ক', activeDate, selectedYear, attendanceDraft);
      } else {
        bySection.forEach((recordsMap, sec) => {
          saveDailyAttendance(activeClassId, sec, activeDate, selectedYear, recordsMap);
        });
      }
    }
    setAttendanceDirty(false);
    showFeedback(
      `${activeClassObj?.nameBn || activeClassId}-এর ${activeDate} তারিখের শ্রেণি হাজিরা সফলভাবে সংরক্ষিত হয়েছে।`
    );
  };

  const handleJadurButton = async (
    std: Student,
    field: 'brought' | 'completed' | 'missed' | 'returned'
  ) => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const nowIso = new Date().toISOString();
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_${field}`);
    try {
      if (field === 'missed') {
        const nextMissed = !current?.jadurKagojMissed;
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: std.section || 'ক',
          patch: nextMissed
            ? {
                jadurKagojMissed: true,
                jadurKagojBrought: false,
                jadurKagojCompleted: false,
                jadurKagojDataEntered: false,
              }
            : {
                jadurKagojMissed: false,
              },
          eventType: nextMissed ? 'jadur_kagoj_missed' : undefined,
          eventSummaryBn: nextMissed
            ? 'যাদুর কাগজ স্কুলে আনেনি / জমা দেয়নি (জবাবদিহিতা টার্গেট ও স্কেল হ্রাস)'
            : undefined,
          teacherId,
          teacherNameBn,
          subjectNameBn: activeSubject || undefined,
          noteBn: noteText,
        });
        showFeedback(
          nextMissed
            ? `${std.nameBn}: যাদুর কাগজ আনেনি ✗ রেকর্ড হয়েছে — ৫-মাত্রিক স্কেল স্বয়ংক্রিয়ভাবে কমেছে এবং প্রিন্সিপাল ও অভিভাবককে সতর্কবার্তা পাঠানো হয়েছে।`
            : `${std.nameBn}: যাদুর কাগজ না আনার চিহ্ন সরানো হয়েছে।`
        );
        return;
      }

      if (field === 'returned') {
        const nextReturned = !current?.jadurKagojDataEntered;
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: std.section || 'ক',
          patch: nextReturned
            ? {
                jadurKagojBrought: true,
                jadurKagojMissed: false,
                jadurKagojDataEntered: true,
                jadurKagojDataEnteredBy: teacherNameBn,
                jadurKagojDataEnteredAt: nowIso,
              }
            : {
                jadurKagojDataEntered: false,
              },
          eventType: nextReturned ? 'jadur_kagoj_returned' : undefined,
          eventSummaryBn: nextReturned
            ? 'ডেটা এন্ট্রি টিম এন্ট্রি সম্পন্ন করে যাদুর কাগজ ক্লাসে ফেরত দিয়েছে ✓'
            : undefined,
          teacherId,
          teacherNameBn,
          subjectNameBn: activeSubject || undefined,
          noteBn: noteText,
        });
        showFeedback(
          nextReturned
            ? `${std.nameBn}: ডেটা এন্ট্রি সম্পন্ন করে যাদুর কাগজ ক্লাসে ফেরত দেওয়া হয়েছে ✓`
            : `${std.nameBn}: ডেটা এন্ট্রি ফেরত অবস্থা বাতিল করা হয়েছে`
        );
        return;
      }

      const nextVal = field === 'brought' ? !current?.jadurKagojBrought : !current?.jadurKagojCompleted;
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch:
          field === 'brought'
            ? {
                jadurKagojBrought: nextVal,
                ...(nextVal ? { jadurKagojMissed: false } : {}),
              }
            : {
                jadurKagojCompleted: nextVal,
                ...(nextVal ? { jadurKagojBrought: true, jadurKagojMissed: false } : {}),
              },
        eventType: nextVal
          ? field === 'brought'
            ? 'jadur_kagoj_brought'
            : 'jadur_kagoj_completed'
          : undefined,
        eventSummaryBn: nextVal
          ? field === 'brought'
            ? 'যাদুর কাগজ (ব্যক্তিগত রুটিন) শ্রেণিতে জমা দিয়েছে'
            : 'যাদুর কাগজ সঠিকভাবে পূরণ ও ব্যবহার করেছে'
          : undefined,
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
      });
      showFeedback(
        `${std.nameBn}: ${
          field === 'brought'
            ? nextVal
              ? 'যাদুর কাগজ জমা দিয়েছে ইভেন্ট কাউন্ট হয়েছে ✓'
              : 'যাদুর কাগজ আনা অবস্থা বাতিল করা হয়েছে'
            : nextVal
            ? 'যাদুর কাগজ সঠিকভাবে পূরণ করেছে ইভেন্ট কাউন্ট হয়েছে ✓'
            : 'যাদুর কাগজ পূরণ অবস্থা বাতিল করা হয়েছে'
        }`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleBatchReturnBroughtJadur = async () => {
    const targets = classStudents.filter((std) => {
      const d = studentDailyTrackers[`${activeDate}__${std.id}`];
      return Boolean(d?.jadurKagojBrought && !d?.jadurKagojDataEntered);
    });
    if (targets.length === 0) {
      showFeedback('আজ আনা যাদুর কাগজগুলোর মধ্যে ফেরতের বাকি কেউ নেই।');
      return;
    }
    setBusyStudentKey('batch_return');
    const nowIso = new Date().toISOString();
    try {
      for (const std of targets) {
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: std.section || 'ক',
          patch: {
            jadurKagojDataEntered: true,
            jadurKagojDataEnteredBy: teacherNameBn,
            jadurKagojDataEnteredAt: nowIso,
          },
          eventType: 'jadur_kagoj_returned',
          eventSummaryBn: 'ডেটা এন্ট্রি টিম এন্ট্রি সম্পন্ন করে যাদুর কাগজ ক্লাসে ফেরত দিয়েছে ✓',
          teacherId,
          teacherNameBn,
        });
      }
      showFeedback(
        `${toBengaliNumber(targets.length)} জন শিক্ষার্থীর যাদুর কাগজ ডেটা এন্ট্রি শেষে ক্লাসে ফেরত হিসেবে সংরক্ষিত হয়েছে ✓`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleBatchMarkPresentWithoutJadurAsMissed = async () => {
    const targets = classStudents.filter((std) => {
      const att = attendanceDraft[std.id]?.status;
      const isPresent = att === 'present' || att === 'late';
      if (!isPresent) return false;
      const d = studentDailyTrackers[`${activeDate}__${std.id}`];
      return !d?.jadurKagojBrought && !d?.jadurKagojMissed;
    });
    if (targets.length === 0) {
      showFeedback('উপস্থিত শিক্ষার্থীদের মধ্যে যাদুর কাগজ জমা না দেওয়া কেউ বাকি নেই।');
      return;
    }
    setBusyStudentKey('batch_missed');
    try {
      for (const std of targets) {
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: std.section || 'ক',
          patch: {
            jadurKagojMissed: true,
            jadurKagojBrought: false,
            jadurKagojCompleted: false,
            jadurKagojDataEntered: false,
          },
          eventType: 'jadur_kagoj_missed',
          eventSummaryBn: 'উপস্থিত থাকা সত্ত্বেও যাদুর কাগজ জমা দেয়নি (৫-মাত্রিক স্কেল হ্রাস ও টার্গেট সক্রিয়)',
          teacherId,
          teacherNameBn,
        });
      }
      showFeedback(
        `উপস্থিত কিন্তু যাদুর কাগজ জমা না দেওয়া ${toBengaliNumber(targets.length)} জনকে 'আনেনি ✗' হিসেবে রেকর্ড করা হয়েছে।`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const openMissedGuardianAlert = (
    std: Student,
    opts: {
      cloudSynced: boolean;
      syncError?: string;
      noteText?: string;
      subjectName?: string;
      dateStr?: string;
    }
  ) => {
    const classObj = sortedClasses.find((c) => c.id === std.classId);
    const defaultPhone = std.guardianPhone || std.fatherPhone || std.motherPhone || '';
    const dateVal = opts.dateStr || activeDate;
    const subjVal = opts.subjectName ?? (activeSubject || undefined);
    const msg = generateUnpreparedLessonSMS({
      studentName: std.nameBn,
      roll: std.roll,
      className: classObj?.nameBn || std.classId,
      date: dateVal,
      subjectName: subjVal,
      teacherName: teacherNameBn || 'শ্রেণি শিক্ষক',
      note: opts.noteText,
      schoolName: schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
    });
    setCopiedMissedMsg(false);
    setMissedAlertDraft({
      student: std,
      phone: defaultPhone,
      message: msg,
      cloudSynced: opts.cloudSynced,
      syncError: opts.syncError,
      subjectName: subjVal,
      date: dateVal,
    });
  };

  const handleLessonStatus = async (std: Student, status: 'passed' | 'missed') => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const toggledOff = current?.lessonStatus === status;
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_lesson`);
    try {
      const syncRes = await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          lessonStatus: toggledOff ? undefined : status,
        },
        eventType: toggledOff
          ? undefined
          : status === 'passed'
          ? 'lesson_passed'
          : 'lesson_missed',
        eventSummaryBn: toggledOff
          ? undefined
          : status === 'passed'
          ? `${activeSubject ? `${activeSubject} · ` : ''}শ্রেণির পড়া সঠিকভাবে বলেছে`
          : `${activeSubject ? `${activeSubject} · ` : ''}আজকের নির্ধারিত পড়া পারেনি (টার্গেট যুক্ত)`,
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
        autoTarget: !toggledOff && status === 'missed' ? 'lesson_gap' : null,
        autoResolveTarget: !toggledOff && status === 'passed' ? 'lesson_gap' : null,
      });
      if (syncRes.cloudSynced) {
        setLastCloudSyncIssue(null);
      } else if (syncRes.error) {
        setLastCloudSyncIssue(syncRes.error);
      }
      if (!toggledOff) {
        if (status === 'missed') {
          showFeedback(
            syncRes.cloudSynced
              ? `${std.nameBn}: পড়া পারেনি রেকর্ড ও ক্লাউডে (প্রিন্সিপাল/অভিভাবক পোর্টাল) লাইভ সিঙ্ক হয়েছে ✓`
              : `${std.nameBn}: লোকাল ডিভাইসে সংরক্ষিত — তবে ক্লাউডে সিঙ্ক হয়নি (${syncRes.error || 'Google সাইন ইন যাচাই করুন'})`
          );
          openMissedGuardianAlert(std, {
            cloudSynced: syncRes.cloudSynced,
            syncError: syncRes.error,
            noteText,
          });
        } else {
          showFeedback(
            syncRes.cloudSynced
              ? `${std.nameBn}: পড়া পেরেছে রেকর্ড ও ক্লাউডে সিঙ্ক হয়েছে ✓`
              : `${std.nameBn}: পড়া পেরেছে লোকালভাবে সংরক্ষিত (ক্লাউডে সিঙ্ক হয়নি)`
          );
        }
      }
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleHomeworkStatus = async (std: Student, status: 'done' | 'missed') => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const toggledOff = current?.homeworkStatus === status;
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_hw_work`);
    try {
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          homeworkStatus: toggledOff ? undefined : status,
        },
        eventType: toggledOff
          ? undefined
          : status === 'done'
          ? 'homework_done'
          : 'homework_missed',
        eventSummaryBn: toggledOff
          ? undefined
          : status === 'done'
          ? `${activeSubject ? `${activeSubject} · ` : ''}হোমওয়ার্ক সম্পন্ন করেছে`
          : `${activeSubject ? `${activeSubject} · ` : ''}হোমওয়ার্ক করে আনেনি`,
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
        autoTarget: !toggledOff && status === 'missed' ? 'homework' : null,
        autoResolveTarget: !toggledOff && status === 'done' ? 'homework' : null,
      });
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleHandwritingQuickFlag = async (
    std: Student,
    hwStatus: HandwritingGradeStatus
  ) => {
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    const isTarget = hwStatus === 'below_standard' || hwStatus === 'needs_improvement';
    setBusyStudentKey(`${std.id}_handwriting`);
    try {
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          handwritingStatus: hwStatus,
        },
        eventType: isTarget ? 'handwriting_flagged' : 'handwriting_improved',
        eventSummaryBn: isTarget
          ? 'হাতের লেখার মান উন্নয়নের জন্য টার্গেট চিহ্নিত হয়েছে'
          : 'হাতের লেখা মানসম্মত / উন্নতি নিশ্চিত হয়েছে ✓',
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
        syncHandwriting: hwStatus,
        autoTarget: isTarget ? 'handwriting' : null,
        autoResolveTarget: !isTarget ? 'handwriting' : null,
      });
      showFeedback(
        isTarget
          ? `${std.nameBn}-কে হাতের লেখা উন্নয়ন টার্গেটে চিহ্নিত করা হয়েছে — প্রিন্সিপাল ও অন্য শিক্ষকেরাও দেখতে পাবেন।`
          : `${std.nameBn}: হাতের লেখা মানসম্মত হিসেবে সংরক্ষিত হয়েছে ✓`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handlePositivePrepToggle = async (std: Student) => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const nextVal = !current?.positivePrep;
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_positive`);
    try {
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          positivePrep: nextVal,
        },
        eventType: nextVal ? 'positive_prep' : undefined,
        eventSummaryBn: nextVal
          ? `${activeSubject ? `${activeSubject} · ` : ''}চমৎকার শ্রেণি প্রস্তুতি (প্রশংসিত ★)`
          : undefined,
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
      });
      if (nextVal) {
        showFeedback(
          `${std.nameBn}-এর "প্রস্তুতি ভালো ★" প্রশংসা প্রিন্সিপাল ও অভিভাবক ড্যাশবোর্ডে যুক্ত হয়েছে।`
        );
      }
    } finally {
      setBusyStudentKey(null);
    }
  };

  // ==================== 4-POINT DAILY CLASSROOM CHECKLIST HANDLERS (Always Active for Teachers) ====================
  const handleHandwritingHomeworkChecklist = async (std: Student, submitted: boolean) => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const toggledOff = current?.handwritingHomeworkSubmitted === submitted;
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_hw_submit`);
    try {
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          handwritingHomeworkSubmitted: toggledOff ? undefined : submitted,
          homeworkStatus: toggledOff ? undefined : submitted ? 'done' : 'missed',
          ...(toggledOff
            ? {}
            : submitted
            ? { handwritingStatus: 'satisfactory' }
            : { handwritingStatus: 'needs_improvement' }),
        },
        eventType: toggledOff
          ? undefined
          : submitted
          ? 'homework_done'
          : 'homework_missed',
        eventSummaryBn: toggledOff
          ? undefined
          : submitted
          ? `${activeSubject ? `${activeSubject} · ` : ''}হাতের লেখা ও হোমওয়ার্ক জমা দিয়েছে ✓`
          : `${activeSubject ? `${activeSubject} · ` : ''}হাতের লেখা বা হোমওয়ার্ক জমা দেয়নি ✗`,
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
        autoTarget: !toggledOff && !submitted ? 'homework' : null,
        autoResolveTarget: !toggledOff && submitted ? 'homework' : null,
      });
      if (!toggledOff) {
        showFeedback(
          submitted
            ? `${std.nameBn}: হাতের লেখা / হোমওয়ার্ক জমা দিয়েছে ✓ (অভিভাবক ড্যাশবোর্ডে সিঙ্ক হয়েছে)`
            : `${std.nameBn}: হাতের লেখা / হোমওয়ার্ক জমা দেয়নি ✗ সংরক্ষিত হয়েছে`
        );
      }
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleArrivedLateChecklist = async (std: Student, late: boolean) => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const toggledOff = current?.arrivedLate === late;
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_late`);
    try {
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          arrivedLate: toggledOff ? undefined : late,
        },
        eventType: toggledOff ? undefined : late ? 'arrived_late' : 'on_time',
        eventSummaryBn: toggledOff
          ? undefined
          : late
          ? 'শ্রেণিতে দেরিতে এসেছে ⏰'
          : 'সময়মতো শ্রেণিতে উপস্থিত হয়েছে ✓',
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
      });
      if (!toggledOff) {
        showFeedback(
          late
            ? `${std.nameBn}: দেরিতে এসেছে রেকর্ড হয়েছে (অভিভাবকের কাছে পৌঁছেছে)`
            : `${std.nameBn}: সময়মতো উপস্থিত হয়েছে ✓`
        );
      }
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handlePtAttendanceChecklist = async (std: Student, attended: boolean) => {
    const dailyKey = `${activeDate}__${std.id}`;
    const current = studentDailyTrackers[dailyKey];
    const toggledOff = current?.attendedPt === attended;
    const noteText = (noteDrafts[std.id] || '').trim() || undefined;
    setBusyStudentKey(`${std.id}_pt`);
    try {
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          attendedPt: toggledOff ? undefined : attended,
        },
        eventType: toggledOff ? undefined : attended ? 'pt_attended' : 'pt_missed',
        eventSummaryBn: toggledOff
          ? undefined
          : attended
          ? 'সকালের পিটিতে (PT) অংশগ্রহণ করেছে ✓'
          : 'সকালের পিটিতে (PT) অনুপস্থিত ছিল ✗',
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: noteText,
      });
      if (!toggledOff) {
        showFeedback(
          attended
            ? `${std.nameBn}: পিটিতে উপস্থিত ছিল ✓`
            : `${std.nameBn}: পিটিতে অনুপস্থিত ✗`
        );
      }
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleBatchMarkAllPtPresent = async () => {
    if (classStudents.length === 0) return;
    setBusyStudentKey('batch_pt_all');
    try {
      for (const std of classStudents) {
        const d = studentDailyTrackers[`${activeDate}__${std.id}`];
        if (d?.attendedPt !== true) {
          await updateStudentDailyTracking({
            date: activeDate,
            studentId: std.id,
            classId: std.classId,
            section: std.section || 'ক',
            patch: { attendedPt: true },
            eventType: 'pt_attended',
            eventSummaryBn: 'সকালের পিটিতে (PT) অংশগ্রহণ করেছে ✓',
            teacherId,
            teacherNameBn,
          });
        }
      }
      showFeedback(
        `${toBengaliNumber(classStudents.length)} জন শিক্ষার্থীকে পিটিতে উপস্থিত ✓ দেওয়া হয়েছে।`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const appendDailyNoteTag = (existingNote: string | undefined, tag: string): string => {
    const cleanExisting = (existingNote || '').trim();
    if (!cleanExisting) return tag.slice(0, 550);
    if (cleanExisting.includes(tag)) return cleanExisting.slice(0, 550);
    return `${cleanExisting} · ${tag}`.slice(0, 550);
  };

  const handleQuickAttendanceMark = async (std: Student, status: AttendanceStatus) => {
    const sectionKey = activeSection === 'all' ? std.section || 'ক' : activeSection;
    const nextMap: Record<string, { status: AttendanceStatus; remarks?: string }> = {
      ...attendanceDraft,
      [std.id]: { ...attendanceDraft[std.id], status },
    };
    setAttendanceDraft(nextMap);
    // Persist to central attendance record when core attendance isn't locked
    saveDailyAttendance(activeClassId, sectionKey, activeDate, selectedYear, nextMap);

    // Always sync first-period late/absent signal via studentDailyTrackers (unlocked for all teachers)
    const dailyKey = `${activeDate}__${std.id}`;
    const existingNote = studentDailyTrackers[dailyKey]?.noteBn;
    setBusyStudentKey(`${std.id}_att_quick`);
    try {
      if (status === 'absent') {
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: sectionKey,
          patch: {
            arrivedLate: false,
            noteBn: appendDailyNoteTag(existingNote, 'প্রথম ঘণ্টা: আসেনি (অনুপস্থিত)'),
          },
          eventType: 'attendance_absent',
          eventSummaryBn: 'প্রথম ঘণ্টা হাজিরা: আজ স্কুলে আসেনি (অনুপস্থিত) ✗',
          teacherId,
          teacherNameBn,
          subjectNameBn: activeSubject || undefined,
        });
        showFeedback(`${std.nameBn}: প্রথম ঘণ্টায় অনুপস্থিত (আসেনি) হিসেবে নথিভুক্ত হয়েছে।`);
      } else if (status === 'late') {
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: sectionKey,
          patch: { arrivedLate: true },
          eventType: 'arrived_late',
          eventSummaryBn: 'প্রথম ঘণ্টা হাজিরা: দেরিতে এসেছে ⏰',
          teacherId,
          teacherNameBn,
          subjectNameBn: activeSubject || undefined,
        });
        showFeedback(`${std.nameBn}: দেরিতে এসেছে ⏰ রেকর্ড হয়েছে।`);
      } else {
        await updateStudentDailyTracking({
          date: activeDate,
          studentId: std.id,
          classId: std.classId,
          section: sectionKey,
          patch: { arrivedLate: false },
          eventType: 'on_time',
          eventSummaryBn: 'প্রথম ঘণ্টা হাজিরা: সময়মতো উপস্থিত ✓',
          teacherId,
          teacherNameBn,
          subjectNameBn: activeSubject || undefined,
        });
        showFeedback(`${std.nameBn}: সময়মতো উপস্থিত ✓`);
      }
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleQuickBehaviorAlert = async (std: Student, reasonBn: string) => {
    const dailyKey = `${activeDate}__${std.id}`;
    const existingNote = studentDailyTrackers[dailyKey]?.noteBn;
    const existingProf = studentDevelopmentProfiles[std.id];
    const currentFocusScale = existingProf?.scales?.focusBehavior ?? 3;
    const nextFocusScale = Math.max(1, Math.min(2, currentFocusScale - 1));
    setBusyStudentKey(`${std.id}_behavior`);
    setBehaviorPickerStudentId(null);
    try {
      await toggleStudentTargetFlag({
        studentId: std.id,
        classId: std.classId,
        area: 'focus',
        active: true,
        noteBn: reasonBn,
        teacherId,
        teacherNameBn,
      });
      await updateStudentDevelopmentScales({
        studentId: std.id,
        classId: std.classId,
        scales: {
          ...DEFAULT_DEVELOPMENT_SCALES,
          ...(existingProf?.scales || {}),
          focusBehavior: nextFocusScale,
        },
        teacherId,
        teacherNameBn,
      });
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: {
          noteBn: appendDailyNoteTag(existingNote, `আচরণ: ${reasonBn}`),
        },
        eventType: 'behavior_flagged',
        eventSummaryBn: `শিষ্টাচার ও আচরণ সতর্কতা: ${reasonBn}`,
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
        noteBn: reasonBn,
      });
      showFeedback(
        `${std.nameBn}: "${reasonBn}" নথিভুক্ত হয়েছে — সকল শিক্ষক, প্রিন্সিপাল ও অভিভাবক সতর্কতা দেখতে পাবেন।`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleQuickBehaviorResolve = async (std: Student) => {
    setBusyStudentKey(`${std.id}_behavior`);
    setBehaviorPickerStudentId(null);
    try {
      await toggleStudentTargetFlag({
        studentId: std.id,
        classId: std.classId,
        area: 'focus',
        active: false,
        noteBn: 'আচরণ ও শিষ্টাচারে উন্নতি হয়েছে ✓',
        teacherId,
        teacherNameBn,
      });
      showFeedback(`${std.nameBn}: শিষ্টাচার ও আচরণ টার্গেট স্বাভাবিক ✓ হয়েছে।`);
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleQuickReadingLetterToggle = async (std: Student) => {
    const stats = studentStatsMap.get(std.id);
    const isCurrentlyActive = Boolean(
      stats?.activeTargets.some((t) => t.area === 'reading_letter')
    );
    const dailyKey = `${activeDate}__${std.id}`;
    const existingNote = studentDailyTrackers[dailyKey]?.noteBn;
    const existingProf = studentDevelopmentProfiles[std.id];
    const nextActive = !isCurrentlyActive;
    setBusyStudentKey(`${std.id}_reading`);
    try {
      await toggleStudentTargetFlag({
        studentId: std.id,
        classId: std.classId,
        area: 'reading_letter',
        active: nextActive,
        noteBn: nextActive
          ? 'রিডিং ও অক্ষরজ্ঞানে বিশেষ সহায়তা প্রয়োজন'
          : 'রিডিং ও অক্ষরজ্ঞানে উন্নতি হয়েছে ✓',
        teacherId,
        teacherNameBn,
      });
      if (nextActive && (existingProf?.scales?.readingLetter ?? 3) > 2) {
        await updateStudentDevelopmentScales({
          studentId: std.id,
          classId: std.classId,
          scales: {
            ...DEFAULT_DEVELOPMENT_SCALES,
            ...(existingProf?.scales || {}),
            readingLetter: 2,
          },
          teacherId,
          teacherNameBn,
        });
      }
      await updateStudentDailyTracking({
        date: activeDate,
        studentId: std.id,
        classId: std.classId,
        section: std.section || 'ক',
        patch: nextActive
          ? {
              noteBn: appendDailyNoteTag(existingNote, 'রিডিং/অক্ষরজ্ঞান দুর্বল'),
            }
          : {},
        eventType: nextActive ? 'reading_letter_flagged' : 'reading_letter_improved',
        eventSummaryBn: nextActive
          ? 'রিডিং ও অক্ষরজ্ঞানে দুর্বল — আলাদা সময় দেওয়া প্রয়োজন'
          : 'রিডিং ও অক্ষরজ্ঞানে উন্নতি নিশ্চিত হয়েছে ✓',
        teacherId,
        teacherNameBn,
        subjectNameBn: activeSubject || undefined,
      });
      showFeedback(
        nextActive
          ? `${std.nameBn}: রিডিং/অক্ষরজ্ঞান দুর্বল হিসেবে চিহ্নিত — অন্য শিক্ষকরাও দেখে সময় দিতে পারবেন।`
          : `${std.nameBn}: রিডিং ও অক্ষরজ্ঞান স্বাভাবিক ✓ হয়েছে।`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  const handleInlineQuickScale = async (
    std: Student,
    axisKey: 'handwriting' | 'readingLetter' | 'focusBehavior',
    value: number
  ) => {
    const existingProf = studentDevelopmentProfiles[std.id];
    const nextScales: StudentDevelopmentScales = {
      ...DEFAULT_DEVELOPMENT_SCALES,
      ...(existingProf?.scales || {}),
      [axisKey]: value,
    };
    const labelMap: Record<typeof axisKey, string> = {
      handwriting: 'হাতের লেখার মান',
      readingLetter: 'রিডিং ও অক্ষরজ্ঞান',
      focusBehavior: 'শিষ্টাচার ও আচরণ',
    };
    const targetAreaMap: Record<typeof axisKey, StudentTargetAreaKey> = {
      handwriting: 'handwriting',
      readingLetter: 'reading_letter',
      focusBehavior: 'focus',
    };
    setBusyStudentKey(`${std.id}_scale_${axisKey}`);
    try {
      await updateStudentDevelopmentScales({
        studentId: std.id,
        classId: std.classId,
        scales: nextScales,
        teacherId,
        teacherNameBn,
      });
      const area = targetAreaMap[axisKey];
      const alreadyTargeted = Boolean(
        studentStatsMap.get(std.id)?.activeTargets.some((t) => t.area === area)
      );
      if (value <= 2 && !alreadyTargeted) {
        await toggleStudentTargetFlag({
          studentId: std.id,
          classId: std.classId,
          area,
          active: true,
          noteBn: `${labelMap[axisKey]} স্কেল ${toBengaliNumber(value)}/৫ — বিশেষ নজর প্রয়োজন`,
          teacherId,
          teacherNameBn,
        });
      } else if (value >= 4 && alreadyTargeted) {
        await toggleStudentTargetFlag({
          studentId: std.id,
          classId: std.classId,
          area,
          active: false,
          noteBn: `${labelMap[axisKey]} উন্নতি হয়েছে (${toBengaliNumber(value)}/৫) ✓`,
          teacherId,
          teacherNameBn,
        });
      }
      showFeedback(
        `${std.nameBn}: ${labelMap[axisKey]} → ${toBengaliNumber(value)}/৫ (${SCALE_LEVEL_LABELS[value]})`
      );
    } finally {
      setBusyStudentKey(null);
    }
  };

  // ==================== DAILY CLASS DIARY (প্রতিদিনের ডাইরী) HANDLERS ====================
  const handleDiarySubjectChange = (
    index: number,
    field: keyof DailyClassDiarySubjectEntry,
    value: string
  ) => {
    setDiarySubjectsDraft((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const handleAddDiarySubjectRow = () => {
    setDiarySubjectsDraft((prev) => [
      ...prev,
      {
        subjectId: `custom_${Date.now()}`,
        subjectNameBn: '',
        classWorkBn: '',
        homeWorkBn: '',
        lessonNoteBn: '',
      },
    ]);
  };

  const handleRemoveDiarySubjectRow = (index: number) => {
    setDiarySubjectsDraft((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveDailyDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSubjects = diarySubjectsDraft
      .map((row) => ({
        ...(row.subjectId ? { subjectId: row.subjectId } : {}),
        subjectNameBn: (row.subjectNameBn || '').trim(),
        ...(row.classWorkBn?.trim() ? { classWorkBn: row.classWorkBn.trim() } : {}),
        ...(row.homeWorkBn?.trim() ? { homeWorkBn: row.homeWorkBn.trim() } : {}),
        ...(row.lessonNoteBn?.trim() ? { lessonNoteBn: row.lessonNoteBn.trim() } : {}),
      }))
      .filter(
        (row) =>
          row.subjectNameBn &&
          (row.classWorkBn || row.homeWorkBn || row.lessonNoteBn || diaryGeneralNote.trim())
      );

    if (cleanedSubjects.length === 0 && !diaryGeneralNote.trim()) {
      showFeedback('অনুগ্রহ করে অন্তত একটি বিষয়ের শ্রেণির কাজ, বাড়ির কাজ অথবা সাধারণ নির্দেশনা লিখুন।');
      return;
    }

    setIsSavingDiary(true);
    try {
      const res = await saveDailyClassDiary({
        id: activeDiaryKey,
        date: activeDate,
        academicYear: selectedYear,
        classId: activeClassId,
        section: activeSection || 'all',
        subjects: cleanedSubjects,
        generalNoteBn: diaryGeneralNote.trim() || undefined,
        teacherId,
        teacherNameBn,
      });
      showFeedback(
        res.message ||
          `${activeClassObj?.nameBn || activeClassId}-এর প্রতিদিনের ডাইরী সংরক্ষিত ও অভিভাবক ড্যাশবোর্ডে প্রকাশিত হয়েছে ✓`
      );
    } finally {
      setIsSavingDiary(false);
    }
  };

  const handleEditHistoryDiary = (entry: DailyClassDiaryEntry) => {
    setActiveClassId(entry.classId);
    setActiveSection(entry.section || 'all');
    setActiveDate(entry.date);
    setDiarySubjectsDraft(
      (entry.subjects || []).map((s) => ({
        subjectId: s.subjectId,
        subjectNameBn: s.subjectNameBn,
        classWorkBn: s.classWorkBn || '',
        homeWorkBn: s.homeWorkBn || '',
        lessonNoteBn: s.lessonNoteBn || '',
      }))
    );
    setDiaryGeneralNote(entry.generalNoteBn || '');
    showFeedback(`${entry.date} তারিখের ডাইরী সম্পাদনার জন্য লোড করা হয়েছে।`);
  };

  const handleDeleteDiaryEntry = async (diaryId: string) => {
    setDeletingDiaryId(diaryId);
    try {
      const res = await deleteDailyClassDiary(diaryId);
      showFeedback(res.message || 'ডাইরী এন্ট্রি মুছে ফেলা হয়েছে।');
    } finally {
      setDeletingDiaryId(null);
    }
  };

  const inspectedStudent = useMemo(
    () => students.find((s) => s.id === inspectedStudentId) || null,
    [students, inspectedStudentId]
  );

  const openStudentProfileModal = (std: Student) => {
    const existingProf = studentDevelopmentProfiles[std.id];
    setScaleDraft({
      ...DEFAULT_DEVELOPMENT_SCALES,
      ...(existingProf?.scales || {}),
    });
    setGoalNoteDraft(existingProf?.teacherGoalNoteBn || '');
    setTargetNoteInput('');
    setInspectedStudentId(std.id);
  };

  const inspectedStats = useMemo(() => {
    if (!inspectedStudent) return null;
    return computeStudentCumulativeStats({
      studentId: inspectedStudent.id,
      studentDailyTrackers,
      studentTrackingEvents,
      studentDevelopmentProfiles,
      attendanceRecords,
      handwritingAssessments,
    });
  }, [
    inspectedStudent,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    attendanceRecords,
    handwritingAssessments,
  ]);

  const handleSaveStudentScales = async () => {
    if (!inspectedStudent) return;
    setIsSavingScales(true);
    try {
      await updateStudentDevelopmentScales({
        studentId: inspectedStudent.id,
        classId: inspectedStudent.classId,
        scales: scaleDraft,
        teacherGoalNoteBn: goalNoteDraft.trim() || undefined,
        teacherId,
        teacherNameBn,
      });
      showFeedback(
        `${inspectedStudent.nameBn}-এর ৫-মাত্রিক স্কেল ও উন্নয়ন পরিকল্পনা সংরক্ষিত হয়েছে।`
      );
    } finally {
      setIsSavingScales(false);
    }
  };

  return (
    <section
      id="teacher-student-development-hub"
      className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-teal-800 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>শিক্ষক শ্রেণিকক্ষ কর্মক্ষেত্র</span>
            <span aria-hidden="true">·</span>
            <span>জাদুর কাগজ ইভেন্ট ও দক্ষতা স্কেলিং</span>
            {isDualRole && (
              <>
                <span aria-hidden="true">·</span>
                <span>দ্বৈত ভূমিকা সক্রিয়</span>
              </>
            )}
            {readOnly && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold">
                  <Eye className="w-3 h-3" />
                  শুধুমাত্র দেখুন
                </span>
              </>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D]">
            দৈনিক শ্রেণিকক্ষ ট্র্যাকিং (হাজিরা, পড়া, হাতের লেখা, শিষ্টাচার, রিডিং ও ডাইরী)
          </h2>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            ১-ট্যাপে প্রথম ঘণ্টার হাজিরা (দেরি/আসেনি), পড়া না পারা, হাতের লেখা দেয়নি, শিষ্টাচার/দুষ্টু আচরণ, রিডিং ও অক্ষরজ্ঞান দুর্বলতা এবং ১–৫ স্কেলিং এন্ট্রি দিন — সাথে সাথেই সকল শিক্ষক, প্রিন্সিপাল ও অভিভাবকের ড্যাশবোর্ডে পৌঁছে যাবে।
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50 gap-1 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setWorkMode('daily_checklist')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              workMode === 'daily_checklist'
                ? 'bg-teal-800 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>দৈনিক চেকলিস্ট ও স্কেল</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkMode('daily_diary')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              workMode === 'daily_diary'
                ? 'bg-indigo-700 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>প্রতিদিনের ডাইরী</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkMode('attendance_jadur')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              workMode === 'attendance_jadur'
                ? 'bg-[#0F1E3D] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>হাজিরা ও জাদুর কাগজ</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkMode('evaluation_no_attendance')}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              workMode === 'evaluation_no_attendance'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>পাঠ মূল্যায়ন ও টার্গেটিং</span>
          </button>
        </div>
      </div>

      {readOnly && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>মূল তথ্য Read-Only মোড সক্রিয়:</strong> তবে আপনার{' '}
            <strong className="text-emerald-800">৪-দফা দৈনিক চেকলিস্ট ও প্রতিদিনের ডাইরী এন্ট্রি সম্পূর্ণ সচল</strong> — এখান থেকে প্রতিদিন এন্ট্রি দিলেই অভিভাবক ড্যাশবোর্ডে সরাসরি আপডেট হবে।
          </span>
        </div>
      )}

      {/* Controls Bar: Class Dropdown, Section, Date, Subject, Direct Student Dropdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 bg-slate-50/80 border border-slate-200 rounded-xl p-3.5">
        <div className="lg:col-span-3">
          <label
            htmlFor="hub-class-select"
            className="block text-[11px] font-bold text-slate-700 mb-1"
          >
            ১. শ্রেণি নির্বাচন (ড্রপডাউন)
          </label>
          <select
            id="hub-class-select"
            value={activeClassId}
            onChange={(e) => {
              setActiveClassId(e.target.value);
              setActiveSection('all');
              setActiveSubject('');
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
          >
            {sortedClasses.map((cls) => {
              const count = students.filter((s) => s.classId === cls.id).length;
              const isMine = assignedClassIds.includes(cls.id);
              return (
                <option key={cls.id} value={cls.id}>
                  {cls.nameBn} ({toBengaliNumber(count)} জন){isMine ? ' ★ আমার নির্ধারিত' : ''}
                </option>
              );
            })}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="hub-section-select"
            className="block text-[11px] font-bold text-slate-700 mb-1"
          >
            ২. শাখা
          </label>
          <select
            id="hub-section-select"
            value={activeSection}
            onChange={(e) => setActiveSection(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="all">সকল শাখা ({toBengaliNumber(classStudents.length)})</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                শাখা {sec}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="hub-date-input"
            className="block text-[11px] font-bold text-slate-700 mb-1"
          >
            ৩. তারিখ
          </label>
          <input
            id="hub-date-input"
            type="date"
            value={activeDate}
            onChange={(e) => setActiveDate(e.target.value || todayIso)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 tabular-nums"
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="hub-subject-select"
            className="block text-[11px] font-bold text-slate-700 mb-1"
          >
            ৪. বিষয় (ঐচ্ছিক)
          </label>
          <select
            id="hub-subject-select"
            value={activeSubject}
            onChange={(e) => setActiveSubject(e.target.value)}
            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="">সাধারণ শ্রেণি কার্যক্রম</option>
            {(activeClassObj?.defaultSubjects || []).map((sub) => (
              <option key={sub.id} value={sub.nameBn}>
                {sub.nameBn}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label
            htmlFor="hub-student-quick-select"
            className="block text-[11px] font-bold text-slate-700 mb-1"
          >
            ৫. সরাসরি শিক্ষার্থী বাছাই ও স্কেলিং
          </label>
          <select
            id="hub-student-quick-select"
            value={inspectedStudentId || ''}
            onChange={(e) => {
              const targetId = e.target.value;
              const match = students.find((s) => s.id === targetId);
              if (match) openStudentProfileModal(match);
            }}
            className="w-full px-3 py-2 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-[#0F1E3D]"
          >
            <option value="">— শিক্ষার্থী নির্বাচন করুন ({toBengaliNumber(classStudents.length)} জন) —</option>
            {classStudents.map((std) => (
              <option key={std.id} value={std.id}>
                রোল {toBengaliRoll(std.roll)} · {std.nameBn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Honest Cloud Sync Warning Banner (shown ONLY when disconnected/unauthorized) */}
      {(!cloudUser?.emailVerified || cloudSyncError || lastCloudSyncIssue) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
          <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold">
              ক্লাউড লাইভ সিঙ্ক সতর্কতা — এন্ট্রি অন্য ডিভাইসে (PC/অভিভাবক ফোন) নাও পৌঁছাতে পারে
            </div>
            <p className="text-[11px] leading-relaxed">
              {!cloudUser?.emailVerified
                ? 'এই ট্যাব/ফোনে এখনো অনুমোদিত Google (Gmail) অ্যাকাউন্টে সাইন ইন করা হয়নি। উপরের "ক্লাউড সিঙ্ক চালু" বাটনে ক্লিক করে আপনার অনুমোদিত Gmail দিয়ে সাইন ইন করুন।'
                : lastCloudSyncIssue || cloudSyncError}
            </p>
          </div>
        </div>
      )}

      {/* 4 Compact Class Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
          <div className="text-xs text-slate-500">শ্রেণির হাজিরা ({activeDate})</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5">
            {toBengaliNumber(classDailySummary.presentCount)} / {toBengaliNumber(classDailySummary.total)} উপস্থিত
          </div>
          <div className="text-[11px] text-slate-500">
            রেকর্ডকৃত: {toBengaliNumber(classDailySummary.attMarked)} জন
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
          <div className="text-xs text-slate-500">যাদুর কাগজ জমা / আনেনি (আজ)</div>
          <div className="text-lg font-bold text-indigo-800 mt-0.5 flex items-baseline gap-2">
            <span>{toBengaliNumber(classDailySummary.jadurBroughtToday)} জমা</span>
            <span className="text-sm font-bold text-rose-700">
              · {toBengaliNumber(classDailySummary.jadurMissedToday)} আনেনি ✗
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            না আনলে ৫-মাত্রিক স্কেল ও টার্গেট আপডেট হয়
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
          <div className="text-xs text-slate-500">পূরণ ও ডেটা এন্ট্রি ফেরত</div>
          <div className="text-lg font-bold text-emerald-800 mt-0.5">
            {toBengaliNumber(classDailySummary.jadurCompletedToday)} পূরণ ·{' '}
            <span className="text-teal-800">
              {toBengaliNumber(classDailySummary.jadurReturnedToday)} ফেরত
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            প্রশংসিত প্রস্তুতি: {toBengaliNumber(classDailySummary.positivePrepToday)} জন
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
          <div className="text-xs text-slate-500">সক্রিয় উন্নয়ন টার্গেট ও পড়া বাকি</div>
          <div className="text-lg font-bold text-rose-700 mt-0.5">
            {toBengaliNumber(classDailySummary.targetedStudentsCount)} জন টার্গেটেড
          </div>
          <div className="text-[11px] text-slate-500">
            আজ পড়া পারেনি: {toBengaliNumber(classDailySummary.lessonMissedToday)} জন
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {actionFeedback && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* Search, Filter Chips & Batch Controls (Hidden in Daily Diary Editor Mode) */}
      {workMode !== 'daily_diary' && (
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1 inline-flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            <span>ফিল্টার:</span>
          </span>
          {(
            [
              { id: 'all', label: `সকল (${toBengaliNumber(classStudents.length)})` },
              {
                id: 'lesson_missed',
                label: `পড়া পারেনি (${toBengaliNumber(classDailySummary.lessonMissedToday)})`,
              },
              {
                id: 'behavior_alert',
                label: `শিষ্টাচার/আচরণ (${toBengaliNumber(classDailySummary.behaviorTargetCount)})`,
              },
              {
                id: 'reading_letter',
                label: `রিডিং/অক্ষরজ্ঞান (${toBengaliNumber(classDailySummary.readingLetterTargetCount)})`,
              },
              {
                id: 'jadur_missed',
                label: `যাদুর কাগজ আনেনি (${toBengaliNumber(classDailySummary.jadurMissedToday)})`,
              },
              {
                id: 'targeted',
                label: `সক্রিয় টার্গেট (${toBengaliNumber(classDailySummary.targetedStudentsCount)})`,
              },
              { id: 'handwriting_target', label: 'হাতের লেখা টার্গেট' },
              { id: 'positive_prep', label: 'প্রস্তুতি ভালো ★' },
            ] as Array<{ id: HubFilterKey; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterKey(f.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer tabular-nums ${
                filterKey === f.id
                  ? f.id === 'jadur_missed' || f.id === 'behavior_alert'
                    ? 'bg-rose-700 text-white border-rose-700'
                    : f.id === 'reading_letter'
                    ? 'bg-sky-800 text-white border-sky-800'
                    : 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="নাম বা রোল খুঁজুন..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-44 focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {workMode === 'daily_checklist' && classStudents.length > 0 && (
            <button
              type="button"
              disabled={busyStudentKey === 'batch_pt_all'}
              onClick={handleBatchMarkAllPtPresent}
              className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>সকলকে পিটিতে উপস্থিত দিন ✓</span>
            </button>
          )}

          {!readOnly && workMode === 'attendance_jadur' && classStudents.length > 0 && (
            <>
              <button
                type="button"
                disabled={busyStudentKey === 'batch_return'}
                onClick={handleBatchReturnBroughtJadur}
                title="আজ যারা যাদুর কাগজ জমা দিয়েছে সবার ডেটা এন্ট্রি শেষে ক্লাসে ফেরত নিশ্চিত করুন"
                className="px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ডেটা এন্ট্রি ও ফেরত ✓</span>
              </button>
              <button
                type="button"
                disabled={busyStudentKey === 'batch_missed'}
                onClick={handleBatchMarkPresentWithoutJadurAsMissed}
                title="যারা আজ উপস্থিত আছে কিন্তু এখনো যাদুর কাগজ জমা দেয়নি তাদের 'আনেনি ✗' চিহ্নিত করুন"
                className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>বাকিদের &apos;আনেনি ✗&apos; দিন</span>
              </button>
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>বাকিদের উপস্থিত দিন</span>
              </button>
              <button
                type="button"
                onClick={handleSaveClassAttendance}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  attendanceDirty
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-[#0F1E3D] hover:bg-slate-800 text-white'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{attendanceDirty ? 'হাজিরা সেভ করুন *' : 'হাজিরা সংরক্ষণ করুন'}</span>
              </button>
            </>
          )}
        </div>
      </div>
      )}

      {/* DAILY CLASS DIARY MODE (প্রতিদিনের ডাইরী — Always Active Even When Core Is Read-Only) */}
      {workMode === 'daily_diary' ? (
        <div data-testid="teacher-daily-diary-panel" className="space-y-5">
          <form
            onSubmit={handleSaveDailyDiary}
            className="rounded-2xl border border-indigo-200 bg-indigo-50/35 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-indigo-200/80">
              <div>
                <h3 className="text-sm sm:text-base font-bold font-serif text-[#0F1E3D] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-700" />
                  <span>
                    প্রতিদিনের শ্রেণি ডাইরী এন্ট্রি — {activeClassObj?.nameBn || activeClassId} (
                    {activeSection === 'all' ? 'সকল শাখা' : `শাখা ${activeSection}`}) ·{' '}
                    {toBengaliNumber(activeDate)}
                  </span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  প্রতিটি বিষয়ের শ্রেণির কাজ, বাড়ির কাজ ও বিশেষ নির্দেশনা লিখুন—সংরক্ষণ করলেই অভিভাবকের ড্যাশবোর্ডে ধারাবাহিকভাবে দেখা যাবে।
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddDiarySubjectRow}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer self-start"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>বিষয় যোগ করুন</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {diarySubjectsDraft.map((row, idx) => (
                <div
                  key={`${row.subjectId || 'row'}_${idx}`}
                  className="bg-white rounded-xl border border-slate-200 p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start"
                >
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      বিষয়ের নাম
                    </label>
                    <input
                      type="text"
                      value={row.subjectNameBn}
                      onChange={(e) =>
                        handleDiarySubjectChange(idx, 'subjectNameBn', e.target.value)
                      }
                      placeholder="যেমন: বাংলা"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      শ্রেণির কাজ (Classwork)
                    </label>
                    <input
                      type="text"
                      value={row.classWorkBn || ''}
                      onChange={(e) =>
                        handleDiarySubjectChange(idx, 'classWorkBn', e.target.value)
                      }
                      placeholder="আজ শ্রেণিতে যা পড়ানো হয়েছে..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800"
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      বাড়ির কাজ (Homework)
                    </label>
                    <input
                      type="text"
                      value={row.homeWorkBn || ''}
                      onChange={(e) =>
                        handleDiarySubjectChange(idx, 'homeWorkBn', e.target.value)
                      }
                      placeholder="বাসায় পড়ার/লেখার কাজ..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800"
                    />
                  </div>
                  <div className="lg:col-span-1 flex items-end justify-end h-full pt-4">
                    {diarySubjectsDraft.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDiarySubjectRow(idx)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="সারি মুছুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                শ্রেণি শিক্ষকের সাধারণ নির্দেশনা / ডাইরী নোট (ঐচ্ছিক)
              </label>
              <textarea
                rows={2}
                value={diaryGeneralNote}
                onChange={(e) => setDiaryGeneralNote(e.target.value)}
                placeholder="যেমন: আগামীকাল সকালের পিটিতে নিয়মিত উপস্থিত থাকবে এবং হাতের লেখার খাতা আনবে..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                এন্ট্রিকারী শিক্ষক: <strong className="text-slate-700">{teacherNameBn}</strong>
              </span>
              <button
                type="submit"
                disabled={isSavingDiary}
                className="px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSavingDiary
                    ? 'সংরক্ষণ হচ্ছে...'
                    : existingDiaryForSelection
                    ? 'ডাইরী হালনাগাদ ও সিঙ্ক করুন'
                    : 'প্রতিদিনের ডাইরী সংরক্ষণ ও অভিভাবকদের পাঠান'}
                </span>
              </button>
            </div>
          </form>

          {/* Saved Chronological Diary History for Selected Class */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold font-serif text-[#0F1E3D]">
                সংরক্ষিত প্রতিদিনের ডাইরী ({activeClassObj?.nameBn || activeClassId} · মোট{' '}
                {toBengaliNumber(classDiaryHistory.length)} দিন)
              </h4>
            </div>
            {classDiaryHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                এই শ্রেণির জন্য এখনো কোনো প্রতিদিনের ডাইরী সংরক্ষিত হয়নি। ওপরের ফরম থেকে আজকের ডাইরী যুক্ত করুন।
              </p>
            ) : (
              <div className="space-y-2.5">
                {classDiaryHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold tabular-nums">
                          {toBengaliNumber(entry.date)}
                        </span>
                        <span className="font-bold text-slate-900">
                          {entry.section === 'all' || !entry.section
                            ? 'সকল শাখা'
                            : `শাখা ${entry.section}`}
                        </span>
                        <span className="text-slate-500">· শিক্ষক: {entry.teacherNameBn}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditHistoryDiary(entry)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>সম্পাদনা</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingDiaryId === entry.id}
                          onClick={() => handleDeleteDiaryEntry(entry.id)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{deletingDiaryId === entry.id ? '...' : 'মুছুন'}</span>
                        </button>
                      </div>
                    </div>

                    {entry.subjects && entry.subjects.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                        {entry.subjects.map((sub, sIdx) => (
                          <div
                            key={`${entry.id}_${sIdx}`}
                            className="bg-white rounded-lg border border-slate-200 px-3 py-2 space-y-0.5"
                          >
                            <div className="font-bold text-[#0F1E3D]">{sub.subjectNameBn}</div>
                            {sub.classWorkBn && (
                              <div className="text-slate-700">
                                <span className="font-semibold text-teal-800">শ্রেণির কাজ:</span>{' '}
                                {sub.classWorkBn}
                              </div>
                            )}
                            {sub.homeWorkBn && (
                              <div className="text-slate-700">
                                <span className="font-semibold text-indigo-800">বাড়ির কাজ:</span>{' '}
                                {sub.homeWorkBn}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {entry.generalNoteBn && (
                      <div className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-1.5">
                        <strong>সাধারণ নির্দেশনা:</strong> {entry.generalNoteBn}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
      /* Students Roster Cards */
      filteredStudents.length === 0 ? (
        <div className="py-10 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-1">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            এই শ্রেণি বা ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি
          </div>
          <p className="text-xs text-slate-500">
            উপরের শ্রেণি ড্রপডাউন থেকে অন্য শ্রেণি নির্বাচন করুন অথবা ফিল্টার পরিবর্তন করুন।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredStudents.map((std) => {
            const daily = studentDailyTrackers[`${activeDate}__${std.id}`];
            const stats = studentStatsMap.get(std.id);
            const currentAtt = attendanceDraft[std.id]?.status;
            const activeTargets = stats?.activeTargets || [];
            const isHwTarget =
              activeTargets.some((t) => t.area === 'handwriting') ||
              daily?.handwritingStatus === 'below_standard' ||
              daily?.handwritingStatus === 'needs_improvement';

            return (
              <div
                key={std.id}
                className={`rounded-xl border p-3.5 sm:p-4 transition ${
                  activeTargets.length > 0
                    ? 'border-amber-300 bg-amber-50/20'
                    : daily?.positivePrep
                    ? 'border-emerald-300 bg-emerald-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
                  {/* Student Identity + Cumulative Event Counters + Shared Targets */}
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => openStudentProfileModal(std)}
                      className="cursor-pointer shrink-0"
                      title="৩৬০° শিক্ষার্থী স্কেলিং ও প্রোফাইল খুলুন"
                    >
                      <StudentAvatarThumb student={std} sizeClass="w-12 h-12" />
                    </button>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => openStudentProfileModal(std)}
                          className="font-bold text-sm text-slate-900 hover:text-teal-800 text-left cursor-pointer"
                        >
                          {std.nameBn}
                        </button>
                        <span className="text-xs text-slate-500 tabular-nums">
                          রোল {toBengaliRoll(std.roll)} · শাখা {std.section || 'ক'}
                        </span>
                        {stats && (
                          <span className="text-[11px] font-bold text-[#0F1E3D] tabular-nums">
                            · প্রস্তুতি সূচক {toBengaliNumber(stats.readinessPct)}%
                          </span>
                        )}
                      </div>

                      {/* Cumulative Event Counters */}
                      {stats && (
                        <div className="text-[11px] text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span>
                            হাজিরা:{' '}
                            <strong className="text-slate-800">
                              {toBengaliNumber(stats.attendancePresentDays)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            জমা:{' '}
                            <strong className="text-indigo-800">
                              {toBengaliNumber(stats.jadurKagojBroughtCount)} বার
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            পূরণ:{' '}
                            <strong className="text-emerald-800">
                              {toBengaliNumber(stats.jadurKagojCompletedCount)} বার
                            </strong>
                          </span>
                          {stats.jadurKagojMissedCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-700 font-bold">
                                আনেনি: {toBengaliNumber(stats.jadurKagojMissedCount)} বার
                                {stats.jadurKagojCompliancePct !== null
                                  ? ` (নিয়মিততা ${toBengaliNumber(stats.jadurKagojCompliancePct)}%)`
                                  : ''}
                              </span>
                            </>
                          )}
                          {stats.jadurKagojDataEnteredCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-teal-800 font-semibold">
                                এন্ট্রি ফেরত: {toBengaliNumber(stats.jadurKagojDataEnteredCount)} বার
                              </span>
                            </>
                          )}
                          {stats.positivePrepCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 font-semibold">
                                প্রশংসিত: {toBengaliNumber(stats.positivePrepCount)} ★
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      {/* Cross-Teacher Open Shared Targets */}
                      {activeTargets.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {activeTargets.map((t) => {
                            const meta = TARGET_AREA_META[t.area];
                            return (
                              <button
                                key={t.area}
                                type="button"
                                onClick={() => openStudentProfileModal(std)}
                                title={`চিহ্নিতকারী: ${t.flaggedByNames.join(', ') || 'শিক্ষক'} — ক্লিক করে উন্নতি/সমাধান আপডেট করুন`}
                                className={`px-2 py-0.5 rounded border text-[11px] font-bold cursor-pointer ${meta.badgeClass}`}
                              >
                                টার্গেট: {meta.shortLabelBn}
                                {t.flaggedByNames.length > 0 ? ` (${t.flaggedByNames[0]})` : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Interactive Classroom Buttons */}
                  <div className="flex flex-col sm:flex-row sm:flex-wrap xl:justify-end items-stretch sm:items-center gap-2 shrink-0">
                    {workMode === 'daily_checklist' ? (
                      /* MODE 1: 6-WORKFLOW DAILY CLASSROOM CHECKLIST (1-Tap for Every Teacher!) */
                      <div className="space-y-2 w-full xl:w-auto xl:min-w-[560px]">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {/* 1. First-Period Attendance (Absent / Late / On-time) */}
                          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1">
                            <div className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>১. প্রথম ঘণ্টা হাজিরা</span>
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_att_quick`}
                                onClick={() => handleQuickAttendanceMark(std, 'present')}
                                className={`px-1 py-1.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                  currentAtt === 'present' ||
                                  (daily?.arrivedLate === false && currentAtt !== 'absent')
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white hover:bg-teal-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                ঠিক ✓
                              </button>
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_att_quick`}
                                onClick={() => handleQuickAttendanceMark(std, 'late')}
                                className={`px-1 py-1.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                  currentAtt === 'late' || daily?.arrivedLate === true
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : 'bg-white hover:bg-amber-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                দেরি
                              </button>
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_att_quick`}
                                onClick={() => handleQuickAttendanceMark(std, 'absent')}
                                className={`px-1 py-1.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                                  currentAtt === 'absent' ||
                                  (daily?.noteBn || '').includes('আসেনি (অনুপস্থিত)')
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : 'bg-white hover:bg-rose-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                আসেনি
                              </button>
                            </div>
                          </div>

                          {/* 2. Lesson Passed / Missed */}
                          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1">
                            <div className="text-[10px] font-bold text-slate-600">
                              ২. পড়া পেরেছে কিনা
                            </div>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_lesson`}
                                onClick={() => handleLessonStatus(std, 'passed')}
                                className={`flex-1 px-1.5 py-1.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  daily?.lessonStatus === 'passed'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                পেরেছে ✓
                              </button>
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_lesson`}
                                onClick={() => handleLessonStatus(std, 'missed')}
                                className={`flex-1 px-1.5 py-1.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  daily?.lessonStatus === 'missed'
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : 'bg-white hover:bg-rose-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                পারেনি ✗
                              </button>
                            </div>
                            {daily?.lessonStatus === 'missed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openMissedGuardianAlert(std, {
                                    cloudSynced: Boolean(cloudUser?.emailVerified && !lastCloudSyncIssue),
                                    syncError: lastCloudSyncIssue || undefined,
                                    noteText: daily?.noteBn,
                                    subjectName: daily?.subjectNameBn || activeSubject || undefined,
                                    dateStr: daily?.date || activeDate,
                                  })
                                }
                                className="w-full px-1.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition"
                              >
                                <MessageCircle className="w-3 h-3 shrink-0" />
                                <span>অভিভাবককে জানান</span>
                              </button>
                            )}
                          </div>

                          {/* 3. Handwriting / Homework Submitted */}
                          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1">
                            <div className="text-[10px] font-bold text-slate-600">
                              ৩. হাতের লেখা জমা
                            </div>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_hw_submit`}
                                onClick={() => handleHandwritingHomeworkChecklist(std, true)}
                                className={`flex-1 px-1.5 py-1.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  daily?.handwritingHomeworkSubmitted === true ||
                                  daily?.homeworkStatus === 'done'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                জমা ✓
                              </button>
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_hw_submit`}
                                onClick={() => handleHandwritingHomeworkChecklist(std, false)}
                                className={`flex-1 px-1.5 py-1.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  daily?.handwritingHomeworkSubmitted === false ||
                                  daily?.homeworkStatus === 'missed'
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : 'bg-white hover:bg-rose-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                দেয়নি ✗
                              </button>
                            </div>
                          </div>

                          {/* 4. Attended PT */}
                          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 space-y-1">
                            <div className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-indigo-700" />
                              <span>৪. পিটিতে (PT)</span>
                            </div>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_pt`}
                                onClick={() => handlePtAttendanceChecklist(std, true)}
                                className={`flex-1 px-1.5 py-1.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  daily?.attendedPt === true
                                    ? 'bg-indigo-700 text-white border-indigo-700'
                                    : 'bg-white hover:bg-indigo-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                ছিল ✓
                              </button>
                              <button
                                type="button"
                                disabled={busyStudentKey === `${std.id}_pt`}
                                onClick={() => handlePtAttendanceChecklist(std, false)}
                                className={`flex-1 px-1.5 py-1.5 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  daily?.attendedPt === false
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : 'bg-white hover:bg-rose-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                নেই ✗
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Secondary Quick Strip: 5. Etiquette/Behavior, 6. Reading/Letter, & Inline 1-5 Scaling */}
                        {(() => {
                          const hasBehaviorFlag = activeTargets.some((t) => t.area === 'focus');
                          const hasReadingFlag = activeTargets.some(
                            (t) => t.area === 'reading_letter'
                          );
                          const isScaleOpen = expandedScaleStudentId === std.id;
                          const isBehaviorOpen = behaviorPickerStudentId === std.id;
                          return (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyStudentKey === `${std.id}_behavior`}
                                  onClick={() =>
                                    setBehaviorPickerStudentId(isBehaviorOpen ? null : std.id)
                                  }
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                    hasBehaviorFlag
                                      ? 'bg-purple-700 text-white border-purple-700'
                                      : 'bg-white hover:bg-purple-50 text-purple-900 border-purple-200'
                                  }`}
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>
                                    {hasBehaviorFlag
                                      ? '৫. শিষ্টাচার/আচরণ সতর্কতা !'
                                      : '৫. শিষ্টাচার / দুষ্টু আচরণ'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={busyStudentKey === `${std.id}_reading`}
                                  onClick={() => handleQuickReadingLetterToggle(std)}
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                    hasReadingFlag
                                      ? 'bg-sky-800 text-white border-sky-800'
                                      : 'bg-white hover:bg-sky-50 text-sky-900 border-sky-200'
                                  }`}
                                >
                                  <BookOpen className="w-3 h-3" />
                                  <span>
                                    {hasReadingFlag
                                      ? '৬. রিডিং/অক্ষরজ্ঞান দুর্বল ✓'
                                      : '৬. রিডিং / অক্ষরজ্ঞান দুর্বল'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedScaleStudentId(isScaleOpen ? null : std.id)
                                  }
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ml-auto ${
                                    isScaleOpen
                                      ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                                  }`}
                                >
                                  <TrendingUp className="w-3 h-3" />
                                  <span>স্কেলিং (১–৫)</span>
                                </button>
                              </div>

                              {isBehaviorOpen && (
                                <div className="rounded-lg border border-purple-200 bg-purple-50/70 p-2 flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-bold text-purple-900 mr-1">
                                    কারণ বেছে নিন:
                                  </span>
                                  {[
                                    'ধাক্কা দিয়েছে',
                                    'গালি দিয়েছে',
                                    'অমনোযোগী / দুষ্টুমি',
                                    'শ্রেণি শৃঙ্খলা ভঙ্গ',
                                  ].map((reason) => (
                                    <button
                                      key={reason}
                                      type="button"
                                      onClick={() => handleQuickBehaviorAlert(std, reason)}
                                      className="px-2 py-1 rounded bg-white hover:bg-purple-700 hover:text-white border border-purple-200 text-[10px] font-bold text-purple-900 cursor-pointer transition"
                                    >
                                      {reason}
                                    </button>
                                  ))}
                                  {hasBehaviorFlag && (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickBehaviorResolve(std)}
                                      className="px-2 py-1 rounded bg-emerald-700 text-white text-[10px] font-bold cursor-pointer ml-auto"
                                    >
                                      স্বাভাবিক ✓
                                    </button>
                                  )}
                                </div>
                              )}

                              {isScaleOpen && (
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  {(
                                    [
                                      { key: 'handwriting', label: 'হাতের লেখার মান' },
                                      { key: 'readingLetter', label: 'রিডিং ও অক্ষরজ্ঞান' },
                                      { key: 'focusBehavior', label: 'শিষ্টাচার ও আচরণ' },
                                    ] as const
                                  ).map((item) => {
                                    const currentVal =
                                      stats?.scales[item.key] ?? 3;
                                    return (
                                      <div key={item.key} className="space-y-1">
                                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-700 tabular-nums">
                                          <span>{item.label}</span>
                                          <span>
                                            {toBengaliNumber(currentVal)}/৫
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-5 gap-1">
                                          {[1, 2, 3, 4, 5].map((lvl) => (
                                            <button
                                              key={lvl}
                                              type="button"
                                              disabled={
                                                busyStudentKey === `${std.id}_scale_${item.key}`
                                              }
                                              onClick={() =>
                                                handleInlineQuickScale(std, item.key, lvl)
                                              }
                                              className={`py-1 rounded text-[11px] font-bold border transition cursor-pointer tabular-nums ${
                                                currentVal === lvl
                                                  ? lvl <= 2
                                                    ? 'bg-rose-700 text-white border-rose-700'
                                                    : lvl === 3
                                                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                                                    : 'bg-emerald-700 text-white border-emerald-700'
                                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                              }`}
                                            >
                                              {toBengaliNumber(lvl)}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ) : workMode === 'attendance_jadur' ? (
                      <>
                        {/* Attendance 4-State */}
                        <div className="flex flex-wrap items-center gap-1">
                          {ATTENDANCE_BUTTONS.map((btn) => {
                            const active = currentAtt === btn.status;
                            return (
                              <button
                                key={btn.status}
                                type="button"
                                disabled={readOnly}
                                onClick={() => handleSetAttendanceStatus(std.id, btn.status)}
                                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition ${
                                  readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                                } ${
                                  active
                                    ? btn.activeClass
                                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {btn.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="hidden sm:block w-px h-6 bg-slate-200" />

                        {/* 4-Button Jadur Kagoj Accountability & Data-Entry Return Controls */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={readOnly || busyStudentKey === `${std.id}_brought`}
                            onClick={() => handleJadurButton(std, 'brought')}
                            className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                              readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                            } ${
                              daily?.jadurKagojBrought
                                ? 'bg-indigo-700 text-white border-indigo-700'
                                : 'bg-indigo-50/70 hover:bg-indigo-100 text-indigo-950 border-indigo-200'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>
                              {daily?.jadurKagojBrought ? 'জমা দিয়েছে ✓' : 'জমা দিয়েছে'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={readOnly || busyStudentKey === `${std.id}_completed`}
                            onClick={() => handleJadurButton(std, 'completed')}
                            className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                              readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                            } ${
                              daily?.jadurKagojCompleted
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-emerald-50/70 hover:bg-emerald-100 text-emerald-950 border-emerald-200'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {daily?.jadurKagojCompleted ? 'পূরণ করেছে ✓' : 'পূরণ করেছে'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={readOnly || busyStudentKey === `${std.id}_missed`}
                            onClick={() => handleJadurButton(std, 'missed')}
                            title="ওই দিন যাদুর কাগজ জমা না দিলে চাপ দিন — ৫-মাত্রিক স্কেল কমে যাবে ও টার্গেট সক্রিয় হবে"
                            className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                              readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                            } ${
                              daily?.jadurKagojMissed && !daily?.jadurKagojBrought
                                ? 'bg-rose-700 text-white border-rose-700'
                                : 'bg-rose-50/70 hover:bg-rose-100 text-rose-900 border-rose-200'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>
                              {daily?.jadurKagojMissed && !daily?.jadurKagojBrought
                                ? 'আনেনি ✗'
                                : 'আনেনি'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={readOnly || busyStudentKey === `${std.id}_returned`}
                            onClick={() => handleJadurButton(std, 'returned')}
                            title="ডেটা এন্ট্রি টিম এন্ট্রি দিয়ে ক্লাসে ফিরিয়ে দিলে চাপ দিন"
                            className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                              readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                            } ${
                              daily?.jadurKagojDataEntered
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-slate-50 hover:bg-teal-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              {daily?.jadurKagojDataEntered ? 'এন্ট্রি ও ফেরত ✓' : 'এন্ট্রি ও ফেরত'}
                            </span>
                          </button>
                        </div>
                      </>
                    ) : (
                      /* MODE 2: Classroom Evaluation Without Attendance */
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Lesson Pass / Miss */}
                        <button
                          type="button"
                          disabled={busyStudentKey === `${std.id}_lesson`}
                          onClick={() => handleLessonStatus(std, 'passed')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 cursor-pointer ${
                            daily?.lessonStatus === 'passed'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>পড়া পেরেছে</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyStudentKey === `${std.id}_lesson`}
                          onClick={() => handleLessonStatus(std, 'missed')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 cursor-pointer ${
                            daily?.lessonStatus === 'missed'
                              ? 'bg-rose-700 text-white border-rose-700'
                              : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>পড়া পারে নাই</span>
                        </button>
                        {daily?.lessonStatus === 'missed' && (
                          <button
                            type="button"
                            onClick={() =>
                              openMissedGuardianAlert(std, {
                                cloudSynced: Boolean(cloudUser?.emailVerified && !lastCloudSyncIssue),
                                syncError: lastCloudSyncIssue || undefined,
                                noteText: daily?.noteBn,
                                subjectName: daily?.subjectNameBn || activeSubject || undefined,
                                dateStr: daily?.date || activeDate,
                              })
                            }
                            className="px-2.5 py-2 rounded-lg text-[11px] font-bold border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>অভিভাবককে জানান</span>
                          </button>
                        )}

                        {/* Homework Done / Missed */}
                        <button
                          type="button"
                          disabled={busyStudentKey === `${std.id}_hw_work`}
                          onClick={() => handleHomeworkStatus(std, 'done')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            daily?.homeworkStatus === 'done'
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-slate-50 hover:bg-teal-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          হোমওয়ার্ক ✓
                        </button>

                        <button
                          type="button"
                          disabled={busyStudentKey === `${std.id}_hw_work`}
                          onClick={() => handleHomeworkStatus(std, 'missed')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            daily?.homeworkStatus === 'missed'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-slate-50 hover:bg-amber-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          HW বাকি
                        </button>

                        {/* Handwriting Target / Good */}
                        <button
                          type="button"
                          disabled={readOnly || busyStudentKey === `${std.id}_handwriting`}
                          onClick={() =>
                            handleHandwritingQuickFlag(
                              std,
                              isHwTarget ? 'satisfactory' : 'below_standard'
                            )
                          }
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                            readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                          } ${
                            isHwTarget
                              ? 'bg-rose-700 text-white border-rose-700'
                              : 'bg-slate-50 hover:bg-rose-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>
                            {isHwTarget ? 'হাতের লেখা টার্গেট ✓' : 'হাতের লেখা টার্গেট'}
                          </span>
                        </button>

                        {/* Positive Prep Praise */}
                        <button
                          type="button"
                          disabled={readOnly || busyStudentKey === `${std.id}_positive`}
                          onClick={() => handlePositivePrepToggle(std)}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition inline-flex items-center gap-1 ${
                            readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                          } ${
                            daily?.positivePrep
                              ? 'bg-amber-400 text-slate-950 border-amber-500'
                              : 'bg-slate-50 hover:bg-amber-50 text-slate-800 border-slate-200'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{daily?.positivePrep ? 'প্রস্তুতি ভালো ★' : 'প্রস্তুতি ভালো'}</span>
                        </button>
                      </div>
                    )}

                    {/* Quick Note & 360 Scaling Drawer Button */}
                    <div className="flex items-center gap-1.5">
                      {(workMode === 'evaluation_no_attendance' || workMode === 'daily_checklist') && (
                        <input
                          type="text"
                          value={noteDrafts[std.id] ?? daily?.noteBn ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [std.id]: e.target.value }))
                          }
                          placeholder="ছোট মন্তব্য..."
                          className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => openStudentProfileModal(std)}
                        className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <TrendingUp className="w-3.5 h-3.5 text-indigo-700" />
                        <span>স্কেলিং ও টার্গেট</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )
      )}

      {/* INDIVIDUAL 360° STUDENT SCALING, CROSS-TEACHER TARGETS & TIMELINE MODAL */}
      {inspectedStudent && inspectedStats && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl">
            {/* Modal Top Profile Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3.5 min-w-0">
                <StudentAvatarThumb student={inspectedStudent} sizeClass="w-16 h-16" />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-teal-800">
                    একক শিক্ষার্থী ৩৬০° উন্নয়ন স্কেলিং ও যৌথ টার্গেট কার্ড
                  </div>
                  <h3 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] truncate">
                    {inspectedStudent.nameBn}
                  </h3>
                  <div className="text-xs text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2">
                    <span>
                      {sortedClasses.find((c) => c.id === inspectedStudent.classId)?.nameBn ||
                        inspectedStudent.classId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>রোল {toBengaliRoll(inspectedStudent.roll)}</span>
                    <span aria-hidden="true">·</span>
                    <span>শাখা {inspectedStudent.section || 'ক'}</span>
                    {inspectedStudent.guardianPhone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>অভিভাবক: {toBengaliNumber(inspectedStudent.guardianPhone)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right tabular-nums">
                  <div className="text-[11px] text-slate-500">সামগ্রিক প্রস্তুতি</div>
                  <div className="text-xl font-extrabold text-[#0F1E3D]">
                    {toBengaliNumber(computeReadinessScore(scaleDraft))}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedStudentId(null)}
                  aria-label="বন্ধ করুন"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Cumulative Event Totals */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 tabular-nums text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-slate-500">মোট হাজিরা</div>
                <div className="text-base font-bold text-slate-900 mt-0.5">
                  {toBengaliNumber(inspectedStats.attendancePresentDays)} দিন
                </div>
              </div>
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3">
                <div className="text-indigo-800">যাদুর কাগজ জমা</div>
                <div className="text-base font-bold text-indigo-950 mt-0.5">
                  {toBengaliNumber(inspectedStats.jadurKagojBroughtCount)} দিন
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                <div className="text-emerald-800">সঠিক পূরণ</div>
                <div className="text-base font-bold text-emerald-950 mt-0.5">
                  {toBengaliNumber(inspectedStats.jadurKagojCompletedCount)} দিন
                </div>
              </div>
              <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3">
                <div className="text-rose-800">আনেনি / জমা দেয়নি</div>
                <div className="text-base font-bold text-rose-800 mt-0.5">
                  {toBengaliNumber(inspectedStats.jadurKagojMissedCount)} দিন
                </div>
              </div>
              <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-3">
                <div className="text-teal-800">এন্ট্রি ফেরত / পড়া</div>
                <div className="text-base font-bold text-teal-950 mt-0.5">
                  {toBengaliNumber(inspectedStats.jadurKagojDataEnteredCount)} ·{' '}
                  {toBengaliNumber(inspectedStats.lessonPassedCount)}/
                  <span className="text-rose-700">
                    {toBengaliNumber(inspectedStats.lessonMissedCount)}
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3">
                <div className="text-amber-900">প্রস্তুতি ভালো ★</div>
                <div className="text-base font-bold text-amber-950 mt-0.5">
                  {toBengaliNumber(inspectedStats.positivePrepCount)} বার
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: 5-Axis Individual Skill Scaling */}
              <div className="lg:col-span-6 bg-slate-50/70 rounded-xl border border-slate-200 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 font-serif flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#0F1E3D]" />
                    <span>দক্ষতা স্কেলিং (৬টি মানদণ্ড · ১ থেকে ৫)</span>
                  </h4>
                  <span className="text-[11px] text-slate-500">গড় স্কেল নির্ধারণ করুন</span>
                </div>

                <div className="space-y-3">
                  {SCALE_AXIS_META.map((axis) => {
                    const curVal = scaleDraft[axis.key] ?? 3;
                    const autoJadurScale =
                      axis.key === 'jadurKagoj'
                        ? computeJadurKagojScaleFromStats({
                            broughtCount: inspectedStats.jadurKagojBroughtCount,
                            completedCount: inspectedStats.jadurKagojCompletedCount,
                            missedCount: inspectedStats.jadurKagojMissedCount,
                            consecutiveMissed: inspectedStats.jadurKagojConsecutiveMissed,
                            latestWasMissed: inspectedStats.jadurKagojConsecutiveMissed > 0,
                          })
                        : null;
                    return (
                      <div key={axis.key} className="bg-white rounded-lg border border-slate-200 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <div>
                            <div className="font-bold text-slate-900">{axis.labelBn}</div>
                            <div className="text-[11px] text-slate-500">{axis.descBn}</div>
                          </div>
                          <span className="font-bold text-[#0F1E3D] tabular-nums shrink-0">
                            {toBengaliNumber(curVal)}/৫ · {SCALE_LEVEL_LABELS[curVal]}
                          </span>
                        </div>

                        {axis.key === 'jadurKagoj' && (
                          <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] space-y-1 tabular-nums">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-slate-700">
                                জমা: <strong>{toBengaliNumber(inspectedStats.jadurKagojBroughtCount)}</strong> ·{' '}
                                পূরণ: <strong>{toBengaliNumber(inspectedStats.jadurKagojCompletedCount)}</strong> ·{' '}
                                <span className="text-rose-700 font-bold">
                                  আনেনি: {toBengaliNumber(inspectedStats.jadurKagojMissedCount)} দিন
                                </span>{' '}
                                · এন্ট্রি ফেরত: <strong>{toBengaliNumber(inspectedStats.jadurKagojDataEnteredCount)}</strong>
                              </span>
                              {!readOnly && autoJadurScale !== null && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setScaleDraft((prev) => ({ ...prev, jadurKagoj: autoJadurScale }))
                                  }
                                  className="text-indigo-800 font-bold underline hover:no-underline cursor-pointer"
                                >
                                  হিসাবকৃত স্কেল ({toBengaliNumber(autoJadurScale)}/৫) বসান
                                </button>
                              )}
                            </div>
                            <div className="text-slate-600">
                              যেদিন যাদুর কাগজ আনেনি হিসেবে চিহ্নিত হয়, সেদিন এই স্কেল স্বয়ংক্রিয়ভাবে ২ (বা পরপর ২+ দিন আনলে ১)-এ নেমে আসে।
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-5 gap-1.5">
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                setScaleDraft((prev) => ({ ...prev, [axis.key]: lvl }))
                              }
                              className={`py-1.5 rounded-md text-xs font-bold border transition tabular-nums ${
                                readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                              } ${
                                curVal === lvl
                                  ? lvl <= 2
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : lvl === 3
                                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                                    : 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {toBengaliNumber(lvl)}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    শিক্ষকের উন্নয়ন লক্ষ্য ও পরামর্শ (অভিভাবক ও প্রিন্সিপাল দেখবেন)
                  </label>
                  <textarea
                    rows={2}
                    disabled={readOnly}
                    value={goalNoteDraft}
                    onChange={(e) => setGoalNoteDraft(e.target.value)}
                    placeholder={
                      readOnly
                        ? 'কোনো পরামর্শ সংরক্ষিত নেই'
                        : 'যেমন: আগামী ১৫ দিন প্রতিদিন বাংলা ১ পৃষ্ঠা হাতের লেখা ও জাদুর কাগজ চেক করা হবে...'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs resize-none focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                  />
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    disabled={isSavingScales}
                    onClick={handleSaveStudentScales}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4 text-amber-300" />
                    <span>
                      {isSavingScales ? 'সংরক্ষণ হচ্ছে...' : '৫-মাত্রিক স্কেলিং ও লক্ষ্য সংরক্ষণ করুন'}
                    </span>
                  </button>
                )}
              </div>

              {/* Right: Shared Cross-Teacher Targets & History */}
              <div className="lg:col-span-6 space-y-4">
                <div className="bg-slate-50/70 rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-slate-900 font-serif flex items-center gap-1.5">
                      <Target className="w-4 h-4 text-rose-700" />
                      <span>সকল শিক্ষকের জন্য উন্মুক্ত যৌথ টার্গেট সিস্টেম</span>
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      যেকোনো শিক্ষক এখানে টার্গেট নির্ধারণ করলে অন্য বিষয়ের শিক্ষকেরা ও প্রিন্সিপাল তাৎক্ষণিক দেখতে পাবেন এবং উন্নতি হলে সম্পন্ন করতে পারবেন।
                    </p>
                  </div>

                  {!readOnly && (
                    <input
                      type="text"
                      value={targetNoteInput}
                      onChange={(e) => setTargetNoteInput(e.target.value)}
                      placeholder="টার্গেটের নির্দিষ্ট কারণ বা নির্দেশনা লিখুন (ঐচ্ছিক)..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  )}

                  <div className="space-y-2">
                    {(Object.keys(TARGET_AREA_META) as StudentTargetAreaKey[]).map((areaKey) => {
                      const meta = TARGET_AREA_META[areaKey];
                      const activeFlag = inspectedStats.activeTargets.find(
                        (t) => t.area === areaKey
                      );
                      const isActive = Boolean(activeFlag);
                      return (
                        <div
                          key={areaKey}
                          className={`rounded-lg border p-3 flex items-start justify-between gap-2.5 ${
                            isActive
                              ? 'bg-white border-rose-200'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-xs font-bold text-slate-900">
                              {meta.labelBn}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {activeFlag?.noteBn || meta.teacherActionBn}
                            </div>
                            {activeFlag && activeFlag.flaggedByNames.length > 0 && (
                              <div className="text-[11px] font-semibold text-rose-700">
                                চিহ্নিতকারী: {activeFlag.flaggedByNames.join(', ')}
                              </div>
                            )}
                          </div>
                          {readOnly ? (
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                                isActive
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-slate-50 text-slate-500 border-slate-200'
                              }`}
                            >
                              {isActive ? 'সক্রিয় টার্গেট' : 'স্বাভাবিক'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                toggleStudentTargetFlag({
                                  studentId: inspectedStudent.id,
                                  classId: inspectedStudent.classId,
                                  area: areaKey,
                                  active: !isActive,
                                  noteBn: targetNoteInput.trim() || undefined,
                                  teacherId,
                                  teacherNameBn,
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                                isActive
                                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700'
                                  : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                              }`}
                            >
                              {isActive ? 'উন্নতি হয়েছে ✓' : '+ টার্গেট যুক্ত'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Teacher Events Feed */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-teal-700" />
                    <span>সাম্প্রতিক শ্রেণি মূল্যায়ন ও জাদুর কাগজ ইভেন্ট</span>
                  </h4>
                  {inspectedStats.recentEvents.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      এই শিক্ষার্থীর জন্য এখনো কোনো শ্রেণি ইভেন্ট রেকর্ড হয়নি।
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto text-xs">
                      {inspectedStats.recentEvents.slice(0, 10).map((ev) => (
                        <div key={ev.id} className="py-2 space-y-0.5">
                          <div className="font-semibold text-slate-900">{ev.summaryBn}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums flex flex-wrap items-center gap-x-2">
                            <span>{ev.date}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ev.teacherNameBn}</span>
                            {ev.noteBn && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-700">{ev.noteBn}</span>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Instant Guardian Communication Modal on Unprepared Lesson */}
      {missedAlertDraft && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setMissedAlertDraft(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-rose-700 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 shrink-0" />
                  <span>তাৎক্ষণিক অভিভাবক যোগাযোগ</span>
                </h3>
                <p className="text-xs text-rose-100 mt-0.5">
                  {missedAlertDraft.student.nameBn} · রোল {toBengaliRoll(missedAlertDraft.student.roll)}
                  {missedAlertDraft.subjectName ? ` · ${missedAlertDraft.subjectName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMissedAlertDraft(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                  missedAlertDraft.cloudSynced
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                {missedAlertDraft.cloudSynced ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                )}
                <span>
                  {missedAlertDraft.cloudSynced
                    ? 'তথ্যটি সফলভাবে ক্লাউডে সিঙ্ক হয়েছে — প্রিন্সিপাল/ডেভেলপার পিসি ও অভিভাবক ড্যাশবোর্ডে তাৎক্ষণিক পৌঁছে গেছে।'
                    : `ক্লাউডে সিঙ্ক হয়নি (${missedAlertDraft.syncError || 'Google সাইন ইন প্রয়োজন'}) — নিচের WhatsApp/SMS দিয়ে এখনই অভিভাবককে সরাসরি জানিয়ে দিন।`}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>অভিভাবকের মোবাইল নম্বর</span>
                </label>
                <input
                  type="tel"
                  value={missedAlertDraft.phone}
                  onChange={(e) =>
                    setMissedAlertDraft((prev) =>
                      prev ? { ...prev, phone: e.target.value } : prev
                    )
                  }
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {missedAlertDraft.phone && !isValidBDMobile(missedAlertDraft.phone) && (
                  <p className="text-[11px] text-rose-700">
                    সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  অভিভাবকের জন্য বার্তা (প্রয়োজনে সম্পাদনা করুন)
                </label>
                <textarea
                  rows={5}
                  value={missedAlertDraft.message}
                  onChange={(e) =>
                    setMissedAlertDraft((prev) =>
                      prev ? { ...prev, message: e.target.value } : prev
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                {isValidBDMobile(missedAlertDraft.phone) ? (
                  <a
                    href={createWhatsAppUrl(missedAlertDraft.phone, missedAlertDraft.message)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp-এ পাঠান</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-3 py-2.5 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp-এ পাঠান</span>
                  </button>
                )}

                {isValidBDMobile(missedAlertDraft.phone) ? (
                  <a
                    href={createDeviceSmsUrl(missedAlertDraft.phone, missedAlertDraft.message)}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>SMS পাঠান</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="px-3 py-2.5 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    <span>SMS পাঠান</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(missedAlertDraft.message)
                      .then(() => {
                        setCopiedMissedMsg(true);
                        setTimeout(() => setCopiedMissedMsg(false), 2500);
                      })
                      .catch(() => {});
                  }}
                  className="px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  {copiedMissedMsg ? (
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" />
                  )}
                  <span>{copiedMissedMsg ? 'কপি হয়েছে ✓' : 'বার্তা কপি করুন'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

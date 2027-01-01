import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GraduationCap,
  FileCheck2,
  Printer,
  TableProperties,
  Users,
  BookOpen,
  HelpCircle,
  Download,
  ShieldCheck,
  Award,
  ArrowRight,
  MessageSquare,
  CalendarCheck,
  CalendarDays,
  FileSpreadsheet,
  BookMarked,
  CreditCard,
  QrCode,
  Receipt,
  ShieldAlert,
  LayoutGrid,
  FileBadge,
  Briefcase,
  Library,
  Volume2,
  VolumeX,
  UserCheck,
  Clock,
  Phone,
  X,
  BellRing,
  Activity,
  ChevronDown,
  ChevronUp,
  Database,
  LogIn,
  LogOut,
  PlusCircle,
  Timer,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Lock,
  Unlock,
  Link2,
  TrendingUp,
  Settings,
  Megaphone,
  Layers,
  Globe,
  User,
  SlidersHorizontal,
  Palette,
  ClipboardCheck,
  FileText,
  ScrollText,
  Wallet,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { SchoolSocialLinks } from './SchoolSocialLinks';
import { SchoolLogo } from './SchoolLogo';
import { DashboardWidget } from './DashboardWidget';
import { InviteLinkManager } from './InviteLinkManager';
import { CentralControlPanel } from './CentralControlPanel';
import { PrincipalClassroomMonitorSection } from './PrincipalClassroomMonitorSection';
import { MarkApprovalProgressSection } from './MarkApprovalProgressSection';
import { GuardianRoadmapResultPermissionCard } from './GuardianRoadmapResultPermissionCard';
import { ResultReviewCommentsPanel } from './ResultReviewCommentsPanel';
import { IdCardTemplateGallery } from './IdCardTemplateGallery';
import { TeacherStudentDevelopmentHub } from './TeacherStudentDevelopmentHub';
import { TeacherTermPrepAndAttendancePanel } from './TeacherTermPrepAndAttendancePanel';
import { TeacherMeritCommentsControlCard } from './TeacherMeritCommentsControlCard';
import { DeveloperFamilyLinkManager } from './DeveloperFamilyLinkManager';
import {
  DashboardKpiCard,
  DashboardSectionHeader,
  RoleDashboardCard,
} from './DashboardRoleCard';
import {
  RoutineClassTarget,
  TeacherRoutineReminderCard,
} from './TeacherRoutineReminderCard';
import { toBengaliNumber } from '../utils/bengali';
import {
  MASTER_CLASS_ROUTINE,
  ROUTINE_PERIODS,
  doesRoutineCellMatchTeacher,
} from '../data/masterClassRoutine';
import {
  speakBengaliSpeech,
  stopBengaliSpeech,
  subscribeSpeechPlayback,
  unlockMobileAudioAndSpeech,
} from '../utils/gatepassAudio';
import {
  LEAVE_TYPE_LABELS,
  STAFF_DESIGNATIONS,
  computeStaffWorkedMinutes,
  formatWorkedDurationBn,
  getDesignationMeta,
  getDesignationOrder,
  getDhakaTodayIso,
  normalizeStaffDesignation,
} from '../utils/staffDesignations';
import { StaffAccount, StaffAttendanceRecord, StaffLeaveRequest } from '../types';

export type DevPreviewMode =
  | 'developer'
  | 'principal'
  | 'entrepreneur'
  | 'expat_entrepreneur'
  | 'teacher'
  | 'employee'
  | 'student';

interface DashboardViewProps {
  onNavigate: (tab: string) => void;
  onOpenSettings: () => void;
  onOpenClassroomTarget?: (target: RoutineClassTarget) => void;
  reviewerNameBn?: string;
  onSelectPreview?: (mode: DevPreviewMode, targetId?: string) => void;
}

const STAFF_VOICE_PREF_KEY = 'dlikon_official_staff_voice_enabled';

function formatDhakaClockBn(ms: number): string {
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString('bn-BD');
  }
}

function getLogDhakaDateIso(timestampIso?: string, serverTimestamp?: number): string {
  const ms =
    typeof serverTimestamp === 'number' && serverTimestamp > 0
      ? serverTimestamp
      : timestampIso
      ? Date.parse(timestampIso)
      : NaN;
  if (!Number.isFinite(ms)) return '';
  return getDhakaTodayIso(new Date(ms));
}

function formatShortTimeBn(timestampIso?: string, serverTimestamp?: number): string {
  const ms =
    typeof serverTimestamp === 'number' && serverTimestamp > 0
      ? serverTimestamp
      : timestampIso
      ? Date.parse(timestampIso)
      : NaN;
  if (!Number.isFinite(ms)) return '';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString('bn-BD');
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenSettings,
  onOpenClassroomTarget,
  reviewerNameBn = 'প্রিন্সিপাল',
  onSelectPreview,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    syllabi,
    questionPapers,
    libraryMaterials,
    exportDatabaseBackup,
    selectedYear,
    staffAccounts,
    staffAttendance,
    staffLeaves,
    staffRequisitions,
    latestStaffConfirmation,
    staffConfirmationFeed,
    dismissStaffConfirmation,
    recordStaffAttendanceAction,
    reviewStaffLeave,
    refreshStaffOverview,
    attendanceRecords,
    securityLogs,
    cloudUser,
    cloudConnectionStatus,
    serverSyncStatus,
    lastSyncedTime,
    toggleGlobalDeviceLock,
    toggleDeveloperDataConfirmLock,
    publishSchoolPcDataToCloudAndLock,
    pullFullCloudDataNow,
  } = useSchool();

  const [staffVoiceEnabled, setStaffVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STAFF_VOICE_PREF_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [isVoicePlaying, setIsVoicePlaying] = useState(false);
  const [voiceAutoplayBlocked, setVoiceAutoplayBlocked] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedDesignationFilter, setSelectedDesignationFilter] = useState<string>('all');
  const [staffBoardMode, setStaffBoardMode] = useState<'today' | 'history'>('today');
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);
  const [pendingActionStaffId, setPendingActionStaffId] = useState<string | null>(null);

  // Principal Leave Approval Queue state
  const [leaveFilterStatus, setLeaveFilterStatus] = useState<
    'pending' | 'approved' | 'rejected' | 'all'
  >('pending');
  const [leaveDesignationFilter, setLeaveDesignationFilter] = useState<string>('all');
  const [leaveReviewNotes, setLeaveReviewNotes] = useState<Record<string, string>>({});
  const [busyLeaveId, setBusyLeaveId] = useState<string | null>(null);
  const [isRefreshingLeaves, setIsRefreshingLeaves] = useState(false);
  const [leaveActionFeedback, setLeaveActionFeedback] = useState<string | null>(null);
  const [isTogglingLock, setIsTogglingLock] = useState(false);
  const [lockControlFeedback, setLockControlFeedback] = useState<string | null>(null);
  const [isTogglingConfirmLock, setIsTogglingConfirmLock] = useState(false);
  const [confirmLockFeedback, setConfirmLockFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [isConfirmingCloudPush, setIsConfirmingCloudPush] = useState(false);
  const [isPushingSchoolPcCloud, setIsPushingSchoolPcCloud] = useState(false);
  const [isPullingCloudNow, setIsPullingCloudNow] = useState(false);
  const [adminSection, setAdminSection] = useState<
    | 'overview'
    | 'central_control'
    | 'operations'
    | 'academics'
    | 'classroom_hub'
    | 'guardian_links'
    | 'family_links'
    | 'id_card_designs'
    | 'security'
  >('overview');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<
    'all' | 'reports' | 'management' | 'academic' | 'profile'
  >('all');
  const [showAllSalariesTable, setShowAllSalariesTable] = useState(false);

  const mountedAtRef = useRef<number>(Date.now());
  const spokenEventIdRef = useRef<string | null>(null);

  useEffect(() => {
    return subscribeSpeechPlayback(setIsVoicePlaying);
  }, []);

  // 1-second live Dhaka clock + automatic ongoing work-duration tick
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const todayIso = getDhakaTodayIso(new Date(nowMs));
  const liveClockBn = formatDhakaClockBn(nowMs);

  // 1) All-Designation (1-9) Real-Time Staff Metrics & Cumulative Work Hours
  const {
    activeStaffList,
    presentStaffRecords,
    totalStaffCount,
    presentCount,
    pendingCount,
    onDutyCount,
    checkedOutCount,
    todayTotalWorkedMinutes,
    allTimeTotalWorkedMinutes,
    designationSummaries,
    staffDirectoryRows,
    fallbackTodayMessage,
  } = useMemo(() => {
    const activeStaff = staffAccounts.filter((a) => a && a.status !== 'pending');
    const todayRecs = staffAttendance.filter((r) => r && r.date === todayIso);
    const todayByStaffId = new Map<string, StaffAttendanceRecord>();
    for (const rec of todayRecs) {
      if (!rec?.staffId) continue;
      if (!todayByStaffId.has(rec.staffId)) {
        todayByStaffId.set(rec.staffId, rec);
      }
    }

    // Cumulative historical hours across ALL saved days in DB
    const cumulativeByStaffId = new Map<
      string,
      { daysCount: number; completedDays: number; totalMinutes: number; lastDate: string }
    >();
    let allTimeMinutesSum = 0;

    for (const rec of staffAttendance) {
      if (!rec?.staffId) continue;
      const calc = computeStaffWorkedMinutes(rec, rec.date === todayIso ? nowMs : Date.now());
      allTimeMinutesSum += calc.minutes;
      const cur = cumulativeByStaffId.get(rec.staffId) || {
        daysCount: 0,
        completedDays: 0,
        totalMinutes: 0,
        lastDate: rec.date,
      };
      cur.daysCount += 1;
      if (rec.checkOutTime) cur.completedDays += 1;
      cur.totalMinutes += calc.minutes;
      if (rec.date > cur.lastDate) cur.lastDate = rec.date;
      cumulativeByStaffId.set(rec.staffId, cur);
    }

    // Merge registered active staff + any today check-ins without matching staffAccounts entry
    const combinedStaffMap = new Map<string, StaffAccount>();
    for (const st of activeStaff) {
      combinedStaffMap.set(st.id, st);
    }
    for (const rec of todayByStaffId.values()) {
      if (!combinedStaffMap.has(rec.staffId)) {
        combinedStaffMap.set(rec.staffId, {
          id: rec.staffId,
          staffCode: rec.staffCode || 'DL-STF',
          role: 'employee',
          nameBn: rec.staffNameBn,
          designationBn: rec.designationBn,
          phone: '',
          password: '',
          status: 'active',
          createdAt: rec.date,
        });
      }
    }

    const rows = Array.from(combinedStaffMap.values()).map((staff) => {
      const todayRec = todayByStaffId.get(staff.id) || null;
      const normalizedDesignation = normalizeStaffDesignation(
        todayRec?.designationBn || staff.designationBn
      );
      const order = getDesignationOrder(normalizedDesignation);
      const todayCalc = todayRec ? computeStaffWorkedMinutes(todayRec, nowMs) : null;
      const historyStats = cumulativeByStaffId.get(staff.id) || {
        daysCount: 0,
        completedDays: 0,
        totalMinutes: 0,
        lastDate: '',
      };
      return {
        staff,
        normalizedDesignation,
        designationOrder: order,
        todayRecord: todayRec,
        todayWorkedMinutes: todayCalc?.minutes ?? 0,
        isPresentToday: Boolean(todayRec),
        isOnDuty: Boolean(todayRec && !todayRec.checkOutTime),
        isCheckedOut: Boolean(todayRec && todayRec.checkOutTime),
        cumulativeDays: historyStats.daysCount,
        cumulativeCompletedDays: historyStats.completedDays,
        cumulativeMinutes: historyStats.totalMinutes,
        lastActiveDate: historyStats.lastDate,
      };
    });

    rows.sort(
      (a, b) =>
        a.designationOrder - b.designationOrder ||
        (b.todayRecord?.serverTimestamp || 0) - (a.todayRecord?.serverTimestamp || 0) ||
        a.staff.nameBn.localeCompare(b.staff.nameBn, 'bn')
    );

    const presentList = Array.from(todayByStaffId.values()).sort(
      (a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0)
    );

    const totalCount = rows.length;
    const presCount = rows.filter((r) => r.isPresentToday).length;
    const pendCount = Math.max(0, totalCount - presCount);
    const activeDutyCount = rows.filter((r) => r.isOnDuty).length;
    const doneDutyCount = rows.filter((r) => r.isCheckedOut).length;
    const todayMinutesSum = rows.reduce((sum, r) => sum + r.todayWorkedMinutes, 0);

    const desSummaries = STAFF_DESIGNATIONS.map((meta) => {
      const matched = rows.filter((r) => r.normalizedDesignation === meta.labelBn);
      const desPresent = matched.filter((r) => r.isPresentToday).length;
      const desMinutes = matched.reduce((sum, r) => sum + r.todayWorkedMinutes, 0);
      return {
        ...meta,
        totalCount: matched.length,
        presentCount: desPresent,
        todayMinutes: desMinutes,
      };
    });

    let fallbackMsg = '';
    if (presentList.length > 0) {
      const latestRec = presentList[0];
      const actionVerb =
        latestRec.action === 'checkout' || latestRec.checkOutTime
          ? 'প্রস্থান করেছেন'
          : 'প্রবেশ করেছেন';
      const timeLabel =
        latestRec.action === 'checkout' && latestRec.checkOutTime
          ? latestRec.checkOutTime
          : latestRec.checkInTime;
      const timePhrase = timeLabel ? ` (সময়: ${timeLabel})` : '';
      const durationPhrase =
        (latestRec.action === 'checkout' || latestRec.checkOutTime) && latestRec.workedDurationBn
          ? ` — মোট কর্মঘণ্টা: ${latestRec.workedDurationBn}`
          : '';
      fallbackMsg = `এইমাত্র ${normalizeStaffDesignation(latestRec.designationBn)} পদে দায়িত্বশীল ${latestRec.staffNameBn} ${actionVerb}${timePhrase}${durationPhrase}। মোট উপস্থিতির সংখ্যা ${toBengaliNumber(presCount)} জন, অপেক্ষমান সংখ্যা ${toBengaliNumber(pendCount)} জন।`;
    }

    return {
      activeStaffList: activeStaff,
      presentStaffRecords: presentList,
      totalStaffCount: totalCount,
      presentCount: presCount,
      pendingCount: pendCount,
      onDutyCount: activeDutyCount,
      checkedOutCount: doneDutyCount,
      todayTotalWorkedMinutes: todayMinutesSum,
      allTimeTotalWorkedMinutes: allTimeMinutesSum,
      designationSummaries: desSummaries,
      staffDirectoryRows: rows,
      fallbackTodayMessage: fallbackMsg,
    };
  }, [staffAccounts, staffAttendance, todayIso, nowMs]);

  // 2) Class-by-Class Live Student Attendance (merged DailyAttendance + Today Gatepass Scans)
  const {
    classAttendanceRows,
    totalStudentsPresentToday,
    totalStudentsLateToday,
    totalStudentsAbsentOrPendingToday,
    overallStudentAttendancePct,
    todayStudentScanCount,
  } = useMemo(() => {
    const studentById = new Map(students.map((s) => [s.id, s]));
    const todayAttRecords = Object.values(attendanceRecords).filter(
      (r) => r && r.date === todayIso
    );
    const todayLogs = securityLogs.filter(
      (l) => l && getLogDhakaDateIso(l.timestamp, l.serverTimestamp) === todayIso
    );

    const sortedClasses = [...classes].sort(
      (a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)
    );

    let globalPresent = 0;
    let globalLate = 0;
    let globalAbsentPending = 0;

    const rows = sortedClasses.map((cls) => {
      const classStudents = students
        .filter((s) => s.classId === cls.id)
        .sort((a, b) => Number(a.roll) - Number(b.roll));

      const attMapForClass: Record<string, { status: string; remarks?: string }> = {};
      for (const rec of todayAttRecords) {
        if (rec.classId === cls.id && rec.records) {
          Object.assign(attMapForClass, rec.records);
        }
      }

      const scanByStudent = new Map<
        string,
        { action: 'entry' | 'exit'; timeLabel: string; serverTs: number }
      >();
      let classLatestTime = '';
      let classLatestTs = 0;

      for (const log of todayLogs) {
        const resolvedClassId = log.classId || studentById.get(log.studentId)?.classId;
        if (resolvedClassId !== cls.id) continue;
        const tsMs =
          typeof log.serverTimestamp === 'number' && log.serverTimestamp > 0
            ? log.serverTimestamp
            : Date.parse(log.timestamp) || 0;
        const timeStr = formatShortTimeBn(log.timestamp, log.serverTimestamp);
        if (tsMs >= classLatestTs) {
          classLatestTs = tsMs;
          classLatestTime = timeStr;
        }
        const existingScan = scanByStudent.get(log.studentId);
        if (!existingScan || tsMs >= existingScan.serverTs) {
          scanByStudent.set(log.studentId, {
            action: log.action === 'exit' ? 'exit' : 'entry',
            timeLabel: timeStr,
            serverTs: tsMs,
          });
        }
      }

      let present = 0;
      let late = 0;
      let leave = 0;
      let absent = 0;
      let pending = 0;

      const studentStatuses = classStudents.map((st) => {
        const recEntry = attMapForClass[st.id];
        const scanInfo = scanByStudent.get(st.id);
        let status: 'present' | 'late' | 'leave' | 'absent' | 'pending' = 'pending';

        if (recEntry?.status === 'late') {
          status = 'late';
          late += 1;
          present += 1;
        } else if (recEntry?.status === 'present' || scanInfo) {
          status = 'present';
          present += 1;
        } else if (recEntry?.status === 'leave') {
          status = 'leave';
          leave += 1;
        } else if (recEntry?.status === 'absent') {
          status = 'absent';
          absent += 1;
        } else {
          status = 'pending';
          pending += 1;
        }

        return {
          student: st,
          status,
          scanAction: scanInfo?.action || null,
          scanTimeLabel: scanInfo?.timeLabel || '',
          remarks: recEntry?.remarks || '',
        };
      });

      const total = classStudents.length;
      const pct = total > 0 ? Math.round((present / total) * 100) : 0;

      globalPresent += present;
      globalLate += late;
      globalAbsentPending += absent + pending + leave;

      return {
        classObj: cls,
        totalStudents: total,
        presentCount: present,
        lateCount: late,
        leaveCount: leave,
        absentOrPendingCount: absent + pending + leave,
        percentage: pct,
        latestScanTime: classLatestTime,
        studentStatuses,
      };
    });

    const totalAll = students.length;
    const globalPct = totalAll > 0 ? Math.round((globalPresent / totalAll) * 100) : 0;

    return {
      classAttendanceRows: rows,
      totalStudentsPresentToday: globalPresent,
      totalStudentsLateToday: globalLate,
      totalStudentsAbsentOrPendingToday: globalAbsentPending,
      overallStudentAttendancePct: globalPct,
      todayStudentScanCount: todayLogs.length,
    };
  }, [classes, students, attendanceRecords, securityLogs, todayIso]);

  const filteredStaffRows = useMemo(() => {
    if (selectedDesignationFilter === 'all') return staffDirectoryRows;
    return staffDirectoryRows.filter(
      (r) => r.normalizedDesignation === selectedDesignationFilter
    );
  }, [staffDirectoryRows, selectedDesignationFilter]);

  const activeConfirmationMessage =
    latestStaffConfirmation?.messageBn || fallbackTodayMessage;

  useEffect(() => {
    if (!staffVoiceEnabled || !latestStaffConfirmation) return;
    if (latestStaffConfirmation.receivedAt < mountedAtRef.current) return;
    if (spokenEventIdRef.current === latestStaffConfirmation.eventId) return;

    spokenEventIdRef.current = latestStaffConfirmation.eventId;
    setVoiceAutoplayBlocked(false);
    speakBengaliSpeech(latestStaffConfirmation.messageBn, {
      onBlocked: () => {
        setVoiceAutoplayBlocked(true);
      },
    });
  }, [latestStaffConfirmation, staffVoiceEnabled]);

  const handleToggleStaffVoice = () => {
    const next = !staffVoiceEnabled;
    setStaffVoiceEnabled(next);
    try {
      localStorage.setItem(STAFF_VOICE_PREF_KEY, String(next));
    } catch {
      // Ignore storage failure
    }
    if (next) {
      unlockMobileAudioAndSpeech(true);
      setVoiceAutoplayBlocked(false);
    } else {
      stopBengaliSpeech();
      setVoiceAutoplayBlocked(false);
    }
  };

  const handlePlayStaffMessageNow = () => {
    if (!activeConfirmationMessage) return;
    unlockMobileAudioAndSpeech(true);
    setVoiceAutoplayBlocked(false);
    speakBengaliSpeech(activeConfirmationMessage, {
      onBlocked: () => {
        setVoiceAutoplayBlocked(true);
      },
    });
  };

  const handleQuickStaffAction = async (
    staff: StaffAccount,
    action: 'checkin' | 'checkout'
  ) => {
    setPendingActionStaffId(staff.id);
    try {
      await recordStaffAttendanceAction(
        {
          id: staff.id,
          staffCode: staff.staffCode,
          nameBn: staff.nameBn,
          designationBn: normalizeStaffDesignation(staff.designationBn),
        },
        action
      );
    } finally {
      setPendingActionStaffId(null);
    }
  };

  // Staff Leave Approval computations & actions
  const {
    sortedStaffLeaves,
    pendingLeaveRequests,
    approvedLeaveRequests,
    rejectedLeaveRequests,
    filteredLeaveRequests,
  } = useMemo(() => {
    const sorted = [...staffLeaves].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const pending = sorted.filter((l) => l.status === 'pending');
    const approved = sorted.filter((l) => l.status === 'approved');
    const rejected = sorted.filter((l) => l.status === 'rejected');
    const byStatus =
      leaveFilterStatus === 'all'
        ? sorted
        : sorted.filter((l) => l.status === leaveFilterStatus);
    const byDes =
      leaveDesignationFilter === 'all'
        ? byStatus
        : byStatus.filter(
            (l) => normalizeStaffDesignation(l.designationBn) === leaveDesignationFilter
          );
    return {
      sortedStaffLeaves: sorted,
      pendingLeaveRequests: pending,
      approvedLeaveRequests: approved,
      rejectedLeaveRequests: rejected,
      filteredLeaveRequests: byDes,
    };
  }, [staffLeaves, leaveFilterStatus, leaveDesignationFilter]);

  const handlePrincipalLeaveDecision = async (
    leave: StaffLeaveRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyLeaveId(leave.id);
    setLeaveActionFeedback(null);
    const noteText = (leaveReviewNotes[leave.id] || '').trim();
    try {
      const updated = await reviewStaffLeave(
        leave.id,
        decision,
        reviewerNameBn || 'প্রিন্সিপাল',
        noteText || undefined
      );
      if (updated) {
        setLeaveReviewNotes((prev) => {
          const next = { ...prev };
          delete next[leave.id];
          return next;
        });
        setLeaveActionFeedback(
          decision === 'approved'
            ? `${leave.staffNameBn}-এর ${toBengaliNumber(leave.daysCount)} দিনের ছুটির আবেদন অনুমোদিত হয়েছে এবং বেতন হিসাবে সমন্বিত হয়েছে।`
            : `${leave.staffNameBn}-এর ছুটির আবেদন বাতিল করা হয়েছে।`
        );
        setTimeout(() => setLeaveActionFeedback(null), 5000);
      }
    } finally {
      setBusyLeaveId(null);
    }
  };

  const handleManualLeaveRefresh = async () => {
    setIsRefreshingLeaves(true);
    try {
      await refreshStaffOverview();
    } finally {
      setIsRefreshingLeaves(false);
    }
  };

  const isGlobalLockOn = schoolInfo.alwaysLockDevices !== false;

  const handleToggleGlobalLock = async () => {
    setIsTogglingLock(true);
    setLockControlFeedback(null);
    try {
      const targetLocked = !isGlobalLockOn;
      const result = await toggleGlobalDeviceLock(targetLocked);
      if (result !== targetLocked) {
        setLockControlFeedback(
          'সার্ভার অনুমোদন পাওয়া যায়নি। অনুগ্রহ করে অফিসিয়াল সাইন আউট করে পুনরায় অফিসিয়াল আইডি দিয়ে সাইন ইন করুন।'
        );
      } else {
        setLockControlFeedback(
          result
            ? '✓ কঠোর ডিভাইস লক চালু হয়েছে — এখন থেকে শিক্ষার্থী ও স্টাফরা সাইন ইন করলেই ড্যাশবোর্ড লক্ড থাকবে এবং সাইন-আউট করতে পারবে না।'
            : '✓ ইনভাইট-সুরক্ষিত স্বাভাবিক মোড চালু হয়েছে — লগইন করা ডিভাইসগুলোতে অযথা লক থাকবে না, এবং প্রত্যেকে নিজের আলাদা ব্যক্তিগত লিংক ও পাসওয়ার্ড দিয়ে নিরাপদে ব্যবহার করতে পারবেন।'
        );
      }
      setTimeout(() => setLockControlFeedback(null), 6500);
    } finally {
      setIsTogglingLock(false);
    }
  };

  const isDeveloperDataConfirmedLocked = Boolean(schoolInfo.developerDataConfirmedLocked);

  const handleToggleDeveloperDataConfirmLock = async () => {
    setIsTogglingConfirmLock(true);
    setConfirmLockFeedback(null);
    try {
      const targetLocked = !isDeveloperDataConfirmedLocked;
      const res = await toggleDeveloperDataConfirmLock(targetLocked);
      setConfirmLockFeedback({ ok: res.ok, message: res.message });
      setTimeout(() => setConfirmLockFeedback(null), 6500);
    } finally {
      setIsTogglingConfirmLock(false);
    }
  };

  const handlePublishSchoolPcToCloudAndLock = async () => {
    setIsPushingSchoolPcCloud(true);
    setConfirmLockFeedback(null);
    try {
      const res = await publishSchoolPcDataToCloudAndLock();
      setConfirmLockFeedback({ ok: res.ok, message: res.message });
      setIsConfirmingCloudPush(false);
    } finally {
      setIsPushingSchoolPcCloud(false);
    }
  };

  const handlePullFullCloudNow = async () => {
    setIsPullingCloudNow(true);
    setConfirmLockFeedback(null);
    try {
      const res = await pullFullCloudDataNow();
      setConfirmLockFeedback({ ok: res.ok, message: res.message });
    } finally {
      setIsPullingCloudNow(false);
    }
  };

  const totalStudents = students.length;
  const totalClasses = classes.length;
  const totalSyllabi = syllabi.length;
  const totalQuestionPapers = questionPapers.length;

  const openSecurityInviteSection = () => {
    setAdminSection('security');
    setTimeout(() => {
      document.getElementById('invite-link-generator')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const openLeaveApprovalsSection = () => {
    setAdminSection('operations');
    setTimeout(() => {
      document.getElementById('principal-leave-approvals')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const actionCategories: Array<{
    id: 'reports' | 'management' | 'academic' | 'profile';
    title: string;
    subtitle: string;
    icon: React.ElementType;
    accentBg: string;
    accentText: string;
    items: Array<{
      id: string;
      title: string;
      desc: string;
      meta: string;
      icon: React.ElementType;
      onClick: () => void;
    }>;
  }> = [
    {
      id: 'reports',
      title: 'রিপোর্ট ও অর্থ',
      subtitle: 'আর্থিক আদায়, খেলাপি তালিকা, মেধাক্রম ও উপস্থিতি প্রতিবেদন',
      icon: TrendingUp,
      accentBg: 'bg-teal-50',
      accentText: 'text-teal-700',
      items: [
        {
          id: 'executive_overview',
          title: 'নির্বাহী বিশ্লেষণ',
          desc: 'প্রতিষ্ঠানের সামগ্রিক অগ্রগতি, আয়-ব্যয় ও মূল সূচকের সারসংক্ষেপ',
          meta: 'রিপোর্ট · ড্যাশবোর্ড',
          icon: Activity,
          onClick: () => onNavigate('executive_overview'),
        },
        {
          id: 'daily_report',
          title: 'দৈনিক ফি আদায় ও খতিয়ান',
          desc: 'আজকের মোট আদায়, নগদ ও অনলাইন হিসাব, খাতভিত্তিক আয় ও A4 সমাপনী প্রিন্ট',
          meta: 'ক্যাশ রিপোর্ট · প্রিন্ট',
          icon: Receipt,
          onClick: () => onNavigate('daily_report'),
        },
        {
          id: 'fees',
          title: 'বকেয়া ও ফি আদায়',
          desc: 'শিক্ষার্থীর বকেয়া যাচাই, পেমেন্ট গ্রহণ, মানি রিসিট ও ডিউ স্লিপ প্রিন্ট',
          meta: 'মানি রিসিট · ডিউ স্লিপ',
          icon: CreditCard,
          onClick: () => onNavigate('fees'),
        },
        {
          id: 'defaulters',
          title: 'ফি খেলাপি তালিকা',
          desc: 'দীর্ঘমেয়াদী (৩০+ দিন) বকেয়া পর্যবেক্ষণ, নোটিশ এসএমএস ও রিকভারি খতিয়ান',
          meta: 'বকেয়া তদারকি · SMS',
          icon: ShieldAlert,
          onClick: () => onNavigate('defaulters'),
        },
        {
          id: 'tabulation',
          title: 'ট্যাবুল্যাশন শিট',
          desc: 'সকল শিক্ষার্থীর বিষয়ভিত্তিক নম্বর ও মেধাক্রম মাস্টার শিট',
          meta: 'Excel · প্রিন্ট',
          icon: TableProperties,
          onClick: () => onNavigate('tabulation'),
        },
        {
          id: 'attendance',
          title: 'শিক্ষার্থী হাজিরা ও উপস্থিতি',
          desc: 'দৈনিক ডিজিটাল হাজিরা এন্ট্রি, মাসিক শিট ও প্রোগ্রেস কার্ড সমন্বয়',
          meta: 'দৈনিক · মাসিক রিপোর্ট',
          icon: CalendarCheck,
          onClick: () => onNavigate('attendance'),
        },
      ],
    },
    {
      id: 'management',
      title: 'ম্যানেজমেন্ট ও নিরাপত্তা',
      subtitle: 'স্টাফ, শিক্ষার্থী, রেফারেল লিংক, সময়সূচি ও প্রবেশাধিকার নিয়ন্ত্রণ',
      icon: Briefcase,
      accentBg: 'bg-indigo-50',
      accentText: 'text-indigo-700',
      items: [
        {
          id: 'central_control',
          title: 'সেন্ট্রাল কন্ট্রোল প্যানেল',
          desc: 'প্রিন্সিপাল, পার্টনার, প্রবাসী, শিক্ষক, কর্মচারী ও অভিভাবকদের অবস্থা দেখা ও দূর থেকে সহায়তা',
          meta: 'লাইভ · রিমোট কন্ট্রোল',
          icon: SlidersHorizontal,
          onClick: () => {
            setAdminSection('central_control');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        },
        {
          id: 'guardian_links',
          title: 'অভিভাবক অ্যাপ লিংক (বই উৎসব)',
          desc: 'শ্রেণি ও শিক্ষার্থী বেছে সরাসরি অভিভাবকের জন্য WhatsApp/কপি অ্যাপ লিংক তৈরি করুন',
          meta: 'শিক্ষার্থী · অভিভাবক',
          icon: Link2,
          onClick: () => {
            setAdminSection('guardian_links');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        },
        {
          id: 'family_links',
          title: 'পরিবার ও ভাইবোন সংযুক্তি',
          desc: 'একমাত্র ডেভেলপার নিয়ন্ত্রিত একই পরিবারের একাধিক সন্তান যুক্ত ও বিচ্ছিন্নকরণ (ভবিষ্যৎ ছাড় পলিসির ভিত্তি)',
          meta: 'অফিসিয়াল · একাধিক সন্তান',
          icon: Users,
          onClick: () => {
            setAdminSection('family_links');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        },
        {
          id: 'invite_links',
          title: 'রেফারেল ও সাইন-আপ লিংক',
          desc: 'নাম, রোল ও ইনডেক্স নম্বর দিয়ে নিরাপদ ব্যক্তিগত সাইন-আপ লিংক তৈরি ও শেয়ার করুন',
          meta: 'ইনভাইট · WhatsApp',
          icon: Link2,
          onClick: () => onNavigate('invite_links'),
        },
        {
          id: 'staff_management',
          title: 'স্টাফ ও সাইন-আপ অনুমোদন',
          desc: 'শিক্ষক ও স্টাফ অ্যাকাউন্ট তৈরি, হাজিরা তদারকি ও নতুন আবেদন অনুমোদন',
          meta: `অনুমোদন · ${toBengaliNumber(pendingLeaveRequests.length)}টি ছুটি`,
          icon: Briefcase,
          onClick: () => onNavigate('staff_management'),
        },
        {
          id: 'students',
          title: 'শিক্ষার্থী তথ্য ব্যবস্থাপনা',
          desc: 'সকল শ্রেণির শিক্ষার্থী তালিকা, ছবি ও তথ্য সম্পাদনা এবং এক্সেল আপলোড',
          meta: `${toBengaliNumber(totalStudents)} জন শিক্ষার্থী`,
          icon: Users,
          onClick: () => onNavigate('students'),
        },
        {
          id: 'bulk_upload',
          title: 'বাল্ক শিক্ষার্থী আপলোড',
          desc: 'Excel/CSV ফাইল থেকে এক ক্লিকে একাধিক শ্রেণির শিক্ষার্থী তথ্য যোগ করুন',
          meta: 'Excel · CSV',
          icon: FileSpreadsheet,
          onClick: () => onNavigate('bulk_upload'),
        },
        {
          id: 'subjects',
          title: 'বিষয় ব্যবস্থাপনা',
          desc: 'শ্রেণিভিত্তিক বিষয় যোগ, সম্পাদনা, পূর্ণমান ও মাসিক পরীক্ষার মান নির্ধারণ',
          meta: `${toBengaliNumber(totalClasses)}টি শ্রেণি`,
          icon: BookMarked,
          onClick: () => onNavigate('subjects'),
        },
        {
          id: 'student_id_cards',
          title: 'স্টুডেন্ট আইডি কার্ড জেনারেটর',
          desc: 'এপিঠ-ওপিঠ কিউআর কোডসহ স্মার্ট স্টুডেন্ট আইডি কার্ড তৈরি ও প্রিন্ট',
          meta: 'QR · প্রিন্ট রেডি',
          icon: CreditCard,
          onClick: () => onNavigate('student_id_cards'),
        },
        {
          id: 'id_card_designs',
          title: 'আইডি কার্ড ডিজাইন টেমপ্লেট',
          desc: 'ক্যানভা-স্টাইলের ৬টি প্রিমিয়াম আইডি কার্ড ডিজাইন দেখে এক ক্লিকে অনুমোদন করুন',
          meta: '৬টি ডিজাইন · প্রিভিউ',
          icon: Palette,
          onClick: () => {
            setAdminSection('id_card_designs');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        },
        {
          id: 'qr_scanner',
          title: 'QR গেটপাস স্ক্যানার',
          desc: 'স্মার্টফোন ক্যামেরা ও বারকোড স্ক্যানার দিয়ে তাৎক্ষণিক প্রবেশ-প্রস্থান হাজিরা',
          meta: 'লাইভ ক্যামেরা স্ক্যান',
          icon: QrCode,
          onClick: () => onNavigate('qr_scanner'),
        },
        {
          id: 'digital_security',
          title: 'ডিজিটাল সিকিউরিটি গেটপাস',
          desc: 'QR গেটপাস স্ক্যান, প্রবেশ-প্রস্থান লগ ও ক্যাম্পাস নিরাপত্তা মনিটরিং',
          meta: 'লাইভ স্ক্যান · নিরাপত্তা',
          icon: ShieldCheck,
          onClick: () => onNavigate('digital_security'),
        },
      ],
    },
    {
      id: 'academic',
      title: 'একাডেমিক ও পরীক্ষা',
      subtitle: 'নম্বর এন্ট্রি, রেজাল্ট কার্ড, প্রবেশপত্র, সিলেবাস ও ডিজিটাল লাইব্রেরি',
      icon: BookOpen,
      accentBg: 'bg-sky-50',
      accentText: 'text-sky-700',
      items: [
        {
          id: 'marks_entry',
          title: 'মার্ক এন্ট্রি ফরম',
          desc: 'পরীক্ষার খাতা মূল্যায়নের পর বিষয়ভিত্তিক নম্বর এন্ট্রি ও স্বয়ংক্রিয় হিসাব',
          meta: '৮০% · ২০% হিসাব',
          icon: FileCheck2,
          onClick: () => onNavigate('marks_entry'),
        },
        {
          id: 'results',
          title: 'রেজাল্ট কার্ড ও চার্ট',
          desc: 'একক বা সকল শ্রেণির রেজাল্ট কার্ড প্রিন্ট এবং পারফরম্যান্স বিশ্লেষণ',
          meta: 'PDF · প্রিন্ট',
          icon: Printer,
          onClick: () => onNavigate('results'),
        },
        {
          id: 'final_merit_slip',
          title: 'চূড়ান্ত মেধাক্রম পত্র',
          desc: 'বার্ষিক/সাময়িক চূড়ান্ত মূল্যায়ন ও মেধাক্রম স্লিপ প্রস্তুত ও প্রিন্ট',
          meta: 'মেধা তালিকা · প্রিন্ট',
          icon: Award,
          onClick: () => onNavigate('final_merit_slip'),
        },
        {
          id: 'notice_board_result',
          title: 'নোটিশ বোর্ড রেজাল্ট (A4)',
          desc: '১ম, ২য় ও বার্ষিক মিলিয়ে হাজিরা, উত্তীর্ণ শ্রেণি ও নতুন রোলসহ একাধিক A4 পাতায় প্রিন্টযোগ্য ফলাফল',
          meta: 'বোর্ডে প্রিন্ট · PDF',
          icon: Printer,
          onClick: () => onNavigate('notice_board_result'),
        },
        {
          id: 'book_distribution',
          title: 'বই বিতরণী তথ্যছক ও প্রিন্ট',
          desc: 'উত্তীর্ণদের শ্রেণি, রোল, নাম অনুযায়ী পিতা-মাতা, মোবাইল ও স্বাক্ষর সংগ্রহের প্রিন্টযোগ্য রেজিস্টার',
          meta: 'শ্রেণিভিত্তিক · A4',
          icon: BookOpen,
          onClick: () => onNavigate('book_distribution'),
        },
        {
          id: 'student_certificates',
          title: 'ছাড়পত্র ও প্রশংসাপত্র জেনারেটর',
          desc: 'বর্তমান বা গত সেশনের (প্রমোশন-পূর্ব) ও প্রাক্তন শিক্ষার্থীদের ছাড়পত্র (TC), প্রশংসাপত্র ও চারিত্রিক সনদ তৈরি ও প্রিন্ট',
          meta: 'TC · প্রশংসাপত্র · A4',
          icon: ScrollText,
          onClick: () => onNavigate('student_certificates'),
        },
        {
          id: 'classroom_lesson_hub',
          title: 'ক্লাসরুম ম্যানেজমেন্ট ও লেসন প্ল্যান',
          desc: 'সকল শিক্ষকের লেসন প্ল্যান পর্যালোচনা, মেন্টর মন্তব্য ও ১৮টি প্র্যাকটিক্যাল ক্লাসরুম কৌশল',
          meta: 'প্লেবুক · নোটবুক · টাইমার',
          icon: ClipboardCheck,
          onClick: () => onNavigate('classroom_lesson_hub'),
        },
        {
          id: 'class_routine',
          title: 'প্রকাশিত ক্লাস রুটিন (প্লে–নবম)',
          desc: 'শিক্ষকভিত্তিক পিরিয়ড তালিকা, পূর্ণ মাস্টার রুটিন, PDF ডাউনলোড ও মূল হাতে লেখা কপি',
          meta: '১১ পিরিয়ড · A4 PDF',
          icon: CalendarDays,
          onClick: () => onNavigate('class_routine'),
        },
        {
          id: 'session_rollover',
          title: 'নতুন শিক্ষাবর্ষ চালু (প্রমোশন)',
          desc: 'চূড়ান্ত ফলাফল অনুযায়ী সকল শিক্ষার্থীকে নতুন শ্রেণি ও মেধাভিত্তিক নতুন রোলে এক ক্লিকে উন্নীত করুন',
          meta: '২০২৬ → ২০২৭',
          icon: GraduationCap,
          onClick: () => onNavigate('session_rollover'),
        },
        {
          id: 'admit_card',
          title: 'এডমিট কার্ড জেনারেটর',
          desc: 'একটি A4 পাতায় ৪টি করে এপিঠ-ওপিঠ প্রবেশপত্র ও নিয়মাবলী প্রিন্ট',
          meta: '৪টি/A4 · প্রিন্ট',
          icon: FileBadge,
          onClick: () => onNavigate('admit_card'),
        },
        {
          id: 'seat_plan',
          title: 'আসন বিন্যাস স্লিপ',
          desc: 'ছবি ও রোলসহ একটি A4 পাতায় ৮টি করে পরীক্ষার আসন বিন্যাস স্লিপ',
          meta: '৮টি/A4 · ছবিসহ',
          icon: LayoutGrid,
          onClick: () => onNavigate('seat_plan'),
        },
        {
          id: 'party_badge',
          title: 'ব্যাজ মেকার',
          desc: 'শিক্ষার্থীর ছবি ও QR কোডসহ প্রতি A4 পাতায় ১২টি প্রিন্টযোগ্য ব্যাজ তৈরি করুন',
          meta: '১২টি/A4 · PDF',
          icon: Award,
          onClick: () => onNavigate('party_badge'),
        },
        {
          id: 'syllabus',
          title: 'সিলেবাস ও মানবণ্টন',
          desc: 'সাময়িক ও বার্ষিক পরীক্ষার বিষয়ভিত্তিক পাঠ্যক্রম ও মানবণ্টন ব্যবস্থাপনা',
          meta: `${toBengaliNumber(totalSyllabi)}টি সিলেবাস`,
          icon: BookOpen,
          onClick: () => onNavigate('syllabus'),
        },
        {
          id: 'question_papers',
          title: 'প্রশ্নপত্র প্রস্তুতকারক',
          desc: 'সৃজনশীল, বহুনির্বাচনী ও সংক্ষিপ্ত প্রশ্নপত্র তৈরি ও প্রিন্ট',
          meta: `${toBengaliNumber(totalQuestionPapers)}টি প্রশ্নপত্র`,
          icon: HelpCircle,
          onClick: () => onNavigate('question_papers'),
        },
        {
          id: 'classroom_hub',
          title: 'যাদুর কাগজ ও দৈনিক শ্রেণিকক্ষ',
          desc: 'প্রথম ঘণ্টার হাজিরা, পড়া না পারা, হাতের লেখা, পিটি, আচরণ, রিডিং, ডাইরী ও স্কেলিং (১–৫)',
          meta: 'শিক্ষক টুল · লাইভ',
          icon: ClipboardCheck,
          onClick: () => {
            setAdminSection('classroom_hub');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          },
        },
        {
          id: 'notes',
          title: 'ক্লাস নোট ও লেকচার',
          desc: 'বিষয়ভিত্তিক ক্লাস নোট, লেকচার শিট ও পড়াশোনার সহায়িকা তৈরি ও ব্যবস্থাপনা',
          meta: 'লেকচার · নোট',
          icon: FileText,
          onClick: () => onNavigate('notes'),
        },
        {
          id: 'digital_library',
          title: 'ডিজিটাল লাইব্রেরি',
          desc: 'ই-বুক, PDF লেকচার শিট, নোট ও প্রশ্নব্যাংক আপলোড ও বিতরণ',
          meta: `${toBengaliNumber(libraryMaterials.length)}টি রিসোর্স`,
          icon: Library,
          onClick: () => onNavigate('digital_library'),
        },
      ],
    },
    {
      id: 'profile',
      title: 'প্রোফাইল ও যোগাযোগ',
      subtitle: 'ব্যক্তিগত হিসাব, আইডি কার্ড, নোটিশ বোর্ড, এসএমএস ও সেটিংস',
      icon: User,
      accentBg: 'bg-amber-50',
      accentText: 'text-amber-700',
      items: [
        {
          id: 'my_dashboard',
          title: 'আমার ড্যাশবোর্ড ও বেতন',
          desc: 'ব্যক্তিগত উপস্থিতি, কাজের সময়সূচি এবং মাসিক বেতন হিসাব',
          meta: 'প্রোফাইল · বেতন',
          icon: Timer,
          onClick: () => onNavigate('my_dashboard'),
        },
        {
          id: 'staff_profiles',
          title: 'প্রোফাইল, আইডি ও প্রত্যয়ন',
          desc: 'সকল শিক্ষক, প্রিন্সিপাল ও কর্মচারীর ছবিসহ প্রোফাইল, আইডি কার্ড ও সনদ',
          meta: 'আইডি কার্ড · সনদ',
          icon: UserCheck,
          onClick: () => onNavigate('staff_profiles'),
        },
        {
          id: 'notice_board',
          title: 'নোটিশ বোর্ড ও সম্মাননা ক্রেস্ট',
          desc: 'সম্মাননা ক্রেস্ট তালিকা (A4 প্রিন্ট) প্রকাশ ও কমন নোটিশ পরিচালনা',
          meta: 'ক্রেস্ট · A4 প্রিন্ট',
          icon: Megaphone,
          onClick: () => onNavigate('notice_board'),
        },
        {
          id: 'calendar',
          title: 'একাডেমিক ক্যালেন্ডার',
          desc: 'পরীক্ষার সময়সূচি, ছুটি, ফলাফল প্রকাশ ও বার্ষিক অনুষ্ঠানের তালিকা',
          meta: 'সময়সূচি · ছুটি',
          icon: CalendarDays,
          onClick: () => onNavigate('calendar'),
        },
        {
          id: 'sms',
          title: 'এসএমএস নোটিফিকেশন',
          desc: 'অভিভাবকদের কাছে ফলাফল সামারি ও জরুরি নোটিশ সরাসরি পাঠান',
          meta: 'অভিভাবক যোগাযোগ',
          icon: MessageSquare,
          onClick: () => onNavigate('sms'),
        },
        {
          id: 'settings',
          title: 'সেটিংস ও স্বাক্ষর কনফিগার',
          desc: 'প্রতিষ্ঠানের তথ্য, লোগো, প্রিন্সিপালের স্বাক্ষর ও ব্যাকআপ সেটিংস',
          meta: 'সিস্টেম সেটিংস',
          icon: Settings,
          onClick: onOpenSettings,
        },
      ],
    },
  ];

  const visibleActionCategories =
    activeCategoryFilter === 'all'
      ? actionCategories
      : actionCategories.filter((c) => c.id === activeCategoryFilter);

  const pendingRequisitionCount = staffRequisitions.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Executive Admin Header */}
      <div className="bg-[#0F1E3D] rounded-2xl p-5 sm:p-7 text-white border border-slate-700/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 min-w-0">
            <div className="w-[82px] h-[82px] shrink-0 flex items-center justify-center">
              <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={82} variant="dark-header" />
            </div>
            <div className="text-center sm:text-left space-y-1.5 min-w-0">
              <p className="text-xs font-medium text-amber-300/95 tabular-nums">
                {schoolInfo.established || 'স্থাপিত: ২০১৮'} · শিক্ষাবর্ষ {toBengaliNumber(selectedYear)} ইং · এডমিন কন্ট্রোল সেন্টার
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-serif text-white">
                {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                {schoolInfo.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
              </p>
              <p className="text-xs text-slate-300/90 tabular-nums">
                মোবাইল: {toBengaliNumber(schoolInfo.phone)} · ই-মেইল: {schoolInfo.email}
              </p>
            </div>
          </div>

          {/* 4 Essential Primary Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('marks_entry')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4 shrink-0" />
              <span>মার্ক এন্ট্রি</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/15 transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-amber-300 shrink-0" />
              <span>রেজাল্ট কার্ড</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('daily_report')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/15 transition cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>দৈনিক আদায়</span>
            </button>
            <button
              type="button"
              onClick={exportDatabaseBackup}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>ব্যাকআপ</span>
            </button>
          </div>
        </div>
        <SchoolSocialLinks
          variant="dark"
          className="mt-5 pt-4 border-t border-white/15"
        />
      </div>

      {/* Developer's Own Teacher & ICT Classes Workspace with Live Reminders & 66-Day Books */}
      <div className="space-y-2.5">
        <TeacherRoutineReminderCard
          teacherName="প্রিন্স_আকাশমেলা"
          variant="dark"
          onOpenClassPlan={(target) => {
            if (onOpenClassroomTarget) onOpenClassroomTarget(target);
            else onNavigate('classroom_lesson_hub');
          }}
          onOpenLifeReadiness={() => {
            if (onOpenClassroomTarget) {
              onOpenClassroomTarget({
                classId: 'class_6',
                subjectBn: 'Com + ICT + কৃষি',
                tab: 'life_readiness',
              });
            } else {
              onNavigate('classroom_lesson_hub');
            }
          }}
          onOpenFullRoutine={() => onNavigate('class_routine')}
        />
        <div className="bg-[#0B3235] rounded-2xl p-3 border border-teal-800/60 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {[
            { label: 'ক্লাস রুটিন', icon: CalendarDays, onClick: () => onNavigate('class_routine') },
            { label: 'রেডি বই ও প্ল্যান', icon: ClipboardCheck, onClick: () => onNavigate('classroom_lesson_hub') },
            { label: 'হাজিরা', icon: CalendarCheck, onClick: () => onNavigate('attendance') },
            { label: 'মার্ক এন্ট্রি', icon: FileCheck2, onClick: () => onNavigate('marks_entry') },
            { label: 'সিলেবাস', icon: BookOpen, onClick: () => onNavigate('syllabus') },
            { label: 'প্রশ্নপত্র', icon: HelpCircle, onClick: () => onNavigate('question_papers') },
            { label: 'ক্লাস নোট', icon: FileText, onClick: () => onNavigate('notes') },
            { label: 'লাইব্রেরি', icon: Library, onClick: () => onNavigate('digital_library') },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.label}
                type="button"
                onClick={tool.onClick}
                className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
              >
                <Icon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Developer Full Employee Salary Overview */}
      {(() => {
        const salariedStaff = staffAccounts
          .filter((st) => getDesignationMeta(st.designationBn).key !== 'education_entrepreneur')
          .sort(
            (a, b) =>
              getDesignationOrder(normalizeStaffDesignation(a.designationBn)) -
                getDesignationOrder(normalizeStaffDesignation(b.designationBn)) ||
              a.nameBn.localeCompare(b.nameBn, 'bn')
          );
        const setCount = salariedStaff.filter((s) => (Number(s.baseMonthlySalary) || 0) > 0).length;
        const zeroCount = salariedStaff.length - setCount;
        const totalBaseMonthly = salariedStaff.reduce(
          (sum, s) => sum + (Number(s.baseMonthlySalary) || 0),
          0
        );
        return (
          <div className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    এমপ্লয়ী বেতন তদারকি (ডেভেলপার ভিউ)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    বেতনভুক্ত স্টাফ: <strong>{toBengaliNumber(salariedStaff.length)} জন</strong> · নির্ধারিত:{' '}
                    <strong className="text-emerald-700">{toBengaliNumber(setCount)} জন</strong> · অনির্ধারিত (৳০):{' '}
                    <strong className="text-amber-700">{toBengaliNumber(zeroCount)} জন</strong> · মোট মূল বেতন:{' '}
                    <strong className="text-[#0F1E3D]">৳{toBengaliNumber(totalBaseMonthly)}</strong>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAllSalariesTable((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {showAllSalariesTable ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" /> সংক্ষিপ্ত করুন
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" /> সবাই দেখুন
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('staff_management')}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#1a2f59] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" /> বেতন ব্যবস্থাপনা
                </button>
              </div>
            </div>

            {showAllSalariesTable && (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left border-collapse tabular-nums">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2 px-3">নাম ও আইডি</th>
                      <th className="py-2 px-3">পদবি</th>
                      <th className="py-2 px-3 text-right">মূল বেতন</th>
                      <th className="py-2 px-3 text-right">OT রেট</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {salariedStaff.map((st) => {
                      const base = Number(st.baseMonthlySalary) || 0;
                      const ot = Number(st.overtimeHourlyRate) || 0;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3">
                            <div className="font-bold text-slate-900">{st.nameBn}</div>
                            <div className="text-[10px] font-mono text-slate-500">{st.staffCode}</div>
                          </td>
                          <td className="py-2 px-3 text-slate-700">
                            {normalizeStaffDesignation(st.designationBn)}
                          </td>
                          <td className="py-2 px-3 text-right font-bold whitespace-nowrap">
                            {base > 0 ? (
                              <span className="text-emerald-800">৳{toBengaliNumber(base)}</span>
                            ) : (
                              <span className="text-amber-700">৳০ (অনির্ধারিত)</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 whitespace-nowrap">
                            ৳{toBengaliNumber(ot)}/ঘণ্টা
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* Cohesive Responsive Quick-Action Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 leading-snug">
                {schoolInfo.activeAcademicYear === '২০২৭'
                  ? '২০২৭ শিক্ষাবর্ষ চালু রয়েছে · বই বিতরণ ও ফলাফল প্রস্তুত'
                  : 'চূড়ান্ত ফলাফল সম্পন্ন — নতুন শিক্ষাবর্ষ (২০২৭) ও বই বিতরণ'}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed mt-0.5">
                দ্রুত প্রমোশন, বই বিতরণী ছক, ছাড়পত্র, আইডি কার্ড ও প্রধান প্রশাসনিক টুলসে এক ক্লিকে প্রবেশ করুন
              </p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {[
            {
              label: 'নতুন শিক্ষাবর্ষ চালু',
              sub: 'প্রমোশন ও রোল আপডেট',
              icon: GraduationCap,
              primary: true,
              iconClass: 'bg-emerald-600 text-white',
              onClick: () => onNavigate('session_rollover'),
            },
            {
              label: 'বই বিতরণী তথ্যছক',
              sub: 'A4 প্রিন্ট শিট',
              icon: BookOpen,
              iconClass: 'bg-slate-100 text-[#0F1E3D]',
              onClick: () => onNavigate('book_distribution'),
            },
            {
              label: 'ছাড়পত্র ও প্রশংসাপত্র',
              sub: 'TC ও চারিত্রিক সনদ',
              icon: ScrollText,
              iconClass: 'bg-amber-50 text-amber-800',
              onClick: () => onNavigate('student_certificates'),
            },
            {
              label: 'নোটিশ বোর্ড রেজাল্ট',
              sub: 'শ্রেণিভিত্তিক ফলাফল',
              icon: Printer,
              iconClass: 'bg-sky-50 text-sky-800',
              onClick: () => onNavigate('notice_board_result'),
            },
            {
              label: 'স্টুডেন্ট আইডি কার্ড',
              sub: 'প্রিন্ট ও QR কার্ড',
              icon: CreditCard,
              iconClass: 'bg-indigo-50 text-indigo-800',
              onClick: () => onNavigate('student_id_cards'),
            },
            {
              label: 'QR গেটপাস স্ক্যানার',
              sub: 'হাজিরা ও অ্যালার্ট',
              icon: QrCode,
              iconClass: 'bg-teal-50 text-teal-800',
              onClick: () => onNavigate('qr_scanner'),
            },
            {
              label: 'অভিভাবক অ্যাপ লিংক',
              sub: 'রেফারেল ও সাইন-আপ',
              icon: Link2,
              iconClass: 'bg-sky-50 text-sky-800',
              onClick: () => {
                setAdminSection('guardian_links');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
            {
              label: 'যাদুর কাগজ ও শ্রেণিকক্ষ',
              sub: 'দৈনিক পাঠ মূল্যায়ন',
              icon: ClipboardCheck,
              iconClass: 'bg-emerald-50 text-emerald-800',
              onClick: () => {
                setAdminSection('classroom_hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
            {
              label: 'আইডি কার্ড ডিজাইন',
              sub: 'টেমপ্লেট গ্যালারি',
              icon: Palette,
              iconClass: 'bg-rose-50 text-rose-800',
              onClick: () => {
                setAdminSection('id_card_designs');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
            {
              label: 'পরিবার ও ভাইবোন',
              sub: 'অভিভাবক সংযোগ',
              icon: Users,
              iconClass: 'bg-slate-100 text-slate-800',
              onClick: () => {
                setAdminSection('family_links');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              },
            },
          ].map((action) => {
            const ActionIcon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className={`text-left rounded-xl border p-3 transition cursor-pointer flex items-center gap-2.5 min-w-0 group ${
                  action.primary
                    ? 'bg-[#0F1E3D] border-[#0F1E3D] text-white hover:bg-[#172C57]'
                    : 'bg-slate-50/60 border-slate-200 text-slate-800 hover:bg-slate-100/80 hover:border-slate-300'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${action.iconClass}`}
                >
                  <ActionIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate leading-tight">
                    {action.label}
                  </div>
                  <div
                    className={`text-[10px] truncate mt-0.5 leading-tight ${
                      action.primary ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {action.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean Workspace Section Switcher */}
      <div
        role="tablist"
        aria-label="এডমিন ড্যাশবোর্ড বিভাগসমূহ"
        className="flex items-center gap-1.5 p-1.5 bg-white border border-slate-200 rounded-xl overflow-x-auto scrollbar-none"
      >
        {(
          [
            { id: 'overview', label: 'সারাংশ ও মূল মেনু', icon: Layers },
            {
              id: 'central_control',
              label: 'সেন্ট্রাল কন্ট্রোল',
              icon: SlidersHorizontal,
              count: pendingLeaveRequests.length + pendingRequisitionCount,
            },
            {
              id: 'operations',
              label: 'লাইভ উপস্থিতি ও ছুটি',
              icon: Activity,
              count: pendingLeaveRequests.length,
            },
            { id: 'academics', label: 'মার্ক ও শ্রেণি তদারকি', icon: FileCheck2 },
            { id: 'classroom_hub', label: 'যাদুর কাগজ ও শ্রেণিকক্ষ', icon: ClipboardCheck },
            { id: 'guardian_links', label: 'অভিভাবক অ্যাপ লিংক', icon: Link2 },
            { id: 'family_links', label: 'পরিবার ও ভাইবোন', icon: Users },
            { id: 'id_card_designs', label: 'আইডি কার্ড ডিজাইন', icon: Palette },
            { id: 'security', label: 'নিরাপত্তা ও রেফারেল', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const TabIcon = tab.icon;
          const isActive = adminSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setAdminSection(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#0F1E3D] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <TabIcon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
              {'count' in tab && (tab.count ?? 0) > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none tabular-nums ${
                    isActive ? 'bg-amber-400 text-slate-950' : 'bg-rose-600 text-white'
                  }`}
                >
                  {toBengaliNumber(tab.count || 0)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ================= CENTRAL CONTROL PANEL TAB ================= */}
      {adminSection === 'central_control' && (
        <CentralControlPanel
          onSelectPreview={onSelectPreview}
          onNavigate={onNavigate}
          reviewerNameBn={reviewerNameBn}
        />
      )}

      {/* ================= ID CARD DESIGN GALLERY TAB ================= */}
      {adminSection === 'id_card_designs' && (
        <IdCardTemplateGallery onNavigate={onNavigate} />
      )}

      {/* ================= GUARDIAN APP LINK GENERATOR TAB (BOOK FESTIVAL) ================= */}
      {adminSection === 'guardian_links' && (
        <InviteLinkManager studentGuardianOnly />
      )}

      {/* ================= DEVELOPER-ONLY FAMILY & SIBLING LINKING TAB ================= */}
      {adminSection === 'family_links' && (
        <DeveloperFamilyLinkManager />
      )}

      {/* ================= DAILY CLASSROOM & JADUR KAGOJ HUB TAB ================= */}
      {adminSection === 'classroom_hub' && (
        <div className="space-y-6">
          <TeacherStudentDevelopmentHub
            teacherNameBn={reviewerNameBn || 'ডেভেলপার'}
            isDualRole
            readOnly={false}
          />
          <TeacherTermPrepAndAttendancePanel
            assignedClassIds={[]}
            staffDisplayName={reviewerNameBn || 'ডেভেলপার'}
            readOnly={false}
          />
          <TeacherMeritCommentsControlCard
            assignedClassIds={[]}
            staffDisplayName={reviewerNameBn || 'ডেভেলপার'}
            onNavigateToPrint={() => onNavigate('final_merit_slip')}
            readOnly={false}
          />
        </div>
      )}

      {/* ================= OVERVIEW: CLEAN KPIs + CATEGORIZED CARD MENU ================= */}
      {adminSection === 'overview' && (
        <div className="space-y-7">
          {/* 4-Card Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <DashboardKpiCard
              label="আজ উপস্থিত শিক্ষার্থী"
              value={`${toBengaliNumber(totalStudentsPresentToday)} / ${toBengaliNumber(totalStudents)}`}
              detail={`হার ${toBengaliNumber(overallStudentAttendancePct)}% · বাকি ${toBengaliNumber(totalStudentsAbsentOrPendingToday)} জন`}
              icon={GraduationCap}
              iconBgClass="bg-emerald-50"
              iconTextClass="text-emerald-700"
              detailClassName="text-emerald-700"
            />
            <DashboardKpiCard
              label="আজ উপস্থিত স্টাফ"
              value={`${toBengaliNumber(presentCount)} / ${toBengaliNumber(totalStaffCount)}`}
              detail={`কর্মরত ${toBengaliNumber(onDutyCount)} · অপেক্ষমান ${toBengaliNumber(pendingCount)} জন`}
              icon={UserCheck}
              iconBgClass="bg-indigo-50"
              iconTextClass="text-indigo-700"
              detailClassName="text-indigo-700"
            />
            <DashboardKpiCard
              label="প্রতিষ্ঠানের তথ্যভাণ্ডার"
              value={`${toBengaliNumber(totalClasses)}টি শ্রেণি`}
              detail={`সিলেবাস ${toBengaliNumber(totalSyllabi)} · প্রশ্নপত্র ${toBengaliNumber(totalQuestionPapers)}`}
              icon={BookOpen}
              iconBgClass="bg-sky-50"
              iconTextClass="text-sky-700"
              detailClassName="text-sky-700"
            />
            <DashboardKpiCard
              label="আজকের কর্মঘণ্টা ও ছুটি"
              value={formatWorkedDurationBn(todayTotalWorkedMinutes)}
              detail={`অপেক্ষমান ছুটি: ${toBengaliNumber(pendingLeaveRequests.length)}টি →`}
              icon={Timer}
              iconBgClass={pendingLeaveRequests.length > 0 ? 'bg-rose-50' : 'bg-amber-50'}
              iconTextClass={pendingLeaveRequests.length > 0 ? 'text-rose-700' : 'text-amber-700'}
              detailClassName={pendingLeaveRequests.length > 0 ? 'text-rose-700' : 'text-amber-700'}
              onClick={openLeaveApprovalsSection}
            />
          </div>

          {/* Role Preview Card Grid (Developer Exclusive) — surfaced prominently for quick role switching */}
          {onSelectPreview && (
            <section
              data-testid="developer-dashboard-preview-launcher"
              className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
            >
              <DashboardSectionHeader
                title="সকল রোলের ড্যাশবোর্ড প্রিভিউ"
                subtitle={`লগ-আউট ছাড়াই প্রতিটি রোলের আলাদা ড্যাশবোর্ড পরীক্ষা করুন · অপেক্ষমান রিকুইজিশন: ${toBengaliNumber(pendingRequisitionCount)}টি`}
                rightSlot={
                  pendingRequisitionCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => onSelectPreview('principal')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition"
                    >
                      <span>রিকুইজিশন পরীক্ষা করুন</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : undefined
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  {
                    mode: 'principal' as const,
                    title: 'প্রিন্সিপাল ড্যাশবোর্ড',
                    subtitle: 'ছুটি, মার্ক এন্ট্রি, রিকুইজিশন অনুমোদন ও সামগ্রিক তদারকি কেন্দ্র।',
                    icon: ShieldCheck,
                  },
                  {
                    mode: 'entrepreneur' as const,
                    title: 'শিক্ষা উদ্যোক্তা',
                    subtitle: 'প্রতিষ্ঠানের অগ্রগতি, আয়-ব্যয় প্রবাহ ও বোর্ড পরিচালনা পোর্টাল।',
                    icon: TrendingUp,
                  },
                  {
                    mode: 'expat_entrepreneur' as const,
                    title: 'প্রবাসী উদ্যোক্তা',
                    subtitle: 'বিদেশ থেকে দূরবর্তী পর্যবেক্ষণ, রিপোর্ট ও অংশীদারিত্ব ভিউ।',
                    icon: Globe,
                  },
                  {
                    mode: 'teacher' as const,
                    title: 'শিক্ষক ড্যাশবোর্ড',
                    subtitle: 'শ্রেণিকক্ষের হাজিরা, মার্ক এন্ট্রি ও যাদুর কাগজ মূল্যায়ন প্যানেল।',
                    icon: BookOpen,
                  },
                  {
                    mode: 'employee' as const,
                    title: 'অন্যান্য এমপ্লয়ী',
                    subtitle: 'ফি আদায়, বেতন বিবরণী, ছুটির আবেদন ও দাপ্তরিক দায়িত্ব।',
                    icon: Briefcase,
                  },
                  {
                    mode: 'student' as const,
                    title: 'অভিভাবক / শিক্ষার্থী',
                    subtitle: 'ফলাফল কার্ড, উপস্থিতি, শ্রেণি ডাইরী ও গেটপাস অ্যালার্ট।',
                    icon: Users,
                  },
                ].map((roleCard) => (
                  <RoleDashboardCard
                    key={roleCard.mode}
                    roleKey={roleCard.mode}
                    title={roleCard.title}
                    subtitle={roleCard.subtitle}
                    icon={roleCard.icon}
                    onClick={() => onSelectPreview(roleCard.mode)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Side-by-Side Analytics & Review Inbox on Wide Screens */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 min-w-0">
              <DashboardWidget onNavigate={onNavigate} />
            </div>
            <div className="xl:col-span-5 min-w-0">
              <ResultReviewCommentsPanel
                mode="developer_inbox"
                title="শিক্ষকদের রেজাল্ট সংশোধনী মন্তব্য ইনবক্স"
                subtitle="চূড়ান্ত মেধাক্রম পত্র ও নোটিশ বোর্ড রেজাল্ট দেখে শিক্ষকরা যেসব সংশোধনী মন্তব্য পাঠিয়েছেন সেগুলো এখানে দেখুন, উত্তর দিন ও সমাধান হিসেবে চিহ্নিত করুন।"
              />
            </div>
          </div>

          {/* Grouped Category Action Cards Hub */}
          <section className="space-y-5">
            <DashboardSectionHeader
              title="কার্যক্রম ও বিভাগসমূহ"
              subtitle="দ্রুত কাজ করার জন্য মূল মেনু ও বাটনগুলোকে লজিক্যাল ক্যাটাগরিতে সাজানো হয়েছে"
              rightSlot={
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto scrollbar-none shrink-0">
                  {(
                    [
                      { id: 'all', label: 'সকল বিভাগ' },
                      { id: 'reports', label: 'রিপোর্ট ও অর্থ' },
                      { id: 'management', label: 'ম্যানেজমেন্ট' },
                      { id: 'academic', label: 'একাডেমিক' },
                      { id: 'profile', label: 'প্রোফাইল' },
                    ] as const
                  ).map((filterItem) => (
                    <button
                      key={filterItem.id}
                      type="button"
                      onClick={() => setActiveCategoryFilter(filterItem.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        activeCategoryFilter === filterItem.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {filterItem.label}
                    </button>
                  ))}
                </div>
              }
            />

            <div className="space-y-5">
              {visibleActionCategories.map((category) => {
                const CatIcon = category.icon;
                return (
                  <div
                    key={category.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#0F1E3D] text-amber-300 flex items-center justify-center shrink-0">
                          <CatIcon className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif truncate">
                            {category.title}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">{category.subtitle}</p>
                        </div>
                      </div>
                      <span className="hidden sm:inline-block text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        {toBengaliNumber(category.items.length)}টি টুল
                      </span>
                    </div>

                    <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {category.items.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={item.onClick}
                            className="text-left bg-white rounded-xl border border-slate-200 p-4 hover:border-[#0F1E3D]/40 hover:bg-slate-50/60 transition-colors duration-150 flex flex-col justify-between gap-3 cursor-pointer group h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1E3D]/25"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-3">
                                <div
                                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${category.accentBg} ${category.accentText}`}
                                >
                                  <ItemIcon className="w-5 h-5" />
                                </div>
                                <span className="text-[11px] font-medium text-slate-400 pt-1 tabular-nums whitespace-nowrap">
                                  {item.meta}
                                </span>
                              </div>
                              <div>
                                <h4 className="text-sm font-bold text-slate-900 group-hover:text-[#0F1E3D] transition font-serif">
                                  {item.title}
                                </h4>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                  {item.desc}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center text-xs font-semibold text-[#0F1E3D] pt-2.5 border-t border-slate-100">
                              <span>প্রবেশ করুন</span>
                              <ArrowRight className="w-3.5 h-3.5 ml-1.5 transition-transform duration-150 group-hover:translate-x-1" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Quick Security & Backup Footer Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-slate-900 text-sm sm:text-base font-serif">
                  ডাটাবেস নিরাপত্তা ও ব্যাকআপ
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                  প্রতি সপ্তাহ বা পরীক্ষার পর ব্যাকআপ ফাইল ডাউনলোড করে সংরক্ষণ করুন এবং প্রতিষ্ঠানের লোগো ও স্বাক্ষর আপডেট রাখতে সেটিংস ব্যবহার করুন।
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openSecurityInviteSection}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-4 h-4 text-indigo-700" />
                <span>রেফারেল ও লক সেটিংস</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
              >
                <Settings className="w-4 h-4 text-amber-300" />
                <span>সেটিংস ও স্বাক্ষর</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SECURITY & REFERRAL LINKS TAB ================= */}
      {adminSection === 'security' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">

            {/* Card 1: Device Lock Policy */}
            <div
              data-testid="developer-device-lock-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isGlobalLockOn
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-sky-50 text-sky-700'
                  }`}
                >
                  {isGlobalLockOn ? <Lock className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      data-testid="developer-device-lock-status"
                      className={`font-bold ${
                        isGlobalLockOn ? 'text-emerald-700' : 'text-sky-700'
                      }`}
                    >
                      {isGlobalLockOn ? 'LOCKED' : 'INVITE SECURED'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500">ডেভেলপার: প্রিন্স_আকাশমেলা</span>
                  </div>
                  <h2 className="text-base font-bold font-serif text-slate-900">
                    {isGlobalLockOn
                      ? 'কঠোর ডিভাইস লক চালু'
                      : 'ইনভাইট-ভিত্তিক নিরাপদ প্রবেশাধিকার'}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isGlobalLockOn
                      ? 'শিক্ষার্থী ও এমপ্লয়ীরা সাইন ইন করলেই ড্যাশবোর্ড লক থাকবে—তারা সাইন আউট বা কমন লগিন পেজে ফিরতে পারবে না।'
                      : 'জোরপূর্বক স্মার্টফোন লক বন্ধ রয়েছে। নিচের রেফারেল লিংক থেকে প্রত্যেকের নাম, রোল ও ইনডেক্স দিয়ে আলাদা লিংক পাঠিয়ে নিরাপদে ব্যবহার করা যাবে।'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onNavigate('staff_management')}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Briefcase className="w-3.5 h-3.5 text-indigo-700" />
                  <span>স্টাফ ও আইডি তালিকা</span>
                </button>
                <button
                  type="button"
                  data-testid="developer-device-lock-toggle"
                  disabled={isTogglingLock}
                  onClick={handleToggleGlobalLock}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition ${
                    isGlobalLockOn
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-[#0F1E3D] hover:bg-slate-800 text-white'
                  }`}
                >
                  {isGlobalLockOn ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{isTogglingLock ? 'আপডেট হচ্ছে...' : 'ডিভাইস লক বন্ধ করুন'}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>{isTogglingLock ? 'আপডেট হচ্ছে...' : 'ডিভাইস লক চালু করুন'}</span>
                    </>
                  )}
                </button>
              </div>
              {lockControlFeedback && (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800">
                  {lockControlFeedback}
                </div>
              )}
            </div>

            {/* Card 2: Read-Only Confirm Lock */}
            <section
              data-testid="developer-confirm-readonly-lock-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isDeveloperDataConfirmedLocked
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {isDeveloperDataConfirmedLocked ? (
                    <Lock className="w-5 h-5" />
                  ) : (
                    <Unlock className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      data-testid="developer-confirm-readonly-status"
                      className={`font-bold ${
                        isDeveloperDataConfirmedLocked ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isDeveloperDataConfirmedLocked ? 'LOCKED (READ-ONLY)' : 'EDITABLE'}
                    </span>
                    {schoolInfo.developerDataConfirmedAt && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-slate-500">
                          {schoolInfo.developerDataConfirmedBy || 'ডেভেলপার'} ·{' '}
                          {new Date(schoolInfo.developerDataConfirmedAt).toLocaleString('bn-BD')}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-bold font-serif text-slate-900">
                    {isDeveloperDataConfirmedLocked
                      ? 'সবার জন্য Read-Only সুরক্ষা চালু'
                      : 'মূল তথ্য যাচাই ও Read-Only লক'}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isDeveloperDataConfirmedLocked
                      ? 'প্রিন্সিপাল, শিক্ষক ও অন্যান্যরা মূল তথ্য শুধু দেখতে ও প্রিন্ট করতে পারবেন—দৈনিক ৪-দফা চেকলিস্ট ও ডাইরী সচল রয়েছে।'
                      : 'সব মূল তথ্য যাচাই করে সঠিক পেলে Read-Only লক চালু করুন; এতে অন্য সবার এডিট বন্ধ থাকবে, শুধু দৈনিক চেকলিস্ট ও প্রিন্ট সচল থাকবে।'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  data-testid="developer-confirm-readonly-toggle"
                  disabled={isTogglingConfirmLock || isPushingSchoolPcCloud}
                  onClick={handleToggleDeveloperDataConfirmLock}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition ${
                    isDeveloperDataConfirmedLocked
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }`}
                >
                  {isDeveloperDataConfirmedLocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{isTogglingConfirmLock ? 'আপডেট হচ্ছে...' : 'এডিট পুনরায় সচল করুন'}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {isTogglingConfirmLock
                          ? 'নিশ্চিত করা হচ্ছে...'
                          : 'Read-Only লক চালু করুন'}
                      </span>
                    </>
                  )}
                </button>

                {!isConfirmingCloudPush ? (
                  <>
                    <button
                      type="button"
                      data-testid="school-pc-cloud-push-lock-trigger"
                      disabled={isPushingSchoolPcCloud || isTogglingConfirmLock || isPullingCloudNow}
                      onClick={() => setIsConfirmingCloudPush(true)}
                      className="px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition bg-[#0F1E3D] hover:bg-[#193870] text-amber-300 border border-sky-400/30"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>স্কুল পিসির তথ্য ক্লাউডে পুশ ও লক</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPullingCloudNow || isPushingSchoolPcCloud}
                      onClick={handlePullFullCloudNow}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isPullingCloudNow ? 'animate-spin' : ''}`} />
                      <span>{isPullingCloudNow ? 'ডেটা আনা হচ্ছে...' : 'ক্লাউড থেকে ডেটা আনুন'}</span>
                    </button>
                  </>
                ) : (
                  <div className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-950">
                    <span className="leading-relaxed">
                      <strong>সতর্কতা:</strong> এই পিসির সকল শিক্ষার্থী, নম্বর, সাবমিশন, মেরিট, হাজিরা, ফি ও রুটিন ক্লাউডে চূড়ান্ত হিসেবে আপলোড হবে এবং সব ধাপ সফল হলেই সবার জন্য <strong>Read-Only</strong> চালু হবে।
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isPushingSchoolPcCloud}
                        onClick={handlePublishSchoolPcToCloudAndLock}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#193870] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isPushingSchoolPcCloud ? 'animate-spin' : ''}`} />
                        <span>{isPushingSchoolPcCloud ? 'ক্লাউডে যাচ্ছে...' : 'হ্যাঁ, পুশ ও লক করুন'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPushingSchoolPcCloud}
                        onClick={() => setIsConfirmingCloudPush(false)}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-semibold cursor-pointer"
                      >
                        বাতিল
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {confirmLockFeedback && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold whitespace-pre-line leading-relaxed ${
                    confirmLockFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {confirmLockFeedback.message}
                </div>
              )}
            </section>
          </div>

          {/* Admin/Developer Permission Control for Guardian Roadmap Exam Results */}
          <GuardianRoadmapResultPermissionCard />

          {/* Directly Accessible Referral / Personal Invite Signup Link Generator */}
          <InviteLinkManager staffAccountsOverride={staffAccounts} />
        </div>
      )}

      {/* ================= LIVE OPERATIONS: ATTENDANCE & LEAVES TAB ================= */}
      {adminSection === 'operations' && (
      <section
        aria-label="লাইভ রিয়েলটাইম উপস্থিতি ও কর্মঘণ্টা ড্যাশবোর্ড"
        className="space-y-6"
      >
        {/* Top Real-Time Control Header & Live Clock */}
        <div className="bg-gradient-to-br from-[#081326] via-[#0F244A] to-[#1A3973] text-white rounded-2xl border border-sky-400/20 shadow-[0_10px_28px_-10px_rgba(15,30,61,0.40)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-white/10 ring-1 ring-sky-300/30 text-amber-300 rounded-xl shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base sm:text-lg font-bold text-white font-serif">
                  লাইভ রিয়েল-টাইম উপস্থিতি ও স্টাফ কর্মঘণ্টা ড্যাশবোর্ড
                </h2>
                <span className="inline-flex items-center gap-1.5 text-emerald-300 text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  লাইভ সিঙ্ক
                </span>
              </div>
              <p className="text-xs text-blue-100/85 mt-1 tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>তারিখ: {toBengaliNumber(todayIso)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-white/95 font-medium">
                  <Database className="w-3.5 h-3.5 text-sky-300" />
                  স্থায়ী ডাটাবেজ:{' '}
                  {cloudUser?.emailVerified && cloudConnectionStatus === 'connected'
                    ? 'সার্ভার + ক্লাউড সংরক্ষিত'
                    : serverSyncStatus === 'synced'
                    ? 'সার্ভার ডাটাবেজ সংরক্ষিত'
                    : 'লোকাল + অটো-সিঙ্ক'}
                  {lastSyncedTime ? ` (${lastSyncedTime})` : ''}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-white/10 ring-1 ring-sky-300/25 text-amber-300 text-xs font-bold tabular-nums flex items-center gap-1.5 whitespace-nowrap backdrop-blur-xs">
              <Clock className="w-3.5 h-3.5" />
              <span>{liveClockBn}</span>
            </div>

            <button
              type="button"
              onClick={handleToggleStaffVoice}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                staffVoiceEnabled
                  ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/40 hover:bg-emerald-500/30'
                  : 'bg-white/10 text-blue-100 border-white/20 hover:bg-white/20'
              }`}
            >
              {staffVoiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-blue-200" />
              )}
              {staffVoiceEnabled ? 'ভয়েস ঘোষণা চালু' : 'ভয়েস মিউট'}
            </button>

            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('principal-leave-approvals');
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              aria-label={`ছুটির অনুমোদন (${toBengaliNumber(pendingLeaveRequests.length)}টি অপেক্ষমান)`}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                pendingLeaveRequests.length > 0
                  ? 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300 shadow-xs'
                  : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
              }`}
            >
              <CalendarCheck
                className={`w-3.5 h-3.5 ${
                  pendingLeaveRequests.length > 0 ? 'text-slate-900' : 'text-sky-300'
                }`}
              />
              <span>ছুটির অনুমোদন</span>
              {pendingLeaveRequests.length > 0 ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold leading-none tabular-nums">
                  <BellRing className="w-2.5 h-2.5 shrink-0" />
                  <span>{toBengaliNumber(pendingLeaveRequests.length)} নতুন</span>
                </span>
              ) : (
                <span className="text-[11px] text-blue-200">(০)</span>
              )}
            </button>

            {activeConfirmationMessage && (
              <button
                type="button"
                onClick={isVoicePlaying ? () => stopBengaliSpeech() : handlePlayStaffMessageNow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <BellRing className="w-3.5 h-3.5 text-slate-900" />
                {isVoicePlaying ? 'শোনা বন্ধ করুন' : 'ঘোষণা শুনুন'}
              </button>
            )}
          </div>
        </div>

        {/* Live 4-KPI Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gradient-to-br from-white via-white to-emerald-50/70 border border-blue-100/90 shadow-[0_6px_20px_-8px_rgba(15,30,61,0.12)] rounded-2xl p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">আজ উপস্থিত শিক্ষার্থী</div>
              <div className="text-xl font-bold text-[#0F1E3D] tabular-nums mt-0.5 font-serif">
                {toBengaliNumber(totalStudentsPresentToday)} / {toBengaliNumber(totalStudents)} জন
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold tabular-nums mt-0.5">
                হার: {toBengaliNumber(overallStudentAttendancePct)}% · বাকি {toBengaliNumber(totalStudentsAbsentOrPendingToday)} জন
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-600/10 ring-1 ring-emerald-500/20 text-emerald-700 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-white via-white to-indigo-50/75 border border-blue-100/90 shadow-[0_6px_20px_-8px_rgba(15,30,61,0.12)] rounded-2xl p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">আজ উপস্থিত স্টাফ (১–৮ ক্যাটাগরি)</div>
              <div className="text-xl font-bold text-[#0F1E3D] tabular-nums mt-0.5 font-serif">
                {toBengaliNumber(presentCount)} / {toBengaliNumber(totalStaffCount)} জন
              </div>
              <div className="text-[11px] text-amber-700 font-semibold tabular-nums mt-0.5">
                অপেক্ষমান: {toBengaliNumber(pendingCount)} জন
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-600/10 ring-1 ring-indigo-500/20 text-indigo-700 shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-white via-white to-sky-50/75 border border-blue-100/90 shadow-[0_6px_20px_-8px_rgba(15,30,61,0.12)] rounded-2xl p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">দায়িত্বে কর্মরত ও প্রস্থান</div>
              <div className="text-xl font-bold text-[#0F1E3D] tabular-nums mt-0.5 font-serif">
                কর্মরত {toBengaliNumber(onDutyCount)} · প্রস্থান {toBengaliNumber(checkedOutCount)}
              </div>
              <div className="text-[11px] text-sky-700 font-semibold tabular-nums mt-0.5">
                গেটপাস স্ক্যান আজ: {toBengaliNumber(todayStudentScanCount)} বার
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-sky-600/10 ring-1 ring-sky-500/20 text-sky-700 shrink-0">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-white via-white to-amber-50/75 border border-blue-100/90 shadow-[0_6px_20px_-8px_rgba(15,30,61,0.12)] rounded-2xl p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-500">আজকের মোট স্টাফ কর্মঘণ্টা</div>
              <div className="text-xl font-bold text-[#0F1E3D] tabular-nums mt-0.5 font-serif">
                {formatWorkedDurationBn(todayTotalWorkedMinutes)}
              </div>
              <div className="text-[11px] text-slate-600 font-medium tabular-nums mt-0.5">
                মোট সংরক্ষিত: {formatWorkedDurationBn(allTimeTotalWorkedMinutes)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-800 shrink-0">
              <Timer className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Live Confirmation Banner (Principal & Entrepreneur) */}
        {activeConfirmationMessage && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold text-emerald-900 flex flex-wrap items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  {latestStaffConfirmation
                    ? 'তাৎক্ষণিক রিয়েলটাইম স্টাফ কনফার্মেশন'
                    : 'সর্বশেষ উপস্থিতি কনফার্মেশন'}
                </span>
                <span>·</span>
                <span>
                  {normalizeStaffDesignation(
                    latestStaffConfirmation
                      ? latestStaffConfirmation.record.designationBn
                      : presentStaffRecords[0]?.designationBn || 'শিক্ষক'
                  )}
                </span>
                <span>·</span>
                <span>
                  {latestStaffConfirmation
                    ? latestStaffConfirmation.record.staffNameBn
                    : presentStaffRecords[0]?.staffNameBn || ''}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900 leading-relaxed tabular-nums">
                {activeConfirmationMessage}
              </p>
              {voiceAutoplayBlocked && (
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-amber-800">
                    ব্রাউজার স্বয়ংক্রিয় অডিও আটকে দিয়েছে —
                  </span>
                  <button
                    type="button"
                    onClick={handlePlayStaffMessageNow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    ভয়েস আনলক ও শুনুন
                  </button>
                </div>
              )}
            </div>
            {latestStaffConfirmation && (
              <button
                type="button"
                onClick={dismissStaffConfirmation}
                aria-label="কনফার্মেশন বার্তা বন্ধ করুন"
                className="p-1 rounded text-emerald-700 hover:bg-emerald-100 transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Section A: Class-by-Class Live Student Attendance */}
        <div className="bg-white rounded-2xl border border-blue-100/90 shadow-[0_8px_26px_-10px_rgba(15,30,61,0.14)] overflow-hidden">
          <div className="p-4 sm:px-6 bg-gradient-to-r from-[#0F1E3D] via-[#152B56] to-[#1D3B72] text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white font-serif flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-amber-300" />
                <span>ক্লাস অনুযায়ী লাইভ শিক্ষার্থী উপস্থিতি</span>
              </h3>
              <p className="text-xs text-blue-100/80 mt-0.5 tabular-nums">
                ডিজিটাল গেটপাস স্ক্যান ও শ্রেণিভিত্তিক দৈনিক হাজিরা স্বয়ংক্রিয়ভাবে সমন্বিত (মোট উপস্থিত {toBengaliNumber(totalStudentsPresentToday)} জন, বিলম্ব {toBengaliNumber(totalStudentsLateToday)} জন)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="px-3.5 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer whitespace-nowrap"
              >
                শ্রেণি হাজিরা এন্ট্রি
              </button>
              <button
                type="button"
                onClick={() => onNavigate('qr_scanner')}
                className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
              >
                লাইভ গেটপাস
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 pl-5 pr-3 font-semibold">শ্রেণি</th>
                  <th className="py-2.5 px-3 font-semibold">মোট শিক্ষার্থী</th>
                  <th className="py-2.5 px-3 font-semibold">উপস্থিত</th>
                  <th className="py-2.5 px-3 font-semibold">অপেক্ষমান / অনুপস্থিত</th>
                  <th className="py-2.5 px-3 font-semibold">উপস্থিতি হার</th>
                  <th className="py-2.5 px-3 font-semibold">সর্বশেষ স্ক্যান</th>
                  <th className="py-2.5 pl-3 pr-5 font-semibold text-right">তালিকা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {classAttendanceRows.map((row) => {
                  const isExpanded = expandedClassId === row.classObj.id;
                  return (
                    <React.Fragment key={row.classObj.id}>
                      <tr className="hover:bg-slate-50/70 transition">
                        <td className="py-3 pl-5 pr-3 font-bold text-slate-900">
                          {row.classObj.nameBn}
                        </td>
                        <td className="py-3 px-3 text-slate-700 font-medium">
                          {toBengaliNumber(row.totalStudents)} জন
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-bold text-emerald-700">
                            {toBengaliNumber(row.presentCount)} জন
                          </span>
                          {row.lateCount > 0 && (
                            <span className="ml-1.5 text-[11px] text-amber-700">
                              (বিলম্ব {toBengaliNumber(row.lateCount)})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {toBengaliNumber(row.absentOrPendingCount)} জন
                        </td>
                        <td className="py-3 px-3 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded transition-all duration-300"
                                style={{ width: `${row.percentage}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-800 w-9 text-right">
                              {toBengaliNumber(row.percentage)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {row.latestScanTime || '—'}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedClassId(isExpanded ? null : row.classObj.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                          >
                            {isExpanded ? (
                              <>
                                <span>সংক্ষিপ্ত</span>
                                <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                <span>বিস্তারিত</span>
                                <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={7} className="px-5 py-3.5">
                            {row.studentStatuses.length === 0 ? (
                              <div className="text-xs text-slate-500">
                                এই শ্রেণিতে এখনো কোনো শিক্ষার্থী নিবন্ধিত নেই।
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {row.studentStatuses.map((stItem) => (
                                  <div
                                    key={stItem.student.id}
                                    className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-slate-900 truncate">
                                        রোল {toBengaliNumber(stItem.student.roll)} · {stItem.student.nameBn}
                                      </div>
                                      <div className="text-[11px] text-slate-500 truncate">
                                        {stItem.scanTimeLabel
                                          ? `${stItem.scanAction === 'exit' ? 'প্রস্থান' : 'প্রবেশ'}: ${stItem.scanTimeLabel}`
                                          : stItem.remarks || 'এখনো স্ক্যান/হাজিরা হয়নি'}
                                      </div>
                                    </div>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                        stItem.status === 'present'
                                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                          : stItem.status === 'late'
                                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                          : stItem.status === 'absent'
                                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                                      }`}
                                    >
                                      {stItem.status === 'present'
                                        ? 'উপস্থিত'
                                        : stItem.status === 'late'
                                        ? 'বিলম্ব'
                                        : stItem.status === 'leave'
                                        ? 'ছুটি'
                                        : stItem.status === 'absent'
                                        ? 'অনুপস্থিত'
                                        : 'অপেক্ষমান'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section B: 9-Designation Teacher & Staff Real-Time Entry, Exit & Work Duration Board */}
        <div className="bg-white rounded-2xl border border-blue-100/90 shadow-[0_8px_26px_-10px_rgba(15,30,61,0.14)] overflow-hidden">
          <div className="p-4 sm:px-6 bg-gradient-to-r from-[#0F1E3D] via-[#152B56] to-[#1D3B72] text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white font-serif flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-amber-300" />
                <span>ক্যাটাগরি অনুযায়ী শিক্ষক ও কর্মচারী উপস্থিতি (১–৮) — প্রবেশ, প্রস্থান ও মোট কর্মঘণ্টা</span>
              </h3>
              <p className="text-xs text-blue-100/80 mt-0.5 tabular-nums">
                প্রতিটি স্টাফের প্রবেশ ও প্রস্থানের সময় এবং চলমান/মোট কাজের সময় স্বয়ংক্রিয়ভাবে হিসাব হয়ে স্থায়ী ডাটাবেজে সংরক্ষিত থাকে
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setStaffBoardMode('today')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    staffBoardMode === 'today'
                      ? 'bg-[#0F1E3D] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  আজকের লাইভ সময়সূচি
                </button>
                <button
                  type="button"
                  onClick={() => setStaffBoardMode('history')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    staffBoardMode === 'history'
                      ? 'bg-[#0F1E3D] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  সর্বমোট সংরক্ষিত কর্মঘণ্টা
                </button>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('staff_management')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>স্টাফ ব্যবস্থাপনা</span>
              </button>
            </div>
          </div>

          {/* 9-Designation Filter Tabs (1-9 Order) */}
          <div className="px-4 sm:px-5 py-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDesignationFilter('all')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition cursor-pointer whitespace-nowrap tabular-nums ${
                selectedDesignationFilter === 'all'
                  ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              সকল পদ ({toBengaliNumber(presentCount)}/{toBengaliNumber(totalStaffCount)})
            </button>
            {designationSummaries.map((des) => {
              const isSelected = selectedDesignationFilter === des.labelBn;
              return (
                <button
                  key={des.key}
                  type="button"
                  onClick={() => setSelectedDesignationFilter(des.labelBn)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition cursor-pointer whitespace-nowrap tabular-nums ${
                    isSelected
                      ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {toBengaliNumber(des.order)}। {des.labelBn} (
                  {toBengaliNumber(des.presentCount)}/{toBengaliNumber(des.totalCount)})
                </button>
              );
            })}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 pl-5 pr-3 font-semibold">ক্যাটাগরি (১–৮)</th>
                  <th className="py-2.5 px-3 font-semibold">নাম ও আইডি</th>
                  {staffBoardMode === 'today' ? (
                    <>
                      <th className="py-2.5 px-3 font-semibold">প্রবেশের সময়</th>
                      <th className="py-2.5 px-3 font-semibold">প্রস্থানের সময়</th>
                      <th className="py-2.5 px-3 font-semibold">আজকের মোট কাজ</th>
                      <th className="py-2.5 px-3 font-semibold">অবস্থা</th>
                      <th className="py-2.5 pl-3 pr-5 font-semibold text-right">দ্রুত এন্ট্রি</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2.5 px-3 font-semibold">মোট উপস্থিত দিন</th>
                      <th className="py-2.5 px-3 font-semibold">সম্পন্ন শিফট</th>
                      <th className="py-2.5 px-3 font-semibold">সর্বশেষ তারিখ</th>
                      <th className="py-2.5 px-3 font-semibold">সর্বমোট সংরক্ষিত কর্মঘণ্টা</th>
                      <th className="py-2.5 pl-3 pr-5 font-semibold text-right">আজকের অবস্থা</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {filteredStaffRows.map((row) => {
                  const rec = row.todayRecord;
                  const isBusy = pendingActionStaffId === row.staff.id;
                  const todayDurationLabel = rec
                    ? rec.checkOutTime && rec.workedDurationBn
                      ? rec.workedDurationBn
                      : formatWorkedDurationBn(row.todayWorkedMinutes)
                    : '—';
                  const cumulativeLabel =
                    row.cumulativeMinutes > 0 || row.cumulativeDays > 0
                      ? formatWorkedDurationBn(row.cumulativeMinutes)
                      : '০ মিনিট';

                  return (
                    <tr key={row.staff.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 pl-5 pr-3 font-semibold text-slate-800 whitespace-nowrap">
                        {row.designationOrder <= 8
                          ? `${toBengaliNumber(row.designationOrder)}। `
                          : ''}
                        {row.normalizedDesignation}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{row.staff.nameBn}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span className="font-mono">{row.staff.staffCode}</span>
                          {row.staff.phone && (
                            <a
                              href={`tel:${row.staff.phone}`}
                              className="inline-flex items-center gap-0.5 text-slate-600 hover:text-teal-800"
                            >
                              <Phone className="w-3 h-3" />
                              {toBengaliNumber(row.staff.phone)}
                            </a>
                          )}
                        </div>
                      </td>

                      {staffBoardMode === 'today' ? (
                        <>
                          <td className="py-3 px-3 font-semibold text-emerald-800 whitespace-nowrap">
                            {rec?.checkInTime || '—'}
                          </td>
                          <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                            {rec?.checkOutTime || (row.isOnDuty ? 'কর্মরত আছেন' : '—')}
                          </td>
                          <td className="py-3 px-3 font-bold text-[#0F1E3D] whitespace-nowrap">
                            {rec ? (
                              <span>
                                {row.isOnDuty ? 'চলমান: ' : ''}
                                {todayDurationLabel}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">০ মিনিট</span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {row.isCheckedOut ? (
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]">
                                প্রস্থান সম্পন্ন
                              </span>
                            ) : row.isOnDuty ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-[11px]">
                                কর্মরত
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-semibold text-[11px]">
                                অপেক্ষমান
                              </span>
                            )}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                            {!rec ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleQuickStaffAction(row.staff, 'checkin')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                              >
                                <LogIn className="w-3 h-3" />
                                প্রবেশ
                              </button>
                            ) : !rec.checkOutTime ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleQuickStaffAction(row.staff, 'checkout')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                              >
                                <LogOut className="w-3 h-3" />
                                প্রস্থান
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-500 font-medium">
                                মোট {cumulativeLabel}
                              </span>
                            )}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-3 px-3 font-semibold text-slate-800">
                            {toBengaliNumber(row.cumulativeDays)} দিন
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            {toBengaliNumber(row.cumulativeCompletedDays)} দিন
                          </td>
                          <td className="py-3 px-3 text-slate-600">
                            {row.lastActiveDate || '—'}
                          </td>
                          <td className="py-3 px-3 font-bold text-[#0F1E3D]">
                            {cumulativeLabel}
                          </td>
                          <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                            {row.isOnDuty ? (
                              <span className="text-emerald-700 font-semibold">আজ কর্মরত</span>
                            ) : row.isCheckedOut ? (
                              <span className="text-slate-600 font-semibold">আজ প্রস্থান</span>
                            ) : (
                              <span className="text-amber-700 font-medium">আজ অপেক্ষমান</span>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}

                {/* Show any of the 9 canonical designations that currently have 0 registered accounts */}
                {designationSummaries
                  .filter(
                    (des) =>
                      des.totalCount === 0 &&
                      (selectedDesignationFilter === 'all' ||
                        selectedDesignationFilter === des.labelBn)
                  )
                  .map((emptyDes) => (
                    <tr key={`empty_${emptyDes.key}`} className="bg-slate-50/40 text-slate-500">
                      <td className="py-2.5 pl-5 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                        {toBengaliNumber(emptyDes.order)}। {emptyDes.labelBn}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400" colSpan={5}>
                        এই পদে এখনো কোনো স্টাফ নিবন্ধিত নেই
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigate('staff_management')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          <PlusCircle className="w-3 h-3" />
                          যুক্ত করুন
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {staffConfirmationFeed.length > 0 && (
            <div className="px-4 sm:px-5 py-3 bg-slate-50/80 border-t border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                সাম্প্রতিক রিয়েলটাইম স্টাফ উপস্থিতি লগ ({toBengaliNumber(activeStaffList.length)} জন সক্রিয় স্টাফ)
              </div>
              <div className="space-y-1">
                {staffConfirmationFeed.slice(0, 3).map((ev) => (
                  <div
                    key={ev.eventId}
                    className="text-xs text-slate-700 flex items-center justify-between gap-2 tabular-nums"
                  >
                    <span className="truncate">{ev.messageBn}</span>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {ev.action === 'checkout'
                        ? ev.record.checkOutTime || ev.record.checkInTime
                        : ev.record.checkInTime}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Section C: Principal Leave Approval & Decision Queue */}
        <div
          id="principal-leave-approvals"
          className={`bg-white rounded-2xl border overflow-hidden scroll-mt-4 shadow-[0_8px_26px_-10px_rgba(15,30,61,0.14)] ${
            pendingLeaveRequests.length > 0 ? 'border-amber-300' : 'border-blue-100/90'
          }`}
        >
          <div className="p-4 sm:px-6 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-white border-b border-blue-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-sm sm:text-base font-bold text-[#0F1E3D] font-serif flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>কর্মচারী ও শিক্ষকদের ছুটির আবেদন ও প্রিন্সিপাল অনুমোদন</span>
                </h3>
                {pendingLeaveRequests.length > 0 ? (
                  <span
                    data-testid="leave-management-badge"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-bold leading-none tabular-nums shadow-xs"
                  >
                    <BellRing className="w-3 h-3 shrink-0" />
                    <span>{toBengaliNumber(pendingLeaveRequests.length)}টি নতুন আবেদন অপেক্ষমান</span>
                  </span>
                ) : (
                  <span
                    data-testid="leave-management-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold leading-none tabular-nums"
                  >
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>সব অনুমোদিত / পর্যালোচিত</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                অপেক্ষমান:{' '}
                <strong className="text-amber-700">
                  {toBengaliNumber(pendingLeaveRequests.length)}টি
                </strong>{' '}
                <span aria-hidden="true">·</span> অনুমোদিত:{' '}
                <strong className="text-emerald-700">
                  {toBengaliNumber(approvedLeaveRequests.length)}টি
                </strong>{' '}
                <span aria-hidden="true">·</span> বাতিল:{' '}
                <strong className="text-rose-700">
                  {toBengaliNumber(rejectedLeaveRequests.length)}টি
                </strong>{' '}
                <span aria-hidden="true">·</span> অনুমোদিত ছুটি বেতন ও হাজিরা হিসাবে স্বয়ংক্রিয়ভাবে যুক্ত হয়
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={leaveDesignationFilter}
                onChange={(e) => setLeaveDesignationFilter(e.target.value)}
                aria-label="পদবি ফিল্টার"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                <option value="all">সকল ক্যাটাগরি (১–৮)</option>
                {STAFF_DESIGNATIONS.map((des) => (
                  <option key={des.key} value={des.labelBn}>
                    {toBengaliNumber(des.order)}। {des.labelBn}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={isRefreshingLeaves}
                onClick={handleManualLeaveRefresh}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-teal-700 ${isRefreshingLeaves ? 'animate-spin' : ''}`}
                />
                <span>তালিকা রিফ্রেশ</span>
              </button>
            </div>
          </div>

          {/* Status Segmented Tabs */}
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center gap-1.5 tabular-nums">
            {(
              [
                {
                  id: 'pending',
                  label: 'অপেক্ষমান',
                  count: pendingLeaveRequests.length,
                  highlight: pendingLeaveRequests.length > 0,
                },
                {
                  id: 'approved',
                  label: 'অনুমোদিত',
                  count: approvedLeaveRequests.length,
                  highlight: false,
                },
                {
                  id: 'rejected',
                  label: 'বাতিল',
                  count: rejectedLeaveRequests.length,
                  highlight: false,
                },
                {
                  id: 'all',
                  label: 'সকল',
                  count: sortedStaffLeaves.length,
                  highlight: false,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLeaveFilterStatus(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  leaveFilterStatus === tab.id
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none tabular-nums ${
                    tab.highlight
                      ? 'bg-rose-600 text-white'
                      : leaveFilterStatus === tab.id
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {toBengaliNumber(tab.count)}
                </span>
              </button>
            ))}
          </div>

          {leaveActionFeedback && (
            <div className="px-4 sm:px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{leaveActionFeedback}</span>
            </div>
          )}

          {filteredLeaveRequests.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              {leaveFilterStatus === 'pending'
                ? 'এই মুহূর্তে প্রিন্সিপালের অনুমোদনের জন্য কোনো অপেক্ষমান ছুটির আবেদন নেই।'
                : 'নির্বাচিত ফিল্টারে কোনো ছুটির আবেদন পাওয়া যায়নি।'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredLeaveRequests.slice(0, 30).map((lr) => {
                const desLabel = normalizeStaffDesignation(lr.designationBn);
                const desOrder = getDesignationOrder(desLabel);
                const isBusy = busyLeaveId === lr.id;
                return (
                  <div
                    key={lr.id}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-bold text-slate-900 text-sm">
                          {lr.staffNameBn}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="font-semibold text-[#0F1E3D] tabular-nums">
                          {toBengaliNumber(desOrder)}। {desLabel}
                        </span>
                        {lr.staffCode && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {lr.staffCode}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span
                          className={`font-bold ${
                            lr.status === 'approved'
                              ? 'text-emerald-700'
                              : lr.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {lr.status === 'approved'
                            ? 'অনুমোদিত'
                            : lr.status === 'rejected'
                            ? 'বাতিল'
                            : 'অপেক্ষমান'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-700 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-teal-800">
                          {LEAVE_TYPE_LABELS[lr.leaveType] || lr.leaveType}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span>
                          {lr.startDate} থেকে {lr.endDate} (
                          <strong>{toBengaliNumber(lr.daysCount)} দিন</strong>)
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        কারণ: <span className="text-slate-900">{lr.reason}</span>
                      </p>

                      {(lr.reviewedBy || lr.reviewNote) && (
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 pt-0.5">
                          {lr.reviewedBy && <span>সিদ্ধান্তদাতা: {lr.reviewedBy}</span>}
                          {lr.reviewNote && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700">মন্তব্য: {lr.reviewNote}</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {lr.status === 'pending' && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 lg:w-[400px]">
                        <input
                          type="text"
                          value={leaveReviewNotes[lr.id] || ''}
                          onChange={(e) =>
                            setLeaveReviewNotes((prev) => ({
                              ...prev,
                              [lr.id]: e.target.value,
                            }))
                          }
                          maxLength={300}
                          placeholder="প্রিন্সিপালের মন্তব্য (ঐচ্ছিক)..."
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePrincipalLeaveDecision(lr, 'approved')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isBusy ? '...' : 'অনুমোদন'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePrincipalLeaveDecision(lr, 'rejected')}
                            className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>বাতিল</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      )}

      {/* ================= ACADEMICS: MARKS & CLASSROOM MONITOR TAB ================= */}
      {adminSection === 'academics' && (
        <div className="space-y-6">
          <MarkApprovalProgressSection
            isPrincipal={false}
            reviewerNameBn={reviewerNameBn}
            onNavigate={onNavigate}
          />
          <PrincipalClassroomMonitorSection reviewerNameBn={reviewerNameBn || 'প্রিন্সিপাল / কর্তৃপক্ষ'} />
        </div>
      )}
    </div>
  );
};

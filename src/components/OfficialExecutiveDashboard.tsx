import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Eye,
  FileWarning,
  GraduationCap,
  Lock,
  PenTool,
  Phone,
  QrCode,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { LiveStaffConfirmationBanner } from './LiveStaffConfirmationBanner';
import { SchoolSocialLinks } from './SchoolSocialLinks';
import {
  HandwritingGradeStatus,
  PortalAuthSession,
  StaffAttendanceRecord,
  StaffCertificateDetails,
  StaffRequisition,
  Student,
  StudentHandwritingAssessment,
} from '../types';
import {
  calculateGrade,
  getOverallGradeFromGpa,
  getStudentPortalId,
  normalizeBengaliDigits,
  toBengaliNumber,
  toBengaliRoll,
} from '../utils/bengali';
import { buildFinalMeritSlipId } from '../utils/finalMeritSlip';
import {
  LEAVE_TYPE_LABELS,
  REQUISITION_CATEGORY_LABELS,
  STAFF_DESIGNATIONS,
  computeMonthlyStaffPayroll,
  computeStaffWorkedMinutes,
  formatWorkedDurationBn,
  getDesignationMeta,
  getDesignationOrder,
  getDhakaTodayIso,
  isDeveloperOfficialAccount,
  isPrincipalAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import { ManagementRequisitionSection } from './ManagementRequisitionSection';
import { PrincipalClassroomMonitorSection } from './PrincipalClassroomMonitorSection';
import { AssemblyAndBellScheduleCard } from './AssemblyAndBellScheduleCard';
import { MarkApprovalProgressSection } from './MarkApprovalProgressSection';
import { GuardianRoadmapResultPermissionCard } from './GuardianRoadmapResultPermissionCard';
import {
  MARK_SUBMISSION_STATUS_META,
  buildMarkSubmissionId,
  computeLiveSubjectMarkStats,
  findMatchingMarkSubmission,
} from '../utils/markApproval';
import { normalizeAcademicYearKey } from '../utils/examRecordsMerge';
import { StaffCertificateModal } from './StaffCertificateModal';
import { CERTIFICATE_TITLES } from '../utils/staffCertificate';
import {
  resolvePrincipalDisplayName,
  resolvePrincipalSignatureUrl,
} from '../utils/staffProfile';
import { ROLE_DASHBOARD_THEMES } from './DashboardRoleCard';
import {
  TeacherRoutineReminderCard,
  RoutineClassTarget,
} from './TeacherRoutineReminderCard';
import {
  MASTER_CLASS_ROUTINE,
  doesRoutineCellMatchTeacher,
} from '../data/masterClassRoutine';

interface OfficialExecutiveDashboardProps {
  session: PortalAuthSession;
  onNavigate: (tab: string) => void;
  onOpenClassroomTarget?: (target: RoutineClassTarget) => void;
  isAlsoTeacher?: boolean;
  linkedChildrenCount?: number;
  staffVoiceAutoplayBlocked?: boolean;
  onClearStaffVoiceBlocked?: () => void;
}

type FocusSection =
  | 'all'
  | 'approvals'
  | 'mark_approvals'
  | 'assembly_bell'
  | 'classroom_tracking'
  | 'development'
  | 'staff'
  | 'finance'
  | 'weak_students'
  | 'handwriting';

type ApprovalFilterTab =
  | 'all_pending'
  | 'certificate'
  | 'recruitment'
  | 'purchase'
  | 'maintenance_budget'
  | 'leaves'
  | 'history';

const HANDWRITING_STATUS_META: Record<
  HandwritingGradeStatus,
  { label: string; toneClass: string; badgeClass: string }
> = {
  below_standard: {
    label: 'মান অর্জন করেনি',
    toneClass: 'text-rose-700',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  needs_improvement: {
    label: 'উন্নতি প্রয়োজন',
    toneClass: 'text-amber-800',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  satisfactory: {
    label: 'মানসম্মত',
    toneClass: 'text-emerald-800',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  excellent: {
    label: 'উৎকৃষ্ট',
    toneClass: 'text-indigo-800',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
};

const StudentPortrait: React.FC<{
  student: Pick<Student, 'nameBn' | 'avatarUrl'>;
  sizeClass?: string;
}> = ({ student, sizeClass = 'w-14 h-14' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (student.nameBn || 'শ').trim().slice(0, 1);
  const hasPhoto = Boolean(student.avatarUrl) && !imgFailed;

  return (
    <div
      className={`${sizeClass} rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0`}
    >
      {hasPhoto ? (
        <img
          src={student.avatarUrl}
          alt={student.nameBn}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full bg-slate-200 text-slate-700 flex flex-col items-center justify-center font-bold text-base select-none">
          <span>{initial}</span>
        </div>
      )}
    </div>
  );
};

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

function getRecentMonths(todayIso: string, count = 4): string[] {
  const [yStr, mStr] = todayIso.split('-');
  let y = Number(yStr) || new Date().getFullYear();
  let m = Number(mStr) || new Date().getMonth() + 1;
  const list: string[] = [];
  for (let i = 0; i < count; i++) {
    list.push(`${y}-${String(m).padStart(2, '0')}`);
    m -= 1;
    if (m <= 0) {
      m = 12;
      y -= 1;
    }
  }
  return list;
}

export const OfficialExecutiveDashboard: React.FC<OfficialExecutiveDashboardProps> = ({
  session,
  onNavigate,
  onOpenClassroomTarget,
  isAlsoTeacher = false,
  linkedChildrenCount = 0,
  staffVoiceAutoplayBlocked = false,
  onClearStaffVoiceBlocked,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    examTerms,
    examRecords,
    finalMeritSlips,
    markEntrySubmissions,
    attendanceRecords,
    feeInvoices,
    feeReceipts,
    staffAccounts,
    staffAttendance,
    staffLeaves,
    staffRequisitions,
    calendarEvents,
    selectedYear,
    selectedExamId,
    reviewStaffLeave,
    reviewStaffRequisition,
    updateGateScannerDelegation,
    updateStaffAccountConfig,
    calculateStudentAttendanceMetrics,
    handwritingAssessments,
    updateHandwritingAssessment,
  } = useSchool();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const todayIso = getDhakaTodayIso(new Date(nowMs));
  const currentMonthIso = todayIso.slice(0, 7);

  const [activeSection, setActiveSection] = useState<FocusSection>('all');
  const [selectedMonthIso, setSelectedMonthIso] = useState<string>(currentMonthIso);
  const [designationFilter, setDesignationFilter] = useState<string>('all');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [weakClassFilter, setWeakClassFilter] = useState<string>('all');
  const [weakExamId, setWeakExamId] = useState<string>(selectedExamId || examTerms[0]?.id || 'term_2');
  const [hwClassFilter, setHwClassFilter] = useState<string>('all');
  const [hwFilterMode, setHwFilterMode] = useState<'failed_only' | 'all'>('failed_only');

  // Principal Approval Queue state (Leave + Management Requisitions)
  const [approvalTab, setApprovalTab] = useState<ApprovalFilterTab>('all_pending');
  const [busyLeaveId, setBusyLeaveId] = useState<string | null>(null);
  const [leaveReviewNotes, setLeaveReviewNotes] = useState<Record<string, string>>({});
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [reqReviewNotes, setReqReviewNotes] = useState<Record<string, string>>({});
  const [approvalFeedback, setApprovalFeedback] = useState<string | null>(null);
  const [reviewingCertReq, setReviewingCertReq] = useState<StaffRequisition | null>(null);

  // Principal Gate Scanner Delegation state (grant/revoke/transfer staff ID card scanning)
  const [delegationCandidateId, setDelegationCandidateId] = useState<string>('');
  const [delegationBusy, setDelegationBusy] = useState<boolean>(false);
  const [delegationFeedback, setDelegationFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Handwriting evaluation modal state
  const [isHwModalOpen, setIsHwModalOpen] = useState(false);
  const [hwModalClassId, setHwModalClassId] = useState<string>(classes[0]?.id || 'class_play');
  const [hwModalSearch, setHwModalSearch] = useState('');
  const [hwDraftNotes, setHwDraftNotes] = useState<Record<string, string>>({});
  const [hwDraftScores, setHwDraftScores] = useState<Record<string, string>>({});
  const [hwSaveNotice, setHwSaveNotice] = useState<string | null>(null);

  // Inline salary / overtime editor state (Principal & Developer only)
  const [salaryInputVal, setSalaryInputVal] = useState<string>('0');
  const [otRateInputVal, setOtRateInputVal] = useState<string>('0');
  const [salarySaveBusy, setSalarySaveBusy] = useState<boolean>(false);
  const [salarySaveNotice, setSalarySaveNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const officialCategoryKey = useMemo(
    () =>
      resolveStaffCategoryKey(
        {
          categoryKey: session.categoryKey,
          designationBn: session.designationBn || session.subLabel,
          role: 'official',
        },
        session.designationBn || session.subLabel
      ),
    [session.categoryKey, session.designationBn, session.subLabel]
  );

  const isPrincipal = useMemo(
    () =>
      isPrincipalAccount({
        categoryKey: session.categoryKey,
        designationBn: session.designationBn || session.subLabel,
        role: 'official',
      }),
    [session.categoryKey, session.designationBn, session.subLabel]
  );

  const isDeveloper = useMemo(
    () =>
      isDeveloperOfficialAccount({
        id: session.accountId,
        staffCode: session.staffCode,
        role: 'official',
      }),
    [session.accountId, session.staffCode]
  );

  const isEntrepreneur = officialCategoryKey === 'education_entrepreneur';
  const canApproveRequests = isPrincipal;
  const canViewAllSalaries = isPrincipal || isDeveloper;
  const canEditSalaries = isPrincipal || isDeveloper;

  const classMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classes) map.set(c.id, c.nameBn);
    return map;
  }, [classes]);

  const monthOptions = useMemo(() => getRecentMonths(todayIso, 4), [todayIso]);

  // 1) Staff Live Attendance, Workload & Transparent Salary Generation Computation (Salaried Staff Only — Investors excluded)
  const {
    staffRows,
    investorCount,
    presentTodayCount,
    onDutyTodayCount,
    todayTotalWorkedMinutes,
    monthlyTotalPayroll,
    monthlyTotalWorkedMinutes,
    monthlyTotalOvertimeMinutes,
  } = useMemo(() => {
    const activeNonPending = staffAccounts.filter((a) => a && a.status !== 'pending');
    const investors = activeNonPending.filter(
      (a) => resolveStaffCategoryKey(a, a.designationBn) === 'education_entrepreneur'
    );
    const activeStaff = activeNonPending.filter(
      (a) => resolveStaffCategoryKey(a, a.designationBn) !== 'education_entrepreneur'
    );
    const todayAttMap = new Map<string, StaffAttendanceRecord>();
    for (const rec of staffAttendance) {
      if (rec?.date === todayIso && rec.staffId && !todayAttMap.has(rec.staffId)) {
        todayAttMap.set(rec.staffId, rec);
      }
    }

    const rows = activeStaff
      .map((st) => {
        const meta = getDesignationMeta(st.designationBn);
        const normalizedDes = normalizeStaffDesignation(st.designationBn);
        const todayRec = todayAttMap.get(st.id) || null;
        const todayCalc = todayRec ? computeStaffWorkedMinutes(todayRec, nowMs) : null;
        const payroll = computeMonthlyStaffPayroll({
          staff: {
            ...st,
            baseMonthlySalary: st.baseMonthlySalary ?? meta.defaultBaseSalary,
            dailyShiftHours: st.dailyShiftHours ?? meta.defaultShiftHours,
            overtimeHourlyRate: st.overtimeHourlyRate ?? meta.defaultOvertimeRatePerHour,
          },
          attendanceRecords: staffAttendance,
          leaveRequests: staffLeaves,
          calendarEvents,
          monthIso: selectedMonthIso,
          todayIso,
          nowMs,
        });

        const isOnLeaveToday =
          todayRec?.status === 'leave' ||
          staffLeaves.some(
            (lr) =>
              lr.staffId === st.id &&
              lr.status === 'approved' &&
              lr.startDate <= todayIso &&
              lr.endDate >= todayIso
          );

        return {
          staff: st,
          meta,
          normalizedDesignation: normalizedDes,
          designationOrder: getDesignationOrder(normalizedDes),
          todayRecord: todayRec,
          todayWorkedMinutes: todayCalc?.minutes ?? 0,
          isOngoingToday: Boolean(todayRec && !todayRec.checkOutTime && todayRec.status !== 'leave'),
          isCompletedToday: Boolean(todayRec && todayRec.checkOutTime),
          isPresentToday: Boolean(todayRec && todayRec.status !== 'leave'),
          isOnLeaveToday,
          payroll,
        };
      })
      .sort(
        (a, b) =>
          a.designationOrder - b.designationOrder ||
          a.staff.nameBn.localeCompare(b.staff.nameBn, 'bn')
      );

    return {
      staffRows: rows,
      investorCount: investors.length,
      presentTodayCount: rows.filter((r) => r.isPresentToday).length,
      onDutyTodayCount: rows.filter((r) => r.isOngoingToday).length,
      todayTotalWorkedMinutes: rows.reduce((s, r) => s + r.todayWorkedMinutes, 0),
      monthlyTotalPayroll: rows.reduce((s, r) => s + r.payroll.estimatedNetSalary, 0),
      monthlyTotalWorkedMinutes: rows.reduce((s, r) => s + r.payroll.totalWorkedMinutes, 0),
      monthlyTotalOvertimeMinutes: rows.reduce((s, r) => s + r.payroll.overtimeMinutes, 0),
    };
  }, [staffAccounts, staffAttendance, staffLeaves, calendarEvents, selectedMonthIso, todayIso, nowMs]);

  const filteredStaffRows = useMemo(() => {
    if (designationFilter === 'all') return staffRows;
    return staffRows.filter((r) => r.normalizedDesignation === designationFilter);
  }, [staffRows, designationFilter]);

  const inspectedStaffRow = useMemo(() => {
    if (selectedStaffId) {
      const found = staffRows.find((r) => r.staff.id === selectedStaffId);
      if (found) return found;
    }
    if (designationFilter === 'all') {
      const defaultEmployeeExample =
        staffRows.find((r) => r.staff.id === 'staff_aya_khala') ||
        staffRows.find(
          (r) => r.staff.role === 'employee' && r.payroll.baseMonthlySalary === 4000
        ) ||
        staffRows.find((r) => r.staff.role === 'employee');
      if (defaultEmployeeExample) return defaultEmployeeExample;
    }
    return filteredStaffRows[0] || staffRows[0] || null;
  }, [staffRows, filteredStaffRows, selectedStaffId, designationFilter]);

  useEffect(() => {
    if (!inspectedStaffRow) return;
    setSalaryInputVal(String(inspectedStaffRow.payroll.baseMonthlySalary ?? 0));
    setOtRateInputVal(String(inspectedStaffRow.payroll.overtimeHourlyRate ?? 0));
    setSalarySaveNotice(null);
  }, [
    inspectedStaffRow?.staff.id,
    inspectedStaffRow?.payroll.baseMonthlySalary,
    inspectedStaffRow?.payroll.overtimeHourlyRate,
  ]);

  const handleSaveInlineSalary = async () => {
    if (!inspectedStaffRow || !canEditSalaries) return;
    const baseMonthlySalary = Math.max(0, Number(salaryInputVal) || 0);
    const overtimeHourlyRate = Math.max(0, Number(otRateInputVal) || 0);
    setSalarySaveBusy(true);
    setSalarySaveNotice(null);
    try {
      const updated = await updateStaffAccountConfig(inspectedStaffRow.staff.id, {
        baseMonthlySalary,
        overtimeHourlyRate,
      });
      if (updated) {
        setSalarySaveNotice(
          `${inspectedStaffRow.staff.nameBn}-এর বেতন ৳${toBengaliNumber(baseMonthlySalary)} ও ওটি ৳${toBengaliNumber(overtimeHourlyRate)}/ঘণ্টা সংরক্ষিত হয়েছে।`
        );
      } else {
        setSalarySaveNotice('বেতন সংরক্ষণ করা যায়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
      }
    } finally {
      setSalarySaveBusy(false);
    }
  };

  // 2) Student Today Attendance & Overall Financial Recovery (Business Loss Prevention)
  const financeOverview = useMemo(() => {
    const totalCollectedAll = feeReceipts.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
    const monthCollected = feeReceipts
      .filter((r) => (r.paymentDate || '').startsWith(selectedMonthIso))
      .reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);

    let totalBilledAll = 0;
    let totalDueAll = 0;
    const dueByStudent = new Map<string, number>();

    for (const inv of feeInvoices) {
      const billed = Number(inv.totalPayable) || 0;
      const due = Math.max(
        0,
        typeof inv.dueAmount === 'number' ? inv.dueAmount : billed - (Number(inv.paidAmount) || 0)
      );
      totalBilledAll += billed;
      totalDueAll += due;
      if (due > 0 && inv.studentId) {
        dueByStudent.set(inv.studentId, (dueByStudent.get(inv.studentId) || 0) + due);
      }
    }

    const totalBaseDenom = totalCollectedAll + totalDueAll;
    const collectionRate =
      totalBaseDenom > 0 ? Math.round((totalCollectedAll / totalBaseDenom) * 100) : 100;
    const monthlyNetGap = monthCollected - monthlyTotalPayroll;

    const sortedClasses = [...classes].sort(
      (a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)
    );
    const classLedgers = sortedClasses.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      const clsIds = new Set(clsStudents.map((s) => s.id));
      const collected = feeReceipts
        .filter((r) => clsIds.has(r.studentId))
        .reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
      const due = feeInvoices
        .filter((inv) => clsIds.has(inv.studentId))
        .reduce(
          (s, inv) =>
            s +
            Math.max(
              0,
              typeof inv.dueAmount === 'number'
                ? inv.dueAmount
                : (Number(inv.totalPayable) || 0) - (Number(inv.paidAmount) || 0)
            ),
          0
        );
      const defaulterCount = clsStudents.filter((s) => (dueByStudent.get(s.id) || 0) > 0).length;
      const rate = collected + due > 0 ? Math.round((collected / (collected + due)) * 100) : 100;
      return {
        classId: cls.id,
        classNameBn: cls.nameBn,
        studentCount: clsStudents.length,
        collected,
        due,
        rate,
        defaulterCount,
      };
    });

    const topDueStudents = students
      .map((s) => ({
        student: s,
        classNameBn: classMap.get(s.classId) || s.classId,
        due: dueByStudent.get(s.id) || 0,
      }))
      .filter((x) => x.due > 0)
      .sort((a, b) => b.due - a.due)
      .slice(0, 6);

    return {
      totalCollectedAll,
      totalDueAll,
      totalBilledAll,
      monthCollected,
      collectionRate,
      monthlyNetGap,
      dueByStudent,
      classLedgers,
      topDueStudents,
    };
  }, [classes, students, feeInvoices, feeReceipts, selectedMonthIso, monthlyTotalPayroll, classMap]);

  const studentTodayAttendance = useMemo(() => {
    let present = 0;
    Object.values(attendanceRecords).forEach((rec) => {
      if (!rec || rec.date !== todayIso) return;
      Object.values(rec.records || {}).forEach((entry) => {
        if (entry?.status === 'present' || entry?.status === 'late') present += 1;
      });
    });
    const total = students.length;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { present, total, pct };
  }, [attendanceRecords, todayIso, students.length]);

  // 3) Weak & At-Risk Students (Academic & Attendance Alert with Photos)
  const weakStudentsReport = useMemo(() => {
    const classById = new Map(classes.map((c) => [c.id, c]));
    const list: Array<{
      student: Student;
      classNameBn: string;
      failedSubjects: Array<{ nameBn: string; obtained: number; fullMarks: number }>;
      lowSubjects: Array<{ nameBn: string; obtained: number; fullMarks: number; pct: number }>;
      hasExamData: boolean;
      averagePct: number;
      gpa: number;
      overallGrade: string;
      attendancePct: number;
      hasAttendanceData: boolean;
      dueAmount: number;
      riskScore: number;
      reasons: string[];
    }> = [];

    for (const std of students) {
      const cls = classById.get(std.classId);
      const subjects = cls?.defaultSubjects || [];
      const recordKey = `${std.id}_${weakExamId}_${selectedYear}`;
      const record = examRecords[recordKey];

      let totalObtained = 0;
      let totalFull = 0;
      let totalGp = 0;
      let markedSubjects = 0;
      const failedSubjects: Array<{ nameBn: string; obtained: number; fullMarks: number }> = [];
      const lowSubjects: Array<{ nameBn: string; obtained: number; fullMarks: number; pct: number }> =
        [];

      for (const sub of subjects) {
        const mark = record?.marks?.[sub.id]?.totalMarks;
        if (mark !== null && mark !== undefined && Number.isFinite(mark)) {
          markedSubjects += 1;
          totalObtained += mark;
          totalFull += sub.fullMarks;
          const grade = calculateGrade(mark, sub.fullMarks);
          totalGp += grade.gradePoint;
          const pct = sub.fullMarks > 0 ? Math.round((mark / sub.fullMarks) * 100) : 0;
          if (grade.letterGrade === 'F') {
            failedSubjects.push({ nameBn: sub.nameBn, obtained: mark, fullMarks: sub.fullMarks });
          } else if (pct < 45) {
            lowSubjects.push({
              nameBn: sub.nameBn,
              obtained: mark,
              fullMarks: sub.fullMarks,
              pct,
            });
          }
        }
      }

      const normWeakYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
      const asciiWeakYear = normalizeBengaliDigits(normWeakYear);
      const slipRec =
        finalMeritSlips[buildFinalMeritSlipId(std.id, normWeakYear)] ||
        finalMeritSlips[buildFinalMeritSlipId(std.id, selectedYear)] ||
        (asciiWeakYear !== normWeakYear
          ? finalMeritSlips[buildFinalMeritSlipId(std.id, asciiWeakYear)]
          : undefined);
      const overrideTotalRaw =
        weakExamId === 'term_1'
          ? slipRec?.sem1TotalOverride
          : weakExamId === 'term_2'
          ? slipRec?.sem2TotalOverride
          : weakExamId === 'term_annual'
          ? slipRec?.sem3TotalOverride
          : undefined;
      const classFullTotal = subjects.reduce((sum, s) => sum + (s.fullMarks || 0), 0);
      const hasOverrideTotal =
        markedSubjects === 0 &&
        overrideTotalRaw !== undefined &&
        overrideTotalRaw !== null &&
        Number.isFinite(Number(overrideTotalRaw)) &&
        classFullTotal > 0;

      const hasExamData = (markedSubjects > 0 && totalFull > 0) || hasOverrideTotal;
      const effectiveObtained = hasOverrideTotal ? Number(overrideTotalRaw) : totalObtained;
      const effectiveFull = hasOverrideTotal ? classFullTotal : totalFull;
      const averagePct = hasExamData ? Math.round((effectiveObtained / effectiveFull) * 100) : 0;
      const overrideGrade = hasOverrideTotal ? calculateGrade(effectiveObtained, effectiveFull) : null;
      const rawGpa = hasOverrideTotal
        ? overrideGrade?.gradePoint || 0
        : markedSubjects > 0
        ? Number((totalGp / markedSubjects).toFixed(2))
        : 0;
      const gpa = failedSubjects.length > 0 || overrideGrade?.letterGrade === 'F' ? 0 : rawGpa;
      const overallGrade =
        failedSubjects.length > 0
          ? 'F'
          : hasOverrideTotal
          ? overrideGrade?.letterGrade || '-'
          : hasExamData
          ? getOverallGradeFromGpa(gpa)
          : '-';

      const att = calculateStudentAttendanceMetrics(std.id, std.classId, selectedYear);
      const hasAttendanceData = att.totalWorkingDays > 0;
      const dueAmount = financeOverview.dueByStudent.get(std.id) || 0;

      const reasons: string[] = [];
      let riskScore = 0;

      if (failedSubjects.length > 0) {
        reasons.push(`${toBengaliNumber(failedSubjects.length)} বিষয়ে অকৃতকার্য (F)`);
        riskScore += failedSubjects.length * 40;
      }
      if (hasExamData && averagePct < 45) {
        reasons.push(`গড় নম্বর কম (${toBengaliNumber(averagePct)}%)`);
        riskScore += 45 - averagePct;
      } else if (lowSubjects.length > 0) {
        reasons.push(`${toBengaliNumber(lowSubjects.length)} বিষয়ে ৪৫%-এর নিচে`);
        riskScore += lowSubjects.length * 12;
      }
      if (hasAttendanceData && att.percentage < 65) {
        reasons.push(`উপস্থিতি কম (${toBengaliNumber(att.percentage)}%)`);
        riskScore += Math.max(10, 65 - att.percentage);
      }

      if (reasons.length > 0) {
        list.push({
          student: std,
          classNameBn: cls?.nameBn || std.classId,
          failedSubjects,
          lowSubjects,
          hasExamData,
          averagePct,
          gpa,
          overallGrade,
          attendancePct: att.percentage,
          hasAttendanceData,
          dueAmount,
          riskScore,
          reasons,
        });
      }
    }

    list.sort((a, b) => b.riskScore - a.riskScore || a.student.roll - b.student.roll);
    return list;
  }, [
    students,
    classes,
    weakExamId,
    selectedYear,
    examRecords,
    finalMeritSlips,
    calculateStudentAttendanceMetrics,
    financeOverview.dueByStudent,
  ]);

  const filteredWeakStudents = useMemo(() => {
    if (weakClassFilter === 'all') return weakStudentsReport;
    return weakStudentsReport.filter((item) => item.student.classId === weakClassFilter);
  }, [weakStudentsReport, weakClassFilter]);

  // 4) Handwriting Standard Tracking (with Student Photos)
  const handwritingReport = useMemo(() => {
    const classById = new Map(classes.map((c) => [c.id, c]));
    const rows = students.map((std) => {
      const manual = handwritingAssessments[std.id] as StudentHandwritingAssessment | undefined;
      let resolvedStatus: HandwritingGradeStatus | 'unassessed' = manual?.status || 'unassessed';
      let noteBn = manual?.noteBn || '';
      let scoreOutOf10 = manual?.scoreOutOf10;
      let sourceLabel = manual ? `মূল্যায়ন: ${manual.assessedBy}` : '';

      // If not manually assessed yet, check if there is a handwriting/drawing subject mark in examRecords
      if (!manual) {
        const cls = classById.get(std.classId);
        const hwSubject = (cls?.defaultSubjects || []).find((sub) =>
          /হাতের লেখা|handwriting|চারু|অঙ্কন/i.test(sub.nameBn)
        );
        if (hwSubject) {
          const rec = examRecords[`${std.id}_${weakExamId}_${selectedYear}`];
          const mark = rec?.marks?.[hwSubject.id]?.totalMarks;
          if (mark !== null && mark !== undefined && hwSubject.fullMarks > 0) {
            const pct = (mark / hwSubject.fullMarks) * 100;
            scoreOutOf10 = Math.round((pct / 10) * 10) / 10;
            sourceLabel = `${hwSubject.nameBn}: ${toBengaliNumber(mark)}/${toBengaliNumber(hwSubject.fullMarks)}`;
            if (pct < 45) {
              resolvedStatus = 'below_standard';
              noteBn = `${hwSubject.nameBn}-এ প্রাপ্ত নম্বর ${toBengaliNumber(Math.round(pct))}%`;
            } else if (pct < 60) {
              resolvedStatus = 'needs_improvement';
              noteBn = `${hwSubject.nameBn}-এ মান উন্নয়ন প্রয়োজন (${toBengaliNumber(Math.round(pct))}%)`;
            } else if (pct < 80) {
              resolvedStatus = 'satisfactory';
            } else {
              resolvedStatus = 'excellent';
            }
          }
        }
      }

      return {
        student: std,
        classNameBn: classMap.get(std.classId) || std.classId,
        status: resolvedStatus as HandwritingGradeStatus | 'unassessed',
        scoreOutOf10,
        noteBn,
        sourceLabel,
        updatedAt: manual?.updatedAt || '',
      };
    });

    const belowStandardList = rows.filter(
      (r) => r.status === 'below_standard' || r.status === 'needs_improvement'
    );
    const strictFailedCount = rows.filter((r) => r.status === 'below_standard').length;
    const needsImprovementCount = rows.filter((r) => r.status === 'needs_improvement').length;
    const passedCount = rows.filter(
      (r) => r.status === 'satisfactory' || r.status === 'excellent'
    ).length;
    const unassessedCount = rows.filter((r) => r.status === 'unassessed').length;

    return {
      allRows: rows,
      belowStandardList,
      strictFailedCount,
      needsImprovementCount,
      passedCount,
      unassessedCount,
    };
  }, [students, classes, handwritingAssessments, examRecords, weakExamId, selectedYear, classMap]);

  const filteredHandwritingRows = useMemo(() => {
    const base =
      hwFilterMode === 'failed_only'
        ? handwritingReport.belowStandardList
        : handwritingReport.allRows;
    if (hwClassFilter === 'all') return base;
    return base.filter((r) => r.student.classId === hwClassFilter);
  }, [handwritingReport, hwFilterMode, hwClassFilter]);

  const pendingLeaves = useMemo(
    () =>
      staffLeaves
        .filter((l) => l.status === 'pending')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [staffLeaves]
  );

  const pendingRequisitions = useMemo(
    () =>
      staffRequisitions
        .filter((r) => r.status === 'pending')
        .sort((a, b) => {
          if (a.urgency !== b.urgency) return a.urgency === 'urgent' ? -1 : 1;
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [staffRequisitions]
  );

  const approvedRequisitions = useMemo(
    () =>
      staffRequisitions
        .filter((r) => r.status === 'approved')
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)),
    [staffRequisitions]
  );

  const reviewedRequisitions = useMemo(
    () =>
      staffRequisitions
        .filter((r) => r.status !== 'pending')
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)),
    [staffRequisitions]
  );

  const reviewedLeaves = useMemo(
    () =>
      staffLeaves
        .filter((l) => l.status !== 'pending')
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)),
    [staffLeaves]
  );

  const totalPendingApprovals = pendingRequisitions.length + pendingLeaves.length;

  const handleLeaveDecision = async (leaveId: string, decision: 'approved' | 'rejected') => {
    if (!canApproveRequests) return;
    setBusyLeaveId(leaveId);
    setApprovalFeedback(null);
    try {
      const reviewerLabel = `${session.displayName}${session.designationBn ? ` (${session.designationBn})` : ''}`;
      const note = (leaveReviewNotes[leaveId] || '').trim() || undefined;
      await reviewStaffLeave(leaveId, decision, reviewerLabel, note);
      setLeaveReviewNotes((prev) => {
        const next = { ...prev };
        delete next[leaveId];
        return next;
      });
      setApprovalFeedback(
        decision === 'approved'
          ? 'ছুটির আবেদন প্রিন্সিপাল কর্তৃক অনুমোদিত হয়েছে এবং বেতন হিসাবে স্বয়ংক্রিয়ভাবে সমন্বয় হয়েছে।'
          : 'ছুটির আবেদন প্রত্যাখ্যান করা হয়েছে।'
      );
      setTimeout(() => setApprovalFeedback(null), 4000);
    } finally {
      setBusyLeaveId(null);
    }
  };

  const handleRequisitionDecision = async (
    req: StaffRequisition,
    decision: 'approved' | 'rejected',
    certificateDetailsOverride?: StaffCertificateDetails,
    explicitNote?: string
  ) => {
    if (!canApproveRequests) return;
    setBusyReqId(req.id);
    setApprovalFeedback(null);
    try {
      const reviewerLabel = `${session.displayName}${session.designationBn ? ` (${session.designationBn})` : ''}`;
      const note =
        (typeof explicitNote === 'string' ? explicitNote.trim() : '') ||
        (reqReviewNotes[req.id] || '').trim() ||
        undefined;
      const updated = await reviewStaffRequisition(
        req.id,
        decision,
        reviewerLabel,
        note,
        certificateDetailsOverride || req.certificateDetails
      );
      if (updated) {
        setReviewingCertReq(null);
        setReqReviewNotes((prev) => {
          const next = { ...prev };
          delete next[req.id];
          return next;
        });
        setApprovalFeedback(
          decision === 'approved'
            ? req.category === 'certificate'
              ? `"${req.title}" প্রত্যয়নপত্র প্রিন্সিপাল কর্তৃক অনুমোদিত হয়েছে — আবেদনকারী এখন প্রিন্ট/PDF করতে পারবেন।`
              : `"${req.title}" (${REQUISITION_CATEGORY_LABELS[req.category]}) প্রিন্সিপাল কর্তৃক অনুমোদিত হয়েছে।`
            : `"${req.title}" আবেদনটি প্রত্যাখ্যান করা হয়েছে।`
        );
      } else {
        setApprovalFeedback('সিদ্ধান্ত সংরক্ষণ করা যায়নি। অনুগ্রহ করে প্রিন্সিপাল সেশন যাচাই করুন।');
      }
      setTimeout(() => setApprovalFeedback(null), 5000);
    } finally {
      setBusyReqId(null);
    }
  };

  const handleSaveHandwritingStatus = (
    std: Student,
    status: HandwritingGradeStatus,
    explicitScore?: number
  ) => {
    const parsedScore =
      typeof explicitScore === 'number'
        ? explicitScore
        : hwDraftScores[std.id] !== undefined && hwDraftScores[std.id] !== ''
        ? Math.min(10, Math.max(0, Number(hwDraftScores[std.id])))
        : status === 'below_standard'
        ? 4
        : status === 'needs_improvement'
        ? 5.5
        : status === 'satisfactory'
        ? 7.5
        : 9.5;

    const noteVal =
      hwDraftNotes[std.id] !== undefined
        ? hwDraftNotes[std.id]
        : handwritingAssessments[std.id]?.noteBn || '';

    updateHandwritingAssessment(std.id, {
      status,
      scoreOutOf10: Number.isFinite(parsedScore) ? parsedScore : undefined,
      noteBn: noteVal.trim(),
      assessedBy: `${session.displayName}${session.designationBn ? ` (${session.designationBn})` : ''}`,
    });
    setHwSaveNotice(`"${std.nameBn}"-এর হাতের লেখার মান সংরক্ষিত হয়েছে।`);
    setTimeout(() => setHwSaveNotice(null), 3000);
  };

  const modalClassStudents = useMemo(() => {
    const q = hwModalSearch.trim().toLowerCase();
    return students
      .filter((s) => s.classId === hwModalClassId)
      .filter(
        (s) =>
          !q ||
          s.nameBn.toLowerCase().includes(q) ||
          String(s.roll).includes(q)
      )
      .sort((a, b) => Number(a.roll) - Number(b.roll));
  }, [students, hwModalClassId, hwModalSearch]);

  const showSection = (key: Exclude<FocusSection, 'all'>) =>
    activeSection === 'all' || activeSection === key;

  const headerTitle = isPrincipal
    ? `প্রিন্সিপাল চূড়ান্ত অনুমোদন ও প্রশাসনিক কেন্দ্র — ${session.displayName}`
    : isEntrepreneur
    ? `শিক্ষা উদ্যোক্তা — প্রাতিষ্ঠানিক উন্নয়ন ও কৌশলগত পোর্টাল — ${session.displayName}`
    : `সহ অধ্যক্ষ — একাডেমিক ও প্রশাসনিক সমন্বয় কেন্দ্র — ${session.displayName}`;

  const headerSubtitle = isPrincipal
    ? `${schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'} (${selectedYear}) — চাকরি/নিয়োগ, কেনাকাটা ও মেরামতের রিকুইজিশন, ছুটির দরখাস্ত অনুমোদন এবং সকল স্টাফ-শিক্ষার্থীর সার্বক্ষণিক তদারকি।`
    : isEntrepreneur
    ? `${schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'} (${selectedYear}) — প্রতিষ্ঠানের অবকাঠামোগত ও শিক্ষামান উন্নয়ন, রাজস্ব ও ঝুঁকি প্রতিরোধ, এবং উন্নয়ন/ক্রয় প্রস্তাব প্রিন্সিপালের কাছে প্রেরণ।`
    : `${schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'} (${selectedYear}) — ক্লাস পরিচালনা, স্টাফ কাজের তদারকি, দুর্বল ও হাতের লেখায় পিছিয়ে থাকা শিক্ষার্থীদের উন্নয়ন এবং প্রয়োজনীয় রিকুইজিশন প্রেরণ।`;

  const pendingMarkApprovalCount = useMemo(() => {
    const activeExamId = selectedExamId || examTerms[0]?.id || 'term_2';
    const normYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
    const pendingKeys = new Set<string>();

    for (const sub of Object.values(markEntrySubmissions || {})) {
      if (sub && sub.status === 'pending_approval') {
        pendingKeys.add(
          buildMarkSubmissionId({
            examId: sub.examId,
            academicYear: sub.academicYear,
            classId: sub.classId,
            section: sub.section,
            subjectId: sub.subjectId,
          })
        );
      }
    }

    for (const cls of classes) {
      const secs = new Set<string>();
      for (const s of students) {
        if (
          s.classId === cls.id &&
          (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normYear)
        ) {
          secs.add((s.section || '').trim());
        }
      }
      if (secs.size === 0) secs.add('');

      for (const sec of secs) {
        for (const sub of cls.defaultSubjects || []) {
          const submission = findMatchingMarkSubmission({
            markEntrySubmissions,
            examId: activeExamId,
            academicYear: normYear,
            classId: cls.id,
            section: sec,
            subjectId: sub.id,
          });
          if (submission) continue;
          const liveStats = computeLiveSubjectMarkStats({
            students,
            examRecords,
            examId: activeExamId,
            academicYear: normYear,
            classId: cls.id,
            section: sec,
            subjectId: sub.id,
          });
          if (liveStats.enteredCount > 0) {
            pendingKeys.add(
              buildMarkSubmissionId({
                examId: activeExamId,
                academicYear: normYear,
                classId: cls.id,
                section: sec,
                subjectId: sub.id,
              })
            );
          }
        }
      }
    }

    return pendingKeys.size;
  }, [classes, students, examTerms, examRecords, markEntrySubmissions, selectedExamId, selectedYear]);

  const sectionTabs: Array<{ id: FocusSection; label: string }> = isPrincipal
    ? [
        { id: 'all', label: 'সকল বিশ্লেষণ একসাথে' },
        {
          id: 'approvals',
          label: `প্রিন্সিপাল অনুমোদন (${toBengaliNumber(totalPendingApprovals)})`,
        },
        {
          id: 'mark_approvals',
          label: `মার্ক এন্ট্রি অনুমোদন (${toBengaliNumber(pendingMarkApprovalCount)})`,
        },
        { id: 'assembly_bell', label: 'সমাবেশ ও বেল সময়সূচী' },
        { id: 'classroom_tracking', label: 'জাদুর কাগজ ও পাঠ মূল্যায়ন' },
        { id: 'staff', label: 'স্টাফ উপস্থিতি ও সেলারি লজিক' },
        { id: 'finance', label: 'ফি আদায় ও ক্ষতি প্রতিরোধ' },
        {
          id: 'weak_students',
          label: `দুর্বল শিক্ষার্থী (${toBengaliNumber(weakStudentsReport.length)})`,
        },
        {
          id: 'handwriting',
          label: `হাতের লেখা (${toBengaliNumber(handwritingReport.belowStandardList.length)})`,
        },
      ]
    : [
        { id: 'all', label: 'সকল বিশ্লেষণ একসাথে' },
        {
          id: 'mark_approvals',
          label: `শিক্ষক মার্ক এন্ট্রি ও অনুমোদন (${toBengaliNumber(pendingMarkApprovalCount)})`,
        },
        {
          id: 'development',
          label: isEntrepreneur ? 'প্রতিষ্ঠান উন্নয়ন ও প্রস্তাব' : 'রিকুইজিশন ও উন্নয়ন প্রস্তাব',
        },
        { id: 'classroom_tracking', label: 'জাদুর কাগজ ও পাঠ মূল্যায়ন' },
        { id: 'staff', label: 'স্টাফ উপস্থিতি ও সেলারি লজিক' },
        { id: 'finance', label: 'ফি আদায় ও ক্ষতি প্রতিরোধ' },
        {
          id: 'weak_students',
          label: `দুর্বল শিক্ষার্থী (${toBengaliNumber(weakStudentsReport.length)})`,
        },
        {
          id: 'handwriting',
          label: `হাতের লেখা (${toBengaliNumber(handwritingReport.belowStandardList.length)})`,
        },
      ];

  const executiveRoleTheme = isPrincipal
    ? ROLE_DASHBOARD_THEMES.principal
    : isEntrepreneur
    ? ROLE_DASHBOARD_THEMES.entrepreneur
    : ROLE_DASHBOARD_THEMES.developer;

  const isTeachingOfficial = useMemo(() => {
    if (isAlsoTeacher || session.isAlsoTeacher) return true;
    const name = session.displayName || '';
    if (!name.trim()) return false;
    return MASTER_CLASS_ROUTINE.some((row) =>
      Object.values(row.slots).some((cell) =>
        cell?.teacherBn ? doesRoutineCellMatchTeacher(cell.teacherBn, name) : false
      )
    );
  }, [isAlsoTeacher, session.isAlsoTeacher, session.displayName]);

  return (
    <div className="space-y-6 text-slate-900">
      {/* 1. EXECUTIVE BRIEFING HEADER (Role-Differentiated: Principal vs. Education Entrepreneur vs. VP) */}
      <section
        className={`${executiveRoleTheme.heroClass} text-white rounded-2xl border p-5 sm:p-6 transition-colors`}
      >
        <div className="flex flex-col gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200 font-medium">
              <span className="font-bold text-amber-300">
                {session.designationBn || 'অফিসিয়াল নির্বাহী'}
              </span>
              <span className="text-white/30">·</span>
              <span className="font-mono text-white/95">{session.staffCode || 'DL-OFF'}</span>
              <span className="text-white/30">·</span>
              <span
                className={
                  isPrincipal
                    ? 'font-bold text-amber-200'
                    : isEntrepreneur
                    ? 'font-bold text-emerald-300'
                    : 'font-semibold text-sky-200'
                }
              >
                {isPrincipal
                  ? 'চূড়ান্ত অনুমোদন ও প্রশাসনিক ক্ষমতা'
                  : isEntrepreneur
                  ? 'প্রতিষ্ঠান উন্নয়ন ও বোর্ড পর্যবেক্ষণ'
                  : 'একাডেমিক সমন্বয় ও পর্যবেক্ষণ'}
              </span>
              <span className="text-white/30">·</span>
              <span className="tabular-nums text-slate-200/90">ঢাকা সময়: {formatDhakaClockBn(nowMs)}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white tracking-tight">
              {headerTitle}
            </h1>

            <p className="text-xs sm:text-sm text-slate-200/90 max-w-3xl leading-relaxed">
              {headerSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-4 border-t border-white/15">
            <button
              type="button"
              onClick={() => onNavigate('defaulters')}
              className="px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <CreditCard className="w-4 h-4 text-slate-900 shrink-0" />
              <span className="truncate">বকেয়া ও খেলাপি তদারকি</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('daily_report')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <Receipt className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="truncate">দৈনিক আদায়</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('staff_profiles')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <UserCheck className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">প্রোফাইল, আইডি ও প্রত্যয়ন</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <Eye className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">শিক্ষার্থী ডিরেক্টরি</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('session_rollover')}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400/35 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span className="truncate">নতুন শিক্ষাবর্ষ (প্রমোশন)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('book_distribution')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">বই বিতরণী তথ্যছক (A4)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notice_board_result')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">নোটিশ বোর্ড রেজাল্ট (A4)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('student_id_cards')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <CreditCard className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">স্টুডেন্ট আইডি কার্ড</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('qr_scanner')}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <QrCode className="w-4 h-4 text-teal-300 shrink-0" />
              <span className="truncate">QR গেটপাস স্ক্যানার</span>
            </button>
            {isTeachingOfficial && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('my_dashboard')}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-500/90 hover:bg-indigo-400 text-white border border-indigo-300/40 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">আমার শিক্ষক ড্যাশবোর্ড</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('class_routine')}
                  className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
                >
                  <CalendarCheck className="w-4 h-4 text-sky-200 shrink-0" />
                  <span className="truncate">ক্লাস রুটিন</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('classroom_lesson_hub')}
                  className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
                >
                  <ClipboardCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="truncate">ক্লাসরুম ও লেসন প্ল্যান</span>
                </button>
              </>
            )}
            {linkedChildrenCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('my_children')}
                className="px-3.5 py-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-300/35 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
              >
                <span className="truncate">আমার সন্তান ({toBengaliNumber(linkedChildrenCount)})</span>
              </button>
            )}
          </div>
        </div>

        <SchoolSocialLinks
          variant="dark"
          className="relative mt-4 pt-3.5 border-t border-white/15"
        />

        {/* Role Data-Safety Notice + Section Switcher */}
        <div className="relative mt-4 pt-4 border-t border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {sectionTabs.map((tab) => {
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition border ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                      : 'bg-white/10 text-blue-100 border-white/15 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-blue-100/80">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>
              {isPrincipal
                ? 'অনুমোদন সুরক্ষা: রিকুইজিশন ও ছুটি অনুমোদনের একক ক্ষমতা কেবল প্রিন্সিপালের'
                : 'ডাটা সুরক্ষা: শিক্ষার্থী তথ্য পরিবর্তন ও প্রাতিষ্ঠানিক অনুমোদন আপনার আওতামুক্ত'}
            </span>
          </div>
        </div>
      </section>

      {/* 0. DEVELOPER CONFIRMATION READ-ONLY LOCK NOTICE (When Confirmed & Locked) */}
      {schoolInfo.developerDataConfirmedLocked && (
        <div
          data-testid="official-developer-confirm-readonly-banner"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5"
        >
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>ডেভেলপার কর্তৃক সকল মূল তথ্য যাচাই ও চূড়ান্ত নিশ্চিত (Read-Only):</strong>{' '}
            বর্তমানে শিক্ষার্থী, পরীক্ষার নম্বর, হাজিরা, ফি ও প্রাতিষ্ঠানিক তথ্য শুধুমাত্র দেখার ও প্রিন্ট/PDF ডাউনলোডের জন্য উন্মুক্ত। কোনো মূল তথ্য পরিবর্তন করা যাবে না। (শিক্ষকদের ৪-দফা দৈনিক চেকলিস্ট, প্রতিদিনের ডাইরী ও অভিভাবকের ফলাফল অনুমতি সচল রয়েছে।)
          </div>
        </div>
      )}

      {/* 1A. LIVE REAL-TIME TEACHER & STAFF ATTENDANCE CONFIRMATION BANNER */}
      <LiveStaffConfirmationBanner
        voiceAutoplayBlocked={staffVoiceAutoplayBlocked}
        onClearBlocked={onClearStaffVoiceBlocked}
      />

      {/* 1A-2. DUAL-ROLE TEACHING OFFICIAL: OWN CLASS ROUTINE & REMINDER HUB */}
      {isTeachingOfficial && (
        <section className="space-y-2">
          <TeacherRoutineReminderCard
            teacherName={session.displayName || ''}
            variant="light"
            onOpenClassPlan={(target) => {
              if (onOpenClassroomTarget) {
                onOpenClassroomTarget(target);
              } else {
                onNavigate('classroom_lesson_hub');
              }
            }}
            onOpenFullRoutine={() => onNavigate('class_routine')}
            onOpenLifeReadiness={() => onNavigate('classroom_lesson_hub')}
          />
        </section>
      )}

      {/* 1B. PRINCIPAL EXCLUSIVE APPROVAL CENTER (Visible & Actionable ONLY for Principal) */}
      {isPrincipal && showSection('approvals') && (
        <section
          id="principal-approval-center"
          className={`bg-white rounded-2xl border p-5 sm:p-6 space-y-5 ${
            totalPendingApprovals > 0 ? 'border-amber-300' : 'border-slate-200'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>প্রিন্সিপাল এক্সক্লুসিভ অনুমোদন ও রিকুইজিশন কেন্দ্র</span>
                </h2>
                <span className="text-xs font-bold text-rose-700 tabular-nums">
                  {totalPendingApprovals > 0
                    ? `${toBengaliNumber(totalPendingApprovals)}টি আবেদন সিদ্ধান্তের অপেক্ষায়`
                    : 'সব আবেদন পর্যালোচিত'}
                </span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                শিক্ষা উদ্যোক্তা, শিক্ষক বা প্রতিষ্ঠানের যেকোনো পর্যায় থেকে আসা চাকরি/নিয়োগ, কেনাকাটা, মেরামত-বাজেট ও ছুটির আবেদন এখানে পেন্ডিং থাকবে — প্রিন্সিপালের অনুমোদনেই তা চূড়ান্ত হবে।
              </p>
            </div>

            <div className="text-xs text-slate-600 tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1 shrink-0">
              <span>
                অপেক্ষমান রিকুইজিশন:{' '}
                <strong className="text-amber-800">{toBengaliNumber(pendingRequisitions.length)}টি</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                অপেক্ষমান ছুটি:{' '}
                <strong className="text-amber-800">{toBengaliNumber(pendingLeaves.length)}টি</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                মোট অনুমোদিত:{' '}
                <strong className="text-emerald-800">
                  {toBengaliNumber(approvedRequisitions.length + reviewedLeaves.filter((l) => l.status === 'approved').length)}টি
                </strong>
              </span>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
            {(
              [
                { id: 'all_pending', label: `সকল অপেক্ষমান (${toBengaliNumber(totalPendingApprovals)})` },
                {
                  id: 'certificate',
                  label: `প্রত্যয়নপত্র (${toBengaliNumber(pendingRequisitions.filter((r) => r.category === 'certificate').length)})`,
                },
                {
                  id: 'recruitment',
                  label: `চাকরি / নিয়োগ (${toBengaliNumber(pendingRequisitions.filter((r) => r.category === 'recruitment').length)})`,
                },
                {
                  id: 'purchase',
                  label: `কেনাকাটা (${toBengaliNumber(pendingRequisitions.filter((r) => r.category === 'purchase').length)})`,
                },
                {
                  id: 'maintenance_budget',
                  label: `মেরামত ও বাজেট (${toBengaliNumber(pendingRequisitions.filter((r) => r.category === 'maintenance' || r.category === 'budget_other').length)})`,
                },
                { id: 'leaves', label: `ছুটির দরখাস্ত (${toBengaliNumber(pendingLeaves.length)})` },
                {
                  id: 'history',
                  label: `সিদ্ধান্তের ইতিহাস (${toBengaliNumber(reviewedRequisitions.length + reviewedLeaves.length)})`,
                },
              ] as Array<{ id: ApprovalFilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setApprovalTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  approvalTab === tab.id
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {approvalFeedback && (
            <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{approvalFeedback}</span>
            </div>
          )}

          {approvalTab === 'history' ? (
            <div className="space-y-3">
              {reviewedRequisitions.length === 0 && reviewedLeaves.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  এখনো কোনো রিকুইজিশন বা ছুটির সিদ্ধান্তের ইতিহাস নেই।
                </p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                  {reviewedRequisitions.slice(0, 12).map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {req.title}{' '}
                          <span className="font-normal text-slate-500">
                            · {REQUISITION_CATEGORY_LABELS[req.category]}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          আবেদনকারী: {req.requestedByNameBn} ({normalizeStaffDesignation(req.requestedByDesignationBn)})
                          {typeof req.estimatedCost === 'number' && req.estimatedCost > 0
                            ? ` · ৳${toBengaliNumber(req.estimatedCost)}`
                            : ''}
                          {req.reviewNote ? ` · মন্তব্য: ${req.reviewNote}` : ''}
                        </div>
                      </div>
                      <span
                        className={`font-bold whitespace-nowrap shrink-0 ${
                          req.status === 'approved' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {req.status === 'approved' ? 'অনুমোদিত' : 'প্রত্যাখ্যাত'}
                      </span>
                    </div>
                  ))}
                  {reviewedLeaves.slice(0, 10).map((lv) => (
                    <div
                      key={lv.id}
                      className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          ছুটি: {lv.staffNameBn}{' '}
                          <span className="font-normal text-slate-500">
                            · {LEAVE_TYPE_LABELS[lv.leaveType]} ({toBengaliNumber(lv.daysCount)} দিন)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {lv.startDate} থেকে {lv.endDate} · {lv.reason}
                          {lv.reviewNote ? ` · মন্তব্য: ${lv.reviewNote}` : ''}
                        </div>
                      </div>
                      <span
                        className={`font-bold whitespace-nowrap shrink-0 ${
                          lv.status === 'approved' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {lv.status === 'approved' ? 'অনুমোদিত' : 'বাতিল'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            (() => {
              const filteredReqs = pendingRequisitions.filter((r) => {
                if (approvalTab === 'all_pending') return true;
                if (approvalTab === 'certificate') return r.category === 'certificate';
                if (approvalTab === 'recruitment') return r.category === 'recruitment';
                if (approvalTab === 'purchase') return r.category === 'purchase';
                if (approvalTab === 'maintenance_budget')
                  return r.category === 'maintenance' || r.category === 'budget_other';
                return false;
              });
              const filteredLeaves =
                approvalTab === 'all_pending' || approvalTab === 'leaves' ? pendingLeaves : [];

              if (filteredReqs.length === 0 && filteredLeaves.length === 0) {
                return (
                  <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
                    এই মুহূর্তে প্রিন্সিপালের অনুমোদনের জন্য কোনো পেন্ডিং রিকুইজিশন বা ছুটির দরখাস্ত নেই। কর্মচারী বা উদ্যোক্তারা নতুন রিকুইজিশন পাঠালে তাৎক্ষণিক এখানে চলে আসবে।
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  {filteredReqs.map((req) => {
                    const isBusy = busyReqId === req.id;
                    const isCertReq = req.category === 'certificate';
                    const certLabel =
                      isCertReq && req.certificateDetails?.certificateType
                        ? CERTIFICATE_TITLES[req.certificateDetails.certificateType]?.label
                        : null;
                    return (
                      <div
                        key={req.id}
                        className={`p-4 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 tabular-nums ${
                          isCertReq
                            ? 'border-indigo-200 bg-indigo-50/45'
                            : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            {isCertReq && (
                              <Award className="w-4 h-4 text-indigo-700 shrink-0" />
                            )}
                            <span className="font-bold text-[#0F1E3D] text-sm">{req.title}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-semibold text-indigo-800">
                              {REQUISITION_CATEGORY_LABELS[req.category]}
                            </span>
                            {certLabel && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="font-semibold text-amber-900">
                                  {certLabel}
                                </span>
                              </>
                            )}
                            {req.urgency === 'urgent' && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="font-bold text-rose-700">জরুরি অগ্রাধিকার</span>
                              </>
                            )}
                            {typeof req.estimatedCost === 'number' && req.estimatedCost > 0 && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="font-bold text-emerald-800">
                                  আনুমানিক ব্যয়: ৳{toBengaliNumber(req.estimatedCost)}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="text-xs text-slate-600">
                            আবেদনকারী: <strong className="text-slate-900">{req.requestedByNameBn}</strong> (
                            {normalizeStaffDesignation(req.requestedByDesignationBn)}
                            {req.requestedByStaffCode ? ` · ${req.requestedByStaffCode}` : ''})
                          </div>

                          <p className="text-xs text-slate-700 leading-relaxed">{req.description}</p>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 lg:w-[440px]">
                          {isCertReq ? (
                            <div className="flex flex-wrap items-center justify-end gap-2 w-full">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setReviewingCertReq(req)}
                                className="px-3.5 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 shadow-xs"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>সনদ যাচাই ও অনুমোদন করুন</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRequisitionDecision(req, 'rejected')}
                                className="px-3 py-2 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>প্রত্যাখ্যান</span>
                              </button>
                            </div>
                          ) : (
                            <>
                              <input
                                type="text"
                                value={reqReviewNotes[req.id] || ''}
                                onChange={(e) =>
                                  setReqReviewNotes((prev) => ({
                                    ...prev,
                                    [req.id]: e.target.value,
                                  }))
                                }
                                maxLength={250}
                                placeholder="প্রিন্সিপালের নির্দেশনা / মন্তব্য (ঐচ্ছিক)..."
                                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                              />
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRequisitionDecision(req, 'approved')}
                                  className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{isBusy ? '...' : 'অনুমোদন করুন'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRequisitionDecision(req, 'rejected')}
                                  className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>প্রত্যাখ্যান</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {filteredLeaves.map((lv) => {
                    const isBusy = busyLeaveId === lv.id;
                    return (
                      <div
                        key={lv.id}
                        className="p-4 rounded-xl border border-amber-200 bg-amber-50/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4 tabular-nums"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-bold text-slate-900 text-sm">
                              ছুটির দরখাস্ত: {lv.staffNameBn}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-semibold text-teal-800">
                              {normalizeStaffDesignation(lv.designationBn)}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-semibold text-amber-900">
                              {LEAVE_TYPE_LABELS[lv.leaveType] || lv.leaveType} ({toBengaliNumber(lv.daysCount)} দিন)
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            তারিখ: {lv.startDate} থেকে {lv.endDate} — কারণ: {lv.reason}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 lg:w-[410px]">
                          <input
                            type="text"
                            value={leaveReviewNotes[lv.id] || ''}
                            onChange={(e) =>
                              setLeaveReviewNotes((prev) => ({
                                ...prev,
                                [lv.id]: e.target.value,
                              }))
                            }
                            maxLength={250}
                            placeholder="প্রিন্সিপালের মন্তব্য (ঐচ্ছিক)..."
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleLeaveDecision(lv.id, 'approved')}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isBusy ? '...' : 'অনুমোদন'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleLeaveDecision(lv.id, 'rejected')}
                              className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>প্রত্যাখ্যান</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}

          {/* Principal Gate Scanner Delegation Control (Grant, Revoke, or Transfer Staff-Card Scan Authority) */}
          {(() => {
            const authorizedIds = Array.isArray(schoolInfo.authorizedGateScannerIds)
              ? schoolInfo.authorizedGateScannerIds
              : [];
            const activeEligibleStaff = staffAccounts
              .filter(
                (a) =>
                  a &&
                  a.status !== 'pending' &&
                  !isDeveloperOfficialAccount(a) &&
                  !(a.role === 'official' && isPrincipalAccount(a))
              )
              .sort((a, b) => getDesignationOrder(a.designationBn) - getDesignationOrder(b.designationBn));
            const activeAuthorizedStaff = authorizedIds
              .map((id) => staffAccounts.find((a) => a.id === id))
              .filter((a): a is NonNullable<typeof a> => Boolean(a));
            const effectiveSelectedCandidate =
              delegationCandidateId && activeEligibleStaff.some((s) => s.id === delegationCandidateId)
                ? delegationCandidateId
                : activeEligibleStaff[0]?.id || '';

            const runDelegationAction = async (
              action: 'grant' | 'revoke' | 'replace' | 'clear_all',
              targetId?: string
            ) => {
              setDelegationBusy(true);
              setDelegationFeedback(null);
              try {
                const res = await updateGateScannerDelegation({
                  action,
                  targetStaffId: targetId,
                });
                if (res.ok) {
                  const targetName =
                    staffAccounts.find((s) => s.id === targetId)?.nameBn || 'নির্বাচিত শিক্ষক/স্টাফ';
                  const msg =
                    action === 'grant'
                      ? `${targetName}-কে গেট স্ক্যানার অনুমোদন দেওয়া হয়েছে। এখন তাঁর ড্যাশবোর্ডে স্ক্যানার সক্রিয়।`
                      : action === 'replace'
                      ? `পূর্বের অনুমোদন বাতিল করে ${targetName}-কে গেট স্ক্যানার দায়িত্ব হস্তান্তর করা হয়েছে।`
                      : action === 'revoke'
                      ? `${targetName}-এর গেট স্ক্যানার অনুমোদন তাৎক্ষণিকভাবে বাতিল করা হয়েছে।`
                      : 'সব অতিরিক্ত গেট স্ক্যানার অনুমোদন বন্ধ করা হয়েছে। এখন কেবল প্রিন্সিপাল স্ক্যান করতে পারবেন।';
                  setDelegationFeedback({ ok: true, message: msg });
                } else {
                  setDelegationFeedback({
                    ok: false,
                    message: res.message || 'অনুমোদন পরিবর্তন করা যায়নি।',
                  });
                }
              } finally {
                setDelegationBusy(false);
              }
            };

            return (
              <div
                data-testid="principal-scanner-delegation-panel"
                className="mt-4 pt-5 border-t border-slate-200 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#0F1E3D] flex items-center gap-2 font-serif">
                      <QrCode className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>শিক্ষক ও স্টাফ গেট স্ক্যানার অনুমোদন (হস্তান্তর ও বাতিল)</span>
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      প্রিন্সিপাল প্রয়োজনে নির্দিষ্ট কোনো শিক্ষক বা স্টাফকে গেট স্ক্যানারের অনুমোদন দিতে পারবেন, এবং যেকোনো সময় তা বাতিল করে অন্য কাউকে দায়িত্ব দিতে পারবেন।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('qr_scanner')}
                    className="px-3 py-1.5 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-auto"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>আমার গেট স্ক্যানার খুলুন</span>
                  </button>
                </div>

                {delegationFeedback && (
                  <div
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      delegationFeedback.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {delegationFeedback.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                    )}
                    <span>{delegationFeedback.message}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Active Delegated Scanners */}
                  <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        বর্তমানে অনুমোদিত স্ক্যানার ({toBengaliNumber(activeAuthorizedStaff.length)} জন)
                      </span>
                      {activeAuthorizedStaff.length > 0 && (
                        <button
                          type="button"
                          disabled={delegationBusy}
                          onClick={() => runDelegationAction('clear_all')}
                          className="text-[11px] font-bold text-rose-700 hover:text-rose-800 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          সব অনুমোদন বাতিল করুন
                        </button>
                      )}
                    </div>

                    {activeAuthorizedStaff.length === 0 ? (
                      <p className="text-xs text-slate-500 leading-relaxed py-2">
                        এখন কেবল প্রিন্সিপাল ও মূল অফিসিয়াল স্ক্যানার থেকেই শিক্ষকদের কার্ড স্ক্যান করা যাবে। কোনো শিক্ষককে সাময়িক অনুমোদন দেওয়া নেই।
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {activeAuthorizedStaff.map((st) => (
                          <div
                            key={st.id}
                            className="bg-white rounded-lg border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{st.nameBn}</div>
                              <div className="text-[11px] text-slate-500">
                                {normalizeStaffDesignation(st.designationBn)} · {st.staffCode}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={delegationBusy}
                              onClick={() => runDelegationAction('revoke', st.id)}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              বাতিল করুন
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Grant / Transfer Form */}
                  <div className="lg:col-span-6 rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
                    <label
                      htmlFor="principal-scanner-delegate-select"
                      className="block text-xs font-bold text-slate-800"
                    >
                      অনুমোদন দেওয়ার বা বদলি করার জন্য শিক্ষক/স্টাফ নির্বাচন করুন:
                    </label>
                    <select
                      id="principal-scanner-delegate-select"
                      value={effectiveSelectedCandidate}
                      onChange={(e) => setDelegationCandidateId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                    >
                      {activeEligibleStaff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.nameBn} — {normalizeStaffDesignation(st.designationBn)} ({st.staffCode})
                        </option>
                      ))}
                    </select>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={delegationBusy || !effectiveSelectedCandidate}
                        onClick={() => runDelegationAction('grant', effectiveSelectedCandidate)}
                        className="px-3.5 py-2 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>এঁকে অনুমোদন দিন</span>
                      </button>

                      {activeAuthorizedStaff.length > 0 && (
                        <button
                          type="button"
                          disabled={delegationBusy || !effectiveSelectedCandidate}
                          onClick={() => runDelegationAction('replace', effectiveSelectedCandidate)}
                          className="px-3.5 py-2 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>অন্যদের তুলে এঁকে দিন (বদলি)</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* 1B-2. LIVE TEACHER MARK-ENTRY PROGRESS & PRINCIPAL EXCLUSIVE APPROVAL BOARD */}
      {(activeSection === 'all' ||
        activeSection === 'mark_approvals' ||
        (isPrincipal && activeSection === 'approvals')) && (
        <>
          <MarkApprovalProgressSection
            isPrincipal={isPrincipal}
            reviewerNameBn={session.displayName}
            onNavigate={onNavigate}
          />
          {isPrincipal && (
            <GuardianRoadmapResultPermissionCard compact />
          )}
        </>
      )}

      {/* 1C. EDUCATION ENTREPRENEUR / VP INSTITUTIONAL DEVELOPMENT & PROPOSAL HUB (Non-Principal Only) */}
      {!isPrincipal && showSection('development') && (
        <section className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-indigo-700 shrink-0" />
                  <span>
                    {isEntrepreneur
                      ? 'প্রতিষ্ঠান উন্নয়ন, ভর্তি সক্ষমতা ও কৌশলগত বোর্ড'
                      : 'প্রাতিষ্ঠানিক সমন্বয় ও অনুমোদিত উন্নয়ন কার্যক্রম'}
                  </span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  শিক্ষা উদ্যোক্তাগণ প্রতিষ্ঠানের অবকাঠামো উন্নয়ন, শিক্ষার্থী সংখ্যা বৃদ্ধি ও রাজস্ব সক্ষমতা নিয়ে কাজ করবেন; নিয়োগ বা ক্রয় সংক্রান্ত যেকোনো প্রস্তাব নিচ থেকে প্রিন্সিপালের অনুমোদনের জন্য পাঠাতে পারবেন।
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
                অনুমোদন ক্ষমতা: কেবল প্রিন্সিপাল ({toBengaliNumber(pendingRequisitions.length)}টি প্রস্তাব অপেক্ষমান)
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 tabular-nums">
              {/* Left: Class-wise Expansion Capacity & Financial Surplus */}
              <div className="lg:col-span-6 space-y-3">
                <div className="text-xs font-bold text-slate-700">
                  শ্রেণিভিত্তিক শিক্ষার্থী সক্ষমতা (Play–Class 8 · মোট {toBengaliNumber(students.length)} জন)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {financeOverview.classLedgers.map((row) => (
                    <div
                      key={row.classId}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-0.5"
                    >
                      <div className="text-xs font-bold text-slate-900">{row.classNameBn}</div>
                      <div className="text-sm font-bold text-[#0F1E3D]">
                        {toBengaliNumber(row.studentCount)} জন শিক্ষার্থী
                      </div>
                      <div className="text-[11px] text-slate-600">
                        আদায়ের হার {toBengaliNumber(row.rate)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Read-Only Tracker of Principal-Approved Institutional Upgrades */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>প্রিন্সিপাল কর্তৃক অনুমোদিত সাম্প্রতিক উন্নয়ন ও ক্রয় ({toBengaliNumber(approvedRequisitions.length)}টি)</span>
                </div>
                {approvedRequisitions.length === 0 ? (
                  <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
                    এখনো কোনো উন্নয়ন বা ক্রয় প্রস্তাব প্রিন্সিপাল কর্তৃক অনুমোদিত হয়নি। নিচের ফর্ম থেকে নতুন উন্নয়ন বা ক্রয় প্রস্তাব পাঠান।
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    {approvedRequisitions.slice(0, 8).map((req) => (
                      <div key={req.id} className="p-3 bg-white flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">{req.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {REQUISITION_CATEGORY_LABELS[req.category]} · প্রস্তাবক: {req.requestedByNameBn}
                            {req.reviewedByNameBn ? ` · অনুমোদনে: ${req.reviewedByNameBn}` : ''}
                          </div>
                        </div>
                        {typeof req.estimatedCost === 'number' && req.estimatedCost > 0 && (
                          <span className="font-bold text-emerald-800 whitespace-nowrap shrink-0">
                            ৳{toBengaliNumber(req.estimatedCost)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <ManagementRequisitionSection
            staffId={session.accountId}
            staffNameBn={session.displayName}
            designationBn={session.designationBn || 'শিক্ষা উদ্যোক্তা'}
            staffCode={session.staffCode}
          />
        </section>
      )}

      {/* 2. TOP 4 EXECUTIVE KPI STRIP (Tabular Numerals, Flat Single-Elevation Surfaces) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 leading-snug">
              মোট ফি আদায় ও বকেয়া পরিস্থিতি
            </span>
            <span className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 font-serif">
            ৳{toBengaliNumber(financeOverview.totalCollectedAll)}
          </div>
          <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100">
            <span className="text-slate-600">
              মোট বকেয়া: <strong className="text-rose-700">৳{toBengaliNumber(financeOverview.totalDueAll)}</strong>
            </span>
            <span className="font-bold text-emerald-700">
              আদায় {toBengaliNumber(financeOverview.collectionRate)}%
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 leading-snug">
              চলতি মাস নগদ প্রবাহ বনাম বেতন ব্যয়
            </span>
            <span
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                !canViewAllSalaries
                  ? 'bg-slate-100 text-slate-500'
                  : financeOverview.monthlyNetGap >= 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {!canViewAllSalaries ? (
                <Lock className="w-5 h-5" />
              ) : financeOverview.monthlyNetGap >= 0 ? (
                <TrendingUp className="w-5 h-5" />
              ) : (
                <TrendingDown className="w-5 h-5" />
              )}
            </span>
          </div>
          {canViewAllSalaries ? (
            <div
              className={`text-2xl font-bold font-serif ${
                financeOverview.monthlyNetGap >= 0 ? 'text-emerald-800' : 'text-rose-700'
              }`}
            >
              {financeOverview.monthlyNetGap >= 0 ? '+' : '-'}৳
              {toBengaliNumber(Math.abs(financeOverview.monthlyNetGap))}
            </div>
          ) : (
            <div className="text-lg font-bold font-serif text-slate-500 inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4" /> গোপনীয়
            </div>
          )}
          <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
            <span>আদায়: ৳{toBengaliNumber(financeOverview.monthCollected)}</span>
            <span>
              {canViewAllSalaries
                ? `বেতন ব্যয়: ৳${toBengaliNumber(monthlyTotalPayroll)}`
                : 'বেতন ব্যয়: গোপনীয়'}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 leading-snug">
              তাৎক্ষণিক স্টাফ ও শিক্ষার্থী উপস্থিতি
            </span>
            <span className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-slate-900 font-serif">
            {toBengaliNumber(presentTodayCount)} / {toBengaliNumber(staffRows.length)} জন স্টাফ
          </div>
          <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
            <span>আজকের শ্রম: {formatWorkedDurationBn(todayTotalWorkedMinutes)}</span>
            <span className="font-semibold text-indigo-700">
              শিক্ষার্থী {toBengaliNumber(studentTodayAttendance.pct)}%
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 leading-snug">
              একাডেমিক ও হাতের লেখার সতর্কতা
            </span>
            <span className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <FileWarning className="w-5 h-5" />
            </span>
          </div>
          <div className="text-2xl font-bold text-rose-700 font-serif">
            {toBengaliNumber(handwritingReport.belowStandardList.length)} জন পিছিয়ে
          </div>
          <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
            <span>
              দুর্বল শিক্ষার্থী: <strong className="text-amber-800">{toBengaliNumber(weakStudentsReport.length)} জন</strong>
            </span>
            <button
              type="button"
              onClick={() => setIsHwModalOpen(true)}
              className="font-bold text-[#0F1E3D] hover:text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
            >
              মূল্যায়ন করুন →
            </button>
          </div>
        </div>
      </section>

      {/* 3. REAL-TIME STAFF ATTENDANCE, WORKLOAD & SALARY GENERATION LOGIC */}
      {showSection('staff') && (
        <section className="bg-white rounded-2xl border border-blue-200/80 shadow-[0_8px_24px_-12px_rgba(15,30,61,0.16)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-blue-100">
            <div>
              <h2 className="text-lg font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-700" />
                <span>সকল এমপ্লয়ীর উপস্থিতি, কাজের পরিমাণ ও সেলারি জেনারেশন লজিক</span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                আজ বর্তমানে কর্মরত <strong>{toBengaliNumber(onDutyTodayCount)} জন</strong> · মোট উপস্থিত{' '}
                <strong>{toBengaliNumber(presentTodayCount)} জন</strong> · নির্বাচিত মাসের মোট শ্রমঘণ্টা{' '}
                <strong>{formatWorkedDurationBn(monthlyTotalWorkedMinutes)}</strong> (ওভারটাইম{' '}
                <strong>{formatWorkedDurationBn(monthlyTotalOvertimeMinutes)}</strong>)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={selectedMonthIso}
                onChange={(e) => setSelectedMonthIso(e.target.value)}
                aria-label="মাস নির্বাচন"
                className="text-xs font-bold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    মাস: {m}
                  </option>
                ))}
              </select>

              <select
                value={designationFilter}
                onChange={(e) => setDesignationFilter(e.target.value)}
                aria-label="পদবি ফিল্টার"
                className="text-xs font-bold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                <option value="all">সকল বেতনভুক্ত পদবি ({toBengaliNumber(staffRows.length)} জন)</option>
                {STAFF_DESIGNATIONS.filter((d) => d.key !== 'education_entrepreneur').map((d) => (
                  <option key={d.key} value={d.labelBn}>
                    {d.labelBn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Staff Attendance + Workload + Net Pay Table */}
            <div className="xl:col-span-8 overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-2.5 px-3">কর্মকর্তা / এমপ্লয়ী</th>
                    <th className="py-2.5 px-2.5">আজকের উপস্থিতি</th>
                    <th className="py-2.5 px-2.5">আজকের কাজ</th>
                    <th className="py-2.5 px-2.5">মাসিক শ্রম ও দিন</th>
                    <th className="py-2.5 px-2.5 text-right">মূল বেতন</th>
                    <th className="py-2.5 px-2.5 text-right">কর্তন / ওটি</th>
                    <th className="py-2.5 px-3 text-right">নিট বেতন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaffRows.map((row) => {
                    const isSelected = inspectedStaffRow?.staff.id === row.staff.id;
                    const canSeeThisRowSalary =
                      canViewAllSalaries || row.staff.id === session.accountId;
                    return (
                      <tr
                        key={row.staff.id}
                        onClick={() => setSelectedStaffId(row.staff.id)}
                        className={`cursor-pointer transition ${
                          isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{row.staff.nameBn}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.normalizedDesignation} ·{' '}
                            <span className="font-mono">{row.staff.staffCode}</span>
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          {row.isOnLeaveToday ? (
                            <span className="inline-block px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-900 font-semibold">
                              অনুমোদিত ছুটি
                            </span>
                          ) : row.isOngoingToday ? (
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold">
                                কর্মরত
                              </span>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                প্রবেশ: {row.todayRecord?.checkInTime || '-'}
                              </div>
                            </div>
                          ) : row.isCompletedToday ? (
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-800 font-semibold">
                                শিফট সম্পন্ন
                              </span>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {row.todayRecord?.checkInTime} – {row.todayRecord?.checkOutTime}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 font-medium">চেক-ইন বাকি</span>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 whitespace-nowrap font-semibold text-slate-800">
                          {row.todayWorkedMinutes > 0
                            ? formatWorkedDurationBn(row.todayWorkedMinutes)
                            : '—'}
                        </td>

                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">
                            {formatWorkedDurationBn(row.payroll.totalWorkedMinutes)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            উপস্থিত {toBengaliNumber(row.payroll.presentDays)} দিন · অনুপস্থিত{' '}
                            <span
                              className={
                                row.payroll.absentDays > 0 ? 'text-rose-700 font-bold' : ''
                              }
                            >
                              {toBengaliNumber(row.payroll.absentDays)} দিন
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-2.5 text-right font-semibold text-slate-700 whitespace-nowrap">
                          {canSeeThisRowSalary ? (
                            <span>
                              ৳{toBengaliNumber(row.payroll.baseMonthlySalary)}
                              {row.payroll.baseMonthlySalary === 0 && (
                                <span className="block text-[10px] font-medium text-amber-700">
                                  অনির্ধারিত
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400 font-medium text-[11px]">
                              <Lock className="w-3 h-3" /> গোপনীয়
                            </span>
                          )}
                        </td>

                        <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                          {canSeeThisRowSalary ? (
                            <>
                              <div className="text-rose-700">
                                -৳{toBengaliNumber(row.payroll.absentDeduction)}
                              </div>
                              <div className="text-emerald-700">
                                +৳{toBengaliNumber(row.payroll.overtimeBonus)}
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400 text-[11px]">গোপনীয়</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right font-bold text-[#0F1E3D] whitespace-nowrap">
                          {canSeeThisRowSalary ? (
                            `৳${toBengaliNumber(row.payroll.estimatedNetSalary)}`
                          ) : (
                            <span className="text-slate-400 font-medium text-[11px]">গোপনীয়</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Transparent Salary Generation Logic Breakdown */}
            <div className="xl:col-span-4 bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3 tabular-nums">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h3 className="text-sm font-bold text-[#0F1E3D] flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-indigo-700" />
                  <span>সেলারি জেনারেশনের পূর্ণাঙ্গ লজিক</span>
                </h3>
                <span className="text-[11px] font-mono text-slate-500">{selectedMonthIso}</span>
              </div>

              {inspectedStaffRow ? (() => {
                const canSeeInspectedSalary =
                  canViewAllSalaries || inspectedStaffRow.staff.id === session.accountId;
                return (
                  <div className="space-y-3 text-xs">
                    <div className="pb-2 border-b border-slate-200">
                      <div className="font-bold text-slate-900 text-sm">
                        {inspectedStaffRow.staff.nameBn}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {inspectedStaffRow.staff.role === 'employee' ? 'এমপ্লয়ী' : 'অফিসিয়াল'} ({inspectedStaffRow.normalizedDesignation}) · দৈনিক নির্ধারিত শিফট:{' '}
                        <strong>{toBengaliNumber(inspectedStaffRow.payroll.dailyShiftHours)} ঘণ্টা</strong>
                      </div>
                    </div>

                    {canSeeInspectedSalary ? (
                      <>
                        <div className="space-y-2 text-slate-700">
                          <div className="flex items-center justify-between">
                            <span>১. নির্ধারিত মাসিক মূল বেতন</span>
                            <strong className="text-slate-900">
                              ৳{toBengaliNumber(inspectedStaffRow.payroll.baseMonthlySalary)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>
                              ২. মাসের কার্যদিবস (সাপ্তাহিক ও সরকারি ছুটি বাদে)
                            </span>
                            <strong>
                              {toBengaliNumber(inspectedStaffRow.payroll.totalMonthlyWorkingDays)} দিন
                            </strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>৩. দৈনিক বেতনের হার (মূল ÷ কার্যদিবস)</span>
                            <strong>
                              ৳{toBengaliNumber(Math.round(inspectedStaffRow.payroll.perDaySalary))}/দিন
                            </strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>
                              ৪. অনুপস্থিতি কর্তন ({toBengaliNumber(inspectedStaffRow.payroll.absentDays)} দিন × হার)
                            </span>
                            <strong className="text-rose-700">
                              -৳{toBengaliNumber(inspectedStaffRow.payroll.absentDeduction)}
                            </strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>
                              ৫. ওভারটাইম ({formatWorkedDurationBn(inspectedStaffRow.payroll.overtimeMinutes)} × ৳
                              {toBengaliNumber(inspectedStaffRow.payroll.overtimeHourlyRate)}/ঘণ্টা)
                            </span>
                            <strong className="text-emerald-700">
                              +৳{toBengaliNumber(inspectedStaffRow.payroll.overtimeBonus)}
                            </strong>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-[#0F1E3D] text-white flex items-center justify-between">
                          <span className="font-semibold">চূড়ান্ত প্রাক্কলিত নিট বেতন</span>
                          <strong className="text-base text-amber-300">
                            ৳{toBengaliNumber(inspectedStaffRow.payroll.estimatedNetSalary)}
                          </strong>
                        </div>
                      </>
                    ) : (
                      <div className="p-4 rounded-lg border border-slate-200 bg-white text-center space-y-1.5">
                        <Lock className="w-5 h-5 text-slate-400 mx-auto" />
                        <div className="font-bold text-slate-700">বেতনের তথ্য গোপনীয়</div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          প্রত্যেক কর্মচারী শুধুমাত্র নিজের বেতন দেখতে পারবেন। অন্য কারো বেতন দেখার বা পরিবর্তনের অনুমতি কেবল প্রিন্সিপাল ও ডেভেলপারের রয়েছে।
                        </p>
                      </div>
                    )}

                    {canEditSalaries && (
                      <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/70 space-y-2.5">
                        <div className="font-bold text-indigo-950 text-[11px] flex items-center gap-1.5">
                          <PenTool className="w-3.5 h-3.5 text-indigo-700" />
                          <span>বেতন ও ওভারটাইম ইনপুট / সম্পাদনা</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="space-y-1">
                            <span className="block text-[10px] font-semibold text-slate-700">
                              মাসিক মূল বেতন (৳)
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={salaryInputVal}
                              onChange={(e) => setSalaryInputVal(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-slate-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="block text-[10px] font-semibold text-slate-700">
                              ওটি হার (৳/ঘণ্টা)
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={otRateInputVal}
                              onChange={(e) => setOtRateInputVal(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-slate-900"
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          disabled={salarySaveBusy}
                          onClick={handleSaveInlineSalary}
                          className="w-full py-2 px-3 rounded-lg bg-[#0F1E3D] hover:bg-[#1a2f59] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{salarySaveBusy ? 'সংরক্ষণ হচ্ছে...' : 'বেতন সংরক্ষণ করুন'}</span>
                        </button>
                        {salarySaveNotice && (
                          <div className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
                            {salarySaveNotice}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="text-[11px] text-slate-600 leading-relaxed pt-1">
                      <strong>হিসাবের নিয়ম:</strong> অনুমোদিত ছুটি ({toBengaliNumber(inspectedStaffRow.payroll.approvedLeaveDays)} দিন) ও সরকারি ছুটিতে বেতন কাটা হয় না। নির্ধারিত শিফট ঘণ্টার বেশি বা ছুটির দিনে কাজ করলে স্বয়ংক্রিয়ভাবে ওভারটাইম যোগ হয়।
                      {investorCount > 0
                        ? ` (বিনিয়োগকারী ${toBengaliNumber(investorCount)} জন শিক্ষা উদ্যোক্তা মাসিক বেতনভুক্ত তালিকার বাইরে রাখা হয়েছে।)`
                        : ''}
                    </div>
                  </div>
                );
              })() : (
                <p className="text-xs text-slate-500">কোনো বেতনভুক্ত এমপ্লয়ী পাওয়া যায়নি।</p>
              )}
            </div>
          </div>

        </section>
      )}

      {/* 4. BUSINESS LOSS PREVENTION & CLASS-WISE FEE COLLECTION STATUS */}
      {showSection('finance') && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-emerald-700" />
                  <span>শ্রেণিভিত্তিক ফি আদায় ও ব্যবসায়িক ঝুঁকি পর্যালোচনা</span>
                </h2>
                <p className="text-xs text-slate-600">
                  বকেয়া আদায়ের গতি বাড়িয়ে প্রতিষ্ঠানের মাসিক বেতন-ভাতা ও পরিচালন ক্ষতি এড়ানোর তাৎক্ষণিক চিত্র।
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('fees')}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ফি আদায় প্যানেল</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-2.5 px-3">শ্রেণি</th>
                    <th className="py-2.5 px-3 text-center">শিক্ষার্থী</th>
                    <th className="py-2.5 px-3 text-right">মোট আদায়</th>
                    <th className="py-2.5 px-3 text-right">অবশিষ্ট বকেয়া</th>
                    <th className="py-2.5 px-3 text-center">বকেয়াধারী</th>
                    <th className="py-2.5 px-3">আদায়ের হার</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {financeOverview.classLedgers.map((row) => (
                    <tr key={row.classId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{row.classNameBn}</td>
                      <td className="py-2.5 px-3 text-center text-slate-700">
                        {toBengaliNumber(row.studentCount)} জন
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-800">
                        ৳{toBengaliNumber(row.collected)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-rose-700">
                        ৳{toBengaliNumber(row.due)}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-700">
                        {row.defaulterCount > 0 ? (
                          <span className="font-bold text-amber-800">
                            {toBengaliNumber(row.defaulterCount)} জন
                          </span>
                        ) : (
                          <span className="text-emerald-700">০ জন</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                row.rate >= 80
                                  ? 'bg-emerald-600'
                                  : row.rate >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-rose-600'
                              }`}
                              style={{ width: `${Math.min(100, row.rate)}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-700 w-9 text-right">
                            {toBengaliNumber(row.rate)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 tabular-nums">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F1E3D]">
                অগ্রাধিকার বকেয়া তাগাদা (শীর্ষ ৬ জন)
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('defaulters')}
                className="text-xs font-bold text-rose-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                পূর্ণ তালিকা →
              </button>
            </div>

            {financeOverview.topDueStudents.length === 0 ? (
              <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-xs text-emerald-900 font-medium">
                বর্তমানে কোনো শিক্ষার্থীর বকেয়া নেই।
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {financeOverview.topDueStudents.map(({ student, classNameBn, due }) => (
                  <div key={student.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <StudentPortrait student={student} sizeClass="w-10 h-10" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-xs truncate">
                          {student.nameBn}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {classNameBn} · রোল {toBengaliRoll(student.roll)}
                          {student.guardianPhone
                            ? ` · ${toBengaliNumber(student.guardianPhone)}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-rose-700">
                        ৳{toBengaliNumber(due)}
                      </div>
                      <div className="text-[10px] text-slate-400">বকেয়া</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="font-bold text-slate-900">ক্ষতি প্রতিরোধ নির্দেশনা</div>
              <p className="text-[11px] leading-relaxed text-slate-600">
                মোট বকেয়া <strong>৳{toBengaliNumber(financeOverview.totalDueAll)}</strong>-এর অন্তত{' '}
                <strong>৫০%</strong> চলতি সপ্তাহে আদায় হলে প্রতিষ্ঠানের বেতন-ভাতা ব্যয় সম্পূর্ণ নিরাপদ থাকবে।
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 5. WEAK & AT-RISK STUDENTS LIST (WITH STUDENT PHOTOS) */}
      {showSection('weak_students') && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>
                  দুর্বল ও বিশেষ মনোযোগ প্রয়োজন এমন শিক্ষার্থীদের ছবিসহ তালিকা (
                  {toBengaliNumber(filteredWeakStudents.length)} জন)
                </span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                পরীক্ষায় অকৃতকার্য (F), ৪৫%-এর নিচে গড় নম্বর অথবা ৬৫%-এর কম উপস্থিতির ভিত্তিতে স্বয়ংক্রিয়ভাবে শনাক্তকৃত।
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={weakExamId}
                onChange={(e) => setWeakExamId(e.target.value)}
                aria-label="পরীক্ষা নির্বাচন"
                className="text-xs font-bold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                {examTerms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.nameBn}
                  </option>
                ))}
              </select>

              <select
                value={weakClassFilter}
                onChange={(e) => setWeakClassFilter(e.target.value)}
                aria-label="শ্রেণি ফিল্টার"
                className="text-xs font-bold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                <option value="all">সকল শ্রেণি</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.nameBn}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onNavigate('results')}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                রেজাল্ট কার্ড
              </button>
            </div>
          </div>

          {filteredWeakStudents.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
              <GraduationCap className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                নির্বাচিত শ্রেণি ও পরীক্ষায় কোনো দুর্বল/অকৃতকার্য শিক্ষার্থী শনাক্ত হয়নি
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                যদি পরীক্ষার নম্বর এখনো এন্ট্রি না হয়ে থাকে, তবে শিক্ষকদের মার্ক এন্ট্রি সম্পন্ন করতে বলুন অথবা অন্য পরীক্ষা নির্বাচন করুন।
              </p>
              <button
                type="button"
                onClick={() => onNavigate('marks_entry')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F1E3D] text-white text-xs font-bold cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>মার্ক এন্ট্রি দেখুন</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
              {filteredWeakStudents.map((item) => (
                <div
                  key={item.student.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3.5"
                >
                  <StudentPortrait student={item.student} sizeClass="w-16 h-16" />

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">
                          {item.student.nameBn}
                        </div>
                        <div className="text-xs text-slate-600">
                          {item.classNameBn} · রোল {toBengaliRoll(item.student.roll)} ·{' '}
                          <span className="font-mono text-[11px]">
                            {item.student.portalUserId || getStudentPortalId(item.student)}
                          </span>
                        </div>
                      </div>

                      {item.hasExamData && (
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold border shrink-0 ${
                            item.overallGrade === 'F'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                          }`}
                        >
                          {toBengaliNumber(item.averagePct)}% ({item.overallGrade})
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-rose-700">
                      সতর্কতা: {item.reasons.join(' · ')}
                    </div>

                    {item.failedSubjects.length > 0 && (
                      <div className="text-[11px] text-slate-700">
                        <strong>অকৃতকার্য বিষয়:</strong>{' '}
                        {item.failedSubjects
                          .map(
                            (fs) =>
                              `${fs.nameBn} (${toBengaliNumber(fs.obtained)}/${toBengaliNumber(fs.fullMarks)})`
                          )
                          .join(', ')}
                      </div>
                    )}

                    {item.failedSubjects.length === 0 && item.lowSubjects.length > 0 && (
                      <div className="text-[11px] text-slate-700">
                        <strong>দুর্বল বিষয়:</strong>{' '}
                        {item.lowSubjects
                          .map((ls) => `${ls.nameBn} (${toBengaliNumber(ls.pct)}%)`)
                          .join(', ')}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        অভিভাবক:{' '}
                        <strong>
                          {item.student.guardianPhone || item.student.fatherPhone
                            ? toBengaliNumber(item.student.guardianPhone || item.student.fatherPhone)
                            : 'নম্বর নেই'}
                        </strong>
                      </span>

                      <div className="flex items-center gap-3">
                        {item.hasAttendanceData && (
                          <span>হাজিরা: {toBengaliNumber(item.attendancePct)}%</span>
                        )}
                        {item.dueAmount > 0 && (
                          <span className="text-rose-700 font-semibold">
                            বকেয়া: ৳{toBengaliNumber(item.dueAmount)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5A. WEEKLY ASSEMBLY (PT) DUTY ROSTER & UPDATED 14-BELL SCHEDULE (PRINCIPAL) */}
      {isPrincipal && showSection('assembly_bell') && (
        <AssemblyAndBellScheduleCard mode="manage" reviewerNameBn={session.displayName} />
      )}

      {/* 5B. CLASSROOM JADUR KAGOJ, LESSON EVALUATION & CROSS-TEACHER TARGETS */}
      {showSection('classroom_tracking') && (
        <PrincipalClassroomMonitorSection reviewerNameBn={session.displayName} />
      )}

      {/* 6. HANDWRITING STANDARD ACCOUNTABILITY WALL (WITH STUDENT PHOTOS) */}
      {showSection('handwriting') && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <h2 className="text-lg font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                <PenTool className="w-5 h-5 text-rose-700" />
                <span>
                  হাতের লেখায় নির্দিষ্ট মান অর্জন করতে পারেনি — ছবিসহ দায়বদ্ধতা প্রতিবেদন (
                  {toBengaliNumber(handwritingReport.belowStandardList.length)} জন)
                </span>
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                মোট <strong>{toBengaliNumber(students.length)} জন</strong> শিক্ষার্থীর মধ্যে{' '}
                <strong className="text-rose-700">
                  {toBengaliNumber(handwritingReport.strictFailedCount)} জন মান অর্জন করেনি
                </strong>{' '}
                এবং{' '}
                <strong className="text-amber-800">
                  {toBengaliNumber(handwritingReport.needsImprovementCount)} জনের উন্নতি প্রয়োজন
                </strong>{' '}
                · মানসম্মত: {toBengaliNumber(handwritingReport.passedCount)} জন · অমূল্যায়িত:{' '}
                {toBengaliNumber(handwritingReport.unassessedCount)} জন।
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={hwFilterMode}
                onChange={(e) => setHwFilterMode(e.target.value as 'failed_only' | 'all')}
                aria-label="হাতের লেখা স্ট্যাটাস ফিল্টার"
                className="text-xs font-bold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                <option value="failed_only">মান অর্জন করেনি ও দুর্বল ({toBengaliNumber(handwritingReport.belowStandardList.length)})</option>
                <option value="all">সকল শিক্ষার্থী ({toBengaliNumber(students.length)})</option>
              </select>

              <select
                value={hwClassFilter}
                onChange={(e) => setHwClassFilter(e.target.value)}
                aria-label="শ্রেণি নির্বাচন"
                className="text-xs font-bold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
              >
                <option value="all">সকল শ্রেণি</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.nameBn}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setIsHwModalOpen(true)}
                className="px-3.5 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                <PenTool className="w-3.5 h-3.5 text-amber-300" />
                <span>হাতের লেখা মূল্যায়ন এন্ট্রি</span>
              </button>
            </div>
          </div>

          {filteredHandwritingRows.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2.5">
              <UserCheck className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                {handwritingReport.unassessedCount === students.length
                  ? 'এখনো হাতের লেখার মান মূল্যায়ন শুরু হয়নি'
                  : 'নির্বাচিত শ্রেণিতে হাতের লেখায় মান-বঞ্চিত কোনো শিক্ষার্থী নেই'}
              </div>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                শিক্ষক বা অফিস থেকে শিক্ষার্থীদের হাতের লেখার মান (&quot;মান অর্জন করেনি&quot; / &quot;উন্নতি প্রয়োজন&quot; / &quot;মানসম্মত&quot;) মূল্যায়ন করলে এখানে প্রত্যেকের ছবিসহ তালিকা তাৎক্ষণিক প্রদর্শিত হবে।
              </p>
              <button
                type="button"
                onClick={() => setIsHwModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-bold cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5 text-amber-300" />
                <span>এখনই শ্রেণিভিত্তিক হাতের লেখা মূল্যায়ন করুন</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
              {filteredHandwritingRows.map((row) => {
                const statusMeta =
                  row.status === 'unassessed'
                    ? {
                        label: 'অমূল্যায়িত',
                        toneClass: 'text-slate-600',
                        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                      }
                    : HANDWRITING_STATUS_META[row.status];

                return (
                  <div
                    key={row.student.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3.5"
                  >
                    <StudentPortrait student={row.student} sizeClass="w-16 h-16" />

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate">
                            {row.student.nameBn}
                          </div>
                          <div className="text-xs text-slate-600">
                            {row.classNameBn} · রোল {toBengaliRoll(row.student.roll)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-bold whitespace-nowrap shrink-0 ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      {typeof row.scoreOutOf10 === 'number' && (
                        <div className="text-xs font-semibold text-slate-700">
                          হাতের লেখার স্কোর: {toBengaliNumber(row.scoreOutOf10)} / ১০
                        </div>
                      )}

                      {row.noteBn && (
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          মন্তব্য: {row.noteBn}
                        </p>
                      )}

                      <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="truncate">
                          অভিভাবক:{' '}
                          {row.student.guardianPhone || row.student.fatherPhone
                            ? toBengaliNumber(row.student.guardianPhone || row.student.fatherPhone)
                            : '-'}
                        </span>
                        {row.status !== 'satisfactory' && row.status !== 'excellent' && (
                          <button
                            type="button"
                            onClick={() => handleSaveHandwritingStatus(row.student, 'satisfactory', 8)}
                            className="font-bold text-emerald-700 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            মান-উত্তীর্ণ চিহ্নিত করুন
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* HANDWRITING QUICK ASSESSMENT MODAL */}
      {isHwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                  <PenTool className="w-5 h-5 text-rose-700" />
                  <span>শ্রেণিভিত্তিক হাতের লেখা মূল্যায়ন ও মান নির্ধারণ</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  কোন কোন শিক্ষার্থী হাতের লেখায় নির্দিষ্ট মান অর্জন করতে পারেনি তা এখান থেকেই দ্রুত চিহ্নিত করুন — সাথে সাথেই মূল প্রেজেন্টেশনে ছবিসহ আপডেট হবে।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsHwModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">শ্রেণি নির্বাচন</label>
                <select
                  value={hwModalClassId}
                  onChange={(e) => setHwModalClassId(e.target.value)}
                  className="w-full text-xs font-bold border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-900"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.nameBn} ({toBengaliNumber(students.filter((s) => s.classId === cls.id).length)} জন)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">শিক্ষার্থী খুঁজুন</label>
                <input
                  type="text"
                  value={hwModalSearch}
                  onChange={(e) => setHwModalSearch(e.target.value)}
                  placeholder="নাম বা রোল লিখুন..."
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            {hwSaveNotice && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                {hwSaveNotice}
              </div>
            )}

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden tabular-nums">
              {modalClassStudents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  এই শ্রেণিতে কোনো শিক্ষার্থী পাওয়া যায়নি।
                </div>
              ) : (
                modalClassStudents.map((std) => {
                  const existing = handwritingAssessments[std.id];
                  const curStatus = existing?.status;
                  return (
                    <div
                      key={std.id}
                      className="p-3.5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StudentPortrait student={std} sizeClass="w-12 h-12" />
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                            {std.nameBn}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            রোল {toBengaliRoll(std.roll)} ·{' '}
                            {curStatus
                              ? `বর্তমান: ${HANDWRITING_STATUS_META[curStatus].label}`
                              : 'অমূল্যায়িত'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.5}
                          placeholder="নম্বর/১০"
                          value={
                            hwDraftScores[std.id] ??
                            (existing?.scoreOutOf10 !== undefined ? String(existing.scoreOutOf10) : '')
                          }
                          onChange={(e) =>
                            setHwDraftScores((prev) => ({ ...prev, [std.id]: e.target.value }))
                          }
                          className="w-20 text-xs border border-slate-300 rounded-lg px-2 py-1.5"
                        />

                        <input
                          type="text"
                          placeholder="মন্তব্য (যেমন: বর্ণের গড়ন অস্পষ্ট)"
                          value={hwDraftNotes[std.id] ?? existing?.noteBn ?? ''}
                          onChange={(e) =>
                            setHwDraftNotes((prev) => ({ ...prev, [std.id]: e.target.value }))
                          }
                          className="w-44 sm:w-52 text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
                        />

                        {(
                          [
                            'below_standard',
                            'needs_improvement',
                            'satisfactory',
                            'excellent',
                          ] as HandwritingGradeStatus[]
                        ).map((stKey) => {
                          const isCurrent = curStatus === stKey;
                          return (
                            <button
                              key={stKey}
                              type="button"
                              onClick={() => handleSaveHandwritingStatus(std, stKey)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition ${
                                isCurrent
                                  ? stKey === 'below_standard'
                                    ? 'bg-rose-700 text-white border-rose-700'
                                    : stKey === 'needs_improvement'
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : stKey === 'satisfactory'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-indigo-700 text-white border-indigo-700'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {HANDWRITING_STATUS_META[stKey].label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {reviewingCertReq && (() => {
        const applicant =
          staffAccounts.find((a) => a.id === reviewingCertReq.requestedByStaffId) ||
          ({
            id: reviewingCertReq.requestedByStaffId,
            staffCode: reviewingCertReq.requestedByStaffCode || 'DL-STF',
            role: 'employee',
            nameBn: reviewingCertReq.requestedByNameBn,
            designationBn: normalizeStaffDesignation(reviewingCertReq.requestedByDesignationBn),
            phone: '',
            password: '',
            baseMonthlySalary: 0,
            dailyShiftHours: 7,
            overtimeHourlyRate: 0,
            status: 'active',
            createdAt: reviewingCertReq.createdAt,
            updatedAt: reviewingCertReq.updatedAt,
          } as import('../types').StaffAccount);
        return (
          <StaffCertificateModal
            staff={applicant}
            schoolInfo={schoolInfo}
            principalSignatureUrl={resolvePrincipalSignatureUrl(staffAccounts, schoolInfo)}
            principalNameBn={resolvePrincipalDisplayName(staffAccounts)}
            mode="principal_review"
            reviewPendingRequisition={reviewingCertReq}
            isReviewBusy={busyReqId === reviewingCertReq.id}
            onPrincipalApproveCertificate={async (reqObj, updatedDetails, reviewNote) => {
              await handleRequisitionDecision(reqObj, 'approved', updatedDetails, reviewNote);
            }}
            onPrincipalRejectCertificate={async (reqObj, reviewNote) => {
              await handleRequisitionDecision(reqObj, 'rejected', undefined, reviewNote);
            }}
            onClose={() => setReviewingCertReq(null)}
          />
        );
      })()}
    </div>
  );
};

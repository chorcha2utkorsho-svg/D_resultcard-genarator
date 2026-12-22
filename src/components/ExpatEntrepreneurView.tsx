import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CreditCard,
  Globe2,
  GraduationCap,
  Heart,
  Printer,
  Receipt,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PortalAuthSession, StaffRequisition } from '../types';
import { toBengaliNumber } from '../utils/bengali';
import {
  computeMonthlyStaffPayroll,
  getDesignationMeta,
  getDhakaTodayIso,
} from '../utils/staffDesignations';
import {
  getStaffProfileCompleteness,
  isValidStaffImageRef,
  resolvePrincipalDisplayName,
  resolvePrincipalSignatureUrl,
} from '../utils/staffProfile';
import { StaffProfileEditorModal } from './StaffProfileEditorModal';
import { StaffIDCardSlip } from './StaffIDCardSlip';
import { StaffCertificateModal } from './StaffCertificateModal';
import { StaffCertificateRequestModal } from './StaffCertificateRequestModal';
import { LiveStaffConfirmationBanner } from './LiveStaffConfirmationBanner';
import { SchoolSocialLinks } from './SchoolSocialLinks';

interface ExpatEntrepreneurViewProps {
  session: PortalAuthSession;
  onNavigate: (tab: string) => void;
  linkedChildrenCount?: number;
  staffVoiceAutoplayBlocked?: boolean;
  onClearStaffVoiceBlocked?: () => void;
}

export const ExpatEntrepreneurView: React.FC<ExpatEntrepreneurViewProps> = ({
  session,
  onNavigate,
  linkedChildrenCount = 0,
  staffVoiceAutoplayBlocked = false,
  onClearStaffVoiceBlocked,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    attendanceRecords,
    feeInvoices,
    feeReceipts,
    examRecords,
    staffAccounts,
    staffAttendance,
    staffLeaves,
    calendarEvents,
    entrepreneurPayouts,
    selectedYear,
  } = useSchool();

  const todayIso = getDhakaTodayIso();
  const currentMonthIso = todayIso.slice(0, 7);

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showIdCardModal, setShowIdCardModal] = useState(false);
  const [showCertPortal, setShowCertPortal] = useState(false);
  const [activeCertPreview, setActiveCertPreview] = useState<{
    mode: 'approved_staff_copy' | 'draft_locked_preview';
    req: StaffRequisition;
  } | null>(null);

  const staffProfile = useMemo(
    () => staffAccounts.find((a) => a.id === session.accountId),
    [staffAccounts, session.accountId]
  );

  const sharePct = useMemo(() => {
    if (typeof staffProfile?.profitSharePct === 'number') {
      return staffProfile.profitSharePct;
    }
    if (typeof session.profitSharePct === 'number') {
      return session.profitSharePct;
    }
    return 0;
  }, [staffProfile?.profitSharePct, session.profitSharePct]);

  // 1. Live Today Student Attendance Summary
  const todayStudentAttSummary = useMemo(() => {
    let present = 0;
    let marked = 0;
    Object.values(attendanceRecords).forEach((rec) => {
      if (!rec || rec.date !== todayIso) return;
      Object.values(rec.records || {}).forEach((st) => {
        marked += 1;
        if (st?.status === 'present' || st?.status === 'late') present += 1;
      });
    });
    const totalStudents = students.length;
    const pct = totalStudents > 0 ? Math.round((present / totalStudents) * 100) : 0;
    return { present, marked, totalStudents, pct };
  }, [attendanceRecords, todayIso, students.length]);

  // 2. Live Today Staff Attendance Summary
  const todayStaffSummary = useMemo(() => {
    const activeStaff = staffAccounts.filter((s) => s.status !== 'pending');
    const presentIds = new Set(
      staffAttendance.filter((r) => r.date === todayIso && r.staffId).map((r) => r.staffId)
    );
    return {
      present: presentIds.size,
      total: activeStaff.length,
    };
  }, [staffAccounts, staffAttendance, todayIso]);

  // 3. Financial Totals & Estimated Monthly Payroll Cost
  const financeSummary = useMemo(() => {
    const totalCollected = feeReceipts.reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
    const totalDue = feeInvoices.reduce(
      (sum, inv) =>
        sum +
        Math.max(
          0,
          typeof inv.dueAmount === 'number'
            ? inv.dueAmount
            : (Number(inv.totalPayable) || 0) - (Number(inv.paidAmount) || 0)
        ),
      0
    );

    const monthCollected = feeReceipts
      .filter((r) => (r.paymentDate || '').startsWith(currentMonthIso))
      .reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);

    const estimatedMonthlyPayroll = staffAccounts
      .filter((st) => st.status !== 'pending')
      .reduce((sum, st) => {
        const meta = getDesignationMeta(st.designationBn);
        const calc = computeMonthlyStaffPayroll({
          staff: {
            ...st,
            baseMonthlySalary: st.baseMonthlySalary ?? meta.defaultBaseSalary,
            dailyShiftHours: st.dailyShiftHours ?? meta.defaultShiftHours,
            overtimeHourlyRate: st.overtimeHourlyRate ?? meta.defaultOvertimeRatePerHour,
          },
          attendanceRecords: staffAttendance,
          leaveRequests: staffLeaves,
          calendarEvents,
          monthIso: currentMonthIso,
          todayIso,
        });
        return sum + (calc.estimatedNetSalary || 0);
      }, 0);

    const estimatedMonthSurplus = monthCollected - estimatedMonthlyPayroll;
    const estimatedShareThisMonth =
      estimatedMonthSurplus > 0 && sharePct > 0
        ? Math.round((estimatedMonthSurplus * sharePct) / 100)
        : 0;

    return {
      totalCollected,
      totalDue,
      monthCollected,
      estimatedMonthlyPayroll,
      estimatedMonthSurplus,
      estimatedShareThisMonth,
    };
  }, [
    feeReceipts,
    feeInvoices,
    currentMonthIso,
    staffAccounts,
    staffAttendance,
    staffLeaves,
    calendarEvents,
    todayIso,
    sharePct,
  ]);

  // 4. Class-wise Progress Overview
  const classBreakdown = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      const clsStudentIds = new Set(clsStudents.map((s) => s.id));
      let todayPresent = 0;
      Object.values(attendanceRecords).forEach((rec) => {
        if (rec?.date === todayIso && rec.classId === cls.id) {
          Object.values(rec.records || {}).forEach((st) => {
            if (st?.status === 'present' || st?.status === 'late') todayPresent += 1;
          });
        }
      });
      const collected = feeReceipts
        .filter((r) => clsStudentIds.has(r.studentId))
        .reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
      const due = feeInvoices
        .filter((inv) => clsStudentIds.has(inv.studentId))
        .reduce(
          (sum, inv) =>
            sum +
            Math.max(
              0,
              typeof inv.dueAmount === 'number'
                ? inv.dueAmount
                : (Number(inv.totalPayable) || 0) - (Number(inv.paidAmount) || 0)
            ),
          0
        );
      const markedExamStudents = clsStudents.filter((s) =>
        Object.keys(examRecords).some((k) => k.startsWith(`${s.id}_`))
      ).length;
      return {
        id: cls.id,
        nameBn: cls.nameBn,
        studentCount: clsStudents.length,
        todayPresent,
        collected,
        due,
        markedExamStudents,
      };
    });
  }, [classes, students, attendanceRecords, todayIso, feeReceipts, feeInvoices, examRecords]);

  // 5. Entrepreneur Payout Ledger scoped to this Entrepreneur
  const myPayouts = useMemo(
    () =>
      entrepreneurPayouts
        .filter((p) => p.staffId === session.accountId)
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAt.localeCompare(a.createdAt)),
    [entrepreneurPayouts, session.accountId]
  );

  const totalDisbursedToMe = useMemo(
    () => myPayouts.reduce((sum, p) => sum + (Number(p.payoutAmount) || 0), 0),
    [myPayouts]
  );

  return (
    <div className="space-y-6">
      {/* 1. Expat Entrepreneur Executive Header */}
      <section className="bg-gradient-to-br from-[#0A1936] via-[#132952] to-[#0B2242] rounded-2xl p-6 sm:p-8 text-white border border-indigo-400/20 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            {staffProfile && (
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                title="প্রোফাইল ও ছবি দেখুন বা আপডেট করুন"
                className="w-16 h-20 rounded-xl bg-white/10 border-2 border-amber-400/60 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-amber-300 transition"
              >
                {isValidStaffImageRef(staffProfile.avatarUrl) ? (
                  <img
                    src={staffProfile.avatarUrl}
                    alt={staffProfile.nameBn}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <Globe2 className="w-7 h-7 text-amber-300" />
                )}
              </button>
            )}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 font-bold">
                  <Globe2 className="w-3.5 h-3.5" />
                  প্রবাসী শিক্ষা উদ্যোক্তা পোর্টাল
                </span>
                <span className="font-mono text-slate-300 bg-white/10 px-2 py-0.5 rounded">
                  আইডি: {session.staffCode || 'DL-DIR'}
                </span>
                {session.indexNo && (
                  <span className="font-mono text-amber-200 bg-white/10 px-2 py-0.5 rounded">
                    ইনডেক্স: {session.indexNo}
                  </span>
                )}
                {sharePct > 0 && (
                  <span className="font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 rounded">
                    নির্ধারিত শেয়ার: {toBengaliNumber(sharePct)}%
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white">
                {staffProfile?.nameBn || session.displayName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
                {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'} ({selectedYear}) — দূর থেকে প্রতিষ্ঠানের দৈনন্দিন একাডেমিক অগ্রগতি, উপস্থিতি, ফি আদায় ও নির্ধারিত লভ্যাংশ বণ্টন সরাসরি পর্যবেক্ষণ করুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {staffProfile && (
              <>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>
                    আমার প্রোফাইল ({toBengaliNumber(getStaffProfileCompleteness(staffProfile).percentage)}%)
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowIdCardModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <CreditCard className="w-4 h-4 text-amber-300" />
                  <span>আইডি কার্ড</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCertPortal(true)}
                  className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Award className="w-4 h-4 text-amber-300" />
                  <span>উদ্যোক্তা সনদ</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onNavigate('daily_report')}
              className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Receipt className="w-4 h-4 text-emerald-300" />
              <span>দৈনিক আদায় রিপোর্ট</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <CalendarDays className="w-4 h-4 text-amber-300" />
              <span>একাডেমিক ক্যালেন্ডার</span>
            </button>
            {session.isAlsoTeacher && (
              <button
                type="button"
                onClick={() => onNavigate('my_dashboard')}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <BookOpen className="w-4 h-4" />
                <span>শিক্ষক ড্যাশবোর্ড</span>
              </button>
            )}
            {linkedChildrenCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('my_children')}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Heart className="w-4 h-4 text-rose-700" />
                <span>আমার সন্তান ({toBengaliNumber(linkedChildrenCount)})</span>
              </button>
            )}
          </div>
        </div>

        <SchoolSocialLinks
          variant="dark"
          className="mt-5 pt-4 border-t border-white/15"
        />
      </section>

      {/* Live Real-Time Teacher & Staff Attendance Notification */}
      <LiveStaffConfirmationBanner
        voiceAutoplayBlocked={staffVoiceAutoplayBlocked}
        onClearBlocked={onClearStaffVoiceBlocked}
      />

      {/* 2. Live Progress & Profit Snapshot KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>আজকের শিক্ষার্থী উপস্থিতি</span>
            <Users className="w-4 h-4 text-indigo-700" />
          </div>
          <div className="text-2xl font-bold text-[#0F1E3D]">
            {toBengaliNumber(todayStudentAttSummary.present)} /{' '}
            {toBengaliNumber(todayStudentAttSummary.totalStudents)} জন
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full"
              style={{ width: `${Math.min(100, todayStudentAttSummary.pct)}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500">
            উপস্থিতির হার: <strong className="text-indigo-800">{toBengaliNumber(todayStudentAttSummary.pct)}%</strong> · তারিখ: {todayIso}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>শিক্ষক ও স্টাফ উপস্থিতি</span>
            <CalendarCheck className="w-4 h-4 text-teal-700" />
          </div>
          <div className="text-2xl font-bold text-teal-900">
            {toBengaliNumber(todayStaffSummary.present)} / {toBengaliNumber(todayStaffSummary.total)} জন
          </div>
          <div className="text-[11px] text-slate-500 leading-relaxed">
            সক্রিয় সকল শিক্ষক ও স্টাফের আজকের চেক-ইন ভিত্তিক রিয়েল-টাইম উপস্থিতি।
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>মোট ফি আদায় ও বকেয়া</span>
            <CreditCard className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-emerald-800">
            ৳{toBengaliNumber(financeSummary.totalCollected)}
          </div>
          <div className="text-[11px] text-slate-600 flex items-center justify-between pt-1 border-t border-slate-100">
            <span>চলতি মাস আদায়:</span>
            <strong className="text-emerald-700">৳{toBengaliNumber(financeSummary.monthCollected)}</strong>
          </div>
          <div className="text-[11px] text-slate-600 flex items-center justify-between">
            <span>মোট বকেয়া:</span>
            <strong className="text-amber-700">৳{toBengaliNumber(financeSummary.totalDue)}</strong>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-950 to-slate-900 text-white rounded-xl border border-emerald-700/40 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-200">
            <span>আপনার প্রফিট শেয়ার ও প্রাপ্তি</span>
            <Wallet className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-2xl font-bold text-amber-300">
            ৳{toBengaliNumber(totalDisbursedToMe)}
          </div>
          <div className="text-[11px] text-emerald-100/90 flex items-center justify-between pt-1 border-t border-white/10">
            <span>মোট পরিশোধিত ({toBengaliNumber(myPayouts.length)} বার)</span>
            <span className="font-bold">{toBengaliNumber(sharePct)}% শেয়ার</span>
          </div>
          <div className="text-[11px] text-slate-300 flex items-center justify-between">
            <span>চলতি মাস আনুমানিক শেয়ার:</span>
            <strong className="text-emerald-300">
              ৳{toBengaliNumber(financeSummary.estimatedShareThisMonth)}
            </strong>
          </div>
        </div>
      </section>

      {/* 3. Monthly Operational Cashflow Estimate + Profit Distribution Ledger */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-bold text-sm text-[#0F1E3D] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-700" />
            চলতি মাসের আয়-ব্যয় ও প্রফিট হিসাব ({currentMonthIso})
          </h2>
          <div className="space-y-2.5 text-xs tabular-nums">
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 border border-emerald-100">
              <span className="text-slate-700">চলতি মাসে মোট ফি আদায়</span>
              <strong className="text-emerald-800">৳{toBengaliNumber(financeSummary.monthCollected)}</strong>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-rose-50 border border-rose-100">
              <span className="text-slate-700">আনুমানিক স্টাফ বেতন-ভাতা ব্যয়</span>
              <strong className="text-rose-800">৳{toBengaliNumber(financeSummary.estimatedMonthlyPayroll)}</strong>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-slate-900 text-white">
              <span>আনুমানিক নিট উদ্বৃত্ত (Surplus)</span>
              <strong className="text-amber-300">
                ৳{toBengaliNumber(financeSummary.estimatedMonthSurplus)}
              </strong>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-indigo-50 border border-indigo-100">
              <span className="text-indigo-950 font-semibold">
                আপনার অংশ ({toBengaliNumber(sharePct)}%)
              </span>
              <strong className="text-indigo-900 text-sm">
                ৳{toBengaliNumber(financeSummary.estimatedShareThisMonth)}
              </strong>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            চূড়ান্ত মাসিক সমন্বয়ের পর স্কুল প্রশাসন প্রফিট পে-আউট লেজারে অর্থ প্রেরণের তথ্য যুক্ত করলে ডানের তালিকায় সাথে সাথে দেখা যাবে।
          </p>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-sm text-[#0F1E3D] flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600" />
              লভ্যাংশ বণ্টন ও প্রফিট পে-আউট লেজার ({toBengaliNumber(myPayouts.length)}টি)
            </h2>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg tabular-nums">
              মোট প্রাপ্তি: ৳{toBengaliNumber(totalDisbursedToMe)}
            </span>
          </div>

          {myPayouts.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
              এখনো আপনার নামে কোনো প্রফিট পে-আউট এন্ট্রি রেকর্ড করা হয়নি। প্রিন্সিপাল বা অফিস থেকে নিয়মিত লভ্যাংশ প্রদান এন্ট্রি হলে এখানে তারিখ ও ট্রানজ্যাকশন রেফারেন্সসহ দেখাবে।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">তারিখ</th>
                    <th className="py-2 px-3 font-semibold">সময়কাল / মাস</th>
                    <th className="py-2 px-3 font-semibold">নিট মুনাফা</th>
                    <th className="py-2 px-3 font-semibold">অংশ (%)</th>
                    <th className="py-2 px-3 font-semibold">প্রদেয় টাকা</th>
                    <th className="py-2 pl-3 font-semibold">মাধ্যম ও নোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myPayouts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                        {p.paidAt}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{p.monthLabel}</td>
                      <td className="py-2.5 px-3 text-slate-700">৳{toBengaliNumber(p.netProfit)}</td>
                      <td className="py-2.5 px-3 text-indigo-700 font-semibold">
                        {toBengaliNumber(p.sharePct)}%
                      </td>
                      <td className="py-2.5 px-3 font-bold text-emerald-800 whitespace-nowrap">
                        ৳{toBengaliNumber(p.payoutAmount)}
                      </td>
                      <td className="py-2.5 pl-3 text-slate-600">
                        <span className="font-semibold text-slate-800">{p.paymentMethod}</span>
                        {p.referenceNote && (
                          <span className="block text-[11px] text-slate-500">{p.referenceNote}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 4. Class-wise Academic & Fee Progress */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="font-bold text-sm text-[#0F1E3D] flex items-center gap-2">
          <GraduationCap className="w-4 h-4 text-indigo-700" />
          শ্রেণিভিত্তিক প্রতিষ্ঠানের অগ্রগতি (প্লে – অষ্টম শ্রেণি)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">শ্রেণি</th>
                <th className="py-2 px-3 font-semibold">মোট শিক্ষার্থী</th>
                <th className="py-2 px-3 font-semibold">আজ উপস্থিত</th>
                <th className="py-2 px-3 font-semibold">পরীক্ষার নম্বর এন্ট্রি</th>
                <th className="py-2 px-3 font-semibold">মোট আদায়</th>
                <th className="py-2 pl-3 font-semibold">বকেয়া</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classBreakdown.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 font-bold text-slate-900">{row.nameBn}</td>
                  <td className="py-2.5 px-3 text-slate-700">{toBengaliNumber(row.studentCount)} জন</td>
                  <td className="py-2.5 px-3 text-indigo-800 font-semibold">
                    {toBengaliNumber(row.todayPresent)} জন
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">
                    {toBengaliNumber(row.markedExamStudents)} / {toBengaliNumber(row.studentCount)} জন
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-emerald-800">
                    ৳{toBengaliNumber(row.collected)}
                  </td>
                  <td className="py-2.5 pl-3 font-semibold text-amber-700">
                    ৳{toBengaliNumber(row.due)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {staffProfile && showProfileModal && (
        <StaffProfileEditorModal
          staff={staffProfile}
          canEditOfficialMeta
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {staffProfile && showCertPortal && (
        <StaffCertificateRequestModal
          staff={staffProfile}
          onClose={() => setShowCertPortal(false)}
          onOpenApprovedCertificate={(req) => {
            setShowCertPortal(false);
            setActiveCertPreview({ mode: 'approved_staff_copy', req });
          }}
          onOpenDraftPreview={(draftReq) => {
            setShowCertPortal(false);
            setActiveCertPreview({ mode: 'draft_locked_preview', req: draftReq });
          }}
        />
      )}

      {staffProfile && activeCertPreview && (
        <StaffCertificateModal
          staff={staffProfile}
          schoolInfo={schoolInfo}
          principalSignatureUrl={resolvePrincipalSignatureUrl(staffAccounts, schoolInfo)}
          principalNameBn={resolvePrincipalDisplayName(staffAccounts)}
          mode={activeCertPreview.mode}
          approvedRequisition={
            activeCertPreview.mode === 'approved_staff_copy' ? activeCertPreview.req : null
          }
          reviewPendingRequisition={
            activeCertPreview.mode === 'draft_locked_preview' ? activeCertPreview.req : null
          }
          onClose={() => {
            setActiveCertPreview(null);
            setShowCertPortal(true);
          }}
          onOpenProfileEditor={() => {
            setActiveCertPreview(null);
            setShowProfileModal(true);
          }}
        />
      )}

      {staffProfile && showIdCardModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-4 print:p-0 print:bg-white print:static print:overflow-visible">
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-lg">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  প্রবাসী উদ্যোক্তা আইডি কার্ড — {staffProfile.nameBn}
                </h2>
                <p className="text-xs text-slate-600">
                  মাস্টার প্রোফাইল থেকে ছবি ও তথ্য স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>প্রিন্ট / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowIdCardModal(false)}
                  aria-label="বন্ধ করুন"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-6 shadow-xl flex flex-wrap items-center justify-center gap-6 print:shadow-none">
              <StaffIDCardSlip
                staff={staffProfile}
                schoolInfo={schoolInfo}
                side="front"
                principalSignatureUrl={resolvePrincipalSignatureUrl(staffAccounts, schoolInfo)}
                principalNameBn={resolvePrincipalDisplayName(staffAccounts)}
                onOpenProfileEditor={() => {
                  setShowIdCardModal(false);
                  setShowProfileModal(true);
                }}
              />
              <StaffIDCardSlip
                staff={staffProfile}
                schoolInfo={schoolInfo}
                side="back"
                principalSignatureUrl={resolvePrincipalSignatureUrl(staffAccounts, schoolInfo)}
                principalNameBn={resolvePrincipalDisplayName(staffAccounts)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

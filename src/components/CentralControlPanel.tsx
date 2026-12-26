import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  TrendingUp,
  Globe,
  BookOpen,
  Briefcase,
  Users,
  Search,
  Eye,
  KeyRound,
  Lock,
  Unlock,
  Phone,
  MessageCircle,
  CheckCircle2,
  XCircle,
  LogIn,
  LogOut,
  RefreshCw,
  Settings,
  X,
  Copy,
  Check,
  SlidersHorizontal,
  CalendarCheck,
  FileText,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { StaffAccount, Student } from '../types';
import { toBengaliNumber } from '../utils/bengali';
import {
  getDhakaTodayIso,
  isPrincipalAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import { safeFetchJson } from '../utils/portalAuthFallback';
import type { DevPreviewMode } from './DashboardView';

interface CentralControlPanelProps {
  onSelectPreview?: (mode: DevPreviewMode, targetId?: string) => void;
  onNavigate: (tab: string) => void;
  reviewerNameBn?: string;
}

type StakeholderGroupId =
  | 'principal'
  | 'entrepreneur'
  | 'expat_entrepreneur'
  | 'teacher'
  | 'employee'
  | 'student';

interface OnlineGuardianEntry {
  studentId?: string;
  studentNameBn?: string;
  classId?: string;
  roll?: number;
  lastSeenAt?: string;
}

function classifyStaffGroup(staff: StaffAccount): Exclude<StakeholderGroupId, 'student'> {
  if (staff.isExpatInvestor) return 'expat_entrepreneur';
  if (
    isPrincipalAccount({
      categoryKey: staff.categoryKey,
      designationBn: staff.designationBn,
      role: staff.role,
    })
  ) {
    return 'principal';
  }
  const cat = resolveStaffCategoryKey(
    { categoryKey: staff.categoryKey, designationBn: staff.designationBn, role: staff.role },
    staff.designationBn
  );
  if (cat === 'education_entrepreneur') return 'entrepreneur';
  if (cat === 'teacher') return 'teacher';
  return 'employee';
}

function buildWhatsAppUrl(phone: string | undefined, message: string): string | null {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (digits.length < 10) return null;
  const intl = digits.startsWith('880')
    ? digits
    : digits.startsWith('0')
    ? `88${digits}`
    : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export const CentralControlPanel: React.FC<CentralControlPanelProps> = ({
  onSelectPreview,
  onNavigate,
  reviewerNameBn = 'ডেভেলপার / এডমিন',
}) => {
  const {
    schoolInfo,
    classes,
    students,
    staffAccounts,
    staffAttendance,
    staffLeaves,
    staffRequisitions,
    updateStaffAccountConfig,
    updateStudent,
    recordStaffAttendanceAction,
    reviewStaffLeave,
    reviewStaffRequisition,
    toggleGlobalDeviceLock,
    toggleDeveloperDataConfirmLock,
    publishSchoolPcDataToCloudAndLock,
    pullFullCloudDataNow,
    updateGuardianRoadmapResultPermission,
    refreshStaffOverview,
  } = useSchool();

  const [selectedGroup, setSelectedGroup] = useState<StakeholderGroupId>('principal');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [onlineGuardianIds, setOnlineGuardianIds] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmSchoolPcSync, setConfirmSchoolPcSync] = useState(false);

  // Remote Support Modal state (Staff or Student/Guardian)
  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null);
  const [staffForm, setStaffForm] = useState({
    phone: '',
    email: '',
    password: '',
    status: 'active' as 'active' | 'pending',
    baseMonthlySalary: '',
    profitSharePct: '',
  });
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentForm, setStudentForm] = useState({
    guardianPhone: '',
    guardianPin: '',
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const todayIso = getDhakaTodayIso(new Date());

  const showNotice = (ok: boolean, text: string, persistent = false) => {
    setToast({ ok, text });
    if (!persistent) {
      setTimeout(() => setToast(null), 5000);
    }
  };

  const fetchLiveGuardianHealth = async () => {
    try {
      const res = await safeFetchJson('/api/gatepass/live-health', undefined, 7000);
      if (
        res.reachable &&
        res.ok &&
        res.data?.success &&
        Array.isArray(res.data.onlineGuardians)
      ) {
        const ids = new Set<string>();
        for (const item of res.data.onlineGuardians as OnlineGuardianEntry[]) {
          if (item?.studentId) ids.add(item.studentId);
        }
        setOnlineGuardianIds(ids);
      }
    } catch {
      // Static host or offline — silently ignore without extra Firestore reads
    }
  };

  useEffect(() => {
    void fetchLiveGuardianHealth();
  }, []);

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    try {
      await Promise.allSettled([refreshStaffOverview(), fetchLiveGuardianHealth()]);
      showNotice(true, 'সর্বশেষ অবস্থা রিফ্রেশ করা হয়েছে।');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Map today's attendance by staffId
  const todayAttendanceMap = useMemo(() => {
    const map = new Map<string, (typeof staffAttendance)[number]>();
    for (const rec of staffAttendance) {
      if (rec?.date === todayIso && rec.staffId && !map.has(rec.staffId)) {
        map.set(rec.staffId, rec);
      }
    }
    return map;
  }, [staffAttendance, todayIso]);

  // Group staff into 5 stakeholder buckets
  const groupedStaff = useMemo(() => {
    const buckets: Record<Exclude<StakeholderGroupId, 'student'>, StaffAccount[]> = {
      principal: [],
      entrepreneur: [],
      expat_entrepreneur: [],
      teacher: [],
      employee: [],
    };
    for (const s of staffAccounts) {
      if (!s) continue;
      buckets[classifyStaffGroup(s)].push(s);
    }
    return buckets;
  }, [staffAccounts]);

  const classNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classes) {
      map.set(c.id, c.nameBn);
    }
    return map;
  }, [classes]);

  const pendingLeaves = useMemo(
    () => staffLeaves.filter((l) => l.status === 'pending'),
    [staffLeaves]
  );
  const pendingRequisitions = useMemo(
    () => staffRequisitions.filter((r) => r.status === 'pending'),
    [staffRequisitions]
  );

  const pendingLeaveCountByStaff = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of pendingLeaves) {
      if (l.staffId) map.set(l.staffId, (map.get(l.staffId) || 0) + 1);
    }
    return map;
  }, [pendingLeaves]);

  const isGlobalLockOn = schoolInfo.alwaysLockDevices !== false;
  const isReadOnlyOn = Boolean(schoolInfo.developerDataConfirmedLocked);
  const isRoadmapResultsOn = Boolean(schoolInfo.guardianRoadmapResultsEnabled);

  const groupMeta: Array<{
    id: StakeholderGroupId;
    label: string;
    subtitle: string;
    icon: React.ElementType;
    accentBg: string;
    accentText: string;
    count: number;
    metricLine: string;
  }> = useMemo(() => {
    const calcStaffStats = (list: StaffAccount[]) => {
      const active = list.filter((s) => s.status !== 'pending').length;
      const present = list.filter((s) => todayAttendanceMap.has(s.id)).length;
      const pending = list.length - active;
      return { active, present, pending };
    };
    const p = calcStaffStats(groupedStaff.principal);
    const e = calcStaffStats(groupedStaff.entrepreneur);
    const ex = calcStaffStats(groupedStaff.expat_entrepreneur);
    const t = calcStaffStats(groupedStaff.teacher);
    const em = calcStaffStats(groupedStaff.employee);
    const pinReady = students.filter((s) => Boolean((s.guardianPin || '').trim())).length;

    return [
      {
        id: 'principal',
        label: 'প্রিন্সিপাল',
        subtitle: 'অনুমোদন ও প্রশাসন',
        icon: ShieldCheck,
        accentBg: 'bg-indigo-50',
        accentText: 'text-indigo-700',
        count: groupedStaff.principal.length,
        metricLine: `সক্রিয় ${toBengaliNumber(p.active)} · আজ উপস্থিত ${toBengaliNumber(p.present)}`,
      },
      {
        id: 'entrepreneur',
        label: 'পার্টনার / উদ্যোক্তা',
        subtitle: 'শিক্ষা উদ্যোক্তা ও বিনিয়োগ',
        icon: TrendingUp,
        accentBg: 'bg-sky-50',
        accentText: 'text-sky-700',
        count: groupedStaff.entrepreneur.length,
        metricLine: `সক্রিয় ${toBengaliNumber(e.active)} · অপেক্ষমান ${toBengaliNumber(e.pending)}`,
      },
      {
        id: 'expat_entrepreneur',
        label: 'প্রবাসী উদ্যোক্তা',
        subtitle: 'দূরবর্তী বিনিয়োগকারী ভিউ',
        icon: Globe,
        accentBg: 'bg-teal-50',
        accentText: 'text-teal-700',
        count: groupedStaff.expat_entrepreneur.length,
        metricLine: `সক্রিয় ${toBengaliNumber(ex.active)} · অপেক্ষমান ${toBengaliNumber(ex.pending)}`,
      },
      {
        id: 'teacher',
        label: 'শিক্ষকবৃন্দ',
        subtitle: 'হাজিরা, মার্ক ও ক্লাস ডাইরী',
        icon: BookOpen,
        accentBg: 'bg-emerald-50',
        accentText: 'text-emerald-700',
        count: groupedStaff.teacher.length,
        metricLine: `আজ উপস্থিত ${toBengaliNumber(t.present)} · সক্রিয় ${toBengaliNumber(t.active)}`,
      },
      {
        id: 'employee',
        label: 'কর্মচারী ও অফিস',
        subtitle: 'হিসাব, দপ্তরী, আয়া ও প্রহরী',
        icon: Briefcase,
        accentBg: 'bg-amber-50',
        accentText: 'text-amber-700',
        count: groupedStaff.employee.length,
        metricLine: `আজ উপস্থিত ${toBengaliNumber(em.present)} · সক্রিয় ${toBengaliNumber(em.active)}`,
      },
      {
        id: 'student',
        label: 'অভিভাবক ও শিক্ষার্থী',
        subtitle: 'ফলাফল, গেটপাস ও ফি ভিউ',
        icon: Users,
        accentBg: 'bg-rose-50',
        accentText: 'text-rose-700',
        count: students.length,
        metricLine: `অনলাইন ${toBengaliNumber(onlineGuardianIds.size)} · পিন সেট ${toBengaliNumber(pinReady)}`,
      },
    ];
  }, [groupedStaff, todayAttendanceMap, students, onlineGuardianIds]);

  const filteredStaff = useMemo(() => {
    if (selectedGroup === 'student') return [];
    const list = groupedStaff[selectedGroup] || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) =>
      [s.nameBn, s.nameEn, s.staffCode, s.indexNo, s.phone, s.email, s.designationBn, s.expatCountry]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [groupedStaff, selectedGroup, searchQuery]);

  const filteredStudents = useMemo(() => {
    if (selectedGroup !== 'student') return [];
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((st) => selectedClassFilter === 'all' || st.classId === selectedClassFilter)
      .filter((st) => {
        if (!q) return true;
        return [
          st.nameBn,
          st.nameEn,
          String(st.roll),
          st.portalUserId,
          st.guardianPhone,
          st.fatherPhone,
          st.motherPhone,
          st.guardianName,
          st.fatherNameBn,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      })
      .sort((a, b) => a.classId.localeCompare(b.classId) || Number(a.roll) - Number(b.roll));
  }, [students, selectedGroup, selectedClassFilter, searchQuery]);

  // ---------- Remote Actions ----------
  const handleToggleGlobalLock = async () => {
    setBusyKey('global_lock');
    try {
      const target = !isGlobalLockOn;
      const result = await toggleGlobalDeviceLock(target);
      if (result === target) {
        showNotice(
          true,
          target
            ? 'কঠোর ডিভাইস লক চালু করা হয়েছে — সব ব্যবহারকারীর ডিভাইস সুরক্ষিত।'
            : 'ডিভাইস লক বন্ধ করা হয়েছে — ইনভাইট-সুরক্ষিত স্বাভাবিক মোড সচল।'
        );
      } else {
        showNotice(false, 'অনুমোদন পাওয়া যায়নি; পুনরায় অফিসিয়াল সাইন ইন করে চেষ্টা করুন।');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleReadOnly = async () => {
    setBusyKey('global_readonly');
    try {
      const res = await toggleDeveloperDataConfirmLock(!isReadOnlyOn);
      showNotice(res.ok, res.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handlePublishSchoolPcDataAndLock = async () => {
    setBusyKey('school_pc_push_lock');
    try {
      const res = await publishSchoolPcDataToCloudAndLock();
      showNotice(res.ok, res.message, true);
      setConfirmSchoolPcSync(false);
    } finally {
      setBusyKey(null);
    }
  };

  const handlePullFullCloudNow = async () => {
    setBusyKey('school_pc_pull_now');
    try {
      const res = await pullFullCloudDataNow();
      showNotice(res.ok, res.message, true);
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleRoadmapResults = async () => {
    setBusyKey('global_roadmap');
    try {
      const res = await updateGuardianRoadmapResultPermission({
        enabled: !isRoadmapResultsOn,
        allowedExamIds: Array.isArray(schoolInfo.guardianRoadmapAllowedExamIds)
          ? schoolInfo.guardianRoadmapAllowedExamIds
          : [],
      });
      showNotice(res.ok, res.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoteStaffAttendance = async (staff: StaffAccount, action: 'checkin' | 'checkout') => {
    setBusyKey(`att_${staff.id}`);
    try {
      const rec = await recordStaffAttendanceAction(
        {
          id: staff.id,
          staffCode: staff.staffCode,
          nameBn: staff.nameBn,
          designationBn: normalizeStaffDesignation(staff.designationBn),
        },
        action,
        'official_dashboard'
      );
      if (rec) {
        showNotice(
          true,
          `${staff.nameBn}-এর ${action === 'checkin' ? 'প্রবেশ' : 'প্রস্থান'} দূর থেকে সফলভাবে রেকর্ড হয়েছে।`
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoteUnlockStaff = async (staff: StaffAccount) => {
    setBusyKey(`unlock_${staff.id}`);
    try {
      const updated = await updateStaffAccountConfig(staff.id, {
        unlockEpoch: (staff.unlockEpoch || 0) + 1,
      });
      if (updated) {
        showNotice(true, `${staff.nameBn}-এর লকড ডিভাইস দূর থেকে আনলক সিগন্যাল পাঠানো হয়েছে।`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoteUnlockStudent = async (st: Student) => {
    setBusyKey(`unlock_st_${st.id}`);
    try {
      const ok = await updateStudent({
        ...st,
        unlockEpoch: (st.unlockEpoch || 0) + 1,
      });
      if (ok) {
        showNotice(true, `${st.nameBn}-এর অভিভাবক ডিভাইসে রিমোট আনলক সিগন্যাল পাঠানো হয়েছে।`);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickLeaveDecision = async (leaveId: string, decision: 'approved' | 'rejected') => {
    setBusyKey(`leave_${leaveId}`);
    try {
      const updated = await reviewStaffLeave(leaveId, decision, reviewerNameBn);
      if (updated) {
        showNotice(
          true,
          decision === 'approved'
            ? `${updated.staffNameBn}-এর ছুটির আবেদন অনুমোদিত হয়েছে।`
            : `${updated.staffNameBn}-এর ছুটির আবেদন বাতিল করা হয়েছে।`
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickRequisitionDecision = async (
    reqId: string,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyKey(`req_${reqId}`);
    try {
      const updated = await reviewStaffRequisition(reqId, decision, reviewerNameBn);
      if (updated) {
        showNotice(
          true,
          decision === 'approved'
            ? `"${updated.title}" রিকুইজিশন অনুমোদিত হয়েছে।`
            : `"${updated.title}" রিকুইজিশন বাতিল করা হয়েছে।`
        );
      }
    } finally {
      setBusyKey(null);
    }
  };

  const openStaffSupportModal = (staff: StaffAccount) => {
    setEditingStaff(staff);
    setStaffForm({
      phone: staff.phone || '',
      email: staff.email || '',
      password: '',
      status: staff.status === 'pending' ? 'pending' : 'active',
      baseMonthlySalary:
        typeof staff.baseMonthlySalary === 'number' ? String(staff.baseMonthlySalary) : '',
      profitSharePct:
        typeof staff.profitSharePct === 'number' ? String(staff.profitSharePct) : '',
    });
  };

  const handleSaveStaffSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setBusyKey(`save_staff_${editingStaff.id}`);
    try {
      const patch: Parameters<typeof updateStaffAccountConfig>[1] = {
        phone: staffForm.phone.trim(),
        email: staffForm.email.trim() || undefined,
        status: staffForm.status,
      };
      if (staffForm.password.trim()) {
        patch.password = staffForm.password.trim();
      }
      if (staffForm.baseMonthlySalary.trim() !== '') {
        const val = Number(staffForm.baseMonthlySalary);
        if (Number.isFinite(val) && val >= 0) patch.baseMonthlySalary = val;
      }
      if (staffForm.profitSharePct.trim() !== '') {
        const pct = Number(staffForm.profitSharePct);
        if (Number.isFinite(pct) && pct >= 0 && pct <= 100) patch.profitSharePct = pct;
      }
      const updated = await updateStaffAccountConfig(editingStaff.id, patch);
      if (updated) {
        showNotice(
          true,
          `${editingStaff.nameBn}-এর তথ্য${staffForm.password.trim() ? ' ও নতুন পাসওয়ার্ড' : ''} দূর থেকে সফলভাবে আপডেট হয়েছে।`
        );
        setEditingStaff(null);
      } else {
        showNotice(false, 'আপডেট সম্পন্ন হয়নি; অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const openStudentSupportModal = (st: Student) => {
    setEditingStudent(st);
    setStudentForm({
      guardianPhone: st.guardianPhone || st.fatherPhone || st.motherPhone || '',
      guardianPin: st.guardianPin || '',
    });
  };

  const handleSaveStudentSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setBusyKey(`save_st_${editingStudent.id}`);
    try {
      const ok = await updateStudent({
        ...editingStudent,
        guardianPhone: studentForm.guardianPhone.trim(),
        guardianPin: studentForm.guardianPin.trim() || undefined,
      });
      if (ok) {
        showNotice(true, `${editingStudent.nameBn}-এর অভিভাবকের তথ্য ও পিন আপডেট করা হয়েছে।`);
        setEditingStudent(null);
      } else {
        showNotice(false, 'আপডেট সম্পন্ন হয়নি; আবার চেষ্টা করুন।');
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showNotice(false, 'কপি করা যায়নি।');
    }
  };

  const activeGroupMeta = groupMeta.find((g) => g.id === selectedGroup) || groupMeta[0];

  return (
    <div className="space-y-7" data-testid="central-control-panel">
      {/* Header Row */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0F1E3D] text-amber-300 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-serif">
              সেন্ট্রাল কন্ট্রোল প্যানেল
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              প্রিন্সিপাল, পার্টনার, প্রবাসী উদ্যোক্তা, শিক্ষক, কর্মচারী ও অভিভাবকদের ড্যাশবোর্ডের অবস্থা এক জায়গা থেকে পর্যবেক্ষণ, দূরবর্তী আনলক, পাসওয়ার্ড সহায়তা ও অনুমোদন পরিচালনা করুন।
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('invite_links')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4 text-indigo-700" />
            <span>রেফারেল লিংক</span>
          </button>
          <button
            type="button"
            disabled={isRefreshing}
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-amber-300 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>অবস্থা রিফ্রেশ</span>
          </button>
        </div>
      </div>

      {/* Feedback Notice */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            toast.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span className="flex items-start gap-2">
            {toast.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            )}
            <span className="whitespace-pre-line leading-relaxed">{toast.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            aria-label="বার্তা বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Authoritative School PC → Cloud Publish & Read-Only Lock Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#081326] via-[#0F244A] to-[#193870] text-white border border-sky-400/20 shadow-[0_10px_28px_-12px_rgba(15,30,61,0.4)] p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-white/10 ring-1 ring-sky-300/25 text-amber-300 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold font-serif text-white">
                বিদ্যালয়ের পিসির সকল তথ্য ক্লাউডে চূড়ান্ত পুশ ও সবার জন্য Read-Only লক
              </h3>
              <p className="text-xs text-blue-100/85 mt-0.5 leading-relaxed">
                বর্তমান পিসিতে থাকা শিক্ষার্থী, নম্বর এন্ট্রি, সাবমিশন, চূড়ান্ত মেরিট, হাজিরা, ফি, রুটিন, সিলেবাস ও স্টাফ তালিকা ক্লাউডে আপলোড হবে; সব মূল ধাপ সফল হলেই অন্য সব ডিভাইসে শুধু Read-Only দেখাবে।
              </p>
            </div>
          </div>
          {!confirmSchoolPcSync && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyKey === 'school_pc_push_lock' || busyKey === 'school_pc_pull_now'}
                onClick={() => setConfirmSchoolPcSync(true)}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60 transition"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>চূড়ান্ত পুশ ও Read-Only লক</span>
              </button>
              <button
                type="button"
                disabled={busyKey === 'school_pc_pull_now' || busyKey === 'school_pc_push_lock'}
                onClick={handlePullFullCloudNow}
                className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-sky-300/30 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'school_pc_pull_now' ? 'animate-spin' : ''}`} />
                <span>{busyKey === 'school_pc_pull_now' ? 'ডেটা আনা হচ্ছে...' : 'ক্লাউড থেকে ডেটা আনুন'}</span>
              </button>
            </div>
          )}
        </div>
        {confirmSchoolPcSync && (
          <div className="rounded-xl bg-white/10 border border-amber-300/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <span className="text-amber-100">
              নিশ্চিত করুন: ক্লাউডে থাকা শিক্ষকদের ভিন্ন বা বাড়তি এন্ট্রি বাদ দিয়ে এই পিসির তথ্যই চূড়ান্ত ও Read-Only হিসেবে সংরক্ষণ করতে চান?
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyKey === 'school_pc_push_lock'}
                onClick={handlePublishSchoolPcDataAndLock}
                className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'school_pc_push_lock' ? 'animate-spin' : ''}`} />
                <span>{busyKey === 'school_pc_push_lock' ? 'ক্লাউডে সিঙ্ক হচ্ছে...' : 'হ্যাঁ, নিশ্চিত করুন'}</span>
              </button>
              <button
                type="button"
                disabled={busyKey === 'school_pc_push_lock'}
                onClick={() => setConfirmSchoolPcSync(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold cursor-pointer"
              >
                বাতিল
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Global Remote Switches (3 Balanced Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">ডিভাইস নিরাপত্তা পলিসি</p>
              <p className="text-base font-bold text-slate-900 font-serif">
                {isGlobalLockOn ? 'কঠোর ডিভাইস লক চালু' : 'স্বাভাবিক ইনভাইট মোড'}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isGlobalLockOn
                  ? 'সব শিক্ষার্থী ও স্টাফ সাইন আউট করতে পারবে না।'
                  : 'সবাই নিরাপদে নিজ পাসওয়ার্ডে প্রবেশ করতে পারবে।'}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isGlobalLockOn ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isGlobalLockOn ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
            </div>
          </div>
          <button
            type="button"
            disabled={busyKey === 'global_lock'}
            onClick={handleToggleGlobalLock}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
          >
            {isGlobalLockOn ? 'ডিভাইস লক বন্ধ করুন' : 'ডিভাইস লক চালু করুন'}
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">তথ্য সম্পাদনা সুরক্ষা</p>
              <p className="text-base font-bold text-slate-900 font-serif">
                {isReadOnlyOn ? 'Read-Only লক সক্রিয়' : 'সম্পাদনা সচল আছে'}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isReadOnlyOn
                  ? 'মূল তথ্য অন্যরা পরিবর্তন করতে পারবে না।'
                  : 'অনুমোদিত শিক্ষক ও প্রিন্সিপাল এডিট করতে পারবেন।'}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isReadOnlyOn ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <button
            type="button"
            disabled={busyKey === 'global_readonly'}
            onClick={handleToggleReadOnly}
            className={`w-full px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
              isReadOnlyOn
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            {isReadOnlyOn ? 'এডিট পুনরায় সচল করুন' : 'Read-Only লক চালু করুন'}
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">অভিভাবক ফলাফল ভিউ</p>
              <p className="text-base font-bold text-slate-900 font-serif">
                {isRoadmapResultsOn ? 'ফলাফল প্রকাশিত' : 'ফলাফল স্থগিত / লুকানো'}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isRoadmapResultsOn
                  ? 'অভিভাবকরা অনুমোদিত পরীক্ষার ফল দেখতে পারবেন।'
                  : 'অভিভাবক ড্যাশবোর্ডে রোডম্যাপ ফল বন্ধ রয়েছে।'}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isRoadmapResultsOn ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Eye className="w-5 h-5" />
            </div>
          </div>
          <button
            type="button"
            disabled={busyKey === 'global_roadmap'}
            onClick={handleToggleRoadmapResults}
            className={`w-full px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
              isRoadmapResultsOn
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-900'
                : 'bg-indigo-700 hover:bg-indigo-800 text-white'
            }`}
          >
            {isRoadmapResultsOn ? 'ফলাফল লুকিয়ে রাখুন' : 'অভিভাবকের জন্য প্রকাশ করুন'}
          </button>
        </div>
      </div>

      {/* Inline Pending Approvals Alert Strip (only if pending leaves or requisitions exist) */}
      {(pendingLeaves.length > 0 || pendingRequisitions.length > 0) && (
        <section className="bg-white rounded-2xl border border-amber-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 font-serif flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-amber-700 shrink-0" />
                <span>তাৎক্ষণিক অনুমোদনের অপেক্ষায়</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                ছুটির আবেদন: {toBengaliNumber(pendingLeaves.length)}টি · রিকুইজিশন: {toBengaliNumber(pendingRequisitions.length)}টি
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {pendingLeaves.slice(0, 4).map((lr) => (
              <div
                key={lr.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    ছুটি · {lr.staffNameBn}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums truncate">
                    {normalizeStaffDesignation(lr.designationBn)} · {lr.startDate} – {lr.endDate} ({toBengaliNumber(lr.daysCount)} দিন)
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyKey === `leave_${lr.id}`}
                    onClick={() => handleQuickLeaveDecision(lr.id, 'approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>অনুমোদন</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `leave_${lr.id}`}
                    onClick={() => handleQuickLeaveDecision(lr.id, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>বাতিল</span>
                  </button>
                </div>
              </div>
            ))}

            {pendingRequisitions.slice(0, 4).map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <span className="truncate">{req.title}</span>
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums truncate">
                    {req.requestedByNameBn} · {normalizeStaffDesignation(req.requestedByDesignationBn)}
                    {req.estimatedCost ? ` · ৳${toBengaliNumber(req.estimatedCost)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyKey === `req_${req.id}`}
                    onClick={() => handleQuickRequisitionDecision(req.id, 'approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>অনুমোদন</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `req_${req.id}`}
                    onClick={() => handleQuickRequisitionDecision(req.id, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>বাতিল</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6 Stakeholder Group Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {groupMeta.map((g) => {
          const Icon = g.icon;
          const isSelected = selectedGroup === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setSelectedGroup(g.id);
                setSearchQuery('');
              }}
              className={`text-left rounded-2xl border p-5 transition-all duration-150 cursor-pointer flex items-start justify-between gap-4 ${
                isSelected
                  ? 'bg-[#0F1E3D] border-[#0F1E3D] text-white shadow-md'
                  : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-900'
              }`}
            >
              <div className="min-w-0 space-y-1.5">
                <p className={`text-xs font-medium ${isSelected ? 'text-amber-300' : 'text-slate-500'}`}>
                  {g.subtitle}
                </p>
                <p className="text-base font-bold font-serif truncate">{g.label}</p>
                <p className={`text-xs tabular-nums ${isSelected ? 'text-indigo-200' : 'text-slate-500'}`}>
                  মোট {toBengaliNumber(g.count)} জন · {g.metricLine}
                </p>
              </div>
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  isSelected ? 'bg-white/15 text-amber-300' : `${g.accentBg} ${g.accentText}`
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Group Directory & Remote Support Controls */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 font-serif">
              {activeGroupMeta.label} — লাইভ অবস্থা ও রিমোট সহায়তা
            </h3>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              তালিকাভুক্ত: {toBengaliNumber(selectedGroup === 'student' ? filteredStudents.length : filteredStaff.length)} জন · যেকোনো ব্যক্তির ড্যাশবোর্ড সরাসরি খুলে পরীক্ষা বা দূর থেকে সহায়তা করুন
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {selectedGroup === 'student' && (
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                aria-label="শ্রেণি ফিল্টার"
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">সকল শ্রেণি</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn}
                  </option>
                ))}
              </select>
            )}
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, আইডি, রোল বা মোবাইল খুঁজুন..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Staff Stakeholder Grid */}
        {selectedGroup !== 'student' ? (
          filteredStaff.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                এই বিভাগে কোনো অ্যাকাউন্ট পাওয়া যায়নি।
              </p>
              <p className="text-xs text-slate-500">
                নতুন অ্যাকাউন্ট যুক্ত করতে স্টাফ ব্যবস্থাপনা বা রেফারেল লিংক ব্যবহার করুন।
              </p>
              <button
                type="button"
                onClick={() => onNavigate('staff_management')}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1E3D] text-white text-xs font-bold cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-amber-300" />
                <span>স্টাফ ব্যবস্থাপনা খুলুন</span>
              </button>
            </div>
          ) : (
            <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {filteredStaff.map((staff) => {
                const todayRec = todayAttendanceMap.get(staff.id);
                const isOnDuty = Boolean(todayRec && !todayRec.checkOutTime);
                const isCheckedOut = Boolean(todayRec && todayRec.checkOutTime);
                const pendingCnt = pendingLeaveCountByStaff.get(staff.id) || 0;
                const waUrl = buildWhatsAppUrl(
                  staff.phone,
                  `আসসালামু আলাইকুম ${staff.nameBn}, ডি-লিকন মডেল একাডেমী পোর্টালে আপনার অ্যাকাউন্ট সংক্রান্ত সহায়তার জন্য যোগাযোগ করছি। আপনার আইডি: ${staff.staffCode}`
                );

                return (
                  <div
                    key={staff.id}
                    className="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 bg-white hover:border-indigo-200 transition"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-base font-bold text-slate-900 font-serif truncate">
                            {staff.nameBn}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {normalizeStaffDesignation(staff.designationBn)}
                            {staff.expatCountry ? ` · ${staff.expatCountry}` : ''}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${
                            staff.status === 'pending'
                              ? 'text-amber-700'
                              : isOnDuty
                              ? 'text-emerald-700'
                              : isCheckedOut
                              ? 'text-slate-600'
                              : 'text-indigo-700'
                          }`}
                        >
                          {staff.status === 'pending'
                            ? 'অনুমোদন বাকি'
                            : isOnDuty
                            ? 'কর্মরত'
                            : isCheckedOut
                            ? 'প্রস্থান সম্পন্ন'
                            : 'সক্রিয়'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1 tabular-nums pt-1 border-t border-slate-100">
                        <p className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">আইডি</span>
                          <span className="font-mono font-semibold text-slate-800">{staff.staffCode}</span>
                        </p>
                        <p className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">মোবাইল</span>
                          <span className="font-medium text-slate-800">
                            {staff.phone ? toBengaliNumber(staff.phone) : 'যুক্ত নেই'}
                          </span>
                        </p>
                        <p className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">আজকের হাজিরা</span>
                          <span className="font-medium text-slate-800">
                            {todayRec
                              ? `${todayRec.checkInTime}${todayRec.checkOutTime ? ` – ${todayRec.checkOutTime}` : ' (চলমান)'}`
                              : 'এখনো এন্ট্রি হয়নি'}
                          </span>
                        </p>
                        {(selectedGroup === 'entrepreneur' || selectedGroup === 'expat_entrepreneur') &&
                          typeof staff.profitSharePct === 'number' && (
                            <p className="flex items-center justify-between gap-2">
                              <span className="text-slate-500">লভ্যাংশ অংশীদারিত্ব</span>
                              <span className="font-bold text-indigo-700">
                                {toBengaliNumber(staff.profitSharePct)}%
                              </span>
                            </p>
                          )}
                        {pendingCnt > 0 && (
                          <p className="text-rose-700 font-semibold">
                            অপেক্ষমান ছুটির আবেদন: {toBengaliNumber(pendingCnt)}টি
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="grid grid-cols-2 gap-2">
                        {onSelectPreview && (
                          <button
                            type="button"
                            onClick={() => onSelectPreview(selectedGroup, staff.id)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span>ভিউ খুলুন</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openStaffSupportModal(staff)}
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                            !onSelectPreview ? 'col-span-2' : ''
                          }`}
                        >
                          <Settings className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                          <span>সহায়তা / এডিট</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isCheckedOut && (selectedGroup === 'teacher' || selectedGroup === 'employee' || selectedGroup === 'principal') && (
                          <button
                            type="button"
                            disabled={busyKey === `att_${staff.id}`}
                            onClick={() =>
                              handleRemoteStaffAttendance(staff, todayRec ? 'checkout' : 'checkin')
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-emerald-50 text-xs font-semibold text-emerald-800 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            {todayRec ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                            <span>{todayRec ? 'প্রস্থান' : 'প্রবেশ'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === `unlock_${staff.id}`}
                          onClick={() => handleRemoteUnlockStaff(staff)}
                          title="ডিভাইস লক থাকলে দূর থেকে আনলক করুন"
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-amber-50 text-xs font-semibold text-amber-800 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>আনলক</span>
                        </button>
                        {staff.phone && (
                          <a
                            href={`tel:${staff.phone}`}
                            aria-label={`${staff.nameBn}-কে কল করুন`}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`${staff.nameBn}-কে WhatsApp করুন`}
                            className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Guardians & Students Grid */
          filteredStudents.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                নির্বাচিত ফিল্টারে কোনো শিক্ষার্থী বা অভিভাবক পাওয়া যায়নি।
              </p>
            </div>
          ) : (
            <div className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {filteredStudents.slice(0, 60).map((st) => {
                  const phone = st.guardianPhone || st.fatherPhone || st.motherPhone || '';
                  const isOnline = onlineGuardianIds.has(st.id);
                  const hasPin = Boolean((st.guardianPin || '').trim());
                  const waUrl = buildWhatsAppUrl(
                    phone,
                    `আসসালামু আলাইকুম, ডি-লিকন মডেল একাডেমী অভিভাবক পোর্টালে ${st.nameBn} (রোল ${toBengaliNumber(st.roll)}) সংক্রান্ত সহায়তার জন্য যোগাযোগ করছি।`
                  );

                  return (
                    <div
                      key={st.id}
                      className="rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 bg-white hover:border-indigo-200 transition"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="text-base font-bold text-slate-900 font-serif truncate">
                              {st.nameBn}
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                              {classNameMap.get(st.classId) || st.classId} · রোল {toBengaliNumber(st.roll)}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${
                              isOnline ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {isOnline ? 'অনলাইন' : hasPin ? 'পিন সেট' : 'পিন বাকি'}
                          </span>
                        </div>

                        <div className="text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100 tabular-nums">
                          <p className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">অভিভাবক</span>
                            <span className="font-medium text-slate-800 truncate">
                              {st.guardianName || st.fatherNameBn || st.motherNameBn || 'যুক্ত নেই'}
                            </span>
                          </p>
                          <p className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">মোবাইল</span>
                            <span className="font-medium text-slate-800">
                              {phone ? toBengaliNumber(phone) : 'যুক্ত নেই'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="grid grid-cols-2 gap-2">
                          {onSelectPreview && (
                            <button
                              type="button"
                              onClick={() => onSelectPreview('student', st.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              <span>ভিউ খুলুন</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openStudentSupportModal(st)}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                              !onSelectPreview ? 'col-span-2' : ''
                            }`}
                          >
                            <KeyRound className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                            <span>পিন / সহায়তা</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === `unlock_st_${st.id}`}
                            onClick={() => handleRemoteUnlockStudent(st)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-amber-50 text-xs font-semibold text-amber-800 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>রিমোট আনলক</span>
                          </button>
                          {phone && (
                            <a
                              href={`tel:${phone}`}
                              aria-label={`${st.nameBn}-এর অভিভাবককে কল করুন`}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`${st.nameBn}-এর অভিভাবককে WhatsApp করুন`}
                              className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredStudents.length > 60 && (
                <p className="text-xs text-slate-500 text-center tabular-nums">
                  প্রথম {toBengaliNumber(60)} জন দেখানো হচ্ছে (মোট {toBengaliNumber(filteredStudents.length)} জন) — নির্দিষ্ট শিক্ষার্থী খুঁজে পেতে শ্রেণি বা সার্চ ব্যবহার করুন।
                </p>
              )}
            </div>
          )
        )}
      </section>

      {/* Staff Remote Support & Edit Modal */}
      {editingStaff && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveStaffSupport}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 font-serif">
                  {editingStaff.nameBn} — রিমোট সহায়তা
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {normalizeStaffDesignation(editingStaff.designationBn)} · {editingStaff.staffCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1 text-xs font-semibold text-slate-700">
                <span>মোবাইল নম্বর</span>
                <input
                  type="text"
                  value={staffForm.phone}
                  onChange={(e) => setStaffForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </label>

              <label className="space-y-1 text-xs font-semibold text-slate-700">
                <span>অ্যাকাউন্ট অবস্থা</span>
                <select
                  value={staffForm.status}
                  onChange={(e) =>
                    setStaffForm((p) => ({ ...p, status: e.target.value as 'active' | 'pending' }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white"
                >
                  <option value="active">সক্রিয় (অনুমোদিত)</option>
                  <option value="pending">স্থগিত / অনুমোদন বাকি</option>
                </select>
              </label>

              <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>অনুমোদিত Gmail / ই-মেইল (শিক্ষকের নিজস্ব Google লগইন ও ক্লাউড সিঙ্কের জন্য)</span>
                <input
                  type="email"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="যেমন: teacher@gmail.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </label>

              <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                <span>নতুন পাসওয়ার্ড / পিন (রিমোট রিসেট করতে চাইলে লিখুন)</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={staffForm.password}
                    onChange={(e) => setStaffForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="ফাঁকা রাখলে বর্তমান পাসওয়ার্ড অপরিবর্তিত থাকবে"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                  />
                  {staffForm.password.trim() && (
                    <button
                      type="button"
                      onClick={() => handleCopyText('staff_pw', staffForm.password.trim())}
                      className="px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      title="নতুন পাসওয়ার্ড কপি করুন"
                    >
                      {copiedId === 'staff_pw' ? (
                        <Check className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </label>

              {classifyStaffGroup(editingStaff) === 'entrepreneur' ||
              classifyStaffGroup(editingStaff) === 'expat_entrepreneur' ? (
                <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <span>লভ্যাংশ অংশীদারিত্ব (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={staffForm.profitSharePct}
                    onChange={(e) => setStaffForm((p) => ({ ...p, profitSharePct: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 tabular-nums"
                  />
                </label>
              ) : (
                <label className="space-y-1 text-xs font-semibold text-slate-700 sm:col-span-2">
                  <span>মাসিক মূল বেতন (৳)</span>
                  <input
                    type="number"
                    min={0}
                    value={staffForm.baseMonthlySalary}
                    onChange={(e) => setStaffForm((p) => ({ ...p, baseMonthlySalary: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 tabular-nums"
                  />
                </label>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={busyKey === `save_staff_${editingStaff.id}`}
                className="px-5 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                পরিবর্তন সংরক্ষণ করুন
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student / Guardian Remote Support Modal */}
      {editingStudent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveStudentSupport}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 font-serif">
                  {editingStudent.nameBn} — অভিভাবক সহায়তা
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {classNameMap.get(editingStudent.classId) || editingStudent.classId} · রোল{' '}
                  {toBengaliNumber(editingStudent.roll)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>অভিভাবকের মোবাইল নম্বর</span>
                <input
                  type="text"
                  value={studentForm.guardianPhone}
                  onChange={(e) => setStudentForm((p) => ({ ...p, guardianPhone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>অভিভাবক পোর্টাল পিন / পাসওয়ার্ড</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={studentForm.guardianPin}
                    onChange={(e) => setStudentForm((p) => ({ ...p, guardianPin: e.target.value }))}
                    placeholder="নতুন পিন লিখুন (যেমন: 1234)"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                  />
                  {studentForm.guardianPin.trim() && (
                    <button
                      type="button"
                      onClick={() => handleCopyText('st_pin', studentForm.guardianPin.trim())}
                      className="px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      title="পিন কপি করুন"
                    >
                      {copiedId === 'st_pin' ? (
                        <Check className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={busyKey === `save_st_${editingStudent.id}`}
                className="px-5 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

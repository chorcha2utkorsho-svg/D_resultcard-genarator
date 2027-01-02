import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  KeyRound,
  Trash2,
  Briefcase,
  Wallet,
  CalendarCheck,
  Pencil,
  Save,
  X,
  Lock,
  Unlock,
  RefreshCw,
  Printer,
  Link2,
  Globe2,
  Heart,
  TrendingUp,
  User,
  UserCheck,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import {
  AdmissionSignupRequest,
  EntrepreneurProfitPayout,
  StaffAccount,
  StaffAttendanceRecord,
} from '../types';
import { toBengaliNumber } from '../utils/bengali';
import { InviteLinkManager, InvitePresetTrigger } from './InviteLinkManager';
import { SchoolLogo } from './SchoolLogo';
import {
  getLocalStaffAccounts,
  getLocalStaffAttendance,
  getOfficialAuthHeaders,
  getStaffOrOfficialAuthHeaders,
  safeFetchJson,
  saveLocalStaffAccounts,
} from '../utils/portalAuthFallback';
import {
  deleteStaffAccountFromFirestore,
  syncStaffAccountToFirestore,
} from '../services/firestoreSyncService';
import {
  STAFF_DESIGNATIONS,
  computeStaffWorkedMinutes,
  formatWorkedDurationBn,
  getDesignationMeta,
  getDesignationOrder,
  normalizeStaffDesignation,
} from '../utils/staffDesignations';
import {
  isCanonicalMokhlesEntrepreneurDuplicate,
  isCanonicalPrincipalDuplicate,
  mergeCanonicalStaffRoster,
} from '../utils/staffDirectorySeed';
import { generateStaffPassword } from '../utils/credentialGenerator';
import { getStaffProfileCompleteness, isValidStaffImageRef } from '../utils/staffProfile';
import { StaffProfileEditorModal } from './StaffProfileEditorModal';

interface StaffManagementViewProps {
  canApproveLeaves?: boolean;
  canViewAllSalaries?: boolean;
  canEditSalaries?: boolean;
}

export const StaffManagementView: React.FC<StaffManagementViewProps> = ({
  canApproveLeaves = false,
  canViewAllSalaries = false,
  canEditSalaries = false,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    forceServerSync,
    cloudUser,
    staffAccounts: ctxStaffAccounts,
    staffAttendance: ctxStaffAttendance,
    staffLeaves,
    setStaffAccountsList,
    setStaffAttendanceList,
    reviewStaffLeave,
    updateStaffAccountConfig,
    toggleGlobalDeviceLock,
    remoteUnlockAccount,
    regenerateStaffPasswords,
    entrepreneurPayouts,
    addEntrepreneurPayout,
    deleteEntrepreneurPayout,
  } = useSchool();

  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() =>
    mergeCanonicalStaffRoster(ctxStaffAccounts)
  );
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendanceRecord[]>(
    () => ctxStaffAttendance
  );
  const [admissionRequests, setAdmissionRequests] = useState<AdmissionSignupRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [isTogglingLock, setIsTogglingLock] = useState(false);
  const [confirmRegenAllStaff, setConfirmRegenAllStaff] = useState(false);
  const [showPrintStaffCards, setShowPrintStaffCards] = useState(false);
  const [busyStaffId, setBusyStaffId] = useState<string | null>(null);
  const [invitePreset, setInvitePreset] = useState<InvitePresetTrigger | null>(null);
  const [profileModalStaff, setProfileModalStaff] = useState<StaffAccount | null>(null);
  const [resetRequests, setResetRequests] = useState<
    Array<{
      id: string;
      portalRole: 'student' | 'employee' | 'official';
      identifier: string;
      contactPhone?: string;
      note?: string;
      matchedAccountType?: 'staff' | 'student';
      matchedAccountId?: string;
      matchedNameBn?: string;
      matchedAccountCode?: string;
      matchedRole?: 'employee' | 'official' | 'student';
      status: 'pending' | 'resolved' | 'dismissed';
      createdAt: string;
      resolvedAt?: string;
      resolvedByName?: string;
    }>
  >([]);
  const [busyResetId, setBusyResetId] = useState<string | null>(null);

  // New staff form
  const [role, setRole] = useState<'employee' | 'official'>('employee');
  const [nameBn, setNameBn] = useState('');
  const [designationBn, setDesignationBn] = useState('শিক্ষক');
  const [newIndexNo, setNewIndexNo] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState(() => generateStaffPassword('ST'));

  // Inline salary / shift / multi-role / linked-children edit state
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editSalary, setEditSalary] = useState<string>('');
  const [editShiftHours, setEditShiftHours] = useState<string>('');
  const [editOtRate, setEditOtRate] = useState<string>('');
  const [editPassword, setEditPassword] = useState<string>('');
  const [editIsAlsoTeacher, setEditIsAlsoTeacher] = useState<boolean>(false);
  const [editIsExpatInvestor, setEditIsExpatInvestor] = useState<boolean>(false);
  const [editProfitSharePct, setEditProfitSharePct] = useState<string>('0');
  const [editLinkedStudentIds, setEditLinkedStudentIds] = useState<string[]>([]);
  const [childPickId, setChildPickId] = useState<string>('');

  // Entrepreneur profit payout form state
  const [payoutStaffId, setPayoutStaffId] = useState<string>('');
  const [payoutMonthLabel, setPayoutMonthLabel] = useState<string>('নভেম্বর ২০২৬');
  const [payoutGross, setPayoutGross] = useState<string>('');
  const [payoutExpense, setPayoutExpense] = useState<string>('');
  const [payoutMethod, setPayoutMethod] =
    useState<EntrepreneurProfitPayout['paymentMethod']>('ব্যাংক ট্রান্সফার');
  const [payoutPaidAt, setPayoutPaidAt] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [payoutNote, setPayoutNote] = useState<string>('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await safeFetchJson('/api/staff/overview', {
        headers: getStaffOrOfficialAuthHeaders(),
      });
      if (res.reachable && res.ok && res.data?.success) {
        const accounts = mergeCanonicalStaffRoster(res.data.staffAccounts || []);
        const att: StaffAttendanceRecord[] = res.data.staffAttendance || [];
        setStaffAccounts(accounts);
        setStaffAccountsList(accounts);
        setStaffAttendance(att);
        setStaffAttendanceList(att);
        setAdmissionRequests(res.data.admissionRequests || []);
      } else {
        setStaffAccounts(
          mergeCanonicalStaffRoster(
            ctxStaffAccounts.length > 0 ? ctxStaffAccounts : getLocalStaffAccounts()
          )
        );
        setStaffAttendance(
          ctxStaffAttendance.length > 0 ? ctxStaffAttendance : getLocalStaffAttendance()
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const loadPasswordResetRequests = async () => {
    const res = await safeFetchJson('/api/auth/password-reset-requests', {
      headers: getOfficialAuthHeaders(),
    });
    if (res.reachable && res.ok && res.data?.success && Array.isArray(res.data.requests)) {
      setResetRequests(res.data.requests);
    }
  };

  useEffect(() => {
    void loadOverview();
    void loadPasswordResetRequests();
  }, []);

  useEffect(() => {
    if (ctxStaffAccounts.length > 0) {
      setStaffAccounts(mergeCanonicalStaffRoster(ctxStaffAccounts));
    }
  }, [ctxStaffAccounts]);

  useEffect(() => {
    if (ctxStaffAttendance.length > 0) {
      setStaffAttendance(ctxStaffAttendance);
    }
  }, [ctxStaffAttendance]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const metaCheck = getDesignationMeta(designationBn);
    if (
      metaCheck.key === 'principal' &&
      isCanonicalPrincipalDuplicate({
        id: 'new_candidate',
        staffCode: 'DL-PRN-02',
        nameBn: nameBn.trim(),
        designationBn: metaCheck.labelBn,
        categoryKey: metaCheck.key,
        role: 'official',
      })
    ) {
      showToast('প্রিন্সিপাল মিতু আক্তার (DL-PRN-01)-এর আইডি ইতিমধ্যেই বিদ্যমান। দ্বিতীয় আইডি তৈরি করা যাবে না।');
      return;
    }
    if (
      metaCheck.key === 'education_entrepreneur' &&
      isCanonicalMokhlesEntrepreneurDuplicate({
        id: 'new_candidate',
        staffCode: 'DL-DIR-06',
        nameBn: nameBn.trim(),
        designationBn: metaCheck.labelBn,
        categoryKey: metaCheck.key,
        role: 'official',
      })
    ) {
      showToast('শিক্ষা উদ্যোক্তা মোখলেসুর রহমান (DL-DIR-03)-এর আইডি ইতিমধ্যেই বিদ্যমান। দ্বিতীয় আইডি তৈরি করা যাবে না।');
      return;
    }
    const res = await safeFetchJson('/api/auth/register-staff', {
      method: 'POST',
      headers: getOfficialAuthHeaders(),
      body: JSON.stringify({
        role,
        nameBn,
        designationBn,
        indexNo: newIndexNo.trim() || undefined,
        phone,
        password,
      }),
    });
    if (res.reachable) {
      if (res.ok && res.data?.success) {
        setNameBn('');
        setNewIndexNo('');
        setPhone('');
        setPassword(
          generateStaffPassword(
            role === 'official' ? 'OF' : 'ST',
            new Set(staffAccounts.map((s) => String(s.password || '').trim()))
          )
        );
        await loadOverview();
        showToast(`নতুন অ্যাকাউন্ট (${res.data.staff?.staffCode}) তৈরি হয়েছে!`);
      } else {
        showToast(res.data?.message || 'অ্যাকাউন্ট তৈরি করা যায়নি');
      }
      return;
    }

    const current = getLocalStaffAccounts();
    const prefix = role === 'official' ? 'DL-OFF' : 'DL-EMP';
    const nextNum = current.filter((a) => a.role === role).length + 1;
    const staffCode = `${prefix}-${String(nextNum).padStart(2, '0')}`;
    const meta = getDesignationMeta(designationBn);
    const newStaff: StaffAccount = {
      id: `staff_${Date.now()}`,
      staffCode,
      role,
      categoryKey: meta.key,
      nameBn: nameBn.trim(),
      designationBn: meta.labelBn,
      phone: phone.trim(),
      password: password.trim(),
      department: meta.defaultDepartment,
      baseMonthlySalary: meta.defaultBaseSalary,
      dailyShiftHours: meta.defaultShiftHours,
      overtimeHourlyRate: meta.defaultOvertimeRatePerHour,
      unlockEpoch: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    const nextList = mergeCanonicalStaffRoster([...current, newStaff]);
    saveLocalStaffAccounts(nextList);
    setStaffAccounts(nextList);
    setStaffAccountsList(nextList);
    if (cloudUser?.emailVerified) {
      void syncStaffAccountToFirestore(newStaff, cloudUser, schoolInfo).catch(() => {});
    }
    setNameBn('');
    setPhone('');
    setPassword(
      generateStaffPassword(
        role === 'official' ? 'OF' : 'ST',
        new Set(nextList.map((s) => String(s.password || '').trim()))
      )
    );
    showToast(`নতুন অ্যাকাউন্ট (${staffCode}) স্থানীয়ভাবে তৈরি হয়েছে!`);
  };

  const handleToggleStatus = async (staff: StaffAccount) => {
    const nextStatus: 'active' | 'pending' = staff.status === 'active' ? 'pending' : 'active';
    await updateStaffAccountConfig(staff.id, { status: nextStatus });
    showToast(`${staff.nameBn}-এর অবস্থা হালনাগাদ হয়েছে।`);
  };

  const handleDeleteStaff = async (staff: StaffAccount) => {
    if (staff.staffCode === 'DL-PRN-01' || staff.staffCode === 'DL-ADMIN') {
      showToast('প্রিন্সিপাল মূল অ্যাকাউন্ট মুছে ফেলা যাবে না।');
      return;
    }
    const res = await safeFetchJson('/api/staff/manage', {
      method: 'POST',
      headers: getOfficialAuthHeaders(),
      body: JSON.stringify({ type: 'delete_staff', payload: { id: staff.id } }),
    });
    if (res.reachable && res.ok && res.data?.success) {
      const accounts = mergeCanonicalStaffRoster(res.data.staffAccounts || []);
      setStaffAccounts(accounts);
      setStaffAccountsList(accounts);
      if (cloudUser?.emailVerified) {
        void deleteStaffAccountFromFirestore(staff.id, cloudUser).catch(() => {});
      }
      showToast('স্টাফ অ্যাকাউন্ট অপসারণ করা হয়েছে।');
    } else if (!res.reachable) {
      const updated = staffAccounts.filter((s) => s.id !== staff.id);
      setStaffAccounts(updated);
      setStaffAccountsList(updated);
      if (cloudUser?.emailVerified) {
        void deleteStaffAccountFromFirestore(staff.id, cloudUser).catch(() => {});
      }
      showToast('স্টাফ অ্যাকাউন্ট অপসারণ করা হয়েছে।');
    }
  };

  const startEditPayroll = (st: StaffAccount) => {
    const meta = getDesignationMeta(st.designationBn);
    setEditingStaffId(st.id);
    setEditSalary(String(st.baseMonthlySalary ?? meta.defaultBaseSalary));
    setEditShiftHours(String(st.dailyShiftHours ?? meta.defaultShiftHours));
    setEditOtRate(String(st.overtimeHourlyRate ?? meta.defaultOvertimeRatePerHour));
    setEditPassword(st.password || generateStaffPassword(st));
    setEditIsAlsoTeacher(Boolean(st.isAlsoTeacher));
    setEditIsExpatInvestor(Boolean(st.isExpatInvestor));
    setEditProfitSharePct(String(typeof st.profitSharePct === 'number' ? st.profitSharePct : 0));
    setEditLinkedStudentIds(Array.isArray(st.linkedStudentIds) ? st.linkedStudentIds : []);
    setChildPickId('');
  };

  const handleToggleAlwaysLockPolicy = async () => {
    setIsTogglingLock(true);
    try {
      const currentLocked = schoolInfo.alwaysLockDevices !== false;
      const nextVal = await toggleGlobalDeviceLock(!currentLocked);
      showToast(
        nextVal
          ? 'সকল এমপ্লয়ী ও শিক্ষার্থীর স্মার্টফোনে স্থায়ী ড্যাশবোর্ড লক চালু করা হয়েছে।'
          : 'সাময়িক আনলক মোড ("স্টে") চালু হয়েছে — লগইনকৃত ডিভাইসগুলো স্বয়ংক্রিয়ভাবে আনলক হবে।'
      );
    } finally {
      setIsTogglingLock(false);
    }
  };

  const handleRemoteUnlockStaff = async (st: StaffAccount) => {
    setBusyStaffId(st.id);
    try {
      const nextEpoch = await remoteUnlockAccount('staff', st.id);
      if (nextEpoch !== null) {
        showToast(
          `${st.nameBn} (${st.staffCode})-এর ডিভাইসে রিমোট আনলক সিগন্যাল (ধাপ ${toBengaliNumber(nextEpoch)}) পাঠানো হয়েছে।`
        );
      }
    } finally {
      setBusyStaffId(null);
    }
  };

  const handleRegenerateSingleStaffPassword = async (st: StaffAccount) => {
    setBusyStaffId(st.id);
    try {
      const updated = await regenerateStaffPasswords(st.id);
      setStaffAccounts(updated);
      const target = updated.find((u) => u.id === st.id);
      showToast(
        `${st.nameBn}-এর নতুন পাসওয়ার্ড: ${target?.password || ''} নির্ধারিত হয়েছে।`
      );
    } finally {
      setBusyStaffId(null);
    }
  };

  const handleResolveResetRequest = async (
    requestId: string,
    status: 'resolved' | 'dismissed'
  ) => {
    setBusyResetId(requestId);
    try {
      const res = await safeFetchJson('/api/auth/password-reset-requests/resolve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getOfficialAuthHeaders(),
        },
        body: JSON.stringify({ requestId, status }),
      });
      if (res.reachable && res.ok && res.data?.success) {
        if (Array.isArray(res.data.requests)) {
          setResetRequests(res.data.requests);
        } else {
          setResetRequests((prev) =>
            prev.map((r) => (r.id === requestId ? { ...r, status } : r))
          );
        }
        showToast(
          status === 'resolved'
            ? 'পাসওয়ার্ড রিসেট অনুরোধটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।'
            : 'পাসওয়ার্ড রিসেট অনুরোধটি বাতিল করা হয়েছে।'
        );
      } else {
        showToast(res.data?.message || 'অনুরোধটি হালনাগাদ করা যায়নি।');
      }
    } finally {
      setBusyResetId(null);
    }
  };

  const handleRegenerateAllStaffPasswords = async () => {
    setConfirmRegenAllStaff(false);
    const updated = await regenerateStaffPasswords();
    setStaffAccounts(updated);
    const nonPrincipalCount = updated.filter((u) => u.id !== 'staff_principal_mitu').length;
    showToast(
      `প্রিন্সিপাল ব্যতীত সকল ${toBengaliNumber(nonPrincipalCount)}টি স্টাফ অ্যাকাউন্টের নতুন স্বতন্ত্র পাসওয়ার্ড জেনারেট হয়েছে।`
    );
  };

  const saveEditPayroll = async (st: StaffAccount) => {
    const profitSharePct = Math.max(0, Math.min(100, Number(editProfitSharePct) || 0));
    const patch: Partial<StaffAccount> = {
      dailyShiftHours: Math.max(1, Number(editShiftHours) || 8),
      password: editPassword.trim() || st.password,
      isAlsoTeacher: editIsAlsoTeacher,
      isExpatInvestor: editIsExpatInvestor,
      profitSharePct,
      linkedStudentIds: editLinkedStudentIds,
    };
    if (canEditSalaries) {
      patch.baseMonthlySalary = Math.max(0, Number(editSalary) || 0);
      patch.overtimeHourlyRate = Math.max(0, Number(editOtRate) || 0);
    }
    const updated = await updateStaffAccountConfig(st.id, patch);
    if (updated) {
      setEditingStaffId(null);
      showToast(
        canEditSalaries
          ? `${st.nameBn}-এর বেতন, ভূমিকা ও সংযুক্ত তথ্য হালনাগাদ হয়েছে।`
          : `${st.nameBn}-এর ভূমিকা ও সংযুক্ত তথ্য হালনাগাদ হয়েছে।`
      );
    }
  };

  const entrepreneurAccounts = useMemo(
    () =>
      staffAccounts.filter(
        (s) => getDesignationMeta(s.designationBn).key === 'education_entrepreneur'
      ),
    [staffAccounts]
  );

  const selectedPayoutStaff = useMemo(
    () =>
      entrepreneurAccounts.find((e) => e.id === payoutStaffId) || entrepreneurAccounts[0] || null,
    [entrepreneurAccounts, payoutStaffId]
  );

  const handleRecordEntrepreneurPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPayoutStaff) return;
    const gross = Math.max(0, Number(payoutGross) || 0);
    const exp = Math.max(0, Number(payoutExpense) || 0);
    const net = gross - exp;
    const pct =
      typeof selectedPayoutStaff.profitSharePct === 'number' && selectedPayoutStaff.profitSharePct > 0
        ? selectedPayoutStaff.profitSharePct
        : 25;
    const payoutAmount = Math.max(0, Math.round((Math.max(0, net) * pct) / 100));
    addEntrepreneurPayout({
      staffId: selectedPayoutStaff.id,
      staffNameBn: selectedPayoutStaff.nameBn,
      monthLabel: payoutMonthLabel.trim() || 'মাসিক লভ্যাংশ',
      grossCollection: gross,
      totalExpense: exp,
      netProfit: net,
      sharePct: pct,
      payoutAmount,
      paymentMethod: payoutMethod,
      referenceNote: payoutNote.trim() || undefined,
      paidAt: payoutPaidAt || new Date().toISOString().slice(0, 10),
      recordedBy: 'প্রিন্সিপাল / অফিস',
    });
    setPayoutGross('');
    setPayoutExpense('');
    setPayoutNote('');
    showToast(
      `${selectedPayoutStaff.nameBn}-এর জন্য ৳${toBengaliNumber(payoutAmount)} প্রফিট শেয়ার রেকর্ড হয়েছে।`
    );
  };

  const handleLeaveDecision = async (leaveId: string, decision: 'approved' | 'rejected') => {
    const updated = await reviewStaffLeave(leaveId, decision, 'প্রিন্সিপাল');
    if (updated) {
      showToast(
        decision === 'approved'
          ? `${updated.staffNameBn}-এর ছুটির আবেদন অনুমোদিত হয়েছে।`
          : `${updated.staffNameBn}-এর ছুটির আবেদন বাতিল করা হয়েছে।`
      );
    }
  };

  const handleAdmissionAction = async (requestId: string, approve: boolean) => {
    const res = await safeFetchJson('/api/staff/manage', {
      method: 'POST',
      headers: getOfficialAuthHeaders(),
      body: JSON.stringify({
        type: approve ? 'approve_admission' : 'reject_admission',
        payload: { requestId },
      }),
    });
    if (res.reachable && res.ok && res.data?.success) {
      setAdmissionRequests(res.data.admissionRequests || []);
      if (approve) {
        await forceServerSync();
        showToast(`শিক্ষার্থী অনুমোদিত ও পোর্টাল আইডি (${res.data.student?.portalUserId}) সক্রিয় হয়েছে!`);
      } else {
        showToast('আবেদন বাতিল করা হয়েছে।');
      }
    } else if (!res.reachable) {
      showToast('সার্ভারের সাথে সংযুক্ত হলে অনলাইন ভর্তি আবেদন অনুমোদন করা যাবে।');
    }
  };

  const sortedFilteredStaff = useMemo(() => {
    const sorted = [...staffAccounts].sort(
      (a, b) =>
        getDesignationOrder(a.designationBn) - getDesignationOrder(b.designationBn) ||
        a.staffCode.localeCompare(b.staffCode)
    );
    if (categoryFilter === 'all') return sorted;
    return sorted.filter(
      (st) => normalizeStaffDesignation(st.designationBn) === categoryFilter
    );
  }, [staffAccounts, categoryFilter]);

  const pendingRequests = admissionRequests.filter((r) => r.status === 'pending');
  const pendingLeaves = staffLeaves.filter((l) => l.status === 'pending');
  const recentReviewedLeaves = staffLeaves.filter((l) => l.status !== 'pending').slice(0, 6);

  const isGlobalDeviceLockOn = schoolInfo.alwaysLockDevices !== false;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-amber-600" />
            <span>৮ ক্যাটাগরির স্টাফ তালিকা, বেতন কনফিগারেশন ও ছুটি অনুমোদন</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            প্রতিষ্ঠানের সকল ২০ জন দায়িত্বশীল ব্যক্তি ও শিক্ষকের স্বতন্ত্র আইডি, পাসওয়ার্ড, ডিভাইস লক নিয়ন্ত্রণ, বেতন ও ছুটির আবেদন ব্যবস্থাপনা।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPrintStaffCards(true)}
            className="px-3.5 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-300" />
            <span>সকল স্টাফ আইডি-পাসওয়ার্ড কার্ড প্রিন্ট</span>
          </button>
          {!confirmRegenAllStaff ? (
            <button
              type="button"
              onClick={() => setConfirmRegenAllStaff(true)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-indigo-700" />
              <span>সকল স্টাফের নতুন পাসওয়ার্ড জেনারেট</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-xs">
              <span className="font-bold text-amber-950">১৯ স্টাফের পাসওয়ার্ড বদলাবেন?</span>
              <button
                type="button"
                onClick={handleRegenerateAllStaffPasswords}
                className="px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer"
              >
                হ্যাঁ
              </button>
              <button
                type="button"
                onClick={() => setConfirmRegenAllStaff(false)}
                className="px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
              >
                না
              </button>
            </div>
          )}
        </div>
        {feedback && (
          <div className="w-full px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            {feedback}
          </div>
        )}
      </div>

      {/* Global Always-Lock Smartphone Control Bar */}
      <div
        className={`rounded-xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
          isGlobalDeviceLockOn
            ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
            : 'bg-amber-50 border-amber-300 text-amber-950'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isGlobalDeviceLockOn
                ? 'bg-emerald-700 text-white'
                : 'bg-amber-600 text-white'
            }`}
          >
            {isGlobalDeviceLockOn ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-sm font-bold flex flex-wrap items-center gap-2">
              <span>
                {isGlobalDeviceLockOn
                  ? 'সকল স্মার্টফোন ড্যাশবোর্ড লক্ড (স্থায়ী মোড)'
                  : 'ইনভাইট-সুরক্ষিত স্বাভাবিক মোড (লক মুক্ত)'}
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 border border-current/25 rounded bg-white/75">
                {isGlobalDeviceLockOn ? 'ALWAYS_LOCKED = ON' : 'INVITE_SECURED = ON'}
              </span>
            </div>
            <p className="text-xs opacity-85 mt-1 leading-relaxed">
              {isGlobalDeviceLockOn
                ? 'এমপ্লয়ী ও শিক্ষার্থীরা নিজস্ব স্মার্টফোনে লগইন করলেই ড্যাশবোর্ড স্থায়ীভাবে লক থাকবে। ব্যক্তিগত রেফারেল লিংক চালু থাকায় চাইলে লক বন্ধ রাখতে পারেন।'
                : 'বর্তমানে জোরপূর্বক ডিভাইস লক বন্ধ রয়েছে। নিচের রেফারেল লিংক জেনারেটর থেকে প্রত্যেকে নিজের আলাদা লিংক ও পাসওয়ার্ড দিয়ে নিরাপদে ব্যবহার করতে পারবেন।'}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isTogglingLock}
          onClick={handleToggleAlwaysLockPolicy}
          className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition ${
            isGlobalDeviceLockOn
              ? 'bg-amber-700 hover:bg-amber-800 text-white'
              : 'bg-slate-700 hover:bg-slate-800 text-white'
          }`}
        >
          {isGlobalDeviceLockOn ? (
            <>
              <Unlock className="w-3.5 h-3.5" />
              <span>ডিভাইস লক বন্ধ করুন</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>প্রয়োজনে ডিভাইস লক চালু করুন</span>
            </>
          )}
        </button>
      </div>

      {/* Pending Password Reset Requests Inbox */}
      {(() => {
        const pendingResetRequests = resetRequests.filter((r) => r.status === 'pending');
        if (pendingResetRequests.length === 0) return null;
        return (
          <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-800 shrink-0" />
                <h3 className="text-sm font-bold text-amber-950">
                  অপেক্ষমান পাসওয়ার্ড রিসেট অনুরোধ ({toBengaliNumber(pendingResetRequests.length)}টি)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void loadPasswordResetRequests()}
                className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                রিফ্রেশ
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingResetRequests.map((reqItem) => {
                const matchedStaff =
                  reqItem.matchedAccountType === 'staff' && reqItem.matchedAccountId
                    ? staffAccounts.find((s) => s.id === reqItem.matchedAccountId)
                    : undefined;
                const matchedStudent =
                  reqItem.matchedAccountType === 'student' && reqItem.matchedAccountId
                    ? students.find((s) => s.id === reqItem.matchedAccountId)
                    : undefined;
                const portalLabel =
                  reqItem.portalRole === 'student'
                    ? 'শিক্ষার্থী/অভিভাবক'
                    : reqItem.portalRole === 'official'
                    ? 'অফিসিয়াল'
                    : 'শিক্ষক/এমপ্লয়ী';
                return (
                  <div
                    key={reqItem.id}
                    className="rounded-lg border border-amber-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 break-words">
                          {reqItem.matchedNameBn || reqItem.identifier}
                          {reqItem.matchedAccountCode && (
                            <span className="ml-1.5 font-mono text-[11px] text-indigo-700">
                              ({reqItem.matchedAccountCode})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {portalLabel} · প্রদত্ত তথ্য: <span className="font-semibold">{reqItem.identifier}</span>
                          {reqItem.contactPhone ? ` · মোবাইল: ${reqItem.contactPhone}` : ''}
                        </div>
                        {reqItem.note && (
                          <div className="text-[11px] text-slate-700 mt-1 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                            {reqItem.note}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 whitespace-nowrap shrink-0">
                        {new Date(reqItem.createdAt).toLocaleDateString('bn-BD')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(matchedStaff || matchedStudent) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (matchedStaff) {
                              setInvitePreset({
                                role: matchedStaff.role,
                                targetAccountId: matchedStaff.id,
                                registeredNameBn: matchedStaff.nameBn,
                                indexNo: matchedStaff.indexNo || matchedStaff.staffCode,
                                phone: matchedStaff.phone,
                                email: matchedStaff.email,
                                nonce: Date.now(),
                              });
                            } else if (matchedStudent) {
                              setInvitePreset({
                                role: 'student',
                                targetAccountId: matchedStudent.id,
                                registeredNameBn: matchedStudent.nameBn,
                                indexNo: matchedStudent.indexNo || matchedStudent.portalUserId || matchedStudent.id,
                                phone: matchedStudent.guardianPhone || matchedStudent.fatherPhone || matchedStudent.motherPhone,
                                nonce: Date.now(),
                              });
                            }
                            document
                              .getElementById('invite-link-generator')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="px-2.5 py-1 rounded bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Link2 className="w-3 h-3" />
                          রিসেট লিংক তৈরি
                        </button>
                      )}
                      {matchedStaff &&
                        matchedStaff.staffCode !== 'DL-PRN-01' &&
                        matchedStaff.staffCode !== 'DL-ADMIN' && (
                          <button
                            type="button"
                            disabled={busyStaffId === matchedStaff.id}
                            onClick={() => void handleRegenerateSingleStaffPassword(matchedStaff)}
                            className="px-2.5 py-1 rounded border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3 h-3" />
                            নতুন পিন
                          </button>
                        )}
                      <button
                        type="button"
                        disabled={busyResetId === reqItem.id}
                        onClick={() => void handleResolveResetRequest(reqItem.id, 'resolved')}
                        className="px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        সম্পন্ন
                      </button>
                      <button
                        type="button"
                        disabled={busyResetId === reqItem.id}
                        onClick={() => void handleResolveResetRequest(reqItem.id, 'dismissed')}
                        className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        বাতিল
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Personal Isolated Invite Link Generator (Role + Registered Name + Index No.) */}
      <InviteLinkManager
        staffAccountsOverride={staffAccounts}
        presetTrigger={invitePreset}
        onStatusMessage={showToast}
      />

      {/* Add New Official / Employee Form */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
        <h3 className="font-bold text-sm text-slate-900 mb-4 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-indigo-700" />
          নতুন অফিসিয়াল বা এমপ্লয়ী অ্যাকাউন্ট তৈরি করুন
        </h3>
        <form
          onSubmit={handleCreateStaff}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">পোর্টাল ভূমিকা</label>
            <select
              value={role}
              onChange={(e) => {
                const r = e.target.value as 'employee' | 'official';
                setRole(r);
                const currentMeta = getDesignationMeta(designationBn);
                if (!currentMeta || currentMeta.defaultRole !== r) {
                  setDesignationBn(r === 'official' ? 'প্রিন্সিপাল' : 'শিক্ষক');
                }
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
            >
              <option value="employee">এমপ্লয়ী / শিক্ষক</option>
              <option value="official">অফিসিয়াল প্রশাসন</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">পূর্ণ নাম *</label>
            <input
              type="text"
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
              placeholder="নাম লিখুন"
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ইনডেক্স নম্বর</label>
            <input
              type="text"
              value={newIndexNo}
              onChange={(e) => setNewIndexNo(e.target.value)}
              placeholder="IND-2026..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ক্যাটাগরি (১–৮) *</label>
            <select
              value={normalizeStaffDesignation(designationBn)}
              onChange={(e) => {
                const val = e.target.value;
                setDesignationBn(val);
                const meta = getDesignationMeta(val);
                if (meta) {
                  setRole(meta.defaultRole);
                }
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
            >
              {STAFF_DESIGNATIONS.map((d) => (
                <option key={d.key} value={d.labelBn}>
                  {toBengaliNumber(d.order)}। {d.labelBn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">মোবাইল নম্বর *</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">পাসওয়ার্ড *</label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
            />
          </div>
          <button
            type="submit"
            className="py-2 px-4 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold transition cursor-pointer h-[34px]"
          >
            অ্যাকাউন্ট যোগ করুন
          </button>
        </form>
      </div>

      {/* Staff Directory Table with 1-8 Category Filter & Inline Salary/Shift Config */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-700" />
            নিবন্ধিত অফিসিয়াল ও এমপ্লয়ী তালিকা ({toBengaliNumber(sortedFilteredStaff.length)} জন)
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              সকল ({toBengaliNumber(staffAccounts.length)})
            </button>
            {STAFF_DESIGNATIONS.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setCategoryFilter(d.labelBn)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                  categoryFilter === d.labelBn
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {toBengaliNumber(d.order)}। {d.labelBn}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-4">লোড হচ্ছে...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">আইডি কোড</th>
                  <th className="py-2 px-3 font-semibold">নাম ও ক্যাটাগরি</th>
                  <th className="py-2 px-3 font-semibold">পাসওয়ার্ড</th>
                  <th className="py-2 px-3 font-semibold">মূল বেতন</th>
                  <th className="py-2 px-2 font-semibold">শিফট / OT</th>
                  <th className="py-2 px-2 font-semibold">অবস্থা</th>
                  <th className="py-2 pl-2 pr-1 font-semibold text-right sticky right-0 bg-white border-l border-slate-100 min-w-[205px]">
                    নিয়ন্ত্রণ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {sortedFilteredStaff.map((st) => {
                  const meta = getDesignationMeta(st.designationBn);
                  const isEditing = editingStaffId === st.id;
                  const salaryVal = st.baseMonthlySalary ?? meta.defaultBaseSalary;
                  const shiftVal = st.dailyShiftHours ?? meta.defaultShiftHours;
                  const otRateVal = st.overtimeHourlyRate ?? meta.defaultOvertimeRatePerHour;

                  const isEntrepreneur = meta.key === 'education_entrepreneur';
                  const isTeacherRole = meta.key === 'teacher';

                  return (
                    <React.Fragment key={st.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-mono font-bold text-[#0F1E3D] whitespace-nowrap">
                          <div>{st.staffCode}</div>
                          {st.indexNo && (
                            <div className="text-[10px] font-semibold text-indigo-700 mt-0.5">
                              ইনডেক্স: {st.indexNo}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => setProfileModalStaff(st)}
                              title="প্রোফাইল ও ছবি দেখুন বা আপডেট করুন"
                              className="w-9 h-10 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[#0F1E3D] transition"
                            >
                              {isValidStaffImageRef(st.avatarUrl) ? (
                                <img
                                  src={st.avatarUrl}
                                  alt={st.nameBn}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <User className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900">{st.nameBn}</div>
                              <div className="text-[11px] text-slate-500">
                                {toBengaliNumber(meta.order)}। {meta.labelBn} ·{' '}
                                {st.role === 'official' ? 'অফিসিয়াল পোর্টাল' : 'এমপ্লয়ী পোর্টাল'}
                                {' · '}
                                <span className="font-semibold text-indigo-700">
                                  প্রোফাইল {toBengaliNumber(getStaffProfileCompleteness(st).percentage)}%
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {st.isAlsoTeacher && (
                              <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-semibold">
                                + শিক্ষক (দ্বৈত ভূমিকা)
                              </span>
                            )}
                            {st.isExpatInvestor && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-semibold">
                                প্রবাসী · {toBengaliNumber(st.profitSharePct || 0)}% শেয়ার
                              </span>
                            )}
                            {Array.isArray(st.linkedStudentIds) && st.linkedStudentIds.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-semibold">
                                অভিভাবক ({toBengaliNumber(st.linkedStudentIds.length)} সন্তান)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              className="w-24 px-2 py-1 rounded border border-slate-300 text-xs font-mono"
                            />
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <KeyRound className="w-3 h-3 text-slate-400" />
                              <span>{st.password}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-semibold text-emerald-800 whitespace-nowrap">
                          {isEditing && canEditSalaries ? (
                            <input
                              type="number"
                              min={0}
                              value={editSalary}
                              onChange={(e) => setEditSalary(e.target.value)}
                              className="w-24 px-2 py-1 rounded border border-slate-300 text-xs"
                            />
                          ) : canViewAllSalaries ? (
                            <span>
                              ৳{toBengaliNumber(salaryVal)}
                              {salaryVal === 0 && (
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
                        <td className="py-3 px-2 text-slate-700 leading-snug">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                value={editShiftHours}
                                onChange={(e) => setEditShiftHours(e.target.value)}
                                title="দৈনিক শিফট ঘণ্টা"
                                className="w-14 px-1.5 py-1 rounded border border-slate-300 text-xs"
                              />
                              <span className="text-[11px]">ঘণ্টা</span>
                              {canEditSalaries && (
                                <>
                                  <span className="text-[11px]">/</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={editOtRate}
                                    onChange={(e) => setEditOtRate(e.target.value)}
                                    title="ওভারটাইম রেট"
                                    className="w-16 px-1.5 py-1 rounded border border-slate-300 text-xs"
                                  />
                                </>
                              )}
                            </div>
                          ) : (
                            <span>
                              {toBengaliNumber(shiftVal)} ঘণ্টা ·{' '}
                              {canViewAllSalaries
                                ? `OT ৳${toBengaliNumber(otRateVal)}/ঘণ্টা`
                                : 'OT গোপনীয়'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2 font-semibold whitespace-nowrap">
                          <span className={st.status === 'active' ? 'text-emerald-700' : 'text-amber-700'}>
                            {st.status === 'active' ? 'সক্রিয়' : 'স্থগিত'}
                          </span>
                        </td>
                        <td className="py-3 pl-2 pr-1 text-right align-top min-w-[205px] sticky right-0 bg-white border-l border-slate-100">
                          {isEditing ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEditPayroll(st)}
                                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Save className="w-3 h-3" /> সংরক্ষণ
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStaffId(null)}
                                className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 inline-flex items-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditPayroll(st)}
                                className="px-2 py-1 rounded border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="বেতন, শিফট, দ্বৈত ভূমিকা ও সন্তান সংযোগ সম্পাদনা"
                              >
                                <Pencil className="w-3 h-3 text-indigo-700" />
                                কনফিগ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setInvitePreset({
                                    role: st.role,
                                    targetAccountId: st.id,
                                    registeredNameBn: st.nameBn,
                                    indexNo: st.indexNo || st.staffCode,
                                    phone: st.phone,
                                    email: st.email,
                                    nonce: Date.now(),
                                  });
                                  document
                                    .getElementById('invite-link-generator')
                                    ?.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className="px-2 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="এই সদস্যের ব্যক্তিগত পাসওয়ার্ড রিসেট / সাইন-আপ লিংক জেনারেট করুন"
                              >
                                <Link2 className="w-3 h-3" />
                                রিসেট লিংক
                              </button>
                              <button
                                type="button"
                                onClick={() => setProfileModalStaff(st)}
                                className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="ছবিসহ পূর্ণ প্রোফাইল সংরক্ষণ ও এডিট করুন"
                              >
                                <UserCheck className="w-3 h-3" />
                                প্রোফাইল
                              </button>
                              <button
                                type="button"
                                disabled={busyStaffId === st.id}
                                onClick={() => handleRemoteUnlockStaff(st)}
                                className="px-2 py-1 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                title="এই স্টাফের স্মার্টফোনে রিমোট আনলক সিগন্যাল পাঠান"
                              >
                                <Unlock className="w-3 h-3" />
                                রিমোট আনলক
                                {(st.unlockEpoch || 0) > 0 && (
                                  <span className="font-mono text-[10px] text-amber-800">
                                    ({toBengaliNumber(st.unlockEpoch || 0)})
                                  </span>
                                )}
                              </button>
                              {st.staffCode !== 'DL-PRN-01' && st.staffCode !== 'DL-ADMIN' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyStaffId === st.id}
                                    onClick={() => handleRegenerateSingleStaffPassword(st)}
                                    className="px-2 py-1 rounded border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                    title="স্বতন্ত্র নতুন পাসওয়ার্ড জেনারেট করুন"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    পিন
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStatus(st)}
                                    className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    {st.status === 'active' ? 'স্থগিত' : 'সক্রিয়'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStaff(st)}
                                    className="p-1.5 rounded text-rose-600 hover:bg-rose-50 cursor-pointer inline-flex items-center"
                                    title="মুছে ফেলুন"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                      {isEditing && (
                        <tr className="bg-indigo-50/50">
                          <td colSpan={7} className="px-4 py-3 border-b border-indigo-100">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                              <div className="space-y-2">
                                <div className="font-bold text-[#0F1E3D]">
                                  দ্বৈত ভূমিকা ও প্রবাসী উদ্যোক্তা কনফিগারেশন
                                </div>
                                <div className="flex flex-wrap items-center gap-4">
                                  {!isTeacherRole && (
                                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-teal-900">
                                      <input
                                        type="checkbox"
                                        checked={editIsAlsoTeacher}
                                        onChange={(e) => setEditIsAlsoTeacher(e.target.checked)}
                                        className="rounded border-slate-300 text-teal-700"
                                      />
                                      <span>+ শিক্ষক হিসেবেও ক্লাস/নম্বর এন্ট্রি করেন</span>
                                    </label>
                                  )}
                                  {isEntrepreneur && (
                                    <>
                                      <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-indigo-900">
                                        <input
                                          type="checkbox"
                                          checked={editIsExpatInvestor}
                                          onChange={(e) => setEditIsExpatInvestor(e.target.checked)}
                                          className="rounded border-slate-300 text-indigo-700"
                                        />
                                        <Globe2 className="w-3.5 h-3.5 text-indigo-700" />
                                        <span>প্রবাসী উদ্যোক্তা মোড (অগ্রগতি ও লভ্যাংশ পোর্টাল)</span>
                                      </label>
                                      <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                                        <span>লভ্যাংশের হার (%):</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={100}
                                          value={editProfitSharePct}
                                          onChange={(e) => setEditProfitSharePct(e.target.value)}
                                          className="w-16 px-2 py-1 rounded border border-slate-300 bg-white text-xs font-mono"
                                        />
                                      </label>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="font-bold text-[#0F1E3D] flex items-center gap-1.5">
                                  <Heart className="w-3.5 h-3.5 text-amber-600" />
                                  <span>অভিভাবক হিসেবে সংযুক্ত সন্তান (একই অ্যাপে দেখবেন)</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    value={childPickId}
                                    onChange={(e) => setChildPickId(e.target.value)}
                                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs max-w-[240px]"
                                  >
                                    <option value="">শিক্ষার্থী নির্বাচন করুন...</option>
                                    {students
                                      .filter((stu) => !editLinkedStudentIds.includes(stu.id))
                                      .map((stu) => {
                                        const clsName =
                                          classes.find((c) => c.id === stu.classId)?.nameBn ||
                                          stu.classId;
                                        return (
                                          <option key={stu.id} value={stu.id}>
                                            {stu.nameBn} — {clsName} (রোল {toBengaliNumber(stu.roll)})
                                          </option>
                                        );
                                      })}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={!childPickId}
                                    onClick={() => {
                                      if (!childPickId) return;
                                      setEditLinkedStudentIds((prev) =>
                                        prev.includes(childPickId) ? prev : [...prev, childPickId]
                                      );
                                      setChildPickId('');
                                    }}
                                    className="px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold disabled:opacity-40 cursor-pointer"
                                  >
                                    + সন্তান যুক্ত করুন
                                  </button>
                                </div>
                                {editLinkedStudentIds.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {editLinkedStudentIds.map((sid) => {
                                      const stu = students.find((s) => s.id === sid);
                                      if (!stu) return null;
                                      const clsName =
                                        classes.find((c) => c.id === stu.classId)?.nameBn ||
                                        stu.classId;
                                      return (
                                        <span
                                          key={sid}
                                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-950 font-semibold"
                                        >
                                          <span>
                                            {stu.nameBn} ({clsName}, রোল {toBengaliNumber(stu.roll)})
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditLinkedStudentIds((prev) =>
                                                prev.filter((id) => id !== sid)
                                              )
                                            }
                                            className="text-rose-600 hover:text-rose-800 cursor-pointer"
                                            title="সন্তান অপসারণ করুন"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Entrepreneur / Expat Investor Profit Share Payout Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-[#0F1E3D] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-700" />
              <span>শিক্ষা উদ্যোক্তা ও প্রবাসী অংশীদারদের লভ্যাংশ / প্রফিট পে-আউট এন্ট্রি</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              মাসিক মোট আয় ও ব্যয় অনুযায়ী নিট লভ্যাংশ থেকে উদ্যোক্তার নির্ধারিত শেয়ার (%) রেকর্ড করুন — প্রবাসী ও উদ্যোক্তা পোর্টালে তাৎক্ষণিকভাবে দেখা যাবে।
            </p>
          </div>
          {selectedPayoutStaff && (
            <span className="px-2.5 py-1 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
              নির্বাচিত অংশীদারের শেয়ার: {toBengaliNumber(selectedPayoutStaff.profitSharePct || 25)}%
            </span>
          )}
        </div>

        {entrepreneurAccounts.length === 0 ? (
          <p className="text-xs text-slate-500">কোনো শিক্ষা উদ্যোক্তা অ্যাকাউন্ট পাওয়া যায়নি।</p>
        ) : (
          <form
            onSubmit={handleRecordEntrepreneurPayout}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs"
          >
            <div>
              <label className="block font-semibold text-slate-600 mb-1">উদ্যোক্তা</label>
              <select
                value={selectedPayoutStaff?.id || ''}
                onChange={(e) => setPayoutStaffId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              >
                {entrepreneurAccounts.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.nameBn} ({ent.staffCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">মাস / সময়কাল</label>
              <input
                type="text"
                required
                value={payoutMonthLabel}
                onChange={(e) => setPayoutMonthLabel(e.target.value)}
                placeholder="নভেম্বর ২০২৬"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">মোট আয় (৳)</label>
              <input
                type="number"
                required
                min={0}
                value={payoutGross}
                onChange={(e) => setPayoutGross(e.target.value)}
                placeholder="যেমন: ২৫০০০০"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">মোট ব্যয় (৳)</label>
              <input
                type="number"
                required
                min={0}
                value={payoutExpense}
                onChange={(e) => setPayoutExpense(e.target.value)}
                placeholder="যেমন: ১৫০০০০"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">মাধ্যম ও তারিখ</label>
              <div className="flex gap-1.5">
                <select
                  value={payoutMethod}
                  onChange={(e) =>
                    setPayoutMethod(e.target.value as EntrepreneurProfitPayout['paymentMethod'])
                  }
                  className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 bg-white text-[11px]"
                >
                  <option value="ব্যাংক ট্রান্সফার">ব্যাংক</option>
                  <option value="রেমিট্যান্স">রেমিট্যান্স</option>
                  <option value="বিকাশ">বিকাশ</option>
                  <option value="নগদ">নগদ</option>
                  <option value="অন্যান্য">অন্যান্য</option>
                </select>
                <input
                  type="date"
                  value={payoutPaidAt}
                  onChange={(e) => setPayoutPaidAt(e.target.value)}
                  className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 bg-white text-[11px]"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">রেফারেন্স / নোট</label>
              <input
                type="text"
                value={payoutNote}
                onChange={(e) => setPayoutNote(e.target.value)}
                placeholder="ট্রানজেকশন আইডি..."
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
              >
                লভ্যাংশ যুক্ত করুন
              </button>
            </div>
          </form>
        )}

        {entrepreneurPayouts.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3 font-semibold">উদ্যোক্তা ও মাস</th>
                  <th className="py-2 px-3 font-semibold text-right">মোট আয়</th>
                  <th className="py-2 px-3 font-semibold text-right">মোট ব্যয়</th>
                  <th className="py-2 px-3 font-semibold text-right">নিট উদ্বৃত্ত</th>
                  <th className="py-2 px-3 font-semibold text-right">শেয়ার (%)</th>
                  <th className="py-2 px-3 font-semibold text-right">প্রদেয় প্রফিট</th>
                  <th className="py-2 px-3 font-semibold">মাধ্যম ও তারিখ</th>
                  <th className="py-2 pl-3 font-semibold text-right">মুছুন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entrepreneurPayouts.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="py-2 pr-3">
                      <div className="font-bold text-slate-900">{po.staffNameBn}</div>
                      <div className="text-[11px] text-slate-500">{po.monthLabel}</div>
                    </td>
                    <td className="py-2 px-3 text-right">৳{toBengaliNumber(po.grossCollection)}</td>
                    <td className="py-2 px-3 text-right text-rose-700">
                      ৳{toBengaliNumber(po.totalExpense)}
                    </td>
                    <td className="py-2 px-3 text-right font-semibold">
                      ৳{toBengaliNumber(po.netProfit)}
                    </td>
                    <td className="py-2 px-3 text-right">{toBengaliNumber(po.sharePct)}%</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">
                      ৳{toBengaliNumber(po.payoutAmount)}
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      <div>{po.paymentMethod} · {po.paidAt}</div>
                      {po.referenceNote && (
                        <div className="text-[10px] text-slate-400">{po.referenceNote}</div>
                      )}
                    </td>
                    <td className="py-2 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteEntrepreneurPayout(po.id)}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="এন্ট্রি মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Leave Approval Queue + Pending Student Signups + Staff Attendance Log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Leave Approval Queue */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-teal-700" />
            স্টাফ ছুটির আবেদন অনুমোদন ({toBengaliNumber(pendingLeaves.length)}টি)
          </h3>
          {pendingLeaves.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">কোনো অপেক্ষমান ছুটির আবেদন নেই।</p>
          ) : (
            <div className="space-y-2.5">
              {pendingLeaves.map((lr) => (
                <div
                  key={lr.id}
                  className="p-3 rounded-lg border border-slate-200 space-y-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {lr.staffNameBn} · {normalizeStaffDesignation(lr.designationBn)}
                    </div>
                    <div className="text-slate-600 tabular-nums mt-0.5">
                      {lr.startDate} থেকে {lr.endDate} ({toBengaliNumber(lr.daysCount)} দিন) —{' '}
                      {lr.reason}
                    </div>
                  </div>
                  {canApproveLeaves ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLeaveDecision(lr.id, 'approved')}
                        className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLeaveDecision(lr.id, 'rejected')}
                        className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> বাতিল
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] font-semibold text-amber-800">
                      অপেক্ষমান · অনুমোদন ক্ষমতা শুধুমাত্র প্রিন্সিপালের জন্য সংরক্ষিত
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {recentReviewedLeaves.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500">সাম্প্রতিক সিদ্ধান্ত</div>
              {recentReviewedLeaves.map((lr) => (
                <div key={lr.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span className="truncate">
                    {lr.staffNameBn} ({toBengaliNumber(lr.daysCount)} দিন)
                    {lr.reviewNote ? ` · ${lr.reviewNote}` : ''}
                  </span>
                  <span
                    className={
                      lr.status === 'approved'
                        ? 'text-emerald-700 font-semibold shrink-0'
                        : 'text-rose-700 font-semibold shrink-0'
                    }
                  >
                    {lr.status === 'approved' ? 'অনুমোদিত' : 'বাতিল'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Student Signups */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            নতুন শিক্ষার্থী সাইন-আপ আবেদন ({toBengaliNumber(pendingRequests.length)}টি)
          </h3>
          {pendingRequests.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">কোনো অপেক্ষমান শিক্ষার্থী সাইন-আপ আবেদন নেই।</p>
          ) : (
            <div className="space-y-3">
              {pendingRequests.map((req) => {
                const clsName = classes.find((c) => c.id === req.classId)?.nameBn || req.classId;
                return (
                  <div
                    key={req.id}
                    className="p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="text-xs space-y-0.5">
                      <div className="font-bold text-slate-900">{req.studentNameBn}</div>
                      <div className="text-slate-600">
                        {clsName} · অভিভাবক: {req.guardianNameBn} · {req.guardianPhone}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAdmissionAction(req.id, true)}
                        className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdmissionAction(req.id, false)}
                        className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" /> বাতিল
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Staff Attendance Log */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-700" />
            স্টাফ দৈনিক হাজিরা লগ
          </h3>
          {staffAttendance.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">এখনো কোনো স্টাফ চেক-ইন করেননি।</p>
          ) : (
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-2 font-semibold">নাম ও ক্যাটাগরি</th>
                    <th className="py-2 px-2 font-semibold">তারিখ</th>
                    <th className="py-2 px-2 font-semibold">প্রবেশ</th>
                    <th className="py-2 pl-2 font-semibold">মোট সময়</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {staffAttendance.slice(0, 15).map((att) => {
                    const calc = computeStaffWorkedMinutes(att);
                    const durationText =
                      att.workedDurationBn || formatWorkedDurationBn(calc.minutes);
                    return (
                      <tr key={att.id}>
                        <td className="py-2 pr-2">
                          <div className="font-semibold text-slate-900">{att.staffNameBn}</div>
                          <div className="text-[11px] text-slate-500">
                            {normalizeStaffDesignation(att.designationBn)}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-slate-600">{att.date}</td>
                        <td className="py-2 px-2 text-emerald-700 font-semibold">{att.checkInTime}</td>
                        <td className="py-2 pl-2 font-semibold text-[#0F1E3D]">
                          {durationText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* A4 Printable Staff ID & Password Credential Cards Modal */}
      {showPrintStaffCards && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[95vh] flex flex-col overflow-hidden">
            <div className="no-print p-4 bg-[#0F1E3D] text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Printer className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base font-serif">
                    দাপ্তরিক স্টাফ ও শিক্ষক আইডি-পাসওয়ার্ড কার্ড ({toBengaliNumber(sortedFilteredStaff.length)} জন)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    কর্মচারী ও কর্মকর্তাদের স্মার্টফোনে লগইন করিয়ে লক্ড ড্যাশবোর্ড সেটআপ করার জন্য প্রিন্ট বা PDF সেভ করুন।
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>প্রিন্ট / PDF সেভ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintStaffCards(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto printable-area bg-white text-slate-900">
              <div className="text-center pb-4 border-b-2 border-slate-900 mb-5">
                <div className="flex items-center justify-center gap-3">
                  <SchoolLogo customLogoUrl={schoolInfo?.logoUrl} size={42} />
                  <div>
                    <h1 className="text-xl font-extrabold text-slate-950 font-serif">
                      {schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী'}
                    </h1>
                    <p className="text-xs text-slate-600">
                      দাপ্তরিক পোর্টাল আইডি ও পাসওয়ার্ড কার্ড — স্মার্টফোন ড্যাশবোর্ড লগইন শিট
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 tabular-nums">
                {sortedFilteredStaff.map((st) => {
                  const meta = getDesignationMeta(st.designationBn);
                  return (
                    <div
                      key={st.id}
                      className="border border-slate-300 rounded-lg p-3.5 bg-white break-inside-avoid flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
                        <div>
                          <div className="font-bold text-sm text-slate-950">{st.nameBn}</div>
                          <div className="text-[11px] text-slate-600">
                            {toBengaliNumber(meta.order)}। {meta.labelBn}
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 border border-slate-300 rounded text-slate-700">
                          {st.role === 'official' ? 'অফিসিয়াল' : 'এমপ্লয়ী'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                        <div className="bg-slate-50 border border-slate-200 rounded p-2">
                          <div className="text-[10px] text-slate-500 font-semibold">পোর্টাল আইডি</div>
                          <div className="font-mono font-bold text-[#0F1E3D] text-xs mt-0.5 select-all">
                            {st.staffCode}
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded p-2">
                          <div className="text-[10px] text-slate-500 font-semibold">পাসওয়ার্ড</div>
                          <div className="font-mono font-bold text-emerald-900 text-xs mt-0.5 select-all">
                            {st.password}
                          </div>
                        </div>
                      </div>

                      <div className="text-[10px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
                        <span>মোবাইল: {st.phone || '-'}</span>
                        <span>লক নীতি: {isGlobalDeviceLockOn ? 'স্থায়ী লক্ড' : 'সাময়িক খোলা'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {profileModalStaff && (
        <StaffProfileEditorModal
          staff={profileModalStaff}
          canEditOfficialMeta
          onClose={() => setProfileModalStaff(null)}
          onSaved={(updated) => {
            setProfileModalStaff(updated);
            setFeedback(`✓ ${updated.nameBn}-এর মাস্টার প্রোফাইল ও ছবি সংরক্ষিত হয়েছে।`);
            setTimeout(() => setFeedback(null), 4000);
          }}
        />
      )}
    </div>
  );
};

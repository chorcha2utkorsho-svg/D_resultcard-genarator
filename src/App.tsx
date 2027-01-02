import React, { useEffect, useRef, useState } from 'react';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import { Navbar } from './components/Navbar';
import { PortalHomeView } from './components/PortalHomeView';
import { DashboardView, DevPreviewMode } from './components/DashboardView';
import { LiveStaffConfirmationBanner, readStaffVoicePref } from './components/LiveStaffConfirmationBanner';
import { EmployeeDashboardView } from './components/EmployeeDashboardView';
import { CategoryStaffDashboardView } from './components/CategoryStaffDashboardView';
import { StaffManagementView } from './components/StaffManagementView';
import { MarkEntryView } from './components/MarkEntryView';
import { ResultsView } from './components/ResultsView';
import { FinalMeritSlipView } from './components/FinalMeritSlipView';
import { NoticeBoardResultView } from './components/NoticeBoardResultView';
import { BookDistributionAndRolloverView } from './components/BookDistributionAndRolloverView';
import { StudentCertificateGeneratorView } from './components/StudentCertificateGeneratorView';
import { ClassroomLessonMasteryHub } from './components/ClassroomLessonMasteryHub';
import { ClassRoutineView } from './components/ClassRoutineView';
import { TabulationSheet } from './components/TabulationSheet';
import { StudentManagement } from './components/StudentManagement';
import { BulkStudentRegistration } from './components/BulkStudentRegistration';
import { SubjectManagementView } from './components/SubjectManagementView';
import { SyllabusView } from './components/SyllabusView';
import { QuestionPaperGenerator } from './components/QuestionPaperGenerator';
import { NotesView } from './components/NotesView';
import { SMSNotificationView } from './components/SMSNotificationView';
import { AttendanceView } from './components/AttendanceView';
import { AcademicCalendarView } from './components/AcademicCalendarView';
import { HonorCrestNoticeTabView } from './components/HonorCrestNoticeTabView';
import { StudentFeesView } from './components/StudentFeesView';
import { DailyFeeReportView } from './components/DailyFeeReportView';
import { DefaulterListView } from './components/DefaulterListView';
import { BackupSettingsModal } from './components/BackupSettingsModal';
import { StandaloneVoucherPrintView } from './components/StandaloneVoucherPrintView';
import { SeatPlanView } from './components/SeatPlanView';
import { AdmitCardView } from './components/AdmitCardView';
import { DigitalSecurityGatepassView } from './components/DigitalSecurityGatepassView';
import { DigitalLibraryView } from './components/DigitalLibraryView';
import { ClassPartyBadgeView } from './components/ClassPartyBadgeView';
import { InviteSignupView } from './components/InviteSignupView';
import { InviteLinkManager } from './components/InviteLinkManager';
import { ExpatEntrepreneurView } from './components/ExpatEntrepreneurView';
import { OfficialExecutiveDashboard } from './components/OfficialExecutiveDashboard';
import { StaffProfileDirectoryView } from './components/StaffProfileDirectoryView';
import { LinkedChildSummary, PortalAuthSession, Student } from './types';
import {
  areStudentNamesCompatible,
  buildStudentFallbackFromSession,
  getStudentPortalId,
  normalizeBengaliDigits,
  toBengaliNumber,
} from './utils/bengali';
import { resolveLinkedChildrenForAccount } from './utils/linkedChildren';
import {
  clearExplicitUnlockFlag,
  getLockedDeviceSnapshotSync,
  getLockedStudentIdSync,
  loadLockedDeviceFromStorage,
  lockDeviceToSession,
  lockDeviceToStudent,
  unlockDeviceFromAccount,
} from './utils/deviceLock';
import {
  applyStudentPassportAppIcon,
  resetStudentAppIcon,
} from './utils/studentAppIcon';
import { getLocalStaffAccounts, getOfficialAuthHeaders, safeFetchJson } from './utils/portalAuthFallback';
import {
  isDelegatedGateScannerAccount,
  isDeveloperOfficialAccount,
  isOfficialAuthorizerAccount,
  isPrincipalAccount,
  isTeacherReadOnlyAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from './utils/staffDesignations';
import { normalizePartnerDisplayName } from './utils/staffDirectorySeed';
import { MASTER_CLASS_ROUTINE, doesRoutineCellMatchTeacher } from './data/masterClassRoutine';
import { useGatepassRealtime } from './hooks/useGatepassRealtime';
import {
  isMobileAudioUnlocked,
  playAlarmChime,
  replayPendingBlockedSpeech,
  setGuardianLiveWatchActive,
  speakBengaliSpeech,
  speakRepeatedGuardianAlert,
  stopBengaliSpeech,
  subscribeMobileAudioUnlock,
  subscribePendingBlockedSpeech,
  subscribeSpeechPlayback,
  unlockMobileAudioAndSpeech,
} from './utils/gatepassAudio';
import {
  detectDevicePlatform,
  getReferralActivationTelemetry,
  isPwaStandaloneInstalled,
} from './utils/inviteToken';
import { upsertDevicePresenceInFirestore } from './services/firestoreSyncService';
import { isFirestoreWriteQuotaExhausted } from './firebase';
import {
  BellRing,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  ShieldCheck,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DashboardRoleVisualKey,
  ROLE_DASHBOARD_THEMES,
} from './components/DashboardRoleCard';

const SESSION_STORAGE_KEY = 'dlikon_portal_auth_session_v1';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || 'Unknown error');
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown) {
    console.error('[AppErrorBoundary]', error);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearCacheAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cache clear failure
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xl">
              !
            </div>
            <h2 className="text-lg font-bold text-slate-900 font-serif">
              পৃষ্ঠাটি লোড হতে সাময়িক সমস্যা হয়েছে
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              সার্ভার আপডেট বা ব্রাউজার ক্যাশের কারণে এমন হতে পারে। নিচের বাটনে চাপ দিয়ে পৃষ্ঠাটি পুনরায় চালু করুন। আপনার সংরক্ষিত তথ্য নিরাপদ আছে।
            </p>
            {this.state.errorMessage && (
              <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 break-words">
                {this.state.errorMessage}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
              >
                পুনরায় লোড করুন
              </button>
              <button
                type="button"
                onClick={this.handleClearCacheAndReload}
                className="flex-1 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold cursor-pointer transition"
              >
                ক্যাশ পরিষ্কার করে রিলোড করুন
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function MainContent() {
  const urlParams = new URLSearchParams(window.location.search);

  const {
    schoolInfo,
    updateSchoolInfo,
    students,
    classes,
    staffAccounts,
    cloudUser,
    registerGuardianCloudSubscription,
    latestStaffConfirmation,
  } = useSchool();
  const alwaysLockDevices = schoolInfo.alwaysLockDevices !== false;
  const urlGuardianParam = urlParams.get('guardian') || '';
  const [activeInviteToken, setActiveInviteToken] = useState<string>(() =>
    (urlParams.get('invite') || '').trim()
  );
  const isSavedGuardianMode =
    typeof window !== 'undefined' &&
    localStorage.getItem('dlikon_pwa_guardian_mode') === 'true' &&
    Boolean(localStorage.getItem('dlikon_guardian_paired_student_id'));

  const [isDeviceLocked, setIsDeviceLocked] = useState<boolean>(() =>
    Boolean(getLockedDeviceSnapshotSync() || getLockedStudentIdSync())
  );

  const [preferStudentPortalOnLogin, setPreferStudentPortalOnLogin] = useState<boolean>(() =>
    Boolean(urlGuardianParam)
  );

  const [authSession, setAuthSession] = useState<PortalAuthSession | null>(() => {
    if (typeof window === 'undefined') return null;
    const lockedSnap = getLockedDeviceSnapshotSync();
    if (lockedSnap?.session) {
      return lockedSnap.session;
    }
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore corrupt session
    }
    return null;
  });

  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [classroomTarget, setClassroomTarget] = useState<{
    classId?: string;
    subjectBn?: string;
    tab?: 'books_sprint' | 'lesson_plans' | 'life_readiness';
  } | null>(null);
  const handleOpenClassroomTarget = (target: {
    classId: string;
    subjectBn: string;
    tab?: 'books_sprint' | 'lesson_plans' | 'life_readiness';
  }) => {
    setClassroomTarget({
      classId: target.classId,
      subjectBn: target.subjectBn,
      tab: target.tab || 'books_sprint',
    });
    setCurrentTab('classroom_lesson_hub');
  };
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [unlockPromptNonce, setUnlockPromptNonce] = useState<number>(0);

  // Exclusive Developer-only Live Dashboard Preview state (NEVER saved to localStorage or visible to others)
  const [devPreview, setDevPreview] = useState<{
    mode: DevPreviewMode;
    targetId?: string;
  }>({ mode: 'developer' });
  const [isDevSwitcherCollapsed, setIsDevSwitcherCollapsed] = useState<boolean>(false);
  const [isDevToolbarHidden, setIsDevToolbarHidden] = useState<boolean>(false);
  const [previewSimulateLock, setPreviewSimulateLock] = useState<'auto' | 'locked' | 'unlocked'>('auto');

  const realSignedInStaffObj =
    authSession && authSession.role !== 'student'
      ? staffAccounts.find((a) => a.id === authSession.accountId)
      : undefined;

  const isTrueDeveloper = Boolean(
    authSession?.role === 'official' &&
      isDeveloperOfficialAccount({
        id: realSignedInStaffObj?.id || authSession?.accountId,
        accountId: authSession?.accountId,
        staffCode: realSignedInStaffObj?.staffCode || authSession?.staffCode,
        indexNo: realSignedInStaffObj?.indexNo || authSession?.indexNo,
        role: authSession?.role,
      })
  );

  const previewPrincipals = React.useMemo(
    () =>
      staffAccounts.filter(
        (s) => s.role === 'official' && s.status !== 'pending' && isPrincipalAccount(s)
      ),
    [staffAccounts]
  );

  const previewEntrepreneurs = React.useMemo(
    () =>
      staffAccounts.filter(
        (s) =>
          s.role === 'official' &&
          s.status !== 'pending' &&
          !isDeveloperOfficialAccount(s) &&
          !isPrincipalAccount(s) &&
          resolveStaffCategoryKey(s, s.designationBn) === 'education_entrepreneur'
      ),
    [staffAccounts]
  );

  const previewLocalEntrepreneurs = React.useMemo(
    () => previewEntrepreneurs.filter((s) => !s.isExpatInvestor),
    [previewEntrepreneurs]
  );

  const previewExpatEntrepreneurs = React.useMemo(
    () => previewEntrepreneurs.filter((s) => Boolean(s.isExpatInvestor)),
    [previewEntrepreneurs]
  );

  const previewTeachers = React.useMemo(
    () =>
      staffAccounts.filter((s) => {
        if (s.status === 'pending' || isDeveloperOfficialAccount(s)) return false;
        const cat = resolveStaffCategoryKey(s, s.designationBn);
        if (s.role === 'employee') {
          return cat === 'teacher' || Boolean(s.isAlsoTeacher);
        }
        // Include Assistant Teacher / Vice Principal (e.g. Sojib DL-VP-01) in teacher switcher
        return cat === 'vice_principal' && Boolean(s.isAlsoTeacher);
      }),
    [staffAccounts]
  );

  const previewEmployees = React.useMemo(
    () =>
      staffAccounts
        .filter((s) => {
          if (s.role !== 'employee' || s.status === 'pending') return false;
          const cat = resolveStaffCategoryKey(s, s.designationBn);
          return cat !== 'teacher';
        })
        .sort((a, b) => {
          const order = (cat: string) =>
            cat === 'office_assistant' ? 0 : cat === 'ayah' ? 1 : cat === 'night_guard' ? 2 : 3;
          return (
            order(resolveStaffCategoryKey(a, a.designationBn)) -
            order(resolveStaffCategoryKey(b, b.designationBn))
          );
        }),
    [staffAccounts]
  );

  const previewStudents = React.useMemo(
    () =>
      [...students].sort(
        (a, b) => a.classId.localeCompare(b.classId) || Number(a.roll) - Number(b.roll)
      ),
    [students]
  );

  const isPreviewingRole = isTrueDeveloper && devPreview.mode !== 'developer';

  const handleSelectDevPreview = (mode: DevPreviewMode, targetId?: string) => {
    if (!isTrueDeveloper) return;
    setDevPreview({ mode, targetId });
    setCurrentTab('dashboard');
    if (mode === 'developer') {
      setIsDevSwitcherCollapsed(false);
      setIsDevToolbarHidden(false);
      setPreviewSimulateLock('auto');
    } else if (typeof window !== 'undefined' && window.innerWidth < 768 && !targetId) {
      setIsDevSwitcherCollapsed(true);
    }
  };

  const effectiveSession: PortalAuthSession | null = React.useMemo(() => {
    if (!authSession) return null;
    if (!isPreviewingRole) return authSession;

    if (devPreview.mode === 'principal') {
      const target =
        previewPrincipals.find((p) => p.id === devPreview.targetId) || previewPrincipals[0];
      if (target) {
        return {
          role: 'official',
          accountId: target.id,
          displayName: target.nameBn,
          subLabel: normalizeStaffDesignation(target.designationBn),
          designationBn: normalizeStaffDesignation(target.designationBn),
          categoryKey: target.categoryKey || 'principal',
          staffCode: target.staffCode,
          indexNo: target.indexNo,
          isAlsoTeacher: target.isAlsoTeacher,
          isExpatInvestor: false,
          linkedStudentIds: target.linkedStudentIds,
        };
      }
      return {
        role: 'official',
        accountId: 'staff_principal_mitu',
        displayName: 'মিতু আক্তার',
        subLabel: 'প্রিন্সিপাল',
        designationBn: 'প্রিন্সিপাল',
        categoryKey: 'principal',
        staffCode: 'DL-PRN-01',
      };
    }

    if (devPreview.mode === 'entrepreneur' || devPreview.mode === 'expat_entrepreneur') {
      const forceExpat = devPreview.mode === 'expat_entrepreneur';
      const preferredPool = forceExpat
        ? previewExpatEntrepreneurs.length > 0
          ? previewExpatEntrepreneurs
          : previewEntrepreneurs
        : previewLocalEntrepreneurs.length > 0
        ? previewLocalEntrepreneurs
        : previewEntrepreneurs;
      const target =
        (devPreview.targetId
          ? previewEntrepreneurs.find((e) => e.id === devPreview.targetId)
          : undefined) || preferredPool[0];
      if (target) {
        const resolvedIsExpat =
          forceExpat && previewExpatEntrepreneurs.length === 0 && !devPreview.targetId
            ? true
            : Boolean(target.isExpatInvestor);
        return {
          role: 'official',
          accountId: target.id,
          displayName: target.nameBn,
          subLabel: normalizeStaffDesignation(target.designationBn),
          designationBn: normalizeStaffDesignation(target.designationBn),
          categoryKey: target.categoryKey || 'education_entrepreneur',
          staffCode: target.staffCode,
          indexNo: target.indexNo,
          isAlsoTeacher: target.isAlsoTeacher,
          isExpatInvestor: resolvedIsExpat,
          ...(typeof target.profitSharePct === 'number'
            ? { profitSharePct: target.profitSharePct }
            : {}),
          linkedStudentIds: target.linkedStudentIds,
        };
      }
      return {
        role: 'official',
        accountId: forceExpat ? 'staff_ent_altaf' : 'staff_ent_didar',
        displayName: forceExpat ? 'আলতাফ প্রধান' : 'দিদার',
        subLabel: 'শিক্ষা উদ্যোক্তা',
        designationBn: 'শিক্ষা উদ্যোক্তা',
        categoryKey: 'education_entrepreneur',
        staffCode: forceExpat ? 'DL-DIR-05' : 'DL-DIR-01',
        ...(forceExpat ? { indexNo: 'EXP-ALTAF', profitSharePct: 25 } : {}),
        isExpatInvestor: forceExpat,
      };
    }

    if (devPreview.mode === 'teacher') {
      const target =
        previewTeachers.find((t) => t.id === devPreview.targetId) || previewTeachers[0];
      if (target) {
        return {
          role: 'employee',
          accountId: target.id,
          displayName: target.nameBn,
          subLabel: normalizeStaffDesignation(target.designationBn),
          designationBn: normalizeStaffDesignation(target.designationBn),
          categoryKey: target.categoryKey || 'teacher',
          staffCode: target.staffCode,
          indexNo: target.indexNo,
          isAlsoTeacher: target.isAlsoTeacher,
          linkedStudentIds: target.linkedStudentIds,
        };
      }
      return {
        role: 'employee',
        accountId: 'preview_teacher',
        displayName: 'নমুনা শিক্ষক',
        subLabel: 'শিক্ষক',
        designationBn: 'শিক্ষক',
        categoryKey: 'teacher',
        staffCode: 'DL-TCH-01',
      };
    }

    if (devPreview.mode === 'employee') {
      const target =
        previewEmployees.find((e) => e.id === devPreview.targetId) || previewEmployees[0];
      if (target) {
        return {
          role: 'employee',
          accountId: target.id,
          displayName: target.nameBn,
          subLabel: normalizeStaffDesignation(target.designationBn),
          designationBn: normalizeStaffDesignation(target.designationBn),
          categoryKey: target.categoryKey,
          staffCode: target.staffCode,
          indexNo: target.indexNo,
          isAlsoTeacher: target.isAlsoTeacher,
          linkedStudentIds: target.linkedStudentIds,
        };
      }
      return {
        role: 'employee',
        accountId: 'preview_teacher',
        displayName: 'নমুনা শিক্ষক',
        subLabel: 'শিক্ষক',
        designationBn: 'শিক্ষক',
        categoryKey: 'teacher',
        staffCode: 'DL-EMP-01',
      };
    }

    if (devPreview.mode === 'student') {
      const target =
        previewStudents.find((s) => s.id === devPreview.targetId) || previewStudents[0];
      if (target) {
        const clsName = classes.find((c) => c.id === target.classId)?.nameBn || target.classId;
        return {
          role: 'student',
          accountId: target.id,
          displayName: target.nameBn,
          subLabel: `${clsName} · রোল ${toBengaliNumber(target.roll)}`,
          staffCode: getStudentPortalId(target),
        };
      }
      return {
        role: 'student',
        accountId: 'preview_student',
        displayName: 'নমুনা শিক্ষার্থী',
        subLabel: 'প্লে · রোল ১',
        staffCode: 'DL-PL-01',
      };
    }

    if (authSession.role !== 'student') {
      const matched = staffAccounts.find(
        (a) =>
          a.id === authSession.accountId ||
          (authSession.staffCode &&
            a.staffCode.toUpperCase() === authSession.staffCode.toUpperCase())
      );
      const resolvedName =
        normalizePartnerDisplayName(
          matched?.id || authSession.accountId,
          matched?.staffCode || authSession.staffCode || authSession.indexNo,
          matched?.nameBn || authSession.displayName
        ) || authSession.displayName;
      if (resolvedName && resolvedName !== authSession.displayName) {
        return { ...authSession, displayName: resolvedName };
      }
    }

    return authSession;
  }, [
    authSession,
    isPreviewingRole,
    devPreview.mode,
    devPreview.targetId,
    previewPrincipals,
    previewEntrepreneurs,
    previewLocalEntrepreneurs,
    previewExpatEntrepreneurs,
    previewTeachers,
    previewEmployees,
    previewStudents,
    classes,
    staffAccounts,
  ]);

  useEffect(() => {
    if (!authSession || authSession.role === 'student') return;
    const isStaleDuplicatePrn =
      String(authSession.staffCode || '').trim().toUpperCase().startsWith('DL-PRN-') &&
      String(authSession.staffCode || '').trim().toUpperCase() !== 'DL-PRN-01' &&
      authSession.accountId !== 'staff_principal_mitu';
    const matched = isStaleDuplicatePrn
      ? staffAccounts.find((a) => a.id === 'staff_principal_mitu' || a.staffCode.toUpperCase() === 'DL-PRN-01')
      : staffAccounts.find(
          (a) =>
            a.id === authSession.accountId ||
            (authSession.staffCode &&
              a.staffCode.toUpperCase() === authSession.staffCode.toUpperCase())
        );
    const resolvedName =
      normalizePartnerDisplayName(
        matched?.id || authSession.accountId,
        matched?.staffCode || authSession.staffCode || authSession.indexNo,
        matched?.nameBn || authSession.displayName
      ) || authSession.displayName;
    const nextAccountId = isStaleDuplicatePrn && matched ? matched.id : authSession.accountId;
    const nextStaffCode = isStaleDuplicatePrn && matched ? matched.staffCode : authSession.staffCode;
    if (
      (resolvedName && resolvedName !== authSession.displayName) ||
      nextAccountId !== authSession.accountId ||
      nextStaffCode !== authSession.staffCode
    ) {
      const updated = {
        ...authSession,
        accountId: nextAccountId,
        staffCode: nextStaffCode,
        displayName: resolvedName,
      };
      setAuthSession(updated);
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      if (isDeviceLocked) {
        void lockDeviceToSession(updated);
      }
    }
  }, [authSession, staffAccounts, isDeviceLocked]);

  const signedInStaffObj =
    effectiveSession && effectiveSession.role !== 'student'
      ? staffAccounts.find((a) => a.id === effectiveSession.accountId)
      : undefined;

  const signedInStudentObj = React.useMemo<Student | undefined>(() => {
    if (effectiveSession?.role !== 'student') return undefined;
    const matchedById = students.find((s) => s.id === effectiveSession.accountId);
    if (matchedById && areStudentNamesCompatible(matchedById.nameBn, effectiveSession.displayName)) {
      return matchedById;
    }
    const matchedByCode = effectiveSession.staffCode
      ? students.find(
          (s) =>
            getStudentPortalId(s).toUpperCase() === effectiveSession.staffCode!.toUpperCase() &&
            areStudentNamesCompatible(s.nameBn, effectiveSession.displayName)
        )
      : undefined;
    if (matchedByCode) return matchedByCode;
    return buildStudentFallbackFromSession(effectiveSession, classes);
  }, [effectiveSession, students, classes]);

  const effectiveLinkedChildren = React.useMemo<LinkedChildSummary[]>(() => {
    if (!effectiveSession) return [];
    const resolved =
      effectiveSession.role === 'student'
        ? resolveLinkedChildrenForAccount({
            students,
            classes,
            primaryStudent: signedInStudentObj || null,
          })
        : resolveLinkedChildrenForAccount({
            students,
            classes,
            staffAccount: signedInStaffObj || null,
          });
    const sessionList = Array.isArray(effectiveSession.linkedChildren)
      ? effectiveSession.linkedChildren
      : [];
    const mergedMap = new Map<string, LinkedChildSummary>();
    for (const child of resolved) {
      if (child?.studentId) mergedMap.set(child.studentId, child);
    }
    for (const child of sessionList) {
      if (child?.studentId && !mergedMap.has(child.studentId)) {
        const liveStd = students.find((s) => s.id === child.studentId);
        if (liveStd) {
          const cls = classes.find((c) => c.id === liveStd.classId);
          mergedMap.set(child.studentId, {
            studentId: liveStd.id,
            nameBn: liveStd.nameBn,
            classId: liveStd.classId,
            classNameBn: cls?.nameBn || liveStd.classId,
            roll: Number(liveStd.roll) || 0,
            portalCode: getStudentPortalId(liveStd),
          });
        } else {
          mergedMap.set(child.studentId, child);
        }
      }
    }
    return Array.from(mergedMap.values());
  }, [effectiveSession, students, classes, signedInStudentObj, signedInStaffObj]);

  // Persist newly discovered linked siblings onto the real authSession (never during preview) so offline/reloads keep both twins
  useEffect(() => {
    if (!authSession || isPreviewingRole || effectiveLinkedChildren.length <= 1) return;
    const existingIds = (authSession.linkedChildren || []).map((c) => c.studentId).sort().join(',');
    const nextIds = effectiveLinkedChildren.map((c) => c.studentId).sort().join(',');
    if (existingIds === nextIds) return;
    const updatedSession: PortalAuthSession = {
      ...authSession,
      linkedChildren: effectiveLinkedChildren,
    };
    setAuthSession(updatedSession);
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedSession));
    } catch {
      // Ignore storage quota error
    }
    if (isDeviceLocked) {
      void lockDeviceToSession(updatedSession);
    }
  }, [authSession, isPreviewingRole, effectiveLinkedChildren, isDeviceLocked]);

  const effectiveLinkedIds = React.useMemo(() => {
    const ids = effectiveLinkedChildren.map((c) => c.studentId);
    if (
      effectiveSession?.role === 'student' &&
      effectiveSession.accountId &&
      !ids.includes(effectiveSession.accountId)
    ) {
      return [effectiveSession.accountId, ...ids];
    }
    return ids;
  }, [effectiveLinkedChildren, effectiveSession?.role, effectiveSession?.accountId]);

  const [activeChildId, setActiveChildId] = useState<string>(() => {
    if (authSession?.role === 'student') return authSession.accountId;
    return authSession?.linkedChildren?.[0]?.studentId || '';
  });

  useEffect(() => {
    if (!effectiveSession) {
      setActiveChildId('');
      return;
    }
    if (effectiveLinkedChildren.length > 0) {
      const stillValid = effectiveLinkedChildren.some((c) => c.studentId === activeChildId);
      if (!stillValid) {
        setActiveChildId(
          effectiveSession.role === 'student'
            ? effectiveSession.accountId
            : effectiveLinkedChildren[0].studentId
        );
      }
    } else if (effectiveSession.role === 'student') {
      setActiveChildId(effectiveSession.accountId);
    } else {
      setActiveChildId('');
    }
  }, [effectiveSession?.accountId, effectiveSession?.role, effectiveLinkedChildren, activeChildId]);

  const activeChildStudentObj = React.useMemo(() => {
    const targetId =
      activeChildId || (effectiveSession?.role === 'student' ? effectiveSession.accountId : '');
    if (!targetId) return signedInStudentObj;
    const matched = students.find((s) => s.id === targetId);
    if (
      matched &&
      !(
        effectiveSession?.role === 'student' &&
        targetId === effectiveSession.accountId &&
        !areStudentNamesCompatible(matched.nameBn, effectiveSession.displayName)
      )
    ) {
      return matched;
    }
    if (effectiveSession?.role === 'student' && targetId === effectiveSession.accountId) {
      return signedInStudentObj;
    }
    const linkedMeta = effectiveLinkedChildren.find((c) => c.studentId === targetId);
    if (linkedMeta) {
      return {
        id: linkedMeta.studentId,
        nameBn: linkedMeta.nameBn || 'শিক্ষার্থী',
        roll: linkedMeta.roll || 1,
        classId: linkedMeta.classId || 'class_2',
        section: 'ক',
        academicYear: '২০২৬',
        portalUserId: linkedMeta.portalCode,
      };
    }
    return signedInStudentObj;
  }, [
    activeChildId,
    effectiveSession?.role,
    effectiveSession?.accountId,
    effectiveSession?.displayName,
    effectiveLinkedChildren,
    students,
    signedInStudentObj,
  ]);

  useEffect(() => {
    if (!cloudUser?.emailVerified || !authSession || isPreviewingRole) return;
    const targets = new Map<string, Student>();
    if (signedInStudentObj) {
      targets.set(signedInStudentObj.id, signedInStudentObj);
    }
    if (activeChildStudentObj) {
      targets.set(activeChildStudentObj.id, activeChildStudentObj);
    }
    for (const child of effectiveLinkedChildren) {
      const matched = students.find((s) => s.id === child.studentId);
      if (matched) {
        targets.set(matched.id, matched);
      } else if (child.studentId) {
        targets.set(child.studentId, {
          id: child.studentId,
          nameBn: child.nameBn || 'শিক্ষার্থী',
          roll: child.roll || 0,
          classId: child.classId || '',
          section: 'ক',
          academicYear: '2026',
          portalUserId: authSession.staffCode || '',
        });
      }
    }
    for (const targetStd of targets.values()) {
      void registerGuardianCloudSubscription(targetStd);
    }
  }, [
    cloudUser?.uid,
    cloudUser?.emailVerified,
    isPreviewingRole,
    authSession?.role,
    authSession?.accountId,
    authSession?.staffCode,
    signedInStudentObj?.id,
    activeChildStudentObj?.id,
    effectiveLinkedIds.join(','),
    registerGuardianCloudSubscription,
  ]);

  const effectiveIsAlsoTeacher = Boolean(
    signedInStaffObj?.isAlsoTeacher ??
      effectiveSession?.isAlsoTeacher ??
      (effectiveSession?.role === 'official' &&
        MASTER_CLASS_ROUTINE.some((row) =>
          Object.values(row.slots).some((cell) =>
            cell?.teacherBn
              ? doesRoutineCellMatchTeacher(cell.teacherBn, effectiveSession.displayName || '')
              : false
          )
        ))
  );
  const effectiveIsExpatInvestor = isPreviewingRole
    ? Boolean(effectiveSession?.role === 'official' && effectiveSession?.isExpatInvestor)
    : Boolean(
        effectiveSession?.role === 'official' &&
          (signedInStaffObj?.isExpatInvestor ?? effectiveSession?.isExpatInvestor)
      );
  const effectiveIsDeviceLocked =
    isPreviewingRole &&
    (effectiveSession?.role === 'student' || effectiveSession?.role === 'employee')
      ? previewSimulateLock === 'auto'
        ? alwaysLockDevices
        : previewSimulateLock === 'locked'
      : isDeviceLocked;
  const isDeveloperOfficial = isTrueDeveloper && !isPreviewingRole;
  const isEffectivePrincipal = Boolean(
    effectiveSession?.role === 'official' &&
      isPrincipalAccount({
        categoryKey: effectiveSession.categoryKey,
        designationBn: effectiveSession.designationBn || effectiveSession.subLabel,
        role: 'official',
      })
  );
  const isDelegatedGateScanner = isDelegatedGateScannerAccount(
    effectiveSession?.accountId,
    schoolInfo
  );
  const isTeacherReadOnlyView = Boolean(
    effectiveSession &&
      isTeacherReadOnlyAccount({
        role: effectiveSession.role,
        categoryKey: effectiveSession.categoryKey,
        designationBn: effectiveSession.designationBn || effectiveSession.subLabel,
        isAlsoTeacher: effectiveIsAlsoTeacher,
      })
  );
  const isDeveloperConfirmedReadOnly = Boolean(
    schoolInfo.developerDataConfirmedLocked && !isDeveloperOfficial
  );
  const isCoreEditReadOnly = isTeacherReadOnlyView || isDeveloperConfirmedReadOnly;

  const {
    liveRingingAlert,
    dismissLiveRingingAlert,
    connectionTransport,
    syncHealth,
    forceCheckNow,
    diagnostics,
    sendDiagnosticPing,
    reconnectRealtime,
    clearDiagnosticLogs,
  } = useGatepassRealtime({
    role: effectiveSession?.role,
    studentId:
      effectiveSession?.role === 'student'
        ? activeChildStudentObj?.id || effectiveSession.accountId
        : activeChildStudentObj?.id || null,
    portalId:
      effectiveSession?.role === 'student'
        ? activeChildStudentObj
          ? getStudentPortalId(activeChildStudentObj)
          : effectiveSession.staffCode
        : activeChildStudentObj
        ? getStudentPortalId(activeChildStudentObj)
        : null,
    classId: activeChildStudentObj?.classId || null,
    roll: activeChildStudentObj?.roll || null,
    linkedStudentIds: effectiveLinkedIds,
    enabled: Boolean(effectiveSession),
  });

  const [pendingBlockedAlert, setPendingBlockedAlert] = useState<{
    message: string;
    logId: string;
    studentNameBn?: string;
    action?: 'entry' | 'exit';
  } | null>(null);
  const [isVoiceActivelyPlaying, setIsVoiceActivelyPlaying] = useState<boolean>(false);

  useEffect(() => {
    const unsubBlocked = subscribePendingBlockedSpeech(setPendingBlockedAlert);
    const unsubSpeech = subscribeSpeechPlayback(setIsVoiceActivelyPlaying);
    return () => {
      unsubBlocked();
      unsubSpeech();
    };
  }, []);

  // Global real-time Bengali voice announcement for Principal & Education Entrepreneurs
  // whenever a Teacher / Staff ID card is scanned at the gate
  const officialVoiceMountedAtRef = useRef<number>(Date.now());
  const spokenOfficialStaffEventRef = useRef<string | null>(null);
  const [staffVoiceAutoplayBlocked, setStaffVoiceAutoplayBlocked] = useState<boolean>(false);

  useEffect(() => {
    if (effectiveSession?.role !== 'official') return;
    // DashboardView already handles speaking when the Developer is on the main dashboard tab
    if (isDeveloperOfficial && currentTab === 'dashboard') return;
    if (!latestStaffConfirmation) return;
    if (!readStaffVoicePref()) return;
    if (latestStaffConfirmation.receivedAt < officialVoiceMountedAtRef.current) return;
    if (spokenOfficialStaffEventRef.current === latestStaffConfirmation.eventId) return;

    spokenOfficialStaffEventRef.current = latestStaffConfirmation.eventId;
    setStaffVoiceAutoplayBlocked(false);
    speakBengaliSpeech(latestStaffConfirmation.messageBn, {
      onBlocked: () => {
        setStaffVoiceAutoplayBlocked(true);
      },
    });
  }, [
    effectiveSession?.role,
    isDeveloperOfficial,
    currentTab,
    latestStaffConfirmation,
  ]);

  // Report referral activation, mobile PWA setup, audio readiness & live active heartbeat
  useEffect(() => {
    if (!authSession?.accountId) return;
    let cancelled = false;
    let lastSig = '';
    let lastSentMs = 0;

    const fsPresenceCacheKey = `dlikon_fs_presence_v1:${authSession.accountId}:${cloudUser?.uid || ''}`;
    let lastFsSig = '';
    let lastFsSentMs = 0;
    if (typeof window !== 'undefined') {
      try {
        const cached = window.sessionStorage.getItem(fsPresenceCacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as { sig?: string; ts?: number };
          lastFsSig = typeof parsed.sig === 'string' ? parsed.sig : '';
          lastFsSentMs = typeof parsed.ts === 'number' ? parsed.ts : 0;
        }
      } catch {
        // Ignore storage error
      }
    }

    const sendTelemetry = async (force = false) => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      const referralInfo = getReferralActivationTelemetry(authSession.accountId, authSession.staffCode);
      const pwaInstalled = isPwaStandaloneInstalled();
      const audioUnlocked = isMobileAudioUnlocked();
      const cloudConnected = Boolean(cloudUser?.emailVerified);
      const devicePlatform = detectDevicePlatform();
      const sig = `${authSession.accountId}|${pwaInstalled}|${isDeviceLocked}|${audioUnlocked}|${cloudConnected}|${referralInfo?.inviteId || ''}`;
      const now = Date.now();
      if (!force && sig === lastSig && now - lastSentMs < 45000) return;
      lastSig = sig;
      lastSentMs = now;

      const payload = {
        accountId: authSession.accountId,
        role: authSession.role,
        portalCode: authSession.staffCode || '',
        displayName: authSession.displayName || '',
        ...(referralInfo?.inviteId ? { inviteId: referralInfo.inviteId } : {}),
        activatedViaInvite: Boolean(referralInfo?.inviteId),
        ...(referralInfo?.activatedAt ? { activatedAt: referralInfo.activatedAt } : {}),
        pwaInstalled,
        deviceLocked: isDeviceLocked,
        audioUnlocked,
        cloudConnected,
        devicePlatform,
        lastSeenAt: now,
      };

      const shouldWriteFirestorePresence =
        Boolean(cloudUser?.emailVerified) &&
        !isFirestoreWriteQuotaExhausted() &&
        (sig !== lastFsSig || now - lastFsSentMs >= 15 * 60 * 1000);

      if (shouldWriteFirestorePresence && cloudUser) {
        lastFsSig = sig;
        lastFsSentMs = now;
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem(
              fsPresenceCacheKey,
              JSON.stringify({ sig, ts: now })
            );
          } catch {
            // Ignore storage error
          }
        }
        upsertDevicePresenceInFirestore(payload, cloudUser).catch(() => {});
      }

      if (syncHealth !== 'static_host') {
        void safeFetchJson('/api/auth/device-telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }
    };

    void sendTelemetry(true);

    const unsubAudio = subscribeMobileAudioUnlock(() => {
      void sendTelemetry(true);
    });
    const onPwaOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void sendTelemetry(false);
    };
    const onPwaInstalled = () => {
      void sendTelemetry(true);
    };

    window.addEventListener('focus', onPwaOrFocus);
    document.addEventListener('visibilitychange', onPwaOrFocus);
    window.addEventListener('appinstalled', onPwaInstalled);
    window.addEventListener('dlikon-pwa-installed', onPwaInstalled);

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void sendTelemetry(true);
    }, 60000);

    return () => {
      cancelled = true;
      unsubAudio();
      clearInterval(timer);
      window.removeEventListener('focus', onPwaOrFocus);
      document.removeEventListener('visibilitychange', onPwaOrFocus);
      window.removeEventListener('appinstalled', onPwaInstalled);
      window.removeEventListener('dlikon-pwa-installed', onPwaInstalled);
    };
  }, [
    authSession?.accountId,
    authSession?.role,
    authSession?.staffCode,
    authSession?.displayName,
    isDeviceLocked,
    cloudUser?.uid,
    cloudUser?.emailVerified,
    syncHealth,
  ]);

  // Verify Official & Employee session tokens against active server API (clears stale, expired, or missing tokens cleanly while keeping pending offline mark queue intact)
  useEffect(() => {
    if (!authSession || (authSession.role !== 'official' && authSession.role !== 'employee')) {
      return;
    }
    let active = true;
    const clearStaleStaffSession = () => {
      void unlockDeviceFromAccount({ keepSession: false }).finally(() => {
        if (!active) return;
        setIsDeviceLocked(false);
        setAuthSession(null);
        setPreferStudentPortalOnLogin(false);
        try {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
      });
    };

    if (!authSession.sessionToken) {
      safeFetchJson('/api/health', {}, 8000).then((res) => {
        if (!active) return;
        if (res.reachable && res.ok && !res.staticHostNoBackend) {
          clearStaleStaffSession();
        }
      });
      return () => {
        active = false;
      };
    }

    safeFetchJson(
      '/api/auth/verify-staff-session',
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authSession.sessionToken}`,
        },
      },
      10000
    ).then((res) => {
      if (!active || !res.reachable || res.status !== 401) return;
      clearStaleStaffSession();
    });
    return () => {
      active = false;
    };
  }, [authSession?.role, authSession?.accountId, authSession?.sessionToken]);

  // Allow MarkEntryView / staff panels to trigger one-click re-login on 401 without wiping queued local marks
  useEffect(() => {
    const handleRequestStaffReauth = () => {
      void unlockDeviceFromAccount({ keepSession: false }).finally(() => {
        setIsDeviceLocked(false);
        setAuthSession(null);
        setPreferStudentPortalOnLogin(false);
        setCurrentTab('dashboard');
        setIsSettingsOpen(false);
        try {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
      });
    };
    window.addEventListener('dlikon-request-staff-reauth', handleRequestStaffReauth);
    return () => {
      window.removeEventListener('dlikon-request-staff-reauth', handleRequestStaffReauth);
    };
  }, []);

  // Permanent multi-role device lock restore from IndexedDB / localStorage
  useEffect(() => {
    let active = true;
    loadLockedDeviceFromStorage().then((snap) => {
      if (!active || !snap) return;
      if (schoolInfo.alwaysLockDevices === false) {
        void unlockDeviceFromAccount({ keepSession: true });
        setIsDeviceLocked(false);
        return;
      }
      setIsDeviceLocked(true);
      setAuthSession((prev) => {
        if (prev && prev.role === snap.role && prev.accountId === snap.accountId) {
          return {
            ...prev,
            lockVersion: typeof prev.lockVersion === 'number' ? prev.lockVersion : snap.lockVersion,
          };
        }
        return snap.session;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Seamless support for ?guardian=... direct pairing links, locked device IDs, or saved Guardian PWA smartphone sessions
  useEffect(() => {
    if (students.length === 0) return;
    const lockedSnap = getLockedDeviceSnapshotSync();
    const lockedId = getLockedStudentIdSync();

    // If device is already locked to another role or another student, never let ?guardian=... overwrite it
    if (lockedSnap && (lockedSnap.role !== 'student' || (urlGuardianParam && lockedSnap.accountId !== urlGuardianParam))) {
      return;
    }
    if (authSession && !lockedId && !urlGuardianParam) return;

    const savedPairedId =
      typeof window !== 'undefined' ? localStorage.getItem('dlikon_guardian_paired_student_id') : null;
    const targetId = lockedId || urlGuardianParam || (isSavedGuardianMode ? savedPairedId : '');
    if (targetId) {
      const rawMatched = students.find(
        (s) =>
          s.id === targetId ||
          (s.securityQrCode && s.securityQrCode.toLowerCase() === targetId.toLowerCase())
      );
      const trustedSessionName =
        lockedSnap?.role === 'student' && lockedSnap.accountId === targetId
          ? lockedSnap.session.displayName
          : authSession?.role === 'student' && authSession.accountId === targetId
          ? authSession.displayName
          : undefined;
      const matched =
        rawMatched && (!trustedSessionName || areStudentNamesCompatible(rawMatched.nameBn, trustedSessionName))
          ? rawMatched
          : undefined;
      if (matched) {
        const clsName = classes.find((c) => c.id === matched.classId)?.nameBn || matched.classId;
        const matchedLockVersion = typeof matched.unlockEpoch === 'number' ? matched.unlockEpoch : 0;
        const autoSession: PortalAuthSession = {
          role: 'student',
          accountId: matched.id,
          displayName: matched.nameBn,
          subLabel: `${clsName} • রোল ${matched.roll}`,
          staffCode: getStudentPortalId(matched),
          lockVersion: matchedLockVersion,
        };
        if (urlGuardianParam) {
          clearExplicitUnlockFlag();
        }
        if (
          !authSession ||
          authSession.role !== 'student' ||
          authSession.accountId !== matched.id ||
          authSession.displayName !== matched.nameBn
        ) {
          setAuthSession(autoSession);
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(autoSession));
          setCurrentTab('dashboard');
        }
        if ((lockedId || urlGuardianParam) && alwaysLockDevices) {
          setIsDeviceLocked(true);
          document.title = `${matched.nameBn} · ডি-লিকন ড্যাশবোর্ড`;
          if (!lockedId && urlGuardianParam) {
            void lockDeviceToStudent(matched, getStudentPortalId(matched), clsName);
          }
        } else if (!alwaysLockDevices) {
          setIsDeviceLocked(false);
          if (lockedId) {
            void unlockDeviceFromAccount({ keepSession: true });
          }
        }
      } else if (trustedSessionName && (lockedId || urlGuardianParam) && alwaysLockDevices) {
        setIsDeviceLocked(true);
        document.title = `${trustedSessionName} · ডি-লিকন ড্যাশবোর্ড`;
      }
    }
    if (authSession?.role === 'student' && students.length > 0) {
      const matched = students.find((s) => s.id === authSession.accountId);
      if (matched && areStudentNamesCompatible(matched.nameBn, authSession.displayName)) {
        void applyStudentPassportAppIcon(matched);
      } else if (matched) {
        resetStudentAppIcon();
      }
    } else if (
      (authSession && authSession.role !== 'student') ||
      (!authSession && !urlGuardianParam && !isSavedGuardianMode)
    ) {
      resetStudentAppIcon();
    }
  }, [authSession, students, classes, urlGuardianParam, isSavedGuardianMode, alwaysLockDevices]);

  const handleUnlockDeviceNow = async () => {
    const prevRole = authSession?.role;
    setGuardianLiveWatchActive(false);
    await unlockDeviceFromAccount();
    resetStudentAppIcon();
    setIsDeviceLocked(false);
    setAuthSession(null);
    setPreferStudentPortalOnLogin(prevRole === 'student');
    setCurrentTab('dashboard');
    setIsSettingsOpen(false);
  };

  // Remote & global lock/unlock monitor:
  // 1) Reactive check from SchoolContext:
  //    - If Developer enables global Lock Mode while a student/employee test session is open -> lock immediately
  //    - If Developer switches to Test Mode (alwaysLockDevices === false) -> clear device lock cleanly so Sign Out appears
  //    - If per-account unlockEpoch advances while locked -> sign out back to login screen
  useEffect(() => {
    if (!authSession) return;
    if (authSession.role !== 'student' && authSession.role !== 'employee') return;

    if (!alwaysLockDevices) {
      if (isDeviceLocked) {
        setIsDeviceLocked(false);
        void unlockDeviceFromAccount({ keepSession: true });
      }
      return;
    }

    const localVersion = typeof authSession.lockVersion === 'number' ? authSession.lockVersion : 0;
    const matchedStd =
      authSession.role === 'student'
        ? students.find(
            (s) =>
              s.id === authSession.accountId &&
              areStudentNamesCompatible(s.nameBn, authSession.displayName)
          )
        : undefined;
    const matchedStaff =
      authSession.role === 'employee'
        ? staffAccounts.find((a) => a.id === authSession.accountId)
        : undefined;

    if (isDeviceLocked) {
      if (matchedStd && typeof matchedStd.unlockEpoch === 'number' && matchedStd.unlockEpoch > localVersion) {
        void handleUnlockDeviceNow();
        return;
      }
      if (matchedStaff && typeof matchedStaff.unlockEpoch === 'number' && matchedStaff.unlockEpoch > localVersion) {
        void handleUnlockDeviceNow();
        return;
      }
    } else {
      const targetVersion =
        authSession.role === 'student'
          ? matchedStd?.unlockEpoch ?? localVersion
          : matchedStaff?.unlockEpoch ?? localVersion;
      const sessionForLock: PortalAuthSession = {
        ...authSession,
        lockVersion: targetVersion,
      };
      setIsDeviceLocked(true);
      void lockDeviceToSession(sessionForLock, {
        student: matchedStd || null,
        lockVersion: targetVersion,
      }).then((lockedSession) => {
        setAuthSession((prev) =>
          prev &&
          lockedSession &&
          prev.role === lockedSession.role &&
          prev.accountId === lockedSession.accountId &&
          prev.displayName === lockedSession.displayName &&
          prev.lockVersion === lockedSession.lockVersion &&
          prev.sessionToken === lockedSession.sessionToken
            ? prev
            : lockedSession
        );
      });
    }
  }, [isDeviceLocked, authSession, alwaysLockDevices, students, staffAccounts]);

  // 2) Lightweight server poll every 15s + window focus/visibility check so Test Mode / Production Lock syncs live across tabs/devices
  useEffect(() => {
    if (!authSession) return;
    if (authSession.role !== 'student' && authSession.role !== 'employee') return;

    let cancelled = false;
    const localVersion = typeof authSession.lockVersion === 'number' ? authSession.lockVersion : 0;

    const checkLockStatus = async () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const res = await safeFetchJson(
        `/api/auth/device-lock-status?role=${encodeURIComponent(authSession.role)}&accountId=${encodeURIComponent(authSession.accountId)}`
      );
      if (cancelled || !res.reachable || !res.ok || !res.data?.success) return;
      if (typeof res.data.alwaysLockDevices === 'boolean') {
        if (res.data.alwaysLockDevices === false) {
          if (alwaysLockDevices) {
            updateSchoolInfo({ alwaysLockDevices: false });
          }
          if (isDeviceLocked) {
            setIsDeviceLocked(false);
            await unlockDeviceFromAccount({ keepSession: true });
          }
          return;
        }
        if (res.data.alwaysLockDevices === true && !alwaysLockDevices) {
          updateSchoolInfo({ alwaysLockDevices: true });
        }
      }
      if (isDeviceLocked && Number(res.data.unlockEpoch || 0) > localVersion) {
        await handleUnlockDeviceNow();
      }
    };

    void checkLockStatus();
    const timer = setInterval(() => {
      void checkLockStatus();
    }, 15000);

    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void checkLockStatus();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [isDeviceLocked, alwaysLockDevices, authSession?.role, authSession?.accountId, authSession?.lockVersion]);

  const handleLoginSuccess = (
    session: PortalAuthSession,
    matchedStudent?: Student | null,
    serverAlwaysLock?: boolean
  ) => {
    clearExplicitUnlockFlag();
    const effectiveAlwaysLock =
      typeof serverAlwaysLock === 'boolean' ? serverAlwaysLock : alwaysLockDevices;
    if (typeof serverAlwaysLock === 'boolean' && serverAlwaysLock !== alwaysLockDevices) {
      updateSchoolInfo({ alwaysLockDevices: serverAlwaysLock });
    }

    const matchedStaff =
      session.role !== 'student' ? staffAccounts.find((a) => a.id === session.accountId) : undefined;
    const resolvedLockVersion =
      typeof session.lockVersion === 'number'
        ? session.lockVersion
        : session.role === 'student'
        ? matchedStudent?.unlockEpoch ?? 0
        : matchedStaff?.unlockEpoch ?? 0;

    const sessionWithVersion: PortalAuthSession = {
      ...session,
      lockVersion: resolvedLockVersion,
    };

    setAuthSession(sessionWithVersion);
    setCurrentTab('dashboard');
    if (typeof window !== 'undefined') {
      if (
        window.location.search.includes('guardian=') ||
        window.location.search.includes('locked=') ||
        window.location.search.includes('unlock=') ||
        window.location.search.includes('invite=')
      ) {
        window.history.replaceState({}, '', window.location.pathname);
      }
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionWithVersion));
      if (sessionWithVersion.role === 'official') {
        window.dispatchEvent(new Event('dlikon-official-session-updated'));
      }
      if (session.role === 'student' && matchedStudent) {
        localStorage.setItem('dlikon_guardian_paired_student_id', matchedStudent.id);
        localStorage.setItem('dlikon_pwa_guardian_mode', 'true');
        void applyStudentPassportAppIcon(matchedStudent);
      } else {
        localStorage.removeItem('dlikon_guardian_paired_student_id');
        localStorage.removeItem('dlikon_pwa_guardian_mode');
        resetStudentAppIcon();
      }
    }

    // Lock smartphone for Student & Employee logins when global Always-Lock policy is active;
    // when Developer Test Mode is active (effectiveAlwaysLock === false), clear any residual lock so Sign Out works cleanly.
    if (sessionWithVersion.role === 'student' || sessionWithVersion.role === 'employee') {
      if (effectiveAlwaysLock) {
        setIsDeviceLocked(true);
        void lockDeviceToSession(sessionWithVersion, {
          student: matchedStudent || null,
          lockVersion: resolvedLockVersion,
        }).then((lockedSession) => {
          setAuthSession(lockedSession);
        });
      } else {
        setIsDeviceLocked(false);
        void unlockDeviceFromAccount({ keepSession: true });
      }
    } else {
      setIsDeviceLocked(false);
      void unlockDeviceFromAccount({ keepSession: true });
    }
  };

  const handleInstallLockedDashboard = async (student: Student) => {
    const clsName = classes.find((c) => c.id === student.classId)?.nameBn || student.classId;
    const lockedSession = await lockDeviceToStudent(student, getStudentPortalId(student), clsName);
    await applyStudentPassportAppIcon(student);
    setIsDeviceLocked(true);
    setAuthSession(lockedSession);
    setCurrentTab('dashboard');
  };

  const handleAdminUnlockDevice = async (adminPin: string): Promise<boolean> => {
    const cleanPin = normalizeBengaliDigits(adminPin).trim();
    if (!cleanPin) return false;

    const serverCheck = await safeFetchJson('/api/auth/verify-office-unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: cleanPin }),
    });

    let isValidOfficial = false;
    if (serverCheck.reachable) {
      isValidOfficial = Boolean(serverCheck.ok && serverCheck.data?.success);
    } else {
      const candidateAccounts = staffAccounts.length > 0 ? staffAccounts : getLocalStaffAccounts();
      isValidOfficial = candidateAccounts.some((acc) => {
        if (acc.role !== 'official' || acc.status === 'pending' || !isOfficialAuthorizerAccount(acc)) {
          return false;
        }
        const expected = normalizeBengaliDigits(String(acc.password || '')).trim();
        return expected.length > 0 && (expected === cleanPin || expected.toLowerCase() === cleanPin.toLowerCase());
      });
    }

    if (!isValidOfficial) return false;
    await handleUnlockDeviceNow();
    return true;
  };

  const handleLogout = () => {
    if (isDeviceLocked) return;
    setGuardianLiveWatchActive(false);
    resetStudentAppIcon();
    setDevPreview({ mode: 'developer' });
    setAuthSession(null);
    setCurrentTab('dashboard');
    setIsSettingsOpen(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem('dlikon_guardian_paired_student_id');
      localStorage.removeItem('dlikon_pwa_guardian_mode');
      if (window.location.search.includes('guardian=') || window.location.search.includes('tab=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  };

  // STRICT ISOLATION: Invite-only signup links show ONLY the target person's password creation page (never any board)
  if (activeInviteToken) {
    return (
      <InviteSignupView
        inviteToken={activeInviteToken}
        onSignupComplete={(session, matchedStudent, serverAlwaysLock) => {
          setActiveInviteToken('');
          handleLoginSuccess(session, matchedStudent, serverAlwaysLock);
        }}
      />
    );
  }

  // PUBLIC GATEWAY: Clean aesthetic Home Page with 3 Portal Sign-In & Sign-Up options
  if (!authSession || !effectiveSession) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
        <PortalHomeView
          onLoginSuccess={handleLoginSuccess}
          initialPortal={preferStudentPortalOnLogin ? 'student' : 'official'}
        />
        <footer className="no-print bg-white border-t border-stone-200 py-6 text-center text-xs text-stone-500">
          <div className="max-w-7xl mx-auto px-4 space-y-1">
            <p className="font-bold text-[#0F1E3D] font-serif">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </p>
            <p>{schoolInfo.address} | হটলাইন: {schoolInfo.phone}</p>
            <p className="text-[11px] text-stone-400 pt-1">
              সুরক্ষিত একাডেমিক, অফিসিয়াল ও অভিভাবক পোর্টাল · ডেস্কটপ ও স্মার্টফোন কম্প্যাটিবল
            </p>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-800">
      {/* Role-Scoped Navbar */}
      <Navbar
        session={effectiveSession}
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLogout={isPreviewingRole ? () => handleSelectDevPreview('developer') : handleLogout}
        isDeviceLocked={effectiveIsDeviceLocked}
        alwaysLockDevices={alwaysLockDevices}
        onAdminUnlockDevice={
          isPreviewingRole
            ? async (adminPin: string) => {
                const cleanPin = normalizeBengaliDigits(adminPin).trim();
                if (!cleanPin) return false;
                const serverCheck = await safeFetchJson('/api/auth/verify-office-unlock', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ password: cleanPin }),
                });
                const ok = serverCheck.reachable
                  ? Boolean(serverCheck.ok && serverCheck.data?.success)
                  : false;
                if (ok) {
                  setPreviewSimulateLock('unlocked');
                }
                return ok;
              }
            : handleAdminUnlockDevice
        }
        externalUnlockPromptNonce={unlockPromptNonce}
        linkedChildrenCount={effectiveLinkedChildren.length}
        isAlsoTeacher={effectiveIsAlsoTeacher}
        isExpatInvestor={effectiveIsExpatInvestor}
        isDeveloperOfficial={isDeveloperOfficial}
      />

      {/* Strictly Role-Isolated Workspace Views */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-5 lg:p-7">
        {/* EXCLUSIVE DEVELOPER-ONLY LIVE DASHBOARD PREVIEW & SWITCHER TOOLBAR */}
        {isTrueDeveloper && isDevToolbarHidden && (
          <button
            type="button"
            data-testid="developer-preview-restore-pill"
            onClick={() => setIsDevToolbarHidden(false)}
            className="no-print fixed bottom-4 right-4 z-50 px-3 py-2 rounded-full bg-[#0F1E3D]/95 hover:bg-[#0F1E3D] text-amber-200 border border-amber-400/50 shadow-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Eye className="w-3.5 h-3.5 text-amber-300" />
            <span>রোল সুইচার</span>
          </button>
        )}
        {isTrueDeveloper && !isDevToolbarHidden && (
          <div
            data-testid="developer-preview-toolbar"
            className={`no-print mb-4 rounded-xl border transition-colors ${
              isDevSwitcherCollapsed ? 'px-3 py-2' : 'p-3.5 sm:p-4 flex flex-col gap-3'
            } ${
              isPreviewingRole
                ? `${ROLE_DASHBOARD_THEMES[devPreview.mode as DashboardRoleVisualKey]?.heroClass || 'bg-[#0F1E3D] border-slate-700/60'} text-white`
                : 'bg-white text-slate-800 border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs min-w-0 flex-1">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    isPreviewingRole
                      ? 'bg-white/15 text-amber-300'
                      : 'bg-slate-100 text-[#0F1E3D]'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-bold whitespace-nowrap">
                    {isDevSwitcherCollapsed && isPreviewingRole
                      ? 'প্রিভিউ:'
                      : 'ডেভেলপার রোল সুইচার'}
                  </span>
                  {!(isDevSwitcherCollapsed && isPreviewingRole) && (
                    <>
                      <span
                        className={`hidden sm:inline ${isPreviewingRole ? 'text-white/40' : 'text-slate-300'}`}
                        aria-hidden="true"
                      >
                        ·
                      </span>
                      <span
                        className={`text-[11px] font-semibold whitespace-nowrap ${
                          isPreviewingRole ? 'text-emerald-300' : 'text-emerald-800'
                        }`}
                      >
                        সিস্টেম অ্যাডমিন
                      </span>
                      <span
                        className={`hidden sm:inline ${isPreviewingRole ? 'text-white/40' : 'text-slate-300'}`}
                        aria-hidden="true"
                      >
                        ·
                      </span>
                    </>
                  )}
                  <span className={`truncate max-w-[240px] sm:max-w-none ${isPreviewingRole ? 'text-amber-200 font-medium' : 'text-slate-600'}`}>
                    {isPreviewingRole
                      ? `${isDevSwitcherCollapsed ? '' : 'প্রিভিউ ভিউ: '}${effectiveSession.displayName} (${effectiveSession.designationBn || effectiveSession.subLabel})`
                      : 'যেকোনো রোলের আসল মোবাইল ও ডেস্কটপ ভিউ দেখুন (কারো অ্যাকাউন্ট লগআউট হবে না)'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                {isPreviewingRole && (
                  <button
                    type="button"
                    data-testid="developer-preview-hide-toolbar"
                    onClick={() => setIsDevToolbarHidden(true)}
                    title="টুলবার লুকিয়ে হুবহু আসল মোবাইল স্ক্রিন দেখুন"
                    className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold border border-white/25 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">হুবহু আসল ভিউ</span>
                    <span className="sm:hidden">আসল ভিউ</span>
                  </button>
                )}
                {isPreviewingRole && (
                  <button
                    type="button"
                    onClick={() => handleSelectDevPreview('developer')}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ডেভেলপার মোডে ফিরুন</span>
                    <span className="sm:hidden">ফিরুন</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsDevSwitcherCollapsed((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1 ${
                    isPreviewingRole
                      ? 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {isDevSwitcherCollapsed ? (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>রোল বদলান</span>
                    </>
                  ) : (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>কমপ্যাক্ট</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {!isDevSwitcherCollapsed && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {(
                    [
                      { id: 'developer', label: 'নিজস্ব ডেভেলপার', sub: 'সিস্টেম', icon: Code2 },
                      { id: 'principal', label: 'প্রিন্সিপাল', sub: 'অনুমোদন', icon: ShieldCheck },
                      { id: 'entrepreneur', label: 'শিক্ষা উদ্যোক্তা', sub: 'বোর্ড', icon: TrendingUp },
                      { id: 'expat_entrepreneur', label: 'প্রবাসী উদ্যোক্তা', sub: 'দূরবর্তী', icon: Globe },
                      { id: 'teacher', label: 'শিক্ষক ড্যাশবোর্ড', sub: 'পাঠদান', icon: BookOpen },
                      { id: 'employee', label: 'অন্যান্য এমপ্লয়ী', sub: 'অফিস', icon: Briefcase },
                      { id: 'student', label: 'অভিভাবক / শিক্ষার্থী', sub: 'পরিবার', icon: Users },
                    ] as Array<{
                      id: DevPreviewMode;
                      label: string;
                      sub: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }>
                  ).map((item) => {
                    const active = devPreview.mode === item.id;
                    const RoleIcon = item.icon;
                    const roleTheme = ROLE_DASHBOARD_THEMES[item.id as DashboardRoleVisualKey];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectDevPreview(item.id)}
                        className={`px-2.5 py-2 rounded-lg text-left border cursor-pointer transition flex items-center gap-2 min-w-0 ${
                          active
                            ? isPreviewingRole
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : `${roleTheme.activeButtonClass}`
                            : isPreviewingRole
                            ? 'bg-white/10 text-white border-white/15 hover:bg-white/20'
                            : 'bg-slate-50/80 text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                            active
                              ? isPreviewingRole
                                ? 'bg-slate-950/10 text-slate-950'
                                : 'bg-white/15 text-amber-300'
                              : isPreviewingRole
                              ? 'bg-white/10 text-white'
                              : `${roleTheme.iconBgClass} ${roleTheme.iconTextClass}`
                          }`}
                        >
                          <RoleIcon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold leading-tight truncate">
                            {item.label}
                          </div>
                          <div
                            className={`text-[10px] leading-tight truncate mt-0.5 ${
                              active
                                ? isPreviewingRole
                                  ? 'text-slate-900/75'
                                  : 'text-white/75'
                                : isPreviewingRole
                                ? 'text-white/65'
                                : 'text-slate-500'
                            }`}
                          >
                            {item.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {((devPreview.mode === 'entrepreneur' || devPreview.mode === 'expat_entrepreneur') &&
                  previewEntrepreneurs.length > 0) ||
                (devPreview.mode === 'principal' && previewPrincipals.length > 1) ||
                (devPreview.mode === 'teacher' && previewTeachers.length > 0) ||
                (devPreview.mode === 'employee' && previewEmployees.length > 0) ||
                (devPreview.mode === 'student' && previewStudents.length > 0) ||
                (isPreviewingRole &&
                  (effectiveSession.role === 'student' || effectiveSession.role === 'employee')) ? (
                  <div
                    className={`flex flex-wrap items-center gap-2.5 pt-2.5 border-t text-xs ${
                      isPreviewingRole ? 'border-white/15' : 'border-slate-100'
                    }`}
                  >
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        isPreviewingRole ? 'text-white/80' : 'text-slate-600'
                      }`}
                    >
                      প্রিভিউ অ্যাকাউন্ট নির্বাচন:
                    </span>

                    {(devPreview.mode === 'entrepreneur' || devPreview.mode === 'expat_entrepreneur') &&
                      previewEntrepreneurs.length > 0 && (
                        <select
                          aria-label="উদ্যোক্তা নির্বাচন"
                          value={effectiveSession.accountId}
                          onChange={(e) => {
                            const selected = previewEntrepreneurs.find((ent) => ent.id === e.target.value);
                            const nextMode: DevPreviewMode = selected?.isExpatInvestor
                              ? 'expat_entrepreneur'
                              : 'entrepreneur';
                            handleSelectDevPreview(nextMode, e.target.value);
                          }}
                          className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 border border-slate-300 sm:min-w-[220px]"
                        >
                          {(devPreview.mode === 'expat_entrepreneur'
                            ? previewExpatEntrepreneurs.length > 0
                              ? previewExpatEntrepreneurs
                              : previewEntrepreneurs
                            : previewLocalEntrepreneurs.length > 0
                            ? previewLocalEntrepreneurs
                            : previewEntrepreneurs
                          ).map((ent) => (
                            <option key={ent.id} value={ent.id}>
                              {ent.nameBn} ({ent.staffCode}){ent.isExpatInvestor ? ' · প্রবাসী উদ্যোক্তা' : ''}
                            </option>
                          ))}
                        </select>
                      )}

                    {devPreview.mode === 'principal' && previewPrincipals.length > 1 && (
                      <select
                        aria-label="প্রিন্সিপাল নির্বাচন"
                        value={effectiveSession.accountId}
                        onChange={(e) => handleSelectDevPreview('principal', e.target.value)}
                        className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 border border-slate-300 sm:min-w-[220px]"
                      >
                        {previewPrincipals.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.nameBn} ({pr.staffCode})
                          </option>
                        ))}
                      </select>
                    )}

                    {devPreview.mode === 'teacher' && previewTeachers.length > 0 && (
                      <select
                        aria-label="শিক্ষক নির্বাচন"
                        value={effectiveSession.accountId}
                        onChange={(e) => handleSelectDevPreview('teacher', e.target.value)}
                        className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 border border-slate-300 sm:min-w-[240px]"
                      >
                        {previewTeachers.map((tch) => (
                          <option key={tch.id} value={tch.id}>
                            {tch.nameBn} ({normalizeStaffDesignation(tch.designationBn)})
                          </option>
                        ))}
                      </select>
                    )}

                    {devPreview.mode === 'employee' && previewEmployees.length > 0 && (
                      <select
                        aria-label="এমপ্লয়ী নির্বাচন"
                        value={effectiveSession.accountId}
                        onChange={(e) => handleSelectDevPreview('employee', e.target.value)}
                        className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 border border-slate-300 sm:min-w-[240px]"
                      >
                        {previewEmployees.map((emp) => {
                          const cat = resolveStaffCategoryKey(emp, emp.designationBn);
                          const isTeacherRole = cat === 'teacher' || Boolean(emp.isAlsoTeacher);
                          return (
                            <option key={emp.id} value={emp.id}>
                              {emp.nameBn} ({normalizeStaffDesignation(emp.designationBn)})
                              {isTeacherRole ? ' · শিক্ষক' : ' · কর্মচারী'}
                            </option>
                          );
                        })}
                      </select>
                    )}

                    {devPreview.mode === 'student' && previewStudents.length > 0 && (
                      <select
                        aria-label="শিক্ষার্থী নির্বাচন"
                        value={effectiveSession.accountId}
                        onChange={(e) => handleSelectDevPreview('student', e.target.value)}
                        className="w-full sm:w-auto px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 border border-slate-300 sm:min-w-[240px] sm:max-w-[340px]"
                      >
                        {previewStudents.map((std) => {
                          const clsName = classes.find((c) => c.id === std.classId)?.nameBn || std.classId;
                          return (
                            <option key={std.id} value={std.id}>
                              {clsName} · রোল {toBengaliNumber(std.roll)} — {std.nameBn}
                            </option>
                          );
                        })}
                      </select>
                    )}

                    {isPreviewingRole &&
                      (effectiveSession.role === 'student' || effectiveSession.role === 'employee') && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewSimulateLock((prev) =>
                              prev === 'auto'
                                ? alwaysLockDevices
                                  ? 'unlocked'
                                  : 'locked'
                                : prev === 'locked'
                                ? 'unlocked'
                                : 'locked'
                            )
                          }
                          className={`sm:ml-auto px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition ${
                            effectiveIsDeviceLocked
                              ? 'bg-amber-400/20 text-amber-200 border-amber-300/45 hover:bg-amber-400/30'
                              : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                          }`}
                          title="আসল ইউজারের মোবাইলের লক্ড ও আনলক্ড অবস্থা নিরাপদভাবে প্রিভিউ করুন"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>
                            {effectiveIsDeviceLocked ? 'মোবাইল ভিউ: লক্ড (আসল)' : 'মোবাইল ভিউ: আনলক্ড'}
                          </span>
                        </button>
                      )}
                  </div>
                ) : null}
              </>
            )}
          </div>
        )}

        {/* GLOBAL DEVELOPER DATA CONFIRMATION READ-ONLY LOCK BANNER */}
        {isDeveloperConfirmedReadOnly && effectiveSession.role !== 'student' && (
          <div
            data-testid="global-developer-readonly-banner"
            className="no-print mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 flex items-center gap-2.5"
          >
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>ডেভেলপার কর্তৃক সকল মূল তথ্য যাচাই ও চূড়ান্ত নিশ্চিত (Read-Only):</strong>{' '}
              মূল তথ্য সম্পাদনা বন্ধ রয়েছে; প্রিন্ট, পিডিএফ ডাউনলোড, শ্রেণি ডাইরী ও শিক্ষকের ৪-দফা দৈনিক চেকলিস্ট সচল রয়েছে।
            </span>
          </div>
        )}

        {/* Live Staff Arrival/Departure Real-Time Banner on Secondary Official Tabs (Principal & Entrepreneurs) */}
        {effectiveSession.role === 'official' &&
          currentTab !== 'dashboard' &&
          currentTab !== 'executive_overview' &&
          latestStaffConfirmation && (
            <div className="mb-4">
              <LiveStaffConfirmationBanner
                compact
                voiceAutoplayBlocked={staffVoiceAutoplayBlocked}
                onClearBlocked={() => setStaffVoiceAutoplayBlocked(false)}
              />
            </div>
          )}

        {/* Global Multi-Child Live Alert Banner for Teacher/Staff-Guardians or Student Multi-View */}
        {(liveRingingAlert || pendingBlockedAlert) &&
          (effectiveSession.role !== 'student' ? effectiveLinkedChildren.length > 0 : currentTab !== 'dashboard') && (
            <div className="mb-4 bg-slate-900 text-white rounded-2xl p-4 border-2 border-amber-400 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>
                    {liveRingingAlert?.log?.scanPurpose === 'exam_attendance'
                      ? 'সন্তানের পরীক্ষায় উপস্থিতি নিশ্চিতকরণ নোটিফিকেশন'
                      : 'সন্তানের লাইভ স্কুল গেটপাস নোটিফিকেশন'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                  {(pendingBlockedAlert || liveRingingAlert)?.message}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {effectiveSession.role !== 'student' && liveRingingAlert?.log?.studentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveChildId(liveRingingAlert.log.studentId);
                      setCurrentTab('my_children');
                    }}
                    className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl cursor-pointer"
                  >
                    সন্তানের কার্ড দেখুন
                  </button>
                )}
                {isVoiceActivelyPlaying && (
                  <button
                    type="button"
                    onClick={() => {
                      stopBengaliSpeech();
                      dismissLiveRingingAlert();
                    }}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <VolumeX className="w-4 h-4" />
                    <span>ভয়েস থামান ✓</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (pendingBlockedAlert) {
                      replayPendingBlockedSpeech();
                    } else if (liveRingingAlert) {
                      unlockMobileAudioAndSpeech(true);
                      const matchedStd =
                        students.find((s) => s.id === liveRingingAlert.log.studentId) ||
                        activeChildStudentObj ||
                        ({
                          id: effectiveSession.accountId,
                          nameBn:
                            liveRingingAlert.log.studentNameBn || effectiveSession.displayName,
                        } as Student);
                      speakRepeatedGuardianAlert(
                        matchedStd,
                        liveRingingAlert.log.action === 'exit' ? 'exit' : 'entry',
                        schoolInfo.dailySchedule,
                        {
                          repeatCount: 6,
                          delayMs: 0,
                          examDetails: liveRingingAlert.log.examDetails || null,
                        }
                      );
                    }
                  }}
                  className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>ভয়েস শুনুন (নাম ধরে)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopBengaliSpeech();
                    dismissLiveRingingAlert();
                  }}
                  aria-label="বন্ধ করুন"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

        {/* ================= 1. STUDENT & GUARDIAN WORKSPACE ================= */}
        {effectiveSession.role === 'student' && (
          <>
            {effectiveLinkedChildren.length > 1 && (
              <div className="mb-4">
                <div className="bg-white rounded-2xl border border-emerald-200 p-3 sm:p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-950">
                    <Users className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      অভিভাবক পোর্টাল — সংযুক্ত সন্তান ({toBengaliNumber(effectiveLinkedChildren.length)} জন)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {effectiveLinkedChildren.map((child, idx) => {
                      const isSelected = (activeChildId || effectiveSession.accountId) === child.studentId;
                      return (
                        <button
                          key={child.studentId}
                          type="button"
                          onClick={() => setActiveChildId(child.studentId)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                              : 'bg-emerald-50/70 text-emerald-950 border-emerald-200 hover:bg-emerald-100'
                          }`}
                        >
                          <span className="opacity-75">{toBengaliNumber(idx + 1)}.</span>
                          <span>{child.nameBn}</span>
                          <span className={`text-[10px] font-normal ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                            ({child.classNameBn} · রোল {toBengaliNumber(child.roll)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            {currentTab === 'calendar' ? (
              <AcademicCalendarView />
            ) : currentTab === 'notice_board' ? (
              <HonorCrestNoticeTabView canManage={false} />
            ) : currentTab === 'digital_library' ? (
              <DigitalLibraryView
                mode="student"
                defaultClassId={
                  activeChildStudentObj?.classId ||
                  students.find((s) => s.id === effectiveSession.accountId)?.classId
                }
              />
            ) : (
              <DigitalSecurityGatepassView
                initialTab="guardian_portal"
                restrictedMode="student_only"
                forcedStudentId={activeChildId || effectiveSession.accountId}
                fallbackStudent={activeChildStudentObj || null}
                externalLiveRingingAlert={liveRingingAlert}
                onDismissExternalRingingAlert={dismissLiveRingingAlert}
                realtimeTransport={connectionTransport}
                realtimeSyncHealth={syncHealth}
                onForceCheckRealtime={forceCheckNow}
                realtimeDiagnostics={diagnostics}
                onSendDiagnosticPing={sendDiagnosticPing}
                onReconnectRealtime={reconnectRealtime}
                onClearDiagnosticLogs={clearDiagnosticLogs}
                onRoleLogout={isPreviewingRole ? () => handleSelectDevPreview('developer') : handleLogout}
                isDeviceLocked={effectiveIsDeviceLocked}
                onInstallLockedDashboard={isPreviewingRole ? undefined : handleInstallLockedDashboard}
                onAdminUnlockDevice={
                  isPreviewingRole
                    ? async (adminPin: string) => {
                        const cleanPin = normalizeBengaliDigits(adminPin).trim();
                        if (!cleanPin) return false;
                        const serverCheck = await safeFetchJson('/api/auth/verify-office-unlock', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ password: cleanPin }),
                        });
                        const ok = serverCheck.reachable
                          ? Boolean(serverCheck.ok && serverCheck.data?.success)
                          : false;
                        if (ok) {
                          setPreviewSimulateLock('unlocked');
                        }
                        return ok;
                      }
                    : handleAdminUnlockDevice
                }
                onRequestOfficeUnlock={() => setUnlockPromptNonce((n) => n + 1)}
              />
            )}
          </>
        )}

        {/* ================= 2. EMPLOYEE / TEACHER WORKSPACE ================= */}
        {effectiveSession.role === 'employee' && (
          <>
            {isTeacherReadOnlyView && !isDeveloperConfirmedReadOnly && (
              <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 flex items-center gap-2.5">
                <Eye className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>শুধুমাত্র দেখার মোড (Read-Only):</strong> অফিস পিসি থেকে এন্ট্রি করা সকল নম্বর, উপস্থিতি ও তথ্য এখানে সরাসরি দেখতে পারবেন। তবে শিক্ষকের ৪-দফা দৈনিক চেকলিস্ট ও প্রতিদিনের ডাইরী এন্ট্রি সচল রয়েছে।
                </span>
              </div>
            )}
            {currentTab === 'dashboard' && (
              <EmployeeDashboardView
                session={effectiveSession}
                onNavigate={(tab) => setCurrentTab(tab)}
                onOpenClassroomTarget={handleOpenClassroomTarget}
                isDeviceLocked={effectiveIsDeviceLocked}
                onLogout={isPreviewingRole ? () => handleSelectDevPreview('developer') : handleLogout}
                onRequestOfficeUnlock={() => setUnlockPromptNonce((n) => n + 1)}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'attendance' && (
              <AttendanceView
                onNavigateToResults={() => setCurrentTab('marks_entry')}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'marks_entry' && (
              <MarkEntryView
                onNavigate={(tab) => setCurrentTab(tab)}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'final_merit_slip' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <ShieldCheck className="w-8 h-8 text-amber-600 mx-auto" />
                <h3 className="text-base font-serif font-bold text-slate-900">
                  চূড়ান্ত মেধাক্রম ও প্রমোশন পত্র শিক্ষক ড্যাশবোর্ডে সীমাবদ্ধ
                </h3>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  এই টুলটি শুধুমাত্র প্রিন্সিপাল ও প্রশাসনিক পোর্টাল থেকে ব্যবহারযোগ্য।
                </p>
                <button
                  type="button"
                  onClick={() => setCurrentTab('dashboard')}
                  className="px-4 py-2 rounded-lg bg-[#0F1E3D] text-white text-xs font-bold cursor-pointer"
                >
                  ড্যাশবোর্ডে ফিরে যান
                </button>
              </div>
            )}
            {currentTab === 'notice_board_result' && (
              <NoticeBoardResultView
                onBack={() => setCurrentTab('dashboard')}
                reviewerNameBn={effectiveSession.displayName}
                reviewerRole={effectiveSession.role}
                reviewerDesignationBn={effectiveSession.designationBn || effectiveSession.subLabel}
              />
            )}
            {currentTab === 'book_distribution' && (
              <BookDistributionAndRolloverView
                initialTab="book_distribution"
                onBack={() => setCurrentTab('dashboard')}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'student_certificates' && (
              <StudentCertificateGeneratorView
                onBack={() => setCurrentTab('dashboard')}
              />
            )}
            {currentTab === 'classroom_lesson_hub' && (
              <ClassroomLessonMasteryHub
                session={effectiveSession}
                onBack={() => setCurrentTab('dashboard')}
                isPreviewMode={isPreviewingRole}
                initialTab={classroomTarget?.tab || 'books_sprint'}
                initialClassId={classroomTarget?.classId}
                initialSubjectBn={classroomTarget?.subjectBn}
              />
            )}
            {currentTab === 'class_routine' && (
              <ClassRoutineView
                session={effectiveSession}
                onBack={() => setCurrentTab('dashboard')}
                onOpenLessonPlan={() => setCurrentTab('classroom_lesson_hub')}
              />
            )}
            {currentTab === 'session_rollover' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h3 className="text-base sm:text-lg font-serif font-bold text-slate-900">
                  নতুন শিক্ষাবর্ষ চালু (প্রমোশন) সংরক্ষিত
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  এই কার্যক্রমটি শুধুমাত্র প্রিন্সিপাল ও ডেভেলপার ড্যাশবোর্ড থেকে পরিচালনা করা যাবে। কোনো শিক্ষার্থীর প্রমোশন বা রোল সংক্রান্ত সংশোধনী প্রয়োজন হলে রেজাল্ট পাতা থেকে মন্তব্য পাঠান।
                </p>
                <button
                  type="button"
                  onClick={() => setCurrentTab('dashboard')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                >
                  ড্যাশবোর্ডে ফিরে যান
                </button>
              </div>
            )}
            {currentTab === 'employee_scanner' && (() => {
              const empCategory = resolveStaffCategoryKey(
                {
                  categoryKey: effectiveSession.categoryKey,
                  designationBn: effectiveSession.designationBn || effectiveSession.subLabel,
                  role: 'employee',
                },
                effectiveSession.designationBn || effectiveSession.subLabel
              );
              const isGateSupportStaff =
                empCategory === 'office_assistant' ||
                empCategory === 'ayah' ||
                empCategory === 'night_guard';
              if (!isGateSupportStaff && !isDelegatedGateScanner) {
                return (
                  <div className="bg-white rounded-2xl border border-amber-200 p-6 text-center space-y-2 shadow-xs">
                    <h3 className="text-base font-bold text-slate-900">
                      শিক্ষক ও ব্যক্তিগত ড্যাশবোর্ডে গেটপাস স্ক্যানার নিষ্ক্রিয়
                    </h3>
                    <p className="text-xs text-slate-600">
                      নিরাপত্তা নীতির কারণে প্রিন্সিপালের অনুমোদন ছাড়া শিক্ষকের নিজস্ব ড্যাশবোর্ড থেকে আইডি কার্ড স্ক্যান বা হাজিরা দেওয়া বন্ধ রয়েছে। বিদ্যালয়ের গেটে প্রিন্সিপাল বা অনুমোদিত গেট স্ক্যানারের মাধ্যমে হাজিরা সম্পন্ন করুন।
                    </p>
                  </div>
                );
              }
              return (
                <DigitalSecurityGatepassView
                  initialTab="barcode_scanner"
                  restrictedMode="employee_scanner"
                  canScanStaffCards={isDelegatedGateScanner}
                />
              );
            })()}
            {resolveStaffCategoryKey(
              {
                categoryKey: effectiveSession.categoryKey,
                designationBn: effectiveSession.designationBn || effectiveSession.subLabel,
                role: 'employee',
              },
              effectiveSession.designationBn || effectiveSession.subLabel
            ) === 'accountant_clerk' && (
              <>
                {currentTab === 'fees' && (
                  <StudentFeesView onNavigateToTab={(tab) => setCurrentTab(tab)} />
                )}
                {currentTab === 'daily_report' && (
                  <DailyFeeReportView onNavigate={(tab) => setCurrentTab(tab)} />
                )}
                {currentTab === 'defaulters' && (
                  <DefaulterListView
                    onNavigate={(tab) => setCurrentTab(tab)}
                    onOpenStudentHistory={() => setCurrentTab('fees')}
                  />
                )}
              </>
            )}
            {currentTab === 'syllabus' && <SyllabusView readOnly={isCoreEditReadOnly} />}
            {currentTab === 'question_papers' && (
              <QuestionPaperGenerator readOnly={isCoreEditReadOnly} />
            )}
            {currentTab === 'notes' && <NotesView readOnly={false} />}
            {currentTab === 'digital_library' && (
              <DigitalLibraryView
                mode="manage"
                uploaderName={effectiveSession.displayName}
                uploaderRole="employee"
              />
            )}
            {currentTab === 'invite_links' && (() => {
              const empCategory = resolveStaffCategoryKey(
                {
                  categoryKey: effectiveSession.categoryKey,
                  designationBn: effectiveSession.designationBn || effectiveSession.subLabel,
                  role: 'employee',
                },
                effectiveSession.designationBn || effectiveSession.subLabel
              );
              const isAllowedTeacher =
                empCategory === 'teacher' || Boolean(effectiveSession.isAlsoTeacher);
              if (!isAllowedTeacher) {
                return (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                    <h3 className="text-base font-serif font-bold text-slate-900">
                      এই সুবিধাটি শুধুমাত্র শিক্ষক ও অফিসিয়াল ড্যাশবোর্ডের জন্য
                    </h3>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('dashboard')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                    >
                      ড্যাশবোর্ডে ফিরে যান
                    </button>
                  </div>
                );
              }
              return <InviteLinkManager studentGuardianOnly session={effectiveSession} />;
            })()}
            {currentTab === 'party_badge' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h3 className="text-base sm:text-lg font-serif font-bold text-slate-900">
                  ব্যাজ মেকার শুধুমাত্র ডেভেলপার ড্যাশবোর্ডে সংরক্ষিত
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                  নিরাপত্তা ও কেন্দ্রীয় প্রিন্ট ব্যবস্থাপনার কারণে ব্যাজ মেকার টুলটি শিক্ষক বা কর্মচারী ড্যাশবোর্ডে প্রদর্শিত হয় না। ব্যাজ প্রয়োজন হলে ডেভেলপারের সাথে যোগাযোগ করুন।
                </p>
                <button
                  type="button"
                  onClick={() => setCurrentTab('dashboard')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                >
                  ড্যাশবোর্ডে ফিরে যান
                </button>
              </div>
            )}
            {currentTab === 'calendar' && <AcademicCalendarView />}
            {currentTab === 'notice_board' && <HonorCrestNoticeTabView canManage={false} />}
            {currentTab === 'my_children' && effectiveLinkedChildren.length > 0 && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-teal-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-teal-950">
                    <Users className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>
                      আমার সন্তান (অভিভাবক পোর্টাল — {toBengaliNumber(effectiveLinkedChildren.length)} জন)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {effectiveLinkedChildren.map((child, idx) => {
                      const isSelected =
                        (activeChildId || effectiveLinkedChildren[0]?.studentId) === child.studentId;
                      return (
                        <button
                          key={child.studentId}
                          type="button"
                          onClick={() => setActiveChildId(child.studentId)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-teal-800 text-white border-teal-800 shadow-xs'
                              : 'bg-teal-50/70 text-teal-950 border-teal-200 hover:bg-teal-100'
                          }`}
                        >
                          <span className="opacity-75">{toBengaliNumber(idx + 1)}.</span>
                          <span>{child.nameBn}</span>
                          <span className={`text-[10px] font-normal ${isSelected ? 'text-teal-200' : 'text-teal-700'}`}>
                            ({child.classNameBn} · রোল {toBengaliNumber(child.roll)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <DigitalSecurityGatepassView
                  initialTab="guardian_portal"
                  restrictedMode="student_only"
                  forcedStudentId={activeChildId || effectiveLinkedChildren[0]?.studentId}
                  skipLocalPairing
                  externalLiveRingingAlert={liveRingingAlert}
                  onDismissExternalRingingAlert={dismissLiveRingingAlert}
                  realtimeTransport={connectionTransport}
                  realtimeSyncHealth={syncHealth}
                  onForceCheckRealtime={forceCheckNow}
                  realtimeDiagnostics={diagnostics}
                  onSendDiagnosticPing={sendDiagnosticPing}
                  onReconnectRealtime={reconnectRealtime}
                  onClearDiagnosticLogs={clearDiagnosticLogs}
                />
              </div>
            )}
          </>
        )}

        {/* ================= 3. OFFICIAL EXECUTIVE WORKSPACE ================= */}
        {effectiveSession.role === 'official' && (
          <>
            {currentTab === 'dashboard' &&
              (effectiveIsExpatInvestor ? (
                <ExpatEntrepreneurView
                  session={effectiveSession}
                  onNavigate={(tab) => setCurrentTab(tab)}
                  linkedChildrenCount={effectiveLinkedChildren.length}
                  staffVoiceAutoplayBlocked={staffVoiceAutoplayBlocked}
                  onClearStaffVoiceBlocked={() => setStaffVoiceAutoplayBlocked(false)}
                />
              ) : isDeveloperOfficial ? (
                <DashboardView
                  onNavigate={(tab) => setCurrentTab(tab)}
                  onOpenClassroomTarget={handleOpenClassroomTarget}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                  onSelectPreview={isTrueDeveloper ? handleSelectDevPreview : undefined}
                  reviewerNameBn={
                    effectiveSession.displayName
                      ? `${effectiveSession.displayName}${
                          effectiveSession.designationBn ? ` (${effectiveSession.designationBn})` : ''
                        }`
                      : 'ডেভেলপার'
                  }
                />
              ) : (
                <OfficialExecutiveDashboard
                  session={effectiveSession}
                  onNavigate={(tab) => setCurrentTab(tab)}
                  onOpenClassroomTarget={handleOpenClassroomTarget}
                  isAlsoTeacher={effectiveIsAlsoTeacher}
                  linkedChildrenCount={effectiveLinkedChildren.length}
                  staffVoiceAutoplayBlocked={staffVoiceAutoplayBlocked}
                  onClearStaffVoiceBlocked={() => setStaffVoiceAutoplayBlocked(false)}
                />
              ))}
            {currentTab === 'executive_overview' && (
              <OfficialExecutiveDashboard
                session={effectiveSession}
                onNavigate={(tab) => setCurrentTab(tab)}
                onOpenClassroomTarget={handleOpenClassroomTarget}
                isAlsoTeacher={effectiveIsAlsoTeacher}
                linkedChildrenCount={effectiveLinkedChildren.length}
                staffVoiceAutoplayBlocked={staffVoiceAutoplayBlocked}
                onClearStaffVoiceBlocked={() => setStaffVoiceAutoplayBlocked(false)}
              />
            )}
            {currentTab === 'invite_links' && <InviteLinkManager session={effectiveSession} />}
            {currentTab === 'my_dashboard' && (
              <CategoryStaffDashboardView
                session={effectiveSession}
                onNavigate={(tab) => setCurrentTab(tab)}
                onOpenClassroomTarget={handleOpenClassroomTarget}
              />
            )}
            {currentTab === 'my_children' && effectiveLinkedChildren.length > 0 && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-indigo-950">
                    <Users className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span>
                      আমার সন্তান (অভিভাবক পোর্টাল — {toBengaliNumber(effectiveLinkedChildren.length)} জন)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {effectiveLinkedChildren.map((child, idx) => {
                      const isSelected =
                        (activeChildId || effectiveLinkedChildren[0]?.studentId) === child.studentId;
                      return (
                        <button
                          key={child.studentId}
                          type="button"
                          onClick={() => setActiveChildId(child.studentId)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-[#0F1E3D] text-white border-[#0F1E3D] shadow-xs'
                              : 'bg-indigo-50/70 text-indigo-950 border-indigo-200 hover:bg-indigo-100'
                          }`}
                        >
                          <span className="opacity-75">{toBengaliNumber(idx + 1)}.</span>
                          <span>{child.nameBn}</span>
                          <span className={`text-[10px] font-normal ${isSelected ? 'text-amber-200' : 'text-indigo-700'}`}>
                            ({child.classNameBn} · রোল {toBengaliNumber(child.roll)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <DigitalSecurityGatepassView
                  initialTab="guardian_portal"
                  restrictedMode="student_only"
                  forcedStudentId={activeChildId || effectiveLinkedChildren[0]?.studentId}
                  skipLocalPairing
                  externalLiveRingingAlert={liveRingingAlert}
                  onDismissExternalRingingAlert={dismissLiveRingingAlert}
                  realtimeTransport={connectionTransport}
                  realtimeSyncHealth={syncHealth}
                  onForceCheckRealtime={forceCheckNow}
                  realtimeDiagnostics={diagnostics}
                  onSendDiagnosticPing={sendDiagnosticPing}
                  onReconnectRealtime={reconnectRealtime}
                  onClearDiagnosticLogs={clearDiagnosticLogs}
                />
              </div>
            )}
            {currentTab === 'staff_management' && (
              <StaffManagementView
                canApproveLeaves={isEffectivePrincipal}
                canViewAllSalaries={isEffectivePrincipal || isDeveloperOfficial}
                canEditSalaries={isEffectivePrincipal || isDeveloperOfficial}
              />
            )}
            {currentTab === 'staff_profiles' && (
              <StaffProfileDirectoryView
                canEditAllProfiles={!effectiveIsExpatInvestor}
                canIssueCertificates={isEffectivePrincipal || isDeveloperOfficial}
                onNavigate={(tab) => setCurrentTab(tab)}
              />
            )}
            {currentTab === 'subjects' && (
              <SubjectManagementView onNavigate={(tab) => setCurrentTab(tab)} />
            )}
            {currentTab === 'marks_entry' && (
              <MarkEntryView
                onNavigate={(tab) => setCurrentTab(tab)}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'results' && (
              <ResultsView
                isPrincipal={isEffectivePrincipal}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'final_merit_slip' && (
              <FinalMeritSlipView
                isPrincipal={isEffectivePrincipal}
                readOnly={isCoreEditReadOnly}
                reviewerNameBn={effectiveSession.displayName}
                reviewerRole={effectiveSession.role}
                reviewerDesignationBn={effectiveSession.designationBn || effectiveSession.subLabel}
              />
            )}
            {currentTab === 'notice_board_result' && (
              <NoticeBoardResultView
                onBack={() => setCurrentTab('dashboard')}
                reviewerNameBn={effectiveSession.displayName}
                reviewerRole={effectiveSession.role}
                reviewerDesignationBn={effectiveSession.designationBn || effectiveSession.subLabel}
              />
            )}
            {currentTab === 'book_distribution' && (
              <BookDistributionAndRolloverView
                initialTab="book_distribution"
                onBack={() => setCurrentTab('dashboard')}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'student_certificates' && (
              <StudentCertificateGeneratorView
                onBack={() => setCurrentTab('dashboard')}
              />
            )}
            {currentTab === 'classroom_lesson_hub' && (
              <ClassroomLessonMasteryHub
                session={effectiveSession}
                onBack={() => setCurrentTab('dashboard')}
                isPreviewMode={isPreviewingRole}
                initialTab={classroomTarget?.tab || 'books_sprint'}
                initialClassId={classroomTarget?.classId}
                initialSubjectBn={classroomTarget?.subjectBn}
              />
            )}
            {currentTab === 'class_routine' && (
              <ClassRoutineView
                session={effectiveSession}
                onBack={() => setCurrentTab('dashboard')}
                onOpenLessonPlan={() => setCurrentTab('classroom_lesson_hub')}
              />
            )}
            {currentTab === 'session_rollover' && (
              <BookDistributionAndRolloverView
                initialTab="session_rollover"
                onBack={() => setCurrentTab('dashboard')}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'admit_card' && <AdmitCardView />}
            {currentTab === 'seat_plan' && <SeatPlanView />}
            {currentTab === 'party_badge' &&
              (isDeveloperOfficial ? (
                <ClassPartyBadgeView readOnly={isCoreEditReadOnly} />
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <h3 className="text-base sm:text-lg font-serif font-bold text-slate-900">
                    ব্যাজ মেকার শুধুমাত্র ডেভেলপার ড্যাশবোর্ডে সংরক্ষিত
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                    কেন্দ্রীয় প্রিন্ট ব্যবস্থাপনার কারণে ব্যাজ মেকার টুলটি শুধুমাত্র ডেভেলপার ড্যাশবোর্ড থেকে ব্যবহার করা যাবে।
                  </p>
                  <button
                    type="button"
                    onClick={() => setCurrentTab('dashboard')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                  >
                    ড্যাশবোর্ডে ফিরে যান
                  </button>
                </div>
              ))}
            {currentTab === 'digital_security' && (
              <DigitalSecurityGatepassView
                canScanStaffCards={
                  isEffectivePrincipal || isDeveloperOfficial || isDelegatedGateScanner
                }
              />
            )}
            {currentTab === 'student_id_cards' && (
              <DigitalSecurityGatepassView
                initialTab="idcard_generator"
                canScanStaffCards={
                  isEffectivePrincipal || isDeveloperOfficial || isDelegatedGateScanner
                }
              />
            )}
            {currentTab === 'qr_scanner' && (
              <DigitalSecurityGatepassView
                initialTab="barcode_scanner"
                canScanStaffCards={
                  isEffectivePrincipal || isDeveloperOfficial || isDelegatedGateScanner
                }
              />
            )}
            {currentTab === 'student_portal' && (
              <DigitalSecurityGatepassView initialTab="guardian_portal" />
            )}
            {currentTab === 'tabulation' && (
              <TabulationSheet
                isPrincipal={isEffectivePrincipal}
                onNavigate={(tab) => setCurrentTab(tab)}
              />
            )}
            {currentTab === 'fees' && (
              <StudentFeesView onNavigateToTab={(tab) => setCurrentTab(tab)} />
            )}
            {currentTab === 'daily_report' && (
              <DailyFeeReportView onNavigate={(tab) => setCurrentTab(tab)} />
            )}
            {currentTab === 'defaulters' && (
              <DefaulterListView
                onNavigate={(tab) => setCurrentTab(tab)}
                onOpenStudentHistory={() => setCurrentTab('fees')}
              />
            )}
            {currentTab === 'attendance' && (
              <AttendanceView
                onNavigateToResults={() => setCurrentTab('results')}
                readOnly={isCoreEditReadOnly}
              />
            )}
            {currentTab === 'calendar' && <AcademicCalendarView />}
            {currentTab === 'notice_board' && (
              <HonorCrestNoticeTabView
                canManage={isDeveloperOfficial || isEffectivePrincipal}
              />
            )}
            {currentTab === 'sms' && <SMSNotificationView />}
            {currentTab === 'students' && (
              <StudentManagement canModifyStudents={isDeveloperOfficial} />
            )}
            {currentTab === 'bulk_upload' &&
              (isDeveloperOfficial ? (
                <BulkStudentRegistration onSuccessNavigate={() => setCurrentTab('students')} />
              ) : (
                <StudentManagement canModifyStudents={false} />
              ))}
            {currentTab === 'syllabus' && <SyllabusView readOnly={isCoreEditReadOnly} />}
            {currentTab === 'question_papers' && (
              <QuestionPaperGenerator readOnly={isCoreEditReadOnly} />
            )}
            {currentTab === 'notes' && <NotesView readOnly={false} />}
            {currentTab === 'digital_library' && (
              <DigitalLibraryView
                mode="manage"
                uploaderName={effectiveSession.displayName}
                uploaderRole="official"
              />
            )}
          </>
        )}
      </main>

      {/* Settings & Backup Modal (Official Admin Only) */}
      {effectiveSession.role === 'official' && (
        <BackupSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          isDeveloper={isDeveloperOfficial}
        />
      )}

      {/* Responsive Footer */}
      <footer className="no-print bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 space-y-1">
          <p className="font-bold text-slate-700 font-serif">
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </p>
          <p>{schoolInfo.address} | হটলাইন: {schoolInfo.phone}</p>
          <p className="text-[11px] text-slate-400 pt-1">
            ডিজিটাল রেজাল্ট প্রসেসিং ও স্কুল ম্যানেজমেন্ট সিস্টেম • ডেস্কটপ ও স্মার্টফোন কম্প্যাটিবল
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const isStandalonePrint =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'print_vouchers';

  return (
    <AppErrorBoundary>
      <SchoolProvider>
        {isStandalonePrint ? <StandaloneVoucherPrintView /> : <MainContent />}
      </SchoolProvider>
    </AppErrorBoundary>
  );
}

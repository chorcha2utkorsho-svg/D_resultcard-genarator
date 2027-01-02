import React, { useEffect, useMemo, useState } from 'react';
import { isFirestoreWriteQuotaExhausted } from '../firebase';
import { subscribeStudentDreamGallery } from '../services/firestoreSyncService';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Award,
  BellRing,
  BookOpen,
  Calendar,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  Copy,
  CreditCard,
  Edit3,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  KeyRound,
  Library,
  Lock,
  LogOut,
  Map as MapIcon,
  Maximize2,
  MessageSquare,
  PenTool,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  User,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useSchool } from '../context/SchoolContext';
import { SchoolSocialLinks } from './SchoolSocialLinks';
import {
  CalculatedStudentResult,
  DreamGalleryPhoto,
  ExamAttendanceScanDetails,
  SecurityGatepassLog,
  Student,
  StudentAchievement,
  StudentFuturePlan,
  StudentMilestone,
} from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  formatBengaliDate,
  formatGpa,
  toBengaliNumber,
  toBengaliOrdinal,
  toBengaliRoll,
} from '../utils/bengali';
import { compressImageBase64 } from '../utils/imageCompressor';
import { StudentIDCardSlip } from './StudentIDCardSlip';
import { PWAInstallButton } from './PWAInstallButton';
import { HowToInstallModal } from './HowToInstallModal';
import { EcheDanaGallery } from './EcheDanaGallery';
import { MonerBariView } from './MonerBariView';
import { TimeManagementView } from './TimeManagementView';
import { ExamCountdownWidget } from './ExamCountdownWidget';
import { StudentBadgesPanel } from './StudentBadgesPanel';
import { AcademicMilestoneRoadmap } from './AcademicMilestoneRoadmap';
import { DigitalLibraryView } from './DigitalLibraryView';
import { HonorCrestNoticeBoardCard } from './HonorCrestNoticeBoardCard';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import {
  SCALE_AXIS_META,
  SCALE_LEVEL_LABELS,
  TARGET_AREA_META,
  computeStudentCumulativeStats,
} from '../utils/studentDevelopment';
import {
  applyStudentPassportAppIcon,
  getShortStudentAppName,
} from '../utils/studentAppIcon';
import {
  computeClassFinalMeritSummaries,
  formatSlipMarkDisplay,
} from '../utils/finalMeritSlip';
import { isValidStaffImageRef } from '../utils/staffProfile';
import { SignaturePadField } from './SignaturePadField';
import {
  getGuardianAudioStatus,
  getSharedAudioContext,
  GuardianAudioHardwareStatus,
  isMobileAudioUnlocked,
  PendingBlockedSpeechAlert,
  replayPendingBlockedSpeech,
  requestGuardianNotificationPermission,
  setGuardianLiveWatchActive,
  stopBengaliSpeech,
  subscribeGuardianAudioStatus,
  subscribeMobileAudioUnlock,
  subscribePendingBlockedSpeech,
  subscribeSpeechPlayback,
  unlockMobileAudioAndSpeech,
} from '../utils/gatepassAudio';
import {
  GatepassRealtimeDiagnostics,
  RealtimeSyncHealth,
  RealtimeTransportMode,
} from '../hooks/useGatepassRealtime';

interface StudentPersonalDashboardProps {
  student: Student;
  portalId: string;
  latestChildAlarm: SecurityGatepassLog | null;
  guardianChildLogs: SecurityGatepassLog[];
  guardianAudioEnabled: boolean;
  setGuardianAudioEnabled: (val: boolean) => void;
  guardianAudioTested: boolean;
  isGuardianAlarmRinging: boolean;
  externalLiveRingingAlert?: { log: SecurityGatepassLog; message: string } | null;
  onDismissExternalRingingAlert?: () => void;
  realtimeTransport?: RealtimeTransportMode;
  realtimeSyncHealth?: RealtimeSyncHealth;
  onForceCheckRealtime?: () => Promise<{ foundCount: number; latestLog: SecurityGatepassLog | null }>;
  realtimeDiagnostics?: GatepassRealtimeDiagnostics;
  onSendDiagnosticPing?: () => Promise<number | null>;
  onReconnectRealtime?: () => void;
  onClearDiagnosticLogs?: () => void;
  onWakeAudio?: () => Promise<void> | void;
  wakeAudioFeedback?: 'idle' | 'waking' | 'awake';
  isSpeechStreamActive?: boolean;
  ackSuccessFeedback: string | null;
  isSubmittingAck: boolean;
  guardianReplyText: string;
  setGuardianReplyText: (val: string) => void;
  onTestAudio: (playDemo?: boolean) => void;
  onStopAudio?: () => void;
  onReplayAlarm: (log: SecurityGatepassLog) => void;
  onAcknowledgeAlarm: (log: SecurityGatepassLog, customText?: string) => void;
  buildGuardianVoiceMessage: (
    student: Student,
    action: 'entry' | 'exit',
    examDetails?: ExamAttendanceScanDetails | null,
    gatepassMeta?: import('../types').GatepassEventMeta | null
  ) => string;
  onLogout: () => void;
  isDeviceLocked?: boolean;
  onInstallLockedDashboard?: () => Promise<void> | void;
  onRequestOfficeUnlock?: () => void;
}

const CAREER_SUGGESTIONS = [
  'চিকিৎসক (ডাক্তার)',
  'প্রকৌশলী (ইঞ্জিনিয়ার)',
  'সফটওয়্যার নির্মাতা ও বিজ্ঞানী',
  'আদর্শ শিক্ষক ও গবেষক',
  'বিসিএস ক্যাডার ও প্রশাসক',
  'হাফেজে কুরআন ও ইসলামিক স্কলার',
  'বৈমানিক (পাইলট)',
  'ব্যবসায়ী ও উদ্যোক্তা',
];

const MILESTONE_CATEGORIES: { id: StudentMilestone['category']; label: string }[] = [
  { id: 'academic', label: 'পড়াশোনা ও পরীক্ষা' },
  { id: 'character', label: 'চরিত্র ও নৈতিকতা' },
  { id: 'skill', label: 'দক্ষতা ও প্রযুক্তি' },
  { id: 'sports', label: 'ক্রীড়া ও সহ-শিক্ষা' },
  { id: 'other', label: 'অন্যান্য লক্ষ্য' },
];

const ACHIEVEMENT_CATEGORIES: { id: StudentAchievement['category']; label: string }[] = [
  { id: 'academic', label: 'একাডেমিক সাফল্য' },
  { id: 'sports', label: 'ক্রীড়া ও প্রতিযোগিতা' },
  { id: 'cultural', label: 'সাহিত্য ও সংস্কৃতি' },
  { id: 'character', label: 'নৈতিকতা ও শৃঙ্খলা' },
  { id: 'memory', label: 'বিদ্যালয়ের স্মরণীয় দিন' },
];

export const StudentPersonalDashboard: React.FC<StudentPersonalDashboardProps> = ({
  student,
  portalId,
  latestChildAlarm,
  guardianChildLogs,
  guardianAudioEnabled,
  setGuardianAudioEnabled,
  guardianAudioTested,
  isGuardianAlarmRinging,
  externalLiveRingingAlert,
  onDismissExternalRingingAlert,
  realtimeSyncHealth,
  onForceCheckRealtime,
  realtimeDiagnostics,
  onReconnectRealtime,
  onWakeAudio,
  wakeAudioFeedback = 'idle',
  isSpeechStreamActive = false,
  ackSuccessFeedback,
  isSubmittingAck,
  guardianReplyText,
  setGuardianReplyText,
  onTestAudio,
  onStopAudio,
  onReplayAlarm,
  onAcknowledgeAlarm,
  buildGuardianVoiceMessage,
  onLogout,
  isDeviceLocked = false,
  onInstallLockedDashboard,
  onRequestOfficeUnlock,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    examTerms,
    selectedYear,
    getCalculatedResultsForClass,
    calculateStudentAttendanceMetrics,
    getStudentDueSummary,
    updateStudent,
    finalMeritSlips,
    submitGuardianFinalMeritComment,
    syllabi,
    calendarEvents,
    libraryMaterials,
    attendanceRecords,
    handwritingAssessments,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    dailyDiaries,
    cloudUser,
    cloudSyncError,
    cloudUnauthorizedDomain,
    cloudConnectionStatus,
    cloudGuardianBindingState,
    connectCloudSync,
    reconnectCloudSync,
    registerGuardianCloudSubscription,
    pullLatestCloudDailyDiaries,
    pullLatestCloudStudentDailyTrackers,
  } = useSchool();
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [cloudDreamGallery, setCloudDreamGallery] = useState<DreamGalleryPhoto[] | null>(null);
  const [heroAvatarFailed, setHeroAvatarFailed] = useState(false);

  useEffect(() => {
    setHeroAvatarFailed(false);
  }, [student?.avatarUrl, student?.id]);

  useEffect(() => {
    setCloudDreamGallery(null);
    if (!cloudUser?.emailVerified || !student?.id) return;
    const unsub = subscribeStudentDreamGallery(
      student.id,
      cloudUser,
      (photos) => {
        setCloudDreamGallery(photos);
      },
      () => {
        // Non-fatal: keep local dreamGallery if cloud read is unavailable
      }
    );
    return () => {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [cloudUser?.uid, cloudUser?.emailVerified, student?.id]);

  const studentWithCloudDream = useMemo<Student>(() => {
    if (!cloudDreamGallery) return student;
    const mergedMap = new Map<string, DreamGalleryPhoto>();
    for (const item of [...cloudDreamGallery, ...(student.dreamGallery || [])]) {
      if (item?.id && item?.imageUrl && !mergedMap.has(item.id)) {
        mergedMap.set(item.id, item);
      }
    }
    const mergedList = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    return { ...student, dreamGallery: mergedList };
  }, [student, cloudDreamGallery]);

  useEffect(() => {
    if (cloudUser?.emailVerified && student?.id) {
      void registerGuardianCloudSubscription(student);
      void pullLatestCloudStudentDailyTrackers(cloudUser);
      void pullLatestCloudDailyDiaries(cloudUser, student.classId);
    }
  }, [
    cloudUser?.uid,
    cloudUser?.emailVerified,
    student?.id,
    student?.classId,
    registerGuardianCloudSubscription,
    pullLatestCloudStudentDailyTrackers,
    pullLatestCloudDailyDiaries,
  ]);

  useEffect(() => {
    if (
      !cloudUser?.emailVerified ||
      !student?.id ||
      (cloudGuardianBindingState.status !== 'needs_official_init' &&
        cloudGuardianBindingState.status !== 'error') ||
      isFirestoreWriteQuotaExhausted()
    ) {
      return;
    }
    let cancelled = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled || isFirestoreWriteQuotaExhausted()) return;
      const delays = [8000, 15000, 30000];
      const delay = delays[Math.min(attempt, delays.length - 1)];
      attempt += 1;
      timer = setTimeout(() => {
        if (cancelled || isFirestoreWriteQuotaExhausted()) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          scheduleNext();
          return;
        }
        void registerGuardianCloudSubscription(student).finally(() => {
          scheduleNext();
        });
      }, delay);
    };

    const retryNow = () => {
      if (cancelled || isFirestoreWriteQuotaExhausted()) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      attempt = 0;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      void registerGuardianCloudSubscription(student).finally(() => {
        scheduleNext();
      });
    };

    scheduleNext();
    window.addEventListener('online', retryNow);
    window.addEventListener('focus', retryNow);
    document.addEventListener('visibilitychange', retryNow);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('online', retryNow);
      window.removeEventListener('focus', retryNow);
      document.removeEventListener('visibilitychange', retryNow);
    };
  }, [
    cloudUser?.uid,
    cloudUser?.emailVerified,
    student?.id,
    cloudGuardianBindingState.status,
    registerGuardianCloudSubscription,
  ]);

  useEffect(() => {
    if (!cloudUser?.emailVerified || !student?.id) return;
    const heartbeatTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (isFirestoreWriteQuotaExhausted()) return;
      if (cloudGuardianBindingState.status !== 'bound') {
        void registerGuardianCloudSubscription(student);
      }
    }, 60000);
    return () => clearInterval(heartbeatTimer);
  }, [
    cloudUser?.uid,
    cloudUser?.emailVerified,
    student?.id,
    cloudGuardianBindingState.status,
    registerGuardianCloudSubscription,
  ]);

  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    chromeIntentUrl,
    install,
  } = usePWAInstall();

  const [mobileAudioUnlocked, setMobileAudioUnlocked] = useState<boolean>(() => isMobileAudioUnlocked());
  const [audioHardwareStatus, setAudioHardwareStatus] = useState<GuardianAudioHardwareStatus>(() =>
    getGuardianAudioStatus()
  );
  const [isVoiceCurrentlyPlaying, setIsVoiceCurrentlyPlaying] = useState<boolean>(false);
  const [pendingBlockedAlert, setPendingBlockedAlert] = useState<PendingBlockedSpeechAlert | null>(null);
  const [isManualChecking, setIsManualChecking] = useState<boolean>(false);
  const [manualCheckStatus, setManualCheckStatus] = useState<string | null>(null);
  const [showCompactSupportDrawer, setShowCompactSupportDrawer] = useState<boolean>(false);

  const handleManualForceCheck = async () => {
    unlockMobileAudioAndSpeech(true);
    if (guardianAudioEnabled) {
      setGuardianLiveWatchActive(true);
    }
    if (cloudUser?.emailVerified && student?.id) {
      void registerGuardianCloudSubscription(student);
    }
    if (!onForceCheckRealtime) return;
    setIsManualChecking(true);
    setManualCheckStatus(null);
    try {
      const prevLatestId = latestChildAlarm?.id || '';
      const result = await onForceCheckRealtime();
      if (result.latestLog && result.latestLog.id !== prevLatestId) {
        setManualCheckStatus('✓ নতুন গেটপাস বার্তা পাওয়া গেছে!');
      } else {
        setManualCheckStatus('✓ সর্বশেষ তথ্য হালনাগাদ হয়েছে');
      }
      setTimeout(() => setManualCheckStatus(null), 4000);
    } finally {
      setIsManualChecking(false);
    }
  };

  useEffect(() => {
    getSharedAudioContext();
    setAudioHardwareStatus(getGuardianAudioStatus());
    const unsubUnlock = subscribeMobileAudioUnlock(setMobileAudioUnlocked);
    const unsubHw = subscribeGuardianAudioStatus(setAudioHardwareStatus);
    const unsubPending = subscribePendingBlockedSpeech(setPendingBlockedAlert);
    const unsubSpeech = subscribeSpeechPlayback(setIsVoiceCurrentlyPlaying);
    return () => {
      unsubUnlock();
      unsubHw();
      unsubPending();
      unsubSpeech();
    };
  }, []);

  const [testAudioStatusNote, setTestAudioStatusNote] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const isHardwareAudioTrulyActive =
    guardianAudioEnabled &&
    (guardianAudioTested || mobileAudioUnlocked) &&
    audioHardwareStatus.audioContextState === 'running';

  const isCloudSignedIn = Boolean(cloudUser?.emailVerified);
  const isCloudQuotaCooldown = isCloudSignedIn && isFirestoreWriteQuotaExhausted();
  const isCloudNeedsOfficialInit =
    isCloudSignedIn && cloudGuardianBindingState.status === 'needs_official_init';
  const isCloudBindingError =
    isCloudSignedIn && cloudGuardianBindingState.status === 'error';
  const isCloudReconnecting =
    isCloudSignedIn &&
    !isCloudQuotaCooldown &&
    (cloudConnectionStatus === 'reconnecting' || cloudConnectionStatus === 'error');
  const isCloudActive =
    isCloudSignedIn &&
    !isCloudNeedsOfficialInit &&
    (!isCloudBindingError || isCloudQuotaCooldown) &&
    !isCloudReconnecting;

  const isServerSyncConnected =
    realtimeSyncHealth === 'verified_ws' ||
    realtimeSyncHealth === 'verified_sse' ||
    realtimeSyncHealth === 'verified_polling';

  const isServerBlockedOrMissing =
    realtimeSyncHealth === 'static_host' ||
    realtimeSyncHealth === 'auth_redirect' ||
    realtimeSyncHealth === 'unreachable';

  const handleRefreshServerSession = () => {
    if (typeof window === 'undefined') return;
    const currentPath = `${window.location.pathname || '/'}${window.location.search || ''}`;
    window.location.assign(`/api/security/refresh-session?redirect=${encodeURIComponent(currentPath)}`);
  };

  const handleTestNameVoiceClick = () => {
    onTestAudio(true);
    setTestAudioStatusNote({
      ok: true,
      text: `🔊 "${student.nameBn}"-এর নাম ধরে বাংলা ভয়েস মেসেজ টেস্ট চলছে...`,
    });
    setTimeout(() => {
      setTestAudioStatusNote(null);
    }, 5500);
  };

  const [dashboardSection, setDashboardSection] = useState<
    | 'overview'
    | 'digital_library'
    | 'academic_roadmap'
    | 'moner_bari'
    | 'icche_dana'
    | 'time_management'
    | 'future_plan'
    | 'achievements'
    | 'notice_board'
    | 'id_and_contact'
  >('overview');

  const classLibraryCount = useMemo(
    () => libraryMaterials.filter((m) => m.classId === 'all' || m.classId === student.classId).length,
    [libraryMaterials, student.classId]
  );

  const classObj = useMemo(
    () => classes.find((c) => c.id === student.classId),
    [classes, student.classId]
  );
  const classNameBn = classObj?.nameBn || 'শ্রেণি';

  // Admin/Developer Permission Gating for Exam Results on Guardian Roadmap
  const isRoadmapResultsEnabled = Boolean(schoolInfo.guardianRoadmapResultsEnabled);
  const allowedRoadmapExamIds = useMemo(
    () =>
      Array.isArray(schoolInfo.guardianRoadmapAllowedExamIds)
        ? schoolInfo.guardianRoadmapAllowedExamIds
        : [],
    [schoolInfo.guardianRoadmapAllowedExamIds]
  );
  const permittedExamTerms = useMemo(
    () =>
      isRoadmapResultsEnabled
        ? examTerms.filter((t) => allowedRoadmapExamIds.includes(t.id))
        : [],
    [isRoadmapResultsEnabled, examTerms, allowedRoadmapExamIds]
  );

  // Academic Progress across terms
  const [selectedTermId, setSelectedTermId] = useState<string>(
    examTerms.find((t) => t.id === 'term_2')?.id || examTerms[0]?.id || 'term_2'
  );

  useEffect(() => {
    if (
      isRoadmapResultsEnabled &&
      permittedExamTerms.length > 0 &&
      !allowedRoadmapExamIds.includes(selectedTermId)
    ) {
      setSelectedTermId(permittedExamTerms[0].id);
    }
  }, [isRoadmapResultsEnabled, permittedExamTerms, allowedRoadmapExamIds, selectedTermId]);

  const isSelectedTermPermitted =
    isRoadmapResultsEnabled && allowedRoadmapExamIds.includes(selectedTermId);
  const isFinalMeritPermitted =
    isRoadmapResultsEnabled && allowedRoadmapExamIds.includes('final_merit');

  const termResult = useMemo(() => {
    const classResults = getCalculatedResultsForClass(
      student.classId,
      student.section || '',
      selectedTermId,
      student.academicYear || selectedYear || '২০২৬'
    );
    const exact = classResults.find((r) => r.student.id === student.id);
    if (exact) return exact;
    const allSecResults = getCalculatedResultsForClass(
      student.classId,
      '',
      selectedTermId,
      student.academicYear || selectedYear || '২০২৬'
    );
    return allSecResults.find((r) => r.student.id === student.id) || null;
  }, [getCalculatedResultsForClass, student, selectedTermId, selectedYear]);

  const hasEnteredMarks = useMemo(
    () =>
      Boolean(
        termResult &&
          (termResult.hasAnyMarks || termResult.subjectRows.some((r) => r.totalObtained !== null))
      ),
    [termResult]
  );

  const visibleSelectedTermResult = isSelectedTermPermitted ? termResult : null;
  const hasVisibleEnteredMarks = isSelectedTermPermitted && hasEnteredMarks;

  const allTermResults = useMemo(() => {
    return examTerms
      .map((term) => {
        const classRes = getCalculatedResultsForClass(
          student.classId,
          student.section || '',
          term.id,
          student.academicYear || selectedYear || '২০২৬'
        );
        let found = classRes.find((r) => r.student.id === student.id) || null;
        if (!found) {
          const allSec = getCalculatedResultsForClass(
            student.classId,
            '',
            term.id,
            student.academicYear || selectedYear || '২০২৬'
          );
          found = allSec.find((r) => r.student.id === student.id) || null;
        }
        const hasMarks = Boolean(
          found &&
            (found.hasAnyMarks || found.subjectRows.some((sr) => sr.totalObtained !== null))
        );
        return found && hasMarks
          ? { termId: term.id, termName: term.nameBn, result: found }
          : null;
      })
      .filter((item): item is { termId: string; termName: string; result: CalculatedStudentResult } => Boolean(item));
  }, [examTerms, getCalculatedResultsForClass, student, selectedYear]);

  const visibleAllTermResults = useMemo(
    () =>
      isRoadmapResultsEnabled
        ? allTermResults.filter((item) => allowedRoadmapExamIds.includes(item.termId))
        : [],
    [isRoadmapResultsEnabled, allTermResults, allowedRoadmapExamIds]
  );

  const meritAcademicYear = student.academicYear || selectedYear || '2026';

  const studentFinalMeritSummary = useMemo(() => {
    const classSummaries = computeClassFinalMeritSummaries({
      students,
      classId: student.classId,
      section: student.section || '',
      academicYear: meritAcademicYear,
      classes,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });
    const matched = classSummaries.find((s) => s.student.id === student.id);
    if (matched) return matched;
    const allSectionSummaries = computeClassFinalMeritSummaries({
      students,
      classId: student.classId,
      section: '',
      academicYear: meritAcademicYear,
      classes,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });
    return allSectionSummaries.find((s) => s.student.id === student.id) || null;
  }, [students, student, meritAcademicYear, classes, finalMeritSlips, getCalculatedResultsForClass]);

  const [guardianMeritCommentDraft, setGuardianMeritCommentDraft] = useState<string>(
    studentFinalMeritSummary?.guardianComment || ''
  );
  const [guardianMeritSignatureDraft, setGuardianMeritSignatureDraft] = useState<string>(
    studentFinalMeritSummary?.slip?.guardianSignatureUrl || student.guardianSignatureUrl || ''
  );
  const [saveSigToProfile, setSaveSigToProfile] = useState<boolean>(true);
  const [guardianProfileSigDraft, setGuardianProfileSigDraft] = useState<string>(
    student.guardianSignatureUrl || ''
  );
  const [guardianProfileSigFeedback, setGuardianProfileSigFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [guardianProfileSigSaving, setGuardianProfileSigSaving] = useState<boolean>(false);
  const [guardianMeritSaving, setGuardianMeritSaving] = useState<boolean>(false);
  const [guardianMeritFeedback, setGuardianMeritFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    setGuardianMeritCommentDraft(studentFinalMeritSummary?.guardianComment || '');
    setGuardianMeritSignatureDraft(
      studentFinalMeritSummary?.slip?.guardianSignatureUrl || student.guardianSignatureUrl || ''
    );
  }, [
    student.id,
    studentFinalMeritSummary?.guardianComment,
    studentFinalMeritSummary?.slip?.guardianSignatureUrl,
    student.guardianSignatureUrl,
  ]);

  useEffect(() => {
    setGuardianProfileSigDraft(student.guardianSignatureUrl || '');
  }, [student.id, student.guardianSignatureUrl]);

  const handleSaveGuardianProfileSignature = async (nextSigUrl: string) => {
    setGuardianProfileSigSaving(true);
    setGuardianProfileSigFeedback(null);
    try {
      updateStudent({
        ...student,
        guardianSignatureUrl: nextSigUrl || '',
        metaUpdatedAt: new Date().toISOString(),
      });
      setGuardianProfileSigDraft(nextSigUrl || '');
      if (nextSigUrl) {
        setGuardianMeritSignatureDraft((prev) => prev || nextSigUrl);
      }
      setGuardianProfileSigFeedback({
        ok: true,
        text: nextSigUrl
          ? '✓ আপনার ডিজিটাল স্বাক্ষর প্রোফাইলে সংরক্ষিত হয়েছে!'
          : '✓ প্রোফাইল থেকে স্বাক্ষর মুছে ফেলা হয়েছে।',
      });
    } catch {
      setGuardianProfileSigFeedback({
        ok: false,
        text: 'স্বাক্ষর সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',
      });
    } finally {
      setGuardianProfileSigSaving(false);
    }
  };

  const handleGuardianMeritCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFinalMeritPermitted || !studentFinalMeritSummary?.guardianCommentEnabled) return;
    setGuardianMeritSaving(true);
    setGuardianMeritFeedback(null);
    try {
      const sigToSend = isValidStaffImageRef(guardianMeritSignatureDraft)
        ? guardianMeritSignatureDraft
        : undefined;
      const res = await submitGuardianFinalMeritComment({
        studentId: student.id,
        classId: student.classId,
        section: student.section || '',
        academicYear: meritAcademicYear,
        guardianComment: guardianMeritCommentDraft,
        guardianCommentBy: student.guardianName ? `${student.guardianName} (অভিভাবক)` : 'অভিভাবক',
        ...(sigToSend !== undefined ? { guardianSignatureUrl: sigToSend } : {}),
      });
      if (res.ok && saveSigToProfile && sigToSend) {
        updateStudent({
          ...student,
          guardianSignatureUrl: sigToSend,
          metaUpdatedAt: new Date().toISOString(),
        });
      }
      setGuardianMeritFeedback({ ok: res.ok, text: res.message });
    } catch {
      setGuardianMeritFeedback({
        ok: false,
        text: 'মন্তব্য ও স্বাক্ষর সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setGuardianMeritSaving(false);
    }
  };

  const subjectChartData = useMemo(() => {
    if (!isSelectedTermPermitted || !termResult) return [];
    return termResult.subjectRows.map((row) => ({
      name: row.subject.nameBn.length > 10 ? `${row.subject.nameBn.slice(0, 10)}…` : row.subject.nameBn,
      fullName: row.subject.nameBn,
      প্রাপ্ত: row.totalObtained ?? 0,
      সর্বোচ্চ: row.classHighest ?? row.fullMarks,
      পূর্ণমান: row.fullMarks,
    }));
  }, [isSelectedTermPermitted, termResult]);

  const attendanceMetrics = useMemo(
    () =>
      calculateStudentAttendanceMetrics(
        student.id,
        student.classId,
        student.academicYear || selectedYear || '২০২৬'
      ),
    [calculateStudentAttendanceMetrics, student, selectedYear]
  );

  const dueSummary = useMemo(() => getStudentDueSummary(student.id), [getStudentDueSummary, student.id]);

  const classSyllabi = useMemo(
    () => syllabi.filter((s) => s.classId === student.classId),
    [syllabi, student.classId]
  );

  const upcomingEvents = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return calendarEvents
      .filter(
        (ev) =>
          (ev.endDate || ev.startDate) >= today &&
          (!ev.applicableClasses || ev.applicableClasses.length === 0 || ev.applicableClasses.includes(student.classId))
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 4);
  }, [calendarEvents, student.classId]);

  // Permanent Dashboard Install & Visual 'How to Install' Modal state
  const [showInstallLockModal, setShowInstallLockModal] = useState(false);
  const [customAppIconPreview, setCustomAppIconPreview] = useState<string>(
    student.avatarUrl || '/pwa-192x192.png'
  );

  React.useEffect(() => {
    let active = true;
    applyStudentPassportAppIcon(student).then((res) => {
      if (active && res.previewIconUrl) {
        setCustomAppIconPreview(res.previewIconUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [student]);

  const handleInstallDashboardClick = async () => {
    if (isInAppBrowser) {
      setShowInstallLockModal(true);
      return;
    }

    // Trigger native browser install prompt synchronously first so UserActivation is preserved
    let accepted = false;
    if (isInstallable) {
      accepted = await install();
    }

    // Only apply persistent lock/icon after install prompt settles so manifest link isn't mutated mid-gesture
    if (onInstallLockedDashboard && !isDeviceLocked) {
      await Promise.resolve(onInstallLockedDashboard());
    }

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('dlikon_pwa_install_guide_seen', '1');
      } catch {
        // Ignore storage write error
      }
    }

    if (!accepted && !isInstalled) {
      setShowInstallLockModal(true);
    }
  };

  // =========================================================================
  // FUTURE PLAN & MILESTONES STATE
  // =========================================================================
  const existingPlan: StudentFuturePlan = useMemo(
    () =>
      student.futurePlan || {
        dreamCareer: 'চিকিৎসক (ডাক্তার)',
        motto: 'প্রতিদিন নিয়মিত পড়াশোনা, সততা ও মা-বাবার দোয়া নিয়ে এগিয়ে যাব।',
        focusSubjects: ['গণিত', 'ইংরেজি', 'বিজ্ঞান'],
        dailyStudyHoursGoal: 3,
        milestones: [
          {
            id: `ms-default-${student.id}-1`,
            title: 'বার্ষিক পরীক্ষায় শ্রেণিতে শীর্ষ ৩-এ স্থান অর্জন করা',
            targetYear: '২০২৬',
            category: 'academic',
            status: 'in_progress',
            note: 'প্রতিদিন ক্লাসের পড়া বাসায় অনুশীলন করা',
          },
          {
            id: `ms-default-${student.id}-2`,
            title: 'নিয়মিত বিদ্যালয়ে উপস্থিত থাকা ও শিক্ষকদের নির্দেশনা মানা',
            targetYear: '২০২৬',
            category: 'character',
            status: 'in_progress',
          },
        ],
      },
    [student.futurePlan, student.id]
  );

  const [isEditingVision, setIsEditingVision] = useState(false);
  const [visionDraft, setVisionDraft] = useState<StudentFuturePlan>(existingPlan);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneYear, setNewMilestoneYear] = useState('২০২৬');
  const [newMilestoneCategory, setNewMilestoneCategory] =
    useState<StudentMilestone['category']>('academic');
  const [newMilestoneNote, setNewMilestoneNote] = useState('');
  const [planSaveNotice, setPlanSaveNotice] = useState<string | null>(null);

  const todayIso = getDhakaTodayIso();
  const todayDailyTracking = studentDailyTrackers[`${todayIso}__${student.id}`];

  const studentChecklistHistory = useMemo(() => {
    return Object.values(studentDailyTrackers || {})
      .filter((entry) => entry && entry.studentId === student.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [studentDailyTrackers, student.id]);

  const effectiveChecklistTracking = todayDailyTracking || studentChecklistHistory[0] || null;
  const isShowingTodayChecklist = Boolean(
    effectiveChecklistTracking && effectiveChecklistTracking.date === todayIso
  );

  const [diarySortOrder, setDiarySortOrder] = useState<'chronological' | 'latest_first'>(
    'chronological'
  );

  const studentDailyDiaries = useMemo(() => {
    const studentSection = (student.section || '').trim();
    return Object.values(dailyDiaries || {})
      .filter((entry) => {
        if (!entry || entry.classId !== student.classId) return false;
        const entrySection = (entry.section || '').trim();
        if (!entrySection || entrySection === 'all') return true;
        if (!studentSection) return true;
        return entrySection === studentSection;
      })
      .sort((a, b) =>
        diarySortOrder === 'chronological'
          ? a.date.localeCompare(b.date) || (a.updatedAt || '').localeCompare(b.updatedAt || '')
          : b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || '')
      );
  }, [dailyDiaries, student.classId, student.section, diarySortOrder]);

  const studentDevProfile = studentDevelopmentProfiles[student.id];
  const studentClassroomStats = useMemo(
    () =>
      computeStudentCumulativeStats({
        studentId: student.id,
        studentDailyTrackers,
        studentTrackingEvents,
        studentDevelopmentProfiles,
        attendanceRecords,
        handwritingAssessments,
      }),
    [
      student.id,
      studentDailyTrackers,
      studentTrackingEvents,
      studentDevelopmentProfiles,
      attendanceRecords,
      handwritingAssessments,
    ]
  );

  const saveFuturePlan = (nextPlan: StudentFuturePlan, noticeText = '✓ ভবিষ্যৎ পরিকল্পনা সংরক্ষিত হয়েছে') => {
    const payload: StudentFuturePlan = {
      ...nextPlan,
      updatedAt: new Date().toISOString(),
    };
    updateStudent({ ...student, futurePlan: payload });
    setVisionDraft(payload);
    setPlanSaveNotice(noticeText);
    setTimeout(() => setPlanSaveNotice(null), 3000);
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;
    const item: StudentMilestone = {
      id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: newMilestoneTitle.trim(),
      targetYear: newMilestoneYear.trim() || '২০২৬',
      category: newMilestoneCategory,
      status: 'planned',
      note: newMilestoneNote.trim() || undefined,
    };
    const nextPlan: StudentFuturePlan = {
      ...existingPlan,
      milestones: [item, ...(existingPlan.milestones || [])],
    };
    saveFuturePlan(nextPlan, '✓ নতুন লক্ষ্য ও মাইলফলক যুক্ত হয়েছে!');
    setNewMilestoneTitle('');
    setNewMilestoneNote('');
  };

  const handleCycleMilestoneStatus = (msId: string) => {
    const order: StudentMilestone['status'][] = ['planned', 'in_progress', 'achieved'];
    const nextMilestones = (existingPlan.milestones || []).map((m) => {
      if (m.id !== msId) return m;
      const nextStatus = order[(order.indexOf(m.status) + 1) % order.length];
      return { ...m, status: nextStatus };
    });
    saveFuturePlan({ ...existingPlan, milestones: nextMilestones }, '✓ মাইলফলকের অগ্রগতি আপডেট হয়েছে');
  };

  const handleDeleteMilestone = (msId: string) => {
    const nextMilestones = (existingPlan.milestones || []).filter((m) => m.id !== msId);
    saveFuturePlan({ ...existingPlan, milestones: nextMilestones }, '✓ লক্ষ্য তালিকা থেকে সরানো হয়েছে');
  };

  const milestoneProgress = useMemo(() => {
    const list = existingPlan.milestones || [];
    if (list.length === 0) return { total: 0, achieved: 0, percent: 0 };
    const achieved = list.filter((m) => m.status === 'achieved').length;
    return {
      total: list.length,
      achieved,
      percent: Math.round((achieved / list.length) * 100),
    };
  }, [existingPlan.milestones]);

  // =========================================================================
  // ACHIEVEMENTS & MEMORIES STATE
  // =========================================================================
  const achievementsList = useMemo(() => student.achievements || [], [student.achievements]);
  const [showAddAchievement, setShowAddAchievement] = useState(false);
  const [achTitle, setAchTitle] = useState('');
  const [achDate, setAchDate] = useState(new Date().toISOString().split('T')[0]);
  const [achCategory, setAchCategory] = useState<StudentAchievement['category']>('academic');
  const [achAwardedBy, setAchAwardedBy] = useState('');
  const [achDescription, setAchDescription] = useState('');
  const [achPhotoUrl, setAchPhotoUrl] = useState<string>('');
  const [achSaving, setAchSaving] = useState(false);
  const [lightboxAchievement, setLightboxAchievement] = useState<StudentAchievement | null>(null);

  const handleAchievementPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const raw = ev.target?.result as string;
      if (raw) {
        const compressed = await compressImageBase64(raw, 720, 540, 0.78);
        setAchPhotoUrl(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddAchievement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!achTitle.trim()) return;
    setAchSaving(true);
    const newItem: StudentAchievement = {
      id: `ach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: achTitle.trim(),
      date: achDate,
      category: achCategory,
      awardedBy: achAwardedBy.trim() || schoolInfo.name,
      description: achDescription.trim() || 'বিদ্যালয়ের স্মরণীয় অর্জন ও কৃতিত্ব।',
      photoUrl: achPhotoUrl || undefined,
      createdAt: new Date().toISOString(),
    };
    updateStudent({
      ...student,
      achievements: [newItem, ...achievementsList],
    });
    setAchTitle('');
    setAchAwardedBy('');
    setAchDescription('');
    setAchPhotoUrl('');
    setShowAddAchievement(false);
    setAchSaving(false);
  };

  const handleDeleteAchievement = (achId: string) => {
    updateStudent({
      ...student,
      achievements: achievementsList.filter((a) => a.id !== achId),
    });
    if (lightboxAchievement?.id === achId) {
      setLightboxAchievement(null);
    }
  };

  // =========================================================================
  // PASSWORD / PIN & LEAVE MESSAGE STATE
  // =========================================================================
  const [newPinInput, setNewPinInput] = useState(student.guardianPin || '1234');
  const [pinSavedFeedback, setPinSavedFeedback] = useState<string | null>(null);
  const [leaveNote, setLeaveNote] = useState('');
  const [leaveSubmitted, setLeaveSubmitted] = useState(false);

  const handleUpdatePersonalPin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPinInput.trim();
    if (cleaned.length < 4) return;
    updateStudent({
      ...student,
      portalUserId: portalId,
      guardianPin: cleaned,
    });
    setPinSavedFeedback('✓ আপনার ব্যক্তিগত ড্যাশবোর্ড পাসওয়ার্ড (পিন) সফলভাবে পরিবর্তিত হয়েছে!');
    setTimeout(() => setPinSavedFeedback(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* =================================================================== */}
      {/* PERSONAL PHOTO-CENTERED HERO HEADER                                 */}
      {/* =================================================================== */}
      <section className="bg-[#091e42] text-white rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Passport Photo + Moner Bari / Icche Dana beside Photo + Student Identity */}
          <div className="flex flex-col sm:flex-row sm:items-start gap-5 flex-1 min-w-0">
            <div className="flex items-start gap-3.5 shrink-0">
              {/* Student Official Passport-Size Photo (Managed Exclusively by School Office / Developer Station) */}
              <div className="w-28 h-34 sm:w-32 sm:h-38 rounded-xl border-2 border-amber-400/90 bg-slate-900 overflow-hidden shadow-md flex items-center justify-center shrink-0">
                {student.avatarUrl && !heroAvatarFailed ? (
                  <img
                    src={student.avatarUrl}
                    alt={`${student.nameBn}-এর ছবি`}
                    onError={() => setHeroAvatarFailed(true)}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 p-2 text-center">
                    <User className="w-10 h-10 text-amber-300/80 mb-1" />
                    <span className="text-[11px] font-medium text-slate-300 leading-tight">
                      অফিস থেকে ছবি সংযুক্ত হবে
                    </span>
                  </div>
                )}
              </div>

              {/* Right beside the passport photo: মনের বাড়ি ও ইচ্ছে ডানা */}
              <div className="flex flex-col gap-2.5 justify-center self-center">
                <button
                  type="button"
                  onClick={() => setDashboardSection('moner_bari')}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm border ${
                    dashboardSection === 'moner_bari'
                      ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                      : 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-100 border-emerald-500/50'
                  }`}
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <span>মনের বাড়ি</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDashboardSection('icche_dana')}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm border ${
                    dashboardSection === 'icche_dana'
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-indigo-900/90 hover:bg-indigo-800 text-amber-200 border-amber-400/50'
                  }`}
                >
                  <Rocket className="w-4 h-4 shrink-0" />
                  <span>ইচ্ছে ডানা</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 min-w-0">
              {/* Quiet metadata line (Zero-pill discipline) */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 font-medium">
                <span>ব্যক্তিগত শিক্ষার্থী ও অভিভাবক ড্যাশবোর্ড</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono tabular-nums text-emerald-300">
                  আইডি: {portalId}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-emerald-300 font-semibold">
                  {isDeviceLocked ? 'স্থায়ী ডিভাইস লক সক্রিয়' : 'সাইন-ইন সক্রিয়'}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-bold font-serif text-white tracking-tight">
                {student.nameBn}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-200 tabular-nums">
                <span>{classNameBn}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>শাখা: {student.section || 'ক'}</span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-semibold text-amber-300">
                  রোল নম্বর: {toBengaliRoll(student.roll)}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span>শিক্ষাবর্ষ: {student.academicYear || selectedYear || '২০২৬'}</span>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                <span>
                  পিতা: <strong className="text-white">{student.fatherNameBn || student.fatherName || 'তথ্য সংযুক্ত হচ্ছে'}</strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <span>
                  মাতা: <strong className="text-white">{student.motherNameBn || student.motherName || 'তথ্য সংযুক্ত হচ্ছে'}</strong>
                </span>
              </div>

              <p className="text-xs text-emerald-200/90 pt-0.5 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {isDeviceLocked
                    ? `এই ফোনটি স্থায়ীভাবে ${student.nameBn}-এর ড্যাশবোর্ডের সাথে যুক্ত। গেট স্ক্যান হলেই সরাসরি ভয়েস এলার্ম আসবে।`
                    : `আপনি সাইন-ইন থাকা অবস্থায় শুধুমাত্র ${student.nameBn}-এর গেটপাস নোটিফিকেশন ও অডিও এলার্ম পাবেন।`}
                </span>
              </p>

              {isCloudSignedIn && cloudUser?.email && (
                <div className="text-[11px] pt-0.5 flex flex-wrap items-center gap-1.5 text-emerald-300 font-medium">
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Firebase ক্লাউড জিমেইল যুক্ত:{' '}
                    <strong className="text-white font-mono">{cloudUser.email}</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span className={isCloudActive ? 'text-emerald-300' : 'text-amber-300'}>
                    {isCloudActive
                      ? 'ডিভাইস স্থায়ীভাবে যুক্ত ✓'
                      : isCloudNeedsOfficialInit
                      ? 'অফিস স্ক্যানার থেকে পুশ বাকি'
                      : isCloudBindingError
                      ? 'সংযোগ পুনঃচেষ্টা চলছে'
                      : 'সংযোগ যুক্ত হচ্ছে...'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Voice Alarm & Permanent Dashboard Install Actions */}
          <div className="flex flex-wrap lg:flex-col items-stretch lg:items-end justify-between gap-2.5 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-6">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onTestAudio(false);
                  if (isCloudSignedIn && !isCloudActive) {
                    void reconnectCloudSync();
                    void registerGuardianCloudSubscription(student);
                  }
                  if (isServerBlockedOrMissing && !isCloudActive) {
                    onReconnectRealtime?.();
                    void onForceCheckRealtime?.();
                    const bannerEl = document.querySelector('[data-testid="guardian-sync-warning-banner"]');
                    bannerEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
                  isGuardianAlarmRinging
                    ? 'bg-rose-600 text-white'
                    : isHardwareAudioTrulyActive && (isCloudReconnecting || (isServerBlockedOrMissing && !isCloudActive))
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : isHardwareAudioTrulyActive
                    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                }`}
              >
                <BellRing className="w-4 h-4" />
                <span>
                  {isGuardianAlarmRinging
                    ? 'লাইভ এলার্ম বাজছে!'
                    : isHardwareAudioTrulyActive && isCloudReconnecting
                    ? 'পুনঃসংযোগ হচ্ছে...'
                    : isHardwareAudioTrulyActive && isServerBlockedOrMissing && !isCloudActive
                    ? 'অডিও চালু — সার্ভার সংযোগ বিচ্ছিন্ন!'
                    : isHardwareAudioTrulyActive
                    ? 'ভয়েস ও এলার্ম সক্রিয়'
                    : 'ভয়েস এলার্ম চালু করুন'}
                </span>
              </button>

              {isServerBlockedOrMissing && !isCloudActive && (
                <button
                  type="button"
                  disabled={cloudConnecting}
                  onClick={async () => {
                    setCloudConnecting(true);
                    try {
                      await connectCloudSync();
                    } finally {
                      setCloudConnecting(false);
                    }
                  }}
                  className="px-3 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="অন্য নেটওয়ার্ক বা ভিন্ন লিংক থেকেও তাৎক্ষণিক এলার্ম পেতে Google ক্লাউড সিঙ্ক চালু করুন"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{cloudConnecting ? 'যুক্ত হচ্ছে...' : 'ক্লাউড সিঙ্ক চালু'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleTestNameVoiceClick}
                className="px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-amber-200 border border-slate-700 transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="আপনার সন্তানের নাম ধরে বাংলা ভয়েস এলার্ম টেস্ট শুনুন"
              >
                <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                <span>টেস্ট (নাম ধরে)</span>
              </button>
            </div>

            {testAudioStatusNote && (
              <div
                className={`w-full lg:max-w-sm px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                  testAudioStatusNote.ok
                    ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200'
                    : 'bg-rose-950/90 border-rose-500/60 text-rose-200'
                }`}
              >
                {testAudioStatusNote.text}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInstallDashboardClick}
                aria-label="Install App"
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                  isInstalled
                    ? 'bg-emerald-700/80 border-emerald-400 text-white'
                    : isDeviceLocked
                    ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-400 border-emerald-400 text-slate-950'
                }`}
              >
                {student.avatarUrl ? (
                  <img
                    src={customAppIconPreview}
                    alt=""
                    className="w-4 h-4 rounded object-cover border border-amber-300 shrink-0"
                  />
                ) : isInstalled ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Smartphone className="w-3.5 h-3.5" />
                )}
                <span>
                  {isInstalled
                    ? 'অ্যাপ ইনস্টল সম্পন্ন'
                    : isInAppBrowser
                    ? 'Chrome-এ ওপেন ও ইনস্টল'
                    : isInstallable
                    ? 'অ্যাপ ইনস্টল করুন (Install App)'
                    : 'অ্যাপ ইনস্টল করুন'}
                </span>
              </button>

              {isDeviceLocked ? (
                onRequestOfficeUnlock && (
                  <button
                    type="button"
                    data-testid="student-hero-office-unlock"
                    onClick={onRequestOfficeUnlock}
                    className="px-3.5 py-2 bg-slate-800/90 hover:bg-amber-950/80 border border-amber-400/45 text-amber-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    title="প্রিন্সিপাল বা শিক্ষা উদ্যোক্তার পাসওয়ার্ড দিয়ে আনলক ও সাইন আউট করুন"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                    <span>অফিস আনলক / সাইন আউট</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3.5 py-2 bg-slate-800/80 hover:bg-rose-950/90 hover:text-rose-200 border border-slate-700 hover:border-rose-700/60 text-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>সাইন আউট</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <SchoolSocialLinks
          variant="dark"
          compact
          className="px-4 sm:px-7 py-2.5 bg-slate-900/60 border-t border-white/10"
        />

        {/* Clean Segmented Sub-Navigation */}
        <div className="bg-slate-900/90 border-t border-slate-800 px-4 sm:px-7 py-2.5 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'overview' as const, label: 'পড়াশোনা ও প্রগ্রেস', icon: TrendingUp },
            {
              id: 'digital_library' as const,
              label: `ডিজিটাল লাইব্রেরি (${toBengaliNumber(classLibraryCount)})`,
              icon: Library,
            },
            { id: 'academic_roadmap' as const, label: 'একাডেমিক রোডম্যাপ', icon: MapIcon },
            { id: 'moner_bari' as const, label: 'মনের বাড়ি', icon: Home },
            { id: 'icche_dana' as const, label: 'ইচ্ছে ডানা', icon: Rocket },
            { id: 'time_management' as const, label: 'সময় ব্যবস্থাপনা ও রুটিন', icon: Clock },
            { id: 'future_plan' as const, label: 'ভবিষ্যৎ পরিকল্পনা', icon: Compass },
            {
              id: 'achievements' as const,
              label: `ব্যাজ ও কৃতিত্ব (${toBengaliNumber(achievementsList.length)})`,
              icon: Trophy,
            },
            { id: 'notice_board' as const, label: 'নোটিশ বোর্ড', icon: Award },
            { id: 'id_and_contact' as const, label: 'আইডি কার্ড ও পাসওয়ার্ড', icon: KeyRound },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = dashboardSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDashboardSection(tab.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Unified Guardian Live Alarm Setup & Sync Banner */}
      {(isServerBlockedOrMissing || isCloudNeedsOfficialInit || isCloudBindingError || isCloudReconnecting) && !isCloudActive && (
        <div
          data-testid="guardian-sync-warning-banner"
          className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-rose-950">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-sm sm:text-base">
                {isCloudNeedsOfficialInit
                  ? 'স্কুল অফিস থেকে এখনো প্রথমবার Google ক্লাউড পুশ চালু করা হয়নি!'
                  : isCloudBindingError
                  ? 'Google ক্লাউড সিঙ্কে অভিভাবক ডিভাইস যুক্ত করতে সমস্যা হয়েছে!'
                  : isCloudReconnecting
                  ? 'Google ক্লাউড সংযোগ বিচ্ছিন্ন — স্বয়ংক্রিয়ভাবে পুনরায় যুক্ত হচ্ছে...'
                  : realtimeSyncHealth === 'auth_redirect'
                  ? 'এই ফোনে লাইভ সার্ভার সেশন অনুমতি (কুকি) অনুপস্থিত — অফিসের স্ক্যান এখনো পৌঁছাচ্ছে না!'
                  : realtimeSyncHealth === 'static_host'
                  ? 'ফোনে স্ক্যান এলার্ম বাজতে নিচের ২টি ধাপ একবার সম্পূর্ণ করুন:'
                  : 'বিদ্যালয় সার্ভারের সাথে লাইভ সংযোগ বিচ্ছিন্ন রয়েছে — তাই কার্ড স্ক্যানের সিগন্যাল আসছে না।'}
              </div>
              <p className="text-xs text-rose-900 leading-relaxed">
                {isCloudNeedsOfficialInit
                  ? `আপনার Gmail (${cloudUser?.email}) প্রস্তুত আছে। স্কুলের স্ক্যানার ফোন থেকে অফিসের মূল Gmail দিয়ে একবার "Google ক্লাউড পুশ চালু করুন" চাপলেই এই ফোনে অ্যালার্ম যাবে।`
                  : isCloudBindingError
                  ? cloudGuardianBindingState.error || 'ইন্টারনেট যাচাই করে নিচের "আবার যুক্ত করুন" বাটনে চাপুন।'
                  : isCloudReconnecting
                  ? 'ডিভাইসের ইন্টারনেট স্থিতিশীল হলেই ক্লাউড রিয়েলটাইম সিঙ্ক স্বয়ংক্রিয়ভাবে আবার যুক্ত হবে।'
                  : realtimeSyncHealth === 'auth_redirect'
                  ? 'এই ব্রাউজারে সেশন চালু করতে "সেশন সক্রিয় করুন" চাপুন অথবা অফিস ও অভিভাবক উভয় ফোনে "Google ক্লাউড সিঙ্ক" যুক্ত করুন।'
                  : 'এই ওয়েব লিংকে সরাসরি লাইভ সার্ভার না থাকায় আপনার Gmail দিয়ে Google ক্লাউড সিঙ্ক যুক্ত করতে হবে এবং ভয়েস এলার্ম চালু করতে হবে।'}
              </p>
              {cloudSyncError && !cloudSyncError.includes('অনুমোদিত স্টাফ তালিকায় নেই') && (
                <p className="text-xs font-semibold text-rose-700 bg-rose-100/80 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  {cloudSyncError}
                </p>
              )}
              {cloudUnauthorizedDomain && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2 text-xs text-amber-950">
                  <div className="font-bold">
                    Firebase Authentication-এ ওয়েব ডোমেইন অনুমোদন প্রয়োজন
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-900">
                    শিক্ষার্থীর ফোনটি <code className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">{cloudUnauthorizedDomain}</code> লিংক থেকে সাইন-ইন করার চেষ্টা করেছে, যা Firebase-এ এখনো অনুমোদিত নেই। অ্যাডমিন প্যানেল থেকে একবার Firebase Console → Authentication → Settings → Authorized domains → Add domain-এ এই ডোমেইনটি যুক্ত করলেই সব শিক্ষার্থী ফোনে Gmail সিঙ্ক কাজ করবে।
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard
                          .writeText(cloudUnauthorizedDomain)
                          .then(() => {
                            setCopiedDomain(true);
                            setTimeout(() => setCopiedDomain(false), 3000);
                          })
                          .catch(() => {});
                      }
                    }}
                    className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedDomain ? 'ডোমেইন কপি সম্পন্ন ✓' : `ডোমেইন কপি করুন (${cloudUnauthorizedDomain})`}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {/* Step 1: Cloud Sync */}
            <div className="bg-white/90 border border-rose-200 rounded-xl p-3 flex items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-bold text-slate-900">ধাপ ১ · Google ক্লাউড লাইভ সিঙ্ক</div>
                <div className="text-[11px] text-slate-600">
                  {isCloudSignedIn
                    ? `যুক্ত আছে (${cloudUser?.email}) — পুনরায় যুক্ত করুন`
                    : 'ফোনে Gmail লগইন থাকলেও নিচের বাটনে ট্যাপ করে পপ-আপ থেকে Gmail বেছে দিন'}
                </div>
              </div>
              {isCloudSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    void reconnectCloudSync();
                    void registerGuardianCloudSubscription(student);
                  }}
                  className="px-3 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>পুনরায় যুক্ত করুন</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cloudConnecting}
                  onClick={async () => {
                    unlockMobileAudioAndSpeech(true);
                    void requestGuardianNotificationPermission();
                    setCloudConnecting(true);
                    try {
                      await connectCloudSync();
                    } finally {
                      setCloudConnecting(false);
                    }
                  }}
                  className="px-3 py-2 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-bold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{cloudConnecting ? 'যুক্ত হচ্ছে...' : 'Google ক্লাউড সিঙ্ক চালু করুন'}</span>
                </button>
              )}
            </div>

            {/* Step 2: Audio & Notification Unlock */}
            <div
              className={`border rounded-xl p-3 flex items-center justify-between gap-2 ${
                isHardwareAudioTrulyActive
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-amber-50 border-amber-300'
              }`}
            >
              <div className="text-xs">
                <div className="font-bold text-slate-900">ধাপ ২ · ভয়েস এলার্ম ও বেল</div>
                <div className="text-[11px] text-slate-600">
                  {isHardwareAudioTrulyActive
                    ? 'ভয়েস ও বেল এলার্ম সক্রিয় রয়েছে ✓'
                    : `${student.nameBn}-এর নাম ধরে এলার্ম শুনতে একবার ট্যাপ করুন`}
                </div>
              </div>
              {isHardwareAudioTrulyActive ? (
                <span className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px] whitespace-nowrap shrink-0">
                  চালু আছে ✓
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onTestAudio(false)}
                  className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  ভয়েস এলার্ম চালু করুন
                </button>
              )}
            </div>
          </div>

          {realtimeSyncHealth === 'auth_redirect' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshServerSession}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg transition cursor-pointer whitespace-nowrap"
              >
                সেশন সক্রিয় করুন
              </button>
              {(onReconnectRealtime || onForceCheckRealtime || isCloudSignedIn) && (
                <button
                  type="button"
                  onClick={() => {
                    if (isCloudSignedIn) {
                      void reconnectCloudSync();
                      void registerGuardianCloudSubscription(student);
                    }
                    if (onReconnectRealtime) onReconnectRealtime();
                    else void onForceCheckRealtime?.();
                  }}
                  className="px-3.5 py-2 bg-white hover:bg-rose-100 text-rose-900 border border-rose-300 font-bold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>পুনরায় সংযুক্ত</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Active Voice Playing Banner OR Pending Autoplay-Blocked Voice Alert */}
      {(isVoiceCurrentlyPlaying || isGuardianAlarmRinging || Boolean(externalLiveRingingAlert)) &&
        (externalLiveRingingAlert?.log || latestChildAlarm) &&
        !pendingBlockedAlert && (() => {
          const activeLog = externalLiveRingingAlert?.log || latestChildAlarm!;
          const examInfo = activeLog.examDetails || null;
          const activeMsg =
            externalLiveRingingAlert?.message ||
            buildGuardianVoiceMessage(
              student,
              activeLog.action,
              examInfo,
              activeLog.gatepassMeta || null
            );
          return (
            <div className="bg-emerald-950 text-white rounded-2xl p-4 sm:p-5 shadow-lg border-2 border-emerald-400 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="text-sm sm:text-base font-bold text-emerald-300 flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-amber-300 shrink-0 animate-pulse" />
                  <span>
                    {activeLog.scanPurpose === 'exam_attendance'
                      ? `পরীক্ষায় উপস্থিতি নিশ্চিত — ${student.nameBn}`
                      : `লাইভ ভয়েস এলার্ম বাজছে — ${student.nameBn}`}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-emerald-50 leading-relaxed">
                  {activeMsg}
                </p>
                {examInfo && (
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-slate-900/80 border border-emerald-500/40 rounded-xl p-2.5">
                    <div>
                      <div className="text-emerald-300/80">আজকের বিষয়</div>
                      <div className="font-bold text-white">{examInfo.subjectNameBn}</div>
                    </div>
                    <div>
                      <div className="text-emerald-300/80">চলমান ক্রম</div>
                      <div className="font-bold text-amber-300 tabular-nums">
                        {toBengaliOrdinal(examInfo.todayOrder)} (মোট {toBengaliNumber(examInfo.totalPapers)}টি)
                      </div>
                    </div>
                    <div>
                      <div className="text-emerald-300/80">পরীক্ষা শেষ হবে</div>
                      <div className="font-bold text-white">{examInfo.endTimeBn}</div>
                    </div>
                    <div>
                      <div className="text-emerald-300/80">বাকি পরীক্ষা</div>
                      <div className="font-bold text-emerald-300 tabular-nums">
                        {toBengaliNumber(examInfo.remainingCount)}টি বাকি
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onReplayAlarm(activeLog)}
                  className="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-amber-300" />
                  <span>পুনরায় শুনুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopBengaliSpeech();
                    onStopAudio?.();
                    onDismissExternalRingingAlert?.();
                    if (!activeLog.guardianAcknowledged) {
                      onAcknowledgeAlarm(activeLog, 'মেসেজ শুনেছি ও নিশ্চিত করলাম');
                    }
                  }}
                  className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <CheckCheck className="w-4 h-4" />
                  <span>শুনেছি ও এলার্ম থামান ✓</span>
                </button>
              </div>
            </div>
          );
        })()}

      {pendingBlockedAlert && (
        <div className="bg-rose-600 text-white rounded-2xl p-4 sm:p-5 shadow-md border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm sm:text-base font-bold flex items-center gap-2">
              <BellRing className="w-5 h-5 text-amber-300 shrink-0" />
              <span>নতুন গেটপাস ভয়েস মেসেজ এসেছে — শুনতে ট্যাপ করুন</span>
            </div>
            <p className="text-xs sm:text-sm text-rose-50 leading-relaxed">{pendingBlockedAlert.message}</p>
          </div>
          <button
            type="button"
            onClick={() => replayPendingBlockedSpeech()}
            className="px-4 py-2.5 bg-amber-300 hover:bg-amber-200 text-slate-950 font-black text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-sm"
          >
            <Volume2 className="w-4 h-4" />
            <span>এখনই ভয়েস শুনুন (নাম ধরে)</span>
          </button>
        </div>
      )}

      {/* Persistent Today Unacknowledged Gatepass Message Banner (ensures late-opening guardians always see today's message) */}
      {latestChildAlarm &&
        !latestChildAlarm.guardianAcknowledged &&
        !pendingBlockedAlert &&
        !(isVoiceCurrentlyPlaying || isGuardianAlarmRinging || Boolean(externalLiveRingingAlert)) &&
        (() => {
          const getDhakaDay = (ts: string | number) => {
            try {
              return new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Dhaka',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(new Date(ts));
            } catch {
              return '';
            }
          };
          const isTodayLog =
            getDhakaDay(latestChildAlarm.timestamp) === getDhakaDay(Date.now());
          if (!isTodayLog) return null;
          const msg = buildGuardianVoiceMessage(
            student,
            latestChildAlarm.action,
            latestChildAlarm.examDetails || null,
            latestChildAlarm.gatepassMeta || null
          );
          return (
            <div
              className={`text-white rounded-2xl p-4 sm:p-5 shadow-md border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                latestChildAlarm.gatepassMeta?.punctualityStatus === 'late_class'
                  ? 'bg-rose-950 border-rose-400'
                  : latestChildAlarm.gatepassMeta?.punctualityStatus === 'missed_assembly'
                  ? 'bg-orange-950 border-orange-400'
                  : latestChildAlarm.gatepassMeta?.eventType === 'tiffin_out'
                  ? 'bg-sky-950 border-sky-400'
                  : latestChildAlarm.gatepassMeta?.eventType === 'coaching_stay'
                  ? 'bg-indigo-950 border-indigo-400'
                  : latestChildAlarm.gatepassMeta?.isEarlyDismissal
                  ? 'bg-amber-950 border-amber-400'
                  : 'bg-emerald-900 border-emerald-400'
              }`}
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-amber-300">
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>
                    {latestChildAlarm.scanPurpose === 'exam_attendance'
                      ? `আজকের পরীক্ষার উপস্থিতি বার্তা (${new Date(latestChildAlarm.timestamp).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', hour12: true })})`
                      : latestChildAlarm.gatepassMeta?.labelBn
                      ? `${latestChildAlarm.gatepassMeta.labelBn} (${latestChildAlarm.gatepassMeta.exactTimeBn || ''})`
                      : latestChildAlarm.action === 'exit'
                      ? `আজকের প্রস্থান বার্তা (${new Date(latestChildAlarm.timestamp).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', hour12: true })})`
                      : `আজকের প্রবেশ বার্তা (${new Date(latestChildAlarm.timestamp).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', hour12: true })})`}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-emerald-50 leading-relaxed">{msg}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onReplayAlarm(latestChildAlarm)}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-amber-300" />
                  <span>ভয়েস শুনুন</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAcknowledgeAlarm(latestChildAlarm, 'মেসেজ দেখেছি ও নিশ্চিত করলাম')
                  }
                  disabled={isSubmittingAck}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-black text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4" />
                  <span>পেয়েছি / নিশ্চিত ✓</span>
                </button>
              </div>
            </div>
          );
        })()}

      {/* One-Tap Mobile Audio Unlock Prompt (shown when Cloud Sync is ready or on live server, until AudioContext runs) */}
      {!isHardwareAudioTrulyActive &&
        guardianAudioEnabled &&
        !pendingBlockedAlert &&
        !((isServerBlockedOrMissing || isCloudNeedsOfficialInit || isCloudBindingError || isCloudReconnecting) && !isCloudActive) && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-amber-950">
            <Volume2 className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>অটোমেটিক গেটপাস ভয়েস এলার্ম:</strong> স্কুলের গেটে আইডি কার্ড স্ক্যান হওয়া মাত্রই এই ফোনে সরাসরি {student.nameBn}-এর নাম ধরে বাংলা ভয়েস মেসেজ শুনতে নিচের বাটনে একবার ট্যাপ করুন।
            </span>
          </div>
          <button
            type="button"
            onClick={() => onTestAudio(false)}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg transition cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            ভয়েস এলার্ম সক্রিয় করুন
          </button>
        </div>
      )}

      {/* PWA Install Notice */}
      <PWAInstallButton variant="banner" />

      {/* =================================================================== */}
      {/* SECTION 1: PROGRESS & LIVE GATEPASS NOTIFICATIONS                   */}
      {/* =================================================================== */}
      {dashboardSection === 'overview' && (
        <div className="space-y-6">
          {/* 4-Column Tabular Academic Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">পরীক্ষার গড় জিপিএ</div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums font-mono">
                {!isRoadmapResultsEnabled || !isSelectedTermPermitted
                  ? 'অনুমোদন অপেক্ষায়'
                  : hasVisibleEnteredMarks && visibleSelectedTermResult
                  ? `${formatGpa(visibleSelectedTermResult.gpa)} (${visibleSelectedTermResult.overallGrade})`
                  : 'অপেক্ষমাণ'}
              </div>
              <div className="text-xs text-slate-500">
                {!isRoadmapResultsEnabled || !isSelectedTermPermitted
                  ? 'অ্যাডমিন অনুমোদন সাপেক্ষে পরীক্ষার ফলাফল প্রকাশিত হবে'
                  : visibleSelectedTermResult?.examTitle || 'মূল্যায়ন চলমান'}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">শ্রেণি মেধাক্রম</div>
              <div className="text-2xl font-bold text-indigo-900 tabular-nums">
                {isSelectedTermPermitted && hasVisibleEnteredMarks && visibleSelectedTermResult
                  ? visibleSelectedTermResult.meritPositionBn
                  : '-'}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {!isRoadmapResultsEnabled || !isSelectedTermPermitted
                  ? 'অ্যাডমিন অনুমোদনের অপেক্ষায়'
                  : `মোট নম্বর: ${
                      hasVisibleEnteredMarks && visibleSelectedTermResult
                        ? `${toBengaliNumber(visibleSelectedTermResult.grandTotalObtained)} / ${toBengaliNumber(visibleSelectedTermResult.totalFullMarks)}`
                        : 'নম্বর এন্ট্রি হয়নি'
                    }`}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">উপস্থিতির হার</div>
              <div className="text-2xl font-bold text-emerald-700 tabular-nums font-mono">
                {attendanceMetrics.totalWorkingDays > 0
                  ? `${toBengaliNumber(attendanceMetrics.percentage)}%`
                  : isSelectedTermPermitted &&
                    visibleSelectedTermResult &&
                    visibleSelectedTermResult.totalWorkingDays > 0
                  ? `${toBengaliNumber(
                      Math.round(
                        (visibleSelectedTermResult.attendanceDays /
                          visibleSelectedTermResult.totalWorkingDays) *
                          100
                      )
                    )}%`
                  : '১০০%'}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {attendanceMetrics.totalWorkingDays > 0
                  ? `উপস্থিত ${toBengaliNumber(attendanceMetrics.presentDays)} / ${toBengaliNumber(attendanceMetrics.totalWorkingDays)} দিন`
                  : 'দৈনিক হাজিরার ভিত্তিতে হালনাগাদ'}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">লক্ষ্য ও কৃতিত্ব</div>
              <div className="text-2xl font-bold text-amber-700 tabular-nums font-mono">
                {toBengaliNumber(achievementsList.length)}টি স্মৃতি
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {toBengaliNumber(milestoneProgress.achieved)}/{toBengaliNumber(milestoneProgress.total)}টি লক্ষ্য অর্জিত
              </div>
            </div>
          </div>

          {/* Upcoming Exam Countdown Widget (pulled from Academic Calendar) */}
          <ExamCountdownWidget
            calendarEvents={calendarEvents}
            studentClassId={student.classId}
            classNameBn={classNameBn}
            syllabusCount={classSyllabi.length}
            onOpenTimeManagement={() => setDashboardSection('time_management')}
          />

          {/* Live Gatepass Audio Notification Card */}
          <div className="bg-slate-900 text-white rounded-2xl border border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-400 text-slate-950 rounded-xl">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-serif">
                    লাইভ স্কুল গেটপাস অডিও ও নোটিফিকেশন
                  </h3>
                  <p className="text-xs text-slate-300">
                    বিদ্যালয়ের ফটকে {student.nameBn}-এর আইডি কার্ড স্ক্যান হলেই এখানে অডিও মেসেজ বেজে ওঠে
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(isVoiceCurrentlyPlaying || isSpeechStreamActive) && (
                  <span
                    data-testid="audio-activity-indicator"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-950 text-emerald-300 border border-emerald-500/50 flex items-center gap-1.5"
                  >
                    <Activity className="w-3.5 h-3.5 animate-pulse" />
                    <span>ভয়েস চলছে</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleTestNameVoiceClick}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title="আপনার সন্তানের নাম ধরে গেটপাস ভয়েস মেসেজ টেস্ট শুনুন"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>টেস্ট (নাম ধরে)</span>
                </button>
                {onForceCheckRealtime && (
                  <button
                    type="button"
                    disabled={isManualChecking}
                    onClick={handleManualForceCheck}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    title="সার্ভার থেকে তাৎক্ষণিক নতুন গেটপাস স্ক্যান পরীক্ষা করুন"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isManualChecking ? 'animate-spin' : ''}`} />
                    <span>{isManualChecking ? 'চেক হচ্ছে...' : 'এখনই চেক'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGuardianAudioEnabled(!guardianAudioEnabled)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    guardianAudioEnabled
                      ? 'bg-slate-800 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {guardianAudioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{guardianAudioEnabled ? 'অডিও চালু' : 'মিউট'}</span>
                </button>
                {isCloudSignedIn ? (
                  <span
                    className={`text-xs font-medium flex items-center gap-1.5 ${
                      isCloudNeedsOfficialInit || isCloudBindingError || isCloudReconnecting
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>
                      {cloudGuardianBindingState.status === 'binding'
                        ? 'অভিভাবক ডিভাইস যুক্ত হচ্ছে...'
                        : isCloudNeedsOfficialInit
                        ? 'অফিস স্ক্যানারে ক্লাউড পুশ বাকি'
                        : isCloudQuotaCooldown
                        ? 'Gmail যুক্ত • আজকের ক্লাউড কোটা পূর্ণ'
                        : isCloudBindingError
                        ? 'ডিভাইস যুক্ত ত্রুটি (পুনঃচেষ্টা চলছে)'
                        : isCloudReconnecting
                        ? 'ক্লাউড সিঙ্ক পুনঃসংযোগ চলছে...'
                        : 'ক্লাউড সিঙ্ক সচল (অভিভাবক ডিভাইস যুক্ত)'}
                    </span>
                  </span>
                ) : isServerBlockedOrMissing ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={cloudConnecting}
                      onClick={async () => {
                        unlockMobileAudioAndSpeech(true);
                        void requestGuardianNotificationPermission();
                        setCloudConnecting(true);
                        try {
                          await connectCloudSync();
                        } finally {
                          setCloudConnecting(false);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{cloudConnecting ? 'যুক্ত হচ্ছে...' : 'ক্লাউড সিঙ্ক চালু'}</span>
                    </button>
                    {(onReconnectRealtime || onForceCheckRealtime) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onReconnectRealtime) onReconnectRealtime();
                          else void onForceCheckRealtime?.();
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-400/40 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>পুনরায় সংযুক্ত</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <span
                    className={`text-xs font-medium flex items-center gap-1.5 ${
                      isServerSyncConnected ? 'text-emerald-300' : 'text-amber-200'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>
                      {isServerSyncConnected ? 'লাইভ সংযোগ সচল' : 'লাইভ যুক্ত হচ্ছে...'}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {manualCheckStatus && (
              <div className="px-3 py-2 bg-indigo-950/80 border border-indigo-500/50 text-indigo-200 rounded-xl text-xs font-semibold">
                {manualCheckStatus}
              </div>
            )}

            {ackSuccessFeedback && (
              <div className="p-3 bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-2">
                <CheckCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{ackSuccessFeedback}</span>
              </div>
            )}

            {latestChildAlarm ? (
              <div className="bg-slate-950/70 rounded-xl p-4 sm:p-5 border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-xs">
                    <span
                      className={`font-bold ${
                        latestChildAlarm.scanPurpose === 'exam_attendance'
                          ? 'text-emerald-300'
                          : latestChildAlarm.action === 'entry'
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {latestChildAlarm.scanPurpose === 'exam_attendance'
                        ? 'পরীক্ষায় উপস্থিতি নিশ্চিত হয়েছে'
                        : latestChildAlarm.action === 'entry'
                        ? 'বিদ্যালয়ে প্রবেশ সম্পন্ন'
                        : 'বিদ্যালয় থেকে প্রস্থান সম্পন্ন'}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300 font-mono tabular-nums">
                      সময়: {new Date(latestChildAlarm.timestamp).toLocaleTimeString('bn-BD')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isVoiceCurrentlyPlaying && (
                      <button
                        type="button"
                        onClick={() => {
                          stopBengaliSpeech();
                          if (onStopAudio) onStopAudio();
                        }}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <VolumeX className="w-4 h-4" />
                        <span>থামান</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onReplayAlarm(latestChildAlarm)}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Volume2 className="w-4 h-4 text-amber-300" />
                      <span>নাম ধরে শুনুন (৬ বার)</span>
                    </button>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-slate-100 leading-relaxed bg-slate-900 p-4 rounded-xl border border-slate-800">
                  {buildGuardianVoiceMessage(
                    student,
                    latestChildAlarm.action,
                    latestChildAlarm.examDetails || null,
                    latestChildAlarm.gatepassMeta || null
                  )}
                </p>

                {latestChildAlarm.examDetails && (
                  <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                      <div className="text-xs sm:text-sm font-bold text-emerald-300 flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>{latestChildAlarm.examDetails.examName} — পরীক্ষার উপস্থিতি ও সময়সূচি</span>
                      </div>
                      <span className="text-xs font-bold text-amber-300 tabular-nums">
                        {toBengaliOrdinal(latestChildAlarm.examDetails.todayOrder)} / মোট{' '}
                        {toBengaliNumber(latestChildAlarm.examDetails.totalPapers)}টি পরীক্ষা
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                        <div className="text-slate-400">আজকের বিষয়</div>
                        <div className="font-bold text-white text-sm mt-0.5">
                          {latestChildAlarm.examDetails.subjectNameBn}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {latestChildAlarm.examDetails.examDateBn}
                        </div>
                      </div>
                      <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                        <div className="text-slate-400">পরীক্ষা শেষ হওয়ার সময়</div>
                        <div className="font-bold text-amber-300 text-sm mt-0.5">
                          {latestChildAlarm.examDetails.endTimeBn}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          শুরু: {latestChildAlarm.examDetails.startTimeBn}
                        </div>
                      </div>
                      <div className="bg-slate-950/70 rounded-lg p-2.5 border border-slate-800">
                        <div className="text-slate-400">অবশিষ্ট পরীক্ষা</div>
                        <div className="font-bold text-emerald-300 text-sm mt-0.5 tabular-nums">
                          {latestChildAlarm.examDetails.remainingCount > 0
                            ? `আর ${toBengaliNumber(latestChildAlarm.examDetails.remainingCount)}টি পরীক্ষা বাকি`
                            : 'সব পরীক্ষা সম্পন্ন হচ্ছে'}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          উপস্থিতি নিশ্চিত হয়েছে ✓
                        </div>
                      </div>
                    </div>

                    {latestChildAlarm.examDetails.remainingPapers.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-300">
                          পরবর্তী বাকি পরীক্ষাগুলোর বিস্তারিত সময়সূচি:
                        </div>
                        <div className="divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-950/50">
                          {latestChildAlarm.examDetails.remainingPapers.map((paper) => (
                            <div
                              key={`${paper.order}_${paper.date}_${paper.subjectNameBn}`}
                              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="font-semibold text-white">
                                {toBengaliOrdinal(paper.order)} পরীক্ষা:{' '}
                                <span className="text-amber-300">{paper.subjectNameBn}</span>
                              </div>
                              <div className="text-slate-300 text-[11px] tabular-nums">
                                {paper.dateBn} • শেষ {paper.endTimeBn}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {latestChildAlarm.studentEtiquetteReply && (
                  <div className="px-3.5 py-2 bg-emerald-950/50 border border-emerald-600/40 rounded-lg text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      বিদ্যালয় গেটে শিষ্টাচার অনুশীলন: {student.nameBn} সালামের জবাবে বলেছে "{latestChildAlarm.studentEtiquetteReply}"
                    </span>
                  </div>
                )}

                {latestChildAlarm.guardianAcknowledged ? (
                  <div className="p-3 bg-emerald-950/60 border border-emerald-700/50 rounded-xl text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        প্রদত্ত রেসপন্স: "{latestChildAlarm.guardianResponse || 'মেসেজ শুনেছি ও নিশ্চিত করলাম'}"
                      </span>
                    </div>
                    <span className="text-emerald-300 font-mono text-[11px]">ডেটাবেজে কাউন্ট হয়েছে</span>
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isSubmittingAck}
                        onClick={() => onAcknowledgeAlarm(latestChildAlarm, 'মেসেজ শুনেছি ও নিশ্চিত করলাম')}
                        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCheck className="w-4 h-4" />
                        <span>মেসেজ শুনেছি ও নিশ্চিত করলাম</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSubmittingAck}
                        onClick={() => onAcknowledgeAlarm(latestChildAlarm, 'আলহামদুলিল্লাহ, ভালোভাবে ক্লাস করুক')}
                        className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-lg border border-slate-700 transition cursor-pointer"
                      >
                        আলহামদুলিল্লাহ, ধন্যবাদ
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={guardianReplyText}
                        onChange={(e) => setGuardianReplyText(e.target.value)}
                        placeholder="অভিভাবকের নিজস্ব উত্তর বা মন্তব্য লিখুন..."
                        className="flex-1 text-xs px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSubmittingAck || !guardianReplyText.trim()}
                        onClick={() => onAcknowledgeAlarm(latestChildAlarm)}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-lg transition cursor-pointer flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>পাঠান</span>
                      </button>
                    </div>
                  </div>
                )}

                {guardianChildLogs.length > 1 && (
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="font-semibold text-slate-300">
                      মোট গেটপাস রেকর্ড: {toBengaliNumber(guardianChildLogs.length)}টি
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      সর্বশেষ: {new Date(latestChildAlarm.timestamp).toLocaleDateString('bn-BD')}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">আজকের নতুন কোনো গেটপাস এলার্ম নেই</div>
                  <p className="text-xs text-slate-400">
                    বিদ্যালয়ের ফটকে {student.nameBn}-এর আইডি কার্ড স্ক্যান হওয়া মাত্রই এখানে তাৎক্ষণিক অডিও বার্তা ও সময়সূচি বাজবে।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTestAudio(true)}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  ডেমো ভয়েস টেস্ট
                </button>
              </div>
            )}
          </div>

          {/* Daily Classroom Evaluation, Jadur Kagoj & Teacher Target Feedback */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <div className="text-xs font-semibold text-teal-800 flex items-center gap-1.5">
                  <span>শ্রেণিকক্ষ থেকে সরাসরি প্রাপ্ত রিপোর্ট</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{todayIso}</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-serif mt-0.5">
                  জাদুর কাগজ, দৈনিক পড়া মূল্যায়ন ও শিক্ষকের টার্গেট ফিডব্যাক
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="text-xs text-slate-600">সামগ্রিক প্রস্তুতি:</span>
                <span className="px-3 py-1 rounded-lg bg-[#0F1E3D] text-amber-300 text-xs font-bold">
                  {toBengaliNumber(studentClassroomStats.readinessPct)}%
                </span>
              </div>
            </div>

            {/* Positive Recognition Callout when marked today */}
            {todayDailyTracking?.positivePrep && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5 flex items-start gap-2.5 text-xs text-emerald-950">
                <Sparkles className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">আজ শ্রেণিতে প্রশংসা পেয়েছে (প্রস্তুতি ভালো ★): </span>
                  <span>
                    {todayDailyTracking.subjectNameBn
                      ? `${todayDailyTracking.subjectNameBn} ক্লাসে `
                      : ''}
                    চমৎকার প্রস্তুতির জন্য {todayDailyTracking.teacherNameBn || 'শিক্ষক'} প্রশংসা করেছেন।
                    {todayDailyTracking.noteBn ? ` মন্তব্য: "${todayDailyTracking.noteBn}"` : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Urgent Supportive Alert for Unprepared Lesson (today or within last 3 days) */}
            {(() => {
              const recentMissedLesson =
                todayDailyTracking?.lessonStatus === 'missed'
                  ? todayDailyTracking
                  : studentChecklistHistory.find((entry) => {
                      if (entry.lessonStatus !== 'missed' || !entry.date) return false;
                      const entryMs = Date.parse(`${entry.date}T00:00:00+06:00`);
                      const todayMs = Date.parse(`${todayIso}T00:00:00+06:00`);
                      if (!Number.isFinite(entryMs) || !Number.isFinite(todayMs)) return false;
                      const diffDays = (todayMs - entryMs) / (1000 * 60 * 60 * 24);
                      return diffDays >= 0 && diffDays <= 3;
                    }) || null;
              if (!recentMissedLesson) return null;
              const isTodayMissed = recentMissedLesson.date === todayIso;
              return (
                <div className="rounded-xl border-2 border-rose-300 bg-rose-50/90 p-4 flex items-start gap-3 text-xs text-rose-950 shadow-xs">
                  <BellRing className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-sm text-rose-900">
                      অভিভাবকের জন্য জরুরি পড়াশোনা বার্তা{' '}
                      <span className="text-xs font-semibold text-rose-700">
                        ({isTodayMissed ? 'আজ' : recentMissedLesson.date})
                      </span>
                    </div>
                    <p className="leading-relaxed">
                      সম্মানিত অভিভাবক, আপনার সন্তান{' '}
                      <strong>{student.nameBn}</strong>{' '}
                      {isTodayMissed ? 'আজ' : `${recentMissedLesson.date} তারিখে`} শ্রেণিতে নির্ধারিত পড়া
                      {recentMissedLesson.subjectNameBn
                        ? ` (${recentMissedLesson.subjectNameBn})`
                        : ''}{' '}
                      দিতে পারেনি।
                      {recentMissedLesson.teacherNameBn
                        ? ` · শিক্ষক: ${recentMissedLesson.teacherNameBn}`
                        : ''}
                    </p>
                    {recentMissedLesson.noteBn && (
                      <p className="text-rose-900 bg-white/70 border border-rose-200 rounded-lg px-2.5 py-1.5 font-medium">
                        শিক্ষকের মন্তব্য: &ldquo;{recentMissedLesson.noteBn}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] font-semibold text-rose-800">
                      পরামর্শ: অনুগ্রহ করে আজ বাসায় একটু সময় নিয়ে পড়াটি শান্তভাবে বুঝিয়ে ও রিভিশন করিয়ে দেবেন। কোনো অসুবিধা থাকলে শ্রেণিশিক্ষকের সাথে যোগাযোগ করুন।
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Alert when Jadur Kagoj missed today */}
            {todayDailyTracking?.jadurKagojMissed && !todayDailyTracking?.jadurKagojBrought && (
              <div className="rounded-xl border border-rose-300 bg-rose-50/80 p-3.5 flex items-start gap-2.5 text-xs text-rose-950">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">সতর্কবার্তা — আজ যাদুর কাগজ জমা দেয়নি: </span>
                  <span>
                    প্রতিদিন অন্যান্য বই-খাতার সাথে স্কুলে যাদুর কাগজ আনা বাধ্যতামূলক (ডেটা এন্ট্রি শেষে তা ক্লাসে ফেরত দেওয়া হয়)। আজ না আনায় শিক্ষার্থীর ৫-মাত্রিক &quot;জাদুর কাগজ ও রুটিন অনুসরণ&quot; স্কেল কমেছে (মোট না আনা:{' '}
                    {toBengaliNumber(studentClassroomStats.jadurKagojMissedCount)} দিন)।
                  </span>
                </div>
              </div>
            )}

            {/* 4 Daily & Cumulative Stat Boxes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70">
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>যাদুর কাগজ জমা / আনেনি</span>
                  <FileText className="w-4 h-4 text-indigo-700" />
                </div>
                <div className="text-lg font-bold text-slate-900 mt-1">
                  {toBengaliNumber(studentClassroomStats.jadurKagojBroughtCount)} দিন জমা
                </div>
                <div
                  className={`text-[11px] font-semibold mt-0.5 ${
                    todayDailyTracking?.jadurKagojMissed && !todayDailyTracking?.jadurKagojBrought
                      ? 'text-rose-700'
                      : 'text-indigo-800'
                  }`}
                >
                  আজ:{' '}
                  {todayDailyTracking?.jadurKagojBrought
                    ? 'জমা দিয়েছে ✓'
                    : todayDailyTracking?.jadurKagojMissed
                    ? 'আনেনি ✗'
                    : 'রেকর্ড হয়নি'}
                  {studentClassroomStats.jadurKagojMissedCount > 0
                    ? ` · মোট না আনা: ${toBengaliNumber(studentClassroomStats.jadurKagojMissedCount)} দিন`
                    : ''}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 bg-emerald-50/40">
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>সঠিক পূরণ ও এন্ট্রি ফেরত</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="text-lg font-bold text-emerald-900 mt-1">
                  {toBengaliNumber(studentClassroomStats.jadurKagojCompletedCount)} দিন পূরণ
                </div>
                <div className="text-[11px] font-semibold mt-0.5 text-emerald-800">
                  {todayDailyTracking?.jadurKagojDataEntered
                    ? 'আজ ডেটা এন্ট্রি হয়ে ফেরত ✓'
                    : todayDailyTracking?.jadurKagojCompleted
                    ? 'আজ সঠিকভাবে পূরণ ✓'
                    : `এন্ট্রি ফেরত: ${toBengaliNumber(studentClassroomStats.jadurKagojDataEnteredCount)} দিন`}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70">
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>শ্রেণি পড়া ও হোমওয়ার্ক</span>
                  <BookOpen className="w-4 h-4 text-teal-700" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  পড়া:{' '}
                  <span
                    className={
                      todayDailyTracking?.lessonStatus === 'missed'
                        ? 'text-rose-700'
                        : todayDailyTracking?.lessonStatus === 'passed'
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                    }
                  >
                    {todayDailyTracking?.lessonStatus === 'passed'
                      ? 'পেরেছে ✓'
                      : todayDailyTracking?.lessonStatus === 'missed'
                      ? 'পারে নাই'
                      : 'অপেক্ষমান'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  HW:{' '}
                  {todayDailyTracking?.homeworkStatus === 'done'
                    ? 'সম্পন্ন ✓'
                    : todayDailyTracking?.homeworkStatus === 'missed'
                    ? 'বাকি আছে'
                    : '—'}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 bg-amber-50/40">
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>হাতের লেখা ও প্রশংসা</span>
                  <PenTool className="w-4 h-4 text-rose-700" />
                </div>
                <div className="text-sm font-bold text-slate-900 mt-1">
                  {studentClassroomStats.handwritingStatus === 'below_standard' ||
                  studentClassroomStats.handwritingStatus === 'needs_improvement'
                    ? 'উন্নয়ন টার্গেট'
                    : studentClassroomStats.handwritingStatus === 'excellent'
                    ? 'উৎকৃষ্ট ✓'
                    : studentClassroomStats.handwritingStatus === 'satisfactory'
                    ? 'মানসম্মত ✓'
                    : 'স্বাভাবিক'}
                </div>
                <div className="text-[11px] text-amber-900 font-semibold mt-0.5">
                  প্রশংসা পেয়েছে: {toBengaliNumber(studentClassroomStats.positivePrepCount)} ★
                </div>
              </div>
            </div>

            {/* 5-Axis Scaling + Active Targets & Guardian Home Guidance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: 5-Axis Skill Bars */}
              <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#0F1E3D]" />
                    <span>শিক্ষার্থীর দক্ষতা স্কেল (৬টি মানদণ্ড)</span>
                  </span>
                  <span className="text-slate-500">১ (সহায়তা) — ৫ (চমৎকার)</span>
                </div>

                <div className="space-y-2.5 tabular-nums">
                  {SCALE_AXIS_META.map((axis) => {
                    const val = studentClassroomStats.scales[axis.key] ?? 3;
                    const pct = Math.round((val / 5) * 100);
                    return (
                      <div key={axis.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{axis.labelBn}</span>
                          <span className="font-bold text-slate-900">
                            {toBengaliNumber(val)}/৫ ({SCALE_LEVEL_LABELS[val]})
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              val <= 2
                                ? 'bg-rose-600'
                                : val === 3
                                ? 'bg-indigo-700'
                                : 'bg-emerald-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {axis.key === 'jadurKagoj' &&
                          (studentClassroomStats.jadurKagojBroughtCount > 0 ||
                            studentClassroomStats.jadurKagojMissedCount > 0) && (
                            <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2">
                              <span>
                                জমা: {toBengaliNumber(studentClassroomStats.jadurKagojBroughtCount)} দিন
                              </span>
                              <span>·</span>
                              <span>
                                পূরণ: {toBengaliNumber(studentClassroomStats.jadurKagojCompletedCount)} দিন
                              </span>
                              {studentClassroomStats.jadurKagojMissedCount > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-rose-700 font-bold">
                                    আনেনি: {toBengaliNumber(studentClassroomStats.jadurKagojMissedCount)} দিন (স্কেল হ্রাস)
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>

                {studentDevProfile?.teacherGoalNoteBn && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-700">
                    <strong className="text-slate-900">শিক্ষকের উন্নয়ন লক্ষ্য: </strong>
                    {studentDevProfile.teacherGoalNoteBn}
                  </div>
                )}
              </div>

              {/* Right: Active Targets + Recent Teacher Updates */}
              <div className="lg:col-span-6 space-y-3">
                <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-rose-700" />
                    <span>বাসায় বিশেষ যত্ন ও অনুশীলন নির্দেশনা</span>
                  </div>

                  {studentClassroomStats.activeTargets.length === 0 ? (
                    <p className="text-xs text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded-lg p-3">
                      আলহামদুলিল্লাহ, এই মুহূর্তে কোনো বকেয়া উন্নয়ন টার্গেট নেই। জাদুর কাগজের নিয়মিত রুটিন চালু রাখুন।
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {studentClassroomStats.activeTargets.map((t) => {
                        const meta = TARGET_AREA_META[t.area];
                        return (
                          <div
                            key={t.area}
                            className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 space-y-1 text-xs"
                          >
                            <div className="font-bold text-slate-900">{meta.labelBn}</div>
                            <div className="text-slate-700">
                              <strong>বাসায় করণীয়: </strong>
                              {meta.guardianTipBn}
                            </div>
                            {t.flaggedByNames.length > 0 && (
                              <div className="text-[11px] text-slate-500">
                                নির্দেশনাকারী শিক্ষক: {t.flaggedByNames.join(', ')}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {studentClassroomStats.recentEvents.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <div className="text-xs font-bold text-slate-900">
                      সাম্প্রতিক শ্রেণি মূল্যায়ন ও জাদুর কাগজ রেকর্ড
                    </div>
                    <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto text-xs">
                      {studentClassroomStats.recentEvents.slice(0, 6).map((ev) => (
                        <div key={ev.id} className="py-1.5">
                          <div className="font-semibold text-slate-800">{ev.summaryBn}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {ev.date} · {ev.teacherNameBn}
                            {ev.noteBn ? ` · "${ev.noteBn}"` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* LIVE 4-POINT DAILY CLASSROOM CHECKLIST (FROM CLASS TEACHER APP)  */}
          {/* =============================================================== */}
          <div
            data-testid="guardian-daily-4point-checklist"
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 text-indigo-700 rounded-xl">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 font-serif">
                    প্রতিদিনের ৪-দফা শ্রেণি চেকলিস্ট (শিক্ষকের লাইভ আপডেট)
                  </h3>
                  <p className="text-xs text-slate-500">
                    শ্রেণি শিক্ষক ক্লাস থেকে ইনপুট দেওয়ার সাথে সাথেই এখানে সন্তানের দৈনিক অবস্থা দেখতে পাবেন
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs tabular-nums">
                <span
                  className={`px-2.5 py-1 rounded-lg font-bold border ${
                    isShowingTodayChecklist
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : effectiveChecklistTracking
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {isShowingTodayChecklist
                    ? `আজকের আপডেট · ${formatBengaliDate(todayIso)}`
                    : effectiveChecklistTracking
                    ? `সর্বশেষ রেকর্ড · ${formatBengaliDate(effectiveChecklistTracking.date)}`
                    : `আজ (${formatBengaliDate(todayIso)}) অপেক্ষমাণ`}
                </span>
                {effectiveChecklistTracking?.teacherNameBn && (
                  <span className="text-slate-600 font-medium hidden sm:inline">
                    শিক্ষক: {effectiveChecklistTracking.teacherNameBn}
                  </span>
                )}
              </div>
            </div>

            {(() => {
              const entry = effectiveChecklistTracking;
              const hwDone =
                entry?.handwritingHomeworkSubmitted === true ||
                (entry?.handwritingHomeworkSubmitted === undefined && entry?.homeworkStatus === 'done');
              const hwMissed =
                entry?.handwritingHomeworkSubmitted === false ||
                (entry?.handwritingHomeworkSubmitted === undefined && entry?.homeworkStatus === 'missed');
              const lessonPassed = entry?.lessonStatus === 'passed';
              const lessonMissed = entry?.lessonStatus === 'missed';
              const isLate = entry?.arrivedLate === true;
              const isOnTime = entry?.arrivedLate === false;
              const ptAttended = entry?.attendedPt === true;
              const ptMissed = entry?.attendedPt === false;

              const checklistCards = [
                {
                  key: 'hw',
                  num: '১',
                  title: 'হাতের লেখা বা হোমওয়ার্ক',
                  statusText: hwDone ? 'জমা দিয়েছে ✓' : hwMissed ? 'জমা দেয়নি ✗' : 'অপেক্ষমাণ',
                  subText: hwDone
                    ? 'আজকের হাতের লেখা ও বাড়ির কাজ জমা সম্পন্ন'
                    : hwMissed
                    ? 'বাসায় হোমওয়ার্ক ও হাতের লেখায় যত্ন প্রয়োজন'
                    : 'শিক্ষক এখনো এন্ট্রি দেননি',
                  tone: hwDone
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                    : hwMissed
                    ? 'border-rose-300 bg-rose-50/80 text-rose-900'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700',
                  badgeClass: hwDone
                    ? 'text-emerald-700'
                    : hwMissed
                    ? 'text-rose-700'
                    : 'text-slate-500',
                },
                {
                  key: 'lesson',
                  num: '২',
                  title: 'ক্লাসের পড়া পেরেছে কিনা',
                  statusText: lessonPassed ? 'পড়া পেরেছে ✓' : lessonMissed ? 'পড়া পারেনি ✗' : 'অপেক্ষমাণ',
                  subText: lessonPassed
                    ? 'শ্রেণিতে প্রতিদিনের পড়া সঠিকভাবে দিয়েছে'
                    : lessonMissed
                    ? 'বাসায় আজকের পড়া পুনরায় অনুশীলন করান'
                    : 'শিক্ষক এখনো এন্ট্রি দেননি',
                  tone: lessonPassed
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                    : lessonMissed
                    ? 'border-rose-300 bg-rose-50/80 text-rose-900'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700',
                  badgeClass: lessonPassed
                    ? 'text-emerald-700'
                    : lessonMissed
                    ? 'text-rose-700'
                    : 'text-slate-500',
                },
                {
                  key: 'late',
                  num: '৩',
                  title: 'দেরিতে এসেছে কিনা',
                  statusText: isLate ? 'দেরিতে এসেছে ⏰' : isOnTime ? 'সময়মতো এসেছে ✓' : 'অপেক্ষমাণ',
                  subText: isLate
                    ? 'নির্ধারিত সময়ের পরে বিদ্যালয়ে উপস্থিত হয়েছে'
                    : isOnTime
                    ? 'নির্ধারিত সময়ে শ্রেণিকক্ষে উপস্থিত ছিল'
                    : 'শিক্ষক এখনো এন্ট্রি দেননি',
                  tone: isLate
                    ? 'border-amber-300 bg-amber-50/80 text-amber-950'
                    : isOnTime
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700',
                  badgeClass: isLate
                    ? 'text-amber-800'
                    : isOnTime
                    ? 'text-emerald-700'
                    : 'text-slate-500',
                },
                {
                  key: 'pt',
                  num: '৪',
                  title: 'পিটি-তে অংশগ্রহণ (PT)',
                  statusText: ptAttended ? 'অংশগ্রহণ করেছে ✓' : ptMissed ? 'অংশ নেয়নি ✗' : 'অপেক্ষমাণ',
                  subText: ptAttended
                    ? 'সকালের সমাবেশ ও শারীরিক কসরতে উপস্থিত ছিল'
                    : ptMissed
                    ? 'সকালের পিটি-তে উপস্থিত থাকতে পারেনি'
                    : 'শিক্ষক এখনো এন্ট্রি দেননি',
                  tone: ptAttended
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900'
                    : ptMissed
                    ? 'border-rose-300 bg-rose-50/80 text-rose-900'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700',
                  badgeClass: ptAttended
                    ? 'text-emerald-700'
                    : ptMissed
                    ? 'text-rose-700'
                    : 'text-slate-500',
                },
              ];

              return (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {checklistCards.map((item) => (
                      <div
                        key={item.key}
                        className={`rounded-xl border p-3.5 space-y-1.5 ${item.tone}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700">
                            {item.num}। {item.title}
                          </span>
                        </div>
                        <div className={`text-base font-extrabold ${item.badgeClass}`}>
                          {item.statusText}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug">{item.subText}</p>
                      </div>
                    ))}
                  </div>

                  {entry?.noteBn && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
                      <strong className="text-slate-900">শিক্ষকের নোট ({entry.date}): </strong>
                      <span>{entry.noteBn}</span>
                    </div>
                  )}

                  {studentChecklistHistory.length > 1 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="text-xs font-bold text-slate-700">
                        বিগত দিনের ৪-দফা চেকলিস্ট ইতিহাস (সর্বশেষ ৫ দিন)
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-1.5 px-2">তারিখ</th>
                              <th className="py-1.5 px-2 text-center">হাতের লেখা/HW</th>
                              <th className="py-1.5 px-2 text-center">পড়া</th>
                              <th className="py-1.5 px-2 text-center">সময়ানুবর্তিতা</th>
                              <th className="py-1.5 px-2 text-center">পিটি</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 tabular-nums">
                            {studentChecklistHistory.slice(0, 5).map((hist) => {
                              const hHw =
                                hist.handwritingHomeworkSubmitted === true ||
                                (hist.handwritingHomeworkSubmitted === undefined && hist.homeworkStatus === 'done')
                                  ? 'জমা ✓'
                                  : hist.handwritingHomeworkSubmitted === false ||
                                    (hist.handwritingHomeworkSubmitted === undefined && hist.homeworkStatus === 'missed')
                                  ? 'বাকি ✗'
                                  : '—';
                              const hLesson =
                                hist.lessonStatus === 'passed'
                                  ? 'পেরেছে ✓'
                                  : hist.lessonStatus === 'missed'
                                  ? 'পারেনি ✗'
                                  : '—';
                              const hLate =
                                hist.arrivedLate === true
                                  ? 'দেরি ⏰'
                                  : hist.arrivedLate === false
                                  ? 'সময়মতো ✓'
                                  : '—';
                              const hPt =
                                hist.attendedPt === true
                                  ? 'ছিল ✓'
                                  : hist.attendedPt === false
                                  ? 'ছিল না ✗'
                                  : '—';
                              return (
                                <tr key={hist.date} className="hover:bg-slate-50">
                                  <td className="py-1.5 px-2 font-medium text-slate-800 whitespace-nowrap">
                                    {formatBengaliDate(hist.date)}
                                  </td>
                                  <td className="py-1.5 px-2 text-center">{hHw}</td>
                                  <td className="py-1.5 px-2 text-center">{hLesson}</td>
                                  <td className="py-1.5 px-2 text-center">{hLate}</td>
                                  <td className="py-1.5 px-2 text-center">{hPt}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* =============================================================== */}
          {/* SEQUENTIAL DAILY CLASS DIARY FEED (প্রতিদিনের শ্রেণি ডাইরী)        */}
          {/* =============================================================== */}
          <div
            data-testid="guardian-daily-diary-feed"
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-50 text-amber-800 rounded-xl">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 font-serif">
                    প্রতিদিনের শ্রেণি ডাইরী (ধারাবাহিক বিবরণী)
                  </h3>
                  <p className="text-xs text-slate-500">
                    {classNameBn} {student.section ? `(${student.section} শাখা)` : ''} — শিক্ষকের লিখিত প্রতিদিনের পড়া ও বাড়ির কাজ ধারাবাহিকভাবে দেখুন
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold tabular-nums">
                  মোট ডাইরী: {toBengaliNumber(studentDailyDiaries.length)} দিন
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDiarySortOrder((prev) =>
                      prev === 'chronological' ? 'latest_first' : 'chronological'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>
                    {diarySortOrder === 'chronological'
                      ? 'ধারাবাহিক ক্রম (আগের → নতুন)'
                      : 'সাম্প্রতিক আগে (নতুন → আগের)'}
                  </span>
                </button>
              </div>
            </div>

            {studentDailyDiaries.length === 0 ? (
              <div className="py-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <BookOpen className="w-8 h-8 mx-auto text-slate-400" />
                <div className="text-sm font-bold text-slate-800">
                  এখনো কোনো দিনের শ্রেণি ডাইরী যুক্ত করা হয়নি
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  শ্রেণি শিক্ষক প্রতিদিনের ডাইরী এন্ট্রি করলেই এখানে তারিখ অনুযায়ী ধারাবাহিকভাবে বিষয়ভিত্তিক পড়া ও বাড়ির কাজ প্রদর্শিত হবে।
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {studentDailyDiaries.map((diary, idx) => {
                  const seqNum =
                    diarySortOrder === 'chronological'
                      ? idx + 1
                      : studentDailyDiaries.length - idx;
                  return (
                    <article
                      key={diary.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2.5 py-1 rounded-lg bg-[#0F1E3D] text-amber-300 text-xs font-bold tabular-nums">
                            ক্রম #{toBengaliNumber(seqNum)}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {formatBengaliDate(diary.date)}
                          </span>
                          <span className="text-xs text-slate-500 font-mono">({diary.date})</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          {diary.section && diary.section !== 'all' && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-semibold border border-indigo-200">
                              শাখা: {diary.section}
                            </span>
                          )}
                          <span>শিক্ষক: {diary.teacherNameBn || 'শ্রেণি শিক্ষক'}</span>
                        </div>
                      </div>

                      {diary.subjects && diary.subjects.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {diary.subjects.map((sub, sIdx) => (
                            <div
                              key={`${diary.id}-sub-${sIdx}`}
                              className="rounded-lg bg-white border border-slate-200 p-3 space-y-1 text-xs"
                            >
                              <div className="font-bold text-indigo-950 border-b border-slate-100 pb-1">
                                {toBengaliNumber(sIdx + 1)}। {sub.subjectNameBn || 'বিষয়'}
                              </div>
                              {sub.classWorkBn && (
                                <div className="text-slate-700">
                                  <strong className="text-slate-900">ক্লাসের পড়া: </strong>
                                  {sub.classWorkBn}
                                </div>
                              )}
                              {sub.homeWorkBn && (
                                <div className="text-emerald-900">
                                  <strong className="text-emerald-950">বাড়ির কাজ (HW): </strong>
                                  {sub.homeWorkBn}
                                </div>
                              )}
                              {sub.lessonNoteBn && (
                                <div className="text-amber-900">
                                  <strong className="text-amber-950">নোট: </strong>
                                  {sub.lessonNoteBn}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {diary.generalNoteBn && (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-950">
                          <strong>সাধারণ নির্দেশনা: </strong>
                          {diary.generalNoteBn}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Academic Progress Analytics & Subject Marks */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 8/12: Term Switcher + Subject Performance Chart & Table */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 font-serif">
                    বিষয়ভিত্তিক একাডেমিক প্রগ্রেস ও ফলাফল
                  </h3>
                  <p className="text-xs text-slate-500">
                    অ্যাডমিন কর্তৃক অনুমোদিত পরীক্ষাগুলোর প্রাপ্ত নম্বর ও মেধাক্রম বিবরণী
                  </p>
                </div>

                {isRoadmapResultsEnabled && permittedExamTerms.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {permittedExamTerms.map((term) => (
                      <button
                        key={term.id}
                        type="button"
                        onClick={() => setSelectedTermId(term.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition whitespace-nowrap cursor-pointer ${
                          selectedTermId === term.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {term.nameBn}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {!isRoadmapResultsEnabled || permittedExamTerms.length === 0 || !isSelectedTermPermitted ? (
                <div
                  data-testid="guardian-results-admin-locked-notice"
                  className="py-10 px-4 text-center space-y-2.5 bg-slate-50 rounded-xl border border-slate-200"
                >
                  <div className="w-11 h-11 mx-auto rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    অ্যাডমিন অনুমোদন সাপেক্ষে পরীক্ষার ফলাফল প্রকাশিত হবে
                  </div>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    প্রতিষ্ঠানের অ্যাডমিন বা প্রধান শিক্ষক অনুমোদন দিলে প্রতিটি নির্ধারিত পরীক্ষার বিষয়ভিত্তিক নম্বর, জিপিএ ও মেধাক্রম এখানে প্রদর্শিত হবে।
                  </p>
                </div>
              ) : hasVisibleEnteredMarks && visibleSelectedTermResult ? (
                <div className="space-y-5">
                  {visibleSelectedTermResult.isTotalMarksOnly ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 tabular-nums">
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">প্রাপ্ত মোট নম্বর</div>
                        <div className="text-lg font-extrabold text-indigo-950">
                          {toBengaliNumber(visibleSelectedTermResult.grandTotalObtained)} / {toBengaliNumber(visibleSelectedTermResult.totalFullMarks)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">শতকরা হার</div>
                        <div className="text-lg font-extrabold text-slate-900">
                          {toBengaliNumber(visibleSelectedTermResult.averageMarks)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">জিপিএ ও গ্রেড</div>
                        <div className="text-lg font-extrabold text-emerald-700">
                          {toBengaliNumber(visibleSelectedTermResult.gpa.toFixed(2))} ({visibleSelectedTermResult.overallGrade})
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">শ্রেণি মেধাক্রম</div>
                        <div className="text-lg font-extrabold text-amber-800">
                          {visibleSelectedTermResult.meritPositionBn}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={subjectChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                            <Tooltip
                              contentStyle={{
                                borderRadius: '10px',
                                border: '1px solid #cbd5e1',
                                fontSize: '12px',
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: '12px' }} />
                            <Bar dataKey="প্রাপ্ত" fill="#1e3a8a" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="সর্বোচ্চ" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                              <th className="py-2.5 px-2">বিষয়ের নাম</th>
                              <th className="py-2.5 px-2 text-center">পূর্ণমান</th>
                              <th className="py-2.5 px-2 text-center">প্রাপ্ত নম্বর</th>
                              <th className="py-2.5 px-2 text-center">শ্রেণি সর্বোচ্চ</th>
                              <th className="py-2.5 px-2 text-center">গ্রেড</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 tabular-nums">
                            {visibleSelectedTermResult.subjectRows.map((row) => (
                              <tr key={row.subject.id} className="hover:bg-slate-50">
                                <td className="py-2.5 px-2 font-semibold text-slate-900">{row.subject.nameBn}</td>
                                <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                                  {toBengaliNumber(row.fullMarks)}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono font-bold text-indigo-900">
                                  {row.totalObtained !== null ? toBengaliNumber(row.totalObtained) : '-'}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-slate-500">
                                  {row.classHighest !== null ? toBengaliNumber(row.classHighest) : '-'}
                                </td>
                                <td className="py-2.5 px-2 text-center font-bold text-emerald-700">
                                  {row.letterGrade}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700">
                    <strong className="text-slate-900">শ্রেণি শিক্ষকের মন্তব্য: </strong>
                    {visibleSelectedTermResult.teacherRemarks}
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center space-y-2 bg-slate-50 rounded-xl border border-slate-200">
                  <BookOpen className="w-9 h-9 mx-auto text-slate-400" />
                  <div className="text-sm font-bold text-slate-800">
                    {visibleSelectedTermResult?.examTitle || 'এই পরীক্ষার'} নম্বর এখনো প্রকাশিত হয়নি
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    শিক্ষক মার্ক এন্ট্রি সম্পন্ন করলেই এখানে বিষয়ভিত্তিক প্রগ্রেস চার্ট, প্রাপ্ত নম্বর এবং মেধাক্রম স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।
                  </p>
                </div>
              )}

              {/* Final Merit & Promotion Summary + Conditionally Enabled Guardian Comment */}
              {!isFinalMeritPermitted ? (
                <div
                  id="guardian-final-merit-section"
                  className="mt-4 pt-4 border-t border-slate-200"
                >
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-xs text-slate-700">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      <strong>চূড়ান্ত মেধাক্রম পত্র: </strong>
                      অ্যাডমিন অনুমোদন সাপেক্ষে চূড়ান্ত মেধাক্রম ও প্রমোশন ফলাফল প্রকাশিত হবে।
                    </span>
                  </div>
                </div>
              ) : (
                studentFinalMeritSummary &&
                (studentFinalMeritSummary.grandTotal !== null ||
                  Boolean(studentFinalMeritSummary.teacherComment) ||
                  studentFinalMeritSummary.guardianCommentEnabled ||
                  Boolean(studentFinalMeritSummary.guardianComment)) && (
                  <div
                    id="guardian-final-merit-section"
                    className="mt-4 pt-4 border-t border-slate-200 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 font-serif flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-indigo-700" />
                          <span>চূড়ান্ত মেধাক্রম ও প্রমোশন সারসংক্ষেপ</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          ১ম, ২য় ও ৩য় সেমিস্টার ফলাফলের ভিত্তিতে প্রস্তুতকৃত
                        </p>
                      </div>
                      <span className="text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1">
                        উত্তীর্ণ শ্রেণি: {studentFinalMeritSummary.nextClassDisplay}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-center border-collapse border border-slate-300">
                        <thead>
                          <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                            <th className="border-r border-slate-300 py-2 px-1.5">১ম সেমি মোট</th>
                            <th className="border-r border-slate-300 py-2 px-1.5">২য় সেমি মোট</th>
                            <th className="border-r border-slate-300 py-2 px-1.5">৩য় সেমি মোট</th>
                            <th className="border-r border-slate-300 py-2 px-1.5">সর্বমোট</th>
                            <th className="border-r border-slate-300 py-2 px-1.5">মেধাক্রম</th>
                            <th className="py-2 px-1.5">পরবর্তী রোল</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="font-bold text-slate-900 tabular-nums">
                            <td className="border-r border-slate-300 py-2.5 px-1.5">
                              {formatSlipMarkDisplay(studentFinalMeritSummary.sem1Value)}
                            </td>
                            <td className="border-r border-slate-300 py-2.5 px-1.5">
                              {formatSlipMarkDisplay(studentFinalMeritSummary.sem2Value)}
                            </td>
                            <td className="border-r border-slate-300 py-2.5 px-1.5">
                              {formatSlipMarkDisplay(studentFinalMeritSummary.sem3Value)}
                            </td>
                            <td className="border-r border-slate-300 py-2.5 px-1.5 text-indigo-900 font-extrabold">
                              {formatSlipMarkDisplay(studentFinalMeritSummary.grandTotal)}
                            </td>
                            <td className="border-r border-slate-300 py-2.5 px-1.5 text-emerald-800 font-extrabold">
                              {studentFinalMeritSummary.meritPositionDisplay}
                            </td>
                            <td className="py-2.5 px-1.5 text-slate-900 font-extrabold">
                              {studentFinalMeritSummary.nextRollDisplay}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {studentFinalMeritSummary.teacherComment && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
                        <strong className="text-slate-900">শিক্ষকের মন্তব্য: </strong>
                        <span>{studentFinalMeritSummary.teacherComment}</span>
                      </div>
                    )}

                    {/* GUARDIAN COMMENT & SIGNATURE SECTION — VISIBLE ONLY WHEN TEACHER ENABLES IT OR READ-ONLY IF SAVED */}
                    {studentFinalMeritSummary.guardianCommentEnabled ? (
                      <form
                        onSubmit={handleGuardianMeritCommentSubmit}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="guardian-merit-comment-input"
                            className="text-xs font-bold text-emerald-950 flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-4 h-4 text-emerald-700" />
                            <span>অভিভাবকের মন্তব্য ও স্বাক্ষর (চূড়ান্ত মেধাক্রম পত্রের জন্য)</span>
                          </label>
                          {studentFinalMeritSummary.slip?.guardianCommentAt && (
                            <span className="text-[11px] text-emerald-800 font-medium">
                              সর্বশেষ সংরক্ষণ:{' '}
                              {new Date(studentFinalMeritSummary.slip.guardianCommentAt).toLocaleDateString('bn-BD')}
                            </span>
                          )}
                        </div>

                        <textarea
                          id="guardian-merit-comment-input"
                          rows={2}
                          value={guardianMeritCommentDraft}
                          onChange={(e) => setGuardianMeritCommentDraft(e.target.value)}
                          placeholder="আপনার সন্তানের ফলাফল ও অগ্রগতি সম্পর্কে আপনার মূল্যবান মন্তব্য লিখুন..."
                          className="w-full text-sm border border-emerald-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-emerald-600"
                        />

                        <SignaturePadField
                          value={guardianMeritSignatureDraft}
                          onChange={(nextUrl) => setGuardianMeritSignatureDraft(nextUrl)}
                          title="অভিভাবকের ডিজিটাল স্বাক্ষর (আঙুল দিয়ে স্বাক্ষর করুন)"
                          description={
                            isValidStaffImageRef(guardianMeritSignatureDraft)
                              ? 'আপনার স্বাক্ষর সংযুক্ত আছে। চাইলে আঙুল দিয়ে নতুন করে স্বাক্ষর আঁকতে পারেন।'
                              : 'মন্তব্যের সাথে নিচের বক্সে আঙুল দিয়ে স্বাক্ষর করে জমা দিন — এটি চূড়ান্ত মেধাক্রম পত্রে বসবে।'
                          }
                          defaultOpen={!isValidStaffImageRef(guardianMeritSignatureDraft)}
                          compact
                          allowUpload
                          accentColor="emerald"
                          heightClass="h-32 sm:h-36"
                        />

                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-emerald-950 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={saveSigToProfile}
                            onChange={(e) => setSaveSigToProfile(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-emerald-400 text-emerald-700"
                          />
                          <span>এই স্বাক্ষরটি অভিভাবকের প্রোফাইলেও সংরক্ষণ করুন</span>
                        </label>

                        {guardianMeritFeedback && (
                          <div
                            className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg ${
                              guardianMeritFeedback.ok
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-rose-100 text-rose-900'
                            }`}
                          >
                            {guardianMeritFeedback.text}
                          </div>
                        )}

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={
                              guardianMeritSaving ||
                              (!guardianMeritCommentDraft.trim() &&
                                !isValidStaffImageRef(guardianMeritSignatureDraft))
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition disabled:opacity-50 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {guardianMeritSaving ? 'সংরক্ষণ হচ্ছে...' : 'মন্তব্য ও স্বাক্ষর সংরক্ষণ করুন'}
                            </span>
                          </button>
                        </div>
                      </form>
                    ) : studentFinalMeritSummary.guardianComment ||
                      isValidStaffImageRef(studentFinalMeritSummary.slip?.guardianSignatureUrl) ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                        <div className="space-y-1">
                          {studentFinalMeritSummary.guardianComment && (
                            <p>
                              <strong className="text-slate-900">অভিভাবকের মন্তব্য: </strong>
                              <span>{studentFinalMeritSummary.guardianComment}</span>
                            </p>
                          )}
                          {(studentFinalMeritSummary.slip?.guardianCommentBy ||
                            studentFinalMeritSummary.slip?.guardianCommentAt) && (
                            <p className="text-[11px] text-slate-500">
                              — {studentFinalMeritSummary.slip?.guardianCommentBy || 'অভিভাবক'}
                              {studentFinalMeritSummary.slip?.guardianCommentAt
                                ? ` (${new Date(studentFinalMeritSummary.slip.guardianCommentAt).toLocaleDateString('bn-BD')})`
                                : ''}
                            </p>
                          )}
                        </div>
                        {isValidStaffImageRef(studentFinalMeritSummary.slip?.guardianSignatureUrl) && (
                          <div className="shrink-0 text-center border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200">
                            <img
                              src={studentFinalMeritSummary.slip!.guardianSignatureUrl!}
                              alt="অভিভাবকের স্বাক্ষর"
                              className="h-10 max-w-[140px] object-contain mx-auto"
                            />
                            <div className="text-[10px] text-slate-500 border-t border-dotted border-slate-400 mt-0.5 pt-0.5">
                              অভিভাবকের স্বাক্ষর
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                )
              )}
            </div>

            {/* Right 4/12: Vision Snapshot, Syllabus, Events & Fee Status */}
            <div className="lg:col-span-4 space-y-5">
              {/* Future Career Snapshot */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-slate-500">স্বপ্ন ও ভবিষ্যৎ লক্ষ্য</div>
                  <button
                    type="button"
                    onClick={() => setDashboardSection('future_plan')}
                    className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                  >
                    পরিকল্পনা দেখুন →
                  </button>
                </div>
                <div className="text-lg font-bold text-slate-900 font-serif">{existingPlan.dreamCareer}</div>
                <p className="text-xs text-slate-600 leading-relaxed">"{existingPlan.motto}"</p>
                <div className="pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>মাইলফলক অর্জন</span>
                    <span className="font-bold text-slate-900">
                      {toBengaliNumber(milestoneProgress.achieved)} / {toBengaliNumber(milestoneProgress.total)} ({toBengaliNumber(milestoneProgress.percent)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${milestoneProgress.percent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Fee & Accounts Status */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                <div className="text-xs font-semibold text-slate-500">বিদ্যালয়ের বেতন ও ফি স্ট্যাটাস</div>
                {dueSummary ? (
                  <div className="space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between text-slate-600">
                      <span>মোট প্রদেয় বিল:</span>
                      <span className="font-mono font-semibold text-slate-900">
                        ৳{toBengaliNumber(dueSummary.totalBilled)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>পরিশোধিত:</span>
                      <span className="font-mono font-semibold text-emerald-700">
                        ৳{toBengaliNumber(dueSummary.totalPaid)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-100">
                      <span className="font-semibold text-slate-800">অবশিষ্ট বকেয়া:</span>
                      <span
                        className={`font-mono font-bold ${
                          dueSummary.totalDue > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {dueSummary.totalDue > 0 ? `৳${toBengaliNumber(dueSummary.totalDue)}` : 'পরিশোধিত'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">কোনো বকেয়া বিল তৈরি হয়নি।</p>
                )}
              </div>

              {/* Upcoming Events & Syllabus */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-500">আসন্ন একাডেমিক সূচি ও সিলেবাস</div>
                  <button
                    type="button"
                    onClick={() => setDashboardSection('academic_roadmap')}
                    className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer whitespace-nowrap"
                  >
                    একাডেমিক রোডম্যাপ →
                  </button>
                </div>
                {upcomingEvents.length > 0 ? (
                  <ul className="space-y-2.5 text-xs">
                    {upcomingEvents.map((ev) => (
                      <li key={ev.id} className="pb-2 border-b border-slate-100 last:border-b-0 last:pb-0">
                        <div className="font-semibold text-slate-900">{ev.title}</div>
                        <div className="text-slate-500 mt-0.5 tabular-nums">
                          {formatBengaliDate(ev.startDate)}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">
                    শ্রেণির {toBengaliNumber(classSyllabi.length)}টি বিষয়ের সিলেবাস সংরক্ষিত আছে।
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Virtual Badges & Performance Recognition Showcase */}
          <StudentBadgesPanel
            student={student}
            allTermResults={visibleAllTermResults}
            attendanceMetrics={attendanceMetrics}
            latestTermResult={visibleSelectedTermResult}
            resultsPermission={{
              enabled: isRoadmapResultsEnabled,
              allowedExamIds: allowedRoadmapExamIds,
            }}
            variant="summary"
            onViewAllBadges={() => setDashboardSection('achievements')}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 2: FUTURE PLAN & MILESTONES ROADMAP                         */}
      {/* =================================================================== */}
      {dashboardSection === 'future_plan' && (
        <div className="space-y-6">
          {planSaveNotice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{planSaveNotice}</span>
            </div>
          )}

          {/* Vision Statement Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-50 text-indigo-800 rounded-xl">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 font-serif">
                    {student.nameBn}-এর ভবিষ্যৎ লক্ষ্য ও জীবন পরিকল্পনা
                  </h3>
                  <p className="text-xs text-slate-500">
                    শিক্ষার্থী ও অভিভাবক যৌথভাবে জীবনের স্বপ্ন, অধ্যয়নের লক্ষ্য ও মাইলফলক নির্ধারণ করতে পারবেন
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setVisionDraft(existingPlan);
                  setIsEditingVision(!isEditingVision);
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditingVision ? 'বাতিল করুন' : 'স্বপ্ন ও লক্ষ্য সম্পাদনা'}</span>
              </button>
            </div>

            {isEditingVision ? (
              <div className="space-y-4 text-xs sm:text-sm">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1.5">
                    বড় হয়ে কী হতে চাই (ভবিষ্যৎ পেশা ও লক্ষ্য):
                  </label>
                  <input
                    type="text"
                    value={visionDraft.dreamCareer}
                    onChange={(e) => setVisionDraft({ ...visionDraft, dreamCareer: e.target.value })}
                    placeholder="যেমন: চিকিৎসক, প্রকৌশলী, হাফেজে কুরআন বা আদর্শ শিক্ষক"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none font-semibold text-slate-900"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {CAREER_SUGGESTIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setVisionDraft({ ...visionDraft, dreamCareer: item })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                          visionDraft.dreamCareer === item
                            ? 'bg-indigo-900 text-white border-indigo-900'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1.5">
                      প্রতিদিন পড়াশোনার লক্ষ্য (ঘণ্টা):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={visionDraft.dailyStudyHoursGoal || 3}
                      onChange={(e) =>
                        setVisionDraft({
                          ...visionDraft,
                          dailyStudyHoursGoal: Number(e.target.value) || 3,
                        })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1.5">
                      বিশেষ মনোযোগের বিষয়সমূহ (কমা দিয়ে লিখুন):
                    </label>
                    <input
                      type="text"
                      value={(visionDraft.focusSubjects || []).join(', ')}
                      onChange={(e) =>
                        setVisionDraft({
                          ...visionDraft,
                          focusSubjects: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="যেমন: গণিত, ইংরেজি, বিজ্ঞান"
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1.5">
                    জীবনের অনুপ্রেরণামূলক অঙ্গীকার / আদর্শ বাক্য:
                  </label>
                  <textarea
                    rows={2}
                    value={visionDraft.motto}
                    onChange={(e) => setVisionDraft({ ...visionDraft, motto: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      saveFuturePlan(visionDraft, '✓ ভবিষ্যৎ লক্ষ্য ও অধ্যয়ন পরিকল্পনা সংরক্ষিত হয়েছে!');
                      setIsEditingVision(false);
                    }}
                    className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>পরিকল্পনা সেভ করুন</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="md:col-span-2 bg-slate-50 rounded-xl border border-slate-200 p-5 space-y-2.5">
                  <div className="text-xs font-semibold text-indigo-800">ভবিষ্যৎ জীবনের স্বপ্ন</div>
                  <div className="text-2xl font-bold text-slate-900 font-serif">{existingPlan.dreamCareer}</div>
                  <p className="text-sm text-slate-600 leading-relaxed">"{existingPlan.motto}"</p>
                  {existingPlan.focusSubjects && existingPlan.focusSubjects.length > 0 && (
                    <div className="pt-2 text-xs text-slate-600">
                      <strong className="text-slate-800">বিশেষ গুরুত্বের বিষয়: </strong>
                      {existingPlan.focusSubjects.join(' · ')}
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">দৈনিক অধ্যয়নের লক্ষ্য</div>
                    <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                      দৈনিক {toBengaliNumber(existingPlan.dailyStudyHoursGoal || 3)} ঘণ্টা
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1 tabular-nums">
                      <span>মাইলফলক অগ্রগতি</span>
                      <span className="font-bold text-emerald-700">{toBengaliNumber(milestoneProgress.percent)}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${milestoneProgress.percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Add Milestone + Roadmap List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddMilestone}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit"
            >
              <h4 className="text-base font-bold text-slate-900 font-serif flex items-center gap-2">
                <Target className="w-4 h-4 text-indigo-700" />
                <span>নতুন লক্ষ্য ও মাইলফলক যুক্ত করুন</span>
              </h4>
              <p className="text-xs text-slate-500">
                আসন্ন পরীক্ষা, হিফজ, হাতের লেখা বা দক্ষতা অর্জনের ছোট ছোট ধাপ লিখে রাখুন।
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">লক্ষ্যের বিবরণ *</label>
                <input
                  type="text"
                  required
                  value={newMilestoneTitle}
                  onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  placeholder="যেমন: গণিতে ৯৫+ নম্বর অর্জন করা"
                  className="w-full text-xs sm:text-sm px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">লক্ষ্যমাত্রার বছর</label>
                  <input
                    type="text"
                    value={newMilestoneYear}
                    onChange={(e) => setNewMilestoneYear(e.target.value)}
                    placeholder="২০২৬"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">বিভাগ</label>
                  <select
                    value={newMilestoneCategory}
                    onChange={(e) => setNewMilestoneCategory(e.target.value as StudentMilestone['category'])}
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    {MILESTONE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">করণীয় নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={newMilestoneNote}
                  onChange={(e) => setNewMilestoneNote(e.target.value)}
                  placeholder="যেমন: প্রতিদিন ১ ঘণ্টা বেশি অনুশীলন"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>লক্ষ্য তালিকাভুক্ত করুন</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h4 className="text-base font-bold text-slate-900 font-serif">
                  নির্ধারিত মাইলফলক তালিকা ({toBengaliNumber((existingPlan.milestones || []).length)})
                </h4>
                <span className="text-xs text-slate-500">অবস্থা বদলাতে বাম পাশের আইকনে ক্লিক করুন</span>
              </div>

              {(existingPlan.milestones || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  এখনো কোনো মাইলফলক যুক্ত করা হয়নি। বাম পাশের ফর্ম থেকে প্রথম লক্ষ্য যুক্ত করুন।
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {(existingPlan.milestones || []).map((ms) => {
                    const catLabel =
                      MILESTONE_CATEGORIES.find((c) => c.id === ms.category)?.label || 'লক্ষ্য';
                    return (
                      <li key={ms.id} className="py-3.5 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => handleCycleMilestoneStatus(ms.id)}
                            title="অবস্থা পরিবর্তন করুন"
                            className="mt-0.5 cursor-pointer shrink-0"
                          >
                            {ms.status === 'achieved' ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            ) : ms.status === 'in_progress' ? (
                              <Clock className="w-5 h-5 text-amber-600" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-400 hover:text-indigo-600" />
                            )}
                          </button>

                          <div>
                            <div
                              className={`text-sm font-semibold ${
                                ms.status === 'achieved' ? 'text-slate-500 line-through' : 'text-slate-900'
                              }`}
                            >
                              {ms.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                              <span>{catLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">লক্ষ্য: {ms.targetYear}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${
                                  ms.status === 'achieved'
                                    ? 'text-emerald-700'
                                    : ms.status === 'in_progress'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                                }`}
                              >
                                {ms.status === 'achieved'
                                  ? 'অর্জিত'
                                  : ms.status === 'in_progress'
                                  ? 'চলমান'
                                  : 'পরিকল্পিত'}
                              </span>
                            </div>
                            {ms.note && <p className="text-xs text-slate-600 mt-1">{ms.note}</p>}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteMilestone(ms.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer shrink-0"
                          title="মুছে ফেলুন"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 3: VIRTUAL BADGES & ACHIEVEMENT MEMORIES GALLERY            */}
      {/* =================================================================== */}
      {dashboardSection === 'achievements' && (
        <div className="space-y-6">
          <StudentBadgesPanel
            student={student}
            allTermResults={visibleAllTermResults}
            attendanceMetrics={attendanceMetrics}
            latestTermResult={visibleSelectedTermResult}
            resultsPermission={{
              enabled: isRoadmapResultsEnabled,
              allowedExamIds: allowedRoadmapExamIds,
            }}
            variant="full"
          />

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 font-serif">
                  {student.nameBn}-এর কৃতিত্ব, পুরস্কার ও স্মৃতির অ্যালবাম
                </h3>
                <p className="text-xs text-slate-500">
                  স্কুল জীবনের মেডেল, সনদপত্র, প্রতিযোগিতার বিজয় ও প্রিয় মুহূর্তের ছবি চিরস্থায়ীভাবে সংরক্ষণ করুন
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddAchievement(!showAddAchievement)}
              className="px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {showAddAchievement ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showAddAchievement ? 'ফর্ম বন্ধ করুন' : 'নতুন কৃতিত্ব / স্মৃতি যোগ করুন'}</span>
            </button>
          </div>

          {showAddAchievement && (
            <form
              onSubmit={handleAddAchievement}
              className="bg-white rounded-2xl border border-indigo-200 p-5 sm:p-6 space-y-4 text-xs sm:text-sm"
            >
              <div className="font-bold text-slate-900 font-serif text-base pb-2 border-b border-slate-200">
                নতুন অর্জন বা স্মৃতির বিবরণ লিখুন
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    কৃতিত্ব বা স্মৃতির শিরোনাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={achTitle}
                    onChange={(e) => setAchTitle(e.target.value)}
                    placeholder="যেমন: বার্ষিক ক্রীড়া প্রতিযোগিতায় ১ম স্থান বা শ্রেণিতে সেরা উপস্থিতি"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">তারিখ</label>
                  <input
                    type="date"
                    value={achDate}
                    onChange={(e) => setAchDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">বিভাগ</label>
                  <select
                    value={achCategory}
                    onChange={(e) => setAchCategory(e.target.value as StudentAchievement['category'])}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                  >
                    {ACHIEVEMENT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">প্রদানকারী / আয়োজক</label>
                  <input
                    type="text"
                    value={achAwardedBy}
                    onChange={(e) => setAchAwardedBy(e.target.value)}
                    placeholder={schoolInfo.name}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">স্মৃতির গল্প ও বিবরণ</label>
                <textarea
                  rows={2}
                  value={achDescription}
                  onChange={(e) => setAchDescription(e.target.value)}
                  placeholder="এই অর্জনের দিনের বিশেষ স্মৃতি বা অনুভূতি লিখে রাখুন..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-3">
                  <label className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-semibold text-xs rounded-xl cursor-pointer flex items-center gap-1.5 transition">
                    <ImageIcon className="w-4 h-4 text-indigo-700" />
                    <span>{achPhotoUrl ? 'ছবি পরিবর্তন করুন' : 'পুরস্কার বা স্মৃতির ছবি আপলোড'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAchievementPhotoSelect}
                      className="hidden"
                    />
                  </label>
                  {achPhotoUrl && (
                    <div className="w-12 h-12 rounded-lg overflow-hidden border border-slate-300">
                      <img src={achPhotoUrl} alt="সংযুক্ত ছবি" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={achSaving}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{achSaving ? 'সংরক্ষণ হচ্ছে...' : 'অ্যালবামে সেভ করুন'}</span>
                </button>
              </div>
            </form>
          )}

          {achievementsList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <Award className="w-12 h-12 mx-auto text-amber-500" />
              <div className="text-base font-bold text-slate-900 font-serif">
                এখনো কোনো কৃতিত্বের স্মৃতি সংরক্ষিত হয়নি
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                পুরস্কার প্রাপ্তির মুহূর্ত, সনদপত্র, সাংস্কৃতিক অনুষ্ঠান কিংবা পরীক্ষায় ভালো ফলাফলের ছবি ও গল্প এখানে সংরক্ষণ করে রাখুন যাতে শিক্ষার্থী ও অভিভাবক সবসময় দেখতে পারেন।
              </p>
              <button
                type="button"
                onClick={() => setShowAddAchievement(true)}
                className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>প্রথম কৃতিত্ব যোগ করুন</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {achievementsList.map((ach) => {
                const catLabel =
                  ACHIEVEMENT_CATEGORIES.find((c) => c.id === ach.category)?.label || 'কৃতিত্ব';
                return (
                  <article
                    key={ach.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div
                        onClick={() => setLightboxAchievement(ach)}
                        className="relative aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer group"
                      >
                        {ach.photoUrl ? (
                          <img
                            src={ach.photoUrl}
                            alt={ach.title}
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-slate-800 to-indigo-950 flex flex-col items-center justify-center p-4 text-center text-white">
                            <Award className="w-10 h-10 text-amber-400 mb-2" />
                            <span className="text-xs font-medium text-slate-200 line-clamp-2">{ach.title}</span>
                          </div>
                        )}
                        <div className="absolute top-2.5 right-2.5 p-1.5 bg-slate-950/70 text-white rounded-lg opacity-0 group-hover:opacity-100 transition">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>{catLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBengaliDate(ach.date)}</span>
                        </div>
                        <h4 className="text-base font-bold text-slate-900 font-serif">{ach.title}</h4>
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">{ach.description}</p>
                      </div>
                    </div>

                    <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span className="truncate">{ach.awardedBy || schoolInfo.name}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteAchievement(ach.id)}
                        className="text-slate-400 hover:text-rose-600 p-1 rounded cursor-pointer"
                        title="মুছে ফেলুন"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 5: MONER BARI (মনের বাড়ি — আত্মবিশ্বাস ও মনন চর্চা)        */}
      {/* =================================================================== */}
      {dashboardSection === 'moner_bari' && (
        <MonerBariView
          student={student}
          dreamCareer={existingPlan.dreamCareer}
          dailyStudyHoursGoal={existingPlan.dailyStudyHoursGoal}
          onSaveMonerBari={(nextData) =>
            updateStudent({
              ...student,
              monerBari: nextData,
            })
          }
          onOpenIccheDana={() => setDashboardSection('icche_dana')}
        />
      )}

      {/* =================================================================== */}
      {/* SECTION 1B: DIGITAL LIBRARY (ডিজিটাল লাইব্রেরি — বই ও পিডিএফ ডাউনলোড) */}
      {/* =================================================================== */}
      {dashboardSection === 'digital_library' && (
        <DigitalLibraryView
          mode="student"
          defaultClassId={student.classId}
          embedded
        />
      )}

      {/* =================================================================== */}
      {/* SECTION 6: ICCHE DANA (ইচ্ছে ডানা — AI স্বপ্নের ফটো গ্যালারি)       */}
      {/* =================================================================== */}
      {dashboardSection === 'icche_dana' && (
        <EcheDanaGallery
          student={studentWithCloudDream}
          classNameBn={classNameBn}
          schoolName={schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          dreamCareer={existingPlan.dreamCareer}
          dailyStudyHoursGoal={existingPlan.dailyStudyHoursGoal}
          planSaveNotice={planSaveNotice}
          onSelectDreamCareer={(careerTag) =>
            saveFuturePlan(
              { ...existingPlan, dreamCareer: careerTag },
              `✓ "${careerTag}" আপনার প্রধান স্বপ্ন হিসেবে সেট হয়েছে!`
            )
          }
          onOpenMonerBari={() => setDashboardSection('moner_bari')}
        />
      )}

      {/* =================================================================== */}
      {/* SECTION 7: TIME MANAGEMENT (সময় ব্যবস্থাপনা ও দৈনিক রুটিন)         */}
      {/* =================================================================== */}
      {dashboardSection === 'time_management' && (
        <TimeManagementView
          student={student}
          dailyStudyHoursGoal={existingPlan.dailyStudyHoursGoal}
          onSaveTimeManagement={(nextData) =>
            updateStudent({
              ...student,
              timeManagement: nextData,
            })
          }
          onOpenMonerBari={() => setDashboardSection('moner_bari')}
          onOpenIccheDana={() => setDashboardSection('icche_dana')}
        />
      )}

      {/* =================================================================== */}
      {/* SECTION 8: ACADEMIC MILESTONE ROADMAP (সিলেবাস ও পাঠ্যক্রম রোডম্যাপ) */}
      {/* =================================================================== */}
      {dashboardSection === 'academic_roadmap' && (
        <AcademicMilestoneRoadmap
          student={student}
          classNameBn={classNameBn}
          subjects={classObj?.defaultSubjects || []}
          examTerms={examTerms}
          syllabi={classSyllabi}
          onSaveRoadmap={(nextData) =>
            updateStudent({
              ...student,
              academicRoadmap: nextData,
            })
          }
          onOpenTimeManagement={() => setDashboardSection('time_management')}
        />
      )}

      {/* =================================================================== */}
      {/* DEDICATED NOTICE BOARD TAB (Honor Crest Recipients + 1-Page A4 Print)*/}
      {/* =================================================================== */}
      {dashboardSection === 'notice_board' && (
        <div className="space-y-4">
          <HonorCrestNoticeBoardCard variant="dashboard" />
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 4: DIGITAL ID CARD, PASSWORD & SCHOOL MESSAGE               */}
      {/* =================================================================== */}
      {dashboardSection === 'id_and_contact' && (
        <div className="space-y-6">
          {/* Student ID Cards Front & Back (Official photos locked from student edits) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3 flex flex-col items-center">
              <div className="w-full flex items-center justify-between pb-2 border-b border-slate-200 text-xs">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-indigo-700" />
                  <span>স্মার্ট আইডি কার্ড (এপিঠ)</span>
                </span>
                <span className="text-slate-500 font-mono tabular-nums">আইডি: {portalId}</span>
              </div>

              <StudentIDCardSlip
                student={student}
                classNameBn={classNameBn}
                schoolInfo={schoolInfo}
                side="front"
                academicYear={selectedYear || '২০২৬'}
              />
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 space-y-3 flex flex-col items-center">
              <div className="w-full flex items-center justify-between pb-2 border-b border-slate-200 text-xs">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-rose-600" />
                  <span>পিতা-মাতার পরিচয় কার্ড (ওপিঠ)</span>
                </span>
                <span className="text-slate-500">জরুরি যোগাযোগ</span>
              </div>

              <StudentIDCardSlip
                student={student}
                classNameBn={classNameBn}
                schoolInfo={schoolInfo}
                side="back"
                academicYear={selectedYear || '২০২৬'}
              />
            </div>
          </div>

          {/* Guardian Saved Digital Signature Card (Finger Draw + Upload) */}
          <div className="space-y-2">
            <SignaturePadField
              value={guardianProfileSigDraft}
              onChange={(nextUrl, meta) => {
                setGuardianProfileSigDraft(nextUrl);
                if (meta?.cleared) {
                  void handleSaveGuardianProfileSignature('');
                }
              }}
              onExplicitSave={(nextUrl) => handleSaveGuardianProfileSignature(nextUrl)}
              explicitSaveLabel="প্রোফাইলে স্বাক্ষর সংরক্ষণ করুন"
              isExplicitSaving={guardianProfileSigSaving}
              title="অভিভাবকের ডিজিটাল স্বাক্ষর (প্রোফাইলে সংরক্ষণ করুন)"
              description="মোবাইলে হাতের আঙুল দিয়ে স্বাক্ষর করে রাখলে চূড়ান্ত রেজাল্ট, মন্তব্য ও বিদ্যালয়ের প্রয়োজনীয় ফর্মে দ্রুত ব্যবহার করতে পারবেন।"
              allowUpload
              accentColor="emerald"
            />
            {guardianProfileSigFeedback && (
              <div
                className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                  guardianProfileSigFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {guardianProfileSigFeedback.text}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Password / Security PIN Update */}
            <form
              onSubmit={handleUpdatePersonalPin}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5"
            >
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm font-serif">
                <Lock className="w-4 h-4 text-indigo-700" />
                <span>নিজস্ব ইউনিক আইডি ও পাসওয়ার্ড (পিন) পরিচালনা</span>
              </div>
              <p className="text-xs text-slate-500">
                আপনার ইউনিক লগইন আইডি <strong className="font-mono text-slate-800">{portalId}</strong>। নিরাপত্তার জন্য নিজের পছন্দমতো গোপন পাসওয়ার্ড/পিন (কমপক্ষে ৪ ডিজিট) সেট করতে পারেন।
              </p>

              {pinSavedFeedback && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-semibold text-emerald-900">
                  {pinSavedFeedback}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  minLength={4}
                  required
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="নতুন পাসওয়ার্ড বা পিন (কমপক্ষে ৪ অক্ষর)"
                  className="flex-1 text-sm px-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-900"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-xs rounded-xl transition cursor-pointer whitespace-nowrap"
                >
                  পাসওয়ার্ড আপডেট
                </button>
              </div>
            </form>

            {/* Leave / Message to Headmaster */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm font-serif">
                <Send className="w-4 h-4 text-emerald-600" />
                <span>প্রধান শিক্ষকের নিকট ছুটি বা জরুরি বার্তা</span>
              </div>
              <p className="text-xs text-slate-500">
                অসুস্থতা, অগ্রিম ছুটি বা জরুরি বিষয়ে সরাসরি বিদ্যালয় কর্তৃপক্ষকে জানান।
              </p>

              {leaveSubmitted ? (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-950 text-xs font-semibold flex items-center justify-between">
                  <span>✓ আপনার বার্তাটি প্রধান শিক্ষকের ডেস্কে পাঠানো হয়েছে!</span>
                  <button
                    type="button"
                    onClick={() => setLeaveSubmitted(false)}
                    className="text-emerald-800 underline text-xs cursor-pointer"
                  >
                    নতুন বার্তা
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={leaveNote}
                    onChange={(e) => setLeaveNote(e.target.value)}
                    placeholder="ছুটির কারণ বা জরুরি বার্তা লিখুন..."
                    className="w-full text-xs sm:text-sm border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!leaveNote.trim()) return;
                      setLeaveSubmitted(true);
                      setLeaveNote('');
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>বার্তা প্রেরণ করুন</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Read-only School Office Device Lock Status (Requires Official Password to Unlock) */}
          {isDeviceLocked && (
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <span>
                  এই স্মার্টফোনটি বর্তমানে <strong>{student.nameBn}</strong>-এর ড্যাশবোর্ডে স্থায়ীভাবে লক করা আছে। অন্য অ্যাকাউন্টে প্রবেশ বা পরিবর্তন শুধুমাত্র স্কুল অফিস প্রিন্সিপালের অনুমোদন বা রিমোট আনলকের মাধ্যমে সম্পন্ন হয়।
                </span>
              </div>
              {onRequestOfficeUnlock && (
                <button
                  type="button"
                  data-testid="student-card-office-unlock"
                  onClick={onRequestOfficeUnlock}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white font-semibold text-xs shrink-0 self-start sm:self-center cursor-pointer transition"
                >
                  অফিস পাসওয়ার্ডে আনলক
                </button>
              )}
            </div>
          )}

          {/* Compact Collapsible Audio & Connection Helper inside Settings/ID Card tab */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Globe className={`w-4 h-4 ${isServerSyncConnected ? 'text-emerald-600' : 'text-amber-600'}`} />
                <span>
                  লাইভ গেটপাস সংযোগ:{' '}
                  <strong className={isServerSyncConnected ? 'text-emerald-700' : 'text-amber-700'}>
                    {isServerSyncConnected ? 'সচল ও যুক্ত' : 'যুক্ত হচ্ছে'}
                  </strong>
                  {' · '}
                  ভয়েস স্পিকার:{' '}
                  <strong className={isHardwareAudioTrulyActive ? 'text-emerald-700' : 'text-slate-800'}>
                    {isHardwareAudioTrulyActive ? 'সক্রিয়' : 'ট্যাপ করে চালু করুন'}
                  </strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {cloudUser && cloudUser.emailVerified ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard.writeText(cloudUser.uid).then(() => {
                          setCopiedUid(true);
                          setTimeout(() => setCopiedUid(false), 3000);
                        }).catch(() => {});
                      }
                    }}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                    title={`Google ক্লাউড সিঙ্ক সক্রিয় (${cloudUser.email}) — ভিন্ন জিমেইল হলে UID অফিসে দিন`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedUid ? 'UID কপি সম্পন্ন ✓' : `ক্লাউড সচল · UID কপি`}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={cloudConnecting}
                    onClick={async () => {
                      setCloudConnecting(true);
                      try {
                        await connectCloudSync();
                      } finally {
                        setCloudConnecting(false);
                      }
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{cloudConnecting ? 'যুক্ত হচ্ছে...' : 'Google ক্লাউড সিঙ্ক চালু'}</span>
                  </button>
                )}
                {onWakeAudio && (
                  <button
                    type="button"
                    onClick={() => void onWakeAudio()}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition cursor-pointer"
                  >
                    {wakeAudioFeedback === 'waking'
                      ? 'সজাগ হচ্ছে...'
                      : wakeAudioFeedback === 'awake'
                      ? 'অডিও সজাগ ✓'
                      : 'অডিও সজাগ করুন'}
                  </button>
                )}
                {onReconnectRealtime && (
                  <button
                    type="button"
                    onClick={onReconnectRealtime}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition cursor-pointer"
                  >
                    সংযোগ রিফ্রেশ
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCompactSupportDrawer((v) => !v)}
                  className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer px-2 py-1"
                >
                  {showCompactSupportDrawer ? 'বন্ধ করুন' : 'সংক্ষিপ্ত বিবরণ'}
                </button>
              </div>
            </div>

            {showCompactSupportDrawer && (
              <div className="mt-3 pt-3 border-t border-slate-100 max-h-40 overflow-y-auto space-y-1.5 text-xs text-slate-600">
                {(realtimeDiagnostics?.logs || []).slice(0, 6).map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-50 last:border-b-0">
                    <span className="truncate">{entry.message}</span>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {new Date(entry.at).toLocaleTimeString('bn-BD')}
                    </span>
                  </div>
                ))}
                {(realtimeDiagnostics?.logs || []).length === 0 && (
                  <div className="text-slate-500">সকল সিস্টেম স্বাভাবিক ও সংযুক্ত আছে।</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visual 'How to Install' Modal (Android & iOS Home Screen Guide) */}
      <HowToInstallModal
        isOpen={showInstallLockModal}
        onClose={() => setShowInstallLockModal(false)}
        studentName={student.nameBn}
        studentShortName={getShortStudentAppName(student.nameBn)}
        studentAvatarUrl={student.avatarUrl ? customAppIconPreview : undefined}
        portalId={portalId}
        defaultPlatform={isIOS ? 'ios' : 'android'}
        isDeviceLocked={isDeviceLocked}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isInAppBrowser={isInAppBrowser}
        chromeIntentUrl={chromeIntentUrl}
        onTriggerNativeInstall={install}
      />

      {/* Fullscreen Lightbox for Achievement Memories */}
      {lightboxAchievement && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightboxAchievement(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <div className="text-sm font-bold text-slate-900 font-serif">{lightboxAchievement.title}</div>
              <button
                type="button"
                onClick={() => setLightboxAchievement(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {lightboxAchievement.photoUrl && (
              <div className="bg-slate-950 max-h-[60vh] flex items-center justify-center overflow-hidden">
                <img
                  src={lightboxAchievement.photoUrl}
                  alt={lightboxAchievement.title}
                  className="max-h-[60vh] w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}
            <div className="p-5 space-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{formatBengaliDate(lightboxAchievement.date)}</span>
                <span aria-hidden="true">·</span>
                <span>{lightboxAchievement.awardedBy || schoolInfo.name}</span>
              </div>
              <p className="text-slate-700 leading-relaxed">{lightboxAchievement.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

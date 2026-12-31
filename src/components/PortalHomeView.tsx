import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  GraduationCap,
  Briefcase,
  Lock,
  UserPlus,
  LogIn,
  ArrowLeft,
  ArrowRight,
  Calendar,
  BookOpen,
  QrCode,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Building2,
  Award,
  HelpCircle,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PortalAuthSession, PortalRole, Student } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { HonorCrestNoticeBoardCard } from './HonorCrestNoticeBoardCard';
import { SchoolSocialLinks } from './SchoolSocialLinks';
import { getStudentPortalId, normalizeBengaliDigits, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { INITIAL_STUDENTS } from '../data/defaultData';
import {
  authenticateLocally,
  safeFetchJson,
} from '../utils/portalAuthFallback';
import { setGuardianLiveWatchActive, unlockMobileAudioAndSpeech } from '../utils/gatepassAudio';

interface PortalHomeViewProps {
  onLoginSuccess: (
    session: PortalAuthSession,
    matchedStudent?: Student | null,
    serverAlwaysLock?: boolean
  ) => void;
  initialPortal?: PortalRole;
}

export const PortalHomeView: React.FC<PortalHomeViewProps> = ({
  onLoginSuccess,
  initialPortal = 'student',
}) => {
  const { schoolInfo, classes, students, staffAccounts, updateStudent } = useSchool();

  const [activeHomeTab, setActiveHomeTab] = useState<'home' | 'notice_board'>('home');
  const [selectedPortal, setSelectedPortal] = useState<PortalRole>(initialPortal);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetStatus, setResetStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
    suggestedRole?: PortalRole;
  } | null>(null);

  // Sign-In Form States
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [studentLoginClassId, setStudentLoginClassId] = useState('all');

  // Invite Link Paste / Launcher State
  const [pastedInviteInput, setPastedInviteInput] = useState('');

  // Student Sign-Up / Activation States
  const [studentSignupMode, setStudentSignupMode] = useState<'activate' | 'new_admission'>('activate');
  const [actClassId, setActClassId] = useState('class_4');
  const [actRoll, setActRoll] = useState('');
  const [actPhone, setActPhone] = useState('');
  const [actNewPin, setActNewPin] = useState('');
  const [admStudentName, setAdmStudentName] = useState('');
  const [admGuardianName, setAdmGuardianName] = useState('');

  const pendingQueuedMarksCount = useMemo(() => {
    try {
      const raw = localStorage.getItem('dlikon_pending_marks_queue_v1');
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  }, []);

  const switchPortal = (portal: PortalRole) => {
    setSelectedPortal(portal);
    setAuthMode('signin');
    setFeedback(null);
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
  };

  const switchPortalKeepingInputs = (portal: PortalRole) => {
    setSelectedPortal(portal);
    setAuthMode('signin');
    setFeedback(null);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPortal === 'student') {
      try {
        // Unlock mobile Chrome / iOS Safari AudioContext & keep-alive inside synchronous user gesture
        unlockMobileAudioAndSpeech(true);
        setGuardianLiveWatchActive(true);
      } catch {
        // Ignore audio hardware restrictions during sign-in
      }
    }
    setFeedback(null);
    setIsLoading(true);
    try {
      const serverRes = await safeFetchJson(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: selectedPortal,
            identifier,
            password,
            classId: studentLoginClassId,
          }),
        },
        15000
      );

      if (serverRes.reachable) {
        const data = serverRes.data;
        if (serverRes.ok && data?.success) {
          if (data.student) {
            updateStudent(data.student);
          }
          onLoginSuccess(
            data.session,
            data.student || null,
            typeof data.alwaysLockDevices === 'boolean' ? data.alwaysLockDevices : undefined
          );
          return;
        }
        // Only surface server auth error if it is an explicit 4xx validation/credential rejection
        if (serverRes.status >= 400 && serverRes.status < 500 && data?.message) {
          setFeedback({
            type: 'error',
            text: data.message,
            suggestedRole: data.suggestedRole,
          });
          return;
        }
      }

      if (serverRes.authRedirected) {
        setFeedback({
          type: 'error',
          text: 'ব্রাউজার সেশন ভেরিফিকেশন প্রয়োজন (অথেনটিকেশন রিডাইরেক্ট)। অনুগ্রহ করে পেজ রিলোড করে আবার সাইন ইন করুন।',
        });
        return;
      }

      const isKnownStaticHost =
        typeof window !== 'undefined' &&
        /\.(vercel\.app|netlify\.app|github\.io|pages\.dev|web\.app|firebaseapp\.com)$/i.test(
          window.location.hostname || ''
        );

      const canFallbackLocally =
        serverRes.staticHostNoBackend ||
        isKnownStaticHost ||
        (!serverRes.reachable &&
          (serverRes.status === 0 ||
            serverRes.status === 404 ||
            serverRes.status === 405 ||
            serverRes.status === 501 ||
            serverRes.status === 502 ||
            serverRes.status === 503 ||
            serverRes.status === 504));

      // Keep hard error only for unexpected unreachable server responses
      if (!canFallbackLocally) {
        setFeedback({
          type: 'error',
          text: 'সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। ইন্টারনেট যাচাই করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।',
        });
        return;
      }

      // Automatic local/static-host/offline verification fallback (Express JSON auth remains authoritative when reachable)
      const localResult = authenticateLocally({
        role: selectedPortal,
        identifier,
        password,
        classId: studentLoginClassId,
        students: students.length > 0 ? students : INITIAL_STUDENTS,
        classes,
        staffAccounts,
      });

      if (localResult.success && localResult.session) {
        if (localResult.student) {
          updateStudent(localResult.student);
        }
        onLoginSuccess(localResult.session, localResult.student || null);
        return;
      }

      setFeedback({
        type: 'error',
        text: localResult.message || 'সাইন ইন সফল হয়নি। আপনার আইডি ও পাসওয়ার্ড যাচাই করুন।',
        suggestedRole: localResult.suggestedRole,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenInviteFromInput = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = pastedInviteInput.trim();
    if (!raw) {
      setFeedback({ type: 'error', text: 'অফিস থেকে প্রেরিত ব্যক্তিগত আমন্ত্রণ লিংক বা টোকেন পেস্ট করুন।' });
      return;
    }
    let extractedToken = raw;
    try {
      if (raw.includes('invite=')) {
        const parsed = new URL(raw.startsWith('http') ? raw : `${window.location.origin}${raw.startsWith('/') ? raw : `/${raw}`}`);
        extractedToken = parsed.searchParams.get('invite') || raw;
      }
    } catch {
      const m = raw.match(/invite=([^&\s]+)/);
      if (m?.[1]) extractedToken = decodeURIComponent(m[1]);
    }
    extractedToken = extractedToken.trim();
    if (extractedToken.length < 16) {
      setFeedback({ type: 'error', text: 'সঠিক ব্যক্তিগত আমন্ত্রণ লিংক বা টোকেন দিন।' });
      return;
    }
    window.location.search = `?invite=${encodeURIComponent(extractedToken)}`;
  };

  const handleStudentSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      unlockMobileAudioAndSpeech(true);
      setGuardianLiveWatchActive(true);
    } catch {
      // Ignore audio hardware restrictions
    }
    setFeedback(null);
    setIsLoading(true);
    try {
      if (studentSignupMode === 'activate') {
        const serverRes = await safeFetchJson('/api/auth/activate-student', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            classId: actClassId,
            roll: actRoll,
            guardianPhone: actPhone,
            newPassword: actNewPin,
          }),
        });

        if (serverRes.reachable) {
          if (serverRes.ok && serverRes.data?.success) {
            if (serverRes.data.student) updateStudent(serverRes.data.student);
            onLoginSuccess(
              serverRes.data.session,
              serverRes.data.student || null,
              typeof serverRes.data.alwaysLockDevices === 'boolean'
                ? serverRes.data.alwaysLockDevices
                : undefined
            );
            return;
          }
          if (serverRes.status >= 400 && serverRes.status < 500 && serverRes.data?.message) {
            setFeedback({ type: 'error', text: serverRes.data.message });
            return;
          }
        }

        if (serverRes.authRedirected) {
          setFeedback({
            type: 'error',
            text: 'ব্রাউজার সেশন ভেরিফিকেশন প্রয়োজন — পেজ রিলোড করে আবার চেষ্টা করুন।',
          });
          return;
        }

        if (!serverRes.staticHostNoBackend) {
          setFeedback({
            type: 'error',
            text: 'কেন্দ্রীয় সার্ভারের সাথে সংযোগ পাওয়া যায়নি। ইন্টারনেট যাচাই করে আবার চেষ্টা করুন।',
          });
          return;
        }

        // Local fallback activation against SchoolContext / bundled students (static host only)
        const studentPool = students.length > 0 ? students : INITIAL_STUDENTS;
        const rollNum = Number(normalizeBengaliDigits(actRoll));
        const target = studentPool.find((s) => s.classId === actClassId && Number(s.roll) === rollNum);
        if (!target) {
          setFeedback({
            type: 'error',
            text: 'উক্ত শ্রেণি ও রোলের কোনো নিবন্ধিত শিক্ষার্থী পাওয়া যায়নি। নতুন শিক্ষার্থী হলে "নতুন শিক্ষার্থী আবেদন" ব্যবহার করুন।',
          });
          return;
        }
        const knownPhones = [target.guardianPhone, target.fatherPhone, target.motherPhone, target.emergencyPhone]
          .filter(Boolean)
          .map((p) => normalizeBengaliDigits(p!).replace(/\D/g, ''))
          .filter((d) => d.length >= 6);
        const cleanActPhone = normalizeBengaliDigits(actPhone).replace(/\D/g, '');
        if (knownPhones.length === 0 || cleanActPhone.length < 8 || !knownPhones.some((kp) => kp.endsWith(cleanActPhone.slice(-8)))) {
          setFeedback({
            type: 'error',
            text: 'নিবন্ধিত অভিভাবকের মোবাইল নম্বর মেলেনি। অনুগ্রহ করে স্কুল অফিস থেকে আপনার ব্যক্তিগত ইনভাইট লিংক ব্যবহার করুন।',
          });
          return;
        }
        if (actNewPin.trim().length < 4) {
          setFeedback({ type: 'error', text: 'কমপক্ষে ৪ অক্ষরের নতুন পাসওয়ার্ড দিন।' });
          return;
        }
        const portalCode = getStudentPortalId(target);
        const updatedStudent: Student = {
          ...target,
          portalUserId: portalCode,
          guardianPin: actNewPin.trim(),
          guardianPhone: target.guardianPhone || actPhone.trim(),
        };
        updateStudent(updatedStudent);
        const clsObj = classes.find((c) => c.id === updatedStudent.classId);
        onLoginSuccess(
          {
            role: 'student',
            accountId: updatedStudent.id,
            displayName: updatedStudent.nameBn,
            subLabel: `${clsObj?.nameBn || updatedStudent.classId} • রোল ${updatedStudent.roll}`,
            staffCode: portalCode,
          },
          updatedStudent
        );
      } else {
        const serverRes = await safeFetchJson('/api/auth/request-student-signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentNameBn: admStudentName,
            classId: actClassId,
            desiredRoll: actRoll || undefined,
            guardianNameBn: admGuardianName,
            guardianPhone: actPhone,
            password: actNewPin,
          }),
        });
        if (serverRes.reachable && serverRes.ok && serverRes.data?.success) {
          setFeedback({ type: 'success', text: serverRes.data.message });
          setAdmStudentName('');
          setAdmGuardianName('');
          setActRoll('');
          setActNewPin('');
          return;
        }
        setFeedback({
          type: 'error',
          text:
            serverRes.data?.message ||
            'নতুন ভর্তি আবেদন পাঠাতে ইন্টারনেট ও মূল সার্ভার সংযোগ প্রয়োজন। নিবন্ধিত শিক্ষার্থী হলে "পাসওয়ার্ড সেট" ট্যাব দিয়ে লগইন করুন।',
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const portalMeta: Record<
    PortalRole,
    {
      title: string;
      subtitle: string;
      accentBg: string;
      accentText: string;
      buttonClass: string;
      idLabel: string;
      idPlaceholder: string;
      demoHint: string;
    }
  > = {
    official: {
      title: 'অফিসিয়াল সাইন ইন',
      subtitle: 'শিক্ষা উদ্যোক্তা, প্রিন্সিপাল ও সহ অধ্যক্ষ — নিজস্ব ড্যাশবোর্ড ও প্রতিষ্ঠান নিয়ন্ত্রণ',
      accentBg: 'bg-[#0F1E3D]',
      accentText: 'text-[#0F1E3D]',
      buttonClass: 'bg-[#0F1E3D] hover:bg-[#172C57] text-white',
      idLabel: 'অফিসিয়াল আইডি / ইনডেক্স / নাম / মোবাইল',
      idPlaceholder: 'যেমন: প্রিন্স_আকাশমেলা, DL-DIR-04, DL-PRN-01 বা ইনডেক্স নম্বর',
      demoHint: 'প্রিন্সিপাল (মিতু আক্তার: DL-PRN-01) অথবা ডেভেলপার ও উদ্যোক্তা (প্রিন্স_আকাশমেলা: DL-DIR-04) আইডি/নাম ও পাসওয়ার্ড দিন।',
    },
    student: {
      title: 'শিক্ষার্থী ও অভিভাবক সাইন ইন',
      subtitle: 'নিজস্ব প্রোফাইল, ফলাফল, ভবিষ্যৎ পরিকল্পনা ও লাইভ গেটপাস ভয়েস এলার্ম',
      accentBg: 'bg-emerald-900',
      accentText: 'text-emerald-900',
      buttonClass: 'bg-emerald-800 hover:bg-emerald-900 text-white',
      idLabel: 'শিক্ষার্থী ইউনিক আইডি / নাম / রোল / মোবাইল',
      idPlaceholder: 'যেমন: DL-PL-01, DL-C4-01, নাম অথবা রোল',
      demoHint:
        'অফিস থেকে প্রদত্ত ৬-ডিজিট ইউনিক পিন দিয়ে প্রবেশ করুন। নতুন পিন সেট করতে উপরে "সাইন আপ" ট্যাব ব্যবহার করুন।',
    },
    employee: {
      title: 'এমপ্লয়ী ও শিক্ষক সাইন ইন',
      subtitle: 'শিক্ষক, একাউন্টেন্ট, দপ্তরী, আয়া ও নৈশ প্রহরী — কর্মঘণ্টা, ওভারটাইম, ছুটি ও বেতন',
      accentBg: 'bg-teal-900',
      accentText: 'text-teal-900',
      buttonClass: 'bg-teal-800 hover:bg-teal-900 text-white',
      idLabel: 'এমপ্লয়ী আইডি / নাম / মোবাইল',
      idPlaceholder: 'যেমন: DL-TCH-01, DL-ACC-01, DL-DPT-01, DL-NG-01 অথবা নাম',
      demoHint:
        'দাপ্তরিকভাবে নির্ধারিত আইডি (যেমন: DL-TCH-01) বা নাম ও পাসওয়ার্ড দিন (অফিসিয়াল পদের জন্য বামের "অফিসিয়াল" ট্যাব ব্যবহার করুন)।',
    },
  };

  const activeMeta = portalMeta[selectedPortal];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-stone-900 flex flex-col">
      {/* Clean 3-Zone Editorial Top Bar (No exposed internal buttons) */}
      <header className="sticky top-0 z-30 bg-[#F7F6F2]/95 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-3 lg:gap-5">
          {/* Zone 1: Academy Wordmark */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div className="w-[44px] h-[44px] shrink-0 flex items-center justify-center">
              <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={44} />
            </div>
            <span className="font-serif font-bold text-sm sm:text-base lg:text-lg text-[#0F1E3D] tracking-tight whitespace-nowrap">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </span>
          </div>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-5 text-[13px] font-medium text-stone-600 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveHomeTab('notice_board');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeHomeTab === 'notice_board'
                  ? 'text-[#0F1E3D] font-bold border-b-2 border-amber-700'
                  : 'text-amber-800 hover:text-[#0F1E3D] font-semibold'
              }`}
            >
              নোটিশ বোর্ড
            </button>
            <a
              href="#campus-overview"
              onClick={() => setActiveHomeTab('home')}
              className="hover:text-[#0F1E3D] transition-colors whitespace-nowrap shrink-0"
            >
              পরিচিতি
            </a>
            <a
              href="#portal-roles"
              onClick={() => setActiveHomeTab('home')}
              className="hover:text-[#0F1E3D] transition-colors whitespace-nowrap shrink-0"
            >
              পোর্টাল সুবিধা
            </a>
            <a
              href="#academy-security"
              onClick={() => setActiveHomeTab('home')}
              className="hover:text-[#0F1E3D] transition-colors whitespace-nowrap shrink-0"
            >
              নিরাপত্তা
            </a>
          </nav>

          {/* Zone 3: Single Clean Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="badge" />
            <a
              href="#portal-auth-box"
              onClick={() => setActiveHomeTab('home')}
              className="px-3.5 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs sm:text-[13px] font-semibold transition whitespace-nowrap shrink-0 shadow-xs"
            >
              পোর্টাল প্রবেশ
            </a>
          </div>
        </div>
      </header>

      {/* Main Split Institutional Hero + 3-Portal Sign-In Gateway OR Dedicated Notice Board Tab */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12">
        {activeHomeTab === 'notice_board' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200">
              <button
                type="button"
                onClick={() => {
                  setActiveHomeTab('home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>মূল পাতায় ফিরুন</span>
              </button>
              <span className="text-xs text-stone-500">
                কমন নোটিশ বোর্ড · ক্লিক করে ১ পাতার A4 প্রিন্ট বা PDF ডাউনলোড
              </span>
            </div>
            <HonorCrestNoticeBoardCard variant="portal" />
          </div>
        ) : (
          <>
        <section id="campus-overview" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column (7/12): Official School Cover Photo & Institutional Presentation */}
          <div className="lg:col-span-7 flex flex-col justify-between bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            {/* Official Cover Banner (Uncropped & unobstructed so all banner details stay crystal clear) */}
            <div className="w-full bg-stone-100 border-b border-stone-200">
              <img
                src="/assets/aistudio/Building_Bright_Futures_at_D-Likon_Academy_b591078e.jpg"
                alt={schoolInfo.name || 'ডি-লিকন মডেল একাডেমী কভার ফটো'}
                referrerPolicy="no-referrer"
                className="w-full h-auto object-contain block"
              />
            </div>

            {/* Institutional Editorial Narrative & Public Highlights (NO Financial/Internal Numbers) */}
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-amber-800 tracking-wide">
                  নিরাপদ শিক্ষাঙ্গন · স্বচ্ছ একাডেমিক পোর্টাল
                </div>
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0F1E3D] leading-snug text-balance">
                  শিক্ষা, শৃঙ্খলা ও প্রযুক্তির সমন্বয়ে একটি আধুনিক একাডেমিক পরিবেশ
                </h2>
                <p className="text-sm sm:text-[15px] text-stone-600 leading-relaxed max-w-2xl">
                  অফিস প্রশাসন, শিক্ষক-কর্মচারী এবং শিক্ষার্থী-অভিভাবকদের জন্য সম্পূর্ণ আলাদা ও সুরক্ষিত তিনটি ডিজিটাল পোর্টাল। প্রবাসী ও স্থানীয় অভিভাবকগণ কেবল নিজ সন্তানের একান্ত ড্যাশবোর্ডে প্রবেশ করে পড়াশোনার অগ্রগতি এবং গেটপাস ভয়েস নোটিফিকেশন পাবেন।
                </p>
                <div className="pt-1 flex flex-col gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveHomeTab('notice_board');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer"
                    >
                      <Award className="w-4 h-4 text-amber-800 shrink-0" />
                      <span>সম্মাননা ক্রেস্ট নোটিশ বোর্ড দেখুন</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                  <SchoolSocialLinks variant="light" />
                </div>
              </div>

              {/* Clean Hairline Separated Public Info Strip */}
              <div className="pt-5 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div>
                  <div className="text-xs text-stone-500">শ্রেণি কার্যক্রম</div>
                  <div className="text-base sm:text-lg font-bold text-[#0F1E3D] mt-0.5 tabular-nums">
                    {toBengaliNumber(classes.length)}টি শ্রেণি
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">প্লে থেকে প্রাথমিক স্তর</div>
                </div>
                <div>
                  <div className="text-xs text-stone-500">গেট নিরাপত্তা</div>
                  <div className="text-base sm:text-lg font-bold text-emerald-800 mt-0.5">
                    লাইভ ভয়েস গেটপাস
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">কিউআর কার্ড ও তাৎক্ষণিক অ্যালার্ট</div>
                </div>
                <div>
                  <div className="text-xs text-stone-500">অফিস যোগাযোগ</div>
                  <div className="text-base sm:text-lg font-bold text-[#0F1E3D] mt-0.5 tabular-nums">
                    {toBengaliNumber(schoolInfo.phone || '01313159459')}
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">সকাল ৮:৩০ – বিকাল ৪:০০</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (5/12): Unified 3-Portal Sign-In & Sign-Up Panel */}
          <div id="portal-auth-box" className="lg:col-span-5 flex flex-col bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            {/* 3 Role Selector Tabs */}
            <div className="bg-stone-100 p-2 border-b border-stone-200 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => switchPortal('official')}
                className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 cursor-pointer ${
                  selectedPortal === 'official'
                    ? 'bg-[#0F1E3D] text-white shadow-xs'
                    : 'text-stone-700 hover:bg-white/80'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">অফিসিয়াল</span>
              </button>

              <button
                type="button"
                onClick={() => switchPortal('student')}
                className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 cursor-pointer ${
                  selectedPortal === 'student'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-stone-700 hover:bg-white/80'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">শিক্ষার্থী</span>
              </button>

              <button
                type="button"
                onClick={() => switchPortal('employee')}
                className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 cursor-pointer ${
                  selectedPortal === 'employee'
                    ? 'bg-teal-800 text-white shadow-xs'
                    : 'text-stone-700 hover:bg-white/80'
                }`}
              >
                <Briefcase className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">এমপ্লয়ী ও শিক্ষক</span>
              </button>
            </div>

            {/* Active Portal Form Container */}
            <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                {/* Role Title + Sign In / Sign Up Switch */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className={`text-lg sm:text-xl font-serif font-bold ${activeMeta.accentText}`}>
                      {activeMeta.title}
                    </h2>
                    <p className="text-xs text-stone-500 mt-1 leading-relaxed">{activeMeta.subtitle}</p>
                  </div>
                </div>

                {/* Sign In vs Sign Up Segmented Bar */}
                <div className="grid grid-cols-2 bg-stone-100 p-1 rounded-xl border border-stone-200">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setFeedback(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      authMode === 'signin'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>সাইন ইন (Sign In)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setFeedback(null);
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      authMode === 'signup'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>সাইন আপ (Sign Up)</span>
                  </button>
                </div>

                {/* Queued Local Marks Safety Notice */}
                {pendingQueuedMarksCount > 0 && (selectedPortal === 'official' || selectedPortal === 'employee') && (
                  <div className="p-3 rounded-xl text-xs font-medium bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    <span>
                      এই ডিভাইসে <strong>{toBengaliNumber(pendingQueuedMarksCount)}টি</strong> অপেক্ষমান নম্বর নিরাপদে সংরক্ষিত রয়েছে — সাইন ইন করলেই কেন্দ্রীয় সার্ভারে স্বয়ংক্রিয়ভাবে সিঙ্ক হয়ে যাবে।
                    </span>
                  </div>
                )}

                {/* Feedback Banner */}
                {feedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-medium flex flex-col gap-2 border ${
                      feedback.type === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {feedback.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{feedback.text}</span>
                    </div>
                    {feedback.suggestedRole && (
                      <button
                        type="button"
                        onClick={() => switchPortalKeepingInputs(feedback.suggestedRole!)}
                        className="self-start px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          {feedback.suggestedRole === 'official'
                            ? 'অফিসিয়াল ট্যাবে যান (তথ্যসহ)'
                            : feedback.suggestedRole === 'employee'
                            ? 'এমপ্লয়ী ও শিক্ষক ট্যাবে যান (তথ্যসহ)'
                            : 'শিক্ষার্থী ট্যাবে যান (তথ্যসহ)'}
                        </span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {/* ---------------- SIGN IN FORM ---------------- */}
                {authMode === 'signin' && (
                  <form onSubmit={handleSignInSubmit} className="space-y-4">
                    {selectedPortal === 'student' && (
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                          শ্রেণি নির্বাচন করুন (রোল নম্বর দিলে আবশ্যক)
                        </label>
                        <select
                          value={studentLoginClassId}
                          onChange={(e) => setStudentLoginClassId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-700"
                        >
                          <option value="all">সকল শ্রেণি (ইউনিক আইডি বা মোবাইল দিন)</option>
                          {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nameBn}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        {activeMeta.idLabel}
                      </label>
                      <input
                        type="text"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={activeMeta.idPlaceholder}
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="block text-xs font-semibold text-stone-700">
                          পাসওয়ার্ড / গোপন পিন
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setResetIdentifier(identifier.trim());
                            setResetStatus(null);
                            setShowForgotModal(true);
                          }}
                          className="text-xs font-semibold text-[#0F1E3D] hover:text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>পাসওয়ার্ড ভুলে গেছেন?</span>
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="আপনার পাসওয়ার্ড লিখুন"
                          required
                          className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-stone-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                          aria-label="পাসওয়ার্ড দেখুন"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className={`w-full py-3 px-4 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-60 ${activeMeta.buttonClass}`}
                    >
                      <Lock className="w-4 h-4" />
                      <span>{isLoading ? 'যাচাই করা হচ্ছে...' : `${activeMeta.title} সম্পন্ন করুন`}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {/* Helpful Security Info */}
                    <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500">
                      <span>{activeMeta.demoHint}</span>
                    </div>
                  </form>
                )}

                {/* ---------------- SIGN UP: OFFICIAL OR EMPLOYEE (INVITE-ONLY) ---------------- */}
                {authMode === 'signup' && (selectedPortal === 'official' || selectedPortal === 'employee') && (
                  <form onSubmit={handleOpenInviteFromInput} className="space-y-4">
                    <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 space-y-2 text-xs text-amber-950">
                      <div className="font-bold flex items-center gap-1.5 text-amber-900">
                        <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>নিরাপদ ব্যক্তিগত আমন্ত্রণ লিংক আবশ্যক</span>
                      </div>
                      <p className="leading-relaxed text-amber-900/90">
                        প্রতিষ্ঠানের নিরাপত্তার স্বার্থে উন্মুক্ত স্টাফ সাইন-আপ বন্ধ রাখা হয়েছে। বিদ্যালয়ে রেজিস্টর্ডকৃত আপনার নাম, ভূমিকা ও ইনডেক্স নম্বর দিয়ে অফিস থেকে প্রেরিত ব্যক্তিগত লিংকে ক্লিক করে নিজের পাসওয়ার্ড তৈরি করুন।
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        আমন্ত্রণ লিংক বা টোকেন পেয়ে থাকলে এখানে পেস্ট করুন
                      </label>
                      <input
                        type="text"
                        value={pastedInviteInput}
                        onChange={(e) => setPastedInviteInput(e.target.value)}
                        placeholder="https://.../?invite=..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                      />
                    </div>

                    <button
                      type="submit"
                      className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${activeMeta.buttonClass}`}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>ব্যক্তিগত সাইন-আপ পেজ খুলুন</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                {/* ---------------- SIGN UP / ACTIVATE: STUDENT & GUARDIAN ---------------- */}
                {authMode === 'signup' && selectedPortal === 'student' && (
                  <form onSubmit={handleStudentSignUpSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-1.5 bg-emerald-50/70 p-1 rounded-xl border border-emerald-200/80">
                      <button
                        type="button"
                        onClick={() => setStudentSignupMode('activate')}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          studentSignupMode === 'activate'
                            ? 'bg-emerald-800 text-white'
                            : 'text-emerald-900 hover:bg-white'
                        }`}
                      >
                        পাসওয়ার্ড সেট (নিবন্ধিত শিক্ষার্থী)
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudentSignupMode('new_admission')}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          studentSignupMode === 'new_admission'
                            ? 'bg-emerald-800 text-white'
                            : 'text-emerald-900 hover:bg-white'
                        }`}
                      >
                        নতুন শিক্ষার্থী আবেদন
                      </button>
                    </div>

                    {studentSignupMode === 'new_admission' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            শিক্ষার্থীর নাম *
                          </label>
                          <input
                            type="text"
                            value={admStudentName}
                            onChange={(e) => setAdmStudentName(e.target.value)}
                            placeholder="পূর্ণ বাংলা নাম"
                            required
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            পিতা / অভিভাবকের নাম *
                          </label>
                          <input
                            type="text"
                            value={admGuardianName}
                            onChange={(e) => setAdmGuardianName(e.target.value)}
                            placeholder="অভিভাবকের নাম"
                            required
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">শ্রেণি *</label>
                        <select
                          value={actClassId}
                          onChange={(e) => setActClassId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                        >
                          {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nameBn}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          {studentSignupMode === 'activate' ? 'রোল নম্বর *' : 'প্রত্যাশিত রোল'}
                        </label>
                        <input
                          type="text"
                          value={actRoll}
                          onChange={(e) => setActRoll(e.target.value)}
                          placeholder="যেমন: 1"
                          required={studentSignupMode === 'activate'}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          অভিভাবকের মোবাইল *
                        </label>
                        <input
                          type="tel"
                          value={actPhone}
                          onChange={(e) => setActPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          required
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          নতুন পাসওয়ার্ড / পিন *
                        </label>
                        <input
                          type="password"
                          value={actNewPin}
                          onChange={(e) => setActNewPin(e.target.value)}
                          placeholder="কমপক্ষে ৪ অক্ষর"
                          required
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {isLoading
                          ? 'প্রক্রিয়া চলছে...'
                          : studentSignupMode === 'activate'
                          ? 'পাসওয়ার্ড সেট করুন ও ড্যাশবোর্ডে প্রবেশ'
                          : 'অ্যাকাউন্ট আবেদন জমা দিন'}
                      </span>
                    </button>
                  </form>
                )}
              </div>

              {/* Clean Footer Note inside Auth Card */}
              <div className="pt-3 border-t border-stone-100 text-[11px] text-stone-500 flex items-center justify-between">
                <span>প্রত্যেক ব্যবহারকারীর ড্যাশবোর্ড সম্পূর্ণ পৃথক ও সুরক্ষিত</span>
                <span className="font-semibold text-stone-700 tabular-nums">
                  {students.length > 0 ? `${toBengaliRoll(students.length)} জন` : '২০২৬'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Three Dedicated Portal Architecture Overview (Clean Editorial Comparison) */}
        <section id="portal-roles" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-stone-200">
            <div>
              <p className="text-xs font-semibold text-stone-500 tracking-wide">স্বতন্ত্র পোর্টাল কাঠামো</p>
              <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#0F1E3D]">
                তিনটি ভূমিকা, তিনটি সম্পূর্ণ আলাদা ও সুরক্ষিত ড্যাশবোর্ড
              </h2>
            </div>
            <p className="text-xs text-stone-500">গোপনীয় আর্থিক ও প্রশাসনিক তথ্য সর্বদা সংরক্ষিত</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <button
              type="button"
              onClick={() => {
                switchPortal('official');
                document.getElementById('portal-auth-box')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-left bg-white p-6 rounded-2xl border border-stone-200 hover:border-[#0F1E3D]/40 transition shadow-xs flex flex-col justify-between space-y-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#0F1E3D] text-white flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-serif font-bold text-[#0F1E3D]">
                  ০১. অফিসিয়াল প্রশাসন পোর্টাল
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  দৈনিক ফি আদায় রিপোর্ট, বকেয়া ও খেলাপি তালিকা, স্টাফ ও অ্যাকাউন্ট অনুমোদন, রেজাল্ট ও ট্যাবুল্যাশন, বাল্ক আপলোড এবং সার্ভার ব্যাকআপ নিয়ন্ত্রণ।
                </p>
              </div>
              <span className="text-xs font-bold text-[#0F1E3D] inline-flex items-center gap-1 group-hover:translate-x-1 transition">
                অফিসিয়াল সাইন ইন করুন <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                switchPortal('student');
                document.getElementById('portal-auth-box')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-left bg-white p-6 rounded-2xl border border-stone-200 hover:border-emerald-700/40 transition shadow-xs flex flex-col justify-between space-y-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-800 text-white flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-serif font-bold text-emerald-950">
                  ০২. শিক্ষার্থী ও অভিভাবক পোর্টাল
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  নিজস্ব ছবিযুক্ত ড্যাশবোর্ড, পরীক্ষার অগ্রগতি চার্ট, ভবিষ্যৎ পরিকল্পনা ও কৃতিত্বের গ্যালারি, এবং গেট স্ক্যান হওয়া মাত্রই বাংলা ভয়েস এলার্ম।
                </p>
              </div>
              <span className="text-xs font-bold text-emerald-800 inline-flex items-center gap-1 group-hover:translate-x-1 transition">
                শিক্ষার্থী সাইন ইন করুন <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                switchPortal('employee');
                document.getElementById('portal-auth-box')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-left bg-white p-6 rounded-2xl border border-stone-200 hover:border-teal-700/40 transition shadow-xs flex flex-col justify-between space-y-4 cursor-pointer group"
            >
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-xl bg-teal-800 text-white flex items-center justify-center">
                  <Briefcase className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-serif font-bold text-teal-950">
                  ০৩. এমপ্লয়ী ও শিক্ষক পোর্টাল
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  দৈনিক স্টাফ হাজিরা চেক-ইন, শ্রেণিভিত্তিক শিক্ষার্থী উপস্থিতি ও মার্ক এন্ট্রি, সিলেবাস, ক্লাস নোট, প্রশ্নপত্র তৈরি ও গেট ক্যামেরা স্ক্যানার।
                </p>
              </div>
              <span className="text-xs font-bold text-teal-800 inline-flex items-center gap-1 group-hover:translate-x-1 transition">
                এমপ্লয়ী সাইন ইন করুন <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>
        </section>

        {/* Campus Safety & Academic Highlights */}
        <section
          id="academy-security"
          className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6 shadow-xs"
        >
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-stone-100 text-[#0F1E3D] shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-stone-900">স্মার্ট কিউআর গেটপাস নিরাপত্তা</h4>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                বিদ্যালয়ে প্রবেশ ও প্রস্থানের সময় কার্ড স্ক্যান হলেই কেবল সাইন-ইন থাকা অভিভাবকের ফোনে ভয়েস বার্তা পৌঁছে যায়।
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-stone-100 text-emerald-800 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-stone-900">ডিজিটাল সিলেবাস ও প্রোগ্রেস</h4>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                বিষয়ভিত্তিক নম্বর বিশ্লেষণ, উপস্থিতির শতকরা হার ও পরীক্ষার ফলাফল শিক্ষার্থী পোর্টালে সংরক্ষিত থাকে।
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-stone-100 text-amber-800 shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-stone-900">সমন্বিত একাডেমিক ক্যালেন্ডার</h4>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                সরকারি ছুটি, সাময়িক পরীক্ষার তারিখ এবং বিশেষ অনুষ্ঠানের সময়সূচি সারাবছর হালনাগাদ রাখা হয়।
              </p>
            </div>
          </div>
        </section>
          </>
        )}
      </main>

      {/* Forgot Password / Login Help Modal */}
      {showForgotModal && (() => {
        const rawPhone = String(schoolInfo.phone || '').trim();
        const asciiDigits = normalizeBengaliDigits(rawPhone).replace(/\D/g, '');
        const localPhone =
          asciiDigits.startsWith('880') && asciiDigits.length === 13
            ? `0${asciiDigits.slice(3)}`
            : asciiDigits;
        const waDigits =
          localPhone.startsWith('0') && localPhone.length === 11
            ? `88${localPhone}`
            : asciiDigits.length >= 11
            ? asciiDigits
            : '';
        const portalTitleBn =
          selectedPortal === 'student'
            ? 'শিক্ষার্থী ও অভিভাবক পোর্টাল'
            : selectedPortal === 'employee'
            ? 'এমপ্লয়ী ও শিক্ষক পোর্টাল'
            : 'অফিসিয়াল পোর্টাল';
        const typedIdText = identifier.trim() ? ` (আইডি/নাম: ${identifier.trim()})` : '';
        const waMessage = encodeURIComponent(
          `আসসালামু আলাইকুম, আমি ${portalTitleBn}-এ প্রবেশ করতে পারছি না / পাসওয়ার্ড ভুলে গেছি${typedIdText}। অনুগ্রহ করে নতুন পাসওয়ার্ড বা লগইন লিংক দিয়ে সাহায্য করুন।`
        );

        const openCloseReset = () => {
          setShowForgotModal(false);
          setResetStatus(null);
          setResetNote('');
        };

        const handleResetRequestSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          const idToSend = resetIdentifier.trim();
          if (idToSend.length < 2) {
            setResetStatus({
              type: 'error',
              text: 'অনুগ্রহ করে আপনার আইডি, নাম অথবা মোবাইল নম্বর লিখুন।',
            });
            return;
          }
          setResetSubmitting(true);
          setResetStatus(null);
          try {
            const res = await safeFetchJson('/api/auth/request-password-reset', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                portalRole: selectedPortal,
                identifier: idToSend,
                contactPhone: resetPhone.trim(),
                note: resetNote.trim(),
              }),
            });
            if (res.reachable && res.ok && res.data?.success) {
              setResetStatus({
                type: 'success',
                text:
                  res.data?.message ||
                  'আপনার পাসওয়ার্ড রিসেটের অনুরোধটি অফিস অ্যাডমিনের কাছে পাঠানো হয়েছে।',
              });
              setResetNote('');
            } else if (res.reachable) {
              setResetStatus({
                type: 'error',
                text:
                  res.data?.message ||
                  'অনুরোধ পাঠানো যায়নি। অনুগ্রহ করে নিচের নম্বর/WhatsApp-এ যোগাযোগ করুন।',
              });
            } else {
              setResetStatus({
                type: 'error',
                text: 'সার্ভারে এই মুহূর্তে সংযোগ পাওয়া যাচ্ছে না। অনুগ্রহ করে নিচের নম্বর/WhatsApp-এ যোগাযোগ করুন।',
              });
            }
          } finally {
            setResetSubmitting(false);
          }
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgot-password-modal-title"
            className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
            onClick={openCloseReset}
          >
            <div
              className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#0F1E3D] text-white px-5 py-4 flex items-start justify-between gap-3 sticky top-0 z-10">
                <div className="space-y-0.5 min-w-0">
                  <h2 id="forgot-password-modal-title" className="text-base font-serif font-bold">
                    পাসওয়ার্ড রিসেট / লগইন সহায়তা
                  </h2>
                  <p className="text-xs text-indigo-200">{portalTitleBn}</p>
                </div>
                <button
                  type="button"
                  onClick={openCloseReset}
                  aria-label="বন্ধ করুন"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs sm:text-sm text-stone-700">
                <form
                  onSubmit={handleResetRequestSubmit}
                  className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5"
                >
                  <div className="font-bold text-xs text-[#0F1E3D]">
                    অফিসে সরাসরি পাসওয়ার্ড রিসেট অনুরোধ পাঠান
                  </div>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      placeholder={
                        selectedPortal === 'student'
                          ? 'শিক্ষার্থীর নাম / আইডি (যেমন: DL-C4-01)'
                          : 'আপনার নাম বা অফিসিয়াল আইডি (যেমন: DL-TCH-01)'
                      }
                      maxLength={120}
                      required
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="tel"
                      value={resetPhone}
                      onChange={(e) => setResetPhone(e.target.value)}
                      placeholder="যোগাযোগের মোবাইল নম্বর (ঐচ্ছিক)"
                      maxLength={32}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type="text"
                      value={resetNote}
                      onChange={(e) => setResetNote(e.target.value)}
                      placeholder="সংক্ষিপ্ত বার্তা (ঐচ্ছিক)"
                      maxLength={250}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  {resetStatus && (
                    <div
                      className={`rounded-lg px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
                        resetStatus.type === 'success'
                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border border-rose-200 text-rose-900'
                      }`}
                    >
                      {resetStatus.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                      )}
                      <span className="leading-relaxed">{resetStatus.text}</span>
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={resetSubmitting}
                    className="w-full py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition"
                  >
                    {resetSubmitting ? 'অনুরোধ পাঠানো হচ্ছে...' : 'রিসেট অনুরোধ পাঠান'}
                  </button>
                </form>

                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-1.5 text-amber-950">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>পাঠানোর আগে এই ৩টি বিষয় মিলিয়ে নিন:</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed text-amber-900">
                    <li>উপরের সঠিক পোর্টাল ট্যাবে আছেন কিনা (শিক্ষার্থী, শিক্ষক নাকি অফিসিয়াল)।</li>
                    <li>পাসওয়ার্ডের আগে বা পরে বাড়তি স্পেস পড়েছে কিনা।</li>
                    <li>
                      {selectedPortal === 'student'
                        ? 'সঠিক শ্রেণি নির্বাচন করুন অথবা সরাসরি শিক্ষার্থীর ইউনিক আইডি (যেমন: DL-C4-01) দিন।'
                        : 'সরাসরি আপনার অফিসিয়াল আইডি (যেমন: DL-TCH-01 বা DL-PRN-01) দিয়ে চেষ্টা করুন।'}
                    </li>
                  </ul>
                </div>

                <p className="text-xs leading-relaxed text-stone-600">
                  নিরাপত্তার কারণে পাসওয়ার্ড রিসেট শুধুমাত্র বিদ্যালয়ের অফিস / ডেভেলপার অ্যাডমিন যাচাই করে ব্যক্তিগত এককালীন লিংক বা নতুন পিনের মাধ্যমে সম্পন্ন করেন।
                </p>

                {localPhone ? (
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-stone-500 font-medium">জরুরি অফিস নম্বর:</span>
                      <span className="font-bold text-stone-900 tabular-nums text-sm">
                        {toBengaliNumber(localPhone)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <a
                        href={`tel:${localPhone}`}
                        className="px-3.5 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-[#193870] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>অফিসে কল করুন</span>
                      </a>
                      {waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${waMessage}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp-এ জানান</span>
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-700">
                    অনুগ্রহ করে সরাসরি বিদ্যালয়ের অফিসে যোগাযোগ করে নতুন পাসওয়ার্ড / পিন অথবা ব্যক্তিগত লগইন লিংক সংগ্রহ করুন।
                  </div>
                )}

                <button
                  type="button"
                  onClick={openCloseReset}
                  className="w-full py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold cursor-pointer transition"
                >
                  বুঝেছি, বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

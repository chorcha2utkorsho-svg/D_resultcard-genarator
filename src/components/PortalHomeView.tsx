import React, { useState } from 'react';
import {
  ShieldCheck,
  GraduationCap,
  Briefcase,
  Lock,
  UserPlus,
  LogIn,
  ArrowRight,
  Calendar,
  BookOpen,
  QrCode,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Building2,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PortalAuthSession, PortalRole, Student } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { getStudentPortalId, normalizeBengaliDigits, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { INITIAL_STUDENTS } from '../data/defaultData';
import {
  authenticateLocally,
  getLocalStaffAccounts,
  safeFetchJson,
  saveLocalStaffAccounts,
} from '../utils/portalAuthFallback';
import { setGuardianLiveWatchActive, unlockMobileAudioAndSpeech } from '../utils/gatepassAudio';
import { STAFF_DESIGNATIONS } from '../utils/staffDesignations';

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
  const { schoolInfo, classes, students, staffAccounts, updateStudent, setStaffAccountsList } = useSchool();

  const [selectedPortal, setSelectedPortal] = useState<PortalRole>(initialPortal);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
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

  // Official / Employee Sign-Up States
  const [staffNameBn, setStaffNameBn] = useState('');
  const [staffDesignationBn, setStaffDesignationBn] = useState('শিক্ষক');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [officialVerifyCode, setOfficialVerifyCode] = useState('');
  const [assignedClassIds, setAssignedClassIds] = useState<string[]>(['class_4', 'class_5']);

  // Student Sign-Up / Activation States
  const [studentSignupMode, setStudentSignupMode] = useState<'activate' | 'new_admission'>('activate');
  const [actClassId, setActClassId] = useState('class_4');
  const [actRoll, setActRoll] = useState('');
  const [actPhone, setActPhone] = useState('');
  const [actNewPin, setActNewPin] = useState('');
  const [admStudentName, setAdmStudentName] = useState('');
  const [admGuardianName, setAdmGuardianName] = useState('');

  const switchPortal = (portal: PortalRole) => {
    setSelectedPortal(portal);
    setAuthMode('signin');
    setFeedback(null);
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    if (portal === 'official') {
      setStaffDesignationBn('প্রিন্সিপাল');
    } else if (portal === 'employee') {
      setStaffDesignationBn('শিক্ষক');
    }
  };

  const switchPortalKeepingInputs = (portal: PortalRole) => {
    setSelectedPortal(portal);
    setAuthMode('signin');
    setFeedback(null);
    if (portal === 'official') {
      setStaffDesignationBn('প্রিন্সিপাল');
    } else if (portal === 'employee') {
      setStaffDesignationBn('শিক্ষক');
    }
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
      const serverRes = await safeFetchJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedPortal,
          identifier,
          password,
          classId: studentLoginClassId,
        }),
      });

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

      // Automatic local/PWA/offline verification fallback when /api is unreachable or returns HTML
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

  const handleStaffSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsLoading(true);
    try {
      const serverRes = await safeFetchJson('/api/auth/register-staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedPortal === 'official' ? 'official' : 'employee',
          nameBn: staffNameBn,
          designationBn: staffDesignationBn,
          phone: staffPhone,
          email: staffEmail,
          password: staffPassword,
          assignedClassIds,
          officialInviteCode: officialVerifyCode,
        }),
      });

      if (serverRes.reachable) {
        if (serverRes.ok && serverRes.data?.success) {
          onLoginSuccess(
            serverRes.data.session,
            null,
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

      // Offline / PWA / Static fallback staff registration
      if (staffPassword.trim().length < 4) {
        setFeedback({ type: 'error', text: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।' });
        return;
      }
      const roleVal = selectedPortal === 'official' ? 'official' : 'employee';
      const existingAccounts = getLocalStaffAccounts();
      if (roleVal === 'official') {
        const inviteNorm = normalizeBengaliDigits(officialVerifyCode).trim();
        const valid =
          inviteNorm.toUpperCase() === 'DL-ADMIN' ||
          existingAccounts.some((a) => a.role === 'official' && normalizeBengaliDigits(a.password) === inviteNorm);
        if (!valid) {
          setFeedback({
            type: 'error',
            text: 'অফিসিয়াল সাইন আপের জন্য সঠিক প্রতিষ্ঠানের ভেরিফিকেশন কোড (ডিফল্ট: DL-ADMIN) প্রয়োজন।',
          });
          return;
        }
      }

      const countForRole = existingAccounts.filter((a) => a.role === roleVal).length + 1;
      const staffCode = `${roleVal === 'official' ? 'DL-OFF' : 'DL-EMP'}-${String(countForRole).padStart(2, '0')}`;
      const newStaff = {
        id: `staff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        staffCode,
        role: roleVal as 'official' | 'employee',
        nameBn: staffNameBn.trim(),
        designationBn: staffDesignationBn.trim(),
        phone: staffPhone.trim(),
        email: staffEmail.trim(),
        password: staffPassword.trim(),
        department: (roleVal === 'official' ? 'administration' : 'academic') as 'administration' | 'academic',
        assignedClassIds,
        status: 'active' as const,
        createdAt: new Date().toISOString(),
      };
      const nextAccounts = [...existingAccounts, newStaff];
      saveLocalStaffAccounts(nextAccounts);
      setStaffAccountsList(nextAccounts);
      onLoginSuccess(
        {
          role: newStaff.role,
          accountId: newStaff.id,
          displayName: newStaff.nameBn,
          subLabel: newStaff.designationBn,
          staffCode: newStaff.staffCode,
        },
        null
      );
    } finally {
      setIsLoading(false);
    }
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

        // Local fallback activation against SchoolContext / bundled students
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

  const fillQuickDemo = () => {
    setAuthMode('signin');
    setFeedback(null);
    if (selectedPortal === 'official') {
      setIdentifier('DL-PRN-01');
      setPassword('admin123');
    }
  };

  const toggleClassAssignment = (cid: string) => {
    setAssignedClassIds((prev) =>
      prev.includes(cid) ? prev.filter((c) => c !== cid) : [...prev, cid]
    );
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
      idLabel: 'অফিসিয়াল আইডি / নাম / মোবাইল',
      idPlaceholder: 'যেমন: DL-PRN-01, DL-DIR-01, DL-VP-01 অথবা নাম',
      demoHint: 'প্রিন্সিপাল আইডি: DL-PRN-01 (বা DL-ADMIN) · পাসওয়ার্ড: admin123',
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-6">
          {/* Zone 1: Academy Wordmark */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white p-1 rounded-full border border-stone-200 shadow-xs shrink-0">
              <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={40} />
            </div>
            <span className="font-serif font-bold text-lg sm:text-xl text-[#0F1E3D] tracking-tight truncate">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </span>
          </div>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <a href="#campus-overview" className="hover:text-[#0F1E3D] transition-colors whitespace-nowrap shrink-0">
              প্রতিষ্ঠান পরিচিতি
            </a>
            <a href="#portal-roles" className="hover:text-[#0F1E3D] transition-colors whitespace-nowrap shrink-0">
              পোর্টাল সুবিধাসমূহ
            </a>
            <a href="#academy-security" className="hover:text-[#0F1E3D] transition-colors whitespace-nowrap shrink-0">
              নিরাপত্তা ব্যবস্থা
            </a>
          </nav>

          {/* Zone 3: Single Clean Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="badge" />
            <a
              href="#portal-auth-box"
              className="px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 shadow-xs"
            >
              পোর্টাল প্রবেশ
            </a>
          </div>
        </div>
      </header>

      {/* Main Split Institutional Hero + 3-Portal Sign-In Gateway */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12">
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
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        পাসওয়ার্ড / গোপন পিন
                      </label>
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

                    {/* Helpful Starter Info (Auto-fill only for Official demo) */}
                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 text-[11px] text-stone-500">
                      <span>{activeMeta.demoHint}</span>
                      {selectedPortal === 'official' && (
                        <button
                          type="button"
                          onClick={fillQuickDemo}
                          className="text-[#0F1E3D] font-bold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          অটো-ফিল
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {/* ---------------- SIGN UP: OFFICIAL OR EMPLOYEE ---------------- */}
                {authMode === 'signup' && (selectedPortal === 'official' || selectedPortal === 'employee') && (
                  <form onSubmit={handleStaffSignUpSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        পূর্ণ নাম *
                      </label>
                      <input
                        type="text"
                        value={staffNameBn}
                        onChange={(e) => setStaffNameBn(e.target.value)}
                        placeholder={selectedPortal === 'official' ? 'যেমন: মোঃ কামরুল ইসলাম' : 'যেমন: নুসরাত জাহান'}
                        required
                        className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          পদবি *
                        </label>
                        <select
                          value={staffDesignationBn}
                          onChange={(e) => setStaffDesignationBn(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                        >
                          {STAFF_DESIGNATIONS.filter((d) =>
                            selectedPortal === 'official'
                              ? d.defaultRole === 'official'
                              : d.defaultRole === 'employee'
                          ).map((d) => (
                            <option key={d.key} value={d.labelBn}>
                              {toBengaliNumber(d.order)}। {d.labelBn}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          মোবাইল নম্বর *
                        </label>
                        <input
                          type="tel"
                          value={staffPhone}
                          onChange={(e) => setStaffPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          required
                          className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          ই-মেইল (ঐচ্ছিক)
                        </label>
                        <input
                          type="email"
                          value={staffEmail}
                          onChange={(e) => setStaffEmail(e.target.value)}
                          placeholder="name@school.com"
                          className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          নতুন পাসওয়ার্ড *
                        </label>
                        <input
                          type="password"
                          value={staffPassword}
                          onChange={(e) => setStaffPassword(e.target.value)}
                          placeholder="কমপক্ষে ৪ অক্ষর"
                          required
                          className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm"
                        />
                      </div>
                    </div>

                    {selectedPortal === 'official' ? (
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          প্রতিষ্ঠানের অফিসিয়াল ভেরিফিকেশন কোড *
                        </label>
                        <input
                          type="text"
                          value={officialVerifyCode}
                          onChange={(e) => setOfficialVerifyCode(e.target.value)}
                          placeholder="কোড দিন (প্রথমবার: DL-ADMIN)"
                          required
                          className="w-full px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50/40 text-sm"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                          দায়িত্বপ্রাপ্ত শ্রেণিসমূহ
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {classes.map((c) => {
                            const active = assignedClassIds.includes(c.id);
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => toggleClassAssignment(c.id)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                                  active
                                    ? 'bg-teal-800 text-white border-teal-800'
                                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                                }`}
                              >
                                {c.nameBn}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${activeMeta.buttonClass}`}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {isLoading
                          ? 'সংরক্ষণ হচ্ছে...'
                          : selectedPortal === 'official'
                          ? 'অফিসিয়াল অ্যাকাউন্ট তৈরি ও প্রবেশ'
                          : 'এমপ্লয়ী নিবন্ধন ও ড্যাশবোর্ডে প্রবেশ'}
                      </span>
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
      </main>
    </div>
  );
};

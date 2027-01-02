import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Calculator,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cloud,
  CloudOff,
  CreditCard,
  FileBadge,
  FileCheck2,
  FileText,
  GraduationCap,
  HeartHandshake,
  HelpCircle,
  LayoutGrid,
  Library,
  Link2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Moon,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Send,
  ShieldAlert,
  ShieldCheck,
  TableProperties,
  Timer,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle,
  UserCheck,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import {
  PortalAuthSession,
  StaffAccount,
  StaffCategoryKey,
  StaffLeaveType,
} from '../types';
import { toBengaliNumber } from '../utils/bengali';
import {
  LEAVE_TYPE_LABELS,
  computeLeaveDaysCount,
  computeMonthlyStaffPayroll,
  computeStaffWorkedMinutes,
  formatWorkedDurationBn,
  getDesignationMeta,
  getDhakaTodayIso,
  isDelegatedGateScannerAccount,
  isDeveloperOfficialAccount,
  isPrincipalAccount,
  isTeacherReadOnlyAccount,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import { resolveLinkedChildrenForAccount } from '../utils/linkedChildren';
import { Heart } from 'lucide-react';
import { ManagementRequisitionSection } from './ManagementRequisitionSection';
import { SchoolSocialLinks } from './SchoolSocialLinks';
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
import { TeacherStudentDevelopmentHub } from './TeacherStudentDevelopmentHub';
import { TeacherTermPrepAndAttendancePanel } from './TeacherTermPrepAndAttendancePanel';
import { TeacherMeritCommentsControlCard } from './TeacherMeritCommentsControlCard';
import { ResultReviewCommentsPanel } from './ResultReviewCommentsPanel';
import { InviteLinkManager } from './InviteLinkManager';
import {
  MARK_SUBMISSION_STATUS_META,
  buildMarkSubmissionId,
  computeLiveSubjectMarkStats,
  findMatchingMarkSubmission,
} from '../utils/markApproval';
import { normalizeAcademicYearKey } from '../utils/examRecordsMerge';
import {
  DashboardKpiCard,
  DashboardSectionHeader,
  ROLE_DASHBOARD_THEMES,
} from './DashboardRoleCard';
import {
  RoutineClassTarget,
  TeacherRoutineReminderCard,
} from './TeacherRoutineReminderCard';
import { AssemblyAndBellScheduleCard } from './AssemblyAndBellScheduleCard';

interface CategoryStaffDashboardViewProps {
  session: PortalAuthSession;
  onNavigate: (tab: string) => void;
  onOpenClassroomTarget?: (target: RoutineClassTarget) => void;
  isDeviceLocked?: boolean;
  onLogout?: () => void;
  onRequestOfficeUnlock?: () => void;
  readOnly?: boolean;
}

interface CategoryModuleItem {
  id: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
}

interface CategoryVisualMeta {
  workspaceSubtitle: string;
  heroSurfaceClass: string;
  accentLabel: string;
  roleBadgeIcon: React.ComponentType<{ className?: string }>;
  dutySectionTitle: string;
  modules: CategoryModuleItem[];
}

const CATEGORY_VISUALS: Record<StaffCategoryKey, CategoryVisualMeta> = {
  education_entrepreneur: {
    workspaceSubtitle: 'প্রাতিষ্ঠানিক কৌশল, রাজস্ব ও উপস্থিতি তদারকি',
    heroSurfaceClass: 'bg-gradient-to-br from-[#0B1733] via-[#132952] to-[#0E1E3B]',
    accentLabel: '১। শিক্ষা উদ্যোক্তা',
    roleBadgeIcon: Award,
    dutySectionTitle: 'উদ্যোক্তা ও বোর্ড তদারকি কার্যক্রম',
    modules: [
      {
        id: 'dashboard',
        title: 'লাইভ নির্বাহী ড্যাশবোর্ড',
        desc: 'ক্লাস অনুযায়ী শিক্ষার্থী উপস্থিতি ও স্টাফ কনফার্মেশন পর্যালোচনা',
        icon: Users,
        iconClass: 'bg-[#0F1E3D] text-amber-300',
      },
      {
        id: 'daily_report',
        title: 'দৈনিক ফি আদায় ও আয়-ব্যয়',
        desc: 'নগদ ও ব্যাংক জমার দৈনিক সমাপনী প্রতিবেদন',
        icon: Receipt,
        iconClass: 'bg-emerald-800 text-white',
      },
      {
        id: 'staff_management',
        title: 'স্টাফ, বেতন ও ছুটি অনুমোদন',
        desc: 'সকল ২০ জন স্টাফের বেতন কাঠামো ও ছুটির আবেদন পর্যালোচনা',
        icon: Briefcase,
        iconClass: 'bg-indigo-800 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার',
        desc: 'প্রতিষ্ঠানের বাৎসরিক ছুটি ও কর্মসূচি সূচি',
        icon: CalendarDays,
        iconClass: 'bg-slate-800 text-white',
      },
    ],
  },
  principal: {
    workspaceSubtitle: 'একাডেমিক নেতৃত্ব, পরীক্ষা ও স্টাফ নিয়ন্ত্রণ',
    heroSurfaceClass: 'bg-gradient-to-br from-[#131C3A] via-[#1E2B58] to-[#0F172A]',
    accentLabel: '২। প্রিন্সিপাল',
    roleBadgeIcon: ShieldCheck,
    dutySectionTitle: 'প্রিন্সিপাল দৈনন্দিন দায়িত্ব ও তদারকি',
    modules: [
      {
        id: 'dashboard',
        title: 'লাইভ উপস্থিতি ও ভয়েস মনিটর',
        desc: 'সকল শিক্ষক ও কর্মচারীর রিয়েলটাইম প্রবেশ-প্রস্থান ড্যাশবোর্ড',
        icon: Users,
        iconClass: 'bg-[#0F1E3D] text-amber-300',
      },
      {
        id: 'staff_management',
        title: 'স্টাফ ও ছুটির অনুমোদন',
        desc: 'ছুটির আবেদন অনুমোদন ও বেতন-ওভারটাইম কনফিগারেশন',
        icon: Briefcase,
        iconClass: 'bg-indigo-800 text-white',
      },
      {
        id: 'results',
        title: 'রেজাল্ট কার্ড ও পারফরম্যান্স',
        desc: 'পরীক্ষার ফলাফল অনুমোদন ও মেধাতালিকা প্রকাশ',
        icon: Printer,
        iconClass: 'bg-emerald-800 text-white',
      },
      {
        id: 'digital_security',
        title: 'ডিজিটাল গেটপাস নিয়ন্ত্রণ',
        desc: 'শিক্ষার্থীর নিরাপদ প্রবেশ ও অভিভাবক ভয়েস অ্যালার্ট',
        icon: QrCode,
        iconClass: 'bg-teal-800 text-white',
      },
      {
        id: 'sms',
        title: 'এসএমএস নোটিশ ও বার্তা',
        desc: 'অভিভাবক ও স্টাফদের জরুরি প্রাতিষ্ঠানিক বার্তা',
        icon: MessageSquare,
        iconClass: 'bg-amber-700 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার',
        desc: 'পরীক্ষা, ছুটি ও প্রাতিষ্ঠানিক সময়সূচি',
        icon: CalendarDays,
        iconClass: 'bg-slate-800 text-white',
      },
    ],
  },
  vice_principal: {
    workspaceSubtitle: 'একাডেমিক রুটিন, শৃঙ্খলা ও পরীক্ষা সমন্বয়',
    heroSurfaceClass: 'bg-gradient-to-br from-[#0F2942] via-[#163B5C] to-[#0B1D30]',
    accentLabel: '৩। সহ অধ্যক্ষ',
    roleBadgeIcon: GraduationCap,
    dutySectionTitle: 'সহ অধ্যক্ষ একাডেমিক সমন্বয় লগ',
    modules: [
      {
        id: 'dashboard',
        title: 'লাইভ ক্লাস ও স্টাফ মনিটর',
        desc: 'দৈনিক শিক্ষার্থী হাজিরা ও শ্রেণিকক্ষ শৃঙ্খলা পর্যবেক্ষণ',
        icon: Users,
        iconClass: 'bg-[#0F1E3D] text-white',
      },
      {
        id: 'attendance',
        title: 'শিক্ষার্থী উপস্থিতি তদারকি',
        desc: 'সকল শ্রেণির দৈনিক ও মাসিক হাজিরা প্রতিবেদন',
        icon: CalendarCheck,
        iconClass: 'bg-teal-800 text-white',
      },
      {
        id: 'tabulation',
        title: 'ট্যাবুল্যাশন মাস্টার শিট',
        desc: 'শ্রেণিভিত্তিক ফলাফল যাচাই ও এক্সপোর্ট',
        icon: TableProperties,
        iconClass: 'bg-indigo-800 text-white',
      },
      {
        id: 'admit_card',
        title: 'এডমিট কার্ড জেনারেটর',
        desc: 'পরীক্ষার প্রবেশপত্র প্রস্তুত ও প্রিন্ট সমন্বয়',
        icon: FileBadge,
        iconClass: 'bg-amber-700 text-white',
      },
      {
        id: 'seat_plan',
        title: 'পরীক্ষার আসন বিন্যাস',
        desc: 'কক্ষভিত্তিক রোল ও ছবিযুক্ত সিট প্ল্যান',
        icon: LayoutGrid,
        iconClass: 'bg-emerald-800 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার',
        desc: 'পরীক্ষা ও পাঠ্যক্রম সময়সূচি',
        icon: CalendarDays,
        iconClass: 'bg-slate-800 text-white',
      },
    ],
  },
  accountant_clerk: {
    workspaceSubtitle: 'বেতন-ভাতা, ফি আদায় ও দাপ্তরিক হিসাবরক্ষণ',
    heroSurfaceClass: 'bg-gradient-to-br from-[#0B3B2E] via-[#0F4F3D] to-[#082A21]',
    accentLabel: '৪। একাউন্টেন্ট কম কেরানী',
    roleBadgeIcon: Calculator,
    dutySectionTitle: 'হিসাব ও কেরানী দাপ্তরিক লগ',
    modules: [
      {
        id: 'fees',
        title: 'বকেয়া ও ফি আদায়',
        desc: 'শিক্ষার্থীর ফি সংগ্রহ, মানি রিসিট ও ডিউ স্লিপ প্রিন্ট',
        icon: CreditCard,
        iconClass: 'bg-emerald-800 text-white',
      },
      {
        id: 'daily_report',
        title: 'দৈনিক ফি আদায় রিপোর্ট',
        desc: 'আজকের মোট নগদ-অনলাইন আয় ও খাতভিত্তিক সমাপনী',
        icon: Receipt,
        iconClass: 'bg-teal-800 text-white',
      },
      {
        id: 'defaulters',
        title: 'খেলাপি ও বকেয়া তালিকা',
        desc: '৩০+ দিন বকেয়া থাকা শিক্ষার্থীদের তালিকা ও তাগাদা',
        icon: ShieldAlert,
        iconClass: 'bg-rose-700 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার',
        desc: 'মাসিক বেতন ও পরীক্ষার সময়সূচি',
        icon: CalendarDays,
        iconClass: 'bg-slate-800 text-white',
      },
    ],
  },
  teacher: {
    workspaceSubtitle: 'শ্রেণি পাঠদান, হাজিরা, মূল্যায়ন ও ডিজিটাল কন্টেন্ট',
    heroSurfaceClass: 'bg-gradient-to-br from-[#0B3235] via-[#0F4347] to-[#135257]',
    accentLabel: '৫। শিক্ষক',
    roleBadgeIcon: BookOpen,
    dutySectionTitle: 'শিক্ষক শ্রেণি কার্যক্রম ও পাঠদান লগ',
    modules: [
      {
        id: 'class_routine',
        title: 'ক্লাস ও শিক্ষকের রুটিন',
        desc: 'আপনার নিজস্ব পিরিয়ড তালিকা, পূর্ণ মাস্টার রুটিন (প্লে–নবম) ও মূল কপি',
        icon: CalendarDays,
        iconClass: 'bg-[#0F1E3D] text-amber-300',
      },
      {
        id: 'classroom_lesson_hub',
        title: 'ক্লাসরুম ম্যানেজমেন্ট ও লেসন প্ল্যান',
        desc: '১৮টি কার্যকর কৌশল, রেডি স্ক্রিপ্ট, লাইভ টাইমার ও প্রতিদিনের ডিজিটাল লেসন প্ল্যান নোটবুক',
        icon: ClipboardCheck,
        iconClass: 'bg-[#0F4347] text-amber-300',
      },
      {
        id: 'attendance',
        title: 'শিক্ষার্থী উপস্থিতি ও হাজিরা',
        desc: 'প্রতিদিনের ক্লাস হাজিরা গ্রহণ ও মাসিক উপস্থিতি সংরক্ষণ',
        icon: CalendarCheck,
        iconClass: 'bg-teal-800 text-white',
      },
      {
        id: 'marks_entry',
        title: 'বিষয়ভিত্তিক মার্ক এন্ট্রি',
        desc: 'সাময়িক ও মাসিক পরীক্ষার নম্বর এন্ট্রি',
        icon: FileCheck2,
        iconClass: 'bg-emerald-800 text-white',
      },
      {
        id: 'notice_board_result',
        title: 'নোটিশ বোর্ড রেজাল্ট (A4)',
        desc: '১ম, ২য় ও বার্ষিক সম্মিলিত নম্বর, হাজিরা, উত্তীর্ণ শ্রেণি ও নতুন রোলসহ প্রিন্ট',
        icon: Printer,
        iconClass: 'bg-slate-900 text-amber-300',
      },
      {
        id: 'book_distribution',
        title: 'বই বিতরণী তথ্যছক ও প্রিন্ট',
        desc: 'শ্রেণি, রোল, নাম অনুযায়ী পিতা-মাতা, মোবাইল, স্বাক্ষর ও ছাত্র/অভি টিকসহ A4 ছক',
        icon: BookOpen,
        iconClass: 'bg-emerald-700 text-white',
      },
      {
        id: 'digital_library',
        title: 'ডিজিটাল লাইব্রেরি ও ই-বুক',
        desc: 'পিডিএফ, লেকচার শিট ও নোট আপলোড',
        icon: Library,
        iconClass: 'bg-slate-900 text-amber-300',
      },
      {
        id: 'syllabus',
        title: 'সিলেবাস ও মানবণ্টন',
        desc: 'শ্রেণি অনুযায়ী পাঠ্যক্রম নির্ধারণ',
        icon: BookOpen,
        iconClass: 'bg-cyan-800 text-white',
      },
      {
        id: 'notes',
        title: 'ক্লাস নোট ও লেকচার',
        desc: 'অধ্যায়ভিত্তিক সংক্ষিপ্ত নোট তৈরি',
        icon: FileText,
        iconClass: 'bg-indigo-800 text-white',
      },
      {
        id: 'question_papers',
        title: 'প্রশ্নপত্র প্রস্তুতকারক',
        desc: 'সৃজনশীল ও বহুনির্বাচনী প্রশ্নপত্র তৈরি',
        icon: HelpCircle,
        iconClass: 'bg-amber-700 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার',
        desc: 'ছুটি ও পরীক্ষার সময়সূচি',
        icon: CalendarDays,
        iconClass: 'bg-stone-800 text-white',
      },
    ],
  },
  office_assistant: {
    workspaceSubtitle: 'ঘণ্টা, ফাইল আদান-প্রদান ও গেটপাস সহায়তা',
    heroSurfaceClass: 'bg-gradient-to-br from-[#2B261E] via-[#3D3529] to-[#1E1A14]',
    accentLabel: '৬। দপ্তরী',
    roleBadgeIcon: Bell,
    dutySectionTitle: 'দপ্তরী দৈনন্দিন দাপ্তরিক ও গেট কার্যক্রম',
    modules: [
      {
        id: 'employee_scanner',
        title: 'স্মার্ট গেটপাস স্ক্যানার',
        desc: 'স্কুল গেটে শিক্ষার্থীর আইডি কার্ড স্ক্যানিংয়ে সহায়তা',
        icon: QrCode,
        iconClass: 'bg-amber-700 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার ও ছুটি',
        desc: 'বিদ্যালয় খোলা ও বন্ধের তারিখ ও সময়সূচি',
        icon: CalendarDays,
        iconClass: 'bg-slate-800 text-white',
      },
    ],
  },
  ayah: {
    workspaceSubtitle: 'শিশু শিক্ষার্থীদের যত্ন, পরিচ্ছন্নতা ও নিরাপত্তা সহায়তা',
    heroSurfaceClass: 'bg-gradient-to-br from-[#3D1D2E] via-[#51273D] to-[#29131F]',
    accentLabel: '৭। আয়া',
    roleBadgeIcon: HeartHandshake,
    dutySectionTitle: 'আয়া শিশু-যত্ন ও পরিচ্ছন্নতা কার্যক্রম',
    modules: [
      {
        id: 'employee_scanner',
        title: 'ছুটির সময় গেটপাস যাচাই',
        desc: 'ছোট শিক্ষার্থীদের অভিভাবকের কাছে হস্তান্তর ও স্ক্যান সহায়তা',
        icon: QrCode,
        iconClass: 'bg-rose-800 text-white',
      },
      {
        id: 'calendar',
        title: 'একাডেমিক ক্যালেন্ডার',
        desc: 'বিদ্যালয়ের কর্মদিবস ও বিশেষ অনুষ্ঠান সূচি',
        icon: CalendarDays,
        iconClass: 'bg-slate-800 text-white',
      },
    ],
  },
  night_guard: {
    workspaceSubtitle: 'রাত্রিকালীন নিরাপত্তা, তালা-চাবি ও ক্যাম্পাস টহল',
    heroSurfaceClass: 'bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#090D16]',
    accentLabel: '৮। নৈশ প্রহরী',
    roleBadgeIcon: Moon,
    dutySectionTitle: 'নৈশ প্রহরী নিরাপত্তা টহল ও হস্তান্তর লগ',
    modules: [
      {
        id: 'employee_scanner',
        title: 'ভোর ও গেট নিরাপত্তা স্ক্যানার',
        desc: 'সকালবেলা গেট খোলা ও প্রাথমিক প্রবেশ যাচাই',
        icon: QrCode,
        iconClass: 'bg-slate-800 text-amber-300',
      },
      {
        id: 'calendar',
        title: 'ক্যাম্পাস ছুটি ও অনুষ্ঠান সূচি',
        desc: 'ছুটির দিনে বিশেষ নিরাপত্তা প্রস্তুতি দেখুন',
        icon: CalendarDays,
        iconClass: 'bg-indigo-900 text-white',
      },
    ],
  },
};

const BENGALI_MONTH_NAMES = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

function formatMonthLabelBn(monthIso: string): string {
  const [yStr, mStr] = monthIso.split('-');
  const mIdx = Number(mStr) - 1;
  const mName = BENGALI_MONTH_NAMES[mIdx] || monthIso;
  return `${mName} ${toBengaliNumber(yStr)}`;
}

export const CategoryStaffDashboardView: React.FC<CategoryStaffDashboardViewProps> = ({
  session,
  onNavigate,
  onOpenClassroomTarget,
  isDeviceLocked = false,
  onLogout,
  onRequestOfficeUnlock,
  readOnly = false,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    calendarEvents,
    staffAccounts,
    staffAttendance,
    staffLeaves,
    staffRequisitions,
    staffActivities,
    refreshStaffOverview,
    recordStaffAttendanceAction,
    submitStaffLeave,
    cancelStaffLeave,
    addStaffActivity,
    deleteStaffActivity,
    examTerms,
    examRecords,
    markEntrySubmissions,
    selectedYear,
    cloudUser,
    cloudSyncError,
    cloudPushAuthorized,
    cloudStaffAccess,
    connectCloudSync,
    disconnectCloudSync,
  } = useSchool();

  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [gmailNotice, setGmailNotice] = useState<string | null>(null);
  const [showMyProfileModal, setShowMyProfileModal] = useState(false);
  const [showMyIdCardModal, setShowMyIdCardModal] = useState(false);
  const [showMyCertPortal, setShowMyCertPortal] = useState(false);
  const [activeCertPreview, setActiveCertPreview] = useState<{
    mode: 'approved_staff_copy' | 'draft_locked_preview';
    req: import('../types').StaffRequisition;
  } | null>(null);
  const [teacherDashTab, setTeacherDashTab] = useState<
    'home' | 'guardian_links' | 'classroom' | 'personal'
  >('home');

  const todayIso = getDhakaTodayIso();
  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayIso.slice(0, 7));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isUpdatingAtt, setIsUpdatingAtt] = useState(false);
  const [attFeedback, setAttFeedback] = useState<string | null>(null);

  // Activity form state
  const [activityTitle, setActivityTitle] = useState('');
  const [activityDetails, setActivityDetails] = useState('');
  const [isSavingActivity, setIsSavingActivity] = useState(false);
  const [activityFeedback, setActivityFeedback] = useState<string | null>(null);

  // Leave request form & history filter state
  const [leaveType, setLeaveType] = useState<StaffLeaveType>('casual');
  const [leaveStart, setLeaveStart] = useState(todayIso);
  const [leaveEnd, setLeaveEnd] = useState(todayIso);
  const [leaveReason, setLeaveReason] = useState('');
  const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);
  const [leaveFeedback, setLeaveFeedback] = useState<string | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected'
  >('all');
  const [confirmCancelLeaveId, setConfirmCancelLeaveId] = useState<string | null>(null);
  const [cancellingLeaveId, setCancellingLeaveId] = useState<string | null>(null);

  useEffect(() => {
    void refreshStaffOverview();
  }, [refreshStaffOverview]);

  const staffProfile: StaffAccount = useMemo(() => {
    const found = staffAccounts.find((a) => a.id === session.accountId);
    if (found) return found;
    const fallbackDes = normalizeStaffDesignation(session.designationBn || session.subLabel);
    const meta = getDesignationMeta(fallbackDes);
    return {
      id: session.accountId,
      staffCode: session.staffCode || 'DL-STF',
      role: session.role === 'official' ? 'official' : 'employee',
      categoryKey: meta.key,
      nameBn: session.displayName,
      designationBn: meta.labelBn,
      phone: '',
      password: '',
      baseMonthlySalary: meta.defaultBaseSalary,
      dailyShiftHours: meta.defaultShiftHours,
      overtimeHourlyRate: meta.defaultOvertimeRatePerHour,
      status: 'active',
      createdAt: `${todayIso.slice(0, 7)}-01`,
    };
  }, [staffAccounts, session, todayIso]);

  const categoryKey = resolveStaffCategoryKey(
    staffProfile,
    session.designationBn || session.subLabel
  );
  const designationMeta = getDesignationMeta(staffProfile.designationBn);
  const visualMeta = CATEGORY_VISUALS[categoryKey];
  const RoleBadgeIcon = visualMeta.roleBadgeIcon;
  const isDualTeacher = Boolean(
    (staffProfile.isAlsoTeacher || session.isAlsoTeacher) && categoryKey !== 'teacher'
  );
  const isTeacherView = categoryKey === 'teacher' || isDualTeacher;
  const isReadOnlyTeacher = Boolean(readOnly || isTeacherReadOnlyAccount(staffProfile));

  const isDelegatedGateScanner = isDelegatedGateScannerAccount(staffProfile.id, schoolInfo);

  const effectiveModules = useMemo(() => {
    const map = new Map<string, CategoryModuleItem>();
    for (const m of visualMeta.modules) map.set(m.id, m);
    if (isDualTeacher) {
      for (const tm of CATEGORY_VISUALS.teacher.modules) {
        if (!map.has(tm.id)) map.set(tm.id, tm);
      }
    }
    if (isDelegatedGateScanner && staffProfile.role !== 'official') {
      map.set('employee_scanner', {
        id: 'employee_scanner',
        title: 'অনুমোদিত গেটপাস স্ক্যানার (শিক্ষক ও শিক্ষার্থী)',
        desc: 'প্রিন্সিপাল কর্তৃক অনুমোদিত — শিক্ষার্থী ও শিক্ষক-কর্মচারীদের আইডি কার্ড QR স্ক্যান করে হাজিরা সম্পন্ন করুন',
        icon: QrCode,
        iconClass: 'bg-teal-800 text-amber-300',
      });
    }
    if (staffProfile.role === 'employee') {
      for (const hiddenId of ['final_merit_slip', 'admit_card', 'seat_plan', 'tabulation']) {
        map.delete(hiddenId);
      }
    }
    return Array.from(map.values());
  }, [isDualTeacher, isDelegatedGateScanner, staffProfile.role, visualMeta.modules]);

  const linkedChildren = useMemo(() => {
    const resolved = resolveLinkedChildrenForAccount({
      students,
      classes,
      staffAccount: staffProfile,
    });
    if (resolved.length > 0) return resolved;
    return Array.isArray(session.linkedChildren) ? session.linkedChildren : [];
  }, [students, classes, staffProfile, session.linkedChildren]);

  // Match open attendance record (today, or overnight unclosed record within last 18h for নৈশ প্রহরী)
  const myActiveAttendance = useMemo(() => {
    const todayRec = staffAttendance.find(
      (r) => r.staffId === staffProfile.id && r.date === todayIso
    );
    if (todayRec) return todayRec;
    if (designationMeta.isOvernightShift) {
      const openOvernight = staffAttendance.find(
        (r) =>
          r.staffId === staffProfile.id &&
          !r.checkOutTime &&
          typeof r.checkInMs === 'number' &&
          nowMs - r.checkInMs <= 18 * 3600000
      );
      if (openOvernight) return openOvernight;
    }
    return undefined;
  }, [staffAttendance, staffProfile.id, todayIso, designationMeta.isOvernightShift, nowMs]);

  useEffect(() => {
    if (!myActiveAttendance || myActiveAttendance.checkOutTime) return;
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [myActiveAttendance?.id, myActiveAttendance?.checkOutTime]);

  const myActiveWorked = myActiveAttendance
    ? computeStaffWorkedMinutes(myActiveAttendance, nowMs)
    : null;

  // Monthly payroll, attendance, overtime, leave, absent calculations
  const payroll = useMemo(
    () =>
      computeMonthlyStaffPayroll({
        staff: staffProfile,
        attendanceRecords: staffAttendance,
        leaveRequests: staffLeaves,
        calendarEvents,
        monthIso: selectedMonth,
        todayIso,
        nowMs,
      }),
    [staffProfile, staffAttendance, staffLeaves, calendarEvents, selectedMonth, todayIso, nowMs]
  );

  const myLeaves = useMemo(
    () =>
      staffLeaves
        .filter((l) => l.staffId === staffProfile.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [staffLeaves, staffProfile.id]
  );

  const myPendingLeavesCount = useMemo(
    () => myLeaves.filter((l) => l.status === 'pending').length,
    [myLeaves]
  );

  const myCertStats = useMemo(() => {
    const mine = staffRequisitions.filter(
      (r) => r.requestedByStaffId === staffProfile.id && r.category === 'certificate'
    );
    return {
      approvedCount: mine.filter((r) => r.status === 'approved').length,
      pendingCount: mine.filter((r) => r.status === 'pending').length,
    };
  }, [staffRequisitions, staffProfile.id]);

  const myMarkSubmissions = useMemo(() => {
    const normYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
    const byId = new Map<string, import('../types').MarkEntrySubmission>();

    const allSubs = Object.values(markEntrySubmissions || {}).filter(
      (s) => s && (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normYear)
    );
    const mineExplicit = allSubs.filter(
      (s) =>
        s.teacherStaffId === staffProfile.id ||
        (staffProfile.staffCode && s.teacherStaffCode === staffProfile.staffCode) ||
        (staffProfile.nameBn && s.teacherNameBn === staffProfile.nameBn)
    );
    for (const sub of mineExplicit) {
      byId.set(sub.id, sub);
    }

    const myAssignedIds = staffProfile.assignedClassIds || [];
    const targetClasses =
      myAssignedIds.length > 0 ? classes.filter((c) => myAssignedIds.includes(c.id)) : classes;
    const normalizedStaffName = (staffProfile.nameBn || '').trim();

    for (const term of examTerms) {
      for (const cls of targetClasses) {
        const secs = new Set<string>();
        for (const stu of students) {
          if (
            stu.classId === cls.id &&
            (!stu.academicYear || normalizeAcademicYearKey(stu.academicYear) === normYear)
          ) {
            secs.add((stu.section || '').trim());
          }
        }
        if (secs.size === 0) secs.add('');

        for (const sec of secs) {
          for (const sub of cls.defaultSubjects || []) {
            const liveStats = computeLiveSubjectMarkStats({
              students,
              examRecords,
              examId: term.id,
              academicYear: normYear,
              classId: cls.id,
              section: sec,
              subjectId: sub.id,
            });
            if (liveStats.enteredCount <= 0) continue;

            const existingSub = findMatchingMarkSubmission({
              markEntrySubmissions,
              examId: term.id,
              academicYear: normYear,
              classId: cls.id,
              section: sec,
              subjectId: sub.id,
            });

            const enteredByMe =
              (normalizedStaffName &&
                liveStats.lastUpdatedBy &&
                liveStats.lastUpdatedBy.includes(normalizedStaffName)) ||
              (existingSub &&
                (existingSub.teacherStaffId === staffProfile.id ||
                  (staffProfile.staffCode &&
                    existingSub.teacherStaffCode === staffProfile.staffCode) ||
                  (normalizedStaffName && existingSub.teacherNameBn === normalizedStaffName))) ||
              myAssignedIds.includes(cls.id);

            if (!enteredByMe) continue;

            const key =
              existingSub?.id ||
              buildMarkSubmissionId({
                examId: term.id,
                academicYear: normYear,
                classId: cls.id,
                section: sec,
                subjectId: sub.id,
              });
            if (!byId.has(key)) {
              byId.set(key, {
                id: key,
                examId: term.id,
                examNameBn: term.nameBn,
                academicYear: normYear,
                classId: cls.id,
                classNameBn: cls.nameBn,
                section: sec,
                subjectId: sub.id,
                subjectNameBn: sub.nameBn,
                teacherStaffId: existingSub?.teacherStaffId || staffProfile.id,
                teacherStaffCode: existingSub?.teacherStaffCode || staffProfile.staffCode,
                teacherNameBn:
                  existingSub?.teacherNameBn || liveStats.lastUpdatedBy || staffProfile.nameBn,
                enteredCount: liveStats.enteredCount,
                totalStudents: liveStats.totalStudents,
                status: existingSub?.status || 'pending_approval',
                submittedAt:
                  existingSub?.submittedAt || liveStats.lastUpdatedAt || new Date().toISOString(),
                updatedAt:
                  liveStats.lastUpdatedAt || existingSub?.updatedAt || new Date().toISOString(),
                principalComment: existingSub?.principalComment,
                principalNameBn: existingSub?.principalNameBn,
                principalDecisionAt: existingSub?.principalDecisionAt,
              });
            }
          }
        }
      }
    }

    return Array.from(byId.values()).sort(
      (a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0)
    );
  }, [
    markEntrySubmissions,
    examRecords,
    examTerms,
    classes,
    students,
    selectedYear,
    staffProfile.id,
    staffProfile.staffCode,
    staffProfile.nameBn,
    staffProfile.assignedClassIds,
  ]);
  const myApprovedLeavesCount = useMemo(
    () => myLeaves.filter((l) => l.status === 'approved').length,
    [myLeaves]
  );
  const myRejectedLeavesCount = useMemo(
    () => myLeaves.filter((l) => l.status === 'rejected').length,
    [myLeaves]
  );
  const myApprovedTotalDays = useMemo(
    () =>
      myLeaves
        .filter((l) => l.status === 'approved')
        .reduce((sum, l) => sum + (Number(l.daysCount) || 0), 0),
    [myLeaves]
  );
  const filteredMyLeaves = useMemo(
    () =>
      leaveStatusFilter === 'all'
        ? myLeaves
        : myLeaves.filter((l) => l.status === leaveStatusFilter),
    [myLeaves, leaveStatusFilter]
  );
  const calculatedLeaveDays = useMemo(
    () => computeLeaveDaysCount(leaveStart, leaveEnd),
    [leaveStart, leaveEnd]
  );

  const myActivities = useMemo(
    () =>
      staffActivities
        .filter((a) => a.staffId === staffProfile.id)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [staffActivities, staffProfile.id]
  );

  const myTodayActivitiesCount = useMemo(
    () => myActivities.filter((a) => a.date === todayIso).length,
    [myActivities, todayIso]
  );

  const canSelfMarkAttendance =
    session.role === 'official' &&
    (isPrincipalAccount(staffProfile) || isDeveloperOfficialAccount(staffProfile));

  const handleSelfAttendance = async (action: 'checkin' | 'checkout') => {
    if (!canSelfMarkAttendance) {
      setAttFeedback('নিরাপত্তা নীতি: ব্যক্তিগত ড্যাশবোর্ড থেকে হাজিরা বন্ধ — স্কুল গেটে আইডি কার্ড স্ক্যান করুন।');
      return;
    }
    setIsUpdatingAtt(true);
    setAttFeedback(null);
    try {
      const saved = await recordStaffAttendanceAction(
        {
          id: staffProfile.id,
          staffCode: staffProfile.staffCode,
          nameBn: staffProfile.nameBn,
          designationBn: designationMeta.labelBn,
        },
        action,
        'official_dashboard'
      );
      if (!saved) {
        setAttFeedback('হাজিরা সংরক্ষণ অনুমোদিত হয়নি। অফিসিয়াল সেশন যাচাই করুন।');
        return;
      }
      setAttFeedback(
        action === 'checkin'
          ? 'আজকের প্রবেশ (চেক-ইন) সংরক্ষিত হয়েছে ও পরিচালনা ড্যাশবোর্ডে পাঠানো হয়েছে।'
          : `প্রস্থান (চেক-আউট) রেকর্ড সম্পন্ন${saved?.workedDurationBn ? ` — মোট সময়: ${saved.workedDurationBn}` : ''}।`
      );
      setTimeout(() => setAttFeedback(null), 5000);
    } finally {
      setIsUpdatingAtt(false);
    }
  };

  const handleLogQuickDuty = async (dutyTitle: string) => {
    setIsSavingActivity(true);
    setActivityFeedback(null);
    try {
      const created = await addStaffActivity({
        staffId: staffProfile.id,
        staffNameBn: staffProfile.nameBn,
        designationBn: designationMeta.labelBn,
        date: todayIso,
        title: dutyTitle,
        details: `${designationMeta.labelBn} নির্ধারিত দৈনিক দায়িত্ব সম্পন্ন`,
      });
      if (created) {
        setActivityFeedback('দায়িত্ব সম্পন্ন হিসেবে সংরক্ষিত হয়েছে।');
        setTimeout(() => setActivityFeedback(null), 3500);
      }
    } finally {
      setIsSavingActivity(false);
    }
  };

  const handleAddCustomActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityTitle.trim()) return;
    setIsSavingActivity(true);
    setActivityFeedback(null);
    try {
      const created = await addStaffActivity({
        staffId: staffProfile.id,
        staffNameBn: staffProfile.nameBn,
        designationBn: designationMeta.labelBn,
        date: todayIso,
        title: activityTitle.trim(),
        details: activityDetails.trim(),
      });
      if (created) {
        setActivityTitle('');
        setActivityDetails('');
        setActivityFeedback('নতুন অ্যাক্টিভিটি সফলভাবে যোগ করা হয়েছে।');
        setTimeout(() => setActivityFeedback(null), 3500);
      }
    } finally {
      setIsSavingActivity(false);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveFeedback(null);
    setLeaveError(null);
    if (!leaveStart || !leaveEnd) {
      setLeaveError('শুরুর ও শেষের তারিখ নির্বাচন করুন।');
      return;
    }
    if (leaveEnd < leaveStart) {
      setLeaveError('শেষের তারিখ অবশ্যই শুরুর তারিখের সমান বা পরের হতে হবে।');
      return;
    }
    if (!leaveReason.trim()) {
      setLeaveError('অনুগ্রহ করে ছুটির কারণ লিখুন।');
      return;
    }
    setIsSubmittingLeave(true);
    try {
      const created = await submitStaffLeave({
        staffId: staffProfile.id,
        staffCode: staffProfile.staffCode,
        staffNameBn: staffProfile.nameBn,
        designationBn: designationMeta.labelBn,
        startDate: leaveStart,
        endDate: leaveEnd,
        leaveType,
        reason: leaveReason.trim(),
      });
      if (created) {
        setLeaveReason('');
        setLeaveStatusFilter('all');
        setLeaveFeedback(
          `মোট ${toBengaliNumber(created.daysCount)} দিনের ছুটির আবেদন জমা হয়েছে। প্রিন্সিপালের অফিসিয়াল ড্যাশবোর্ডে তাৎক্ষণিক পৌঁছে গেছে।`
        );
        setTimeout(() => setLeaveFeedback(null), 6000);
      } else {
        setLeaveError('ছুটির আবেদন পাঠানো যায়নি। তারিখ ও কারণ যাচাই করে আবার চেষ্টা করুন।');
      }
    } finally {
      setIsSubmittingLeave(false);
    }
  };

  const handleCancelPendingLeave = async (leaveId: string) => {
    setCancellingLeaveId(leaveId);
    setLeaveFeedback(null);
    setLeaveError(null);
    try {
      const ok = await cancelStaffLeave(leaveId, staffProfile.id);
      setConfirmCancelLeaveId(null);
      if (ok) {
        setLeaveFeedback('অপেক্ষমান ছুটির আবেদন প্রত্যাহার করা হয়েছে।');
        setTimeout(() => setLeaveFeedback(null), 4500);
      } else {
        setLeaveError('আবেদনটি প্রত্যাহার করা যায়নি (সম্ভবত ইতিমধ্যে পর্যালোচিত হয়েছে)।');
      }
    } finally {
      setCancellingLeaveId(null);
    }
  };

  const assignedClassIds = staffProfile.assignedClassIds || [];
  const assignedClasses = classes.filter((c) => assignedClassIds.includes(c.id));
  const assignedStudentsCount =
    assignedClassIds.length > 0
      ? students.filter((s) => assignedClassIds.includes(s.classId)).length
      : students.length;

  const roleHeroClass = isTeacherView
    ? ROLE_DASHBOARD_THEMES.teacher.heroClass
    : ROLE_DASHBOARD_THEMES.employee.heroClass;

  return (
    <div className="space-y-6">
      {/* 1. Category-Tailored Header & Silent Live Check-In / Check-Out (Aligned with Principal Layout) */}
      <section
        className={`${roleHeroClass} rounded-2xl p-5 sm:p-6 text-white border transition-colors`}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <button
                type="button"
                onClick={() => setShowMyProfileModal(true)}
                title="আমার প্রোফাইল ও ছবি দেখুন বা পরিবর্তন করুন"
                className="w-16 h-20 rounded-xl bg-white/10 border-2 border-amber-300/60 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-amber-300 transition"
              >
                {isValidStaffImageRef(staffProfile.avatarUrl) ? (
                  <img
                    src={staffProfile.avatarUrl}
                    alt={staffProfile.nameBn}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <RoleBadgeIcon className="w-7 h-7 text-amber-300" />
                )}
              </button>
              <div className="min-w-0 space-y-1.5">
                <div className="text-xs text-slate-200 font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold text-amber-300">{visualMeta.accentLabel}</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="font-mono text-white/95">আইডি: {staffProfile.staffCode}</span>
                  <span className="text-white/30" aria-hidden="true">·</span>
                  <span className="text-slate-200/90">{designationMeta.shiftScheduleLabelBn}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white tracking-tight text-balance">
                  {staffProfile.nameBn}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-200">
                  <span className="font-medium text-white/95">{designationMeta.dashboardTitleBn}</span>
                  {isDualTeacher && (
                    <>
                      <span className="text-white/30" aria-hidden="true">·</span>
                      <span className="font-semibold text-teal-200">
                        {designationMeta.labelBn} + শিক্ষক (দ্বৈত ভূমিকা)
                      </span>
                    </>
                  )}
                  {linkedChildren.length > 0 && (
                    <>
                      <span className="text-white/30" aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-200 tabular-nums">
                        অভিভাবক ({toBengaliNumber(linkedChildren.length)} সন্তান)
                      </span>
                    </>
                  )}
                </div>
                <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1 leading-relaxed">
                  <span>{visualMeta.workspaceSubtitle}</span>
                  {(categoryKey === 'teacher' || isDualTeacher) && assignedClasses.length > 0 && (
                    <>
                      <span className="text-white/30" aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        শ্রেণি: {assignedClasses.map((c) => c.nameBn).join(', ')} (
                        {toBengaliNumber(assignedStudentsCount)} জন)
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Silent Check-In / Check-Out Panel (Zero audio on employee devices) */}
            <div className="bg-black/20 border border-white/15 rounded-xl p-4 sm:p-5 lg:w-[320px] space-y-3 shrink-0">
            <div className="flex items-center justify-between text-xs text-slate-200">
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-300" />
                <span>আজকের হাজিরা ও কর্মঘণ্টা</span>
              </span>
              <span className="tabular-nums font-mono text-slate-300">{todayIso}</span>
            </div>

            {myActiveAttendance ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs bg-white/10 rounded-lg px-3 py-2">
                  <span className="text-slate-200">প্রবেশ (Check-In)</span>
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {myActiveAttendance.checkInTime}
                  </span>
                </div>
                {myActiveWorked && (
                  <div className="flex items-center justify-between text-xs bg-white/10 rounded-lg px-3 py-2">
                    <span className="text-slate-200">
                      {myActiveAttendance.checkOutTime ? 'মোট কাজের সময়' : 'চলমান কর্মঘণ্টা'}
                    </span>
                    <span className="font-bold text-amber-200 tabular-nums">
                      {myActiveAttendance.workedDurationBn ||
                        formatWorkedDurationBn(myActiveWorked.minutes)}
                    </span>
                  </div>
                )}
                {myActiveAttendance.checkOutTime ? (
                  <div className="flex items-center justify-between text-xs bg-white/10 rounded-lg px-3 py-2">
                    <span className="text-slate-200">প্রস্থান (Check-Out)</span>
                    <span className="font-bold text-amber-300 tabular-nums">
                      {myActiveAttendance.checkOutTime}
                    </span>
                  </div>
                ) : canSelfMarkAttendance ? (
                  <button
                    type="button"
                    disabled={isUpdatingAtt}
                    onClick={() => handleSelfAttendance('checkout')}
                    className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{isUpdatingAtt ? 'সংরক্ষণ হচ্ছে...' : 'ছুটি / চেক-আউট রেকর্ড করুন'}</span>
                  </button>
                ) : (
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-[11px] text-emerald-200 flex items-start gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <span>স্কুল গেটে প্রস্থান (Check-Out) স্ক্যান করলে স্বয়ংক্রিয়ভাবে সম্পন্ন হবে।</span>
                  </div>
                )}
              </div>
            ) : canSelfMarkAttendance ? (
              <button
                type="button"
                disabled={isUpdatingAtt}
                onClick={() => handleSelfAttendance('checkin')}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{isUpdatingAtt ? 'সংরক্ষণ হচ্ছে...' : 'আজকের হাজিরা (Check-In) দিন'}</span>
              </button>
            ) : (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3.5 py-2.5 text-[11px] text-amber-100 space-y-1">
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 shrink-0" />
                  <span>ক্যাম্পাস গেট স্ক্যানারে আইডি কার্ড স্ক্যান করুন</span>
                </div>
                <p className="leading-relaxed text-slate-200">
                  ঘরে বসে নিজের হাজিরা দেওয়া নিরাপত্তা নীতির কারণে বন্ধ। বিদ্যালয়ের গেটে অনুমোদিত অফিসিয়াল স্ক্যানারে আপনার আইডি কার্ড স্ক্যান করলেই হাজিরা যুক্ত হবে।
                </p>
              </div>
            )}

            {attFeedback && (
              <div className="text-xs font-medium text-amber-200 flex items-start gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{attFeedback}</span>
              </div>
            )}
          </div>
          </div>

          {/* Uniform Responsive Quick-Action Grid (Matches Principal Dashboard) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-4 border-t border-white/15">
            <button
              type="button"
              onClick={() => setShowMyProfileModal(true)}
              className="px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-xs font-bold text-slate-950 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0 tabular-nums"
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">
                প্রোফাইল ({toBengaliNumber(getStaffProfileCompleteness(staffProfile).percentage)}%)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowMyIdCardModal(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
            >
              <CreditCard className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">আমার আইডি কার্ড</span>
            </button>
            {isTeacherView && !isReadOnlyTeacher && (
              <button
                type="button"
                onClick={() => setTeacherDashTab('classroom')}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400/35 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="truncate">শ্রেণিকক্ষ ও মূল্যায়ন</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMyCertPortal(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0 tabular-nums"
            >
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">
                প্রত্যয়নপত্র
                {myCertStats.approvedCount > 0
                  ? ' (প্রিন্ট)'
                  : myCertStats.pendingCount > 0
                  ? ` (${toBengaliNumber(myCertStats.pendingCount)})`
                  : ''}
              </span>
            </button>
            {!isTeacherView && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('employee-leave-module');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0 tabular-nums"
                >
                  <CalendarCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="truncate">
                    ছুটির আবেদন{myPendingLeavesCount > 0 ? ` (${toBengaliNumber(myPendingLeavesCount)})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('management-requisition-module');
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
                >
                  <ClipboardCheck className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="truncate">রিকুইজিশন ও দাবি</span>
                </button>
              </>
            )}
            {linkedChildren.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('my_children')}
                className="px-3.5 py-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-xs font-bold text-amber-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0 tabular-nums"
              >
                <Heart className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="truncate">আমার সন্তান ({toBengaliNumber(linkedChildren.length)})</span>
              </button>
            )}
            {isDeviceLocked ? (
              onRequestOfficeUnlock && (
                <button
                  type="button"
                  data-testid="staff-hero-office-unlock"
                  onClick={onRequestOfficeUnlock}
                  className="px-3.5 py-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-xs font-semibold text-amber-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
                >
                  <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">অফিস আনলক / সাইন আউট</span>
                </button>
              )
            ) : (
              onLogout && (
                <button
                  type="button"
                  data-testid="staff-hero-logout"
                  onClick={onLogout}
                  className="px-3.5 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 border border-rose-500/70 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition min-w-0"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span className="truncate">সাইন আউট</span>
                </button>
              )
            )}
          </div>
        </div>

        <SchoolSocialLinks
          variant="dark"
          showTeacherTool={isTeacherView}
          className="mt-4 pt-3.5 border-t border-white/15"
        />
      </section>

      {/* Personal Gmail Sign-In & Cloud Sync Card (always visible on mobile & desktop) */}
      {(() => {
        const registeredEmail = String(staffProfile.email || '').trim().toLowerCase();
        const activeGmail = String(cloudUser?.email || '').trim().toLowerCase();
        const isGmailConnected = Boolean(cloudUser);
        const isGmailAuthorized = Boolean(cloudUser && (cloudStaffAccess.authorized || cloudPushAuthorized));
        const isGmailMismatch =
          Boolean(isGmailConnected && registeredEmail && activeGmail && activeGmail !== registeredEmail);

        const handleTeacherGmailConnect = async () => {
          setIsConnectingGmail(true);
          setGmailNotice(null);
          try {
            const ok = await connectCloudSync();
            if (ok) {
              setGmailNotice('Gmail সংযোগ সফল হয়েছে — এখন ক্লাউড সিঙ্ক যাচাই করা হচ্ছে।');
            }
          } finally {
            setIsConnectingGmail(false);
          }
        };

        const handleTeacherGmailSwitch = async () => {
          setIsConnectingGmail(true);
          setGmailNotice(null);
          try {
            await disconnectCloudSync();
            const ok = await connectCloudSync();
            if (ok) {
              setGmailNotice('নতুন Gmail অ্যাকাউন্টে সাইন-ইন সম্পন্ন হয়েছে।');
            }
          } finally {
            setIsConnectingGmail(false);
          }
        };

        return (
          <section
            aria-label="নিজস্ব Gmail লগইন ও ক্লাউড সিঙ্ক"
            className={`rounded-xl border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              isGmailConnected && isGmailAuthorized
                ? 'bg-emerald-50/60 border-emerald-200'
                : isGmailConnected && cloudPushAuthorized === false
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isGmailConnected && isGmailAuthorized
                    ? 'bg-emerald-600/15 text-emerald-800'
                    : isGmailConnected && cloudPushAuthorized === false
                    ? 'bg-amber-500/20 text-amber-800'
                    : 'bg-sky-100 text-sky-800'
                }`}
              >
                {isGmailConnected && isGmailAuthorized ? (
                  <Cloud className="w-5 h-5" />
                ) : isGmailConnected ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <Mail className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  {isGmailConnected && isGmailAuthorized
                    ? 'আপনার নিজস্ব Gmail সংযুক্ত ও অনুমোদিত'
                    : isGmailConnected && cloudPushAuthorized === false
                    ? 'Gmail সংযুক্ত হয়েছে, কিন্তু এখনো অনুমোদিত নয়'
                    : 'নিজস্ব Gmail দিয়ে লগইন করুন (লাইভ সিঙ্ক)'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isGmailConnected && isGmailAuthorized ? (
                    <>
                      সংযুক্ত Gmail: <strong className="text-emerald-900">{cloudUser?.email}</strong> — আপনার শ্রেণিকক্ষের হাজিরা, পড়া, হাতের লেখা ও যাদুর কাগজের তথ্য সরাসরি ক্লাউডে সংরক্ষিত হবে।
                    </>
                  ) : isGmailConnected && cloudPushAuthorized === false ? (
                    <>
                      সংযুক্ত Gmail: <strong className="text-amber-950">{cloudUser?.email}</strong>। এই Gmail-টি অনুমোদিত স্টাফ তালিকায় নেই — অ্যাডমিন/ডেভেলপারকে <strong>‘সেন্ট্রাল কন্ট্রোল’</strong>-এ আপনার প্রোফাইলে এই Gmail-টি যুক্ত করে একবার সিঙ্ক করতে বলুন।
                    </>
                  ) : (
                    <>
                      অফিস পিসি ও সকল ফোনে তথ্য একসাথে দেখতে এবং প্রতিদিনের শ্রেণিকক্ষের তথ্য পাঠাতে আপনার নিজের Gmail দিয়ে একবার সাইন-ইন করুন।
                      {registeredEmail ? (
                        <>
                          {' '}
                          নিবন্ধিত Gmail: <strong className="text-slate-900">{staffProfile.email}</strong>
                        </>
                      ) : (
                        <> আপনার প্রোফাইলে এখনো কোনো Gmail যোগ করা হয়নি (অ্যাডমিনকে যুক্ত করতে বলুন)।</>
                      )}
                    </>
                  )}
                </p>
                {isGmailMismatch && (
                  <p className="text-[11px] font-semibold text-amber-800">
                    সতর্কতা: নিবন্ধিত Gmail ({staffProfile.email}) ও বর্তমানে সংযুক্ত Gmail ({cloudUser?.email}) এক নয়।
                  </p>
                )}
                {(cloudSyncError || gmailNotice) && (
                  <p
                    className={`text-[11px] font-semibold ${
                      cloudSyncError ? 'text-rose-700' : 'text-emerald-800'
                    }`}
                  >
                    {cloudSyncError || gmailNotice}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isGmailConnected ? (
                <button
                  type="button"
                  disabled={isConnectingGmail}
                  onClick={handleTeacherGmailConnect}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0F4347] hover:bg-[#0A2E31] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
                >
                  <CloudOff className="w-4 h-4 text-amber-300" />
                  <span>{isConnectingGmail ? 'খুলছে...' : 'Gmail দিয়ে সাইন ইন করুন'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isConnectingGmail}
                    onClick={handleTeacherGmailSwitch}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap disabled:opacity-60"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>অন্য Gmail</span>
                  </button>
                  <button
                    type="button"
                    disabled={isConnectingGmail}
                    onClick={async () => {
                      await disconnectCloudSync();
                      setGmailNotice('Gmail লগআউট সম্পন্ন হয়েছে।');
                    }}
                    className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap disabled:opacity-60"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Gmail লগআউট</span>
                  </button>
                </>
              )}
            </div>
          </section>
        );
      })()}

      {/* Repeating Weekly Assembly (PT) Duty & Bell Schedule Reminder on ALL Teacher Dashboards */}
      {isTeacherView && (
        <AssemblyAndBellScheduleCard
          mode="teacher_reminder"
          currentTeacherId={staffProfile.id}
          currentTeacherNameBn={staffProfile.nameBn}
        />
      )}

      {/* Clean 4-Tab Switcher for Teachers */}
      {isTeacherView && (
        <nav
          aria-label="শিক্ষক ড্যাশবোর্ড বিভাগ"
          className="bg-white rounded-xl border border-slate-200 p-1.5 grid grid-cols-2 lg:grid-cols-4 gap-1.5"
        >
          {(
            [
              {
                id: 'home' as const,
                label: 'মূল কাজ ও ফলাফল',
                hint: 'টুলস ও মন্তব্য',
                icon: LayoutGrid,
              },
              {
                id: 'guardian_links' as const,
                label: 'অভিভাবক অ্যাপ লিংক',
                hint: 'বই উৎসব ও রেফারেল',
                icon: Link2,
              },
              {
                id: 'classroom' as const,
                label: 'শ্রেণিকক্ষ ও মূল্যায়ন',
                hint: isReadOnlyTeacher ? 'অনুমোদন অবস্থা' : 'হাজিরা ও ইনপুট',
                icon: ClipboardCheck,
              },
              {
                id: 'personal' as const,
                label: 'বেতন, হাজিরা ও ছুটি',
                hint:
                  myPendingLeavesCount > 0
                    ? `${toBengaliNumber(myPendingLeavesCount)}টি ছুটি অপেক্ষমান`
                    : 'হিসাব ও আবেদন',
                icon: Wallet,
              },
            ] as const
          ).map((tab) => {
            const TabIcon = tab.icon;
            const active = teacherDashTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTeacherDashTab(tab.id)}
                className={`flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 rounded-xl text-left transition cursor-pointer ${
                  active
                    ? 'bg-[#0F4347] text-white shadow-xs'
                    : 'bg-transparent text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-white/15 text-amber-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <TabIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold truncate">{tab.label}</div>
                  <div
                    className={`text-[11px] truncate tabular-nums ${
                      active ? 'text-teal-100/90' : 'text-slate-500'
                    }`}
                  >
                    {tab.hint}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      )}

      {/* TEACHER TAB: STUDENT & GUARDIAN APP LINK GENERATOR (BOOK FESTIVAL) */}
      {isTeacherView && teacherDashTab === 'guardian_links' && (
        <InviteLinkManager studentGuardianOnly />
      )}

      {/* TEACHER TAB 1: CLEAN HOME OVERVIEW (ROUTINE REMINDERS + GROUPED TOOLS + RESULT REVIEW COMMENTS) */}
      {isTeacherView && teacherDashTab === 'home' && (
        <div className="space-y-6">
          <TeacherRoutineReminderCard
            teacherName={session.displayName || ''}
            onOpenClassPlan={(target) => {
              if (onOpenClassroomTarget) onOpenClassroomTarget(target);
              else onNavigate('classroom_lesson_hub');
            }}
            onOpenLifeReadiness={() => {
              if (onOpenClassroomTarget) {
                onOpenClassroomTarget({
                  classId: assignedClasses[0]?.id || 'class_1',
                  subjectBn: '',
                  tab: 'life_readiness',
                });
              } else {
                onNavigate('classroom_lesson_hub');
              }
            }}
            onOpenFullRoutine={() => onNavigate('class_routine')}
          />

          {/* Balanced Top Row: Guardian Link Feature + 3 Summary KPI Cards */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            <section className="xl:col-span-5 bg-white rounded-xl border border-teal-200/80 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-lg bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-sm sm:text-base font-serif font-bold text-slate-900">
                    অভিভাবক অ্যাপ লিংক জেনারেটর
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    বই উৎসবে আগত অভিভাবকদের জন্য শ্রেণি ও শিক্ষার্থী নির্বাচন করে তাৎক্ষণিক সাইন-আপ লিংক তৈরি ও WhatsApp-এ পাঠান।
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTeacherDashTab('guardian_links')}
                  className="px-4 py-2 rounded-lg bg-[#0F383B] hover:bg-[#144B4F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition"
                >
                  <span>লিংক তৈরি করুন</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            <section className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <DashboardKpiCard
                label={`সম্ভাব্য বেতন (${formatMonthLabelBn(selectedMonth)})`}
                value={`৳${toBengaliNumber(payroll.estimatedNetSalary)}`}
                detail={`উপস্থিত ${toBengaliNumber(payroll.presentDays)} · ছুটি ${toBengaliNumber(payroll.approvedLeaveDays)} দিন`}
                icon={Wallet}
                iconBgClass="bg-emerald-50"
                iconTextClass="text-emerald-700"
                detailClassName="text-slate-600"
                onClick={() => setTeacherDashTab('personal')}
              />
              <DashboardKpiCard
                label="নির্ধারিত শ্রেণি ও শিক্ষার্থী"
                value={`${toBengaliNumber(assignedStudentsCount)} জন`}
                detail={
                  assignedClasses.length > 0
                    ? assignedClasses.map((c) => c.nameBn).join(' · ')
                    : 'সকল শ্রেণির তথ্য দেখুন'
                }
                icon={Users}
                iconBgClass="bg-teal-50"
                iconTextClass="text-teal-700"
                detailClassName="text-slate-600 truncate"
                onClick={() => setTeacherDashTab('classroom')}
              />
              <DashboardKpiCard
                label="মার্ক জমা ও ছুটির আবেদন"
                value={`${toBengaliNumber(myMarkSubmissions.length)} · ${toBengaliNumber(myPendingLeavesCount)}`}
                detail="বিষয় · অপেক্ষমান ছুটি →"
                icon={ClipboardCheck}
                iconBgClass="bg-indigo-50"
                iconTextClass="text-indigo-700"
                detailClassName="text-indigo-700"
                onClick={() => setTeacherDashTab('personal')}
              />
            </section>
          </div>

          {/* Calm honesty notice while teacher-device edits cannot sync to server */}
          {isReadOnlyTeacher && (
            <div className="bg-amber-50/70 rounded-xl border border-amber-200 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">সার্ভার সিঙ্ক প্রস্তুতি চলছে:</span> শিক্ষকের ডিভাইস থেকে সরাসরি এন্ট্রিকৃত তথ্য সার্ভারে পৌঁছানোর ব্যবস্থা চালু না হওয়া পর্যন্ত ইনপুট ফর্মগুলো বন্ধ রাখা হয়েছে। আপনি সকল ফলাফল, হাজিরা ও রিপোর্ট পরিষ্কারভাবে দেখতে এবং কোনো ভুল থাকলে নিচে ডেভেলপারকে মন্তব্য পাঠাতে পারবেন।
              </div>
            </div>
          )}

          {/* Group A: Result Review Cards */}
          <section className="space-y-4">
            <DashboardSectionHeader
              title="ফলাফল যাচাই ও প্রিন্ট"
              subtitle="চূড়ান্ত মেধাক্রম পত্র ও নোটিশ বোর্ড রেজাল্ট যাচাই করুন — কোনো অসঙ্গতি থাকলে পাতার নিচে মন্তব্য পাঠান"
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {effectiveModules
                .filter((m) => m.id === 'final_merit_slip' || m.id === 'notice_board_result')
                .map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => onNavigate(mod.id)}
                      className="text-left h-full bg-white rounded-xl border border-slate-200 hover:border-teal-700/50 hover:bg-teal-50/20 p-5 transition cursor-pointer flex flex-col justify-between gap-4 group"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className={`w-11 h-11 rounded-lg ${mod.iconClass} flex items-center justify-center shrink-0`}>
                            <Icon className="w-5 h-5" />
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 pt-1">
                            দেখুন ও মন্তব্য করুন
                          </span>
                        </div>
                        <div>
                          <h3 className="text-base font-bold font-serif text-slate-900 group-hover:text-teal-800 transition">
                            {mod.title}
                          </h3>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{mod.desc}</p>
                        </div>
                      </div>
                      <div className="flex items-center text-xs font-semibold text-teal-800 pt-2.5 border-t border-slate-100">
                        <span>খুলুন</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-1.5 transition-transform duration-150 group-hover:translate-x-1" />
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>

          {/* Group B: Daily Teaching & Academic Tools */}
          <section className="space-y-4">
            <DashboardSectionHeader
              title="দৈনিক পাঠদান ও একাডেমিক টুলস"
              subtitle="হাজিরা, মার্ক দেখা, সিলেবাস, প্রশ্নপত্র, নোট ও ডিজিটাল লাইব্রেরি"
              rightSlot={
                <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
                  {toBengaliNumber(
                    effectiveModules.filter(
                      (m) => m.id !== 'final_merit_slip' && m.id !== 'notice_board_result'
                    ).length
                  )}টি টুল
                </span>
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {effectiveModules
                .filter((m) => m.id !== 'final_merit_slip' && m.id !== 'notice_board_result')
                .map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => onNavigate(mod.id)}
                      className="text-left h-full bg-white rounded-xl border border-slate-200 hover:border-teal-700/50 hover:bg-teal-50/20 p-5 transition cursor-pointer flex items-start gap-3.5 group"
                    >
                      <div className={`w-10 h-10 rounded-lg ${mod.iconClass} flex items-center justify-center shrink-0`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-800 transition truncate">
                            {mod.title}
                          </h3>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 group-hover:translate-x-0.5 transition shrink-0" />
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                          {mod.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>

          {/* Direct Comment Box to Developer right from Teacher Home */}
          <ResultReviewCommentsPanel
            mode="submit"
            scope="general_result"
            academicYear={selectedYear}
            authorNameBn={staffProfile.nameBn}
            authorRole={staffProfile.role}
            authorDesignationBn={designationMeta.labelBn}
            title="ফলাফল বা তথ্য সংশোধনী মন্তব্য (ডেভেলপার ইনবক্সে পাঠান)"
            subtitle="কোনো শিক্ষার্থীর নম্বর, নাম, রোল, হাজিরা বা প্রমোশন তথ্যে ভুল দেখলে এখান থেকেই লিখে পাঠান — ডেভেলপার তা দেখে সংশোধন করবেন।"
          />
        </div>
      )}

      {/* 1B. DAILY CLASSROOM TRACKING HUB: ALWAYS ACTIVE FOR ALL TEACHERS */}
      {isTeacherView && teacherDashTab === 'classroom' && (
        <div className="space-y-6">
          {isReadOnlyTeacher && (
            <section className="bg-amber-50/70 rounded-2xl border border-amber-200 px-4 py-3 sm:px-5 sm:py-3.5 flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xs sm:text-sm font-bold text-amber-950">
                  দৈনিক শ্রেণিকক্ষ ট্র্যাকিং সচল · পরীক্ষার মূল নম্বর সংরক্ষিত
                </h2>
                <p className="text-[11px] sm:text-xs text-amber-900/90 leading-relaxed">
                  আপনি এখান থেকে প্রতিদিন প্রথম ঘণ্টার হাজিরা (দেরি/আসেনি), পড়া না পারা, হাতের লেখা জমা, শিষ্টাচার/আচরণ, রিডিং ও অক্ষরজ্ঞান দুর্বলতা, স্কেলিং (১–৫) এবং প্রতিদিনের ডাইরী এন্ট্রি করতে পারবেন। অফিস পিসি ও সকল ডিভাইসে তথ্য একসাথে দেখার জন্য ক্লাউড সিঙ্ক সাইন-ইন থাকা প্রয়োজন।
                </p>
              </div>
            </section>
          )}
          <TeacherStudentDevelopmentHub
            teacherId={staffProfile.id}
            teacherNameBn={staffProfile.nameBn}
            assignedClassIds={assignedClassIds}
            isDualRole={isDualTeacher}
            readOnly={false}
          />
          {!isReadOnlyTeacher && (
            <>
              <TeacherTermPrepAndAttendancePanel
                assignedClassIds={assignedClassIds}
                staffDisplayName={staffProfile.nameBn}
                readOnly={false}
              />
              <TeacherMeritCommentsControlCard
                assignedClassIds={assignedClassIds}
                staffDisplayName={staffProfile.nameBn}
                onNavigateToPrint={
                  staffProfile.role === 'official'
                    ? () => onNavigate('final_merit_slip')
                    : () => onNavigate('notice_board_result')
                }
                readOnly={false}
              />
            </>
          )}
        </div>
      )}

      {/* 1D. TEACHER LIVE MARK-ENTRY SUBMISSION & PRINCIPAL FEEDBACK CARD */}
      {isTeacherView && teacherDashTab === 'classroom' && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
            <div>
              <h3 className="text-sm sm:text-base font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-indigo-700" />
                <span>আমার মার্ক এন্ট্রি ও অধ্যক্ষ অনুমোদন অবস্থা</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isReadOnlyTeacher
                  ? 'অফিস পিসি থেকে এন্ট্রিকৃত বিষয়গুলোর অবস্থা ও অধ্যক্ষ মহোদয়ের অনুমোদন এখানে লাইভ দেখা যাবে (শুধুমাত্র দেখুন)।'
                  : 'আপনার এন্ট্রিকৃত বিষয়গুলোর অনুমোদন অবস্থা এবং অধ্যক্ষ মহোদয়ের মন্তব্য বা নির্দেশনা এখানে লাইভ দেখা যাবে।'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('marks_entry')}
              className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172B54] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>{isReadOnlyTeacher ? 'মার্ক ও ফলাফল দেখুন' : 'মার্ক এন্ট্রিতে যান'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {myMarkSubmissions.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              {isReadOnlyTeacher
                ? 'এই শিক্ষাবর্ষে এখনো অফিস পিসি থেকে এই শ্রেণির মার্ক এন্ট্রি সম্পন্ন হয়নি। &quot;মার্ক ও ফলাফল দেখুন&quot; থেকে লাইভ তথ্য দেখতে পারবেন।'
                : 'এই শিক্ষাবর্ষে এখনো আপনার কোনো বিষয়ের মার্ক এন্ট্রি জমা হয়নি। &quot;মার্ক এন্ট্রি ও হাজিরা&quot; থেকে নম্বর এন্ট্রি শুরু করুন।'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {myMarkSubmissions.slice(0, 8).map((sub) => {
                const meta = MARK_SUBMISSION_STATUS_META[sub.status];
                return (
                  <div
                    key={sub.id}
                    className={`rounded-xl border p-3 space-y-1.5 text-xs ${meta.borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-slate-900">
                        {sub.classNameBn}
                        {sub.section && sub.section !== 'all' ? ` (${sub.section})` : ''} •{' '}
                        {sub.subjectNameBn}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${meta.badgeClass}`}
                      >
                        {meta.shortBn}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 tabular-nums">
                      {sub.examNameBn} · সম্পন্ন: {toBengaliNumber(sub.enteredCount)}/
                      {toBengaliNumber(sub.totalStudents)} জন
                    </div>
                    {sub.principalComment && (
                      <div className="text-[11px] text-slate-800 bg-white border border-slate-200 rounded-md p-2">
                        <span className="font-bold text-[#0F1E3D]">অধ্যক্ষের নির্দেশনা:</span>{' '}
                        {sub.principalComment}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Teacher-side Comment Panel also available on classroom tab for quick reporting */}
      {isTeacherView && teacherDashTab === 'classroom' && isReadOnlyTeacher && (
        <ResultReviewCommentsPanel
          mode="submit"
          scope="general_result"
          academicYear={selectedYear}
          authorNameBn={staffProfile.nameBn}
          authorRole={staffProfile.role}
          authorDesignationBn={designationMeta.labelBn}
          title="কোনো সংশোধনী বা পরামর্শ ডেভেলপারকে পাঠান"
          subtitle="নম্বর, হাজিরা বা অনুমোদন অবস্থায় কোনো অসঙ্গতি দেখলে এখানে লিখে পাঠান।"
        />
      )}

      {/* 2. Month Filter & 5-KPI Personal Summary Strip (Matches Principal KPI Card Sizing & Typography) */}
      {(!isTeacherView || teacherDashTab === 'personal') && (
      <section className="space-y-4">
        <DashboardSectionHeader
          title="মাসিক কর্মঘণ্টা, ওভারটাইম, ছুটি ও সম্ভাব্য বেতন সারসংক্ষেপ"
          subtitle={`হাজিরা, ওভারটাইম ও অনুমোদিত ছুটির ওপর ভিত্তি করে স্বয়ংক্রিয়ভাবে হিসাবকৃত (${formatMonthLabelBn(selectedMonth)})`}
          rightSlot={
            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="payroll-month-select" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                মাস নির্বাচন:
              </label>
              <input
                id="payroll-month-select"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || todayIso.slice(0, 7))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 tabular-nums"
              />
            </div>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 tabular-nums">
          {/* Card 1: Worked Hours */}
          <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 leading-snug">মোট কর্মঘণ্টা</span>
              <span className="w-10 h-10 rounded-lg bg-slate-100 text-[#0F1E3D] flex items-center justify-center shrink-0">
                <Timer className="w-5 h-5" />
              </span>
            </div>
            <div className="text-xl sm:text-[22px] font-bold text-slate-900 font-serif leading-tight">
              {formatWorkedDurationBn(payroll.totalWorkedMinutes)}
            </div>
            <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
              <span>নির্ধারিত শিফট</span>
              <span className="font-semibold text-slate-800">{toBengaliNumber(payroll.dailyShiftHours)} ঘণ্টা/দিন</span>
            </div>
          </div>

          {/* Card 2: Overtime */}
          <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 leading-snug">ওভারটাইম ও ভাতা</span>
              <span className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </span>
            </div>
            <div className="text-xl sm:text-[22px] font-bold text-teal-800 font-serif leading-tight">
              {formatWorkedDurationBn(payroll.overtimeMinutes)}
            </div>
            <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
              <span className="font-semibold text-teal-700">+ ৳{toBengaliNumber(payroll.overtimeBonus)}</span>
              <span>৳{toBengaliNumber(payroll.overtimeHourlyRate)}/ঘণ্টা</span>
            </div>
          </div>

          {/* Card 3: Leave */}
          <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 leading-snug">উপস্থিত ও ছুটি</span>
              <span className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-5 h-5" />
              </span>
            </div>
            <div className="text-xl sm:text-[22px] font-bold text-slate-900 font-serif leading-tight">
              {toBengaliNumber(payroll.presentDays)} · {toBengaliNumber(payroll.approvedLeaveDays)} দিন
            </div>
            <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
              <span>উপস্থিত · ছুটি</span>
              <span className="font-semibold text-indigo-700">অপেক্ষমান {toBengaliNumber(payroll.pendingLeaveDays)} দিন</span>
            </div>
          </div>

          {/* Card 4: Absent */}
          <div className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 leading-snug">অ্যাবসেন্ট (অনুপস্থিতি)</span>
              <span className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </span>
            </div>
            <div className="text-xl sm:text-[22px] font-bold text-rose-700 font-serif leading-tight">
              {toBengaliNumber(payroll.absentDays)} দিন
            </div>
            <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
              <span>কর্তন হিসাব</span>
              <span className="font-semibold text-rose-700">− ৳{toBengaliNumber(payroll.absentDeduction)}</span>
            </div>
          </div>

          {/* Card 5: Estimated Net Salary */}
          <div className="bg-white rounded-xl border border-emerald-200 hover:border-emerald-300 transition p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-slate-500 leading-snug">সম্ভাব্য প্রাপ্য বেতন</span>
              <span className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </span>
            </div>
            <div className="text-xl sm:text-[22px] font-bold text-emerald-800 font-serif leading-tight">
              ৳{toBengaliNumber(payroll.estimatedNetSalary)}
            </div>
            <div className="flex items-center justify-between text-xs pt-2.5 border-t border-slate-100 text-slate-600">
              <span>মূল বেতন</span>
              <span className="font-semibold text-slate-800">৳{toBengaliNumber(payroll.baseMonthlySalary)}</span>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 3. Transparent Payslip Breakdown + Category Activity Checklist */}
      {(!isTeacherView || teacherDashTab === 'personal') && (
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left: Transparent Payslip Breakdown */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif">
                সম্ভাব্য বেতন ও ভাতার স্বচ্ছ বিবরণী
              </h3>
              <p className="text-xs text-slate-500">
                {formatMonthLabelBn(selectedMonth)} · মোট কার্যদিবস{' '}
                {toBengaliNumber(payroll.totalMonthlyWorkingDays)} দিন
              </p>
            </div>
            <Wallet className="w-5 h-5 text-emerald-700 shrink-0" />
          </div>

          {payroll.baseMonthlySalary === 0 && (
            <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs leading-relaxed">
              আপনার বেতন এখনো নির্ধারিত হয়নি — প্রিন্সিপাল বেতন ইনপুট দিলে এখানে শুধুমাত্র আপনার নিজের বেতন দেখতে পাবেন।
            </div>
          )}

          <div className="divide-y divide-slate-100 text-xs sm:text-sm tabular-nums">
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">নির্ধারিত মাসিক মূল বেতন</span>
              <span className="font-bold text-slate-900">
                ৳{toBengaliNumber(payroll.baseMonthlySalary)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">দৈনিক গড় হার</span>
              <span className="font-medium text-slate-700">
                ৳{toBengaliNumber(Math.round(payroll.perDaySalary))} / দিন
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">উপস্থিত কর্মদিবস / অনুমোদিত ছুটি</span>
              <span className="font-semibold text-slate-800">
                {toBengaliNumber(payroll.presentDays)} / {toBengaliNumber(payroll.approvedLeaveDays)} দিন
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">
                অনুপস্থিতি কর্তন ({toBengaliNumber(payroll.absentDays)} দিন)
              </span>
              <span className="font-semibold text-rose-700">
                − ৳{toBengaliNumber(payroll.absentDeduction)}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <span className="text-slate-600">
                ওভারটাইম ভাতা ({formatWorkedDurationBn(payroll.overtimeMinutes)} × ৳
                {toBengaliNumber(payroll.overtimeHourlyRate)})
              </span>
              <span className="font-semibold text-emerald-700">
                + ৳{toBengaliNumber(payroll.overtimeBonus)}
              </span>
            </div>
            <div className="pt-3 flex items-center justify-between text-base">
              <span className="font-bold text-[#0F1E3D]">সম্ভাব্য প্রাপ্য বেতন</span>
              <span className="font-extrabold text-emerald-800">
                ৳{toBengaliNumber(payroll.estimatedNetSalary)}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-500 pt-1 leading-relaxed">
            অনুমোদিত ছুটির দিনগুলো থেকে কোনো বেতন কাটা হয় না। কেবল পূর্ববর্তী কর্মদিবসে অনুপস্থিত থাকলে দৈনিক হারে কর্তন ও অতিরিক্ত সময়ের জন্য ওভারটাইম ভাতা যোগ হয়।
          </p>
        </div>

        {/* Right: Category-Specific Activity Log & Daily Checklist */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-teal-700" />
                <span>{visualMeta.dutySectionTitle}</span>
              </h3>
              <p className="text-xs text-slate-500">
                আজকের সম্পন্ন কাজ ({toBengaliNumber(myTodayActivitiesCount)}টি) · মোট সংরক্ষিত লগ{' '}
                {toBengaliNumber(myActivities.length)}টি
              </p>
            </div>
          </div>

          {/* One-Click Category Duties */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              নির্ধারিত দায়িত্ব থেকে দ্রুত লগ করুন:
            </div>
            <div className="flex flex-wrap gap-2">
              {designationMeta.defaultDutiesBn.map((duty) => (
                <button
                  key={duty}
                  type="button"
                  disabled={isSavingActivity}
                  onClick={() => handleLogQuickDuty(duty)}
                  className="text-left px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-xs font-medium text-slate-800 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>{duty}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Activity Form */}
          <form onSubmit={handleAddCustomActivity} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
            <input
              type="text"
              value={activityTitle}
              onChange={(e) => setActivityTitle(e.target.value)}
              placeholder="আজকের কাজের শিরোনাম লিখুন..."
              required
              className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
            <input
              type="text"
              value={activityDetails}
              onChange={(e) => setActivityDetails(e.target.value)}
              placeholder="সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)"
              className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
            <button
              type="submit"
              disabled={isSavingActivity}
              className="sm:col-span-2 py-2 px-3 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              সংরক্ষণ
            </button>
          </form>

          {activityFeedback && (
            <div className="text-xs font-medium text-emerald-700">{activityFeedback}</div>
          )}

          {/* Personal Activity Feed */}
          <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {myActivities.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                এখনো কোনো ব্যক্তিগত অ্যাক্টিভিটি লগ নেই। উপরের দায়িত্ব বা ফর্ম থেকে প্রথম কাজটি নথিভুক্ত করুন।
              </p>
            ) : (
              myActivities.slice(0, 12).map((act) => (
                <div key={act.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">{act.title}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      <span>{act.date}</span>
                      {act.details ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{act.details}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteStaffActivity(act.id)}
                    title="মুছে ফেলুন"
                    className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
      )}

      {/* 4. Category Action Modules (for non-teacher staff; teachers use the grouped home tab) */}
      {!isTeacherView && (
      <section className="space-y-4">
        <DashboardSectionHeader
          title={
            isDualTeacher
              ? `${designationMeta.labelBn} ও শিক্ষক (দ্বৈত ভূমিকা) কার্যাবলি ও টুলস`
              : `${designationMeta.labelBn}-এর নির্ধারিত কার্যাবলি ও টুলস`
          }
          subtitle="দাপ্তরিক কাজ ও নির্ধারিত দায়িত্ব দ্রুত সম্পাদনের জন্য মডিউলসমূহ"
          rightSlot={
            <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
              {toBengaliNumber(effectiveModules.length)}টি মডিউল সক্রিয়
            </span>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {effectiveModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className="text-left h-full bg-white rounded-xl border border-slate-200 p-5 hover:border-indigo-700/40 hover:bg-slate-50/70 transition cursor-pointer flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className={`w-10 h-10 rounded-lg ${mod.iconClass} flex items-center justify-center shrink-0`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-bold font-serif text-[15px] text-slate-900 group-hover:text-[#0F1E3D] transition leading-snug">
                      {mod.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{mod.desc}</p>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-indigo-800">
                  <span>প্রবেশ করুন</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
      )}

      {/* 5. Leave Request Form + Monthly Daily Attendance & Overtime Table */}
      {(!isTeacherView || teacherDashTab === 'personal') && (
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Leave Application & Status */}
        <div
          id="employee-leave-module"
          className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4 scroll-mt-4"
        >
          <div className="border-b border-slate-200 pb-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>ছুটির আবেদন ও অনুমোদন অবস্থা</span>
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              আবেদন জমা দিলে প্রিন্সিপালের অফিসিয়াল ড্যাশবোর্ডে তাৎক্ষণিক পৌঁছে যাবে
            </p>
            <div className="text-[11px] text-slate-600 tabular-nums pt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                মোট অনুমোদিত:{' '}
                <strong className="text-emerald-700">
                  {toBengaliNumber(myApprovedTotalDays)} দিন
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                অপেক্ষমান:{' '}
                <strong className="text-amber-700">
                  {toBengaliNumber(myPendingLeavesCount)}টি
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                বাতিল:{' '}
                <strong className="text-rose-700">
                  {toBengaliNumber(myRejectedLeavesCount)}টি
                </strong>
              </span>
            </div>
          </div>

          <form onSubmit={handleLeaveSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ছুটির ধরন
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as StaffLeaveType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium bg-white"
                >
                  {Object.entries(LEAVE_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  শুরুর তারিখ
                </label>
                <input
                  type="date"
                  value={leaveStart}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setLeaveStart(nextStart);
                    if (nextStart && leaveEnd && leaveEnd < nextStart) {
                      setLeaveEnd(nextStart);
                    }
                    setLeaveError(null);
                  }}
                  required
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  শেষ তারিখ
                </label>
                <input
                  type="date"
                  value={leaveEnd}
                  min={leaveStart}
                  onChange={(e) => {
                    setLeaveEnd(e.target.value);
                    setLeaveError(null);
                  }}
                  required
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs tabular-nums">
              <span className="text-slate-600 font-medium">হিসাবকৃত মোট ছুটির মেয়াদ</span>
              <span
                className={`font-bold ${
                  calculatedLeaveDays > 0 ? 'text-[#0F1E3D]' : 'text-rose-700'
                }`}
              >
                {calculatedLeaveDays > 0
                  ? `${toBengaliNumber(calculatedLeaveDays)} দিন`
                  : 'অবৈধ তারিখ'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ছুটির কারণ ও বিবরণ
              </label>
              <textarea
                rows={2}
                value={leaveReason}
                onChange={(e) => {
                  setLeaveReason(e.target.value);
                  setLeaveError(null);
                }}
                maxLength={500}
                placeholder="ছুটির কারণ স্পষ্টভাবে লিখুন (যেমন: পারিবারিক জরুরি কাজ / অসুস্থতা)..."
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmittingLeave || calculatedLeaveDays === 0}
              className="w-full py-2.5 px-3 rounded-lg bg-teal-800 hover:bg-teal-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {isSubmittingLeave
                  ? 'প্রিন্সিপালের নিকট পাঠানো হচ্ছে...'
                  : 'ছুটির আবেদন জমা দিন'}
              </span>
            </button>
          </form>

          {leaveError && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
              {leaveError}
            </div>
          )}

          {leaveFeedback && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-start gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{leaveFeedback}</span>
            </div>
          )}

          {/* Filter Tabs for Personal Leave History */}
          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              {(
                [
                  { id: 'all', label: `সকল (${toBengaliNumber(myLeaves.length)})` },
                  { id: 'pending', label: `অপেক্ষমান (${toBengaliNumber(myPendingLeavesCount)})` },
                  { id: 'approved', label: `অনুমোদিত (${toBengaliNumber(myApprovedLeavesCount)})` },
                  { id: 'rejected', label: `বাতিল (${toBengaliNumber(myRejectedLeavesCount)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeaveStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                    leaveStatusFilter === tab.id
                      ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {filteredMyLeaves.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  {myLeaves.length === 0
                    ? 'এখনো কোনো ছুটির আবেদন করা হয়নি।'
                    : 'এই ফিল্টারে কোনো ছুটির আবেদন নেই।'}
                </p>
              ) : (
                filteredMyLeaves.slice(0, 20).map((lr) => (
                  <div key={lr.id} className="py-2.5 space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {LEAVE_TYPE_LABELS[lr.leaveType] || lr.leaveType}{' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="tabular-nums">
                            {toBengaliNumber(lr.daysCount)} দিন
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {lr.startDate} থেকে {lr.endDate}
                        </div>
                      </div>
                      <span
                        className={`font-bold whitespace-nowrap shrink-0 ${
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

                    <div className="text-[11px] text-slate-700 leading-relaxed">{lr.reason}</div>

                    {(lr.reviewedBy || lr.reviewNote) && (
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                        {lr.reviewedBy && <span>সিদ্ধান্ত: {lr.reviewedBy}</span>}
                        {lr.reviewNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-700">মন্তব্য: {lr.reviewNote}</span>
                          </>
                        )}
                      </div>
                    )}

                    {lr.status === 'pending' && (
                      <div className="pt-0.5 flex items-center gap-2">
                        {confirmCancelLeaveId === lr.id ? (
                          <div className="inline-flex items-center gap-1.5 text-[11px]">
                            <span className="text-rose-700 font-semibold">প্রত্যাহার করবেন?</span>
                            <button
                              type="button"
                              disabled={cancellingLeaveId === lr.id}
                              onClick={() => handleCancelPendingLeave(lr.id)}
                              className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-60"
                            >
                              {cancellingLeaveId === lr.id ? '...' : 'হ্যাঁ'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelLeaveId(null)}
                              className="px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700 font-semibold cursor-pointer"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelLeaveId(lr.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>আবেদন প্রত্যাহার করুন</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Monthly Attendance & Overtime Table */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif">
                মাসিক দৈনিক হাজিরা, কর্মঘণ্টা ও ওভারটাইম খতিয়ান
              </h3>
              <p className="text-xs text-slate-500">
                {formatMonthLabelBn(selectedMonth)} — মোট {toBengaliNumber(payroll.dailyRows.length)} দিনের লগ
              </p>
            </div>
          </div>

          {payroll.dailyRows.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">
              এই মাসে এখনো কোনো হাজিরা রেকর্ড নেই। উপরের &quot;আজকের হাজিরা (Check-In) দিন&quot; বাটনে ক্লিক করে শুরু করুন।
            </p>
          ) : (
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">তারিখ</th>
                    <th className="py-2 px-3 font-semibold">প্রবেশ</th>
                    <th className="py-2 px-3 font-semibold">প্রস্থান</th>
                    <th className="py-2 px-3 font-semibold">মোট কর্মঘণ্টা</th>
                    <th className="py-2 px-3 font-semibold">ওভারটাইম</th>
                    <th className="py-2 pl-3 font-semibold text-right">অবস্থা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {payroll.dailyRows.map(({ record, workedMinutes, overtimeMinutes }) => (
                    <tr key={record.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-medium text-slate-800">{record.date}</td>
                      <td className="py-2.5 px-3 text-emerald-700 font-semibold">
                        {record.checkInTime}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {record.checkOutTime || 'কর্মরত'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#0F1E3D]">
                        {record.workedDurationBn || formatWorkedDurationBn(workedMinutes)}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-teal-700">
                        {overtimeMinutes > 0 ? formatWorkedDurationBn(overtimeMinutes) : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-semibold text-slate-700">
                        {record.status === 'leave'
                          ? 'ছুটি'
                          : record.checkOutTime
                          ? 'সম্পন্ন'
                          : 'উপস্থিত'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
      )}

      {/* 6. Management Requisition Submission (Job, Purchase, Maintenance, Budget) -> Principal Approval */}
      {(!isTeacherView || teacherDashTab === 'personal') && (
        <ManagementRequisitionSection
          staffId={staffProfile.id}
          staffNameBn={staffProfile.nameBn}
          designationBn={designationMeta.labelBn}
          staffCode={staffProfile.staffCode}
        />
      )}

      {showMyProfileModal && (
        <StaffProfileEditorModal
          staff={staffProfile}
          canEditOfficialMeta={staffProfile.role === 'official'}
          onClose={() => setShowMyProfileModal(false)}
        />
      )}

      {showMyCertPortal && (
        <StaffCertificateRequestModal
          staff={staffProfile}
          onClose={() => setShowMyCertPortal(false)}
          onOpenApprovedCertificate={(req) => {
            setShowMyCertPortal(false);
            setActiveCertPreview({ mode: 'approved_staff_copy', req });
          }}
          onOpenDraftPreview={(draftReq) => {
            setShowMyCertPortal(false);
            setActiveCertPreview({ mode: 'draft_locked_preview', req: draftReq });
          }}
        />
      )}

      {activeCertPreview && (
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
            setShowMyCertPortal(true);
          }}
          onOpenProfileEditor={() => {
            setActiveCertPreview(null);
            setShowMyProfileModal(true);
          }}
        />
      )}

      {showMyIdCardModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-4 print:p-0 print:bg-white print:static print:overflow-visible">
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-lg">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  আমার স্মার্ট আইডি কার্ড — {staffProfile.nameBn}
                </h2>
                <p className="text-xs text-slate-600">
                  মাস্টার প্রোফাইল থেকে ছবি ও তথ্য যুক্ত হয়েছে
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
                  onClick={() => setShowMyIdCardModal(false)}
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
                  setShowMyIdCardModal(false);
                  setShowMyProfileModal(true);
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

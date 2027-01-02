import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Library,
  Lightbulb,
  NotebookPen,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PortalAuthSession } from '../types';
import {
  ClassroomModuleKey,
  LessonPlanReviewStatus,
  TeacherClassroomProgress,
  TeacherLessonPlan,
} from '../types/teacherMastery';
import {
  CLASSROOM_MODULES,
  CLASSROOM_TECHNIQUES,
  DAILY_MENTOR_TIPS_BN,
  RESCUE_SCENARIOS,
} from '../data/classroomManagementPlaybook';
import {
  deleteTeacherLessonPlan,
  fetchTeacherMasteryState,
  getEmptyProgress,
  reviewTeacherLessonPlan,
  saveTeacherClassroomProgress,
  saveTeacherLessonPlan,
} from '../services/teacherMasteryService';
import { toBengaliNumber } from '../utils/bengali';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import { LessonPlanNotebookPanel } from './LessonPlanNotebookPanel';
import { ClassroomTimerWidget } from './ClassroomTimerWidget';
import { RoutineBooksAndSprintPanel } from './RoutineBooksAndSprintPanel';
import { LifeReadinessCurriculumPanel } from './LifeReadinessCurriculumPanel';
import { DigitalLibraryView } from './DigitalLibraryView';

type HubTab =
  | 'books_sprint'
  | 'library_notes'
  | 'lesson_plans'
  | 'life_readiness'
  | 'playbook'
  | 'rescue_timer'
  | 'team_progress';

interface ClassroomLessonMasteryHubProps {
  session: PortalAuthSession;
  onBack?: () => void;
  isPreviewMode?: boolean;
  initialTab?: HubTab;
  initialClassId?: string;
  initialSubjectBn?: string;
}

export const ClassroomLessonMasteryHub: React.FC<ClassroomLessonMasteryHubProps> = ({
  session,
  onBack,
  isPreviewMode = false,
  initialTab = 'books_sprint',
  initialClassId,
  initialSubjectBn,
}) => {
  const { schoolInfo, classes, staffAccounts } = useSchool();
  const isOfficial = session.role === 'official';
  const teacherId = session.accountId || 'staff_local';
  const todayIso = getDhakaTodayIso();

  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [plans, setPlans] = useState<TeacherLessonPlan[]>([]);
  const [progressByTeacher, setProgressByTeacher] = useState<
    Record<string, TeacherClassroomProgress>
  >({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [preselectedStrategyId, setPreselectedStrategyId] = useState<string | null>(null);
  const [prefilledDraft, setPrefilledDraft] = useState<TeacherLessonPlan | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, initialClassId, initialSubjectBn]);

  const handleSendToNotebook = (plan: TeacherLessonPlan) => {
    setPrefilledDraft(plan);
    setActiveTab('lesson_plans');
    showToast('রেডি ১৫-মিনিট ক্লাস প্ল্যানটি নোটবুকে নিয়ে আসা হয়েছে — প্রয়োজনে এডিট করে সংরক্ষণ করুন।');
  };

  // Playbook filters & practice log state
  const [selectedModule, setSelectedModule] = useState<ClassroomModuleKey | 'all' | 'bookmarked'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLogTechId, setActiveLogTechId] = useState<string | null>(null);
  const [logNote, setLogNote] = useState('');
  const [logClassName, setLogClassName] = useState('');
  const [activeRescueId, setActiveRescueId] = useState<string>(RESCUE_SCENARIOS[0].id);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const { state } = await fetchTeacherMasteryState();
        if (!mounted) return;
        setPlans(state.lessonPlans);
        setProgressByTeacher(state.progressByTeacher);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [teacherId]);

  const myProgress = useMemo(
    () => progressByTeacher[teacherId] || getEmptyProgress(teacherId, session.displayName),
    [progressByTeacher, teacherId, session.displayName]
  );

  const dailyMentorTip = useMemo(() => {
    const dayIndex = new Date().getDate() % DAILY_MENTOR_TIPS_BN.length;
    return DAILY_MENTOR_TIPS_BN[dayIndex];
  }, []);

  const visiblePlansForMe = useMemo(
    () =>
      isOfficial
        ? plans
        : plans.filter((p) => p.teacherId === teacherId || p.reviewStatus === 'exemplary'),
    [plans, isOfficial, teacherId]
  );

  const myOwnPlans = useMemo(
    () => plans.filter((p) => p.teacherId === teacherId),
    [plans, teacherId]
  );

  const todayPlanCount = useMemo(
    () => (isOfficial ? plans : myOwnPlans).filter((p) => p.date === todayIso).length,
    [isOfficial, plans, myOwnPlans, todayIso]
  );

  const completedCount = useMemo(
    () => (isOfficial ? plans : myOwnPlans).filter((p) => p.status === 'completed').length,
    [isOfficial, plans, myOwnPlans]
  );

  const totalTechniques = CLASSROOM_TECHNIQUES.length;
  const masteredCount = myProgress.masteredIds.length;
  const appliedCount = myProgress.appliedIds.length;
  const masteryPct = Math.round(((appliedCount * 0.5 + masteredCount * 0.5) / totalTechniques) * 100);

  const masteryTierLabel =
    masteryPct >= 80
      ? 'মাস্টার মেন্টর শিক্ষক'
      : masteryPct >= 50
      ? 'অভিজ্ঞ ও দক্ষ শিক্ষক'
      : masteryPct >= 20
      ? 'উদীয়মান প্রো শিক্ষক'
      : 'শুরু · আজই প্র্যাকটিস শুরু করুন';

  const handleSavePlan = async (plan: TeacherLessonPlan) => {
    const { saved, syncedWithServer } = await saveTeacherLessonPlan(plan, isPreviewMode);
    setPlans((prev) => {
      const rest = prev.filter((p) => p.id !== saved.id);
      return [saved, ...rest].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    });
    showToast(
      syncedWithServer
        ? 'লেসন প্ল্যান সফলভাবে সংরক্ষণ ও সিঙ্ক হয়েছে!'
        : 'লেসন প্ল্যান এই ডিভাইসে সংরক্ষিত হয়েছে!'
    );
  };

  const handleDeletePlan = async (planId: string) => {
    await deleteTeacherLessonPlan(planId, isPreviewMode);
    setPlans((prev) => prev.filter((p) => p.id !== planId));
    showToast('লেসন প্ল্যানটি তালিকা থেকে মুছে ফেলা হয়েছে।');
  };

  const handleReviewPlan = async (
    planId: string,
    reviewStatus: LessonPlanReviewStatus,
    mentorFeedbackBn: string
  ) => {
    const { plan } = await reviewTeacherLessonPlan({
      planId,
      reviewStatus,
      mentorFeedbackBn,
      reviewerNameBn: session.displayName || 'প্রিন্সিপাল',
      isPreviewMode,
    });
    if (plan) {
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? plan : p)));
      showToast('মেন্টর মন্তব্য ও মূল্যায়ন সংরক্ষিত হয়েছে!');
    }
  };

  const updateMyProgress = async (next: TeacherClassroomProgress, toastMsg?: string) => {
    setProgressByTeacher((prev) => ({ ...prev, [teacherId]: next }));
    await saveTeacherClassroomProgress(next, isPreviewMode);
    if (toastMsg) showToast(toastMsg);
  };

  const toggleIdInList = async (
    field: 'appliedIds' | 'masteredIds' | 'bookmarkedIds',
    id: string,
    msgAdded: string
  ) => {
    const list = myProgress[field];
    const exists = list.includes(id);
    const nextList = exists ? list.filter((x) => x !== id) : [...list, id];
    const nextProgress: TeacherClassroomProgress = {
      ...myProgress,
      [field]: nextList,
      // If mastered, automatically mark applied too
      ...(field === 'masteredIds' && !exists && !myProgress.appliedIds.includes(id)
        ? { appliedIds: [...myProgress.appliedIds, id] }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    await updateMyProgress(nextProgress, !exists ? msgAdded : undefined);
  };

  const handleAddPracticeLog = async (techId: string) => {
    if (!logNote.trim()) return;
    const entry = {
      id: `pl_${Date.now()}`,
      techniqueId: techId,
      date: todayIso,
      ...(logClassName.trim() ? { classNameBn: logClassName.trim() } : {}),
      noteBn: logNote.trim(),
      rating: 5,
    };
    const nextProgress: TeacherClassroomProgress = {
      ...myProgress,
      appliedIds: myProgress.appliedIds.includes(techId)
        ? myProgress.appliedIds
        : [...myProgress.appliedIds, techId],
      practiceLogs: [entry, ...myProgress.practiceLogs].slice(0, 60),
      updatedAt: new Date().toISOString(),
    };
    await updateMyProgress(nextProgress, 'ক্লাসের অভিজ্ঞতা লগ সংরক্ষিত হয়েছে!');
    setLogNote('');
    setLogClassName('');
    setActiveLogTechId(null);
  };

  const filteredTechniques = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CLASSROOM_TECHNIQUES.filter((t) => {
      if (selectedModule === 'bookmarked' && !myProgress.bookmarkedIds.includes(t.id)) {
        return false;
      }
      if (
        selectedModule !== 'all' &&
        selectedModule !== 'bookmarked' &&
        t.moduleKey !== selectedModule
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.titleBn.toLowerCase().includes(q) ||
        t.subtitleBn.toLowerCase().includes(q) ||
        t.whenToUseBn.toLowerCase().includes(q) ||
        t.readyScriptBn.toLowerCase().includes(q)
      );
    });
  }, [selectedModule, searchQuery, myProgress.bookmarkedIds]);

  const teamStats = useMemo(() => {
    if (!isOfficial) return [];
    const teachersList = staffAccounts.filter(
      (s) => s.status === 'active' && (s.role === 'employee' || s.isAlsoTeacher)
    );
    return teachersList.map((t) => {
      const tPlans = plans.filter((p) => p.teacherId === t.id);
      const tDone = tPlans.filter((p) => p.status === 'completed').length;
      const tExemplary = tPlans.filter((p) => p.reviewStatus === 'exemplary').length;
      const prog = progressByTeacher[t.id];
      return {
        id: t.id,
        nameBn: t.nameBn,
        designationBn: t.designationBn,
        totalPlans: tPlans.length,
        completedPlans: tDone,
        exemplaryPlans: tExemplary,
        appliedCount: prog?.appliedIds.length || 0,
        masteredCount: prog?.masteredIds.length || 0,
        lastUpdated: tPlans[0]?.date || prog?.updatedAt?.slice(0, 10) || '—',
      };
    });
  }, [isOfficial, staffAccounts, plans, progressByTeacher]);

  const activeRescue =
    RESCUE_SCENARIOS.find((r) => r.id === activeRescueId) || RESCUE_SCENARIOS[0];

  return (
    <div className="space-y-5">
      {/* Prestigious Emerald & Gold Mentor Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0B3235] via-[#0F4347] to-[#135257] text-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>ড্যাশবোর্ড</span>
                </button>
              )}
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200">
                ডিজিটাল শিক্ষক মেন্টর ও দৈনিক নোটবুক
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-serif font-bold tracking-tight">
              ক্লাসরুম ম্যানেজমেন্ট ও লেসন প্ল্যান হাব
            </h1>
            <p className="text-xs sm:text-sm text-teal-100/90 max-w-2xl leading-relaxed">
              কৌশল শেখা, ক্লাসে প্রয়োগ, লাইভ টাইমার ও প্রতিদিনের লেসন প্ল্যান—সবকিছু আপনার নিজের অ্যাপেই। কোনো আলাদা বই বা নোটবুক ছাড়াই আজ থেকেই প্রো শিক্ষক হয়ে উঠুন।
            </p>
          </div>

          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 min-w-[230px] max-w-xs space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-200 inline-flex items-center gap-1">
                <Award className="w-4 h-4" />
                {masteryTierLabel}
              </span>
              <span className="font-mono font-bold tabular-nums">{toBengaliNumber(masteryPct)}%</span>
            </div>
            <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-500"
                style={{ width: `${Math.min(100, masteryPct)}%` }}
              />
            </div>
            <div className="text-[10.5px] text-teal-100/90">
              {toBengaliNumber(appliedCount)}টি প্রয়োগ · {toBengaliNumber(masteredCount)}টি আয়ত্ত (মোট {toBengaliNumber(totalTechniques)})
            </div>
          </div>
        </div>

        {/* Daily 1-Minute Mentor Tip */}
        <div className="rounded-xl bg-amber-400/15 border border-amber-300/30 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-50">
          <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-amber-200">আজকের ১ মিনিটের মেন্টর টিপস: </strong>
            {dailyMentorTip}
          </p>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 px-4 py-2.5 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* 4 Crisp Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#0F4347] flex items-center justify-center shrink-0">
            <NotebookPen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-[#0F1E3D] tabular-nums">
              {toBengaliNumber(todayPlanCount)}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">আজকের লেসন প্ল্যান</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-[#0F1E3D] tabular-nums">
              {toBengaliNumber(completedCount)}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">সম্পন্ন ক্লাস</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-[#0F1E3D] tabular-nums">
              {toBengaliNumber(appliedCount)}/{toBengaliNumber(totalTechniques)}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">প্রয়োগকৃত কৌশল</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-800 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xl font-bold text-[#0F1E3D] tabular-nums">
              {toBengaliNumber(myProgress.practiceLogs.length)}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">অভিজ্ঞতা ও রিফ্লেকশন</div>
          </div>
        </div>
      </div>

      {/* Main Hub Tab Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 grid grid-cols-2 lg:flex lg:flex-wrap gap-1.5">
        {(
          [
            { id: 'books_sprint', label: 'রেডি বই ও ৬৬-দিন প্ল্যান', icon: BookOpen },
            { id: 'library_notes', label: 'পাঠ্যবই ও নোটস আপলোড', icon: Library },
            { id: 'lesson_plans', label: 'লেসন প্ল্যান নোটবুক', icon: NotebookPen },
            { id: 'life_readiness', label: '৯-মাস লাইফ রেডিনেস', icon: Sparkles },
            { id: 'playbook', label: 'ক্লাসরুম ম্যানেজমেন্ট বই', icon: Award },
            { id: 'rescue_timer', label: 'জরুরি রেসকিউ ও টাইমার', icon: Timer },
            ...(isOfficial
              ? [{ id: 'team_progress', label: 'শিক্ষকদের অগ্রগতি', icon: Users }]
              : []),
          ] as Array<{ id: HubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                active
                  ? 'bg-[#0F1E3D] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-amber-300' : 'text-slate-500'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          আপনার লেসন প্ল্যান ও ক্লাসরুম মেন্টর তথ্য লোড হচ্ছে...
        </div>
      ) : (
        <>
          {/* TAB 0: ROUTINE-ALIGNED READY BOOKS, 66-DAY SPRINT & 15-MIN LESSON BUILDER */}
          {activeTab === 'books_sprint' && (
            <RoutineBooksAndSprintPanel
              session={session}
              initialClassId={initialClassId}
              initialSubjectBn={initialSubjectBn}
              onSendToNotebook={handleSendToNotebook}
              onOpenLifeReadiness={() => setActiveTab('life_readiness')}
            />
          )}

          {/* TAB 0.5: CLASS-WISE & SUBJECT-WISE BOOKS & NOTES UPLOAD (ZERO PHOTOCOPY) */}
          {activeTab === 'library_notes' && (
            <DigitalLibraryView
              mode="manage"
              defaultClassId={initialClassId}
              uploaderName={session.displayName || 'শ্রেণি শিক্ষক'}
              uploaderRole={isOfficial ? 'official' : 'employee'}
              embedded
            />
          )}

          {/* TAB 1: DAILY LESSON PLAN NOTEBOOK */}
          {activeTab === 'lesson_plans' && (
            <LessonPlanNotebookPanel
              session={session}
              classes={classes}
              schoolName={schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
              schoolLogoUrl={schoolInfo.logoUrl}
              plans={visiblePlansForMe}
              isOfficial={isOfficial}
              preselectedStrategyId={preselectedStrategyId}
              onClearPreselectedStrategy={() => setPreselectedStrategyId(null)}
              prefilledDraft={prefilledDraft}
              onClearPrefilledDraft={() => setPrefilledDraft(null)}
              onSavePlan={handleSavePlan}
              onDeletePlan={handleDeletePlan}
              onReviewPlan={handleReviewPlan}
            />
          )}

          {/* TAB 1.5: 9-MONTH LIFE READINESS LEARNING (MONTHS 4–12) */}
          {activeTab === 'life_readiness' && (
            <LifeReadinessCurriculumPanel
              session={session}
              initialClassId={initialClassId}
              onSendToNotebook={handleSendToNotebook}
            />
          )}

          {/* TAB 2: CLASSROOM MANAGEMENT PLAYBOOK (6 Modules, 18 Ready Scripts) */}
          {activeTab === 'playbook' && (
            <div className="space-y-4">
              {/* Search & Module Filter */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="যেকোনো কৌশল খুঁজুন (যেমন: নীরবতা, ঝগড়া, ব্যাকবেঞ্চার, অভিভাবক, সময়)..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#0F4347]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedModule('all')}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                      selectedModule === 'all'
                        ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    সব কৌশল ({toBengaliNumber(totalTechniques)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedModule('bookmarked')}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                      selectedModule === 'bookmarked'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <Bookmark className="w-3 h-3" />
                    প্রিয় ({toBengaliNumber(myProgress.bookmarkedIds.length)})
                  </button>
                  {CLASSROOM_MODULES.map((mod) => (
                    <button
                      key={mod.key}
                      type="button"
                      onClick={() => setSelectedModule(mod.key)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                        selectedModule === mod.key
                          ? `${mod.badgeClass} border-transparent`
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {toBengaliNumber(mod.orderNo)}. {mod.titleBn}
                    </button>
                  ))}
                </div>
              </div>

              {/* Technique Cards Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {filteredTechniques.map((tech) => {
                  const mod = CLASSROOM_MODULES.find((m) => m.key === tech.moduleKey)!;
                  const isApplied = myProgress.appliedIds.includes(tech.id);
                  const isMastered = myProgress.masteredIds.includes(tech.id);
                  const isBookmarked = myProgress.bookmarkedIds.includes(tech.id);
                  const techLogs = myProgress.practiceLogs.filter((l) => l.techniqueId === tech.id);

                  return (
                    <div
                      key={tech.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded ${mod.badgeClass}`}
                              >
                                {mod.titleBn}
                              </span>
                              <span className="text-[10.5px] font-semibold text-slate-500">
                                {tech.durationBn}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-[#0F1E3D] leading-snug">
                              {tech.titleBn}
                            </h3>
                            <p className="text-xs text-slate-600">{tech.subtitleBn}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void toggleIdInList(
                                'bookmarkedIds',
                                tech.id,
                                'কৌশলটি প্রিয় তালিকায় সংরক্ষিত হয়েছে!'
                              )
                            }
                            className={`p-2 rounded-lg border cursor-pointer shrink-0 ${
                              isBookmarked
                                ? 'bg-amber-50 border-amber-300 text-amber-700'
                                : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                            title="প্রিয় তালিকায় রাখুন"
                          >
                            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-amber-400' : ''}`} />
                          </button>
                        </div>

                        <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                          <span className="font-bold text-slate-900">কখন ব্যবহার করবেন: </span>
                          {tech.whenToUseBn}
                        </div>

                        {/* Numbered Steps */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-800">কীভাবে প্রয়োগ করবেন:</div>
                          <ol className="space-y-1 text-xs text-slate-700 pl-4 list-decimal leading-relaxed">
                            {tech.stepsBn.map((st, idx) => (
                              <li key={idx}>{st}</li>
                            ))}
                          </ol>
                        </div>

                        {/* Word-for-word Ready Bengali Script */}
                        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5 space-y-0.5">
                          <div className="text-[10.5px] font-bold text-emerald-900">
                            ক্লাসে ঠিক যেভাবে বলবেন (রেডি স্ক্রিপ্ট):
                          </div>
                          <p className="text-xs font-semibold text-emerald-950 leading-relaxed italic">
                            {tech.readyScriptBn}
                          </p>
                        </div>

                        {/* Avoid & Pro Tip */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="rounded-lg bg-rose-50/80 border border-rose-200 px-2.5 py-2 text-rose-950 leading-relaxed">
                            <span className="font-bold">এড়িয়ে চলুন: </span>
                            {tech.avoidBn}
                          </div>
                          <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-2.5 py-2 text-amber-950 leading-relaxed">
                            <span className="font-bold">প্রো টিপস: </span>
                            {tech.proTipBn}
                          </div>
                        </div>

                        {/* Existing practice reflections */}
                        {techLogs.length > 0 && (
                          <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2 space-y-1">
                            <div className="text-[10px] font-bold text-indigo-900">
                              আপনার ক্লাস অভিজ্ঞতা ({toBengaliNumber(techLogs.length)}টি):
                            </div>
                            <p className="text-[11px] text-indigo-950">
                              • {techLogs[0].noteBn}
                              {techLogs[0].classNameBn ? ` (${techLogs[0].classNameBn})` : ''}
                            </p>
                          </div>
                        )}

                        {activeLogTechId === tech.id && (
                          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
                            <input
                              type="text"
                              value={logClassName}
                              onChange={(e) => setLogClassName(e.target.value)}
                              placeholder="কোন শ্রেণিতে প্রয়োগ করেছেন? (ঐচ্ছিক, যেমন: ৪র্থ শ্রেণি)"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                            <input
                              type="text"
                              value={logNote}
                              onChange={(e) => setLogNote(e.target.value)}
                              placeholder="ক্লাসে কী পরিবর্তন দেখলেন? ১ লাইনে লিখুন..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setActiveLogTechId(null)}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold cursor-pointer"
                              >
                                বাতিল
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleAddPracticeLog(tech.id)}
                                className="px-3 py-1 rounded bg-[#0F1E3D] text-white text-[11px] font-bold cursor-pointer"
                              >
                                অভিজ্ঞতা সংরক্ষণ
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Practice Action Strip */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() =>
                            void toggleIdInList(
                              'appliedIds',
                              tech.id,
                              'দারুণ! এই কৌশলটি আপনার প্রয়োগকৃত তালিকায় যুক্ত হয়েছে।'
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                            isApplied
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isApplied ? 'প্রয়োগ করেছি ✓' : 'ক্লাসে প্রয়োগ করেছি'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleIdInList(
                              'masteredIds',
                              tech.id,
                              'অভিনন্দন! আপনি এই কৌশলটি পুরোপুরি আয়ত্ত করেছেন!'
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                            isMastered
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-amber-50'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          {isMastered ? 'আয়ত্ত ★' : 'আয়ত্ত হয়েছে'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveLogTechId(tech.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-[11px] font-semibold cursor-pointer"
                        >
                          + অভিজ্ঞতা নোট
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreselectedStrategyId(tech.id);
                            setActiveTab('lesson_plans');
                          }}
                          className="ml-auto px-2.5 py-1.5 rounded-lg bg-[#0F4347] hover:bg-[#0B3235] text-white text-[11px] font-bold cursor-pointer"
                        >
                          প্ল্যানে যোগ করুন
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: LIVE EMERGENCY RESCUE & CLASSROOM TIMER */}
          {activeTab === 'rescue_timer' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-800 flex items-center justify-center shrink-0">
                    <Compass className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      এখনই কী করবো? (লাইভ ক্লাস রেসকিউ গাইড)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      ক্লাস চলাকালীন যেকোনো কঠিন মুহূর্তে এক ট্যাপেই শান্ত সমাধান দেখে নিন
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RESCUE_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setActiveRescueId(sc.id)}
                      className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                        activeRescue.id === sc.id
                          ? 'bg-rose-900 text-white border-rose-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-rose-50'
                      }`}
                    >
                      <div className="text-xs font-bold leading-snug">{sc.titleBn}</div>
                      <div
                        className={`text-[10.5px] mt-0.5 ${
                          activeRescue.id === sc.id ? 'text-rose-100' : 'text-slate-500'
                        }`}
                      >
                        {sc.triggerBn}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="text-sm font-bold text-[#0F1E3D]">{activeRescue.titleBn}</div>
                  <ol className="space-y-1.5 text-xs text-slate-800 pl-4 list-decimal leading-relaxed">
                    {activeRescue.calmStepsBn.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                  <div className="rounded-xl bg-white border border-emerald-300 px-3.5 py-2.5 text-xs text-emerald-950 font-semibold italic leading-relaxed">
                    <span className="not-italic text-emerald-800 font-bold">ঠিক এই কথাটি বলুন: </span>
                    {activeRescue.sayThisBn}
                  </div>
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-[11.5px] text-rose-950 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>কখনোই করবেন না: </strong>
                      {activeRescue.neverDoBn}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <ClassroomTimerWidget />
              </div>
            </div>
          )}

          {/* TAB 4: OFFICIAL TEAM PROGRESS DASHBOARD (Principal & Developer) */}
          {activeTab === 'team_progress' && isOfficial && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F1E3D] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0F4347]" />
                    <span>সকল শিক্ষকের লেসন প্ল্যান ও ক্লাসরুম দক্ষতা অগ্রগতি</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    কোন শিক্ষক কতগুলো লেসন প্ল্যান তৈরি করেছেন এবং কতগুলো কৌশল ক্লাসে প্রয়োগ করছেন—এক নজরে দেখুন ও উৎসাহ দিন।
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-bold">শিক্ষক / দায়িত্বশীল</th>
                      <th className="py-2.5 px-3 text-center font-bold">মোট প্ল্যান</th>
                      <th className="py-2.5 px-3 text-center font-bold">সম্পন্ন ক্লাস</th>
                      <th className="py-2.5 px-3 text-center font-bold">মডেল প্ল্যান</th>
                      <th className="py-2.5 px-3 text-center font-bold">প্রয়োগকৃত কৌশল</th>
                      <th className="py-2.5 px-3 text-center font-bold">আয়ত্ত কৌশল</th>
                      <th className="py-2.5 px-4 text-right font-bold">সর্বশেষ সক্রিয়</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teamStats.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-slate-900">{row.nameBn}</div>
                          <div className="text-[10.5px] text-slate-500">{row.designationBn}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold tabular-nums text-[#0F1E3D]">
                          {toBengaliNumber(row.totalPlans)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold tabular-nums text-emerald-800">
                          {toBengaliNumber(row.completedPlans)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold tabular-nums text-amber-800">
                          {toBengaliNumber(row.exemplaryPlans)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold tabular-nums">
                          {toBengaliNumber(row.appliedCount)}/{toBengaliNumber(totalTechniques)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold tabular-nums">
                          {toBengaliNumber(row.masteredCount)}/{toBengaliNumber(totalTechniques)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[11px] text-slate-500 tabular-nums">
                          {row.lastUpdated}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

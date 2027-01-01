import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FilePlus2,
  MessageSquare,
  Pencil,
  Save,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { PortalAuthSession, SchoolClass } from '../types';
import {
  LessonPlanReviewStatus,
  LessonPlanStatus,
  TeacherLessonPlan,
} from '../types/teacherMastery';
import {
  CLASSROOM_TECHNIQUES,
  LESSON_PLAN_MATERIALS_CHIPS,
  LESSON_PLAN_TEMPLATES,
} from '../data/classroomManagementPlaybook';
import { toBengaliNumber } from '../utils/bengali';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import { SchoolLogo } from './SchoolLogo';
import { exportElementToPDF } from '../utils/pdfExport';

interface LessonPlanNotebookPanelProps {
  session: PortalAuthSession;
  classes: SchoolClass[];
  schoolName: string;
  schoolLogoUrl?: string;
  plans: TeacherLessonPlan[];
  isOfficial: boolean;
  preselectedStrategyId?: string | null;
  onClearPreselectedStrategy?: () => void;
  prefilledDraft?: TeacherLessonPlan | null;
  onClearPrefilledDraft?: () => void;
  onSavePlan: (plan: TeacherLessonPlan) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onReviewPlan: (planId: string, status: LessonPlanReviewStatus, feedbackBn: string) => Promise<void>;
}

const STATUS_META: Record<LessonPlanStatus, { label: string; cls: string }> = {
  planned: { label: 'পরিকল্পিত', cls: 'bg-sky-50 border-sky-200 text-sky-900' },
  completed: { label: 'সম্পন্ন', cls: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
  partial: { label: 'আংশিক সম্পন্ন', cls: 'bg-amber-50 border-amber-200 text-amber-900' },
  reteach: { label: 'পুনরায় পড়াতে হবে', cls: 'bg-rose-50 border-rose-200 text-rose-900' },
};

const REVIEW_META: Record<LessonPlanReviewStatus, { label: string; cls: string }> = {
  pending: { label: 'পর্যালোচনা অপেক্ষমান', cls: 'bg-slate-100 border-slate-200 text-slate-700' },
  reviewed: { label: 'মেন্টর পর্যালোচিত', cls: 'bg-indigo-50 border-indigo-200 text-indigo-900' },
  exemplary: { label: 'মডেল লেসন প্ল্যান ★', cls: 'bg-amber-50 border-amber-300 text-amber-950' },
  needs_followup: { label: 'আরও উন্নয়ন প্রয়োজন', cls: 'bg-rose-50 border-rose-200 text-rose-900' },
};

export const LessonPlanNotebookPanel: React.FC<LessonPlanNotebookPanelProps> = ({
  session,
  classes,
  schoolName,
  schoolLogoUrl,
  plans,
  isOfficial,
  preselectedStrategyId,
  onClearPreselectedStrategy,
  prefilledDraft,
  onClearPrefilledDraft,
  onSavePlan,
  onDeletePlan,
  onReviewPlan,
}) => {
  const defaultClass = classes[0];
  const createBlankDraft = (strategyIds: string[] = []): TeacherLessonPlan => ({
    id: `lp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    teacherId: session.accountId || 'staff_local',
    teacherNameBn: session.displayName || 'শিক্ষক',
    teacherDesignationBn: session.designationBn || session.subLabel,
    date: getDhakaTodayIso(),
    classId: defaultClass?.id || 'class_1',
    classNameBn: defaultClass?.nameBn || 'প্রথম শ্রেণি',
    section: 'ক',
    subjectNameBn: '',
    periodNo: 1,
    durationMinutes: 40,
    chapterTitleBn: '',
    learningObjectiveBn: '',
    materials: ['পাঠ্যবই', 'হোয়াইটবোর্ড ও মার্কার'],
    attachedStrategyIds: strategyIds,
    warmupMinutes: 5,
    warmupPlanBn: '',
    instructionMinutes: 15,
    instructionPlanBn: '',
    practiceMinutes: 12,
    practicePlanBn: '',
    assessmentMinutes: 5,
    assessmentPlanBn: '',
    homeworkBn: '',
    supportNoteBn: '',
    status: 'planned',
    engagementRating: 4,
    reflectionNoteBn: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const [mode, setMode] = useState<'list' | 'form'>(() =>
    preselectedStrategyId ? 'form' : 'list'
  );
  const [draft, setDraft] = useState<TeacherLessonPlan>(() =>
    createBlankDraft(preselectedStrategyId ? [preselectedStrategyId] : [])
  );
  const [saving, setSaving] = useState(false);
  const [filterDate, setFilterDate] = useState('');
  const [filterClassId, setFilterClassId] = useState('all');
  const [filterTeacher, setFilterTeacher] = useState('all');
  const [reviewingPlanId, setReviewingPlanId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<LessonPlanReviewStatus>('reviewed');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [previewPrintPlan, setPreviewPrintPlan] = useState<TeacherLessonPlan | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const printSheetRef = useRef<HTMLDivElement | null>(null);

  // Attach newly chosen strategy from playbook tab
  React.useEffect(() => {
    if (preselectedStrategyId) {
      setDraft((prev) => ({
        ...prev,
        attachedStrategyIds: prev.attachedStrategyIds.includes(preselectedStrategyId)
          ? prev.attachedStrategyIds
          : [...prev.attachedStrategyIds, preselectedStrategyId],
      }));
      setMode('form');
      onClearPreselectedStrategy?.();
    }
  }, [preselectedStrategyId]);

  // Receive ready-made 15-min core + activity draft from 66-day sprint or Life Readiness tab
  React.useEffect(() => {
    if (prefilledDraft) {
      setDraft(prefilledDraft);
      setMode('form');
      onClearPrefilledDraft?.();
    }
  }, [prefilledDraft]);

  const teacherOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of plans) {
      if (p.teacherId && p.teacherNameBn) map.set(p.teacherId, p.teacherNameBn);
    }
    return Array.from(map.entries());
  }, [plans]);

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (filterDate && p.date !== filterDate) return false;
      if (filterClassId !== 'all' && p.classId !== filterClassId) return false;
      if (filterTeacher !== 'all' && p.teacherId !== filterTeacher) return false;
      return true;
    });
  }, [plans, filterDate, filterClassId, filterTeacher]);

  const totalFlowMinutes =
    (Number(draft.warmupMinutes) || 0) +
    (Number(draft.instructionMinutes) || 0) +
    (Number(draft.practiceMinutes) || 0) +
    (Number(draft.assessmentMinutes) || 0);

  const applyTemplate = (tplId: string) => {
    const tpl = LESSON_PLAN_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setDraft((prev) => ({
      ...prev,
      durationMinutes: tpl.durationMinutes,
      warmupMinutes: tpl.warmupMinutes,
      warmupPlanBn: tpl.warmupPlanBn,
      instructionMinutes: tpl.instructionMinutes,
      instructionPlanBn: tpl.instructionPlanBn,
      practiceMinutes: tpl.practiceMinutes,
      practicePlanBn: tpl.practicePlanBn,
      assessmentMinutes: tpl.assessmentMinutes,
      assessmentPlanBn: tpl.assessmentPlanBn,
      materials: tpl.materials,
      attachedStrategyIds: tpl.attachedStrategyIds,
      supportNoteBn: tpl.supportNoteBn,
    }));
  };

  const toggleMaterial = (mat: string) => {
    setDraft((prev) => ({
      ...prev,
      materials: prev.materials.includes(mat)
        ? prev.materials.filter((m) => m !== mat)
        : [...prev.materials, mat],
    }));
  };

  const toggleStrategy = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      attachedStrategyIds: prev.attachedStrategyIds.includes(id)
        ? prev.attachedStrategyIds.filter((s) => s !== id)
        : [...prev.attachedStrategyIds, id],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.subjectNameBn.trim() || !draft.chapterTitleBn.trim()) return;
    setSaving(true);
    try {
      const clsObj = classes.find((c) => c.id === draft.classId);
      await onSavePlan({
        ...draft,
        classNameBn: clsObj?.nameBn || draft.classNameBn,
      });
      setMode('list');
      setDraft(createBlankDraft());
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = (plan: TeacherLessonPlan) => {
    setDraft({
      ...plan,
      id: `lp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      teacherId: session.accountId || plan.teacherId,
      teacherNameBn: session.displayName || plan.teacherNameBn,
      date: getDhakaTodayIso(),
      status: 'planned',
      reflectionNoteBn: '',
      reviewStatus: undefined,
      mentorFeedbackBn: undefined,
      reviewedByNameBn: undefined,
      reviewedAt: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setMode('form');
  };

  const handleDownloadPdf = async (plan: TeacherLessonPlan) => {
    const el = printSheetRef.current;
    if (!el || exportingPdf) return;
    setExportingPdf(true);
    try {
      const safeSub = (plan.subjectNameBn || 'lesson').replace(/[^\w\u0980-\u09FF-]+/g, '_');
      await exportElementToPDF(el, {
        fileName: `LessonPlan_${safeSub}_${plan.date}.pdf`,
        quality: 2.3,
        orientation: 'portrait',
        format: 'a4',
        margin: 6,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const labelCls = 'block text-[11px] font-bold text-slate-700 mb-1';
  const inputCls =
    'w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#0F4347] focus:ring-1 focus:ring-[#0F4347]/20';

  if (mode === 'form') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-[#0F1E3D]">
              ডিজিটাল লেসন প্ল্যান নোটবুক (১ মিনিটে প্রস্তুত)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              টেমপ্লেট বেছে নিয়ে দ্রুত পূরণ করুন এবং প্রয়োজনীয় ক্লাসরুম কৌশল সরাসরি যুক্ত করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMode('list')}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>তালিকায় ফিরুন</span>
          </button>
        </div>

        {/* One-Click Starter Templates */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>স্মার্ট টেমপ্লেট থেকে শুরু করুন (১ ক্লিকে পূরণ হবে):</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {LESSON_PLAN_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl.id)}
                className="text-left p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 transition cursor-pointer"
              >
                <div className="text-xs font-bold text-emerald-950">{tpl.labelBn}</div>
                <div className="text-[11px] text-emerald-800/80 mt-0.5 leading-snug">
                  {tpl.descBn}
                </div>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Core Meta Row */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label className={labelCls}>তারিখ</label>
              <input
                type="date"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>শ্রেণি</label>
              <select
                value={draft.classId}
                onChange={(e) => {
                  const cls = classes.find((c) => c.id === e.target.value);
                  setDraft({
                    ...draft,
                    classId: e.target.value,
                    classNameBn: cls?.nameBn || draft.classNameBn,
                  });
                }}
                className={inputCls}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>শাখা</label>
              <input
                type="text"
                value={draft.section || ''}
                onChange={(e) => setDraft({ ...draft, section: e.target.value })}
                placeholder="ক"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>বিষয় *</label>
              <input
                type="text"
                value={draft.subjectNameBn}
                onChange={(e) => setDraft({ ...draft, subjectNameBn: e.target.value })}
                placeholder="যেমন: গণিত / বাংলা"
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>পিরিয়ড নং</label>
              <select
                value={draft.periodNo}
                onChange={(e) => setDraft({ ...draft, periodNo: Number(e.target.value) })}
                className={inputCls}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {toBengaliNumber(n)}ম পিরিয়ড
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>মোট সময় (মিনিট)</label>
              <select
                value={draft.durationMinutes}
                onChange={(e) => setDraft({ ...draft, durationMinutes: Number(e.target.value) })}
                className={inputCls}
              >
                {[30, 35, 40, 45, 50, 60].map((m) => (
                  <option key={m} value={m}>
                    {toBengaliNumber(m)} মিনিট
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>অধ্যায় ও পাঠের শিরোনাম *</label>
              <input
                type="text"
                value={draft.chapterTitleBn}
                onChange={(e) => setDraft({ ...draft, chapterTitleBn: e.target.value })}
                placeholder="যেমন: অধ্যায় ৩ — যোগ ও বিয়োগের বাস্তব সমস্যা"
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>শিখনফল (এই ক্লাস শেষে শিক্ষার্থীরা কী পারবে?)</label>
              <input
                type="text"
                value={draft.learningObjectiveBn}
                onChange={(e) => setDraft({ ...draft, learningObjectiveBn: e.target.value })}
                placeholder="যেমন: দৈনন্দিন জীবনের ২ ধাপের যোগ-বিয়োগ নিজে সমাধান করতে পারবে।"
                className={inputCls}
              />
            </div>
          </div>

          {/* 4-Step Timed Lesson Flow */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F1E3D] flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#0F4347]" />
                <span>সময়-ভিত্তিক ৪ ধাপের পাঠ পরিকল্পনা</span>
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded border tabular-nums ${
                  totalFlowMinutes <= draft.durationMinutes
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                বণ্টিত: {toBengaliNumber(totalFlowMinutes)} / {toBengaliNumber(draft.durationMinutes)} মি.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  title: '১) সূচনা ও আগ্রহ সৃষ্টি (হুক)',
                  minKey: 'warmupMinutes' as const,
                  txtKey: 'warmupPlanBn' as const,
                  ph: 'কীভাবে ক্লাসের মনোযোগ ও কৌতূহল জাগাবেন?',
                },
                {
                  title: '২) মূল পাঠদান ও ব্যাখ্যা',
                  minKey: 'instructionMinutes' as const,
                  txtKey: 'instructionPlanBn' as const,
                  ph: 'বোর্ডে বা উদাহরণ দিয়ে কীভাবে সহজ করে বোঝাবেন?',
                },
                {
                  title: '৩) অনুশীলন ও অংশগ্রহণ',
                  minKey: 'practiceMinutes' as const,
                  txtKey: 'practicePlanBn' as const,
                  ph: 'শিক্ষার্থীরা একা বা জোড়ায় কী কাজ করবে?',
                },
                {
                  title: '৪) যাচাই ও সমাপ্তি (এক্সিট টিকিট)',
                  minKey: 'assessmentMinutes' as const,
                  txtKey: 'assessmentPlanBn' as const,
                  ph: 'সবাই বুঝেছে কিনা কীভাবে যাচাই করবেন?',
                },
              ].map((step) => (
                <div key={step.minKey} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800">{step.title}</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={draft[step.minKey]}
                        onChange={(e) =>
                          setDraft({ ...draft, [step.minKey]: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-12 px-1.5 py-0.5 rounded border border-slate-300 text-center text-[11px] font-bold tabular-nums"
                      />
                      <span className="text-[10px] text-slate-500">মি.</span>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={draft[step.txtKey]}
                    onChange={(e) => setDraft({ ...draft, [step.txtKey]: e.target.value })}
                    placeholder={step.ph}
                    className={`${inputCls} resize-none`}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Materials & Attached Classroom Management Strategies */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className={labelCls}>সহায়ক পাঠ্যউপকরণ (ট্যাপ করে বাছাই করুন)</label>
              <div className="flex flex-wrap gap-1.5">
                {LESSON_PLAN_MATERIALS_CHIPS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMaterial(m)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                      draft.materials.includes(m)
                        ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className={labelCls}>
                আজকের ক্লাসে প্রয়োগযোগ্য ক্লাসরুম কৌশল ({toBengaliNumber(draft.attachedStrategyIds.length)}টি যুক্ত)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1 border border-slate-200 rounded-lg bg-slate-50/50">
                {CLASSROOM_TECHNIQUES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleStrategy(t.id)}
                    className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold cursor-pointer transition ${
                      draft.attachedStrategyIds.includes(t.id)
                        ? 'bg-[#0F4347] text-white border-[#0F4347]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {t.titleBn}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Homework & Inclusive Support */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>বাড়ির কাজ (সংক্ষিপ্ত ও অর্থবহ)</label>
              <input
                type="text"
                value={draft.homeworkBn}
                onChange={(e) => setDraft({ ...draft, homeworkBn: e.target.value })}
                placeholder="যেমন: অনুশীলনী ৩.১ এর ৪ ও ৫ নং অংক"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>পিছিয়ে পড়া শিক্ষার্থীর সহায়তা পরিকল্পনা</label>
              <input
                type="text"
                value={draft.supportNoteBn}
                onChange={(e) => setDraft({ ...draft, supportNoteBn: e.target.value })}
                placeholder="যেমন: পাশে বসে প্রথম ধাপটি দেখিয়ে দেব"
                className={inputCls}
              />
            </div>
          </div>

          {/* Post-Class Reflection */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
            <div className="text-xs font-bold text-amber-950">
              ক্লাস শেষে আত্ম-মূল্যায়ন (রিফ্লেকশন — প্রো শিক্ষক হওয়ার আসল চাবিকাঠি)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>ক্লাসের অবস্থা</label>
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as LessonPlanStatus })
                  }
                  className={inputCls}
                >
                  {Object.entries(STATUS_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>শিক্ষার্থীদের অংশগ্রহণ মাত্রা</label>
                <div className="flex items-center gap-1 pt-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setDraft({ ...draft, engagementRating: n })}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          (draft.engagementRating || 0) >= n
                            ? 'text-amber-500 fill-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelCls}>সংক্ষিপ্ত শিক্ষা / পরের দিনের পরিবর্তন</label>
                <input
                  type="text"
                  value={draft.reflectionNoteBn || ''}
                  onChange={(e) => setDraft({ ...draft, reflectionNoteBn: e.target.value })}
                  placeholder="যেমন: জোড়ায় কাজ দারুণ কাজে দিয়েছে!"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#0F4347] hover:bg-[#0B3235] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'লেসন প্ল্যান সংরক্ষণ করুন'}</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Filters & Create CTA */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
          />
          <select
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="all">সকল শ্রেণি</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameBn}
              </option>
            ))}
          </select>
          {isOfficial && teacherOptions.length > 0 && (
            <select
              value={filterTeacher}
              onChange={(e) => setFilterTeacher(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">সকল শিক্ষক</option>
              {teacherOptions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {(filterDate || filterClassId !== 'all' || filterTeacher !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFilterDate('');
                setFilterClassId('all');
                setFilterTeacher('all');
              }}
              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer px-1"
            >
              রিসেট
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setDraft(createBlankDraft());
            setMode('form');
          }}
          className="px-4 py-2 rounded-xl bg-[#0F4347] hover:bg-[#0B3235] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <FilePlus2 className="w-4 h-4 text-amber-300" />
          <span>নতুন লেসন প্ল্যান লিখুন</span>
        </button>
      </div>

      {/* Empty State */}
      {filteredPlans.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center space-y-3">
          <div className="text-sm font-bold text-slate-800">
            আজকের প্রথম লেসন প্ল্যান তৈরি করতে প্রস্তুত?
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            মাত্র ১ মিনিটে যেকোনো টেমপ্লেট বেছে নিয়ে ক্লাসের পরিকল্পনা তৈরি করুন, ক্লাসরুম কৌশল জুড়ে দিন এবং চাইলে A4 PDF আকারে প্রিন্টও করে নিন।
          </p>
          <button
            type="button"
            onClick={() => {
              setDraft(createBlankDraft());
              setMode('form');
            }}
            className="px-4 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>প্রথম লেসন প্ল্যান শুরু করুন</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPlans.map((plan) => {
            const stMeta = STATUS_META[plan.status] || STATUS_META.planned;
            const rvMeta = plan.reviewStatus ? REVIEW_META[plan.reviewStatus] : null;
            const isOwn = plan.teacherId === session.accountId || isOfficial;
            const strategyNames = plan.attachedStrategyIds
              .map((sid) => CLASSROOM_TECHNIQUES.find((t) => t.id === sid)?.titleBn)
              .filter(Boolean) as string[];

            return (
              <div
                key={plan.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {plan.classNameBn}
                          {plan.section ? ` (${plan.section})` : ''} · {toBengaliNumber(plan.periodNo)}ম পিরিয়ড
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          {plan.date}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#0F1E3D] break-words">
                        {plan.subjectNameBn} — {plan.chapterTitleBn}
                      </h4>
                      <div className="text-[11px] text-slate-500">
                        শিক্ষক: <span className="font-semibold text-slate-700">{plan.teacherNameBn}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded border ${stMeta.cls}`}>
                        {stMeta.label}
                      </span>
                      {rvMeta && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${rvMeta.cls}`}>
                          {rvMeta.label}
                        </span>
                      )}
                    </div>
                  </div>

                  {plan.learningObjectiveBn && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <span className="font-bold text-slate-900">শিখনফল: </span>
                      {plan.learningObjectiveBn}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                    <div className="rounded-lg bg-teal-50 border border-teal-100 px-2 py-1 text-teal-900 font-semibold tabular-nums">
                      সূচনা: {toBengaliNumber(plan.warmupMinutes)} মি.
                    </div>
                    <div className="rounded-lg bg-indigo-50 border border-indigo-100 px-2 py-1 text-indigo-900 font-semibold tabular-nums">
                      মূল পাঠ: {toBengaliNumber(plan.instructionMinutes)} মি.
                    </div>
                    <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-1 text-emerald-900 font-semibold tabular-nums">
                      অনুশীলন: {toBengaliNumber(plan.practiceMinutes)} মি.
                    </div>
                    <div className="rounded-lg bg-amber-50 border border-amber-100 px-2 py-1 text-amber-900 font-semibold tabular-nums">
                      যাচাই: {toBengaliNumber(plan.assessmentMinutes)} মি.
                    </div>
                  </div>

                  {strategyNames.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {strategyNames.map((nm) => (
                        <span
                          key={nm}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900"
                        >
                          ✦ {nm}
                        </span>
                      ))}
                    </div>
                  )}

                  {plan.reflectionNoteBn && (
                    <div className="text-[11px] text-amber-950 bg-amber-50/70 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      <span className="font-bold">রিফ্লেকশন: </span>
                      {plan.reflectionNoteBn}
                    </div>
                  )}

                  {plan.mentorFeedbackBn && (
                    <div className="text-[11px] text-indigo-950 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5">
                      <span className="font-bold">
                        {plan.reviewedByNameBn || 'প্রিন্সিপাল'}-এর মন্তব্য:{' '}
                      </span>
                      {plan.mentorFeedbackBn}
                    </div>
                  )}

                  {/* Official Quick Mentor Feedback Drawer */}
                  {isOfficial && reviewingPlanId === plan.id && (
                    <div className="rounded-xl border border-indigo-300 bg-indigo-50/60 p-3 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['reviewed', 'পর্যালোচিত'],
                            ['exemplary', 'মডেল প্ল্যান ★'],
                            ['needs_followup', 'উন্নয়ন প্রয়োজন'],
                          ] as Array<[LessonPlanReviewStatus, string]>
                        ).map(([k, lbl]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setReviewStatus(k)}
                            className={`px-2 py-1 rounded border text-[10.5px] font-bold cursor-pointer ${
                              reviewStatus === k
                                ? 'bg-indigo-800 text-white border-indigo-800'
                                : 'bg-white text-indigo-900 border-indigo-200'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={reviewFeedback}
                        onChange={(e) => setReviewFeedback(e.target.value)}
                        placeholder="শিক্ষকের জন্য উৎসাহব্যঞ্জক মেন্টর মন্তব্য লিখুন..."
                        className={`${inputCls} resize-none`}
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReviewingPlanId(null)}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold cursor-pointer"
                        >
                          বাতিল
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onReviewPlan(plan.id, reviewStatus, reviewFeedback);
                            setReviewingPlanId(null);
                            setReviewFeedback('');
                          }}
                          className="px-3 py-1 rounded bg-indigo-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          মন্তব্য সংরক্ষণ
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(plan);
                          setMode('form');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        সম্পাদনা
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDuplicate(plan)}
                      className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      কপি
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPrintPlan(plan)}
                      className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-[11px] font-semibold text-indigo-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      A4 PDF
                    </button>
                    {isOfficial && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingPlanId(plan.id);
                          setReviewStatus(plan.reviewStatus || 'reviewed');
                          setReviewFeedback(plan.mentorFeedbackBn || '');
                        }}
                        className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-bold text-amber-950 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3" />
                        মন্তব্য
                      </button>
                    )}
                  </div>
                  {isOwn && (
                    <button
                      type="button"
                      onClick={() => void onDeletePlan(plan.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="মুছে ফেলুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Printable A4 Lesson Plan PDF Preview Modal */}
      {previewPrintPlan && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => setPreviewPrintPlan(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-[#0F1E3D] text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-300" />
                <span>A4 লেসন প্ল্যান প্রিন্ট ও PDF প্রিভিউ</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadPdf(previewPrintPlan)}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0F1E3D] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingPdf ? 'PDF হচ্ছে...' : 'PDF ডাউনলোড'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPrintPlan(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 bg-slate-100">
              <div
                ref={printSheetRef}
                className="bg-white mx-auto p-6 sm:p-8 border-2 border-[#091e42] text-slate-900 space-y-4"
                style={{ fontFamily: "'Hind Siliguri', 'Kalpurush', sans-serif" }}
              >
                <div className="flex items-center gap-3 pb-3 border-b-2 border-[#091e42]">
                  <SchoolLogo customLogoUrl={schoolLogoUrl} size={52} />
                  <div className="flex-1 text-center pr-12">
                    <div className="text-xl font-bold text-[#091e42]">{schoolName}</div>
                    <div className="text-xs font-bold tracking-wide text-amber-800 uppercase">
                      দৈনিক লেসন প্ল্যান ও ক্লাসরুম প্রয়োগ ছক
                    </div>
                  </div>
                </div>

                <table className="w-full border-collapse text-xs border border-slate-300">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50 w-1/4 border-r border-slate-300">শিক্ষকের নাম</td>
                      <td className="p-2 w-1/4 border-r border-slate-300">{previewPrintPlan.teacherNameBn}</td>
                      <td className="p-2 font-bold bg-slate-50 w-1/4 border-r border-slate-300">তারিখ</td>
                      <td className="p-2 w-1/4">{previewPrintPlan.date}</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50 border-r border-slate-300">শ্রেণি ও শাখা</td>
                      <td className="p-2 border-r border-slate-300">
                        {previewPrintPlan.classNameBn} {previewPrintPlan.section ? `(${previewPrintPlan.section})` : ''}
                      </td>
                      <td className="p-2 font-bold bg-slate-50 border-r border-slate-300">পিরিয়ড ও সময়</td>
                      <td className="p-2">
                        {toBengaliNumber(previewPrintPlan.periodNo)}ম · {toBengaliNumber(previewPrintPlan.durationMinutes)} মি.
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-2 font-bold bg-slate-50 border-r border-slate-300">বিষয় ও অধ্যায়</td>
                      <td colSpan={3} className="p-2 font-bold text-[#091e42]">
                        {previewPrintPlan.subjectNameBn} — {previewPrintPlan.chapterTitleBn}
                      </td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold bg-slate-50 border-r border-slate-300">শিখনফল</td>
                      <td colSpan={3} className="p-2">{previewPrintPlan.learningObjectiveBn || '—'}</td>
                    </tr>
                  </tbody>
                </table>

                <table className="w-full border-collapse text-xs border border-slate-300">
                  <thead>
                    <tr className="bg-[#091e42] text-white">
                      <th className="p-2 text-left border-r border-white/20 w-1/4">পাঠের ধাপ</th>
                      <th className="p-2 text-center border-r border-white/20 w-20">সময়</th>
                      <th className="p-2 text-left">কার্যক্রম ও উপস্থাপন কৌশল</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['১) সূচনা ও আগ্রহ সৃষ্টি', previewPrintPlan.warmupMinutes, previewPrintPlan.warmupPlanBn],
                      ['২) মূল পাঠদান ও ব্যাখ্যা', previewPrintPlan.instructionMinutes, previewPrintPlan.instructionPlanBn],
                      ['৩) অনুশীলন ও অংশগ্রহণ', previewPrintPlan.practiceMinutes, previewPrintPlan.practicePlanBn],
                      ['৪) যাচাই ও সমাপ্তি', previewPrintPlan.assessmentMinutes, previewPrintPlan.assessmentPlanBn],
                    ].map(([label, mins, body], idx) => (
                      <tr key={idx} className="border-b border-slate-300">
                        <td className="p-2 font-bold bg-slate-50 border-r border-slate-300">{label}</td>
                        <td className="p-2 text-center font-bold border-r border-slate-300">
                          {toBengaliNumber(mins)} মি.
                        </td>
                        <td className="p-2 leading-relaxed">{body || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 border border-slate-300 bg-slate-50">
                    <div className="font-bold text-slate-800 mb-1">উপকরণ ও ক্লাসরুম কৌশল:</div>
                    <div>
                      {[
                        ...previewPrintPlan.materials,
                        ...previewPrintPlan.attachedStrategyIds
                          .map((id) => CLASSROOM_TECHNIQUES.find((t) => t.id === id)?.titleBn)
                          .filter(Boolean),
                      ].join(', ') || '—'}
                    </div>
                  </div>
                  <div className="p-2.5 border border-slate-300 bg-slate-50">
                    <div className="font-bold text-slate-800 mb-1">বাড়ির কাজ ও সহায়তা নোট:</div>
                    <div>{previewPrintPlan.homeworkBn || '—'}</div>
                    {previewPrintPlan.supportNoteBn && (
                      <div className="mt-1 text-slate-600">{previewPrintPlan.supportNoteBn}</div>
                    )}
                  </div>
                </div>

                {previewPrintPlan.reflectionNoteBn && (
                  <div className="p-2.5 border border-amber-300 bg-amber-50 text-xs">
                    <span className="font-bold">ক্লাস-পরবর্তী আত্ম-মূল্যায়ন: </span>
                    {previewPrintPlan.reflectionNoteBn}
                  </div>
                )}

                {previewPrintPlan.mentorFeedbackBn && (
                  <div className="p-2.5 border border-indigo-300 bg-indigo-50 text-xs">
                    <span className="font-bold">প্রিন্সিপাল / মেন্টর মন্তব্য: </span>
                    {previewPrintPlan.mentorFeedbackBn}
                  </div>
                )}

                <div className="pt-10 flex items-end justify-between text-xs font-semibold text-slate-800">
                  <div className="text-center w-44 border-t border-slate-600 pt-1">
                    {previewPrintPlan.teacherNameBn}
                    <div className="text-[10px] font-normal text-slate-500">সংশ্লিষ্ট শিক্ষক</div>
                  </div>
                  <div className="text-center w-44 border-t border-slate-600 pt-1">
                    প্রিন্সিপালের স্বাক্ষর
                    <div className="text-[10px] font-normal text-slate-500 flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                      <span>পর্যালোচনা ও অনুমোদন</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

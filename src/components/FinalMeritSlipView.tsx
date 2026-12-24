import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  MessageSquare,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  User,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { FinalMeritSlipCard } from './FinalMeritSlipCard';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import {
  COMMON_TEACHER_REMARKS_BN,
  buildFinalMeritSlipId,
  computeClassFinalMeritSummaries,
  formatSlipMarkDisplay,
  getNextClassLabelBn,
  parseOptionalNumericInput,
} from '../utils/finalMeritSlip';
import { exportElementToPDF } from '../utils/pdfExport';
import { evaluateFinalMeritApprovalForPrint } from '../utils/markApproval';
import { ResultReviewCommentsPanel } from './ResultReviewCommentsPanel';

interface FinalMeritSlipViewProps {
  isPrincipal?: boolean;
  readOnly?: boolean;
  reviewerNameBn?: string;
  reviewerRole?: string;
  reviewerDesignationBn?: string;
}

export const FinalMeritSlipView: React.FC<FinalMeritSlipViewProps> = ({
  isPrincipal = false,
  readOnly = false,
  reviewerNameBn,
  reviewerRole,
  reviewerDesignationBn,
}) => {
  const {
    schoolInfo,
    staffAccounts,
    classes,
    examTerms,
    examRecords,
    markEntrySubmissions,
    selectedYear,
    setSelectedYear,
    selectedClassId,
    setSelectedClassId,
    selectedSection,
    setSelectedSection,
    students,
    finalMeritSlips,
    getCalculatedResultsForClass,
    saveFinalMeritSlip,
    bulkToggleGuardianCommentForClass,
    updateStudentPhoto,
  } = useSchool();

  const currentClass = classes.find((c) => c.id === selectedClassId) || classes[0];

  const summaries = useMemo(
    () =>
      computeClassFinalMeritSummaries({
        students,
        classId: selectedClassId,
        section: selectedSection,
        academicYear: selectedYear,
        classes,
        finalMeritSlips,
        getCalculatedResultsForClass,
      }),
    [
      students,
      selectedClassId,
      selectedSection,
      selectedYear,
      classes,
      finalMeritSlips,
      getCalculatedResultsForClass,
    ]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [rollQuickInput, setRollQuickInput] = useState<string>('');

  // Editable draft fields for currently selected individual student
  const [sem1Draft, setSem1Draft] = useState<string>('');
  const [sem2Draft, setSem2Draft] = useState<string>('');
  const [sem3Draft, setSem3Draft] = useState<string>('');
  const [meritDraft, setMeritDraft] = useState<string>('');
  const [nextClassDraft, setNextClassDraft] = useState<string>('');
  const [nextRollDraft, setNextRollDraft] = useState<string>('');
  const [teacherCommentDraft, setTeacherCommentDraft] = useState<string>('');
  const [guardianEnabledDraft, setGuardianEnabledDraft] = useState<boolean>(false);
  const [issueDateDraft, setIssueDateDraft] = useState<string>('');

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isBulkToggling, setIsBulkToggling] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Sync active student when class/section/year changes
  useEffect(() => {
    if (summaries.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!selectedStudentId || !summaries.some((s) => s.student.id === selectedStudentId)) {
      setSelectedStudentId(summaries[0].student.id);
    }
  }, [summaries, selectedStudentId]);

  const activeIndex = useMemo(() => {
    if (summaries.length === 0) return -1;
    const idx = summaries.findIndex((s) => s.student.id === selectedStudentId);
    return idx >= 0 ? idx : 0;
  }, [summaries, selectedStudentId]);

  const activeSummary = activeIndex >= 0 ? summaries[activeIndex] : null;
  const activeSlipKey = activeSummary
    ? buildFinalMeritSlipId(activeSummary.student.id, selectedYear)
    : '';
  const activeSavedSlip = activeSlipKey ? finalMeritSlips[activeSlipKey] : undefined;

  // Populate draft state when active student or saved record changes
  useEffect(() => {
    if (!activeSummary) return;
    const slip = activeSavedSlip;
    setSem1Draft(
      slip?.sem1TotalOverride !== undefined && slip?.sem1TotalOverride !== null
        ? String(slip.sem1TotalOverride)
        : ''
    );
    setSem2Draft(
      slip?.sem2TotalOverride !== undefined && slip?.sem2TotalOverride !== null
        ? String(slip.sem2TotalOverride)
        : ''
    );
    setSem3Draft(
      slip?.sem3TotalOverride !== undefined && slip?.sem3TotalOverride !== null
        ? String(slip.sem3TotalOverride)
        : ''
    );
    setMeritDraft(slip?.meritPositionOverride || '');
    setNextClassDraft(slip?.nextClassNameBn || '');
    setNextRollDraft(slip?.nextRollOverride || '');
    setTeacherCommentDraft(
      slip?.teacherComment !== undefined ? slip.teacherComment : activeSummary.teacherComment
    );
    setGuardianEnabledDraft(Boolean(slip?.guardianCommentEnabled));
    setIssueDateDraft(slip?.issueDateBn || '');
  }, [activeSummary?.student.id, activeSavedSlip]);

  // Live preview merging unsaved editor changes right onto the printable card
  const livePreviewSummary = useMemo(() => {
    if (!activeSummary) return null;
    const parsedSem1 = parseOptionalNumericInput(sem1Draft);
    const parsedSem2 = parseOptionalNumericInput(sem2Draft);
    const parsedSem3 = parseOptionalNumericInput(sem3Draft);

    const sem1Value = sem1Draft.trim() !== '' && parsedSem1 !== null ? parsedSem1 : activeSummary.sem1Auto;
    const sem2Value = sem2Draft.trim() !== '' && parsedSem2 !== null ? parsedSem2 : activeSummary.sem2Auto;
    const sem3Value = sem3Draft.trim() !== '' && parsedSem3 !== null ? parsedSem3 : activeSummary.sem3Auto;

    const hasAnySem = sem1Value !== null || sem2Value !== null || sem3Value !== null;
    const grandTotal = hasAnySem
      ? Math.round(((sem1Value ?? 0) + (sem2Value ?? 0) + (sem3Value ?? 0)) * 100) / 100
      : null;

    const defaultNextClass = getNextClassLabelBn(selectedClassId, classes);

    return {
      ...activeSummary,
      sem1Value,
      sem2Value,
      sem3Value,
      grandTotal,
      meritPositionDisplay: meritDraft.trim() || activeSummary.autoMeritPositionBn,
      nextClassDisplay: nextClassDraft.trim() || defaultNextClass,
      nextRollDisplay: nextRollDraft.trim() || activeSummary.autoNextRollBn || '-',
      teacherComment: teacherCommentDraft,
      guardianCommentEnabled: guardianEnabledDraft,
      guardianComment: activeSummary.guardianComment,
    };
  }, [
    activeSummary,
    sem1Draft,
    sem2Draft,
    sem3Draft,
    meritDraft,
    nextClassDraft,
    nextRollDraft,
    teacherCommentDraft,
    guardianEnabledDraft,
    selectedClassId,
    classes,
  ]);

  const classGuardianEnabledCount = useMemo(
    () => summaries.filter((s) => s.guardianCommentEnabled).length,
    [summaries]
  );

  const showNotice = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleRollQuickJump = (val: string) => {
    setRollQuickInput(val);
    const normalized = val
      .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d).toString())
      .trim();
    if (!normalized) return;
    const match = summaries.find((s) => {
      const stuRoll = String(s.student.roll || '')
        .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d).toString())
        .trim();
      return stuRoll === normalized || Number(stuRoll) === Number(normalized);
    });
    if (match) {
      setSelectedStudentId(match.student.id);
    }
  };

  const handleSaveCurrent = async (overrideGuardianEnabled?: boolean) => {
    if (!activeSummary) return;
    setIsSaving(true);
    try {
      const nextEnabled =
        overrideGuardianEnabled !== undefined ? overrideGuardianEnabled : guardianEnabledDraft;
      await saveFinalMeritSlip({
        studentId: activeSummary.student.id,
        classId: selectedClassId,
        section: activeSummary.student.section || selectedSection || '',
        academicYear: selectedYear,
        sem1TotalOverride: sem1Draft.trim() === '' ? null : parseOptionalNumericInput(sem1Draft),
        sem2TotalOverride: sem2Draft.trim() === '' ? null : parseOptionalNumericInput(sem2Draft),
        sem3TotalOverride: sem3Draft.trim() === '' ? null : parseOptionalNumericInput(sem3Draft),
        meritPositionOverride: meritDraft.trim(),
        nextClassNameBn: nextClassDraft.trim(),
        nextRollOverride: nextRollDraft.trim(),
        teacherComment: teacherCommentDraft,
        guardianCommentEnabled: nextEnabled,
        issueDateBn: issueDateDraft.trim(),
      });
      if (overrideGuardianEnabled !== undefined) {
        setGuardianEnabledDraft(overrideGuardianEnabled);
      }
      showNotice(
        true,
        `${activeSummary.student.nameBn} (রোল ${toBengaliRoll(activeSummary.student.roll)})-এর চূড়ান্ত মেধাক্রম পত্র সংরক্ষিত ও সিঙ্ক হয়েছে।`
      );
    } catch {
      showNotice(false, 'তথ্য সংরক্ষণে ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleGuardianActive = async () => {
    const nextVal = !guardianEnabledDraft;
    setGuardianEnabledDraft(nextVal);
    await handleSaveCurrent(nextVal);
  };

  const handleBulkToggleGuardian = async (enableAll: boolean) => {
    if (summaries.length === 0) return;
    setIsBulkToggling(true);
    try {
      const count = await bulkToggleGuardianCommentForClass({
        classId: selectedClassId,
        section: selectedSection,
        academicYear: selectedYear,
        enabled: enableAll,
      });
      setGuardianEnabledDraft(enableAll);
      showNotice(
        true,
        enableAll
          ? `${currentClass?.nameBn}-এর ${toBengaliNumber(count)} জন শিক্ষার্থীর পোর্টালে অভিভাবকের মন্তব্য সক্রিয় করা হয়েছে।`
          : `${currentClass?.nameBn}-এর ${toBengaliNumber(count)} জন শিক্ষার্থীর পোর্টালে অভিভাবকের মন্তব্য বন্ধ করা হয়েছে।`
      );
    } catch {
      showNotice(false, 'পুরো শ্রেণির অনুমতি পরিবর্তনে ত্রুটি হয়েছে।');
    } finally {
      setIsBulkToggling(false);
    }
  };

  const handleResetOverrides = () => {
    setSem1Draft('');
    setSem2Draft('');
    setSem3Draft('');
    setMeritDraft('');
    setNextClassDraft('');
    setNextRollDraft('');
  };

  const approvalSummary = useMemo(
    () =>
      evaluateFinalMeritApprovalForPrint({
        classes,
        students,
        examTerms,
        examRecords,
        markEntrySubmissions,
        academicYear: selectedYear,
        classId: selectedClassId,
        section: selectedSection,
      }),
    [
      classes,
      students,
      examTerms,
      examRecords,
      markEntrySubmissions,
      selectedYear,
      selectedClassId,
      selectedSection,
    ]
  );

  const canPrintOrDownload = true;

  const handleDownloadPdf = async () => {
    if (!livePreviewSummary || !canPrintOrDownload) return;
    const el = document.getElementById(`final-merit-slip-card-${livePreviewSummary.student.id}`);
    if (!el) return;
    setIsExportingPdf(true);
    try {
      await exportElementToPDF(el, {
        fileName: `চূড়ান্ত_মেধাক্রম_পত্র_${livePreviewSummary.student.nameBn}_রোল_${livePreviewSummary.student.roll}.pdf`,
        quality: 2.5,
        orientation: 'portrait',
        format: 'a4',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePhotoUpload = async (studentId: string, base64: string) => {
    const res = await updateStudentPhoto(studentId, 'student', base64);
    showNotice(res.ok, res.message);
  };

  return (
    <div className="space-y-6">
      {/* Control Panel & Individual Editor (Hidden in Print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-900 text-amber-300 shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                চূড়ান্ত মেধাক্রম ও প্রমোশন পত্র (একক শিক্ষার্থী ভিত্তিক)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                শ্রেণি ও রোল নির্বাচন করলেই ৩টি সেমিস্টারের নম্বর, সর্বমোট, মেধাক্রম ও প্রমোশন তথ্যসহ দৃষ্টিনন্দন প্রিন্টযোগ্য পত্র তৈরি হবে।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                onClick={() => void handleSaveCurrent()}
                disabled={isSaving || !activeSummary}
                className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-1.5" />
                )}
                তথ্য সংরক্ষণ ও সিঙ্ক করুন
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf || !livePreviewSummary}
              className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold shadow-xs transition bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
              title="পিডিএফ ডাউনলোড"
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-1.5" />
              )}
              পিডিএফ ডাউনলোড
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!livePreviewSummary}
              className="inline-flex items-center px-4 py-2 rounded-lg text-xs font-bold shadow-xs transition bg-slate-900 hover:bg-black text-white disabled:opacity-50 cursor-pointer"
              title="প্রিন্ট করুন"
            >
              <Printer className="w-4 h-4 mr-1.5" />
              প্রিন্ট করুন
            </button>
          </div>
        </div>

        {readOnly && (
          <div className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-950 flex items-center gap-2">
            <Eye className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              শুধুমাত্র দেখুন (View-Only): অফিস পিসিতে সংরক্ষিত মেধাক্রম পত্র ও নম্বর এখানে দেখতে পারবেন; শিক্ষক আইডি থেকে সম্পাদনা বন্ধ রাখা হয়েছে।
            </span>
          </div>
        )}

        {/* Principal Verification Status Banner (Non-blocking — Print & PDF always unlocked) */}
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            approvalSummary.isApprovedForPrint
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-indigo-50 border-indigo-200 text-indigo-950'
          }`}
        >
          <div className="flex items-start gap-2">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                approvalSummary.isApprovedForPrint ? 'text-emerald-700' : 'text-indigo-700'
              }`}
            />
            <div>
              <div className="font-bold">
                {approvalSummary.isApprovedForPrint
                  ? 'অধ্যক্ষ মহোদয় কর্তৃক অনুমোদিত — সরাসরি প্রিন্ট ও পিডিএফ ডাউনলোড সচল'
                  : isPrincipal
                  ? 'সরাসরি প্রিন্ট ও পিডিএফ ডাউনলোড সচল রয়েছে (অধ্যক্ষ পর্যবেক্ষণ)'
                  : 'সরাসরি প্রিন্ট ও পিডিএফ ডাউনলোড সচল রয়েছে'}
              </div>
              <div className="mt-0.5">
                {approvalSummary.isApprovedForPrint
                  ? approvalSummary.statusMessageBn
                  : 'অনুমোদন ছাড়াই এখন সরাসরি প্রিন্ট ও পিডিএফ ডাউনলোড করতে পারবেন।'}
              </div>
            </div>
          </div>
          <div className="text-[11px] font-bold tabular-nums shrink-0">
            অনুমোদিত বিষয়: {toBengaliNumber(approvalSummary.approvedCount)}
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Step 1: Class, Section, Academic Year & Individual Roll/Student Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">শিক্ষাবর্ষ</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
            >
              <option value="২০২৬">২০২৬ ইং</option>
              <option value="২০২৫">২০২৫ ইং</option>
              <option value="২০২৭">২০২৭ ইং</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">শ্রেণি নির্বাচন</label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.nameBn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">শাখা</label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
            >
              <option value="">সকল শাখা</option>
              <option value="ক">ক শাখা</option>
              <option value="খ">খ শাখা</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">রোল নম্বর দিয়ে খুঁজুন</label>
            <input
              type="text"
              value={rollQuickInput}
              onChange={(e) => handleRollQuickJump(e.target.value)}
              placeholder="যেমন: ১ বা 05"
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              একক শিক্ষার্থী (রোল ও নাম)
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  activeIndex > 0 && setSelectedStudentId(summaries[activeIndex - 1].student.id)
                }
                disabled={activeIndex <= 0}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="আগের শিক্ষার্থী"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={activeSummary?.student.id || ''}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setRollQuickInput('');
                }}
                className="w-full text-sm font-bold border border-indigo-300 rounded-lg px-2 py-1.5 bg-white text-indigo-950"
              >
                {summaries.length === 0 ? (
                  <option value="">কোনো শিক্ষার্থী পাওয়া যায়নি</option>
                ) : (
                  summaries.map((s) => (
                    <option key={s.student.id} value={s.student.id}>
                      রোল {toBengaliRoll(s.student.roll)} — {s.student.nameBn}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() =>
                  activeIndex >= 0 &&
                  activeIndex < summaries.length - 1 &&
                  setSelectedStudentId(summaries[activeIndex + 1].student.id)
                }
                disabled={activeIndex < 0 || activeIndex >= summaries.length - 1}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                title="পরের শিক্ষার্থী"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Step 2: Editable Inputs & Guardian Control for Selected Student */}
        {activeSummary && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 7 cols: Semester Totals, Merit Rank, Next Class & Roll Inputs */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <User className="w-4 h-4 text-indigo-700" />
                  <span>
                    {activeSummary.student.nameBn} (রোল {toBengaliRoll(activeSummary.student.roll)}) — নম্বর ও প্রমোশন ইনপুট
                  </span>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleResetOverrides}
                    className="inline-flex items-center text-[11px] font-bold text-slate-600 hover:text-indigo-700 cursor-pointer"
                    title="স্বয়ংক্রিয় হিসাবে ফিরে যান"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                    অটো হিসাবে ফিরুন
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ১ম সেমি মোট
                    <span className="ml-1 font-normal text-slate-500">
                      (অটো: {formatSlipMarkDisplay(activeSummary.sem1Auto)})
                    </span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={sem1Draft}
                    onChange={(e) => setSem1Draft(e.target.value)}
                    placeholder={
                      activeSummary.sem1Auto !== null ? String(activeSummary.sem1Auto) : 'নম্বর লিখুন'
                    }
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ২য় সেমি মোট
                    <span className="ml-1 font-normal text-slate-500">
                      (অটো: {formatSlipMarkDisplay(activeSummary.sem2Auto)})
                    </span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={sem2Draft}
                    onChange={(e) => setSem2Draft(e.target.value)}
                    placeholder={
                      activeSummary.sem2Auto !== null ? String(activeSummary.sem2Auto) : 'নম্বর লিখুন'
                    }
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ৩য় সেমি মোট
                    <span className="ml-1 font-normal text-slate-500">
                      (অটো: {formatSlipMarkDisplay(activeSummary.sem3Auto)})
                    </span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={sem3Draft}
                    onChange={(e) => setSem3Draft(e.target.value)}
                    placeholder={
                      activeSummary.sem3Auto !== null ? String(activeSummary.sem3Auto) : 'নম্বর লিখুন'
                    }
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div className="bg-indigo-50/70 border border-indigo-200 rounded-lg px-3 py-1.5 flex flex-col justify-center">
                  <span className="text-[11px] font-bold text-indigo-800">সর্বমোট (স্বয়ংক্রিয় যোগ)</span>
                  <span className="text-base font-extrabold text-indigo-950 tabular-nums">
                    {formatSlipMarkDisplay(livePreviewSummary?.grandTotal ?? null)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    মেধাক্রম ({activeSummary.autoMeritPositionBn})
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={meritDraft}
                    onChange={(e) => setMeritDraft(e.target.value)}
                    placeholder={`অটো: ${activeSummary.autoMeritPositionBn}`}
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    উত্তীর্ণ শ্রেণি
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={nextClassDraft}
                    onChange={(e) => setNextClassDraft(e.target.value)}
                    placeholder={getNextClassLabelBn(selectedClassId, classes)}
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    পরবর্তী রোল ({activeSummary.autoNextRollBn || '-'})
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={nextRollDraft}
                    onChange={(e) => setNextRollDraft(e.target.value)}
                    placeholder={`অটো: ${activeSummary.autoNextRollBn || 'রোল লিখুন'}`}
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    প্রদানের তারিখ (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={issueDateDraft}
                    onChange={(e) => setIssueDateDraft(e.target.value)}
                    placeholder="যেমন: ৩১ ডিসেম্বর ২০২৬"
                    className="w-full text-sm font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>
              </div>
            </div>

            {/* Right 5 cols: Teacher Remarks (Dropdown + Custom) & Guardian Comment Activation */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <MessageSquare className="w-4 h-4 text-emerald-700" />
                  <span>শিক্ষকের মন্তব্য ও অভিভাবক অনুমতি</span>
                </div>
              </div>

              {!readOnly && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    প্রস্তুতকৃত কমন মন্তব্য থেকে বাছাই করুন
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        setTeacherCommentDraft(e.target.value);
                      }
                    }}
                    className="w-full text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-slate-50"
                  >
                    <option value="">-- একটি কমন মন্তব্য নির্বাচন করুন --</option>
                    {COMMON_TEACHER_REMARKS_BN.map((remark, idx) => (
                      <option key={idx} value={remark}>
                        {remark}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {readOnly ? 'শিক্ষকের মন্তব্য' : 'অথবা শিক্ষকের নিজস্ব মন্তব্য লিখুন / সম্পাদনা করুন'}
                </label>
                <textarea
                  rows={2}
                  disabled={readOnly}
                  value={teacherCommentDraft}
                  onChange={(e) => setTeacherCommentDraft(e.target.value)}
                  placeholder="শিক্ষার্থীর সার্বিক অগ্রগতি ও পরামর্শ সম্পর্কে মন্তব্য লিখুন..."
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-700"
                />
              </div>

              {/* Guardian Comment Permission Control */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-700" />
                      <span>অভিভাবকের মন্তব্য ঘর (পোর্টালে)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      সক্রিয় করলে অভিভাবক তাঁর শিক্ষার্থী পোর্টাল থেকে মন্তব্য লিখতে পারবেন।
                    </p>
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => void handleToggleGuardianActive()}
                      disabled={isSaving}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                        guardianEnabledDraft
                          ? 'bg-emerald-700 border-emerald-800 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {guardianEnabledDraft ? (
                        <>
                          <ToggleRight className="w-4 h-4" />
                          <span>সক্রিয় আছে</span>
                        </>
                      ) : (
                        <>
                          <ToggleLeft className="w-4 h-4" />
                          <span>সক্রিয় করুন</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Whole-class quick activation buttons */}
                <div className="pt-2 border-t border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-700 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-500" />
                    পুরো শ্রেণি: {toBengaliNumber(classGuardianEnabledCount)}/{toBengaliNumber(summaries.length)} সক্রিয়
                  </span>
                  {!readOnly && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBulkToggling || summaries.length === 0}
                        onClick={() => void handleBulkToggleGuardian(true)}
                        className="px-2 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold cursor-pointer disabled:opacity-50"
                      >
                        সকলকে সক্রিয় করুন
                      </button>
                      <button
                        type="button"
                        disabled={isBulkToggling || summaries.length === 0}
                        onClick={() => void handleBulkToggleGuardian(false)}
                        className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold cursor-pointer disabled:opacity-50"
                      >
                        বন্ধ করুন
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Printable Transcript Preview */}
      <div className="printable-area">
        {livePreviewSummary ? (
          <FinalMeritSlipCard
            summary={livePreviewSummary}
            schoolInfo={schoolInfo}
            staffAccounts={staffAccounts}
            classNameTitle={currentClass?.nameBn || ''}
            academicYear={selectedYear}
            issueDateBn={issueDateDraft}
            isPrintMode={false}
            onDownloadPdf={handleDownloadPdf}
            isExportingPdf={isExportingPdf}
            onPhotoUpload={readOnly ? undefined : handlePhotoUpload}
          />
        ) : (
          <div className="no-print bg-white p-12 text-center rounded-2xl border border-slate-200 text-slate-500">
            এই শ্রেণি ও শিক্ষাবর্ষে কোনো শিক্ষার্থী পাওয়া যায়নি।
          </div>
        )}
      </div>

      {/* Teacher / Reviewer Correction Comment Box (no-print) */}
      <div className="no-print">
        <ResultReviewCommentsPanel
          mode="submit"
          scope="final_merit_slip"
          classId={selectedClassId}
          classNameBn={currentClass?.nameBn || ''}
          academicYear={selectedYear}
          studentId={livePreviewSummary?.student.id || ''}
          studentNameBn={livePreviewSummary?.student.nameBn || ''}
          roll={
            livePreviewSummary?.student.roll !== undefined && livePreviewSummary?.student.roll !== null
              ? String(livePreviewSummary.student.roll)
              : ''
          }
          authorNameBn={reviewerNameBn || (isPrincipal ? 'অধ্যক্ষ' : 'শিক্ষক')}
          authorRole={reviewerRole || (isPrincipal ? 'official' : 'employee')}
          authorDesignationBn={reviewerDesignationBn || (isPrincipal ? 'অধ্যক্ষ' : 'শিক্ষক')}
          title="চূড়ান্ত মেধাক্রম পত্র সম্পর্কে সংশোধনী মন্তব্য"
          subtitle="নম্বর, মেধাক্রম, নাম, রোল বা কোনো তথ্যে অসঙ্গতি দেখলে নিচে মন্তব্য লিখে পাঠান। ডেভেলপার তা দেখে সংশোধন করবেন।"
        />
      </div>
    </div>
  );
};

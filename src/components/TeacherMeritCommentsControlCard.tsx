import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  Loader2,
  MessageSquare,
  Printer,
  Save,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import {
  COMMON_TEACHER_REMARKS_BN,
  buildFinalMeritSlipId,
  computeClassFinalMeritSummaries,
  formatSlipMarkDisplay,
  parseOptionalNumericInput,
} from '../utils/finalMeritSlip';
import { isValidStaffImageRef } from '../utils/staffProfile';

interface TeacherMeritCommentsControlCardProps {
  assignedClassIds?: string[];
  staffDisplayName?: string;
  onNavigateToPrint?: () => void;
  readOnly?: boolean;
}

export const TeacherMeritCommentsControlCard: React.FC<TeacherMeritCommentsControlCardProps> = ({
  assignedClassIds = [],
  staffDisplayName,
  onNavigateToPrint,
  readOnly = false,
}) => {
  const {
    classes,
    students,
    selectedYear,
    finalMeritSlips,
    getCalculatedResultsForClass,
    saveFinalMeritSlip,
    bulkToggleGuardianCommentForClass,
  } = useSchool();

  const defaultClassId =
    (assignedClassIds.length > 0 && classes.find((c) => assignedClassIds.includes(c.id))?.id) ||
    classes[0]?.id ||
    '';

  const [classId, setClassId] = useState<string>(defaultClassId);
  const [section, setSection] = useState<string>('');
  const [studentId, setStudentId] = useState<string>('');
  const [teacherCommentDraft, setTeacherCommentDraft] = useState<string>('');
  const [sem1OverrideDraft, setSem1OverrideDraft] = useState<string>('');
  const [sem2OverrideDraft, setSem2OverrideDraft] = useState<string>('');
  const [guardianEnabledDraft, setGuardianEnabledDraft] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isBulkSaving, setIsBulkSaving] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!classId && defaultClassId) {
      setClassId(defaultClassId);
    }
  }, [classId, defaultClassId]);

  const summaries = useMemo(() => {
    if (!classId) return [];
    return computeClassFinalMeritSummaries({
      students,
      classId,
      section,
      academicYear: selectedYear,
      classes,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });
  }, [students, classId, section, selectedYear, classes, finalMeritSlips, getCalculatedResultsForClass]);

  useEffect(() => {
    if (summaries.length === 0) {
      setStudentId('');
      return;
    }
    if (!studentId || !summaries.some((s) => s.student.id === studentId)) {
      setStudentId(summaries[0].student.id);
    }
  }, [summaries, studentId]);

  const activeSummary = useMemo(
    () => summaries.find((s) => s.student.id === studentId) || summaries[0] || null,
    [summaries, studentId]
  );

  const activeSlipKey = activeSummary
    ? buildFinalMeritSlipId(activeSummary.student.id, selectedYear)
    : '';
  const activeSavedSlip = activeSlipKey ? finalMeritSlips[activeSlipKey] : undefined;

  useEffect(() => {
    if (!activeSummary) return;
    setTeacherCommentDraft(
      activeSavedSlip?.teacherComment !== undefined
        ? activeSavedSlip.teacherComment
        : activeSummary.teacherComment
    );
    setSem1OverrideDraft(
      activeSavedSlip?.sem1TotalOverride !== undefined && activeSavedSlip?.sem1TotalOverride !== null
        ? String(activeSavedSlip.sem1TotalOverride)
        : ''
    );
    setSem2OverrideDraft(
      activeSavedSlip?.sem2TotalOverride !== undefined && activeSavedSlip?.sem2TotalOverride !== null
        ? String(activeSavedSlip.sem2TotalOverride)
        : ''
    );
    setGuardianEnabledDraft(Boolean(activeSavedSlip?.guardianCommentEnabled));
  }, [activeSummary?.student.id, activeSavedSlip]);

  const enabledInClassCount = useMemo(
    () => summaries.filter((s) => s.guardianCommentEnabled).length,
    [summaries]
  );

  const selectedClassName = classes.find((c) => c.id === classId)?.nameBn || '';

  const showNotice = (ok: boolean, text: string) => {
    setStatusNote({ ok, text });
    setTimeout(() => {
      setStatusNote((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleSave = async (overrideGuardianEnabled?: boolean) => {
    if (readOnly || !activeSummary) return;
    setIsSaving(true);
    try {
      const nextEnabled =
        overrideGuardianEnabled !== undefined ? overrideGuardianEnabled : guardianEnabledDraft;
      await saveFinalMeritSlip({
        studentId: activeSummary.student.id,
        classId,
        section: activeSummary.student.section || section || '',
        academicYear: selectedYear,
        sem1TotalOverride:
          sem1OverrideDraft.trim() === '' ? null : parseOptionalNumericInput(sem1OverrideDraft),
        sem2TotalOverride:
          sem2OverrideDraft.trim() === '' ? null : parseOptionalNumericInput(sem2OverrideDraft),
        teacherComment: teacherCommentDraft,
        guardianCommentEnabled: nextEnabled,
        updatedBy: staffDisplayName,
      });
      if (overrideGuardianEnabled !== undefined) {
        setGuardianEnabledDraft(overrideGuardianEnabled);
      }
      showNotice(
        true,
        `${activeSummary.student.nameBn} (রোল ${toBengaliRoll(activeSummary.student.roll)})-এর মন্তব্য ও অভিভাবক অনুমতি সংরক্ষিত হয়েছে।`
      );
    } catch {
      showNotice(false, 'সংরক্ষণে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkToggle = async (enableAll: boolean) => {
    if (readOnly || !classId || summaries.length === 0) return;
    setIsBulkSaving(true);
    try {
      const count = await bulkToggleGuardianCommentForClass({
        classId,
        section,
        academicYear: selectedYear,
        enabled: enableAll,
        updatedBy: staffDisplayName,
      });
      setGuardianEnabledDraft(enableAll);
      showNotice(
        true,
        enableAll
          ? `${selectedClassName}-এর ${toBengaliNumber(count)} জন শিক্ষার্থীর অভিভাবকের মন্তব্য সক্রিয় করা হয়েছে।`
          : `${selectedClassName}-এর ${toBengaliNumber(count)} জন শিক্ষার্থীর অভিভাবকের মন্তব্য নিষ্ক্রিয় করা হয়েছে।`
      );
    } catch {
      showNotice(false, 'পুরো শ্রেণির অনুমতি পরিবর্তনে ত্রুটি হয়েছে।');
    } finally {
      setIsBulkSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-indigo-200 shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-900 text-amber-300 shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-serif font-bold text-slate-900">
              চূড়ান্ত মেধাক্রম — শিক্ষকের মন্তব্য ও অভিভাবকের মন্তব্য অনুমতি
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              শিক্ষার্থীর চূড়ান্ত মেধাক্রম পত্রে মন্তব্য লিখুন বা তালিকা থেকে বেছে নিন এবং অভিভাবক পোর্টালে মন্তব্য ঘর সক্রিয়/বন্ধ করুন।
            </p>
          </div>
        </div>

        {onNavigateToPrint && (
          <button
            type="button"
            onClick={onNavigateToPrint}
            className="inline-flex items-center px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold transition cursor-pointer shrink-0"
          >
            <Printer className="w-4 h-4 mr-1.5" />
            মেধাক্রম পত্র প্রিন্ট করুন →
          </button>
        )}
      </div>

      {readOnly && (
        <div className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-950 flex items-center gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>শুধুমাত্র দেখুন (View-Only): অফিস পিসি থেকে দেওয়া নম্বর, মেধাক্রম ও মন্তব্য এখানে দেখতে পারবেন; এখান থেকে এডিট বন্ধ রয়েছে।</span>
        </div>
      )}

      {statusNote && (
        <div
          className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            statusNote.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusNote.text}</span>
        </div>
      )}

      {/* Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শ্রেণি</label>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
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
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শাখা</label>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="">সকল শাখা</option>
            <option value="ক">ক শাখা</option>
            <option value="খ">খ শাখা</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শিক্ষার্থী (রোল অনুযায়ী)</label>
          <select
            value={activeSummary?.student.id || ''}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full text-sm font-bold border border-indigo-300 rounded-lg px-2.5 py-1.5 bg-white text-indigo-950"
          >
            {summaries.length === 0 ? (
              <option value="">কোনো শিক্ষার্থী নেই</option>
            ) : (
              summaries.map((s) => (
                <option key={s.student.id} value={s.student.id}>
                  রোল {toBengaliRoll(s.student.roll)} — {s.student.nameBn}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {activeSummary && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Summary & Guardian Activation Controls */}
          <div className="lg:col-span-5 space-y-3">
            <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <div>
                <div className="text-[10px] font-bold text-slate-600 mb-1">১ম সাময়িক মোট</div>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={readOnly}
                  value={sem1OverrideDraft}
                  onChange={(e) => setSem1OverrideDraft(e.target.value)}
                  placeholder={formatSlipMarkDisplay(activeSummary.sem1Auto)}
                  className="w-full text-center text-xs font-bold border border-slate-300 rounded px-1.5 py-1 bg-white tabular-nums disabled:bg-slate-100 disabled:text-slate-600"
                />
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-600 mb-1">২য় সাময়িক মোট</div>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={readOnly}
                  value={sem2OverrideDraft}
                  onChange={(e) => setSem2OverrideDraft(e.target.value)}
                  placeholder={formatSlipMarkDisplay(activeSummary.sem2Auto)}
                  className="w-full text-center text-xs font-bold border border-slate-300 rounded px-1.5 py-1 bg-white tabular-nums disabled:bg-slate-100 disabled:text-slate-600"
                />
              </div>
              <div>
                <div className="text-[10px] text-slate-500 mb-1">৩য় সেমি</div>
                <div className="text-xs font-bold text-slate-900 tabular-nums py-1">
                  {formatSlipMarkDisplay(activeSummary.sem3Value)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-indigo-700 font-bold mb-1">মেধাক্রম</div>
                <div className="text-xs font-extrabold text-indigo-950 py-1">
                  {activeSummary.meritPositionDisplay}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>অভিভাবকের মন্তব্য অনুমতি</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    চালু করলে অভিভাবক পোর্টালে মন্তব্য ঘর দৃশ্যমান হবে।
                  </p>
                </div>

                {!readOnly && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSave(!guardianEnabledDraft)}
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

              <div className="pt-2 border-t border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-700 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  শ্রেণিতে সক্রিয়: {toBengaliNumber(enabledInClassCount)}/{toBengaliNumber(summaries.length)}
                </span>
                {!readOnly && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBulkSaving}
                      onClick={() => void handleBulkToggle(true)}
                      className="px-2 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold cursor-pointer disabled:opacity-50"
                    >
                      পুরো শ্রেণি সক্রিয়
                    </button>
                    <button
                      type="button"
                      disabled={isBulkSaving}
                      onClick={() => void handleBulkToggle(false)}
                      className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold cursor-pointer disabled:opacity-50"
                    >
                      বন্ধ করুন
                    </button>
                  </div>
                )}
              </div>

              {(activeSummary.guardianComment ||
                isValidStaffImageRef(activeSummary.slip?.guardianSignatureUrl)) && (
                <div className="pt-2 border-t border-amber-200/80 text-xs text-slate-800 space-y-2">
                  {activeSummary.guardianComment && (
                    <div>
                      <span className="font-bold text-emerald-900">অভিভাবকের জমা দেওয়া মন্তব্য: </span>
                      <span>{activeSummary.guardianComment}</span>
                    </div>
                  )}
                  {isValidStaffImageRef(activeSummary.slip?.guardianSignatureUrl) && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-700">অভিভাবকের স্বাক্ষর:</span>
                      <img
                        src={activeSummary.slip!.guardianSignatureUrl!}
                        alt="অভিভাবকের স্বাক্ষর"
                        className="h-9 max-w-[140px] object-contain bg-white border border-slate-200 rounded px-1.5 py-0.5"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Curated Dropdown + Custom Teacher Comment */}
          <div className="lg:col-span-7 space-y-2.5 bg-slate-50/60 border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-700" />
                <span>শিক্ষকের মন্তব্য (ড্রপডাউন থেকে নির্বাচন করুন অথবা নিজে লিখুন)</span>
              </label>
            </div>

            {!readOnly && (
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setTeacherCommentDraft(e.target.value);
                }}
                className="w-full text-xs font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
              >
                <option value="">-- প্রস্তুতকৃত কমন মন্তব্য নির্বাচন করুন --</option>
                {COMMON_TEACHER_REMARKS_BN.map((remark, idx) => (
                  <option key={idx} value={remark}>
                    {remark}
                  </option>
                ))}
              </select>
            )}

            <textarea
              rows={3}
              disabled={readOnly}
              value={teacherCommentDraft}
              onChange={(e) => setTeacherCommentDraft(e.target.value)}
              placeholder={
                readOnly
                  ? 'অফিস পিসি থেকে সংরক্ষিত মন্তব্য এখানে দেখা যাবে...'
                  : 'এই শিক্ষার্থীর জন্য চূড়ান্ত মেধাক্রম পত্রে দেখানোর মন্তব্য টাইপ করুন...'
              }
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-700"
            />

            {!readOnly && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  শিক্ষকের মন্তব্য সংরক্ষণ করুন
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

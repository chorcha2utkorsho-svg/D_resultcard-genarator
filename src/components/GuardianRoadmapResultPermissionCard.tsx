import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { toBengaliNumber } from '../utils/bengali';

interface GuardianRoadmapResultPermissionCardProps {
  compact?: boolean;
}

export const GuardianRoadmapResultPermissionCard: React.FC<
  GuardianRoadmapResultPermissionCardProps
> = ({ compact = false }) => {
  const { schoolInfo, examTerms, updateGuardianRoadmapResultPermission } = useSchool();

  const [enabled, setEnabled] = useState<boolean>(
    Boolean(schoolInfo.guardianRoadmapResultsEnabled)
  );
  const [allowedIds, setAllowedIds] = useState<string[]>(
    Array.isArray(schoolInfo.guardianRoadmapAllowedExamIds)
      ? schoolInfo.guardianRoadmapAllowedExamIds
      : []
  );
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setEnabled(Boolean(schoolInfo.guardianRoadmapResultsEnabled));
    setAllowedIds(
      Array.isArray(schoolInfo.guardianRoadmapAllowedExamIds)
        ? schoolInfo.guardianRoadmapAllowedExamIds
        : []
    );
  }, [
    schoolInfo.guardianRoadmapResultsEnabled,
    schoolInfo.guardianRoadmapAllowedExamIds,
  ]);

  const allExamOptions = [
    ...examTerms.map((term) => ({
      id: term.id,
      label: term.nameBn,
      subtitle: 'সাময়িক / মূল্যায়ন পরীক্ষা',
    })),
    {
      id: 'final_merit',
      label: 'চূড়ান্ত মেধাক্রম ও প্রমোশন পত্র',
      subtitle: 'বার্ষিক ফলাফল, সমন্বিত জিপিএ ও শ্রেণি অবস্থান',
    },
  ];

  const toggleExamId = (id: string) => {
    setAllowedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    setAllowedIds(allExamOptions.map((o) => o.id));
  };

  const handleClearAll = () => {
    setAllowedIds([]);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await updateGuardianRoadmapResultPermission({
        enabled,
        allowedExamIds: allowedIds,
      });
      setFeedback({ ok: res.ok, text: res.message });
      setTimeout(() => setFeedback(null), 5500);
    } finally {
      setIsSaving(false);
    }
  };

  const hasUnsavedChanges =
    enabled !== Boolean(schoolInfo.guardianRoadmapResultsEnabled) ||
    JSON.stringify([...allowedIds].sort()) !==
      JSON.stringify(
        [...(schoolInfo.guardianRoadmapAllowedExamIds || [])].sort()
      );

  return (
    <section
      data-testid="guardian-roadmap-result-permission-card"
      className={`rounded-2xl border bg-white ${
        enabled ? 'border-emerald-300' : 'border-slate-200'
      } ${compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              enabled
                ? 'bg-emerald-700 text-white'
                : 'bg-[#0F1E3D] text-amber-300'
            }`}
          >
            {enabled ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold font-serif text-[#0F1E3D]">
                অভিভাবক রোডম্যাপে পরীক্ষার ফলাফল প্রদর্শনের অ্যাডমিন অনুমতি
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                  enabled
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                {enabled
                  ? `প্রকাশিত (${toBengaliNumber(allowedIds.length)}টি পরীক্ষা)`
                  : 'অ্যাডমিন অনুমোদনের আগ পর্যন্ত গোপন'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              “অনন্য মানুষ হিসেবে গড়ে তোলার রোডম্যাপ” ড্যাশবোর্ডে শিক্ষার্থীর কোন কোন পরীক্ষার নম্বর, জিপিএ ও চূড়ান্ত মেধাক্রম অভিভাবকরা দেখতে পাবেন তা এখান থেকে নিয়ন্ত্রণ করুন। অনুমতি বন্ধ থাকলে অভিভাবকের ড্যাশবোর্ডে কোনো ফলাফল দেখাবে না।
            </p>
            {schoolInfo.guardianRoadmapResultsUpdatedAt && (
              <p className="text-[11px] text-slate-500">
                সর্বশেষ আপডেট:{' '}
                <strong className="text-slate-700">
                  {schoolInfo.guardianRoadmapResultsUpdatedBy || 'প্রশাসন'}
                </strong>{' '}
                (
                {new Date(schoolInfo.guardianRoadmapResultsUpdatedAt).toLocaleString(
                  'bn-BD'
                )}
                )
              </p>
            )}
          </div>
        </div>

        {/* Master Switch */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEnabled((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
              enabled
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-800'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            {enabled ? (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>ফলাফল দৃশ্যমান: চালু</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>ফলাফল দৃশ্যমান: বন্ধ</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60 ${
              hasUnsavedChanges
                ? 'bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 shadow-xs'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" />
            )}
            <span>{isSaving ? 'সংরক্ষণ হচ্ছে...' : 'অনুমতি সংরক্ষণ করুন'}</span>
          </button>
        </div>
      </div>

      {/* Exam Selection Checkboxes */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-600" />
            অভিভাবকের রোডম্যাপে দেখানোর জন্য অনুমোদিত পরীক্ষা নির্বাচন করুন:
          </span>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <button
              type="button"
              onClick={handleSelectAll}
              className="text-indigo-700 hover:underline cursor-pointer"
            >
              সব নির্বাচন
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={handleClearAll}
              className="text-rose-700 hover:underline cursor-pointer"
            >
              সব বাতিল
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {allExamOptions.map((opt) => {
            const checked = allowedIds.includes(opt.id);
            return (
              <label
                key={opt.id}
                className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                  checked
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleExamId(opt.id)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="min-w-0">
                  <div className="font-bold leading-snug">{opt.label}</div>
                  {opt.subtitle && (
                    <div className="text-[10px] opacity-75 mt-0.5">{opt.subtitle}</div>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        {enabled && allowedIds.length === 0 && (
          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 font-medium">
            সতর্কতা: ফলাফল প্রদর্শন চালু করা হয়েছে, কিন্তু কোনো পরীক্ষা নির্বাচন করা হয়নি—অভিভাবকরা কোনো পরীক্ষার নম্বর দেখতে পাবেন না। অনুগ্রহ করে অন্তত একটি পরীক্ষা নির্বাচন করে সংরক্ষণ করুন।
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              feedback.ok ? 'text-emerald-700' : 'text-rose-700'
            }`}
          />
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
};

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, CheckCircle2, Download, Loader2, Megaphone, Printer, Trash2 } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { HonorCrestBasisMode, HonorCrestNoticePayload } from '../types';
import { toBengaliNumber } from '../utils/bengali';
import {
  HONOR_CREST_BASIS_LABELS,
  buildHonorCrestClassGroups,
} from '../utils/honorCrestNotice';
import { exportElementToPDF } from '../utils/pdfExport';
import { HonorCrestA4Sheet } from './HonorCrestA4Sheet';
import { triggerHonorCrestSinglePagePrint } from './HonorCrestNoticeBoardCard';

interface HonorCrestNoticeGeneratorProps {
  onBack?: () => void;
}

export const HonorCrestNoticeGenerator: React.FC<HonorCrestNoticeGeneratorProps> = ({
  onBack,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    selectedYear,
    setSelectedYear,
    finalMeritSlips,
    getCalculatedResultsForClass,
    publishHonorCrestNotice,
  } = useSchool();

  const existingNotice = schoolInfo.honorCrestNotice || null;

  const [basisMode, setBasisMode] = useState<HonorCrestBasisMode>(
    existingNotice?.basisMode || 'combined_3_terms'
  );
  const [noticeTitleBn, setNoticeTitleBn] = useState<string>(
    existingNotice?.noticeTitleBn ||
      `সম্মাননা ক্রেস্ট উপহার প্রাপক মেধাবী শিক্ষার্থীর চূড়ান্ত তালিকা — ${toBengaliNumber(selectedYear || '২০২৬')}`
  );
  const [ceremonyDateNoteBn, setCeremonyDateNoteBn] = useState<string>(
    existingNotice?.ceremonyDateNoteBn ||
      'পুরস্কার ও সম্মাননা ক্রেস্ট বিতরণ অনুষ্ঠান — বিদ্যালয় মিলনায়তন'
  );
  const [noticeBodyBn, setNoticeBodyBn] = useState<string>(
    existingNotice?.noticeBodyBn ||
      'বিদ্যালয়ের সম্মানিত অভিভাবক, শিক্ষক ও সকল শিক্ষার্থীর অবগতির জন্য জানানো যাচ্ছে যে, প্লে থেকে পঞ্চম শ্রেণি পর্যন্ত প্রতিটি শ্রেণিতে উত্তীর্ণ প্রথম ৫ জন এবং ষষ্ঠ থেকে অষ্টম শ্রেণি পর্যন্ত প্রতিটি শ্রেণিতে উত্তীর্ণ প্রথম ৩ জন মেধাবী শিক্ষার্থীকে বিদ্যালয়ের পক্ষ থেকে বিশেষ “সম্মাননা ক্রেস্ট” উপহার প্রদান করা হবে।'
  );
  const [isPublishing, setIsPublishing] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const computedGroups = useMemo(
    () =>
      buildHonorCrestClassGroups({
        classes,
        students,
        academicYear: selectedYear,
        basisMode,
        finalMeritSlips,
        getCalculatedResultsForClass,
      }),
    [classes, students, selectedYear, basisMode, finalMeritSlips, getCalculatedResultsForClass]
  );

  const totalRecipients = useMemo(
    () => computedGroups.reduce((acc, g) => acc + g.winners.length, 0),
    [computedGroups]
  );
  const playTo5Count = useMemo(
    () =>
      computedGroups
        .filter((g) => g.tier === 'play_to_5')
        .reduce((acc, g) => acc + g.winners.length, 0),
    [computedGroups]
  );
  const sixTo8Count = useMemo(
    () =>
      computedGroups
        .filter((g) => g.tier === 'six_to_eight')
        .reduce((acc, g) => acc + g.winners.length, 0),
    [computedGroups]
  );

  const previewNotice: HonorCrestNoticePayload = useMemo(
    () => ({
      id: `honor_crest_${selectedYear || '2026'}`,
      isPublished: true,
      academicYear: selectedYear || '২০২৬',
      basisMode,
      basisLabelBn: HONOR_CREST_BASIS_LABELS[basisMode],
      noticeTitleBn:
        noticeTitleBn.trim() ||
        `সম্মাননা ক্রেস্ট উপহার প্রাপক মেধাবী শিক্ষার্থীর তালিকা — ${toBengaliNumber(selectedYear || '২০২৬')}`,
      ceremonyDateNoteBn: ceremonyDateNoteBn.trim(),
      noticeBodyBn: noticeBodyBn.trim(),
      totalRecipients,
      groups: computedGroups,
      publishedAt: existingNotice?.publishedAt || new Date().toISOString(),
      publishedBy: existingNotice?.publishedBy || 'প্রশাসন',
    }),
    [
      selectedYear,
      basisMode,
      noticeTitleBn,
      ceremonyDateNoteBn,
      noticeBodyBn,
      totalRecipients,
      computedGroups,
      existingNotice?.publishedAt,
      existingNotice?.publishedBy,
    ]
  );

  const handlePublish = async () => {
    setIsPublishing(true);
    setFeedback(null);
    try {
      const res = await publishHonorCrestNotice({
        ...previewNotice,
        isPublished: true,
        publishedAt: new Date().toISOString(),
      });
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    setIsPublishing(true);
    setFeedback(null);
    try {
      const res = await publishHonorCrestNotice(null);
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setIsPublishing(false);
    }
  };

  const handlePrint = () => {
    setIsPrinting(true);
    triggerHonorCrestSinglePagePrint(() => setIsPrinting(false));
  };

  const handleDownloadPdf = async () => {
    const targetEl = document.getElementById('honor-crest-generator-print-sheet');
    if (!targetEl) return;
    setIsDownloadingPdf(true);
    try {
      await exportElementToPDF(targetEl, {
        fileName: `সম্মাননা_ক্রেস্ট_তালিকা_${selectedYear || '2026'}.pdf`,
        orientation: 'portrait',
        format: 'a4',
        margin: 5,
        quality: 2.2,
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Control Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span className="font-semibold text-[#0F1E3D]">সম্মাননা ক্রেস্ট জেনারেটর</span>
              <span aria-hidden="true">·</span>
              <span>
                {existingNotice?.isPublished
                  ? 'কমন ড্যাশবোর্ডে প্রকাশিত আছে'
                  : 'এখনো প্রকাশিত হয়নি'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D]">
              সম্মাননা ক্রেস্ট উপহার প্রাপক তালিকা ও নোটিশ বোর্ড প্রকাশনা
            </h2>
            <p className="text-xs text-slate-600">
              প্লে থেকে ৫ম শ্রেণি পর্যন্ত উত্তীর্ণ প্রথম ৫ জন এবং ৬ষ্ঠ থেকে ৮ম শ্রেণি পর্যন্ত উত্তীর্ণ প্রথম ৩ জন শিক্ষার্থীর স্বয়ংক্রিয় তালিকা ১ পাতার A4 নোটিশ হিসেবে তৈরি করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                ফিরে যান
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isDownloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-emerald-700" />
              )}
              <span>PDF ডাউনলোড</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting}
              className="px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5 text-amber-300" />
              <span>প্রিন্ট (১ পাতা A4)</span>
            </button>

            <button
              type="button"
              data-testid="publish-honor-crest-notice-btn"
              onClick={handlePublish}
              disabled={isPublishing}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isPublishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Megaphone className="w-3.5 h-3.5" />
              )}
              <span>
                {existingNotice?.isPublished
                  ? 'নোটিশ বোর্ড হালনাগাদ করুন'
                  : 'কমন ড্যাশবোর্ডে প্রকাশ করুন'}
              </span>
            </button>

            {existingNotice?.isPublished && (
              <button
                type="button"
                onClick={handleUnpublish}
                disabled={isPublishing}
                className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>সরিয়ে ফেলুন</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-slate-500">প্লে – ৫ম শ্রেণি (প্রথম ৫)</div>
            <div className="text-lg font-bold text-[#0F1E3D] mt-0.5">
              {toBengaliNumber(playTo5Count)} জন
            </div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-slate-500">৬ষ্ঠ – ৮ম শ্রেণি (প্রথম ৩)</div>
            <div className="text-lg font-bold text-[#0F1E3D] mt-0.5">
              {toBengaliNumber(sixTo8Count)} জন
            </div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-amber-50/50">
            <div className="text-slate-600">সর্বমোট ক্রেস্ট প্রাপক</div>
            <div className="text-lg font-bold text-amber-900 mt-0.5">
              {toBengaliNumber(totalRecipients)} জন
            </div>
          </div>
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
            <div className="text-slate-500">অন্তর্ভুক্ত শ্রেণিসমূহ</div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {toBengaliNumber(computedGroups.length)} টি শ্রেণি
            </div>
          </div>
        </div>

        {/* Configuration Fields */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">শিক্ষাবর্ষ</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
            >
              <option value="২০২৬">২০২৬</option>
              <option value="২০২৫">২০২৫</option>
              <option value="২০২৭">২০২৭</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              মেধাক্রম নির্ধারণ ভিত্তি
            </label>
            <select
              value={basisMode}
              onChange={(e) => setBasisMode(e.target.value as HonorCrestBasisMode)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
            >
              <option value="combined_3_terms">
                {HONOR_CREST_BASIS_LABELS.combined_3_terms} (সুপারিশকৃত)
              </option>
              <option value="term_annual">{HONOR_CREST_BASIS_LABELS.term_annual}</option>
              <option value="term_2">{HONOR_CREST_BASIS_LABELS.term_2}</option>
              <option value="term_1">{HONOR_CREST_BASIS_LABELS.term_1}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">নোটিশ শিরোনাম</label>
            <input
              type="text"
              value={noticeTitleBn}
              onChange={(e) => setNoticeTitleBn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              অনুষ্ঠান ও তারিখ নোট
            </label>
            <input
              type="text"
              value={ceremonyDateNoteBn}
              onChange={(e) => setCeremonyDateNoteBn(e.target.value)}
              placeholder="যেমন: ৩০ ডিসেম্বর ২০২৬, সকাল ১০টা"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              নোটিশের মূল বক্তব্য
            </label>
            <textarea
              rows={2}
              value={noticeBodyBn}
              onChange={(e) => setNoticeBodyBn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <Award className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Live Single-Page A4 Preview */}
      <div className="bg-slate-200/70 rounded-2xl p-3 sm:p-6 overflow-x-auto no-print">
        <div className="text-center text-xs font-medium text-slate-700 mb-3">
          লাইভ প্রিন্ট প্রিভিউ — পুরো তালিকাটি একটি A4 পেপারে প্রিন্ট হবে
        </div>
        <HonorCrestA4Sheet notice={previewNotice} schoolInfo={schoolInfo} />
      </div>

      {/* Isolated Single-Page A4 Print Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="honor-crest-print-portal hidden print:block" aria-hidden="true">
            <HonorCrestA4Sheet
              id="honor-crest-generator-print-sheet"
              notice={previewNotice}
              schoolInfo={schoolInfo}
            />
          </div>,
          document.body
        )}
    </div>
  );
};

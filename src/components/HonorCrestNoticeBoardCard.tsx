import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Download, Eye, Loader2, Printer, X } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { HonorCrestNoticePayload } from '../types';
import { toBengaliNumber } from '../utils/bengali';
import { buildDefaultHonorCrestNotice } from '../utils/honorCrestNotice';
import { exportElementToPDF } from '../utils/pdfExport';
import { HonorCrestA4Sheet } from './HonorCrestA4Sheet';

interface HonorCrestNoticeBoardCardProps {
  variant?: 'portal' | 'dashboard';
  noticeOverride?: HonorCrestNoticePayload | null;
  onOpenGenerator?: () => void;
}

export function triggerHonorCrestSinglePagePrint(onDone?: () => void): void {
  if (typeof window === 'undefined') return;
  document.body.classList.add('printing-honor-crest');
  const cleanup = () => {
    document.body.classList.remove('printing-honor-crest');
    window.removeEventListener('afterprint', cleanup);
    if (onDone) onDone();
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1200);
  }, 120);
}

export const HonorCrestNoticeBoardCard: React.FC<HonorCrestNoticeBoardCardProps> = ({
  variant = 'dashboard',
  noticeOverride,
  onOpenGenerator,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    selectedYear,
    finalMeritSlips,
    getCalculatedResultsForClass,
  } = useSchool();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const explicitNotice =
    noticeOverride !== undefined ? noticeOverride : schoolInfo.honorCrestNotice || null;

  const isExplicitlyUnpublished =
    explicitNotice !== null && explicitNotice.isPublished === false;

  const autoFallbackNotice = useMemo(() => {
    if (explicitNotice && explicitNotice.isPublished) return null;
    if (isExplicitlyUnpublished) return null;
    return buildDefaultHonorCrestNotice({
      classes,
      students,
      academicYear: selectedYear || '২০২৬',
      basisMode: 'combined_3_terms',
      finalMeritSlips,
      getCalculatedResultsForClass,
    });
  }, [
    explicitNotice,
    isExplicitlyUnpublished,
    classes,
    students,
    selectedYear,
    finalMeritSlips,
    getCalculatedResultsForClass,
  ]);

  const isAutoDraft = !(explicitNotice && explicitNotice.isPublished) && Boolean(autoFallbackNotice);
  const notice =
    explicitNotice && explicitNotice.isPublished ? explicitNotice : autoFallbackNotice;

  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen]);

  // Respect explicit unpublish action; otherwise render live notice board
  if (!notice) {
    if (!onOpenGenerator) return null;
    return (
      <section
        id="common-notice-board"
        className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>প্রাতিষ্ঠানিক নোটিশ বোর্ড</span>
            <span aria-hidden="true">·</span>
            <span>সম্মাননা ক্রেস্ট তালিকা</span>
          </div>
          <h3 className="text-base font-serif font-bold text-[#0F1E3D]">
            সম্মাননা ক্রেস্ট প্রাপক তালিকা বর্তমানে অপ্রকাশিত রয়েছে
          </h3>
          <p className="text-xs text-slate-600 max-w-2xl">
            প্লে থেকে ৫ম শ্রেণির উত্তীর্ণ প্রথম ৫ জন এবং ৬ষ্ঠ থেকে ১০ম শ্রেণির উত্তীর্ণ প্রথম ৩ জন শিক্ষার্থীর তালিকা পুনরায় প্রকাশ করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGenerator}
          className="px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition"
        >
          <Award className="w-4 h-4 text-amber-300" />
          <span>তালিকা তৈরি ও প্রকাশ করুন</span>
        </button>
      </section>
    );
  }

  const playTo5Count = notice.groups
    .filter((g) => g.tier === 'play_to_5')
    .reduce((sum, g) => sum + g.winners.length, 0);
  const sixTo8Count = notice.groups
    .filter((g) => g.tier === 'six_to_eight')
    .reduce((sum, g) => sum + g.winners.length, 0);

  const publishedDateBn = (() => {
    try {
      const d = notice.publishedAt ? new Date(notice.publishedAt) : new Date();
      return d.toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return toBengaliNumber(new Date().toISOString().slice(0, 10));
    }
  })();

  const handlePrint = () => {
    setIsPrinting(true);
    triggerHonorCrestSinglePagePrint(() => setIsPrinting(false));
  };

  const handleDownloadPdf = async () => {
    const targetEl = document.getElementById('honor-crest-portal-print-sheet');
    if (!targetEl) return;
    setIsDownloadingPdf(true);
    try {
      await exportElementToPDF(targetEl, {
        fileName: `সম্মাননা_ক্রেস্ট_তালিকা_${notice.academicYear || '2026'}.pdf`,
        orientation: 'portrait',
        format: 'a4',
        margin: 5,
        quality: 2.2,
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const isPortal = variant === 'portal';
  const surfaceClass = isPortal
    ? 'bg-white border-stone-200'
    : 'bg-white border-slate-200';

  return (
    <>
      <section
        id="common-notice-board"
        data-testid="honor-crest-notice-board-card"
        className={`${surfaceClass} rounded-2xl border p-5 sm:p-6 space-y-4`}
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-stone-200">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 tabular-nums">
              <span className="font-semibold text-amber-800">নোটিশ বোর্ড</span>
              <span aria-hidden="true">·</span>
              <span>শিক্ষাবর্ষ {toBengaliNumber(notice.academicYear)} ইং</span>
              <span aria-hidden="true">·</span>
              <span>{isAutoDraft ? 'স্বয়ংক্রিয় হালনাগাদ তালিকা' : `প্রকাশ: ${publishedDateBn}`}</span>
            </div>

            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] leading-snug text-balance">
              {notice.noticeTitleBn}
            </h2>

            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-3xl">
              {notice.noticeBodyBn}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition"
            >
              <Eye className="w-3.5 h-3.5 text-[#0F1E3D]" />
              <span>পূর্ণাঙ্গ তালিকা দেখুন</span>
            </button>

            <button
              type="button"
              data-testid="notice-board-print-btn"
              onClick={handlePrint}
              disabled={isPrinting}
              className="px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition disabled:opacity-60"
            >
              {isPrinting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>প্রিন্ট করুন (১ পাতা A4)</span>
            </button>

            {onOpenGenerator && (
              <button
                type="button"
                onClick={onOpenGenerator}
                className="px-3 py-2 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                {isAutoDraft ? 'সম্পাদনা ও প্রকাশ' : 'হালনাগাদ করুন'}
              </button>
            )}
          </div>
        </div>

        {/* Clean Unboxed Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-3 border-b border-stone-100 tabular-nums text-xs">
          <div>
            <div className="text-stone-500">প্লে – ৫ম শ্রেণি (প্রথম ৫ জন)</div>
            <div className="text-base font-bold text-[#0F1E3D] mt-0.5">
              {toBengaliNumber(playTo5Count)} জন শিক্ষার্থী
            </div>
          </div>
          <div>
            <div className="text-stone-500">৬ষ্ঠ – ১০ম শ্রেণি (প্রথম ৩ জন)</div>
            <div className="text-base font-bold text-[#0F1E3D] mt-0.5">
              {toBengaliNumber(sixTo8Count)} জন শিক্ষার্থী
            </div>
          </div>
          <div>
            <div className="text-stone-500">সর্বমোট সম্মাননা ক্রেস্ট প্রাপক</div>
            <div className="text-base font-bold text-amber-800 mt-0.5">
              {toBengaliNumber(notice.totalRecipients)} জন
            </div>
          </div>
        </div>

        {/* Clickable Compact Class Grid Preview (clicking any card opens full A4 preview & print) */}
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="w-full text-left grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 cursor-pointer group"
          title="সম্পূর্ণ তালিকা দেখতে ও A4 পেজে প্রিন্ট করতে ক্লিক করুন"
        >
          {notice.groups.map((grp) => (
            <div
              key={grp.classId}
              className="rounded-xl border border-stone-200 group-hover:border-[#0F1E3D]/35 bg-stone-50/50 p-3 transition flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-200">
                <span className="text-xs font-bold text-[#0F1E3D] truncate">{grp.classNameBn}</span>
                <span className="text-[11px] text-stone-500 whitespace-nowrap shrink-0 tabular-nums">
                  প্রথম {toBengaliNumber(grp.maxSlots)}
                </span>
              </div>

              {grp.winners.length === 0 ? (
                <div className="text-[11px] text-stone-500 py-1">ফলাফল অপেক্ষমাণ</div>
              ) : (
                <ul className="space-y-1 text-[11px] text-stone-800 tabular-nums">
                  {grp.winners.map((w) => (
                    <li
                      key={`${grp.classId}_${w.studentId}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        <strong className="text-[#0F1E3D] mr-1">{w.awardRankBn}.</strong>
                        {w.nameBn}
                      </span>
                      <span className="text-stone-500 whitespace-nowrap shrink-0">
                        {toBengaliNumber(w.obtainedTotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 pt-1">
          <span>
            মেধাক্রম ভিত্তি: {notice.basisLabelBn}
          </span>
          <span>তালিকায় ক্লিক করে এক পাতার A4 প্রিন্ট বা PDF ডাউনলোড করুন</span>
        </div>
      </section>

      {/* Full A4 Notice Preview Modal */}
      {isModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-xs flex flex-col p-3 sm:p-6 no-print"
            role="dialog"
            aria-modal="true"
            aria-label={notice.noticeTitleBn}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsModalOpen(false);
            }}
          >
            <div className="max-w-5xl w-full mx-auto bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] shadow-2xl">
              <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-serif font-bold text-[#0F1E3D] truncate">
                    {notice.noticeTitleBn}
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    ১টি A4 পেজে পুরো তালিকা সম্পূর্ণ প্রিন্ট উপযোগী · মোট {toBengaliNumber(notice.totalRecipients)} জন শিক্ষার্থী
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={isDownloadingPdf}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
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
                    className="px-4 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-300" />
                    <span>প্রিন্ট করুন (১ পাতা A4)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    aria-label="বন্ধ করুন"
                    className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-200/70">
                <HonorCrestA4Sheet notice={notice} schoolInfo={schoolInfo} />
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Dedicated Hidden Print Portal (isolated cleanly by body.printing-honor-crest) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="honor-crest-print-portal hidden print:block" aria-hidden="true">
            <HonorCrestA4Sheet
              id="honor-crest-portal-print-sheet"
              notice={notice}
              schoolInfo={schoolInfo}
            />
          </div>,
          document.body
        )}
    </>
  );
};

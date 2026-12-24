import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { CalculatedStudentResult, FinalMeritStudentSummary } from '../types';
import { SchoolLogo } from './SchoolLogo';
import {
  computeClassFinalMeritSummaries,
  computeCombinedAnnualAnalyticsForClass,
  formatSlipMarkDisplay,
} from '../utils/finalMeritSlip';
import { deduplicateStudentsList } from '../utils/studentDedupe';
import { formatGpa, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { exportMultipleElementsToPDF } from '../utils/pdfExport';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import { resolvePrincipalSignatureUrl } from '../utils/staffProfile';
import { normalizeAcademicYearKey } from '../utils/examRecordsMerge';
import { ResultReviewCommentsPanel } from './ResultReviewCommentsPanel';

interface NoticeBoardResultViewProps {
  onBack?: () => void;
  reviewerNameBn?: string;
  reviewerRole?: string;
  reviewerDesignationBn?: string;
}

interface NoticeBoardRowData {
  summary: FinalMeritStudentSummary;
  workingDays: number;
  attendanceDays: number;
  absenceDays: number;
  attendancePct: number | null;
  gpa: number | null;
  overallGrade: string;
  isPassed: boolean;
  hasAnyMarks: boolean;
  statusLabelBn: string;
}

const OFFICIAL_CREST_FALLBACK = '/assets/aistudio/sssqsqaq_9d0210ee.png';

function formatBengaliDateDisplay(iso?: string): string {
  const raw = iso || getDhakaTodayIso();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return toBengaliNumber(raw);
  return `${toBengaliNumber(m[3])}/${toBengaliNumber(m[2])}/${toBengaliNumber(m[1])}`;
}

export const NoticeBoardResultView: React.FC<NoticeBoardResultViewProps> = ({
  onBack,
  reviewerNameBn,
  reviewerRole,
  reviewerDesignationBn,
}) => {
  const {
    schoolInfo,
    staffAccounts,
    classes,
    students,
    examRecords,
    finalMeritSlips,
    selectedYear,
    setSelectedYear,
    selectedClassId,
    setSelectedClassId,
    selectedSection,
    setSelectedSection,
    getCalculatedResultsForClass,
  } = useSchool();

  const currentClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const activeClassId = currentClass?.id || selectedClassId;

  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [rowsPerPage, setRowsPerPage] = useState<number>(14);
  const [sortBy, setSortBy] = useState<'merit' | 'roll'>('merit');
  const [attendanceMode, setAttendanceMode] = useState<'latest' | 'sum_terms'>('latest');
  const [showPhotos, setShowPhotos] = useState<boolean>(false);
  const [showSignaturesEachPage, setShowSignaturesEachPage] = useState<boolean>(true);
  const [showStatusColumn, setShowStatusColumn] = useState<boolean>(true);
  const [noticeTitle, setNoticeTitle] = useState<string>('বার্ষিক চূড়ান্ত ফলাফল ও প্রমোশন তালিকা');
  const [publishDateText, setPublishDateText] = useState<string>(() => formatBengaliDateDisplay());
  const [footerNote, setFooterNote] = useState<string>(
    'অভিনন্দন! সকল উত্তীর্ণ শিক্ষার্থীকে পরবর্তী শ্রেণিতে যথাসময়ে ভর্তির ও উপস্থিতির জন্য অনুরোধ করা হলো।'
  );
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Adjust sensible default rows per page when switching orientation
  const handleOrientationChange = (next: 'landscape' | 'portrait') => {
    setOrientation(next);
    setRowsPerPage(next === 'landscape' ? 14 : 20);
  };

  // Deduplicated students for clean notice board output
  const cleanStudents = useMemo(
    () => deduplicateStudentsList(students, { examRecords, finalMeritSlips }).deduped,
    [students, examRecords, finalMeritSlips]
  );

  const sectionsForClass = useMemo(() => {
    const normYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
    const set = new Set<string>();
    cleanStudents.forEach((s) => {
      if (
        s.classId === activeClassId &&
        (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normYear) &&
        s.section?.trim()
      ) {
        set.add(s.section.trim());
      }
    });
    return Array.from(set).sort();
  }, [cleanStudents, activeClassId, selectedYear]);

  const yearOptions = useMemo(() => {
    const set = new Set<string>(['২০২৬', '২০২৫', '২০২৪']);
    cleanStudents.forEach((s) => {
      if (s.academicYear?.trim()) set.add(normalizeAcademicYearKey(s.academicYear));
    });
    if (selectedYear?.trim()) set.add(normalizeAcademicYearKey(selectedYear));
    return Array.from(set).filter(Boolean).sort().reverse();
  }, [cleanStudents, selectedYear]);

  // Combined summaries, analytics, and per-term attendance maps
  const { rows, classStats, combinedFullMarks, hasAnyTerm1, hasAnyTerm2, hasAnyTerm3 } = useMemo(() => {
    const summaries = computeClassFinalMeritSummaries({
      students: cleanStudents,
      classId: activeClassId,
      section: selectedSection,
      academicYear: selectedYear,
      classes,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });

    const analytics = computeCombinedAnnualAnalyticsForClass({
      students: cleanStudents,
      classId: activeClassId,
      section: selectedSection,
      academicYear: selectedYear,
      classes,
      finalMeritSlips,
      getCalculatedResultsForClass,
    });

    const analyticsById = new Map(analytics.items.map((a) => [a.student.id, a]));

    const t1List = getCalculatedResultsForClass(activeClassId, selectedSection, 'term_1', selectedYear);
    const t2List = getCalculatedResultsForClass(activeClassId, selectedSection, 'term_2', selectedYear);
    const t3List = getCalculatedResultsForClass(activeClassId, selectedSection, 'term_annual', selectedYear);

    const t1Map = new Map<string, CalculatedStudentResult>(t1List.map((r) => [r.student.id, r]));
    const t2Map = new Map<string, CalculatedStudentResult>(t2List.map((r) => [r.student.id, r]));
    const t3Map = new Map<string, CalculatedStudentResult>(t3List.map((r) => [r.student.id, r]));

    const builtRows: NoticeBoardRowData[] = summaries.map((summary) => {
      const sid = summary.student.id;
      const r1 = t1Map.get(sid);
      const r2 = t2Map.get(sid);
      const r3 = t3Map.get(sid);
      const an = analyticsById.get(sid);

      let workingDays = 0;
      let attendanceDays = 0;

      if (attendanceMode === 'sum_terms') {
        const terms = [r1, r2, r3];
        for (const tr of terms) {
          if (tr && tr.totalWorkingDays > 0) {
            workingDays += tr.totalWorkingDays;
            attendanceDays += tr.attendanceDays;
          }
        }
      } else {
        // Prefer Annual attendance, then 2nd term, then 1st term
        const chosen =
          (r3 && r3.totalWorkingDays > 0 && r3) ||
          (r2 && r2.totalWorkingDays > 0 && r2) ||
          (r1 && r1.totalWorkingDays > 0 && r1) ||
          null;
        if (chosen) {
          workingDays = chosen.totalWorkingDays;
          attendanceDays = chosen.attendanceDays;
        }
      }

      const absenceDays = Math.max(0, workingDays - attendanceDays);
      const attendancePct =
        workingDays > 0 ? Number(((attendanceDays / workingDays) * 100).toFixed(1)) : null;

      const hasAnyMarks = summary.grandTotal !== null;
      const isPassed = Boolean(hasAnyMarks && (an ? an.isPassed : true));
      const statusLabelBn = !hasAnyMarks
        ? 'অপেক্ষমান'
        : isPassed
        ? 'উত্তীর্ণ'
        : 'বিবেচনাধীন';

      return {
        summary,
        workingDays,
        attendanceDays,
        absenceDays,
        attendancePct,
        gpa: hasAnyMarks && an ? an.gpa : null,
        overallGrade: hasAnyMarks && an ? an.overallGrade : '-',
        isPassed,
        hasAnyMarks,
        statusLabelBn,
      };
    });

    const sortedRows = [...builtRows].sort((a, b) => {
      if (sortBy === 'roll') {
        return (Number(a.summary.student.roll) || 0) - (Number(b.summary.student.roll) || 0);
      }
      const aPos = a.summary.autoMeritPosition ?? 999999;
      const bPos = b.summary.autoMeritPosition ?? 999999;
      if (aPos !== bPos) return aPos - bPos;
      return (Number(a.summary.student.roll) || 0) - (Number(b.summary.student.roll) || 0);
    });

    const totalStudents = sortedRows.length;
    const passedCount = sortedRows.filter((r) => r.hasAnyMarks && r.isPassed).length;
    const evaluatedCount = sortedRows.filter((r) => r.hasAnyMarks).length;
    const highestTotal = sortedRows.reduce(
      (max, r) =>
        r.summary.grandTotal !== null && r.summary.grandTotal > max ? r.summary.grandTotal : max,
      0
    );
    const attRecorded = sortedRows.filter((r) => r.attendancePct !== null);
    const avgAttendancePct =
      attRecorded.length > 0
        ? Number(
            (
              attRecorded.reduce((acc, r) => acc + (r.attendancePct ?? 0), 0) /
              attRecorded.length
            ).toFixed(1)
          )
        : null;

    return {
      rows: sortedRows,
      classStats: {
        totalStudents,
        evaluatedCount,
        passedCount,
        highestTotal,
        avgAttendancePct,
      },
      combinedFullMarks: analytics.classCombinedFullMarks,
      hasAnyTerm1: analytics.hasAnyTerm1,
      hasAnyTerm2: analytics.hasAnyTerm2,
      hasAnyTerm3: analytics.hasAnyTerm3,
    };
  }, [
    cleanStudents,
    activeClassId,
    selectedSection,
    selectedYear,
    classes,
    finalMeritSlips,
    getCalculatedResultsForClass,
    attendanceMode,
    sortBy,
  ]);

  // Paginate cleanly across A4 pages
  const pages = useMemo(() => {
    const safePerPage = Math.max(6, Math.min(30, rowsPerPage));
    if (rows.length === 0) return [];
    const chunks: NoticeBoardRowData[][] = [];
    for (let i = 0; i < rows.length; i += safePerPage) {
      chunks.push(rows.slice(i, i + safePerPage));
    }
    return chunks;
  }, [rows, rowsPerPage]);

  const watermarkSrc = useMemo(() => {
    const custom = typeof schoolInfo.logoUrl === 'string' ? schoolInfo.logoUrl.trim() : '';
    return custom || OFFICIAL_CREST_FALLBACK;
  }, [schoolInfo.logoUrl]);

  const principalSigUrl = useMemo(
    () => resolvePrincipalSignatureUrl(staffAccounts, schoolInfo),
    [staffAccounts, schoolInfo]
  );

  // Clean up print class if component unmounts
  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-notice-board-result');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-notice-board-result');
    };
  }, []);

  const handlePrint = () => {
    if (pages.length === 0) return;
    document.body.classList.add('printing-notice-board-result');
    const cleanup = () => {
      document.body.classList.remove('printing-notice-board-result');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
    } catch (err) {
      console.error('Notice board print error:', err);
      cleanup();
      setPdfStatus('সরাসরি প্রিন্ট চালু হয়নি। অনুগ্রহ করে PDF ডাউনলোড করে প্রিন্ট করুন।');
      return;
    }
    setTimeout(cleanup, 3000);
  };

  const handleDownloadPdf = async () => {
    const els = pageRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    if (els.length === 0) return;
    setIsExportingPdf(true);
    setPdfStatus('PDF প্রস্তুত হচ্ছে...');
    try {
      const clsName = (currentClass?.nameBn || 'শ্রেণি').replace(/\s+/g, '_');
      const secPart = selectedSection ? `_${selectedSection}` : '';
      const fileName = `নোটিশ_বোর্ড_বার্ষিক_ফলাফল_${clsName}${secPart}_${selectedYear}.pdf`;
      await exportMultipleElementsToPDF(els, {
        fileName,
        orientation,
        format: 'a4',
        margin: 5,
        quality: 2.0,
        onProgress: (_cur, _tot, msg) => setPdfStatus(msg),
      });
      setPdfStatus(`ডাউনলোড সম্পন্ন: ${fileName}`);
      setTimeout(() => setPdfStatus(null), 4000);
    } catch (err) {
      console.error('Notice board PDF export failed:', err);
      setPdfStatus('PDF তৈরিতে সমস্যা হয়েছে। অনুগ্রহ করে প্রিন্ট বাটন থেকে Save as PDF করুন।');
      setTimeout(() => setPdfStatus(null), 5000);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const sectionLabelBn = selectedSection ? `${selectedSection} শাখা` : 'সকল শাখা';

  return (
    <div className="space-y-5">
      {/* Dynamic @page rule synced with selected A4 orientation */}
      <style>{`
        @media print {
          @page {
            size: A4 ${orientation};
            margin: 5mm;
          }
        }
      `}</style>

      {/* CONTROL PANEL (Hidden during print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#0F1E3D] text-amber-300 shrink-0">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                  নোটিশ বোর্ডে টানানোর বার্ষিক ফলাফল (A4 মাল্টি-পেজ)
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  {toBengaliNumber(pages.length)} পৃষ্ঠা A4
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                ১ম সাময়িক, ২য় সাময়িক ও বার্ষিক পরীক্ষার সম্মিলিত নম্বর, হাজিরা তথ্য, উত্তীর্ণ শ্রেণি ও নতুন রোলসহ বাইরে বোর্ডে ঝোলানোর উপযোগী ফরম্যাট।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                ফিরে যান
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf || pages.length === 0}
              className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-1.5" />
              )}
              সকল A4 PDF ডাউনলোড
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={pages.length === 0}
              className="inline-flex items-center px-4 py-2 rounded-lg text-xs font-bold bg-[#0F1E3D] hover:bg-slate-900 text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-4 h-4 mr-1.5 text-amber-300" />
              বোর্ডে প্রিন্ট করুন (A4)
            </button>
          </div>
        </div>

        {pdfStatus && (
          <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{pdfStatus}</span>
          </div>
        )}

        {/* Primary Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">শিক্ষাবর্ষ</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">শ্রেণি</label>
            <select
              value={activeClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedSection('');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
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
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="">সকল শাখা</option>
              {sectionsForClass.map((sec) => (
                <option key={sec} value={sec}>
                  {sec} শাখা
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">ক্রমানুসারে সাজান</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'merit' | 'roll')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="merit">মেধাক্রম অনুসারে (১ম, ২য়...)</option>
              <option value="roll">বর্তমান রোল অনুসারে</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">পেপার ওরিয়েন্টেশন</label>
            <select
              value={orientation}
              onChange={(e) => handleOrientationChange(e.target.value as 'landscape' | 'portrait')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
            >
              <option value="landscape">আড়াআড়ি (A4 Landscape)</option>
              <option value="portrait">লম্বালম্বি (A4 Portrait)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">প্রতি পাতায় শিক্ষার্থী</label>
            <select
              value={rowsPerPage}
              onChange={(e) => setRowsPerPage(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
            >
              {[10, 12, 14, 16, 18, 20, 22, 24].map((num) => (
                <option key={num} value={num}>
                  {toBengaliNumber(num)} জন / পৃষ্ঠা
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Customization & Attendance Source */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">বোর্ডের শিরোনাম</label>
            <input
              type="text"
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">হাজিরা হিসাবের ধরন</label>
            <select
              value={attendanceMode}
              onChange={(e) => setAttendanceMode(e.target.value as 'latest' | 'sum_terms')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            >
              <option value="latest">বার্ষিক / সর্বশেষ টার্মের হাজিরা</option>
              <option value="sum_terms">১ম + ২য় + বার্ষিক সম্মিলিত হাজিরা</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">প্রকাশের তারিখ</label>
            <input
              type="text"
              value={publishDateText}
              onChange={(e) => setPublishDateText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700">
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={showPhotos}
              onChange={(e) => setShowPhotos(e.target.checked)}
              className="rounded border-slate-300 text-indigo-700"
            />
            <span>শিক্ষার্থীর ছোট ছবি দেখান</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={showStatusColumn}
              onChange={(e) => setShowStatusColumn(e.target.checked)}
              className="rounded border-slate-300 text-indigo-700"
            />
            <span>ফলাফল স্ট্যাটাস কলাম দেখান</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={showSignaturesEachPage}
              onChange={(e) => setShowSignaturesEachPage(e.target.checked)}
              className="rounded border-slate-300 text-indigo-700"
            />
            <span>প্রতিটি A4 পাতায় স্বাক্ষর রাখুন</span>
          </label>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">নিচের নোটিশ / নির্দেশনা</label>
          <input
            type="text"
            value={footerNote}
            onChange={(e) => setFooterNote(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* PRINTABLE A4 PAGES */}
      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          <Users className="w-10 h-10 mx-auto mb-2 text-slate-300" />
          <p className="text-sm font-bold text-slate-700">এই শ্রেণি বা শিক্ষাবর্ষে কোনো শিক্ষার্থী পাওয়া যায়নি।</p>
          <p className="text-xs mt-1">অনুগ্রহ করে অন্য শ্রেণি, শাখা অথবা শিক্ষাবর্ষ নির্বাচন করুন।</p>
        </div>
      ) : (
        <div id="notice-board-result-print-area" className="space-y-6">
          {pages.map((pageRows, pageIdx) => {
            const isFirstPage = pageIdx === 0;
            const isLastPage = pageIdx === pages.length - 1;
            const showFooterSignatures = showSignaturesEachPage || isLastPage;

            return (
              <div
                key={`nb-page-${pageIdx}`}
                ref={(el) => {
                  pageRefs.current[pageIdx] = el;
                }}
                className={`notice-board-a4-page relative bg-white mx-auto shadow-md border-2 border-slate-900 text-slate-900 flex flex-col justify-between overflow-hidden print:overflow-visible print:min-h-0 print:shadow-none ${
                  orientation === 'landscape'
                    ? 'w-full max-w-[297mm] min-h-[196mm] p-4 sm:p-5'
                    : 'w-full max-w-[210mm] min-h-[282mm] p-4 sm:p-5'
                }`}
                style={{
                  boxSizing: 'border-box',
                  printColorAdjust: 'exact',
                  WebkitPrintColorAdjust: 'exact',
                }}
              >
                {/* Faint Centered Crest Watermark */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
                >
                  <img
                    src={watermarkSrc}
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{
                      width: orientation === 'landscape' ? '260px' : '220px',
                      height: orientation === 'landscape' ? '260px' : '220px',
                      objectFit: 'contain',
                      opacity: 0.06,
                    }}
                  />
                </div>

                {/* Inner Ornamental Double Border Content */}
                <div className="relative z-10 flex flex-col flex-1 border border-slate-400 p-3 sm:p-4">
                  {/* SCHOOL HEADER */}
                  <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-2.5 mb-2.5">
                    <div className="w-[60px] h-[60px] shrink-0 flex items-center justify-center">
                      <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={60} />
                    </div>

                    <div className="text-center flex-1 min-w-0">
                      <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#0F1E3D] leading-tight">
                        {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
                      </h1>
                      <p className="text-[11px] sm:text-xs text-slate-700 leading-snug mt-0.5">
                        {schoolInfo.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-slate-600 tabular-nums">
                        {schoolInfo.established || 'স্থাপিত: ২০১৮ ইং'} · মোবাইল: {toBengaliNumber(schoolInfo.phone || '01313159459')}
                        {schoolInfo.email ? ` · ${schoolInfo.email}` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div className="inline-block border border-slate-900 bg-slate-100 px-2.5 py-1 rounded text-[11px] font-bold text-slate-900 tabular-nums">
                        পৃষ্ঠা {toBengaliNumber(pageIdx + 1)} / {toBengaliNumber(pages.length)}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600 tabular-nums">
                        তারিখ: {publishDateText}
                      </div>
                    </div>
                  </div>

                  {/* TITLE BANNER */}
                  <div className="text-center mb-2.5">
                    <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#0F1E3D] text-white px-4 py-1.5 rounded-md">
                      <Award className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="text-sm sm:text-base font-serif font-bold tracking-wide">
                        {noticeTitle} — {selectedYear} ইং
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-bold text-slate-800">
                      <span>শ্রেণি: {currentClass?.nameBn || '-'}</span>
                      <span>•</span>
                      <span>শাখা: {sectionLabelBn}</span>
                      <span>•</span>
                      <span className="tabular-nums">
                        মোট শিক্ষার্থী: {toBengaliNumber(classStats.totalStudents)} জন
                      </span>
                      {combinedFullMarks > 0 && (
                        <>
                          <span>•</span>
                          <span className="tabular-nums">
                            সম্মিলিত পূর্ণমান: {toBengaliNumber(combinedFullMarks)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* PAGE 1 SUMMARY KPI STRIP */}
                  {isFirstPage && (
                    <div className="grid grid-cols-4 gap-2 mb-2.5 text-center tabular-nums">
                      <div className="border border-slate-400 bg-slate-50/90 rounded px-2 py-1">
                        <div className="text-[10px] text-slate-600 font-semibold">মোট শিক্ষার্থী</div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                          {toBengaliNumber(classStats.totalStudents)} জন
                        </div>
                      </div>
                      <div className="border border-emerald-400 bg-emerald-50/70 rounded px-2 py-1">
                        <div className="text-[10px] text-emerald-800 font-semibold">উত্তীর্ণ / প্রমোশন</div>
                        <div className="text-xs sm:text-sm font-bold text-emerald-900">
                          {toBengaliNumber(classStats.passedCount)} জন
                        </div>
                      </div>
                      <div className="border border-indigo-300 bg-indigo-50/70 rounded px-2 py-1">
                        <div className="text-[10px] text-indigo-800 font-semibold">সর্বোচ্চ সর্বমোট</div>
                        <div className="text-xs sm:text-sm font-bold text-indigo-950">
                          {classStats.highestTotal > 0 ? toBengaliNumber(classStats.highestTotal) : '-'}
                        </div>
                      </div>
                      <div className="border border-amber-400 bg-amber-50/70 rounded px-2 py-1">
                        <div className="text-[10px] text-amber-900 font-semibold">গড় উপস্থিতি</div>
                        <div className="text-xs sm:text-sm font-bold text-amber-950">
                          {classStats.avgAttendancePct !== null
                            ? `${toBengaliNumber(classStats.avgAttendancePct)}%`
                            : '—'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* RESULTS TABLE */}
                  <div className="flex-1 overflow-x-auto print:overflow-visible">
                    <table className="w-full border-collapse border border-slate-900 tabular-nums">
                      <thead>
                        <tr className="bg-slate-200/90 text-slate-950 text-[10px] sm:text-[11px] font-bold">
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            মেধা<br />ক্রম
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            বর্তমান<br />রোল
                          </th>
                          <th className="border border-slate-800 px-2 py-1.5 text-left min-w-[130px]">
                            শিক্ষার্থীর নাম
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            ১ম<br />সাময়িক
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            ২য়<br />সাময়িক
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            বার্ষিক<br />পরীক্ষা
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap bg-slate-300/70">
                            সর্বমোট<br />নম্বর
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            জিপিএ<br />(গ্রেড)
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                            হাজিরা<br />(উপ./দিন ও %)
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap bg-emerald-100/70">
                            উত্তীর্ণ<br />শ্রেণি
                          </th>
                          <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap bg-emerald-100/70">
                            নতুন<br />রোল
                          </th>
                          {showStatusColumn && (
                            <th className="border border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap">
                              ফলাফল
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((row, rIdx) => {
                          const { summary } = row;
                          const s = summary.student;
                          const isTop3 =
                            summary.autoMeritPosition !== null &&
                            summary.autoMeritPosition >= 1 &&
                            summary.autoMeritPosition <= 3;

                          return (
                            <tr
                              key={s.id}
                              className={`${
                                isTop3
                                  ? 'bg-amber-50/70 font-semibold'
                                  : rIdx % 2 === 1
                                  ? 'bg-slate-50/80'
                                  : 'bg-white'
                              } text-[10px] sm:text-[11px] text-slate-900`}
                            >
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center font-bold whitespace-nowrap">
                                {summary.meritPositionDisplay}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center font-bold whitespace-nowrap">
                                {toBengaliRoll(s.roll)}
                              </td>
                              <td className="border border-slate-700 px-2 py-1 text-left">
                                <div className="flex items-center gap-1.5">
                                  {showPhotos && (
                                    <div className="w-6 h-7 rounded-sm border border-slate-400 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                                      {s.avatarUrl ? (
                                        <img
                                          src={s.avatarUrl}
                                          alt=""
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover object-top"
                                        />
                                      ) : (
                                        <span className="text-[7px] text-slate-400">ছবি</span>
                                      )}
                                    </div>
                                  )}
                                  <div className="min-w-0 leading-tight">
                                    <div className="font-bold text-slate-950 truncate">
                                      {s.nameBn}
                                    </div>
                                    {!selectedSection && s.section && (
                                      <div className="text-[9px] text-slate-600 font-normal">
                                        শাখা: {s.section}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center whitespace-nowrap">
                                {formatSlipMarkDisplay(summary.sem1Value)}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center whitespace-nowrap">
                                {formatSlipMarkDisplay(summary.sem2Value)}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center whitespace-nowrap">
                                {formatSlipMarkDisplay(summary.sem3Value)}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center font-bold bg-slate-100/80 whitespace-nowrap text-slate-950">
                                {formatSlipMarkDisplay(summary.grandTotal)}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center whitespace-nowrap">
                                {row.gpa !== null ? (
                                  <span className="font-bold">
                                    {formatGpa(row.gpa)}{' '}
                                    <span className="text-[10px]">({row.overallGrade})</span>
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center whitespace-nowrap">
                                {row.workingDays > 0 ? (
                                  <span>
                                    <span className="font-bold">
                                      {toBengaliNumber(row.attendanceDays)}
                                    </span>
                                    /{toBengaliNumber(row.workingDays)}{' '}
                                    <span className="text-[9px] text-slate-700 font-semibold">
                                      ({toBengaliNumber(row.attendancePct ?? 0)}%)
                                    </span>
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center font-bold text-emerald-950 bg-emerald-50/40 whitespace-nowrap">
                                {row.hasAnyMarks ? summary.nextClassDisplay : '—'}
                              </td>
                              <td className="border border-slate-700 px-1.5 py-1.5 text-center font-bold text-emerald-950 bg-emerald-50/40 whitespace-nowrap">
                                {row.hasAnyMarks ? summary.nextRollDisplay : '—'}
                              </td>
                              {showStatusColumn && (
                                <td
                                  className={`border border-slate-700 px-1.5 py-1.5 text-center font-bold whitespace-nowrap ${
                                    !row.hasAnyMarks
                                      ? 'text-slate-500'
                                      : row.isPassed
                                      ? 'text-emerald-800'
                                      : 'text-amber-800'
                                  }`}
                                >
                                  {row.statusLabelBn}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {!hasAnyTerm1 && !hasAnyTerm2 && !hasAnyTerm3 && (
                      <p className="text-[10px] text-amber-800 text-center mt-2">
                        নোট: এই শ্রেণিতে এখনো কোনো সাময়িক বা বার্ষিক পরীক্ষার নম্বর এন্ট্রি করা হয়নি।
                      </p>
                    )}
                  </div>

                  {/* FOOTER & SIGNATURES */}
                  <div className="mt-3 pt-2">
                    {isLastPage && footerNote.trim() && (
                      <p className="text-[10px] sm:text-[11px] font-medium text-slate-800 border-t border-slate-300 pt-1.5 mb-2 text-center">
                        {footerNote}
                      </p>
                    )}

                    {showFooterSignatures && (
                      <div className="grid grid-cols-3 gap-6 items-end pt-6 pb-1 text-center text-[10px] sm:text-[11px] font-bold text-slate-900">
                        <div className="flex flex-col items-center">
                          <div className="w-36 border-t border-dashed border-slate-800 pt-1">
                            শ্রেণি শিক্ষকের স্বাক্ষর
                          </div>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="w-44 border-t border-dashed border-slate-800 pt-1">
                            পরীক্ষা নিয়ন্ত্রক / সহকারী প্রধান শিক্ষক
                          </div>
                        </div>
                        <div className="flex flex-col items-center relative">
                          {principalSigUrl && (
                            <img
                              src={principalSigUrl}
                              alt="প্রধান শিক্ষকের স্বাক্ষর"
                              referrerPolicy="no-referrer"
                              className="h-9 object-contain -mb-1.5 pointer-events-none"
                            />
                          )}
                          <div className="w-40 border-t border-dashed border-slate-800 pt-1">
                            প্রধান শিক্ষকের স্বাক্ষর ও সিল
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-1.5 pt-1 border-t border-slate-200 flex items-center justify-between text-[9px] sm:text-[10px] text-slate-600 tabular-nums">
                      <span>
                        {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'} · প্রকাশের তারিখ: {publishDateText}
                      </span>
                      <span>
                        শ্রেণি: {currentClass?.nameBn || '-'} ({sectionLabelBn}) · পৃষ্ঠা{' '}
                        {toBengaliNumber(pageIdx + 1)} / {toBengaliNumber(pages.length)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Teacher / Reviewer Correction Comment Box (no-print) */}
      <div className="no-print">
        <ResultReviewCommentsPanel
          mode="submit"
          scope="notice_board_result"
          classId={activeClassId}
          classNameBn={currentClass?.nameBn || ''}
          academicYear={selectedYear}
          authorNameBn={reviewerNameBn || 'শিক্ষক'}
          authorRole={reviewerRole || 'employee'}
          authorDesignationBn={reviewerDesignationBn || 'শিক্ষক'}
          title="নোটিশ বোর্ড রেজাল্ট (A4) সম্পর্কে সংশোধনী মন্তব্য"
          subtitle="ফলাফল, মেধাক্রম, হাজিরা বা প্রমোশন তালিকায় কোনো ভুল দেখলে এখানে লিখে পাঠান। ডেভেলপার তা দেখে সংশোধন করবেন।"
        />
      </div>
    </div>
  );
};

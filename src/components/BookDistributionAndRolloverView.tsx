import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Undo2,
  Users,
  AlertCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useSchool } from '../context/SchoolContext';
import { SchoolLogo } from './SchoolLogo';
import {
  BookDistributionRow,
  GRADUATED_CLASS_ID,
  GRADUATED_CLASS_LABEL_BN,
  PromotionPlanRow,
  buildBookDistributionRowsByClass,
  buildSchoolPromotionPlan,
  getClassDisplayLabel,
  getNextAcademicYearBn,
} from '../utils/academicRollover';
import { toBengaliNumber, toBengaliOrdinal, toBengaliRoll } from '../utils/bengali';
import { exportMultipleElementsToPDF } from '../utils/pdfExport';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import { resolvePrincipalSignatureUrl } from '../utils/staffProfile';
import { normalizeAcademicYearKey } from '../utils/examRecordsMerge';

interface BookDistributionAndRolloverViewProps {
  onBack?: () => void;
  initialTab?: 'book_distribution' | 'session_rollover';
  readOnly?: boolean;
}

const OFFICIAL_CREST_FALLBACK = '/assets/aistudio/sssqsqaq_9d0210ee.png';

function formatBengaliDateDisplay(iso?: string): string {
  const raw = iso || getDhakaTodayIso();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return toBengaliNumber(raw);
  return `${toBengaliNumber(m[3])}/${toBengaliNumber(m[2])}/${toBengaliNumber(m[1])}`;
}

interface DraftStudentFields {
  fatherNameBn: string;
  motherNameBn: string;
  mobile: string;
  studentReceived: boolean;
  guardianReceived: boolean;
}

interface PrintablePageBlock {
  classId: string;
  classNameBn: string;
  isGraduated?: boolean;
  responsibleTeacher: string;
  rows: Array<BookDistributionRow | null>; // null = blank extra admission row
  totalClassStudents: number;
  pageIndexInClass: number;
  totalPagesInClass: number;
}

export const BookDistributionAndRolloverView: React.FC<
  BookDistributionAndRolloverViewProps
> = ({ onBack, initialTab = 'book_distribution', readOnly = false }) => {
  const {
    schoolInfo,
    staffAccounts,
    classes,
    students,
    examRecords,
    finalMeritSlips,
    getCalculatedResultsForClass,
    executeAcademicYearRollover,
    rollbackAcademicYearTransition,
    saveBookDistributionBatch,
  } = useSchool();

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)),
    [classes]
  );

  const transition = schoolInfo.academicSessionTransition || null;
  const sourceYear = transition?.sourceYear || '২০২৬';
  const targetYear =
    schoolInfo.activeAcademicYear && schoolInfo.activeAcademicYear !== '২০২৬'
      ? normalizeAcademicYearKey(schoolInfo.activeAcademicYear)
      : getNextAcademicYearBn(sourceYear);
  const isAlreadyRolledOver = Boolean(
    transition && transition.targetYear && schoolInfo.activeAcademicYear === transition.targetYear
  );

  const [activeTab, setActiveTab] = useState<'book_distribution' | 'session_rollover'>(initialTab);
  const [selectedBookClassId, setSelectedBookClassId] = useState<string>('');
  const [printScope, setPrintScope] = useState<'single' | 'all'>('single');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [rowsPerPage, setRowsPerPage] = useState<number>(16);
  const [extraBlankRows, setExtraBlankRows] = useState<number>(3);
  const [showPrevInfo, setShowPrevInfo] = useState<boolean>(true);
  const [distributionDateText, setDistributionDateText] = useState<string>(() =>
    formatBengaliDateDisplay()
  );
  const [sheetTitle, setSheetTitle] = useState<string>('বই বিতরণী তথ্যছক ও অভিভাবক তথ্য সংগ্রহ রেজিস্টার');
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  // Live editable fields for book distribution rows
  const [drafts, setDrafts] = useState<Record<string, DraftStudentFields>>({});
  const [responsibleDrafts, setResponsibleDrafts] = useState<Record<string, string>>({});

  // Rollover editing state
  const [rolloverOverrides, setRolloverOverrides] = useState<
    Record<string, { toClassId?: string; toRoll?: number; skip?: boolean }>
  >({});
  const [rolloverFilterClassId, setRolloverFilterClassId] = useState<string>('all');
  const [confirmRolloverOpen, setConfirmRolloverOpen] = useState<boolean>(false);
  const [confirmRollbackOpen, setConfirmRollbackOpen] = useState<boolean>(false);
  const [isProcessingRollover, setIsProcessingRollover] = useState<boolean>(false);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Build book distribution data grouped by promoted/target class
  const bookData = useMemo(
    () =>
      buildBookDistributionRowsByClass({
        students,
        classes: sortedClasses,
        schoolInfo,
        targetYear,
        sourceYear,
        examRecords,
        finalMeritSlips,
        getCalculatedResultsForClass,
      }),
    [
      students,
      sortedClasses,
      schoolInfo,
      targetYear,
      sourceYear,
      examRecords,
      finalMeritSlips,
      getCalculatedResultsForClass,
    ]
  );

  // Select first available class automatically
  useEffect(() => {
    if (bookData.classOrder.length === 0) return;
    const stillValid = bookData.classOrder.some((c) => c.id === selectedBookClassId);
    if (!stillValid) {
      setSelectedBookClassId(bookData.classOrder[0].id);
    }
  }, [bookData.classOrder, selectedBookClassId]);

  const savedYearDistState = schoolInfo.bookDistributionState?.[targetYear];

  // Hydrate responsible teacher names from saved state
  useEffect(() => {
    if (savedYearDistState?.responsibleByClass) {
      setResponsibleDrafts((prev) => ({
        ...savedYearDistState.responsibleByClass,
        ...prev,
      }));
    }
  }, [savedYearDistState]);

  // Helper to get current merged field values for a student row
  const getRowDraft = (row: BookDistributionRow): DraftStudentFields => {
    if (drafts[row.studentId]) return drafts[row.studentId];
    const savedEntry = savedYearDistState?.entries?.[row.studentId];
    return {
      fatherNameBn: row.fatherNameBn || '',
      motherNameBn: row.motherNameBn || '',
      mobile: row.mobile || '',
      studentReceived: Boolean(savedEntry?.studentReceived),
      guardianReceived: Boolean(savedEntry?.guardianReceived),
    };
  };

  const updateRowDraft = (
    row: BookDistributionRow,
    patch: Partial<DraftStudentFields>
  ) => {
    const base = getRowDraft(row);
    setDrafts((prev) => ({
      ...prev,
      [row.studentId]: { ...base, ...patch },
    }));
  };

  const teacherOptions = useMemo(
    () =>
      staffAccounts
        .filter((a) => a && a.nameBn && a.role === 'employee')
        .map((a) => ({
          id: a.id,
          label: `${a.nameBn}${a.designationBn ? ` (${a.designationBn})` : ''}`,
          nameBn: a.nameBn,
        })),
    [staffAccounts]
  );

  // Build Rollover Plan
  const promotionPlanRaw: PromotionPlanRow[] = useMemo(
    () =>
      buildSchoolPromotionPlan({
        students,
        classes: sortedClasses,
        sourceYear,
        examRecords,
        finalMeritSlips,
        getCalculatedResultsForClass,
      }),
    [
      students,
      sortedClasses,
      sourceYear,
      examRecords,
      finalMeritSlips,
      getCalculatedResultsForClass,
    ]
  );

  const promotionPlan = useMemo(
    () =>
      promotionPlanRaw.map((row) => {
        const ov = rolloverOverrides[row.student.id];
        if (!ov) return row;
        const toClassId = ov.toClassId || row.toClassId;
        const isGrad = toClassId === GRADUATED_CLASS_ID;
        return {
          ...row,
          toClassId,
          toClassNameBn: getClassDisplayLabel(toClassId, sortedClasses),
          toRoll: ov.toRoll && ov.toRoll > 0 ? ov.toRoll : row.toRoll,
          graduated: isGrad,
          skip: Boolean(ov.skip),
        };
      }),
    [promotionPlanRaw, rolloverOverrides, sortedClasses]
  );

  const filteredPlan = useMemo(() => {
    if (rolloverFilterClassId === 'all') return promotionPlan;
    return promotionPlan.filter((r) => r.fromClassId === rolloverFilterClassId);
  }, [promotionPlan, rolloverFilterClassId]);

  const planSummary = useMemo(() => {
    const active = promotionPlan.filter((r) => !r.skip);
    return {
      total: active.length,
      promoted: active.filter((r) => !r.graduated && r.toClassId !== r.fromClassId).length,
      graduated: active.filter((r) => r.graduated).length,
      retained: active.filter((r) => !r.graduated && r.toClassId === r.fromClassId).length,
      skipped: promotionPlan.filter((r) => r.skip).length,
    };
  }, [promotionPlan]);

  const uniformMarksClasses = useMemo(() => {
    const groups = new Map<string, { label: string; totals: Set<string>; count: number }>();
    for (const r of promotionPlan) {
      if (r.grandTotal === null || !Number.isFinite(r.grandTotal)) continue;
      const g = groups.get(r.fromClassId) || {
        label: r.fromClassNameBn,
        totals: new Set<string>(),
        count: 0,
      };
      g.totals.add(String(Math.round(r.grandTotal * 10) / 10));
      g.count += 1;
      groups.set(r.fromClassId, g);
    }
    return Array.from(groups.values())
      .filter((g) => g.count >= 2 && g.totals.size === 1)
      .map((g) => g.label);
  }, [promotionPlan]);

  // Overall stats across selected class in Book Distribution
  const currentClassRows = bookData.rowsByClass[selectedBookClassId] || [];
  const currentClassStats = useMemo(() => {
    let studentRec = 0;
    let guardianRec = 0;
    let mobileCount = 0;
    let parentCount = 0;
    for (const r of currentClassRows) {
      const d = getRowDraft(r);
      if (d.studentReceived) studentRec++;
      if (d.guardianReceived) guardianRec++;
      if (d.mobile.trim()) mobileCount++;
      if (d.fatherNameBn.trim() || d.motherNameBn.trim()) parentCount++;
    }
    return {
      total: currentClassRows.length,
      studentRec,
      guardianRec,
      mobileCount,
      parentCount,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentClassRows, drafts, savedYearDistState]);

  // Build Printable A4 Pages for either current class OR all classes
  const printablePages: PrintablePageBlock[] = useMemo(() => {
    const targetClasses =
      printScope === 'all'
        ? bookData.classOrder
        : bookData.classOrder.filter((c) => c.id === selectedBookClassId);
    const safePerPage = Math.max(8, Math.min(28, rowsPerPage));
    const blocks: PrintablePageBlock[] = [];

    for (const cls of targetClasses) {
      const rows = bookData.rowsByClass[cls.id] || [];
      const expanded: Array<BookDistributionRow | null> = [...rows];
      for (let i = 0; i < extraBlankRows; i++) {
        expanded.push(null);
      }
      if (expanded.length === 0) continue;
      const totalPages = Math.ceil(expanded.length / safePerPage);
      const resp =
        responsibleDrafts[cls.id] !== undefined
          ? responsibleDrafts[cls.id]
          : savedYearDistState?.responsibleByClass?.[cls.id] || '';
      for (let p = 0; p < totalPages; p++) {
        blocks.push({
          classId: cls.id,
          classNameBn: cls.nameBn,
          isGraduated: cls.isGraduated,
          responsibleTeacher: resp,
          rows: expanded.slice(p * safePerPage, (p + 1) * safePerPage),
          totalClassStudents: rows.length,
          pageIndexInClass: p,
          totalPagesInClass: totalPages,
        });
      }
    }
    return blocks;
  }, [
    printScope,
    bookData,
    selectedBookClassId,
    rowsPerPage,
    extraBlankRows,
    responsibleDrafts,
    savedYearDistState,
  ]);

  // Clean up print class after print
  useEffect(() => {
    const onAfterPrint = () => {
      document.body.classList.remove('printing-book-distribution');
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('afterprint', onAfterPrint);
      document.body.classList.remove('printing-book-distribution');
    };
  }, []);

  const showNotice = (ok: boolean, text: string) => {
    setStatusMessage({ ok, text });
    setTimeout(() => {
      setStatusMessage((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  };

  const handlePrintScope = (scope: 'single' | 'all', overrideClassId?: string) => {
    flushSync(() => {
      if (overrideClassId) setSelectedBookClassId(overrideClassId);
      setPrintScope(scope);
    });
    document.body.classList.add('printing-book-distribution');
    const cleanup = () => {
      document.body.classList.remove('printing-book-distribution');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
    } catch (err) {
      console.error('Print dialog error:', err);
      cleanup();
      showNotice(false, 'এই ব্রাউজারে সরাসরি প্রিন্ট চালু হয়নি। অনুগ্রহ করে PDF বাটন থেকে ডাউনলোড করে প্রিন্ট করুন।');
      return;
    }
    setTimeout(cleanup, 3000);
  };

  const handleDownloadPdf = async (scope: 'single' | 'all') => {
    flushSync(() => {
      setPrintScope(scope);
    });
    const els = pageRefs.current.filter((el): el is HTMLDivElement => Boolean(el));
    if (els.length === 0) return;
    setIsExportingPdf(true);
    try {
      const clsName =
        scope === 'all'
          ? 'সকল_শ্রেণি'
          : (bookData.classOrder.find((c) => c.id === selectedBookClassId)?.nameBn || 'শ্রেণি').replace(
              /\s+/g,
              '_'
            );
      const fileName = `বই_বিতরণী_তথ্যছক_${clsName}_${targetYear}.pdf`;
      await exportMultipleElementsToPDF(els, {
        fileName,
        orientation,
        format: 'a4',
        margin: 5,
        quality: 2.0,
      });
      showNotice(true, `PDF ডাউনলোড সম্পন্ন হয়েছে: ${fileName}`);
    } catch (err) {
      console.error('Book distribution PDF export error:', err);
      showNotice(false, 'PDF তৈরিতে সমস্যা হয়েছে। অনুগ্রহ করে প্রিন্ট বাটন থেকে Save as PDF করুন।');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportExcel = () => {
    const clsInfo = bookData.classOrder.find((c) => c.id === selectedBookClassId);
    const resp =
      responsibleDrafts[selectedBookClassId] ??
      savedYearDistState?.responsibleByClass?.[selectedBookClassId] ??
      '';
    const sheetRows = currentClassRows.map((row) => {
      const d = getRowDraft(row);
      return {
        রোল: row.roll,
        নাম: row.nameBn,
        শাখা: row.section,
        পিতা: d.fatherNameBn,
        মাতা: d.motherNameBn,
        মোবাইল: d.mobile,
        স্বাক্ষর: '',
        ছাত্র: d.studentReceived ? 'হ্যাঁ' : '',
        অভি: d.guardianReceived ? 'হ্যাঁ' : '',
        'পূর্বের শ্রেণি': row.fromClassNameBn || '',
        'পূর্বের রোল': row.fromRoll || '',
      };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, (clsInfo?.nameBn || 'বই বিতরণ').slice(0, 30));
    const safeCls = (clsInfo?.nameBn || 'শ্রেণি').replace(/\s+/g, '_');
    const fileName = `বই_বিতরণী_${safeCls}_${resp ? `${resp.replace(/\s+/g, '_')}_` : ''}${targetYear}.xlsx`;
    XLSX.writeFile(wb, fileName);
    showNotice(true, `Excel ফাইল ডাউনলোড সম্পন্ন: ${fileName}`);
  };

  const handleSaveCurrentClass = async () => {
    if (readOnly) {
      showNotice(false, 'আপনার অ্যাকাউন্টটি শুধুমাত্র দেখার জন্য (Read-Only)।');
      return;
    }
    if (!selectedBookClassId) return;
    setIsSaving(true);
    try {
      const studentUpdates = currentClassRows.map((row) => {
        const d = getRowDraft(row);
        return {
          studentId: row.studentId,
          fatherNameBn: d.fatherNameBn,
          motherNameBn: d.motherNameBn,
          guardianPhone: d.mobile,
          studentReceived: d.studentReceived,
          guardianReceived: d.guardianReceived,
        };
      });
      const resp =
        responsibleDrafts[selectedBookClassId] !== undefined
          ? responsibleDrafts[selectedBookClassId]
          : savedYearDistState?.responsibleByClass?.[selectedBookClassId] || '';
      const res = await saveBookDistributionBatch({
        targetYear,
        classId: selectedBookClassId,
        responsibleTeacher: resp,
        studentUpdates,
      });
      if (res.ok) {
        // Clear saved row drafts so live student values reflect directly
        setDrafts((prev) => {
          const next = { ...prev };
          for (const row of currentClassRows) delete next[row.studentId];
          return next;
        });
      }
      showNotice(res.ok, res.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExecuteRollover = async () => {
    if (readOnly) {
      showNotice(false, 'শুধুমাত্র অ্যাডমিন বা প্রিন্সিপাল শিক্ষাবর্ষ উন্নীত করতে পারবেন।');
      return;
    }
    const itemsToPromote = promotionPlan
      .filter((r) => !r.skip)
      .map((r) => ({
        studentId: r.student.id,
        fromClassId: r.fromClassId,
        fromRoll: r.fromRoll,
        fromSection: r.fromSection,
        toClassId: r.toClassId,
        toRoll: r.toRoll,
        toSection: r.toSection,
        meritPosition: r.meritPosition,
        grandTotal: r.grandTotal,
        isPassed: r.isPassed,
        graduated: r.graduated,
      }));
    setIsProcessingRollover(true);
    try {
      const res = await executeAcademicYearRollover({
        sourceYear,
        targetYear,
        items: itemsToPromote,
        keepClass8AsGraduated: true,
      });
      showNotice(res.ok, res.message);
      setConfirmRolloverOpen(false);
      if (res.ok) {
        setActiveTab('book_distribution');
      }
    } finally {
      setIsProcessingRollover(false);
    }
  };

  const handleRollback = async () => {
    if (readOnly) return;
    setIsProcessingRollover(true);
    try {
      const res = await rollbackAcademicYearTransition();
      showNotice(res.ok, res.message);
      setConfirmRollbackOpen(false);
    } finally {
      setIsProcessingRollover(false);
    }
  };

  const watermarkSrc = useMemo(() => {
    const custom = typeof schoolInfo.logoUrl === 'string' ? schoolInfo.logoUrl.trim() : '';
    return custom || OFFICIAL_CREST_FALLBACK;
  }, [schoolInfo.logoUrl]);

  const principalSigUrl = useMemo(
    () => resolvePrincipalSignatureUrl(staffAccounts, schoolInfo),
    [staffAccounts, schoolInfo]
  );

  // Clean up refs array length when page count changes
  pageRefs.current = pageRefs.current.slice(0, printablePages.length);

  return (
    <div className="space-y-5">
      {/* Dynamic @page orientation synced with user selection */}
      <style>{`
        @media print {
          @page {
            size: A4 ${orientation};
            margin: 5mm;
          }
        }
      `}</style>

      {/* TOP HEADER & TAB SWITCHER (No Print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#0F1E3D] text-amber-300 shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-serif font-bold text-slate-900">
                  বই বিতরণী তথ্যছক ও নতুন শিক্ষাবর্ষ ({targetYear}) ব্যবস্থাপনা
                </h2>
                {isAlreadyRolledOver ? (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                    {targetYear} শিক্ষাবর্ষ চালু আছে
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-bold">
                    উত্তীর্ণ বিন্যাস প্রস্তুত ({sourceYear} → {targetYear})
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                চূড়ান্ত ফলাফল অনুযায়ী সকল শিক্ষার্থীকে নতুন শ্রেণি ও মেধাভিত্তিক নতুন রোলে বিন্যস্ত করুন এবং আগামীকালের বই বিতরণের জন্য শ্রেণিভিত্তিক তথ্যছক প্রিন্ট করুন।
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
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('book_distribution')}
              className={`inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'book_distribution'
                  ? 'bg-[#0F1E3D] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
              বই বিতরণী তথ্যছক ও প্রিন্ট ({targetYear})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('session_rollover')}
              className={`inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'session_rollover'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-emerald-900 hover:bg-emerald-50'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 mr-1.5" />
              নতুন শিক্ষাবর্ষ চালু ({sourceYear} → {targetYear})
            </button>
          </div>

          {!isAlreadyRolledOver && activeTab === 'book_distribution' && (
            <button
              type="button"
              onClick={() => setActiveTab('session_rollover')}
              className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 mr-1.5" />
              এক ক্লিকে {targetYear} শিক্ষাবর্ষ চালু করুন
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          )}
        </div>

        {/* Status Toast Banner */}
        {statusMessage && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              statusMessage.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {statusMessage.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: BOOK DISTRIBUTION REGISTER & CLASS-WISE PRINT              */}
      {/* ================================================================= */}
      {activeTab === 'book_distribution' && (
        <>
          {/* Class Selector & Print Toolbar (No Print) */}
          <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
            {/* Quick Class Pills with Direct Per-Class Print Button */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700">
                  শ্রেণি নির্বাচন করুন ({targetYear} শিক্ষাবর্ষে{' '}
                  {bookData.mode === 'live_target_year' ? 'বিন্যস্ত তালিকা' : 'উত্তীর্ণ প্রস্তাবিত তালিকা'})
                </span>
                <span className="text-[11px] text-slate-500 font-semibold tabular-nums">
                  মোট {toBengaliNumber(bookData.classOrder.reduce((s, c) => s + c.count, 0))} জন শিক্ষার্থী
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                {bookData.classOrder.map((cls) => {
                  const isActive = cls.id === selectedBookClassId;
                  return (
                    <div
                      key={cls.id}
                      className={`rounded-xl border transition flex items-stretch overflow-hidden ${
                        isActive
                          ? 'border-[#0F1E3D] bg-[#0F1E3D] text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-400'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBookClassId(cls.id);
                          setPrintScope('single');
                        }}
                        className="flex-1 text-left px-2.5 py-2 min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-bold truncate">
                          {cls.isGraduated ? '১০ম উত্তীর্ণ' : cls.nameBn}
                        </div>
                        <div
                          className={`text-[10px] font-semibold tabular-nums ${
                            isActive ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {toBengaliNumber(cls.count)} জন
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintScope('single', cls.id)}
                        title={`${cls.nameBn} বই বিতরণী ছক সরাসরি প্রিন্ট করুন`}
                        className={`px-2 flex items-center justify-center border-l transition cursor-pointer ${
                          isActive
                            ? 'border-white/20 hover:bg-white/15 text-amber-300'
                            : 'border-slate-200 hover:bg-slate-200/70 text-slate-700'
                        }`}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Settings Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  দায়িত্বশীল শিক্ষক (বর্তমান শ্রেণি)
                </label>
                <input
                  type="text"
                  list="bd-teacher-datalist"
                  placeholder="শিক্ষকের নাম লিখুন বা নির্বাচন করুন"
                  value={
                    responsibleDrafts[selectedBookClassId] !== undefined
                      ? responsibleDrafts[selectedBookClassId]
                      : savedYearDistState?.responsibleByClass?.[selectedBookClassId] || ''
                  }
                  onChange={(e) =>
                    setResponsibleDrafts((prev) => ({
                      ...prev,
                      [selectedBookClassId]: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
                <datalist id="bd-teacher-datalist">
                  {teacherOptions.map((t) => (
                    <option key={t.id} value={t.nameBn}>
                      {t.label}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">বিতরণের তারিখ</label>
                <input
                  type="text"
                  value={distributionDateText}
                  onChange={(e) => setDistributionDateText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">পেপার ওরিয়েন্টেশন</label>
                <select
                  value={orientation}
                  onChange={(e) => {
                    const next = e.target.value as 'portrait' | 'landscape';
                    setOrientation(next);
                    setRowsPerPage(next === 'portrait' ? 16 : 12);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  <option value="portrait">লম্বালম্বি (A4 Portrait — নমুনার মতো)</option>
                  <option value="landscape">আড়াআড়ি (A4 Landscape — চওড়া ছক)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">প্রতি পাতায় সারি</label>
                <select
                  value={rowsPerPage}
                  onChange={(e) => setRowsPerPage(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {[10, 12, 14, 16, 18, 20, 22, 24].map((n) => (
                    <option key={n} value={n}>
                      {toBengaliNumber(n)} সারি / A4
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  নতুন ভর্তির জন্য ফাঁকা সারি
                </label>
                <select
                  value={extraBlankRows}
                  onChange={(e) => setExtraBlankRows(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                >
                  {[0, 2, 3, 5, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {toBengaliNumber(n)}টি অতিরিক্ত ফাঁকা সারি
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Title, Checkbox Option & Primary Action Buttons */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                <input
                  type="text"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                  className="flex-1 min-w-[220px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                  placeholder="তথ্যছকের শিরোনাম"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={showPrevInfo}
                    onChange={(e) => setShowPrevInfo(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>পূর্বের শ্রেণি/রোল দেখাও</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentClass}
                    disabled={isSaving || currentClassRows.length === 0}
                    className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition disabled:opacity-50 cursor-pointer"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    তথ্য সংরক্ষণ করুন
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={currentClassRows.length === 0}
                  className="inline-flex items-center px-3 py-2 rounded-lg text-xs font-bold border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                  Excel
                </button>

                <button
                  type="button"
                  onClick={() => handleDownloadPdf('single')}
                  disabled={isExportingPdf || currentClassRows.length === 0}
                  className="inline-flex items-center px-3 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isExportingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  এই শ্রেণি PDF
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintScope('single')}
                  disabled={currentClassRows.length === 0}
                  className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold bg-[#0F1E3D] hover:bg-slate-900 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
                  এই শ্রেণি প্রিন্ট (A4)
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintScope('all')}
                  disabled={bookData.classOrder.length === 0}
                  className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5" />
                  সকল শ্রেণি প্রিন্ট
                </button>
              </div>
            </div>

            {/* Compact Live Collection KPI Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center tabular-nums">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold text-slate-600">মোট শিক্ষার্থী</div>
                <div className="text-sm font-bold text-slate-900">
                  {toBengaliNumber(currentClassStats.total)} জন
                </div>
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold text-blue-800">পিতা/মাতা প্রাপ্ত</div>
                <div className="text-sm font-bold text-blue-950">
                  {toBengaliNumber(currentClassStats.parentCount)} জন
                </div>
              </div>
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold text-indigo-800">মোবাইল নম্বর প্রাপ্ত</div>
                <div className="text-sm font-bold text-indigo-950">
                  {toBengaliNumber(currentClassStats.mobileCount)} জন
                </div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold text-emerald-800">ছাত্র বই গ্রহণ</div>
                <div className="text-sm font-bold text-emerald-950">
                  {toBengaliNumber(currentClassStats.studentRec)} জন
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5">
                <div className="text-[10px] font-semibold text-amber-900">অভিভাবক স্বাক্ষর/গ্রহণ</div>
                <div className="text-sm font-bold text-amber-950">
                  {toBengaliNumber(currentClassStats.guardianRec)} জন
                </div>
              </div>
            </div>
          </div>

          {/* Printable A4 Book Distribution Pages */}
          {printablePages.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
              <Users className="w-10 h-10 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-bold text-slate-700">কোনো শ্রেণির শিক্ষার্থী পাওয়া যায়নি।</p>
            </div>
          ) : (
            <div id="book-distribution-print-area" className="space-y-6">
              {printablePages.map((block, pIdx) => (
                <div
                  key={`bd-${block.classId}-${block.pageIndexInClass}`}
                  ref={(el) => {
                    pageRefs.current[pIdx] = el;
                  }}
                  className={`book-distribution-a4-page relative bg-white mx-auto shadow-md border-2 border-slate-900 text-slate-900 flex flex-col justify-between overflow-hidden print:overflow-visible print:min-h-0 print:shadow-none ${
                    orientation === 'portrait'
                      ? 'w-full max-w-[210mm] min-h-[282mm] p-4 sm:p-5'
                      : 'w-full max-w-[297mm] min-h-[196mm] p-4 sm:p-5'
                  }`}
                  style={{
                    boxSizing: 'border-box',
                    printColorAdjust: 'exact',
                    WebkitPrintColorAdjust: 'exact',
                  }}
                >
                  {/* Faint Centered School Crest Watermark */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
                  >
                    <img
                      src={watermarkSrc}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{
                        width: orientation === 'portrait' ? '220px' : '250px',
                        height: orientation === 'portrait' ? '220px' : '250px',
                        objectFit: 'contain',
                        opacity: 0.055,
                      }}
                    />
                  </div>

                  <div className="relative z-10 flex flex-col flex-1">
                    {/* SCHOOL HEADER */}
                    <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-2 mb-2">
                      <div className="w-[54px] h-[54px] shrink-0 flex items-center justify-center">
                        <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={54} />
                      </div>
                      <div className="text-center flex-1 min-w-0">
                        <h1 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] leading-tight">
                          {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
                        </h1>
                        <p className="text-[10px] sm:text-[11px] text-slate-700 leading-snug">
                          {schoolInfo.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
                        </p>
                        <p className="text-[10px] text-slate-600 tabular-nums">
                          {schoolInfo.established || 'স্থাপিত: ২০১৮'} · মোবাইল:{' '}
                          {toBengaliNumber(schoolInfo.phone || '01313159459')}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                        <div className="inline-block border border-slate-900 bg-slate-100 px-2 py-0.5 rounded text-[10px] font-bold">
                          পৃষ্ঠা {toBengaliNumber(block.pageIndexInClass + 1)} /{' '}
                          {toBengaliNumber(block.totalPagesInClass)}
                        </div>
                        <div className="text-[10px] font-semibold text-slate-700">
                          তারিখ: {distributionDateText}
                        </div>
                      </div>
                    </div>

                    {/* TITLE */}
                    <div className="text-center mb-2">
                      <div className="inline-block bg-[#0F1E3D] text-white px-4 py-1 rounded text-xs sm:text-sm font-serif font-bold tracking-wide">
                        {sheetTitle} — {targetYear} ইং
                      </div>
                    </div>

                    {/* EXACT 2-CELL TOP BAR MATCHING SAMPLE: শ্রেণি | দায়িত্বশীল */}
                    <table className="w-full border-collapse border-2 border-slate-900 text-xs sm:text-sm mb-0">
                      <tbody>
                        <tr className="bg-slate-50/90">
                          <td className="border border-slate-900 px-3 py-2 font-bold text-slate-950 w-[55%]">
                            <span>শ্রেণি: </span>
                            <span className="text-[#0F1E3D]">{block.classNameBn}</span>
                            <span className="ml-2 text-[11px] font-semibold text-slate-600 tabular-nums">
                              (মোট শিক্ষার্থী: {toBengaliNumber(block.totalClassStudents)} জন)
                            </span>
                          </td>
                          <td className="border border-slate-900 px-3 py-2 font-bold text-slate-950 w-[45%]">
                            <span>দায়িত্বশীল: </span>
                            <span className="font-semibold text-slate-900">
                              {block.responsibleTeacher || '................................................'}
                            </span>
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* MAIN REGISTER TABLE — EXACT COLUMNS FROM USER'S SAMPLE */}
                    <table className="w-full border-collapse border-2 border-t-0 border-slate-900 tabular-nums">
                      <thead>
                        <tr className="bg-slate-200/90 text-slate-950 text-[11px] sm:text-xs font-bold">
                          <th className="border border-slate-900 px-1.5 py-2 text-center w-[42px]">
                            রোল
                          </th>
                          <th className="border border-slate-900 px-2 py-2 text-center min-w-[125px]">
                            নাম
                          </th>
                          <th className="border border-slate-900 px-2 py-2 text-center min-w-[105px]">
                            পিতা
                          </th>
                          <th className="border border-slate-900 px-2 py-2 text-center min-w-[105px]">
                            মাতা
                          </th>
                          <th className="border border-slate-900 px-1.5 py-2 text-center w-[105px]">
                            মোবাইল
                          </th>
                          <th className="border border-slate-900 px-1.5 py-2 text-center w-[95px]">
                            স্বাক্ষর
                          </th>
                          <th className="border border-slate-900 px-1 py-2 text-center w-[38px]">
                            ছাত্র
                          </th>
                          <th className="border border-slate-900 px-1 py-2 text-center w-[38px]">
                            অভি
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map((row, idx) => {
                          if (!row) {
                            // Blank row for new admissions tomorrow
                            const blankRoll =
                              block.totalClassStudents +
                              block.pageIndexInClass * rowsPerPage +
                              idx -
                              block.rows.filter(Boolean).length +
                              1;
                            const fallbackNum =
                              block.rows.slice(0, idx).filter((r) => !r).length +
                              block.totalClassStudents +
                              1;
                            void blankRoll;
                            return (
                              <tr key={`blank-${block.classId}-${pIdx}-${idx}`} className="h-[34px] bg-white">
                                <td className="border border-slate-900 px-1.5 py-1 text-center text-xs font-semibold text-slate-500">
                                  {block.pageIndexInClass === block.totalPagesInClass - 1
                                    ? toBengaliRoll(fallbackNum)
                                    : ''}
                                </td>
                                <td className="border border-slate-900 px-2 py-1" />
                                <td className="border border-slate-900 px-2 py-1" />
                                <td className="border border-slate-900 px-2 py-1" />
                                <td className="border border-slate-900 px-1.5 py-1" />
                                <td className="border border-slate-900 px-1.5 py-1" />
                                <td className="border border-slate-900 px-1 py-1 text-center">
                                  <span className="inline-block w-3.5 h-3.5 border border-slate-800 rounded-[2px]" />
                                </td>
                                <td className="border border-slate-900 px-1 py-1 text-center">
                                  <span className="inline-block w-3.5 h-3.5 border border-slate-800 rounded-[2px]" />
                                </td>
                              </tr>
                            );
                          }

                          const d = getRowDraft(row);
                          return (
                            <tr
                              key={row.studentId}
                              className={`${idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'} h-[36px] text-[11px]`}
                            >
                              {/* রোল */}
                              <td className="border border-slate-900 px-1.5 py-1 text-center font-bold text-slate-950 whitespace-nowrap">
                                {toBengaliRoll(row.roll)}
                              </td>

                              {/* নাম */}
                              <td className="border border-slate-900 px-2 py-1 text-left">
                                <div className="font-bold text-slate-950 leading-tight">
                                  {row.nameBn}
                                </div>
                                {showPrevInfo && row.fromClassNameBn && (
                                  <div className="text-[8.5px] text-slate-500 leading-tight">
                                    পূর্ব: {row.fromClassNameBn.replace(' শ্রেণি', '')}, রোল{' '}
                                    {toBengaliRoll(row.fromRoll || 0)}
                                    {row.meritPosition
                                      ? ` (${toBengaliOrdinal(row.meritPosition)})`
                                      : ''}
                                  </div>
                                )}
                              </td>

                              {/* পিতা */}
                              <td className="border border-slate-900 px-1.5 py-1">
                                <span className="hidden print:inline text-[10.5px] text-slate-900">
                                  {d.fatherNameBn}
                                </span>
                                <input
                                  type="text"
                                  value={d.fatherNameBn}
                                  disabled={readOnly}
                                  onChange={(e) =>
                                    updateRowDraft(row, { fatherNameBn: e.target.value })
                                  }
                                  placeholder="পিতার নাম..."
                                  className="print:hidden w-full bg-transparent border-b border-transparent focus:border-indigo-400 focus:bg-indigo-50/40 outline-none text-[11px] text-slate-900 px-0.5 py-0.5"
                                />
                              </td>

                              {/* মাতা */}
                              <td className="border border-slate-900 px-1.5 py-1">
                                <span className="hidden print:inline text-[10.5px] text-slate-900">
                                  {d.motherNameBn}
                                </span>
                                <input
                                  type="text"
                                  value={d.motherNameBn}
                                  disabled={readOnly}
                                  onChange={(e) =>
                                    updateRowDraft(row, { motherNameBn: e.target.value })
                                  }
                                  placeholder="মাতার নাম..."
                                  className="print:hidden w-full bg-transparent border-b border-transparent focus:border-indigo-400 focus:bg-indigo-50/40 outline-none text-[11px] text-slate-900 px-0.5 py-0.5"
                                />
                              </td>

                              {/* মোবাইল */}
                              <td className="border border-slate-900 px-1.5 py-1">
                                <span className="hidden print:inline text-[10.5px] text-slate-900 tabular-nums">
                                  {d.mobile}
                                </span>
                                <input
                                  type="text"
                                  value={d.mobile}
                                  disabled={readOnly}
                                  onChange={(e) =>
                                    updateRowDraft(row, { mobile: e.target.value })
                                  }
                                  placeholder="01XXXXXXXXX"
                                  className="print:hidden w-full bg-transparent border-b border-transparent focus:border-indigo-400 focus:bg-indigo-50/40 outline-none text-[11px] text-slate-900 tabular-nums px-0.5 py-0.5"
                                />
                              </td>

                              {/* স্বাক্ষর */}
                              <td className="border border-slate-900 px-1.5 py-1" />

                              {/* ছাত্র (বই গ্রহণ) */}
                              <td className="border border-slate-900 px-1 py-1 text-center">
                                <label className="inline-flex items-center justify-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={d.studentReceived}
                                    disabled={readOnly}
                                    onChange={(e) =>
                                      updateRowDraft(row, { studentReceived: e.target.checked })
                                    }
                                    className="print:hidden w-3.5 h-3.5 rounded accent-emerald-700 cursor-pointer"
                                  />
                                  <span
                                    className={`hidden print:inline-flex items-center justify-center w-3.5 h-3.5 border border-slate-900 rounded-[2px] text-[10px] font-bold leading-none ${
                                      d.studentReceived ? 'bg-slate-900 text-white' : ''
                                    }`}
                                  >
                                    {d.studentReceived ? '✓' : ''}
                                  </span>
                                </label>
                              </td>

                              {/* অভি (অভিভাবক উপস্থিত/স্বাক্ষর) */}
                              <td className="border border-slate-900 px-1 py-1 text-center">
                                <label className="inline-flex items-center justify-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={d.guardianReceived}
                                    disabled={readOnly}
                                    onChange={(e) =>
                                      updateRowDraft(row, { guardianReceived: e.target.checked })
                                    }
                                    className="print:hidden w-3.5 h-3.5 rounded accent-indigo-700 cursor-pointer"
                                  />
                                  <span
                                    className={`hidden print:inline-flex items-center justify-center w-3.5 h-3.5 border border-slate-900 rounded-[2px] text-[10px] font-bold leading-none ${
                                      d.guardianReceived ? 'bg-slate-900 text-white' : ''
                                    }`}
                                  >
                                    {d.guardianReceived ? '✓' : ''}
                                  </span>
                                </label>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* FOOTER INSTRUCTIONS & SIGNATURES */}
                    <div className="mt-3 pt-1 flex-1 flex flex-col justify-end">
                      <p className="text-[9.5px] sm:text-[10px] text-slate-700 text-center mb-2">
                        নির্দেশনা: বই প্রদানের সময় শিক্ষার্থীর পিতা ও মাতার পূর্ণ নাম, সচল মোবাইল নম্বর ও প্রাপকের স্বাক্ষর সংগ্রহ করে “ছাত্র” ও “অভি” ঘরে টিক (✓) চিহ্ন দিন।
                      </p>

                      <div className="grid grid-cols-3 gap-5 items-end pt-6 pb-1 text-center text-[10px] sm:text-[11px] font-bold text-slate-900">
                        <div className="flex flex-col items-center">
                          <div className="w-36 border-t border-dashed border-slate-800 pt-1">
                            দায়িত্বশীল শিক্ষকের স্বাক্ষর
                          </div>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="w-36 border-t border-dashed border-slate-800 pt-1">
                            বিতরণ তদারককারীর স্বাক্ষর
                          </div>
                        </div>
                        <div className="flex flex-col items-center relative">
                          {principalSigUrl && (
                            <img
                              src={principalSigUrl}
                              alt="প্রধান শিক্ষকের স্বাক্ষর"
                              referrerPolicy="no-referrer"
                              className="h-8 object-contain -mb-1 pointer-events-none"
                            />
                          )}
                          <div className="w-40 border-t border-dashed border-slate-800 pt-1">
                            প্রধান শিক্ষকের স্বাক্ষর ও সিল
                          </div>
                        </div>
                      </div>

                      <div className="mt-1 pt-1 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-600 tabular-nums">
                        <span>
                          {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'} · বই বিতরণী রেজিস্টার ({targetYear})
                        </span>
                        <span>
                          {block.classNameBn} · পৃষ্ঠা {toBengaliNumber(block.pageIndexInClass + 1)} /{' '}
                          {toBengaliNumber(block.totalPagesInClass)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ACADEMIC YEAR ROLLOVER (2026 -> 2027)                      */}
      {/* ================================================================= */}
      {activeTab === 'session_rollover' && (
        <div className="no-print space-y-5">
          {/* Active Transition Status / Rollback Card */}
          {isAlreadyRolledOver && transition ? (
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-emerald-950 font-serif font-bold text-base">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>
                    {transition.targetYear} শিক্ষাবর্ষ সফলভাবে চালু রয়েছে!
                  </span>
                </div>
                <p className="text-xs text-emerald-900">
                  {toBengaliNumber(transition.totalStudents)} জন শিক্ষার্থীকে {transition.sourceYear} শিক্ষাবর্ষ থেকে{' '}
                  <strong>{transition.targetYear}</strong> শিক্ষাবর্ষে উন্নীত করা হয়েছে ({toBengaliNumber(transition.promotedCount)} জন উত্তীর্ণ,{' '}
                  {toBengaliNumber(transition.graduatedCount)} জন ১০ম উত্তীর্ণ/বিদায়ী)।{' '}
                  {transition.promotedBy ? `বাস্তবায়নকারী: ${transition.promotedBy}।` : ''}
                </p>
                <p className="text-[11px] text-emerald-800">
                  আপনার {transition.sourceYear} শিক্ষাবর্ষের সকল পরীক্ষার নম্বর ও ফলাফল অক্ষতভাবে সংরক্ষিত আছে — প্রয়োজনে শিক্ষাবর্ষ ড্রপডাউন থেকে যেকোনো সময় দেখতে পারবেন।
                </p>
              </div>
              {!readOnly && (
                <div className="shrink-0">
                  {!confirmRollbackOpen ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRollbackOpen(true)}
                      className="inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-bold border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5 mr-1.5" />
                      পূর্বাবস্থায় ফিরুন ({transition.sourceYear})
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 bg-white border border-rose-300 rounded-xl p-2.5">
                      <span className="text-[11px] font-bold text-rose-900">
                        সবাইকে {transition.sourceYear}-এ ফেরাবেন?
                      </span>
                      <button
                        type="button"
                        disabled={isProcessingRollover}
                        onClick={handleRollback}
                        className="px-3 py-1 rounded-md text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                      >
                        {isProcessingRollover ? 'ফিরানো হচ্ছে...' : 'হ্যাঁ, ফিরান'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRollbackOpen(false)}
                        className="px-2.5 py-1 rounded-md text-xs font-bold border border-slate-300 text-slate-700 cursor-pointer"
                      >
                        বাতিল
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-5 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-serif font-bold text-amber-950 text-base">
                    <GraduationCap className="w-5 h-5 text-amber-700 shrink-0" />
                    <span>
                      নতুন শিক্ষাবর্ষ ({targetYear}) চালুর চূড়ান্ত প্রস্তুতি
                    </span>
                  </div>
                  <p className="text-xs text-amber-900">
                    নিচের তালিকায় প্রতিটি শিক্ষার্থীর উত্তীর্ণ শ্রেণি ও মেধাভিত্তিক নতুন রোল যাচাই করে নিন। “সকল শ্রেণি {targetYear}-এ উন্নীত করুন” বাটনে ক্লিক করলেই পুরো সিস্টেম (ড্যাশবোর্ড, হাজিরা, মার্ক এন্ট্রি, ফি, আইডি কার্ড) সাথে সাথে <strong>{targetYear}</strong> শিক্ষাবর্ষে চালু হয়ে যাবে।{' '}
                    <strong>{sourceYear} শিক্ষাবর্ষের কোনো রেজাল্ট বা নম্বর মুছে যাবে না।</strong>
                  </p>
                  {uniformMarksClasses.length > 0 && (
                    <div className="mt-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>সতর্কতা (একই নম্বর শনাক্ত হয়েছে):</strong>{' '}
                        {uniformMarksClasses.join(', ')} শ্রেণিতে সকল শিক্ষার্থীর মোট নম্বর এখন হুবহু একই দেখাচ্ছে। চূড়ান্ত প্রমোশন দেওয়ার আগে প্রকৃত বার্ষিক পরীক্ষার নম্বর <strong>ক্লাউড সিঙ্ক / মার্ক এন্ট্রি</strong> থেকে আপডেট আছে কি না নিশ্চিত করুন, অথবা নিচের তালিকা থেকে নতুন রোল যাচাই করে নিন।
                      </span>
                    </div>
                  )}
                </div>

                {!readOnly && (
                  <div className="shrink-0">
                    {!confirmRolloverOpen ? (
                      <button
                        type="button"
                        onClick={() => setConfirmRolloverOpen(true)}
                        disabled={planSummary.total === 0}
                        className="inline-flex items-center px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1.5" />
                        সকল শ্রেণি {targetYear}-এ উন্নীত ও চালু করুন
                      </button>
                    ) : (
                      <div className="bg-white border-2 border-emerald-500 rounded-xl p-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-emerald-950">
                          {toBengaliNumber(planSummary.total)} জনকে {targetYear}-এ বিন্যস্ত করবেন?
                        </span>
                        <button
                          type="button"
                          disabled={isProcessingRollover}
                          onClick={handleExecuteRollover}
                          className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                        >
                          {isProcessingRollover ? (
                            <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          )}
                          নিশ্চিত করুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRolloverOpen(false)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Rollover KPI Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center tabular-nums">
                <div className="bg-white rounded-xl border border-amber-200 px-3 py-2">
                  <div className="text-[11px] font-semibold text-slate-600">মোট প্রক্রিয়াজাত</div>
                  <div className="text-base font-bold text-slate-900">
                    {toBengaliNumber(planSummary.total)} জন
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-emerald-200 px-3 py-2">
                  <div className="text-[11px] font-semibold text-emerald-800">পরবর্তী শ্রেণিতে উত্তীর্ণ</div>
                  <div className="text-base font-bold text-emerald-900">
                    {toBengaliNumber(planSummary.promoted)} জন
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-indigo-200 px-3 py-2">
                  <div className="text-[11px] font-semibold text-indigo-800">১০ম উত্তীর্ণ (বিদায়ী)</div>
                  <div className="text-base font-bold text-indigo-950">
                    {toBengaliNumber(planSummary.graduated)} জন
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 px-3 py-2">
                  <div className="text-[11px] font-semibold text-slate-600">স্থগিত / বাদ রাখা</div>
                  <div className="text-base font-bold text-slate-800">
                    {toBengaliNumber(planSummary.skipped)} জন
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Promotion Preview Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                শ্রেণি ও মেধাভিত্তিক প্রমোশন প্রিভিউ ({sourceYear} → {targetYear})
              </h3>
              <select
                value={rolloverFilterClassId}
                onChange={(e) => setRolloverFilterClassId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                <option value="all">সকল শ্রেণি ({toBengaliNumber(promotionPlan.length)} জন)</option>
                {sortedClasses.map((cls) => {
                  const cnt = promotionPlan.filter((r) => r.fromClassId === cls.id).length;
                  if (cnt === 0) return null;
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.nameBn} ({toBengaliNumber(cnt)} জন)
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                    <th className="px-3 py-2.5 text-center">অন্তর্ভুক্ত</th>
                    <th className="px-3 py-2.5 text-left">শিক্ষার্থীর নাম</th>
                    <th className="px-3 py-2.5 text-center">পূর্বের শ্রেণি ও রোল ({sourceYear})</th>
                    <th className="px-3 py-2.5 text-center">সম্মিলিত নম্বর / মেধা</th>
                    <th className="px-3 py-2.5 text-center">নতুন শ্রেণি ({targetYear})</th>
                    <th className="px-3 py-2.5 text-center">নতুন রোল ({targetYear})</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPlan.map((row, idx) => (
                    <tr
                      key={row.student.id}
                      className={`border-b border-slate-100 ${
                        row.skip
                          ? 'bg-slate-50 opacity-55'
                          : idx % 2 === 1
                          ? 'bg-slate-50/50'
                          : 'bg-white'
                      }`}
                    >
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={!row.skip}
                          disabled={readOnly || isAlreadyRolledOver}
                          onChange={(e) =>
                            setRolloverOverrides((prev) => ({
                              ...prev,
                              [row.student.id]: {
                                ...prev[row.student.id],
                                skip: !e.target.checked,
                              },
                            }))
                          }
                          className="w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900">
                        {row.student.nameBn}
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700">
                        {row.fromClassNameBn} — রোল {toBengaliRoll(row.fromRoll)}
                      </td>
                      <td className="px-3 py-2 text-center text-slate-700">
                        {row.grandTotal !== null ? (
                          <span>
                            {toBengaliNumber(row.grandTotal)}{' '}
                            {row.meritPosition ? (
                              <span className="text-[11px] font-bold text-indigo-700">
                                ({toBengaliOrdinal(row.meritPosition)})
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <select
                          value={row.toClassId}
                          disabled={readOnly || isAlreadyRolledOver || row.skip}
                          onChange={(e) =>
                            setRolloverOverrides((prev) => ({
                              ...prev,
                              [row.student.id]: {
                                ...prev[row.student.id],
                                toClassId: e.target.value,
                              },
                            }))
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-emerald-950"
                        >
                          {sortedClasses.map((cls) => (
                            <option key={cls.id} value={cls.id}>
                              {cls.nameBn}
                            </option>
                          ))}
                          <option value={GRADUATED_CLASS_ID}>{GRADUATED_CLASS_LABEL_BN}</option>
                        </select>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="number"
                          min={1}
                          max={999}
                          value={row.toRoll}
                          disabled={readOnly || isAlreadyRolledOver || row.skip}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (Number.isFinite(val) && val > 0) {
                              setRolloverOverrides((prev) => ({
                                ...prev,
                                [row.student.id]: {
                                  ...prev[row.student.id],
                                  toRoll: val,
                                },
                              }));
                            }
                          }}
                          className="w-16 text-center rounded-md border border-slate-300 px-2 py-1 text-xs font-bold text-slate-900"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

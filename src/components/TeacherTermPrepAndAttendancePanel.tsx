import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CalendarCheck2,
  CheckCircle2,
  ClipboardList,
  Eye,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  WifiOff,
  Upload,
  FileSpreadsheet,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PrepExamMarks } from '../types';
import { normalizeBengaliDigits, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { normalizeAcademicYearKey } from '../utils/examRecordsMerge';
import {
  buildFinalMeritSlipId,
  computeClassFinalMeritSummaries,
  formatSlipMarkDisplay,
  parseOptionalNumericInput,
} from '../utils/finalMeritSlip';
import {
  MAX_ATTENDANCE_CSV_BYTES,
  buildSampleAttendanceCsv,
  parseAttendanceCsvText,
  triggerCsvFileDownload,
} from '../utils/attendanceCsvParser';

type PanelTab = 'attendance' | 'past_terms' | 'prep_midterms';
type PrepScope = 'term_1' | 'term_2' | 'term_annual' | 'all';

interface TeacherTermPrepAndAttendancePanelProps {
  assignedClassIds?: string[];
  staffDisplayName?: string;
  initialTab?: PanelTab;
  readOnly?: boolean;
}

export const TeacherTermPrepAndAttendancePanel: React.FC<TeacherTermPrepAndAttendancePanelProps> = ({
  assignedClassIds = [],
  staffDisplayName,
  initialTab = 'attendance',
  readOnly = false,
}) => {
  const {
    classes,
    students,
    examTerms,
    examRecords,
    finalMeritSlips,
    selectedYear,
    getCalculatedResultsForClass,
    calculateStudentAttendanceMetrics,
    saveBatchTermAttendance,
    saveBatchFinalMeritSlips,
    marksSyncStatus,
    marksSyncError,
    marksSyncFailureKind,
    pendingMarksCount,
    flushPendingMarksSync,
    lastMarksSyncedAt,
  } = useSchool();

  const normalizedSelectedYear = useMemo(
    () => normalizeAcademicYearKey(selectedYear) || '২০২৬',
    [selectedYear]
  );
  const asciiSelectedYear = useMemo(
    () => normalizeBengaliDigits(normalizedSelectedYear),
    [normalizedSelectedYear]
  );

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)),
    [classes]
  );

  const defaultClassId = useMemo(() => {
    if (assignedClassIds.length > 0) {
      const m = sortedClasses.find((c) => assignedClassIds.includes(c.id));
      if (m) return m.id;
    }
    return sortedClasses[0]?.id || 'class_4';
  }, [assignedClassIds, sortedClasses]);

  const [activeTab, setActiveTab] = useState<PanelTab>(initialTab);
  const [classId, setClassId] = useState<string>(defaultClassId);
  const [section, setSection] = useState<string>('');
  const [examId, setExamId] = useState<string>(
    examTerms.find((t) => t.id === 'term_annual')?.id ||
      examTerms.find((t) => t.id === 'term_2')?.id ||
      examTerms[0]?.id ||
      'term_2'
  );
  const [prepScope, setPrepScope] = useState<PrepScope>('term_1');

  const [bulkWorkingDays, setBulkWorkingDays] = useState<string>('');
  const [attendanceDrafts, setAttendanceDrafts] = useState<
    Record<string, { workingDays: string; attendance: string }>
  >({});

  const [termDrafts, setTermDrafts] = useState<
    Record<string, { sem1: string; sem2: string; sem3: string }>
  >({});

  const [prepDrafts, setPrepDrafts] = useState<
    Record<
      string,
      {
        term1Mid1: string;
        term1Mid2: string;
        term2Mid1: string;
        term2Mid2: string;
        annualMid1: string;
        annualMid2: string;
      }
    >
  >({});

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isImportingCsv, setIsImportingCsv] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const attendanceCsvInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!classId && defaultClassId) {
      setClassId(defaultClassId);
    }
  }, [classId, defaultClassId]);

  const classStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.classId === classId &&
            (!section || section === 'all' || s.section === section) &&
            (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normalizedSelectedYear)
        )
        .sort((a, b) => (Number(a.roll) || 0) - (Number(b.roll) || 0)),
    [students, classId, section, normalizedSelectedYear]
  );

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    students
      .filter((s) => s.classId === classId)
      .forEach((s) => {
        if (s.section) set.add(s.section);
      });
    return Array.from(set).sort();
  }, [students, classId]);

  // Hydrate Attendance drafts from examRecords whenever class/section/exam/year or records update
  useEffect(() => {
    const next: Record<string, { workingDays: string; attendance: string }> = {};
    for (const stu of classStudents) {
      const rec =
        examRecords[`${stu.id}_${examId}_${normalizedSelectedYear}`] ||
        examRecords[`${stu.id}_${examId}_${asciiSelectedYear}`] ||
        examRecords[`${stu.id}_${examId}_${selectedYear}`];
      next[stu.id] = {
        workingDays:
          rec?.workingDays !== undefined && rec?.workingDays !== null ? String(rec.workingDays) : '',
        attendance:
          rec?.attendance !== undefined && rec?.attendance !== null ? String(rec.attendance) : '',
      };
    }
    setAttendanceDrafts(next);
  }, [classStudents, examId, selectedYear, normalizedSelectedYear, asciiSelectedYear, examRecords]);

  // Compute live merit summaries for past-term & prep tabs
  const meritSummaries = useMemo(() => {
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

  // Hydrate Past Term Totals + Prep Midterm drafts
  useEffect(() => {
    const nextTerm: Record<string, { sem1: string; sem2: string; sem3: string }> = {};
    const nextPrep: Record<
      string,
      {
        term1Mid1: string;
        term1Mid2: string;
        term2Mid1: string;
        term2Mid2: string;
        annualMid1: string;
        annualMid2: string;
      }
    > = {};

    for (const stu of classStudents) {
      const slip = finalMeritSlips[buildFinalMeritSlipId(stu.id, selectedYear)];
      nextTerm[stu.id] = {
        sem1:
          slip?.sem1TotalOverride !== undefined && slip?.sem1TotalOverride !== null
            ? String(slip.sem1TotalOverride)
            : '',
        sem2:
          slip?.sem2TotalOverride !== undefined && slip?.sem2TotalOverride !== null
            ? String(slip.sem2TotalOverride)
            : '',
        sem3:
          slip?.sem3TotalOverride !== undefined && slip?.sem3TotalOverride !== null
            ? String(slip.sem3TotalOverride)
            : '',
      };

      const p = slip?.prepExams;
      nextPrep[stu.id] = {
        term1Mid1: p?.term1Mid1 !== undefined && p?.term1Mid1 !== null ? String(p.term1Mid1) : '',
        term1Mid2: p?.term1Mid2 !== undefined && p?.term1Mid2 !== null ? String(p.term1Mid2) : '',
        term2Mid1: p?.term2Mid1 !== undefined && p?.term2Mid1 !== null ? String(p.term2Mid1) : '',
        term2Mid2: p?.term2Mid2 !== undefined && p?.term2Mid2 !== null ? String(p.term2Mid2) : '',
        annualMid1: p?.annualMid1 !== undefined && p?.annualMid1 !== null ? String(p.annualMid1) : '',
        annualMid2: p?.annualMid2 !== undefined && p?.annualMid2 !== null ? String(p.annualMid2) : '',
      };
    }

    setTermDrafts(nextTerm);
    setPrepDrafts(nextPrep);
  }, [classStudents, finalMeritSlips, selectedYear]);

  const showNotice = (ok: boolean, text: string) => {
    setFeedback({ ok, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const parseIntOrUndef = (raw: string): number | undefined => {
    const clean = normalizeBengaliDigits(String(raw ?? '')).trim();
    if (!clean) return undefined;
    const n = parseInt(clean, 10);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.min(366, n);
  };

  const handleApplyBulkWorkingDays = () => {
    const parsed = parseIntOrUndef(bulkWorkingDays);
    if (parsed === undefined || parsed <= 0) {
      showNotice(false, 'অনুগ্রহ করে ১ বা তার বেশি একটি সঠিক কার্যদিবসের সংখ্যা লিখুন।');
      return;
    }
    setAttendanceDrafts((prev) => {
      const next = { ...prev };
      for (const stu of classStudents) {
        const cur = next[stu.id] || { workingDays: '', attendance: '' };
        next[stu.id] = {
          ...cur,
          workingDays: String(parsed),
        };
      }
      return next;
    });
    showNotice(
      true,
      `সকল শিক্ষার্থীর মোট কার্যদিবস ${toBengaliNumber(parsed)} দিন সেট করা হয়েছে — এবার উপস্থিতি দিয়ে সংরক্ষণ করুন।`
    );
  };

  const handlePullFromDailyAttendance = () => {
    let foundCount = 0;
    setAttendanceDrafts((prev) => {
      const next = { ...prev };
      for (const stu of classStudents) {
        const metrics = calculateStudentAttendanceMetrics(stu.id, classId, selectedYear);
        if (metrics.totalWorkingDays > 0) {
          foundCount++;
          next[stu.id] = {
            workingDays: String(metrics.totalWorkingDays),
            attendance: String(metrics.presentDays),
          };
        }
      }
      return next;
    });
    if (foundCount > 0) {
      showNotice(
        true,
        `${toBengaliNumber(foundCount)} জন শিক্ষার্থীর দৈনিক হাজিরা থেকে প্রকৃত উপস্থিতি আনা হয়েছে। "সংরক্ষণ ও সিঙ্ক করুন" চাপুন।`
      );
    } else {
      showNotice(
        false,
        'এই শ্রেণির জন্য এখনো দৈনিক হাজিরার রেকর্ড পাওয়া যায়নি। সরাসরি মোট কার্যদিবস ও উপস্থিতি ইনপুট দিন।'
      );
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildSampleAttendanceCsv({
      students: classStudents,
      examRecords,
      examId,
      academicYear: normalizedSelectedYear,
    });
    const clsName = (classes.find((c) => c.id === classId)?.nameBn || 'শ্রেণি').replace(/\s+/g, '_');
    triggerCsvFileDownload(csv, `হাজিরা_নমুনা_${clsName}_${normalizedSelectedYear}.csv`);
  };

  const handleAttendanceCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_ATTENDANCE_CSV_BYTES) {
      showNotice(false, 'ফাইলের আকার ২ মেগাবাইটের বেশি হওয়া যাবে না।');
      return;
    }

    setIsImportingCsv(true);
    try {
      const text = await file.text();
      const parsed = parseAttendanceCsvText(text, classStudents);
      if (parsed.errorMessage) {
        showNotice(false, parsed.errorMessage);
        return;
      }
      if (parsed.entries.length === 0) {
        showNotice(
          false,
          'নির্বাচিত শ্রেণির কোনো শিক্ষার্থীর রোল বা নামের সাথে সিএসভি ফাইলের মিল পাওয়া যায়নি।'
        );
        return;
      }

      setAttendanceDrafts((prev) => {
        const next = { ...prev };
        for (const item of parsed.entries) {
          const cur = next[item.studentId] || { workingDays: '', attendance: '' };
          next[item.studentId] = {
            workingDays: item.workingDays !== undefined ? String(item.workingDays) : cur.workingDays,
            attendance: item.attendance !== undefined ? String(item.attendance) : cur.attendance,
          };
        }
        return next;
      });

      const { savedCount, synced, message: syncErrMsg } = await saveBatchTermAttendance({
        examId,
        academicYear: normalizedSelectedYear,
        classId,
        entries: parsed.entries.map((item) => ({
          studentId: item.studentId,
          section: item.section,
          ...(item.workingDays !== undefined ? { workingDays: item.workingDays } : {}),
          ...(item.attendance !== undefined ? { attendance: item.attendance } : {}),
        })),
      });

      const unmatchedNote =
        parsed.unmatchedRows.length > 0
          ? ` (মেলেনি ${toBengaliNumber(parsed.unmatchedRows.length)} সারি)`
          : '';
      const examName = examTerms.find((t) => t.id === examId)?.nameBn || 'নির্বাচিত পরীক্ষা';
      if (synced) {
        showNotice(
          true,
          `${examName}-এ CSV থেকে ${toBengaliNumber(savedCount)} জন শিক্ষার্থীর উপস্থিতি রিকভার হয়ে রেজাল্ট কার্ডে সংরক্ষিত ও সিঙ্ক হয়েছে!${unmatchedNote}`
        );
      } else {
        showNotice(
          false,
          syncErrMsg ||
            `CSV থেকে ${toBengaliNumber(savedCount)} জন শিক্ষার্থীর উপস্থিতি লোড হয়েছে, তবে সার্ভারে সিঙ্ক হয়নি — সংরক্ষণ চাপুন।${unmatchedNote}`
        );
      }
    } catch {
      showNotice(false, 'সিএসভি ফাইল পড়তে সমস্যা হয়েছে। সঠিক UTF-8 CSV ফাইল দিন।');
    } finally {
      setIsImportingCsv(false);
    }
  };

  const handleSaveAttendance = async () => {
    const entries: Array<{
      studentId: string;
      section?: string;
      workingDays?: number;
      attendance?: number;
    }> = [];

    for (const stu of classStudents) {
      const row = attendanceDrafts[stu.id];
      if (!row) continue;
      const wd = parseIntOrUndef(row.workingDays);
      const attRaw = parseIntOrUndef(row.attendance);
      if (wd === undefined && attRaw === undefined) continue;
      const att = wd !== undefined && attRaw !== undefined ? Math.min(wd, attRaw) : attRaw;
      entries.push({
        studentId: stu.id,
        section: stu.section || 'ক',
        ...(wd !== undefined ? { workingDays: wd } : {}),
        ...(att !== undefined ? { attendance: att } : {}),
      });
    }

    if (entries.length === 0) {
      showNotice(false, 'সংরক্ষণের আগে অন্তত একজন শিক্ষার্থীর কার্যদিবস বা উপস্থিতি লিখুন।');
      return;
    }

    setIsSaving(true);
    try {
      const { savedCount, synced, message: syncErrMsg } = await saveBatchTermAttendance({
        examId,
        academicYear: selectedYear,
        classId,
        entries,
      });
      const examName = examTerms.find((t) => t.id === examId)?.nameBn || 'নির্বাচিত পরীক্ষা';
      if (synced) {
        showNotice(
          true,
          `${examName}-এর ${toBengaliNumber(savedCount)} জন শিক্ষার্থীর উপস্থিতি তথ্য সংরক্ষিত ও রেজাল্ট কার্ডে সিঙ্ক হয়েছে।`
        );
      } else {
        showNotice(
          false,
          syncErrMsg ||
            `${examName}-এর ${toBengaliNumber(savedCount)} জন শিক্ষার্থীর উপস্থিতি এই ডিভাইসে সংরক্ষিত হয়েছে, তবে সার্ভারে সিঙ্ক হয়নি — আবার চেষ্টা করুন।`
        );
      }
    } catch {
      showNotice(false, 'উপস্থিতি সংরক্ষণে ত্রুটি হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePastTerms = async () => {
    if (classStudents.length === 0) return;
    setIsSaving(true);
    try {
      const items = classStudents.map((stu) => {
        const draft = termDrafts[stu.id] || { sem1: '', sem2: '', sem3: '' };
        return {
          studentId: stu.id,
          classId,
          section: stu.section || 'ক',
          academicYear: selectedYear,
          sem1TotalOverride: draft.sem1.trim() === '' ? null : parseOptionalNumericInput(draft.sem1),
          sem2TotalOverride: draft.sem2.trim() === '' ? null : parseOptionalNumericInput(draft.sem2),
          sem3TotalOverride: draft.sem3.trim() === '' ? null : parseOptionalNumericInput(draft.sem3),
          updatedBy: staffDisplayName,
        };
      });
      const count = await saveBatchFinalMeritSlips(items);
      showNotice(
        true,
        `${toBengaliNumber(count)} জন শিক্ষার্থীর ১ম ও ২য় সাময়িক (ও বার্ষিক) মোট নম্বর সংরক্ষিত ও চূড়ান্ত মেধাক্রমে যুক্ত হয়েছে।`
      );
    } catch {
      showNotice(false, 'টার্ম মোট নম্বর সংরক্ষণে সমস্যা হয়েছে।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePrepMidterms = async () => {
    if (classStudents.length === 0) return;
    setIsSaving(true);
    try {
      const items = classStudents.map((stu) => {
        const d = prepDrafts[stu.id];
        const prepExams: PrepExamMarks = {
          term1Mid1: d?.term1Mid1.trim() ? parseOptionalNumericInput(d.term1Mid1) : null,
          term1Mid2: d?.term1Mid2.trim() ? parseOptionalNumericInput(d.term1Mid2) : null,
          term2Mid1: d?.term2Mid1.trim() ? parseOptionalNumericInput(d.term2Mid1) : null,
          term2Mid2: d?.term2Mid2.trim() ? parseOptionalNumericInput(d.term2Mid2) : null,
          annualMid1: d?.annualMid1.trim() ? parseOptionalNumericInput(d.annualMid1) : null,
          annualMid2: d?.annualMid2.trim() ? parseOptionalNumericInput(d.annualMid2) : null,
        };
        return {
          studentId: stu.id,
          classId,
          section: stu.section || 'ক',
          academicYear: selectedYear,
          prepExams,
          updatedBy: staffDisplayName,
        };
      });
      const count = await saveBatchFinalMeritSlips(items);
      showNotice(
        true,
        `${toBengaliNumber(count)} জন শিক্ষার্থীর পূর্ব-প্রস্তুতিমূলক (মিডটার্ম) পরীক্ষার প্রাপ্ত মোট নম্বর সংরক্ষিত হয়েছে।`
      );
    } catch {
      showNotice(false, 'প্রস্তুতিমূলক পরীক্ষার নম্বর সংরক্ষণে সমস্যা হয়েছে।');
    } finally {
      setIsSaving(false);
    }
  };

  const summaryByStudentId = useMemo(
    () => new Map(meritSummaries.map((s) => [s.student.id, s])),
    [meritSummaries]
  );

  const selectedClassObj = sortedClasses.find((c) => c.id === classId);
  const attendanceEnteredCount = useMemo(
    () =>
      classStudents.filter((s) => {
        const d = attendanceDrafts[s.id];
        return d && (d.workingDays.trim() !== '' || d.attendance.trim() !== '');
      }).length,
    [classStudents, attendanceDrafts]
  );

  return (
    <section
      id="teacher-term-prep-attendance-panel"
      className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs"
    >
      {/* Header & Section Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base sm:text-lg font-serif font-bold text-[#0F1E3D]">
              টার্ম নম্বর, প্রস্তুতিমূলক (মিডটার্ম) ও শিক্ষার্থীর উপস্থিতি এন্ট্রি
            </h3>
            {readOnly ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-950">
                <Eye className="w-3 h-3" />
                শুধুমাত্র দেখুন
              </span>
            ) : marksSyncStatus === 'error' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-50 border border-rose-300 text-[11px] font-bold text-rose-800">
                <WifiOff className="w-3 h-3" />
                সিঙ্ক বাকি ({toBengaliNumber(pendingMarksCount)})
              </span>
            ) : marksSyncStatus === 'synced' && lastMarksSyncedAt ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                <CheckCircle2 className="w-3 h-3" />
                সিঙ্ক সম্পন্ন ({lastMarksSyncedAt})
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            বিগত ১ম ও ২য় সাময়িক মোট নম্বর, প্রতিটি টার্মের আগের ২টি সম্মিলিত ১-দিনের মিডটার্ম নম্বর এবং রেজাল্ট কার্ডের নিচের প্রকৃত উপস্থিতি তথ্য এখান থেকেই সংরক্ষণ করুন।
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50 gap-1 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'attendance'
                ? 'bg-[#0F1E3D] text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            <span>রেজাল্ট কার্ড উপস্থিতি</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('past_terms')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'past_terms'
                ? 'bg-emerald-800 text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>বিগত ২ টার্ম মোট নম্বর</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('prep_midterms')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'prep_midterms'
                ? 'bg-indigo-800 text-white'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>প্রস্তুতিমূলক (মিডটার্ম ৬টি)</span>
          </button>
        </div>
      </div>

      {/* Common Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শ্রেণি নির্বাচন</label>
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSection('');
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
          >
            {sortedClasses.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.nameBn}
                {assignedClassIds.includes(cls.id) ? ' ★ নির্ধারিত' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শাখা</label>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
          >
            <option value="">সকল শাখা ({toBengaliNumber(classStudents.length)} জন)</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                {sec} শাখা
              </option>
            ))}
          </select>
        </div>

        {activeTab === 'attendance' && (
          <div className="sm:col-span-1 lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              কোন পরীক্ষার রেজাল্ট কার্ডের উপস্থিতি?
            </label>
            <select
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-indigo-950"
            >
              {examTerms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.nameBn} ({selectedYear})
                </option>
              ))}
            </select>
          </div>
        )}

        {activeTab === 'prep_midterms' && (
          <div className="sm:col-span-1 lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              কোন সেমিস্টার / পরীক্ষার পূর্ব-প্রস্তুতিমূলক পরীক্ষা?
            </label>
            <select
              value={prepScope}
              onChange={(e) => setPrepScope(e.target.value as PrepScope)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-indigo-950"
            >
              <option value="term_1">১ম সাময়িক পূর্ব-প্রস্তুতি (১ম ও ২য় মিডটার্ম)</option>
              <option value="term_2">২য় সাময়িক পূর্ব-প্রস্তুতি (১ম ও ২য় মিডটার্ম)</option>
              <option value="term_annual">বার্ষিক পরীক্ষা পূর্ব-প্রস্তুতি (১ম ও ২য় মিডটার্ম)</option>
              <option value="all">একসাথে সব ৬টি প্রস্তুতিমূলক পরীক্ষা দেখুন</option>
            </select>
          </div>
        )}

        {activeTab === 'past_terms' && (
          <div className="sm:col-span-1 lg:col-span-2 flex items-end">
            <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-1.5 w-full">
              {selectedClassObj?.nameBn} · শিক্ষাবর্ষ {selectedYear} · মোট শিক্ষার্থী{' '}
              <span className="font-bold text-slate-900 tabular-nums">
                {toBengaliNumber(classStudents.length)} জন
              </span>
            </div>
          </div>
        )}
      </div>

      {readOnly && (
        <div className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-950 flex items-center gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>শুধুমাত্র দেখার মোড: অফিস পিসি থেকে সংরক্ষিত উপস্থিতি, বিগত টার্ম ও মিডটার্ম নম্বর দেখতে পারবেন (এডিট বন্ধ)।</span>
        </div>
      )}

      {(!readOnly && marksSyncStatus === 'error' && marksSyncError) && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              <strong>সিঙ্ক সতর্কতা:</strong> {marksSyncError} (তথ্য এই ডিভাইসে নিরাপদে সংরক্ষিত আছে)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {marksSyncFailureKind === 'auth_redirect' && (
              <button
                type="button"
                onClick={() => {
                  const currentPath = `${window.location.pathname}${window.location.search}`;
                  window.location.assign(`/api/security/refresh-session?redirect=${encodeURIComponent(currentPath)}`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>সেশন রিফ্রেশ ও সিঙ্ক</span>
              </button>
            )}
            {marksSyncFailureKind === 'auth_token' && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('dlikon-request-staff-reauth'));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>পুনরায় লগইন ও সিঙ্ক</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void flushPendingMarksSync()}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
            >
              এখনই পুনরায় সিঙ্ক করুন
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: STUDENT TERM ATTENDANCE ENTRY */}
      {activeTab === 'attendance' && (
        <div className="space-y-3">
          {!readOnly ? (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-700">সকলের মোট কার্যদিবস:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={bulkWorkingDays}
                  onChange={(e) => setBulkWorkingDays(e.target.value)}
                  placeholder="যেমন: ৮৫"
                  className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-center tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleApplyBulkWorkingDays}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  সবাইকে প্রয়োগ করুন
                </button>
                <button
                  type="button"
                  onClick={handlePullFromDailyAttendance}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>দৈনিক হাজিরা থেকে আনুন</span>
                </button>
                <input
                  ref={attendanceCsvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => void handleAttendanceCsvUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isImportingCsv || classStudents.length === 0}
                  onClick={() => attendanceCsvInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="হাজিরা খাতার CSV ফাইল আপলোড করে উপস্থিতি রিকভার করুন"
                >
                  {isImportingCsv ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>উপস্থিতি CSV আপলোড</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="নমুনা হাজিরা CSV ফাইল ডাউনলোড করুন"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>নমুনা CSV</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                  এন্ট্রিকৃত: {toBengaliNumber(attendanceEnteredCount)}/{toBengaliNumber(classStudents.length)} জন
                </span>
                <button
                  type="button"
                  disabled={isSaving || classStudents.length === 0}
                  onClick={() => void handleSaveAttendance()}
                  className="inline-flex items-center px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                  )}
                  উপস্থিতি সংরক্ষণ ও সিঙ্ক করুন
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-700 tabular-nums">
              <span>{selectedClassObj?.nameBn} · রেজাল্ট কার্ডের উপস্থিতি তথ্য (শুধুমাত্র দেখুন)</span>
              <span className="font-semibold">
                সংরক্ষিত: {toBengaliNumber(attendanceEnteredCount)}/{toBengaliNumber(classStudents.length)} জন
              </span>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-center w-16">রোল</th>
                  <th className="py-2.5 px-3">শিক্ষার্থীর নাম</th>
                  <th className="py-2.5 px-3 text-center">মোট কার্যদিবস</th>
                  <th className="py-2.5 px-3 text-center">উপস্থিতির দিন</th>
                  <th className="py-2.5 px-3 text-center">অনুপস্থিতি (স্বয়ংক্রিয়)</th>
                  <th className="py-2.5 px-3 text-center">উপস্থিতির হার</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      এই শ্রেণিতে কোনো শিক্ষার্থী পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  classStudents.map((stu) => {
                    const draft = attendanceDrafts[stu.id] || { workingDays: '', attendance: '' };
                    const wd = parseIntOrUndef(draft.workingDays);
                    const att = parseIntOrUndef(draft.attendance);
                    const clampedAtt = wd !== undefined && att !== undefined ? Math.min(wd, att) : att;
                    const absence =
                      wd !== undefined && clampedAtt !== undefined ? Math.max(0, wd - clampedAtt) : null;
                    const pct =
                      wd && wd > 0 && clampedAtt !== undefined
                        ? parseFloat(((clampedAtt / wd) * 100).toFixed(1))
                        : null;

                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 text-center font-bold text-slate-700">
                          {toBengaliRoll(stu.roll)}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900">{stu.nameBn}</div>
                          {stu.section && (
                            <div className="text-[11px] text-slate-500">শাখা: {stu.section}</div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={readOnly}
                            placeholder="ফাঁকা"
                            value={draft.workingDays}
                            onChange={(e) =>
                              setAttendanceDrafts((prev) => ({
                                ...prev,
                                [stu.id]: { ...draft, workingDays: e.target.value },
                              }))
                            }
                            className="w-24 text-center font-bold border border-slate-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            disabled={readOnly}
                            placeholder="ফাঁকা"
                            value={draft.attendance}
                            onChange={(e) =>
                              setAttendanceDrafts((prev) => ({
                                ...prev,
                                [stu.id]: { ...draft, attendance: e.target.value },
                              }))
                            }
                            className="w-24 text-center font-bold border border-emerald-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-slate-700">
                          {absence !== null ? toBengaliNumber(absence) : '—'}
                        </td>
                        <td className="py-2 px-3 text-center font-bold">
                          {pct !== null ? (
                            <span
                              className={
                                pct >= 80
                                  ? 'text-emerald-700'
                                  : pct >= 60
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }
                            >
                              {toBengaliNumber(pct)}%
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PAST 2 TERMS TOTAL MARKS INPUT */}
      {activeTab === 'past_terms' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs text-emerald-950">
            <span>
              বিগত <strong>১ম সাময়িক</strong> ও <strong>২য় সাময়িক</strong> পরীক্ষার প্রাপ্ত মোট নম্বর। বিষয়ভিত্তিক নম্বর আগে এন্ট্রি করা থাকলে স্বয়ংক্রিয় মান নিচে দেখানো আছে।
            </span>
            {!readOnly && (
              <button
                type="button"
                disabled={isSaving || classStudents.length === 0}
                onClick={() => void handleSavePastTerms()}
                className="inline-flex items-center px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                )}
                টার্ম মোট নম্বর সংরক্ষণ করুন
              </button>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-center w-16">রোল</th>
                  <th className="py-2.5 px-3">শিক্ষার্থীর নাম</th>
                  <th className="py-2.5 px-3 text-center">১ম সাময়িক প্রাপ্ত মোট</th>
                  <th className="py-2.5 px-3 text-center">২য় সাময়িক প্রাপ্ত মোট</th>
                  <th className="py-2.5 px-3 text-center">বার্ষিক (৩য় সেমি) মোট</th>
                  <th className="py-2.5 px-3 text-center">সম্ভাব্য সর্বমোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      এই শ্রেণিতে কোনো শিক্ষার্থী পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  classStudents.map((stu) => {
                    const draft = termDrafts[stu.id] || { sem1: '', sem2: '', sem3: '' };
                    const sumInfo = summaryByStudentId.get(stu.id);
                    const v1 =
                      draft.sem1.trim() !== ''
                        ? parseOptionalNumericInput(draft.sem1)
                        : sumInfo?.sem1Auto ?? null;
                    const v2 =
                      draft.sem2.trim() !== ''
                        ? parseOptionalNumericInput(draft.sem2)
                        : sumInfo?.sem2Auto ?? null;
                    const v3 =
                      draft.sem3.trim() !== ''
                        ? parseOptionalNumericInput(draft.sem3)
                        : sumInfo?.sem3Auto ?? null;
                    const hasAny = v1 !== null || v2 !== null || v3 !== null;
                    const combined = hasAny
                      ? Math.round(((v1 ?? 0) + (v2 ?? 0) + (v3 ?? 0)) * 100) / 100
                      : null;

                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 text-center font-bold text-slate-700">
                          {toBengaliRoll(stu.roll)}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900">{stu.nameBn}</td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={readOnly}
                            placeholder={
                              sumInfo?.sem1Auto !== null && sumInfo?.sem1Auto !== undefined
                                ? `স্বয়ং: ${formatSlipMarkDisplay(sumInfo.sem1Auto)}`
                                : 'মোট নম্বর'
                            }
                            value={draft.sem1}
                            onChange={(e) =>
                              setTermDrafts((prev) => ({
                                ...prev,
                                [stu.id]: { ...draft, sem1: e.target.value },
                              }))
                            }
                            className="w-28 text-center font-bold border border-slate-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={readOnly}
                            placeholder={
                              sumInfo?.sem2Auto !== null && sumInfo?.sem2Auto !== undefined
                                ? `স্বয়ং: ${formatSlipMarkDisplay(sumInfo.sem2Auto)}`
                                : 'মোট নম্বর'
                            }
                            value={draft.sem2}
                            onChange={(e) =>
                              setTermDrafts((prev) => ({
                                ...prev,
                                [stu.id]: { ...draft, sem2: e.target.value },
                              }))
                            }
                            className="w-28 text-center font-bold border border-slate-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={readOnly}
                            placeholder={
                              sumInfo?.sem3Auto !== null && sumInfo?.sem3Auto !== undefined
                                ? `স্বয়ং: ${formatSlipMarkDisplay(sumInfo.sem3Auto)}`
                                : 'স্বয়ংক্রিয়/ঐচ্ছিক'
                            }
                            value={draft.sem3}
                            onChange={(e) =>
                              setTermDrafts((prev) => ({
                                ...prev,
                                [stu.id]: { ...draft, sem3: e.target.value },
                              }))
                            }
                            className="w-28 text-center font-bold border border-slate-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                          />
                        </td>
                        <td className="py-2 px-3 text-center font-extrabold text-[#0F1E3D]">
                          {formatSlipMarkDisplay(combined)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PREPARATORY / MIDTERM COMBINED 1-DAY EXAMS (2 PER TERM = 6 EXAMS) */}
      {activeTab === 'prep_midterms' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3.5 py-2.5 text-xs text-indigo-950">
            <span>
              প্রতিটি টার্মের (১ম সাময়িক, ২য় সাময়িক ও বার্ষিক) পূর্বে সব বিষয় মিলিয়ে ১-দিনের একটি প্রশ্নপত্রে যে <strong>২টি করে প্রস্তুতিমূলক (মিডটার্ম)</strong> পরীক্ষা হয়, তার প্রাপ্ত মোট নম্বর।
            </span>
            {!readOnly && (
              <button
                type="button"
                disabled={isSaving || classStudents.length === 0}
                onClick={() => void handleSavePrepMidterms()}
                className="inline-flex items-center px-4 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                )}
                মিডটার্ম নম্বর সংরক্ষণ করুন
              </button>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-center w-14">রোল</th>
                  <th className="py-2.5 px-3 min-w-[150px]">শিক্ষার্থীর নাম</th>
                  {(prepScope === 'term_1' || prepScope === 'all') && (
                    <>
                      <th className="py-2.5 px-2 text-center bg-sky-50/80 text-sky-950">
                        ১ম সাময়িক
                        <span className="block text-[10px] font-normal">১ম মিডটার্ম মোট</span>
                      </th>
                      <th className="py-2.5 px-2 text-center bg-sky-50/80 text-sky-950">
                        ১ম সাময়িক
                        <span className="block text-[10px] font-normal">২য় মিডটার্ম মোট</span>
                      </th>
                    </>
                  )}
                  {(prepScope === 'term_2' || prepScope === 'all') && (
                    <>
                      <th className="py-2.5 px-2 text-center bg-amber-50/80 text-amber-950">
                        ২য় সাময়িক
                        <span className="block text-[10px] font-normal">১ম মিডটার্ম মোট</span>
                      </th>
                      <th className="py-2.5 px-2 text-center bg-amber-50/80 text-amber-950">
                        ২য় সাময়িক
                        <span className="block text-[10px] font-normal">২য় মিডটার্ম মোট</span>
                      </th>
                    </>
                  )}
                  {(prepScope === 'term_annual' || prepScope === 'all') && (
                    <>
                      <th className="py-2.5 px-2 text-center bg-emerald-50/80 text-emerald-950">
                        বার্ষিক পরীক্ষা
                        <span className="block text-[10px] font-normal">১ম মিডটার্ম মোট</span>
                      </th>
                      <th className="py-2.5 px-2 text-center bg-emerald-50/80 text-emerald-950">
                        বার্ষিক পরীক্ষা
                        <span className="block text-[10px] font-normal">২য় মিডটার্ম মোট</span>
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      এই শ্রেণিতে কোনো শিক্ষার্থী পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  classStudents.map((stu) => {
                    const d = prepDrafts[stu.id] || {
                      term1Mid1: '',
                      term1Mid2: '',
                      term2Mid1: '',
                      term2Mid2: '',
                      annualMid1: '',
                      annualMid2: '',
                    };
                    const updateField = (field: keyof typeof d, val: string) => {
                      setPrepDrafts((prev) => ({
                        ...prev,
                        [stu.id]: { ...d, [field]: val },
                      }));
                    };

                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 text-center font-bold text-slate-700">
                          {toBengaliRoll(stu.roll)}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900">{stu.nameBn}</td>

                        {(prepScope === 'term_1' || prepScope === 'all') && (
                          <>
                            <td className="py-2 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={readOnly}
                                placeholder="প্রাপ্ত মোট"
                                value={d.term1Mid1}
                                onChange={(e) => updateField('term1Mid1', e.target.value)}
                                className="w-24 text-center font-bold border border-sky-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-sky-600 disabled:bg-slate-100 disabled:text-slate-700"
                              />
                            </td>
                            <td className="py-2 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={readOnly}
                                placeholder="প্রাপ্ত মোট"
                                value={d.term1Mid2}
                                onChange={(e) => updateField('term1Mid2', e.target.value)}
                                className="w-24 text-center font-bold border border-sky-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-sky-600 disabled:bg-slate-100 disabled:text-slate-700"
                              />
                            </td>
                          </>
                        )}

                        {(prepScope === 'term_2' || prepScope === 'all') && (
                          <>
                            <td className="py-2 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={readOnly}
                                placeholder="প্রাপ্ত মোট"
                                value={d.term2Mid1}
                                onChange={(e) => updateField('term2Mid1', e.target.value)}
                                className="w-24 text-center font-bold border border-amber-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-amber-600 disabled:bg-slate-100 disabled:text-slate-700"
                              />
                            </td>
                            <td className="py-2 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={readOnly}
                                placeholder="প্রাপ্ত মোট"
                                value={d.term2Mid2}
                                onChange={(e) => updateField('term2Mid2', e.target.value)}
                                className="w-24 text-center font-bold border border-amber-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-amber-600 disabled:bg-slate-100 disabled:text-slate-700"
                              />
                            </td>
                          </>
                        )}

                        {(prepScope === 'term_annual' || prepScope === 'all') && (
                          <>
                            <td className="py-2 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={readOnly}
                                placeholder="প্রাপ্ত মোট"
                                value={d.annualMid1}
                                onChange={(e) => updateField('annualMid1', e.target.value)}
                                className="w-24 text-center font-bold border border-emerald-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                              />
                            </td>
                            <td className="py-2 px-2 text-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={readOnly}
                                placeholder="প্রাপ্ত মোট"
                                value={d.annualMid2}
                                onChange={(e) => updateField('annualMid2', e.target.value)}
                                className="w-24 text-center font-bold border border-emerald-300 rounded-lg py-1.5 px-2 bg-white focus:outline-none focus:border-emerald-600 disabled:bg-slate-100 disabled:text-slate-700"
                              />
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

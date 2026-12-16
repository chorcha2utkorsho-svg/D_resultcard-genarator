import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileCheck2,
  Loader2,
  Lock,
  MessageSquare,
  Printer,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Unlock,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import {
  ExamTerm,
  MarkEntrySubmission,
  MarkEntrySubmissionStatus,
  SchoolClass,
  Student,
  Subject,
} from '../types';
import { calculateGrade, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import {
  computeSubjectMarksSplit,
  mergeStudentExamRecord,
  normalizeAcademicYearKey,
  roundMarkClean,
} from '../utils/examRecordsMerge';
import {
  MARK_SUBMISSION_STATUS_META,
  buildMarkSubmissionId,
  computeLiveSubjectMarkStats,
  findMatchingMarkSubmission,
} from '../utils/markApproval';
import { exportElementToPDF } from '../utils/pdfExport';

interface MarkApprovalProgressSectionProps {
  isPrincipal: boolean;
  reviewerNameBn?: string;
  onNavigate?: (tab: string) => void;
}

type EffectiveRowStatus = MarkEntrySubmissionStatus | 'not_started';

interface LiveMarkProgressRow {
  key: string;
  examId: string;
  examNameBn: string;
  academicYear: string;
  classId: string;
  classNameBn: string;
  section: string;
  subjectId: string;
  subjectNameBn: string;
  fullMarks: number;
  hasMonthlyExam: boolean;
  subject: Subject;
  cls: SchoolClass;
  enteredCount: number;
  totalStudents: number;
  percentage: number;
  status: EffectiveRowStatus;
  submission: MarkEntrySubmission | null;
  teacherNameBn: string;
  teacherStaffCode: string;
  lastUpdatedAt: string;
  teacherNote: string;
  principalComment: string;
  principalNameBn: string;
  principalDecisionAt: string;
}

const PRESET_PRINCIPAL_COMMENTS = [
  'সঠিক আছে, অনুমোদন (Approve) করা হলো।',
  'সব শিক্ষার্থীর নম্বর যাচাই করা হয়েছে — প্রিন্ট ও পিডিএফ অনুমোদিত।',
  'কিছু শিক্ষার্থীর নম্বর অনুপস্থিত বা অসঙ্গত — যাচাই করে পুনরায় জমা দিন।',
  'প্রাপ্ত নম্বর ও মাসিক ২০% আরেকবার মিলিয়ে সংশোধন করুন।',
];

function formatDateTimeBn(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('bn-BD', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MarkApprovalProgressSection: React.FC<MarkApprovalProgressSectionProps> = ({
  isPrincipal,
  reviewerNameBn,
  onNavigate,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    examTerms,
    examRecords,
    markEntrySubmissions,
    selectedExamId,
    selectedYear,
    reviewMarkEntrySubmissions,
    syncAcademicMarksFromServer,
    lastRemoteMarksUpdate,
  } = useSchool();

  const [filterExamId, setFilterExamId] = useState<string>(
    selectedExamId || examTerms[0]?.id || 'term_2'
  );
  const [filterYear, setFilterYear] = useState<string>(
    () => normalizeAcademicYearKey(selectedYear) || '২০২৬'
  );
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<
    'active_or_submitted' | 'pending_approval' | 'approved' | 'disapproved' | 'all'
  >('active_or_submitted');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [inspectRowKey, setInspectRowKey] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState<string>('');
  const [isReviewBusy, setIsReviewBusy] = useState<boolean>(false);
  const [isBatchApproving, setIsBatchApproving] = useState<boolean>(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const printSheetRef = useRef<HTMLDivElement | null>(null);

  const handleManualRefresh = async () => {
    setIsManualRefreshing(true);
    try {
      const ok = await syncAcademicMarksFromServer();
      setFeedback({
        ok,
        text: ok
          ? 'কেন্দ্রীয় সার্ভার থেকে সর্বশেষ মার্ক এন্ট্রি ও অনুমোদন তথ্য রিফ্রেশ হয়েছে।'
          : 'সার্ভার থেকে এই মুহূর্তে নতুন তথ্য আনা যায়নি।',
      });
    } finally {
      setIsManualRefreshing(false);
    }
  };

  // Build unified live rows combining active submissions + live examRecords across classes & subjects
  const allRows = useMemo<LiveMarkProgressRow[]>(() => {
    const rowsMap = new Map<string, LiveMarkProgressRow>();
    const examObj: ExamTerm | undefined = examTerms.find((t) => t.id === filterExamId);
    const examNameBn = examObj?.nameBn || filterExamId;
    const normFilterYear =
      filterYear === 'all' ? 'all' : normalizeAcademicYearKey(filterYear) || '২০২৬';

    const yearsToProcess: string[] = [];
    if (normFilterYear === 'all') {
      const ySet = new Set<string>();
      for (const s of students) {
        if (s.academicYear) ySet.add(normalizeAcademicYearKey(s.academicYear));
      }
      for (const rec of Object.values(examRecords || {})) {
        if (rec && rec.examId === filterExamId && rec.academicYear) {
          ySet.add(normalizeAcademicYearKey(rec.academicYear));
        }
      }
      for (const sub of Object.values(markEntrySubmissions || {})) {
        if (sub && sub.examId === filterExamId && sub.academicYear) {
          ySet.add(normalizeAcademicYearKey(sub.academicYear));
        }
      }
      if (ySet.size === 0) ySet.add(normalizeAcademicYearKey(selectedYear) || '২০২৬');
      yearsToProcess.push(...Array.from(ySet).sort().reverse());
    } else {
      yearsToProcess.push(normFilterYear);
    }

    // Also inspect any submissions explicitly matching filterExamId & filterYear even if section differs
    const relevantSubmissions = Object.values(markEntrySubmissions || {}).filter(
      (sub) =>
        sub &&
        sub.examId === filterExamId &&
        (normFilterYear === 'all' || normalizeAcademicYearKey(sub.academicYear) === normFilterYear)
    );

    // 1. Seed from year -> class -> section -> subject matrix
    for (const yr of yearsToProcess) {
      const classSectionsMap = new Map<string, Set<string>>();
      for (const cls of classes) {
        const secs = new Set<string>();
        for (const s of students) {
          if (
            s.classId === cls.id &&
            (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === yr)
          ) {
            secs.add((s.section || '').trim());
          }
        }
        if (secs.size === 0) secs.add('');
        classSectionsMap.set(cls.id, secs);
      }

      for (const cls of classes) {
        const sections = Array.from(classSectionsMap.get(cls.id) || ['']);
        for (const sec of sections) {
          for (const sub of cls.defaultSubjects || []) {
            const liveStats = computeLiveSubjectMarkStats({
              students,
              examRecords,
              examId: filterExamId,
              academicYear: yr,
              classId: cls.id,
              section: sec,
              subjectId: sub.id,
            });
            const submission = findMatchingMarkSubmission({
              markEntrySubmissions,
              examId: filterExamId,
              academicYear: yr,
              classId: cls.id,
              section: sec,
              subjectId: sub.id,
            });

            const key = buildMarkSubmissionId({
              examId: filterExamId,
              academicYear: yr,
              classId: cls.id,
              section: sec,
              subjectId: sub.id,
            });

            const effectiveStatus: EffectiveRowStatus = submission
              ? submission.status
              : liveStats.enteredCount > 0
              ? 'pending_approval'
              : 'not_started';

            const enteredCount =
              liveStats.enteredCount > 0 || !submission
                ? liveStats.enteredCount
                : submission.enteredCount;
            const totalStudents =
              liveStats.totalStudents > 0 || !submission
                ? liveStats.totalStudents
                : submission.totalStudents;
            const percentage =
              totalStudents > 0 ? Math.min(100, Math.round((enteredCount / totalStudents) * 100)) : 0;

            rowsMap.set(key, {
              key,
              examId: filterExamId,
              examNameBn,
              academicYear: yr,
              classId: cls.id,
              classNameBn: cls.nameBn,
              section: sec,
              subjectId: sub.id,
              subjectNameBn: sub.nameBn,
              fullMarks: sub.fullMarks,
              hasMonthlyExam: sub.hasMonthlyExam !== false,
              subject: sub,
              cls,
              enteredCount,
              totalStudents,
              percentage,
              status: effectiveStatus,
              submission,
              teacherNameBn:
                submission?.teacherNameBn || liveStats.lastUpdatedBy || 'এখনো এন্ট্রি শুরু হয়নি',
              teacherStaffCode: submission?.teacherStaffCode || '',
              lastUpdatedAt:
                liveStats.lastUpdatedAt || submission?.updatedAt || submission?.submittedAt || '',
              teacherNote: submission?.teacherNote || '',
              principalComment: submission?.principalComment || '',
              principalNameBn: submission?.principalNameBn || '',
              principalDecisionAt: submission?.principalDecisionAt || '',
            });
          }
        }
      }
    }

    // 2. Ensure any orphaned/section-specific submission not covered above is still visible
    for (const subItem of relevantSubmissions) {
      const normalizedSec = subItem.section === 'all' ? '' : subItem.section || '';
      const subYr = normalizeAcademicYearKey(subItem.academicYear) || '২০২৬';
      const key = buildMarkSubmissionId({
        examId: subItem.examId,
        academicYear: subYr,
        classId: subItem.classId,
        section: normalizedSec,
        subjectId: subItem.subjectId,
      });
      if (rowsMap.has(key)) continue;

      const cls = classes.find((c) => c.id === subItem.classId);
      const subObj = cls?.defaultSubjects?.find((s) => s.id === subItem.subjectId);
      if (!cls || !subObj) continue;

      const liveStats = computeLiveSubjectMarkStats({
        students,
        examRecords,
        examId: subItem.examId,
        academicYear: subYr,
        classId: subItem.classId,
        section: normalizedSec,
        subjectId: subItem.subjectId,
      });
      const enteredCount = Math.max(liveStats.enteredCount, subItem.enteredCount || 0);
      const totalStudents = Math.max(liveStats.totalStudents, subItem.totalStudents || 0);
      const percentage =
        totalStudents > 0 ? Math.min(100, Math.round((enteredCount / totalStudents) * 100)) : 0;

      rowsMap.set(key, {
        key,
        examId: subItem.examId,
        examNameBn,
        academicYear: subYr,
        classId: cls.id,
        classNameBn: cls.nameBn,
        section: normalizedSec,
        subjectId: subObj.id,
        subjectNameBn: subObj.nameBn,
        fullMarks: subObj.fullMarks,
        hasMonthlyExam: subObj.hasMonthlyExam !== false,
        subject: subObj,
        cls,
        enteredCount,
        totalStudents,
        percentage,
        status: subItem.status,
        submission: subItem,
        teacherNameBn: subItem.teacherNameBn || liveStats.lastUpdatedBy || 'শিক্ষক',
        teacherStaffCode: subItem.teacherStaffCode || '',
        lastUpdatedAt: liveStats.lastUpdatedAt || subItem.updatedAt || subItem.submittedAt || '',
        teacherNote: subItem.teacherNote || '',
        principalComment: subItem.principalComment || '',
        principalNameBn: subItem.principalNameBn || '',
        principalDecisionAt: subItem.principalDecisionAt || '',
      });
    }

    const statusPriority: Record<EffectiveRowStatus, number> = {
      pending_approval: 0,
      disapproved: 1,
      approved: 2,
      not_started: 3,
    };

    return Array.from(rowsMap.values()).sort((a, b) => {
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
      const tDiff =
        (Date.parse(b.lastUpdatedAt || '') || 0) - (Date.parse(a.lastUpdatedAt || '') || 0);
      if (tDiff !== 0) return tDiff;
      return a.classNameBn.localeCompare(b.classNameBn, 'bn');
    });
  }, [classes, students, examTerms, examRecords, markEntrySubmissions, filterExamId, filterYear, selectedYear]);

  const statsSummary = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let disapproved = 0;
    let notStarted = 0;
    for (const r of allRows) {
      if (r.status === 'pending_approval') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'disapproved') disapproved += 1;
      else notStarted += 1;
    }
    return { pending, approved, disapproved, notStarted, total: allRows.length };
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((row) => {
      if (filterClassId !== 'all' && row.classId !== filterClassId) return false;
      if (filterStatus === 'active_or_submitted' && row.status === 'not_started') return false;
      if (
        filterStatus !== 'all' &&
        filterStatus !== 'active_or_submitted' &&
        row.status !== filterStatus
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.classNameBn.toLowerCase().includes(q) ||
        row.subjectNameBn.toLowerCase().includes(q) ||
        row.teacherNameBn.toLowerCase().includes(q) ||
        row.teacherStaffCode.toLowerCase().includes(q) ||
        row.section.toLowerCase().includes(q)
      );
    });
  }, [allRows, filterClassId, filterStatus, searchQuery]);

  const activeInspectRow = useMemo(
    () => (inspectRowKey ? allRows.find((r) => r.key === inspectRowKey) || null : null),
    [allRows, inspectRowKey]
  );

  const inspectStudentsRows = useMemo(() => {
    if (!activeInspectRow) return [];
    const normRowYear = normalizeAcademicYearKey(activeInspectRow.academicYear) || '২০২৬';
    const asciiRowYear = normRowYear.replace(/[০-৯]/g, (d) =>
      String('০১২৩৪৫৬৭৮৯'.indexOf(d))
    );
    const targetStudents = students
      .filter(
        (s) =>
          s.classId === activeInspectRow.classId &&
          (!activeInspectRow.section || s.section === activeInspectRow.section) &&
          (!s.academicYear || normalizeAcademicYearKey(s.academicYear) === normRowYear)
      )
      .sort((a, b) => Number(a.roll) - Number(b.roll));

    return targetStudents.map((student) => {
      const recBn = examRecords[`${student.id}_${activeInspectRow.examId}_${normRowYear}`];
      const recEn =
        asciiRowYear !== normRowYear
          ? examRecords[`${student.id}_${activeInspectRow.examId}_${asciiRowYear}`]
          : undefined;
      const rec = recBn && recEn ? mergeStudentExamRecord(recEn, recBn) : recBn || recEn;
      const sm = rec?.marks?.[activeInspectRow.subjectId];
      const examMarks =
        sm?.examMarks !== null && sm?.examMarks !== undefined ? roundMarkClean(sm.examMarks) : null;
      const monthly20 =
        activeInspectRow.hasMonthlyExam &&
        sm?.monthlyMarks20 !== null &&
        sm?.monthlyMarks20 !== undefined
          ? roundMarkClean(sm.monthlyMarks20)
          : null;
      const split = computeSubjectMarksSplit(examMarks, monthly20, activeInspectRow.hasMonthlyExam);
      const total = split.totalMarks;
      const grade =
        total !== null
          ? calculateGrade(total, activeInspectRow.fullMarks)
          : { letterGrade: '-', gradePoint: 0 };

      return {
        student,
        examMarks,
        calcMarks80: split.calcMarks80,
        monthly20,
        total,
        letterGrade: grade.letterGrade,
        gradePoint: grade.gradePoint,
        teacherRemarks: rec?.teacherRemarks || '',
        updatedBy: sm?.updatedBy || rec?.updatedBy || '',
      };
    });
  }, [activeInspectRow, students, examRecords]);

  const openInspectModal = (row: LiveMarkProgressRow) => {
    setInspectRowKey(row.key);
    setCommentDraft(row.principalComment || '');
    setFeedback(null);
  };

  const handlePrincipalDecision = async (
    decision: 'approved' | 'disapproved',
    targetRow: LiveMarkProgressRow
  ) => {
    if (!isPrincipal || isReviewBusy) return;
    if (decision === 'disapproved' && !commentDraft.trim()) {
      setFeedback({
        ok: false,
        text: 'ডি-অ্যাপ্রুভ / সংশোধনের জন্য ফেরত পাঠাতে অনুগ্রহ করে একটি মন্তব্য বা নির্দেশনা লিখুন।',
      });
      return;
    }

    setIsReviewBusy(true);
    setFeedback(null);
    try {
      const res = await reviewMarkEntrySubmissions({
        status: decision,
        principalComment:
          commentDraft.trim() ||
          (decision === 'approved'
            ? 'অধ্যক্ষ কর্তৃক যাচাই ও অনুমোদিত।'
            : 'সংশোধনের জন্য ফেরত পাঠানো হলো।'),
        items: [
          {
            submissionId: targetRow.key,
            examId: targetRow.examId,
            academicYear: targetRow.academicYear,
            classId: targetRow.classId,
            section: targetRow.section,
            subjectId: targetRow.subjectId,
          },
        ],
      });
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setIsReviewBusy(false);
    }
  };

  const handleBatchApprovePending = async () => {
    if (!isPrincipal || isBatchApproving) return;
    const pendingRows = filteredRows.filter(
      (r) => r.status === 'pending_approval' && r.enteredCount > 0
    );
    if (pendingRows.length === 0) return;

    setIsBatchApproving(true);
    setFeedback(null);
    try {
      const res = await reviewMarkEntrySubmissions({
        status: 'approved',
        principalComment: 'অধ্যক্ষ কর্তৃক সমন্বিতভাবে যাচাই ও অনুমোদিত।',
        items: pendingRows.map((r) => ({
          submissionId: r.key,
          examId: r.examId,
          academicYear: r.academicYear,
          classId: r.classId,
          section: r.section,
          subjectId: r.subjectId,
        })),
      });
      setFeedback({
        ok: res.ok,
        text: res.ok
          ? `${toBengaliNumber(pendingRows.length)}টি বিষয়ের মার্ক এন্ট্রি সফলভাবে অনুমোদিত হয়েছে!`
          : res.message,
      });
    } finally {
      setIsBatchApproving(false);
    }
  };

  const canPrintActiveRow = Boolean(
    activeInspectRow && (isPrincipal || activeInspectRow.status === 'approved')
  );

  const handlePrintVerificationSheet = () => {
    if (!activeInspectRow || !canPrintActiveRow || typeof document === 'undefined') return;
    document.body.classList.add('printing-mark-verification');
    const cleanup = () => {
      document.body.classList.remove('printing-mark-verification');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 80);
  };

  const handleDownloadVerificationPdf = async () => {
    if (!activeInspectRow || !canPrintActiveRow || !printSheetRef.current) return;
    setIsDownloadingPdf(true);
    try {
      const cleanClass = activeInspectRow.classNameBn.replace(/\s+/g, '_');
      const cleanSub = activeInspectRow.subjectNameBn.replace(/\s+/g, '_');
      const cleanExam = activeInspectRow.examNameBn.replace(/\s+/g, '_');
      await exportElementToPDF(printSheetRef.current, {
        fileName: `নম্বরপত্র_${cleanClass}_${cleanSub}_${cleanExam}_${activeInspectRow.academicYear}.pdf`,
        quality: 2.3,
        orientation: 'portrait',
      });
      setFeedback({
        ok: true,
        text: `"${activeInspectRow.classNameBn} • ${activeInspectRow.subjectNameBn}" নম্বর যাচাই শিট PDF ডাউনলোড হয়েছে।`,
      });
    } catch {
      setFeedback({
        ok: false,
        text: 'পিডিএফ ডাউনলোড করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।',
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const renderPrintableSheetContent = (row: LiveMarkProgressRow) => (
    <div
      id="mark-submission-print-sheet"
      ref={printSheetRef}
      className="bg-white text-black p-6 border border-slate-300"
      style={{ width: '780px', maxWidth: '100%' }}
    >
      <div className="text-center border-b-2 border-black pb-3 mb-4">
        <h2 className="text-xl font-bold">{schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}</h2>
        <p className="text-xs text-slate-700">{schoolInfo.address || ''}</p>
        <div className="mt-1.5 inline-block px-3 py-0.5 border border-black text-xs font-bold">
          শিক্ষক মার্ক এন্ট্রি যাচাই ও অনুমোদন প্রতিবেদন — {row.examNameBn} ({row.academicYear})
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs border border-black p-2.5 mb-3 tabular-nums">
        <div>
          <span className="font-bold">শ্রেণি ও শাখা:</span> {row.classNameBn}
          {row.section ? ` (${row.section})` : ''}
        </div>
        <div>
          <span className="font-bold">বিষয়:</span> {row.subjectNameBn} (পূর্ণমান{' '}
          {toBengaliNumber(row.fullMarks)})
        </div>
        <div>
          <span className="font-bold">বিষয় শিক্ষক:</span> {row.teacherNameBn}
        </div>
        <div>
          <span className="font-bold">অনুমোদন অবস্থা:</span>{' '}
          {row.status === 'approved'
            ? 'অধ্যক্ষ কর্তৃক অনুমোদিত'
            : row.status === 'disapproved'
            ? 'সংশোধনে ফেরত'
            : 'অপেক্ষমান'}
        </div>
      </div>

      <table className="w-full border-collapse text-xs tabular-nums">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-black px-2 py-1.5 text-center w-14">রোল</th>
            <th className="border border-black px-2 py-1.5 text-left">শিক্ষার্থীর নাম</th>
            <th className="border border-black px-2 py-1.5 text-center">
              প্রাপ্ত নম্বর ({toBengaliNumber(row.fullMarks)})
            </th>
            {row.hasMonthlyExam && (
              <>
                <th className="border border-black px-2 py-1.5 text-center">৮০%</th>
                <th className="border border-black px-2 py-1.5 text-center">মাসিক ২০%</th>
              </>
            )}
            <th className="border border-black px-2 py-1.5 text-center">মোট নম্বর</th>
            <th className="border border-black px-2 py-1.5 text-center">গ্রেড (পয়েন্ট)</th>
          </tr>
        </thead>
        <tbody>
          {inspectStudentsRows.map((item) => (
            <tr key={item.student.id}>
              <td className="border border-black px-2 py-1 text-center font-bold">
                {toBengaliRoll(item.student.roll)}
              </td>
              <td className="border border-black px-2 py-1 font-medium">{item.student.nameBn}</td>
              <td className="border border-black px-2 py-1 text-center">
                {item.examMarks !== null ? toBengaliNumber(item.examMarks) : '—'}
              </td>
              {row.hasMonthlyExam && (
                <>
                  <td className="border border-black px-2 py-1 text-center">
                    {item.calcMarks80 !== null ? toBengaliNumber(item.calcMarks80) : '—'}
                  </td>
                  <td className="border border-black px-2 py-1 text-center">
                    {item.monthly20 !== null ? toBengaliNumber(item.monthly20) : '—'}
                  </td>
                </>
              )}
              <td className="border border-black px-2 py-1 text-center font-bold">
                {item.total !== null ? toBengaliNumber(item.total) : '—'}
              </td>
              <td className="border border-black px-2 py-1 text-center">
                {item.letterGrade !== '-'
                  ? `${item.letterGrade} (${toBengaliNumber(item.gradePoint.toFixed(2))})`
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {(row.principalComment || row.teacherNote) && (
        <div className="mt-3 p-2.5 border border-black text-xs space-y-1">
          {row.teacherNote && (
            <div>
              <span className="font-bold">শিক্ষকের নোট:</span> {row.teacherNote}
            </div>
          )}
          {row.principalComment && (
            <div>
              <span className="font-bold">অধ্যক্ষের মন্তব্য/নির্দেশনা:</span> {row.principalComment}
            </div>
          )}
        </div>
      )}

      <div className="mt-10 pt-4 flex items-end justify-between text-xs px-4">
        <div className="text-center border-t border-black pt-1 px-4">
          <div className="font-bold">{row.teacherNameBn}</div>
          <div>বিষয় শিক্ষকের স্বাক্ষর</div>
        </div>
        <div className="text-center border-t border-black pt-1 px-4">
          <div className="font-bold">
            {row.principalNameBn || reviewerNameBn || 'অধ্যক্ষ / প্রধান শিক্ষক'}
          </div>
          <div>
            অধ্যক্ষের স্বাক্ষর ও অনুমোদন
            {row.principalDecisionAt ? ` (${formatDateTimeBn(row.principalDecisionAt)})` : ''}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <section
      id="live-mark-approval-tracker"
      className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-indigo-700 shrink-0" />
              <span>শিক্ষকদের লাইভ মার্ক এন্ট্রি অগ্রগতি ও প্রিন্সিপাল অনুমোদন বোর্ড</span>
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
              <Radio className="w-3 h-3 text-emerald-600" />
              লাইভ সিঙ্ক চালু
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isPrincipal
              ? 'প্রতিটি শিক্ষকের নিজ নিজ ডিভাইস থেকে করা বিষয়ভিত্তিক মার্ক এন্ট্রির লাইভ অগ্রগতি এখানে অপেক্ষমান থাকবে। আপনি নম্বর পর্যবেক্ষণ করে মন্তব্যসহ Approve বা Disapprove করতে এবং প্রিন্ট/PDF ডাউনলোড করতে পারবেন।'
              : 'সব শিক্ষকের বিষয়ভিত্তিক মার্ক এন্ট্রি ও প্রিন্সিপাল অনুমোদনের অবস্থা লাইভ দেখা যাচ্ছে। অধ্যক্ষ মহোদয় অনুমোদন (Approve) না দেওয়া পর্যন্ত রেজাল্ট কার্ড, ট্যাবুল্যাশন বা নম্বরপত্র প্রিন্ট/পিডিএফ লক থাকবে।'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {lastRemoteMarksUpdate && (
            <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg">
              সর্বশেষ আপডেট: {lastRemoteMarksUpdate.updatedBy || 'শিক্ষক'}
            </span>
          )}
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isManualRefreshing}
            className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 disabled:opacity-60 text-indigo-900 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isManualRefreshing ? 'animate-spin' : ''}`} />
            <span>সিঙ্ক রিফ্রেশ</span>
          </button>
          {isPrincipal && statsSummary.pending > 0 && (
            <button
              type="button"
              onClick={handleBatchApprovePending}
              disabled={isBatchApproving}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              {isBatchApproving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                ফিল্টারকৃত অপেক্ষমান সব অনুমোদন ({toBengaliNumber(statsSummary.pending)})
              </span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-indigo-700" />
              <span>রেজাল্ট কার্ড প্যানেল</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <button
          type="button"
          onClick={() => setFilterStatus('pending_approval')}
          className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
            filterStatus === 'pending_approval'
              ? 'border-amber-500 bg-amber-50'
              : 'border-amber-200 bg-amber-50/40 hover:bg-amber-50'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span>প্রিন্সিপাল অনুমোদনের অপেক্ষায়</span>
            <Clock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-extrabold text-amber-950 mt-1">
            {toBengaliNumber(statsSummary.pending)}টি বিষয়
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('approved')}
          className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
            filterStatus === 'approved'
              ? 'border-emerald-500 bg-emerald-50'
              : 'border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span>অনুমোদিত (প্রিন্ট ও PDF সচল)</span>
            <Unlock className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-950 mt-1">
            {toBengaliNumber(statsSummary.approved)}টি বিষয়
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('disapproved')}
          className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
            filterStatus === 'disapproved'
              ? 'border-rose-500 bg-rose-50'
              : 'border-rose-200 bg-rose-50/40 hover:bg-rose-50'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-rose-900">
            <span>সংশোধনে ফেরত (Disapproved)</span>
            <XCircle className="w-4 h-4 text-rose-700" />
          </div>
          <div className="text-2xl font-extrabold text-rose-950 mt-1">
            {toBengaliNumber(statsSummary.disapproved)}টি বিষয়
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
            filterStatus === 'all'
              ? 'border-slate-500 bg-slate-100'
              : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>এখনো শুরু হয়নি / মোট বিষয়</span>
            <UserCheck className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {toBengaliNumber(statsSummary.notStarted)} / {toBengaliNumber(statsSummary.total)}টি
          </div>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">পরীক্ষা</label>
          <select
            value={filterExamId}
            onChange={(e) => setFilterExamId(e.target.value)}
            className="w-full text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            {examTerms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nameBn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শিক্ষাবর্ষ</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="all">সকল শিক্ষাবর্ষ</option>
            <option value="২০২৬">২০২৬ ইং</option>
            <option value="২০২৫">২০২৫ ইং</option>
            <option value="২০২৭">২০২৭ ইং</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">শ্রেণি</label>
          <select
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value)}
            className="w-full text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="all">সকল শ্রেণি</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameBn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">অবস্থা</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="w-full text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="active_or_submitted">কাজ চলমান ও জমাকৃত</option>
            <option value="pending_approval">অপেক্ষমান অনুমোদন</option>
            <option value="approved">অনুমোদিত</option>
            <option value="disapproved">সংশোধনে ফেরত</option>
            <option value="all">সকল বিষয় (শুরু না হওয়াসহ)</option>
          </select>
        </div>

        <div className="col-span-2 sm:col-span-1">
          <label className="block text-[11px] font-bold text-slate-700 mb-1">খুঁজুন</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="শিক্ষক, শ্রেণি বা বিষয়..."
              className="w-full text-xs border border-slate-300 rounded-lg pl-8 pr-2.5 py-2 bg-white"
            />
          </div>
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
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0 text-rose-700" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Teacher Work & Approval Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
            <tr>
              <th className="py-2.5 pl-4 pr-3 font-bold">শ্রেণি ও বিষয়</th>
              <th className="py-2.5 px-3 font-bold">দায়িত্বশীল শিক্ষক</th>
              <th className="py-2.5 px-3 font-bold min-w-[160px]">এন্ট্রি অগ্রগতি (লাইভ)</th>
              <th className="py-2.5 px-3 font-bold">অনুমোদন অবস্থা ও মন্তব্য</th>
              <th className="py-2.5 pl-3 pr-4 font-bold text-right">পর্যবেক্ষণ / প্রিন্ট</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  নির্বাচিত ফিল্টারে এখনো কোনো শিক্ষকের মার্ক এন্ট্রি কার্যক্রম পাওয়া যায়নি।
                  {filterStatus !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setFilterStatus('all')}
                      className="ml-2 text-indigo-700 font-bold underline cursor-pointer"
                    >
                      সকল বিষয় দেখুন
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                const statusMeta =
                  row.status === 'not_started'
                    ? {
                        labelBn: 'এখনো নম্বর এন্ট্রি শুরু হয়নি',
                        shortBn: 'শুরু হয়নি',
                        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
                      }
                    : MARK_SUBMISSION_STATUS_META[row.status];

                const rowCanPrint = isPrincipal || row.status === 'approved';

                return (
                  <tr key={row.key} className="hover:bg-slate-50/70 transition align-top">
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-bold text-slate-900">
                        {row.classNameBn}
                        {row.section ? ` (${row.section} শাখা)` : ''}
                      </div>
                      <div className="text-indigo-800 font-semibold mt-0.5">
                        {row.subjectNameBn}{' '}
                        <span className="text-slate-500 font-normal">
                          · পূর্ণমান {toBengaliNumber(row.fullMarks)}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{row.teacherNameBn}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {row.teacherStaffCode ? `${row.teacherStaffCode} · ` : ''}
                        আপডেট: {formatDateTimeBn(row.lastUpdatedAt)}
                      </div>
                      {row.teacherNote && (
                        <div className="text-[11px] text-indigo-800 mt-1 bg-indigo-50/70 px-2 py-1 rounded border border-indigo-100">
                          শিক্ষকের নোট: {row.teacherNote}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 tabular-nums">
                      <div className="flex items-center justify-between font-bold text-slate-800 mb-1">
                        <span>
                          {toBengaliNumber(row.enteredCount)} / {toBengaliNumber(row.totalStudents)} জন
                        </span>
                        <span>{toBengaliNumber(row.percentage)}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            row.status === 'approved'
                              ? 'bg-emerald-600'
                              : row.status === 'disapproved'
                              ? 'bg-rose-600'
                              : row.percentage >= 100
                              ? 'bg-indigo-600'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${row.percentage}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-3 px-3 space-y-1.5 max-w-[280px]">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${statusMeta.badgeClass}`}
                      >
                        {row.status === 'approved' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : row.status === 'disapproved' ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {statusMeta.labelBn}
                      </span>

                      {row.principalComment && (
                        <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded p-1.5 leading-snug">
                          <span className="font-bold text-[#0F1E3D]">অধ্যক্ষের নির্দেশনা:</span>{' '}
                          {row.principalComment}
                        </div>
                      )}
                    </td>

                    <td className="py-3 pl-3 pr-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openInspectModal(row)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172B54] text-white font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isPrincipal ? 'পর্যবেক্ষণ ও সিদ্ধান্ত' : 'বিস্তারিত ও প্রিন্ট'}
                          </span>
                        </button>

                        {!rowCanPrint && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold"
                            title="অধ্যক্ষ অনুমোদন না করা পর্যন্ত প্রিন্ট/পিডিএফ লক করা আছে"
                          >
                            <Lock className="w-3 h-3 text-amber-700" />
                            প্রিন্ট লক
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Inspection, Principal Review & Print/PDF Modal */}
      {activeInspectRow && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-serif font-bold text-[#0F1E3D]">
                    {activeInspectRow.classNameBn}
                    {activeInspectRow.section ? ` (${activeInspectRow.section} শাখা)` : ''} •{' '}
                    {activeInspectRow.subjectNameBn}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${
                      activeInspectRow.status === 'not_started'
                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                        : MARK_SUBMISSION_STATUS_META[activeInspectRow.status].badgeClass
                    }`}
                  >
                    {activeInspectRow.status === 'not_started'
                      ? 'শুরু হয়নি'
                      : MARK_SUBMISSION_STATUS_META[activeInspectRow.status].labelBn}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {activeInspectRow.examNameBn} ({activeInspectRow.academicYear}) · শিক্ষক:{' '}
                  <strong>{activeInspectRow.teacherNameBn}</strong> · এন্ট্রি সম্পন্ন:{' '}
                  <strong>
                    {toBengaliNumber(activeInspectRow.enteredCount)}/
                    {toBengaliNumber(activeInspectRow.totalStudents)} জন (
                    {toBengaliNumber(activeInspectRow.percentage)}%)
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadVerificationPdf}
                  disabled={!canPrintActiveRow || isDownloadingPdf}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    canPrintActiveRow
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                  title={
                    canPrintActiveRow
                      ? 'পিডিএফ ডাউনলোড করুন'
                      : 'অধ্যক্ষ অনুমোদন না দেওয়া পর্যন্ত পিডিএফ লক করা আছে'
                  }
                >
                  {isDownloadingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : canPrintActiveRow ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>পিডিএফ ডাউনলোড</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintVerificationSheet}
                  disabled={!canPrintActiveRow}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                    canPrintActiveRow
                      ? 'bg-[#0F1E3D] hover:bg-[#172B54] text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                  title={
                    canPrintActiveRow
                      ? 'প্রিন্ট করুন'
                      : 'অধ্যক্ষ অনুমোদন না দেওয়া পর্যন্ত প্রিন্ট লক করা আছে'
                  }
                >
                  {canPrintActiveRow ? (
                    <Printer className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>প্রিন্ট করুন</span>
                </button>

                <button
                  type="button"
                  onClick={() => setInspectRowKey(null)}
                  className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Print Lock Warning Banner for Non-Principals */}
            {!canPrintActiveRow && (
              <div className="mx-5 mt-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>অধ্যক্ষ মহোদয়ের অনুমোদন প্রয়োজন:</strong> অধ্যক্ষ মহোদয় এই বিষয়ের নম্বর যাচাই করে{' '}
                  <strong>অনুমোদন (Approve)</strong> না দেওয়া পর্যন্ত আপনার ড্যাশবোর্ড থেকে প্রিন্ট বা পিডিএফ ডাউনলোড করা যাবে না।
                </span>
              </div>
            )}

            {feedback && (
              <div
                className={`mx-5 mt-3 px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  feedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Scrollable Body: Marks Table + Principal Review Panel */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="py-2 px-3 font-bold text-center w-14">রোল</th>
                      <th className="py-2 px-3 font-bold">শিক্ষার্থীর নাম</th>
                      <th className="py-2 px-3 font-bold text-center">
                        প্রাপ্ত নম্বর ({toBengaliNumber(activeInspectRow.fullMarks)})
                      </th>
                      {activeInspectRow.hasMonthlyExam && (
                        <>
                          <th className="py-2 px-3 font-bold text-center">৮০% হিসাব</th>
                          <th className="py-2 px-3 font-bold text-center">মাসিক ২০%</th>
                        </>
                      )}
                      <th className="py-2 px-3 font-bold text-center">মোট প্রাপ্ত নম্বর</th>
                      <th className="py-2 px-3 font-bold text-center">গ্রেড / পয়েন্ট</th>
                      <th className="py-2 px-3 font-bold">সর্বশেষ আপডেট</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {inspectStudentsRows.map((item) => (
                      <tr key={item.student.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-center font-bold text-slate-800">
                          {toBengaliRoll(item.student.roll)}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {item.student.nameBn}
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-indigo-900">
                          {item.examMarks !== null ? toBengaliNumber(item.examMarks) : '—'}
                        </td>
                        {activeInspectRow.hasMonthlyExam && (
                          <>
                            <td className="py-2 px-3 text-center text-slate-700">
                              {item.calcMarks80 !== null ? toBengaliNumber(item.calcMarks80) : '—'}
                            </td>
                            <td className="py-2 px-3 text-center text-slate-700">
                              {item.monthly20 !== null ? toBengaliNumber(item.monthly20) : '—'}
                            </td>
                          </>
                        )}
                        <td className="py-2 px-3 text-center font-extrabold text-emerald-800">
                          {item.total !== null ? toBengaliNumber(item.total) : '—'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {item.letterGrade !== '-' ? (
                            <span className="font-bold text-slate-800">
                              {item.letterGrade} ({toBengaliNumber(item.gradePoint.toFixed(2))})
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-slate-600">
                          {item.updatedBy || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Principal Comment & Decision Panel */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#0F1E3D] flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-indigo-700" />
                    <span>অধ্যক্ষ মহোদয়ের পর্যবেক্ষণ মন্তব্য / নির্দেশনা ও সিদ্ধান্ত</span>
                  </div>
                  {activeInspectRow.principalDecisionAt && (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      সর্বশেষ সিদ্ধান্ত: {activeInspectRow.principalNameBn || 'অধ্যক্ষ'} ·{' '}
                      {formatDateTimeBn(activeInspectRow.principalDecisionAt)}
                    </span>
                  )}
                </div>

                {isPrincipal ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_PRINCIPAL_COMMENTS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCommentDraft(preset)}
                          className="text-[11px] px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:border-indigo-400 text-slate-700 cursor-pointer transition"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={2}
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="শিক্ষকের জন্য নির্দেশনা বা অনুমোদনের মন্তব্য লিখুন (যেমন: রোল ০৪-এর নম্বর পুনরায় যাচাই করুন বা সঠিক আছে, অনুমোদন করা হলো)..."
                      className="w-full text-xs border border-slate-300 rounded-lg p-2.5 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => handlePrincipalDecision('disapproved', activeInspectRow)}
                        disabled={isReviewBusy}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>প্রত্যাখ্যান / সংশোধনে ফেরত (Disapprove)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrincipalDecision('approved', activeInspectRow)}
                        disabled={isReviewBusy}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>অনুমোদন করুন (Approve &amp; প্রিন্ট সচল)</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="p-3 rounded-lg bg-white border border-slate-200 text-slate-800">
                      {activeInspectRow.principalComment ? (
                        activeInspectRow.principalComment
                      ) : (
                        <span className="text-slate-500">
                          অধ্যক্ষ মহোদয় এখনো কোনো মন্তব্য বা নির্দেশনা যুক্ত করেননি।
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        নিরাপত্তা নীতি: কেবল অধ্যক্ষ (প্রিন্সিপাল) মহোদয় মার্ক এন্ট্রি অনুমোদন বা প্রত্যাখ্যান করতে পারেন। অনুমোদন হলেই প্রিন্ট ও PDF আনলক হবে।
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Isolated Printable Portal for #mark-submission-print-sheet */}
      {activeInspectRow &&
        canPrintActiveRow &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="mark-verification-print-portal fixed -left-[99999px] top-0 print:static print:left-auto bg-white">
            {renderPrintableSheetContent(activeInspectRow)}
          </div>,
          document.body
        )}
    </section>
  );
};

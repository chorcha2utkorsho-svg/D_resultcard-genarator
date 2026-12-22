import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Save,
  CheckCircle2,
  Users,
  BookOpen,
  Calendar,
  Layers,
  ArrowRight,
  Mic,
  MicOff,
  Volume2,
  RotateCcw,
  AlertCircle,
  CloudUpload,
  RefreshCw,
  WifiOff,
  Radio,
  Send,
  MessageSquare,
  Clock,
  XCircle,
  ShieldCheck,
  Database,
  Upload,
  FileSpreadsheet,
  Loader2,
  Eye,
} from 'lucide-react';
import { useSchool, PendingMarkDelta } from '../context/SchoolContext';
import { AttendanceStatus } from '../types';
import { calculateGrade, normalizeBengaliDigits, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { computeSubjectMarksSplit, normalizeAcademicYearKey } from '../utils/examRecordsMerge';
import {
  MARK_SUBMISSION_STATUS_META,
  computeLiveSubjectMarkStats,
  findMatchingMarkSubmission,
} from '../utils/markApproval';
import {
  BrowserSpeechRecognition,
  getSpeechRecognitionConstructor,
  parseClassroomVoiceCommands,
} from '../utils/voiceCommandParser';
import {
  MAX_ATTENDANCE_CSV_BYTES,
  buildSampleAttendanceCsv,
  parseAttendanceCsvText,
  triggerCsvFileDownload,
} from '../utils/attendanceCsvParser';
import { deduplicateStudentsList } from '../utils/studentDedupe';

interface MarkEntryViewProps {
  onNavigate?: (tab: string) => void;
  readOnly?: boolean;
}

export const MarkEntryView: React.FC<MarkEntryViewProps> = ({ onNavigate, readOnly = false }) => {
  const {
    classes,
    examTerms,
    students,
    examRecords,
    marksSyncStatus,
    pendingMarksCount,
    quarantinedMarksCount,
    marksSyncError,
    marksSyncFailureKind,
    lastMarksSyncedAt,
    lastRemoteMarksUpdate,
    flushPendingMarksSync,
    syncAcademicMarksFromServer,
    exportPendingMarksBackup,
    saveMarkRecord,
    bulkSaveSubjectMarks,
    saveBatchTermAttendance,
    saveDailyAttendance,
    getDailyAttendance,
    selectedYear,
    setSelectedYear,
    selectedExamId,
    setSelectedExamId,
    selectedClassId,
    setSelectedClassId,
    selectedSection,
    setSelectedSection,
    markEntrySubmissions,
    submitMarkEntryForApproval,
  } = useSchool();

  // Active Subject selection
  const currentClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const subjects = useMemo(() => currentClass?.defaultSubjects || [], [currentClass]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');

  // Keep subject in sync when class changes
  useEffect(() => {
    if (subjects.length > 0 && !subjects.find((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [selectedClassId, subjects, selectedSubjectId]);

  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) || subjects[0];
  const fullMarks = activeSubject?.fullMarks || 100;

  // Filter students for selected class and section (defensively deduplicated, preferring records with marks)
  const filteredStudents = useMemo(() => {
    const classStudents = students.filter(
      (s) => s.classId === selectedClassId && (!selectedSection || s.section === selectedSection)
    );
    return deduplicateStudentsList(classStudents, { examRecords })
      .deduped.sort((a, b) => a.roll - b.roll);
  }, [students, selectedClassId, selectedSection, examRecords]);

  // Local state for fast input editing
  const [localMarks, setLocalMarks] = useState<
    Record<
      string,
      {
        examMarks: string;
        monthly20: string;
        workingDays: string;
        attendance: string;
        remarks: string;
      }
    >
  >({});

  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState<boolean>(false);
  const [remoteToast, setRemoteToast] = useState<string | null>(null);
  const [entryMode, setEntryMode] = useState<'subject_wise' | 'student_wise'>('subject_wise');
  const [showTermAttendanceCols, setShowTermAttendanceCols] = useState<boolean>(false);
  const [bulkTermWorkingDays, setBulkTermWorkingDays] = useState<string>('');
  const [isImportingAttCsv, setIsImportingAttCsv] = useState<boolean>(false);
  const attCsvInputRef = useRef<HTMLInputElement | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<string>(filteredStudents[0]?.id || '');
  const [teacherNoteInput, setTeacherNoteInput] = useState<string>('');
  const [isSubmittingApproval, setIsSubmittingApproval] = useState<boolean>(false);
  const [approvalSubmitMsg, setApprovalSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const activeEditingFieldRef = useRef<string | null>(null);
  const prevFilterSigRef = useRef<string>('');

  const handleDownloadSampleAttCsv = () => {
    const normYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
    const csv = buildSampleAttendanceCsv({
      students: filteredStudents,
      examRecords,
      examId: selectedExamId,
      academicYear: normYear,
    });
    const clsName = (currentClass?.nameBn || 'শ্রেণি').replace(/\s+/g, '_');
    triggerCsvFileDownload(csv, `হাজিরা_নমুনা_${clsName}_${normYear}.csv`);
  };

  const handleUploadAttendanceCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > MAX_ATTENDANCE_CSV_BYTES) {
      setSaveStatus('ফাইলের আকার ২ মেগাবাইটের বেশি হওয়া যাবে না।');
      return;
    }

    setIsImportingAttCsv(true);
    try {
      const text = await file.text();
      const parsed = parseAttendanceCsvText(text, filteredStudents);
      if (parsed.errorMessage) {
        setSaveStatus(parsed.errorMessage);
        return;
      }
      if (parsed.entries.length === 0) {
        setSaveStatus('নির্বাচিত শ্রেণি ও শাখার কোনো শিক্ষার্থীর রোল বা নামের সাথে CSV মেলেনি।');
        return;
      }

      setLocalMarks((prev) => {
        const next = { ...prev };
        for (const item of parsed.entries) {
          const cur = next[item.studentId] || {
            examMarks: '',
            monthly20: '',
            workingDays: '',
            attendance: '',
            remarks: '',
          };
          next[item.studentId] = {
            ...cur,
            workingDays:
              item.workingDays !== undefined ? String(item.workingDays) : cur.workingDays,
            attendance:
              item.attendance !== undefined ? String(item.attendance) : cur.attendance,
          };
        }
        return next;
      });
      setShowTermAttendanceCols(true);

      const saveRes = await saveBatchTermAttendance({
        examId: selectedExamId,
        academicYear: selectedYear,
        classId: selectedClassId,
        entries: parsed.entries.map((item) => ({
          studentId: item.studentId,
          section: item.section,
          ...(item.workingDays !== undefined ? { workingDays: item.workingDays } : {}),
          ...(item.attendance !== undefined ? { attendance: item.attendance } : {}),
        })),
      });

      const examName = examTerms.find((t) => t.id === selectedExamId)?.nameBn || 'নির্বাচিত পরীক্ষা';
      const msg = saveRes.synced
        ? `${examName}-এ CSV থেকে ${toBengaliNumber(
            saveRes.savedCount
          )} জন শিক্ষার্থীর উপস্থিতি রিকভার ও সিঙ্ক হয়েছে`
        : `${toBengaliNumber(saveRes.savedCount)} জন শিক্ষার্থীর উপস্থিতি CSV থেকে লোড হয়েছে`;
      setSaveStatus(msg);
      setTimeout(() => setSaveStatus((prev) => (prev === msg ? null : prev)), 5000);
    } catch {
      setSaveStatus('CSV ফাইল পড়তে সমস্যা হয়েছে। সঠিক UTF-8 CSV ফাইল দিন।');
    } finally {
      setIsImportingAttCsv(false);
    }
  };

  const activeSubjectSubmission = useMemo(() => {
    if (!selectedSubjectId) return null;
    return findMatchingMarkSubmission({
      markEntrySubmissions,
      examId: selectedExamId,
      academicYear: selectedYear,
      classId: selectedClassId,
      section: selectedSection,
      subjectId: selectedSubjectId,
    });
  }, [
    markEntrySubmissions,
    selectedExamId,
    selectedYear,
    selectedClassId,
    selectedSection,
    selectedSubjectId,
  ]);

  const savedMarksOverview = useMemo(() => {
    const normYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
    const byExam = new Map<string, { studentIds: Set<string>; entryCount: number }>();
    const classIdsWithMarksInSelectedExam = new Set<string>();

    Object.values(examRecords || {}).forEach((rec) => {
      if (!rec || typeof rec !== 'object') return;
      const recYear = normalizeAcademicYearKey(rec.academicYear) || normYear;
      if (recYear !== normYear) return;
      const marksObj = rec.marks && typeof rec.marks === 'object' ? rec.marks : {};
      let validMarkEntries = 0;
      for (const m of Object.values(marksObj)) {
        if (m && ((m.examMarks !== null && m.examMarks !== undefined) || (m.monthlyMarks20 !== null && m.monthlyMarks20 !== undefined))) {
          validMarkEntries++;
        }
      }
      if (validMarkEntries === 0 && rec.attendance == null && rec.workingDays == null) return;
      const exId = rec.examId;
      if (!exId) return;
      const cur = byExam.get(exId) || { studentIds: new Set<string>(), entryCount: 0 };
      if (rec.studentId) cur.studentIds.add(rec.studentId);
      cur.entryCount += validMarkEntries;
      byExam.set(exId, cur);
      if (exId === selectedExamId && rec.classId) {
        classIdsWithMarksInSelectedExam.add(rec.classId);
      }
    });

    const examSummaries = examTerms.map((t) => {
      const stats = byExam.get(t.id);
      return {
        id: t.id,
        nameBn: t.nameBn,
        studentCount: stats ? stats.studentIds.size : 0,
        entryCount: stats ? stats.entryCount : 0,
      };
    });

    const subjectStatsForCurrentClass = subjects.map((sub) => {
      const st = computeLiveSubjectMarkStats({
        students,
        examRecords,
        examId: selectedExamId,
        academicYear: selectedYear,
        classId: selectedClassId,
        section: selectedSection,
        subjectId: sub.id,
      });
      return {
        id: sub.id,
        nameBn: sub.nameBn,
        enteredCount: st.enteredCount,
        totalStudents: st.totalStudents,
      };
    });

    const totalSavedInSelectedExam = byExam.get(selectedExamId)?.entryCount || 0;
    const totalSavedAllExams = Array.from(byExam.values()).reduce((sum, v) => sum + v.entryCount, 0);

    return {
      examSummaries,
      subjectStatsForCurrentClass,
      classIdsWithMarksInSelectedExam: Array.from(classIdsWithMarksInSelectedExam),
      totalSavedInSelectedExam,
      totalSavedAllExams,
    };
  }, [examRecords, examTerms, subjects, students, selectedYear, selectedExamId, selectedClassId, selectedSection]);

  const activeSubjectLiveStats = useMemo(() => {
    if (!selectedSubjectId) {
      return { enteredCount: 0, totalStudents: 0, percentage: 0, lastUpdatedAt: '', lastUpdatedBy: '' };
    }
    return computeLiveSubjectMarkStats({
      students,
      examRecords,
      examId: selectedExamId,
      academicYear: selectedYear,
      classId: selectedClassId,
      section: selectedSection,
      subjectId: selectedSubjectId,
    });
  }, [
    students,
    examRecords,
    selectedExamId,
    selectedYear,
    selectedClassId,
    selectedSection,
    selectedSubjectId,
  ]);

  const handleSubmitForPrincipalApproval = async () => {
    if (!selectedSubjectId || isSubmittingApproval) return;
    setIsSubmittingApproval(true);
    setApprovalSubmitMsg(null);
    try {
      await handleExplicitSaveAndSync();
      const res = await submitMarkEntryForApproval({
        examId: selectedExamId,
        academicYear: selectedYear,
        classId: selectedClassId,
        section: selectedSection,
        subjectId: selectedSubjectId,
        teacherNote: teacherNoteInput.trim(),
      });
      setApprovalSubmitMsg({ ok: res.ok, text: res.message });
      if (res.ok) {
        setTimeout(() => setApprovalSubmitMsg(null), 5000);
      }
    } finally {
      setIsSubmittingApproval(false);
    }
  };

  // Clear active focus lock if teacher switches class/exam/subject/section
  useEffect(() => {
    const sig = `${selectedExamId}|${selectedYear}|${selectedClassId}|${selectedSection}|${selectedSubjectId}`;
    if (prevFilterSigRef.current && prevFilterSigRef.current !== sig) {
      activeEditingFieldRef.current = null;
    }
    prevFilterSigRef.current = sig;
  }, [selectedExamId, selectedYear, selectedClassId, selectedSection, selectedSubjectId]);

  // Keep activeStudentId valid when class or section changes
  useEffect(() => {
    if (filteredStudents.length === 0) {
      if (activeStudentId !== '') setActiveStudentId('');
      return;
    }
    if (!filteredStudents.some((s) => s.id === activeStudentId)) {
      setActiveStudentId(filteredStudents[0].id);
    }
  }, [filteredStudents, activeStudentId]);

  const parseClampedMark = (raw: string | undefined, maxVal: number): number | null => {
    const trimmed = normalizeBengaliDigits(String(raw ?? '')).trim();
    if (!trimmed) return null;
    const parsed = parseFloat(trimmed);
    if (!Number.isFinite(parsed)) return null;
    return Math.min(maxVal, Math.max(0, parsed));
  };

  // Show temporary live notice when another teacher/device updates marks over WebSocket/SSE
  useEffect(() => {
    if (!lastRemoteMarksUpdate) return;
    const who = lastRemoteMarksUpdate.updatedBy || 'অন্য ডিভাইস';
    setRemoteToast(`লাইভ সিঙ্ক: ${who} থেকে নতুন নম্বর আপডেট হয়েছে`);
    const timer = setTimeout(() => {
      setRemoteToast(null);
    }, 5500);
    return () => clearTimeout(timer);
  }, [lastRemoteMarksUpdate?.at]);

  // Initialize & live-reconcile local marks from context exam records without interrupting active cursor input
  useEffect(() => {
    setLocalMarks((prev) => {
      const newLocalMarks: Record<
        string,
        { examMarks: string; monthly20: string; workingDays: string; attendance: string; remarks: string }
      > = {};

      filteredStudents.forEach((student) => {
        const normYear = normalizeAcademicYearKey(selectedYear) || '২০২৬';
        const asciiYear = normalizeBengaliDigits(normYear);
        const record =
          examRecords[`${student.id}_${selectedExamId}_${normYear}`] ||
          (asciiYear && asciiYear !== normYear
            ? examRecords[`${student.id}_${selectedExamId}_${asciiYear}`]
            : undefined);
        const subjectMark = record?.marks?.[selectedSubjectId];
        const prevRow = prev[student.id];

        const serverExam =
          subjectMark?.examMarks !== null && subjectMark?.examMarks !== undefined
            ? String(subjectMark.examMarks)
            : '';
        const serverMonthly =
          subjectMark?.monthlyMarks20 !== null && subjectMark?.monthlyMarks20 !== undefined
            ? String(subjectMark.monthlyMarks20)
            : '';
        const serverRemarks = record?.teacherRemarks || '';

        newLocalMarks[student.id] = {
          examMarks:
            activeEditingFieldRef.current === `${student.id}:examMarks` && prevRow
              ? prevRow.examMarks
              : serverExam,
          monthly20:
            activeEditingFieldRef.current === `${student.id}:monthly20` && prevRow
              ? prevRow.monthly20
              : serverMonthly,
          workingDays:
            activeEditingFieldRef.current === `${student.id}:workingDays` && prevRow
              ? prevRow.workingDays
              : record?.workingDays !== undefined && record?.workingDays !== null
              ? String(record.workingDays)
              : '',
          attendance:
            activeEditingFieldRef.current === `${student.id}:attendance` && prevRow
              ? prevRow.attendance
              : record?.attendance !== undefined && record?.attendance !== null
              ? String(record.attendance)
              : '',
          remarks:
            activeEditingFieldRef.current === `${student.id}:remarks` && prevRow
              ? prevRow.remarks
              : serverRemarks,
        };
      });

      return newLocalMarks;
    });
  }, [selectedExamId, selectedYear, selectedClassId, selectedSection, selectedSubjectId, examRecords]);

  // Handle single input change with instant auto-save to context & fast delta server sync
  const handleExamMarkChange = (studentId: string, value: string) => {
    setLocalMarks((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        examMarks: value,
      },
    }));

    const numValue = parseClampedMark(value, fullMarks);
    const monthlyRaw = localMarks[studentId]?.monthly20;
    const monthlyNum = parseClampedMark(monthlyRaw, 20);

    saveMarkRecord(
      studentId,
      selectedExamId,
      selectedYear,
      selectedClassId,
      selectedSection,
      selectedSubjectId,
      { examMarks: numValue, monthlyMarks20: monthlyNum }
    );
  };

  const handleMonthlyMarkChange = (studentId: string, value: string) => {
    setLocalMarks((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        monthly20: value,
      },
    }));

    const examRaw = localMarks[studentId]?.examMarks;
    const examNum = parseClampedMark(examRaw, fullMarks);
    const monthlyNum = parseClampedMark(value, 20);

    saveMarkRecord(
      studentId,
      selectedExamId,
      selectedYear,
      selectedClassId,
      selectedSection,
      selectedSubjectId,
      { examMarks: examNum, monthlyMarks20: monthlyNum }
    );
  };

  const handleTermWorkingDaysChange = (studentId: string, rawVal: string) => {
    setLocalMarks((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        workingDays: rawVal,
      },
    }));
    const clean = normalizeBengaliDigits(rawVal).trim();
    const parsed = clean ? Math.min(366, Math.max(0, parseInt(clean, 10))) : undefined;
    if (parsed !== undefined && Number.isFinite(parsed)) {
      saveMarkRecord(
        studentId,
        selectedExamId,
        selectedYear,
        selectedClassId,
        selectedSection,
        selectedSubjectId,
        {},
        { workingDays: parsed }
      );
    }
  };

  const handleTermAttendanceChange = (studentId: string, rawVal: string) => {
    setLocalMarks((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        attendance: rawVal,
      },
    }));
    const clean = normalizeBengaliDigits(rawVal).trim();
    const parsed = clean ? Math.min(366, Math.max(0, parseInt(clean, 10))) : undefined;
    if (parsed !== undefined && Number.isFinite(parsed)) {
      saveMarkRecord(
        studentId,
        selectedExamId,
        selectedYear,
        selectedClassId,
        selectedSection,
        selectedSubjectId,
        {},
        { attendance: parsed }
      );
    }
  };

  const handleApplyBulkTermWorkingDays = () => {
    const clean = normalizeBengaliDigits(bulkTermWorkingDays).trim();
    const parsed = clean ? Math.min(366, Math.max(1, parseInt(clean, 10))) : NaN;
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setLocalMarks((prev) => {
      const next = { ...prev };
      filteredStudents.forEach((std) => {
        next[std.id] = {
          ...(next[std.id] || { examMarks: '', monthly20: '', workingDays: '', attendance: '', remarks: '' }),
          workingDays: String(parsed),
        };
      });
      return next;
    });
    filteredStudents.forEach((std) => {
      saveMarkRecord(
        std.id,
        selectedExamId,
        selectedYear,
        selectedClassId,
        selectedSection,
        selectedSubjectId,
        {},
        { workingDays: parsed }
      );
    });
    triggerSavedFeedback(`সকলের মোট কার্যদিবস ${toBengaliNumber(parsed)} দিন নির্ধারণ ও সিঙ্ক হয়েছে ✓`);
  };

  const handleRemarksChange = (studentId: string, text: string) => {
    setLocalMarks((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        remarks: text,
      },
    }));

    saveMarkRecord(
      studentId,
      selectedExamId,
      selectedYear,
      selectedClassId,
      selectedSection,
      selectedSubjectId,
      {},
      { teacherRemarks: text }
    );
  };

  const triggerSavedFeedback = (customMsg?: string) => {
    setSaveStatus(customMsg || 'সার্ভারে সিঙ্ক হয়েছে');
    setTimeout(() => {
      setSaveStatus(null);
    }, 3000);
  };

  const handleRefreshServerMarks = async () => {
    if (isManualSyncing) return;
    setIsManualSyncing(true);
    try {
      const ok = await syncAcademicMarksFromServer();
      triggerSavedFeedback(
        ok ? 'সর্বশেষ তথ্য রিফ্রেশ হয়েছে ✓' : 'সার্ভার থেকে তথ্য রিফ্রেশ করা যায়নি'
      );
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleExplicitSaveAndSync = async () => {
    if (readOnly || isManualSyncing) return;
    setIsManualSyncing(true);
    try {
      const nowIso = new Date().toISOString();
      const extraDeltas: PendingMarkDelta[] = [];

      if (entryMode === 'subject_wise' && selectedSubjectId) {
        for (const std of filteredStudents) {
          const row = localMarks[std.id];
          if (!row) continue;
          const recordId = `${std.id}_${selectedExamId}_${selectedYear}`;
          const existingRec = examRecords[recordId];
          const existingSub = existingRec?.marks?.[selectedSubjectId];

          const nextExam = parseClampedMark(row.examMarks, fullMarks);
          const nextMonthly = parseClampedMark(row.monthly20, 20);

          const examChanged = (existingSub?.examMarks ?? null) !== nextExam;
          const monthlyChanged = (existingSub?.monthlyMarks20 ?? null) !== nextMonthly;
          if (examChanged || monthlyChanged) {
            extraDeltas.push({
              key: `${recordId}::${selectedSubjectId}`,
              recordId,
              studentId: std.id,
              examId: selectedExamId,
              academicYear: selectedYear,
              classId: selectedClassId,
              section: selectedSection,
              subjectId: selectedSubjectId,
              markData: {
                examMarks: nextExam,
                monthlyMarks20: nextMonthly,
                updatedAt: nowIso,
              },
            });
          }

          const nextRemarks = row.remarks || '';
          if ((existingRec?.teacherRemarks || '') !== nextRemarks) {
            extraDeltas.push({
              key: `${recordId}::__meta__`,
              recordId,
              studentId: std.id,
              examId: selectedExamId,
              academicYear: selectedYear,
              classId: selectedClassId,
              section: selectedSection,
              meta: {
                teacherRemarks: nextRemarks,
                metaUpdatedAt: nowIso,
              },
            });
          }
        }
      }

      const result = await flushPendingMarksSync(extraDeltas);
      if (result.ok) {
        triggerSavedFeedback(
          result.savedCount > 0
            ? `${toBengaliNumber(result.savedCount)}টি নম্বর কেন্দ্রীয় সার্ভারে সিঙ্ক সম্পন্ন ✓`
            : 'সব নম্বর কেন্দ্রীয় সার্ভারে সংরক্ষিত আছে ✓'
        );
      }
    } finally {
      setIsManualSyncing(false);
    }
  };

  // Today's daily roll-call attendance map for quick voice & table entry
  const todayIso = useMemo(() => {
    const now = new Date();
    const tzOffsetMs = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - tzOffsetMs).toISOString().split('T')[0];
  }, []);

  const todayAttendanceRecord = useMemo(
    () => getDailyAttendance(selectedClassId, selectedSection || '', todayIso),
    [getDailyAttendance, selectedClassId, selectedSection, todayIso]
  );

  const todayAttendanceMap = todayAttendanceRecord?.records || {};

  const handleDailyAttendanceToggle = (studentId: string, status: AttendanceStatus) => {
    const nextRecords = {
      ...todayAttendanceMap,
      [studentId]: { status },
    };
    saveDailyAttendance(
      selectedClassId,
      selectedSection || '',
      todayIso,
      selectedYear,
      nextRecords
    );
    triggerSavedFeedback();
  };

  // Web Speech API state & continuous command processing
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionConstructor()), []);
  const [speechLang, setSpeechLang] = useState<'bn-BD' | 'en-US'>('bn-BD');
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceInterim, setVoiceInterim] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [lastHighlightedStudentId, setLastHighlightedStudentId] = useState<string | null>(null);
  const [voiceHistory, setVoiceHistory] = useState<
    { id: string; time: string; transcript: string; summary: string; ok: boolean; undo?: () => void }[]
  >([]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const isListeningIntentRef = useRef(false);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const executeVoiceRef = useRef<(transcript: string) => void>(() => {});

  const highlightStudentRow = (studentId: string) => {
    setLastHighlightedStudentId(studentId);
    if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    highlightTimeoutRef.current = setTimeout(() => {
      setLastHighlightedStudentId(null);
    }, 3500);
  };

  const executeVoiceTranscript = (rawText: string) => {
    const commands = parseClassroomVoiceCommands(rawText, subjects);
    const timeLabel = new Date().toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    if (commands.length === 0) {
      setVoiceHistory((prev) => [
        {
          id: `v_${Date.now()}_${Math.random()}`,
          time: timeLabel,
          transcript: rawText,
          summary: 'কমান্ড বোঝা যায়নি — "রোল ৫ নম্বর ৮৫" বা "রোল ৩ উপস্থিত" বলুন',
          ok: false,
        },
        ...prev.slice(0, 4),
      ]);
      return;
    }

    const appliedSummaries: string[] = [];
    const undoCallbacks: (() => void)[] = [];

    for (const cmd of commands) {
      if (cmd.type === 'navigate_student') {
        const idx = filteredStudents.findIndex((s) => s.id === activeStudentId);
        const safeIdx = idx >= 0 ? idx : 0;
        const targetIdx =
          cmd.direction === 'next'
            ? Math.min(filteredStudents.length - 1, safeIdx + 1)
            : Math.max(0, safeIdx - 1);
        const nextStudent = filteredStudents[targetIdx];
        if (nextStudent) {
          const prevActiveId = activeStudentId;
          setActiveStudentId(nextStudent.id);
          highlightStudentRow(nextStudent.id);
          appliedSummaries.push(`রোল ${toBengaliRoll(nextStudent.roll)} (${nextStudent.nameBn})-এ স্থানান্তর`);
          undoCallbacks.push(() => setActiveStudentId(prevActiveId));
        }
        continue;
      }

      const targetStudent =
        cmd.roll !== undefined
          ? filteredStudents.find((s) => s.roll === cmd.roll)
          : entryMode === 'student_wise'
          ? filteredStudents.find((s) => s.id === activeStudentId)
          : (lastHighlightedStudentId && filteredStudents.find((s) => s.id === lastHighlightedStudentId)) ||
            filteredStudents[0];

      if (!targetStudent) {
        appliedSummaries.push(
          cmd.roll !== undefined
            ? `রোল ${toBengaliRoll(cmd.roll)} এই শ্রেণিতে পাওয়া যায়নি`
            : 'লক্ষ্য শিক্ষার্থী নির্বাচন করা যায়নি'
        );
        continue;
      }

      const recId = `${targetStudent.id}_${selectedExamId}_${selectedYear}`;
      const existingRec = examRecords[recId];

      if (cmd.type === 'daily_attendance') {
        const prevStatus = todayAttendanceMap[targetStudent.id]?.status;
        handleDailyAttendanceToggle(targetStudent.id, cmd.status);
        highlightStudentRow(targetStudent.id);
        const statusLabel =
          cmd.status === 'present' ? 'উপস্থিত' : cmd.status === 'absent' ? 'অনুপস্থিত' : 'বিলম্ব';
        appliedSummaries.push(
          `রোল ${toBengaliRoll(targetStudent.roll)} (${targetStudent.nameBn}): আজকের হাজিরা → ${statusLabel}`
        );
        undoCallbacks.push(() => {
          const next = { ...todayAttendanceMap };
          if (prevStatus) {
            next[targetStudent.id] = { status: prevStatus };
          } else {
            delete next[targetStudent.id];
          }
          saveDailyAttendance(selectedClassId, selectedSection || '', todayIso, selectedYear, next);
        });
        continue;
      }

      if (cmd.type === 'attendance_days') {
        const maxDays = existingRec?.workingDays || 120;
        const clampedDays = Math.min(maxDays, Math.max(0, cmd.value));
        const prevDays = existingRec?.attendance ?? 110;
        saveMarkRecord(
          targetStudent.id,
          selectedExamId,
          selectedYear,
          selectedClassId,
          selectedSection,
          selectedSubjectId || subjects[0]?.id || '',
          {},
          { attendance: clampedDays }
        );
        setLocalMarks((prev) => ({
          ...prev,
          [targetStudent.id]: {
            ...(prev[targetStudent.id] || { examMarks: '', monthly20: '', workingDays: '120', attendance: '110', remarks: '' }),
            attendance: String(clampedDays),
          },
        }));
        highlightStudentRow(targetStudent.id);
        triggerSavedFeedback();
        appliedSummaries.push(
          `রোল ${toBengaliRoll(targetStudent.roll)}: উপস্থিতির দিন → ${toBengaliNumber(clampedDays)}`
        );
        undoCallbacks.push(() => {
          saveMarkRecord(
            targetStudent.id,
            selectedExamId,
            selectedYear,
            selectedClassId,
            selectedSection,
            selectedSubjectId || subjects[0]?.id || '',
            {},
            { attendance: prevDays }
          );
        });
        continue;
      }

      const targetSubId = cmd.subjectId || selectedSubjectId || subjects[0]?.id || '';
      const targetSub = subjects.find((s) => s.id === targetSubId);
      const subFull = targetSub?.fullMarks || fullMarks;
      const existingSubMark = existingRec?.marks?.[targetSubId];

      if (cmd.type === 'monthly_mark') {
        if (targetSub?.hasMonthlyExam === false) {
          appliedSummaries.push(`${targetSub.nameBn} বিষয়ে মাসিক ২০% প্রযোজ্য নয়`);
          continue;
        }
        const clampedMonthly = Math.min(20, Math.max(0, cmd.value));
        const prevMonthly = existingSubMark?.monthlyMarks20 ?? null;
        const examNum = existingSubMark?.examMarks ?? null;
        saveMarkRecord(
          targetStudent.id,
          selectedExamId,
          selectedYear,
          selectedClassId,
          selectedSection,
          targetSubId,
          { examMarks: examNum, monthlyMarks20: clampedMonthly }
        );
        if (targetSubId === selectedSubjectId) {
          setLocalMarks((prev) => ({
            ...prev,
            [targetStudent.id]: {
              ...(prev[targetStudent.id] || { examMarks: '', monthly20: '', workingDays: '120', attendance: '110', remarks: '' }),
              monthly20: String(clampedMonthly),
            },
          }));
        }
        highlightStudentRow(targetStudent.id);
        triggerSavedFeedback();
        appliedSummaries.push(
          `রোল ${toBengaliRoll(targetStudent.roll)} (${targetSub?.nameBn || 'বিষয়'}): মাসিক ২০% → ${toBengaliNumber(clampedMonthly)}`
        );
        undoCallbacks.push(() => {
          saveMarkRecord(
            targetStudent.id,
            selectedExamId,
            selectedYear,
            selectedClassId,
            selectedSection,
            targetSubId,
            { examMarks: examNum, monthlyMarks20: prevMonthly }
          );
        });
        continue;
      }

      if (cmd.type === 'exam_mark') {
        const clampedExam = Math.min(subFull, Math.max(0, cmd.value));
        const prevExam = existingSubMark?.examMarks ?? null;
        const monthlyNum = existingSubMark?.monthlyMarks20 ?? null;
        saveMarkRecord(
          targetStudent.id,
          selectedExamId,
          selectedYear,
          selectedClassId,
          selectedSection,
          targetSubId,
          { examMarks: clampedExam, monthlyMarks20: monthlyNum }
        );
        if (targetSubId === selectedSubjectId) {
          setLocalMarks((prev) => ({
            ...prev,
            [targetStudent.id]: {
              ...(prev[targetStudent.id] || { examMarks: '', monthly20: '', workingDays: '120', attendance: '110', remarks: '' }),
              examMarks: String(clampedExam),
            },
          }));
        }
        highlightStudentRow(targetStudent.id);
        triggerSavedFeedback();
        appliedSummaries.push(
          `রোল ${toBengaliRoll(targetStudent.roll)} (${targetSub?.nameBn || 'বিষয়'}): প্রাপ্ত নম্বর → ${toBengaliNumber(clampedExam)}`
        );
        undoCallbacks.push(() => {
          saveMarkRecord(
            targetStudent.id,
            selectedExamId,
            selectedYear,
            selectedClassId,
            selectedSection,
            targetSubId,
            { examMarks: prevExam, monthlyMarks20: monthlyNum }
          );
        });
      }
    }

    setVoiceHistory((prev) => [
      {
        id: `v_${Date.now()}_${Math.random()}`,
        time: timeLabel,
        transcript: rawText,
        summary: appliedSummaries.join(' • '),
        ok: undoCallbacks.length > 0,
        undo:
          undoCallbacks.length > 0
            ? () => {
                undoCallbacks.forEach((fn) => fn());
              }
            : undefined,
      },
      ...prev.slice(0, 4),
    ]);
  };

  executeVoiceRef.current = executeVoiceTranscript;

  const stopVoiceListening = () => {
    isListeningIntentRef.current = false;
    setIsListening(false);
    setVoiceInterim('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
  };

  const startVoiceListening = (overrideLang?: 'bn-BD' | 'en-US') => {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setVoiceError('এই ব্রাউজারে Web Speech API সাপোর্ট করে না। অনুগ্রহ করে Chrome বা Edge ব্রাউজার ব্যবহার করুন।');
      return;
    }

    stopVoiceListening();
    setVoiceError(null);
    const activeLang = overrideLang || speechLang;

    try {
      const rec = new RecognitionCtor();
      rec.lang = activeLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      isListeningIntentRef.current = true;
      recognitionRef.current = rec;

      rec.onstart = () => {
        setIsListening(true);
        setVoiceError(null);
      };

      rec.onresult = (event) => {
        let interimBuffer = '';
        let finalBuffer = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalBuffer += `${text} `;
          } else {
            interimBuffer += text;
          }
        }

        setVoiceInterim(interimBuffer.trim());

        if (finalBuffer.trim()) {
          const finalText = finalBuffer.trim();
          setVoiceTranscript(finalText);
          executeVoiceRef.current(finalText);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setVoiceError('মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার অ্যাড্রেস বার থেকে Microphone Allow করুন।');
          isListeningIntentRef.current = false;
          setIsListening(false);
        } else if (ev.error === 'audio-capture') {
          setVoiceError('কোনো মাইক্রোফোন পাওয়া যায়নি।');
          isListeningIntentRef.current = false;
          setIsListening(false);
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setVoiceError(`ভয়েস ত্রুটি: ${ev.error}`);
        }
      };

      rec.onend = () => {
        if (isListeningIntentRef.current) {
          try {
            rec.start();
          } catch {
            setIsListening(false);
            isListeningIntentRef.current = false;
          }
        } else {
          setIsListening(false);
        }
      };

      rec.start();
    } catch {
      setVoiceError('ভয়েস রেকগনিশন চালু করা যায়নি।');
      setIsListening(false);
      isListeningIntentRef.current = false;
    }
  };

  useEffect(() => {
    return () => {
      isListeningIntentRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  // Quick fill monthly assessment
  const handleBulkFillMonthly = (val: number) => {
    const updates = filteredStudents.map((std) => ({
      studentId: std.id,
      examMarks: parseClampedMark(localMarks[std.id]?.examMarks, fullMarks),
      monthlyMarks20: val,
    }));

    bulkSaveSubjectMarks(selectedExamId, selectedYear, selectedClassId, selectedSection, selectedSubjectId, updates);
    triggerSavedFeedback();
  };

  return (
    <div className="space-y-6">
      {/* Top Filter Selection Panel */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 mb-4">
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-700">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 font-serif">
                  {readOnly
                    ? 'নম্বর ও ফলাফল তালিকা (শুধুমাত্র দেখুন)'
                    : 'মার্ক এন্ট্রি ফরম (বিষয় ও শ্রেণিভিত্তিক)'}
                </h2>
                {readOnly && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    <Eye className="w-3 h-3" />
                    শুধুমাত্র দেখুন
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {readOnly
                  ? 'অফিস পিসি থেকে এন্ট্রি করা প্রাপ্ত নম্বর, ৮০% + ২০% হিসাব এবং উপস্থিতি এখান থেকে সরাসরি দেখতে পারবেন।'
                  : 'খাতা দেখার পর সরাসরি প্রাপ্ত নম্বর এন্ট্রি করুন। ৮০% ও ২০% অটোমেটিক হিসাব হয়ে যাবে।'}
              </p>
            </div>
          </div>

          {/* Real-Time Multi-Device Sync Controls & Status */}
          <div className="flex flex-wrap items-center gap-2">
            {readOnly ? (
              <>
                {saveStatus ? (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    {saveStatus}
                  </span>
                ) : (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300">
                    <Eye className="w-3.5 h-3.5 mr-1.5 text-amber-700" />
                    অফিস পিসি লাইভ ডাটা (View-Only)
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleRefreshServerMarks}
                  disabled={isManualSyncing}
                  className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-xs transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isManualSyncing ? 'animate-spin' : ''}`} />
                  <span>{isManualSyncing ? 'রিফ্রেশ হচ্ছে...' : 'সর্বশেষ তথ্য রিফ্রেশ করুন'}</span>
                </button>
              </>
            ) : (
              <>
                {marksSyncStatus === 'error' ? (
                  <button
                    type="button"
                    onClick={handleExplicitSaveAndSync}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200 transition cursor-pointer"
                  >
                    <WifiOff className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                    <span>সিঙ্ক ব্যর্থ ({toBengaliNumber(pendingMarksCount)}টি বাকি) — পুনরায় পাঠান</span>
                  </button>
                ) : marksSyncStatus === 'syncing' || marksSyncStatus === 'pending' || isManualSyncing ? (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300">
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    সার্ভারে সিঙ্ক হচ্ছে... ({toBengaliNumber(pendingMarksCount)})
                  </span>
                ) : saveStatus ? (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    {saveStatus}
                  </span>
                ) : marksSyncStatus === 'synced' && lastMarksSyncedAt ? (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                    কেন্দ্রীয় সার্ভারে সিঙ্ক সম্পন্ন ({lastMarksSyncedAt})
                  </span>
                ) : (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                    <Radio className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                    রিয়েল-টাইম ক্লাউড সিঙ্ক চালু
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleExplicitSaveAndSync}
                  disabled={isManualSyncing}
                  className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white shadow-xs transition cursor-pointer"
                >
                  <CloudUpload className="w-3.5 h-3.5 mr-1.5" />
                  <span>{isManualSyncing ? 'পাঠানো হচ্ছে...' : 'সার্ভারে সেভ ও সিঙ্ক করুন'}</span>
                </button>
              </>
            )}

            {/* Mode switch */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
              <button
                onClick={() => setEntryMode('subject_wise')}
                className={`px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                  entryMode === 'subject_wise' ? 'bg-white shadow text-indigo-700 font-bold' : 'text-slate-600'
                }`}
              >
                {readOnly ? 'বিষয়ভিত্তিক' : 'বিষয়ভিত্তিক এন্ট্রি'}
              </button>
              <button
                onClick={() => setEntryMode('student_wise')}
                className={`px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                  entryMode === 'student_wise' ? 'bg-white shadow text-indigo-700 font-bold' : 'text-slate-600'
                }`}
              >
                {readOnly ? 'শিক্ষার্থীভিত্তিক' : 'শিক্ষার্থীভিত্তিক এন্ট্রি'}
              </button>
            </div>
          </div>
        </div>

        {readOnly && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
            <Eye className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>শুধুমাত্র দেখুন (View-Only Mode):</strong> অফিস পিসি থেকে এন্ট্রি করা নম্বর ও উপস্থিতি আপনি সরাসরি দেখতে পারবেন। একই শ্রেণির তথ্যের নিরাপত্তা নিশ্চিত করতে শিক্ষক আইডি থেকে নম্বর এডিট বা সেভ আপাতত বন্ধ রয়েছে।
            </span>
          </div>
        )}

        {/* Live Remote Sync / Error Alert Strip */}
        {(!readOnly && marksSyncStatus === 'error' && marksSyncError) && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                <strong>সতর্কতা:</strong> {marksSyncError} (আপনার এন্ট্রিকৃত নম্বর এই ডিভাইসে নিরাপদে জমা আছে)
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
                onClick={handleExplicitSaveAndSync}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                এখনই পুনরায় সিঙ্ক করুন
              </button>
              {(pendingMarksCount > 0 || quarantinedMarksCount > 0) && (
                <button
                  type="button"
                  onClick={() => exportPendingMarksBackup()}
                  className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold cursor-pointer"
                >
                  ব্যাকআপ ডাউনলোড (JSON)
                </button>
              )}
            </div>
          </div>
        )}

        {remoteToast && (
          <div className="mb-4 p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-900 flex items-center gap-2">
            <Radio className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>{remoteToast}</span>
          </div>
        )}

        {/* Filter Dropdowns Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-5 gap-3">
          {/* Exam */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              <Calendar className="w-3.5 h-3.5 inline mr-1 text-slate-500" />
              পরীক্ষার নাম
            </label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {examTerms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.nameBn}
                </option>
              ))}
            </select>
          </div>

          {/* Academic Year */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">শিক্ষাবর্ষ</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="২০২৬">২০২৬ ইং</option>
              <option value="২০২৫">২০২৫ ইং</option>
              <option value="২০২৭">২০২৭ ইং</option>
            </select>
          </div>

          {/* Class */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              <Layers className="w-3.5 h-3.5 inline mr-1 text-slate-500" />
              শ্রেণি
            </label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full text-sm font-semibold border border-indigo-300 rounded-lg px-2.5 py-2 bg-indigo-50/50 text-indigo-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.nameBn}
                </option>
              ))}
            </select>
          </div>

          {/* Section */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">শাখা</label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-2 bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              <option value="">সকল শাখা</option>
              <option value="ক">ক শাখা</option>
              <option value="খ">খ শাখা</option>
              <option value="সাধারণ">সাধারণ</option>
            </select>
          </div>

          {/* Subject (if subject-wise mode) */}
          {entryMode === 'subject_wise' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  <BookOpen className="w-3.5 h-3.5 inline mr-1 text-indigo-600" />
                  বিষয় নির্বাচন
                </label>
                {!readOnly && onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('subjects')}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer"
                    title="বিষয় যোগ বা পরিমার্জন করুন"
                  >
                    + বিষয় ব্যবস্থাপনা
                  </button>
                )}
              </div>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full text-sm font-bold border border-amber-400 rounded-lg px-2.5 py-2 bg-amber-50 text-amber-950 focus:ring-2 focus:ring-amber-500 focus:outline-none"
              >
                {subjects.length === 0 ? (
                  <option value="">কোনো বিষয় নেই</option>
                ) : (
                  subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.nameBn} (পূর্ণমান {toBengaliNumber(sub.fullMarks)}{sub.hasMonthlyExam === false ? ' • ১০০% পরীক্ষা' : ''})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {/* Student (if student-wise mode) */}
          {entryMode === 'student_wise' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                <Users className="w-3.5 h-3.5 inline mr-1 text-indigo-600" />
                শিক্ষার্থী নির্বাচন
              </label>
              <select
                value={activeStudentId}
                onChange={(e) => setActiveStudentId(e.target.value)}
                className="w-full text-sm font-bold border border-indigo-300 rounded-lg px-2.5 py-2 bg-white text-indigo-950 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                {filteredStudents.map((std) => (
                  <option key={std.id} value={std.id}>
                    রোল {toBengaliRoll(std.roll)} - {std.nameBn}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Top-Level Attendance CSV Recovery Strip (Visible immediately on mobile & desktop) */}
        {!readOnly && (
          <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5">
            <div className="text-xs text-amber-950">
              <span className="font-black">হাজিরা খাতার উপস্থিতি রিকভার (CSV): </span>
              <span>
                পুরনো উপস্থিতির CSV ফাইল আপলোড করলে রেজাল্ট কার্ডের &ldquo;মোট কার্য দিবস, উপস্থিতি ও অনুপস্থিতি&rdquo; সেলে যুক্ত হবে।
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={attCsvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleUploadAttendanceCsv(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleDownloadSampleAttCsv}
                className="inline-flex items-center px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-950 text-xs font-bold transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                নমুনা CSV
              </button>
              <button
                type="button"
                disabled={isImportingAttCsv || filteredStudents.length === 0}
                onClick={() => attCsvInputRef.current?.click()}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-black shadow-xs transition cursor-pointer"
              >
                {isImportingAttCsv ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 mr-1.5" />
                )}
                <span>{isImportingAttCsv ? 'আপলোড হচ্ছে...' : 'উপস্থিতি CSV আপলোড'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Saved Database Marks Quick Summary & Navigator */}
        {savedMarksOverview.totalSavedAllExams > 0 && (
          <div className="mt-4 pt-3.5 border-t border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Database className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>কেন্দ্রীয় ডাটাবেজে সংরক্ষিত নম্বর ({toBengaliNumber(selectedYear)} ইং):</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {savedMarksOverview.examSummaries.map((ex) => {
                  const isActive = ex.id === selectedExamId;
                  const hasData = ex.studentCount > 0;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setSelectedExamId(ex.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                        isActive
                          ? hasData
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                            : 'bg-amber-100 text-amber-950 border-amber-400'
                          : hasData
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{ex.nameBn}:</span>
                      <span>
                        {hasData
                          ? `${toBengaliNumber(ex.studentCount)} শিক্ষার্থী (${toBengaliNumber(ex.entryCount)} নম্বর)`
                          : 'খালি'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {savedMarksOverview.totalSavedInSelectedExam === 0 ? (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <span>
                  নির্বাচিত পরীক্ষায় এখনো কোনো নম্বর এন্ট্রি হয়নি — সংরক্ষিত নম্বর দেখতে উপরের সবুজ ব্যাজ (যেমন{' '}
                  <strong>
                    {savedMarksOverview.examSummaries.find((x) => x.studentCount > 0)?.nameBn || '২য় সাময়িক পরীক্ষা'}
                  </strong>
                  ) এ ক্লিক করুন।
                </span>
              </div>
            ) : entryMode === 'subject_wise' && savedMarksOverview.subjectStatsForCurrentClass.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-600 mr-1">
                  {currentClass?.nameBn || 'শ্রেণি'} ({examTerms.find((t) => t.id === selectedExamId)?.nameBn}):
                </span>
                {savedMarksOverview.subjectStatsForCurrentClass.map((subSt) => {
                  const isCur = subSt.id === selectedSubjectId;
                  const hasSubData = subSt.enteredCount > 0;
                  return (
                    <button
                      key={subSt.id}
                      type="button"
                      onClick={() => setSelectedSubjectId(subSt.id)}
                      className={`px-2 py-0.5 rounded border font-semibold transition cursor-pointer ${
                        isCur
                          ? 'bg-indigo-600 text-white border-indigo-700'
                          : hasSubData
                          ? 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {subSt.nameBn} ({toBengaliNumber(subSt.enteredCount)}/{toBengaliNumber(subSt.totalStudents)})
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* PRINCIPAL APPROVAL STATUS & EXPLICIT SUBMISSION CARD */}
      {entryMode === 'subject_wise' && selectedSubjectId && (
        <div
          className={`rounded-xl border p-4 space-y-3 ${
            activeSubjectSubmission
              ? MARK_SUBMISSION_STATUS_META[activeSubjectSubmission.status].borderClass
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#0F1E3D] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-700" />
                  <span>অধ্যক্ষ অনুমোদন অবস্থা ({activeSubject?.nameBn || 'বিষয়'}):</span>
                </span>

                {activeSubjectSubmission ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                      MARK_SUBMISSION_STATUS_META[activeSubjectSubmission.status].badgeClass
                    }`}
                  >
                    {activeSubjectSubmission.status === 'approved' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : activeSubjectSubmission.status === 'disapproved' ? (
                      <XCircle className="w-3 h-3" />
                    ) : (
                      <Clock className="w-3 h-3" />
                    )}
                    {MARK_SUBMISSION_STATUS_META[activeSubjectSubmission.status].labelBn}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11px] font-bold bg-slate-100 text-slate-700 border-slate-300">
                    <Clock className="w-3 h-3" />
                    {activeSubjectLiveStats.enteredCount > 0
                      ? 'সিঙ্ক হয়েছে — অধ্যক্ষের পর্যবেক্ষণের অপেক্ষায়'
                      : 'এখনো নম্বর এন্ট্রি শুরু হয়নি'}
                  </span>
                )}

                <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                  অগ্রগতি: {toBengaliNumber(activeSubjectLiveStats.enteredCount)}/
                  {toBengaliNumber(activeSubjectLiveStats.totalStudents)} জন (
                  {toBengaliNumber(activeSubjectLiveStats.percentage)}%)
                </span>
              </div>

              {activeSubjectSubmission?.principalComment && (
                <div
                  className={`text-xs px-3 py-2 rounded-lg border flex items-start gap-2 ${
                    activeSubjectSubmission.status === 'disapproved'
                      ? 'bg-rose-50 border-rose-300 text-rose-950 font-semibold'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-indigo-700" />
                  <div>
                    <span className="font-bold">
                      অধ্যক্ষের মন্তব্য/নির্দেশনা
                      {activeSubjectSubmission.principalNameBn
                        ? ` (${activeSubjectSubmission.principalNameBn})`
                        : ''}
                      :
                    </span>{' '}
                    {activeSubjectSubmission.principalComment}
                  </div>
                </div>
              )}
            </div>

            {!readOnly && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={teacherNoteInput}
                  onChange={(e) => setTeacherNoteInput(e.target.value)}
                  placeholder="অধ্যক্ষের জন্য নোট (ঐচ্ছিক)..."
                  className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white min-w-[200px]"
                />
                <button
                  type="button"
                  onClick={handleSubmitForPrincipalApproval}
                  disabled={isSubmittingApproval}
                  className="px-3.5 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172B54] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {isSubmittingApproval ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>
                    {activeSubjectSubmission?.status === 'disapproved'
                      ? 'সংশোধন করে পুনরায় জমা দিন'
                      : 'অধ্যক্ষের অনুমোদনের জন্য জমা দিন'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {!readOnly && approvalSubmitMsg && (
            <div
              className={`text-xs font-semibold px-3 py-2 rounded-lg border flex items-center gap-2 ${
                approvalSubmitMsg.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{approvalSubmitMsg.text}</span>
            </div>
          )}
        </div>
      )}

      {/* WEB SPEECH API: VOICE ATTENDANCE & MARK ENTRY DOCK */}
      {!readOnly && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition ${
                  isListening
                    ? 'bg-rose-600 text-white'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                }`}
              >
                {isListening ? <Volume2 className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 font-serif">
                    ভয়েস কমান্ড এন্ট্রি (হাজিরা ও নম্বর)
                  </h3>
                  {isListening ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                      মাইক্রোফোন সক্রিয় — কথা বলুন
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                      Web Speech API
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  ক্লাসরুমে বসে মুখে বললেই রোল নম্বর অনুযায়ী হাজিরা ও পরীক্ষার নম্বর স্বয়ংক্রিয়ভাবে এন্ট্রি হয়ে যাবে।
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Speech Recognition Language Selector */}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSpeechLang('bn-BD');
                    if (isListening) startVoiceListening('bn-BD');
                  }}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition cursor-pointer ${
                    speechLang === 'bn-BD' ? 'bg-white text-indigo-800 shadow-sm font-bold' : 'text-slate-600'
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSpeechLang('en-US');
                    if (isListening) startVoiceListening('en-US');
                  }}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition cursor-pointer ${
                    speechLang === 'en-US' ? 'bg-white text-indigo-800 shadow-sm font-bold' : 'text-slate-600'
                  }`}
                >
                  English
                </button>
              </div>

              {isListening ? (
                <button
                  type="button"
                  onClick={stopVoiceListening}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer"
                >
                  <MicOff className="w-4 h-4" />
                  <span>ভয়েস বন্ধ করুন</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!speechSupported}
                  onClick={() => startVoiceListening()}
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs sm:text-sm font-bold transition flex items-center gap-2 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>ভয়েস এন্ট্রি চালু করুন</span>
                </button>
              )}
            </div>
          </div>

          {!speechSupported && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                আপনার বর্তমান ব্রাউজার Web Speech Recognition সাপোর্ট করে না। ভয়েস এন্ট্রি ব্যবহারের জন্য Google Chrome বা Microsoft Edge ব্যবহার করুন। তবে নিচের উদাহরণগুলোতে ক্লিক করে দ্রুত পরীক্ষা করতে পারবেন।
              </span>
            </div>
          )}

          {voiceError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{voiceError}</span>
            </div>
          )}

          {/* Live Transcript + Clickable Command Samples */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
            <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-col justify-center">
              <div className="text-[11px] font-semibold text-slate-500 mb-1">লাইভ শ্রুত কমান্ড:</div>
              <div className="text-xs sm:text-sm font-medium text-slate-900 min-h-[20px]">
                {voiceInterim ? (
                  <span className="text-indigo-700 italic">{voiceInterim}...</span>
                ) : voiceTranscript ? (
                  <span>&ldquo;{voiceTranscript}&rdquo;</span>
                ) : (
                  <span className="text-slate-400">
                    যেমন বলুন: &ldquo;রোল ১ নম্বর ৮৮&rdquo; অথবা &ldquo;রোল ২ উপস্থিত&rdquo;
                  </span>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">নমুনা কমান্ড (ক্লিকেও চলবে):</span>
              {[
                'রোল ১ নম্বর ৮৫',
                'রোল ১ মাসিক ১৮',
                'রোল ১ উপস্থিত',
                'রোল ২ অনুপস্থিত',
                'রোল ৩ উপস্থিতি ১১৪',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setVoiceTranscript(sample);
                    executeVoiceTranscript(sample);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-800 border border-slate-200 hover:border-indigo-200 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          {/* Recent Voice Actions Log with 1-click Undo */}
          {voiceHistory.length > 0 && (
            <div className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-500">সর্বশেষ কমান্ড:</span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-medium border ${
                    voiceHistory[0].ok
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}
                >
                  {voiceHistory[0].summary}
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">{voiceHistory[0].time}</span>
              </div>

              {voiceHistory[0].undo && (
                <button
                  type="button"
                  onClick={() => {
                    const fn = voiceHistory[0].undo;
                    if (fn) {
                      fn();
                      setVoiceHistory((prev) => prev.slice(1));
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>পূর্বাবস্থায় ফিরুন</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUBJECT-WISE ENTRY TABLE (All Students of this Class for Selected Subject) */}
      {entryMode === 'subject_wise' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Header Bar with quick tools */}
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-slate-800 text-sm sm:text-base">
                {currentClass?.nameBn || ''} &gt; {activeSubject?.nameBn || ''}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                পূর্ণমান: {toBengaliNumber(fullMarks)}
              </span>
              <span className="text-xs text-slate-500">
                (শিক্ষার্থী সংখ্যা: {toBengaliNumber(filteredStudents.length)})
              </span>
            </div>

            {/* Quick bulk fill helper & Term Attendance Toggle */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {!readOnly && (
                <>
                  <span className="text-slate-600 font-medium hidden sm:inline">
                    মাসিক ২০% কুইক ফিল:
                  </span>
                  <button
                    onClick={() => handleBulkFillMonthly(18)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-700 font-semibold"
                  >
                    ১৮
                  </button>
                  <button
                    onClick={() => handleBulkFillMonthly(17)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-700 font-semibold"
                  >
                    ১৭
                  </button>
                  <button
                    onClick={() => handleBulkFillMonthly(16)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-slate-700 font-semibold"
                  >
                    ১৬
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowTermAttendanceCols((prev) => !prev)}
                className={`ml-1 px-2.5 py-1 rounded border font-bold transition cursor-pointer ${
                  showTermAttendanceCols
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-300'
                }`}
              >
                {showTermAttendanceCols
                  ? 'উপস্থিতি কলাম লুকান'
                  : readOnly
                  ? 'রেজাল্ট কার্ড উপস্থিতি দেখুন'
                  : 'রেজাল্ট কার্ড উপস্থিতি এন্ট্রি ✓'}
              </button>

              {!readOnly && (
                <>
                  <button
                    type="button"
                    disabled={isImportingAttCsv || filteredStudents.length === 0}
                    onClick={() => attCsvInputRef.current?.click()}
                    className="ml-1 px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1 transition cursor-pointer"
                    title="হাজিরা খাতার CSV ফাইল আপলোড করে রেজাল্ট কার্ডের উপস্থিতি রিকভার করুন"
                  >
                    {isImportingAttCsv ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>উপস্থিতি CSV আপলোড</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSampleAttCsv}
                    className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1 transition cursor-pointer"
                    title="নমুনা হাজিরা CSV ডাউনলোড করুন"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>নমুনা CSV</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {!readOnly && showTermAttendanceCols && (
            <div className="bg-teal-50/70 border-b border-teal-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-teal-950">
                নিচের সারণিতে প্রতিটি শিক্ষার্থীর <strong>মোট কার্যদিবস</strong> ও <strong>উপস্থিতির দিন</strong> দিন (অথবা CSV আপলোড করুন) — এটিই রেজাল্ট কার্ডের নিচে দেখাবে।
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={bulkTermWorkingDays}
                  onChange={(e) => setBulkTermWorkingDays(e.target.value)}
                  placeholder="সকলের কার্যদিবস"
                  className="w-28 px-2 py-1 rounded border border-teal-300 bg-white text-center font-bold"
                />
                <button
                  type="button"
                  onClick={handleApplyBulkTermWorkingDays}
                  className="px-2.5 py-1 rounded bg-teal-800 hover:bg-teal-900 text-white font-bold cursor-pointer"
                >
                  সবাইকে দিন
                </button>
              </div>
            </div>
          )}

          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-700 text-xs font-bold border-b border-slate-200 uppercase tracking-wider">
                  <th className="py-3 px-3 text-center w-16">রোল</th>
                  <th className="py-3 px-3">শিক্ষার্থীর নাম</th>
                  <th className="py-3 px-2 text-center w-36 bg-emerald-50/40">
                    আজকের হাজিরা
                    <div className="text-[10px] text-slate-500 font-normal">(ভয়েস / ক্লিক)</div>
                  </th>
                  <th className="py-3 px-2 text-center w-32 bg-amber-50/60">
                    প্রাপ্ত নম্বর
                    <div className="text-[10px] text-amber-800 font-normal">
                      (পূর্ণমান {toBengaliNumber(fullMarks)})
                    </div>
                  </th>
                  <th className="py-3 px-2 text-center w-28 bg-slate-50">
                    {activeSubject?.hasMonthlyExam === false ? 'প্রাপ্ত মূল নম্বর' : '৮০% হিসাব'}
                    <div className="text-[10px] text-slate-500 font-normal">
                      {activeSubject?.hasMonthlyExam === false ? '(১০০% চূড়ান্ত)' : '(অটোমেটিক)'}
                    </div>
                  </th>
                  <th className="py-3 px-2 text-center w-28 bg-blue-50/60">
                    মাসিক ২০%
                    <div className="text-[10px] text-blue-800 font-normal">
                      {activeSubject?.hasMonthlyExam === false ? '(প্রযোজ্য নয়)' : '(ধারাবাহিক)'}
                    </div>
                  </th>
                  <th className="py-3 px-2 text-center w-28 bg-emerald-50/60 font-bold">
                    মোট প্রাপ্ত নম্বর
                  </th>
                  <th className="py-3 px-2 text-center w-24">গ্রেড / পয়েন্ট</th>
                  {showTermAttendanceCols && (
                    <>
                      <th className="py-3 px-2 text-center w-24 bg-teal-50/70">কার্যদিবস</th>
                      <th className="py-3 px-2 text-center w-24 bg-teal-50/70">উপস্থিতি</th>
                    </>
                  )}
                  <th className="py-3 px-3 w-48">শিক্ষকের মন্তব্য / নোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={showTermAttendanceCols ? 11 : 9} className="py-8 text-center text-slate-500 font-medium">
                      এই শ্রেণি ও শাখায় কোন শিক্ষার্থী পাওয়া যায়নি। &quot;শিক্ষার্থী তথ্য&quot; ট্যাব থেকে শিক্ষার্থী যুক্ত করুন।
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((std, index) => {
                    const examVal = localMarks[std.id]?.examMarks || '';
                    const monthlyVal = localMarks[std.id]?.monthly20 || '';
                    const remarksVal = localMarks[std.id]?.remarks || '';

                    const numExam = examVal !== '' && Number.isFinite(parseFloat(examVal)) ? parseFloat(examVal) : null;
                    const numMonthly = monthlyVal !== '' && Number.isFinite(parseFloat(monthlyVal)) ? parseFloat(monthlyVal) : null;

                    const { calcMarks80: calc80, totalMarks: totalObtained } = computeSubjectMarksSplit(
                      numExam,
                      numMonthly,
                      activeSubject?.hasMonthlyExam !== false
                    );

                    const grade = calculateGrade(totalObtained, fullMarks);
                    const todayStatus = todayAttendanceMap[std.id]?.status;
                    const isVoiceHighlighted = lastHighlightedStudentId === std.id;

                    return (
                      <tr
                        key={std.id}
                        className={`transition ${
                          isVoiceHighlighted
                            ? 'bg-indigo-50 ring-1 ring-inset ring-indigo-300'
                            : `hover:bg-indigo-50/30 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}`
                        }`}
                      >
                        {/* Roll */}
                        <td className="py-2.5 px-3 text-center font-bold text-slate-900 tabular-nums">
                          {toBengaliRoll(std.roll)}
                        </td>

                        {/* Name */}
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{std.nameBn}</div>
                          {std.section && (
                            <span className="text-[11px] text-slate-500">শাখা: {std.section}</span>
                          )}
                        </td>

                        {/* Today's Roll-call Attendance Quick Toggle */}
                        <td className="py-2.5 px-2 text-center bg-emerald-50/20">
                          <div className="inline-flex items-center gap-1">
                            {(
                              [
                                { id: 'present' as const, label: 'উপস্থিত', active: 'bg-emerald-600 text-white border-emerald-600' },
                                { id: 'absent' as const, label: 'অনু.', active: 'bg-rose-600 text-white border-rose-600' },
                                { id: 'late' as const, label: 'দেরি', active: 'bg-amber-500 text-slate-950 border-amber-500' },
                              ]
                            ).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                disabled={readOnly}
                                onClick={() => handleDailyAttendanceToggle(std.id, st.id)}
                                className={`px-1.5 py-1 rounded text-[11px] font-bold border transition ${
                                  readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                                } ${
                                  todayStatus === st.id
                                    ? st.active
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </td>

                        {/* Exam Marks Input */}
                        <td className="py-2.5 px-2 text-center bg-amber-50/40">
                          <input
                            type="number"
                            min="0"
                            max={fullMarks}
                            step="any"
                            placeholder="০-১০০"
                            disabled={readOnly}
                            value={examVal}
                            onFocus={() => {
                              activeEditingFieldRef.current = `${std.id}:examMarks`;
                            }}
                            onBlur={() => {
                              if (activeEditingFieldRef.current === `${std.id}:examMarks`) {
                                activeEditingFieldRef.current = null;
                              }
                            }}
                            onChange={(e) => handleExamMarkChange(std.id, e.target.value)}
                            className="w-24 text-center font-bold text-base border-2 border-amber-300 rounded-lg py-1 px-2 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 focus:outline-none bg-white text-slate-950 disabled:bg-slate-100 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-not-allowed"
                          />
                        </td>

                        {/* 80% auto mark */}
                        <td className="py-2.5 px-2 text-center font-bold text-slate-700 bg-slate-50">
                          {calc80 !== null ? toBengaliNumber(calc80) : '-'}
                        </td>

                        {/* Monthly 20% mark Input */}
                        <td className="py-2.5 px-2 text-center bg-blue-50/40">
                          {activeSubject?.hasMonthlyExam === false ? (
                            <span className="text-[11px] text-slate-400 font-medium italic">
                              প্রযোজ্য নয়
                            </span>
                          ) : (
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="any"
                              placeholder="০-২০"
                              disabled={readOnly}
                              value={monthlyVal}
                              onFocus={() => {
                                activeEditingFieldRef.current = `${std.id}:monthly20`;
                              }}
                              onBlur={() => {
                                if (activeEditingFieldRef.current === `${std.id}:monthly20`) {
                                  activeEditingFieldRef.current = null;
                                }
                              }}
                              onChange={(e) => handleMonthlyMarkChange(std.id, e.target.value)}
                              className="w-20 text-center font-semibold text-sm border border-blue-300 rounded-lg py-1 px-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white text-blue-950 disabled:bg-slate-100 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-not-allowed"
                            />
                          )}
                        </td>

                        {/* Total Obtained */}
                        <td className="py-2.5 px-2 text-center font-bold text-base text-emerald-800 bg-emerald-50/40">
                          {totalObtained !== null ? toBengaliNumber(totalObtained) : '-'}
                        </td>

                        {/* Grade & Point */}
                        <td className="py-2.5 px-2 text-center">
                          {totalObtained !== null ? (
                            <div className="inline-flex flex-col items-center">
                              <span
                                className={`px-2 py-0.5 rounded text-xs font-bold ${
                                  grade.letterGrade === 'F'
                                    ? 'bg-rose-100 text-rose-800'
                                    : grade.letterGrade === 'A+'
                                    ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                                    : 'bg-indigo-100 text-indigo-800'
                                }`}
                              >
                                {grade.letterGrade}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {grade.gradePoint.toFixed(2)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        {showTermAttendanceCols && (
                          <>
                            <td className="py-2.5 px-2 text-center bg-teal-50/30">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="দিন"
                                disabled={readOnly}
                                value={localMarks[std.id]?.workingDays || ''}
                                onFocus={() => {
                                  activeEditingFieldRef.current = `${std.id}:workingDays`;
                                }}
                                onBlur={() => {
                                  if (activeEditingFieldRef.current === `${std.id}:workingDays`) {
                                    activeEditingFieldRef.current = null;
                                  }
                                }}
                                onChange={(e) => handleTermWorkingDaysChange(std.id, e.target.value)}
                                className="w-16 text-center text-xs font-bold border border-teal-300 rounded-md py-1 px-1 bg-white tabular-nums disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-center bg-teal-50/30">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="উপস্থিত"
                                disabled={readOnly}
                                value={localMarks[std.id]?.attendance || ''}
                                onFocus={() => {
                                  activeEditingFieldRef.current = `${std.id}:attendance`;
                                }}
                                onBlur={() => {
                                  if (activeEditingFieldRef.current === `${std.id}:attendance`) {
                                    activeEditingFieldRef.current = null;
                                  }
                                }}
                                onChange={(e) => handleTermAttendanceChange(std.id, e.target.value)}
                                className="w-16 text-center text-xs font-bold border border-teal-300 rounded-md py-1 px-1 bg-white tabular-nums disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                              />
                            </td>
                          </>
                        )}

                        {/* Remarks */}
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            placeholder={readOnly ? '—' : 'মন্তব্য লিখুন...'}
                            disabled={readOnly}
                            value={remarksVal}
                            onFocus={() => {
                              activeEditingFieldRef.current = `${std.id}:remarks`;
                            }}
                            onBlur={() => {
                              if (activeEditingFieldRef.current === `${std.id}:remarks`) {
                                activeEditingFieldRef.current = null;
                              }
                            }}
                            onChange={(e) => handleRemarksChange(std.id, e.target.value)}
                            className="w-full text-xs border border-slate-300 rounded-md py-1 px-2 focus:ring-1 focus:ring-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Explicit Sync Footer Bar */}
          {!readOnly && filteredStudents.length > 0 && (
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 flex items-center gap-2">
                {marksSyncStatus === 'error' ? (
                  <span className="text-rose-700 font-semibold">
                    {marksSyncError || 'সিঙ্ক ব্যর্থ হয়েছে — নিচের বাটনে চাপুন'}
                  </span>
                ) : marksSyncStatus === 'syncing' || marksSyncStatus === 'pending' ? (
                  <span className="text-amber-700 font-semibold">
                    {toBengaliNumber(pendingMarksCount)}টি পরিবর্তন সার্ভারে পাঠানো হচ্ছে...
                  </span>
                ) : lastMarksSyncedAt ? (
                  <span className="text-emerald-700 font-semibold">
                    সর্বশেষ সিঙ্ক: {lastMarksSyncedAt} • প্রিন্সিপাল ও অফিস কম্পিউটারে লাইভ দৃশ্যমান
                  </span>
                ) : (
                  <span>প্রতিটি নম্বর লেখার সাথে সাথেই সরাসরি কেন্দ্রীয় সার্ভারে সিঙ্ক হয়।</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleExplicitSaveAndSync}
                disabled={isManualSyncing}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
              >
                <Save className="w-4 h-4 mr-1.5" />
                <span>{isManualSyncing ? 'সার্ভারে পাঠানো হচ্ছে...' : 'সব মার্ক সার্ভারে সেভ ও সিঙ্ক করুন'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* STUDENT-WISE ENTRY (All Subjects for One Student) */}
      {entryMode === 'student_wise' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <span className="text-xs text-indigo-600 font-bold uppercase tracking-wider">
                {readOnly ? 'একক শিক্ষার্থী ফলাফল (শুধুমাত্র দেখুন)' : 'একক শিক্ষার্থী এন্ট্রি মোড'}
              </span>
              <h3 className="text-xl font-bold text-slate-900 font-serif">
                {filteredStudents.find((s) => s.id === activeStudentId)?.nameBn || 'শিক্ষার্থী'} (রোল:{' '}
                {toBengaliRoll(filteredStudents.find((s) => s.id === activeStudentId)?.roll || 1)})
              </h3>
            </div>

            {/* Today's attendance + Quick Next/Prev student navigation */}
            <div className="flex flex-wrap items-center gap-2">
              {activeStudentId && (
                <div className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                  <span className="text-[11px] font-semibold text-slate-600 mr-1">আজকের হাজিরা:</span>
                  {(
                    [
                      { id: 'present' as const, label: 'উপস্থিত', active: 'bg-emerald-600 text-white border-emerald-600' },
                      { id: 'absent' as const, label: 'অনুপস্থিত', active: 'bg-rose-600 text-white border-rose-600' },
                      { id: 'late' as const, label: 'বিলম্ব', active: 'bg-amber-500 text-slate-950 border-amber-500' },
                    ]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={readOnly}
                      onClick={() => handleDailyAttendanceToggle(activeStudentId, st.id)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border transition ${
                        readOnly ? 'cursor-default opacity-85' : 'cursor-pointer'
                      } ${
                        todayAttendanceMap[activeStudentId]?.status === st.id
                          ? st.active
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
              <button
                disabled={filteredStudents.findIndex((s) => s.id === activeStudentId) <= 0}
                onClick={() => {
                  const idx = filteredStudents.findIndex((s) => s.id === activeStudentId);
                  if (idx > 0) setActiveStudentId(filteredStudents[idx - 1].id);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                পূর্ববর্তী
              </button>
              <button
                disabled={filteredStudents.findIndex((s) => s.id === activeStudentId) >= filteredStudents.length - 1}
                onClick={() => {
                  const idx = filteredStudents.findIndex((s) => s.id === activeStudentId);
                  if (idx < filteredStudents.length - 1) setActiveStudentId(filteredStudents[idx + 1].id);
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-40 flex items-center cursor-pointer"
              >
                পরবর্তী শিক্ষার্থী <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
            </div>
          </div>

          {/* Subjects Table for this student */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-xs font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3">বিষয়</th>
                  <th className="py-2.5 px-2 text-center w-24">মোট নম্বর</th>
                  <th className="py-2.5 px-2 text-center w-32 bg-amber-50">প্রাপ্ত নম্বর</th>
                  <th className="py-2.5 px-2 text-center w-28">৮০% নম্বর</th>
                  <th className="py-2.5 px-2 text-center w-28 bg-blue-50">মাসিক ২০%</th>
                  <th className="py-2.5 px-2 text-center w-28 bg-emerald-50">মোট প্রাপ্ত</th>
                  <th className="py-2.5 px-2 text-center w-24">গ্রেড / পয়েন্ট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {subjects.map((sub) => {
                  const recordId = `${activeStudentId}_${selectedExamId}_${selectedYear}`;
                  const rec = examRecords[recordId];
                  const subMark = rec?.marks?.[sub.id];

                  const examMarks = subMark?.examMarks !== null && subMark?.examMarks !== undefined ? subMark.examMarks : '';
                  const monthly20 = subMark?.monthlyMarks20 !== null && subMark?.monthlyMarks20 !== undefined ? subMark.monthlyMarks20 : '';
                  const split =
                    subMark?.examMarks !== null && subMark?.examMarks !== undefined
                      ? computeSubjectMarksSplit(
                          subMark.examMarks,
                          subMark.monthlyMarks20 ?? null,
                          sub.hasMonthlyExam !== false
                        )
                      : {
                          calcMarks80: subMark?.calcMarks80 ?? null,
                          totalMarks: subMark?.totalMarks ?? null,
                        };
                  const calc80 = split.calcMarks80;
                  const totalMarks = split.totalMarks;
                  const grade = calculateGrade(totalMarks, sub.fullMarks);

                  return (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-800">{sub.nameBn}</td>
                      <td className="py-2 px-2 text-center font-bold text-slate-600">
                        {toBengaliNumber(sub.fullMarks)}
                      </td>
                      <td className="py-2 px-2 text-center bg-amber-50/50">
                        <input
                          type="number"
                          min="0"
                          max={sub.fullMarks}
                          step="any"
                          placeholder="০"
                          disabled={readOnly}
                          value={examMarks}
                          onChange={(e) => {
                            const val = parseClampedMark(e.target.value, sub.fullMarks);
                            saveMarkRecord(
                              activeStudentId,
                              selectedExamId,
                              selectedYear,
                              selectedClassId,
                              selectedSection,
                              sub.id,
                              { examMarks: val }
                            );
                          }}
                          className="w-20 text-center font-bold text-sm border-2 border-amber-300 rounded py-1 px-1 bg-white disabled:bg-slate-100 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-not-allowed"
                        />
                      </td>
                      <td className="py-2 px-2 text-center font-bold text-slate-700">
                        {calc80 !== null ? toBengaliNumber(calc80) : '-'}
                      </td>
                      <td className="py-2 px-2 text-center bg-blue-50/50">
                        {sub.hasMonthlyExam === false ? (
                          <span className="text-[11px] text-slate-400 font-medium italic">
                            প্রযোজ্য নয়
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            max="20"
                            step="any"
                            placeholder="০"
                            disabled={readOnly}
                            value={monthly20}
                            onChange={(e) => {
                              const val = parseClampedMark(e.target.value, 20);
                              saveMarkRecord(
                                activeStudentId,
                                selectedExamId,
                                selectedYear,
                                selectedClassId,
                                selectedSection,
                                sub.id,
                                { monthlyMarks20: val }
                              );
                            }}
                            className="w-16 text-center font-semibold text-sm border border-blue-300 rounded py-1 px-1 bg-white disabled:bg-slate-100 disabled:text-slate-700 disabled:border-slate-200 disabled:cursor-not-allowed"
                          />
                        )}
                      </td>
                      <td className="py-2 px-2 text-center font-bold text-emerald-800 bg-emerald-50/40">
                        {totalMarks !== null ? toBengaliNumber(totalMarks) : '-'}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {totalMarks !== null ? (
                          <span className="font-bold text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                            {grade.letterGrade} ({grade.gradePoint.toFixed(1)})
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Student's Attendance and Remarks Card */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">মোট কার্য দিবস</label>
              <input
                type="number"
                min="0"
                max="366"
                placeholder="যেমন: ৮৫"
                disabled={readOnly}
                value={examRecords[`${activeStudentId}_${selectedExamId}_${selectedYear}`]?.workingDays ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') return;
                  const val = Math.min(366, Math.max(0, parseInt(raw, 10) || 0));
                  saveMarkRecord(
                    activeStudentId,
                    selectedExamId,
                    selectedYear,
                    selectedClassId,
                    selectedSection,
                    subjects[0]?.id || '',
                    {},
                    { workingDays: val }
                  );
                }}
                className="w-full text-sm border border-slate-300 rounded-lg p-2 tabular-nums disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">উপস্থিতির দিন</label>
              <input
                type="number"
                min="0"
                max="366"
                placeholder="যেমন: ৭৮"
                disabled={readOnly}
                value={examRecords[`${activeStudentId}_${selectedExamId}_${selectedYear}`]?.attendance ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') return;
                  const val = Math.min(366, Math.max(0, parseInt(raw, 10) || 0));
                  saveMarkRecord(
                    activeStudentId,
                    selectedExamId,
                    selectedYear,
                    selectedClassId,
                    selectedSection,
                    subjects[0]?.id || '',
                    {},
                    { attendance: val }
                  );
                }}
                className="w-full text-sm border border-slate-300 rounded-lg p-2 tabular-nums disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">অনুপস্থিতি (স্বয়ংক্রিয়)</label>
              <div className="w-full text-sm border border-slate-200 bg-slate-50 rounded-lg p-2 font-bold text-slate-700 tabular-nums">
                {(() => {
                  const rec = examRecords[`${activeStudentId}_${selectedExamId}_${selectedYear}`];
                  if (rec?.workingDays !== undefined && rec?.attendance !== undefined) {
                    return `${toBengaliNumber(Math.max(0, rec.workingDays - rec.attendance))} দিন`;
                  }
                  return '—';
                })()}
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">শিক্ষকের মন্তব্য</label>
              <input
                type="text"
                placeholder={readOnly ? '—' : 'লেখাপড়ায় মনোযোগী...'}
                disabled={readOnly}
                value={examRecords[`${activeStudentId}_${selectedExamId}_${selectedYear}`]?.teacherRemarks || ''}
                onChange={(e) => {
                  saveMarkRecord(
                    activeStudentId,
                    selectedExamId,
                    selectedYear,
                    selectedClassId,
                    selectedSection,
                    subjects[0]?.id || '',
                    {},
                    { teacherRemarks: e.target.value }
                  );
                }}
                className="w-full text-sm border border-slate-300 rounded-lg p-2 disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                {marksSyncStatus === 'error' ? (
                  <span className="text-rose-700 font-semibold">
                    {marksSyncError || 'সিঙ্ক ব্যর্থ হয়েছে — পুনরায় পাঠান'}
                  </span>
                ) : marksSyncStatus === 'syncing' || marksSyncStatus === 'pending' ? (
                  <span className="text-amber-700 font-semibold">
                    {toBengaliNumber(pendingMarksCount)}টি পরিবর্তন সার্ভারে পাঠানো হচ্ছে...
                  </span>
                ) : lastMarksSyncedAt ? (
                  <span className="text-emerald-700 font-semibold">
                    সর্বশেষ সিঙ্ক: {lastMarksSyncedAt} • অফিস কম্পিউটারে লাইভ দৃশ্যমান
                  </span>
                ) : (
                  <span>নম্বর এন্ট্রি করার সাথে সাথেই কেন্দ্রীয় সার্ভারে সিঙ্ক হয়।</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleExplicitSaveAndSync}
                disabled={isManualSyncing}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
              >
                <Save className="w-4 h-4 mr-1.5" />
                <span>{isManualSyncing ? 'সার্ভারে পাঠানো হচ্ছে...' : 'সার্ভারে সেভ ও সিঙ্ক করুন'}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

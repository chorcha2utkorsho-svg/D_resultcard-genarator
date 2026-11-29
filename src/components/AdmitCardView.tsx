import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Printer,
  FileDown,
  Eye,
  Sparkles,
  School,
  Image as ImageIcon,
  FileText,
  CheckCircle2,
  Users,
  Layers,
  Upload,
  BookOpen,
  FileBadge,
  Calendar,
  Clock,
  Plus,
  Trash2,
  Save,
  QrCode,
  Sparkles as WandIcon,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { ExamRoutine, ExamRoutineEntry, Student } from '../types';
import { AdmitCardSlip } from './AdmitCardSlip';
import { AdmitCardPreviewModal } from './AdmitCardPreviewModal';
import {
  downloadAdmitCardHtml,
  openAdmitCardInNewTab,
} from '../utils/admitCardExport';
import { toBengaliNumber, toBengaliOrdinal } from '../utils/bengali';
import {
  computeExamDetailsForScan,
  formatDateToBengaliWithWeekday,
  getDhakaTodayYmd,
  sortRoutineEntries,
} from '../utils/examRoutine';

export type PrintMode = 'duplex' | 'front_only' | 'back_only';

export const AdmitCardView: React.FC = () => {
  const {
    schoolInfo,
    classes,
    students,
    examRoutines,
    upsertExamRoutine,
    deleteExamRoutine,
    updateStudentPhoto,
  } = useSchool();
  const [photoSaveStatus, setPhotoSaveStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // 1. Exam Name & Date Banner
  const [examName, setExamName] = useState<string>('বার্ষিক পরীক্ষা - ২০২৬');
  const [examDateBannerBn, setExamDateBannerBn] = useState<string>('');

  // Handle Photo Upload for a specific student (atomic save)
  const handleStudentPhotoUpload = async (studentId: string, base64: string) => {
    setPhotoSaveStatus({ ok: true, message: 'ছবি সার্ভারে সংরক্ষণ হচ্ছে...' });
    const res = await updateStudentPhoto(studentId, 'student', base64);
    setPhotoSaveStatus({ ok: res.ok, message: res.message });
    setTimeout(() => {
      setPhotoSaveStatus((prev) => (prev?.message === res.message ? null : prev));
    }, 4000);
  };

  // 2. Class Selection
  const [selectedClassId, setSelectedClassId] = useState<string>(
    classes[0]?.id || 'class_play'
  );

  // 3. Motto & Room
  const [examMotto, setExamMotto] = useState<string>('শিক্ষা • মূল্যবোধ • সাফল্য');
  const [roomNo, setRoomNo] = useState<string>('১০১');

  // 3b. Exam Routine Draft State & Smart Generator Inputs
  const [examStartDate, setExamStartDate] = useState<string>('2026-12-01');
  const [defaultStartTime, setDefaultStartTime] = useState<string>('10:00');
  const [defaultEndTime, setDefaultEndTime] = useState<string>('12:30');
  const [gapRule, setGapRule] = useState<'friday_off' | 'alternate_day' | 'fri_sat_off'>('friday_off');
  const [subjectsText, setSubjectsText] = useState<string>('');
  const [routineEntries, setRoutineEntries] = useState<ExamRoutineEntry[]>([]);
  const [routineSaveNotice, setRoutineSaveNotice] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [showRoutineEditor, setShowRoutineEditor] = useState<boolean>(true);

  // 4. Print Mode & Screen View Toggle
  const [printMode, setPrintMode] = useState<PrintMode>('duplex');
  const [screenSide, setScreenSide] = useState<'front' | 'back'>('front');

  // 5. Custom Logo & Single Exam Controller Signature (পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর)
  const [customLogo, setCustomLogo] = useState<string>(schoolInfo.logoUrl || '');
  const [examControllerSig, setExamControllerSig] = useState<string>(
    schoolInfo.principalSignatureUrl || ''
  );

  const logoInputRef = useRef<HTMLInputElement>(null);
  const controllerSigInputRef = useRef<HTMLInputElement>(null);

  // 6. Preview Modal
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);

  const printableContainerRef = useRef<HTMLDivElement>(null);

  // Current class
  const currentClass = useMemo(() => {
    return classes.find((c) => c.id === selectedClassId) || classes[0];
  }, [classes, selectedClassId]);

  // Saved routine for (selectedClassId, examName)
  const activeSavedRoutine = useMemo(() => {
    const targetExam = (examName || '').trim().toLowerCase();
    return (
      examRoutines.find(
        (r) => r.classId === selectedClassId && (r.examName || '').trim().toLowerCase() === targetExam
      ) || null
    );
  }, [examRoutines, selectedClassId, examName]);

  // Helper: Generate chronological routine from start date, gap rule, times, and subject names
  const buildRoutineFromGenerator = (
    subjectNames: string[],
    startYmd: string,
    startTime: string,
    endTime: string,
    rule: 'friday_off' | 'alternate_day' | 'fri_sat_off'
  ): ExamRoutineEntry[] => {
    const cleanList = subjectNames.map((s) => s.trim()).filter(Boolean);
    if (cleanList.length === 0) return [];
    const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(startYmd) ? startYmd : '2026-12-01';
    const dt = new Date(`${safeStart}T06:00:00Z`);
    if (Number.isNaN(dt.getTime())) return [];

    const generated: ExamRoutineEntry[] = [];
    cleanList.forEach((subjName, idx) => {
      if (idx > 0) {
        dt.setUTCDate(dt.getUTCDate() + (rule === 'alternate_day' ? 2 : 1));
      }
      // Skip holidays: Friday (5), and optionally Saturday (6)
      while (
        dt.getUTCDay() === 5 ||
        (rule === 'fri_sat_off' && dt.getUTCDay() === 6)
      ) {
        dt.setUTCDate(dt.getUTCDate() + 1);
      }
      generated.push({
        id: `ent_${Date.now()}_${idx}`,
        date: dt.toISOString().split('T')[0],
        subjectNameBn: subjName,
        startTime: startTime || '10:00',
        endTime: endTime || '12:30',
      });
    });
    return generated;
  };

  // Load saved routine when class or exam name changes (or initialize default preview from 1 Dec)
  useEffect(() => {
    const defaultSubjects =
      currentClass?.defaultSubjects?.map((s) => s.nameBn) || [
        'বাংলা',
        'ইংরেজি',
        'গণিত',
        'সাধারণ জ্ঞান',
      ];
    if (activeSavedRoutine) {
      const sortedSaved = sortRoutineEntries(activeSavedRoutine.entries);
      setRoutineEntries(sortedSaved.map((e) => ({ ...e })));
      if (sortedSaved[0]?.date) {
        setExamStartDate(sortedSaved[0].date);
      }
      if (sortedSaved[0]?.startTime) setDefaultStartTime(sortedSaved[0].startTime);
      if (sortedSaved[0]?.endTime) setDefaultEndTime(sortedSaved[0].endTime);
      setSubjectsText(sortedSaved.map((e) => e.subjectNameBn).join(', '));
      if (activeSavedRoutine.examDateBannerBn) {
        setExamDateBannerBn(activeSavedRoutine.examDateBannerBn);
      }
    } else {
      setSubjectsText(defaultSubjects.join(', '));
      const initialPreview = buildRoutineFromGenerator(
        defaultSubjects,
        examStartDate || '2026-12-01',
        defaultStartTime,
        defaultEndTime,
        gapRule
      );
      setRoutineEntries(initialPreview);
    }
  }, [activeSavedRoutine?.id, selectedClassId, examName]);

  // Derived exam date banner text displayed on the Admit Card front cream box (always tracks input/start date)
  const resolvedExamDateBannerBn = useMemo(() => {
    const manual = examDateBannerBn.trim();
    if (manual) return manual;
    const sorted = sortRoutineEntries(routineEntries);
    const effectiveStart = sorted[0]?.date || examStartDate || '2026-12-01';
    return `পরীক্ষার তারিখ: ${formatDateToBengaliWithWeekday(effectiveStart)} থেকে শুরু`;
  }, [examDateBannerBn, routineEntries, examStartDate]);

  // Live preview of what a guardian receives when scanning today
  const routineLivePreview = useMemo(() => {
    const sorted = sortRoutineEntries(routineEntries);
    if (sorted.length === 0) return null;
    const previewRoutine: ExamRoutine = {
      id: activeSavedRoutine?.id || `preview_${selectedClassId}`,
      classId: selectedClassId,
      examName: examName.trim() || 'বার্ষিক পরীক্ষা - ২০২৬',
      examDateBannerBn: resolvedExamDateBannerBn,
      entries: sorted,
      updatedAt: new Date().toISOString(),
    };
    const sampleStd =
      students.find((s) => s.classId === selectedClassId) ||
      ({
        id: 'sample_preview',
        nameBn: 'নমুনা শিক্ষার্থী',
        roll: 1,
        classId: selectedClassId,
      } as Student);
    return computeExamDetailsForScan(sampleStd, [previewRoutine], {
      classes,
      classNameBn: currentClass?.nameBn || 'শ্রেণি',
      preferredExamName: previewRoutine.examName,
    });
  }, [
    routineEntries,
    activeSavedRoutine?.id,
    selectedClassId,
    examName,
    resolvedExamDateBannerBn,
    students,
    classes,
    currentClass?.nameBn,
  ]);

  const handleAddRoutineRow = () => {
    const lastDate =
      routineEntries.length > 0
        ? routineEntries[routineEntries.length - 1].date
        : examStartDate || '2026-12-01';
    const dt = new Date(`${lastDate}T06:00:00Z`);
    if (routineEntries.length > 0 && !Number.isNaN(dt.getTime())) {
      dt.setUTCDate(dt.getUTCDate() + (dt.getUTCDay() === 4 ? 2 : 1));
    }
    const nextYmd = Number.isNaN(dt.getTime())
      ? getDhakaTodayYmd()
      : dt.toISOString().split('T')[0];

    setRoutineEntries((prev) => [
      ...prev,
      {
        id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: nextYmd,
        subjectNameBn: '',
        startTime: prev[prev.length - 1]?.startTime || defaultStartTime || '10:00',
        endTime: prev[prev.length - 1]?.endTime || defaultEndTime || '12:30',
      },
    ]);
  };

  // Generate & immediately save routine from Smart Inputs
  const handleGenerateAndSaveRoutine = () => {
    const parsedSubjects = subjectsText
      .split(/[,।\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const fallbackSubjects =
      currentClass?.defaultSubjects?.map((s) => s.nameBn) || [
        'বাংলা',
        'ইংরেজি',
        'গণিত',
        'সাধারণ জ্ঞান',
      ];
    const targetList = parsedSubjects.length > 0 ? parsedSubjects : fallbackSubjects;
    const generated = buildRoutineFromGenerator(
      targetList,
      examStartDate || '2026-12-01',
      defaultStartTime,
      defaultEndTime,
      gapRule
    );

    if (generated.length === 0) {
      setRoutineSaveNotice({
        ok: false,
        message: 'সঠিক শুরুর তারিখ ও বিষয়সমূহ লিখুন, তারপর তৈরি করুন।',
      });
      return;
    }

    const cleanExamName = examName.trim() || 'বার্ষিক পরীক্ষা - ২০২৬';
    const routineId =
      activeSavedRoutine?.id ||
      `rt_${selectedClassId}_${cleanExamName.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, '_').slice(0, 28)}`;
    const autoBanner = `পরীক্ষার তারিখ: ${formatDateToBengaliWithWeekday(generated[0].date)} থেকে শুরু`;

    setRoutineEntries(generated);
    setExamDateBannerBn(autoBanner);
    upsertExamRoutine({
      id: routineId,
      classId: selectedClassId,
      examName: cleanExamName,
      examDateBannerBn: autoBanner,
      entries: generated,
      updatedAt: new Date().toISOString(),
    });
    setRoutineSaveNotice({
      ok: true,
      message: `✓ ${currentClass?.nameBn || ''} (${cleanExamName})-এর ${toBengaliNumber(generated.length)}টি বিষয়ের রুটিন (${formatDateToBengaliWithWeekday(generated[0].date)} থেকে) তৈরি হয়ে এডমিট কার্ডের পর পৃষ্ঠায় যুক্ত ও সার্ভারে সংরক্ষিত হয়েছে!`,
    });
  };

  const handleAutoFillClassSubjects = () => {
    const subjects = currentClass?.defaultSubjects || [];
    const list =
      subjects.length > 0
        ? subjects.map((s) => s.nameBn)
        : ['বাংলা', 'ইংরেজি', 'গণিত', 'সাধারণ জ্ঞান'];
    setSubjectsText(list.join(', '));
    const generated = buildRoutineFromGenerator(
      list,
      examStartDate || '2026-12-01',
      defaultStartTime,
      defaultEndTime,
      gapRule
    );
    setRoutineEntries(generated);
    setRoutineSaveNotice({
      ok: true,
      message: `${currentClass?.nameBn || 'শ্রেণির'} ${toBengaliNumber(generated.length)}টি বিষয় ${formatDateToBengaliWithWeekday(examStartDate || '2026-12-01')} থেকে লোড করা হয়েছে — নিচে "রুটিন সংরক্ষণ করুন" চাপুন।`,
    });
  };

  const handleUpdateRoutineRow = (
    idx: number,
    field: keyof ExamRoutineEntry,
    value: string
  ) => {
    setRoutineEntries((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveRoutineRow = (idx: number) => {
    setRoutineEntries((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveRoutine = () => {
    const cleanEntries = sortRoutineEntries(
      routineEntries
        .map((e) => ({
          ...e,
          subjectNameBn: (e.subjectNameBn || '').trim(),
          date: (e.date || '').trim(),
          startTime: (e.startTime || '09:30').trim(),
          endTime: (e.endTime || '12:00').trim(),
        }))
        .filter((e) => e.subjectNameBn && e.date)
    );

    if (cleanEntries.length === 0) {
      setRoutineSaveNotice({
        ok: false,
        message: 'অন্তত ১টি বিষয়ের নাম ও তারিখ লিখুন, তারপর সংরক্ষণ করুন।',
      });
      return;
    }

    const cleanExamName = examName.trim() || 'বার্ষিক পরীক্ষা - ২০২৬';
    const routineId =
      activeSavedRoutine?.id ||
      `rt_${selectedClassId}_${cleanExamName.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, '_').slice(0, 28)}`;

    const bannerToSave =
      examDateBannerBn.trim() ||
      `পরীক্ষার তারিখ: ${formatDateToBengaliWithWeekday(cleanEntries[0].date)}`;

    upsertExamRoutine({
      id: routineId,
      classId: selectedClassId,
      examName: cleanExamName,
      examDateBannerBn: bannerToSave,
      entries: cleanEntries,
      updatedAt: new Date().toISOString(),
    });
    setRoutineEntries(cleanEntries);
    if (!examDateBannerBn.trim()) {
      setExamDateBannerBn(bannerToSave);
    }
    setRoutineSaveNotice({
      ok: true,
      message: `✓ ${currentClass?.nameBn || ''} (${cleanExamName})-এর ${toBengaliNumber(cleanEntries.length)}টি পরীক্ষার রুটিন সংরক্ষিত হয়েছে! এখন এডমিট কার্ডের QR কোড স্ক্যান করলে অভিভাবকের ফোনে আজকের বিষয়, সমাপ্তির সময় ও বাকি পরীক্ষার তালিকা যাবে।`,
    });
  };

  const handleDeleteRoutine = () => {
    if (!activeSavedRoutine) return;
    deleteExamRoutine(activeSavedRoutine.id);
    setRoutineEntries([]);
    setRoutineSaveNotice({
      ok: true,
      message: 'এই শ্রেণির সংরক্ষিত পরীক্ষার রুটিন মুছে ফেলা হয়েছে।',
    });
  };

  // Students of selected class
  const classStudents = useMemo(() => {
    return students
      .filter((s) => s.classId === selectedClassId)
      .sort((a, b) => a.roll - b.roll);
  }, [students, selectedClassId]);

  // Group students in chunks of 4 (4 cards per A4 sheet)
  const groupedSheets = useMemo(() => {
    const chunks: Student[][] = [];
    for (let i = 0; i < classStudents.length; i += 4) {
      chunks.push(classStudents.slice(i, i + 4));
    }
    return chunks;
  }, [classStudents]);

  // Logo Upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setCustomLogo(base64);
    };
    reader.readAsDataURL(file);
  };

  // Exam Controller Signature Upload (একক পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর)
  const handleControllerSigUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setExamControllerSig(base64);
    };
    reader.readAsDataURL(file);
  };

  const getModeTitle = (mode: PrintMode): string => {
    if (mode === 'duplex') return 'এপিঠ ও ওপিঠ (উভয় পৃষ্ঠা - Duplex)';
    if (mode === 'front_only') return 'শুধু সামনের পিঠ (Front Side)';
    return 'শুধু পেছনের পিঠ (Back Side / নিয়মাবলী)';
  };

  // Download Offline HTML
  const handleDownloadHtml = () => {
    if (!printableContainerRef.current) return;
    downloadAdmitCardHtml(
      schoolInfo.name || 'ডি-লিকন মডেল একাডেমি',
      examName,
      currentClass?.nameBn || 'শ্রেণি',
      printableContainerRef.current.innerHTML,
      getModeTitle(printMode)
    );
  };

  // Direct Print via new tab (bypasses iframe restrictions)
  const handleTriggerPrint = () => {
    if (printableContainerRef.current) {
      openAdmitCardInNewTab(
        schoolInfo.name || 'ডি-লিকন মডেল একাডেমি',
        examName,
        currentClass?.nameBn || 'শ্রেণি',
        printableContainerRef.current.innerHTML,
        getModeTitle(printMode)
      );
    } else {
      window.print();
    }
  };

  // Exam Presets
  const examPresets = [
    'বার্ষিক পরীক্ষা - ২০২৬',
    '১ম সাময়িক পরীক্ষা - ২০২৬',
    '২য় সাময়িক পরীক্ষা - ২০২৬',
    '১ম টিউটোরিয়াল পরীক্ষা',
    '২য় টিউটোরিয়াল পরীক্ষা',
    'প্রাক-নির্বাচনী পরীক্ষা',
    'মডেল টেস্ট পরীক্ষা',
  ];

  return (
    <div
      className="space-y-6 pb-12"
      style={{ fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif" }}
    >
      {/* Print Styles for 4-up A4 Portrait */}
      <style>{`
        @media print {
          @page {
            size: 210mm 297mm !important;
            margin: 0 !important;
          }
          body {
            background-color: #ffffff !important;
            color: #000000 !important;
            padding: 0 !important;
            margin: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-family: 'Kalpurush', 'Hind Siliguri', 'SolaimanLipi', sans-serif !important;
          }
          .no-print, nav, aside, header, footer, button, .control-bar-section, input {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
          }
          #admit-card-printable-area {
            display: block !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .admit-card-a4-sheet {
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            clear: both !important;
            display: block !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            padding: 8mm 8mm !important;
            box-shadow: none !important;
            border: none !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            background: #ffffff !important;
          }
          .admit-card-a4-sheet:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .admit-card-grid-4 {
            display: grid !important;
            grid-template-columns: repeat(2, 1fr) !important;
            grid-template-rows: repeat(2, 1fr) !important;
            gap: 5mm !important;
            width: 100% !important;
            height: 100% !important;
            box-sizing: border-box !important;
          }
          .admit-card-slip {
            border: 1.5px solid #0a1d4d !important;
            height: 100% !important;
            max-height: 136mm !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      {/* Photo Sync Toast */}
      {photoSaveStatus && (
        <div
          className={`no-print px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            photoSaveStatus.ok
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <CheckCircle2 className={`w-4 h-4 shrink-0 ${photoSaveStatus.ok ? 'text-emerald-600' : 'text-rose-600'}`} />
          <span>{photoSaveStatus.message}</span>
        </div>
      )}

      {/* Main Top Control Center */}
      <div className="control-bar-section bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Institutional Navy Studio Header */}
        <div className="bg-gradient-to-r from-[#061638] via-[#0c2352] to-[#0f172a] p-5 text-white flex flex-wrap items-center justify-between gap-4 border-b-2 border-amber-500">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-amber-400 text-slate-950 rounded-xl shadow-sm shrink-0">
              <FileBadge className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                এডমিট কার্ড প্রস্তুতকারক ও পরীক্ষা নিয়ন্ত্রণ প্যানেল
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                ১ পাতায় ৪টি কার্ড (A4 Portrait) · এপিঠ ও ওপিঠ প্রিন্ট · পরীক্ষা নিয়ন্ত্রকের একক স্বাক্ষর ও উপস্থিতি QR
              </p>
            </div>
          </div>

          {/* Primary Studio Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsPreviewModalOpen(true)}
              className="px-4 py-2 bg-slate-800/90 hover:bg-slate-700 active:scale-95 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition border border-slate-600 whitespace-nowrap shrink-0"
              title="A4 পেপারের বাস্তব প্রিভিউ দেখুন"
            >
              <Eye className="w-4 h-4 text-amber-300" />
              <span>প্রিন্ট প্রিভিউ</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 active:scale-95 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm cursor-pointer transition border border-blue-400/50 whitespace-nowrap shrink-0"
              title="অফলাইন প্রিন্ট ফাইল ডাউনলোড করুন (HTML)"
            >
              <FileDown className="w-4 h-4 text-amber-200" />
              <span>ফাইল ডাউনলোড</span>
            </button>

            <button
              type="button"
              onClick={handleTriggerPrint}
              className="px-5 py-2 bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-sm cursor-pointer transition whitespace-nowrap shrink-0"
              title="সরাসরি প্রিন্ট ডায়ালগ ওপেন করুন (নতুন ট্যাব)"
            >
              <Printer className="w-4 h-4 text-slate-950" />
              <span>প্রিন্ট করুন</span>
            </button>
          </div>
        </div>

        {/* Configuration Body */}
        <div className="p-4 sm:p-5 space-y-4 bg-slate-50/60">
          {/* Section 1: Exam Name Entry & Presets */}
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-indigo-100 shadow-2xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>বর্তমান পরীক্ষার নাম:</span>
              </label>
              <span className="text-[11px] text-slate-500">
                (এখানে টাইপ করলে প্রতিটি শিক্ষার্থীর এডমিট কার্ডে স্বয়ংক্রিয়ভাবে নাম চলে আসবে)
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="যেমন: বার্ষিক পরীক্ষা - ২০২৬ বা ২য় সাময়িক পরীক্ষা"
                className="flex-1 px-3.5 py-2 text-sm font-bold bg-white border-2 border-indigo-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
              />
            </div>

            {/* Exam Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-500">সহজ প্রিসেট:</span>
              {examPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExamName(preset)}
                  className={`text-xs px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    examName === preset
                      ? 'bg-indigo-600 text-white font-bold shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Section 2: Class Selection, Room No, Motto & Printing Mode Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
            {/* Class Dropdown */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <School className="w-3.5 h-3.5 text-indigo-600" />
                <span>শ্রেণি নির্বাচন:</span>
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full text-sm font-bold border-2 border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none cursor-pointer"
              >
                {classes.map((cls) => {
                  const count = students.filter((s) => s.classId === cls.id).length;
                  return (
                    <option key={cls.id} value={cls.id}>
                      {cls.nameBn} ({toBengaliNumber(count)} জন)
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Room No */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <FileBadge className="w-3.5 h-3.5 text-indigo-600" />
                <span>কক্ষ নং (Room No):</span>
              </label>
              <input
                type="text"
                value={roomNo}
                onChange={(e) => setRoomNo(e.target.value)}
                placeholder="যেমন: ১০১"
                className="w-full text-sm font-bold border-2 border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            {/* School Motto */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                <span>মূলমন্ত্র / স্লোগান:</span>
              </label>
              <input
                type="text"
                value={examMotto}
                onChange={(e) => setExamMotto(e.target.value)}
                placeholder="যেমন: শিক্ষা • মূল্যবোধ • সাফল্য"
                className="w-full text-sm font-bold border-2 border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-900 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            {/* Printing Mode (Duplex / Front / Back) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                <span>প্রিন্ট ফরম্যাট নির্বাচন:</span>
              </label>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-300">
                <button
                  type="button"
                  onClick={() => setPrintMode('duplex')}
                  className={`py-1.5 text-[11px] font-bold rounded-md transition cursor-pointer text-center ${
                    printMode === 'duplex'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                  title="এপিঠ ও ওপিঠ উভয় পৃষ্ঠা পর্যায়ক্রমে প্রিন্ট হবে"
                >
                  উভয় পিঠ
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('front_only')}
                  className={`py-1.5 text-[11px] font-bold rounded-md transition cursor-pointer text-center ${
                    printMode === 'front_only'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                  title="শুধুমাত্র কার্ডের সামনের অংশ প্রিন্ট হবে"
                >
                  সামনে
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('back_only')}
                  className={`py-1.5 text-[11px] font-bold rounded-md transition cursor-pointer text-center ${
                    printMode === 'back_only'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                  title="শুধুমাত্র পেছনের নিয়মাবলী অংশ প্রিন্ট হবে"
                >
                  পেছনে
                </button>
              </div>
            </div>
          </div>

          {/* Section 2b: Admit Card Date Banner Text */}
          <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5 shrink-0">
              <Calendar className="w-4 h-4 text-amber-600" />
              <span>কার্ডের তারিখের লাইন:</span>
            </label>
            <input
              type="text"
              value={examDateBannerBn}
              onChange={(e) => setExamDateBannerBn(e.target.value)}
              placeholder={`অটো: পরীক্ষার তারিখ: ${formatDateToBengaliWithWeekday(
                sortRoutineEntries(routineEntries)[0]?.date || getDhakaTodayYmd()
              )}`}
              className="flex-1 px-3 py-1.5 text-xs sm:text-sm font-bold bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            {examDateBannerBn && (
              <button
                type="button"
                onClick={() => setExamDateBannerBn('')}
                className="px-2.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg border border-amber-300 cursor-pointer shrink-0"
              >
                অটো তারিখ ব্যবহার করুন
              </button>
            )}
          </div>

          {/* Section 2c: Smart Routine Input & Management (Drives Back Page Routine + Special Exam QR Alert) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-amber-400 text-slate-950 shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold leading-tight">
                    পরীক্ষার রুটিন ইনপুট ও এডমিট কার্ডের পর পৃষ্ঠা ({currentClass?.nameBn})
                  </h2>
                  <p className="text-[11px] text-slate-300 leading-tight mt-0.5">
                    নিচের শুরুর তারিখ ও বিষয়সমূহ পূরণ করে জেনারেট করলে এডমিট কার্ডের পর পৃষ্ঠায় সম্পূর্ণ রুটিন এবং ছবির নিচের QR কোডে উপস্থিতি এলার্ম স্বয়ংক্রিয়ভাবে যুক্ত হবে।
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowRoutineEditor((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 border border-slate-700 cursor-pointer shrink-0"
              >
                {showRoutineEditor ? 'সংক্ষিপ্ত করুন' : 'রুটিন খুলুন / সম্পাদনা করুন'}
              </button>
            </div>

            {showRoutineEditor && (
              <div className="p-4 space-y-3.5 bg-slate-50/40">
                {/* Smart 1-Click Routine Builder Form */}
                <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                      <WandIcon className="w-4 h-4 text-indigo-600" />
                      <span>সহজ রুটিন তৈরির ফরম (পর পৃষ্ঠা ও QR এলার্মের জন্য)</span>
                    </span>
                    <span className="text-[11px] text-indigo-800 font-semibold">
                      পরীক্ষার নাম ও শুরুর তারিখ সরাসরি সামনের কার্ডেও চলে যাবে
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        পরীক্ষা শুরুর তারিখ:
                      </label>
                      <input
                        type="date"
                        value={examStartDate}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setExamStartDate(nextDate);
                          if (!examDateBannerBn.trim() || examDateBannerBn.includes('থেকে শুরু')) {
                            setExamDateBannerBn(
                              nextDate
                                ? `পরীক্ষার তারিখ: ${formatDateToBengaliWithWeekday(nextDate)} থেকে শুরু`
                                : ''
                            );
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border border-indigo-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        শুরু ও শেষ হওয়ার সময়:
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={defaultStartTime}
                          onChange={(e) => setDefaultStartTime(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-indigo-300 rounded-lg text-slate-900"
                        />
                        <span className="text-xs font-bold text-slate-500">-</span>
                        <input
                          type="time"
                          value={defaultEndTime}
                          onChange={(e) => setDefaultEndTime(e.target.value)}
                          className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-indigo-300 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        সাপ্তাহিক ছুটি / বিরতি:
                      </label>
                      <select
                        value={gapRule}
                        onChange={(e) =>
                          setGapRule(e.target.value as 'friday_off' | 'alternate_day' | 'fri_sat_off')
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-indigo-300 rounded-lg text-slate-900 cursor-pointer"
                      >
                        <option value="friday_off">প্রতিদিন (শুধু শুক্রবার ছুটি)</option>
                        <option value="fri_sat_off">শুক্র ও শনিবার ছুটি</option>
                        <option value="alternate_day">১ দিন পর পর পরীক্ষা</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={handleGenerateAndSaveRoutine}
                        className="w-full px-3 py-1.5 bg-[#091e42] hover:bg-indigo-950 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition whitespace-nowrap"
                      >
                        <WandIcon className="w-3.5 h-3.5 text-amber-300" />
                        <span>সম্পূর্ণ রুটিন তৈরি ও সেভ</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      পরীক্ষার বিষয়সমূহ (কমা বা নতুন লাইন দিয়ে লিখুন — ক্রম অনুযায়ী তারিখ বসবে):
                    </label>
                    <input
                      type="text"
                      value={subjectsText}
                      onChange={(e) => setSubjectsText(e.target.value)}
                      placeholder="যেমন: বাংলা, ইংরেজি, গণিত, বিজ্ঞান, ইসলাম ও নৈতিক শিক্ষা"
                      className="w-full px-3 py-1.5 text-xs font-bold bg-white border border-indigo-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-600 font-medium">
                    পরীক্ষা: <strong className="text-slate-900">{examName || 'বার্ষিক পরীক্ষা - ২০২৬'}</strong>
                    {' · '}
                    শ্রেণি: <strong className="text-slate-900">{currentClass?.nameBn}</strong>
                    {' · '}
                    মোট নির্ধারিত বিষয়:{' '}
                    <strong className="text-indigo-700 tabular-nums">
                      {toBengaliNumber(routineEntries.length)}টি
                    </strong>
                    {activeSavedRoutine ? (
                      <span className="ml-2 text-emerald-700 font-bold">· ✓ সার্ভারে সংরক্ষিত</span>
                    ) : (
                      <span className="ml-2 text-amber-700 font-semibold">· (প্রিভিউ মোড — সেভ বাটনে চাপুন)</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoFillClassSubjects}
                      className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <WandIcon className="w-3.5 h-3.5 text-indigo-600" />
                      <span>শ্রেণির বিষয় লোড</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddRoutineRow}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-300" />
                      <span>নতুন বিষয় যোগ করুন</span>
                    </button>
                  </div>
                </div>

                {routineSaveNotice && (
                  <div
                    className={`px-3.5 py-2.5 rounded-lg border text-xs font-bold flex items-center gap-2 ${
                      routineSaveNotice.ok
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        routineSaveNotice.ok ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    />
                    <span>{routineSaveNotice.message}</span>
                  </div>
                )}

                {routineEntries.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-lg p-6 text-center space-y-2">
                    <p className="text-xs font-bold text-slate-700">
                      এই শ্রেণির জন্য এখনো কোনো পরীক্ষার রুটিন যুক্ত করা হয়নি।
                    </p>
                    <p className="text-[11px] text-slate-500">
                      উপরের &quot;শ্রেণির বিষয়গুলো অটো-লোড করুন&quot; বা &quot;নতুন বিষয় যোগ করুন&quot; বাটনে ক্লিক করে রুটিন তৈরি করুন।
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-200 text-slate-700">
                          <th className="py-2 px-2.5 font-bold w-12 text-center">ক্রম</th>
                          <th className="py-2 px-2.5 font-bold">পরীক্ষার বিষয়</th>
                          <th className="py-2 px-2.5 font-bold w-40">পরীক্ষার তারিখ</th>
                          <th className="py-2 px-2.5 font-bold w-32">শুরুর সময়</th>
                          <th className="py-2 px-2.5 font-bold w-32">শেষ হওয়ার সময়</th>
                          <th className="py-2 px-2.5 font-bold w-14 text-center">মুছুন</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {routineEntries.map((row, idx) => (
                          <tr key={row.id || idx} className="hover:bg-slate-50/70">
                            <td className="py-1.5 px-2.5 text-center font-bold text-slate-600 tabular-nums">
                              {toBengaliOrdinal(idx + 1)}
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                value={row.subjectNameBn}
                                onChange={(e) =>
                                  handleUpdateRoutineRow(idx, 'subjectNameBn', e.target.value)
                                }
                                placeholder="যেমন: বাংলা ১ম পত্র"
                                className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="date"
                                value={row.date}
                                onChange={(e) =>
                                  handleUpdateRoutineRow(idx, 'date', e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="time"
                                value={row.startTime}
                                onChange={(e) =>
                                  handleUpdateRoutineRow(idx, 'startTime', e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="time"
                                value={row.endTime}
                                onChange={(e) =>
                                  handleUpdateRoutineRow(idx, 'endTime', e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveRoutineRow(idx)}
                                title="সারি মুছুন"
                                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Action Footer + Live Guardian Message Preview */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveRoutine}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition"
                    >
                      <Save className="w-4 h-4" />
                      <span>রুটিন সংরক্ষণ করুন</span>
                    </button>

                    {activeSavedRoutine && (
                      <button
                        type="button"
                        onClick={handleDeleteRoutine}
                        className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>রুটিন মুছুন</span>
                      </button>
                    )}
                  </div>

                  {routineLivePreview && (
                    <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-950 px-3 py-2 rounded-lg flex items-center gap-2 max-w-2xl">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>আজ QR স্ক্যান হলে অভিভাবক জানবেন:</strong>{' '}
                        {routineLivePreview.matchedExactDate
                          ? `আজ (${routineLivePreview.examDateBn})`
                          : `নিকটতম পরীক্ষা (${routineLivePreview.examDateBn})`}
                        {' · '}
                        {toBengaliOrdinal(routineLivePreview.todayOrder)}/{toBengaliNumber(routineLivePreview.totalPapers)} পরীক্ষা ·{' '}
                        <strong>{routineLivePreview.subjectNameBn}</strong> · শেষ {routineLivePreview.endTimeBn} · বাকি{' '}
                        {toBengaliNumber(routineLivePreview.remainingCount)}টি
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Logo & Single Exam Controller Signature Studio Strip */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-5">
              {/* School Logo Upload + Preview */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                  {customLogo ? (
                    <img src={customLogo} alt="লোগো" className="w-8 h-8 object-contain" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-slate-800">প্রতিষ্ঠানের লোগো</div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold border border-slate-300 flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3 h-3 text-indigo-600" />
                      <span>লোগো ব্রাউজ</span>
                    </button>
                    {customLogo && (
                      <button
                        type="button"
                        onClick={() => setCustomLogo('')}
                        className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        রিসেট
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="hidden sm:block h-8 w-px bg-slate-200" />

              {/* Single Exam Controller Signature Upload + Preview */}
              <div className="flex items-center gap-3">
                <div className="w-24 h-10 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden px-1.5 shrink-0">
                  {examControllerSig ? (
                    <img
                      src={examControllerSig}
                      alt="পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর"
                      className="max-h-8 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400 font-medium">স্বাক্ষর নেই</span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-700" />
                    <span>পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর (একক অনুমোদিত স্বাক্ষর)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={controllerSigInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleControllerSigUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => controllerSigInputRef.current?.click()}
                      className="px-2.5 py-1 bg-[#091e42] hover:bg-indigo-950 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3 h-3 text-amber-300" />
                      <span>স্বাক্ষর আপলোড</span>
                    </button>
                    {examControllerSig && (
                      <button
                        type="button"
                        onClick={() => setExamControllerSig('')}
                        className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        মুছুন
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Screen Side Preview Toggle */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-600 px-2 font-semibold whitespace-nowrap">
                স্ক্রিনে দেখুন:
              </span>
              <button
                type="button"
                onClick={() => setScreenSide('front')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  screenSide === 'front'
                    ? 'bg-[#091e42] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                এপিঠ (Front)
              </button>
              <button
                type="button"
                onClick={() => setScreenSide('back')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  screenSide === 'back'
                    ? 'bg-[#091e42] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                ওপিঠ (Back)
              </button>
            </div>
          </div>
        </div>

        {/* Paper & Student Calculation Bar */}
        <div className="bg-slate-950 border-t border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-indigo-200">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>
              শ্রেণি: <strong className="text-white">{currentClass?.nameBn}</strong> • মোট শিক্ষার্থী:{' '}
              <strong className="text-amber-300 font-bold">{toBengaliNumber(classStudents.length)}</strong> জন
            </span>
          </div>

          <div className="font-medium flex items-center space-x-3">
            <span>
              মোট A4 কাগজ লাগবে:{' '}
              <strong className="text-white bg-indigo-900 px-2.5 py-0.5 rounded font-bold border border-indigo-700">
                {toBengaliNumber(groupedSheets.length)} টি পাতা
              </strong>{' '}
              (প্রতি A4 পাতায় ৪টি করে এডমিট কার্ড)
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-amber-300 font-semibold">
              প্রিন্ট মোড: {getModeTitle(printMode)}
            </span>
          </div>
        </div>
      </div>

      {/* Printable Area with 4 Cards per A4 Sheet */}
      <div
        ref={printableContainerRef}
        id="admit-card-printable-area"
        className="space-y-8 print:space-y-0"
      >
        {groupedSheets.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-sm">
            <Users className="w-12 h-12 text-slate-400 mx-auto mb-2" />
            <h3 className="font-bold text-slate-800 text-base">
              {currentClass?.nameBn}-এ কোনো শিক্ষার্থী পাওয়া যায়নি।
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              অনুগ্রহ করে শিক্ষার্থী ব্যবস্থাপনা বা বাল্ক আপলোড থেকে শিক্ষার্থী যুক্ত করুন।
            </p>
          </div>
        ) : (
          groupedSheets.map((sheetStudents, sheetIdx) => {
            // Function to render a 2x2 grid of 4 cards
            const renderSheetGrid = (
              studentsList: Student[],
              sideToRender: 'front' | 'back',
              pageLabel: string
            ) => (
              <div key={`sheet_${sheetIdx}_${sideToRender}`} className="space-y-1">
                {/* Screen Indicator */}
                <div className="no-print print:hidden text-xs text-slate-600 font-semibold mb-1 flex justify-between bg-slate-200 px-3 py-1.5 rounded-lg max-w-[200mm] mx-auto border border-slate-300">
                  <span>
                    A4 পাতা {toBengaliNumber(sheetIdx + 1)} • {pageLabel} ({toBengaliNumber(studentsList.length)} জন শিক্ষার্থী)
                  </span>
                  <span className="text-indigo-800 font-bold">
                    {sideToRender === 'front' ? '📄 এপিঠ (প্রবেশপত্র)' : '📋 ওপিঠ (নিয়মাবলী)'} • ৪টি কার্ড
                  </span>
                </div>

                {/* A4 Sheet Container */}
                <div
                  className="admit-card-a4-sheet bg-white shadow-md max-w-[200mm] mx-auto border border-slate-300 rounded-sm print:shadow-none print:m-0 print:border-none"
                  style={{
                    width: '200mm',
                    height: '272mm',
                    maxHeight: '272mm',
                    padding: '6mm 7mm',
                    boxSizing: 'border-box',
                    background: '#ffffff',
                  }}
                >
                  {/* 2x2 Grid (4 Cards) */}
                  <div
                    className="admit-card-grid-4"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gridTemplateRows: 'repeat(2, 1fr)',
                      gap: '12px',
                      width: '100%',
                      height: '100%',
                      boxSizing: 'border-box',
                    }}
                  >
                    {Array.from({ length: 4 }).map((_, slotIdx) => {
                      // For back side duplex alignment:
                      // Slot 0 (top-left) mirrors with Slot 1 (top-right)
                      // Slot 2 (bottom-left) mirrors with Slot 3 (bottom-right)
                      let studentIdx = slotIdx;
                      if (sideToRender === 'back') {
                        if (slotIdx === 0) studentIdx = 1;
                        else if (slotIdx === 1) studentIdx = 0;
                        else if (slotIdx === 2) studentIdx = 3;
                        else if (slotIdx === 3) studentIdx = 2;
                      }

                      const student = studentsList[studentIdx];
                      if (!student) {
                        return (
                          <div
                            key={`empty_slot_${sheetIdx}_${slotIdx}`}
                            className="border border-dashed border-slate-300 rounded-md flex items-center justify-center text-slate-300 text-sm font-semibold bg-slate-50/40"
                            style={{
                              height: '100%',
                              maxHeight: '130mm',
                              boxSizing: 'border-box',
                            }}
                          >
                            <span>খালি এডমিট কার্ড</span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`admit_${student.id}_${sideToRender}`}
                          className="w-full relative"
                          style={{
                            height: '100%',
                            maxHeight: '130mm',
                            boxSizing: 'border-box',
                          }}
                        >
                          <AdmitCardSlip
                            student={student}
                            classNameBn={currentClass?.nameBn || 'শ্রেণি'}
                            examName={examName}
                            schoolInfo={schoolInfo}
                            side={sideToRender}
                            customLogoUrl={customLogo}
                            examControllerSignatureUrl={examControllerSig}
                            examMotto={examMotto}
                            examDateBannerBn={resolvedExamDateBannerBn}
                            routineEntries={sortRoutineEntries(routineEntries)}
                            roomNo={roomNo}
                            onPhotoUpload={handleStudentPhotoUpload}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );

            // In Duplex Mode:
            // Output Front Page, immediately followed by Back Page
            if (printMode === 'duplex') {
              return (
                <React.Fragment key={`duplex_group_${sheetIdx}`}>
                  {renderSheetGrid(sheetStudents, 'front', 'এপিঠ (প্রবেশপত্র)')}
                  {renderSheetGrid(sheetStudents, 'back', 'ওপিঠ (পরীক্ষার রুটিন ও নিয়মাবলী)')}
                </React.Fragment>
              );
            }

            // In Single-Side Mode:
            // Check printMode or screenSide
            const activeSide = printMode === 'front_only' ? 'front' : printMode === 'back_only' ? 'back' : screenSide;
            return renderSheetGrid(
              sheetStudents,
              activeSide,
              activeSide === 'front' ? 'এপিঠ (প্রবেশপত্র)' : 'ওপিঠ (পরীক্ষার রুটিন ও নিয়মাবলী)'
            );
          })
        )}
      </div>

      {/* Realistic A4 Preview Modal */}
      <AdmitCardPreviewModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        schoolInfo={schoolInfo}
        classNameBn={currentClass?.nameBn || 'শ্রেণি'}
        examName={examName}
        groupedStudents={groupedSheets}
        onDownloadHtml={handleDownloadHtml}
        onTriggerPrint={() => {
          setIsPreviewModalOpen(false);
          handleTriggerPrint();
        }}
        customLogoUrl={customLogo}
        examControllerSignatureUrl={examControllerSig}
        examMotto={examMotto}
        examDateBannerBn={resolvedExamDateBannerBn}
        routineEntries={sortRoutineEntries(routineEntries)}
        roomNo={roomNo}
        onPhotoUpload={handleStudentPhotoUpload}
      />
    </div>
  );
};

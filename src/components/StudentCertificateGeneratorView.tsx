import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  History,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { SchoolLogo } from './SchoolLogo';
import {
  CertificateCornerFlourish,
  CertificateDividerOrnament,
  CertificateWatermarkLayer,
  CertificateWatermarkStyle,
} from './CertificateOrnaments';
import {
  toBengaliNumber,
  toBengaliRoll,
  getStudentPortalId,
  toBengaliOrdinal,
  normalizeBengaliDigits,
} from '../utils/bengali';
import { getDhakaTodayIso, isPrincipalAccount } from '../utils/staffDesignations';
import { isValidStaffImageRef } from '../utils/staffProfile';
import { exportElementToPDF } from '../utils/pdfExport';
import { AcademicSessionPromotionItem } from '../types';
import {
  CONDUCT_OPTIONS_BN,
  IssuedStudentCertificateRecord,
  LEAVING_REASONS_BN,
  STUDENT_CERTIFICATE_META_MAP,
  STUDENT_CERTIFICATE_TYPES,
  StudentCertificateFormFields,
  StudentCertificateType,
  buildDefaultStudentCertificateBody,
  buildStudentCertificateDefaults,
  buildStudentCertificateRefNo,
  deleteIssuedStudentCertificate,
  formatIsoDateToBn,
  getIssuedStudentCertificates,
  getNextCertificateSerial,
  saveIssuedStudentCertificate,
} from '../utils/studentCertificate';

interface StudentCertificateGeneratorViewProps {
  initialStudentId?: string;
  initialType?: StudentCertificateType;
  onBack?: () => void;
}

type EditorSection = 'certificate' | 'student' | 'body';
type WorkspaceTab = 'builder' | 'history';
type StudentSourceMode = 'current' | 'previous' | 'manual';

export const StudentCertificateGeneratorView: React.FC<StudentCertificateGeneratorViewProps> = ({
  initialStudentId,
  initialType = 'transfer',
  onBack,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    examTerms,
    staffAccounts,
    finalMeritSlips,
    getCalculatedResultsForClass,
    getStudentDueSummary,
  } = useSchool();

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.numericOrder - b.numericOrder),
    [classes]
  );

  const classMap = useMemo(
    () => new Map(sortedClasses.map((cls) => [cls.id, cls])),
    [sortedClasses]
  );

  const principalAccount = useMemo(
    () => staffAccounts.find((s) => isPrincipalAccount(s)) || null,
    [staffAccounts]
  );

  const defaultPrincipalName = principalAccount?.nameBn?.trim() || 'মিতু আক্তার';
  const activeAcademicYear = schoolInfo.activeAcademicYear || String(new Date().getFullYear());
  const activeYearEn = normalizeBengaliDigits(activeAcademicYear);
  const currentSessionYearBn = toBengaliNumber(activeAcademicYear);
  const schoolName = schoolInfo.name || 'ডি-লিকন মডেল একাডেমী';
  const sessionTransition = schoolInfo.academicSessionTransition || null;

  const transitionByStudentId = useMemo(() => {
    const map = new Map<string, AcademicSessionPromotionItem>();
    if (sessionTransition?.items?.length) {
      for (const item of sessionTransition.items) {
        if (item?.studentId) map.set(item.studentId, item);
      }
    }
    return map;
  }, [sessionTransition]);

  const previousSessionYearRaw = useMemo(() => {
    if (sessionTransition?.sourceYear?.trim()) return sessionTransition.sourceYear.trim();
    const slipYears = Object.values(finalMeritSlips)
      .map((sl) => (sl.academicYear || '').trim())
      .filter((yr) => yr && normalizeBengaliDigits(yr) !== activeYearEn);
    if (slipYears.length > 0) {
      slipYears.sort((a, b) => normalizeBengaliDigits(b).localeCompare(normalizeBengaliDigits(a)));
      return slipYears[0];
    }
    const studentOldYears = students
      .map((st) => (st.academicYear || '').trim())
      .filter((yr) => yr && normalizeBengaliDigits(yr) !== activeYearEn);
    if (studentOldYears.length > 0) {
      studentOldYears.sort((a, b) => normalizeBengaliDigits(b).localeCompare(normalizeBengaliDigits(a)));
      return studentOldYears[0];
    }
    const numericActive = parseInt(activeYearEn, 10);
    if (Number.isFinite(numericActive) && numericActive > 2000) {
      return toBengaliNumber(numericActive - 1);
    }
    return '২০২৬';
  }, [sessionTransition, finalMeritSlips, students, activeYearEn]);

  const previousSessionYearBn = toBengaliNumber(previousSessionYearRaw);
  const previousSessionYearEn = normalizeBengaliDigits(previousSessionYearRaw);

  const previousSessionLookup = useMemo(() => {
    const map = new Map<
      string,
      {
        classId: string;
        section: string;
        roll: number;
        year: string;
        source: 'transition' | 'merit_slip' | 'student_year';
        transition?: AcademicSessionPromotionItem;
        nextClassNameBn?: string;
      }
    >();

    // Priority 1: Rollover snapshot (exact pre-promotion class, section & roll)
    for (const [studentId, item] of transitionByStudentId.entries()) {
      map.set(studentId, {
        classId: item.fromClassId,
        section: item.fromSection || 'ক',
        roll: item.fromRoll,
        year: sessionTransition?.sourceYear || previousSessionYearRaw,
        source: 'transition',
        transition: item,
        nextClassNameBn: item.graduated ? '' : classMap.get(item.toClassId)?.nameBn || '',
      });
    }

    // Priority 2: Merit slips from previous session year
    for (const slip of Object.values(finalMeritSlips)) {
      if (!slip?.studentId || map.has(slip.studentId)) continue;
      if (normalizeBengaliDigits(slip.academicYear) !== previousSessionYearEn) continue;
      const st = students.find((s) => s.id === slip.studentId);
      if (!st) continue;
      map.set(slip.studentId, {
        classId: slip.classId || st.classId,
        section: slip.section || st.section || 'ক',
        roll: st.roll,
        year: slip.academicYear || previousSessionYearRaw,
        source: 'merit_slip',
        nextClassNameBn: slip.nextClassNameBn || '',
      });
    }

    // Priority 3: Students still stamped with the previous academic year
    for (const st of students) {
      if (map.has(st.id)) continue;
      if (normalizeBengaliDigits(st.academicYear) === previousSessionYearEn) {
        map.set(st.id, {
          classId: st.classId,
          section: st.section || 'ক',
          roll: st.roll,
          year: st.academicYear || previousSessionYearRaw,
          source: 'student_year',
        });
      }
    }

    return map;
  }, [
    transitionByStudentId,
    finalMeritSlips,
    students,
    classMap,
    sessionTransition?.sourceYear,
    previousSessionYearRaw,
    previousSessionYearEn,
  ]);

  const previousSessionCount = previousSessionLookup.size;

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('builder');
  const [editorSection, setEditorSection] = useState<EditorSection>('certificate');
  const [certificateType, setCertificateType] = useState<StudentCertificateType>(initialType);
  const [sourceMode, setSourceMode] = useState<StudentSourceMode>('current');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyRecords, setHistoryRecords] = useState<IssuedStudentCertificateRecord[]>(() =>
    getIssuedStudentCertificates()
  );

  const initialStudent = useMemo(() => {
    if (initialStudentId) {
      const found = students.find((s) => s.id === initialStudentId);
      if (found) return found;
    }
    const ordered = [...students].sort((a, b) => {
      const clsA = classMap.get(a.classId)?.numericOrder ?? 999;
      const clsB = classMap.get(b.classId)?.numericOrder ?? 999;
      if (clsA !== clsB) return clsA - clsB;
      return (a.roll || 0) - (b.roll || 0);
    });
    return ordered[0] || null;
  }, [initialStudentId, students, classMap]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>(initialStudent?.id || '');
  const [isBodyCustomized, setIsBodyCustomized] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string>('');
  const [previewScale, setPreviewScale] = useState<number>(1);
  const [watermarkStyle, setWatermarkStyle] = useState<CertificateWatermarkStyle>('combined');

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const printSheetRef = useRef<HTMLDivElement | null>(null);

  const selectedStudent = useMemo(() => {
    if (sourceMode === 'manual') return null;
    return students.find((s) => s.id === selectedStudentId) || initialStudent || null;
  }, [sourceMode, students, selectedStudentId, initialStudent]);

  const selectedStudentPrevInfo = useMemo(() => {
    if (!selectedStudent) return null;
    return previousSessionLookup.get(selectedStudent.id) || null;
  }, [selectedStudent, previousSessionLookup]);

  useEffect(() => {
    if (sourceMode === 'manual') return;
    if (!selectedStudentId && initialStudent?.id) {
      setSelectedStudentId(initialStudent.id);
    }
  }, [sourceMode, selectedStudentId, initialStudent]);

  useEffect(() => {
    if (initialStudentId && students.some((s) => s.id === initialStudentId)) {
      setSourceMode('current');
      setSelectedStudentId(initialStudentId);
      setIsBodyCustomized(false);
    }
  }, [initialStudentId, students]);

  const usePreviousSessionFields = sourceMode === 'previous';

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...students]
      .filter((s) => {
        const prev = previousSessionLookup.get(s.id);
        if (usePreviousSessionFields && !prev) return false;
        const effectiveClassId = usePreviousSessionFields && prev ? prev.classId : s.classId;
        if (selectedClassFilter !== 'all' && effectiveClassId !== selectedClassFilter) return false;
        if (!q) return true;
        const portalId = getStudentPortalId(s).toLowerCase();
        const curRollStr = String(s.roll || '');
        const curRollBn = toBengaliRoll(s.roll || 0);
        const prevRollStr = prev ? String(prev.roll || '') : '';
        const prevRollBn = prev ? toBengaliRoll(prev.roll || 0) : '';
        return (
          (s.nameBn || '').toLowerCase().includes(q) ||
          (s.nameEn || '').toLowerCase().includes(q) ||
          (s.fatherNameBn || s.fatherName || '').toLowerCase().includes(q) ||
          (s.motherNameBn || s.motherName || '').toLowerCase().includes(q) ||
          (s.guardianPhone || '').toLowerCase().includes(q) ||
          portalId.includes(q) ||
          curRollStr.includes(q) ||
          curRollBn.includes(q) ||
          (prevRollStr && prevRollStr.includes(q)) ||
          (prevRollBn && prevRollBn.includes(q))
        );
      })
      .sort((a, b) => {
        const prevA = previousSessionLookup.get(a.id);
        const prevB = previousSessionLookup.get(b.id);
        const clsIdA = usePreviousSessionFields && prevA ? prevA.classId : a.classId;
        const clsIdB = usePreviousSessionFields && prevB ? prevB.classId : b.classId;
        const secA = usePreviousSessionFields && prevA ? prevA.section : a.section;
        const secB = usePreviousSessionFields && prevB ? prevB.section : b.section;
        const rollA = usePreviousSessionFields && prevA ? prevA.roll : a.roll;
        const rollB = usePreviousSessionFields && prevB ? prevB.roll : b.roll;

        const clsA = classMap.get(clsIdA)?.numericOrder ?? 999;
        const clsB = classMap.get(clsIdB)?.numericOrder ?? 999;
        if (clsA !== clsB) return clsA - clsB;
        if (secA !== secB) return (secA || '').localeCompare(secB || '');
        return (rollA || 0) - (rollB || 0);
      });
  }, [students, selectedClassFilter, searchQuery, classMap, previousSessionLookup, usePreviousSessionFields]);

  const selectedDueSummary = useMemo(() => {
    if (!selectedStudent) return null;
    try {
      return getStudentDueSummary(selectedStudent.id);
    } catch {
      return null;
    }
  }, [selectedStudent, getStudentDueSummary]);

  const selectedMeritSlip = useMemo(() => {
    if (!selectedStudent) return null;
    const yr = selectedStudent.academicYear || activeAcademicYear;
    const direct = finalMeritSlips[`${selectedStudent.id}_${yr}`];
    if (direct) return direct;
    return (
      Object.values(finalMeritSlips)
        .filter((sl) => sl.studentId === selectedStudent.id)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0] || null
    );
  }, [selectedStudent, finalMeritSlips, activeAcademicYear]);

  const latestResultLookup = useMemo(() => {
    if (!selectedStudent || examTerms.length === 0) {
      return { examTitle: 'বার্ষিক', resultLabel: '' };
    }
    const yr = selectedStudent.academicYear || activeAcademicYear;
    const prioritizedTerms = [...examTerms].reverse();
    for (const term of prioritizedTerms) {
      try {
        const results = getCalculatedResultsForClass(
          selectedStudent.classId,
          selectedStudent.section || 'ক',
          term.id,
          yr
        );
        const match = results.find((r) => r.student.id === selectedStudent.id && r.hasAnyMarks);
        if (match) {
          const gpaText =
            match.gpa > 0 ? `জিপিএ ${toBengaliNumber(match.gpa.toFixed(2))}` : '';
          const gradeText = match.overallGrade && match.overallGrade !== '-' ? `গ্রেড ${match.overallGrade}` : '';
          const statusText = match.isPassed ? 'কৃতকার্য' : 'অকৃতকার্য';
          const parts = [gpaText, gradeText, statusText].filter(Boolean);
          return {
            examTitle: term.nameBn || 'বার্ষিক',
            resultLabel: parts.join(', '),
          };
        }
      } catch {
        // Skip term calculation errors
      }
    }
    return { examTitle: 'বার্ষিক', resultLabel: '' };
  }, [selectedStudent, examTerms, activeAcademicYear, getCalculatedResultsForClass]);

  const buildFieldsForStudent = (
    student: NonNullable<typeof selectedStudent>,
    type: StudentCertificateType,
    hist: IssuedStudentCertificateRecord[],
    preferPreviousSession = false
  ): StudentCertificateFormFields => {
    const prev = preferPreviousSession ? previousSessionLookup.get(student.id) || null : null;
    const trans = prev?.transition || null;
    const targetYear =
      preferPreviousSession && prev?.year
        ? prev.year
        : student.academicYear || activeAcademicYear;
    const targetClassId = prev?.classId || student.classId;
    const targetSection = prev?.section || student.section || 'ক';
    const targetRoll = prev?.roll ?? student.roll;

    const slip =
      finalMeritSlips[`${student.id}_${targetYear}`] ||
      finalMeritSlips[`${student.id}_${normalizeBengaliDigits(targetYear)}`] ||
      Object.values(finalMeritSlips)
        .filter((sl) => sl.studentId === student.id)
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0] ||
      null;

    let computedExamTitle = latestResultLookup.examTitle;
    let computedResultLabel = latestResultLookup.resultLabel;

    if (preferPreviousSession && prev) {
      const termCandidate = [...examTerms].reverse();
      let foundPrevResult = '';
      for (const term of termCandidate) {
        try {
          const results = getCalculatedResultsForClass(
            targetClassId,
            targetSection,
            term.id,
            targetYear
          );
          const match = results.find((r) => r.student.id === student.id && r.hasAnyMarks);
          if (match) {
            const gpaText = match.gpa > 0 ? `জিপিএ ${toBengaliNumber(match.gpa.toFixed(2))}` : '';
            const gradeText =
              match.overallGrade && match.overallGrade !== '-' ? `গ্রেড ${match.overallGrade}` : '';
            const statusText = match.isPassed ? 'কৃতকার্য' : 'অকৃতকার্য';
            computedExamTitle = term.nameBn || 'বার্ষিক';
            foundPrevResult = [gpaText, gradeText, statusText].filter(Boolean).join(', ');
            break;
          }
        } catch {
          // Ignore calculation errors for historical terms
        }
      }
      if (!foundPrevResult && trans) {
        const meritText =
          typeof trans.meritPosition === 'number' && trans.meritPosition > 0
            ? `মেধাক্রম ${toBengaliOrdinal(trans.meritPosition)}`
            : '';
        const statusText = trans.isPassed ? 'উত্তীর্ণ' : '';
        foundPrevResult = [meritText, statusText].filter(Boolean).join(', ');
      }
      computedResultLabel = foundPrevResult;
    }

    const baseDefaults = buildStudentCertificateDefaults({
      student: {
        ...student,
        classId: targetClassId,
        section: targetSection,
        roll: targetRoll,
        academicYear: targetYear,
      },
      schoolClass: classMap.get(targetClassId),
      schoolName,
      academicYear: targetYear,
      certificateType: type,
      dueSummary: (() => {
        try {
          return getStudentDueSummary(student.id);
        } catch {
          return null;
        }
      })(),
      meritSlip: slip,
      lastExamTitle: computedExamTitle,
      lastResultLabel: computedResultLabel,
      principalNameBn: defaultPrincipalName,
      issueDate: getDhakaTodayIso(),
      history: hist,
    });

    if (prev) {
      const nextClassName =
        prev.nextClassNameBn !== undefined ? prev.nextClassNameBn : baseDefaults.nextClassText;
      const updated = {
        ...baseDefaults,
        classNameBn: classMap.get(prev.classId)?.nameBn || baseDefaults.classNameBn,
        section: prev.section || baseDefaults.section,
        rollText: toBengaliRoll(prev.roll),
        academicYear: prev.year || baseDefaults.academicYear,
        nextClassText: nextClassName,
      };
      return {
        ...updated,
        bodyText: buildDefaultStudentCertificateBody(updated, type, schoolName),
      };
    }

    return baseDefaults;
  };

  const [formFields, setFormFields] = useState<StudentCertificateFormFields>(() => {
    if (initialStudent) {
      return buildStudentCertificateDefaults({
        student: initialStudent,
        schoolClass: classMap.get(initialStudent.classId),
        schoolName,
        academicYear: activeAcademicYear,
        certificateType: initialType,
        dueSummary: null,
        meritSlip: null,
        principalNameBn: defaultPrincipalName,
        issueDate: getDhakaTodayIso(),
        history: getIssuedStudentCertificates(),
      });
    }
    return {
      certificateType: initialType,
      refNo: buildStudentCertificateRefNo(initialType, getDhakaTodayIso(), 1),
      issueDate: getDhakaTodayIso(),
      effectiveDate: getDhakaTodayIso(),
      admissionDate: '',
      studentNameBn: '',
      studentNameEn: '',
      fatherNameBn: '',
      motherNameBn: '',
      dob: '',
      birthRegNo: '',
      gender: 'ছাত্র',
      religion: '',
      bloodGroup: '',
      addressBn: '',
      classNameBn: '',
      section: 'ক',
      rollText: '',
      academicYear: activeAcademicYear,
      portalUserId: '',
      guardianPhone: '',
      conduct: CONDUCT_OPTIONS_BN[0],
      reasonForLeaving: LEAVING_REASONS_BN[0],
      duesStatusText: 'সকল বেতন ও ফি পরিশোধিত (বকেয়া নেই)',
      lastExamTitle: 'বার্ষিক',
      lastResultText: '',
      nextClassText: '',
      attendanceNote: '',
      bodyText: '',
      footerNote: 'উক্ত প্রত্যয়নপত্রটি বিদ্যালয়ের মূল নথিপত্রের সাথে মিলিয়ে প্রদান করা হলো।',
      principalNameBn: defaultPrincipalName,
      classTeacherNameBn: '',
      includePhoto: true,
      includeQr: true,
      showClassTeacherSign: initialType === 'transfer',
      showOfficeSeal: true,
    };
  });

  // Track last loaded student/type so live result/due hydration refreshes smoothly without wiping manual edits
  const lastHydratedKeyRef = useRef<string>('');

  useEffect(() => {
    if (sourceMode === 'manual') return;
    if (!selectedStudent) return;
    const key = `${selectedStudent.id}::${certificateType}::${sourceMode}`;
    if (lastHydratedKeyRef.current === key) return;
    lastHydratedKeyRef.current = key;
    setFormFields(
      buildFieldsForStudent(selectedStudent, certificateType, historyRecords, sourceMode === 'previous')
    );
    setIsBodyCustomized(false);
  }, [selectedStudent?.id, certificateType, sourceMode]);

  // If latestResultLookup arrives right after initial load, fill empty lastResultText smoothly
  useEffect(() => {
    if (sourceMode !== 'current' || !selectedStudent || isBodyCustomized) return;
    if (!latestResultLookup.resultLabel) return;
    setFormFields((prev) => {
      if (prev.lastResultText === latestResultLookup.resultLabel) return prev;
      if (prev.lastResultText.trim()) return prev;
      const updated = {
        ...prev,
        lastExamTitle: latestResultLookup.examTitle,
        lastResultText: latestResultLookup.resultLabel,
      };
      return {
        ...updated,
        bodyText: buildDefaultStudentCertificateBody(updated, certificateType, schoolName),
      };
    });
  }, [sourceMode, latestResultLookup.resultLabel, latestResultLookup.examTitle, selectedStudent?.id]);

  // Generate QR verification image
  useEffect(() => {
    if (!formFields.includeQr) {
      setQrDataUrl('');
      return;
    }
    const payload = [
      'DLMA-CERT',
      STUDENT_CERTIFICATE_META_MAP[certificateType].refPrefix,
      formFields.refNo || '-',
      formFields.portalUserId || selectedStudent?.id || '-',
      formFields.studentNameBn || '-',
      formFields.issueDate || '-',
    ].join('|');

    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 140,
      margin: 1,
      color: { dark: '#091e42', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [
    formFields.includeQr,
    formFields.refNo,
    formFields.portalUserId,
    formFields.studentNameBn,
    formFields.issueDate,
    certificateType,
    selectedStudent?.id,
  ]);

  // Scale A4 preview cleanly to fit container width without horizontal overflow
  useEffect(() => {
    const updateScale = () => {
      const container = previewViewportRef.current;
      if (!container) return;
      const availableWidth = container.clientWidth - 16;
      const a4PxWidth = 794; // 210mm at 96dpi
      if (availableWidth > 0 && availableWidth < a4PxWidth) {
        setPreviewScale(Math.max(0.38, availableWidth / a4PxWidth));
      } else {
        setPreviewScale(1);
      }
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    if (previewViewportRef.current) ro.observe(previewViewportRef.current);
    window.addEventListener('resize', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [workspaceTab]);

  // Print cleanup listener
  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-student-certificate');
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-student-certificate');
    };
  }, []);

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => {
      setSavedNotice((cur) => (cur === msg ? '' : cur));
    }, 3000);
  };

  const updateField = <K extends keyof StudentCertificateFormFields>(
    key: K,
    value: StudentCertificateFormFields[K],
    autoRegenerateBody = false
  ) => {
    setFormFields((prev) => {
      const next = { ...prev, [key]: value };
      if (autoRegenerateBody && !isBodyCustomized) {
        next.bodyText = buildDefaultStudentCertificateBody(next, certificateType, schoolName);
      }
      return next;
    });
  };

  const handleResetBodyText = () => {
    setFormFields((prev) => ({
      ...prev,
      bodyText: buildDefaultStudentCertificateBody(prev, certificateType, schoolName),
    }));
    setIsBodyCustomized(false);
    flashNotice('ডিফল্ট বয়ান পুনরায় লোড হয়েছে');
  };

  const handleRefreshSerialRefNo = () => {
    const yearStr = (formFields.issueDate || getDhakaTodayIso()).slice(0, 4);
    const nextSerial = getNextCertificateSerial(certificateType, yearStr, historyRecords);
    const nextRef = buildStudentCertificateRefNo(certificateType, formFields.issueDate, nextSerial);
    updateField('refNo', nextRef);
  };

  const handleSaveToRegister = () => {
    const rec: IssuedStudentCertificateRecord = {
      id: `cert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      studentId: selectedStudent?.id || '',
      studentNameBn: formFields.studentNameBn || 'শিক্ষার্থী',
      classId: selectedStudent?.classId || '',
      classNameBn: formFields.classNameBn || '',
      roll: selectedStudent?.roll || 0,
      certificateType,
      refNo: formFields.refNo.trim() || buildStudentCertificateRefNo(certificateType, formFields.issueDate, 1),
      issueDate: formFields.issueDate,
      academicYear: formFields.academicYear,
      savedAt: new Date().toISOString(),
      fields: { ...formFields, certificateType },
    };
    const nextHistory = saveIssuedStudentCertificate(rec);
    setHistoryRecords(nextHistory);
    flashNotice(`ইস্যু রেজিস্টারে সংরক্ষিত (${rec.refNo})`);
  };

  const handleEnterManualMode = () => {
    const today = getDhakaTodayIso();
    const yearStr = today.slice(0, 4);
    const nextSerial = getNextCertificateSerial(certificateType, yearStr, historyRecords);
    const defaultYear = sessionTransition?.sourceYear || activeAcademicYear;
    const blankFields: StudentCertificateFormFields = {
      certificateType,
      refNo: buildStudentCertificateRefNo(certificateType, today, nextSerial),
      issueDate: today,
      effectiveDate: today,
      admissionDate: '',
      studentNameBn: '',
      studentNameEn: '',
      fatherNameBn: '',
      motherNameBn: '',
      dob: '',
      birthRegNo: '',
      gender: 'ছাত্রী',
      religion: '',
      bloodGroup: '',
      addressBn: '',
      classNameBn: sortedClasses[3]?.nameBn || 'প্রথম শ্রেণি',
      section: 'ক',
      rollText: '',
      academicYear: defaultYear,
      portalUserId: '',
      guardianPhone: '',
      conduct: CONDUCT_OPTIONS_BN[0],
      reasonForLeaving: LEAVING_REASONS_BN[0],
      duesStatusText: 'সকল বেতন ও ফি পরিশোধিত (বকেয়া নেই)',
      lastExamTitle: 'বার্ষিক',
      lastResultText: '',
      nextClassText: '',
      attendanceNote: '',
      bodyText: '',
      footerNote: 'উক্ত প্রত্যয়নপত্রটি বিদ্যালয়ের মূল নথিপত্রের সাথে মিলিয়ে প্রদান করা হলো।',
      principalNameBn: defaultPrincipalName,
      classTeacherNameBn: '',
      includePhoto: false,
      includeQr: true,
      showClassTeacherSign: certificateType === 'transfer',
      showOfficeSeal: true,
    };
    blankFields.bodyText = buildDefaultStudentCertificateBody(blankFields, certificateType, schoolName);
    setSourceMode('manual');
    setFormFields(blankFields);
    setIsBodyCustomized(false);
    setEditorSection('student');
    flashNotice('ম্যানুয়াল এন্ট্রি চালু হয়েছে — শিক্ষার্থীর তথ্য লিখুন');
  };

  const handleLoadFromHistory = (rec: IssuedStudentCertificateRecord) => {
    if (rec.studentId && students.some((s) => s.id === rec.studentId)) {
      lastHydratedKeyRef.current = `${rec.studentId}::${rec.certificateType}::${sourceMode}`;
      setSelectedStudentId(rec.studentId);
      setSourceMode('current');
    } else {
      setSourceMode('manual');
    }
    setCertificateType(rec.certificateType);
    setFormFields(rec.fields);
    setIsBodyCustomized(true);
    setWorkspaceTab('builder');
    flashNotice(`স্মারক ${rec.refNo} লোড হয়েছে`);
  };

  const handleDeleteHistory = (id: string) => {
    const next = deleteIssuedStudentCertificate(id);
    setHistoryRecords(next);
  };

  const handlePrint = () => {
    document.body.classList.add('printing-student-certificate');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.classList.remove('printing-student-certificate');
      }, 600);
    }, 60);
  };

  const handleDownloadPdf = async () => {
    const el = printSheetRef.current;
    if (!el || isExportingPdf) return;
    setIsExportingPdf(true);
    const areaEl = el.parentElement;
    const prevTransform = areaEl ? areaEl.style.transform : '';
    try {
      if (areaEl) areaEl.style.transform = 'none';
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      const safeName = (formFields.studentNameBn || 'student').replace(/[^\w\u0980-\u09FF-]+/g, '_');
      const prefix = STUDENT_CERTIFICATE_META_MAP[certificateType].refPrefix;
      await exportElementToPDF(el, {
        fileName: `${prefix}_${safeName}_${formFields.issueDate || 'cert'}.pdf`,
        quality: 2.5,
        orientation: 'portrait',
        format: 'a4',
        margin: 4,
      });
      flashNotice('PDF সফলভাবে ডাউনলোড হয়েছে');
    } catch {
      flashNotice('PDF তৈরিতে সমস্যা হয়েছে — প্রিন্ট থেকে Save as PDF ব্যবহার করুন');
    } finally {
      if (areaEl) areaEl.style.transform = prevTransform;
      setIsExportingPdf(false);
    }
  };

  const certMeta = STUDENT_CERTIFICATE_META_MAP[certificateType];
  const hasStudentPhoto = Boolean(selectedStudent?.avatarUrl && isValidStaffImageRef(selectedStudent.avatarUrl));
  const hasPrincipalSignature = Boolean(
    schoolInfo.principalSignatureUrl && isValidStaffImageRef(schoolInfo.principalSignatureUrl)
  );
  const hasDueWarning = Boolean(selectedDueSummary && selectedDueSummary.totalDue > 0);
  const isTransfer = certificateType === 'transfer';

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return historyRecords;
    return historyRecords.filter(
      (r) =>
        r.refNo.toLowerCase().includes(q) ||
        r.studentNameBn.toLowerCase().includes(q) ||
        r.classNameBn.toLowerCase().includes(q) ||
        STUDENT_CERTIFICATE_META_MAP[r.certificateType].label.toLowerCase().includes(q)
    );
  }, [historyRecords, historySearch]);

  const inputClass =
    'w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#091e42] focus:ring-1 focus:ring-[#091e42]/20 transition';
  const labelClass = 'block text-[11px] font-semibold text-slate-700 mb-1';

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>ফিরে যান</span>
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-serif font-bold text-[#091e42] truncate">
              ছাড়পত্র ও প্রশংসাপত্র জেনারেটর
            </h2>
            <p className="text-xs text-slate-600 truncate">
              শিক্ষার্থীদের জন্য প্রিন্টযোগ্য ছাড়পত্র (TC), প্রশংসাপত্র, চারিত্রিক সনদ ও অধ্যয়ন প্রত্যয়নপত্র
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Workspace Switcher */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setWorkspaceTab('builder')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1.5 ${
                workspaceTab === 'builder'
                  ? 'bg-[#091e42] text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>তৈরি ও প্রিভিউ</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceTab('history')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1.5 ${
                workspaceTab === 'history'
                  ? 'bg-[#091e42] text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>ইস্যু রেজিস্টার ({toBengaliNumber(historyRecords.length)})</span>
            </button>
          </div>

          {workspaceTab === 'builder' && (
            <>
              <button
                type="button"
                onClick={handleSaveToRegister}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>সংরক্ষণ</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-700/40 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExportingPdf ? 'তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#091e42] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>A4 প্রিন্ট করুন</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Save/Feedback Line */}
      {savedNotice && (
        <div className="no-print flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-semibold">
          <Check className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* History Register View */}
      {workspaceTab === 'history' ? (
        <div className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-[#091e42]">ইস্যুকৃত সনদ ও ছাড়পত্রের রেজিস্টার</h3>
              <p className="text-xs text-slate-600">
                পূর্বে সংরক্ষিত যেকোনো ছাড়পত্র বা প্রশংসাপত্র পুনরায় লোড করে প্রিন্ট করুন
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="নাম, স্মারক বা ধরন খুঁজুন..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#091e42]"
              />
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {historyRecords.length === 0
                ? 'এখনো কোনো ছাড়পত্র বা প্রশংসাপত্র রেজিস্টারে সংরক্ষণ করা হয়নি।'
                : 'অনুসন্ধানের সাথে মিল থাকা কোনো রেকর্ড পাওয়া যায়নি।'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">স্মারক নং</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">সনদের ধরন</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">শিক্ষার্থীর নাম</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">শ্রেণি ও রোল</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">ইস্যুর তারিখ</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">কার্যক্রম</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredHistory.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#091e42] tabular-nums whitespace-nowrap">
                        {rec.refNo}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                        {STUDENT_CERTIFICATE_META_MAP[rec.certificateType].label}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {rec.studentNameBn}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 tabular-nums whitespace-nowrap">
                        {rec.classNameBn} {rec.roll ? `· রোল ${toBengaliRoll(rec.roll)}` : ''}
                        {rec.academicYear ? ` (${toBengaliNumber(rec.academicYear)})` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 tabular-nums whitespace-nowrap">
                        {formatIsoDateToBn(rec.issueDate)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleLoadFromHistory(rec)}
                            className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-semibold text-[#091e42] hover:bg-slate-100 cursor-pointer transition"
                          >
                            লোড করুন
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistory(rec.id)}
                            aria-label="রেকর্ড মুছুন"
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[400px_1fr] gap-4 items-start">
          {/* Left Control Panel */}
          <aside className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Certificate Type Selector */}
            <div className="p-4 border-b border-slate-200 space-y-2.5">
              <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                সনদের ধরন নির্বাচন করুন
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STUDENT_CERTIFICATE_TYPES.map((item) => {
                  const active = certificateType === item.type;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => {
                        setCertificateType(item.type);
                        setIsBodyCustomized(false);
                      }}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-semibold text-center whitespace-nowrap cursor-pointer transition ${
                        active
                          ? 'bg-[#091e42] border-[#091e42] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Student Selection */}
            <div className="p-4 border-b border-slate-200 space-y-2.5">
              <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                শিক্ষাবর্ষ ও শিক্ষার্থী নির্বাচন
              </div>

              {/* Prominent Full-Width Session Switcher */}
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('current');
                    setSelectedClassFilter('all');
                    setIsBodyCustomized(false);
                  }}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold leading-tight text-center cursor-pointer transition tabular-nums ${
                    sourceMode === 'current'
                      ? 'bg-[#091e42] text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <div>{currentSessionYearBn} সেশন</div>
                  <div className={`text-[10px] font-normal ${sourceMode === 'current' ? 'text-slate-200' : 'text-slate-500'}`}>
                    বর্তমান ({toBengaliNumber(students.length)})
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('previous');
                    setSelectedClassFilter('all');
                    setIsBodyCustomized(false);
                  }}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold leading-tight text-center cursor-pointer transition tabular-nums ${
                    sourceMode === 'previous'
                      ? 'bg-[#091e42] text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <div>{previousSessionYearBn} সেশন</div>
                  <div className={`text-[10px] font-normal ${sourceMode === 'previous' ? 'text-slate-200' : 'text-slate-500'}`}>
                    গত সেশন ({toBengaliNumber(previousSessionCount)})
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleEnterManualMode}
                  className={`px-2 py-1.5 rounded-md text-[11px] font-semibold leading-tight text-center cursor-pointer transition ${
                    sourceMode === 'manual'
                      ? 'bg-[#091e42] text-white'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <div>ম্যানুয়াল</div>
                  <div className={`text-[10px] font-normal ${sourceMode === 'manual' ? 'text-slate-200' : 'text-slate-500'}`}>
                    প্রাক্তন/নতুন
                  </div>
                </button>
              </div>

              {sourceMode === 'manual' ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[11px] text-amber-950 leading-relaxed space-y-2">
                  <div>
                    <div className="font-semibold">প্রাক্তন বা তালিকাভুক্ত নয় এমন শিক্ষার্থীর জন্য</div>
                    <div>
                      নিচের <strong>‘শিক্ষার্থী তথ্য’</strong> ট্যাবে নাম, পিতা, মাতা, শ্রেণি ও রোল লিখে সরাসরি সনদ তৈরি করুন।
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1 border-t border-amber-200/80">
                    <span className="font-semibold whitespace-nowrap">শিক্ষাবর্ষ:</span>
                    <select
                      value={formFields.academicYear}
                      onChange={(e) => updateField('academicYear', e.target.value, true)}
                      className="px-2 py-1 rounded border border-amber-300 bg-white text-[11px] font-semibold text-slate-900"
                    >
                      {[previousSessionYearBn, currentSessionYearBn, '২০২৫', '২০২৪']
                        .filter((yr, idx, arr) => yr && arr.indexOf(yr) === idx)
                        .map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              ) : (
                <>
                  {sourceMode === 'previous' && previousSessionCount === 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-950 leading-relaxed space-y-1.5">
                      <div>
                        এই ডিভাইসে <strong>{previousSessionYearBn} সেশনের</strong> আলাদা প্রমোশন রেকর্ড পাওয়া যায়নি।
                      </div>
                      <button
                        type="button"
                        onClick={handleEnterManualMode}
                        className="px-2.5 py-1 rounded bg-[#091e42] text-white text-[11px] font-semibold cursor-pointer hover:bg-slate-800 transition"
                      >
                        ম্যানুয়ালি {previousSessionYearBn} সেশনের সনদ তৈরি করুন
                      </button>
                    </div>
                  )}

                  {sourceMode === 'previous' && previousSessionCount > 0 && (
                    <div className="text-[11px] text-slate-600 leading-snug">
                      প্রমোশন-পূর্ব <strong>{previousSessionYearBn} সেশনের</strong> শ্রেণি ও রোল অনুযায়ী তালিকা দেখানো হচ্ছে।
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>
                        শ্রেণি ({sourceMode === 'previous' ? previousSessionYearBn : currentSessionYearBn} সেশন)
                      </label>
                      <select
                        value={selectedClassFilter}
                        onChange={(e) => setSelectedClassFilter(e.target.value)}
                        className={inputClass}
                      >
                        <option value="all">সকল শ্রেণি</option>
                        {sortedClasses.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.nameBn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>খুঁজুন (নাম/পিতা/রোল)</label>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="যেমন: রাইসা বা ০৬"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      শিক্ষার্থী ({toBengaliNumber(filteredStudents.length)} জন ·{' '}
                      {sourceMode === 'previous' ? previousSessionYearBn : currentSessionYearBn})
                    </label>
                    <select
                      value={selectedStudentId}
                      onChange={(e) => {
                        setSelectedStudentId(e.target.value);
                        setIsBodyCustomized(false);
                      }}
                      className={inputClass}
                    >
                      {filteredStudents.length === 0 ? (
                        <option value="">কোনো শিক্ষার্থী পাওয়া যায়নি — ‘ম্যানুয়াল’ চাপুন</option>
                      ) : (
                        filteredStudents.map((st) => {
                          const prev = previousSessionLookup.get(st.id);
                          const displayClassId =
                            usePreviousSessionFields && prev ? prev.classId : st.classId;
                          const displayRoll =
                            usePreviousSessionFields && prev ? prev.roll : st.roll;
                          const displayYear = toBengaliNumber(
                            usePreviousSessionFields && prev
                              ? prev.year
                              : st.academicYear || activeAcademicYear
                          );
                          const clsName = classMap.get(displayClassId)?.nameBn || '';
                          return (
                            <option key={st.id} value={st.id}>
                              {clsName} · রোল {toBengaliRoll(displayRoll)} ({displayYear}) — {st.nameBn}
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>

                  {selectedStudent && (
                    <div className="pt-1 space-y-1.5">
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="font-semibold text-[#091e42]">
                          সেশন: {toBengaliNumber(formFields.academicYear || activeAcademicYear)}
                        </span>
                        <span>·</span>
                        <span>আইডি: {getStudentPortalId(selectedStudent)}</span>
                        <span>·</span>
                        <span>শাখা: {formFields.section || selectedStudent.section || 'ক'}</span>
                        {selectedDueSummary && (
                          <>
                            <span>·</span>
                            <span
                              className={
                                hasDueWarning
                                  ? 'text-amber-800 font-semibold'
                                  : 'text-emerald-800 font-semibold'
                              }
                            >
                              {hasDueWarning
                                ? `বকেয়া ৳${toBengaliNumber(selectedDueSummary.totalDue)}`
                                : 'বকেয়া নেই'}
                            </span>
                          </>
                        )}
                      </div>

                      {sourceMode === 'previous' && (
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          বর্তমান ({currentSessionYearBn}) অবস্থান:{' '}
                          <span className="font-semibold text-slate-700">
                            {classMap.get(selectedStudent.classId)?.nameBn || ''} · রোল{' '}
                            {toBengaliRoll(selectedStudent.roll)}
                          </span>
                        </div>
                      )}

                      {sourceMode === 'current' && selectedStudentPrevInfo && (
                        <button
                          type="button"
                          onClick={() => {
                            setSourceMode('previous');
                            setIsBodyCustomized(false);
                            flashNotice(`${toBengaliNumber(selectedStudentPrevInfo.year)} সেশনের তথ্য লোড হয়েছে`);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg border border-amber-300/80 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold text-amber-950 cursor-pointer transition tabular-nums"
                        >
                          গত সেশনের তথ্য বসান ({toBengaliNumber(selectedStudentPrevInfo.year)} ·{' '}
                          {classMap.get(selectedStudentPrevInfo.classId)?.nameBn || ''} · রোল{' '}
                          {toBengaliRoll(selectedStudentPrevInfo.roll)})
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Editor Sub-Tabs */}
            <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50">
              {[
                { id: 'certificate' as const, label: 'সনদের তথ্য' },
                { id: 'student' as const, label: 'শিক্ষার্থী তথ্য' },
                { id: 'body' as const, label: 'বয়ান ও অপশন' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditorSection(tab.id)}
                  className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer transition ${
                    editorSection === tab.id
                      ? 'border-[#091e42] text-[#091e42] bg-white'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Editor Form Body */}
            <div className="p-4 space-y-3 max-h-[560px] overflow-y-auto">
              {editorSection === 'certificate' && (
                <>
                  <div>
                    <label className={labelClass}>স্মারক নং (Ref No)</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={formFields.refNo}
                        onChange={(e) => updateField('refNo', e.target.value)}
                        className={`${inputClass} font-mono`}
                      />
                      <button
                        type="button"
                        onClick={handleRefreshSerialRefNo}
                        title="স্বয়ংক্রিয় ক্রমিক নম্বর বসান"
                        className="shrink-0 px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>প্রদানের তারিখ</label>
                      <input
                        type="date"
                        value={formFields.issueDate}
                        onChange={(e) => updateField('issueDate', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>
                        {isTransfer ? 'কার্যকর তারিখ' : 'ভর্তির তারিখ (ঐচ্ছিক)'}
                      </label>
                      <input
                        type="date"
                        value={isTransfer ? formFields.effectiveDate : formFields.admissionDate}
                        onChange={(e) =>
                          updateField(
                            isTransfer ? 'effectiveDate' : 'admissionDate',
                            e.target.value,
                            isTransfer
                          )
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {isTransfer && (
                    <div>
                      <label className={labelClass}>ভর্তির তারিখ (ঐচ্ছিক)</label>
                      <input
                        type="date"
                        value={formFields.admissionDate}
                        onChange={(e) => updateField('admissionDate', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  )}

                  <div>
                    <label className={labelClass}>আচার-আচরণ ও চরিত্র</label>
                    <select
                      value={CONDUCT_OPTIONS_BN.includes(formFields.conduct) ? formFields.conduct : ''}
                      onChange={(e) => {
                        if (e.target.value) updateField('conduct', e.target.value, true);
                      }}
                      className={`${inputClass} mb-1.5`}
                    >
                      <option value="">কাস্টম লিখুন...</option>
                      {CONDUCT_OPTIONS_BN.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={formFields.conduct}
                      onChange={(e) => updateField('conduct', e.target.value, true)}
                      placeholder="যেমন: উত্তম ও শৃঙ্খলাপূর্ণ"
                      className={inputClass}
                    />
                  </div>

                  {isTransfer && (
                    <>
                      <div>
                        <label className={labelClass}>বিদ্যালয় ত্যাগের কারণ</label>
                        <select
                          value={
                            LEAVING_REASONS_BN.includes(formFields.reasonForLeaving)
                              ? formFields.reasonForLeaving
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) updateField('reasonForLeaving', e.target.value, true);
                          }}
                          className={`${inputClass} mb-1.5`}
                        >
                          <option value="">কাস্টম কারণ লিখুন...</option>
                          {LEAVING_REASONS_BN.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={formFields.reasonForLeaving}
                          onChange={(e) => updateField('reasonForLeaving', e.target.value, true)}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>বকেয়া / পাওনাদি স্থিতি</label>
                        <input
                          type="text"
                          value={formFields.duesStatusText}
                          onChange={(e) => updateField('duesStatusText', e.target.value, true)}
                          className={inputClass}
                        />
                        {hasDueWarning && (
                          <p className="text-[11px] text-amber-800 mt-1">
                            হিসাব খাতায় ৳{toBengaliNumber(selectedDueSummary?.totalDue || 0)} বকেয়া দেখানো হচ্ছে। পরিশোধ হলে আপডেট করে নিন।
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>সর্বশেষ পরীক্ষা</label>
                      <input
                        type="text"
                        value={formFields.lastExamTitle}
                        onChange={(e) => updateField('lastExamTitle', e.target.value, true)}
                        placeholder="বার্ষিক"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>ফলাফল / জিপিএ</label>
                      <input
                        type="text"
                        value={formFields.lastResultText}
                        onChange={(e) => updateField('lastResultText', e.target.value, true)}
                        placeholder="যেমন: জিপিএ ৫.০০ (A+)"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>পরবর্তী ভর্তির যোগ্য শ্রেণি (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={formFields.nextClassText}
                      onChange={(e) => updateField('nextClassText', e.target.value, true)}
                      placeholder="যেমন: ষষ্ঠ শ্রেণি"
                      className={inputClass}
                    />
                  </div>
                </>
              )}

              {editorSection === 'student' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>শিক্ষার্থীর নাম (বাংলা)</label>
                      <input
                        type="text"
                        value={formFields.studentNameBn}
                        onChange={(e) => updateField('studentNameBn', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>নাম (ইংরেজি)</label>
                      <input
                        type="text"
                        value={formFields.studentNameEn}
                        onChange={(e) => updateField('studentNameEn', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>পিতার নাম</label>
                      <input
                        type="text"
                        value={formFields.fatherNameBn}
                        onChange={(e) => updateField('fatherNameBn', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>মাতার নাম</label>
                      <input
                        type="text"
                        value={formFields.motherNameBn}
                        onChange={(e) => updateField('motherNameBn', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>জন্ম তারিখ</label>
                      <input
                        type="date"
                        value={formFields.dob}
                        onChange={(e) => updateField('dob', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>জন্ম নিবন্ধন নং</label>
                      <input
                        type="text"
                        value={formFields.birthRegNo}
                        onChange={(e) => updateField('birthRegNo', e.target.value, true)}
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className={labelClass}>লিঙ্গ</label>
                      <select
                        value={formFields.gender}
                        onChange={(e) =>
                          updateField('gender', e.target.value as 'ছাত্র' | 'ছাত্রী', true)
                        }
                        className={inputClass}
                      >
                        <option value="ছাত্র">ছাত্র</option>
                        <option value="ছাত্রী">ছাত্রী</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>ধর্ম</label>
                      <input
                        type="text"
                        value={formFields.religion}
                        onChange={(e) => updateField('religion', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>রক্তের গ্রুপ</label>
                      <input
                        type="text"
                        value={formFields.bloodGroup}
                        onChange={(e) => updateField('bloodGroup', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>ঠিকানা</label>
                    <input
                      type="text"
                      value={formFields.addressBn}
                      onChange={(e) => updateField('addressBn', e.target.value, true)}
                      placeholder="গ্রাম, ইউনিয়ন, উপজেলা, জেলা"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className={labelClass}>শ্রেণি</label>
                      <input
                        type="text"
                        value={formFields.classNameBn}
                        onChange={(e) => updateField('classNameBn', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>শাখা</label>
                      <input
                        type="text"
                        value={formFields.section}
                        onChange={(e) => updateField('section', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>রোল</label>
                      <input
                        type="text"
                        value={formFields.rollText}
                        onChange={(e) => updateField('rollText', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>শিক্ষাবর্ষ</label>
                      <input
                        type="text"
                        value={formFields.academicYear}
                        onChange={(e) => updateField('academicYear', e.target.value, true)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>উপস্থিতির তথ্য (ঐচ্ছিক)</label>
                      <input
                        type="text"
                        value={formFields.attendanceNote}
                        onChange={(e) => updateField('attendanceNote', e.target.value)}
                        placeholder="যেমন: ৯২% উপস্থিতি"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                    <div>
                      <label className={labelClass}>প্রিন্সিপালের নাম</label>
                      <input
                        type="text"
                        value={formFields.principalNameBn}
                        onChange={(e) => updateField('principalNameBn', e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>শ্রেণি শিক্ষকের নাম</label>
                      <input
                        type="text"
                        value={formFields.classTeacherNameBn}
                        onChange={(e) => updateField('classTeacherNameBn', e.target.value)}
                        placeholder="ঐচ্ছিক"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </>
              )}

              {editorSection === 'body' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        সনদের মূল বক্তব্য
                      </label>
                      <button
                        type="button"
                        onClick={handleResetBodyText}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#091e42] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>ডিফল্ট বয়ানে ফিরুন</span>
                      </button>
                    </div>
                    <textarea
                      rows={8}
                      value={formFields.bodyText}
                      onChange={(e) => {
                        setIsBodyCustomized(true);
                        updateField('bodyText', e.target.value);
                      }}
                      className={`${inputClass} leading-relaxed`}
                    />
                    {isBodyCustomized && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        মূল বক্তব্যটি কাস্টমাইজ করা হয়েছে। অন্য তথ্য বদলালে স্বয়ংক্রিয়ভাবে পরিবর্তিত হবে না।
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={labelClass}>পাদটীকা (Footer Note)</label>
                    <input
                      type="text"
                      value={formFields.footerNote}
                      onChange={(e) => updateField('footerNote', e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                      প্রিন্ট ও প্রদর্শনের উপাদান
                    </div>
                    {[
                      { key: 'includePhoto' as const, label: 'শিক্ষার্থীর সত্যায়িত পাসপোর্ট ছবি যুক্ত করুন' },
                      { key: 'includeQr' as const, label: 'QR যাচাইকরণ কোড প্রদর্শন করুন' },
                      { key: 'showOfficeSeal' as const, label: 'কার্যালয় সীলমোহরের স্থান রাখুন' },
                      { key: 'showClassTeacherSign' as const, label: 'শ্রেণি শিক্ষকের স্বাক্ষর লাইন যুক্ত করুন' },
                    ].map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={formFields[opt.key]}
                          onChange={(e) => updateField(opt.key, e.target.checked)}
                          className="rounded border-slate-300 text-[#091e42] focus:ring-[#091e42]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                      জলছাপ ডিজাইন (Watermark)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'combined', label: 'লোগো + ক্যালিগ্রাফি' },
                          { id: 'logo', label: 'শুধু মূল লোগো' },
                          { id: 'calligraphy', label: 'শুধু ক্যালিগ্রাফি' },
                        ] as Array<{ id: CertificateWatermarkStyle; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setWatermarkStyle(opt.id)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold leading-tight cursor-pointer transition ${
                            watermarkStyle === opt.id
                              ? 'bg-[#091e42] text-white border-[#091e42]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10.5px] text-slate-500 leading-relaxed">
                      ছাড়পত্র, প্রশংসাপত্র, চারিত্রিক সনদ ও প্রত্যয়নপত্র—সবগুলো পাতায় এই নান্দনিক জলছাপ প্রিন্ট ও PDF-এ স্বয়ংক্রিয়ভাবে যুক্ত হবে।
                    </p>
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* Right Live A4 Preview */}
          <div
            ref={previewViewportRef}
            className="w-full flex flex-col items-center overflow-hidden bg-slate-100/80 border border-slate-200 rounded-xl p-3 sm:p-5 print:bg-transparent print:border-0 print:p-0 print:overflow-visible"
          >
            <div className="no-print w-full max-w-[794px] flex items-center justify-between text-[11px] text-slate-600 mb-2.5 px-1">
              <span>লাইভ A4 প্রিভিউ · {certMeta.label}</span>
              <span className="tabular-nums">
                ২১০ মিমি × ২৯৭ মিমি (১ পাতা) {previewScale < 0.99 ? `· স্কেল ${toBengaliNumber(Math.round(previewScale * 100))}%` : ''}
              </span>
            </div>

            <div
              className="print-scale-wrapper"
              style={{
                width: previewScale < 1 ? `${Math.round(794 * previewScale)}px` : '794px',
                height: previewScale < 1 ? `${Math.round(1123 * previewScale)}px` : 'auto',
              }}
            >
              <div
                id="student-certificate-print-area"
                style={{
                  transform: previewScale < 1 ? `scale(${previewScale})` : undefined,
                  transformOrigin: 'top left',
                  width: '210mm',
                }}
              >
                <div
                  ref={printSheetRef}
                  className="student-certificate-a4-page relative bg-white shadow-lg print:shadow-none mx-auto flex flex-col"
                  style={{
                    width: '210mm',
                    minHeight: '286mm',
                    padding: '9mm',
                    boxSizing: 'border-box',
                    fontFamily: "'Kalpurush', 'Hind Siliguri', serif",
                    color: '#0f172a',
                  }}
                >
                  {/* Outer Institutional Navy Prestige Frame */}
                  <div
                    className="flex-1 flex flex-col justify-between p-[5px] relative"
                    style={{
                      border: '3.5px solid #091e42',
                      backgroundColor: '#f7efd9',
                      WebkitPrintColorAdjust: 'exact',
                      printColorAdjust: 'exact',
                    }}
                  >
                    {/* Middle Fine Gold Channel */}
                    <div
                      className="flex-1 flex flex-col justify-between p-[3px] relative"
                      style={{
                        border: '1px solid #9a6b25',
                        backgroundColor: '#fffdf6',
                      }}
                    >
                      {/* Inner Antique Bronze Archival Frame */}
                      <div
                        className="flex-1 flex flex-col justify-between px-8 py-6 relative overflow-hidden"
                        style={{
                          border: '1.8px solid #9a6b25',
                          backgroundColor: '#fffdf6',
                          WebkitPrintColorAdjust: 'exact',
                          printColorAdjust: 'exact',
                        }}
                      >
                        {/* Ornate Calligraphic Corner Flourishes */}
                        <CertificateCornerFlourish position="top-left" />
                        <CertificateCornerFlourish position="top-right" />
                        <CertificateCornerFlourish position="bottom-left" />
                        <CertificateCornerFlourish position="bottom-right" />

                        {/* Full-Page Calligraphic Guilloche & Official Crest Watermark */}
                        <CertificateWatermarkLayer
                          logoUrl={schoolInfo.logoUrl}
                          schoolName={schoolName}
                          style={watermarkStyle}
                        />

                        {/* Top Section */}
                        <div className="relative z-10">
                          {/* Academy Letterhead */}
                          <div className="flex items-center gap-4 pb-2.5">
                            <div
                              className="p-1.5 rounded-full bg-white shrink-0"
                              style={{
                                border: '2px solid #9a6b25',
                                boxShadow: '0 0 0 2px #f6ecd2 inset',
                              }}
                            >
                              <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={64} />
                            </div>
                            <div className="flex-1 text-center">
                              <h1
                                className="text-[28px] font-bold leading-tight tracking-wide"
                                style={{ color: '#091e42' }}
                              >
                                {schoolName}
                              </h1>
                              <p className="text-[13px] font-semibold text-slate-700 mt-0.5">
                                {schoolInfo.address || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                                {schoolInfo.established
                                  ? `স্থাপিত: ${toBengaliNumber(
                                      schoolInfo.established.replace(/^স্থাপিত\s*[:：]?\s*/, '').trim()
                                    )} · `
                                  : ''}
                                মোবাইল: {toBengaliNumber(schoolInfo.phone || '')}
                                {schoolInfo.email ? ` · ইমেইল: ${schoolInfo.email}` : ''}
                              </p>
                            </div>
                            <div className="w-[76px] shrink-0" aria-hidden="true" />
                          </div>

                          {/* Calligraphic Divider Ornament */}
                          <div className="my-1.5">
                            <CertificateDividerOrnament width={280} />
                          </div>

                          {/* Ref No & Date Strip */}
                          <div
                            className="flex items-center justify-between text-[12px] font-semibold text-slate-800 mt-1.5 pb-2 tabular-nums"
                            style={{ borderBottom: '1px solid rgba(154, 107, 37, 0.35)' }}
                          >
                            <div>
                              স্মারক নং:{' '}
                              <span className="font-mono font-bold" style={{ color: '#091e42' }}>
                                {formFields.refNo || '—'}
                              </span>
                            </div>
                            <div>
                              তারিখ:{' '}
                              <span className="font-bold" style={{ color: '#091e42' }}>
                                {formatIsoDateToBn(formFields.issueDate) || '—'}
                              </span>
                            </div>
                          </div>

                          {/* Certificate Heading Cartouche + Optional Photo */}
                          <div className="flex items-center justify-between gap-4 mt-5 mb-5">
                            {formFields.includePhoto ? <div className="w-[92px] shrink-0" /> : null}
                            <div className="flex-1 text-center">
                              <div
                                className="relative inline-block mx-auto px-8 py-2.5"
                                style={{
                                  minWidth: '300px',
                                  backgroundColor: '#fbf5e6',
                                  borderTop: '2.5px solid #9a6b25',
                                  borderBottom: '2.5px solid #9a6b25',
                                  borderLeft: '1px solid rgba(154, 107, 37, 0.45)',
                                  borderRight: '1px solid rgba(154, 107, 37, 0.45)',
                                  boxShadow: '0 0 0 3px #fffdf6 inset, 0 0 0 4px rgba(9, 30, 66, 0.25) inset',
                                  position: 'relative',
                                  zIndex: 10,
                                  WebkitPrintColorAdjust: 'exact',
                                  printColorAdjust: 'exact',
                                }}
                              >
                                <span
                                  aria-hidden="true"
                                  style={{
                                    position: 'absolute',
                                    left: '-5px',
                                    top: '50%',
                                    marginTop: '-4px',
                                    width: '8px',
                                    height: '8px',
                                    backgroundColor: '#091e42',
                                    border: '1px solid #d4a74a',
                                    transform: 'rotate(45deg)',
                                  }}
                                />
                                <span
                                  aria-hidden="true"
                                  style={{
                                    position: 'absolute',
                                    right: '-5px',
                                    top: '50%',
                                    marginTop: '-4px',
                                    width: '8px',
                                    height: '8px',
                                    backgroundColor: '#091e42',
                                    border: '1px solid #d4a74a',
                                    transform: 'rotate(45deg)',
                                  }}
                                />
                                <div
                                  role="heading"
                                  aria-level={2}
                                  style={{
                                    margin: 0,
                                    padding: 0,
                                    fontSize: '23px',
                                    fontWeight: 700,
                                    lineHeight: 1.38,
                                    color: '#091e42',
                                    fontFamily: "'Hind Siliguri', 'Kalpurush', 'Noto Sans Bengali', serif",
                                    opacity: 1,
                                  }}
                                >
                                  {certMeta.headingBn}
                                </div>
                                <div
                                  style={{
                                    margin: '2px 0 0',
                                    padding: 0,
                                    fontSize: '10.5px',
                                    fontWeight: 700,
                                    lineHeight: 1.3,
                                    letterSpacing: '0.16em',
                                    textTransform: 'uppercase',
                                    color: '#8a5a19',
                                    fontFamily: "system-ui, -apple-system, 'Hind Siliguri', sans-serif",
                                    opacity: 1,
                                  }}
                                >
                                  {certMeta.subHeadingEn}
                                </div>
                              </div>
                            </div>

                          {formFields.includePhoto && (
                            <div className="shrink-0 text-center w-[92px]">
                              <div
                                className="w-[86px] h-[106px] mx-auto overflow-hidden bg-slate-50 flex items-center justify-center"
                                style={{ border: '1.5px solid #091e42' }}
                              >
                                {hasStudentPhoto && selectedStudent?.avatarUrl ? (
                                  <img
                                    src={selectedStudent.avatarUrl}
                                    alt={formFields.studentNameBn}
                                    className="w-full h-full object-cover object-top"
                                  />
                                ) : (
                                  <div className="text-center text-slate-400 p-1">
                                    <User className="w-6 h-6 mx-auto text-slate-300" />
                                    <span className="text-[9px] block mt-1">ছবি</span>
                                  </div>
                                )}
                              </div>
                              <div className="text-[9px] font-semibold text-slate-600 mt-1">
                                সত্যায়িত ছবি
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Archival Record Table (Full for TC, Compact for other certificates) */}
                        {isTransfer ? (
                          <div className="mb-5">
                            <table className="w-full border-collapse text-[13px]">
                              <tbody>
                                {[
                                  [
                                    'শিক্ষার্থীর নাম (বাংলা)',
                                    <span className="font-bold text-[#091e42]">{formFields.studentNameBn || '—'}</span>,
                                    'নাম (ইংরেজি)',
                                    <span className="font-sans uppercase font-semibold">{formFields.studentNameEn || '—'}</span>,
                                  ],
                                  [
                                    'পিতার নাম',
                                    formFields.fatherNameBn || '—',
                                    'মাতার নাম',
                                    formFields.motherNameBn || '—',
                                  ],
                                  [
                                    'জন্ম তারিখ',
                                    <span className="tabular-nums">{formatIsoDateToBn(formFields.dob) || '—'}</span>,
                                    'জন্ম নিবন্ধন নং',
                                    <span className="font-mono tabular-nums">{toBengaliNumber(formFields.birthRegNo) || '—'}</span>,
                                  ],
                                  [
                                    'শ্রেণি ও শাখা',
                                    `${formFields.classNameBn || '—'}${formFields.section ? ` (${formFields.section})` : ''}`,
                                    'রোল ও শিক্ষাবর্ষ',
                                    <span className="tabular-nums">
                                      {formFields.rollText || '—'} · {toBengaliNumber(formFields.academicYear)}
                                    </span>,
                                  ],
                                  [
                                    'ধর্ম / লিঙ্গ',
                                    `${formFields.religion || '—'} / ${formFields.gender}`,
                                    'রক্তের গ্রুপ',
                                    formFields.bloodGroup || '—',
                                  ],
                                  [
                                    'ভর্তির তারিখ',
                                    <span className="tabular-nums">{formatIsoDateToBn(formFields.admissionDate) || '—'}</span>,
                                    'ছাড়পত্র কার্যকরের তারিখ',
                                    <span className="tabular-nums">{formatIsoDateToBn(formFields.effectiveDate) || '—'}</span>,
                                  ],
                                  [
                                    `সর্বশেষ পরীক্ষা (${formFields.lastExamTitle || 'বার্ষিক'})`,
                                    formFields.lastResultText || '—',
                                    'পরবর্তী ভর্তির যোগ্য শ্রেণি',
                                    formFields.nextClassText || '—',
                                  ],
                                ].map((row, idx) => (
                                  <tr key={idx} className="border-b border-slate-200">
                                    <td className="py-1.5 pr-2 font-semibold text-slate-600 w-[24%] align-top">
                                      {row[0]}
                                    </td>
                                    <td className="py-1.5 pr-4 font-semibold text-slate-900 w-[26%] align-top">
                                      {row[1]}
                                    </td>
                                    <td className="py-1.5 pr-2 pl-2 font-semibold text-slate-600 w-[24%] border-l border-slate-200 align-top">
                                      {row[2]}
                                    </td>
                                    <td className="py-1.5 font-semibold text-slate-900 w-[26%] align-top">
                                      {row[3]}
                                    </td>
                                  </tr>
                                ))}
                                <tr className="border-b border-slate-200">
                                  <td className="py-1.5 pr-2 font-semibold text-slate-600 align-top">
                                    বর্তমান/স্থায়ী ঠিকানা
                                  </td>
                                  <td colSpan={3} className="py-1.5 font-semibold text-slate-900 align-top">
                                    {formFields.addressBn || '—'}
                                  </td>
                                </tr>
                                <tr className="border-b border-slate-200">
                                  <td className="py-1.5 pr-2 font-semibold text-slate-600 align-top">
                                    বকেয়া / পাওনাদি স্থিতি
                                  </td>
                                  <td colSpan={3} className="py-1.5 font-semibold text-slate-900 align-top">
                                    {formFields.duesStatusText || '—'}
                                  </td>
                                </tr>
                                <tr className="border-b border-slate-200">
                                  <td className="py-1.5 pr-2 font-semibold text-slate-600 align-top">
                                    আচার-আচরণ ও চরিত্র
                                  </td>
                                  <td className="py-1.5 pr-4 font-semibold text-slate-900 align-top">
                                    {formFields.conduct || '—'}
                                  </td>
                                  <td className="py-1.5 pr-2 pl-2 font-semibold text-slate-600 border-l border-slate-200 align-top">
                                    উপস্থিতি (ঐচ্ছিক)
                                  </td>
                                  <td className="py-1.5 font-semibold text-slate-900 align-top">
                                    {formFields.attendanceNote || 'নিয়মিত'}
                                  </td>
                                </tr>
                                <tr className="border-b border-slate-300">
                                  <td className="py-1.5 pr-2 font-semibold text-slate-600 align-top">
                                    বিদ্যালয় ত্যাগের কারণ
                                  </td>
                                  <td colSpan={3} className="py-1.5 font-semibold text-slate-900 align-top">
                                    {formFields.reasonForLeaving || '—'}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div
                            className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] px-4 py-3 mb-6"
                            style={{
                              border: '1px solid rgba(154, 107, 37, 0.35)',
                              backgroundColor: 'rgba(255, 253, 246, 0.72)',
                            }}
                          >
                            <div>
                              <span className="text-slate-600 font-semibold">শিক্ষার্থীর নাম: </span>
                              <span className="font-bold text-[#091e42]">{formFields.studentNameBn || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-600 font-semibold">শ্রেণি ও শাখা: </span>
                              <span className="font-bold text-slate-900">
                                {formFields.classNameBn || '—'}
                                {formFields.section ? ` (${formFields.section})` : ''}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-600 font-semibold">পিতার নাম: </span>
                              <span className="font-semibold text-slate-900">{formFields.fatherNameBn || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-600 font-semibold">রোল ও শিক্ষাবর্ষ: </span>
                              <span className="font-bold text-slate-900 tabular-nums">
                                {formFields.rollText || '—'} · {toBengaliNumber(formFields.academicYear)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-600 font-semibold">মাতার নাম: </span>
                              <span className="font-semibold text-slate-900">{formFields.motherNameBn || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-600 font-semibold">জন্ম তারিখ: </span>
                              <span className="font-semibold text-slate-900 tabular-nums">
                                {formatIsoDateToBn(formFields.dob) || '—'}
                              </span>
                            </div>
                            {formFields.birthRegNo && (
                              <div>
                                <span className="text-slate-600 font-semibold">জন্ম নিবন্ধন নং: </span>
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {toBengaliNumber(formFields.birthRegNo)}
                                </span>
                              </div>
                            )}
                            {formFields.lastResultText && (
                              <div>
                                <span className="text-slate-600 font-semibold">সর্বশেষ ফলাফল: </span>
                                <span className="font-bold text-[#091e42]">{formFields.lastResultText}</span>
                              </div>
                            )}
                            {formFields.addressBn && (
                              <div className="col-span-2">
                                <span className="text-slate-600 font-semibold">ঠিকানা: </span>
                                <span className="font-semibold text-slate-900">{formFields.addressBn}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Narrative Body */}
                        <div
                          className={`text-slate-900 text-justify whitespace-pre-line ${
                            isTransfer ? 'text-[14px] leading-[1.85]' : 'text-[15.5px] leading-[2.05] px-1'
                          }`}
                        >
                          {formFields.bodyText}
                        </div>
                      </div>

                      {/* Footer Signatures & Verification Block */}
                      <div className="relative z-10 pt-10">
                        <div className="flex items-end justify-between gap-4">
                          {/* QR / Portal Verification */}
                          <div className="flex items-end gap-4">
                            {formFields.includeQr && qrDataUrl && (
                              <div className="text-center shrink-0">
                                <img
                                  src={qrDataUrl}
                                  alt="যাচাইকরণ QR"
                                  className="w-[62px] h-[62px] border border-slate-300 bg-white p-0.5"
                                />
                                <div className="text-[8px] font-mono text-slate-500 mt-0.5">
                                  {formFields.portalUserId || 'VERIFIED'}
                                </div>
                              </div>
                            )}

                            {formFields.showOfficeSeal && (
                              <div className="text-center w-36">
                                <div className="h-14 flex items-center justify-center pb-1">
                                  <div
                                    className="w-16 h-16 -mt-3 rounded-full flex items-center justify-center text-center px-1"
                                    style={{
                                      border: '1.5px dashed rgba(154, 107, 37, 0.55)',
                                      backgroundColor: 'rgba(251, 245, 230, 0.45)',
                                    }}
                                  >
                                    <span className="text-[8.5px] font-semibold leading-tight" style={{ color: 'rgba(138, 90, 25, 0.72)' }}>
                                      {certMeta.sealLabel}
                                    </span>
                                  </div>
                                </div>
                                <div className="border-t border-slate-500 pt-1 text-[11px] font-semibold text-slate-700">
                                  প্রতিষ্ঠানের সীল
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Class Teacher Signature */}
                          {formFields.showClassTeacherSign && (
                            <div className="text-center w-40">
                              <div className="h-12" />
                              <div className="border-t border-slate-600 pt-1">
                                <div className="text-[12px] font-bold text-slate-900">
                                  {formFields.classTeacherNameBn || 'শ্রেণি শিক্ষক'}
                                </div>
                                <div className="text-[10px] text-slate-600">
                                  শ্রেণি শিক্ষক
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Principal Signature */}
                          <div className="text-center w-52 shrink-0">
                            <div className="h-12 flex items-end justify-center pb-1">
                              {hasPrincipalSignature && schoolInfo.principalSignatureUrl ? (
                                <img
                                  src={schoolInfo.principalSignatureUrl}
                                  alt="প্রিন্সিপালের স্বাক্ষর"
                                  className="max-h-11 max-w-[150px] object-contain"
                                />
                              ) : null}
                            </div>
                            <div className="border-t border-slate-800 pt-1">
                              <div
                                className="text-[13px] font-bold"
                                style={{ color: '#091e42' }}
                              >
                                {formFields.principalNameBn || 'প্রিন্সিপাল'}
                              </div>
                              <div className="text-[10.5px] font-semibold text-slate-700">
                                প্রিন্সিপাল, {schoolName}
                              </div>
                            </div>
                          </div>
                        </div>

                        {formFields.footerNote.trim() && (
                          <div
                            className="mt-5 pt-2 text-center text-[10px] text-slate-600"
                            style={{ borderTop: '1px solid rgba(154, 107, 37, 0.35)' }}
                          >
                            {formFields.footerNote}
                          </div>
                        )}
                      </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

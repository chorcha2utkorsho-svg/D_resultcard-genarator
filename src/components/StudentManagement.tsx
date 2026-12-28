import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Users,
  UserPlus,
  Upload,
  Download,
  Trash2,
  Edit2,
  Search,
  Filter,
  CheckCircle,
  FileSpreadsheet,
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  CheckSquare,
  Square,
  RefreshCw,
  Sparkles,
  List,
  Printer,
  FileText,
  ChevronDown,
  X,
  Camera,
  Eye,
  CreditCard,
  Calendar,
  MapPin,
  ShieldCheck,
  Phone,
  User,
  Heart,
  QrCode,
  UserCheck,
  Image as ImageIcon,
  Cloud,
  Lock,
  Unlock,
  KeyRound,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { DreamGalleryPhoto, ExplicitPhotoClearFlags, PhotoIntegrityReport, Student } from '../types';
import { DREAM_CAREER_PRESETS } from '../data/dreamCareerGallery';
import { toBengaliNumber, toBengaliRoll, formatBengaliDate, getStudentPortalId } from '../utils/bengali';
import {
  computeIdCardExpiryIso,
  formatIdCardExpiryDateBn,
  parseAcademicYearNumber,
  stripQrExpirySuffix,
} from '../utils/idCardValidity';
import { generateUniquePin6, isWeakOrDefaultPin } from '../utils/credentialGenerator';
import { SchoolLogo } from './SchoolLogo';
import { BulkStudentRegistration } from './BulkStudentRegistration';
import { compressImageBase64, compressPhotoForCloud } from '../utils/imageCompressor';
import { pullStudentDreamGalleryFromFirestore } from '../services/firestoreSyncService';
import {
  downloadStudentCSVTemplate,
  downloadStudentExcelTemplate,
  parseStudentData,
  detectClassFromFilename,
} from '../utils/studentBulkImport';

interface StudentManagementProps {
  canModifyStudents?: boolean;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  canModifyStudents = true,
}) => {
  const {
    schoolInfo,
    students,
    classes,
    addStudent,
    addStudentWithCloudConfirm,
    updateStudent,
    deleteStudent,
    bulkImportStudents,
    moveStudentsToClass,
    deleteStudentsByClass,
    deleteMultipleStudents,
    clearAllStudents,
    scanAndRecoverBrowserData,
    verifyAndRepairPhotoIntegrity,
    exportDatabaseBackup,
    serverSyncStatus,
    syncErrorMessage,
    cloudUser,
    cloudConnectionStatus,
    connectCloudSync,
    syncAllPhotosToCloud,
    isCloudPhotoSyncing,
    cloudPhotoSyncProgress,
    selectedClassId,
    setSelectedClassId,
    selectedSection,
    setSelectedSection,
    selectedYear,
    toggleGlobalDeviceLock,
    remoteUnlockAccount,
    regenerateStudentPins,
    pendingStudentSyncCount,
    flushPendingStudentMutations,
  } = useSchool();

  const [photoSyncBanner, setPhotoSyncBanner] = useState<string | null>(null);
  const [photoSyncBannerOk, setPhotoSyncBannerOk] = useState<boolean>(true);
  const [isSavingStudent, setIsSavingStudent] = useState<boolean>(false);
  const [isFlushingPending, setIsFlushingPending] = useState<boolean>(false);
  const [modalSaveError, setModalSaveError] = useState<string | null>(null);
  const [explicitPhotoClears, setExplicitPhotoClears] = useState<ExplicitPhotoClearFlags>({});
  const [isVerifyingIntegrity, setIsVerifyingIntegrity] = useState<boolean>(false);
  const [integrityReport, setIntegrityReport] = useState<PhotoIntegrityReport | null>(null);

  const [activeView, setActiveView] = useState<'list' | 'bulk_upload'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [classFilter, setClassFilter] = useState<string>(selectedClassId || 'all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isTemplateDropdownOpen, setIsTemplateDropdownOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const [isPrintDirectoryOpen, setIsPrintDirectoryOpen] = useState(false);
  const [isPrintCredentialsOpen, setIsPrintCredentialsOpen] = useState(false);
  const [confirmRegenStudentPins, setConfirmRegenStudentPins] = useState(false);
  const [isTogglingGlobalLock, setIsTogglingGlobalLock] = useState(false);
  const [unlockingStudentId, setUnlockingStudentId] = useState<string | null>(null);

  // Full Form state for comprehensive student & guardian dossier
  const [studentModalTab, setStudentModalTab] = useState<'student' | 'father' | 'mother' | 'address' | 'security' | 'dream_gallery'>('student');
  const [dreamDraftCareer, setDreamDraftCareer] = useState<string>(DREAM_CAREER_PRESETS[0].careerTag);
  const [dreamDraftTitle, setDreamDraftTitle] = useState<string>('');
  const [dreamDraftCaption, setDreamDraftCaption] = useState<string>('');
  const [dreamUploading, setDreamUploading] = useState<boolean>(false);
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);

  const initialFormState = {
    nameBn: '',
    nameEn: '',
    roll: 1,
    classId: selectedClassId || 'class_play',
    section: selectedSection || 'ক',
    academicYear: '২০২৬',
    avatarUrl: '',
    dob: '',
    birthRegNo: '',
    gender: 'ছাত্র' as 'ছাত্র' | 'ছাত্রী',
    bloodGroup: '',
    religion: 'ইসলাম',

    // পিতা
    fatherNameBn: '',
    fatherNameEn: '',
    fatherDob: '',
    fatherBirthRegNo: '',
    fatherNid: '',
    fatherPhone: '',
    fatherOccupation: '',
    fatherAvatarUrl: '',

    // মাতা
    motherNameBn: '',
    motherNameEn: '',
    motherDob: '',
    motherBirthRegNo: '',
    motherNid: '',
    motherPhone: '',
    motherOccupation: '',
    motherAvatarUrl: '',

    // অভিভাবক পিন (অভিভাবক পোর্টাল লগইন)
    guardianPin: '',

    // বাবা-মায়ের জোড়াছবি ও পারিবারিক পরিচয় (আইডি কার্ডের পেছনের জন্য)
    parentsCoupleAvatarUrl: '',
    familyNameBn: '',
    houseNameBn: '',
    paraNameBn: '',
    villageNameBn: '',
    wardNoBn: '',
    unionNameBn: '',
    upazilaNameBn: '',
    districtNameBn: '',

    // ঠিকানা ও স্থানীয় অভিভাবক
    presentAddress: '',
    permanentAddress: '',
    guardianName: '',
    guardianRelation: 'পিতা' as 'পিতা' | 'মাতা' | 'ভাই' | 'চাচা' | 'অন্যান্য',
    guardianPhone: '',
    guardianNid: '',
    emergencyPhone: '',

    // Backward compatibility
    fatherName: '',
    motherName: '',

    // ডিজিটাল সিকিউরিটি
    securityQrCode: '',
    idCardIssuedYear: '২০২৭',
    idCardValidUntil: '2027-12-31',
    retiredSecurityQrCodes: [] as string[],
    dreamGallery: [] as DreamGalleryPhoto[],
  };

  const [formData, setFormData] = useState(initialFormState);

  // Bulk Upload state
  const [bulkText, setBulkText] = useState('');
  const [bulkPreview, setBulkPreview] = useState<Omit<Student, 'id'>[]>([]);
  const [bulkSuccessMsg, setBulkSuccessMsg] = useState<string | null>(null);

  // Emergency Class Fix / Cleanup Modal states
  const [isFixModalOpen, setIsFixModalOpen] = useState(false);
  const [fixSourceClassId, setFixSourceClassId] = useState(selectedClassId || 'class_play');
  const [selectedFixStudentIds, setSelectedFixStudentIds] = useState<string[]>([]);
  const [targetMoveClassId, setTargetMoveClassId] = useState<string>('class_7');
  const [fixSearch, setFixSearch] = useState('');
  const [fixSuccessMsg, setFixSuccessMsg] = useState<string | null>(null);
  const [isConfirmWipeOpen, setIsConfirmWipeOpen] = useState(false);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearSuccessMsg, setClearSuccessMsg] = useState<string | null>(null);
  const [isScanningRecovery, setIsScanningRecovery] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);

  const handleRunRecovery = async () => {
    setIsScanningRecovery(true);
    setRecoveryMessage(null);
    try {
      const res = await scanAndRecoverBrowserData();
      setRecoveryMessage(res.message);
    } catch {
      setRecoveryMessage('স্ক্যান সম্পন্ন হয়েছে কিন্তু কোনো রেকর্ড পাওয়া যায়নি।');
    } finally {
      setIsScanningRecovery(false);
    }
  };

  const handleClearAllStudents = async () => {
    setIsClearing(true);
    try {
      await clearAllStudents();
      setClearSuccessMsg('সকল ডেমো শিক্ষার্থী ও রেকর্ড সম্পূর্ণ খালি করা হয়েছে। এখন নির্দ্বিধায় নতুন এক্সেল ফাইল আপলোড করুন।');
      setTimeout(() => {
        setClearSuccessMsg(null);
        setShowClearAllModal(false);
      }, 2000);
    } catch {
      alert('শিক্ষার্থী মুছে ফেলতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsClearing(false);
    }
  };

  // Handle moving selected students to another class
  const handleExecuteMove = () => {
    if (selectedFixStudentIds.length === 0) {
      alert('স্থানান্তর করার জন্য কমপক্ষে একজন শিক্ষার্থী নির্বাচন করুন।');
      return;
    }
    const targetClass = classes.find((c) => c.id === targetMoveClassId);
    const count = moveStudentsToClass(selectedFixStudentIds, targetMoveClassId);
    setFixSuccessMsg(`${toBengaliNumber(count)} জন শিক্ষার্থীকে সফলভাবে ${targetClass?.nameBn || 'নতুন শ্রেণিতে'} স্থানান্তর করা হয়েছে!`);
    setSelectedFixStudentIds([]);
    setTimeout(() => {
      setFixSuccessMsg(null);
    }, 3500);
  };

  // Handle wiping all students in a class
  const handleExecuteWipeClass = (classIdToWipe: string) => {
    const targetCls = classes.find((c) => c.id === classIdToWipe);
    const count = deleteStudentsByClass(classIdToWipe);
    setIsConfirmWipeOpen(false);
    setSelectedFixStudentIds([]);
    setFixSuccessMsg(`${targetCls?.nameBn || 'শ্রেণি'} থেকে সর্বমোট ${toBengaliNumber(count)} জন শিক্ষার্থীর ডাটা মুছে ফেলা হয়েছে। এখন আপনি পরিষ্কারভাবে নতুন ফাইল আপলোড দিতে পারেন।`);
    setTimeout(() => {
      setFixSuccessMsg(null);
    }, 4500);
  };

  // Filter and sort students sequentially by class order, section, and roll number
  const classOrderMap = new Map<string, number>();
  classes.forEach((cls, idx) => {
    classOrderMap.set(cls.id, cls.numericOrder ?? idx + 1);
  });

  const filtered = students
    .filter((s) => {
      const matchClass = classFilter === 'all' ? true : s.classId === classFilter;
      const matchSection = !selectedSection || !s.section || s.section === selectedSection;
      const matchSearch =
        !searchTerm ||
        s.nameBn.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.nameEn && s.nameEn.toLowerCase().includes(searchTerm.toLowerCase())) ||
        String(s.roll).includes(searchTerm);
      return matchClass && matchSection && matchSearch;
    })
    .sort((a, b) => {
      const orderA = classOrderMap.get(a.classId) ?? 99;
      const orderB = classOrderMap.get(b.classId) ?? 99;
      if (orderA !== orderB) return orderA - orderB;

      const secA = (a.section || '').trim();
      const secB = (b.section || '').trim();
      if (secA !== secB) return secA.localeCompare(secB, 'bn');

      const rollA = Number(a.roll);
      const rollB = Number(b.roll);
      const safeRollA = Number.isFinite(rollA) && rollA > 0 ? rollA : 999999;
      const safeRollB = Number.isFinite(rollB) && rollB > 0 ? rollB : 999999;
      if (safeRollA !== safeRollB) return safeRollA - safeRollB;

      return (a.nameBn || '').localeCompare(b.nameBn || '', 'bn');
    });

  const handleOpenAdd = () => {
    const activeClassId = classFilter !== 'all' ? classFilter : selectedClassId || 'class_play';
    const classStudents = students.filter((s) => s.classId === activeClassId);
    const nextRoll = classStudents.length > 0 ? Math.max(...classStudents.map((s) => s.roll)) + 1 : 1;
    const existingPins = new Set(
      students.map((s) => String(s.guardianPin || '').trim()).filter(Boolean)
    );
    const freshPin = generateUniquePin6(
      existingPins,
      `${activeClassId}-${nextRoll}-${Date.now()}`
    );
    setFormData({
      ...initialFormState,
      roll: nextRoll,
      classId: activeClassId,
      section: selectedSection || 'ক',
      academicYear: selectedYear || '২০২৬',
      guardianPin: freshPin,
      securityQrCode: `DLIKON-SEC-${activeClassId.toUpperCase()}-${nextRoll}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    });
    setStudentModalTab('student');
    setEditingStudent(null);
    setExplicitPhotoClears({});
    setModalSaveError(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (student: Student) => {
    setEditingStudent(student);
    const existingPins = new Set(
      students.filter((s) => s.id !== student.id).map((s) => String(s.guardianPin || '').trim()).filter(Boolean)
    );
    const resolvedPin =
      student.guardianPin && !isWeakOrDefaultPin(student.guardianPin)
        ? student.guardianPin
        : generateUniquePin6(existingPins, `${student.id}-${student.roll}`);
    setFormData({
      nameBn: student.nameBn || '',
      nameEn: student.nameEn || '',
      roll: student.roll || 1,
      classId: student.classId,
      section: student.section || 'ক',
      academicYear: student.academicYear || '২০২৬',
      avatarUrl: student.avatarUrl || '',
      dob: student.dob || '',
      birthRegNo: student.birthRegNo || '',
      gender: student.gender || 'ছাত্র',
      bloodGroup: student.bloodGroup || '',
      religion: student.religion || 'ইসলাম',

      // পিতা
      fatherNameBn: student.fatherNameBn || student.fatherName || '',
      fatherNameEn: student.fatherNameEn || '',
      fatherDob: student.fatherDob || '',
      fatherBirthRegNo: student.fatherBirthRegNo || '',
      fatherNid: student.fatherNid || '',
      fatherPhone: student.fatherPhone || student.guardianPhone || '',
      fatherOccupation: student.fatherOccupation || '',
      fatherAvatarUrl: student.fatherAvatarUrl || '',

      // মাতা
      motherNameBn: student.motherNameBn || student.motherName || '',
      motherNameEn: student.motherNameEn || '',
      motherDob: student.motherDob || '',
      motherBirthRegNo: student.motherBirthRegNo || '',
      motherNid: student.motherNid || '',
      motherPhone: student.motherPhone || '',
      motherOccupation: student.motherOccupation || '',
      motherAvatarUrl: student.motherAvatarUrl || '',

      // অভিভাবক পিন
      guardianPin: resolvedPin,

      // বাবা-মায়ের জোড়াছবি ও পারিবারিক ঠিকানা
      parentsCoupleAvatarUrl: student.parentsCoupleAvatarUrl || '',
      familyNameBn: student.familyNameBn || '',
      houseNameBn: student.houseNameBn || '',
      paraNameBn: student.paraNameBn || '',
      villageNameBn: student.villageNameBn || '',
      wardNoBn: student.wardNoBn || '',
      unionNameBn: student.unionNameBn || '',
      upazilaNameBn: student.upazilaNameBn || '',
      districtNameBn: student.districtNameBn || '',

      // ঠিকানা ও অভিভাবক
      presentAddress: student.presentAddress || '',
      permanentAddress: student.permanentAddress || '',
      guardianName: student.guardianName || student.fatherNameBn || student.fatherName || '',
      guardianRelation: student.guardianRelation || 'পিতা',
      guardianPhone: student.guardianPhone || student.fatherPhone || '',
      guardianNid: student.guardianNid || student.fatherNid || '',
      emergencyPhone: student.emergencyPhone || student.guardianPhone || '',

      // Backward compatibility
      fatherName: student.fatherName || student.fatherNameBn || '',
      motherName: student.motherName || student.motherNameBn || '',

      // সিকিউরিটি কোড ও কার্ড মেয়াদ
      securityQrCode: student.securityQrCode || `DLIKON-SEC-${student.classId.toUpperCase()}-${student.roll}-${student.id.slice(-4).toUpperCase()}`,
      idCardIssuedYear: student.idCardIssuedYear || student.academicYear || '২০২৬',
      idCardValidUntil: computeIdCardExpiryIso(
        student.idCardIssuedYear || student.academicYear || '২০২৬',
        student.idCardValidUntil
      ),
      retiredSecurityQrCodes: Array.isArray(student.retiredSecurityQrCodes)
        ? student.retiredSecurityQrCodes
        : [],
      dreamGallery: student.dreamGallery || [],
    });
    setDreamDraftCareer(student.futurePlan?.dreamCareer || DREAM_CAREER_PRESETS[0].careerTag);
    setDreamDraftTitle('');
    setDreamDraftCaption('');
    setStudentModalTab('student');
    setExplicitPhotoClears({});
    setModalSaveError(null);
    setIsAddModalOpen(true);

    if (cloudUser?.emailVerified && student.id) {
      pullStudentDreamGalleryFromFirestore(student.id, cloudUser)
        .then((cloudPhotos) => {
          if (cloudPhotos.length > 0) {
            setFormData((prev) => {
              const merged = new Map<string, DreamGalleryPhoto>();
              for (const p of [...cloudPhotos, ...prev.dreamGallery]) {
                if (p?.id && !merged.has(p.id)) merged.set(p.id, p);
              }
              return { ...prev, dreamGallery: Array.from(merged.values()) };
            });
          }
        })
        .catch(() => {});
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nameBn.trim()) {
      alert('শিক্ষার্থীর নাম (বাংলায়) আবশ্যক');
      return;
    }

    setIsSavingStudent(true);
    setModalSaveError(null);

    try {
      // Auto-compress student & parent photos so they fit reliably in Firestore (< 150KB)
      let finalAvatar = formData.avatarUrl;
      if (finalAvatar && finalAvatar.length > 18000) {
        finalAvatar = await compressPhotoForCloud(finalAvatar, 240, 300, 0.74, 150000);
      }

      let finalFatherAvatar = formData.fatherAvatarUrl;
      if (finalFatherAvatar && finalFatherAvatar.length > 18000) {
        finalFatherAvatar = await compressPhotoForCloud(finalFatherAvatar, 240, 300, 0.74, 150000);
      }

      let finalMotherAvatar = formData.motherAvatarUrl;
      if (finalMotherAvatar && finalMotherAvatar.length > 18000) {
        finalMotherAvatar = await compressPhotoForCloud(finalMotherAvatar, 240, 300, 0.74, 150000);
      }

      let finalCoupleAvatar = formData.parentsCoupleAvatarUrl;
      if (finalCoupleAvatar && finalCoupleAvatar.length > 18000) {
        finalCoupleAvatar = await compressPhotoForCloud(finalCoupleAvatar, 440, 320, 0.76, 150000);
      }

      const finalDreamGallery: DreamGalleryPhoto[] = [];
      for (const item of formData.dreamGallery || []) {
        if (!item?.imageUrl) continue;
        const compUrl =
          item.imageUrl.length > 150000
            ? await compressPhotoForCloud(item.imageUrl, 560, 560, 0.72, 150000)
            : item.imageUrl;
        finalDreamGallery.push({ ...item, imageUrl: compUrl });
      }

      // Keep legacy fatherName and motherName synchronized
      const syncFather = formData.fatherNameBn || formData.fatherName || '';
      const syncMother = formData.motherNameBn || formData.motherName || '';
      const syncGuardianPhone = formData.guardianPhone || formData.fatherPhone || formData.motherPhone || '';
      const structuredAddrParts = [
        formData.houseNameBn?.trim(),
        formData.paraNameBn?.trim(),
        formData.villageNameBn?.trim(),
        formData.wardNoBn?.trim() ? `ওয়ার্ড-${formData.wardNoBn.trim()}` : '',
        formData.unionNameBn?.trim(),
        formData.upazilaNameBn?.trim(),
        formData.districtNameBn?.trim(),
      ].filter(Boolean);
      const syncPresentAddress = formData.presentAddress.trim() || structuredAddrParts.join(', ');

      const photosChanged = editingStudent
        ? (finalAvatar || '') !== (editingStudent.avatarUrl || '') ||
          (finalFatherAvatar || '') !== (editingStudent.fatherAvatarUrl || '') ||
          (finalMotherAvatar || '') !== (editingStudent.motherAvatarUrl || '') ||
          (finalCoupleAvatar || '') !== (editingStudent.parentsCoupleAvatarUrl || '')
        : Boolean(finalAvatar || finalFatherAvatar || finalMotherAvatar || finalCoupleAvatar);

      const prevDreamList = editingStudent?.dreamGallery || [];
      const dreamGalleryChanged = editingStudent
        ? prevDreamList.map((p) => `${p.id}:${p.imageUrl?.length || 0}`).join('|') !==
          finalDreamGallery.map((p) => `${p.id}:${p.imageUrl?.length || 0}`).join('|')
        : finalDreamGallery.length > 0;
      const explicitDreamGalleryClear = Boolean(editingStudent && prevDreamList.length > 0 && finalDreamGallery.length === 0);

      const payload = {
        ...formData,
        avatarUrl: finalAvatar,
        fatherAvatarUrl: finalFatherAvatar,
        motherAvatarUrl: finalMotherAvatar,
        parentsCoupleAvatarUrl: finalCoupleAvatar,
        dreamGallery: finalDreamGallery,
        presentAddress: syncPresentAddress,
        photoUpdatedAt: photosChanged
          ? new Date().toISOString()
          : editingStudent?.photoUpdatedAt,
        fatherName: syncFather,
        fatherNameBn: syncFather,
        motherName: syncMother,
        motherNameBn: syncMother,
        guardianPhone: syncGuardianPhone,
      };

      const hasExplicitClear = Boolean(
        explicitPhotoClears.avatarUrl ||
          explicitPhotoClears.fatherAvatarUrl ||
          explicitPhotoClears.motherAvatarUrl ||
          explicitPhotoClears.parentsCoupleAvatarUrl
      );

      if (editingStudent) {
        const savedOk = await updateStudent(
          {
            ...editingStudent,
            ...payload,
          },
          hasExplicitClear || explicitDreamGalleryClear
            ? {
                ...(hasExplicitClear ? { explicitPhotoClear: explicitPhotoClears } : {}),
                ...(explicitDreamGalleryClear ? { explicitDreamGalleryClear: true } : {}),
              }
            : undefined
        );

        if (!savedOk) {
          const errMsg = `⚠ "${formData.nameBn}"-এর পরিবর্তন এই ডিভাইসে নিরাপদে সংরক্ষিত আছে (রিসেট হবে না), তবে এখনো ক্লাউডে/সার্ভারে সিঙ্ক হয়নি। ${syncErrorMessage || 'ইন্টারনেট বা Firebase কোটা যাচাই করে "এখনই ক্লাউডে সিঙ্ক করুন" বাটনে ক্লিক করুন।'}`;
          setPhotoSyncBannerOk(false);
          setPhotoSyncBanner(errMsg);
          setModalSaveError(errMsg);
          return;
        }
      } else {
        const res = await addStudentWithCloudConfirm(payload);
        if (!res.ok) {
          const errMsg = `⚠ "${formData.nameBn}"-এর ভর্তি এই ডিভাইসে নিরাপদে রাখা হয়েছে (রিসেট হবে না), তবে ক্লাউডে/সার্ভারে স্থায়ী সিঙ্ক হয়নি। ${res.error || 'ইন্টারনেট বা কোটা যাচাই করে পুনরায় চেষ্টা করুন।'}`;
          setPhotoSyncBannerOk(false);
          setPhotoSyncBanner(errMsg);
          setModalSaveError(errMsg);
          return;
        }
        if (res.cloudSaved) {
          setPhotoSyncBannerOk(true);
          setPhotoSyncBanner(
            `✓ "${formData.nameBn}" (রোল ${toBengaliNumber(formData.roll)}) সফলভাবে ভর্তি হয়েছে ও ফায়ারবেজ ক্লাউডে স্থায়ীভাবে সংরক্ষিত হয়েছে।`
          );
          setTimeout(() => setPhotoSyncBanner(null), 6000);
        } else if (res.serverSaved) {
          setPhotoSyncBannerOk(true);
          setPhotoSyncBanner(
            `✓ "${formData.nameBn}" (রোল ${toBengaliNumber(formData.roll)}) সার্ভারে সংরক্ষিত হয়েছে।`
          );
          setTimeout(() => setPhotoSyncBanner(null), 5000);
        } else if (res.error) {
          setPhotoSyncBannerOk(false);
          setPhotoSyncBanner(`⚠ "${formData.nameBn}" — ${res.error}`);
          setTimeout(() => setPhotoSyncBanner(null), 8000);
        }
      }

      if (editingStudent && (photosChanged || dreamGalleryChanged)) {
        setPhotoSyncBannerOk(true);
        setPhotoSyncBanner(
          cloudUser?.emailVerified
            ? `✓ "${formData.nameBn}"-এর প্রোফাইল ও AI ছবি ফায়ারবেজ ক্লাউডে সংরক্ষিত হয়েছে।`
            : `✓ "${formData.nameBn}"-এর ছবি সার্ভারে সংরক্ষিত হয়েছে (অন্য ফোনে দেখাতে অনুমোদিত Gmail দিয়ে ক্লাউড সংযুক্ত করুন)।`
        );
        setTimeout(() => setPhotoSyncBanner(null), 6000);
      }

      setExplicitPhotoClears({});
      setIsAddModalOpen(false);
    } finally {
      setIsSavingStudent(false);
    }
  };

  // Parse bulk text (CSV / TSV)
  const handleParseBulk = (text: string) => {
    setBulkText(text);
    if (!text.trim()) {
      setBulkPreview([]);
      return;
    }

    const lines = text.trim().split('\n');
    const parsed: Omit<Student, 'id'>[] = [];

    lines.forEach((line) => {
      // Remove commas or tabs
      const delimiter = line.includes('\t') ? '\t' : ',';
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^["']|["']$/g, ''));
      if (cols.length >= 2) {
        // Roll, NameBn, NameEn, Section, Phone, Father, Mother, Blood
        const rollNum = parseInt(cols[0], 10) || parsed.length + 1;
        const nameBn = cols[1];
        const nameEn = cols[2] || '';
        const section = cols[3] || selectedSection || 'ক';
        const phone = cols[4] || '';
        const father = cols[5] || '';
        const mother = cols[6] || '';
        const blood = cols[7] || '';

        if (nameBn) {
          parsed.push({
            roll: rollNum,
            nameBn,
            nameEn,
            classId: selectedClassId,
            section,
            academicYear: '২০২৬',
            guardianPhone: phone,
            fatherName: father,
            motherName: mother,
            bloodGroup: blood,
            gender: 'ছাত্র',
          });
        }
      }
    });

    setBulkPreview(parsed);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const detected = detectClassFromFilename(file.name, classes);
    const targetCls = detected?.classId || selectedClassId;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = (evt.target?.result as string) || '';
      const parsedRows = parseStudentData(
        content,
        targetCls,
        selectedSection || 'ক',
        selectedYear,
        classes,
        { fileName: file.name }
      );
      const studentsData: Omit<Student, 'id'>[] = parsedRows.map((r) => ({
        roll: r.roll,
        nameBn: r.nameBn,
        nameEn: r.nameEn || '',
        classId: r.classId,
        section: r.section || selectedSection || 'ক',
        gender: r.gender,
        guardianPhone: r.guardianPhone || '',
        fatherName: r.fatherName || '',
        motherName: r.motherName || '',
        bloodGroup: r.bloodGroup || '',
        academicYear: r.academicYear || selectedYear,
      }));
      setBulkPreview(studentsData);
    };
    reader.readAsText(file);
  };

  const handleExecuteBulkImport = () => {
    if (bulkPreview.length === 0) return;
    const count = bulkImportStudents(bulkPreview);
    setBulkSuccessMsg(`${toBengaliNumber(count)} জন শিক্ষার্থীর তথ্য সফলভাবে ডাটাবেসে আপলোড করা হয়েছে!`);
    setTimeout(() => {
      setBulkSuccessMsg(null);
      setIsBulkModalOpen(false);
      setBulkText('');
      setBulkPreview([]);
    }, 1800);
  };

  const loadSampleBulkData = () => {
    const sample = `১,আহমেদ হাসান,Ahmed Hasan,ক,০১৭০০-১২২৩৩৪,মোঃ শহীদুল ইসলাম,সুলতানা বেগম,A+
২,ফারহানা আক্তার,Farhana Akter,ক,০১৮১১-২২৩৩৪৪,মোঃ দেলোয়ার হোসেন,রোকেয়া খাতুন,O+
৩,সাকিব আল মামুন,Sakib Al Mamun,ক,০১৯২২-৩৩৪৪৫৫,মোঃ আব্দুল গফুর,শিরীন আক্তার,B+
৪,তাসনিয়া রহমান,Tasnia Rahman,ক,০১৩৩৩-৪৫৫৫৬৬,মোঃ হাবিবুর রহমান,নাসিমা বেগম,AB+
৫,তাহমিদ ইসলাম,Tahmid Islam,ক,০১৭৪৪-৫৫৬৬৭৭,মোঃ জিয়াউল হক,পারভীন আক্তার,O+`;
    handleParseBulk(sample);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const currentClassName =
      classFilter === 'all'
        ? 'সকল শ্রেণির শিক্ষার্থী'
        : classes.find((c) => c.id === classFilter)?.nameBn || 'শিক্ষার্থী';

    const todayStr = new Date().toISOString().split('T')[0];

    const dataRows: (string | number)[][] = [
      ['ডি-লিকন মডেল একাডেমী'],
      [`শিক্ষার্থী তথ্য তালিকা ও রেজিস্টার: ${currentClassName}`],
      [
        `শিক্ষাবর্ষ: ${selectedYear || '২০২৬'} | শাখা: ${selectedSection || 'সকল শাখা'} | মোট শিক্ষার্থী: ${filtered.length} জন | ডাউনলোড তারিখ: ${todayStr}`,
      ],
      [''],
      [
        'ক্রমিক',
        'রোল',
        'শিক্ষার্থীর নাম (বাংলা)',
        'শিক্ষার্থীর নাম (ইংরেজি)',
        'শ্রেণি',
        'শাখা',
        'লিঙ্গ',
        'রক্তের গ্রুপ',
        'অভিভাবক মোবাইল',
        'পিতার নাম',
        'মাতার নাম',
        'শিক্ষাবর্ষ',
      ],
    ];

    filtered.forEach((s, idx) => {
      const clsName = classes.find((c) => c.id === s.classId)?.nameBn || s.classId;
      dataRows.push([
        idx + 1,
        s.roll,
        s.nameBn,
        s.nameEn || '',
        clsName,
        s.section || 'ক',
        s.gender || 'ছাত্র',
        s.bloodGroup || '',
        s.guardianPhone || '',
        s.fatherName || '',
        s.motherName || '',
        s.academicYear || selectedYear || '২০২৬',
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(dataRows);
    ws['!cols'] = [
      { wch: 8 },  // ক্রমিক
      { wch: 8 },  // রোল
      { wch: 25 }, // নাম (বাংলা)
      { wch: 22 }, // নাম (ইংরেজি)
      { wch: 14 }, // শ্রেণি
      { wch: 8 },  // শাখা
      { wch: 10 }, // লিঙ্গ
      { wch: 12 }, // রক্তের গ্রুপ
      { wch: 18 }, // অভিভাবক ফোন
      { wch: 22 }, // পিতার নাম
      { wch: 22 }, // মাতার নাম
      { wch: 12 }, // শিক্ষাবর্ষ
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'শিক্ষার্থী_তালিকা');

    const cleanClassName = currentClassName.replace(/[\s\/\\]+/g, '_');
    const fileName = `student_list_${cleanClassName}_${todayStr}.xlsx`;
    XLSX.writeFile(wb, fileName);
    setIsExportDropdownOpen(false);
  };

  const handleExportCSV = () => {
    let csv = `রোল,নাম (বাংলা),নাম (ইংরেজি),শ্রেণি,শাখা,পিতার নাম,মাতার নাম,অভিভাবক ফোন,রক্তের গ্রুপ\n`;
    filtered.forEach((s) => {
      const cls = classes.find((c) => c.id === s.classId)?.nameBn || s.classId;
      csv += `${s.roll},"${s.nameBn}","${s.nameEn || ''}","${cls}","${s.section || ''}","${s.fatherName || ''}","${s.motherName || ''}","${s.guardianPhone || ''}","${s.bloodGroup || ''}"\n`;
    });

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const currentClassName =
      classFilter === 'all'
        ? 'all_classes'
        : classes.find((c) => c.id === classFilter)?.nameBn || classFilter;
    link.download = `students_list_${currentClassName.replace(/\s+/g, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setIsExportDropdownOpen(false);
  };

  const currentClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const studentsWithPhotoCount = students.filter((s) => Boolean(s.avatarUrl)).length;
  const isCloudReady = Boolean(cloudUser?.emailVerified) && cloudConnectionStatus === 'connected';

  return (
    <div className="space-y-6">
      {/* Photo Persistence & Cloud Backup Strip */}
      <div
        className={`rounded-xl border p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 ${
          syncErrorMessage || (serverSyncStatus === 'error' && !isCloudReady) || (photoSyncBanner && !photoSyncBannerOk)
            ? 'bg-rose-50 border-rose-300 text-rose-900'
            : cloudUser
            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5 text-xs">
          <Cloud className={`w-5 h-5 shrink-0 mt-0.5 sm:mt-0 ${cloudUser ? 'text-emerald-600' : 'text-amber-600'}`} />
          <div>
            <div className="font-bold flex flex-wrap items-center gap-2">
              <span>
                মোট {toBengaliNumber(students.length)} জন শিক্ষার্থী · ছবি সংরক্ষিত:{' '}
                {toBengaliNumber(studentsWithPhotoCount)} জন
              </span>
              <span className="px-2 py-0.5 rounded bg-white/80 border border-current/20 text-[11px]">
                {serverSyncStatus === 'synced'
                  ? 'সার্ভার সিঙ্ক ✓'
                  : isCloudReady
                  ? 'ক্লাউড সিঙ্ক ✓'
                  : serverSyncStatus === 'syncing'
                  ? 'সার্ভারে সেভ হচ্ছে...'
                  : 'সিঙ্ক বিচ্ছিন্ন'}
              </span>
            </div>
            <p className="text-[11px] opacity-85 mt-0.5">
              {syncErrorMessage
                ? syncErrorMessage
                : photoSyncBanner
                ? photoSyncBanner
                : cloudUser
                ? `গুগল ক্লাউড (${cloudUser.email}) সক্রিয় — ছবি ও তথ্য সার্ভার ও ক্লাউডে স্থায়ীভাবে সংরক্ষিত হয়।`
                : 'ছবি ও তথ্য স্থায়ীভাবে সিঙ্ক রাখতে "ক্লাউডে স্থায়ী সেভ" বাটনে ক্লিক করে গুগল দিয়ে সাইন ইন রাখুন এবং কাজ শেষে JSON ব্যাকআপ ডাউনলোড করুন।'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isCloudPhotoSyncing}
            onClick={async () => {
              if (!cloudUser) {
                const ok = await connectCloudSync();
                if (!ok) return;
              }
              const res = await syncAllPhotosToCloud();
              setPhotoSyncBannerOk(res.ok);
              setPhotoSyncBanner(res.message);
              setTimeout(() => setPhotoSyncBanner(null), 6000);
            }}
            className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60 ${
              cloudUser
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isCloudPhotoSyncing ? 'animate-spin' : ''}`} />
            {isCloudPhotoSyncing && cloudPhotoSyncProgress
              ? `ক্লাউডে সেভ হচ্ছে (${toBengaliNumber(cloudPhotoSyncProgress.done)}/${toBengaliNumber(cloudPhotoSyncProgress.total)})`
              : cloudUser
              ? 'সব ছবি ক্লাউডে সিঙ্ক করুন'
              : 'ক্লাউডে স্থায়ী সেভ (Google)'}
          </button>

          <button
            type="button"
            disabled={isVerifyingIntegrity}
            onClick={async () => {
              setIsVerifyingIntegrity(true);
              try {
                const rep = await verifyAndRepairPhotoIntegrity();
                setIntegrityReport(rep);
                setPhotoSyncBannerOk(true);
                setPhotoSyncBanner(rep.message);
              } finally {
                setIsVerifyingIntegrity(false);
              }
            }}
            className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-indigo-50 text-indigo-900 border border-indigo-300 shadow-2xs transition cursor-pointer disabled:opacity-60"
            title="প্লে থেকে দশম শ্রেণি পর্যন্ত সকল শিক্ষার্থীর প্রোফাইল ছবির ডাটাবেস ও রিলেশনশিপ যাচাই করুন"
          >
            <ShieldCheck className={`w-3.5 h-3.5 mr-1 text-indigo-600 ${isVerifyingIntegrity ? 'animate-pulse' : ''}`} />
            {isVerifyingIntegrity ? 'যাচাই হচ্ছে...' : 'ছবি সম্পর্ক যাচাই (১ম–১০ম)'}
          </button>

          <button
            type="button"
            onClick={exportDatabaseBackup}
            className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 shadow-2xs transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
            ব্যাকআপ ডাউনলোড
          </button>
        </div>
      </div>

      {/* Durable Unsynced Student Changes Safeguard Banner (only shown when pending > 0) */}
      {pendingStudentSyncCount > 0 && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <div className="font-bold">
                {toBengaliNumber(pendingStudentSyncCount)} টি শিক্ষার্থীর পরিবর্তন এখনো ক্লাউডে সিঙ্ক হয়নি — তবে এই ডিভাইসে নিরাপদে সংরক্ষিত আছে
              </div>
              <p className="text-[11px] text-amber-900 mt-0.5">
                পেইজ রিফ্রেশ করলেও এই তথ্য রিসেট হবে না। অন্য ডিভাইস ও অভিভাবক ড্যাশবোর্ডে পৌঁছাতে ইন্টারনেট/কোটা সচল হলে সিঙ্ক করুন অথবা JSON ব্যাকআপ রেখে দিন।
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isFlushingPending}
              onClick={async () => {
                setIsFlushingPending(true);
                try {
                  const res = await flushPendingStudentMutations();
                  if (res.ok) {
                    setPhotoSyncBannerOk(true);
                    setPhotoSyncBanner(
                      res.syncedCount > 0
                        ? `✓ ${toBengaliNumber(res.syncedCount)} টি অপেক্ষমাণ পরিবর্তন সফলভাবে ক্লাউড ও সার্ভারে সিঙ্ক হয়েছে।`
                        : '✓ সকল শিক্ষার্থীর পরিবর্তন ক্লাউড ও সার্ভারে সুরক্ষিত আছে।'
                    );
                    setTimeout(() => setPhotoSyncBanner(null), 6000);
                  } else {
                    setPhotoSyncBannerOk(false);
                    setPhotoSyncBanner(
                      `⚠ সিঙ্ক সম্পন্ন হয়নি (তথ্য এই ডিভাইসে নিরাপদ আছে): ${res.error || 'ইন্টারনেট বা Firebase কোটা যাচাই করে আবার চেষ্টা করুন।'}`
                    );
                  }
                } finally {
                  setIsFlushingPending(false);
                }
              }}
              className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFlushingPending ? 'animate-spin' : ''}`} />
              {isFlushingPending ? 'সিঙ্ক হচ্ছে...' : 'এখনই ক্লাউডে সিঙ্ক করুন'}
            </button>
            <button
              type="button"
              onClick={exportDatabaseBackup}
              className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-amber-100 text-amber-950 border border-amber-400 shadow-2xs transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 mr-1 text-amber-700" />
              ব্যাকআপ ডাউনলোড
            </button>
          </div>
        </div>
      )}

      {/* Inline Relational Photo Integrity Report (Play..Class 8) */}
      {integrityReport && (
        <div className="rounded-xl border border-indigo-200 bg-white p-3.5 shadow-xs space-y-3 animate-in fade-in-50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{integrityReport.message}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold">
                রিলেশনাল রেজিস্ট্রি: {toBengaliNumber(integrityReport.totalRegistryEntries)} জন
              </span>
              {integrityReport.repairedCount > 0 && (
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
                  পুনরুদ্ধার: {toBengaliNumber(integrityReport.repairedCount)}টি
                </span>
              )}
              <button
                type="button"
                onClick={() => setIntegrityReport(null)}
                className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
                title="রিপোর্ট বন্ধ করুন"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
            {integrityReport.perClass.map((clsStat) => {
              const allHavePhotos =
                clsStat.totalStudents > 0 && clsStat.withStudentPhoto === clsStat.totalStudents;
              return (
                <div
                  key={clsStat.classId}
                  className={`rounded-lg border p-2 text-center text-[11px] ${
                    allHavePhotos
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : clsStat.withStudentPhoto > 0
                      ? 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold truncate">{clsStat.classNameBn}</div>
                  <div className="font-mono font-extrabold text-xs mt-0.5">
                    {toBengaliNumber(clsStat.withStudentPhoto)}/{toBengaliNumber(clsStat.totalStudents)}
                  </div>
                  <div className="text-[10px] opacity-75">
                    পিতা {toBengaliNumber(clsStat.withFatherPhoto)} · মাতা {toBengaliNumber(clsStat.withMotherPhoto)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!canModifyStudents && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 flex items-center gap-3 text-xs text-slate-700">
          <ShieldCheck className="w-5 h-5 text-indigo-700 shrink-0" />
          <div>
            <strong className="text-slate-900">নিরাপদ দর্শন মোড (Read-Only):</strong> নতুন শিক্ষার্থী যুক্ত করা, বাল্ক আপলোড, তথ্য পরিবর্তন বা ডিলিট করার ক্ষমতা শুধুমাত্র ডেভেলপারের জন্য সংরক্ষিত। আপনি এখান থেকে সকল শিক্ষার্থীর ছবি, প্রোফাইল ও তথ্য নিশ্চিন্তে দেখতে ও প্রিন্ট করতে পারবেন।
          </div>
        </div>
      )}

      {/* Control bar */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 mb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 font-serif flex items-center">
              <Users className="w-5 h-5 mr-2 text-indigo-600" />
              {canModifyStudents
                ? 'সকল শ্রেণির শিক্ষার্থী তথ্য ও সিএসভি বাল্ক রেজিস্ট্রেশন'
                : 'সকল শ্রেণির শিক্ষার্থী ডিরেক্টরি (দর্শন মোড)'}
            </h2>
            <p className="text-xs text-slate-500">
              {canModifyStudents
                ? 'শিক্ষার্থীদের তথ্য পরিচালনা, নতুন ভর্তি এবং সিএসভি বা এক্সেল টেমপ্লেট দিয়ে একসাথে সম্পূর্ণ শ্রেণির তথ্য আপলোড করুন।'
                : 'শ্রেণি ও শাখা অনুযায়ী সকল শিক্ষার্থীর প্রোফাইল, ছবি এবং পোর্টাল আইডি পরিদর্শন করুন।'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Template Download Dropdown (Developer Only) */}
            {canModifyStudents && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsTemplateDropdownOpen(!isTemplateDropdownOpen)}
                className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 shadow-2xs transition"
                title="রেজিস্ট্রেশনের জন্য প্রস্তুতকৃত স্ট্যান্ডার্ড সিএসভি বা এক্সেল টেমপ্লেট ডাউনলোড করুন"
              >
                <Download className="w-3.5 h-3.5 mr-1 text-emerald-700" />
                টেমপ্লেট ডাউনলোড
              </button>

              {isTemplateDropdownOpen && (
                <div
                  className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30 animate-in fade-in-50"
                  onClick={() => setIsTemplateDropdownOpen(false)}
                >
                  <div className="px-3 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    রেজিস্ট্রেশন টেমপ্লেট ফাইল
                  </div>
                  <button
                    onClick={() =>
                      downloadStudentCSVTemplate(
                        true,
                        currentClass?.nameBn || 'চতুর্থ শ্রেণি',
                        selectedSection || 'ক',
                        selectedYear
                      )
                    }
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-indigo-600" />
                    নমুনাসহ সিএসভি (.csv)
                  </button>
                  <button
                    onClick={() =>
                      downloadStudentCSVTemplate(
                        false,
                        currentClass?.nameBn || 'চতুর্থ শ্রেণি',
                        selectedSection || 'ক',
                        selectedYear
                      )
                    }
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-slate-500" />
                    খালি সিএসভি টেমপ্লেট (.csv)
                  </button>
                  <button
                    onClick={() =>
                      downloadStudentExcelTemplate(
                        true,
                        currentClass?.nameBn || 'চতুর্থ শ্রেণি',
                        selectedSection || 'ক',
                        selectedYear
                      )
                    }
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 flex items-center"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 mr-2 text-emerald-600" />
                    এক্সেল টেমপ্লেট (.xlsx)
                  </button>
                </div>
              )}
            </div>
            )}

            {/* Export to PDF / Excel Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 shadow-2xs transition cursor-pointer"
                title="শিক্ষার্থীদের ডাটা PDF অথবা Excel ফাইলে ডাউনলোড করুন"
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-700" />
                Export to PDF/Excel
                <ChevronDown className="w-3 h-3 ml-1 text-emerald-700" />
              </button>

              {isExportDropdownOpen && (
                <div
                  className="absolute right-0 mt-1 w-64 bg-white border border-slate-200 rounded-xl shadow-xl z-30 py-1 overflow-hidden"
                  onMouseLeave={() => setIsExportDropdownOpen(false)}
                >
                  <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    শিক্ষার্থী ডাটা এক্সপোর্ট ফরম্যাট
                  </div>
                  <button
                    onClick={handleExportExcel}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-950 flex items-center transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 mr-2.5 text-emerald-600 flex-shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">এক্সেল ফাইল (.xlsx)</div>
                      <div className="text-[10px] text-slate-500 font-normal">সম্পূর্ণ তথ্যসহ স্প্রেডশিট ডাউনলোড</div>
                    </div>
                  </button>
                  <button
                    onClick={() => {
                      setIsExportDropdownOpen(false);
                      setIsPrintDirectoryOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-950 flex items-center transition cursor-pointer"
                  >
                    <FileText className="w-4 h-4 mr-2.5 text-rose-600 flex-shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">পিডিএফ / প্রিন্ট শিট (.pdf)</div>
                      <div className="text-[10px] text-slate-500 font-normal">অফিসিয়াল A4 সাইজ রেজিস্টার ও ডিরেক্টরি</div>
                    </div>
                  </button>
                  <button
                    onClick={handleExportCSV}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 flex items-center transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 mr-2.5 text-slate-500 flex-shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">সিএসভি ফাইল (.csv)</div>
                      <div className="text-[10px] text-slate-500 font-normal">কমা-সেপারেটেড ফাইল ডাউনলোড</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {canModifyStudents && students.length > 0 && (
              <button
                type="button"
                onClick={() => setShowClearAllModal(true)}
                className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 shadow-2xs transition cursor-pointer"
                title="সকল ডেমো বা পরীক্ষামূলক শিক্ষার্থী মুছে ডেটাবেস সম্পূর্ণ খালি করুন"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1 text-rose-600" />
                সকল শিক্ষার্থী মুছুন (ডাটাবেস খালি)
              </button>
            )}

            {canModifyStudents && (
              <button
                onClick={() => {
                  setFixSourceClassId(selectedClassId || 'class_play');
                  setSelectedFixStudentIds([]);
                  setFixSuccessMsg(null);
                  setIsFixModalOpen(true);
                }}
                className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 shadow-2xs transition cursor-pointer"
                title="অন্য শ্রেণির শিক্ষার্থী এই ক্লাসে ঢুকে গেলে দ্রুত সঠিক ক্লাসে স্থানান্তর করুন"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 mr-1 text-rose-600" />
                শ্রেণি পুনর্বিন্যাস ও ফিক্স
              </button>
            )}

            {canModifyStudents && (
              <button
                onClick={() => setActiveView('bulk_upload')}
                className={`inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-bold transition shadow-xs ${
                  activeView === 'bulk_upload'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                }`}
              >
                <Upload className="w-3.5 h-3.5 mr-1" />
                বাল্ক সিএসভি আপলোড
              </button>
            )}

            {canModifyStudents && (
              <button
                onClick={handleOpenAdd}
                className="inline-flex items-center px-4 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 mr-1" />
                নতুন শিক্ষার্থী যুক্ত করুন
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsPrintCredentialsOpen(true)}
              className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#0F1E3D] hover:bg-[#172C57] text-white shadow-xs transition cursor-pointer"
              title="সকল শিক্ষার্থীর স্বতন্ত্র পোর্টাল আইডি ও ৬-ডিজিট পাসওয়ার্ড প্রিন্ট শিট"
            >
              <KeyRound className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
              আইডি ও পাসওয়ার্ড শিট প্রিন্ট
            </button>

            {canModifyStudents && (!confirmRegenStudentPins ? (
              <button
                type="button"
                onClick={() => setConfirmRegenStudentPins(true)}
                className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 shadow-2xs transition cursor-pointer"
                title="নির্বাচিত শ্রেণির শিক্ষার্থীদের জন্য নতুন ৬-ডিজিট পিন জেনারেট করুন"
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1 text-indigo-700" />
                নতুন পিন জেনারেট
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-xs">
                <span className="font-bold text-amber-950">
                  {classFilter === 'all'
                    ? 'সকল শিক্ষার্থীর পিন বদলাবেন?'
                    : `${classes.find((c) => c.id === classFilter)?.nameBn || 'শ্রেণির'} পিন বদলাবেন?`}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmRegenStudentPins(false);
                    await regenerateStudentPins({ classId: classFilter });
                    setPhotoSyncBannerOk(true);
                    setPhotoSyncBanner(
                      '✓ নির্বাচিত শিক্ষার্থীদের জন্য নতুন স্বতন্ত্র ৬-ডিজিট পাসওয়ার্ড/পিন জেনারেট হয়েছে।'
                    );
                    setTimeout(() => setPhotoSyncBanner(null), 5000);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-bold cursor-pointer"
                >
                  হ্যাঁ
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRegenStudentPins(false)}
                  className="px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                >
                  না
                </button>
              </div>
            ))}

            {canModifyStudents && (
              <button
                type="button"
                disabled={isTogglingGlobalLock}
                onClick={async () => {
                  setIsTogglingGlobalLock(true);
                  try {
                    const nextState = await toggleGlobalDeviceLock(
                      !(schoolInfo.alwaysLockDevices !== false)
                    );
                    setPhotoSyncBannerOk(true);
                    setPhotoSyncBanner(
                      nextState
                        ? '✓ সকল শিক্ষার্থী ও স্টাফের স্মার্টফোনে স্থায়ী ড্যাশবোর্ড লক চালু করা হয়েছে।'
                        : 'সাময়িক আনলক মোড ("স্টে") চালু হয়েছে — ডিভাইসগুলো অস্থায়ীভাবে আনলক হবে।'
                    );
                    setTimeout(() => setPhotoSyncBanner(null), 5000);
                  } finally {
                    setIsTogglingGlobalLock(false);
                  }
                }}
                className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border shadow-2xs transition cursor-pointer disabled:opacity-60 ${
                  schoolInfo.alwaysLockDevices !== false
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-100 text-amber-950 hover:bg-amber-200'
                }`}
                title="সকল স্মার্টফোন ড্যাশবোর্ড লক নীতি পরিবর্তন করুন"
              >
                {schoolInfo.alwaysLockDevices !== false ? (
                  <>
                    <Lock className="w-3.5 h-3.5 mr-1 text-emerald-700" />
                    <span>স্মার্টফোন লক্ড (চালু)</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5 mr-1 text-amber-700" />
                    <span>সাময়িক আনলক ("স্টে")</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center space-x-2 pt-1">
          <button
            onClick={() => setActiveView('list')}
            className={`inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
              activeView === 'list' || !canModifyStudents
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <List className="w-3.5 h-3.5 mr-1.5" />
            শিক্ষার্থী ডিরেক্টরি ও তালিকা ({toBengaliNumber(filtered.length)} জন)
          </button>

          {canModifyStudents && (
            <button
              onClick={() => setActiveView('bulk_upload')}
              className={`inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
                activeView === 'bulk_upload'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
              বাল্ক সিএসভি রেজিস্ট্রেশন মডিউল (Bulk CSV Upload)
            </button>
          )}
        </div>
      </div>

      {/* Conditionally Render Bulk Upload View OR Student Directory */}
      {canModifyStudents && activeView === 'bulk_upload' ? (
        <BulkStudentRegistration onSuccessNavigate={() => setActiveView('list')} />
      ) : (
        <div className="space-y-6">
          {/* Filters and Search Bar */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span className="flex items-center">
                    <Filter className="w-3.5 h-3.5 mr-1 text-indigo-600" />
                    শ্রেণিভিত্তিক ফিল্টারিং (Class Filter)
                  </span>
                  {classFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setClassFilter('all')}
                      className="text-[11px] text-indigo-600 hover:underline font-normal cursor-pointer"
                    >
                      সকল শ্রেণি
                    </button>
                  )}
                </label>
                <select
                  value={classFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setClassFilter(val);
                    if (val !== 'all') {
                      setSelectedClassId(val);
                    }
                  }}
                  className="w-full text-sm font-bold border-2 border-indigo-300 rounded-lg px-2.5 py-1.5 bg-indigo-50/50 text-indigo-950 focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                >
                  <option value="all">
                    🏫 সকল শ্রেণি (মোট {toBengaliNumber(students.length)} জন)
                  </option>
                  {classes.map((cls) => {
                    const count = students.filter((s) => s.classId === cls.id).length;
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.nameBn} ({toBengaliNumber(count)} জন শিক্ষার্থী)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">শাখা নির্বাচন</label>
                <select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className="w-full text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                >
                  <option value="">সকল শাখা</option>
                  <option value="ক">ক শাখা</option>
                  <option value="খ">খ শাখা</option>
                  <option value="গ">গ শাখা</option>
                </select>
              </div>

              <div className="sm:col-span-1 md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">শিক্ষার্থী খুঁজুন</label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="নাম বা রোল লিখে খুঁজুন..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full text-sm pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Quick Grade Level Chips Bar */}
            <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto scrollbar-thin">
              <span className="text-[11px] font-bold text-slate-500 shrink-0 mr-1">
                শ্রেণি বাছাই:
              </span>
              <button
                type="button"
                onClick={() => setClassFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition flex items-center gap-1 cursor-pointer ${
                  classFilter === 'all'
                    ? 'bg-indigo-600 text-white shadow-xs ring-1 ring-indigo-400'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                <span>সকল শ্রেণি</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    classFilter === 'all'
                      ? 'bg-indigo-800 text-indigo-100'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {toBengaliNumber(students.length)}
                </span>
              </button>
              {classes.map((cls) => {
                const count = students.filter((s) => s.classId === cls.id).length;
                const isActive = classFilter === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => {
                      setClassFilter(cls.id);
                      setSelectedClassId(cls.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 transition flex items-center gap-1 cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-xs ring-1 ring-indigo-400'
                        : count > 0
                        ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    <span>{cls.nameBn}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        isActive
                          ? 'bg-indigo-800 text-indigo-100'
                          : count > 0
                          ? 'bg-indigo-200/80 text-indigo-900'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {toBengaliNumber(count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Emergency Alert & Class Reassignment Banner (Developer Only) */}
          {canModifyStudents && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-amber-950 text-xs shadow-xs">
            <div className="flex items-start gap-2.5 max-w-2xl">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm text-amber-900">
                  {selectedClassId === 'class_play' ? 'প্লে শ্রেণিতে' : 'এই শ্রেণিতে'} অন্য শ্রেণির শিক্ষার্থী ঢুকে গেছে?
                </div>
                <div className="text-amber-800 mt-0.5 leading-relaxed">
                  বাল্ক আপলোডের সময় ফাইলগুলো যদি একসাথে ঢুকে গিয়ে থাকে, তবে <strong>&quot;শ্রেণি পুনর্বিন্যাস ও ফিক্স টুল&quot;</strong> দিয়ে শিক্ষার্থীদের বাছাই করে তাদের সঠিক ক্লাসে (যেমন ৭ম, ৫ম, ৩য় শ্রেণি) স্থানান্তর করুন অথবা এই শ্রেণির ডাটা ক্লিন করে নতুন মাল্টি-ফাইল আপলোড দিন।
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setFixSourceClassId(selectedClassId || 'class_play');
                  setSelectedFixStudentIds([]);
                  setFixSuccessMsg(null);
                  setIsFixModalOpen(true);
                }}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold shadow-xs transition flex items-center cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" />
                জরুরি শ্রেণি স্থানান্তর ও ফিক্স
              </button>
              <button
                onClick={() => setActiveView('bulk_upload')}
                className="px-3.5 py-2 bg-amber-200 hover:bg-amber-300 text-amber-950 rounded-lg font-bold shadow-xs transition flex items-center cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                অটো-শনাক্তকরণ আপলোড
              </button>
            </div>
          </div>
          )}

      {/* Students Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between text-xs font-bold text-slate-700 gap-2">
          <div className="flex items-center gap-2">
            <span>মোট শিক্ষার্থী: <strong className="text-indigo-900">{toBengaliNumber(filtered.length)} জন</strong></span>
            {filtered.length > 0 && students.length !== filtered.length && (
              <span className="text-slate-500 font-normal">
                (সর্বমোট {toBengaliNumber(students.length)} জনের মধ্যে)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500">শ্রেণি ক্যাটাগরি:</span>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 font-bold border border-indigo-300">
              {classFilter === 'all'
                ? 'সকল শ্রেণি'
                : classes.find((c) => c.id === classFilter)?.nameBn || 'শ্রেণি'}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs font-bold border-b border-slate-200 uppercase">
                <th className="py-3 px-3 text-center w-14">রোল</th>
                <th className="py-3 px-3">শিক্ষার্থীর ছবি ও নাম</th>
                <th className="py-3 px-3 text-center w-28">শ্রেণি ও শাখা</th>
                <th className="py-3 px-3">পোর্টাল আইডি ও পাসওয়ার্ড</th>
                <th className="py-3 px-3">জন্ম নিবন্ধন (১৭ ডিজিট)</th>
                <th className="py-3 px-3">পিতা ও মাতার বিবরণ</th>
                <th className="py-3 px-3">অভিভাবক ফোন</th>
                <th className="py-3 px-2 text-center w-16">গ্রুপ</th>
                <th className="py-3 px-3 text-center w-36">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 space-y-2">
                    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                      <Users className="w-6 h-6" />
                    </div>
                    <div className="font-bold text-slate-800 text-base">
                      {classFilter === 'all'
                        ? 'ডাটাবেস সম্পূর্ণ খালি ও প্রস্তুত রয়েছে'
                        : `"${classes.find((c) => c.id === classFilter)?.nameBn || 'নির্বাচিত শ্রেণি'}"-এ কোনো শিক্ষার্থী নেই`}
                    </div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      সকল ডেমো তথ্য সরিয়ে ফেলা হয়েছে। এখন আপনি আপনার তৈরি করা শ্রেণিভিত্তিক এক্সেল ফাইল থেকে সরাসরি শিক্ষার্থীদের আপলোড করতে পারবেন।
                    </p>
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                      {canModifyStudents && (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveView('bulk_upload')}
                            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-sm cursor-pointer transition"
                          >
                            <Upload className="w-4 h-4 mr-1.5" />
                            শ্রেণিভিত্তিক এক্সেল / সিএসভি ফাইল আপলোড করুন
                          </button>
                          <button
                            type="button"
                            onClick={handleOpenAdd}
                            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer transition"
                          >
                            <UserPlus className="w-4 h-4 mr-1.5" />
                            ম্যানুয়ালি শিক্ষার্থী যুক্ত করুন
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={isScanningRecovery}
                        onClick={handleRunRecovery}
                        className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 shadow-sm cursor-pointer transition disabled:opacity-50"
                        title="ব্রাউজারে পূর্বের সংরক্ষিত কোনো ডেটা থাকলে তা স্ক্যান করে উদ্ধার করুন"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isScanningRecovery ? 'animate-spin text-indigo-600' : 'text-slate-600'}`} />
                        {isScanningRecovery ? 'ব্রাউজার স্ক্যান করা হচ্ছে...' : 'ব্রাউজার ক্যাশ স্ক্যান ও ডেটা রিকভারি'}
                      </button>
                    </div>

                    {recoveryMessage && (
                      <div className="mt-3 p-3 max-w-lg mx-auto bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-900 text-xs font-medium text-center">
                        {recoveryMessage}
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((std) => (
                  <tr key={std.id} className="hover:bg-slate-50 transition">
                    <td className="py-2.5 px-3 text-center font-bold text-slate-900 font-mono">
                      {toBengaliRoll(std.roll)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center space-x-2.5">
                        <div className="w-9 h-9 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center overflow-hidden shrink-0">
                          {std.avatarUrl ? (
                            <img src={std.avatarUrl} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-5 h-5 text-indigo-700" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{std.nameBn}</div>
                          <div className="text-[11px] text-slate-500 font-sans">{std.nameEn || '-'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {classes.find((c) => c.id === std.classId)?.nameBn || std.classId}
                        {std.section ? ` (${std.section})` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs whitespace-nowrap">
                      <div className="font-bold text-[#0F1E3D]">
                        {std.portalUserId || getStudentPortalId(std)}
                      </div>
                      <div className="text-[11px] text-emerald-800 font-semibold">
                        পিন: {std.guardianPin || '-'}
                        {(std.unlockEpoch || 0) > 0 && (
                          <span className="ml-1.5 text-amber-700">
                            · আনলক {toBengaliNumber(std.unlockEpoch || 0)}x
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      {std.birthRegNo ? (
                        <div className="font-mono text-xs font-bold text-indigo-950 bg-indigo-50/80 px-2 py-0.5 rounded border border-indigo-200 inline-block">
                          {std.birthRegNo}
                        </div>
                      ) : (
                        <span className="text-[11px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          এন্ট্রি বাকি
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-700">
                      <div>
                        <strong>পিতা:</strong> {std.fatherNameBn || std.fatherName || '-'}
                        {std.fatherNid && (
                          <span className="ml-1 text-[10px] text-slate-500 font-mono">
                            (NID: {std.fatherNid})
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        <strong>মাতা:</strong> {std.motherNameBn || std.motherName || '-'}
                        {std.motherNid && (
                          <span className="ml-1 text-[10px] text-slate-500 font-mono">
                            (NID: {std.motherNid})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-bold text-slate-800">
                      {std.guardianPhone ? toBengaliNumber(std.guardianPhone) : '-'}
                    </td>
                    <td className="py-2.5 px-2 text-center text-xs font-bold text-rose-600">
                      {std.bloodGroup || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center space-x-1">
                        <button
                          type="button"
                          onClick={() => setDetailStudent(std)}
                          className="p-1.5 text-indigo-600 hover:bg-indigo-100 rounded-lg transition cursor-pointer"
                          title="সম্পূর্ণ প্রোফাইল ও সিকিউরিটি কার্ড দেখুন"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canModifyStudents && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(std)}
                              className="p-1.5 text-amber-600 hover:bg-amber-100 rounded-lg transition cursor-pointer"
                              title="সম্পাদনা করুন"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={unlockingStudentId === std.id}
                              onClick={async () => {
                                setUnlockingStudentId(std.id);
                                try {
                                  const nextEpoch = await remoteUnlockAccount('student', std.id);
                                  if (nextEpoch !== null) {
                                    setPhotoSyncBannerOk(true);
                                    setPhotoSyncBanner(
                                      `✓ "${std.nameBn}"-এর স্মার্টফোন রিমোট আনলক সিগন্যাল (ধাপ ${toBengaliNumber(nextEpoch)}) পাঠানো হয়েছে।`
                                    );
                                    setTimeout(() => setPhotoSyncBanner(null), 5000);
                                  }
                                } finally {
                                  setUnlockingStudentId(null);
                                }
                              }}
                              className="p-1.5 text-amber-800 hover:bg-amber-100 rounded-lg transition cursor-pointer disabled:opacity-50"
                              title="এই শিক্ষার্থীর স্মার্টফোনে রিমোট আনলক সিগন্যাল পাঠান"
                            >
                              <Unlock className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`আপনি কি "${std.nameBn}" কে ডিলিট করতে চান?`)) {
                                  deleteStudent(std.id);
                                }
                              }}
                              className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg transition cursor-pointer"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* COMPREHENSIVE STUDENT & GUARDIAN REGISTRATION / EDIT MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full p-5 sm:p-7 max-h-[95vh] overflow-y-auto relative border border-slate-200 animate-in zoom-in-95 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-sm">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 font-serif">
                    {editingStudent ? 'শিক্ষার্থী ও অভিভাবকের বিস্তারিত তথ্য সম্পাদনা' : 'নতুন শিক্ষার্থী ও অভিভাবকের তথ্য রেজিস্ট্রেশন'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    জন্ম নিবন্ধন, পিতা-মাতার এনআইডি ও ডিজিটাল সিকিউরিটি গেটপাস ডাটাবেজ
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Tabs Navigation */}
            <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2 overflow-x-auto scrollbar-thin">
              <button
                type="button"
                onClick={() => setStudentModalTab('student')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  studentModalTab === 'student'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>১. শিক্ষার্থীর তথ্য</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentModalTab('father')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  studentModalTab === 'father'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>২. পিতার তথ্য ও এনআইডি</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentModalTab('mother')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  studentModalTab === 'mother'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>৩. মাতার তথ্য ও এনআইডি</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentModalTab('address')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  studentModalTab === 'address'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>৪. ঠিকানা ও স্থানীয় অভিভাবক</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentModalTab('security')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  studentModalTab === 'security'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>৫. ডিজিটাল সিকিউরিটি আইডি</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentModalTab('dream_gallery')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  studentModalTab === 'dream_gallery'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>৬. ইচ্ছে ডানা (AI ছবি · {toBengaliNumber(formData.dreamGallery.length)})</span>
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4 text-sm">
              {/* TAB 1: STUDENT INFO */}
              {studentModalTab === 'student' && (
                <div className="space-y-4 animate-in fade-in-50">
                  {/* Photo & Basic Credentials */}
                  <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    <div className="relative group shrink-0">
                      <div className="w-24 h-28 rounded-xl border-2 border-dashed border-indigo-300 bg-white flex flex-col items-center justify-center overflow-hidden shadow-xs relative">
                        {formData.avatarUrl ? (
                          <img
                            src={formData.avatarUrl}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-center p-2 text-slate-400">
                            <Camera className="w-8 h-8 mx-auto mb-1 text-slate-300" />
                            <span className="text-[10px] font-bold block leading-tight">ছবি আপলোড</span>
                          </div>
                        )}
                      </div>

                      <label className="mt-2 block text-center">
                        <span className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg cursor-pointer transition shadow-2xs">
                          ছবি নির্বাচন
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = async (ev) => {
                                const base64 = ev.target?.result as string;
                                if (base64) {
                                  const compressed = await compressImageBase64(base64);
                                  setFormData((prev) => ({ ...prev, avatarUrl: compressed }));
                                  setExplicitPhotoClears((prev) => ({ ...prev, avatarUrl: false }));
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                      {formData.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, avatarUrl: '' }));
                            setExplicitPhotoClears((prev) => ({ ...prev, avatarUrl: true }));
                          }}
                          className="text-[10px] text-rose-600 hover:underline block text-center mt-1"
                        >
                          ছবি মুছুন
                        </button>
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            শিক্ষার্থীর নাম (বাংলায়) *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="যেমন: জিসান আহমেদ নীরব"
                            value={formData.nameBn}
                            onChange={(e) => setFormData({ ...formData, nameBn: e.target.value })}
                            className="w-full border border-slate-300 rounded-lg p-2 focus:ring-2 focus:ring-indigo-500 font-medium"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            শিক্ষার্থীর নাম (ইংরেজিতে)
                          </label>
                          <input
                            type="text"
                            placeholder="যেমন: Jisan Ahmed Nirob"
                            value={formData.nameEn}
                            onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
                            className="w-full border border-slate-300 rounded-lg p-2 font-sans"
                          />
                        </div>
                      </div>

                      {/* 17 Digit Birth Reg & DOB */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-bold text-slate-700">
                              জন্ম নিবন্ধন নম্বর (১৭ ডিজিট)
                            </label>
                            {formData.birthRegNo && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                  formData.birthRegNo.replace(/\D/g, '').length === 17
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {formData.birthRegNo.replace(/\D/g, '').length}/১৭ ডিজিট
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            maxLength={17}
                            placeholder="যেমন: ২০০৫২৬৯২৫০৮০০১২৩৪"
                            value={formData.birthRegNo}
                            onChange={(e) => setFormData({ ...formData, birthRegNo: e.target.value.replace(/[^0-9]/g, '') })}
                            className="w-full border border-slate-300 rounded-lg p-2 font-mono text-sm tracking-wider"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            জন্ম তারিখ (Date of Birth)
                          </label>
                          <input
                            type="date"
                            value={formData.dob}
                            onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                            className="w-full border border-slate-300 rounded-lg p-2 font-sans"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Class, Roll & Demographics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">শ্রেণি</label>
                      <select
                        value={formData.classId}
                        onChange={(e) => setFormData({ ...formData, classId: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-medium"
                      >
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.nameBn}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">শাখা</label>
                      <select
                        value={formData.section}
                        onChange={(e) => setFormData({ ...formData, section: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="ক">ক শাখা</option>
                        <option value="খ">খ শাখা</option>
                        <option value="সাধারণ">সাধারণ</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">রোল নম্বর *</label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={formData.roll}
                        onChange={(e) => setFormData({ ...formData, roll: parseInt(e.target.value, 10) || 1 })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-bold font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">শিক্ষাবর্ষ</label>
                      <input
                        type="text"
                        value={formData.academicYear}
                        onChange={(e) => setFormData({ ...formData, academicYear: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">লিঙ্গ</label>
                      <select
                        value={formData.gender}
                        onChange={(e) => setFormData({ ...formData, gender: e.target.value as 'ছাত্র' | 'ছাত্রী' })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="ছাত্র">ছাত্র</option>
                        <option value="ছাত্রী">ছাত্রী</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">রক্তের গ্রুপ</label>
                      <select
                        value={formData.bloodGroup}
                        onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="">নির্বাচন করুন</option>
                        <option value="A+">A+</option>
                        <option value="A-">A-</option>
                        <option value="B+">B+</option>
                        <option value="B-">B-</option>
                        <option value="O+">O+</option>
                        <option value="O-">O-</option>
                        <option value="AB+">AB+</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">ধর্ম</label>
                      <select
                        value={formData.religion}
                        onChange={(e) => setFormData({ ...formData, religion: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      >
                        <option value="ইসলাম">ইসলাম</option>
                        <option value="হিন্দু">হিন্দু</option>
                        <option value="বৌদ্ধ">বৌদ্ধ</option>
                        <option value="খ্রিষ্টান">খ্রিষ্টান</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: FATHER'S DETAILS */}
              {studentModalTab === 'father' && (
                <div className="space-y-4 animate-in fade-in-50 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  {/* Father Photo and Info Header */}
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-white rounded-xl border border-slate-200">
                    <div className="flex flex-col items-center">
                      <div className="w-18 h-22 rounded-lg border-2 border-indigo-900 bg-slate-100 flex items-center justify-center overflow-hidden relative shadow-2xs">
                        {formData.fatherAvatarUrl ? (
                          <img src={formData.fatherAvatarUrl} alt="Father" className="w-full h-full object-cover" />
                        ) : (
                          <div className="text-center p-1 text-slate-400">
                            <User className="w-7 h-7 mx-auto text-slate-300" />
                            <span className="text-[8px] font-bold block text-slate-500">পিতার ছবি</span>
                          </div>
                        )}
                      </div>
                      <label className="mt-1.5 cursor-pointer">
                        <span className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold rounded shadow-2xs transition">
                          পিতার ছবি আপলোড
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = async (ev) => {
                                const base64 = ev.target?.result as string;
                                if (base64) {
                                  const comp = await compressImageBase64(base64);
                                  setFormData((prev) => ({ ...prev, fatherAvatarUrl: comp }));
                                  setExplicitPhotoClears((prev) => ({ ...prev, fatherAvatarUrl: false }));
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                      {formData.fatherAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, fatherAvatarUrl: '' }));
                            setExplicitPhotoClears((prev) => ({ ...prev, fatherAvatarUrl: true }));
                          }}
                          className="text-[9px] text-rose-600 hover:underline mt-0.5"
                        >
                          ছবি মুছুন
                        </button>
                      )}
                    </div>
                    <div className="flex-1 text-xs text-slate-600">
                      <div className="font-bold text-slate-800 text-sm">পিতার ছবি ও পরিচিতি তথ্য</div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        স্মার্ট আইডি কার্ডের অপর পৃষ্ঠায় (ওপিঠ) পিতার ছবিসহ নাম, এনআইডি ও জরুরি মোবাইল নম্বর প্রিন্ট হবে।
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার নাম (বাংলায়)
                      </label>
                      <input
                        type="text"
                        placeholder="পিতার নাম বাংলায় লিখুন"
                        value={formData.fatherNameBn}
                        onChange={(e) => setFormData({ ...formData, fatherNameBn: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার নাম (ইংরেজিতে)
                      </label>
                      <input
                        type="text"
                        placeholder="Father's Name in English"
                        value={formData.fatherNameEn}
                        onChange={(e) => setFormData({ ...formData, fatherNameEn: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-sans"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার এনআইডি নম্বর (১০ বা ১৭ ডিজিট)
                      </label>
                      <input
                        type="text"
                        placeholder="পিতার জাতীয় পরিচয়পত্র নম্বর"
                        value={formData.fatherNid}
                        onChange={(e) => setFormData({ ...formData, fatherNid: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার জন্ম নিবন্ধন নম্বর
                      </label>
                      <input
                        type="text"
                        placeholder="পিতার ১৭ ডিজিট জন্ম নিবন্ধন নম্বর"
                        value={formData.fatherBirthRegNo}
                        onChange={(e) => setFormData({ ...formData, fatherBirthRegNo: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার মোবাইল নম্বর
                      </label>
                      <input
                        type="text"
                        placeholder="০১৭১২-xxxxxx"
                        value={formData.fatherPhone}
                        onChange={(e) => setFormData({ ...formData, fatherPhone: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার পেশা
                      </label>
                      <input
                        type="text"
                        placeholder="যেমন: ব্যবসা / চাকরি / শিক্ষক"
                        value={formData.fatherOccupation}
                        onChange={(e) => setFormData({ ...formData, fatherOccupation: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পিতার জন্ম তারিখ
                      </label>
                      <input
                        type="date"
                        value={formData.fatherDob}
                        onChange={(e) => setFormData({ ...formData, fatherDob: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-sans"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: MOTHER'S DETAILS */}
              {studentModalTab === 'mother' && (
                <div className="space-y-4 animate-in fade-in-50 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  {/* Mother Photo and Info Header */}
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-white rounded-xl border border-slate-200">
                    <div className="flex flex-col items-center">
                      <div className="w-18 h-22 rounded-lg border-2 border-rose-900 bg-slate-100 flex items-center justify-center overflow-hidden relative shadow-2xs">
                        {formData.motherAvatarUrl ? (
                          <img src={formData.motherAvatarUrl} alt="Mother" className="w-full h-full object-cover" />
                        ) : (
                          <div className="text-center p-1 text-slate-400">
                            <Heart className="w-7 h-7 mx-auto text-rose-300" />
                            <span className="text-[8px] font-bold block text-slate-500">মাতার ছবি</span>
                          </div>
                        )}
                      </div>
                      <label className="mt-1.5 cursor-pointer">
                        <span className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold rounded shadow-2xs transition">
                          মাতার ছবি আপলোড
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = async (ev) => {
                                const base64 = ev.target?.result as string;
                                if (base64) {
                                  const comp = await compressImageBase64(base64);
                                  setFormData((prev) => ({ ...prev, motherAvatarUrl: comp }));
                                  setExplicitPhotoClears((prev) => ({ ...prev, motherAvatarUrl: false }));
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                      {formData.motherAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, motherAvatarUrl: '' }));
                            setExplicitPhotoClears((prev) => ({ ...prev, motherAvatarUrl: true }));
                          }}
                          className="text-[9px] text-rose-600 hover:underline mt-0.5"
                        >
                          ছবি মুছুন
                        </button>
                      )}
                    </div>
                    <div className="flex-1 text-xs text-slate-600">
                      <div className="font-bold text-slate-800 text-sm">মাতার ছবি ও পরিচিতি তথ্য</div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        স্মার্ট আইডি কার্ডের অপর পৃষ্ঠায় (ওপিঠ) মাতার ছবিসহ নাম, এনআইডি ও জরুরি মোবাইল নম্বর প্রিন্ট হবে।
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার নাম (বাংলায়)
                      </label>
                      <input
                        type="text"
                        placeholder="মাতার নাম বাংলায় লিখুন"
                        value={formData.motherNameBn}
                        onChange={(e) => setFormData({ ...formData, motherNameBn: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার নাম (ইংরেজিতে)
                      </label>
                      <input
                        type="text"
                        placeholder="Mother's Name in English"
                        value={formData.motherNameEn}
                        onChange={(e) => setFormData({ ...formData, motherNameEn: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-sans"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার এনআইডি নম্বর (১০ বা ১৭ ডিজিট)
                      </label>
                      <input
                        type="text"
                        placeholder="মাতার জাতীয় পরিচয়পত্র নম্বর"
                        value={formData.motherNid}
                        onChange={(e) => setFormData({ ...formData, motherNid: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার জন্ম নিবন্ধন নম্বর
                      </label>
                      <input
                        type="text"
                        placeholder="মাতার ১৭ ডিজিট জন্ম নিবন্ধন নম্বর"
                        value={formData.motherBirthRegNo}
                        onChange={(e) => setFormData({ ...formData, motherBirthRegNo: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার মোবাইল নম্বর
                      </label>
                      <input
                        type="text"
                        placeholder="০১৭১২-xxxxxx"
                        value={formData.motherPhone}
                        onChange={(e) => setFormData({ ...formData, motherPhone: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার পেশা
                      </label>
                      <input
                        type="text"
                        placeholder="যেমন: গৃহিণী / শিক্ষিকা / চাকরি"
                        value={formData.motherOccupation}
                        onChange={(e) => setFormData({ ...formData, motherOccupation: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        মাতার জন্ম তারিখ
                      </label>
                      <input
                        type="date"
                        value={formData.motherDob}
                        onChange={(e) => setFormData({ ...formData, motherDob: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2 font-sans"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: ADDRESS & LOCAL GUARDIAN */}
              {studentModalTab === 'address' && (
                <div className="space-y-4 animate-in fade-in-50 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  {/* Joint Parents Couple Photo Uploader for ID Card Back */}
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-white rounded-xl border border-indigo-200">
                    <div className="flex flex-col items-center">
                      <div className="w-40 h-26 rounded-lg border-2 border-[#091e42] bg-slate-100 flex items-center justify-center overflow-hidden relative shadow-2xs">
                        {formData.parentsCoupleAvatarUrl ? (
                          <img
                            src={formData.parentsCoupleAvatarUrl}
                            alt="বাবা-মায়ের জোড়াছবি"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <div className="text-center p-2 text-slate-400">
                            <Users className="w-7 h-7 mx-auto text-indigo-300" />
                            <span className="text-[9px] font-bold block text-slate-500 mt-0.5">
                              বাবা-মায়ের জোড়াছবি
                            </span>
                          </div>
                        )}
                      </div>
                      <label className="mt-1.5 cursor-pointer">
                        <span className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold rounded shadow-2xs transition inline-block">
                          জোড়াছবি আপলোড
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = async (ev) => {
                                const base64 = ev.target?.result as string;
                                if (base64) {
                                  const comp = await compressImageBase64(base64, 440, 320, 0.78);
                                  setFormData((prev) => ({ ...prev, parentsCoupleAvatarUrl: comp }));
                                  setExplicitPhotoClears((prev) => ({
                                    ...prev,
                                    parentsCoupleAvatarUrl: false,
                                  }));
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                      {formData.parentsCoupleAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, parentsCoupleAvatarUrl: '' }));
                            setExplicitPhotoClears((prev) => ({
                              ...prev,
                              parentsCoupleAvatarUrl: true,
                            }));
                          }}
                          className="text-[9px] text-rose-600 hover:underline mt-0.5 cursor-pointer"
                        >
                          জোড়াছবি মুছুন
                        </button>
                      )}
                    </div>
                    <div className="flex-1 text-xs text-slate-600">
                      <div className="font-bold text-slate-800 text-sm">
                        বাবা-মায়ের জোড়াছবি ও পারিবারিক পরিচয় (আইডি কার্ডের পেছনের অংশ)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        স্মার্ট আইডি কার্ডের পেছনে (ওপিঠ) পাসপোর্ট সাইজের চেয়ে বড় আকারে বাবা-মায়ের জোড়াছবি এবং নিচে পরিবারের নামসহ বিস্তারিত ঠিকানা প্রিন্ট হবে।
                      </p>
                    </div>
                  </div>

                  {/* Structured Family & Address Inputs */}
                  <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        পরিবারের নাম (Family Name)
                      </label>
                      <input
                        type="text"
                        placeholder="যেমন: মোঃ আব্দুল করিম ও ফাতেমা বেগম পরিবার"
                        value={formData.familyNameBn}
                        onChange={(e) => setFormData({ ...formData, familyNameBn: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">বাড়ির নাম</label>
                        <input
                          type="text"
                          placeholder="বাড়ির নাম"
                          value={formData.houseNameBn}
                          onChange={(e) => setFormData({ ...formData, houseNameBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">পাড়ার নাম</label>
                        <input
                          type="text"
                          placeholder="পাড়ার নাম"
                          value={formData.paraNameBn}
                          onChange={(e) => setFormData({ ...formData, paraNameBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">গ্রামের নাম</label>
                        <input
                          type="text"
                          placeholder="গ্রামের নাম"
                          value={formData.villageNameBn}
                          onChange={(e) => setFormData({ ...formData, villageNameBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">ওয়ার্ড নং</label>
                        <input
                          type="text"
                          placeholder="যেমন: ০৩"
                          value={formData.wardNoBn}
                          onChange={(e) => setFormData({ ...formData, wardNoBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">ইউনিয়ন</label>
                        <input
                          type="text"
                          placeholder="ইউনিয়নের নাম"
                          value={formData.unionNameBn}
                          onChange={(e) => setFormData({ ...formData, unionNameBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">উপজেলা</label>
                        <input
                          type="text"
                          placeholder="উপজেলার নাম"
                          value={formData.upazilaNameBn}
                          onChange={(e) => setFormData({ ...formData, upazilaNameBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">জেলা</label>
                        <input
                          type="text"
                          placeholder="জেলার নাম"
                          value={formData.districtNameBn}
                          onChange={(e) => setFormData({ ...formData, districtNameBn: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        বর্তমান ঠিকানা (পূর্ণ ঠিকানা)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="যেমন: দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।"
                        value={formData.presentAddress}
                        onChange={(e) => setFormData({ ...formData, presentAddress: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">স্থায়ী ঠিকানা</label>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, permanentAddress: formData.presentAddress })}
                          className="text-[10px] text-indigo-600 hover:underline font-bold"
                        >
                          বর্তমান ঠিকানার অনুরূপ
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="স্থায়ী ঠিকানা লিখুন"
                        value={formData.permanentAddress}
                        onChange={(e) => setFormData({ ...formData, permanentAddress: e.target.value })}
                        className="w-full border border-slate-300 rounded-lg p-2"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-3">
                    <span className="text-xs font-bold text-indigo-950 block">
                      জরুরি যোগাযোগ ও স্থানীয় অভিভাবকের তথ্য:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          অভিভাবকের নাম
                        </label>
                        <input
                          type="text"
                          placeholder="অভিভাবকের নাম"
                          value={formData.guardianName}
                          onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">সম্পর্ক</label>
                        <select
                          value={formData.guardianRelation}
                          onChange={(e) => setFormData({ ...formData, guardianRelation: e.target.value as any })}
                          className="w-full border border-slate-300 rounded-lg p-2"
                        >
                          <option value="পিতা">পিতা</option>
                          <option value="মাতা">মাতা</option>
                          <option value="ভাই">ভাই</option>
                          <option value="চাচা">চাচা</option>
                          <option value="অন্যান্য">অন্যান্য</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          জরুরি মোবাইল নম্বর
                        </label>
                        <input
                          type="text"
                          placeholder="০১৭১২-xxxxxx"
                          value={formData.guardianPhone}
                          onChange={(e) => setFormData({ ...formData, guardianPhone: e.target.value })}
                          className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: DIGITAL SECURITY & SMART QR CODE */}
              {studentModalTab === 'security' && (
                <div className="space-y-4 animate-in fade-in-50 bg-slate-900 text-white p-5 rounded-2xl border border-slate-800">
                  <div className="flex items-center space-x-3 pb-3 border-b border-slate-800">
                    <div className="p-2 bg-emerald-500 text-slate-950 rounded-xl">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-white font-serif">
                        ডিজিটাল সিকিউরিটি কিউআর কোড টোকেন
                      </h4>
                      <p className="text-xs text-slate-400">
                        আইডি কার্ডে স্ক্যান করার জন্য এনক্রিপ্টেড ভেরিফিকেশন কোড
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-300">
                        স্বয়ংক্রিয় সিকিউর টোকেন (Security Token):
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={formData.securityQrCode}
                        className="w-full bg-slate-800 border border-slate-700 text-amber-300 font-mono text-xs p-2.5 rounded-lg select-all"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const yrNum = parseAcademicYearNumber(formData.idCardIssuedYear || formData.academicYear) || 2026;
                          const yrBn = toBengaliNumber(yrNum);
                          const prevToken = stripQrExpirySuffix(formData.securityQrCode).toUpperCase();
                          const nextRetired = Array.from(
                            new Set([
                              ...(formData.retiredSecurityQrCodes || []),
                              ...(prevToken ? [prevToken] : []),
                            ])
                          ).slice(-12);
                          setFormData({
                            ...formData,
                            securityQrCode: `DLIKON-SEC-${formData.classId.toUpperCase()}-${formData.roll}-Y${String(yrNum).slice(-2)}${Date.now().toString(36).slice(-4).toUpperCase()}`,
                            idCardIssuedYear: yrBn,
                            idCardValidUntil: `${yrNum}-12-31`,
                            retiredSecurityQrCodes: nextRetired,
                          });
                        }}
                        className="text-xs text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>নতুন টোকেন পুনরায় জেনারেট করুন (পুরানো কার্ড বাতিল হবে)</span>
                      </button>

                      <div className="pt-2 border-t border-slate-700/80 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            কার্ড ইস্যু শিক্ষাবর্ষ:
                          </label>
                          <select
                            value={formData.idCardIssuedYear || formData.academicYear || '২০২৬'}
                            onChange={(e) => {
                              const yrStr = e.target.value;
                              setFormData({
                                ...formData,
                                idCardIssuedYear: yrStr,
                                idCardValidUntil: computeIdCardExpiryIso(yrStr),
                              });
                            }}
                            className="w-full bg-slate-800 border border-slate-700 text-white font-bold text-xs p-2 rounded-lg"
                          >
                            {['২০২৫', '২০২৬', '২০২৭', '২০২৮'].map((yr) => (
                              <option key={yr} value={yr}>
                                {yr}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            মেয়াদের শেষ তারিখ:
                          </label>
                          <div className="bg-slate-800 border border-slate-700 text-amber-300 font-mono text-[11px] p-2 rounded-lg">
                            {formatIdCardExpiryDateBn(
                              computeIdCardExpiryIso(formData.idCardIssuedYear || formData.academicYear, formData.idCardValidUntil)
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 text-xs text-slate-300 space-y-1.5">
                      <div className="font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>স্বয়ংক্রিয় মেয়াদোত্তীর্ণ সুরক্ষা চালু</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-400">
                        প্রতি শিক্ষাবর্ষের কার্ড সেই বছরের ৩১ ডিসেম্বর পর্যন্ত সক্রিয় থাকে। পরের বছর ১ জানুয়ারি থেকে বা নতুন টোকেন ইস্যু করলে পুরানো কার্ড স্ক্যান হওয়া বন্ধ হয়ে যাবে এবং অফিস কক্ষে যোগাযোগের বার্তা দেখাবে।
                      </p>
                    </div>
                  </div>

                  {/* Student Portal ID & Unique 6-digit Password/PIN */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800 tabular-nums">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        শিক্ষার্থী পোর্টাল লগইন আইডি (Portal ID)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={
                          editingStudent?.portalUserId ||
                          getStudentPortalId({
                            id: editingStudent?.id || 'new',
                            classId: formData.classId,
                            roll: formData.roll,
                          })
                        }
                        className="w-full bg-slate-800 border border-slate-700 text-emerald-300 font-mono text-xs p-2.5 rounded-lg select-all"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        স্বতন্ত্র ৬-ডিজিট পাসওয়ার্ড / অভিভাবক পিন *
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={formData.guardianPin}
                          onChange={(e) =>
                            setFormData({ ...formData, guardianPin: e.target.value.trim() })
                          }
                          placeholder="৬ ডিজিট পিন"
                          className="flex-1 bg-slate-800 border border-slate-700 text-amber-300 font-mono text-xs p-2.5 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const used = new Set(
                              students
                                .filter((s) => s.id !== editingStudent?.id)
                                .map((s) => String(s.guardianPin || '').trim())
                            );
                            const nextPin = generateUniquePin6(
                              used,
                              `${formData.classId}-${formData.roll}-${Date.now()}`
                            );
                            setFormData({ ...formData, guardianPin: nextPin });
                          }}
                          className="px-3 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>নতুন পিন</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6: DEVELOPER STATION - ICCHE DANA AI DREAM GALLERY */}
              {studentModalTab === 'dream_gallery' && (
                <div className="space-y-4 animate-in fade-in-50 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <h4 className="font-bold text-sm text-slate-900 font-serif flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600" />
                        <span>ডেভেলপার স্টেশন — ইচ্ছে ডানা (ভবিষ্যৎ স্বপ্ন AI ফটো গ্যালারি)</span>
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        কেবলমাত্র এখান থেকেই শিক্ষার্থীর কাস্টম AI-জেনারেটেড স্বপ্ন-ছবি যুক্ত ও পরিচালনা করা যাবে। শিক্ষার্থীর ড্যাশবোর্ডের &ldquo;ইচ্ছে ডানা&rdquo; গ্যালারিতে এই ছবিগুলো সবার আগে দৃশ্যমান হবে।
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">পেশা বা স্বপ্নের ক্যাটাগরি</label>
                      <select
                        value={dreamDraftCareer}
                        onChange={(e) => setDreamDraftCareer(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white text-xs font-semibold"
                      >
                        {DREAM_CAREER_PRESETS.map((p) => (
                          <option key={p.careerTag} value={p.careerTag}>
                            {p.careerTag}
                          </option>
                        ))}
                        <option value="অন্যান্য বিশেষ স্বপ্ন">অন্যান্য বিশেষ স্বপ্ন</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">ছবির অনুপ্রেরণামূলক শিরোনাম</label>
                      <input
                        type="text"
                        value={dreamDraftTitle}
                        onChange={(e) => setDreamDraftTitle(e.target.value)}
                        placeholder={`যেমন: ভবিষ্যতের দক্ষ ${dreamDraftCareer} — ${formData.nameBn || 'শিক্ষার্থী'}`}
                        className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">উৎসাহমূলক বার্তা / ক্যাপশন (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={dreamDraftCaption}
                      onChange={(e) => setDreamDraftCaption(e.target.value)}
                      placeholder="যেমন: নিয়মিত গণিত ও বিজ্ঞানের চর্চা তোমাকে এই উচ্চতায় পৌঁছে দেবে।"
                      className="w-full border border-slate-300 rounded-lg p-2 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl cursor-pointer transition">
                      <ImageIcon className="w-4 h-4" />
                      <span>{dreamUploading ? 'প্রসেস হচ্ছে...' : '+ AI জেনারেটেড ছবি আপলোড করুন (একাধিক সমর্থিত)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length === 0) return;
                          setDreamUploading(true);
                          try {
                            const newPhotos: DreamGalleryPhoto[] = [];
                            for (const file of files) {
                              const rawBase64 = await new Promise<string>((resolve) => {
                                const reader = new FileReader();
                                reader.onload = (ev) => resolve((ev.target?.result as string) || '');
                                reader.readAsDataURL(file);
                              });
                              if (rawBase64) {
                                const compressed = await compressPhotoForCloud(rawBase64, 560, 560, 0.72, 150000);
                                if (compressed.length > 180000) {
                                  setModalSaveError('নির্বাচিত AI ছবিটি কমপ্রেস করার পরও অতিরিক্ত বড় — অনুগ্রহ করে একটু ছোট রেজোলিউশনের ছবি আপলোড করুন।');
                                  continue;
                                }
                                newPhotos.push({
                                  id: `dream-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                  careerTag: dreamDraftCareer,
                                  titleBn:
                                    dreamDraftTitle.trim() ||
                                    `ভবিষ্যতের ${dreamDraftCareer} — ${formData.nameBn || 'ডি-লিকন শিক্ষার্থী'}`,
                                  captionBn:
                                    dreamDraftCaption.trim() ||
                                    'প্রতিদিন নিজেকে এই উচ্চতায় কল্পনা করো ও নিষ্ঠার সাথে এগিয়ে যাও।',
                                  imageUrl: compressed,
                                  isAiGenerated: true,
                                  createdAt: new Date().toISOString(),
                                });
                              }
                            }
                            if (newPhotos.length > 0) {
                              setFormData((prev) => ({
                                ...prev,
                                dreamGallery: [...newPhotos, ...prev.dreamGallery],
                              }));
                              setDreamDraftTitle('');
                              setDreamDraftCaption('');
                              setModalSaveError(null);
                            }
                          } finally {
                            setDreamUploading(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                    <span className="text-[11px] text-slate-500">
                      একাধিক ছবি একসাথে সিলেক্ট করা যাবে • স্বয়ংক্রিয়ভাবে কমপ্রেস হয়ে সেভ হবে
                    </span>
                  </div>

                  {formData.dreamGallery.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
                      {formData.dreamGallery.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col justify-between"
                        >
                          <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                            <img
                              src={item.imageUrl}
                              alt={item.titleBn}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  dreamGallery: prev.dreamGallery.filter((g) => g.id !== item.id),
                                }))
                              }
                              className="absolute top-2 right-2 p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow cursor-pointer"
                              title="ছবি সরান"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-2.5 space-y-1 text-xs">
                            <div className="text-[11px] font-semibold text-indigo-700">{item.careerTag}</div>
                            <div className="font-bold text-slate-900 line-clamp-1">{item.titleBn}</div>
                            {item.captionBn && (
                              <div className="text-[11px] text-slate-500 line-clamp-2">{item.captionBn}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 bg-white border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-500">
                      এই শিক্ষার্থীর জন্য এখনো কোনো কাস্টম AI স্বপ্ন-ছবি আপলোড করা হয়নি। তবে শিক্ষার্থীর &ldquo;ইচ্ছে ডানা&rdquo; গ্যালারিতে তার নির্বাচিত পেশা অনুযায়ী তৈরি করা অনুপ্রেরণামূলক ছবি স্বয়ংক্রিয়ভাবে দেখাবে।
                    </div>
                  )}
                </div>
              )}

              {modalSaveError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalSaveError}</span>
                </div>
              )}

              {/* Bottom Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
                <div className="flex items-center gap-1">
                  {studentModalTab !== 'student' && (
                    <button
                      type="button"
                      onClick={() => {
                        const tabs: ('student' | 'father' | 'mother' | 'address' | 'security' | 'dream_gallery')[] = ['student', 'father', 'mother', 'address', 'security', 'dream_gallery'];
                        const idx = tabs.indexOf(studentModalTab);
                        if (idx > 0) setStudentModalTab(tabs[idx - 1]);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold"
                    >
                      ← পূর্ববর্তী ধাপ
                    </button>
                  )}
                  {studentModalTab !== 'dream_gallery' && (
                    <button
                      type="button"
                      onClick={() => {
                        const tabs: ('student' | 'father' | 'mother' | 'address' | 'security' | 'dream_gallery')[] = ['student', 'father', 'mother', 'address', 'security', 'dream_gallery'];
                        const idx = tabs.indexOf(studentModalTab);
                        if (idx < tabs.length - 1) setStudentModalTab(tabs[idx + 1]);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-900 text-xs font-bold"
                    >
                      পরবর্তী ধাপ →
                    </button>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    disabled={isSavingStudent}
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50 font-medium text-xs cursor-pointer disabled:opacity-50"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingStudent}
                    className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer disabled:opacity-60"
                  >
                    {isSavingStudent ? 'সার্ভারে সংরক্ষণ হচ্ছে...' : '✓ সম্পূর্ণ তথ্য সংরক্ষণ করুন'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STUDENT FULL DOSSIER & SECURITY CARD MODAL */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 max-h-[95vh] overflow-y-auto relative border border-slate-200 animate-in zoom-in-95 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center space-x-2.5">
                <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={36} />
                <div>
                  <h3 className="font-bold text-base text-slate-900 font-serif">
                    শিক্ষার্থী ও অভিভাবক প্রোফাইল ডসিয়ার
                  </h3>
                  <p className="text-xs text-slate-500">
                    {schoolInfo.name || 'ডি-লিকন মডেল একাডেমি'} • ডিজিটাল সিকিউরিটি ডাটাবেজ
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Profile Header */}
            <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div className="w-24 h-28 rounded-xl border-2 border-indigo-900 bg-white overflow-hidden shadow-sm flex items-center justify-center shrink-0">
                {detailStudent.avatarUrl ? (
                  <img src={detailStudent.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-12 h-12 text-slate-400" />
                )}
              </div>

              <div className="flex-1 text-center sm:text-left space-y-1">
                <h2 className="text-xl font-extrabold text-slate-900 font-serif">
                  {detailStudent.nameBn}
                </h2>
                <div className="text-xs text-slate-500 font-sans font-medium">
                  {detailStudent.nameEn || 'Name in English not specified'}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1 text-xs">
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold border border-indigo-200">
                    {classes.find((c) => c.id === detailStudent.classId)?.nameBn} ({detailStudent.section || 'ক'})
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold border border-amber-200">
                    রোল: {toBengaliRoll(detailStudent.roll)}
                  </span>
                  {detailStudent.bloodGroup && (
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold border border-rose-200">
                      গ্রুপ: {detailStudent.bloodGroup}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Detailed Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">জন্ম নিবন্ধন নম্বর:</span>
                <span className="font-mono font-bold text-indigo-950 text-sm">
                  {detailStudent.birthRegNo || 'সংরক্ষিত নেই'}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">জন্ম তারিখ:</span>
                <span className="font-bold text-slate-800">
                  {detailStudent.dob ? formatBengaliDate(detailStudent.dob) : 'সংরক্ষিত নেই'}
                </span>
              </div>

              <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">পিতার বিবরণ:</span>
                <div className="font-bold text-slate-900">
                  {detailStudent.fatherNameBn || detailStudent.fatherName || '-'}
                </div>
                <div className="text-[11px] text-slate-600 font-mono">
                  NID: {detailStudent.fatherNid || 'এনআইডি নেই'} • ফোন: {detailStudent.fatherPhone || '-'}
                </div>
              </div>

              <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200 space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">মাতার বিবরণ:</span>
                <div className="font-bold text-slate-900">
                  {detailStudent.motherNameBn || detailStudent.motherName || '-'}
                </div>
                <div className="text-[11px] text-slate-600 font-mono">
                  NID: {detailStudent.motherNid || 'এনআইডি নেই'} • ফোন: {detailStudent.motherPhone || '-'}
                </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold text-slate-500 block">বর্তমান ঠিকানা:</span>
                <div className="text-slate-800">
                  {detailStudent.presentAddress || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
                </div>
              </div>

              <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-1 sm:col-span-2 flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold text-indigo-900 block">জরুরি অভিভাবক ও যোগাযোগ:</span>
                  <div className="font-bold text-indigo-950 text-sm">
                    {detailStudent.guardianName || detailStudent.fatherName || 'অভিভাবক'} • ফোন: {toBengaliNumber(detailStudent.guardianPhone || detailStudent.fatherPhone || '')}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 block">সিকিউরিটি কিউআর টোকেন:</span>
                  <span className="font-mono text-xs font-bold text-indigo-700">
                    {detailStudent.securityQrCode || `DLIKON-SEC-${detailStudent.classId.toUpperCase()}-${detailStudent.roll}-${detailStudent.id.slice(-4).toUpperCase()}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-200">
              {canModifyStudents && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailStudent(null);
                    handleOpenEdit(detailStudent);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>তথ্য সম্পাদনা করুন</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailStudent(null)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

        </div>
      )}

      {/* EMERGENCY CLASS REORGANIZATION & CLEANUP MODAL */}
      {isFixModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full p-5 sm:p-7 max-h-[95vh] overflow-y-auto relative border border-slate-200 animate-in zoom-in-95 space-y-5">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shadow-xs">
                  <ArrowRightLeft className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold font-serif text-slate-900 flex items-center gap-2">
                    শ্রেণি পুনর্বিন্যাস ও ডেটা শুদ্ধিকরণ টুল
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ভুলবশত প্লে বা অন্য কোনো শ্রেণিতে ঢুকে যাওয়া শিক্ষার্থীদের সহজেই বাছাই করে তাদের সঠিক ক্লাসে স্থানান্তর করুন অথবা শ্রেণি রিসেট করুন।
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsFixModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-full w-8 h-8 flex items-center justify-center font-bold text-sm cursor-pointer transition"
              >
                ✕
              </button>
            </div>

            {/* Success Feedback Alert */}
            {fixSuccessMsg && (
              <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 p-3.5 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in-50">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{fixSuccessMsg}</span>
              </div>
            )}

            {/* Source Class & Search Controls */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  যে শ্রেণির তালিকা ঠিক করতে চান:
                </label>
                <select
                  value={fixSourceClassId}
                  onChange={(e) => {
                    setFixSourceClassId(e.target.value);
                    setSelectedFixStudentIds([]);
                  }}
                  className="w-full text-xs font-bold border border-indigo-300 rounded-xl px-3 py-2 bg-white text-indigo-950 focus:ring-2 focus:ring-indigo-500"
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

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শিক্ষার্থী খুঁজুন (নাম বা রোল):
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="যেমন: আফরিন, সাকিব, বা রোল নম্বর..."
                    value={fixSearch}
                    onChange={(e) => setFixSearch(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Reassignment Action Bar */}
            {(() => {
              const currentList = students.filter((s) => {
                const matchClass = s.classId === fixSourceClassId;
                const matchSearch =
                  !fixSearch ||
                  s.nameBn.toLowerCase().includes(fixSearch.toLowerCase()) ||
                  (s.nameEn && s.nameEn.toLowerCase().includes(fixSearch.toLowerCase())) ||
                  String(s.roll).includes(fixSearch);
                return matchClass && matchSearch;
              });

              const isAllSelected =
                currentList.length > 0 &&
                currentList.every((s) => selectedFixStudentIds.includes(s.id));

              const toggleSelectAll = () => {
                if (isAllSelected) {
                  setSelectedFixStudentIds([]);
                } else {
                  setSelectedFixStudentIds(currentList.map((s) => s.id));
                }
              };

              const toggleSelectStudent = (id: string) => {
                setSelectedFixStudentIds((prev) =>
                  prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                );
              };

              return (
                <div className="space-y-3">
                  <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-indigo-900 bg-white border border-slate-300 px-3 py-1.5 rounded-lg shadow-2xs cursor-pointer"
                      >
                        {isAllSelected ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                        <span>
                          {isAllSelected ? 'সকল নির্বাচন বাতিল' : 'সবাইকে নির্বাচন করুন'}
                        </span>
                      </button>

                      <span className="text-xs font-bold text-indigo-950 px-2 py-1 bg-white rounded-lg border border-indigo-200">
                        নির্বাচিত: {toBengaliNumber(selectedFixStudentIds.length)} জন
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-700">স্থানান্তর করুন:</span>
                      <select
                        value={targetMoveClassId}
                        onChange={(e) => setTargetMoveClassId(e.target.value)}
                        className="text-xs font-bold border border-indigo-300 rounded-lg px-3 py-1.5 bg-white text-indigo-950 focus:ring-2 focus:ring-indigo-500"
                      >
                        {classes
                          .filter((c) => c.id !== fixSourceClassId)
                          .map((cls) => (
                            <option key={cls.id} value={cls.id}>
                              🎯 {cls.nameBn}
                            </option>
                          ))}
                      </select>

                      <button
                        type="button"
                        disabled={selectedFixStudentIds.length === 0}
                        onClick={handleExecuteMove}
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs disabled:opacity-40 flex items-center cursor-pointer transition"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" />
                        স্থানান্তর সম্পন্ন করুন
                      </button>
                    </div>
                  </div>

                  {/* Student Selection Table */}
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                    <div className="max-h-72 overflow-y-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-slate-100 text-slate-800 font-bold sticky top-0 z-10 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3 text-center w-10">বাছাই</th>
                            <th className="py-2 px-3 text-center w-16">রোল</th>
                            <th className="py-2 px-3">শিক্ষার্থীর নাম</th>
                            <th className="py-2 px-3">ইংরেজি নাম</th>
                            <th className="py-2 px-3">পিতার নাম</th>
                            <th className="py-2 px-3 text-center">শাখা</th>
                            <th className="py-2 px-3 text-center w-28">দ্রুত এক ক্লিকে মুভ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {currentList.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-slate-500">
                                এই শ্রেণির তালিকায় কোনো শিক্ষার্থী পাওয়া যায়নি।
                              </td>
                            </tr>
                          ) : (
                            currentList.map((std) => {
                              const isSelected = selectedFixStudentIds.includes(std.id);
                              return (
                                <tr
                                  key={std.id}
                                  onClick={() => toggleSelectStudent(std.id)}
                                  className={`cursor-pointer transition ${
                                    isSelected ? 'bg-indigo-50/80 font-medium' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="py-2 px-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => toggleSelectStudent(std.id)}
                                      className="rounded text-indigo-600 focus:ring-indigo-500"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-center font-bold text-slate-900">
                                    {toBengaliRoll(std.roll)}
                                  </td>
                                  <td className="py-2 px-3 font-semibold text-slate-900">
                                    {std.nameBn}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600">{std.nameEn || '-'}</td>
                                  <td className="py-2 px-3 text-slate-600">
                                    {std.fatherName || '-'}
                                  </td>
                                  <td className="py-2 px-3 text-center">{std.section || 'ক'}</td>
                                  <td
                                    className="py-2 px-3 text-center"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const count = moveStudentsToClass([std.id], targetMoveClassId);
                                        const tCls = classes.find((c) => c.id === targetMoveClassId);
                                        setFixSuccessMsg(`${std.nameBn}-কে ${tCls?.nameBn || 'নতুন শ্রেণিতে'} স্থানান্তর করা হয়েছে!`);
                                        setTimeout(() => setFixSuccessMsg(null), 3000);
                                      }}
                                      className="px-2.5 py-1 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold shadow-2xs transition"
                                      title="সিলেক্টেড ক্লাসে মুভ করুন"
                                    >
                                      মুভ করুন →
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Danger Zone: Wipe Corrupted Class */}
            <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="max-w-xl">
                <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  এই শ্রেণির তালিকা কি সম্পূর্ণ রিসেট বা পরিষ্কার করতে চান?
                </div>
                <p className="text-[11px] text-rose-700 mt-0.5 leading-relaxed">
                  যদি {classes.find((c) => c.id === fixSourceClassId)?.nameBn}-এর ডাটা বেশি গোলমেলে হয়ে থাকে এবং আপনি আপনার মূল ফাইলগুলো দিয়ে নতুন করে অটো-ক্লাস বাল্ক আপলোড দিতে চান, তবে এই শ্রেণির সকল শিক্ষার্থী মুছে ফ্রেশ করতে পারেন।
                </p>
              </div>

              <div>
                {!isConfirmWipeOpen ? (
                  <button
                    type="button"
                    onClick={() => setIsConfirmWipeOpen(true)}
                    className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    {classes.find((c) => c.id === fixSourceClassId)?.nameBn}-এর তালিকা মুছুন
                  </button>
                ) : (
                  <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-rose-300 shadow-sm animate-in fade-in-50">
                    <span className="text-xs font-bold text-rose-800">সত্যিই মুছবেন?</span>
                    <button
                      type="button"
                      onClick={() => handleExecuteWipeClass(fixSourceClassId)}
                      className="px-3 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold"
                    >
                      হ্যাঁ, নিশ্চিত
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsConfirmWipeOpen(false)}
                      className="px-2.5 py-1 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      না
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  setIsFixModalOpen(false);
                  setActiveView('bulk_upload');
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs shadow-xs flex items-center transition"
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                অটো-শনাক্তকরণ বাল্ক আপলোড স্ক্রিনে যান
              </button>

              <button
                type="button"
                onClick={() => setIsFixModalOpen(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs shadow-xs transition"
              >
                সম্পন্ন / বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL STUDENT BULK UPLOAD MODAL */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-slate-100 rounded-3xl shadow-2xl max-w-5xl w-full p-4 sm:p-6 max-h-[96vh] overflow-y-auto relative">
            <button
              onClick={() => setIsBulkModalOpen(false)}
              className="absolute top-4 right-4 z-20 text-slate-400 hover:text-slate-700 bg-white/80 rounded-full w-8 h-8 flex items-center justify-center font-bold text-lg shadow-sm cursor-pointer"
            >
              ✕
            </button>
            <BulkStudentRegistration
              isModal
              onCloseModal={() => setIsBulkModalOpen(false)}
              onSuccessNavigate={() => {
                setIsBulkModalOpen(false);
                setActiveView('list');
              }}
            />
          </div>
        </div>
      )}

      {/* PRINTABLE STUDENT DIRECTORY / ROLL SHEET MODAL (PDF / A4 PRINT) */}
      {isPrintDirectoryOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[96vh] flex flex-col overflow-hidden">
            {/* Modal Controls (Hidden in print) */}
            <div className="no-print p-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Printer className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base font-serif">
                    শিক্ষার্থী তথ্য তালিকা ও রেজিস্টার (PDF / A4 প্রিন্ট প্রিভিউ)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    ব্রাউজারের প্রিন্ট ডায়ালগে "Save as PDF" নির্বাচন করে পিডিএফ ফাইল হিসেবে সেভ করুন।
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center space-x-1 shadow-sm cursor-pointer transition"
                  title="এক্সেল ফাইলে ডাউনলোড করুন"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1" />
                  <span>এক্সেল (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm flex items-center space-x-1 shadow-sm cursor-pointer transition"
                  title="PDF সংরক্ষণ বা প্রিন্ট করুন"
                >
                  <Printer className="w-4 h-4 mr-1.5" />
                  <span>PDF সংরক্ষণ / প্রিন্ট</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintDirectoryOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Area */}
            <div className="p-6 overflow-y-auto printable-area bg-white text-slate-900 font-serif">
              {/* School Header */}
              <div className="text-center pb-3 border-b-2 border-slate-900 mb-4">
                <div className="flex items-center justify-center space-x-3 mb-1">
                  <SchoolLogo customLogoUrl={schoolInfo?.logoUrl} size={48} />
                  <div>
                    <h1 className="text-2xl font-extrabold tracking-wide text-slate-950 font-serif">
                      {schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী'}
                    </h1>
                    <p className="text-xs text-slate-700 font-sans">
                      {schoolInfo?.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
                      {schoolInfo?.phone ? ` • মোবাইল: ${toBengaliNumber(schoolInfo.phone)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="mt-2 inline-block px-4 py-1 border-2 border-slate-900 rounded font-bold text-sm bg-slate-100 uppercase tracking-wide">
                  শিক্ষার্থী তথ্য তালিকা ও রেজিস্টার (Student Directory & Class Roll Sheet)
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs font-sans text-slate-800 bg-slate-50 py-1.5 px-3 border border-slate-200 rounded-lg">
                  <span>
                    <strong>শ্রেণি:</strong>{' '}
                    {classFilter === 'all'
                      ? 'সকল শ্রেণি'
                      : classes.find((c) => c.id === classFilter)?.nameBn || classFilter}
                  </span>
                  <span>•</span>
                  <span><strong>শাখা:</strong> {selectedSection || 'সকল শাখা'}</span>
                  <span>•</span>
                  <span><strong>শিক্ষাবর্ষ:</strong> {toBengaliNumber(selectedYear || '২০২৬')}</span>
                  <span>•</span>
                  <span>
                    <strong>মোট শিক্ষার্থী:</strong> {toBengaliNumber(filtered.length)} জন (ছাত্র:{' '}
                    {toBengaliNumber(filtered.filter((s) => s.gender === 'ছাত্র').length)}, ছাত্রী:{' '}
                    {toBengaliNumber(filtered.filter((s) => s.gender === 'ছাত্রী').length)})
                  </span>
                  <span>•</span>
                  <span><strong>তারিখ:</strong> {formatBengaliDate(new Date().toISOString().split('T')[0])}</span>
                </div>
              </div>

              {/* Students Table */}
              <div className="mb-6">
                <table className="w-full text-xs border border-slate-800 border-collapse font-sans">
                  <thead>
                    <tr className="bg-slate-100 font-bold border-b border-slate-800 text-[11px]">
                      <th className="p-1 border-r border-slate-800 text-center w-8">ক্র.</th>
                      <th className="p-1 border-r border-slate-800 text-center w-12">রোল</th>
                      <th className="p-1 border-r border-slate-800 text-left">শিক্ষার্থীর নাম</th>
                      <th className="p-1 border-r border-slate-800 text-left w-20">শ্রেণি ও শাখা</th>
                      <th className="p-1 border-r border-slate-800 text-center w-12">লিঙ্গ</th>
                      <th className="p-1 border-r border-slate-800 text-left">অভিভাবক ও ফোন নম্বর</th>
                      <th className="p-1 border-r border-slate-800 text-left">পিতা ও মাতার নাম</th>
                      <th className="p-1 border-r border-slate-800 text-center w-14">রক্তের গ্রুপ</th>
                      <th className="p-1 border-slate-800 text-center w-20">স্বাক্ষর / মন্তব্য</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((s, idx) => {
                      const clsName = classes.find((c) => c.id === s.classId)?.nameBn || s.classId;
                      return (
                        <tr key={s.id} className="border-b border-slate-300">
                          <td className="p-1 border-r border-slate-800 text-center font-mono">
                            {toBengaliNumber(idx + 1)}
                          </td>
                          <td className="p-1 border-r border-slate-800 text-center font-mono font-bold">
                            {toBengaliRoll(s.roll)}
                          </td>
                          <td className="p-1 border-r border-slate-800 font-medium">
                            <div>{s.nameBn}</div>
                            {s.nameEn && <div className="text-[10px] text-slate-500 font-sans">{s.nameEn}</div>}
                          </td>
                          <td className="p-1 border-r border-slate-800">
                            {clsName} ({s.section})
                          </td>
                          <td className="p-1 border-r border-slate-800 text-center text-[11px]">
                            {s.gender || 'ছাত্র'}
                          </td>
                          <td className="p-1 border-r border-slate-800 text-[11px]">
                            <div className="font-mono font-bold text-slate-800">
                              {s.guardianPhone ? toBengaliNumber(s.guardianPhone) : '-'}
                            </div>
                          </td>
                          <td className="p-1 border-r border-slate-800 text-[11px]">
                            <div>পিতা: {s.fatherName || '-'}</div>
                            <div className="text-slate-600">মাতা: {s.motherName || '-'}</div>
                          </td>
                          <td className="p-1 border-r border-slate-800 text-center font-bold text-rose-800">
                            {s.bloodGroup || '-'}
                          </td>
                          <td className="p-1 border-slate-800 text-center"></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Signatures */}
              <div className="pt-10 grid grid-cols-3 gap-6 text-center text-xs font-serif border-t border-slate-300 mt-8">
                <div>
                  <div className="border-t border-slate-800 pt-1.5 w-3/4 mx-auto font-bold text-slate-900">
                    শ্রেণি শিক্ষক
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">স্বাক্ষর ও তারিখ</div>
                </div>

                <div>
                  <div className="border-t border-slate-800 pt-1.5 w-3/4 mx-auto font-bold text-slate-900">
                    প্রধান হিসাব সহকারী
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">স্বাক্ষর ও তারিখ</div>
                </div>

                <div>
                  <div className="border-t border-slate-800 pt-1.5 w-3/4 mx-auto font-bold text-slate-900">
                    অধ্যক্ষ / প্রধান শিক্ষক
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">ডি-লিকন মডেল একাডেমী</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Students / Database Reset Confirmation Modal */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center space-x-3 text-rose-600">
              <div className="w-12 h-12 rounded-xl bg-rose-50 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  সকল শিক্ষার্থী মুছে ফেলুন
                </h3>
                <p className="text-xs text-slate-500">
                  ডাটাবেস সম্পূর্ণ খালি ও ফ্রেশ করুন
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-amber-50 border border-amber-200 rounded-xl p-3">
              আপনি কি নিশ্চিত যে আপনি <strong>সকল ডেমো বা বর্তমান শিক্ষার্থী ({toBengaliNumber(students.length)} জন)</strong> এবং তাদের যাবতীয় পরীক্ষা, ফি ও সিকিউরিটি লগ ডাটাবেস থেকে মুছে ফেলতে চান? এটি করার পর আপনি সম্পূর্ণ নতুনভাবে আপনার এক্সেল ফাইল আপলোড করতে পারবেন।
            </p>

            {clearSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center">
                <CheckCircle className="w-4 h-4 mr-1.5 shrink-0 text-emerald-600" />
                {clearSuccessMsg}
              </div>
            )}

            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                disabled={isClearing}
                onClick={() => setShowClearAllModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer disabled:opacity-50"
              >
                বাতিল করুন
              </button>
              <button
                type="button"
                disabled={isClearing}
                onClick={handleClearAllStudents}
                className="px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs transition flex items-center cursor-pointer disabled:opacity-50"
              >
                {isClearing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    মুছে ফেলা হচ্ছে...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    হ্যাঁ, সব মুছে ফেলুন
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE STUDENT PORTAL ID & PIN CREDENTIAL CARDS MODAL (A4 / PDF) */}
      {isPrintCredentialsOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[96vh] flex flex-col overflow-hidden">
            <div className="no-print p-4 bg-[#0F1E3D] text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-bold text-sm sm:text-base font-serif">
                    শিক্ষার্থী ও অভিভাবক পোর্টাল আইডি-পাসওয়ার্ড শিট ({toBengaliNumber(filtered.length)} জন)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    শিক্ষার্থীর স্মার্টফোনে লগইন করিয়ে স্থায়ী ড্যাশবোর্ড লক সেটআপ করার জন্য প্রিন্ট বা PDF সেভ করুন।
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center space-x-1 shadow-sm cursor-pointer transition"
                >
                  <Printer className="w-4 h-4 mr-1" />
                  <span>PDF সংরক্ষণ / প্রিন্ট</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintCredentialsOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto printable-area bg-white text-slate-900">
              <div className="text-center pb-3 border-b-2 border-slate-900 mb-4">
                <div className="flex items-center justify-center space-x-3 mb-1">
                  <SchoolLogo customLogoUrl={schoolInfo?.logoUrl} size={44} />
                  <div>
                    <h1 className="text-xl font-extrabold tracking-wide text-slate-950 font-serif">
                      {schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী'}
                    </h1>
                    <p className="text-xs text-slate-700">
                      শিক্ষার্থী স্মার্টফোন ড্যাশবোর্ড লগইন আইডি ও ৬-ডিজিট পাসওয়ার্ড তালিকা —{' '}
                      {classFilter === 'all'
                        ? 'সকল শ্রেণি'
                        : classes.find((c) => c.id === classFilter)?.nameBn || classFilter}
                    </p>
                  </div>
                </div>
              </div>

              <table className="w-full text-xs border border-slate-800 border-collapse tabular-nums">
                <thead>
                  <tr className="bg-slate-100 font-bold border-b border-slate-800 text-[11px]">
                    <th className="p-1.5 border-r border-slate-800 text-center w-10">রোল</th>
                    <th className="p-1.5 border-r border-slate-800 text-left">শিক্ষার্থীর নাম</th>
                    <th className="p-1.5 border-r border-slate-800 text-left w-28">শ্রেণি ও শাখা</th>
                    <th className="p-1.5 border-r border-slate-800 text-left w-32">অভিভাবক ফোন</th>
                    <th className="p-1.5 border-r border-slate-800 text-left w-32">পোর্টাল আইডি</th>
                    <th className="p-1.5 border-slate-800 text-left w-28">পাসওয়ার্ড (পিন)</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => {
                    const clsName = classes.find((c) => c.id === s.classId)?.nameBn || s.classId;
                    return (
                      <tr key={s.id} className="border-b border-slate-300">
                        <td className="p-1.5 border-r border-slate-800 text-center font-mono font-bold">
                          {toBengaliRoll(s.roll)}
                        </td>
                        <td className="p-1.5 border-r border-slate-800 font-semibold">
                          {s.nameBn}
                        </td>
                        <td className="p-1.5 border-r border-slate-800">
                          {clsName} ({s.section || 'ক'})
                        </td>
                        <td className="p-1.5 border-r border-slate-800 font-mono">
                          {s.guardianPhone || '-'}
                        </td>
                        <td className="p-1.5 border-r border-slate-800 font-mono font-bold text-[#0F1E3D]">
                          {s.portalUserId || getStudentPortalId(s)}
                        </td>
                        <td className="p-1.5 border-slate-800 font-mono font-bold text-emerald-900">
                          {s.guardianPin || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

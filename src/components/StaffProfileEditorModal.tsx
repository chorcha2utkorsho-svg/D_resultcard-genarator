import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileSignature,
  Loader2,
  Save,
  Trash2,
  Upload,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { StaffAccount } from '../types';
import { useSchool } from '../context/SchoolContext';
import {
  BLOOD_GROUP_OPTIONS,
  compressStaffImageFile,
  getStaffProfileCompleteness,
  isValidStaffImageRef,
} from '../utils/staffProfile';
import { STAFF_DESIGNATIONS, resolveStaffCategoryKey } from '../utils/staffDesignations';
import { toBengaliNumber } from '../utils/bengali';

type SaveActionMode = 'default' | 'save_and_close' | 'save_and_next' | 'save_and_new';

interface StaffProfileEditorModalProps {
  staff?: StaffAccount | null;
  mode?: 'edit' | 'create';
  defaultDesignationBn?: string;
  defaultIsExpatInvestor?: boolean;
  canEditOfficialMeta?: boolean;
  positionLabel?: string;
  prevStaffName?: string | null;
  nextStaffName?: string | null;
  onSelectPrevStaff?: () => void;
  onSelectNextStaff?: () => void;
  onSwitchToCreateNew?: () => void;
  onSaveAndNext?: (saved: StaffAccount) => void;
  onSaveAndSwitchToNew?: (saved: StaffAccount) => void;
  onClose: () => void;
  onSaved?: (updated: StaffAccount) => void;
}

export const StaffProfileEditorModal: React.FC<StaffProfileEditorModalProps> = ({
  staff = null,
  mode = staff ? 'edit' : 'create',
  defaultDesignationBn = 'শিক্ষা উদ্যোক্তা',
  defaultIsExpatInvestor = false,
  canEditOfficialMeta = false,
  positionLabel,
  prevStaffName,
  nextStaffName,
  onSelectPrevStaff,
  onSelectNextStaff,
  onSwitchToCreateNew,
  onSaveAndNext,
  onSaveAndSwitchToNew,
  onClose,
  onSaved,
}) => {
  const { updateStaffProfile, createStaffProfile } = useSchool();
  const isCreateMode = mode === 'create' || !staff;

  const [nameBn, setNameBn] = useState(staff?.nameBn || '');
  const [nameEn, setNameEn] = useState(staff?.nameEn || '');
  const [designationBn, setDesignationBn] = useState(
    staff?.designationBn || defaultDesignationBn || 'শিক্ষা উদ্যোক্তা'
  );
  const [isExpatInvestor, setIsExpatInvestor] = useState<boolean>(
    staff ? Boolean(staff.isExpatInvestor) : Boolean(defaultIsExpatInvestor)
  );
  const [indexNo, setIndexNo] = useState(staff?.indexNo || '');
  const [phone, setPhone] = useState(staff?.phone || '');
  const [email, setEmail] = useState(staff?.email || '');

  const [fatherOrHusbandName, setFatherOrHusbandName] = useState(staff?.fatherOrHusbandName || '');
  const [motherName, setMotherName] = useState(staff?.motherName || '');
  const [dateOfBirth, setDateOfBirth] = useState(staff?.dateOfBirth || '');
  const [gender, setGender] = useState<StaffAccount['gender'] | ''>(staff?.gender || '');
  const [bloodGroup, setBloodGroup] = useState(staff?.bloodGroup || '');
  const [nidNumber, setNidNumber] = useState(staff?.nidNumber || '');
  const [passportNumber, setPassportNumber] = useState(staff?.passportNumber || '');
  const [nationality, setNationality] = useState(staff?.nationality || 'বাংলাদেশী');
  const [expatCountry, setExpatCountry] = useState(staff?.expatCountry || '');

  const [presentAddress, setPresentAddress] = useState(staff?.presentAddress || '');
  const [permanentAddress, setPermanentAddress] = useState(staff?.permanentAddress || '');
  const [emergencyContactName, setEmergencyContactName] = useState(staff?.emergencyContactName || '');
  const [emergencyPhone, setEmergencyPhone] = useState(staff?.emergencyPhone || '');

  const [qualification, setQualification] = useState(staff?.qualification || '');
  const [subjectSpecialty, setSubjectSpecialty] = useState(staff?.subjectSpecialty || '');
  const [joiningDate, setJoiningDate] = useState(staff?.joiningDate || '');
  const [experienceYears, setExperienceYears] = useState(
    typeof staff?.experienceYears === 'number' ? String(staff.experienceYears) : ''
  );
  const [bankAccountInfo, setBankAccountInfo] = useState(staff?.bankAccountInfo || '');
  const [bioNote, setBioNote] = useState(staff?.bioNote || '');

  const [avatarUrl, setAvatarUrl] = useState(staff?.avatarUrl || '');
  const [clearAvatar, setClearAvatar] = useState(false);
  const [signatureUrl, setSignatureUrl] = useState(staff?.signatureUrl || '');
  const [clearSignature, setClearSignature] = useState(false);

  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [createdSessionList, setCreatedSessionList] = useState<StaffAccount[]>([]);

  const modalScrollRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const applyFormFromRecord = (
    target: StaffAccount | null,
    keepCategory?: { designation: string; expat: boolean }
  ) => {
    setNameBn(target?.nameBn || '');
    setNameEn(target?.nameEn || '');
    setDesignationBn(
      target?.designationBn || keepCategory?.designation || defaultDesignationBn || 'শিক্ষা উদ্যোক্তা'
    );
    setIsExpatInvestor(
      target ? Boolean(target.isExpatInvestor) : Boolean(keepCategory?.expat ?? defaultIsExpatInvestor)
    );
    setIndexNo(target?.indexNo || '');
    setPhone(target?.phone || '');
    setEmail(target?.email || '');

    setFatherOrHusbandName(target?.fatherOrHusbandName || '');
    setMotherName(target?.motherName || '');
    setDateOfBirth(target?.dateOfBirth || '');
    setGender(target?.gender || '');
    setBloodGroup(target?.bloodGroup || '');
    setNidNumber(target?.nidNumber || '');
    setPassportNumber(target?.passportNumber || '');
    setNationality(target?.nationality || 'বাংলাদেশী');
    setExpatCountry(target?.expatCountry || '');

    setPresentAddress(target?.presentAddress || '');
    setPermanentAddress(target?.permanentAddress || '');
    setEmergencyContactName(target?.emergencyContactName || '');
    setEmergencyPhone(target?.emergencyPhone || '');

    setQualification(target?.qualification || '');
    setSubjectSpecialty(target?.subjectSpecialty || '');
    setJoiningDate(target?.joiningDate || '');
    setExperienceYears(
      typeof target?.experienceYears === 'number' ? String(target.experienceYears) : ''
    );
    setBankAccountInfo(target?.bankAccountInfo || '');
    setBioNote(target?.bioNote || '');

    setAvatarUrl(target?.avatarUrl || '');
    setClearAvatar(false);
    setSignatureUrl(target?.signatureUrl || '');
    setClearSignature(false);

    if (avatarInputRef.current) avatarInputRef.current.value = '';
    if (signatureInputRef.current) signatureInputRef.current.value = '';
  };

  // Sync every form field cleanly whenever switching mode or switching target staff member
  useEffect(() => {
    applyFormFromRecord(isCreateMode ? null : staff);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (modalScrollRef.current) {
      modalScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [isCreateMode, staff?.id, defaultDesignationBn, defaultIsExpatInvestor]);

  const categoryKey = resolveStaffCategoryKey(
    {
      role: staff?.role || 'employee',
      designationBn: designationBn || staff?.designationBn || 'শিক্ষক',
    },
    designationBn || staff?.designationBn
  );
  const isPrincipal = categoryKey === 'principal' || staff?.id === 'staff_principal_mitu';

  const draftCompleteness = useMemo(
    () =>
      getStaffProfileCompleteness({
        ...(staff || ({} as StaffAccount)),
        nameBn,
        nameEn,
        designationBn,
        isExpatInvestor,
        phone,
        email,
        avatarUrl: clearAvatar ? '' : avatarUrl,
        fatherOrHusbandName,
        motherName,
        dateOfBirth,
        bloodGroup,
        nidNumber,
        passportNumber,
        presentAddress,
        emergencyPhone,
        qualification,
        joiningDate,
        bioNote,
      }),
    [
      staff,
      nameBn,
      nameEn,
      designationBn,
      isExpatInvestor,
      phone,
      email,
      clearAvatar,
      avatarUrl,
      fatherOrHusbandName,
      motherName,
      dateOfBirth,
      bloodGroup,
      nidNumber,
      passportNumber,
      presentAddress,
      emergencyPhone,
      qualification,
      joiningDate,
      bioNote,
    ]
  );

  const handlePhotoUpload = async (
    file: File | undefined,
    kind: 'avatar' | 'signature'
  ) => {
    if (!file) return;
    setErrorMsg(null);
    setIsCompressingPhoto(true);
    try {
      const compressed = await compressStaffImageFile(file, kind);
      if (kind === 'avatar') {
        setAvatarUrl(compressed);
        setClearAvatar(false);
      } else {
        setSignatureUrl(compressed);
        setClearSignature(false);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'ছবি প্রসেস করতে সমস্যা হয়েছে।');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const executeSave = async (action: SaveActionMode) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!nameBn.trim()) {
      setErrorMsg('সদস্যের পূর্ণ বাংলা নাম অবশ্যই দিতে হবে।');
      nameInputRef.current?.focus();
      return;
    }

    setIsSaving(true);
    try {
      const parsedExp = experienceYears.trim() !== '' ? Number(experienceYears.trim()) : undefined;
      const patch: Partial<StaffAccount> = {
        nameBn: nameBn.trim(),
        nameEn: nameEn.trim(),
        phone: phone.trim(),
        email: email.trim(),
        indexNo: indexNo.trim(),
        fatherOrHusbandName: fatherOrHusbandName.trim(),
        motherName: motherName.trim(),
        dateOfBirth: dateOfBirth.trim(),
        gender: (gender || undefined) as StaffAccount['gender'],
        bloodGroup: bloodGroup.trim(),
        nidNumber: nidNumber.trim(),
        passportNumber: passportNumber.trim(),
        nationality: nationality.trim(),
        expatCountry: expatCountry.trim(),
        presentAddress: presentAddress.trim(),
        permanentAddress: permanentAddress.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyPhone: emergencyPhone.trim(),
        qualification: qualification.trim(),
        subjectSpecialty: subjectSpecialty.trim(),
        joiningDate: joiningDate.trim(),
        experienceYears:
          typeof parsedExp === 'number' && Number.isFinite(parsedExp)
            ? Math.max(0, Math.min(80, Math.round(parsedExp)))
            : undefined,
        bankAccountInfo: bankAccountInfo.trim(),
        bioNote: bioNote.trim(),
        ...(canEditOfficialMeta && designationBn.trim()
          ? { designationBn: designationBn.trim(), isExpatInvestor }
          : {}),
        ...(!clearAvatar && isValidStaffImageRef(avatarUrl) ? { avatarUrl } : {}),
        ...(!clearSignature && isValidStaffImageRef(signatureUrl) ? { signatureUrl } : {}),
      };

      if (isCreateMode) {
        const created = await createStaffProfile(patch);
        if (!created) {
          setErrorMsg('নতুন প্রোফাইল তৈরি করা যায়নি। পুনরায় চেষ্টা করুন।');
          return;
        }
        onSaved?.(created);
        setCreatedSessionList((prev) => [...prev, created]);

        if (action === 'save_and_close') {
          onClose();
          return;
        }

        // Default in Create Mode: reset cleanly to a brand-new blank form for the next person!
        const preservedDes = designationBn;
        const preservedExpat = isExpatInvestor;
        applyFormFromRecord(null, { designation: preservedDes, expat: preservedExpat });
        setSuccessMsg(
          `✓ '${created.nameBn}' (${created.staffCode}) আলাদা সদস্য হিসেবে সংরক্ষিত হয়েছে! এখন নিচের নতুন খালি ফর্মে পরবর্তী সদস্যের তথ্য এন্ট্রি করুন।`
        );
        if (modalScrollRef.current) {
          modalScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
        setTimeout(() => nameInputRef.current?.focus(), 60);
        return;
      }

      // Edit existing member
      const saved = await updateStaffProfile(staff!.id, patch, {
        clearAvatar,
        clearSignature,
      });

      if (!saved) {
        setErrorMsg('প্রোফাইল সংরক্ষণ করা যায়নি। পুনরায় চেষ্টা করুন।');
        return;
      }

      onSaved?.(saved);

      if (action === 'save_and_next' && onSaveAndNext) {
        onSaveAndNext(saved);
        return;
      }

      if (action === 'save_and_new' && onSaveAndSwitchToNew) {
        onSaveAndSwitchToNew(saved);
        return;
      }

      if (action === 'save_and_close') {
        onClose();
        return;
      }

      // If no sequential handlers are attached (e.g., self-profile dashboard modal), show confirmation
      setSuccessMsg(
        `✓ ${saved.nameBn}-এর মাস্টার প্রোফাইল ও ছবি সংরক্ষিত হয়েছে! আইডি কার্ড ও প্রত্যয়নপত্রে স্বয়ংক্রিয়ভাবে আপডেট হয়েছে।`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'সংরক্ষণ করতে ত্রুটি হয়েছে।');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreateMode) {
      await executeSave('save_and_new');
      return;
    }
    if (nextStaffName && onSaveAndNext) {
      await executeSave('save_and_next');
      return;
    }
    if (onSaveAndSwitchToNew) {
      await executeSave('save_and_new');
      return;
    }
    await executeSave('default');
  };

  return (
    <div
      ref={modalScrollRef}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-3 sm:p-6"
    >
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-4">
        {/* Header */}
        <div className="bg-[#0F1E3D] text-white px-5 py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-amber-300">
                {isCreateMode
                  ? `নতুন সদস্য / উদ্যোক্তা এন্ট্রি ফর্ম · আলাদা আইডি তৈরি হবে`
                  : `বিদ্যমান প্রোফাইল সম্পাদনা · ${staff?.staffCode}${
                      staff?.indexNo ? ` · ইনডেক্স ${staff.indexNo}` : ''
                    }${positionLabel ? ` · তালিকা ${positionLabel}` : ''}`}
              </div>
              <h2 className="text-lg font-bold truncate mt-0.5">
                {isCreateMode
                  ? `${designationBn} — নতুন সদস্য যোগ করুন`
                  : `${staff?.nameBn} — প্রোফাইল ও ছবি হালনাগাদ`}
              </h2>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right hidden sm:block">
                <div className="text-[11px] text-slate-300">প্রোফাইল পূর্ণতা</div>
                <div className="text-sm font-bold text-amber-300 tabular-nums">
                  {toBengaliNumber(draftCompleteness.percentage)}% সম্পূর্ণ
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Navigation & Mode Clarity Strip */}
          {!isCreateMode && (onSelectPrevStaff || onSelectNextStaff || onSwitchToCreateNew) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/15">
              <div className="flex flex-wrap items-center gap-2">
                {onSelectPrevStaff && (
                  <button
                    type="button"
                    disabled={!prevStaffName || isSaving}
                    onClick={onSelectPrevStaff}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{prevStaffName ? `পূর্ববর্তী: ${prevStaffName}` : 'শুরু'}</span>
                  </button>
                )}
                {onSelectNextStaff && (
                  <button
                    type="button"
                    disabled={!nextStaffName || isSaving}
                    onClick={onSelectNextStaff}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{nextStaffName ? `পরবর্তী: ${nextStaffName}` : 'শেষ'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {onSwitchToCreateNew && (
                <button
                  type="button"
                  onClick={onSwitchToCreateNew}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>নতুন আলাদা সদস্য যোগ করুন (খালি ফর্ম)</span>
                </button>
              )}
            </div>
          )}

          {isCreateMode && createdSessionList.length > 0 && (
            <div className="pt-2.5 border-t border-white/15 text-xs text-emerald-200 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold text-amber-300">
                এই ধাপে নতুন যুক্ত ({toBengaliNumber(createdSessionList.length)} জন):
              </span>
              <span>
                {createdSessionList.map((c) => `${c.nameBn} (${c.staffCode})`).join(' · ')}
              </span>
            </div>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          {/* Top Status / Confirmation Banners */}
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-800">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-xs font-bold text-emerald-950 flex items-center gap-2 shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Mode Clarity Tip */}
          {isCreateMode ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-950 leading-relaxed">
              <strong>নতুন এন্ট্রি মোড:</strong> এখানে নাম ও তথ্য দিয়ে{' '}
              <strong>“সংরক্ষণ করুন ও নতুন খালি ফর্ম খুলুন”</strong> বাটনে চাপলে ব্যক্তির জন্য আলাদা
              আইডি তৈরি হয়ে সংরক্ষিত হবে এবং ফর্মটি স্বয়ংক্রিয়ভাবে খালি হয়ে পরবর্তী নতুন ব্যক্তির জন্য প্রস্তুত হবে। ছবি না থাকলে পরেও প্রোফাইল কার্ড থেকে ছবি যোগ করা যাবে।
            </div>
          ) : (
            onSaveAndSwitchToNew && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-950 leading-relaxed">
                <strong>নোট:</strong> আপনি এখন বিদ্যমান সদস্য <strong>{staff?.nameBn}</strong> (
                {staff?.staffCode})-এর প্রোফাইল আপডেট করছেন। আরেকজন <strong>নতুন</strong> ব্যক্তির তথ্য দিতে চাইলে উপরে <strong>“নতুন আলাদা সদস্য যোগ করুন”</strong> চাপুন অথবা নিচের বাটনে সেভ করে পরবর্তী জনে যান।
              </div>
            )
          )}

          {/* Completeness Progress */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>প্রোফাইল ডাটাবেস স্ট্যাটাস</span>
              <span className="tabular-nums text-[#0F1E3D]">
                {toBengaliNumber(draftCompleteness.completedCount)} /{' '}
                {toBengaliNumber(draftCompleteness.totalCount)} ধাপ সম্পূর্ণ (
                {toBengaliNumber(draftCompleteness.percentage)}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#0F1E3D] transition-all duration-300"
                style={{ width: `${draftCompleteness.percentage}%` }}
              />
            </div>
            {draftCompleteness.missingFields.length > 0 && (
              <p className="text-[11px] text-slate-600">
                আরো যা দিলে প্রোফাইল ১০০% পূর্ণ হবে: {draftCompleteness.missingFields.join(' · ')}
              </p>
            )}
          </div>

          {/* Photo & Signature Upload Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Portrait Photo */}
            <div className="rounded-xl border border-slate-200 p-4 flex items-center gap-4 bg-white">
              <div className="w-24 h-28 rounded-xl border-2 border-[#0F1E3D] bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                {!clearAvatar && isValidStaffImageRef(avatarUrl) ? (
                  <img
                    src={avatarUrl}
                    alt={nameBn || 'প্রোফাইল ছবি'}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="text-center text-slate-400 p-2">
                    <User className="w-8 h-8 mx-auto text-slate-300" />
                    <span className="text-[10px] block mt-1">ছবি নেই</span>
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">পাসপোর্ট / প্রোফাইল ছবি</h3>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    এখানে ছবি দিলে তা আইডি কার্ড, অভিজ্ঞতা প্রত্যয়ন ও ড্যাশবোর্ডে ব্যবহৃত হবে (ছবি না থাকলেও সংরক্ষণ করা যাবে)।
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isCompressingPhoto}
                    onClick={() => avatarInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isCompressingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    <span>{avatarUrl && !clearAvatar ? 'ছবি পরিবর্তন' : 'ছবি আপলোড করুন'}</span>
                  </button>
                  {avatarUrl && !clearAvatar && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        setClearAvatar(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>মুছুন</span>
                    </button>
                  )}
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handlePhotoUpload(e.target.files?.[0], 'avatar');
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            {/* Digital Signature */}
            <div className="rounded-xl border border-slate-200 p-4 flex items-center gap-4 bg-white">
              <div className="w-28 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0 p-1.5">
                {!clearSignature && isValidStaffImageRef(signatureUrl) ? (
                  <img
                    src={signatureUrl}
                    alt="স্বাক্ষর"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <div className="text-center text-slate-400">
                    <FileSignature className="w-6 h-6 mx-auto text-slate-300" />
                    <span className="text-[10px] block mt-0.5">স্বাক্ষর নেই</span>
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    ডিজিটাল স্বাক্ষর {isPrincipal ? '(সকল কার্ড ও সনদের জন্য)' : '(ঐচ্ছিক)'}
                  </h3>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {isPrincipal
                      ? 'প্রিন্সিপালের স্বাক্ষর সংরক্ষণ করলে সব আইডি কার্ড ও প্রত্যয়নপত্রে স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                      : 'দাপ্তরিক নথি বা প্রত্যয়ন প্রয়োজনে ব্যক্তিগত স্বাক্ষর সংযুক্ত করতে পারেন।'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isCompressingPhoto}
                    onClick={() => signatureInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{signatureUrl && !clearSignature ? 'স্বাক্ষর বদলান' : 'স্বাক্ষর আপলোড'}</span>
                  </button>
                  {signatureUrl && !clearSignature && (
                    <button
                      type="button"
                      onClick={() => {
                        setSignatureUrl('');
                        setClearSignature(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>মুছুন</span>
                    </button>
                  )}
                </div>
                <input
                  ref={signatureInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handlePhotoUpload(e.target.files?.[0], 'signature');
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          </div>

          {/* Section 1: Basic & Official Identity */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
              ১. নাম, পদবী ও অফিসিয়াল পরিচয়
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পূর্ণ নাম (বাংলায়) *
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder="যেমন: মোখলেস রহমান"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পূর্ণ নাম (ইংরেজিতে - আইডি কার্ডের জন্য)
                </label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Mokhlesur Rahman"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 font-sans"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পদবী / ভূমিকা
                </label>
                {canEditOfficialMeta ? (
                  <select
                    value={designationBn}
                    onChange={(e) => setDesignationBn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                  >
                    {STAFF_DESIGNATIONS.map((d) => (
                      <option key={d.key} value={d.labelBn}>
                        {d.labelBn}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={designationBn}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-700"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ইনডেক্স / রেজিস্ট্রেশন নম্বর (যদি থাকে)
                </label>
                <input
                  type="text"
                  value={indexNo}
                  onChange={(e) => setIndexNo(e.target.value)}
                  placeholder="যেমন: IND-1042"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>

              {canEditOfficialMeta && categoryKey === 'education_entrepreneur' && (
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-xl px-3.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isExpatInvestor}
                      onChange={(e) => setIsExpatInvestor(e.target.checked)}
                      className="w-4 h-4 rounded border-indigo-400"
                    />
                    <span>প্রবাসী শিক্ষা উদ্যোক্তা হিসেবে চিহ্নিত করুন</span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মোবাইল নম্বর (ঐচ্ছিক - না থাকলে ফাঁকা রাখুন)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ইমেইল (ঐচ্ছিক)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-sans text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Personal, NID, Blood & Family */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
              ২. ব্যক্তিগত, পারিবারিক ও জাতীয় পরিচয় তথ্য
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পিতা / স্বামীর নাম
                </label>
                <input
                  type="text"
                  value={fatherOrHusbandName}
                  onChange={(e) => setFatherOrHusbandName(e.target.value)}
                  placeholder="সার্টিফিকেট ও কার্ডের জন্য"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মাতার নাম
                </label>
                <input
                  type="text"
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  জন্ম তারিখ
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">লিঙ্গ</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as StaffAccount['gender'] | '')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                  >
                    <option value="">নির্বাচন</option>
                    <option value="পুরুষ">পুরুষ</option>
                    <option value="মহিলা">মহিলা</option>
                    <option value="অন্যান্য">অন্যান্য</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রক্তের গ্রুপ
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                  >
                    <option value="">নির্বাচন</option>
                    {BLOOD_GROUP_OPTIONS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  জাতীয় পরিচয়পত্র নম্বর (NID)
                </label>
                <input
                  type="text"
                  value={nidNumber}
                  onChange={(e) => setNidNumber(e.target.value)}
                  placeholder="১০ বা ১৭ ডিজিট NID"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পাসপোর্ট নম্বর {isExpatInvestor ? '(প্রবাসী উদ্যোক্তার জন্য)' : '(যদি থাকে)'}
                </label>
                <input
                  type="text"
                  value={passportNumber}
                  onChange={(e) => setPassportNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  জাতীয়তা
                </label>
                <input
                  type="text"
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  প্রবাসী অবস্থানরত দেশ / শহর {isExpatInvestor ? '(আবশ্যক)' : '(প্রবাসীদের জন্য)'}
                </label>
                <input
                  type="text"
                  value={expatCountry}
                  onChange={(e) => setExpatCountry(e.target.value)}
                  placeholder="যেমন: সৌদি আরব / সংযুক্ত আরব আমিরাত / যুক্তরাজ্য"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Address & Emergency Contact */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
              ৩. ঠিকানা ও জরুরি যোগাযোগ
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  বর্তমান ঠিকানা
                </label>
                <textarea
                  rows={2}
                  value={presentAddress}
                  onChange={(e) => setPresentAddress(e.target.value)}
                  placeholder="গ্রাম/মহল্লা, ডাকঘর, থানা, জেলা"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  স্থায়ী ঠিকানা
                </label>
                <textarea
                  rows={2}
                  value={permanentAddress}
                  onChange={(e) => setPermanentAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  জরুরি যোগাযোগকারীর নাম ও সম্পর্ক
                </label>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="যেমন: পিতা / স্ত্রী / ভাই"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  জরুরি মোবাইল নম্বর
                </label>
                <input
                  type="text"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="01..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Qualification, Joining & Certificate Info */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
              ৪. শিক্ষাগত যোগ্যতা, যোগদান ও প্রত্যয়ন তথ্য
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শিক্ষাগত যোগ্যতা / পেশাগত পরিচিতি
                </label>
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="যেমন: এম.এ / বি.এ / এস.এস.সি / ব্যবসায়ী"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পাঠদানের বিষয় / বিশেষ দক্ষতা
                </label>
                <input
                  type="text"
                  value={subjectSpecialty}
                  onChange={(e) => setSubjectSpecialty(e.target.value)}
                  placeholder="যেমন: বাংলা ও ইংরেজি / হিসাব / পরিচ্ছন্নতা"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  প্রতিষ্ঠানে যোগদানের তারিখ
                </label>
                <input
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  মোট কর্মঅভিজ্ঞতা (বছর)
                </label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="যেমন: ৩"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ব্যাংক / বিকাশ / নগদ অ্যাকাউন্ট তথ্য (বেতন বা লভ্যাংশের জন্য)
                </label>
                <input
                  type="text"
                  value={bankAccountInfo}
                  onChange={(e) => setBankAccountInfo(e.target.value)}
                  placeholder="ব্যাংকের নাম ও অ্যাকাউন্ট নম্বর বা বিকাশ/নগদ নম্বর"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  অতিরিক্ত নোট / কর্মদক্ষতা ও প্রত্যয়ন মন্তব্য
                </label>
                <textarea
                  rows={2}
                  value={bioNote}
                  onChange={(e) => setBioNote(e.target.value)}
                  placeholder="প্রতিষ্ঠানের প্রতি অবদান বা বিশেষ দায়িত্বের বিবরণ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
            >
              বন্ধ করুন
            </button>

            {isCreateMode ? (
              <>
                <button
                  type="button"
                  disabled={isSaving || isCompressingPhoto}
                  onClick={() => void executeSave('save_and_close')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>সংরক্ষণ করে বন্ধ করুন</span>
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isCompressingPhoto}
                  className="px-5 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>সংরক্ষণ করুন ও নতুন খালি ফর্ম খুলুন</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isSaving || isCompressingPhoto}
                  onClick={() => void executeSave('save_and_close')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>সংরক্ষণ ও বন্ধ করুন</span>
                </button>

                {onSaveAndSwitchToNew && (
                  <button
                    type="button"
                    disabled={isSaving || isCompressingPhoto}
                    onClick={() => void executeSave('save_and_new')}
                    className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <UserPlus className="w-4 h-4 text-amber-700" />
                    <span>সেভ করে নতুন খালি ফর্ম</span>
                  </button>
                )}

                {nextStaffName && onSaveAndNext ? (
                  <button
                    type="submit"
                    disabled={isSaving || isCompressingPhoto}
                    className="px-5 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    <span>সেভ করে পরের জন ({nextStaffName}) →</span>
                  </button>
                ) : !onSaveAndSwitchToNew ? (
                  <button
                    type="submit"
                    disabled={isSaving || isCompressingPhoto}
                    className="px-5 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>প্রোফাইল ও ছবি সংরক্ষণ করুন</span>
                  </button>
                ) : null}
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

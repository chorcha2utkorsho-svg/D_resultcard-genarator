import { SchoolInfo, StaffAccount } from '../types';
import { compressImageBase64 } from './imageCompressor';
import { resolveStaffCategoryKey } from './staffDesignations';

export interface StaffProfileCompleteness {
  percentage: number;
  completedCount: number;
  totalCount: number;
  hasPhoto: boolean;
  missingFields: string[];
  isCardReady: boolean;
  isCertificateReady: boolean;
}

export const BLOOD_GROUP_OPTIONS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

export const STAFF_PROFILE_TEXT_FIELDS: Array<keyof StaffAccount> = [
  'nameEn',
  'email',
  'fatherOrHusbandName',
  'motherName',
  'dateOfBirth',
  'gender',
  'bloodGroup',
  'nidNumber',
  'passportNumber',
  'nationality',
  'expatCountry',
  'presentAddress',
  'permanentAddress',
  'emergencyContactName',
  'emergencyPhone',
  'qualification',
  'subjectSpecialty',
  'joiningDate',
  'bankAccountInfo',
  'bioNote',
  'indexNo',
];

export function isValidStaffImageRef(value?: string | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/assets/')
  );
}

export function getStaffProfileCompleteness(staff?: StaffAccount | null): StaffProfileCompleteness {
  if (!staff) {
    return {
      percentage: 0,
      completedCount: 0,
      totalCount: 10,
      hasPhoto: false,
      missingFields: ['ছবি', 'পূর্ণ নাম', 'মোবাইল নম্বর'],
      isCardReady: false,
      isCertificateReady: false,
    };
  }

  const categoryKey = resolveStaffCategoryKey(staff, staff.designationBn);
  const isInvestor = categoryKey === 'education_entrepreneur' || Boolean(staff.isExpatInvestor);

  const checks: Array<{ label: string; ok: boolean }> = [
    { label: 'ছবি', ok: isValidStaffImageRef(staff.avatarUrl) },
    { label: 'ইংরেজি নাম', ok: Boolean(staff.nameEn?.trim()) },
    { label: 'পিতা/স্বামীর নাম', ok: Boolean(staff.fatherOrHusbandName?.trim()) },
    { label: 'জন্ম তারিখ', ok: Boolean(staff.dateOfBirth?.trim()) },
    { label: 'রক্তের গ্রুপ', ok: Boolean(staff.bloodGroup?.trim()) },
    {
      label: staff.isExpatInvestor ? 'এনআইডি / পাসপোর্ট নম্বর' : 'এনআইডি নম্বর',
      ok: Boolean(staff.nidNumber?.trim() || staff.passportNumber?.trim()),
    },
    { label: 'বর্তমান ঠিকানা', ok: Boolean(staff.presentAddress?.trim()) },
    { label: 'জরুরি যোগাযোগ নম্বর', ok: Boolean(staff.emergencyPhone?.trim() || staff.phone?.trim()) },
    {
      label: isInvestor ? 'অংশীদারিত্ব / পেশা বিবরণ' : 'শিক্ষাগত যোগ্যতা',
      ok: Boolean(staff.qualification?.trim() || (isInvestor && staff.bioNote?.trim())),
    },
    { label: 'যোগদানের তারিখ', ok: Boolean(staff.joiningDate?.trim()) },
  ];

  const completedCount = checks.filter((c) => c.ok).length;
  const totalCount = checks.length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);
  const hasPhoto = isValidStaffImageRef(staff.avatarUrl);

  const isCardReady = Boolean(
    hasPhoto &&
      staff.nameBn?.trim() &&
      staff.designationBn?.trim() &&
      (staff.phone?.trim() || staff.emergencyPhone?.trim())
  );
  const isCertificateReady = Boolean(
    staff.nameBn?.trim() &&
      staff.designationBn?.trim() &&
      (staff.fatherOrHusbandName?.trim() || staff.nidNumber?.trim() || staff.joiningDate?.trim())
  );

  return {
    percentage,
    completedCount,
    totalCount,
    hasPhoto,
    missingFields,
    isCardReady,
    isCertificateReady,
  };
}

/**
 * Resolves the Principal's digital signature from the canonical Principal profile first,
 * falling back to schoolInfo.principalSignatureUrl so every ID card & certificate updates automatically.
 */
export function resolvePrincipalSignatureUrl(
  staffAccounts: StaffAccount[],
  schoolInfo?: SchoolInfo | null
): string | undefined {
  const principalAcc = staffAccounts.find(
    (s) =>
      s &&
      (s.categoryKey === 'principal' ||
        s.id === 'staff_principal_mitu' ||
        String(s.designationBn || '').includes('প্রিন্সিপাল') ||
        String(s.designationBn || '').includes('অধ্যক্ষ'))
  );
  if (principalAcc && isValidStaffImageRef(principalAcc.signatureUrl)) {
    return principalAcc.signatureUrl;
  }
  if (schoolInfo && isValidStaffImageRef(schoolInfo.principalSignatureUrl)) {
    return schoolInfo.principalSignatureUrl;
  }
  return undefined;
}

/**
 * Resolves the Principal's official name from the canonical Principal profile.
 */
export function resolvePrincipalDisplayName(staffAccounts: StaffAccount[]): string {
  const principalAcc = staffAccounts.find(
    (s) =>
      s &&
      (s.categoryKey === 'principal' ||
        s.id === 'staff_principal_mitu' ||
        String(s.designationBn || '').includes('প্রিন্সিপাল'))
  );
  return principalAcc?.nameBn?.trim() || 'মিতু আক্তার';
}

export async function compressStaffImageFile(
  file: File,
  kind: 'avatar' | 'signature' = 'avatar'
): Promise<string> {
  const rawBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ফাইল পড়া সম্ভব হয়নি'));
    reader.readAsDataURL(file);
  });

  if (!rawBase64.startsWith('data:image/')) {
    throw new Error('অনুগ্রহ করে একটি বৈধ ছবি (JPG/PNG/WebP) নির্বাচন করুন');
  }

  if (kind === 'signature') {
    return compressImageBase64(rawBase64, 320, 120, 0.78);
  }
  // Portrait headshot sized cleanly for CR80 ID cards & A4 certificates while staying <= 120KB for Firestore & fast sync
  return compressImageBase64(rawBase64, 340, 420, 0.78);
}

/**
 * Smart profile-preserving merge between an existing StaffAccount and an incoming StaffAccount.
 * Prevents stale clients without photos/profile fields from wiping out uploaded portraits or profile details.
 */
export function mergeStaffProfileFields(
  prev?: Partial<StaffAccount> | null,
  incoming?: Partial<StaffAccount> | null,
  options?: { explicitClearAvatar?: boolean; explicitClearSignature?: boolean }
): Partial<StaffAccount> {
  if (!prev) return { ...(incoming || {}) };
  if (!incoming) return { ...prev };

  const prevTs = prev.profileUpdatedAt ? Date.parse(prev.profileUpdatedAt) : 0;
  const incTs = incoming.profileUpdatedAt ? Date.parse(incoming.profileUpdatedAt) : 0;
  const incomingIsNewer = incTs > prevTs;

  const pickMedia = (
    prevVal: string | undefined,
    incVal: string | undefined,
    explicitClear?: boolean
  ): string | undefined => {
    if (explicitClear) return '';
    const prevOk = isValidStaffImageRef(prevVal);
    const incOk = isValidStaffImageRef(incVal);
    if (incOk && prevOk) return incomingIsNewer || !prevTs ? incVal : prevVal;
    if (incOk) return incVal;
    if (prevOk) {
      if (incVal === '' && incomingIsNewer) return '';
      return prevVal;
    }
    return incVal || prevVal || undefined;
  };

  const merged: Partial<StaffAccount> = {
    ...prev,
    ...incoming,
  };

  const mergedAvatar = pickMedia(prev.avatarUrl, incoming.avatarUrl, options?.explicitClearAvatar);
  if (mergedAvatar !== undefined) merged.avatarUrl = mergedAvatar;

  const mergedSig = pickMedia(prev.signatureUrl, incoming.signatureUrl, options?.explicitClearSignature);
  if (mergedSig !== undefined) merged.signatureUrl = mergedSig;

  for (const field of STAFF_PROFILE_TEXT_FIELDS) {
    const pVal = typeof prev[field] === 'string' ? (prev[field] as string).trim() : '';
    const iVal = typeof incoming[field] === 'string' ? (incoming[field] as string).trim() : '';
    if (iVal && pVal) {
      (merged as any)[field] = incomingIsNewer || !prevTs ? iVal : pVal;
    } else if (iVal) {
      (merged as any)[field] = iVal;
    } else if (pVal) {
      (merged as any)[field] = pVal;
    }
  }

  if (typeof incoming.experienceYears === 'number' && Number.isFinite(incoming.experienceYears)) {
    merged.experienceYears = incoming.experienceYears;
  } else if (typeof prev.experienceYears === 'number' && Number.isFinite(prev.experienceYears)) {
    merged.experienceYears = prev.experienceYears;
  }

  if (prevTs || incTs) {
    merged.profileUpdatedAt =
      incTs >= prevTs ? incoming.profileUpdatedAt : prev.profileUpdatedAt;
  }

  return merged;
}

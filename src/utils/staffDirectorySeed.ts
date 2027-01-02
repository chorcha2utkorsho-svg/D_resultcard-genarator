import { StaffAccount } from '../types';
import { getDesignationMeta, normalizeStaffDesignation, resolveStaffCategoryKey } from './staffDesignations';
import { generateStaffPassword } from './credentialGenerator';
import { mergeStaffProfileFields } from './staffProfile';

const ALL_CLASS_IDS = [
  'class_play',
  'class_nursery',
  'class_1',
  'class_2',
  'class_3',
  'class_4',
  'class_5',
];

const SEED_CREATED_AT = '2026-11-27T00:00:00.000Z';

export const CANONICAL_STAFF_ROSTER: StaffAccount[] = [
  // ১। শিক্ষা উদ্যোক্তা (৫ জন — ৪ জন স্থানীয় + ১ জন প্রবাসী উদ্যোক্তা)
  {
    id: 'staff_ent_didar',
    staffCode: 'DL-DIR-01',
    role: 'official',
    categoryKey: 'education_entrepreneur',
    nameBn: 'দিদার',
    designationBn: 'শিক্ষা উদ্যোক্তা',
    phone: '01710000101',
    password: 'DR4829',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 6,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_ent_mosharraf',
    staffCode: 'DL-DIR-02',
    role: 'official',
    categoryKey: 'education_entrepreneur',
    nameBn: 'মোঃ রায়হান',
    designationBn: 'শিক্ষা উদ্যোক্তা',
    phone: '01710000102',
    password: 'DR7391',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 6,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_ent_mokhles',
    staffCode: 'DL-DIR-03',
    role: 'official',
    categoryKey: 'education_entrepreneur',
    nameBn: 'মোখলেসুর রহমান',
    designationBn: 'শিক্ষা উদ্যোক্তা',
    phone: '01710000103',
    password: 'DR5614',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 6,
    overtimeHourlyRate: 0,
    isAlsoTeacher: true,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_ent_prince',
    staffCode: 'DL-DIR-04',
    indexNo: 'DEV-AKASHMELA',
    role: 'official',
    categoryKey: 'education_entrepreneur',
    nameBn: 'প্রিন্স_আকাশমেলা',
    designationBn: 'শিক্ষা উদ্যোক্তা',
    phone: '01710000104',
    password: 'DR8942',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 6,
    overtimeHourlyRate: 0,
    isAlsoTeacher: true,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_ent_altaf',
    staffCode: 'DL-DIR-05',
    indexNo: 'EXP-ALTAF',
    role: 'official',
    categoryKey: 'education_entrepreneur',
    nameBn: 'আলতাফ প্রধান',
    designationBn: 'শিক্ষা উদ্যোক্তা',
    phone: '01710000105',
    password: 'DR6185',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 6,
    overtimeHourlyRate: 0,
    isExpatInvestor: true,
    profitSharePct: 25,
    status: 'active',
    unlockEpoch: 0,
    createdAt: '2026-12-04T00:00:00.000Z',
  },

  // ২। প্রিন্সিপাল (১ জন)
  {
    id: 'staff_principal_mitu',
    staffCode: 'DL-PRN-01',
    role: 'official',
    categoryKey: 'principal',
    nameBn: 'মিতু আক্তার',
    designationBn: 'প্রিন্সিপাল',
    phone: '01313159459',
    email: 'contact.dlikonmodelacademy@gmail.com',
    password: 'admin123',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 8,
    overtimeHourlyRate: 0,
    isAlsoTeacher: true,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },

  // ৩। সহ অধ্যক্ষ (১ জন)
  {
    id: 'staff_vp_sojib',
    staffCode: 'DL-VP-01',
    role: 'official',
    categoryKey: 'vice_principal',
    nameBn: 'সজীব',
    designationBn: 'সহ অধ্যক্ষ',
    phone: '01710000301',
    password: 'VP6382',
    department: 'administration',
    baseMonthlySalary: 0,
    dailyShiftHours: 8,
    overtimeHourlyRate: 0,
    isAlsoTeacher: true,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },

  // ৪। একাউন্টেন্ট কম কেরানী (১ জন)
  {
    id: 'staff_acc_clerk',
    staffCode: 'DL-ACC-01',
    role: 'employee',
    categoryKey: 'accountant_clerk',
    nameBn: 'একাউন্টেন্ট কম কেরানী',
    designationBn: 'একাউন্টেন্ট কম কেরানী',
    phone: '01710000401',
    password: 'AC5194',
    department: 'accounts',
    baseMonthlySalary: 0,
    dailyShiftHours: 8,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },

  // ৫। শিক্ষক মণ্ডলী (১০ জন)
  {
    id: 'staff_tch_mazharul',
    staffCode: 'DL-TCH-01',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'মাজহারুল',
    designationBn: 'শিক্ষক',
    phone: '01710000501',
    password: 'TC4182',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_monir',
    staffCode: 'DL-TCH-02',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'মনির হোসেন',
    designationBn: 'শিক্ষক',
    phone: '01710000502',
    password: 'TC7539',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_mokhles',
    staffCode: 'DL-TCH-03',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'মোখলেস',
    designationBn: 'শিক্ষক',
    phone: '01710000503',
    password: 'TC2964',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_mahbub',
    staffCode: 'DL-TCH-04',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'মোঃ মাহবুব এলাহী',
    designationBn: 'আইসিটি শিক্ষক',
    phone: '01710000504',
    password: 'TC8417',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_khadiza',
    staffCode: 'DL-TCH-05',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'খাদিজা',
    designationBn: 'শিক্ষক',
    phone: '01710000505',
    password: 'TC6358',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_mita',
    staffCode: 'DL-TCH-06',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'মিতা',
    designationBn: 'শিক্ষক',
    phone: '01710000506',
    password: 'TC9124',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_salma',
    staffCode: 'DL-TCH-07',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'সালমা',
    designationBn: 'শিক্ষক',
    phone: '01710000507',
    password: 'TC3785',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_shahnaz',
    staffCode: 'DL-TCH-08',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'শাহনাজ',
    designationBn: 'শিক্ষক',
    phone: '01710000508',
    password: 'TC5496',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_runa',
    staffCode: 'DL-TCH-09',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'রুনা',
    designationBn: 'শিক্ষক',
    phone: '01710000509',
    password: 'TC6843',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
  {
    id: 'staff_tch_shanta',
    staffCode: 'DL-TCH-10',
    role: 'employee',
    categoryKey: 'teacher',
    nameBn: 'শান্তা',
    designationBn: 'শিক্ষক',
    phone: '01710000510',
    password: 'TC8271',
    department: 'academic',
    assignedClassIds: ALL_CLASS_IDS,
    baseMonthlySalary: 0,
    dailyShiftHours: 7,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },

  // ৬। দপ্তরি (১ জন)
  {
    id: 'staff_dpt_sohel',
    staffCode: 'DL-DPT-01',
    role: 'employee',
    categoryKey: 'office_assistant',
    nameBn: 'সোহেল',
    designationBn: 'দপ্তরী',
    phone: '01710000601',
    password: 'DP4739',
    department: 'office',
    baseMonthlySalary: 0,
    dailyShiftHours: 8,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },

  // ৭। আয়া (১ জন)
  {
    id: 'staff_aya_khala',
    staffCode: 'DL-AYA-01',
    role: 'employee',
    categoryKey: 'ayah',
    nameBn: 'মকবুলেন্নেছা',
    designationBn: 'আয়া',
    phone: '01710000701',
    password: 'AY5826',
    department: 'office',
    baseMonthlySalary: 0,
    dailyShiftHours: 8,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },

  // ৮। প্রহরী (১ জন)
  {
    id: 'staff_ng_bobul',
    staffCode: 'DL-NG-01',
    role: 'employee',
    categoryKey: 'night_guard',
    nameBn: 'নাঈম',
    designationBn: 'নৈশ প্রহরী',
    phone: '01710000801',
    password: 'NG7195',
    department: 'security',
    baseMonthlySalary: 0,
    dailyShiftHours: 10,
    overtimeHourlyRate: 0,
    status: 'active',
    unlockEpoch: 0,
    createdAt: SEED_CREATED_AT,
  },
];

const LEGACY_PLACEHOLDER_IDS = new Set(['staff_admin_default', 'staff_emp_default']);

const LEGACY_PARTNER_NAMES = new Set([
  'মোশাররফ',
  'মোশারফ',
  'আলতাফ প্রধান',
  'আলতাফ',
  'আলতাব প্রধান',
  'আলতাব',
]);

const DUPLICATE_ALTAF_NAMES = new Set([
  'আলতাফ হোসেন',
  'আলতাফ প্রধান',
  'আলতাফ',
  'আলতাব হোসেন',
  'আলতাব প্রধান',
  'আলতাব',
]);

export function normalizePartnerDisplayName(
  accountId?: string | null,
  codeOrIndex?: string | null,
  currentName?: string | null
): string {
  const cleanId = String(accountId || '').trim();
  const cleanCode = String(codeOrIndex || '').trim().toUpperCase();
  const cleanName = String(currentName || '').trim();
  const isRaihanAccount = cleanId === 'staff_ent_mosharraf' || cleanCode === 'DL-DIR-02';
  if (isRaihanAccount && (!cleanName || LEGACY_PARTNER_NAMES.has(cleanName))) {
    return 'মোঃ রায়হান';
  }
  if (cleanCode === 'DL-DIR-07' && DUPLICATE_ALTAF_NAMES.has(cleanName)) {
    return 'মোঃ খোকন';
  }
  return cleanName;
}

const DUPLICATE_PRINCIPAL_NAMES = new Set([
  'মিতু আক্তার',
  'মোসাম্মাৎ মিতু আক্তার',
  'মোছাঃ মিতু আক্তার',
  'মোছা. মিতু আক্তার',
  'মিতু',
]);

export function isCanonicalPrincipalDuplicate(
  account?: Partial<StaffAccount> | null
): boolean {
  if (!account || !account.id) return false;
  if (account.id === 'staff_principal_mitu') return false;
  const codeUpper = String(account.staffCode || '').trim().toUpperCase();
  if (codeUpper === 'DL-PRN-01') return false;
  const normalizedDes = normalizeStaffDesignation(account.designationBn || '');
  const cat = resolveStaffCategoryKey(
    {
      categoryKey: account.categoryKey,
      designationBn: normalizedDes,
      role: account.role || 'official',
    },
    normalizedDes
  );
  const cleanName = String(account.nameBn || '').trim().replace(/\s+/g, ' ');
  const isMituName = DUPLICATE_PRINCIPAL_NAMES.has(cleanName);
  const isExtraPrnCode = codeUpper.startsWith('DL-PRN-') && codeUpper !== 'DL-PRN-01';
  if (isExtraPrnCode && (!cleanName || isMituName)) return true;
  if (cat === 'principal' && isMituName) return true;
  return false;
}

const DUPLICATE_MOKHLES_NAMES = new Set([
  'মোখলেছ',
  'মোখলেস',
  'মোখলেছুর',
  'মোখলেসুর',
  'মোখলেছুর রহমান',
  'মোখলেসুর রহমান',
  'মোঃ মোখলেছুর রহমান',
  'মোঃ মোখলেসুর রহমান',
  'মো: মোখলেছুর রহমান',
  'মো: মোখলেসুর রহমান',
  'মোখলেছুর রহ.',
  'মোখলেসুর রহ.',
]);

const LEGACY_MOKHLES_SHORT_NAMES = new Set([
  'মোখলেছ',
  'মোখলেস',
  'মোখলেছুর',
  'মোখলেসুর',
  'মোখলেছুর রহ.',
  'মোখলেসুর রহ.',
]);

export function isCanonicalMokhlesEntrepreneurDuplicate(
  account?: Partial<StaffAccount> | null
): boolean {
  if (!account || !account.id) return false;
  if (account.id === 'staff_ent_mokhles' || account.id === 'staff_tch_mokhles') return false;
  const codeUpper = String(account.staffCode || '').trim().toUpperCase();
  if (codeUpper === 'DL-DIR-03' || codeUpper.startsWith('DL-TCH-')) return false;
  const normalizedDes = normalizeStaffDesignation(account.designationBn || '');
  const cat = resolveStaffCategoryKey(
    {
      categoryKey: account.categoryKey,
      designationBn: normalizedDes,
      role: account.role || 'official',
    },
    normalizedDes
  );
  if (cat !== 'education_entrepreneur' && !codeUpper.startsWith('DL-DIR-')) return false;
  const cleanName = String(account.nameBn || '').trim().replace(/\s+/g, ' ');
  return DUPLICATE_MOKHLES_NAMES.has(cleanName);
}

export function mergeCanonicalStaffRoster(existingAccounts?: StaffAccount[] | null): StaffAccount[] {
  const existing = Array.isArray(existingAccounts) ? existingAccounts : [];
  const filteredExisting = existing.filter((a) => a && a.id && !LEGACY_PLACEHOLDER_IDS.has(a.id));

  const byId = new Map<string, StaffAccount>();
  for (const item of filteredExisting) {
    byId.set(item.id, item);
  }

  const merged: StaffAccount[] = [];
  const seenIds = new Set<string>();
  const duplicatePrincipalRecords = filteredExisting.filter((e) =>
    isCanonicalPrincipalDuplicate(e)
  );
  const duplicateMokhlesEntRecords = filteredExisting.filter((e) =>
    isCanonicalMokhlesEntrepreneurDuplicate(e)
  );

  for (const seed of CANONICAL_STAFF_ROSTER) {
    let prev =
      byId.get(seed.id) ||
      filteredExisting.find((e) => e.staffCode && e.staffCode === seed.staffCode);

    // Fold any duplicate Principal Mitu record (e.g. DL-PRN-02) into the canonical DL-PRN-01 profile
    if (seed.id === 'staff_principal_mitu' && duplicatePrincipalRecords.length > 0) {
      for (const dup of duplicatePrincipalRecords) {
        const base = prev || seed;
        const mergedProfile = mergeStaffProfileFields(base, dup);
        prev = {
          ...mergedProfile,
          id: base.id || seed.id,
          staffCode: 'DL-PRN-01',
          role: 'official',
          categoryKey: 'principal',
          nameBn: base.nameBn || seed.nameBn,
          designationBn: 'প্রিন্সিপাল',
          password:
            base.password && base.password !== '123456'
              ? base.password
              : dup.password && dup.password !== '123456'
              ? dup.password
              : seed.password,
          baseMonthlySalary:
            typeof base.baseMonthlySalary === 'number' && base.baseMonthlySalary > 0
              ? base.baseMonthlySalary
              : typeof dup.baseMonthlySalary === 'number' && dup.baseMonthlySalary > 0
              ? dup.baseMonthlySalary
              : base.baseMonthlySalary ?? seed.baseMonthlySalary,
          unlockEpoch: Math.max(
            typeof base.unlockEpoch === 'number' ? Math.floor(base.unlockEpoch) : 0,
            typeof dup.unlockEpoch === 'number' ? Math.floor(dup.unlockEpoch) : 0
          ),
        } as StaffAccount;
        seenIds.add(dup.id);
      }
    }

    // Fold any duplicate Mokhles entrepreneur record (e.g. DL-DIR-06) into canonical DL-DIR-03
    if (seed.id === 'staff_ent_mokhles' && duplicateMokhlesEntRecords.length > 0) {
      for (const dup of duplicateMokhlesEntRecords) {
        const base = prev || seed;
        const mergedProfile = mergeStaffProfileFields(base, dup);
        prev = {
          ...mergedProfile,
          id: base.id || seed.id,
          staffCode: 'DL-DIR-03',
          role: 'official',
          categoryKey: 'education_entrepreneur',
          nameBn: 'মোখলেসুর রহমান',
          designationBn: 'শিক্ষা উদ্যোক্তা',
          password:
            base.password && base.password !== '123456'
              ? base.password
              : dup.password && dup.password !== '123456'
              ? dup.password
              : seed.password,
          baseMonthlySalary:
            typeof base.baseMonthlySalary === 'number' && base.baseMonthlySalary > 0
              ? base.baseMonthlySalary
              : typeof dup.baseMonthlySalary === 'number' && dup.baseMonthlySalary > 0
              ? dup.baseMonthlySalary
              : base.baseMonthlySalary ?? seed.baseMonthlySalary,
          unlockEpoch: Math.max(
            typeof base.unlockEpoch === 'number' ? Math.floor(base.unlockEpoch) : 0,
            typeof dup.unlockEpoch === 'number' ? Math.floor(dup.unlockEpoch) : 0
          ),
        } as StaffAccount;
        seenIds.add(dup.id);
      }
    }

    const prevPwd = typeof prev?.password === 'string' ? prev.password.trim() : '';
    const resolvedPassword =
      !prevPwd || prevPwd === '123456' ? seed.password : prevPwd;
    const prevNameClean = String(prev?.nameBn || '').trim().replace(/\s+/g, ' ');
    const resolvedNameBn =
      seed.id === 'staff_ent_prince' && (!prevNameClean || prevNameClean === 'প্রিন্স')
        ? 'প্রিন্স_আকাশমেলা'
        : seed.id === 'staff_ent_mokhles' && (!prevNameClean || LEGACY_MOKHLES_SHORT_NAMES.has(prevNameClean))
          ? 'মোখলেসুর রহমান'
          : seed.id === 'staff_ent_mosharraf'
            ? normalizePartnerDisplayName(seed.id, prev?.staffCode || seed.staffCode, prev?.nameBn) || seed.nameBn
            : seed.id === 'staff_tch_mahbub' && (!prevNameClean || prevNameClean === 'মাহবুব এলাহী')
              ? 'মোঃ মাহবুব এলাহী'
              : seed.id === 'staff_dpt_sohel' && (!prevNameClean || prevNameClean === 'সোয়েল')
                ? 'সোহেল'
                : seed.id === 'staff_aya_khala' && (!prevNameClean || prevNameClean === 'খালা')
                  ? 'মকবুলেন্নেছা'
                  : seed.id === 'staff_ng_bobul' && (!prevNameClean || prevNameClean === 'বোবুল হোসেন')
                    ? 'নাঈম'
                    : prev?.nameBn || seed.nameBn;
    const prevDesClean = String(prev?.designationBn || '').trim();
    const resolvedDesignationBn =
      seed.id === 'staff_tch_mahbub' && (!prevDesClean || prevDesClean === 'শিক্ষক')
        ? 'আইসিটি শিক্ষক'
        : normalizeStaffDesignation(prev?.designationBn || seed.designationBn);
    const resolvedIndexNo = prev?.indexNo || seed.indexNo;
    const mergedItem: StaffAccount = prev
      ? ({
          ...mergeStaffProfileFields(seed, prev),
          id: prev.id || seed.id,
          staffCode:
            seed.id === 'staff_principal_mitu'
              ? 'DL-PRN-01'
              : seed.id === 'staff_ent_mokhles'
              ? 'DL-DIR-03'
              : prev.staffCode || seed.staffCode,
          nameBn: resolvedNameBn,
          ...(resolvedIndexNo ? { indexNo: resolvedIndexNo } : {}),
          password: resolvedPassword,
          unlockEpoch:
            typeof prev.unlockEpoch === 'number' && Number.isFinite(prev.unlockEpoch)
              ? Math.floor(prev.unlockEpoch)
              : 0,
          designationBn: resolvedDesignationBn,
          categoryKey: resolveStaffCategoryKey(prev, seed.designationBn),
          baseMonthlySalary:
            typeof prev.baseMonthlySalary === 'number'
              ? prev.baseMonthlySalary
              : seed.baseMonthlySalary,
          dailyShiftHours:
            typeof prev.dailyShiftHours === 'number'
              ? prev.dailyShiftHours
              : seed.dailyShiftHours,
          overtimeHourlyRate:
            typeof prev.overtimeHourlyRate === 'number'
              ? prev.overtimeHourlyRate
              : seed.overtimeHourlyRate,
          ...(typeof prev.isAlsoTeacher === 'boolean'
            ? { isAlsoTeacher: prev.isAlsoTeacher }
            : typeof seed.isAlsoTeacher === 'boolean'
            ? { isAlsoTeacher: seed.isAlsoTeacher }
            : {}),
          ...(typeof prev.isExpatInvestor === 'boolean'
            ? { isExpatInvestor: prev.isExpatInvestor }
            : typeof seed.isExpatInvestor === 'boolean'
            ? { isExpatInvestor: seed.isExpatInvestor }
            : {}),
          ...(typeof prev.profitSharePct === 'number'
            ? { profitSharePct: prev.profitSharePct }
            : typeof seed.profitSharePct === 'number'
            ? { profitSharePct: seed.profitSharePct }
            : {}),
        } as StaffAccount)
      : { ...seed };

    merged.push(mergedItem);
    seenIds.add(mergedItem.id);
  }

  const usedPasswords = new Set(merged.map((m) => m.password.trim().toUpperCase()));

  // Keep any extra staff accounts added later by admin
  for (const extra of filteredExisting) {
    if (
      seenIds.has(extra.id) ||
      isCanonicalPrincipalDuplicate(extra) ||
      isCanonicalMokhlesEntrepreneurDuplicate(extra)
    ) {
      continue;
    }
    const normalizedDes = normalizeStaffDesignation(extra.designationBn);
    const meta = getDesignationMeta(normalizedDes);
    const extraPwd = typeof extra.password === 'string' ? extra.password.trim() : '';
    const safeExtraPwd =
      !extraPwd || extraPwd === '123456'
        ? generateStaffPassword(extra.staffCode || 'ST', usedPasswords)
        : extraPwd;
    usedPasswords.add(safeExtraPwd.toUpperCase());

    const extraCodeUpper = String(extra.staffCode || '').trim().toUpperCase();
    const extraCleanName = String(extra.nameBn || '').trim();
    const isRenamedKhokon =
      extraCodeUpper === 'DL-DIR-07' &&
      (DUPLICATE_ALTAF_NAMES.has(extraCleanName) || extraCleanName === 'মোঃ খোকন');
    const resolvedExtraName = isRenamedKhokon ? 'মোঃ খোকন' : extra.nameBn;

    merged.push({
      ...extra,
      nameBn: resolvedExtraName,
      ...(isRenamedKhokon
        ? {
            isExpatInvestor: true,
          }
        : {}),
      password: safeExtraPwd,
      unlockEpoch:
        typeof extra.unlockEpoch === 'number' && Number.isFinite(extra.unlockEpoch)
          ? Math.floor(extra.unlockEpoch)
          : 0,
      designationBn: normalizedDes,
      categoryKey: resolveStaffCategoryKey(extra, normalizedDes),
      baseMonthlySalary:
        typeof extra.baseMonthlySalary === 'number'
          ? extra.baseMonthlySalary
          : meta.defaultBaseSalary,
      dailyShiftHours:
        typeof extra.dailyShiftHours === 'number'
          ? extra.dailyShiftHours
          : meta.defaultShiftHours,
      overtimeHourlyRate:
        typeof extra.overtimeHourlyRate === 'number'
          ? extra.overtimeHourlyRate
          : meta.defaultOvertimeRatePerHour,
    });
    seenIds.add(extra.id);
  }

  return merged;
}

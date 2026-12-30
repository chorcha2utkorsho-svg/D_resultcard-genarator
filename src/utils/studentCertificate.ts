import { SchoolClass, Student, StudentDueSummary, StudentFinalMeritSlip } from '../types';
import { BENGALI_MONTHS, toBengaliNumber, toBengaliRoll } from './bengali';
import { getDhakaTodayIso } from './staffDesignations';

export type StudentCertificateType =
  | 'transfer'
  | 'testimonial'
  | 'character'
  | 'study_certificate';

export interface StudentCertificateMeta {
  type: StudentCertificateType;
  label: string;
  shortLabel: string;
  headingBn: string;
  subHeadingEn: string;
  refPrefix: string;
  sealLabel: string;
}

export const STUDENT_CERTIFICATE_TYPES: StudentCertificateMeta[] = [
  {
    type: 'transfer',
    label: 'ছাড়পত্র (TC)',
    shortLabel: 'ছাড়পত্র',
    headingBn: 'বিদ্যালয় পরিত্যাগের ছাড়পত্র',
    subHeadingEn: 'TRANSFER CERTIFICATE (T.C.)',
    refPrefix: 'TC',
    sealLabel: 'কার্যালয় সীলমোহর',
  },
  {
    type: 'testimonial',
    label: 'প্রশংসাপত্র',
    shortLabel: 'প্রশংসাপত্র',
    headingBn: 'প্রশংসাপত্র',
    subHeadingEn: 'TESTIMONIAL',
    refPrefix: 'TEST',
    sealLabel: 'কার্যালয় সীলমোহর',
  },
  {
    type: 'character',
    label: 'চারিত্রিক সনদ',
    shortLabel: 'চারিত্রিক',
    headingBn: 'চারিত্রিক সনদপত্র',
    subHeadingEn: 'CHARACTER CERTIFICATE',
    refPrefix: 'CHR',
    sealLabel: 'কার্যালয় সীলমোহর',
  },
  {
    type: 'study_certificate',
    label: 'অধ্যয়ন প্রত্যয়ন',
    shortLabel: 'অধ্যয়ন',
    headingBn: 'অধ্যয়নরত প্রত্যয়নপত্র',
    subHeadingEn: 'STUDY / BONAFIDE CERTIFICATE',
    refPrefix: 'STD',
    sealLabel: 'কার্যালয় সীলমোহর',
  },
];

export const STUDENT_CERTIFICATE_META_MAP: Record<StudentCertificateType, StudentCertificateMeta> = {
  transfer: STUDENT_CERTIFICATE_TYPES[0],
  testimonial: STUDENT_CERTIFICATE_TYPES[1],
  character: STUDENT_CERTIFICATE_TYPES[2],
  study_certificate: STUDENT_CERTIFICATE_TYPES[3],
};

export const LEAVING_REASONS_BN = [
  'পিতা-মাতার বাসস্থান/কর্মস্থল স্থানান্তর',
  'উচ্চতর শ্রেণিতে ভর্তির জন্য',
  'অভিভাবকের স্বেচ্ছায় আবেদন',
  'অন্য প্রতিষ্ঠানে ভর্তির উদ্দেশ্যে',
  'ব্যক্তিগত ও পারিবারিক কারণ',
];

export const CONDUCT_OPTIONS_BN = [
  'অত্যন্ত উত্তম ও প্রশংসনীয়',
  'উত্তম',
  'সন্তোষজনক ও শৃঙ্খলাপূর্ণ',
  'ভদ্র ও বিনয়ী',
];

export interface StudentCertificateFormFields {
  certificateType: StudentCertificateType;
  refNo: string;
  issueDate: string; // YYYY-MM-DD
  effectiveDate: string; // YYYY-MM-DD
  admissionDate: string; // YYYY-MM-DD or free text
  studentNameBn: string;
  studentNameEn: string;
  fatherNameBn: string;
  motherNameBn: string;
  dob: string; // YYYY-MM-DD
  birthRegNo: string;
  gender: 'ছাত্র' | 'ছাত্রী';
  religion: string;
  bloodGroup: string;
  addressBn: string;
  classNameBn: string;
  section: string;
  rollText: string;
  academicYear: string;
  portalUserId: string;
  guardianPhone: string;
  conduct: string;
  reasonForLeaving: string;
  duesStatusText: string;
  lastExamTitle: string;
  lastResultText: string;
  nextClassText: string;
  attendanceNote: string;
  bodyText: string;
  footerNote: string;
  principalNameBn: string;
  classTeacherNameBn: string;
  includePhoto: boolean;
  includeQr: boolean;
  showClassTeacherSign: boolean;
  showOfficeSeal: boolean;
}

export interface IssuedStudentCertificateRecord {
  id: string;
  studentId: string;
  studentNameBn: string;
  classId: string;
  classNameBn: string;
  roll: number;
  certificateType: StudentCertificateType;
  refNo: string;
  issueDate: string;
  academicYear: string;
  savedAt: string;
  fields: StudentCertificateFormFields;
}

const HISTORY_STORAGE_KEY = 'dlikon_student_certificates_history_v1';

export function formatIsoDateToBn(isoDate?: string | null): string {
  const clean = String(isoDate || '').trim();
  if (!clean) return '';
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    const monthName = BENGALI_MONTHS[month] || '';
    if (monthName) {
      return `${toBengaliNumber(day)} ${monthName}, ${toBengaliNumber(year)}`;
    }
  }
  return toBengaliNumber(clean);
}

export function formatStudentAddressBn(student: Student): string {
  const structuredParts = [
    student.houseNameBn?.trim() ? `বাড়ি: ${student.houseNameBn.trim()}` : '',
    student.paraNameBn?.trim() ? `পাড়া: ${student.paraNameBn.trim()}` : '',
    student.villageNameBn?.trim() ? `গ্রাম: ${student.villageNameBn.trim()}` : '',
    student.wardNoBn?.trim() ? `ওয়ার্ড: ${toBengaliNumber(student.wardNoBn.trim())}` : '',
    student.unionNameBn?.trim() ? `ইউনিয়ন: ${student.unionNameBn.trim()}` : '',
    student.upazilaNameBn?.trim() ? `উপজেলা: ${student.upazilaNameBn.trim()}` : '',
    student.districtNameBn?.trim() ? `জেলা: ${student.districtNameBn.trim()}` : '',
  ].filter(Boolean);

  if (structuredParts.length > 0) {
    return structuredParts.join(', ');
  }

  return (
    student.permanentAddress?.trim() ||
    student.presentAddress?.trim() ||
    ''
  );
}

export function getIssuedStudentCertificates(): IssuedStudentCertificateRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is IssuedStudentCertificateRecord =>
        Boolean(item && typeof item === 'object' && item.id && item.refNo && item.fields)
    );
  } catch {
    return [];
  }
}

export function saveIssuedStudentCertificate(
  record: IssuedStudentCertificateRecord
): IssuedStudentCertificateRecord[] {
  const existing = getIssuedStudentCertificates();
  const filtered = existing.filter((r) => r.id !== record.id && r.refNo !== record.refNo);
  const next = [record, ...filtered].slice(0, 300);
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function deleteIssuedStudentCertificate(id: string): IssuedStudentCertificateRecord[] {
  const next = getIssuedStudentCertificates().filter((r) => r.id !== id);
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function getNextCertificateSerial(
  type: StudentCertificateType,
  year: string,
  history?: IssuedStudentCertificateRecord[]
): number {
  const list = history ?? getIssuedStudentCertificates();
  const meta = STUDENT_CERTIFICATE_META_MAP[type];
  const prefix = `DLMA/${meta.refPrefix}/${year}/`;
  let maxSerial = 0;

  for (const rec of list) {
    if (rec.refNo.startsWith(prefix)) {
      const suffix = rec.refNo.slice(prefix.length).replace(/[^0-9]/g, '');
      const num = parseInt(suffix, 10);
      if (Number.isFinite(num) && num > maxSerial) {
        maxSerial = num;
      }
    }
  }

  return maxSerial + 1;
}

export function buildStudentCertificateRefNo(
  type: StudentCertificateType,
  issueDateIso = getDhakaTodayIso(),
  serial = 1
): string {
  const meta = STUDENT_CERTIFICATE_META_MAP[type];
  const year = (issueDateIso || getDhakaTodayIso()).slice(0, 4);
  const padded = String(Math.max(1, serial)).padStart(3, '0');
  return `DLMA/${meta.refPrefix}/${year}/${padded}`;
}

export function buildDefaultStudentCertificateBody(
  fields: Pick<
    StudentCertificateFormFields,
    | 'studentNameBn'
    | 'fatherNameBn'
    | 'motherNameBn'
    | 'dob'
    | 'birthRegNo'
    | 'gender'
    | 'religion'
    | 'addressBn'
    | 'classNameBn'
    | 'section'
    | 'rollText'
    | 'academicYear'
    | 'conduct'
    | 'reasonForLeaving'
    | 'duesStatusText'
    | 'lastExamTitle'
    | 'lastResultText'
    | 'nextClassText'
    | 'effectiveDate'
  >,
  type: StudentCertificateType,
  schoolName: string
): string {
  const isFemale = fields.gender === 'ছাত্রী';
  const childWord = isFemale ? 'কন্যা' : 'পুত্র';
  const studentWord = isFemale ? 'ছাত্রী' : 'ছাত্র';
  const pronounHis = isFemale ? 'তার' : 'তার';
  const name = fields.studentNameBn.trim() || 'শিক্ষার্থী';
  const father = fields.fatherNameBn.trim();
  const mother = fields.motherNameBn.trim();

  const parentClause =
    father && mother
      ? `পিতা: ${father} এবং মাতা: ${mother}-এর ${childWord}`
      : father
      ? `পিতা: ${father}-এর ${childWord}`
      : mother
      ? `মাতা: ${mother}-এর ${childWord}`
      : '';

  const addressClause = fields.addressBn.trim() ? `, ঠিকানা: ${fields.addressBn.trim()}` : '';
  const classDesc = `${fields.classNameBn.trim() || 'নির্ধারিত শ্রেণি'}${
    fields.section.trim() ? ` (${fields.section.trim()} শাখা)` : ''
  }`;
  const rollClause = fields.rollText.trim() ? `, রোল নং: ${fields.rollText.trim()}` : '';
  const yearClause = fields.academicYear.trim()
    ? ` (${toBengaliNumber(fields.academicYear.trim())} শিক্ষাবর্ষ)`
    : '';
  const dobText = fields.dob.trim() ? formatIsoDateToBn(fields.dob.trim()) : '';
  const dobClause = dobText ? ` বিদ্যালয়ের ভর্তি রেজিস্টার অনুযায়ী ${pronounHis} জন্ম তারিখ ${dobText}` : '';
  const birthRegClause = fields.birthRegNo.trim()
    ? `${dobClause ? ' এবং' : ' বিদ্যালয়ের নথি অনুযায়ী'} জন্ম নিবন্ধন নম্বর ${toBengaliNumber(
        fields.birthRegNo.trim()
      )}`
    : '';
  const dobSentence = dobClause || birthRegClause ? `${dobClause}${birthRegClause}।` : '';

  const identityPart = parentClause ? `${name}, ${parentClause}${addressClause}` : `${name}${addressClause}`;
  const conductText = fields.conduct.trim() || 'উত্তম';
  const resultClause = fields.lastResultText.trim()
    ? ` সর্বশেষ ${fields.lastExamTitle.trim() || 'বার্ষিক'} পরীক্ষায় সে ${fields.lastResultText.trim()} অর্জন করেছে।`
    : '';
  const nextClassClause = fields.nextClassText.trim()
    ? ` সে পরবর্তী শিক্ষাবর্ষে ${fields.nextClassText.trim()}-তে ভর্তির যোগ্য।`
    : '';
  const duesClause = fields.duesStatusText.trim()
    ? ` অত্র প্রতিষ্ঠানে ${pronounHis} সকল পাওনাদি সংক্রান্ত অবস্থা: ${fields.duesStatusText.trim()}।`
    : '';
  const reasonClause = fields.reasonForLeaving.trim()
    ? ` বিদ্যালয় ত্যাগের কারণ: ${fields.reasonForLeaving.trim()}।`
    : '';
  const effectiveClause = fields.effectiveDate.trim()
    ? ` ${formatIsoDateToBn(fields.effectiveDate.trim())} তারিখ হতে ছাড়পত্রটি কার্যকর হিসেবে গণ্য হবে।`
    : '';

  if (type === 'transfer') {
    return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${identityPart}, ${schoolName}-এর ${classDesc}${rollClause}${yearClause}-এর একজন নিয়মিত ${studentWord} ছিল।${dobSentence}${resultClause}${nextClassClause}${duesClause}${reasonClause} আমার জানা মতে অধ্যয়নকালে ${pronounHis} আচার-আচরণ ও নৈতিক চরিত্র ${conductText} ছিল।${effectiveClause} আমি ${pronounHis} জীবনের সর্বাঙ্গীণ উন্নতি ও উজ্জ্বল ভবিষ্যৎ কামনা করি।`;
  }

  if (type === 'testimonial') {
    return `এই মর্মে সাদরে প্রত্যয়ন ও প্রশংসা করা যাচ্ছে যে, ${identityPart}, ${schoolName}-এর ${classDesc}${rollClause}${yearClause}-এর একজন অত্যন্ত মেধাবী, মনোযোগী ও নিয়মিত ${studentWord}।${dobSentence}${resultClause}${nextClassClause} অধ্যয়নকালে সে শিক্ষকদের প্রতি শ্রদ্ধাশীল, সহপাঠীদের সাথে সৌহার্দ্যপূর্ণ এবং বিদ্যালয়ের প্রতিটি নিয়ম-শৃঙ্খলা অনুসরণে নিষ্ঠাবান ছিল। ${pronounHis} আচার-আচরণ ও নৈতিক চরিত্র ${conductText}। বিদ্যালয়ের শৃঙ্খলা পরিপন্থী কোনো কর্মকাণ্ডে সে কখনো জড়িত হয়নি। আমি ${pronounHis} উত্তরোত্তর সাফল্য ও উজ্জ্বল ভবিষ্যৎ কামনা করি।`;
  }

  if (type === 'character') {
    return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${identityPart}, ${schoolName}-এ ${classDesc}${rollClause}${yearClause}-এর একজন নিয়মিত ${studentWord}।${dobSentence} আমার ব্যক্তিগত জানা মতে সে একজন সৎ, বিনয়ী, ভদ্র ও উন্নত নৈতিক চরিত্রের অধিকারী। অধ্যয়নকালে ${pronounHis} সার্বিক আচার-আচরণ ${conductText} এবং সে রাষ্ট্র বা প্রতিষ্ঠানের শৃঙ্খলা পরিপন্থী কোনো কর্মকাণ্ডে জড়িত ছিল না। আমি ${pronounHis} সর্বাঙ্গীণ মঙ্গল ও সাফল্য কামনা করি।`;
  }

  return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${identityPart}, বর্তমানে ${schoolName}-এর ${classDesc}${rollClause}${yearClause}-এ একজন নিয়মিত ও সক্রিয় ${studentWord} হিসেবে অধ্যয়নরত আছে।${dobSentence} বিদ্যালয়ের হাজিরা ও রেকর্ড অনুযায়ী ${pronounHis} আচার-আচরণ ${conductText}। উচ্চশিক্ষা, বৃত্তি, ব্যাংক হিসাব কিংবা যেকোনো দাপ্তরিক প্রয়োজনে এই প্রত্যয়নপত্রটি ব্যবহার করা যাবে। আমি ${pronounHis} উজ্জ্বল ভবিষ্যৎ কামনা করি।`;
}

export function buildStudentCertificateDefaults(params: {
  student: Student;
  schoolClass?: SchoolClass;
  schoolName: string;
  academicYear: string;
  certificateType: StudentCertificateType;
  dueSummary: StudentDueSummary | null;
  meritSlip: StudentFinalMeritSlip | null;
  lastResultLabel?: string;
  lastExamTitle?: string;
  principalNameBn: string;
  classTeacherNameBn?: string;
  issueDate?: string;
  history?: IssuedStudentCertificateRecord[];
}): StudentCertificateFormFields {
  const {
    student,
    schoolClass,
    schoolName,
    academicYear,
    certificateType,
    dueSummary,
    meritSlip,
    lastResultLabel,
    lastExamTitle,
    principalNameBn,
    classTeacherNameBn = '',
    issueDate = getDhakaTodayIso(),
    history,
  } = params;

  const yearStr = issueDate.slice(0, 4);
  const serial = getNextCertificateSerial(certificateType, yearStr, history);
  const refNo = buildStudentCertificateRefNo(certificateType, issueDate, serial);
  const gender: 'ছাত্র' | 'ছাত্রী' = student.gender === 'ছাত্রী' ? 'ছাত্রী' : 'ছাত্র';

  const duesStatusText =
    dueSummary && dueSummary.totalDue > 0
      ? `মোট ৳${toBengaliNumber(dueSummary.totalDue)} বকেয়া রয়েছে`
      : 'সকল বেতন ও ফি পরিশোধিত (বকেয়া নেই)';

  const nextClassText = meritSlip?.nextClassNameBn?.trim() || '';
  const meritPos = meritSlip?.meritPositionOverride?.trim() || '';
  const combinedResult = lastResultLabel
    ? lastResultLabel
    : meritPos
    ? `মেধাক্রম ${meritPos}`
    : '';

  const baseFields: StudentCertificateFormFields = {
    certificateType,
    refNo,
    issueDate,
    effectiveDate: issueDate,
    admissionDate: '',
    studentNameBn: student.nameBn || '',
    studentNameEn: student.nameEn || '',
    fatherNameBn: student.fatherNameBn || student.fatherName || '',
    motherNameBn: student.motherNameBn || student.motherName || '',
    dob: student.dob || '',
    birthRegNo: student.birthRegNo || '',
    gender,
    religion: student.religion || '',
    bloodGroup: student.bloodGroup || '',
    addressBn: formatStudentAddressBn(student),
    classNameBn: schoolClass?.nameBn || student.classId || '',
    section: student.section || 'ক',
    rollText: toBengaliRoll(student.roll),
    academicYear: student.academicYear || academicYear,
    portalUserId: student.portalUserId || '',
    guardianPhone: student.guardianPhone || '',
    conduct: 'অত্যন্ত উত্তম ও প্রশংসনীয়',
    reasonForLeaving: LEAVING_REASONS_BN[0],
    duesStatusText,
    lastExamTitle: lastExamTitle || 'বার্ষিক',
    lastResultText: combinedResult,
    nextClassText,
    attendanceNote: '',
    bodyText: '',
    footerNote: 'উক্ত প্রত্যয়নপত্রটি বিদ্যালয়ের মূল নথিপত্রের সাথে মিলিয়ে প্রদান করা হলো।',
    principalNameBn: principalNameBn || 'প্রিন্সিপাল',
    classTeacherNameBn,
    includePhoto: true,
    includeQr: true,
    showClassTeacherSign: certificateType === 'transfer',
    showOfficeSeal: true,
  };

  baseFields.bodyText = buildDefaultStudentCertificateBody(
    baseFields,
    certificateType,
    schoolName
  );

  return baseFields;
}

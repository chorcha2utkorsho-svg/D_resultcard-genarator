import { StaffAccount, StaffCertificateType } from '../types';
import { toBengaliNumber } from './bengali';
import { getDhakaTodayIso, normalizeStaffDesignation } from './staffDesignations';

export const CERTIFICATE_TITLES: Record<
  StaffCertificateType,
  { label: string; headingBn: string; subHeadingEn: string }
> = {
  experience: {
    label: 'অভিজ্ঞতা প্রত্যয়নপত্র',
    headingBn: 'অভিজ্ঞতা ও কর্মদক্ষতা প্রত্যয়নপত্র',
    subHeadingEn: 'EXPERIENCE & SERVICE CERTIFICATE',
  },
  service: {
    label: 'কর্মরত প্রত্যয়ন / পরিচয় সনদ',
    headingBn: 'কর্মরত পরিচয় ও দায়িত্ব প্রত্যয়নপত্র',
    subHeadingEn: 'CERTIFICATE OF CURRENT EMPLOYMENT',
  },
  character: {
    label: 'চারিত্রিক ও দক্ষতা প্রশংসাপত্র',
    headingBn: 'চারিত্রিক ও কর্মনিষ্ঠা প্রশংসাপত্র',
    subHeadingEn: 'CHARACTER & MERIT TESTIMONIAL',
  },
  partner_recognition: {
    label: 'উদ্যোক্তা / প্রবাসী অংশীদার সনদ',
    headingBn: 'প্রতিষ্ঠাতা শিক্ষা উদ্যোক্তা ও অংশীদারিত্ব সনদ',
    subHeadingEn: 'FOUNDING EDUCATION ENTREPRENEUR RECOGNITION',
  },
};

export function buildDefaultCertificateRefNo(
  staff: Pick<StaffAccount, 'staffCode'>,
  dateIso = getDhakaTodayIso()
): string {
  const cleanCode = String(staff.staffCode || 'STAFF').replace(/[^A-Z0-9]/gi, '');
  return `DLMA/CERT/${dateIso.slice(0, 4)}/${cleanCode || 'STAFF'}`;
}

export function buildDefaultCertificateBodyText(
  staff: StaffAccount,
  type: StaffCertificateType,
  schoolName: string
): string {
  const designation = staff.isExpatInvestor
    ? 'প্রবাসী শিক্ষা উদ্যোক্তা ও অংশীদার'
    : normalizeStaffDesignation(staff.designationBn);
  const fatherLine = staff.fatherOrHusbandName?.trim()
    ? `পিতা/স্বামী: ${staff.fatherOrHusbandName.trim()}`
    : '';
  const motherLine = staff.motherName?.trim()
    ? `মাতা: ${staff.motherName.trim()}`
    : '';
  const parentClause = [fatherLine, motherLine].filter(Boolean).join(', ');
  const identityStr = parentClause ? ` (${parentClause})` : '';
  const joiningStr = staff.joiningDate?.trim()
    ? toBengaliNumber(staff.joiningDate.trim())
    : 'প্রতিষ্ঠালগ্ন';
  const qualStr = staff.qualification?.trim()
    ? ` তাঁর শিক্ষাগত যোগ্যতা: ${staff.qualification.trim()}।`
    : '';
  const subjectStr = staff.subjectSpecialty?.trim()
    ? ` তিনি বিশেষভাবে ${staff.subjectSpecialty.trim()} বিষয়ে/ক্ষেত্রে দায়িত্ব পালন করছেন।`
    : '';
  const expYears =
    typeof staff.experienceYears === 'number' && staff.experienceYears > 0
      ? ` অত্র প্রতিষ্ঠানে তাঁর মোট ${toBengaliNumber(staff.experienceYears)} বছরের সক্রিয় অভিজ্ঞতা রয়েছে।`
      : '';

  if (type === 'partner_recognition') {
    const countryClause = staff.expatCountry?.trim()
      ? ` (${staff.expatCountry.trim()} প্রবাসী)`
      : '';
    return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${staff.nameBn}${identityStr}${countryClause} ${schoolName}-এর একজন সম্মানিত ${designation} (আইডি: ${staff.staffCode})। তিনি ${joiningStr} তারিখ থেকে অত্র প্রতিষ্ঠানের অবকাঠামোগত উন্নয়ন, শিক্ষার মানোন্নয়ন এবং সুশাসন প্রতিষ্ঠায় সক্রিয় ও নিষ্ঠাবান ভূমিকা পালন করে আসছেন। প্রতিষ্ঠানের প্রতি তাঁর আন্তরিক অবদান, নৈতিক দৃঢ়তা এবং উন্নয়নমূলক সহযোগিতা অত্যন্ত প্রশংসনীয়। আমরা তাঁর উত্তরোত্তর সমৃদ্ধি ও সুস্বাস্থ্য কামনা করি।`;
  }

  if (type === 'service') {
    return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${staff.nameBn}${identityStr} বর্তমানে ${schoolName}-এ '${designation}' পদে (আইডি নং: ${staff.staffCode}${
      staff.indexNo ? `, ইনডেক্স নং: ${staff.indexNo}` : ''
    }) নিয়মিত ও সক্রিয়ভাবে কর্মরত আছেন। তিনি ${joiningStr} তারিখ থেকে অত্র প্রতিষ্ঠানে নিষ্ঠা, সময়ানুবর্তিতা ও দায়িত্বশীলতার সাথে তাঁর অর্পিত দায়িত্ব পালন করে আসছেন।${qualStr}${subjectStr} প্রতিষ্ঠান সংক্রান্ত সকল দাপ্তরিক প্রয়োজনে এই প্রত্যয়নপত্রটি ব্যবহার করা যাবে।`;
  }

  if (type === 'character') {
    return `এই মর্মে সাদরে প্রশংসা ও প্রত্যয়ন করা যাচ্ছে যে, ${staff.nameBn}${identityStr} ${schoolName}-এর '${designation}' (আইডি: ${staff.staffCode}) হিসেবে ${joiningStr} তারিখ থেকে দায়িত্ব পালন করছেন। আমার জানা মতে, তিনি অত্যন্ত সৎ, নম্র, বিনয়ী ও উন্নত নৈতিক চরিত্রের অধিকারী। তাঁর কর্মদক্ষতা, নিয়মানুবর্তিতা এবং শিক্ষার্থী ও সহকর্মীদের সাথে সৌহার্দ্যপূর্ণ আচরণ প্রশংসার দাবিদার।${qualStr} অত্র প্রতিষ্ঠানের নিয়ম-শৃঙ্খলা পরিপন্থী কোনো কর্মকাণ্ডে তিনি কখনো জড়িত ছিলেন না।`;
  }

  return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${staff.nameBn}${identityStr} ${schoolName}-এ '${designation}' পদে (স্টাফ আইডি: ${staff.staffCode}${
    staff.indexNo ? `, ইনডেক্স: ${staff.indexNo}` : ''
  }) ${joiningStr} তারিখ থেকে অত্যন্ত দক্ষতা ও সুনামের সাথে দায়িত্ব পালন করে আসছেন।${expYears}${qualStr}${subjectStr} দায়িত্ব পালনকালে তিনি সময়ানুবর্তিতা, সততা এবং প্রাতিষ্ঠানিক শৃঙ্খলার অনন্য দৃষ্টান্ত স্থাপন করেছেন। তাঁর পেশাগত দক্ষতা ও চরিত্র অত্যন্ত সন্তোষজনক। আমরা তাঁর কর্মজীবনের সর্বাঙ্গীণ সাফল্য কামনা করি।`;
}

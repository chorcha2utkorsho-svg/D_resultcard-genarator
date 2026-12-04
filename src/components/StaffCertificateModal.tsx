import React, { useEffect, useMemo, useState } from 'react';
import { Award, Edit3, FileText, Printer, ShieldAlert, User, X } from 'lucide-react';
import { SchoolInfo, StaffAccount } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { toBengaliNumber } from '../utils/bengali';
import {
  getDhakaTodayIso,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import {
  getStaffProfileCompleteness,
  isValidStaffImageRef,
} from '../utils/staffProfile';

export type StaffCertificateType =
  | 'experience'
  | 'service'
  | 'character'
  | 'partner_recognition';

interface StaffCertificateModalProps {
  staff: StaffAccount;
  schoolInfo: SchoolInfo;
  principalSignatureUrl?: string;
  principalNameBn?: string;
  onClose: () => void;
  onOpenProfileEditor?: (staff: StaffAccount) => void;
}

const CERTIFICATE_TITLES: Record<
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

function buildDefaultBodyText(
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

  // experience
  return `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${staff.nameBn}${identityStr} ${schoolName}-এ '${designation}' পদে (স্টাফ আইডি: ${staff.staffCode}${
    staff.indexNo ? `, ইনডেক্স: ${staff.indexNo}` : ''
  }) ${joiningStr} তারিখ থেকে অত্যন্ত দক্ষতা ও সুনামের সাথে দায়িত্ব পালন করে আসছেন।${expYears}${qualStr}${subjectStr} দায়িত্ব পালনকালে তিনি সময়ানুবর্তিতা, সততা এবং প্রাতিষ্ঠানিক শৃঙ্খলার অনন্য দৃষ্টান্ত স্থাপন করেছেন। তাঁর পেশাগত দক্ষতা ও চরিত্র অত্যন্ত সন্তোষজনক। আমরা তাঁর কর্মজীবনের সর্বাঙ্গীণ সাফল্য কামনা করি।`;
}

export const StaffCertificateModal: React.FC<StaffCertificateModalProps> = ({
  staff,
  schoolInfo,
  principalSignatureUrl,
  principalNameBn = 'মিতু আক্তার',
  onClose,
  onOpenProfileEditor,
}) => {
  const categoryKey = resolveStaffCategoryKey(staff, staff.designationBn);
  const defaultType: StaffCertificateType =
    categoryKey === 'education_entrepreneur' || staff.isExpatInvestor
      ? 'partner_recognition'
      : 'experience';

  const todayIso = getDhakaTodayIso();
  const [certType, setCertType] = useState<StaffCertificateType>(defaultType);
  const [refNo, setRefNo] = useState(
    `DLMA/CERT/${todayIso.slice(0, 4)}/${staff.staffCode.replace(/[^A-Z0-9]/gi, '')}`
  );
  const [issueDate, setIssueDate] = useState(todayIso);
  const [includePhoto, setIncludePhoto] = useState(true);
  const [bodyText, setBodyText] = useState(() =>
    buildDefaultBodyText(staff, defaultType, schoolInfo.name || 'ডি-লিকন মডেল একাডেমী')
  );

  useEffect(() => {
    setBodyText(
      buildDefaultBodyText(staff, certType, schoolInfo.name || 'ডি-লিকন মডেল একাডেমী')
    );
  }, [staff, certType, schoolInfo.name]);

  const completeness = useMemo(() => getStaffProfileCompleteness(staff), [staff]);
  const hasPhoto = isValidStaffImageRef(staff.avatarUrl);
  const activeSig = principalSignatureUrl || schoolInfo.principalSignatureUrl;
  const certMeta = CERTIFICATE_TITLES[certType];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
      <div className="max-w-4xl mx-auto space-y-4 print:max-w-none print:space-y-0">
        {/* Control Bar (Hidden on Print) */}
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 shadow-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  অভিজ্ঞতা প্রত্যয়ন ও সনদপত্র — {staff.nameBn}
                </h2>
                <p className="text-xs text-slate-600">
                  মাস্টার প্রোফাইল থেকে ছবি, পিতা-মাতার নাম, এনআইডি, যোগদানের তারিখ ও স্বাক্ষর স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {onOpenProfileEditor && (
                <button
                  type="button"
                  onClick={() => onOpenProfileEditor(staff)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>প্রোফাইল এডিট</span>
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>A4 প্রিন্ট / PDF সেভ</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!completeness.isCertificateReady || !hasPhoto ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {hasPhoto ? '' : 'ছবি ও '}
                  প্রোফাইলের কিছু তথ্য এখনো অসম্পূর্ণ ({toBengaliNumber(completeness.percentage)}% সম্পূর্ণ)। প্রিন্ট করার আগে প্রোফাইল সম্পূর্ণ করলে সনদে সব তথ্য দেখাবে।
                </span>
              </div>
              {onOpenProfileEditor && (
                <button
                  type="button"
                  onClick={() => onOpenProfileEditor(staff)}
                  className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer"
                >
                  এখনই সম্পূর্ণ করুন
                </button>
              )}
            </div>
          ) : null}

          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                সনদের ধরন
              </label>
              <select
                value={certType}
                onChange={(e) => setCertType(e.target.value as StaffCertificateType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
              >
                {Object.entries(CERTIFICATE_TITLES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                স্মারক নং
              </label>
              <input
                type="text"
                value={refNo}
                onChange={(e) => setRefNo(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                প্রদানের তারিখ
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="flex items-end">
              <label className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePhoto}
                  onChange={(e) => setIncludePhoto(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>সদস্যের পাসপোর্ট ছবি যুক্ত করুন</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5" />
              <span>প্রত্যয়নপত্রের মূল বক্তব্য (প্রয়োজনে সম্পাদনা করুন)</span>
            </label>
            <textarea
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 leading-relaxed"
            />
          </div>
        </div>

        {/* Printable A4 Certificate Sheet */}
        <div
          className="bg-white mx-auto shadow-2xl print:shadow-none print:w-full relative"
          style={{
            width: '210mm',
            minHeight: '280mm',
            padding: '12mm 14mm',
            boxSizing: 'border-box',
            fontFamily: "'Kalpurush', 'Hind Siliguri', serif",
          }}
        >
          {/* Ornamental Double Border Frame */}
          <div className="border-4 border-[#091e42] p-1.5 h-full min-h-[256mm] flex flex-col justify-between">
            <div className="border-2 border-amber-600/80 p-6 sm:p-8 flex-1 flex flex-col justify-between">
              <div>
                {/* Institutional Letterhead */}
                <div className="flex items-center justify-between gap-4 border-b-2 border-[#091e42] pb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="p-1.5 rounded-full border-2 border-amber-500 bg-white shrink-0">
                      <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={62} />
                    </div>
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-bold text-[#091e42] tracking-wide">
                        {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-700 font-semibold mt-0.5">
                        {schoolInfo.address || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        স্থাপিত ও পরিচালিত: শিক্ষা উদ্যোক্তা পর্ষদ | মোবাইল: {toBengaliNumber(schoolInfo.phone || '')}
                        {schoolInfo.email ? ` | ইমেইল: ${schoolInfo.email}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Ref & Date */}
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mt-3 mb-5">
                  <div>
                    স্মারক নং: <span className="font-mono font-bold">{refNo}</span>
                  </div>
                  <div>
                    তারিখ: <span className="tabular-nums font-bold">{toBengaliNumber(issueDate)}</span>
                  </div>
                </div>

                {/* Certificate Banner + Attested Photo */}
                <div className="flex items-start justify-between gap-6 mb-6">
                  <div className="flex-1 text-center pt-2">
                    <div className="inline-block border-y-2 border-amber-600 px-6 py-2 bg-slate-50">
                      <div className="text-xl sm:text-2xl font-bold text-[#091e42]">
                        {certMeta.headingBn}
                      </div>
                      <div className="text-[11px] font-sans font-bold tracking-[0.18em] text-amber-800 uppercase mt-0.5">
                        {certMeta.subHeadingEn}
                      </div>
                    </div>
                  </div>

                  {includePhoto && (
                    <div className="shrink-0 text-center">
                      <div className="w-[102px] h-[124px] border-2 border-[#091e42] rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center shadow-xs">
                        {hasPhoto ? (
                          <img
                            src={staff.avatarUrl}
                            alt={staff.nameBn}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <div className="text-center text-slate-400 p-2">
                            <User className="w-8 h-8 mx-auto text-slate-300" />
                            <span className="text-[9px] block mt-1">ছবি সংযুক্ত নয়</span>
                          </div>
                        )}
                      </div>
                      <div className="text-[9px] font-bold text-slate-600 mt-1">সত্যায়িত ছবি</div>
                    </div>
                  )}
                </div>

                {/* Verified Personal Info Summary Box */}
                <div className="border border-slate-300 rounded-xl bg-slate-50/80 p-4 mb-6 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm">
                  <div>
                    <span className="text-slate-500 font-semibold">নাম (বাংলা): </span>
                    <span className="font-bold text-slate-900">{staff.nameBn}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold">পদবী: </span>
                    <span className="font-bold text-[#091e42]">
                      {staff.isExpatInvestor
                        ? 'প্রবাসী শিক্ষা উদ্যোক্তা'
                        : normalizeStaffDesignation(staff.designationBn)}
                    </span>
                  </div>
                  {staff.nameEn?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">নাম (ইংরেজি): </span>
                      <span className="font-semibold font-sans text-slate-900 uppercase">
                        {staff.nameEn}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500 font-semibold">স্টাফ / আইডি কোড: </span>
                    <span className="font-mono font-bold text-slate-900">{staff.staffCode}</span>
                  </div>
                  {staff.fatherOrHusbandName?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">পিতা / স্বামীর নাম: </span>
                      <span className="font-semibold text-slate-900">{staff.fatherOrHusbandName}</span>
                    </div>
                  )}
                  {staff.motherName?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">মাতার নাম: </span>
                      <span className="font-semibold text-slate-900">{staff.motherName}</span>
                    </div>
                  )}
                  {staff.nidNumber?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">জাতীয় পরিচয়পত্র (NID): </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {staff.nidNumber}
                      </span>
                    </div>
                  )}
                  {staff.joiningDate?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">যোগদানের তারিখ: </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {toBengaliNumber(staff.joiningDate)}
                      </span>
                    </div>
                  )}
                  {staff.qualification?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">শিক্ষাগত যোগ্যতা: </span>
                      <span className="font-semibold text-slate-900">{staff.qualification}</span>
                    </div>
                  )}
                  {staff.bloodGroup?.trim() && (
                    <div>
                      <span className="text-slate-500 font-semibold">রক্তের গ্রুপ: </span>
                      <span className="font-bold text-rose-700">{staff.bloodGroup}</span>
                    </div>
                  )}
                  {(staff.presentAddress?.trim() || staff.permanentAddress?.trim()) && (
                    <div className="col-span-2">
                      <span className="text-slate-500 font-semibold">ঠিকানা: </span>
                      <span className="text-slate-800">
                        {staff.presentAddress?.trim() || staff.permanentAddress?.trim()}
                      </span>
                    </div>
                  )}
                </div>

                {/* Formal Certificate Narrative */}
                <div className="text-[15px] sm:text-base leading-[1.95] text-slate-900 text-justify whitespace-pre-line px-1">
                  {bodyText}
                </div>
              </div>

              {/* Signatures & Official Seal Footer */}
              <div className="pt-14 flex items-end justify-between gap-6">
                <div className="text-center w-48">
                  <div className="h-12 flex items-end justify-center">
                    <span className="text-[11px] text-slate-400 italic">কার্যালয় সীলমোহর</span>
                  </div>
                  <div className="border-t border-slate-500 pt-1.5 text-xs font-bold text-slate-800">
                    প্রতিষ্ঠানের সীল ও যাচাইকরণ
                  </div>
                </div>

                <div className="text-center w-60">
                  <div className="h-14 flex items-end justify-center pb-1">
                    {activeSig && isValidStaffImageRef(activeSig) ? (
                      <img
                        src={activeSig}
                        alt="অধ্যক্ষের স্বাক্ষর"
                        className="max-h-12 max-w-[160px] object-contain"
                      />
                    ) : (
                      <div className="h-8" />
                    )}
                  </div>
                  <div className="border-t border-slate-700 pt-1.5">
                    <div className="text-sm font-bold text-[#091e42]">{principalNameBn}</div>
                    <div className="text-xs font-semibold text-slate-700">
                      প্রিন্সিপাল, {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

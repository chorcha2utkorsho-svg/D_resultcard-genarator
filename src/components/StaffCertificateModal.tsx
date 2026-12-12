import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Edit3,
  FileText,
  Lock,
  Printer,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  SchoolInfo,
  StaffAccount,
  StaffCertificateDetails,
  StaffCertificateType,
  StaffRequisition,
} from '../types';
import { SchoolLogo } from './SchoolLogo';
import { toBengaliNumber } from '../utils/bengali';
import {
  getDhakaTodayIso,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import {
  buildDefaultCertificateBodyText,
  buildDefaultCertificateRefNo,
  CERTIFICATE_TITLES,
} from '../utils/staffCertificate';
import {
  getStaffProfileCompleteness,
  isValidStaffImageRef,
} from '../utils/staffProfile';

export type { StaffCertificateType };

export type StaffCertificateModalMode =
  | 'official_issuer'
  | 'approved_staff_copy'
  | 'draft_locked_preview'
  | 'principal_review';

interface StaffCertificateModalProps {
  staff: StaffAccount;
  schoolInfo: SchoolInfo;
  principalSignatureUrl?: string;
  principalNameBn?: string;
  mode?: StaffCertificateModalMode;
  approvedRequisition?: StaffRequisition | null;
  reviewPendingRequisition?: StaffRequisition | null;
  onPrincipalApproveCertificate?: (
    req: StaffRequisition,
    updatedDetails: StaffCertificateDetails,
    reviewNote?: string
  ) => Promise<void>;
  onPrincipalRejectCertificate?: (
    req: StaffRequisition,
    reviewNote?: string
  ) => Promise<void>;
  isReviewBusy?: boolean;
  onClose: () => void;
  onOpenProfileEditor?: (staff: StaffAccount) => void;
}

export const StaffCertificateModal: React.FC<StaffCertificateModalProps> = ({
  staff,
  schoolInfo,
  principalSignatureUrl,
  principalNameBn = 'মিতু আক্তার',
  mode = 'official_issuer',
  approvedRequisition,
  reviewPendingRequisition,
  onPrincipalApproveCertificate,
  onPrincipalRejectCertificate,
  isReviewBusy = false,
  onClose,
  onOpenProfileEditor,
}) => {
  const categoryKey = resolveStaffCategoryKey(staff, staff.designationBn);
  const activeRequisition = reviewPendingRequisition || approvedRequisition || null;
  const reqDetails = activeRequisition?.certificateDetails;

  const defaultType: StaffCertificateType =
    reqDetails?.certificateType ||
    (categoryKey === 'education_entrepreneur' || staff.isExpatInvestor
      ? 'partner_recognition'
      : 'experience');

  const todayIso = getDhakaTodayIso();
  const [certType, setCertType] = useState<StaffCertificateType>(defaultType);
  const [refNo, setRefNo] = useState(
    reqDetails?.refNo || buildDefaultCertificateRefNo(staff, todayIso)
  );
  const [issueDate, setIssueDate] = useState(reqDetails?.issueDate || todayIso);
  const [includePhoto, setIncludePhoto] = useState(
    reqDetails?.includePhoto !== undefined ? reqDetails.includePhoto : true
  );
  const [bodyText, setBodyText] = useState(() =>
    reqDetails?.bodyText?.trim()
      ? reqDetails.bodyText
      : buildDefaultCertificateBodyText(
          staff,
          defaultType,
          schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'
        )
  );
  const [principalReviewNote, setPrincipalReviewNote] = useState('');

  const isApprovedCopy = mode === 'approved_staff_copy';
  const isDraftLocked = mode === 'draft_locked_preview';
  const isPrincipalReview = mode === 'principal_review';
  const isFieldsLocked = isApprovedCopy || isDraftLocked;

  // Keep modal synced if opening/updating a specific requisition
  useEffect(() => {
    if (reqDetails) {
      const t = reqDetails.certificateType || defaultType;
      setCertType(t);
      setRefNo(reqDetails.refNo || buildDefaultCertificateRefNo(staff, todayIso));
      setIssueDate(reqDetails.issueDate || todayIso);
      setIncludePhoto(reqDetails.includePhoto !== undefined ? reqDetails.includePhoto : true);
      setBodyText(
        reqDetails.bodyText?.trim()
          ? reqDetails.bodyText
          : buildDefaultCertificateBodyText(
              staff,
              t,
              schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'
            )
      );
    }
  }, [activeRequisition?.id]);

  // Only auto-regenerate default narrative in editable issuer / review mode when changing certificate type manually
  const handleCertTypeChange = (nextType: StaffCertificateType) => {
    setCertType(nextType);
    if (!isFieldsLocked) {
      setBodyText(
        buildDefaultCertificateBodyText(
          staff,
          nextType,
          schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'
        )
      );
    }
  };

  const completeness = useMemo(() => getStaffProfileCompleteness(staff), [staff]);
  const hasPhoto = isValidStaffImageRef(staff.avatarUrl);
  const activeSig = principalSignatureUrl || schoolInfo.principalSignatureUrl;
  const certMeta = CERTIFICATE_TITLES[certType] || CERTIFICATE_TITLES.experience;

  const isStrictlyApproved =
    mode === 'official_issuer' ||
    (isApprovedCopy && approvedRequisition?.status === 'approved');

  const isPrintLocked = !isStrictlyApproved;

  const handlePrint = () => {
    if (isPrintLocked) return;
    window.print();
  };

  const approvedPrincipalDisplay =
    reqDetails?.approvedByPrincipalName ||
    approvedRequisition?.reviewedByNameBn ||
    principalNameBn;

  const approvedDateDisplay = reqDetails?.approvedAt
    ? toBengaliNumber(reqDetails.approvedAt.slice(0, 10))
    : toBengaliNumber(issueDate);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
      <div className="max-w-4xl mx-auto space-y-4 print:max-w-none print:space-y-0">
        {/* Control Bar (Hidden on Print) */}
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 shadow-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isApprovedCopy
                    ? 'bg-emerald-100 text-emerald-800'
                    : isDraftLocked
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isApprovedCopy ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : isDraftLocked ? (
                  <Lock className="w-5 h-5" />
                ) : (
                  <Award className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {isPrincipalReview
                    ? `প্রত্যয়নপত্র যাচাই ও অনুমোদন — ${staff.nameBn}`
                    : isDraftLocked
                    ? `প্রত্যয়নপত্রের খসড়া প্রিভিউ (প্রিন্ট লক) — ${staff.nameBn}`
                    : `অভিজ্ঞতা প্রত্যয়ন ও সনদপত্র — ${staff.nameBn}`}
                </h2>
                <p className="text-xs text-slate-600">
                  {isApprovedCopy
                    ? `প্রিন্সিপাল কর্তৃক অনুমোদিত ও স্বাক্ষরিত (${approvedPrincipalDisplay}) · প্রিন্ট ও PDF ডাউনলোড সক্রিয়`
                    : isDraftLocked
                    ? 'প্রিন্সিপালের চূড়ান্ত অনুমোদনের আগে এই সনদটি প্রিন্ট বা ডাউনলোড করা যাবে না'
                    : isPrincipalReview
                    ? 'আবেদনকারীর তথ্য, স্মারক নং ও বক্তব্য যাচাই করে অনুমোদন দিলে শিক্ষক প্রিন্ট করতে পারবেন'
                    : 'মাস্টার প্রোফাইল থেকে ছবি, পিতা-মাতার নাম, এনআইডি, যোগদানের তারিখ ও স্বাক্ষর স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenProfileEditor && !isApprovedCopy && (
                <button
                  type="button"
                  onClick={() => onOpenProfileEditor(staff)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>প্রোফাইল এডিট</span>
                </button>
              )}

              {!isPrincipalReview && (
                <button
                  type="button"
                  disabled={isPrintLocked}
                  onClick={handlePrint}
                  title={
                    isPrintLocked
                      ? 'প্রিন্সিপাল অনুমোদন করার পর প্রিন্ট বাটন সক্রিয় হবে'
                      : 'A4 প্রিন্ট বা PDF সেভ করুন'
                  }
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-xs ${
                    isPrintLocked
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
                      : 'bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 cursor-pointer'
                  }`}
                >
                  {isPrintLocked ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>প্রিন্ট লক (অনুমোদন প্রয়োজন)</span>
                    </>
                  ) : (
                    <>
                      <Printer className="w-4 h-4" />
                      <span>A4 প্রিন্ট / PDF সেভ</span>
                    </>
                  )}
                </button>
              )}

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

          {isApprovedCopy && approvedRequisition && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  <strong>প্রিন্সিপাল অনুমোদিত অফিসিয়াল কপি:</strong> স্মারক নং{' '}
                  <span className="font-mono font-bold">{refNo}</span> · তারিখ:{' '}
                  <span className="tabular-nums font-semibold">{approvedDateDisplay}</span> · অনুমোদনকারী:{' '}
                  <strong>{approvedPrincipalDisplay}</strong>
                </span>
              </div>
              {reqDetails?.purposeBn && (
                <span className="text-[11px] font-semibold text-emerald-800">
                  কারণ: {reqDetails.purposeBn}
                </span>
              )}
            </div>
          )}

          {isDraftLocked && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-950">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                এটি শুধুমাত্র প্রিভিউ খসড়া। অধ্যক্ষ (প্রিন্সিপাল) রিকুইজিশনটি অনুমোদন করার পরই স্বাক্ষর ও স্মারক নং যুক্ত হয়ে প্রিন্টযোগ্য অফিসিয়াল কপি আনলক হবে।
              </span>
            </div>
          )}

          {isPrincipalReview && reviewPendingRequisition && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-indigo-950">
                  <span className="font-bold">আবেদনকারীর উদ্দেশ্য / কারণ: </span>
                  <span>
                    {reqDetails?.purposeBn || reviewPendingRequisition.description}
                  </span>
                </div>
                <span className="font-semibold text-indigo-800">
                  আবেদন আইডি: {reviewPendingRequisition.requestedByStaffCode || staff.staffCode}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  value={principalReviewNote}
                  onChange={(e) => setPrincipalReviewNote(e.target.value)}
                  maxLength={250}
                  placeholder="প্রিন্সিপালের মন্তব্য বা নির্দেশনা (ঐচ্ছিক; প্রত্যাখ্যান করলে কারণ লিখুন)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                />
                <div className="flex items-center gap-2 shrink-0">
                  {onPrincipalApproveCertificate && (
                    <button
                      type="button"
                      disabled={isReviewBusy}
                      onClick={() =>
                        onPrincipalApproveCertificate(
                          reviewPendingRequisition,
                          {
                            certificateType: certType,
                            purposeBn: reqDetails?.purposeBn || reviewPendingRequisition.description,
                            refNo: refNo.trim() || buildDefaultCertificateRefNo(staff, issueDate),
                            issueDate,
                            bodyText: bodyText.trim(),
                            includePhoto,
                          },
                          principalReviewNote.trim() || undefined
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isReviewBusy ? 'সংরক্ষণ হচ্ছে...' : 'প্রিন্সিপাল অনুমোদন ও স্বাক্ষর দিন'}</span>
                    </button>
                  )}
                  {onPrincipalRejectCertificate && (
                    <button
                      type="button"
                      disabled={isReviewBusy}
                      onClick={() =>
                        onPrincipalRejectCertificate(
                          reviewPendingRequisition,
                          principalReviewNote.trim() || undefined
                        )
                      }
                      className="px-3.5 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>প্রত্যাখ্যান</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {!completeness.isCertificateReady || !hasPhoto ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {hasPhoto ? '' : 'ছবি ও '}
                  প্রোফাইলের কিছু তথ্য এখনো অসম্পূর্ণ ({toBengaliNumber(completeness.percentage)}% সম্পূর্ণ)। প্রোফাইল সম্পূর্ণ করলে সনদে সব তথ্য দেখাবে।
                </span>
              </div>
              {onOpenProfileEditor && !isApprovedCopy && (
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

          {/* Controls (Locked/Read-only for teachers when viewing approved copy or locked draft) */}
          {!isFieldsLocked && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    সনদের ধরন
                  </label>
                  <select
                    value={certType}
                    onChange={(e) => handleCertTypeChange(e.target.value as StaffCertificateType)}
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
            </>
          )}
        </div>

        {/* Printable A4 Certificate Sheet (Hidden in print mode if unapproved!) */}
        <div
          className={`bg-white mx-auto shadow-2xl print:shadow-none print:w-full relative ${
            isPrintLocked ? 'print:hidden select-none' : ''
          }`}
          style={{
            width: '210mm',
            minHeight: '280mm',
            padding: '12mm 14mm',
            boxSizing: 'border-box',
            fontFamily: "'Kalpurush', 'Hind Siliguri', serif",
          }}
        >
          {/* Draft Watermark Overlay when not yet approved */}
          {isDraftLocked && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden"
            >
              <div className="-rotate-24 border-4 border-rose-600/35 bg-white/75 px-8 py-4 rounded-2xl text-center shadow-sm">
                <div className="text-2xl sm:text-3xl font-bold text-rose-700/65">
                  খসড়া প্রিভিউ — প্রিন্টযোগ্য নয়
                </div>
                <div className="text-xs font-sans font-bold text-rose-700/60 mt-1">
                  অধ্যক্ষ (প্রিন্সিপাল) অনুমোদন না করা পর্যন্ত এটি আন-অফিসিয়াল
                </div>
              </div>
            </div>
          )}

          {/* Ornamental Double Border Frame */}
          <div className="border-4 border-[#091e42] p-1.5 h-full min-h-[256mm] flex flex-col justify-between relative z-10">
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
                    স্মারক নং:{' '}
                    <span className="font-mono font-bold">
                      {isDraftLocked ? 'অপেক্ষমান (অনুমোদনের পর নির্ধারিত হবে)' : refNo}
                    </span>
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
                <div className="text-center w-56">
                  <div className="h-12 flex flex-col items-center justify-end pb-1">
                    {isStrictlyApproved && approvedRequisition ? (
                      <span className="text-[10px] font-sans font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        ডিজিটাল অনুমোদন ✓ ({approvedDateDisplay})
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">কার্যালয় সীলমোহর</span>
                    )}
                  </div>
                  <div className="border-t border-slate-500 pt-1.5 text-xs font-bold text-slate-800">
                    প্রতিষ্ঠানের সীল ও যাচাইকরণ
                  </div>
                </div>

                <div className="text-center w-64">
                  <div className="h-14 flex items-end justify-center pb-1">
                    {isDraftLocked ? (
                      <span className="text-[11px] font-sans font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
                        অধ্যক্ষের স্বাক্ষর অপেক্ষমান
                      </span>
                    ) : activeSig && isValidStaffImageRef(activeSig) ? (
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
                    <div className="text-sm font-bold text-[#091e42]">
                      {isApprovedCopy ? approvedPrincipalDisplay : principalNameBn}
                    </div>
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

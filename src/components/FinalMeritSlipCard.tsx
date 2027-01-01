import React, { useRef } from 'react';
import { Camera, Download, User } from 'lucide-react';
import { FinalMeritStudentSummary, SchoolInfo, StaffAccount } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { getStudentPortalId, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { formatSlipMarkDisplay } from '../utils/finalMeritSlip';
import { isValidStaffImageRef, resolvePrincipalSignatureUrl } from '../utils/staffProfile';

interface FinalMeritSlipCardProps {
  summary: FinalMeritStudentSummary;
  schoolInfo: SchoolInfo;
  staffAccounts?: StaffAccount[];
  classNameTitle: string;
  academicYear: string;
  issueDateBn?: string;
  isPrintMode?: boolean;
  onDownloadPdf?: () => void;
  isExportingPdf?: boolean;
  onPhotoUpload?: (studentId: string, base64: string) => void;
}

export const FinalMeritSlipCard: React.FC<FinalMeritSlipCardProps> = ({
  summary,
  schoolInfo,
  staffAccounts = [],
  classNameTitle,
  academicYear,
  issueDateBn = '',
  isPrintMode = false,
  onDownloadPdf,
  isExportingPdf = false,
  onPhotoUpload,
}) => {
  const { student, slip } = summary;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const principalSignatureUrl = resolvePrincipalSignatureUrl(staffAccounts, schoolInfo);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onPhotoUpload) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        onPhotoUpload(student.id, base64);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      id={`final-merit-slip-card-${student.id}`}
      className={`final-merit-slip-page bg-white text-black font-sans box-border ${
        isPrintMode
          ? 'p-6 sm:p-8 mx-auto w-full border-2 border-black'
          : 'p-6 sm:p-9 rounded-lg shadow-md border-2 border-slate-800 max-w-4xl mx-auto my-2'
      }`}
      style={{
        width: '100%',
        maxWidth: '820px',
        backgroundColor: '#ffffff',
        color: '#000000',
        minHeight: '860px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div>
        {!isPrintMode && onDownloadPdf && (
          <div className="no-print flex items-center justify-between pb-3 mb-4 border-b border-slate-200">
            <span className="text-xs font-bold text-slate-600">
              একক অফিসিয়াল চূড়ান্ত মেধাক্রম ও প্রমোশন পত্র প্রিভিউ
            </span>
            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              {isExportingPdf ? 'পিডিএফ তৈরি হচ্ছে...' : 'পিডিএফ ডাউনলোড'}
            </button>
          </div>
        )}

        {/* OFFICIAL SCHOOL LETTERHEAD */}
        <div className="flex items-center justify-between pb-2.5">
          <div className="flex-shrink-0 mr-3">
            <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={98} />
          </div>

          <div className="flex-grow text-center px-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-black mb-1 font-serif">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </h1>
            <p className="text-sm sm:text-base font-medium text-black">
              {schoolInfo.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
            </p>
            <p className="text-sm font-semibold text-black mt-0.5">
              {schoolInfo.established || 'স্থাপিত:২০১৮'}
            </p>
            <p className="text-sm font-medium text-black">
              মোবাইল নম্বর: {toBengaliNumber(schoolInfo.phone || '০১৩১৩১৫৯৪৫৯')}
            </p>
            <p className="text-xs sm:text-sm text-black">
              ই-মেইল:-{schoolInfo.email || 'contact.dlikonmodelacademy@gmail.com'}
            </p>
          </div>

          <div className="flex-shrink-0 ml-3 flex flex-col items-center">
            <div
              onClick={() => onPhotoUpload && fileInputRef.current?.click()}
              title={onPhotoUpload ? 'ছবি পরিবর্তন বা আপলোড করতে ক্লিক করুন' : undefined}
              className={`w-[85px] h-[105px] border-2 border-black bg-slate-50 flex items-center justify-center overflow-hidden relative ${
                onPhotoUpload ? 'cursor-pointer hover:border-indigo-700' : ''
              }`}
              style={{ width: '85px', height: '105px', boxSizing: 'border-box' }}
            >
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.nameBn}
                  className="w-full h-full object-cover block"
                />
              ) : (
                <div className="text-center p-1 text-slate-400 flex flex-col items-center justify-center">
                  <User className="w-8 h-8 mx-auto mb-1 text-slate-400" />
                  <span className="text-[10px] font-bold block text-slate-600 leading-tight">ছবি নেই</span>
                </div>
              )}

              {onPhotoUpload && (
                <div className="no-print absolute inset-0 bg-black/60 opacity-0 hover:opacity-100 flex flex-col items-center justify-center text-white transition-opacity duration-150">
                  <Camera className="w-5 h-5 text-amber-300" />
                  <span className="text-[9px] font-bold mt-1">আপলোড</span>
                </div>
              )}
            </div>
            <span className="text-[10px] font-bold text-black mt-1 font-serif">শিক্ষার্থীর ছবি</span>
            {onPhotoUpload && (
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                tabIndex={-1}
              />
            )}
          </div>
        </div>

        {/* DOUBLE HORIZONTAL LINE */}
        <div className="w-full my-2.5">
          <div className="h-[2px] bg-black w-full"></div>
          <div className="h-[1px] bg-black w-full mt-[2px]"></div>
        </div>

        {/* DOCUMENT TITLE */}
        <div className="text-center my-5">
          <h2 className="inline-block text-xl sm:text-2xl font-bold text-black font-serif border-b-2 border-black pb-1 px-4">
            চূড়ান্ত মেধাক্রম ও প্রমোশন পত্র — শিক্ষাবর্ষ {toBengaliNumber(academicYear || '2026')} ইং
          </h2>
        </div>

        {/* STUDENT IDENTITY & PROMOTION BOX */}
        <div className="border border-black bg-slate-50/40 px-4 py-3 mb-5 grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-sm sm:text-base font-serif">
          <div className="font-bold text-black">
            শিক্ষার্থীর নাম: <span className="font-extrabold">{student.nameBn}</span>
          </div>
          <div className="font-bold text-black sm:text-right">
            বর্তমান রোল: <span className="font-extrabold">{toBengaliRoll(student.roll)}</span>
            {student.section ? (
              <span className="ml-2 font-semibold">({student.section} শাখা)</span>
            ) : null}
          </div>
          <div className="font-bold text-black">
            বর্তমান শ্রেণি: <span className="font-extrabold">{classNameTitle}</span>
          </div>
          <div className="font-bold text-black sm:text-right">
            উত্তীর্ণ শ্রেণি: <span className="font-extrabold">{summary.nextClassDisplay}</span>
          </div>
          <div className="text-xs sm:text-sm font-semibold text-black">
            পোর্টাল আইডি: <span className="font-mono font-bold">{getStudentPortalId(student)}</span>
          </div>
          {(issueDateBn || slip?.issueDateBn) && (
            <div className="text-xs sm:text-sm font-semibold text-black sm:text-right">
              প্রকাশ ও প্রদানের তারিখ: <span className="font-bold">{issueDateBn || slip?.issueDateBn}</span>
            </div>
          )}
        </div>

        {/* EXACT 6-COLUMN SUMMARY TABLE + REMARKS TABLE FROM REFERENCE */}
        <div className="w-full my-4">
          <table
            className="w-full border-collapse border border-black text-center font-serif"
            style={{ border: '1.5px solid #000000' }}
          >
            <thead>
              <tr className="bg-slate-100/80 border-b border-black text-sm sm:text-base font-bold text-black">
                <th className="border-r border-black py-3 px-2 w-[16.6%]">১ম সেমি মোট</th>
                <th className="border-r border-black py-3 px-2 w-[16.6%]">২য় সেমি মোট</th>
                <th className="border-r border-black py-3 px-2 w-[16.6%]">৩য় সেমি মোট</th>
                <th className="border-r border-black py-3 px-2 w-[16.8%]">সর্বমোট</th>
                <th className="border-r border-black py-3 px-2 w-[16.7%]">মেধাক্রম</th>
                <th className="py-3 px-2 w-[16.7%]">পরবর্তী রোল</th>
              </tr>
            </thead>
            <tbody>
              {/* Values Row */}
              <tr className="border-b border-black text-base sm:text-lg font-bold text-black">
                <td className="border-r border-black py-5 px-2 tabular-nums">
                  {formatSlipMarkDisplay(summary.sem1Value)}
                </td>
                <td className="border-r border-black py-5 px-2 tabular-nums">
                  {formatSlipMarkDisplay(summary.sem2Value)}
                </td>
                <td className="border-r border-black py-5 px-2 tabular-nums">
                  {formatSlipMarkDisplay(summary.sem3Value)}
                </td>
                <td className="border-r border-black py-5 px-2 text-lg sm:text-xl font-extrabold tabular-nums">
                  {formatSlipMarkDisplay(summary.grandTotal)}
                </td>
                <td className="border-r border-black py-5 px-2 text-lg sm:text-xl font-extrabold">
                  {summary.meritPositionDisplay}
                </td>
                <td className="py-5 px-2 text-lg sm:text-xl font-extrabold">
                  {summary.nextRollDisplay}
                </td>
              </tr>

              {/* Teacher Remarks Row */}
              <tr className="border-b border-black text-left align-top">
                <td
                  colSpan={2}
                  className="border-r border-black py-4 px-3 font-bold text-sm sm:text-base bg-slate-50/60"
                >
                  শিক্ষকের মন্তব্য
                </td>
                <td
                  colSpan={4}
                  className="py-4 px-4 text-sm sm:text-base leading-relaxed min-h-[78px]"
                  style={{ height: '78px' }}
                >
                  {summary.teacherComment ? (
                    <span className="font-medium text-black whitespace-pre-line">
                      {summary.teacherComment}
                    </span>
                  ) : (
                    <span className="text-slate-400 text-xs no-print">
                      (কোনো মন্তব্য লেখা হয়নি — হাতে লেখার বা ড্যাশবোর্ড থেকে যুক্ত করার স্থান)
                    </span>
                  )}
                </td>
              </tr>

              {/* Guardian Remarks Row */}
              <tr className="text-left align-top">
                <td
                  colSpan={2}
                  className="border-r border-black py-4 px-3 font-bold text-sm sm:text-base bg-slate-50/60"
                >
                  অভিভাবকের মন্তব্য
                </td>
                <td
                  colSpan={4}
                  className="py-4 px-4 text-sm sm:text-base leading-relaxed min-h-[78px]"
                  style={{ height: '78px' }}
                >
                  {summary.guardianComment ? (
                    <div className="space-y-1">
                      <p className="font-medium text-black whitespace-pre-line">
                        {summary.guardianComment}
                      </p>
                      {(slip?.guardianCommentBy || slip?.guardianCommentAt) && (
                        <p className="text-[11px] text-slate-600">
                          — {slip?.guardianCommentBy || 'অভিভাবক'}
                          {slip?.guardianCommentAt
                            ? ` (${new Date(slip.guardianCommentAt).toLocaleDateString('bn-BD')})`
                            : ''}
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-400 text-xs no-print">
                      {summary.guardianCommentEnabled
                        ? '(অভিভাবক পোর্টালে মন্তব্য লেখার অপশন সক্রিয় আছে)'
                        : '(অভিভাবকের স্বাক্ষর ও মন্তব্যের স্থান)'}
                    </span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3-COLUMN SIGNATURE BLOCK */}
      <div className="w-full pt-10 pb-2 mt-5 break-inside-avoid">
        <div
          className="border border-black grid grid-cols-3 text-center text-xs sm:text-sm font-bold text-black font-serif"
          style={{ border: '1.5px solid #000000' }}
        >
          <div className="border-r border-black pt-12 pb-2.5 px-2 flex flex-col items-center justify-end">
            <div className="w-36 border-b border-dotted border-black mb-1.5"></div>
            <span>শ্রেণি শিক্ষকের স্বাক্ষর</span>
          </div>

          <div className="border-r border-black pt-12 pb-2.5 px-2 flex flex-col items-center justify-end relative">
            {principalSignatureUrl ? (
              <div className="absolute top-1 h-11 flex items-center justify-center pointer-events-none">
                <img
                  src={principalSignatureUrl}
                  alt="প্রধান শিক্ষকের স্বাক্ষর"
                  className="max-h-10 object-contain"
                />
              </div>
            ) : null}
            <div className="w-36 border-b border-dotted border-black mb-1.5"></div>
            <span>প্রধান শিক্ষকের স্বাক্ষর</span>
          </div>

          <div className="pt-12 pb-2.5 px-2 flex flex-col items-center justify-end relative">
            {isValidStaffImageRef(slip?.guardianSignatureUrl) ? (
              <div className="absolute top-1 h-11 flex items-center justify-center pointer-events-none">
                <img
                  src={slip!.guardianSignatureUrl!}
                  alt="অভিভাবকের স্বাক্ষর"
                  className="max-h-10 object-contain"
                />
              </div>
            ) : null}
            <div className="w-36 border-b border-dotted border-black mb-1.5"></div>
            <span>অভিভাবকের স্বাক্ষর</span>
          </div>
        </div>
      </div>
    </div>
  );
};

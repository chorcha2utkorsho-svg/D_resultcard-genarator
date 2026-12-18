import React, { useRef } from 'react';
import { Download, User, Camera } from 'lucide-react';
import { CalculatedStudentResult, SchoolInfo } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { roundMarkClean } from '../utils/examRecordsMerge';

interface MarksheetCardProps {
  result: CalculatedStudentResult;
  schoolInfo: SchoolInfo;
  classNameTitle?: string;
  isPrintMode?: boolean;
  onDownloadPdf?: () => void;
  isExportingPdf?: boolean;
  onPhotoUpload?: (studentId: string, base64: string) => void;
}

export const MarksheetCard: React.FC<MarksheetCardProps> = ({
  result,
  schoolInfo,
  classNameTitle = '',
  isPrintMode = false,
  onDownloadPdf,
  isExportingPdf = false,
  onPhotoUpload,
}) => {
  const { student, subjectRows, totalFullMarks, grandTotalObtained, gpa, meritPositionBn } = result;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const termTotalsEntered = [
    result.sem1TotalObtained,
    result.sem2TotalObtained,
    result.sem3TotalObtained,
  ].filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
  const combinedSemTotal =
    termTotalsEntered.length >= 2
      ? roundMarkClean(termTotalsEntered.reduce((sum, val) => sum + val, 0))
      : null;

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
      id={`marksheet-card-${result.student.id}`}
      className={`marksheet-page bg-white text-black font-sans box-border ${
        isPrintMode
          ? 'p-4 mx-auto w-full'
          : 'p-5 sm:p-6 rounded-lg shadow-md border border-slate-300 max-w-4xl mx-auto my-3'
      }`}
      style={{
        width: '100%',
        maxWidth: '820px',
        backgroundColor: '#ffffff',
        color: '#000000',
        minHeight: isPrintMode ? undefined : '920px',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div>
        {!isPrintMode && onDownloadPdf && (
          <div className="no-print flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200">
            <span className="text-xs font-bold text-slate-500">
              অফিসিয়াল একাডেমিক প্রোগ্রেস রিপোর্ট
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDownloadPdf();
              }}
              disabled={isExportingPdf}
              className="inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              title="এই প্রোগ্রেস কার্ডটি উচ্চমানের PDF ফরম্যাটে ডাউনলোড করুন"
            >
              <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              কার্ডটি PDF ডাউনলোড করুন
            </button>
          </div>
        )}

        {/* HEADER SECTION - BALANCED WITH SCHOOL LOGO ON LEFT & STUDENT PHOTO ON RIGHT */}
        <div className="flex items-center justify-between pb-1 print:pb-0.5">
          {/* Logo on the left */}
          <div className="flex-shrink-0 mr-3">
            <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={78} />
          </div>

          {/* School Name and Info in center */}
          <div className="flex-grow text-center px-2 leading-tight">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-black mb-0.5 font-serif">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-black">
              {schoolInfo.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-black">
              {schoolInfo.established || 'স্থাপিত:২০১৮'}
            </p>
            <p className="text-xs sm:text-sm font-medium text-black">
              মোবাইল নম্বর: {toBengaliNumber(schoolInfo.phone || '০১৩১৩১৫৯৪৫৯')}
            </p>
            <p className="text-xs text-black">
              ই-মেইল:-{schoolInfo.email || 'contact.dlikonmodelacademy@gmail.com'}
            </p>
          </div>

          {/* Student Passport Photo on the Right */}
          <div className="flex-shrink-0 ml-3 flex flex-col items-center">
            <div
              onClick={() => onPhotoUpload && fileInputRef.current?.click()}
              title={onPhotoUpload ? 'ছবি পরিবর্তন বা আপলোড করতে ক্লিক করুন' : undefined}
              className={`w-[72px] h-[86px] border-2 border-black bg-slate-50 flex items-center justify-center overflow-hidden relative shadow-xs ${
                onPhotoUpload ? 'cursor-pointer hover:border-indigo-600' : ''
              }`}
              style={{ width: '72px', height: '86px', boxSizing: 'border-box' }}
            >
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.nameBn}
                  className="w-full h-full object-cover block"
                />
              ) : (
                <div className="text-center p-1 text-slate-400 flex flex-col items-center justify-center">
                  <User className="w-7 h-7 mx-auto mb-0.5 text-slate-400" />
                  <span className="text-[9px] font-bold block text-slate-600 leading-tight">ছবি নেই</span>
                  {onPhotoUpload && (
                    <span className="no-print text-[8px] text-indigo-600 underline mt-0.5">আপলোড</span>
                  )}
                </div>
              )}

              {onPhotoUpload && (
                <div
                  className="no-print absolute inset-0 bg-black/60 opacity-0 hover:opacity-100 flex flex-col items-center justify-center text-white transition-opacity duration-150"
                >
                  <Camera className="w-5 h-5 text-amber-300" />
                  <span className="text-[9px] font-bold mt-1">আপলোড</span>
                </div>
              )}
            </div>
            <span className="text-[9px] font-bold text-black mt-0.5 font-serif">শিক্ষার্থীর ছবি</span>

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

        {/* DOUBLE BORDER LINE */}
        <div className="w-full my-1">
          <div className="h-[2px] bg-black w-full"></div>
          <div className="h-[1px] bg-black w-full mt-[2px]"></div>
        </div>

        {/* EXAM TITLE, STUDENT INFO & GRADING SCALE ROW */}
        <div className="flex flex-col sm:flex-row justify-between items-start my-1.5 print:my-1 gap-3">
          {/* Left Side: Exam and Student Details */}
          <div className="space-y-1 pt-0.5">
            <h2 className="text-lg sm:text-xl font-bold text-black font-serif">
              {result.examTitle}- {toBengaliNumber(result.academicYear)} ইং
            </h2>
            <div className="text-sm sm:text-base font-bold text-black">
              <span>নাম: {student.nameBn}</span>
              <span className="ml-3">রোল:- {toBengaliRoll(student.roll)}</span>
              {student.section && <span className="ml-2">({student.section} শাখা)</span>}
            </div>
            <div className="text-sm sm:text-base font-bold text-black">
              শ্রেণি: {classNameTitle || 'চতুর্থ'}।
            </div>
          </div>

          {/* Right Side: Compact Grading Scale Table */}
          <div className="self-end sm:self-auto flex-shrink-0">
            <table
              className="text-[10.5px] text-center border-collapse border border-black"
              style={{ width: '176px' }}
            >
              <thead>
                <tr className="bg-slate-50 font-bold border-b border-black">
                  <th className="border-r border-black py-0.5 px-1 font-semibold">Number</th>
                  <th className="border-r border-black py-0.5 px-1 font-semibold">Point</th>
                  <th className="py-0.5 px-1 font-semibold">GPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black text-[10px] leading-tight tabular-nums">
                <tr>
                  <td className="border-r border-black py-[1px]">80-100</td>
                  <td className="border-r border-black py-[1px]">5.00</td>
                  <td className="py-[1px] font-bold">A+</td>
                </tr>
                <tr>
                  <td className="border-r border-black py-[1px]">70-79</td>
                  <td className="border-r border-black py-[1px]">4.00</td>
                  <td className="py-[1px] font-bold">A</td>
                </tr>
                <tr>
                  <td className="border-r border-black py-[1px]">60-69</td>
                  <td className="border-r border-black py-[1px]">3.50</td>
                  <td className="py-[1px] font-bold">A-</td>
                </tr>
                <tr>
                  <td className="border-r border-black py-[1px]">50-59</td>
                  <td className="border-r border-black py-[1px]">3.00</td>
                  <td className="py-[1px] font-bold">B</td>
                </tr>
                <tr>
                  <td className="border-r border-black py-[1px]">40-49</td>
                  <td className="border-r border-black py-[1px]">2.00</td>
                  <td className="py-[1px] font-bold">C</td>
                </tr>
                <tr>
                  <td className="border-r border-black py-[1px]">33-40</td>
                  <td className="border-r border-black py-[1px]">1.00</td>
                  <td className="py-[1px] font-bold">D</td>
                </tr>
                <tr>
                  <td className="border-r border-black py-[1px]">0-32</td>
                  <td className="border-r border-black py-[1px]">0.00</td>
                  <td className="py-[1px] font-bold">F</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* MAIN SUBJECT MARKS TABLE */}
        <div className="w-full my-1.5 print:my-1 overflow-x-auto">
          <table
            className="w-full text-xs sm:text-[13px] border-collapse border border-black text-center tabular-nums"
            style={{ border: '1.5px solid black' }}
          >
            <thead>
              <tr className="border-b border-black font-bold text-[11px] sm:text-xs bg-slate-50">
                <th className="border-r border-black py-1 px-2 text-left w-[30%]">বিষয়</th>
                <th className="border-r border-black py-1 px-1 w-[11%]">মোট নম্বর</th>
                <th className="border-r border-black py-1 px-1 w-[11%]">প্রাপ্ত নম্বর</th>
                <th className="border-r border-black py-1 px-1 w-[12%]">প্রাপ্ত নম্বরের ৮০%</th>
                <th className="border-r border-black py-1 px-1 w-[12%]">মাসিক পরীক্ষার ২০%</th>
                <th className="border-r border-black py-1 px-1 w-[12%] font-bold">মোট প্রাপ্ত নম্বর</th>
                <th className="py-1 px-1 w-[12%]">শ্রেণি সর্বোচ্চ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black text-xs sm:text-[13px]">
              {subjectRows.map((row) => (
                <tr key={row.subject.id} className="hover:bg-slate-50/50">
                  <td className="border-r border-black py-0.5 print:py-[3px] px-2 text-left font-medium">
                    {row.subject.nameBn}
                  </td>
                  <td className="border-r border-black py-0.5 print:py-[3px] px-1 font-medium">
                    {toBengaliNumber(row.fullMarks)}
                  </td>
                  <td className="border-r border-black py-0.5 print:py-[3px] px-1">
                    {row.obtainedMarks !== null ? toBengaliNumber(row.obtainedMarks) : ''}
                  </td>
                  <td className="border-r border-black py-0.5 print:py-[3px] px-1">
                    {row.marks80 !== null ? toBengaliNumber(row.marks80) : ''}
                  </td>
                  <td className="border-r border-black py-0.5 print:py-[3px] px-1">
                    {row.monthly20 !== null ? toBengaliNumber(row.monthly20) : ''}
                  </td>
                  <td className="border-r border-black py-0.5 print:py-[3px] px-1 font-bold">
                    {row.totalObtained !== null ? toBengaliNumber(row.totalObtained) : ''}
                  </td>
                  <td className="py-0.5 print:py-[3px] px-1 font-medium">
                    {row.classHighest !== null ? toBengaliNumber(row.classHighest) : ''}
                  </td>
                </tr>
              ))}

              {result.isTotalMarksOnly && (
                <tr className="bg-amber-50/50 text-[11px] text-slate-700 italic">
                  <td colSpan={7} className="py-1 px-2 text-center">
                    এই সাময়িক পরীক্ষায় বিষয়ভিত্তিক বিভাজন ছাড়া সরাসরি সামগ্রিক প্রাপ্ত মোট নম্বর ({toBengaliNumber(grandTotalObtained)}) সংরক্ষিত আছে।
                  </td>
                </tr>
              )}

              {/* TOTAL MARKS SUMMARY ROW */}
              <tr className="border-t-2 border-black font-bold bg-slate-50/70">
                <td className="border-r border-black py-1 px-2 text-left">মোট নম্বর</td>
                <td className="border-r border-black py-1 px-1">
                  {toBengaliNumber(totalFullMarks)}
                </td>
                <td className="border-r border-black py-1 px-1"></td>
                <td className="border-r border-black py-1 px-1"></td>
                <td className="border-r border-black py-1 px-1"></td>
                <td className="border-r border-black py-1 px-1 text-sm sm:text-base">
                  {result.hasAnyMarks || grandTotalObtained > 0 ? toBengaliNumber(grandTotalObtained) : ''}
                </td>
                <td className="py-1 px-1"></td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* BOTTOM SUMMARY TABLE */}
        <div className="w-full my-2">
          <table
            className="w-full text-xs sm:text-[13px] border-collapse border border-black tabular-nums"
            style={{ border: '1.5px solid black' }}
          >
            <tbody>
              {/* Row 1: Working Days, Attendance, Absence (Real data only, never hardcoded demo) */}
              <tr className="border-b border-black">
                <td className="border-r border-black py-1.5 px-2 font-bold w-[18%] bg-slate-50/50">
                  মোট কার্য দিবস
                </td>
                <td className="border-r border-black py-1.5 px-2 text-center w-[15%] font-medium">
                  {result.totalWorkingDays > 0 ? toBengaliNumber(result.totalWorkingDays) : '—'}
                </td>
                <td className="border-r border-black py-1.5 px-2 font-bold w-[18%] bg-slate-50/50">
                  উপস্থিতি
                </td>
                <td className="border-r border-black py-1.5 px-2 text-center w-[15%] font-medium">
                  {result.totalWorkingDays > 0 ? (
                    <>
                      {toBengaliNumber(result.attendanceDays)}
                      <span className="text-[10px] text-slate-600 block sm:inline font-mono font-bold sm:ml-1">
                        ({toBengaliNumber(parseFloat(((result.attendanceDays / result.totalWorkingDays) * 100).toFixed(1)))}%)
                      </span>
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="border-r border-black py-1.5 px-2 font-bold w-[18%] bg-slate-50/50">
                  অনুপস্থিতি
                </td>
                <td className="py-1.5 px-2 text-center w-[16%] font-medium">
                  {result.totalWorkingDays > 0 ? toBengaliNumber(result.absenceDays) : '—'}
                </td>
              </tr>

              {/* Row 2: Total Marks, GPA, Merit */}
              <tr className="border-b border-black">
                <td className="border-r border-black py-1.5 px-2 font-bold bg-slate-50/50">
                  মোট নম্বর
                </td>
                <td className="border-r border-black py-1.5 px-2 text-center font-bold">
                  {result.hasAnyMarks || grandTotalObtained > 0 ? toBengaliNumber(grandTotalObtained) : ''}
                </td>
                <td className="border-r border-black py-1.5 px-2 font-bold bg-slate-50/50">
                  জিপি এ
                </td>
                <td className="border-r border-black py-1.5 px-2 text-center font-bold text-sm">
                  {result.hasAnyMarks || grandTotalObtained > 0
                    ? `${toBengaliNumber(gpa.toFixed(2))} (${result.overallGrade})`
                    : '—'}
                </td>
                <td className="border-r border-black py-1.5 px-2 font-bold bg-slate-50/50">
                  মেধাক্রম
                </td>
                <td className="py-1.5 px-2 text-center font-bold text-sm">
                  {meritPositionBn}
                </td>
              </tr>

              {/* Optional Row: 1st, 2nd & Annual Terminal Totals + Combined Sum */}
              {((result.sem1TotalObtained !== null && result.sem1TotalObtained !== undefined) ||
                (result.sem2TotalObtained !== null && result.sem2TotalObtained !== undefined) ||
                combinedSemTotal !== null) && (
                <tr className="border-b border-black">
                  <td className="border-r border-black py-1 px-2 font-bold bg-slate-50/50">
                    সাময়িক মোট
                  </td>
                  <td colSpan={5} className="py-1 px-2 text-left font-medium text-xs tabular-nums">
                    <span>
                      ১ম সাময়িক প্রাপ্ত মোট:{' '}
                      <strong>
                        {result.sem1TotalObtained !== null && result.sem1TotalObtained !== undefined
                          ? toBengaliNumber(result.sem1TotalObtained)
                          : '—'}
                      </strong>
                    </span>
                    <span className="mx-2 text-slate-400">|</span>
                    <span>
                      ২য় সাময়িক প্রাপ্ত মোট:{' '}
                      <strong>
                        {result.sem2TotalObtained !== null && result.sem2TotalObtained !== undefined
                          ? toBengaliNumber(result.sem2TotalObtained)
                          : '—'}
                      </strong>
                    </span>
                    {result.sem3TotalObtained !== null && result.sem3TotalObtained !== undefined && (
                      <>
                        <span className="mx-2 text-slate-400">|</span>
                        <span>
                          বার্ষিক প্রাপ্ত মোট:{' '}
                          <strong>{toBengaliNumber(result.sem3TotalObtained)}</strong>
                        </span>
                      </>
                    )}
                    {combinedSemTotal !== null && (
                      <>
                        <span className="mx-2 text-slate-400">|</span>
                        <span className="font-bold text-black">
                          {termTotalsEntered.length === 3 ? 'তিন পরীক্ষার সর্বমোট' : 'সর্বমোট'}:{' '}
                          <strong className="font-extrabold">{toBengaliNumber(combinedSemTotal)}</strong>
                        </span>
                      </>
                    )}
                  </td>
                </tr>
              )}

              {/* Optional Row: Preparatory / Midterm Combined Exams (when entered) */}
              {((result.prepMid1 !== null && result.prepMid1 !== undefined) ||
                (result.prepMid2 !== null && result.prepMid2 !== undefined)) && (
                <tr className="border-b border-black">
                  <td className="border-r border-black py-1 px-2 font-bold bg-slate-50/50">
                    পূর্ব-প্রস্তুতি
                  </td>
                  <td colSpan={5} className="py-1 px-2 text-left font-medium text-xs">
                    <span>
                      ১ম মিডটার্ম: <strong>{result.prepMid1 !== null && result.prepMid1 !== undefined ? toBengaliNumber(result.prepMid1) : '—'}</strong>
                    </span>
                    <span className="mx-3 text-slate-400">|</span>
                    <span>
                      ২য় মিডটার্ম: <strong>{result.prepMid2 !== null && result.prepMid2 !== undefined ? toBengaliNumber(result.prepMid2) : '—'}</strong>
                    </span>
                  </td>
                </tr>
              )}

              {/* Row 3: Teacher's Remarks (Full Width) */}
              <tr>
                <td className="border-r border-black py-1.5 px-2 font-bold bg-slate-50/50 align-top whitespace-nowrap">
                  শিক্ষকের মন্তব্য:
                </td>
                <td colSpan={5} className="py-1.5 px-3 text-left font-serif text-xs sm:text-[13px]">
                  {result.teacherRemarks || 'নিয়মিত ক্লাসে উপস্থিত থাকবে এবং লেখাপড়ায় অধিক যত্নবান হতে হবে।'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* BOTTOM SIGNATURES SECTION - COMPACT TO ALWAYS STAY ON PAGE 1 IN A4 PRINT */}
      <div className="w-full pt-6 pb-1 mt-2 break-inside-avoid">
        <div className="flex justify-between items-end text-xs font-bold text-black text-center px-3">
          {/* Class Teacher Signature */}
          <div className="w-1/3 flex flex-col items-center">
            <div className="w-32 border-b border-dotted border-black mb-1"></div>
            <span>শ্রেণি শিক্ষকের স্বাক্ষর</span>
          </div>

          {/* Principal Signature */}
          <div className="w-1/3 flex flex-col items-center relative">
            {schoolInfo.principalSignatureUrl ? (
              <div className="absolute -top-9 h-10 flex items-center justify-center pointer-events-none">
                <img
                  src={schoolInfo.principalSignatureUrl}
                  alt="Principal Signature"
                  className="max-h-9 object-contain"
                />
              </div>
            ) : null}
            <div className="w-32 border-b border-dotted border-black mb-1"></div>
            <span>প্রধান শিক্ষকের স্বাক্ষর</span>
          </div>

          {/* Guardian Signature */}
          <div className="w-1/3 flex flex-col items-center">
            <div className="w-32 border-b border-dotted border-black mb-1"></div>
            <span>অভিভাবকের স্বাক্ষর</span>
          </div>
        </div>
      </div>
    </div>
  );
};

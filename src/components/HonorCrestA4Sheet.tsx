import React from 'react';
import { HonorCrestClassGroup, HonorCrestNoticePayload, SchoolInfo } from '../types';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { SchoolLogo } from './SchoolLogo';

interface HonorCrestA4SheetProps {
  notice: HonorCrestNoticePayload;
  schoolInfo: SchoolInfo;
  id?: string;
}

const renderCompactClassTable = (group: HonorCrestClassGroup, compactCols = false) => {
  return (
    <div
      key={group.classId}
      className="border border-slate-800 rounded-[4px] overflow-hidden bg-white flex flex-col"
    >
      <div className="bg-[#0F1E3D] text-white px-2 py-[3px] flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold tracking-tight truncate">
          {group.classNameBn}
        </span>
        <span className="text-[8.5px] font-semibold text-amber-200 whitespace-nowrap shrink-0 tabular-nums">
          উত্তীর্ণ প্রথম {toBengaliNumber(group.maxSlots)} জন
        </span>
      </div>

      <table className="w-full border-collapse text-left tabular-nums">
        <thead>
          <tr className="bg-slate-100 border-b border-slate-300 text-slate-800 text-[8.2px]">
            <th className="py-[2px] px-1.5 font-bold border-r border-slate-300 w-[30px] text-center">
              স্থান
            </th>
            <th className="py-[2px] px-1 font-bold border-r border-slate-300 w-[28px] text-center">
              রোল
            </th>
            <th className="py-[2px] px-1.5 font-bold border-r border-slate-300">
              শিক্ষার্থীর নাম
            </th>
            <th className="py-[2px] px-1.5 font-bold border-r border-slate-300 text-right w-[50px]">
              মোট নম্বর
            </th>
            {!compactCols && (
              <th className="py-[2px] px-1 font-bold text-center w-[34px]">জিপিএ</th>
            )}
          </tr>
        </thead>
        <tbody>
          {group.winners.length === 0 ? (
            <tr>
              <td
                colSpan={compactCols ? 4 : 5}
                className="py-2 px-2 text-center text-[8.5px] text-slate-500 italic"
              >
                উত্তীর্ণ ফলাফল এখনো চূড়ান্ত হয়নি (উত্তীর্ণ: ০ জন)
              </td>
            </tr>
          ) : (
            group.winners.map((w, idx) => (
              <tr
                key={`${group.classId}_${w.studentId}`}
                className={`${
                  idx < group.winners.length - 1 ? 'border-b border-slate-200' : ''
                } ${idx === 0 ? 'bg-amber-50/60 font-semibold' : 'bg-white'}`}
              >
                <td className="py-[2px] px-1.5 text-center font-bold text-[#0F1E3D] border-r border-slate-200 text-[8.6px]">
                  {w.awardRankBn}
                </td>
                <td className="py-[2px] px-1 text-center text-slate-800 border-r border-slate-200 text-[8.6px]">
                  {toBengaliRoll(w.roll)}
                </td>
                <td className="py-[2px] px-1.5 text-slate-900 border-r border-slate-200 text-[8.8px] truncate max-w-[125px]">
                  {w.nameBn}
                  {w.section ? ` (${w.section})` : ''}
                </td>
                <td className="py-[2px] px-1.5 text-right font-semibold text-slate-900 border-r border-slate-200 text-[8.5px] whitespace-nowrap">
                  {toBengaliNumber(w.obtainedTotal)}
                </td>
                {!compactCols && (
                  <td className="py-[2px] px-1 text-center text-slate-800 text-[8.3px] whitespace-nowrap">
                    {toBengaliNumber(w.gpa.toFixed(2))}
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

export const HonorCrestA4Sheet: React.FC<HonorCrestA4SheetProps> = ({
  notice,
  schoolInfo,
  id,
}) => {
  const playTo5Groups = notice.groups.filter((g) => g.tier === 'play_to_5');
  const sixTo8Groups = notice.groups.filter((g) => g.tier === 'six_to_eight');
  const playTo5RecipientsCount = playTo5Groups.reduce((s, g) => s + g.winners.length, 0);
  const sixTo8RecipientsCount = sixTo8Groups.reduce((s, g) => s + g.winners.length, 0);

  const publishedDateFormatted = (() => {
    try {
      const d = notice.publishedAt ? new Date(notice.publishedAt) : new Date();
      return d.toLocaleDateString('bn-BD', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return toBengaliNumber(new Date().toISOString().slice(0, 10));
    }
  })();

  return (
    <div
      id={id}
      className="honor-crest-a4-page bg-white text-slate-950 w-full max-w-[210mm] mx-auto border-[1.5px] border-slate-900 p-4 sm:p-5 shadow-sm box-border flex flex-col justify-between gap-2"
      style={{ minHeight: '268mm' }}
    >
      <div className="space-y-2">
        {/* Official School Letterhead (uses div, NOT header, so print CSS never hides it) */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b-[1.5px] border-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0 bg-white p-0.5 rounded-full border border-slate-300">
              <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={46} />
            </div>
            <div className="min-w-0">
              <div className="text-[16px] sm:text-[17px] font-serif font-extrabold text-[#0F1E3D] leading-tight">
                {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
              </div>
              <div className="text-[9.5px] text-slate-700 leading-tight mt-0.5">
                {schoolInfo.address || 'দক্ষিণগাঁও, গণি মার্কেট, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
              </div>
              <div className="text-[9px] text-slate-600 leading-tight mt-0.5 tabular-nums">
                {schoolInfo.established || 'স্থাপিত: ২০১৮'} · মোবাইল:{' '}
                {toBengaliNumber(schoolInfo.phone || '01313159459')}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0 border border-slate-800 bg-slate-50 px-2.5 py-1.5 rounded-[4px] tabular-nums">
            <div className="text-[9px] font-bold text-[#0F1E3D]">প্রাতিষ্ঠানিক নোটিশ বোর্ড</div>
            <div className="text-[10.5px] font-extrabold text-amber-900">
              শিক্ষাবর্ষ: {toBengaliNumber(notice.academicYear)} ইং
            </div>
            <div className="text-[8.5px] text-slate-700">
              মোট সম্মাননা ক্রেস্ট: {toBengaliNumber(notice.totalRecipients)} জন
            </div>
          </div>
        </div>

        {/* Notice Title & Formal Announcement */}
        <div className="bg-slate-50 border border-slate-400 rounded-[4px] px-3 py-1.5 space-y-1">
          <div className="text-center text-[12px] sm:text-[12.5px] font-serif font-extrabold text-[#0F1E3D] underline decoration-amber-700/70 underline-offset-4">
            {notice.noticeTitleBn}
          </div>
          <p className="text-[9.3px] text-slate-800 leading-[1.38] text-justify">
            {notice.noticeBodyBn}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[8.6px] text-slate-700 pt-0.5 border-t border-slate-300 tabular-nums">
            <span>
              <strong>মেধাক্রম নির্ধারণ ভিত্তি:</strong> {notice.basisLabelBn}
            </span>
            {notice.ceremonyDateNoteBn && (
              <span>
                <strong>কার্যক্রম:</strong> {notice.ceremonyDateNoteBn}
              </span>
            )}
          </div>
        </div>

        {/* Tier 1: Play to Class 5 (Top 5 Passed per class) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-1">
            <div className="text-[10px] font-extrabold text-[#0F1E3D]">
              ক-বিভাগ: প্লে শ্রেণি থেকে ৫ম শ্রেণি (প্রতি শ্রেণির উত্তীর্ণ প্রথম ৫ জন)
            </div>
            <div className="text-[8.8px] font-semibold text-slate-700 tabular-nums">
              {toBengaliNumber(playTo5Groups.length)}টি শ্রেণি · নির্বাচিত{' '}
              {toBengaliNumber(playTo5RecipientsCount)} জন
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 items-stretch">
            {playTo5Groups.map((grp) => renderCompactClassTable(grp, false))}

            {/* Summary Box to balance odd count (7 classes) cleanly on row 4 */}
            {playTo5Groups.length % 2 === 1 && (
              <div className="border border-slate-800 rounded-[4px] bg-slate-50 p-2 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="text-[9.8px] font-bold text-[#0F1E3D] border-b border-slate-300 pb-0.5">
                    সম্মাননা ক্রেস্ট সারসংক্ষেপ ({toBengaliNumber(notice.academicYear)} ইং)
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[8.8px] text-slate-800 tabular-nums pt-0.5">
                    <div>প্লে – ৫ম (প্রথম ৫):</div>
                    <div className="font-bold text-right">
                      {toBengaliNumber(playTo5RecipientsCount)} টি ক্রেস্ট
                    </div>
                    <div>৬ষ্ঠ – ১০ম (প্রথম ৩):</div>
                    <div className="font-bold text-right">
                      {toBengaliNumber(sixTo8RecipientsCount)} টি ক্রেস্ট
                    </div>
                    <div className="border-t border-slate-300 pt-0.5 font-bold text-[#0F1E3D]">
                      সর্বমোট ক্রেস্ট প্রাপক:
                    </div>
                    <div className="border-t border-slate-300 pt-0.5 font-extrabold text-right text-[#0F1E3D]">
                      {toBengaliNumber(notice.totalRecipients)} জন
                    </div>
                  </div>
                </div>
                <div className="text-[8px] text-slate-600 leading-[1.3] pt-1 border-t border-slate-200">
                  বি.দ্র.: কেবল সকল বিষয়ে উত্তীর্ণ (Pass) শিক্ষার্থীদের মধ্য থেকেই মেধাক্রম অনুযায়ী ক্রেস্টের জন্য তালিকাভুক্ত করা হয়েছে।
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Tier 2: Class 6 to Class 8 (Top 3 Passed per class) */}
        {sixTo8Groups.length > 0 && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between px-1">
              <div className="text-[10px] font-extrabold text-[#0F1E3D]">
                খ-বিভাগ: ৬ষ্ঠ শ্রেণি থেকে ১০ম শ্রেণি (প্রতি শ্রেণির উত্তীর্ণ প্রথম ৩ জন)
              </div>
              <div className="text-[8.8px] font-semibold text-slate-700 tabular-nums">
                {toBengaliNumber(sixTo8Groups.length)}টি শ্রেণি · নির্বাচিত{' '}
                {toBengaliNumber(sixTo8RecipientsCount)} জন
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 items-stretch">
              {sixTo8Groups.map((grp) => renderCompactClassTable(grp, true))}
            </div>
          </div>
        )}
      </div>

      {/* Official Authority Sign-off Row (uses div, NOT footer, so print CSS keeps it visible) */}
      <div className="pt-2 mt-1 border-t border-slate-400 flex items-end justify-between gap-4 text-[8.8px] text-slate-800 tabular-nums">
        <div className="space-y-0.5">
          <div>
            <strong>প্রকাশের তারিখ:</strong> {publishedDateFormatted}
          </div>
          <div className="text-slate-600">
            প্রস্তুতকারী: {notice.publishedBy || 'প্রশাসন'} · কমন ড্যাশবোর্ড নোটিশ বোর্ড
          </div>
        </div>

        <div className="text-center min-w-[90px]">
          {schoolInfo.sealUrl ? (
            <img
              src={schoolInfo.sealUrl}
              alt="প্রতিষ্ঠানের সিলমোহর"
              className="h-9 mx-auto object-contain mb-0.5"
            />
          ) : (
            <div className="h-7" />
          )}
          <div className="border-t border-slate-500 pt-0.5 font-semibold text-slate-700">
            প্রতিষ্ঠানের সিলমোহর
          </div>
        </div>

        <div className="text-center min-w-[130px]">
          {schoolInfo.principalSignatureUrl ? (
            <img
              src={schoolInfo.principalSignatureUrl}
              alt="অধ্যক্ষ / প্রধান শিক্ষকের স্বাক্ষর"
              className="h-9 mx-auto object-contain mb-0.5"
            />
          ) : (
            <div className="h-7" />
          )}
          <div className="border-t border-slate-800 pt-0.5 font-bold text-[#0F1E3D]">
            প্রধান শিক্ষক / অধ্যক্ষ
          </div>
          <div className="text-[8px] text-slate-600">
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </div>
        </div>
      </div>
    </div>
  );
};

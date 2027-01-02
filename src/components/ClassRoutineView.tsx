import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  Download,
  Image as ImageIcon,
  NotebookPen,
  TableProperties,
  User,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PortalAuthSession } from '../types';
import {
  ALL_ROUTINE_TEACHERS,
  MASTER_CLASS_ROUTINE,
  ORIGINAL_ROUTINE_IMAGE_URL,
  ROUTINE_PERIODS,
  doesRoutineCellMatchTeacher,
  resolveRoutineTeacherCanonical,
} from '../data/masterClassRoutine';
import { SchoolLogo } from './SchoolLogo';
import { AssemblyAndBellScheduleCard } from './AssemblyAndBellScheduleCard';
import { exportElementToPDF } from '../utils/pdfExport';
import { toBengaliNumber } from '../utils/bengali';

type RoutineViewMode = 'my_routine' | 'master_table' | 'original_sheet';

interface ClassRoutineViewProps {
  session: PortalAuthSession;
  onBack?: () => void;
  onOpenLessonPlan?: () => void;
}

export const ClassRoutineView: React.FC<ClassRoutineViewProps> = ({
  session,
  onBack,
  onOpenLessonPlan,
}) => {
  const { schoolInfo } = useSchool();
  const isOfficial = session.role === 'official';
  const isDevIctTeacher =
    session.accountId === 'staff_ent_prince' ||
    session.staffCode === 'DL-ADMIN' ||
    session.staffCode === 'DL-DIR-04' ||
    String(session.displayName || '').includes('ডেভেলপার');
  const effectiveLookupName = isDevIctTeacher ? 'প্রিন্স_আকাশমেলা' : session.displayName || '';
  const myCanonical = resolveRoutineTeacherCanonical(effectiveLookupName);
  const hasMyRoutine = useMemo(
    () =>
      MASTER_CLASS_ROUTINE.some((row) =>
        Object.values(row.slots).some(
          (cell) => cell && doesRoutineCellMatchTeacher(cell.teacherBn, effectiveLookupName)
        )
      ),
    [effectiveLookupName]
  );

  const [viewMode, setViewMode] = useState<RoutineViewMode>(
    hasMyRoutine ? 'my_routine' : 'master_table'
  );
  const [selectedTeacher, setSelectedTeacher] = useState<string>(
    hasMyRoutine ? myCanonical : ALL_ROUTINE_TEACHERS[0] || ''
  );
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [exportingPdf, setExportingPdf] = useState(false);
  const masterRef = useRef<HTMLDivElement | null>(null);

  const activeTeacherName = viewMode === 'my_routine' ? selectedTeacher : '';

  const myScheduleList = useMemo(() => {
    const items: Array<{
      periodNo: number;
      labelBn: string;
      timeBn: string;
      classNameBn: string;
      subjectBn: string;
      noteBn?: string;
    }> = [];
    for (const period of ROUTINE_PERIODS) {
      if (period.isBreak || period.isAssembly) continue;
      for (const row of MASTER_CLASS_ROUTINE) {
        const cell = row.slots[period.periodNo];
        if (cell && doesRoutineCellMatchTeacher(cell.teacherBn, selectedTeacher)) {
          items.push({
            periodNo: period.periodNo,
            labelBn: period.labelBn,
            timeBn: period.timeBn,
            classNameBn: row.classNameBn,
            subjectBn: cell.subjectBn,
            noteBn: cell.noteBn,
          });
        }
      }
    }
    return items;
  }, [selectedTeacher]);

  const visibleRows = useMemo(
    () =>
      selectedClassFilter === 'all'
        ? MASTER_CLASS_ROUTINE
        : MASTER_CLASS_ROUTINE.filter((r) => r.classId === selectedClassFilter),
    [selectedClassFilter]
  );

  const handleDownloadPdf = async () => {
    const el = masterRef.current;
    if (!el || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportElementToPDF(el, {
        fileName: 'DLikon_Master_Class_Routine.pdf',
        quality: 2.2,
        orientation: 'landscape',
        format: 'a4',
        margin: 4,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0F1E3D] via-[#172C57] to-[#0F4347] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                ড্যাশবোর্ড
              </button>
            )}
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200">
              প্রকাশিত ক্লাস রুটিন
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-serif font-bold flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-amber-300 shrink-0" />
            <span>ক্লাস ও শিক্ষকের সময়সূচি (প্লে – নবম)</span>
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100/90">
            সমাবেশ (৯:০০–৯:২০) · ১ম–১০ম ঘণ্টা (শেষ: ৪:১০) · টিফিন বিরতি (১২:৫৫–১:৪৫)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenLessonPlan && (
            <button
              type="button"
              onClick={onOpenLessonPlan}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <NotebookPen className="w-3.5 h-3.5" />
              <span>লেসন প্ল্যান লিখুন</span>
            </button>
          )}
          {viewMode === 'master_table' && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleDownloadPdf()}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0F1E3D] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingPdf ? 'PDF হচ্ছে...' : 'রুটিন PDF ডাউনলোড'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Weekly Assembly (PT) Duty & Updated 14-Row Bell Notice */}
      <AssemblyAndBellScheduleCard
        mode={session.role === 'employee' ? 'teacher_reminder' : 'notice'}
        currentTeacherId={session.accountId}
        currentTeacherNameBn={session.displayName}
      />

      {/* Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setViewMode('my_routine')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
            viewMode === 'my_routine'
              ? 'bg-[#0F1E3D] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          <span>শিক্ষকভিত্তিক ক্লাস ({toBengaliNumber(myScheduleList.length)}টি)</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('master_table')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
            viewMode === 'master_table'
              ? 'bg-[#0F1E3D] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <TableProperties className="w-3.5 h-3.5" />
          <span>পূর্ণ মাস্টার রুটিন</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode('original_sheet')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
            viewMode === 'original_sheet'
              ? 'bg-[#0F1E3D] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>মূল হাতে লেখা কপি</span>
        </button>
      </div>

      {/* MODE 1: PERSONALIZED TEACHER SCHEDULE */}
      {viewMode === 'my_routine' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">শিক্ষক নির্বাচন:</span>
              <select
                value={selectedTeacher}
                onChange={(e) => setSelectedTeacher(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0F1E3D]"
              >
                {ALL_ROUTINE_TEACHERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
              মোট নির্ধারিত পিরিয়ড: {toBengaliNumber(myScheduleList.length)}টি
            </div>
          </div>

          {myScheduleList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
              নির্বাচিত শিক্ষকের কোনো নির্ধারিত ক্লাস রুটিনে পাওয়া যায়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {myScheduleList.map((item, idx) => (
                <div
                  key={`${item.periodNo}_${item.classNameBn}_${idx}`}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-2 hover:border-[#0F4347] transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#0F4347] text-white">
                      {item.labelBn} পিরিয়ড
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 text-amber-600" />
                      {item.timeBn}
                    </span>
                  </div>
                  <div>
                    <div className="text-base font-bold text-[#0F1E3D]">{item.classNameBn} শ্রেণি</div>
                    <div className="text-sm font-semibold text-emerald-900">{item.subjectBn}</div>
                    {item.noteBn && (
                      <div className="text-[10.5px] font-semibold text-amber-800 mt-1 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 inline-block">
                        * {item.noteBn}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODE 2: FULL MASTER ROUTINE TABLE */}
      {viewMode === 'master_table' && (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-700">শ্রেণি ফিল্টার:</span>
            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
            >
              <option value="all">সকল শ্রেণি (প্লে – নবম)</option>
              {MASTER_CLASS_ROUTINE.map((r) => (
                <option key={r.classId} value={r.classId}>
                  {r.classNameBn}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
              * হলুদ চিহ্নিত ঘরগুলো ‘মূল হাতে লেখা কপি’ ট্যাব থেকে মিলিয়ে নিতে পারেন।
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto p-3 sm:p-4">
            <div ref={masterRef} className="min-w-[1040px] bg-white p-2 space-y-3">
              <div className="flex items-center justify-between gap-3 pb-2 border-b-2 border-[#091e42]">
                <div className="flex items-center gap-2.5">
                  <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={44} />
                  <div>
                    <div className="text-lg font-bold text-[#091e42]">
                      {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600">
                      মাস্টার ক্লাস রুটিন (প্লে – নবম শ্রেণি)
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-semibold text-slate-600 tabular-nums">
                  সমাবেশ: ৯:০০–৯:২০ · টিফিন বিরতি: ১২:৫৫–১:৪৫ · ছুটি: ৪:১০
                </div>
              </div>

              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#091e42] text-white">
                    <th className="border border-slate-300 px-2 py-2 font-bold text-left min-w-[68px]">
                      শ্রেণি
                    </th>
                    {ROUTINE_PERIODS.map((p) => (
                      <th
                        key={p.periodNo}
                        className={`border border-slate-300 px-1.5 py-1.5 text-center font-bold min-w-[74px] ${
                          p.isBreak
                            ? 'bg-amber-700 text-amber-50'
                            : p.isAssembly
                            ? 'bg-teal-900 text-teal-50'
                            : ''
                        }`}
                      >
                        <div>{p.labelBn}</div>
                        <div className="text-[9.5px] font-normal opacity-90 tabular-nums">
                          {p.timeBn}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.classId} className="hover:bg-slate-50">
                      <td className="border border-slate-300 px-2 py-2 font-bold text-[#091e42] bg-slate-50 whitespace-nowrap">
                        {row.classNameBn}
                      </td>
                      {ROUTINE_PERIODS.map((p) => {
                        if (p.isAssembly) {
                          return (
                            <td
                              key={p.periodNo}
                              className="border border-slate-300 px-1 py-1.5 text-center text-[10px] font-semibold text-teal-900 bg-teal-50/70"
                            >
                              সমাবেশ
                            </td>
                          );
                        }
                        if (p.isBreak) {
                          return (
                            <td
                              key={p.periodNo}
                              className="border border-slate-300 px-1 py-1.5 text-center text-[10px] font-bold text-amber-900 bg-amber-50"
                            >
                              টিফিন
                            </td>
                          );
                        }
                        const cell = row.slots[p.periodNo];
                        const isMine =
                          cell &&
                          activeTeacherName &&
                          doesRoutineCellMatchTeacher(cell.teacherBn, activeTeacherName);
                        return (
                          <td
                            key={p.periodNo}
                            className={`border border-slate-300 px-1.5 py-1.5 text-center align-top ${
                              cell?.noteBn
                                ? 'bg-amber-50/90'
                                : isMine
                                ? 'bg-emerald-50'
                                : 'bg-white'
                            }`}
                          >
                            {cell ? (
                              <div className="space-y-0.5 leading-tight">
                                <div className="font-bold text-slate-900">{cell.subjectBn}</div>
                                <div className="text-[10px] font-semibold text-[#0F4347]">
                                  {cell.teacherBn || '—'}
                                </div>
                                {cell.noteBn && (
                                  <div className="text-[9px] text-amber-800 font-semibold">
                                    *{cell.noteBn}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: ORIGINAL HANDWRITTEN ROUTINE IMAGE */}
      {viewMode === 'original_sheet' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="text-xs font-bold text-slate-700">
            মূল হাতে লেখা মাস্টার রুটিন কপি (মিলিয়ে দেখার জন্য সংরক্ষিত)
          </div>
          <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
            <img
              src={ORIGINAL_ROUTINE_IMAGE_URL}
              alt="ডি-লিকন মডেল একাডেমী মূল ক্লাস রুটিন"
              className="max-w-full h-auto mx-auto rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};

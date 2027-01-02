import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  MessageCircle,
  MessageSquare,
  PenTool,
  Phone,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Student } from '../types';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { getDhakaTodayIso } from '../utils/staffDesignations';
import {
  TARGET_AREA_META,
  computeStudentCumulativeStats,
} from '../utils/studentDevelopment';
import {
  createDeviceSmsUrl,
  createWhatsAppUrl,
  generateUnpreparedLessonSMS,
  isValidBDMobile,
} from '../utils/smsHelper';

interface PrincipalClassroomMonitorSectionProps {
  reviewerNameBn?: string;
}

const PortraitMini: React.FC<{ student: Student }> = ({ student }) => {
  const [failed, setFailed] = useState(false);
  const initial = (student.nameBn || 'শ').trim().slice(0, 1);
  return (
    <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
      {student.avatarUrl && !failed ? (
        <img
          src={student.avatarUrl}
          alt={student.nameBn}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="font-bold text-sm text-slate-700">{initial}</span>
      )}
    </div>
  );
};

export const PrincipalClassroomMonitorSection: React.FC<
  PrincipalClassroomMonitorSectionProps
> = ({ reviewerNameBn = 'প্রিন্সিপাল' }) => {
  const {
    schoolInfo,
    classes,
    students,
    attendanceRecords,
    handwritingAssessments,
    studentDailyTrackers,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    toggleStudentTargetFlag,
  } = useSchool();

  const todayIso = getDhakaTodayIso();
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [watchlistMode, setWatchlistMode] = useState<
    'targets' | 'jadur_missed' | 'lesson_missed' | 'positive_prep' | 'events'
  >('targets');

  const classMap = useMemo(() => {
    const m = new Map<string, string>();
    classes.forEach((c) => m.set(c.id, c.nameBn));
    return m;
  }, [classes]);

  const sortedClasses = useMemo(
    () =>
      [...classes].sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)),
    [classes]
  );

  // Compute today's school-wide & per-class summary + targeted students
  const {
    todayJadurBroughtTotal,
    todayJadurCompletedTotal,
    todayJadurMissedTotal,
    todayJadurReturnedTotal,
    todayJadurMissedList,
    todayLessonMissedList,
    todayPositivePrepList,
    targetedStudentsList,
    perClassRows,
    recentEventsFiltered,
  } = useMemo(() => {
    let brought = 0;
    let completed = 0;
    let missedTotal = 0;
    let returnedTotal = 0;
    const jadurMissedList: Array<{
      student: Student;
      classNameBn: string;
      totalMissedCount: number;
      jadurScale: number;
      teacherNameBn?: string;
    }> = [];
    const lessonMissed: Array<{
      student: Student;
      classNameBn: string;
      subjectNameBn?: string;
      noteBn?: string;
      teacherNameBn?: string;
    }> = [];
    const positives: Array<{
      student: Student;
      classNameBn: string;
      subjectNameBn?: string;
      noteBn?: string;
      teacherNameBn?: string;
    }> = [];
    const targeted: Array<{
      student: Student;
      classNameBn: string;
      stats: ReturnType<typeof computeStudentCumulativeStats>;
    }> = [];

    for (const std of students) {
      if (selectedClassId !== 'all' && std.classId !== selectedClassId) continue;
      const clsBn = classMap.get(std.classId) || std.classId;
      const daily = studentDailyTrackers[`${todayIso}__${std.id}`];
      if (daily?.jadurKagojBrought) brought += 1;
      if (daily?.jadurKagojCompleted) completed += 1;
      if (daily?.jadurKagojDataEntered) returnedTotal += 1;

      const stats = computeStudentCumulativeStats({
        studentId: std.id,
        studentDailyTrackers,
        studentTrackingEvents,
        studentDevelopmentProfiles,
        attendanceRecords,
        handwritingAssessments,
      });

      if (daily?.jadurKagojMissed && !daily?.jadurKagojBrought) {
        missedTotal += 1;
        jadurMissedList.push({
          student: std,
          classNameBn: clsBn,
          totalMissedCount: stats.jadurKagojMissedCount,
          jadurScale: stats.scales.jadurKagoj,
          teacherNameBn: daily.teacherNameBn,
        });
      }
      if (daily?.lessonStatus === 'missed') {
        lessonMissed.push({
          student: std,
          classNameBn: clsBn,
          subjectNameBn: daily.subjectNameBn,
          noteBn: daily.noteBn,
          teacherNameBn: daily.teacherNameBn,
        });
      }
      if (daily?.positivePrep) {
        positives.push({
          student: std,
          classNameBn: clsBn,
          subjectNameBn: daily.subjectNameBn,
          noteBn: daily.noteBn,
          teacherNameBn: daily.teacherNameBn,
        });
      }

      if (stats.activeTargets.length > 0) {
        targeted.push({ student: std, classNameBn: clsBn, stats });
      }
    }

    targeted.sort(
      (a, b) =>
        b.stats.activeTargets.length - a.stats.activeTargets.length ||
        a.stats.readinessPct - b.stats.readinessPct
    );

    const perClass = sortedClasses.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      let cBrought = 0;
      let cCompleted = 0;
      let cMissed = 0;
      let cReturned = 0;
      let cLessonMissed = 0;
      let cPositive = 0;
      let cTargets = 0;

      for (const s of clsStudents) {
        const d = studentDailyTrackers[`${todayIso}__${s.id}`];
        if (d?.jadurKagojBrought) cBrought += 1;
        if (d?.jadurKagojCompleted) cCompleted += 1;
        if (d?.jadurKagojMissed && !d?.jadurKagojBrought) cMissed += 1;
        if (d?.jadurKagojDataEntered) cReturned += 1;
        if (d?.lessonStatus === 'missed') cLessonMissed += 1;
        if (d?.positivePrep) cPositive += 1;

        const st = computeStudentCumulativeStats({
          studentId: s.id,
          studentDailyTrackers,
          studentTrackingEvents,
          studentDevelopmentProfiles,
          attendanceRecords,
          handwritingAssessments,
        });
        if (st.activeTargets.length > 0) cTargets += 1;
      }

      return {
        classId: cls.id,
        classNameBn: cls.nameBn,
        totalStudents: clsStudents.length,
        brought: cBrought,
        completed: cCompleted,
        missed: cMissed,
        returned: cReturned,
        lessonMissed: cLessonMissed,
        positive: cPositive,
        targets: cTargets,
      };
    });

    const filteredEvs = studentTrackingEvents
      .filter((ev) => selectedClassId === 'all' || ev.classId === selectedClassId)
      .slice(0, 20);

    return {
      todayJadurBroughtTotal: brought,
      todayJadurCompletedTotal: completed,
      todayJadurMissedTotal: missedTotal,
      todayJadurReturnedTotal: returnedTotal,
      todayJadurMissedList: jadurMissedList,
      todayLessonMissedList: lessonMissed,
      todayPositivePrepList: positives,
      targetedStudentsList: targeted,
      perClassRows: perClass,
      recentEventsFiltered: filteredEvs,
    };
  }, [
    students,
    selectedClassId,
    classMap,
    studentDailyTrackers,
    todayIso,
    studentTrackingEvents,
    studentDevelopmentProfiles,
    attendanceRecords,
    handwritingAssessments,
    sortedClasses,
  ]);

  const studentLookup = useMemo(() => {
    const m = new Map<string, Student>();
    students.forEach((s) => m.set(s.id, s));
    return m;
  }, [students]);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-indigo-800 flex flex-wrap items-center gap-x-2">
            <span>প্রিন্সিপাল শ্রেণিকক্ষ মনিটর</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">তারিখ: {todayIso}</span>
          </div>
          <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-teal-700 shrink-0" />
            <span>জাদুর কাগজ ইভেন্ট, পড়া মূল্যায়ন ও যৌথ টার্গেট তদারকি</span>
          </h2>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            শিক্ষকেরা শ্রেণিকক্ষে যেকোনো শিক্ষার্থীর জাদুর কাগজ আনা/পূরণ করা, পড়া পারা/না পারা, হাতের লেখা ও হোমওয়ার্ক টার্গেট বা &quot;প্রস্তুতি ভালো ★&quot; রেকর্ড করলে সাথে সাথে এখানে সমন্বিত প্রতিবেদন দেখা যায়।
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="শ্রেণি ফিল্টার"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800"
          >
            <option value="all">সকল শ্রেণি ({toBengaliNumber(students.length)} জন)</option>
            {sortedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameBn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/60">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>যাদুর কাগজ জমা / আনেনি</span>
            <FileText className="w-4 h-4 text-indigo-700" />
          </div>
          <div className="text-xl font-bold text-indigo-950 mt-1 flex items-baseline gap-2">
            <span>{toBengaliNumber(todayJadurBroughtTotal)} জমা</span>
            <span className="text-sm font-bold text-rose-700">
              · {toBengaliNumber(todayJadurMissedTotal)} আনেনি ✗
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 bg-emerald-50/40">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>সঠিক পূরণ ও ডেটা এন্ট্রি ফেরত</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-xl font-bold text-emerald-900 mt-1">
            {toBengaliNumber(todayJadurCompletedTotal)} পূরণ ·{' '}
            <span className="text-teal-800">{toBengaliNumber(todayJadurReturnedTotal)} ফেরত</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 bg-rose-50/40">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>সক্রিয় টার্গেটেড শিক্ষার্থী</span>
            <Target className="w-4 h-4 text-rose-700" />
          </div>
          <div className="text-xl font-bold text-rose-800 mt-1">
            {toBengaliNumber(targetedStudentsList.length)} জন
          </div>
          <div className="text-[11px] text-slate-500">
            আজ পড়া পারেনি: {toBengaliNumber(todayLessonMissedList.length)} জন
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 bg-amber-50/40">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>আজ প্রস্তুতি ভালো ★</span>
            <Sparkles className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-900 mt-1">
            {toBengaliNumber(todayPositivePrepList.length)} জন
          </div>
        </div>
      </div>

      {/* Watchlist Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
        {(
          [
            {
              id: 'targets',
              label: `টার্গেটেড শিক্ষার্থী (${toBengaliNumber(targetedStudentsList.length)})`,
            },
            {
              id: 'jadur_missed',
              label: `যাদুর কাগজ আনেনি (${toBengaliNumber(todayJadurMissedList.length)})`,
            },
            {
              id: 'lesson_missed',
              label: `আজ পড়া পারেনি (${toBengaliNumber(todayLessonMissedList.length)})`,
            },
            {
              id: 'positive_prep',
              label: `প্রস্তুতি ভালো ★ (${toBengaliNumber(todayPositivePrepList.length)})`,
            },
            {
              id: 'events',
              label: `সাম্প্রতিক শিক্ষক লগ (${toBengaliNumber(recentEventsFiltered.length)})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setWatchlistMode(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              watchlistMode === tab.id
                ? tab.id === 'jadur_missed'
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Watchlist Content */}
      {watchlistMode === 'targets' && (
        targetedStudentsList.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
            বর্তমানে কোনো সক্রিয় উন্নয়ন টার্গেট চিহ্নিত নেই। শিক্ষকেরা কোনো শিক্ষার্থীর হাতের লেখা, পড়া বা হোমওয়ার্ক টার্গেট করলে এখানে ছবিসহ তালিকা প্রদর্শিত হবে।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {targetedStudentsList.slice(0, 16).map(({ student, classNameBn, stats }) => (
              <div
                key={student.id}
                className="rounded-xl border border-amber-200 bg-white p-4 flex items-start gap-3"
              >
                <PortraitMini student={student} />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 truncate">
                        {student.nameBn}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {classNameBn} · রোল {toBengaliRoll(student.roll)} · প্রস্তুতি{' '}
                        {toBengaliNumber(stats.readinessPct)}%
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {stats.activeTargets.map((t) => {
                      const meta = TARGET_AREA_META[t.area];
                      return (
                        <div
                          key={t.area}
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-bold ${meta.badgeClass}`}
                        >
                          <span>{meta.shortLabelBn}</span>
                          {t.flaggedByNames.length > 0 && (
                            <span className="opacity-75">({t.flaggedByNames[0]})</span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              toggleStudentTargetFlag({
                                studentId: student.id,
                                classId: student.classId,
                                area: t.area,
                                active: false,
                                teacherNameBn: reviewerNameBn,
                              })
                            }
                            title="টার্গেট সম্পন্ন হিসেবে চিহ্নিত করুন"
                            className="ml-1 underline hover:no-underline cursor-pointer text-emerald-800"
                          >
                            সম্পন্ন ✓
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {student.guardianPhone && (
                    <div className="text-[11px] text-slate-500 flex items-center gap-1 tabular-nums">
                      <Phone className="w-3 h-3" />
                      <span>অভিভাবক: {toBengaliNumber(student.guardianPhone)}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {watchlistMode === 'jadur_missed' && (
        todayJadurMissedList.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
            আজকের তারিখে যাদুর কাগজ না আনা কোনো শিক্ষার্থী চিহ্নিত হয়নি।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayJadurMissedList.map((row) => (
              <div
                key={row.student.id}
                className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 flex items-start gap-3"
              >
                <PortraitMini student={row.student} />
                <div className="min-w-0 space-y-1">
                  <div className="font-bold text-sm text-slate-900 truncate">
                    {row.student.nameBn}
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    {row.classNameBn} · রোল {toBengaliRoll(row.student.roll)}
                  </div>
                  <div className="text-[11px] font-bold text-rose-800 tabular-nums">
                    মোট আনেনি: {toBengaliNumber(row.totalMissedCount)} দিন · রুটিন স্কেল: {toBengaliNumber(row.jadurScale)}/৫
                  </div>
                  {row.student.guardianPhone && (
                    <div className="text-[11px] text-slate-600 flex items-center gap-1 tabular-nums">
                      <Phone className="w-3 h-3" />
                      <span>অভিভাবক: {toBengaliNumber(row.student.guardianPhone)}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {watchlistMode === 'lesson_missed' && (
        todayLessonMissedList.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
            আজকের তারিখে পড়া বাকি থাকা কোনো শিক্ষার্থী চিহ্নিত হয়নি।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayLessonMissedList.map((row) => {
              const phone = row.student.guardianPhone || row.student.fatherPhone || row.student.motherPhone || '';
              const validPhone = isValidBDMobile(phone);
              const msg = generateUnpreparedLessonSMS({
                studentName: row.student.nameBn,
                roll: row.student.roll,
                className: row.classNameBn,
                date: todayIso,
                subjectName: row.subjectNameBn,
                teacherName: row.teacherNameBn || reviewerNameBn || 'শ্রেণি শিক্ষক',
                note: row.noteBn,
                schoolName: schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
              });
              return (
                <div
                  key={row.student.id}
                  className="rounded-xl border border-rose-200 bg-rose-50/30 p-3.5 flex items-start gap-3"
                >
                  <PortraitMini student={row.student} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {row.student.nameBn}
                    </div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      {row.classNameBn} · রোল {toBengaliRoll(row.student.roll)}
                    </div>
                    <div className="text-[11px] font-semibold text-rose-800 flex items-center gap-1">
                      <BookOpen className="w-3 h-3 shrink-0" />
                      <span>{row.subjectNameBn || 'পাঠ মূল্যায়ন'} — পড়া পারেনি</span>
                    </div>
                    {row.teacherNameBn && (
                      <div className="text-[11px] text-slate-500">
                        শিক্ষক: {row.teacherNameBn}
                        {row.noteBn ? ` · ${row.noteBn}` : ''}
                      </div>
                    )}
                    {validPhone ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <a
                          href={createWhatsAppUrl(phone, msg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                        >
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          <span>WhatsApp</span>
                        </a>
                        <a
                          href={createDeviceSmsUrl(phone, msg)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                        >
                          <MessageSquare className="w-3 h-3 shrink-0" />
                          <span>SMS</span>
                        </a>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        অভিভাবকের মোবাইল নম্বর সংযুক্ত নেই
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {watchlistMode === 'positive_prep' && (
        todayPositivePrepList.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
            আজ এখনো &quot;প্রস্তুতি ভালো ★&quot; প্রশংসিত শিক্ষার্থী চিহ্নিত করা হয়নি।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayPositivePrepList.map((row) => (
              <div
                key={row.student.id}
                className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3.5 flex items-start gap-3"
              >
                <PortraitMini student={row.student} />
                <div className="min-w-0 space-y-1">
                  <div className="font-bold text-sm text-slate-900 truncate">
                    {row.student.nameBn}
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    {row.classNameBn} · রোল {toBengaliRoll(row.student.roll)}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{row.subjectNameBn ? `${row.subjectNameBn} · ` : ''}প্রস্তুতি ভালো ★</span>
                  </div>
                  {row.teacherNameBn && (
                    <div className="text-[11px] text-slate-500">
                      প্রশংসাকারী: {row.teacherNameBn}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {watchlistMode === 'events' && (
        recentEventsFiltered.length === 0 ? (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
            এখনো কোনো শিক্ষক শ্রেণিকক্ষ মূল্যায়ন বা জাদুর কাগজ ইভেন্ট রেকর্ড করেননি।
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto border border-slate-200 rounded-xl px-4">
            {recentEventsFiltered.map((ev) => {
              const std = studentLookup.get(ev.studentId);
              return (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">
                      {std ? `${std.nameBn} (রোল ${toBengaliRoll(std.roll)})` : ev.studentId} —{' '}
                      <span className="font-semibold text-teal-800">{ev.summaryBn}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {classMap.get(ev.classId) || ev.classId} · {ev.date} · শিক্ষক: {ev.teacherNameBn}
                      {ev.noteBn ? ` · "${ev.noteBn}"` : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Class-Wise Jadur Kagoj & Target Compact Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2.5 pl-4 pr-3 font-semibold">শ্রেণি</th>
              <th className="py-2.5 px-3 font-semibold">শিক্ষার্থী</th>
              <th className="py-2.5 px-3 font-semibold">জমা দিয়েছে</th>
              <th className="py-2.5 px-3 font-semibold">সঠিক পূরণ</th>
              <th className="py-2.5 px-3 font-semibold">আজ আনেনি ✗</th>
              <th className="py-2.5 px-3 font-semibold">ডেটা এন্ট্রি ফেরত</th>
              <th className="py-2.5 px-3 font-semibold">আজ পড়া বাকি</th>
              <th className="py-2.5 px-3 font-semibold">প্রস্তুতি ভালো ★</th>
              <th className="py-2.5 pl-3 pr-4 font-semibold text-right">সক্রিয় টার্গেট</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {perClassRows.map((row) => (
              <tr key={row.classId} className="hover:bg-slate-50/70">
                <td className="py-2.5 pl-4 pr-3 font-bold text-slate-900">{row.classNameBn}</td>
                <td className="py-2.5 px-3 text-slate-700">{toBengaliNumber(row.totalStudents)} জন</td>
                <td className="py-2.5 px-3 font-semibold text-indigo-800">
                  {toBengaliNumber(row.brought)} জন
                </td>
                <td className="py-2.5 px-3 font-semibold text-emerald-800">
                  {toBengaliNumber(row.completed)} জন
                </td>
                <td className="py-2.5 px-3 font-bold text-rose-700">
                  {row.missed > 0 ? `${toBengaliNumber(row.missed)} জন` : '০'}
                </td>
                <td className="py-2.5 px-3 font-semibold text-teal-800">
                  {row.returned > 0 ? `${toBengaliNumber(row.returned)} জন` : '—'}
                </td>
                <td className="py-2.5 px-3 font-semibold text-rose-700">
                  {row.lessonMissed > 0 ? `${toBengaliNumber(row.lessonMissed)} জন` : '—'}
                </td>
                <td className="py-2.5 px-3 font-semibold text-amber-800">
                  {row.positive > 0 ? `${toBengaliNumber(row.positive)} ★` : '—'}
                </td>
                <td className="py-2.5 pl-3 pr-4 text-right font-bold text-rose-700">
                  {row.targets > 0 ? `${toBengaliNumber(row.targets)} জন` : '০'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

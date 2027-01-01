import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import {
  MASTER_CLASS_ROUTINE,
  ROUTINE_PERIODS,
  doesRoutineCellMatchTeacher,
  resolveRoutineTeacherCanonical,
} from '../data/masterClassRoutine';
import {
  getAcademicPhaseStatus,
  getDhakaNowMinutes,
  parseRoutineTimeRange,
} from '../data/curriculum66DayAndLifeReadiness';
import { toBengaliNumber } from '../utils/bengali';

const REMINDER_PREF_KEY = 'dlikon_teacher_class_reminder_enabled_v1';

export interface RoutineClassTarget {
  classId: string;
  subjectBn: string;
  periodNo?: number;
  tab?: 'books_sprint' | 'lesson_plans' | 'life_readiness';
}

interface TeacherRoutineReminderCardProps {
  teacherName: string;
  onOpenClassPlan: (target: RoutineClassTarget) => void;
  onOpenFullRoutine?: () => void;
  onOpenLifeReadiness?: () => void;
  variant?: 'light' | 'dark';
}

function playReminderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 783.99, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.45);
    });
  } catch {
    // ignore autoplay restriction
  }
}

export const TeacherRoutineReminderCard: React.FC<TeacherRoutineReminderCardProps> = ({
  teacherName,
  onOpenClassPlan,
  onOpenFullRoutine,
  onOpenLifeReadiness,
  variant = 'light',
}) => {
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(REMINDER_PREF_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [activeAlertMsg, setActiveAlertMsg] = useState<string | null>(null);
  const alertedSlotsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const canonical = resolveRoutineTeacherCanonical(teacherName);
  const nowMinutes = useMemo(() => getDhakaNowMinutes(new Date(nowTick)), [nowTick]);
  const phaseInfo = useMemo(() => getAcademicPhaseStatus(), [nowTick]);

  const myClasses = useMemo(() => {
    const items: Array<{
      key: string;
      periodNo: number;
      labelBn: string;
      timeBn: string;
      startMin: number;
      endMin: number;
      classId: string;
      classNameBn: string;
      subjectBn: string;
      status: 'running' | 'upcoming' | 'done';
      minsUntil: number;
    }> = [];

    for (const p of ROUTINE_PERIODS) {
      if (p.isBreak || p.isAssembly) continue;
      const { startMin, endMin } = parseRoutineTimeRange(p.timeBn);
      for (const row of MASTER_CLASS_ROUTINE) {
        const cell = row.slots[p.periodNo];
        if (!cell || !doesRoutineCellMatchTeacher(cell.teacherBn, teacherName)) continue;
        let status: 'running' | 'upcoming' | 'done' = 'upcoming';
        if (nowMinutes >= startMin && nowMinutes < endMin) status = 'running';
        else if (nowMinutes >= endMin) status = 'done';
        items.push({
          key: `${p.periodNo}_${row.classId}_${cell.subjectBn}`,
          periodNo: p.periodNo,
          labelBn: p.labelBn,
          timeBn: p.timeBn,
          startMin,
          endMin,
          classId: row.classId,
          classNameBn: row.classNameBn,
          subjectBn: cell.subjectBn,
          status,
          minsUntil: startMin - nowMinutes,
        });
      }
    }
    return items.sort((a, b) => a.startMin - b.startMin);
  }, [teacherName, nowMinutes]);

  const runningClass = myClasses.find((c) => c.status === 'running') || null;
  const nextClass = myClasses.find((c) => c.status === 'upcoming') || null;

  // Trigger a gentle in-app chime + banner when next class is 5 minutes away (or just starting)
  useEffect(() => {
    if (!reminderEnabled || !nextClass) return;
    if (nextClass.minsUntil > 0 && nextClass.minsUntil <= 5) {
      const slotKey = `${new Date(nowTick).toDateString()}_${nextClass.key}`;
      if (!alertedSlotsRef.current.has(slotKey)) {
        alertedSlotsRef.current.add(slotKey);
        playReminderChime();
        setActiveAlertMsg(
          `রিমাইন্ডার: আর ${toBengaliNumber(nextClass.minsUntil)} মিনিট পর ${nextClass.classNameBn} শ্রেণির ${nextClass.subjectBn} (${nextClass.labelBn} পিরিয়ড) শুরু হবে!`
        );
      }
    }
  }, [reminderEnabled, nextClass, nowTick]);

  const toggleReminder = () => {
    const next = !reminderEnabled;
    setReminderEnabled(next);
    try {
      localStorage.setItem(REMINDER_PREF_KEY, String(next));
    } catch {
      // ignore storage error
    }
    if (next) {
      playReminderChime();
      setActiveAlertMsg('ক্লাস রিমাইন্ডার চালু করা হয়েছে — প্রতিটি ক্লাসের ৫ মিনিট আগে মৃদু ঘণ্টা ও সতর্কবার্তা পাবেন।');
      window.setTimeout(() => setActiveAlertMsg(null), 5000);
    } else {
      setActiveAlertMsg(null);
    }
  };

  if (myClasses.length === 0) return null;

  const isDark = variant === 'dark';

  return (
    <div
      className={
        isDark
          ? 'bg-gradient-to-br from-[#0B3235] via-[#0F4347] to-[#135257] text-white rounded-2xl p-4 sm:p-5 border border-teal-800/60 space-y-4'
          : 'bg-white rounded-2xl border border-teal-200/90 shadow-xs p-4 sm:p-5 space-y-4'
      }
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                isDark
                  ? 'text-[10.5px] font-bold px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200'
                  : 'text-[10.5px] font-bold px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-900'
              }
            >
              আজকের রুটিন ও লাইভ রিমাইন্ডার
            </span>
            <span
              className={
                isDark
                  ? 'text-[10.5px] font-semibold px-2 py-0.5 rounded bg-white/10 border border-white/15 text-teal-100'
                  : 'text-[10.5px] font-semibold px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900'
              }
            >
              {phaseInfo.labelBn}
            </span>
            <span
              className={
                isDark ? 'text-[11px] text-teal-100/90 tabular-nums' : 'text-[11px] text-slate-600 tabular-nums'
              }
            >
              মোট ক্লাস: <strong>{toBengaliNumber(myClasses.length)}টি</strong>
            </span>
          </div>
          <h2
            className={
              isDark
                ? 'text-base sm:text-lg font-serif font-bold'
                : 'text-base sm:text-lg font-serif font-bold text-[#0F1E3D]'
            }
          >
            {isDark
              ? `আমার আইসিটি ও শিক্ষক কার্যক্রম (${canonical})`
              : `${canonical} — আজকের আমার ক্লাস ও ১৫-মিনিট প্ল্যান`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleReminder}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition border ${
              reminderEnabled
                ? isDark
                  ? 'bg-emerald-500/25 border-emerald-300/50 text-emerald-100 hover:bg-emerald-500/35'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                : isDark
                ? 'bg-white/10 border-white/20 text-teal-100 hover:bg-white/20'
                : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
            }`}
            title="ক্লাস শুরুর ৫ মিনিট আগে রিমাইন্ডার"
          >
            {reminderEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>{reminderEnabled ? 'রিমাইন্ডার চালু' : 'রিমাইন্ডার বন্ধ'}</span>
          </button>

          {onOpenLifeReadiness && (
            <button
              type="button"
              onClick={onOpenLifeReadiness}
              className={
                isDark
                  ? 'px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
                  : 'px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
              }
            >
              <Sparkles className={`w-3.5 h-3.5 ${isDark ? 'text-amber-300' : 'text-indigo-700'}`} />
              <span>লাইফ রেডিনেস</span>
            </button>
          )}

          {onOpenFullRoutine && (
            <button
              type="button"
              onClick={onOpenFullRoutine}
              className={
                isDark
                  ? 'px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
                  : 'px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
              }
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>পূর্ণ রুটিন</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Highlight Strip: Active Alert OR Running/Next Class Spotlight */}
      {(activeAlertMsg || runningClass || nextClass) && (
        <div
          className={`rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
            activeAlertMsg
              ? isDark
                ? 'bg-amber-400/25 border border-amber-300/60 text-amber-50'
                : 'bg-amber-50 border border-amber-300 text-amber-950'
              : runningClass
              ? isDark
                ? 'bg-emerald-500/20 border border-emerald-300/40 text-emerald-50'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-950'
              : isDark
              ? 'bg-white/10 border border-white/15 text-teal-50'
              : 'bg-sky-50 border border-sky-200 text-sky-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 shrink-0" />
            <span className="font-bold leading-snug">
              {activeAlertMsg
                ? activeAlertMsg
                : runningClass
                ? `এখন চলছে: ${runningClass.classNameBn} শ্রেণি — ${runningClass.subjectBn} (${runningClass.timeBn})`
                : nextClass
                ? `পরবর্তী ক্লাস: ${nextClass.classNameBn} শ্রেণি — ${nextClass.subjectBn} (${nextClass.timeBn}${
                    nextClass.minsUntil > 0
                      ? `, ${toBengaliNumber(nextClass.minsUntil)} মিনিট পর`
                      : ''
                  })`
                : ''}
            </span>
          </div>
          {(runningClass || nextClass) && (
            <button
              type="button"
              onClick={() => {
                const t = runningClass || nextClass!;
                onOpenClassPlan({
                  classId: t.classId,
                  subjectBn: t.subjectBn,
                  periodNo: t.periodNo,
                  tab: 'books_sprint',
                });
              }}
              className="px-3 py-1 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <PlayCircle className="w-3.5 h-3.5 text-amber-300" />
              <span>১৫ মি. ক্লাস প্ল্যান খুলুন</span>
            </button>
          )}
        </div>
      )}

      {/* Grid of Teacher's Assigned Routine Periods */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
        {myClasses.map((cls) => {
          const isRunning = cls.status === 'running';
          const isDone = cls.status === 'done';
          return (
            <button
              key={cls.key}
              type="button"
              onClick={() =>
                onOpenClassPlan({
                  classId: cls.classId,
                  subjectBn: cls.subjectBn,
                  periodNo: cls.periodNo,
                  tab: 'books_sprint',
                })
              }
              className={`text-left rounded-xl p-3 border transition cursor-pointer space-y-1 flex flex-col justify-between ${
                isDark
                  ? isRunning
                    ? 'bg-emerald-500/25 border-emerald-300/70 ring-1 ring-emerald-300/50'
                    : isDone
                    ? 'bg-white/5 border-white/10 opacity-75 hover:opacity-100'
                    : 'bg-white/10 hover:bg-white/15 border-white/15'
                  : isRunning
                  ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300'
                  : isDone
                  ? 'bg-slate-50 border-slate-200 opacity-80 hover:opacity-100'
                  : 'bg-teal-50/40 hover:bg-teal-50 border-teal-200'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold tabular-nums">
                  <span className={isDark ? 'text-amber-200' : 'text-teal-800'}>
                    {cls.labelBn} পিরিয়ড
                  </span>
                  <span
                    className={
                      isRunning
                        ? isDark
                          ? 'text-emerald-200'
                          : 'text-emerald-700'
                        : isDark
                        ? 'text-teal-100/80'
                        : 'text-slate-500'
                    }
                  >
                    {cls.timeBn.split('–')[0]}
                  </span>
                </div>
                <div
                  className={`text-xs sm:text-[13px] font-bold leading-tight ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {cls.classNameBn} শ্রেণি
                </div>
                <div
                  className={`text-[11px] truncate ${
                    isDark ? 'text-teal-100' : 'text-slate-600'
                  }`}
                  title={cls.subjectBn}
                >
                  {cls.subjectBn}
                </div>
              </div>

              <div
                className={`pt-1.5 mt-1 border-t flex items-center justify-between gap-1 text-[10px] font-bold ${
                  isDark ? 'border-white/15' : 'border-slate-200/80'
                }`}
              >
                {isRunning ? (
                  <span className={isDark ? 'text-emerald-200' : 'text-emerald-700'}>
                    ● এখন চলছে
                  </span>
                ) : isDone ? (
                  <span className={`inline-flex items-center gap-0.5 ${isDark ? 'text-teal-200/80' : 'text-slate-500'}`}>
                    <CheckCircle2 className="w-3 h-3" /> সময় শেষ
                  </span>
                ) : (
                  <span className={isDark ? 'text-amber-200' : 'text-sky-700'}>
                    {cls.minsUntil > 0 && cls.minsUntil <= 120
                      ? `${toBengaliNumber(cls.minsUntil)} মি. পর`
                      : 'বই ও প্ল্যান'}
                  </span>
                )}
                <BookOpenCheck
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isDark ? 'text-amber-300' : 'text-[#0F4347]'
                  }`}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

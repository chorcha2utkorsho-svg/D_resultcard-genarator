import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarRange,
  CheckCircle2,
  Circle,
  Clock,
  Lightbulb,
  NotebookPen,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PortalAuthSession } from '../types';
import { TeacherLessonPlan } from '../types/teacherMastery';
import {
  MASTER_CLASS_ROUTINE,
  doesRoutineCellMatchTeacher,
} from '../data/masterClassRoutine';
import {
  SPRINT_MONTH_RANGES,
  SPRINT_TOTAL_DAYS,
  convert66DayLessonToTeacherPlan,
  findReadyBook,
  generate66DaySessionPlan,
  getAcademicPhaseStatus,
  getReadyBooksForClass,
} from '../data/curriculum66DayAndLifeReadiness';
import { toBengaliNumber } from '../utils/bengali';

const SPRINT_DONE_STORAGE_KEY = 'dlikon_66day_sprint_completed_v1';

function readCompletedMap(): Record<string, number[]> {
  try {
    const raw = localStorage.getItem(SPRINT_DONE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCompletedMap(map: Record<string, number[]>) {
  try {
    localStorage.setItem(SPRINT_DONE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

interface RoutineBooksAndSprintPanelProps {
  session: PortalAuthSession;
  initialClassId?: string;
  initialSubjectBn?: string;
  onSendToNotebook: (plan: TeacherLessonPlan) => void;
  onOpenLifeReadiness?: () => void;
}

export const RoutineBooksAndSprintPanel: React.FC<RoutineBooksAndSprintPanelProps> = ({
  session,
  initialClassId,
  initialSubjectBn,
  onSendToNotebook,
  onOpenLifeReadiness,
}) => {
  const teacherLookupName =
    session.accountId === 'staff_ent_prince' ||
    session.staffCode === 'DL-ADMIN' ||
    session.staffCode === 'DL-DIR-04' ||
    String(session.displayName || '').includes('ডেভেলপার')
      ? 'প্রিন্স_আকাশমেলা'
      : session.displayName || '';

  const myRoutineClassIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of MASTER_CLASS_ROUTINE) {
      if (
        Object.values(row.slots).some(
          (cell) => cell && doesRoutineCellMatchTeacher(cell.teacherBn, teacherLookupName)
        )
      ) {
        set.add(row.classId);
      }
    }
    return set;
  }, [teacherLookupName]);

  const sortedClassRows = useMemo(() => {
    return [...MASTER_CLASS_ROUTINE].sort((a, b) => {
      const aMine = myRoutineClassIds.has(a.classId) ? 0 : 1;
      const bMine = myRoutineClassIds.has(b.classId) ? 0 : 1;
      return aMine - bMine;
    });
  }, [myRoutineClassIds]);

  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || sortedClassRows[0]?.classId || 'class_1'
  );
  const classBooks = useMemo(() => getReadyBooksForClass(selectedClassId), [selectedClassId]);

  const [selectedSubjectBn, setSelectedSubjectBn] = useState<string>(() => {
    const b = findReadyBook(initialClassId || sortedClassRows[0]?.classId || 'class_1', initialSubjectBn);
    return b?.subjectBn || '';
  });

  useEffect(() => {
    if (initialClassId) {
      setSelectedClassId(initialClassId);
      const b = findReadyBook(initialClassId, initialSubjectBn);
      if (b) setSelectedSubjectBn(b.subjectBn);
    }
  }, [initialClassId, initialSubjectBn]);

  const activeBook = useMemo(
    () => findReadyBook(selectedClassId, selectedSubjectBn) || classBooks[0] || null,
    [selectedClassId, selectedSubjectBn, classBooks]
  );

  const lessons = useMemo(
    () => (activeBook ? generate66DaySessionPlan(activeBook) : []),
    [activeBook]
  );

  const phaseInfo = useMemo(() => getAcademicPhaseStatus(), []);
  const [selectedDayNo, setSelectedDayNo] = useState<number>(phaseInfo.sprintDayNo || 1);
  const [subView, setSubView] = useState<'daily_plan' | 'roadmap_66'>('daily_plan');
  const [monthFilter, setMonthFilter] = useState<0 | 1 | 2 | 3>(0);
  const [completedMap, setCompletedMap] = useState<Record<string, number[]>>(() =>
    readCompletedMap()
  );

  // Embedded 15-Minute Core Teaching Countdown Timer
  const CORE_SECONDS = 15 * 60;
  const [coreRemaining, setCoreRemaining] = useState<number>(CORE_SECONDS);
  const [coreRunning, setCoreRunning] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const audioRef = useRef<AudioContext | null>(null);

  const playBell = () => {
    if (!soundOn) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = audioRef.current || new AudioCtx();
      audioRef.current = ctx;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.5);
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!coreRunning) return;
    const id = window.setInterval(() => {
      setCoreRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setCoreRunning(false);
          playBell();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [coreRunning, soundOn]);

  const activeBookDoneDays = useMemo(
    () => (activeBook ? completedMap[activeBook.id] || [] : []),
    [activeBook, completedMap]
  );

  const toggleDayDone = (bookId: string, dayNo: number) => {
    setCompletedMap((prev) => {
      const current = prev[bookId] || [];
      const exists = current.includes(dayNo);
      const nextDays = exists
        ? current.filter((d) => d !== dayNo)
        : [...current, dayNo].sort((a, b) => a - b);
      const next = { ...prev, [bookId]: nextDays };
      saveCompletedMap(next);
      return next;
    });
  };

  const activeLesson =
    lessons.find((l) => l.dayNo === selectedDayNo) || lessons[0] || null;

  const filteredRoadmap = useMemo(() => {
    if (monthFilter === 0) return lessons;
    return lessons.filter((l) => l.monthNo === monthFilter);
  }, [lessons, monthFilter]);

  const donePct = Math.round((activeBookDoneDays.length / SPRINT_TOTAL_DAYS) * 100);
  const coreMins = Math.floor(coreRemaining / 60);
  const coreSecs = coreRemaining % 60;
  const corePct = Math.round((coreRemaining / CORE_SECONDS) * 100);

  return (
    <div className="space-y-4">
      {/* Phase Explanation Banner */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900">
              সপ্তাহে ৫ দিন ক্লাস · ২ দিন ছুটি
            </span>
            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
              মাস ১–৩ = ৬৬ দিনে সম্পূর্ণ বই সম্পন্ন
            </span>
            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900">
              মাস ৪–১২ = লাইফ রেডিনেস লার্নিং
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-serif font-bold text-[#0F1E3D]">
            রুটিনভিত্তিক রেডি বই, ৬৬-দিনের সেশন প্ল্যান ও ১৫-মিনিট মূল পাঠ বিল্ডার
          </h2>
          <p className="text-xs text-slate-600">
            শ্রেণি ও বই নির্বাচন করে আজকের পাঠ বেছে নিন — স্বয়ংক্রিয়ভাবে ১৫ মিনিটের মূল পড়া ও ম্যাক্সিমাম ক্লিয়ারিটি অ্যাক্টিভিটি প্ল্যান তৈরি হয়ে যাবে।
          </p>
        </div>

        {onOpenLifeReadiness && (
          <button
            type="button"
            onClick={onOpenLifeReadiness}
            className="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>পরবর্তী ৯ মাসের লাইফ রেডিনেস দেখুন</span>
          </button>
        )}
      </div>

      {/* Step 1: Class Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-800">
            ১. শ্রেণি নির্বাচন করুন (আপনার রুটিনের শ্রেণিগুলো প্রথমে দেখানো হয়েছে)
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sortedClassRows.map((row) => {
            const isMine = myRoutineClassIds.has(row.classId);
            const active = selectedClassId === row.classId;
            return (
              <button
                key={row.classId}
                type="button"
                onClick={() => {
                  setSelectedClassId(row.classId);
                  const first = getReadyBooksForClass(row.classId)[0];
                  if (first) setSelectedSubjectBn(first.subjectBn);
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : isMine
                    ? 'bg-teal-50 text-teal-900 border-teal-300 hover:bg-teal-100'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{row.classNameBn}</span>
                {isMine && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-amber-300' : 'bg-teal-600'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Step 2: Ready Subject Books for Selected Class */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="text-xs font-bold text-slate-800">
            ২. রুটিন অনুযায়ী রেডি বই নির্বাচন করুন ({toBengaliNumber(classBooks.length)}টি বই প্রস্তুত)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {classBooks.map((book) => {
              const active = activeBook?.id === book.id;
              const doneArr = completedMap[book.id] || [];
              const pct = Math.round((doneArr.length / SPRINT_TOTAL_DAYS) * 100);
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setSelectedSubjectBn(book.subjectBn)}
                  className={`text-left rounded-xl p-3 border transition cursor-pointer space-y-2 ${
                    active
                      ? 'bg-[#0F4347] text-white border-[#0F4347]'
                      : 'bg-slate-50/70 hover:bg-slate-100 text-slate-900 border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className={`text-[10px] font-bold ${
                          active ? 'text-amber-200' : 'text-teal-800'
                        }`}
                      >
                        {book.subjectBn}
                      </div>
                      <div className="text-xs font-bold leading-snug line-clamp-2">
                        {book.bookTitleBn}
                      </div>
                    </div>
                    <BookOpen
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    />
                  </div>
                  <div className="space-y-1">
                    <div
                      className={`w-full h-1.5 rounded-full overflow-hidden ${
                        active ? 'bg-white/20' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className={`h-full transition-all ${
                          active ? 'bg-amber-400' : 'bg-emerald-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div
                      className={`text-[10px] font-semibold flex items-center justify-between tabular-nums ${
                        active ? 'text-teal-100' : 'text-slate-500'
                      }`}
                    >
                      <span>
                        সম্পন্ন: {toBengaliNumber(doneArr.length)}/{toBengaliNumber(SPRINT_TOTAL_DAYS)} দিন
                      </span>
                      <span>{toBengaliNumber(pct)}%</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mode Switcher: Daily 15-Min Plan vs Full 66-Day Roadmap */}
      {activeBook && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 gap-1 self-start">
            <button
              type="button"
              onClick={() => setSubView('daily_plan')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                subView === 'daily_plan'
                  ? 'bg-[#0F1E3D] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>আজকের ১৫ মি. ক্লাস প্ল্যান</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('roadmap_66')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                subView === 'roadmap_66'
                  ? 'bg-[#0F1E3D] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>পূর্ণ ৬৬ দিনের সেশন রোডম্যাপ</span>
            </button>
          </div>

          <div className="text-xs font-bold text-slate-700 tabular-nums">
            বইয়ের অগ্রগতি: <span className="text-emerald-800">{toBengaliNumber(donePct)}%</span> (
            {toBengaliNumber(activeBookDoneDays.length)}/{toBengaliNumber(SPRINT_TOTAL_DAYS)} দিন সম্পন্ন)
          </div>
        </div>
      )}

      {/* VIEW A: SELECTED DAY'S 15-MINUTE CORE + ACTIVITY-BASED CLARITY PLAN */}
      {activeBook && activeLesson && subView === 'daily_plan' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left 8 cols: Full Lesson Plan Card */}
          <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
            {/* Day Selector Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-[#0F1E3D] text-white text-[10.5px] font-bold tabular-nums">
                    দিন {toBengaliNumber(activeLesson.dayNo)} / ৬৬
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10.5px] font-semibold">
                    মাস {toBengaliNumber(activeLesson.monthNo)} · সপ্তাহ {toBengaliNumber(activeLesson.weekNo)} · {activeLesson.dayInWeekBn}
                  </span>
                  {activeLesson.isCheckpoint && (
                    <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 text-[10.5px] font-bold inline-flex items-center gap-1">
                      <Award className="w-3 h-3" />
                      {activeLesson.checkpointLabelBn}
                    </span>
                  )}
                </div>
                <h3 className="text-base sm:text-lg font-serif font-bold text-[#0F1E3D]">
                  {activeLesson.lessonTopicBn}
                </h3>
                <p className="text-xs text-slate-600">
                  <strong>{activeBook.bookTitleBn}</strong> — অধ্যায় {toBengaliNumber(activeLesson.unitNo)}: {activeLesson.chapterTitleBn}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={selectedDayNo <= 1}
                  onClick={() => setSelectedDayNo((d) => Math.max(1, d - 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold disabled:opacity-40 cursor-pointer hover:bg-slate-50"
                >
                  ← আগের দিন
                </button>
                <select
                  aria-label="পাঠ দিন নির্বাচন"
                  value={selectedDayNo}
                  onChange={(e) => setSelectedDayNo(Number(e.target.value))}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white text-slate-800"
                >
                  {lessons.map((l) => (
                    <option key={l.dayNo} value={l.dayNo}>
                      দিন {toBengaliNumber(l.dayNo)} ({l.isCheckpoint ? '★ ' : ''}অ-{toBengaliNumber(l.unitNo)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={selectedDayNo >= SPRINT_TOTAL_DAYS}
                  onClick={() => setSelectedDayNo((d) => Math.min(SPRINT_TOTAL_DAYS, d + 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold disabled:opacity-40 cursor-pointer hover:bg-slate-50"
                >
                  পরের দিন →
                </button>
              </div>
            </div>

            {/* Learning Objective */}
            <div className="rounded-xl bg-sky-50/80 border border-sky-200 px-4 py-3 flex items-start gap-2.5 text-xs text-sky-950">
              <Target className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">আজকের শিখনফল: </span>
                {activeLesson.learningObjectiveBn}
              </div>
            </div>

            {/* 4-Stage 40-Minute Blueprint */}
            <div className="space-y-3">
              {/* Stage 1: 5 Min Hook */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900">
                    ধাপ ১ · মনোযোগ আকর্ষণ ও পূর্বজ্ঞান যাচাই
                  </div>
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                    ৫ মিনিট
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{activeLesson.warmup5MinBn}</p>
              </div>

              {/* Stage 2: EXACTLY 15 Min Core Reading */}
              <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-emerald-950">
                    ধাপ ২ · মূল পড়া / ফোকাসড টিচিং (কোনো অতিরিক্ত বক্তৃতা নয়!)
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-emerald-700 text-white">
                    ঠিক ১৫ মিনিট
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-950 pl-4 list-disc leading-relaxed">
                  {activeLesson.core15MinBulletsBn.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
                <div className="rounded-lg bg-white border border-emerald-200 px-3 py-2 text-[11.5px] text-slate-800">
                  <strong className="text-emerald-900">বোর্ডে লিখবেন: </strong>
                  {activeLesson.boardKeyPointsBn}
                </div>
              </div>

              {/* Stage 3: 15 Min Maximum Clarity & Activity-Based Learning */}
              <div className="rounded-xl border-2 border-indigo-300 bg-indigo-50/50 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-indigo-950">
                    ধাপ ৩ · ম্যাক্সিমাম ক্লিয়ারিটি ও অ্যাক্টিভিটি-বেইজড লার্নিং
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-indigo-700 text-white">
                    ১৫ মিনিট
                  </span>
                </div>
                <div className="text-xs font-bold text-indigo-900">
                  🎯 {activeLesson.activity15MinTitleBn}
                </div>
                <ol className="space-y-1.5 text-xs text-slate-800 pl-4 list-decimal leading-relaxed">
                  {activeLesson.activity15MinStepsBn.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <div className="rounded-lg bg-white border border-indigo-200 p-3 space-y-1">
                  <div className="text-[11px] font-bold text-indigo-900 flex items-center gap-1">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                    <span>শিক্ষার্থীর ম্যাক্সিমাম ক্লিয়ারিটি নিশ্চিত করার প্রশ্ন:</span>
                  </div>
                  <ul className="space-y-0.5 text-[11.5px] text-slate-700 pl-4 list-disc">
                    {activeLesson.clarityQuestionsBn.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Stage 4: 5 Min Quick Assessment & Homework */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-1 text-xs font-bold text-amber-950">
                    <span>ধাপ ৪ · তাৎক্ষণিক মূল্যায়ন</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200 text-amber-950">
                      ৫ মিনিট
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {activeLesson.assessment5MinBn}
                  </p>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 space-y-1">
                  <div className="text-xs font-bold text-teal-950">হালকা বাড়ির কাজ</div>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {activeLesson.homeworkBn}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => toggleDayDone(activeBook.id, activeLesson.dayNo)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition border ${
                  activeBookDoneDays.includes(activeLesson.dayNo)
                    ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                }`}
              >
                {activeBookDoneDays.includes(activeLesson.dayNo) ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>দিন {toBengaliNumber(activeLesson.dayNo)} সম্পন্ন হয়েছে ✓</span>
                  </>
                ) : (
                  <>
                    <Circle className="w-4 h-4" />
                    <span>আজ সম্পন্ন চিহ্নিত করুন</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  onSendToNotebook(
                    convert66DayLessonToTeacherPlan({
                      book: activeBook,
                      lesson: activeLesson,
                      teacherId: session.accountId || 'staff_local',
                      teacherNameBn: session.displayName || 'শিক্ষক',
                      teacherDesignationBn: session.designationBn || session.subLabel,
                    })
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <NotebookPen className="w-4 h-4 text-amber-300" />
                <span>লেসন প্ল্যান নোটবুকে নিন (এডিট ও PDF)</span>
              </button>
            </div>
          </div>

          {/* Right 4 cols: Dedicated 15-Minute Core Teaching Timer + Materials */}
          <div className="xl:col-span-4 space-y-4">
            <div className="bg-gradient-to-br from-[#0B3235] to-[#135257] text-white rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-bold text-amber-200 uppercase tracking-wide">
                    ফোকাস টাইমার
                  </div>
                  <h4 className="text-sm font-bold">১৫ মিনিটের মূল পড়া শেষ করুন</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundOn((s) => !s)}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                  title="ঘণ্টা শব্দ চালু/বন্ধ"
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-teal-200" />}
                </button>
              </div>

              <div className="rounded-xl bg-white/10 border border-white/15 py-5 text-center space-y-3">
                <div className="text-5xl font-bold tabular-nums tracking-wider text-amber-300">
                  {toBengaliNumber(String(coreMins).padStart(2, '0'))}:
                  {toBengaliNumber(String(coreSecs).padStart(2, '0'))}
                </div>
                <div className="mx-4 h-2 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-700"
                    style={{ width: `${corePct}%` }}
                  />
                </div>
                {coreRemaining === 0 && (
                  <div className="text-xs font-bold text-emerald-200 px-2">
                    ১৫ মিনিট সম্পন্ন! এবার অ্যাক্টিভিটি-বেইজড লার্নিং শুরু করুন।
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (coreRemaining === 0) setCoreRemaining(CORE_SECONDS);
                    setCoreRunning((r) => !r);
                  }}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    coreRunning
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'bg-white text-[#0B3235] hover:bg-amber-50'
                  }`}
                >
                  {coreRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{coreRunning ? 'বিরতি দিন' : '১৫ মি. শুরু করুন'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCoreRunning(false);
                    setCoreRemaining(CORE_SECONDS);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>রিসেট</span>
                </button>
              </div>
              <p className="text-[11px] text-teal-100/90 leading-relaxed">
                মোট ৪০ মিনিটের ক্লাস: <strong>৫ মি.</strong> সূচনা → <strong>১৫ মি.</strong> মূল পড়া → <strong>১৫ মি.</strong> অ্যাক্টিভিটি → <strong>৫ মি.</strong> মূল্যায়ন।
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-900">প্রয়োজনীয় উপকরণ</div>
              <div className="flex flex-wrap gap-1.5">
                {activeLesson.materialsBn.map((m) => (
                  <span
                    key={m}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-semibold"
                  >
                    {m}
                  </span>
                ))}
              </div>
              <div className="pt-2 border-t border-slate-100 text-[11.5px] text-slate-600 leading-relaxed">
                <strong className="text-slate-800">বাস্তব উদাহরণ: </strong>
                {activeLesson.realLifeExampleBn}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW B: FULL 66-DAY SESSION ROADMAP (WEEKS 1–13) */}
      {activeBook && subView === 'roadmap_66' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#0F1E3D]">
                {activeBook.bookTitleBn} — পূর্ণ ৬৬ দিনের সেশন রোডম্যাপ
              </h3>
              <p className="text-[11.5px] text-slate-500">
                প্রতি সপ্তাহে ৫ দিন ক্লাস (রবি–বৃহঃ), শুক্রবার ও শনিবার ছুটি। যেকোনো দিনে ক্লিক করলে ১৫ মিনিটের মূল পাঠ প্ল্যান খুলে যাবে।
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setMonthFilter(0)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  monthFilter === 0
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                সব (৬৬ দিন)
              </button>
              {SPRINT_MONTH_RANGES.map((m) => (
                <button
                  key={m.monthNo}
                  type="button"
                  onClick={() => setMonthFilter(m.monthNo)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    monthFilter === m.monthNo
                      ? 'bg-[#0F4347] text-white border-[#0F4347]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {m.labelBn}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 font-bold">সম্পন্ন</th>
                  <th className="py-2.5 px-3 font-bold">দিন / সপ্তাহ</th>
                  <th className="py-2.5 px-3 font-bold">অধ্যায় ও পাঠের বিষয়বস্তু</th>
                  <th className="py-2.5 px-3 font-bold">১৫ মি. অ্যাক্টিভিটি</th>
                  <th className="py-2.5 px-3 text-right font-bold">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRoadmap.map((l) => {
                  const isDone = activeBookDoneDays.includes(l.dayNo);
                  return (
                    <tr
                      key={l.dayNo}
                      className={`transition ${
                        l.isCheckpoint
                          ? 'bg-amber-50/70 hover:bg-amber-50'
                          : isDone
                          ? 'bg-emerald-50/40'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleDayDone(activeBook.id, l.dayNo)}
                          className="cursor-pointer"
                          title={isDone ? 'অসম্পূর্ণ করুন' : 'সম্পন্ন চিহ্নিত করুন'}
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300 hover:text-emerald-600" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                        <div className="font-bold text-[#0F1E3D]">
                          দিন {toBengaliNumber(l.dayNo)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          সপ্তাহ {toBengaliNumber(l.weekNo)} · {l.dayInWeekBn}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 leading-snug">
                          {l.lessonTopicBn}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          অধ্যায় {toBengaliNumber(l.unitNo)}: {l.chapterTitleBn}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-700 max-w-[260px]">
                        {l.activity15MinTitleBn}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDayNo(l.dayNo);
                            setSubView('daily_plan');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0F4347] hover:bg-[#0B3235] text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          প্ল্যান খুলুন
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

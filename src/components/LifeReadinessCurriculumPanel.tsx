import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Heart,
  Laptop,
  Leaf,
  MessageCircle,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { PortalAuthSession } from '../types';
import { TeacherLessonPlan } from '../types/teacherMastery';
import {
  AGE_TIER_META,
  AgeTierKey,
  LIFE_READINESS_MONTHS,
  LifeReadinessMonthPlan,
  convertLifeReadinessToTeacherPlan,
  resolveAgeTierForClass,
} from '../data/curriculum66DayAndLifeReadiness';
import { toBengaliNumber } from '../utils/bengali';

const LIFE_DONE_KEY = 'dlikon_life_readiness_done_v1';

function readLifeDoneMap(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(LIFE_DONE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLifeDoneMap(map: Record<string, string[]>) {
  try {
    localStorage.setItem(LIFE_DONE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

const MONTH_ICONS: Record<
  LifeReadinessMonthPlan['focusIconName'],
  React.ComponentType<{ className?: string }>
> = {
  message: MessageCircle,
  wallet: Wallet,
  laptop: Laptop,
  heart: Heart,
  users: Users,
  leaf: Leaf,
  shield: ShieldCheck,
  sparkles: Sparkles,
  trophy: Trophy,
};

interface LifeReadinessCurriculumPanelProps {
  session: PortalAuthSession;
  initialClassId?: string;
  onSendToNotebook: (plan: TeacherLessonPlan) => void;
}

export const LifeReadinessCurriculumPanel: React.FC<LifeReadinessCurriculumPanelProps> = ({
  session,
  initialClassId,
  onSendToNotebook,
}) => {
  const [activeTier, setActiveTier] = useState<AgeTierKey>(() =>
    initialClassId ? resolveAgeTierForClass(initialClassId) : 'grade_1_3'
  );
  const [selectedMonthNo, setSelectedMonthNo] = useState<number>(4);
  const [doneMap, setDoneMap] = useState<Record<string, string[]>>(() => readLifeDoneMap());

  const activeMonth = useMemo(
    () =>
      LIFE_READINESS_MONTHS.find((m) => m.monthNo === selectedMonthNo) ||
      LIFE_READINESS_MONTHS[0],
    [selectedMonthNo]
  );

  const tierDoneIds = doneMap[activeTier] || [];
  const totalSessionsInTier = LIFE_READINESS_MONTHS.length * 4;
  const tierPct = Math.round((tierDoneIds.length / totalSessionsInTier) * 100);

  const toggleDone = (sessionKey: string) => {
    setDoneMap((prev) => {
      const curr = prev[activeTier] || [];
      const nextList = curr.includes(sessionKey)
        ? curr.filter((x) => x !== sessionKey)
        : [...curr, sessionKey];
      const next = { ...prev, [activeTier]: nextList };
      saveLifeDoneMap(next);
      return next;
    });
  };

  const sessions = activeMonth.sessionsByTier[activeTier];
  const defaultClassInfoForTier: Record<AgeTierKey, { id: string; nameBn: string }> = {
    play_nursery: { id: 'nursery', nameBn: 'নার্সারী' },
    grade_1_3: { id: 'class_2', nameBn: 'দ্বিতীয়' },
    grade_4_5: { id: 'class_5', nameBn: 'পঞ্চম' },
    grade_6_9: { id: 'class_7', nameBn: 'সপ্তম' },
  };

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#0F4347] text-white p-5 sm:p-6 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-block text-[10.5px] font-bold px-2.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200">
              বছরের পরবর্তী ৯ মাস · মাস ৪ থেকে মাস ১২ (সপ্তাহ ১৪–৪৯)
            </span>
            <h2 className="text-lg sm:text-xl font-serif font-bold">
              লাইফ রেডিনেস লার্নিং কারিকুলাম (জীবন দক্ষতা ও বাস্তব প্রস্তুতি)
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100/90 max-w-2xl leading-relaxed">
              প্রথম ৩ মাসের ৬৬ দিনে পুরো পাঠ্যবই সম্পন্ন করার পর পরবর্তী ৯ মাস প্রতিটি শ্রেণিতে চলবে যোগাযোগ, আর্থিক সচেতনতা, ডিজিটাল নিরাপত্তা, স্বাস্থ্য, নেতৃত্ব, কৃষি, নৈতিকতা ও উদ্যোক্তা হওয়ার বাস্তব অনুশীলন।
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 min-w-[210px] space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-amber-200">এই স্তরের অগ্রগতি</span>
              <span className="tabular-nums">{toBengaliNumber(tierPct)}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${tierPct}%` }} />
            </div>
            <div className="text-[10.5px] text-indigo-100 tabular-nums">
              {toBengaliNumber(tierDoneIds.length)} / {toBengaliNumber(totalSessionsInTier)}টি সেশন সম্পন্ন
            </div>
          </div>
        </div>
      </div>

      {/* Age Tier Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="text-xs font-bold text-slate-800">বয়স ও শ্রেণি স্তর বেছে নিন:</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {AGE_TIER_META.map((t) => {
            const active = activeTier === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTier(t.key)}
                className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                  active
                    ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <div className="text-xs font-bold">{t.labelBn}</div>
                <div
                  className={`text-[10.5px] mt-0.5 ${
                    active ? 'text-amber-200' : 'text-slate-500'
                  }`}
                >
                  {t.classesBn}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 9-Month Journey Bar */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
        {LIFE_READINESS_MONTHS.map((m) => {
          const Icon = MONTH_ICONS[m.focusIconName];
          const active = selectedMonthNo === m.monthNo;
          const mDone = m.sessionsByTier[activeTier].filter((s) =>
            tierDoneIds.includes(`m${m.monthNo}_w${s.weekInMonth}`)
          ).length;
          return (
            <button
              key={m.monthNo}
              type="button"
              onClick={() => setSelectedMonthNo(m.monthNo)}
              className={`rounded-xl p-2.5 border text-center transition cursor-pointer space-y-1 flex flex-col items-center justify-between ${
                active
                  ? 'bg-[#0F4347] text-white border-[#0F4347]'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-amber-300' : m.accentClass}`} />
              <div className="text-[11px] font-bold">মাস {toBengaliNumber(m.monthNo)}</div>
              <div
                className={`text-[9.5px] font-semibold tabular-nums ${
                  active ? 'text-teal-100' : 'text-slate-500'
                }`}
              >
                {toBengaliNumber(mDone)}/৪ সম্পন্ন
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Month Detail & 4 Weekly Hands-on Sessions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h3 className="text-base sm:text-lg font-serif font-bold text-[#0F1E3D]">
              {activeMonth.monthTitleBn}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              <strong>মূল থিম:</strong> {activeMonth.themeBn} ·{' '}
              <strong>প্রত্যাশিত অর্জন:</strong> {activeMonth.outcomeByTier[activeTier]}
            </p>
          </div>
          <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 ${activeMonth.badgeClass}`}>
            ৪টি সাপ্তাহিক প্র্যাকটিক্যাল সেশন
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sessions.map((sess) => {
            const sKey = `m${activeMonth.monthNo}_w${sess.weekInMonth}`;
            const isDone = tierDoneIds.includes(sKey);
            return (
              <div
                key={sKey}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  isDone
                    ? 'bg-emerald-50/40 border-emerald-300'
                    : 'bg-slate-50/50 border-slate-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0F1E3D] text-white tabular-nums">
                        সপ্তাহ {toBengaliNumber(sess.globalWeekNo)}
                      </span>
                      <h4 className="text-sm font-bold text-[#0F1E3D] mt-1">{sess.titleBn}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleDone(sKey)}
                      className="cursor-pointer shrink-0"
                      title={isDone ? 'অসম্পূর্ণ চিহ্নিত করুন' : 'সম্পন্ন চিহ্নিত করুন'}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 hover:text-emerald-600" />
                      )}
                    </button>
                  </div>

                  <div className="rounded-lg bg-white border border-emerald-200 p-2.5 text-xs text-slate-800 leading-relaxed">
                    <strong className="text-emerald-900">১৫ মি. মূল ধারণা: </strong>
                    {sess.core15MinBn}
                  </div>
                  <div className="rounded-lg bg-white border border-indigo-200 p-2.5 text-xs text-slate-800 leading-relaxed">
                    <strong className="text-indigo-900">২০ মি. হাতে-কলমে অ্যাক্টিভিটি: </strong>
                    {sess.activity20MinBn}
                  </div>
                  <div className="rounded-lg bg-amber-50/80 border border-amber-200 p-2.5 text-[11.5px] text-amber-950 leading-relaxed">
                    <strong>বাসার লাইফ চ্যালেঞ্জ: </strong>
                    {sess.takeHomeChallengeBn}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => toggleDone(sKey)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition border ${
                      isDone
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                    }`}
                  >
                    {isDone ? 'সম্পন্ন ✓' : 'সম্পন্ন চিহ্নিত করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cls = defaultClassInfoForTier[activeTier];
                      onSendToNotebook(
                        convertLifeReadinessToTeacherPlan({
                          month: activeMonth,
                          session: sess,
                          classId: cls.id,
                          classNameBn: cls.nameBn,
                          teacherId: session.accountId || 'staff_local',
                          teacherNameBn: session.displayName || 'শিক্ষক',
                          teacherDesignationBn: session.designationBn || session.subLabel,
                        })
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <NotebookPen className="w-3.5 h-3.5 text-amber-300" />
                    <span>লেসন প্ল্যানে নিন</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

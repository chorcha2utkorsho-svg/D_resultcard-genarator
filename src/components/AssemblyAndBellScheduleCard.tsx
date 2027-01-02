import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Megaphone,
  RotateCcw,
  Save,
  Users,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import {
  ASSEMBLY_WEEK_DAYS,
  AssemblyDayKey,
  DEFAULT_ASSEMBLY_BELL_CONFIG,
  DEFAULT_BELL_SCHEDULE,
  SchoolAssemblyAndBellConfig,
  doesTeacherMatchAssemblyAssignment,
  getDhakaClockMinutes,
  getNextBellEntry,
  getTodayAssemblyDayMeta,
  loadLocalAssemblyBellConfig,
  normalizeAssemblyBellConfig,
  saveLocalAssemblyBellConfig,
} from '../data/schoolBellAndAssemblySchedule';
import {
  fetchAssemblyBellConfigFromFirestore,
  subscribeAssemblyBellConfig,
  upsertAssemblyBellConfigInFirestore,
} from '../services/firestoreSyncService';
import { toBengaliNumber } from '../utils/bengali';
import { resolveStaffCategoryKey } from '../utils/staffDesignations';

interface AssemblyAndBellScheduleCardProps {
  mode: 'manage' | 'teacher_reminder' | 'notice';
  currentTeacherId?: string;
  currentTeacherNameBn?: string;
  reviewerNameBn?: string;
}

function playGentleAssemblyChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // ignore autoplay restriction
  }
}

export const AssemblyAndBellScheduleCard: React.FC<AssemblyAndBellScheduleCardProps> = ({
  mode,
  currentTeacherId,
  currentTeacherNameBn,
  reviewerNameBn,
}) => {
  const { schoolInfo, updateSchoolInfo, staffAccounts, cloudUser } = useSchool();
  const [config, setConfig] = useState<SchoolAssemblyAndBellConfig>(() => {
    if (schoolInfo.assemblyAndBellConfig) {
      return normalizeAssemblyBellConfig(schoolInfo.assemblyAndBellConfig);
    }
    return loadLocalAssemblyBellConfig();
  });
  const [draft, setDraft] = useState<SchoolAssemblyAndBellConfig>(config);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [bellExpanded, setBellExpanded] = useState<boolean>(mode === 'manage');
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [repeatBannerPulse, setRepeatBannerPulse] = useState<number>(0);
  const lastChimeRef = useRef<number>(0);

  // Live clock tick (every 30s)
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe live from Firestore publicNotices/assembly_bell_schedule
  useEffect(() => {
    let active = true;
    void fetchAssemblyBellConfigFromFirestore().then((remote) => {
      if (!active || !remote) return;
      const normalized = normalizeAssemblyBellConfig(remote);
      setConfig(normalized);
      saveLocalAssemblyBellConfig(normalized);
      setDraft(normalized);
    });
    const unsub = subscribeAssemblyBellConfig((remote) => {
      if (!active) return;
      const normalized = normalizeAssemblyBellConfig(remote);
      setConfig(normalized);
      saveLocalAssemblyBellConfig(normalized);
      setDraft((prev) => {
        if (mode === 'manage') return prev;
        return normalized;
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, [mode]);

  // Also follow schoolInfo updates from server sync
  useEffect(() => {
    if (!schoolInfo.assemblyAndBellConfig) return;
    const normalized = normalizeAssemblyBellConfig(schoolInfo.assemblyAndBellConfig);
    setConfig((prev) => {
      if (prev.updatedAt && normalized.updatedAt && prev.updatedAt > normalized.updatedAt) {
        return prev;
      }
      return normalized;
    });
  }, [schoolInfo.assemblyAndBellConfig]);

  const teacherOptions = useMemo(() => {
    const list = staffAccounts.filter((s) => {
      if (s.status === 'pending') return false;
      const cat = resolveStaffCategoryKey(
        { categoryKey: s.categoryKey, designationBn: s.designationBn, role: s.role },
        s.designationBn
      );
      if (cat === 'teacher' || cat === 'vice_principal') return true;
      if (s.isAlsoTeacher) return true;
      return false;
    });
    const seen = new Set<string>();
    return list.filter((s) => {
      if (!s.nameBn || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [staffAccounts]);

  const todayMeta = useMemo(() => getTodayAssemblyDayMeta(new Date(nowTick)), [nowTick]);
  const nowMinutes = useMemo(() => getDhakaClockMinutes(new Date(nowTick)), [nowTick]);
  const nextBell = useMemo(
    () => getNextBellEntry(config.bellSchedule, nowMinutes),
    [config.bellSchedule, nowMinutes]
  );

  const todayAssignment = todayMeta ? config.roster.assignments[todayMeta.key] : undefined;
  const isMeTodayLeader = Boolean(
    mode === 'teacher_reminder' &&
      todayAssignment &&
      doesTeacherMatchAssemblyAssignment(todayAssignment, currentTeacherId, currentTeacherNameBn)
  );

  // Repeating gentle reminder pulse for teachers every 15 minutes during school morning (07:30 – 09:20)
  useEffect(() => {
    if (mode !== 'teacher_reminder') return;
    if (!todayAssignment) return;
    const repeatInterval = window.setInterval(() => {
      setRepeatBannerPulse((n) => n + 1);
      const nowMin = getDhakaClockMinutes();
      if (
        isMeTodayLeader &&
        nowMin >= 450 &&
        nowMin <= 560 &&
        Date.now() - lastChimeRef.current > 15 * 60_000
      ) {
        lastChimeRef.current = Date.now();
        playGentleAssemblyChime();
      }
    }, 15 * 60_000);
    return () => window.clearInterval(repeatInterval);
  }, [mode, todayAssignment, isMeTodayLeader]);

  const handleAssignTeacher = (dayKey: AssemblyDayKey, staffId: string) => {
    const matched = teacherOptions.find((t) => t.id === staffId);
    setDraft((prev) => {
      const nextAssignments = { ...prev.roster.assignments };
      if (!staffId || !matched) {
        delete nextAssignments[dayKey];
      } else {
        nextAssignments[dayKey] = {
          teacherId: matched.id,
          teacherNameBn: matched.nameBn,
        };
      }
      return {
        ...prev,
        roster: {
          ...prev.roster,
          assignments: nextAssignments,
        },
      };
    });
  };

  const handleBellFieldChange = (
    idx: number,
    field: 'timeLabelBn' | 'taskBn' | 'bellBn' | 'time24',
    value: string
  ) => {
    setDraft((prev) => {
      const nextSchedule = prev.bellSchedule.map((row, i) =>
        i === idx ? { ...row, [field]: value } : row
      );
      return { ...prev, bellSchedule: nextSchedule };
    });
  };

  const handleSaveManage = async () => {
    setSaving(true);
    setStatusMsg(null);
    const nowIso = new Date().toISOString();
    const author = reviewerNameBn || 'প্রিন্সিপাল';
    const nextConfig: SchoolAssemblyAndBellConfig = {
      ...draft,
      roster: {
        ...draft.roster,
        updatedBy: author,
        updatedAt: nowIso,
      },
      updatedBy: author,
      updatedAt: nowIso,
    };

    try {
      setConfig(nextConfig);
      setDraft(nextConfig);
      saveLocalAssemblyBellConfig(nextConfig);
      updateSchoolInfo({ assemblyAndBellConfig: nextConfig });

      if (cloudUser?.emailVerified) {
        const res = await upsertAssemblyBellConfigInFirestore(nextConfig, cloudUser);
        if (res.ok) {
          setStatusMsg({
            type: 'ok',
            text: 'সাপ্তাহিক সমাবেশ (পিটি) দায়িত্ব ও বেল সময়সূচী সংরক্ষিত হয়ে সকল শিক্ষকের ড্যাশবোর্ডে লাইভ পাঠানো হয়েছে!',
          });
        } else {
          setStatusMsg({
            type: 'warn',
            text: `এই ডিভাইসে সংরক্ষিত হয়েছে, তবে ক্লাউড সিঙ্ক হয়নি (${res.error || 'অফলাইন'})।`,
          });
        }
      } else {
        setStatusMsg({
          type: 'warn',
          text: 'এই ডিভাইসে সংরক্ষিত হয়েছে। সকল শিক্ষকের ফোনে লাইভ পাঠাতে Google ক্লাউড সিঙ্ক চালু করে পুনরায় সংরক্ষণ করুন।',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaultBells = () => {
    setDraft((prev) => ({
      ...prev,
      bellSchedule: DEFAULT_BELL_SCHEDULE,
      bellNoticeNoteBn: DEFAULT_ASSEMBLY_BELL_CONFIG.bellNoticeNoteBn,
    }));
  };

  // --- MANAGE MODE (PRINCIPAL DASHBOARD) ---
  if (mode === 'manage') {
    const assignedCount = ASSEMBLY_WEEK_DAYS.filter(
      (d) => Boolean(draft.roster.assignments[d.key]?.teacherNameBn)
    ).length;

    return (
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-2 py-0.5">
              <Megaphone className="w-3.5 h-3.5" />
              <span>সকল শিক্ষকের ড্যাশবোর্ডে বারবার রিমাইন্ডার নোটিশ যাবে</span>
            </div>
            <h2 className="text-lg sm:text-xl font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
              <BellRing className="w-5 h-5 text-amber-600 shrink-0" />
              <span>সাপ্তাহিক সমাবেশ (পিটি) দায়িত্ব ও ঘণ্টা/বেল সময়সূচী</span>
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              সপ্তাহের ৬টি কর্মদিবসে কোন শিক্ষক সকালের সমাবেশ (পিটি) পরিচালনা করবেন তা নির্ধারণ করুন। পাশাপাশি সংশোধিত ১৪টি বেল সময়সূচী নোটিশ হিসেবে সকল শিক্ষক ও রুটিনে প্রদর্শিত হবে।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
              নির্ধারিত দিন: {toBengaliNumber(assignedCount)} / ৬
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveManage()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4347] hover:bg-[#135459] disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer transition"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও সবাইকে জানান'}</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-semibold border flex items-center gap-2 ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* 1) 6-DAY WEEKLY ASSEMBLY DUTY ROSTER */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">সপ্তাহের শিরোনাম</label>
              <input
                type="text"
                value={draft.roster.weekLabelBn}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    roster: { ...prev.roster, weekLabelBn: e.target.value },
                  }))
                }
                placeholder="যেমন: চলতি সপ্তাহ (শনিবার – বৃহস্পতিবার)"
                className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">রিমাইন্ডার নির্দেশনা (ঐচ্ছিক)</label>
              <input
                type="text"
                value={draft.roster.noteBn || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    roster: { ...prev.roster, noteBn: e.target.value },
                  }))
                }
                placeholder="সকাল ০৯:০০টায় সমাবেশ শুরু..."
                className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ASSEMBLY_WEEK_DAYS.map((day) => {
              const assigned = draft.roster.assignments[day.key];
              const isToday = todayMeta?.key === day.key;
              return (
                <div
                  key={day.key}
                  className={`rounded-xl border p-3.5 space-y-2 transition ${
                    isToday
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F1E3D] flex items-center gap-1.5">
                      <CalendarDays className="w-4 h-4 text-teal-700" />
                      {day.labelBn}
                    </span>
                    {isToday && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 text-[#0F1E3D]">
                        আজ
                      </span>
                    )}
                  </div>
                  <select
                    value={assigned?.teacherId || ''}
                    onChange={(e) => handleAssignTeacher(day.key, e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="">— শিক্ষক নির্বাচন করুন —</option>
                    {teacherOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameBn} ({t.designationBn || 'শিক্ষক'})
                      </option>
                    ))}
                  </select>
                  {assigned?.teacherNameBn && (
                    <div className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      দায়িত্বে: {assigned.teacherNameBn}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 2) 14-ROW UPDATED BELL SCHEDULE */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setBellExpanded((v) => !v)}
              className="text-sm font-bold text-[#0F1E3D] inline-flex items-center gap-2 cursor-pointer"
            >
              <Clock className="w-4 h-4 text-amber-600" />
              <span>ঘণ্টা বাড়ি দিয়ে বেল বাজানোর সময়সূচী ({toBengaliNumber(draft.bellSchedule.length)}টি বেল)</span>
              {bellExpanded ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>
            <button
              type="button"
              onClick={handleResetDefaultBells}
              className="text-xs font-semibold text-slate-600 hover:text-[#0F1E3D] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              ডিফল্ট সময়সূচী ফিরিয়ে আনুন
            </button>
          </div>

          <div>
            <input
              type="text"
              value={draft.bellNoticeNoteBn || ''}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, bellNoticeNoteBn: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs border border-amber-200 rounded-xl bg-amber-50/60 text-amber-950 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              placeholder="বেল সময়সূচী নোটিশ বার্তা..."
            />
          </div>

          {bellExpanded && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs border-collapse min-w-[540px]">
                <thead>
                  <tr className="bg-[#0F1E3D] text-white">
                    <th className="px-3 py-2 text-center border-r border-white/10 w-12">ক্র</th>
                    <th className="px-3 py-2 text-left border-r border-white/10 w-28">ঘড়ির টাইম</th>
                    <th className="px-3 py-2 text-left border-r border-white/10">কাজ</th>
                    <th className="px-3 py-2 text-center w-24">বেল</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.bellSchedule.map((row, idx) => (
                    <tr
                      key={`${row.serial}_${idx}`}
                      className={
                        row.category === 'break'
                          ? 'bg-amber-50/70'
                          : row.category === 'assembly'
                          ? 'bg-teal-50/60'
                          : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-slate-50/50'
                      }
                    >
                      <td className="px-3 py-1.5 text-center font-bold text-slate-600 border-t border-r border-slate-200 tabular-nums">
                        {toBengaliNumber(row.serial)}
                      </td>
                      <td className="px-2 py-1 border-t border-r border-slate-200">
                        <input
                          type="text"
                          value={row.timeLabelBn}
                          onChange={(e) => handleBellFieldChange(idx, 'timeLabelBn', e.target.value)}
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-white font-bold text-[#0F1E3D] tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-1 border-t border-r border-slate-200">
                        <input
                          type="text"
                          value={row.taskBn}
                          onChange={(e) => handleBellFieldChange(idx, 'taskBn', e.target.value)}
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-white font-semibold text-slate-800"
                        />
                      </td>
                      <td className="px-2 py-1 border-t border-slate-200">
                        <input
                          type="text"
                          value={row.bellBn}
                          onChange={(e) => handleBellFieldChange(idx, 'bellBn', e.target.value)}
                          className="w-full px-2 py-1 rounded border border-slate-200 bg-white font-bold text-center text-teal-900"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    );
  }

  // --- TEACHER REMINDER & GENERAL NOTICE MODE ---
  const isTeacherMode = mode === 'teacher_reminder';

  return (
    <section
      key={repeatBannerPulse}
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
        isMeTodayLeader
          ? 'bg-gradient-to-br from-amber-50 via-white to-teal-50 border-amber-400 shadow-sm'
          : isTeacherMode
          ? 'bg-white border-teal-200'
          : 'bg-white border-slate-200'
      }`}
    >
      {/* Top Repeating Reminder Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isMeTodayLeader
                ? 'bg-amber-400 text-[#0F1E3D]'
                : 'bg-[#0F4347] text-amber-300'
            }`}
          >
            {isMeTodayLeader ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <Megaphone className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 rounded px-2 py-0.5">
                জরুরি রিমাইন্ডার নোটিশ · {config.roster.weekLabelBn}
              </span>
              {nextBell && (
                <span className="text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 rounded px-2 py-0.5 tabular-nums inline-flex items-center gap-1">
                  <Bell className="w-3 h-3" />
                  পরবর্তী বেল: {nextBell.entry.timeLabelBn} ({nextBell.entry.taskBn} · {nextBell.entry.bellBn})
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-serif font-bold text-[#0F1E3D]">
              {isMeTodayLeader
                ? `আজ (${todayMeta?.labelBn}) সকালের সমাবেশ (পিটি) পরিচালনার দায়িত্ব আপনার!`
                : todayMeta && todayAssignment
                ? `আজ (${todayMeta.labelBn}) সমাবেশ পরিচালনায়: ${todayAssignment.teacherNameBn}`
                : 'সাপ্তাহিক সমাবেশ (পিটি) দায়িত্ব ও সংশোধিত বেল সময়সূচী'}
            </h3>
            {config.roster.noteBn && (
              <p className="text-xs text-slate-600 leading-relaxed">{config.roster.noteBn}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setBellExpanded((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>{bellExpanded ? 'বেল সূচি লুকান' : 'বেল সময়সূচী (১৪টি)'}</span>
          {bellExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* 6-Day Weekly Assembly (PT) Roster Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {ASSEMBLY_WEEK_DAYS.map((day) => {
          const item = config.roster.assignments[day.key];
          const isToday = todayMeta?.key === day.key;
          const isMine =
            isTeacherMode &&
            doesTeacherMatchAssemblyAssignment(item, currentTeacherId, currentTeacherNameBn);
          return (
            <div
              key={day.key}
              className={`rounded-xl border px-3 py-2 space-y-0.5 ${
                isToday && isMine
                  ? 'bg-amber-400/25 border-amber-500 ring-1 ring-amber-400'
                  : isToday
                  ? 'bg-amber-50 border-amber-300'
                  : isMine
                  ? 'bg-teal-50 border-teal-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-[#0F1E3D]">{day.labelBn}</span>
                {isToday && (
                  <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-[#0F1E3D] text-amber-300">
                    আজ
                  </span>
                )}
              </div>
              <div
                className={`text-xs font-bold truncate ${
                  item?.teacherNameBn ? 'text-teal-900' : 'text-slate-400'
                }`}
                title={item?.teacherNameBn || 'নির্ধারিত হয়নি'}
              >
                {item?.teacherNameBn || 'নির্ধারিত হয়নি'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bell Notice Line */}
      {config.bellNoticeNoteBn && (
        <div className="text-[11px] sm:text-xs font-semibold text-amber-950 bg-amber-50/80 border border-amber-200 rounded-xl px-3.5 py-2 flex items-start gap-2">
          <Bell className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
          <span>{config.bellNoticeNoteBn}</span>
        </div>
      )}

      {/* Expandable 14-Row Bell Table */}
      {bellExpanded && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-xs border-collapse min-w-[440px]">
            <thead>
              <tr className="bg-[#0F1E3D] text-white">
                <th className="px-2.5 py-2 text-center border-r border-white/10 w-10">ক্র</th>
                <th className="px-3 py-2 text-left border-r border-white/10 w-24">ঘড়ির টাইম</th>
                <th className="px-3 py-2 text-left border-r border-white/10">কাজ</th>
                <th className="px-3 py-2 text-center w-20">বেল</th>
              </tr>
            </thead>
            <tbody>
              {config.bellSchedule.map((row) => {
                const isNext = nextBell?.entry.serial === row.serial;
                return (
                  <tr
                    key={row.serial}
                    className={
                      isNext
                        ? 'bg-amber-100/90 font-bold'
                        : row.category === 'break'
                        ? 'bg-amber-50/60'
                        : row.category === 'assembly'
                        ? 'bg-teal-50/60'
                        : row.serial % 2 === 0
                        ? 'bg-slate-50/50'
                        : 'bg-white'
                    }
                  >
                    <td className="px-2.5 py-1.5 text-center border-t border-r border-slate-200 tabular-nums text-slate-600">
                      {toBengaliNumber(row.serial)}
                    </td>
                    <td className="px-3 py-1.5 border-t border-r border-slate-200 font-bold text-[#0F1E3D] tabular-nums">
                      {row.timeLabelBn}
                    </td>
                    <td className="px-3 py-1.5 border-t border-r border-slate-200 text-slate-800">
                      {row.taskBn}
                      {isNext && (
                        <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-[#0F1E3D]">
                          পরবর্তী
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 border-t border-slate-200 text-center font-bold text-teal-900">
                      {row.bellBn}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

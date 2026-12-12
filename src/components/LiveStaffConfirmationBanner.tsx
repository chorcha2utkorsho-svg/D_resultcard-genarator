import React, { useEffect, useState } from 'react';
import { BellRing, Clock, UserCheck, Volume2, VolumeX, X } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { toBengaliNumber } from '../utils/bengali';
import { normalizeStaffDesignation } from '../utils/staffDesignations';
import {
  speakBengaliSpeech,
  stopBengaliSpeech,
  unlockMobileAudioAndSpeech,
} from '../utils/gatepassAudio';

export const STAFF_VOICE_PREF_KEY = 'dlikon_staff_voice_enabled_v1';

export function readStaffVoicePref(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem(STAFF_VOICE_PREF_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

interface LiveStaffConfirmationBannerProps {
  voiceAutoplayBlocked?: boolean;
  onClearBlocked?: () => void;
  compact?: boolean;
}

export const LiveStaffConfirmationBanner: React.FC<LiveStaffConfirmationBannerProps> = ({
  voiceAutoplayBlocked = false,
  onClearBlocked,
  compact = false,
}) => {
  const {
    staffAccounts,
    staffAttendance,
    latestStaffConfirmation,
    staffConfirmationFeed,
    dismissStaffConfirmation,
  } = useSchool();

  const [staffVoiceEnabled, setStaffVoiceEnabled] = useState<boolean>(() => readStaffVoicePref());

  useEffect(() => {
    const syncPref = () => setStaffVoiceEnabled(readStaffVoicePref());
    window.addEventListener('dlikon-staff-voice-pref', syncPref);
    return () => window.removeEventListener('dlikon-staff-voice-pref', syncPref);
  }, []);

  const todayIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const activeStaffCount = staffAccounts.filter((a) => a && a.status !== 'pending').length;
  const todayRecords = staffAttendance
    .filter((r) => r && r.date === todayIso && r.status !== 'leave')
    .sort((a, b) => (b.serverTimestamp || 0) - (a.serverTimestamp || 0));
  const latestToday = todayRecords[0] || null;

  const fallbackMessage = latestToday
    ? `আজকের সর্বশেষ: ${normalizeStaffDesignation(latestToday.designationBn)} ${latestToday.staffNameBn} ${
        latestToday.checkOutTime
          ? `প্রস্থান করেছেন (${latestToday.checkOutTime})`
          : `উপস্থিত হয়েছেন (${latestToday.checkInTime})`
      } · মোট উপস্থিত ${toBengaliNumber(todayRecords.length)} / ${toBengaliNumber(
        Math.max(activeStaffCount, todayRecords.length)
      )} জন`
    : 'গেটে শিক্ষক বা স্টাফ আইডি কার্ড স্ক্যান করলেই এখানে তাৎক্ষণিক রিয়েল-টাইম উপস্থিতি নোটিফিকেশন দেখা যাবে।';

  const activeMessage = latestStaffConfirmation?.messageBn || fallbackMessage;

  const handleToggleVoice = () => {
    const next = !staffVoiceEnabled;
    setStaffVoiceEnabled(next);
    try {
      localStorage.setItem(STAFF_VOICE_PREF_KEY, String(next));
      window.dispatchEvent(new CustomEvent('dlikon-staff-voice-pref'));
    } catch {
      // Ignore storage error
    }
    if (next) {
      unlockMobileAudioAndSpeech(true);
      onClearBlocked?.();
    } else {
      stopBengaliSpeech();
      onClearBlocked?.();
    }
  };

  const handleReplayNow = () => {
    unlockMobileAudioAndSpeech(true);
    onClearBlocked?.();
    speakBengaliSpeech(activeMessage);
  };

  if (compact && !latestStaffConfirmation) {
    return null;
  }

  return (
    <section
      data-testid="live-staff-confirmation-banner"
      className={`rounded-2xl border p-4 transition ${
        latestStaffConfirmation
          ? 'bg-emerald-50 border-emerald-300 shadow-xs'
          : 'bg-white border-slate-200'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="text-xs font-bold text-emerald-900 flex flex-wrap items-center gap-1.5">
            <BellRing
              className={`w-4 h-4 shrink-0 ${
                latestStaffConfirmation ? 'text-emerald-700 animate-bounce' : 'text-teal-700'
              }`}
            />
            <span>
              {latestStaffConfirmation
                ? 'তাৎক্ষণিক রিয়েল-টাইম শিক্ষক ও স্টাফ উপস্থিতি নোটিফিকেশন'
                : 'শিক্ষক ও স্টাফ রিয়েল-টাইম উপস্থিতি মনিটর'}
            </span>
            {latestStaffConfirmation ? (
              <>
                <span className="text-slate-400">·</span>
                <span className="text-[#0F1E3D]">
                  {normalizeStaffDesignation(latestStaffConfirmation.record.designationBn)}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-emerald-950">
                  {latestStaffConfirmation.record.staffNameBn}
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 tabular-nums">
                  আজ উপস্থিত {toBengaliNumber(todayRecords.length)}/{toBengaliNumber(Math.max(activeStaffCount, todayRecords.length))} জন
                </span>
              </>
            )}
          </div>

          <p className="text-sm font-semibold text-slate-900 leading-relaxed tabular-nums">
            {activeMessage}
          </p>
          {latestStaffConfirmation?.record?.verifiedByNameBn && (
            <div className="text-[11px] font-semibold text-emerald-800">
              স্ক্যান যাচাইকারী: {latestStaffConfirmation.record.verifiedByNameBn}
              {latestStaffConfirmation.record.verificationSource === 'delegated_gate_scanner'
                ? ' (প্রিন্সিপাল কর্তৃক অনুমোদিত গেট স্ক্যানার)'
                : ''}
            </div>
          )}

          {voiceAutoplayBlocked && (
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <span className="text-xs text-amber-800">
                ব্রাউজার স্বয়ংক্রিয় ভয়েস আটকে দিয়েছে —
              </span>
              <button
                type="button"
                onClick={handleReplayNow}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>ভয়েস আনলক ও শুনুন</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleVoice}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition ${
              staffVoiceEnabled
                ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
            }`}
          >
            {staffVoiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{staffVoiceEnabled ? 'ভয়েস অ্যালার্ট চালু' : 'ভয়েস বন্ধ'}</span>
          </button>

          {latestStaffConfirmation && (
            <button
              type="button"
              onClick={dismissStaffConfirmation}
              aria-label="নোটিফিকেশন বন্ধ করুন"
              className="p-1.5 rounded-lg text-emerald-800 hover:bg-emerald-200/60 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {!compact && staffConfirmationFeed.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-emerald-200/70 space-y-1">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <Clock className="w-3 h-3 text-teal-700" />
            <span>সাম্প্রতিক রিয়েল-টাইম শিক্ষক/স্টাফ স্ক্যান প্রবাহ:</span>
          </div>
          <div className="space-y-1">
            {staffConfirmationFeed.slice(0, 3).map((ev) => (
              <div
                key={ev.eventId}
                className="text-xs text-slate-700 flex items-center justify-between gap-2 tabular-nums"
              >
                <span className="truncate flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    {ev.messageBn}
                    {ev.record?.verifiedByNameBn ? ` · যাচাই: ${ev.record.verifiedByNameBn}` : ''}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                  {ev.action === 'checkout'
                    ? ev.record.checkOutTime || ev.record.checkInTime
                    : ev.record.checkInTime}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

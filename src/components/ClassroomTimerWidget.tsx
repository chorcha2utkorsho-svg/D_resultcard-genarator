import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from 'lucide-react';
import { toBengaliNumber } from '../utils/bengali';

const PRESETS = [
  { labelBn: '২ মি. নীরবতা', seconds: 120 },
  { labelBn: '৫ মি. সূচনা/হুক', seconds: 300 },
  { labelBn: '১২ মি. দলীয় কাজ', seconds: 720 },
  { labelBn: '১৫ মি. মূল পাঠ', seconds: 900 },
  { labelBn: '৫ মি. মূল্যায়ন', seconds: 300 },
];

export const ClassroomTimerWidget: React.FC = () => {
  const [totalSeconds, setTotalSeconds] = useState(300);
  const [remaining, setRemaining] = useState(300);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [finishedBanner, setFinishedBanner] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playGentleChime = () => {
    if (!soundOn) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;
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
      // Audio playback may be blocked by browser policy
    }
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          setFinishedBanner(true);
          playGentleChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, soundOn]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const pct = totalSeconds > 0 ? Math.max(0, Math.min(100, (remaining / totalSeconds) * 100)) : 0;

  const selectPreset = (sec: number) => {
    setRunning(false);
    setFinishedBanner(false);
    setTotalSeconds(sec);
    setRemaining(sec);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">লাইভ ক্লাসরুম টাইমার</h3>
            <p className="text-[11px] text-slate-500">ক্লাসে কাজের সময় ঠিক রেখে শান্ত রূপান্তরের জন্য</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSoundOn((v) => !v)}
          className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
          title={soundOn ? 'ঘণ্টা শব্দ বন্ধ করুন' : 'ঘণ্টা শব্দ চালু করুন'}
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
        </button>
      </div>

      <div
        className={`rounded-2xl px-4 py-6 text-center border transition ${
          finishedBanner
            ? 'bg-emerald-50 border-emerald-300'
            : remaining <= 30 && running
            ? 'bg-amber-50 border-amber-300'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="text-4xl sm:text-5xl font-bold tabular-nums text-[#0F1E3D] tracking-wider">
          {toBengaliNumber(String(mins).padStart(2, '0'))}:{toBengaliNumber(String(secs).padStart(2, '0'))}
        </div>
        <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mt-4">
          <div
            className={`h-full transition-all duration-700 ${
              finishedBanner
                ? 'bg-emerald-600'
                : remaining <= 30 && running
                ? 'bg-amber-600'
                : 'bg-[#0F4347]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {finishedBanner && (
          <div className="mt-2.5 text-xs font-bold text-emerald-800">
            সময় সম্পন্ন! এবার ৩-২-১ সংকেতে শান্তভাবে পরের ধাপে যান।
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.labelBn}
            type="button"
            onClick={() => selectPreset(p.seconds)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
              totalSeconds === p.seconds && !running
                ? 'bg-[#0F4347] text-white border-[#0F4347]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {p.labelBn}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setFinishedBanner(false);
            if (remaining === 0) setRemaining(totalSeconds);
            setRunning((r) => !r);
          }}
          className={`flex-1 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
            running
              ? 'bg-amber-700 hover:bg-amber-800 text-white'
              : 'bg-[#0F1E3D] hover:bg-slate-800 text-white'
          }`}
        >
          {running ? (
            <>
              <Pause className="w-4 h-4" />
              <span>বিরতি দিন</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>শুরু করুন</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setFinishedBanner(false);
            setRemaining(totalSeconds);
          }}
          className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>রিসেট</span>
        </button>
      </div>
    </div>
  );
};

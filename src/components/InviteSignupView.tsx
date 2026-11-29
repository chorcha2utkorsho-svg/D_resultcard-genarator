import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PortalAuthSession, PortalRole, Student } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { safeFetchJson } from '../utils/portalAuthFallback';
import { setGuardianLiveWatchActive, unlockMobileAudioAndSpeech } from '../utils/gatepassAudio';

interface VerifiedInviteDetails {
  status: 'pending' | 'used';
  role: PortalRole;
  registeredNameBn: string;
  designationBn?: string;
  indexNo: string;
  accountCode: string;
  classNameBn?: string;
  roll?: number;
  schoolName?: string;
  usedAt?: string | null;
}

interface InviteSignupViewProps {
  inviteToken: string;
  onSignupComplete: (
    session: PortalAuthSession,
    matchedStudent?: Student | null,
    serverAlwaysLock?: boolean
  ) => void;
}

export const InviteSignupView: React.FC<InviteSignupViewProps> = ({
  inviteToken,
  onSignupComplete,
}) => {
  const [verifying, setVerifying] = useState(true);
  const [invite, setInvite] = useState<VerifiedInviteDetails | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setVerifying(true);
    setVerifyError(null);
    safeFetchJson(`/api/auth/invites/verify?token=${encodeURIComponent(inviteToken)}`).then(
      (res) => {
        if (!active) return;
        setVerifying(false);
        if (res.reachable && res.ok && res.data?.success && res.data?.invite) {
          setInvite(res.data.invite as VerifiedInviteDetails);
        } else {
          setInvite(null);
          setVerifyError(
            res.data?.message ||
              'এই সাইন-আপ লিংকটি বৈধ নয়, মেয়াদোত্তীর্ণ অথবা বাতিল করা হয়েছে। অনুগ্রহ করে স্কুল অফিস থেকে নতুন ব্যক্তিগত লিংক নিন।'
          );
        }
      }
    );
    return () => {
      active = false;
    };
  }, [inviteToken]);

  const roleLabelBn =
    invite?.role === 'official'
      ? 'অফিসিয়াল প্রশাসন'
      : invite?.role === 'student'
      ? 'শিক্ষার্থী ও অভিভাবক'
      : 'এমপ্লয়ী ও শিক্ষক';

  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanPass = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();
    if (cleanPass.length < 4) {
      setSubmitError('পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (cleanPass !== cleanConfirm) {
      setSubmitError('উভয় পাসওয়ার্ড মেলেনি! অনুগ্রহ করে একই পাসওয়ার্ড দুবার লিখুন।');
      return;
    }

    if (invite?.role === 'student') {
      try {
        unlockMobileAudioAndSpeech(true);
        setGuardianLiveWatchActive(true);
      } catch {
        // Ignore audio restrictions
      }
    }

    setSubmitting(true);
    try {
      const res = await safeFetchJson('/api/auth/invites/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken,
          newPassword: cleanPass,
        }),
      });

      if (res.reachable && res.ok && res.data?.success && res.data?.session) {
        onSignupComplete(
          res.data.session,
          res.data.student || null,
          typeof res.data.alwaysLockDevices === 'boolean' ? res.data.alwaysLockDevices : undefined
        );
        return;
      }

      if (res.data?.code === 'INVITE_ALREADY_USED') {
        setInvite((prev) => (prev ? { ...prev, status: 'used' } : prev));
      }
      setSubmitError(
        res.data?.message || 'পাসওয়ার্ড সংরক্ষণ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLockedSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!loginPassword.trim()) {
      setSubmitError('আপনার তৈরিকৃত পাসওয়ার্ড লিখুন।');
      return;
    }
    if (invite?.role === 'student') {
      try {
        unlockMobileAudioAndSpeech(true);
        setGuardianLiveWatchActive(true);
      } catch {
        // Ignore audio restrictions
      }
    }
    setSubmitting(true);
    try {
      const res = await safeFetchJson('/api/auth/invites/signin-locked', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inviteToken,
          password: loginPassword.trim(),
        }),
      });

      if (res.reachable && res.ok && res.data?.success && res.data?.session) {
        onSignupComplete(
          res.data.session,
          res.data.student || null,
          typeof res.data.alwaysLockDevices === 'boolean' ? res.data.alwaysLockDevices : undefined
        );
        return;
      }

      setSubmitError(res.data?.message || 'সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F3EE] text-stone-900 flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto my-auto space-y-5">
        {/* Institutional Header Card */}
        <div className="bg-[#0F1E3D] text-white rounded-2xl p-5 shadow-md border border-[#1a2f5c] flex items-center gap-4">
          <div className="shrink-0 bg-white rounded-full p-1">
            <SchoolLogo size={54} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-amber-300 tracking-wide">
              সুরক্ষিত ব্যক্তিগত নিবন্ধন পেজ
            </p>
            <h1 className="text-lg font-serif font-bold text-white truncate">
              {invite?.schoolName || 'ডি-লিকন মডেল একাডেমী'}
            </h1>
            <p className="text-[11px] text-slate-300">
              শুধুমাত্র আমন্ত্রিত সদস্যের পাসওয়ার্ড সেটআপ পোর্টাল
            </p>
          </div>
        </div>

        {/* Main Content Box */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6 space-y-5">
          {verifying ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-10 h-10 border-3 border-[#0F1E3D] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-semibold text-stone-600">
                আপনার আমন্ত্রণ লিংক ও নিবন্ধিত তথ্য যাচাই করা হচ্ছে...
              </p>
            </div>
          ) : verifyError || !invite ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-rose-950">লিংকটি সক্রিয় নয়</h2>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                  {verifyError}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-500">
                নিরাপত্তার স্বার্থে এই পেজ থেকে মূল ব্যবস্থাপনা বোর্ডে যাওয়ার কোনো উন্মুক্ত সুযোগ নেই।
              </div>
            </div>
          ) : (
            <>
              {/* Verified Read-Only Identity Card */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-emerald-200/70 pb-2">
                  <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    <span>বিদ্যালয়ে রেজিস্টর্ডকৃত আপনার পরিচয়</span>
                  </span>
                  <span className="text-[10px] font-bold text-emerald-800">যাচাইকৃত</span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-stone-500">নিবন্ধিত নাম:</span>
                    <span className="font-bold text-sm text-[#0F1E3D] text-right">
                      {invite.registeredNameBn}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-stone-500">ভূমিকা / পদবি:</span>
                    <span className="font-semibold text-stone-800 text-right">
                      {roleLabelBn}
                      {invite.designationBn ? ` · ${invite.designationBn}` : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-stone-500">ইনডেক্স / আইডি নম্বর:</span>
                    <span className="font-mono font-bold text-[#0F1E3D] tabular-nums">
                      {invite.indexNo}
                      {invite.accountCode && invite.accountCode !== invite.indexNo
                        ? ` (${invite.accountCode})`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-emerald-900 bg-white/80 border border-emerald-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>আইডি ও রোল নির্ধারিত — আপনি শুধু নিজের পাসওয়ার্ড তৈরি করবেন।</span>
                </div>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {invite.status === 'pending' ? (
                <form onSubmit={handleCompleteSignup} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      নতুন পাসওয়ার্ড তৈরি করুন *
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="কমপক্ষে ৪ অক্ষরের নিরাপদ পাসওয়ার্ড"
                        required
                        autoComplete="new-password"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                        aria-label="পাসওয়ার্ড দেখুন"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      পাসওয়ার্ড পুনরায় লিখে নিশ্চিত করুন *
                    </label>
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="একই পাসওয়ার্ড আবার লিখুন"
                      required
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-[#0F1E3D] hover:bg-[#172C57] text-white text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4 text-amber-300" />
                    <span>
                      {submitting
                        ? 'অ্যাকাউন্ট সক্রিয় হচ্ছে...'
                        : 'সাইন আপ সম্পন্ন ও ড্যাশবোর্ডে প্রবেশ করুন'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLockedSignIn} className="space-y-4">
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-medium flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      আপনার এই আমন্ত্রণ লিংকটি ইতিমধ্যেই সাইন-আপ সম্পন্ন হয়েছে। এখন আপনার তৈরিকৃত পাসওয়ার্ড দিয়ে সরাসরি নিজের ড্যাশবোর্ডে প্রবেশ করুন।
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      আপনার পাসওয়ার্ড লিখুন *
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="আপনার সেট করা পাসওয়ার্ড"
                        required
                        autoComplete="current-password"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                        aria-label="পাসওয়ার্ড দেখুন"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{submitting ? 'যাচাই হচ্ছে...' : 'আমার ড্যাশবোর্ডে সাইন ইন করুন'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        <p className="text-center text-[11px] text-stone-500">
          সুরক্ষিত ব্যক্তিগত লিংক · অন্য কোনো পোর্টাল বা তথ্য এখানে প্রদর্শিত হয় না
        </p>
      </div>
    </div>
  );
};

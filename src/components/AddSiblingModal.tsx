import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { LinkedChildSummary, SchoolClass, Student } from '../types';
import { getStudentPortalId, normalizeBengaliDigits, toBengaliNumber } from '../utils/bengali';
import { decodePortableInviteToken } from '../utils/inviteToken';
import { authenticateLocally, safeFetchJson } from '../utils/portalAuthFallback';

interface AddSiblingModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingStudentIds: string[];
  students: Student[];
  classes: SchoolClass[];
  onChildVerified: (child: LinkedChildSummary) => void;
}

type VerifyTab = 'credentials' | 'invite';

function extractInviteToken(rawInput: string): string {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';

  const tokenMatch = trimmed.match(/dlv1\.[A-Za-z0-9_-]+\.[0-9a-fA-F]{16}/);
  if (tokenMatch?.[0]) return tokenMatch[0].trim();

  const queryMatch = trimmed.match(/[?&]invite=([^&\s#]+)/i);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1]).trim();
    } catch {
      return queryMatch[1].trim();
    }
  }

  return trimmed;
}

function resolveClassNameBn(classes: SchoolClass[], classId?: string, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback.trim();
  if (!classId) return '';
  const found = classes.find((c) => c.id === classId);
  return found?.nameBn || classId;
}

export const AddSiblingModal: React.FC<AddSiblingModalProps> = ({
  isOpen,
  onClose,
  existingStudentIds,
  students,
  classes,
  onChildVerified,
}) => {
  const [activeTab, setActiveTab] = useState<VerifyTab>('credentials');
  const [classId, setClassId] = useState<string>('all');
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [inviteInput, setInviteInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setIsSubmitting(false);
    setPassword('');
    setShowPassword(false);
    setInviteInput('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const finishWithChild = (child: LinkedChildSummary) => {
    if (existingStudentIds.includes(child.studentId)) {
      setErrorMsg(
        `এই সন্তান (${child.nameBn}${child.classNameBn ? ` · ${child.classNameBn}` : ''}) ইতিমধ্যেই আপনার অ্যাপে যুক্ত আছে।`
      );
      return;
    }
    onChildVerified(child);
    setIdentifier('');
    setPassword('');
    setInviteInput('');
    setClassId('all');
    setErrorMsg('');
    onClose();
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanId = identifier.trim();
    const cleanPass = normalizeBengaliDigits(password).trim();
    if (!cleanId || !cleanPass) {
      setErrorMsg('অনুগ্রহ করে সন্তানের ইউনিক আইডি/রোল এবং পাসওয়ার্ড বা পিন কোড দিন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const apiRes = await safeFetchJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'student',
          identifier: cleanId,
          password: cleanPass,
          classId: classId !== 'all' ? classId : undefined,
        }),
      });

      if (apiRes.reachable) {
        if (!apiRes.ok || !apiRes.data?.success || !apiRes.data?.session) {
          setErrorMsg(
            apiRes.data?.message || 'আইডি/রোল অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।'
          );
          return;
        }

        const matchedStudent: Student | undefined = apiRes.data.student;
        const session = apiRes.data.session;
        if (session.role !== 'student' || !session.accountId) {
          setErrorMsg('এটি শিক্ষার্থী/অভিভাবক অ্যাকাউন্ট নয়।');
          return;
        }

        const studentId = String(matchedStudent?.id || session.accountId);
        const liveStudent = students.find((s) => s.id === studentId) || matchedStudent;
        const childClassId = String(liveStudent?.classId || '');
        const childSummary: LinkedChildSummary = {
          studentId,
          nameBn: String(liveStudent?.nameBn || session.displayName || 'শিক্ষার্থী'),
          classId: childClassId,
          classNameBn: resolveClassNameBn(classes, childClassId),
          roll: Number(liveStudent?.roll) || 0,
          portalCode: String(
            session.staffCode || (liveStudent ? getStudentPortalId(liveStudent) : '')
          ),
        };
        finishWithChild(childSummary);
        return;
      }

      // Offline / static-host fallback (only when backend is unreachable)
      const localRes = authenticateLocally({
        role: 'student',
        identifier: cleanId,
        password: cleanPass,
        classId: classId !== 'all' ? classId : undefined,
        students,
        classes,
      });

      if (!localRes.success || !localRes.session) {
        setErrorMsg(
          localRes.message || 'আইডি/রোল অথবা পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।'
        );
        return;
      }

      const matched = localRes.student || students.find((s) => s.id === localRes.session!.accountId);
      const studentId = String(matched?.id || localRes.session.accountId);
      const childClassId = String(matched?.classId || '');
      finishWithChild({
        studentId,
        nameBn: String(matched?.nameBn || localRes.session.displayName || 'শিক্ষার্থী'),
        classId: childClassId,
        classNameBn: resolveClassNameBn(classes, childClassId),
        roll: Number(matched?.roll) || 0,
        portalCode: String(
          localRes.session.staffCode || (matched ? getStudentPortalId(matched) : '')
        ),
      });
    } catch {
      setErrorMsg('যাচাই করার সময় সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const token = extractInviteToken(inviteInput);
    if (!token || token.length < 16) {
      setErrorMsg('সঠিক ইনভাইট লিংক অথবা টোকেন (dlv1...) পেস্ট করুন।');
      return;
    }

    setIsSubmitting(true);
    try {
      const apiRes = await safeFetchJson(
        `/api/auth/invites/verify?token=${encodeURIComponent(token)}`
      );

      if (apiRes.reachable) {
        if (!apiRes.ok || !apiRes.data?.success || !apiRes.data?.invite) {
          setErrorMsg(
            apiRes.data?.message || 'এই ইনভাইট লিংকটি সঠিক নয়, মেয়াদোত্তীর্ণ অথবা বাতিল করা হয়েছে।'
          );
          return;
        }

        const inv = apiRes.data.invite;
        if (inv.role !== 'student') {
          setErrorMsg('এটি শিক্ষার্থী বা অভিভাবকের ইনভাইট লিংক নয়।');
          return;
        }

        const decoded = decodePortableInviteToken(token).payload;
        const targetId = String(inv.targetAccountId || decoded?.tid || '').trim();
        const accountCode = String(inv.accountCode || decoded?.c || inv.indexNo || '').trim();
        const liveStudent = students.find(
          (s) =>
            (targetId && s.id === targetId) ||
            (accountCode && getStudentPortalId(s).toUpperCase() === accountCode.toUpperCase())
        );

        if (!liveStudent && !targetId) {
          setErrorMsg('ইনভাইট লিংক থেকে শিক্ষার্থীর তথ্য শনাক্ত করা যায়নি।');
          return;
        }

        const resolvedClassId = String(liveStudent?.classId || decoded?.ci || '');
        finishWithChild({
          studentId: liveStudent?.id || targetId,
          nameBn: String(liveStudent?.nameBn || inv.registeredNameBn || decoded?.n || 'শিক্ষার্থী'),
          classId: resolvedClassId,
          classNameBn: resolveClassNameBn(
            classes,
            resolvedClassId,
            inv.classNameBn || decoded?.cn
          ),
          roll: Number(liveStudent?.roll ?? inv.roll ?? decoded?.rl ?? 0) || 0,
          portalCode: String(
            liveStudent ? getStudentPortalId(liveStudent) : accountCode || decoded?.x || ''
          ),
        });
        return;
      }

      // Offline / static-host fallback (only when backend is unreachable)
      const decodedRes = decodePortableInviteToken(token);
      if (decodedRes.expired) {
        setErrorMsg('এই ইনভাইট লিংকটির মেয়াদ শেষ হয়েছে। অনুগ্রহ করে স্কুল থেকে নতুন লিংক নিন।');
        return;
      }
      if (!decodedRes.valid || !decodedRes.payload) {
        setErrorMsg('অবৈধ বা অসম্পূর্ণ ইনভাইট লিংক। অনুগ্রহ করে পুরো লিংকটি পেস্ট করুন।');
        return;
      }

      const payload = decodedRes.payload;
      if (payload.r !== 'student') {
        setErrorMsg('এটি শিক্ষার্থী বা অভিভাবকের ইনভাইট লিংক নয়।');
        return;
      }

      const accountCode = String(payload.c || payload.x || '').trim();
      const liveStudent = students.find(
        (s) =>
          s.id === payload.tid ||
          (accountCode && getStudentPortalId(s).toUpperCase() === accountCode.toUpperCase())
      );

      if (!liveStudent && !payload.tid) {
        setErrorMsg('ইনভাইট লিংক থেকে শিক্ষার্থীর তথ্য পাওয়া যায়নি।');
        return;
      }

      const resolvedClassId = String(liveStudent?.classId || payload.ci || '');
      finishWithChild({
        studentId: liveStudent?.id || payload.tid,
        nameBn: String(liveStudent?.nameBn || payload.n || 'শিক্ষার্থী'),
        classId: resolvedClassId,
        classNameBn: resolveClassNameBn(classes, resolvedClassId, payload.cn),
        roll: Number(liveStudent?.roll ?? payload.rl ?? 0) || 0,
        portalCode: String(liveStudent ? getStudentPortalId(liveStudent) : accountCode),
      });
    } catch {
      setErrorMsg('ইনভাইট লিংক যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-sibling-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-emerald-900 px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-white">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5 text-emerald-100" />
            </div>
            <div>
              <h2 id="add-sibling-modal-title" className="text-sm sm:text-base font-bold leading-snug">
                আরেক সন্তান যুক্ত করুন
              </h2>
              <p className="text-[11px] text-emerald-100/90">
                একই অ্যাপে সব সন্তানের তথ্য সহজে দেখুন ও বদলান
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="বন্ধ করুন"
            className="p-1.5 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Verification method tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('credentials');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'credentials'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>আইডি ও পাসওয়ার্ড</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('invite');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'invite'
                  ? 'bg-white text-emerald-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>ইনভাইট লিংক দিয়ে</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5">
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === 'credentials' ? (
            <form onSubmit={handleCredentialsSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  শ্রেণি (রোল দিয়ে খুঁজলে নির্বাচন করুন)
                </label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none"
                >
                  <option value="all">সকল শ্রেণি</option>
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.nameBn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সন্তানের ইউনিক আইডি / রোল নম্বর
                </label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="যেমন: DL-C4-01 বা রোল ৫"
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পাসওয়ার্ড / ৬-ডিজিট পিন কোড
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="অফিস প্রদত্ত পাসওয়ার্ড বা পিন"
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-emerald-800/60 text-white font-bold text-sm py-2.5 px-4 transition cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>যাচাই করা হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>যাচাই করে যুক্ত করুন</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleInviteSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  হোয়াটসঅ্যাপ ইনভাইট লিংক বা টোকেন পেস্ট করুন
                </label>
                <textarea
                  rows={4}
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value)}
                  placeholder="স্কুল থেকে পাওয়া পুরো লিংকটি (https://...?invite=dlv1...) অথবা dlv1... টোকেন এখানে পেস্ট করুন"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none resize-none"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  টিপস: ২য় সন্তানের হোয়াটসঅ্যাপ মেসেজ থেকে লিংকটি কপি করে এখানে দিলেই আলাদা অ্যাপ ইনস্টল ছাড়াই যুক্ত হবে।
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:bg-emerald-800/60 text-white font-bold text-sm py-2.5 px-4 transition cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>লিংক যাচাই হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4" />
                    <span>লিংক যাচাই করে যুক্ত করুন</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Security assurance footer */}
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              বর্তমানে যুক্ত সন্তান: {toBengaliNumber(existingStudentIds.length)} জন। এই ডিভাইসের নিরাপত্তা লক সম্পূর্ণ অক্ষুণ্ণ থাকবে।
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

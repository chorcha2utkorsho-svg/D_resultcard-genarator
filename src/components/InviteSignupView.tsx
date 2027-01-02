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
import { useSchool } from '../context/SchoolContext';
import { PortalAuthSession, PortalRole, Student } from '../types';
import { SchoolLogo } from './SchoolLogo';
import {
  areStudentNamesCompatible,
  getStudentPortalId,
  normalizeBengaliDigits,
} from '../utils/bengali';
import { safeFetchJson } from '../utils/portalAuthFallback';
import { setGuardianLiveWatchActive, unlockMobileAudioAndSpeech } from '../utils/gatepassAudio';
import { mergeCanonicalStaffRoster, normalizePartnerDisplayName } from '../utils/staffDirectorySeed';
import {
  getDesignationMeta,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import { resolveLinkedChildrenForAccount } from '../utils/linkedChildren';
import {
  decodePortableInviteToken,
  getLocalSignupInvites,
  getLocalUsedInviteInfo,
  hashLocalInvitePassword,
  markLocalInviteUsed,
  saveReferralActivationTelemetry,
} from '../utils/inviteToken';

interface VerifiedInviteDetails {
  id?: string;
  status: 'pending' | 'used';
  role: PortalRole;
  targetAccountId?: string;
  registeredNameBn: string;
  designationBn?: string;
  indexNo: string;
  accountCode: string;
  classId?: string;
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
  const {
    schoolInfo,
    classes,
    students,
    staffAccounts,
    updateStudent,
    updateStaffAccountConfig,
  } = useSchool();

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
        if (res.reachable) {
          if (res.ok && res.data?.success && res.data?.invite) {
            const rawInvite = res.data.invite as VerifiedInviteDetails;
            const mergedStaff = mergeCanonicalStaffRoster(staffAccounts);
            const matchedStaff =
              rawInvite.role !== 'student'
                ? mergedStaff.find(
                    (a) =>
                      (rawInvite.targetAccountId && a.id === rawInvite.targetAccountId) ||
                      (rawInvite.accountCode &&
                        a.staffCode.toUpperCase() === rawInvite.accountCode.toUpperCase())
                  )
                : undefined;
            const resolvedNameBn =
              rawInvite.role !== 'student'
                ? normalizePartnerDisplayName(
                    matchedStaff?.id || rawInvite.targetAccountId,
                    matchedStaff?.staffCode || rawInvite.accountCode || rawInvite.indexNo,
                    matchedStaff?.nameBn || rawInvite.registeredNameBn
                  ) || rawInvite.registeredNameBn
                : rawInvite.registeredNameBn;
            setInvite({
              ...rawInvite,
              registeredNameBn: resolvedNameBn,
            });
          } else {
            setInvite(null);
            setVerifyError(
              res.data?.message ||
                'এই সাইন-আপ লিংকটি বৈধ নয়, মেয়াদোত্তীর্ণ অথবা বাতিল করা হয়েছে। অনুগ্রহ করে স্কুল অফিস থেকে নতুন ব্যক্তিগত লিংক নিন।'
            );
          }
          return;
        }

        // Static Vercel / offline fallback: verify self-contained signed dlv1 token directly
        const decoded = decodePortableInviteToken(inviteToken);
        if (!decoded.valid || !decoded.payload) {
          setInvite(null);
          setVerifyError(
            decoded.expired
              ? 'এই সাইন-আপ লিংকের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে অফিস থেকে নতুন লিংক নিন।'
              : 'এই সাইন-আপ লিংকটি বৈধ নয়। অনুগ্রহ করে স্কুল অফিস থেকে সঠিক ব্যক্তিগত লিংক সংগ্রহ করুন।'
          );
          return;
        }

        const p = decoded.payload;
        const localRecord = getLocalSignupInvites().find(
          (i) => i.id === p.id || i.token === inviteToken
        );
        if (localRecord?.status === 'revoked') {
          setInvite(null);
          setVerifyError('স্কুল অফিস কর্তৃক এই আমন্ত্রণ লিংকটি বাতিল করা হয়েছে।');
          return;
        }

        const mergedStaff = mergeCanonicalStaffRoster(staffAccounts);
        const matchedStaff =
          p.r !== 'student'
            ? mergedStaff.find(
                (a) => a.id === p.tid || a.staffCode.toUpperCase() === p.c.toUpperCase()
              )
            : undefined;
        const resolvedNameBn =
          p.r !== 'student'
            ? normalizePartnerDisplayName(
                matchedStaff?.id || p.tid,
                matchedStaff?.staffCode || p.c || p.x,
                matchedStaff?.nameBn || p.n
              ) || p.n
            : p.n;

        const usedInfo = getLocalUsedInviteInfo(inviteToken);
        setInvite({
          status: usedInfo || localRecord?.status === 'used' ? 'used' : 'pending',
          role: p.r,
          targetAccountId: p.tid,
          registeredNameBn: resolvedNameBn,
          designationBn: p.d || '',
          indexNo: p.x,
          accountCode: p.c,
          classId: p.ci,
          classNameBn: p.cn,
          roll: p.rl,
          schoolName: p.s || schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
          usedAt: usedInfo?.usedAt || localRecord?.usedAt || null,
        });
      }
    );
    return () => {
      active = false;
    };
  }, [inviteToken, staffAccounts]);

  const roleLabelBn =
    invite?.role === 'official'
      ? 'অফিসিয়াল প্রশাসন'
      : invite?.role === 'student'
      ? 'শিক্ষার্থী ও অভিভাবক'
      : 'এমপ্লয়ী ও শিক্ষক';

  const activateLocallyOnStaticHost = async (
    cleanPass: string
  ): Promise<{ session: PortalAuthSession; student?: Student | null } | null> => {
    const decoded = decodePortableInviteToken(inviteToken);
    if (!decoded.valid || !decoded.payload) return null;
    const p = decoded.payload;

    if (p.r === 'student') {
      const candidateMatched =
        students.find((s) => s.id === p.tid) ||
        students.find((s) => getStudentPortalId(s).toUpperCase() === p.c.toUpperCase()) ||
        students.find(
          (s) =>
            Boolean(p.ci) &&
            typeof p.rl === 'number' &&
            s.classId === p.ci &&
            Number(s.roll) === p.rl
        ) ||
        null;

      // Never bind a guardian invite to a colliding bundled/offline record belonging to a different student name
      const matched =
        candidateMatched && areStudentNamesCompatible(candidateMatched.nameBn, p.n)
          ? candidateMatched
          : null;

      const updatedStudent: Student = matched
        ? {
            ...matched,
            nameBn: p.n || matched.nameBn,
            portalUserId: matched.portalUserId || p.c,
            indexNo: matched.indexNo || p.x,
            guardianPin: cleanPass,
          }
        : {
            id: p.tid,
            nameBn: p.n,
            roll: typeof p.rl === 'number' ? p.rl : 1,
            classId: p.ci || 'class_2',
            section: 'ক',
            academicYear: '২০২৬',
            portalUserId: p.c,
            indexNo: p.x,
            guardianPin: cleanPass,
          };

      if (matched || !candidateMatched) {
        void updateStudent(updatedStudent);
      }
      const clsObj = classes.find((c) => c.id === updatedStudent.classId);
      const linkedChildren = matched
        ? resolveLinkedChildrenForAccount({
            students,
            classes,
            primaryStudent: updatedStudent,
          })
        : [
            {
              studentId: updatedStudent.id,
              nameBn: updatedStudent.nameBn,
              classId: updatedStudent.classId,
              classNameBn: p.cn || clsObj?.nameBn || updatedStudent.classId,
              roll: Number(updatedStudent.roll) || 0,
              portalCode: getStudentPortalId(updatedStudent) || p.c,
            },
          ];

      return {
        session: {
          role: 'student',
          accountId: updatedStudent.id,
          displayName: p.n || updatedStudent.nameBn,
          subLabel: `${p.cn || clsObj?.nameBn || updatedStudent.classId} • রোল ${updatedStudent.roll}`,
          staffCode: getStudentPortalId(updatedStudent) || p.c,
          indexNo: p.x,
          lockVersion: typeof updatedStudent.unlockEpoch === 'number' ? updatedStudent.unlockEpoch : 0,
          ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
        },
        student: updatedStudent,
      };
    }

    const mergedStaff = mergeCanonicalStaffRoster(staffAccounts);
    const matchedStaff = mergedStaff.find(
      (a) => a.id === p.tid || a.staffCode.toUpperCase() === p.c.toUpperCase()
    );
    if (matchedStaff) {
      await updateStaffAccountConfig(matchedStaff.id, {
        password: cleanPass,
        status: 'active',
      });
    }
    const normalizedDes = normalizeStaffDesignation(
      matchedStaff?.designationBn || p.d || (p.r === 'official' ? 'অফিসিয়াল' : 'সহকারী শিক্ষক')
    );
    const meta = getDesignationMeta(normalizedDes);
    const linkedChildren = matchedStaff
      ? resolveLinkedChildrenForAccount({
          students,
          classes,
          staffAccount: matchedStaff,
        })
      : [];

    const resolvedStaffName =
      normalizePartnerDisplayName(
        matchedStaff?.id || p.tid,
        matchedStaff?.staffCode || p.c || p.x,
        matchedStaff?.nameBn || p.n
      ) || p.n;

    return {
      session: {
        role: p.r,
        accountId: matchedStaff?.id || p.tid,
        displayName: resolvedStaffName,
        subLabel: normalizedDes,
        staffCode: matchedStaff?.staffCode || p.c,
        indexNo: p.x,
        designationBn: normalizedDes,
        categoryKey: matchedStaff
          ? resolveStaffCategoryKey(matchedStaff, meta.labelBn)
          : resolveStaffCategoryKey({ role: p.r, designationBn: normalizedDes }, normalizedDes),
        lockVersion: typeof matchedStaff?.unlockEpoch === 'number' ? matchedStaff.unlockEpoch : 0,
        ...(linkedChildren.length > 0 ? { linkedChildren } : {}),
        ...(matchedStaff?.isAlsoTeacher ? { isAlsoTeacher: true } : {}),
        ...(matchedStaff?.isExpatInvestor ? { isExpatInvestor: true } : {}),
        ...(typeof matchedStaff?.profitSharePct === 'number'
          ? { profitSharePct: matchedStaff.profitSharePct }
          : {}),
      },
      student: null,
    };
  };

  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanPass = normalizeBengaliDigits(newPassword).trim();
    const cleanConfirm = normalizeBengaliDigits(confirmPassword).trim();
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

      if (res.reachable) {
        if (res.ok && res.data?.success && res.data?.session) {
          const decodedId = decodePortableInviteToken(inviteToken).payload?.id || '';
          const normalizedDisplayName =
            normalizePartnerDisplayName(
              res.data.session.accountId,
              res.data.session.staffCode || invite?.accountCode,
              res.data.session.displayName || invite?.registeredNameBn
            ) ||
            res.data.session.displayName ||
            invite?.registeredNameBn ||
            '';
          saveReferralActivationTelemetry({
            inviteId: invite?.id || decodedId || res.data.session.accountId,
            accountId: res.data.session.accountId,
            role: res.data.session.role,
            portalCode: res.data.session.staffCode || invite?.accountCode || '',
            registeredNameBn: normalizedDisplayName,
            activatedAt: new Date().toISOString(),
          });
          onSignupComplete(
            {
              ...res.data.session,
              displayName: normalizedDisplayName || res.data.session.displayName,
            },
            res.data.student || null,
            typeof res.data.alwaysLockDevices === 'boolean' ? res.data.alwaysLockDevices : undefined
          );
          return;
        }
        if (res.data?.code === 'INVITE_ALREADY_USED') {
          setInvite((prev) => (prev ? { ...prev, status: 'used' } : prev));
        }
        setSubmitError(
          res.data?.message || 'পাসওয়ার্ড সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
        );
        return;
      }

      if (res.authRedirected) {
        setSubmitError('ব্রাউজার সেশন ভেরিফিকেশন প্রয়োজন — পেজ রিলোড করে আবার চেষ্টা করুন।');
        return;
      }

      if (!res.staticHostNoBackend) {
        setSubmitError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। ইন্টারনেট যাচাই করে আবার চেষ্টা করুন।');
        return;
      }

      // Static Vercel fallback: activate account locally and lock smartphone strictly to own dashboard
      const localActivation = await activateLocallyOnStaticHost(cleanPass);
      if (localActivation) {
        markLocalInviteUsed(inviteToken, cleanPass);
        const decodedId = decodePortableInviteToken(inviteToken).payload?.id || '';
        saveReferralActivationTelemetry({
          inviteId: invite?.id || decodedId || localActivation.session.accountId,
          accountId: localActivation.session.accountId,
          role: localActivation.session.role,
          portalCode: localActivation.session.staffCode || invite?.accountCode || '',
          registeredNameBn: localActivation.session.displayName || invite?.registeredNameBn || '',
          activatedAt: new Date().toISOString(),
        });
        onSignupComplete(localActivation.session, localActivation.student || null, true);
        return;
      }

      setSubmitError('অবৈধ সাইন-আপ লিংক। অনুগ্রহ করে স্কুল অফিস থেকে নতুন লিংক নিন।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLockedSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const cleanLogin = normalizeBengaliDigits(loginPassword).trim();
    if (!cleanLogin) {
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
          password: cleanLogin,
        }),
      });

      if (res.reachable) {
        if (res.ok && res.data?.success && res.data?.session) {
          const decodedId = decodePortableInviteToken(inviteToken).payload?.id || '';
          const normalizedDisplayName =
            normalizePartnerDisplayName(
              res.data.session.accountId,
              res.data.session.staffCode || invite?.accountCode,
              res.data.session.displayName || invite?.registeredNameBn
            ) ||
            res.data.session.displayName ||
            invite?.registeredNameBn ||
            '';
          saveReferralActivationTelemetry({
            inviteId: invite?.id || decodedId || res.data.session.accountId,
            accountId: res.data.session.accountId,
            role: res.data.session.role,
            portalCode: res.data.session.staffCode || invite?.accountCode || '',
            registeredNameBn: normalizedDisplayName,
            activatedAt: invite?.usedAt || new Date().toISOString(),
          });
          onSignupComplete(
            {
              ...res.data.session,
              displayName: normalizedDisplayName || res.data.session.displayName,
            },
            res.data.student || null,
            typeof res.data.alwaysLockDevices === 'boolean' ? res.data.alwaysLockDevices : undefined
          );
          return;
        }
        setSubmitError(res.data?.message || 'সঠিক পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।');
        return;
      }

      if (res.authRedirected) {
        setSubmitError('ব্রাউজার সেশন ভেরিফিকেশন প্রয়োজন — পেজ রিলোড করে আবার চেষ্টা করুন।');
        return;
      }

      if (!res.staticHostNoBackend) {
        setSubmitError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। ইন্টারনেট যাচাই করে আবার চেষ্টা করুন।');
        return;
      }

      // Static Vercel fallback verification
      const usedInfo = getLocalUsedInviteInfo(inviteToken);
      const passHashMatches =
        Boolean(usedInfo?.passHash) &&
        usedInfo!.passHash === hashLocalInvitePassword(cleanLogin);

      if (passHashMatches) {
        const localActivation = await activateLocallyOnStaticHost(cleanLogin);
        if (localActivation) {
          const decodedId = decodePortableInviteToken(inviteToken).payload?.id || '';
          saveReferralActivationTelemetry({
            inviteId: invite?.id || decodedId || localActivation.session.accountId,
            accountId: localActivation.session.accountId,
            role: localActivation.session.role,
            portalCode: localActivation.session.staffCode || invite?.accountCode || '',
            registeredNameBn: localActivation.session.displayName || invite?.registeredNameBn || '',
            activatedAt: usedInfo?.usedAt || new Date().toISOString(),
          });
          onSignupComplete(localActivation.session, localActivation.student || null, true);
          return;
        }
      }

      setSubmitError('পাসওয়ার্ড সঠিক নয়! আপনার সেট করা পাসওয়ার্ড দিয়ে চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F3EE] text-stone-900 flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto my-auto space-y-5">
        {/* Institutional Header Card */}
        <div className="bg-[#0F1E3D] text-white rounded-2xl p-5 shadow-md border border-[#1a2f5c] flex items-center gap-4">
          <div className="w-[62px] h-[62px] shrink-0 flex items-center justify-center">
            <SchoolLogo size={62} variant="dark-header" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-amber-300 tracking-wide">
              সুরক্ষিত ব্যক্তিগত নিবন্ধন পেজ
            </p>
            <h1 className="text-lg font-serif font-bold text-white truncate">
              {invite?.schoolName || schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী'}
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

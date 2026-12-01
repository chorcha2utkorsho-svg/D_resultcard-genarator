import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Copy,
  Globe,
  Link2,
  Lock,
  Mail,
  MessageCircle,
  Share2,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { PortalRole, SignupInvite, StaffAccount } from '../types';
import { getStudentPortalId, normalizeBengaliDigits, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { getOfficialAuthHeaders, safeFetchJson } from '../utils/portalAuthFallback';
import { normalizeStaffDesignation } from '../utils/staffDesignations';
import { mergeCanonicalStaffRoster } from '../utils/staffDirectorySeed';
import {
  DEFAULT_PUBLIC_PORTAL_URL,
  encodePortableInviteToken,
  getLocalSignupInvites,
  resolveInviteShareOrigin,
  revokeLocalSignupInvite,
  saveInviteShareOrigin,
  upsertLocalSignupInvite,
} from '../utils/inviteToken';

export interface InvitePresetTrigger {
  role: PortalRole;
  targetAccountId: string;
  registeredNameBn: string;
  indexNo: string;
  phone?: string;
  email?: string;
  nonce: number;
}

interface InviteLinkManagerProps {
  staffAccountsOverride?: StaffAccount[];
  presetTrigger?: InvitePresetTrigger | null;
  onStatusMessage?: (msg: string) => void;
}

const collapseSpaces = (val: string): string => val.replace(/\s+/g, ' ').trim().toLowerCase();

export const InviteLinkManager: React.FC<InviteLinkManagerProps> = ({
  staffAccountsOverride,
  presetTrigger,
  onStatusMessage,
}) => {
  const {
    schoolInfo,
    classes,
    students,
    staffAccounts: ctxStaffAccounts,
    forceServerSync,
  } = useSchool();

  const staffAccounts = mergeCanonicalStaffRoster(
    staffAccountsOverride && staffAccountsOverride.length > 0
      ? staffAccountsOverride
      : ctxStaffAccounts
  );

  const [invites, setInvites] = useState<SignupInvite[]>(() => getLocalSignupInvites());
  const [inviteRole, setInviteRole] = useState<PortalRole>('employee');
  const [inviteTargetId, setInviteTargetId] = useState<string>('');
  const [inviteClassId, setInviteClassId] = useState<string>(() => classes[0]?.id || 'class_4');
  const [inviteNameBn, setInviteNameBn] = useState<string>('');
  const [inviteIndexNo, setInviteIndexNo] = useState<string>('');
  const [invitePhone, setInvitePhone] = useState<string>('');
  const [inviteEmail, setInviteEmail] = useState<string>('');
  const [creatingInvite, setCreatingInvite] = useState<boolean>(false);
  const [latestCreatedInvite, setLatestCreatedInvite] = useState<SignupInvite | null>(null);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [localFeedback, setLocalFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [shareOrigin, setShareOrigin] = useState<string>(() => resolveInviteShareOrigin());
  const [editingOrigin, setEditingOrigin] = useState<boolean>(false);
  const [originDraft, setOriginDraft] = useState<string>(() => resolveInviteShareOrigin());

  const [needsSessionReauth, setNeedsSessionReauth] = useState<boolean>(false);
  const [reauthPassword, setReauthPassword] = useState<string>('');
  const [reauthBusy, setReauthBusy] = useState<boolean>(false);
  const [reauthError, setReauthError] = useState<string | null>(null);
  const pendingInvitePayloadRef = useRef<{
    role: PortalRole;
    targetAccountId: string;
    registeredNameBn: string;
    indexNo: string;
    classId?: string;
    recipientPhone?: string;
    recipientEmail?: string;
  } | null>(null);

  const isPrivatePreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('.run.app') ||
      window.location.hostname.includes('aistudio.google') ||
      window.location.hostname === 'localhost');

  const getSavedOfficialIdentity = (): { staffCode: string; displayName: string; accountId: string } => {
    try {
      const raw = localStorage.getItem('dlikon_portal_auth_session_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.role === 'official') {
          return {
            staffCode: String(parsed.staffCode || '').trim(),
            displayName: String(parsed.displayName || '').trim(),
            accountId: String(parsed.accountId || '').trim(),
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return { staffCode: '', displayName: '', accountId: '' };
  };

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setLocalFeedback({ type, text });
    if (onStatusMessage) onStatusMessage(text);
    setTimeout(() => setLocalFeedback(null), 5500);
  };

  const loadInvites = async () => {
    const res = await safeFetchJson(
      '/api/auth/invites',
      {
        headers: getOfficialAuthHeaders(),
      },
      15000
    );
    if (res.reachable && res.ok && res.data?.success && Array.isArray(res.data.invites)) {
      setNeedsSessionReauth(false);
      setInvites(res.data.invites);
    } else if (res.reachable && (res.status === 401 || res.data?.code === 'AUTH_REQUIRED')) {
      setNeedsSessionReauth(true);
    } else if (!res.reachable) {
      setInvites(getLocalSignupInvites());
    }
  };

  useEffect(() => {
    void loadInvites();
  }, []);

  const buildInviteUrl = (token: string): string => {
    const origin = resolveInviteShareOrigin(shareOrigin);
    return `${origin}/?invite=${encodeURIComponent(token)}`;
  };

  const buildInviteMessageText = (inv: SignupInvite): string => {
    const url = buildInviteUrl(inv.token);
    const school = schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী';
    const roleText =
      inv.role === 'official'
        ? 'অফিসিয়াল প্রশাসন'
        : inv.role === 'student'
        ? 'শিক্ষার্থী ও অভিভাবক'
        : 'এমপ্লয়ী ও শিক্ষক';
    return `আসসালামু আলাইকুম ${inv.registeredNameBn},\n${school}-এর ডিজিটাল পোর্টালে আপনার (${roleText}) অ্যাকাউন্ট সক্রিয় করতে নিচের ব্যক্তিগত সাইন-আপ লিংকটি খুলুন এবং নিজের পাসওয়ার্ড সেট করুন।\nইনডেক্স / আইডি: ${inv.indexNo}\nলিংক: ${url}`;
  };

  const handleSelectInviteTarget = (nextRole: PortalRole, targetId: string) => {
    setInviteRole(nextRole);
    setInviteTargetId(targetId);
    if (nextRole === 'student') {
      const std = students.find((s) => s.id === targetId);
      if (std) {
        setInviteNameBn(std.nameBn);
        setInviteIndexNo(std.indexNo || `${std.classId.replace('class_', '').toUpperCase()}-${std.roll}`);
        setInvitePhone(std.guardianPhone || std.fatherPhone || std.motherPhone || '');
        setInviteEmail('');
      }
    } else {
      const st = staffAccounts.find((a) => a.id === targetId);
      if (st) {
        setInviteNameBn(st.nameBn);
        setInviteIndexNo(st.indexNo || st.staffCode);
        setInvitePhone(st.phone || '');
        setInviteEmail(st.email || '');
      }
    }
  };

  const createPortableInviteLocally = (payload: {
    role: PortalRole;
    targetAccountId: string;
    registeredNameBn: string;
    indexNo: string;
    classId?: string;
    recipientPhone?: string;
    recipientEmail?: string;
  }): { ok: boolean; invite?: SignupInvite; message?: string } => {
    const cleanName = payload.registeredNameBn.trim();
    const cleanIndex = payload.indexNo.trim();
    const role = payload.role;

    let matchedId = '';
    let finalName = cleanName;
    let finalDesignation = '';
    let finalAccountCode = '';
    let finalIndexNo = cleanIndex;
    let finalClassId: string | undefined;
    let finalClassNameBn: string | undefined;
    let finalRoll: number | undefined;
    let finalPhone = (payload.recipientPhone || '').trim();
    let finalEmail = (payload.recipientEmail || '').trim();

    if (role === 'official' || role === 'employee') {
      const matchedStaff =
        (payload.targetAccountId
          ? staffAccounts.find((a) => a.id === payload.targetAccountId && a.role === role)
          : undefined) ||
        staffAccounts.find((a) => {
          if (a.role !== role) return false;
          const byIdx =
            cleanIndex &&
            ((a.indexNo || '').trim().toLowerCase() === cleanIndex.toLowerCase() ||
              a.staffCode.trim().toLowerCase() === cleanIndex.toLowerCase());
          const byName = cleanName && collapseSpaces(a.nameBn) === collapseSpaces(cleanName);
          return Boolean((byIdx && (!cleanName || byName)) || (!cleanIndex && byName));
        });

      if (!matchedStaff) {
        return {
          ok: false,
          message: 'তালিকা থেকে নিবন্ধিত কর্মকর্তা বা শিক্ষক নির্বাচন করুন।',
        };
      }
      matchedId = matchedStaff.id;
      finalName = matchedStaff.nameBn || cleanName;
      finalDesignation = normalizeStaffDesignation(matchedStaff.designationBn);
      finalAccountCode = matchedStaff.staffCode;
      finalIndexNo = cleanIndex || (matchedStaff.indexNo || '').trim() || matchedStaff.staffCode;
      finalPhone = finalPhone || matchedStaff.phone || '';
      finalEmail = finalEmail || matchedStaff.email || '';
    } else {
      const matchedStudent =
        (payload.targetAccountId
          ? students.find((s) => s.id === payload.targetAccountId)
          : undefined) ||
        students.find((s) => {
          const pCode = getStudentPortalId(s);
          const byIdx =
            cleanIndex &&
            ((s.indexNo || '').trim().toLowerCase() === cleanIndex.toLowerCase() ||
              pCode.toLowerCase() === cleanIndex.toLowerCase());
          const byName = cleanName && collapseSpaces(s.nameBn) === collapseSpaces(cleanName);
          return Boolean(byIdx || (byName && (!payload.classId || s.classId === payload.classId)));
        });

      if (!matchedStudent) {
        return {
          ok: false,
          message: 'নিবন্ধিত শিক্ষার্থী তালিকা থেকে সঠিক শিক্ষার্থী নির্বাচন করুন।',
        };
      }
      const clsObj = classes.find((c) => c.id === matchedStudent.classId);
      const portalCode = getStudentPortalId(matchedStudent);
      matchedId = matchedStudent.id;
      finalName = matchedStudent.nameBn || cleanName;
      finalClassId = matchedStudent.classId;
      finalClassNameBn = clsObj?.nameBn || matchedStudent.classId;
      finalRoll = Number(matchedStudent.roll);
      finalDesignation = `${finalClassNameBn} · রোল ${finalRoll}`;
      finalAccountCode = portalCode;
      finalIndexNo = cleanIndex || (matchedStudent.indexNo || '').trim() || portalCode;
      finalPhone =
        finalPhone || matchedStudent.guardianPhone || matchedStudent.fatherPhone || matchedStudent.motherPhone || '';
    }

    const inviteId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const token = encodePortableInviteToken({
      id: inviteId,
      role,
      targetAccountId: matchedId,
      registeredNameBn: finalName,
      designationBn: finalDesignation,
      indexNo: finalIndexNo,
      accountCode: finalAccountCode,
      classId: finalClassId,
      classNameBn: finalClassNameBn,
      roll: finalRoll,
      schoolName: schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী',
      expiresInDays: 30,
    });
    const nowIso = new Date().toISOString();
    const saved = getSavedOfficialIdentity();

    const newInvite: SignupInvite = {
      id: inviteId,
      token,
      role,
      targetAccountId: matchedId,
      registeredNameBn: finalName,
      designationBn: finalDesignation,
      indexNo: finalIndexNo,
      accountCode: finalAccountCode,
      ...(finalClassId ? { classId: finalClassId } : {}),
      ...(finalClassNameBn ? { classNameBn: finalClassNameBn } : {}),
      ...(typeof finalRoll === 'number' ? { roll: finalRoll } : {}),
      ...(finalPhone ? { recipientPhone: finalPhone } : {}),
      ...(finalEmail ? { recipientEmail: finalEmail } : {}),
      status: 'pending',
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      createdByName: saved.displayName || 'অফিস অ্যাডমিন',
    };

    return { ok: true, invite: newInvite };
  };

  const createInviteWithPayload = async (payload: {
    role: PortalRole;
    targetAccountId: string;
    registeredNameBn: string;
    indexNo: string;
    classId?: string;
    recipientPhone?: string;
    recipientEmail?: string;
  }) => {
    if (!payload.registeredNameBn.trim() && !payload.targetAccountId) {
      notify('প্রাপকের রেজিস্টর্ডকৃত নাম অথবা তালিকা থেকে সদস্য নির্বাচন করুন।', 'error');
      return;
    }
    setCreatingInvite(true);
    pendingInvitePayloadRef.current = payload;
    try {
      const res = await safeFetchJson(
        '/api/auth/invites/create',
        {
          method: 'POST',
          headers: getOfficialAuthHeaders(),
          body: JSON.stringify(payload),
        },
        15000
      );
      if (res.reachable && res.ok && res.data?.success && res.data?.invite) {
        pendingInvitePayloadRef.current = null;
        setNeedsSessionReauth(false);
        setReauthError(null);
        setReauthPassword('');
        setLatestCreatedInvite(res.data.invite);
        if (Array.isArray(res.data.invites)) {
          setInvites(res.data.invites);
        }
        notify(`${res.data.invite.registeredNameBn}-এর জন্য নিরাপদ সাইন-আপ / রেফারেল লিংক তৈরি হয়েছে!`, 'success');
        void forceServerSync();
      } else if (!res.reachable) {
        // Static Vercel / offline hosting fallback: generate signed self-contained Vercel link locally
        pendingInvitePayloadRef.current = null;
        const localResult = createPortableInviteLocally(payload);
        if (localResult.ok && localResult.invite) {
          const updatedList = upsertLocalSignupInvite(localResult.invite);
          setInvites(updatedList);
          setLatestCreatedInvite(localResult.invite);
          notify(
            `${localResult.invite.registeredNameBn}-এর জন্য নিরাপদ ভার্সেল সাইন-আপ লিংক তৈরি হয়েছে!`,
            'success'
          );
        } else {
          notify(localResult.message || 'তালিকা থেকে সঠিক সদস্য নির্বাচন করুন।', 'error');
        }
      } else if (res.status === 401 || res.data?.code === 'AUTH_REQUIRED') {
        setNeedsSessionReauth(true);
        setReauthError(null);
        notify(
          res.data?.message ||
            'অফিসিয়াল সেশনের মেয়াদ বা স্বাক্ষর মেলেনি। নিচে আপনার পাসওয়ার্ড দিয়ে সেশন নবায়ন করুন।',
          'error'
        );
      } else {
        pendingInvitePayloadRef.current = null;
        notify(
          res.data?.message ||
            'লিংক তৈরি করা যায়নি। অফিসিয়াল আইডি দিয়ে পুনরায় সাইন ইন করে চেষ্টা করুন।',
          'error'
        );
      }
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleInlineReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = getSavedOfficialIdentity();
    const identifier = saved.staffCode || saved.accountId;
    if (!identifier) {
      setReauthError('বর্তমান অফিসিয়াল অ্যাকাউন্ট তথ্য পাওয়া যায়নি। পেজ রিলোড করে পুনরায় সাইন ইন করুন।');
      return;
    }
    if (!reauthPassword.trim()) {
      setReauthError('আপনার অফিসিয়াল পাসওয়ার্ড দিন।');
      return;
    }
    setReauthBusy(true);
    setReauthError(null);
    try {
      const loginRes = await safeFetchJson(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: 'official',
            identifier,
            password: reauthPassword,
          }),
        },
        15000
      );
      if (!loginRes.reachable) {
        setReauthError('সার্ভার সংযোগ পাওয়া যায়নি। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।');
        return;
      }
      if (!loginRes.ok || !loginRes.data?.success || !loginRes.data?.session) {
        setReauthError(loginRes.data?.message || 'পাসওয়ার্ড সঠিক নয়!');
        return;
      }
      try {
        localStorage.setItem('dlikon_portal_auth_session_v1', JSON.stringify(loginRes.data.session));
      } catch {
        // Ignore storage error
      }
      setNeedsSessionReauth(false);
      setReauthPassword('');
      setReauthError(null);
      await loadInvites();
      const pendingPayload = pendingInvitePayloadRef.current;
      if (pendingPayload) {
        pendingInvitePayloadRef.current = null;
        await createInviteWithPayload(pendingPayload);
      } else {
        notify('অফিসিয়াল সেশন নবায়ন হয়েছে! এখন লিংক তৈরি করুন।', 'success');
      }
    } finally {
      setReauthBusy(false);
    }
  };

  useEffect(() => {
    if (!presetTrigger || presetTrigger.nonce === 0) return;
    setInviteRole(presetTrigger.role);
    setInviteTargetId(presetTrigger.targetAccountId);
    setInviteNameBn(presetTrigger.registeredNameBn);
    setInviteIndexNo(presetTrigger.indexNo);
    setInvitePhone(presetTrigger.phone || '');
    setInviteEmail(presetTrigger.email || '');
    void createInviteWithPayload({
      role: presetTrigger.role,
      targetAccountId: presetTrigger.targetAccountId,
      registeredNameBn: presetTrigger.registeredNameBn,
      indexNo: presetTrigger.indexNo,
      recipientPhone: presetTrigger.phone,
      recipientEmail: presetTrigger.email,
    });
  }, [presetTrigger?.nonce]);

  const handleCreateInviteLink = async (e: React.FormEvent) => {
    e.preventDefault();
    await createInviteWithPayload({
      role: inviteRole,
      targetAccountId: inviteTargetId,
      registeredNameBn: inviteNameBn,
      indexNo: inviteIndexNo,
      classId: inviteRole === 'student' ? inviteClassId : undefined,
      recipientPhone: invitePhone,
      recipientEmail: inviteEmail,
    });
  };

  const handleRevokeInvite = async (inviteId: string) => {
    const res = await safeFetchJson(
      '/api/auth/invites/revoke',
      {
        method: 'POST',
        headers: getOfficialAuthHeaders(),
        body: JSON.stringify({ inviteId }),
      },
      15000
    );
    if (res.reachable && res.ok && res.data?.success) {
      if (Array.isArray(res.data.invites)) setInvites(res.data.invites);
      if (latestCreatedInvite?.id === inviteId) {
        setLatestCreatedInvite((prev) => (prev ? { ...prev, status: 'revoked' } : prev));
      }
      notify('আমন্ত্রণ লিংকটি বাতিল করা হয়েছে।', 'success');
    } else if (!res.reachable) {
      const next = revokeLocalSignupInvite(inviteId);
      setInvites(next);
      if (latestCreatedInvite?.id === inviteId) {
        setLatestCreatedInvite((prev) => (prev ? { ...prev, status: 'revoked' } : prev));
      }
      notify('আমন্ত্রণ লিংকটি বাতিল করা হয়েছে।', 'success');
    } else if (res.status === 401 || res.data?.code === 'AUTH_REQUIRED') {
      setNeedsSessionReauth(true);
      notify(res.data?.message || 'অফিসিয়াল সেশন নবায়ন করে আবার চেষ্টা করুন।', 'error');
    } else {
      notify(res.data?.message || 'লিংক বাতিল করা যায়নি।', 'error');
    }
  };

  const handleCopyInviteLink = async (inv: SignupInvite, includeMessage = false) => {
    const text = includeMessage ? buildInviteMessageText(inv) : buildInviteUrl(inv.token);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInviteId(inv.id);
      setTimeout(() => setCopiedInviteId(null), 2500);
      notify(
        includeMessage
          ? `${inv.registeredNameBn}-এর মেসেঞ্জার/শেয়ার বার্তা ও লিংক কপি হয়েছে!`
          : `${inv.registeredNameBn}-এর ব্যক্তিগত লিংক কপি হয়েছে!`,
        'success'
      );
    } catch {
      notify(`লিংক: ${buildInviteUrl(inv.token)}`, 'success');
    }
  };

  const handleSendWhatsApp = (inv: SignupInvite) => {
    const msg = buildInviteMessageText(inv);
    let cleanDigits = normalizeBengaliDigits(inv.recipientPhone || '').replace(/\D/g, '');
    if (cleanDigits.length === 11 && cleanDigits.startsWith('01')) {
      cleanDigits = `88${cleanDigits}`;
    }
    const waUrl =
      cleanDigits.length >= 10
        ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleSendEmail = (inv: SignupInvite) => {
    const school = schoolInfo?.name || 'ডি-লিকন মডেল একাডেমী';
    const subject = `${school} - আপনার ব্যক্তিগত অ্যাকাউন্ট সাইন-আপ লিংক (${inv.indexNo})`;
    const body = buildInviteMessageText(inv);
    const mailUrl = `mailto:${encodeURIComponent(inv.recipientEmail || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailUrl;
  };

  const handleShareMessengerOrNative = async (inv: SignupInvite) => {
    const text = buildInviteMessageText(inv);
    const url = buildInviteUrl(inv.token);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${inv.registeredNameBn} — সাইন-আপ লিংক`,
          text,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard copy for Messenger
      }
    }
    await handleCopyInviteLink(inv, true);
  };

  const handleSaveOrigin = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveInviteShareOrigin(originDraft || DEFAULT_PUBLIC_PORTAL_URL);
    setShareOrigin(saved);
    setOriginDraft(saved);
    setEditingOrigin(false);
    notify(`পাবলিক লিংক ডোমেইন (${saved}) সংরক্ষিত হয়েছে।`, 'success');
  };

  return (
    <div
      id="invite-link-generator"
      className="bg-white rounded-2xl border-2 border-indigo-200 p-5 sm:p-6 space-y-5 shadow-sm scroll-mt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-bold text-base sm:text-lg text-[#0F1E3D] flex items-center gap-2 font-serif">
            <span className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700">
              <Link2 className="w-5 h-5" />
            </span>
            <span>ব্যক্তিগত রেফারেল / সাইন-আপ লিংক জেনারেটর (ইনভাইট সিস্টেম)</span>
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            প্রাপকের <strong>রোল (ভূমিকা)</strong>, বিদ্যালয়ে <strong>রেজিস্টর্ডকৃত নাম</strong> ও{' '}
            <strong>ইনডেক্স নম্বর</strong> দিয়ে তৈরি লিংক WhatsApp, ই-মেইল বা Messenger-এ পাঠান। প্রাপক শুধু{' '}
            <strong>নিজের পাসওয়ার্ড তৈরি</strong> করবেন—কোনো মূল বোর্ডে যাওয়ার বা অন্য কারও তথ্য দেখার সুযোগ থাকবে না।
          </p>
        </div>
        <span className="text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-lg tabular-nums">
          অপেক্ষমান লিংক: {toBengaliNumber(invites.filter((i) => i.status === 'pending').length)}টি
        </span>
      </div>

      {/* Public Share Domain Bar (prevents sending private AI Studio 403 URLs to guardians) */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-sky-950 min-w-0">
          <Globe className="w-4 h-4 text-sky-700 shrink-0" />
          <div className="truncate">
            <span className="font-semibold">পাবলিক পোর্টাল লিংক (অভিভাবক/শিক্ষকের ফোনে খুলবে): </span>
            <span className="font-mono font-bold text-[#0F1E3D]">{shareOrigin}</span>
            {isPrivatePreviewHost && (
              <span className="ml-2 text-[11px] text-sky-800">
                (AI Studio-র 403 এড়াতে স্বয়ংক্রিয়ভাবে Vercel লিংক ব্যবহৃত হচ্ছে)
              </span>
            )}
          </div>
        </div>
        {!editingOrigin ? (
          <button
            type="button"
            onClick={() => {
              setOriginDraft(shareOrigin);
              setEditingOrigin(true);
            }}
            className="text-[11px] font-bold text-sky-800 hover:text-sky-950 underline cursor-pointer shrink-0"
          >
            ডোমেইন পরিবর্তন
          </button>
        ) : (
          <form onSubmit={handleSaveOrigin} className="flex items-center gap-1.5 w-full sm:w-auto">
            <input
              type="url"
              value={originDraft}
              onChange={(e) => setOriginDraft(e.target.value)}
              placeholder={DEFAULT_PUBLIC_PORTAL_URL}
              className="px-2.5 py-1 rounded-lg border border-sky-300 bg-white text-xs font-mono flex-1 sm:w-72"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-lg bg-[#0F1E3D] text-white text-[11px] font-bold cursor-pointer"
            >
              সংরক্ষণ
            </button>
            <button
              type="button"
              onClick={() => setEditingOrigin(false)}
              className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] cursor-pointer"
            >
              বাতিল
            </button>
          </form>
        )}
      </div>

      {localFeedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
            localFeedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {localFeedback.text}
        </div>
      )}

      {needsSessionReauth && (
        <form
          onSubmit={handleInlineReauth}
          className="rounded-xl border-2 border-amber-300 bg-amber-50/90 p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-start gap-2 text-xs text-amber-950 font-semibold">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              সার্ভার রিস্টার্টের পর নিরাপত্তা যাচাই প্রয়োজন —{' '}
              <span className="font-mono font-bold">
                {getSavedOfficialIdentity().staffCode || 'অফিসিয়াল আইডি'}
              </span>{' '}
              ({getSavedOfficialIdentity().displayName || 'অফিসিয়াল'}) পাসওয়ার্ড দিলে সেশন নবায়ন হয়ে স্বয়ংক্রিয়ভাবে লিংক তৈরি হবে:
            </div>
          </div>
          {reauthError && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              {reauthError}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              placeholder="অফিসিয়াল পাসওয়ার্ড দিন (যেমন: DR8942)"
              className="flex-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
            />
            <button
              type="submit"
              disabled={reauthBusy}
              className="px-4 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {reauthBusy ? 'যাচাই হচ্ছে...' : 'সেশন নবায়ন ও লিংক তৈরি করুন'}
            </button>
          </div>
        </form>
      )}

      <form onSubmit={handleCreateInviteLink} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">ভূমিকা (Role) *</label>
          <select
            value={inviteRole}
            onChange={(e) => {
              const nextRole = e.target.value as PortalRole;
              setInviteRole(nextRole);
              setInviteTargetId('');
              setInviteNameBn('');
              setInviteIndexNo('');
              setInvitePhone('');
              setInviteEmail('');
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="employee">এমপ্লয়ী ও শিক্ষক</option>
            <option value="official">অফিসিয়াল প্রশাসন</option>
            <option value="student">শিক্ষার্থী ও অভিভাবক</option>
          </select>
        </div>

        {inviteRole === 'student' ? (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">শ্রেণি *</label>
              <select
                value={inviteClassId}
                onChange={(e) => {
                  setInviteClassId(e.target.value);
                  setInviteTargetId('');
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">নিবন্ধিত শিক্ষার্থী *</label>
              <select
                value={inviteTargetId}
                onChange={(e) => handleSelectInviteTarget('student', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
              >
                <option value="">-- শিক্ষার্থী নির্বাচন করুন --</option>
                {students
                  .filter((s) => s.classId === inviteClassId)
                  .sort((a, b) => a.roll - b.roll)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      রোল {toBengaliRoll(s.roll)} — {s.nameBn}
                    </option>
                  ))}
              </select>
            </div>
          </>
        ) : (
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              বিদ্যালয়ে রেজিস্টর্ডকৃত নাম নির্বাচন করুন *
            </label>
            <select
              value={inviteTargetId}
              onChange={(e) => handleSelectInviteTarget(inviteRole, e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
            >
              <option value="">-- তালিকা থেকে সদস্য নির্বাচন করুন --</option>
              {staffAccounts
                .filter((a) => a.role === inviteRole)
                .sort((a, b) => a.staffCode.localeCompare(b.staffCode))
                .map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.nameBn} ({normalizeStaffDesignation(st.designationBn)} · {st.staffCode})
                  </option>
                ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            রেজিস্টর্ডকৃত নাম *
          </label>
          <input
            type="text"
            value={inviteNameBn}
            onChange={(e) => setInviteNameBn(e.target.value)}
            placeholder="সদস্যের পূর্ণ নাম"
            required
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            ইনডেক্স নম্বর / আইডি *
          </label>
          <input
            type="text"
            value={inviteIndexNo}
            onChange={(e) => setInviteIndexNo(e.target.value)}
            placeholder="যেমন: IND-1042 বা DL-TCH-01"
            required
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={creatingInvite}
          className="py-2 px-4 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold transition cursor-pointer h-[34px] disabled:opacity-60"
        >
          {creatingInvite ? 'তৈরি হচ্ছে...' : 'লিংক জেনারেট করুন'}
        </button>

        <div className="sm:col-span-2 lg:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            প্রাপকের হোয়াটসঅ্যাপ / মোবাইল (সরাসরি পাঠানোর জন্য)
          </label>
          <input
            type="tel"
            value={invitePhone}
            onChange={(e) => setInvitePhone(e.target.value)}
            placeholder="01XXXXXXXXX"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            প্রাপকের ই-মেইল (সরাসরি মেইল পাঠানোর জন্য — ঐচ্ছিক)
          </label>
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="example@gmail.com"
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
        </div>
      </form>

      {/* Newly Generated Link Share Card */}
      {latestCreatedInvite && (
        <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-emerald-950">
              ✓ {latestCreatedInvite.registeredNameBn} ({latestCreatedInvite.indexNo}) — ব্যক্তিগত সাইন-আপ লিংক প্রস্তুত
            </div>
            <span className="text-[11px] font-mono text-emerald-800">
              আইডি: {latestCreatedInvite.accountCode}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              readOnly
              value={buildInviteUrl(latestCreatedInvite.token)}
              onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
              className="flex-1 px-3 py-2 rounded-lg border border-emerald-300 bg-white text-xs font-mono text-slate-800 select-all"
            />
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyInviteLink(latestCreatedInvite, false)}
                className="px-3 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedInviteId === latestCreatedInvite.id ? 'কপি হয়েছে ✓' : 'লিংক কপি'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSendWhatsApp(latestCreatedInvite)}
                className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => handleSendEmail(latestCreatedInvite)}
                className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </button>
              <button
                type="button"
                onClick={() => handleShareMessengerOrNative(latestCreatedInvite)}
                className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Messenger / শেয়ার</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Issued Invites History */}
      {invites.length > 0 && (
        <div className="border-t border-slate-100 pt-3">
          <div className="text-xs font-bold text-slate-700 mb-2">
            সাম্প্রতিক প্রেরিত সাইন-আপ লিংক ({toBengaliNumber(invites.length)}টি)
          </div>
          <div className="overflow-x-auto max-h-56">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-2 font-semibold">নাম ও রোল</th>
                  <th className="py-1.5 px-2 font-semibold">ইনডেক্স / আইডি</th>
                  <th className="py-1.5 px-2 font-semibold">অবস্থা</th>
                  <th className="py-1.5 pl-2 font-semibold text-right">পাঠানো ও নিয়ন্ত্রণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {invites.slice(0, 20).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="py-2 pr-2">
                      <div className="font-bold text-slate-900">{inv.registeredNameBn}</div>
                      <div className="text-[11px] text-slate-500">
                        {inv.role === 'official'
                          ? 'অফিসিয়াল'
                          : inv.role === 'student'
                          ? 'শিক্ষার্থী/অভিভাবক'
                          : 'এমপ্লয়ী ও শিক্ষক'}
                        {inv.designationBn ? ` · ${inv.designationBn}` : ''}
                      </div>
                    </td>
                    <td className="py-2 px-2 font-mono font-semibold text-[#0F1E3D]">
                      {inv.indexNo}
                    </td>
                    <td className="py-2 px-2">
                      {inv.status === 'used' ? (
                        <span className="text-emerald-700 font-bold">পাসওয়ার্ড সেট সম্পন্ন ✓</span>
                      ) : inv.status === 'revoked' ? (
                        <span className="text-rose-700 font-semibold">বাতিলকৃত</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">অপেক্ষমান</span>
                      )}
                    </td>
                    <td className="py-2 pl-2 text-right space-x-1 whitespace-nowrap">
                      {inv.status !== 'revoked' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopyInviteLink(inv, false)}
                            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> কপি
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendWhatsApp(inv)}
                            className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" /> WA
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendEmail(inv)}
                            className="px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Mail className="w-3 h-3" /> Mail
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareMessengerOrNative(inv)}
                            className="px-2 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" /> শেয়ার
                          </button>
                        </>
                      )}
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="লিংক বাতিল করুন"
                        >
                          <Ban className="w-3 h-3" /> বাতিল
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

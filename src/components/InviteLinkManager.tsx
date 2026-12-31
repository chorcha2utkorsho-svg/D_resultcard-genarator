import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Link2,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  Share2,
  Smartphone,
  Users,
  Volume2,
  Wifi,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { DevicePresenceRecord, PortalAuthSession, PortalRole, SignupInvite, StaffAccount } from '../types';
import { getStudentPortalId, normalizeBengaliDigits, toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import { getOfficialAuthHeaders, getStaffOrOfficialAuthHeaders, safeFetchJson } from '../utils/portalAuthFallback';
import { normalizeStaffDesignation } from '../utils/staffDesignations';
import { mergeCanonicalStaffRoster } from '../utils/staffDirectorySeed';
import {
  DEFAULT_PUBLIC_PORTAL_URL,
  encodePortableInviteToken,
  extractInvitesFromRawText,
  getLocalSignupInvites,
  mergeSignupInviteLists,
  resolveInviteShareOrigin,
  revokeLocalSignupInvite,
  saveInviteShareOrigin,
  saveLocalSignupInvites,
  upsertLocalSignupInvite,
} from '../utils/inviteToken';
import {
  GuardianSubscriberSummary,
  pushSignupInviteToFirestore,
} from '../services/firestoreSyncService';
import { isFirestoreWriteQuotaExhausted } from '../firebase';
import {
  GRADUATED_CLASS_ID,
  getNextAcademicYearBn,
  getNextClassId,
  resolveClassIdFromLabel,
} from '../utils/academicRollover';
import { normalizeAcademicYearKey } from '../utils/examRecordsMerge';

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
  studentGuardianOnly?: boolean;
  session?: PortalAuthSession;
}

const collapseSpaces = (val: string): string => val.replace(/\s+/g, ' ').trim().toLowerCase();

export const InviteLinkManager: React.FC<InviteLinkManagerProps> = ({
  staffAccountsOverride,
  presetTrigger,
  onStatusMessage,
  studentGuardianOnly = false,
  session,
}) => {
  const getAuthHeaders = () =>
    studentGuardianOnly ? getStaffOrOfficialAuthHeaders() : getOfficialAuthHeaders();
  const {
    schoolInfo,
    classes,
    students,
    finalMeritSlips,
    updateStudent,
    staffAccounts: ctxStaffAccounts,
    forceServerSync,
    cloudUser,
    connectCloudSync,
    cloudSyncError,
    cloudSignupInvites: cloudInvites,
    cloudDevicePresence: cloudPresence,
    cloudGuardianSubscribers: cloudGuardianSubs,
  } = useSchool();

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99)),
    [classes]
  );
  const [promotingStudentId, setPromotingStudentId] = useState<string | null>(null);

  const staffAccounts = mergeCanonicalStaffRoster(
    staffAccountsOverride && staffAccountsOverride.length > 0
      ? staffAccountsOverride
      : ctxStaffAccounts
  );

  const [localInvites, setLocalInvites] = useState<SignupInvite[]>(() => getLocalSignupInvites());
  const [serverInvites, setServerInvites] = useState<SignupInvite[]>([]);
  const [serverReachable, setServerReachable] = useState<boolean>(false);
  const [serverPresence, setServerPresence] = useState<DevicePresenceRecord[]>([]);
  const [connectingCloud, setConnectingCloud] = useState<boolean>(false);
  const [onlineExpressGuardians, setOnlineExpressGuardians] = useState<
    Array<{ studentId: string; portalId?: string; transport?: string }>
  >([]);
  const [statsLoading, setStatsLoading] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [statsFilter, setStatsFilter] = useState<
    'all' | 'active_online' | 'activated' | 'setup_incomplete' | 'pending'
  >('all');
  const [statsRoleFilter, setStatsRoleFilter] = useState<'all' | PortalRole>(
    studentGuardianOnly ? 'student' : 'all'
  );
  const [statsSearch, setStatsSearch] = useState<string>('');

  const [inviteRole, setInviteRole] = useState<PortalRole>(
    studentGuardianOnly ? 'student' : 'employee'
  );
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
  const backfilledInviteIdsRef = useRef<Set<string>>(new Set());
  const serverSyncedInviteKeysRef = useRef<Set<string>>(new Set());
  const lastPresenceSyncSigRef = useRef<string>('');
  const reauthFormRef = useRef<HTMLFormElement | null>(null);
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
    if (session?.role === 'official') {
      return {
        staffCode: String(session.staffCode || '').trim(),
        displayName: String(session.displayName || '').trim(),
        accountId: String(session.accountId || '').trim(),
      };
    }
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
    setStatsLoading(true);
    try {
      const [res, healthRes] = await Promise.all([
        safeFetchJson(
          '/api/auth/invites',
          {
            headers: getAuthHeaders(),
          },
          15000
        ),
        safeFetchJson('/api/gatepass/live-health', undefined, 8000),
      ]);

      setLocalInvites(getLocalSignupInvites());

      if (res.reachable && res.ok && res.data?.success && Array.isArray(res.data.invites)) {
        setServerReachable(true);
        setNeedsSessionReauth(false);
        setServerInvites(res.data.invites);
        if (Array.isArray(res.data.devicePresence)) {
          setServerPresence(res.data.devicePresence);
        }
      } else if (res.reachable && (res.status === 401 || res.data?.code === 'AUTH_REQUIRED')) {
        setServerReachable(true);
        setNeedsSessionReauth(true);
      } else if (!res.reachable) {
        setServerReachable(false);
        setLocalInvites(getLocalSignupInvites());
      }

      if (
        healthRes.reachable &&
        healthRes.ok &&
        healthRes.data?.success &&
        Array.isArray(healthRes.data.onlineGuardians)
      ) {
        setOnlineExpressGuardians(healthRes.data.onlineGuardians);
      }
      setNowTick(Date.now());
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    void loadInvites();
    const onSessionUpdated = () => {
      void loadInvites();
    };
    window.addEventListener('dlikon-official-session-updated', onSessionUpdated);
    const refreshTimer = setInterval(() => {
      setNowTick(Date.now());
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void loadInvites();
      }
    }, 30000);
    return () => {
      clearInterval(refreshTimer);
      window.removeEventListener('dlikon-official-session-updated', onSessionUpdated);
    };
  }, [cloudUser?.uid, cloudUser?.emailVerified]);

  const invites = useMemo(() => {
    const merged = mergeSignupInviteLists(localInvites, serverInvites, cloudInvites);
    return studentGuardianOnly ? merged.filter((i) => i.role === 'student') : merged;
  }, [localInvites, serverInvites, cloudInvites, studentGuardianOnly]);

  // Keep localStorage cache synchronized with the merged invite list
  useEffect(() => {
    if (invites.length > 0) {
      saveLocalSignupInvites(invites);
    }
  }, [invites]);

  // Backfill missing merged invites (local + server) to Firestore only after cloud snapshot arrives
  useEffect(() => {
    if (
      !cloudUser?.emailVerified ||
      cloudInvites.length === 0 ||
      invites.length === 0 ||
      isFirestoreWriteQuotaExhausted()
    ) {
      return;
    }
    const cloudById = new Map(cloudInvites.map((c) => [c.id, c]));
    for (const inv of invites.slice(0, 100)) {
      if (!inv?.id) continue;
      const cloudMatch = cloudById.get(inv.id);
      const needsSync =
        !cloudMatch ||
        (inv.status === 'used' && cloudMatch.status === 'pending') ||
        (inv.status === 'revoked' && cloudMatch.status !== 'revoked');
      const key = `${inv.id}:${inv.status}`;
      if (needsSync && !backfilledInviteIdsRef.current.has(key)) {
        backfilledInviteIdsRef.current.add(key);
        void pushSignupInviteToFirestore(inv, cloudUser, schoolInfo).catch(() => {});
      }
    }
  }, [cloudUser?.uid, cloudUser?.emailVerified, invites, cloudInvites, schoolInfo]);

  // Push local / Firestore invites + devicePresence that Express doesn't have yet up to server.ts
  useEffect(() => {
    if (!serverReachable || needsSessionReauth) return;
    if (invites.length === 0 && cloudPresence.length === 0 && cloudGuardianSubs.length === 0) return;

    const serverById = new Map(serverInvites.map((s) => [s.id, s]));
    const missingOrNewer = invites.filter((inv) => {
      if (!inv?.id) return false;
      const key = `${inv.id}:${inv.status}`;
      if (serverSyncedInviteKeysRef.current.has(key)) return false;
      const srv = serverById.get(inv.id);
      if (!srv) return true;
      if (inv.status === 'used' && srv.status === 'pending') return true;
      if (inv.status === 'revoked' && srv.status !== 'revoked') return true;
      return false;
    });

    const presenceSig = `${cloudPresence.length}:${cloudPresence.reduce((m, p) => Math.max(m, p.lastSeenAt || 0), 0)}:${cloudGuardianSubs.length}`;
    const presenceChanged = presenceSig !== lastPresenceSyncSigRef.current && (cloudPresence.length > 0 || cloudGuardianSubs.length > 0);

    if (missingOrNewer.length === 0 && !presenceChanged) return;
    for (const inv of missingOrNewer) {
      serverSyncedInviteKeysRef.current.add(`${inv.id}:${inv.status}`);
    }
    if (presenceChanged) {
      lastPresenceSyncSigRef.current = presenceSig;
    }

    void safeFetchJson(
      '/api/auth/invites/sync',
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          invites: missingOrNewer,
          devicePresence: cloudPresence,
          guardianSubscribers: cloudGuardianSubs,
        }),
      },
      12000
    ).then((res) => {
      if (res.reachable && res.ok && res.data?.success) {
        if (Array.isArray(res.data.invites)) setServerInvites(res.data.invites);
        if (Array.isArray(res.data.devicePresence)) setServerPresence(res.data.devicePresence);
      } else {
        lastPresenceSyncSigRef.current = '';
      }
    });
  }, [
    serverReachable,
    needsSessionReauth,
    invites,
    serverInvites,
    cloudPresence,
    cloudGuardianSubs,
  ]);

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
        setInviteClassId(std.classId);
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
          headers: getAuthHeaders(),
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
        setLocalInvites(upsertLocalSignupInvite(res.data.invite));
        if (Array.isArray(res.data.invites)) {
          setServerInvites(res.data.invites);
        }
        if (cloudUser?.emailVerified) {
          void pushSignupInviteToFirestore(res.data.invite, cloudUser, schoolInfo).catch(() => {});
        }
        notify(`${res.data.invite.registeredNameBn}-এর জন্য নিরাপদ সাইন-আপ / রেফারেল লিংক তৈরি হয়েছে!`, 'success');
        void forceServerSync();
      } else if (!res.reachable) {
        // Static Vercel / offline hosting fallback: generate signed self-contained Vercel link locally
        pendingInvitePayloadRef.current = null;
        const localResult = createPortableInviteLocally(payload);
        if (localResult.ok && localResult.invite) {
          const updatedList = upsertLocalSignupInvite(localResult.invite);
          setLocalInvites(updatedList);
          setLatestCreatedInvite(localResult.invite);
          if (cloudUser?.emailVerified) {
            void pushSignupInviteToFirestore(localResult.invite, cloudUser, schoolInfo).catch(() => {});
          }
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
        window.dispatchEvent(new Event('dlikon-official-session-updated'));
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
    const effectiveRole: PortalRole = studentGuardianOnly ? 'student' : inviteRole;
    await createInviteWithPayload({
      role: effectiveRole,
      targetAccountId: inviteTargetId,
      registeredNameBn: inviteNameBn,
      indexNo: inviteIndexNo,
      classId: effectiveRole === 'student' && inviteClassId !== 'all' ? inviteClassId : undefined,
      recipientPhone: invitePhone,
      recipientEmail: inviteEmail,
    });
  };

  const selectedStudentPromotionNotice = useMemo(() => {
    if (!(studentGuardianOnly || inviteRole === 'student') || !inviteTargetId) return null;
    const std = students.find((s) => s.id === inviteTargetId);
    if (!std) return null;

    const currentCls = sortedClasses.find((c) => c.id === std.classId);
    const currentClassNameBn = currentCls?.nameBn || std.classId;
    const stdYearNorm = normalizeAcademicYearKey(std.academicYear || '২০২৬') || '২০২৬';
    const activeYearNorm = normalizeAcademicYearKey(schoolInfo?.activeAcademicYear || stdYearNorm) || stdYearNorm;

    const trItem = (schoolInfo?.academicSessionTransition?.items || []).find(
      (it) => it.studentId === std.id
    );
    if (
      trItem &&
      !trItem.graduated &&
      trItem.toClassId &&
      trItem.toClassId !== GRADUATED_CLASS_ID &&
      trItem.toClassId !== std.classId
    ) {
      const targetCls = sortedClasses.find((c) => c.id === trItem.toClassId);
      const targetYear =
        schoolInfo?.academicSessionTransition?.targetYear ||
        (activeYearNorm !== stdYearNorm ? activeYearNorm : getNextAcademicYearBn(stdYearNorm));
      return {
        student: std,
        currentClassNameBn,
        currentYear: stdYearNorm,
        targetClassId: trItem.toClassId,
        targetClassNameBn: targetCls?.nameBn || trItem.toClassId,
        targetRoll: trItem.toRoll > 0 ? trItem.toRoll : std.roll,
        targetSection: (trItem.toSection || std.section || 'ক').trim(),
        targetYear,
        reason: 'transition_mismatch' as const,
      };
    }

    const stdSlips = Object.values(finalMeritSlips || {}).filter(
      (sl) => sl && sl.studentId === std.id && sl.classId === std.classId
    );
    if (stdSlips.length > 0) {
      const latestSlip = [...stdSlips].sort(
        (a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || '')
      )[0];
      const slipYearNorm = normalizeAcademicYearKey(latestSlip.academicYear || stdYearNorm) || stdYearNorm;
      if (slipYearNorm === stdYearNorm) {
        const mappedTargetId = latestSlip.nextClassNameBn
          ? resolveClassIdFromLabel(latestSlip.nextClassNameBn, sortedClasses)
          : getNextClassId(std.classId, sortedClasses);
        if (
          mappedTargetId &&
          mappedTargetId !== GRADUATED_CLASS_ID &&
          mappedTargetId !== std.classId
        ) {
          const targetCls = sortedClasses.find((c) => c.id === mappedTargetId);
          const parsedNextRoll = latestSlip.nextRollOverride
            ? parseInt(normalizeBengaliDigits(latestSlip.nextRollOverride), 10)
            : NaN;
          const targetYear =
            activeYearNorm !== stdYearNorm ? activeYearNorm : getNextAcademicYearBn(stdYearNorm);
          return {
            student: std,
            currentClassNameBn,
            currentYear: stdYearNorm,
            targetClassId: mappedTargetId,
            targetClassNameBn: targetCls?.nameBn || latestSlip.nextClassNameBn || mappedTargetId,
            targetRoll: Number.isFinite(parsedNextRoll) && parsedNextRoll > 0 ? parsedNextRoll : std.roll,
            targetSection: (std.section || 'ক').trim(),
            targetYear,
            reason: 'published_result' as const,
          };
        }
      }
    }
    return null;
  }, [
    studentGuardianOnly,
    inviteRole,
    inviteTargetId,
    students,
    sortedClasses,
    schoolInfo?.activeAcademicYear,
    schoolInfo?.academicSessionTransition,
    finalMeritSlips,
  ]);

  const handlePromoteSelectedStudentNow = async () => {
    if (!selectedStudentPromotionNotice) return;
    const { student: std, targetClassId, targetClassNameBn, targetRoll, targetSection, targetYear } =
      selectedStudentPromotionNotice;
    setPromotingStudentId(std.id);
    try {
      const updated = {
        ...std,
        classId: targetClassId,
        roll: targetRoll,
        section: targetSection,
        academicYear: targetYear,
        metaUpdatedAt: new Date().toISOString(),
      };
      await updateStudent(updated);
      setInviteClassId(targetClassId);
      setInviteTargetId(std.id);
      setInviteNameBn(updated.nameBn);
      setInviteIndexNo(updated.indexNo || `${targetClassId.replace('class_', '').toUpperCase()}-${targetRoll}`);
      notify(
        `${std.nameBn}-কে সফলভাবে ${targetClassNameBn} (${targetYear}) শ্রেণিতে আপডেট করা হয়েছে! এখন রেফারেল লিংক তৈরি করুন।`,
        'success'
      );
    } catch {
      notify('শ্রেণি আপডেট করতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ যাচাই করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setPromotingStudentId(null);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    const res = await safeFetchJson(
      '/api/auth/invites/revoke',
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ inviteId }),
      },
      15000
    );
      if (res.reachable && res.ok && res.data?.success) {
        if (Array.isArray(res.data.invites)) setServerInvites(res.data.invites);
        setLocalInvites(revokeLocalSignupInvite(inviteId));
        if (latestCreatedInvite?.id === inviteId) {
          setLatestCreatedInvite((prev) => (prev ? { ...prev, status: 'revoked' } : prev));
        }
        const targetRevoked = invites.find((i) => i.id === inviteId);
        if (cloudUser?.emailVerified && targetRevoked) {
          void pushSignupInviteToFirestore(
            { ...targetRevoked, status: 'revoked' },
            cloudUser,
            schoolInfo
          ).catch(() => {});
        }
        notify('আমন্ত্রণ লিংকটি বাতিল করা হয়েছে।', 'success');
      } else if (!res.reachable) {
        const next = revokeLocalSignupInvite(inviteId);
        setLocalInvites(next);
        if (latestCreatedInvite?.id === inviteId) {
          setLatestCreatedInvite((prev) => (prev ? { ...prev, status: 'revoked' } : prev));
        }
        const targetRevoked = next.find((i) => i.id === inviteId);
        if (cloudUser?.emailVerified && targetRevoked) {
          void pushSignupInviteToFirestore(targetRevoked, cloudUser, schoolInfo).catch(() => {});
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
            <span>
              {studentGuardianOnly
                ? 'শিক্ষার্থী ও অভিভাবক অ্যাপ লিংক জেনারেটর (বই উৎসব ও রেফারেল)'
                : 'ব্যক্তিগত রেফারেল / সাইন-আপ লিংক জেনারেটর (ইনভাইট সিস্টেম)'}
            </span>
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            {studentGuardianOnly ? (
              <>
                শ্রেণি ও <strong>নিবন্ধিত শিক্ষার্থী</strong> নির্বাচন করে সরাসরি অভিভাবকের ব্যক্তিগত সাইন-আপ লিংক তৈরি করুন এবং <strong>WhatsApp, কপি বা শেয়ার</strong> করে পাঠান। অভিভাবক শুধু নিজের পাসওয়ার্ড সেট করে সন্তানের ড্যাশবোর্ড দেখতে পারবেন।
              </>
            ) : (
              <>
                প্রাপকের <strong>রোল (ভূমিকা)</strong>, বিদ্যালয়ে <strong>রেজিস্টর্ডকৃত নাম</strong> ও{' '}
                <strong>ইনডেক্স নম্বর</strong> দিয়ে তৈরি লিংক WhatsApp, ই-মেইল বা Messenger-এ পাঠান। প্রাপক শুধু{' '}
                <strong>নিজের পাসওয়ার্ড তৈরি</strong> করবেন—কোনো মূল বোর্ডে যাওয়ার বা অন্য কারও তথ্য দেখার সুযোগ থাকবে না।
              </>
            )}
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
        {!studentGuardianOnly && (!editingOrigin ? (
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
        ))}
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

      {needsSessionReauth && !studentGuardianOnly && (
        <form
          ref={reauthFormRef}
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

      {needsSessionReauth && studentGuardianOnly && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            সার্ভারের সেশন মেয়াদোত্তীর্ণ হয়েছে — অনুগ্রহ করে সাইন আউট করে আপনার শিক্ষক আইডি ও পাসওয়ার্ড দিয়ে পুনরায় সাইন ইন করুন।
          </span>
        </div>
      )}

      <form onSubmit={handleCreateInviteLink} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        {!studentGuardianOnly ? (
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
        ) : (
          <div>
            <div className="block text-xs font-semibold text-slate-700 mb-1">ভূমিকা (নির্ধারিত)</div>
            <div className="w-full px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-900 flex items-center gap-1.5 h-[34px] whitespace-nowrap overflow-hidden">
              <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">শিক্ষার্থী ও অভিভাবক</span>
            </div>
          </div>
        )}

        {(studentGuardianOnly || inviteRole === 'student') ? (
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
                {sortedClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameBn}
                  </option>
                ))}
                <option value="all">সকল শ্রেণি (খুঁজুন)</option>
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
                  .filter((s) => inviteClassId === 'all' || s.classId === inviteClassId)
                  .sort((a, b) => {
                    if (inviteClassId === 'all' && a.classId !== b.classId) {
                      const ordA = sortedClasses.find((c) => c.id === a.classId)?.numericOrder ?? 99;
                      const ordB = sortedClasses.find((c) => c.id === b.classId)?.numericOrder ?? 99;
                      if (ordA !== ordB) return ordA - ordB;
                    }
                    return a.roll - b.roll;
                  })
                  .map((s) => {
                    const clsLabel =
                      inviteClassId === 'all'
                        ? `${sortedClasses.find((c) => c.id === s.classId)?.nameBn || s.classId} · `
                        : '';
                    return (
                      <option key={s.id} value={s.id}>
                        {clsLabel}রোল {toBengaliRoll(s.roll)} — {s.nameBn}
                      </option>
                    );
                  })}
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
                    {st.nameBn} (
                    {st.isExpatInvestor
                      ? 'প্রবাসী শিক্ষা উদ্যোক্তা'
                      : normalizeStaffDesignation(st.designationBn)}{' '}
                    · {st.staffCode})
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

      {selectedStudentPromotionNotice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <div className="leading-relaxed">
            <strong>{selectedStudentPromotionNotice.student.nameBn}</strong>-এর বর্তমান রেকর্ড এখনো{' '}
            <strong>
              {selectedStudentPromotionNotice.currentClassNameBn} · রোল{' '}
              {toBengaliRoll(selectedStudentPromotionNotice.student.roll)} (
              {selectedStudentPromotionNotice.currentYear})
            </strong>{' '}
            হিসেবে আছে, কিন্তু{' '}
            {selectedStudentPromotionNotice.reason === 'transition_mismatch'
              ? 'সেশন প্রমোশন তালিকায়'
              : 'প্রকাশিত ফলাফল অনুযায়ী'}{' '}
            উত্তীর্ণ শ্রেণি <strong>{selectedStudentPromotionNotice.targetClassNameBn}</strong> (
            {selectedStudentPromotionNotice.targetYear})।
          </div>
          {!studentGuardianOnly && (
            <button
              type="button"
              disabled={promotingStudentId === selectedStudentPromotionNotice.student.id}
              onClick={() => void handlePromoteSelectedStudentNow()}
              className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {promotingStudentId === selectedStudentPromotionNotice.student.id
                ? 'আপডেট হচ্ছে...'
                : `${selectedStudentPromotionNotice.targetClassNameBn}-এ আপডেট করুন`}
            </button>
          )}
        </div>
      )}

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

      {/* Referral & Mobile Device Activation Statistics */}
      <ReferralAnalyticsAndTable
        studentGuardianOnly={studentGuardianOnly}
        invites={invites}
        students={students}
        serverPresence={studentGuardianOnly ? serverPresence.filter((p) => p.role === 'student') : serverPresence}
        cloudPresence={studentGuardianOnly ? cloudPresence.filter((p) => p.role === 'student') : cloudPresence}
        cloudGuardianSubs={cloudGuardianSubs}
        onlineExpressGuardians={onlineExpressGuardians}
        nowTick={nowTick}
        statsLoading={statsLoading}
        statsFilter={statsFilter}
        setStatsFilter={setStatsFilter}
        statsRoleFilter={studentGuardianOnly ? 'student' : statsRoleFilter}
        setStatsRoleFilter={setStatsRoleFilter}
        statsSearch={statsSearch}
        setStatsSearch={setStatsSearch}
        cloudConnected={Boolean(cloudUser?.emailVerified)}
        cloudConnecting={connectingCloud}
        cloudSyncError={cloudSyncError}
        serverReachable={serverReachable}
        needsSessionReauth={needsSessionReauth}
        onFocusReauth={() => {
          reauthFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
        onConnectCloudSync={async () => {
          setConnectingCloud(true);
          try {
            const ok = await connectCloudSync();
            if (ok) {
              await loadInvites();
            }
          } finally {
            setConnectingCloud(false);
          }
        }}
        onRefresh={() => void loadInvites()}
        onImportRawLinks={async (rawText: string) => {
          const parsed = extractInvitesFromRawText(rawText).filter(
            (inv) => !studentGuardianOnly || inv.role === 'student'
          );
          if (parsed.length === 0) {
            notify('পেস্ট করা লেখায় কোনো বৈধ ?invite=dlv1... লিংক পাওয়া যায়নি।', 'error');
            return 0;
          }
          let mergedLocal = getLocalSignupInvites();
          for (const inv of parsed) {
            mergedLocal = upsertLocalSignupInvite(inv);
            if (cloudUser?.emailVerified) {
              void pushSignupInviteToFirestore(inv, cloudUser, schoolInfo).catch(() => {});
            }
          }
          setLocalInvites(mergedLocal);
          if (serverReachable && !needsSessionReauth) {
            const syncRes = await safeFetchJson(
              '/api/auth/invites/sync',
              {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({ invites: parsed }),
              },
              12000
            );
            if (syncRes.reachable && syncRes.ok && Array.isArray(syncRes.data?.invites)) {
              setServerInvites(syncRes.data.invites);
            }
          }
          notify(`${toBengaliNumber(parsed.length)}টি পূর্বের রেফারেল লিংক সফলভাবে পুনরুদ্ধার করা হয়েছে!`, 'success');
          return parsed.length;
        }}
        onCopyInvite={handleCopyInviteLink}
        onSendWhatsApp={handleSendWhatsApp}
        onSendEmail={handleSendEmail}
        onShare={handleShareMessengerOrNative}
        onRevokeInvite={handleRevokeInvite}
      />
    </div>
  );
};

interface EnrichedInviteRow {
  invite: SignupInvite;
  isActivated: boolean;
  isRevoked: boolean;
  isPwaInstalled: boolean;
  isDeviceLocked: boolean;
  isCloudSynced: boolean;
  isAudioReady: boolean;
  isMobileSetupDone: boolean;
  devicePlatform?: 'Android' | 'iOS' | 'Desktop';
  lastSeenMs: number;
  activatedAtMs: number;
  activityState: 'online_now' | 'active_today' | 'inactive_old' | 'never';
}

const formatRelativeTimeBn = (targetMs: number, nowMs: number): string => {
  if (!targetMs || targetMs <= 0) return 'এখনো যুক্ত হয়নি';
  const diffSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000));
  if (diffSec < 180) return 'এই মুহূর্তে অনলাইন';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toBengaliNumber(diffMin)} মি. আগে`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${toBengaliNumber(diffHours)} ঘণ্টা আগে`;
  const diffDays = Math.floor(diffHours / 24);
  return `${toBengaliNumber(diffDays)} দিন আগে`;
};

const ReferralAnalyticsAndTable: React.FC<{
  studentGuardianOnly?: boolean;
  invites: SignupInvite[];
  students: ReturnType<typeof useSchool>['students'];
  serverPresence: DevicePresenceRecord[];
  cloudPresence: DevicePresenceRecord[];
  cloudGuardianSubs: GuardianSubscriberSummary[];
  onlineExpressGuardians: Array<{ studentId: string; portalId?: string; transport?: string }>;
  nowTick: number;
  statsLoading: boolean;
  statsFilter: 'all' | 'active_online' | 'activated' | 'setup_incomplete' | 'pending';
  setStatsFilter: (val: 'all' | 'active_online' | 'activated' | 'setup_incomplete' | 'pending') => void;
  statsRoleFilter: 'all' | PortalRole;
  setStatsRoleFilter: (val: 'all' | PortalRole) => void;
  statsSearch: string;
  setStatsSearch: (val: string) => void;
  cloudConnected: boolean;
  cloudConnecting: boolean;
  cloudSyncError: string | null;
  serverReachable: boolean;
  needsSessionReauth: boolean;
  onFocusReauth: () => void;
  onConnectCloudSync: () => Promise<void>;
  onRefresh: () => void;
  onImportRawLinks: (rawText: string) => Promise<number>;
  onCopyInvite: (inv: SignupInvite, includeMessage?: boolean) => void;
  onSendWhatsApp: (inv: SignupInvite) => void;
  onSendEmail: (inv: SignupInvite) => void;
  onShare: (inv: SignupInvite) => void;
  onRevokeInvite: (inviteId: string) => void;
}> = ({
  studentGuardianOnly = false,
  invites,
  students,
  serverPresence,
  cloudPresence,
  cloudGuardianSubs,
  onlineExpressGuardians,
  nowTick,
  statsLoading,
  statsFilter,
  setStatsFilter,
  statsRoleFilter,
  setStatsRoleFilter,
  statsSearch,
  setStatsSearch,
  cloudConnected,
  cloudConnecting,
  cloudSyncError,
  serverReachable,
  needsSessionReauth,
  onFocusReauth,
  onConnectCloudSync,
  onRefresh,
  onImportRawLinks,
  onCopyInvite,
  onSendWhatsApp,
  onSendEmail,
  onShare,
  onRevokeInvite,
}) => {
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>('');
  const [importing, setImporting] = useState<boolean>(false);

  const allPresence = useMemo(() => {
    const byKey = new Map<string, DevicePresenceRecord>();
    for (const p of [...cloudPresence, ...serverPresence]) {
      if (!p) continue;
      const key = (p.accountId || p.portalCode || p.id || '').trim();
      if (!key) continue;
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, p);
      } else {
        byKey.set(key, {
          ...prev,
          ...p,
          displayName: p.displayName || prev.displayName,
          portalCode: p.portalCode || prev.portalCode,
          inviteId: p.inviteId || prev.inviteId,
          activatedAt: p.activatedAt || prev.activatedAt,
          activatedViaInvite: Boolean(prev.activatedViaInvite || p.activatedViaInvite),
          pwaInstalled: Boolean(prev.pwaInstalled || p.pwaInstalled),
          deviceLocked: Boolean(prev.deviceLocked ?? p.deviceLocked),
          audioUnlocked: Boolean(prev.audioUnlocked || p.audioUnlocked),
          cloudConnected: Boolean(prev.cloudConnected || p.cloudConnected),
          devicePlatform:
            p.devicePlatform === 'Android' || p.devicePlatform === 'iOS'
              ? p.devicePlatform
              : prev.devicePlatform || p.devicePlatform,
          lastSeenAt: Math.max(Number(prev.lastSeenAt || 0), Number(p.lastSeenAt || 0)),
        });
      }
    }
    return Array.from(byKey.values()).sort(
      (a, b) => Number(b.lastSeenAt || 0) - Number(a.lastSeenAt || 0)
    );
  }, [cloudPresence, serverPresence]);

  const enrichedRows: EnrichedInviteRow[] = useMemo(() => {
    return invites.map((inv) => {
      const targetId = (inv.targetAccountId || '').trim();
      const accountCodeUpper = (inv.accountCode || '').trim().toUpperCase();
      const createdMs = inv.createdAt ? Date.parse(inv.createdAt) || 0 : 0;

      const matchedPresences = allPresence.filter((p) => {
        if (!p) return false;
        if (p.inviteId && p.inviteId === inv.id) return true;
        if (targetId && p.accountId === targetId) return true;
        if (accountCodeUpper && p.portalCode && p.portalCode.trim().toUpperCase() === accountCodeUpper) {
          return true;
        }
        return false;
      });

      const matchedSubs =
        inv.role === 'student'
          ? cloudGuardianSubs.filter(
              (sub) =>
                (targetId && sub.studentId === targetId) ||
                (accountCodeUpper &&
                  sub.portalUserId &&
                  sub.portalUserId.trim().toUpperCase() === accountCodeUpper)
            )
          : [];

      const matchedStudent =
        inv.role === 'student'
          ? students.find(
              (s) =>
                s.id === targetId ||
                (accountCodeUpper && getStudentPortalId(s).toUpperCase() === accountCodeUpper)
            )
          : undefined;

      const isLiveExpress =
        inv.role === 'student' &&
        onlineExpressGuardians.some(
          (g) =>
            (targetId && g.studentId === targetId) ||
            (accountCodeUpper && g.portalId && g.portalId.trim().toUpperCase() === accountCodeUpper)
        );

      const isRevoked = inv.status === 'revoked';
      const usedMs = inv.usedAt ? Date.parse(inv.usedAt) || 0 : 0;
      const maxPresenceSeen = matchedPresences.reduce(
        (acc, p) => Math.max(acc, Number(p.lastSeenAt || 0)),
        0
      );
      const maxSubSeen = matchedSubs.reduce(
        (acc, sub) => Math.max(acc, Number(sub.updatedAtMs || 0)),
        0
      );
      const liveExpressMs = isLiveExpress ? nowTick : 0;
      const lastSeenMs = Math.max(maxPresenceSeen, maxSubSeen, liveExpressMs, usedMs);

      const activatedByPresence = matchedPresences.some(
        (p) =>
          p.inviteId === inv.id ||
          p.activatedViaInvite ||
          (p.lastSeenAt > 0 && p.lastSeenAt >= createdMs - 60000)
      );
      const activatedBySub = matchedSubs.some(
        (sub) => sub.updatedAtMs > 0 && sub.updatedAtMs >= createdMs - 60000
      );
      const isActivated =
        !isRevoked &&
        (inv.status === 'used' || activatedByPresence || activatedBySub || isLiveExpress);

      const isPwaInstalled = matchedPresences.some((p) => Boolean(p.pwaInstalled));
      const isDeviceLocked = matchedPresences.some((p) => Boolean(p.deviceLocked));
      const isAudioReady = matchedPresences.some((p) => Boolean(p.audioUnlocked));
      const isCloudSynced =
        matchedPresences.some((p) => Boolean(p.cloudConnected)) ||
        matchedSubs.length > 0 ||
        Boolean(
          matchedStudent &&
            (matchedStudent.guardianUid ||
              (Array.isArray(matchedStudent.guardianUids) && matchedStudent.guardianUids.length > 0))
        );

      const preferredPlatform =
        matchedPresences.find((p) => p.devicePlatform === 'Android' || p.devicePlatform === 'iOS')
          ?.devicePlatform || matchedPresences[0]?.devicePlatform;

      const isMobileSetupDone =
        !isRevoked &&
        (inv.role === 'student'
          ? isPwaInstalled || (isCloudSynced && isAudioReady) || isDeviceLocked
          : isPwaInstalled || isDeviceLocked || isCloudSynced);

      const activatedAtMs =
        usedMs ||
        matchedPresences.reduce((acc, p) => {
          const parsed = p.activatedAt ? Date.parse(p.activatedAt) || 0 : 0;
          return Math.max(acc, parsed);
        }, 0) ||
        lastSeenMs;

      let activityState: EnrichedInviteRow['activityState'] = 'never';
      if (isLiveExpress || (lastSeenMs > 0 && nowTick - lastSeenMs <= 3 * 60 * 1000)) {
        activityState = 'online_now';
      } else if (lastSeenMs > 0 && nowTick - lastSeenMs <= 24 * 60 * 60 * 1000) {
        activityState = 'active_today';
      } else if (lastSeenMs > 0) {
        activityState = 'inactive_old';
      }

      return {
        invite: inv,
        isActivated,
        isRevoked,
        isPwaInstalled,
        isDeviceLocked,
        isCloudSynced,
        isAudioReady,
        isMobileSetupDone,
        devicePlatform: preferredPlatform,
        lastSeenMs,
        activatedAtMs,
        activityState,
      };
    });
  }, [invites, allPresence, cloudGuardianSubs, students, onlineExpressGuardians, nowTick]);

  const summary = useMemo(() => {
    const activeInvites = enrichedRows.filter((r) => !r.isRevoked);
    const totalIssued = activeInvites.length;
    const activatedCount = activeInvites.filter((r) => r.isActivated).length;
    const pendingCount = activeInvites.filter((r) => !r.isActivated).length;
    const mobileSetupCount = activeInvites.filter((r) => r.isMobileSetupDone).length;
    const pwaCount = activeInvites.filter((r) => r.isPwaInstalled).length;
    const cloudCount = activeInvites.filter((r) => r.isCloudSynced).length;
    const audioCount = activeInvites.filter((r) => r.isAudioReady).length;
    const onlineNowCount = activeInvites.filter((r) => r.activityState === 'online_now').length;
    const activeTodayCount = activeInvites.filter(
      (r) => r.activityState === 'online_now' || r.activityState === 'active_today'
    ).length;
    const inactiveCount = totalIssued - activeTodayCount;

    const studentTotal = activeInvites.filter((r) => r.invite.role === 'student').length;
    const employeeTotal = activeInvites.filter((r) => r.invite.role === 'employee').length;
    const officialTotal = activeInvites.filter((r) => r.invite.role === 'official').length;

    const activationPct = totalIssued > 0 ? Math.round((activatedCount / totalIssued) * 100) : 0;
    const mobileSetupPct = totalIssued > 0 ? Math.round((mobileSetupCount / totalIssued) * 100) : 0;

    // Also count all live devices connected directly (even if not issued via invite)
    const connectedUniqueAccounts = new Set<string>();
    for (const p of allPresence) {
      if (p.accountId) connectedUniqueAccounts.add(p.accountId);
    }
    for (const sub of cloudGuardianSubs) {
      if (sub.studentId) connectedUniqueAccounts.add(sub.studentId);
    }

    return {
      totalIssued,
      activatedCount,
      pendingCount,
      mobileSetupCount,
      pwaCount,
      cloudCount,
      audioCount,
      onlineNowCount,
      activeTodayCount,
      inactiveCount,
      studentTotal,
      employeeTotal,
      officialTotal,
      activationPct,
      mobileSetupPct,
      totalConnectedDevicesCount: connectedUniqueAccounts.size,
    };
  }, [enrichedRows, allPresence, cloudGuardianSubs]);

  const filteredRows = useMemo(() => {
    const q = statsSearch.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (statsRoleFilter !== 'all' && row.invite.role !== statsRoleFilter) return false;
      if (statsFilter === 'active_online') {
        if (row.isRevoked || (row.activityState !== 'online_now' && row.activityState !== 'active_today')) {
          return false;
        }
      } else if (statsFilter === 'activated') {
        if (!row.isActivated || row.isRevoked) return false;
      } else if (statsFilter === 'setup_incomplete') {
        if (row.isRevoked || row.isMobileSetupDone) return false;
      } else if (statsFilter === 'pending') {
        if (row.isRevoked || row.isActivated) return false;
      }
      if (q) {
        const haystack = [
          row.invite.registeredNameBn,
          row.invite.indexNo,
          row.invite.accountCode,
          row.invite.designationBn,
          row.invite.recipientPhone,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedRows, statsFilter, statsRoleFilter, statsSearch]);

  return (
    <div className="border-t border-slate-200 pt-5 space-y-4">
      {/* Header & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-bold text-sm sm:text-base text-[#0F1E3D] flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-600" />
            <span>রেফারেল লিংক অ্যাক্টিভেশন, মোবাইল সেটাপ ও লাইভ সক্রিয়তা স্ট্যাটিস্টিক্স</span>
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            কে লিংক দিয়ে পাসওয়ার্ড সেট করেছে, মোবাইলে অ্যাপ ইনস্টল ও অডিও সেটাপ করেছে এবং এখন সক্রিয় আছে কি না তা সরাসরি দেখুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary.totalConnectedDevicesCount > 0 && (
            <span className="text-[11px] font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 tabular-nums">
              <Users className="w-3.5 h-3.5" />
              মোট সংযুক্ত ডিভাইস: {toBengaliNumber(summary.totalConnectedDevicesCount)}টি
            </span>
          )}
          {!studentGuardianOnly && (
            <button
              type="button"
              onClick={() => setImportOpen((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-xs font-bold text-indigo-900 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>পূর্বের লিংক রিস্টোর</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={statsLoading}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />
            <span>রিফ্রেশ</span>
          </button>
        </div>
      </div>

      {(!cloudConnected || (needsSessionReauth && serverReachable)) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-amber-950 space-y-0.5">
            <div className="font-bold flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {!cloudConnected
                  ? 'এই ডিভাইস/ফোনে এখনো Google ক্লাউড সিঙ্ক চালু নেই'
                  : 'এই ডিভাইসে সার্ভার ডাটাবেজ থেকে লিংক আনতে সেশন নবায়ন করুন'}
              </span>
            </div>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              {!cloudConnected
                ? 'পিসি বা অন্য ডিভাইস থেকে পাঠানো সব রেফারেল লিংক ও সংযুক্ত ডিভাইসের লাইভ স্ট্যাটাস (বিশেষত মোবাইল ও ভার্সেলে) একসাথে দেখতে নিচের বাটনে ট্যাপ করে Google ক্লাউড সিঙ্ক যুক্ত করুন।'
                : 'এই ব্রাউজারে অফিসিয়াল সেশন টোকেন নবায়ন করলে সার্ভার থেকে সব রেফারেল তথ্য লোড হবে।'}
            </p>
            {cloudSyncError && (
              <div className="text-[11px] font-semibold text-rose-700">{cloudSyncError}</div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {needsSessionReauth && serverReachable && (
              <button
                type="button"
                onClick={onFocusReauth}
                className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>সেশন নবায়ন করুন</span>
              </button>
            )}
            {!cloudConnected && (
              <button
                type="button"
                disabled={cloudConnecting}
                onClick={() => void onConnectCloudSync()}
                className="px-3.5 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{cloudConnecting ? 'যুক্ত হচ্ছে...' : 'Google ক্লাউড সিঙ্ক চালু করুন'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {importOpen && (
        <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2.5">
          <div className="text-xs font-bold text-[#0F1E3D]">
            আগে পাঠানো রেফারেল লিংকগুলো এখানে ফিরিয়ে আনুন
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            আপনার পূর্বে তৈরি লিংকগুলো যদি Vercel (`d-resultcard-genarator.vercel.app`) থেকে তৈরি হয়ে থাকে, তবে Vercel-এ একবার এই আপডেট ওপেন করে <strong>ক্লাউড সিঙ্ক</strong> চালু করলেই সেগুলো স্বয়ংক্রিয়ভাবে এখানে চলে আসবে। অথবা WhatsApp/Messenger-এ পাঠানো আগের লিংক বা মেসেজগুলো নিচে পেস্ট করলেও স্বয়ংক্রিয়ভাবে সব তথ্য পুনরুদ্ধার হবে:
          </p>
          <textarea
            rows={3}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="আগে পাঠানো এক বা একাধিক লিংক বা WhatsApp মেসেজ এখানে পেস্ট করুন (যেমন: https://d-resultcard-genarator.vercel.app/?invite=dlv1...)"
            className="w-full px-3 py-2 rounded-lg border border-indigo-300 bg-white text-xs font-mono"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            >
              বন্ধ করুন
            </button>
            <button
              type="button"
              disabled={importing || !importText.trim()}
              onClick={async () => {
                setImporting(true);
                try {
                  const count = await onImportRawLinks(importText);
                  if (count > 0) {
                    setImportText('');
                    setImportOpen(false);
                  }
                } finally {
                  setImporting(false);
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {importing ? 'যুক্ত হচ্ছে...' : 'লিংকগুলো পুনরুদ্ধার করুন'}
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <button
          type="button"
          onClick={() => setStatsFilter('all')}
          className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
            statsFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold opacity-80">
            <span>মোট প্রেরিত লিংক</span>
            <Link2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold mt-1">{toBengaliNumber(summary.totalIssued)} জন</div>
          <div className="text-[11px] opacity-80 mt-1">
            {studentGuardianOnly
              ? `শিক্ষার্থী ও অভিভাবক: ${toBengaliNumber(summary.studentTotal)} জন`
              : `শিক্ষার্থী ${toBengaliNumber(summary.studentTotal)} · শিক্ষক ${toBengaliNumber(summary.employeeTotal)} · অফিসিয়াল ${toBengaliNumber(summary.officialTotal)}`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatsFilter('activated')}
          className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
            statsFilter === 'activated'
              ? 'bg-emerald-900 text-white border-emerald-900 shadow-sm'
              : 'bg-emerald-50/70 hover:bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>অ্যাকাউন্ট সক্রিয় (পাসওয়ার্ড সেট)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold">{toBengaliNumber(summary.activatedCount)} জন</span>
            <span className="text-xs font-bold opacity-80">({toBengaliNumber(summary.activationPct)}%)</span>
          </div>
          <div className="text-[11px] opacity-80 mt-1">
            বাকি / অপেক্ষমান: {toBengaliNumber(summary.pendingCount)} জন
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatsFilter('setup_incomplete')}
          className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
            statsFilter === 'setup_incomplete'
              ? 'bg-indigo-900 text-white border-indigo-900 shadow-sm'
              : 'bg-indigo-50/70 hover:bg-indigo-50 border-indigo-200 text-indigo-950'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>মোবাইলে সেটাপ সম্পন্ন</span>
            <Smartphone className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold">{toBengaliNumber(summary.mobileSetupCount)} জন</span>
            <span className="text-xs font-bold opacity-80">({toBengaliNumber(summary.mobileSetupPct)}%)</span>
          </div>
          <div className="text-[11px] opacity-80 mt-1">
            অ্যাপ {toBengaliNumber(summary.pwaCount)} · ক্লাউড {toBengaliNumber(summary.cloudCount)} · অডিও {toBengaliNumber(summary.audioCount)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatsFilter('active_online')}
          className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
            statsFilter === 'active_online'
              ? 'bg-sky-900 text-white border-sky-900 shadow-sm'
              : 'bg-sky-50/70 hover:bg-sky-50 border-sky-200 text-sky-950'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>লাইভ ও আজ সক্রিয়</span>
            <Wifi className="w-4 h-4 text-sky-600" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold">{toBengaliNumber(summary.onlineNowCount)} জন লাইভ</span>
          </div>
          <div className="text-[11px] opacity-80 mt-1">
            ২৪ ঘণ্টায় সক্রিয় {toBengaliNumber(summary.activeTodayCount)} · নিষ্ক্রিয় {toBengaliNumber(summary.inactiveCount)}
            {summary.totalConnectedDevicesCount > 0
              ? ` · সংযুক্ত ডিভাইস ${toBengaliNumber(summary.totalConnectedDevicesCount)}টি`
              : ''}
          </div>
        </button>
      </div>

      {/* Filters & Search Bar */}
      {invites.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all' as const, label: `সব (${toBengaliNumber(enrichedRows.length)})` },
              { id: 'active_online' as const, label: `সক্রিয়/অনলাইন (${toBengaliNumber(summary.activeTodayCount)})` },
              { id: 'activated' as const, label: `পাসওয়ার্ড সেট (${toBengaliNumber(summary.activatedCount)})` },
              { id: 'setup_incomplete' as const, label: `মোবাইল সেটাপ বাকি (${toBengaliNumber(Math.max(0, summary.totalIssued - summary.mobileSetupCount))})` },
              { id: 'pending' as const, label: `অপেক্ষমান (${toBengaliNumber(summary.pendingCount)})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatsFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  statsFilter === tab.id
                    ? 'bg-[#0F1E3D] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!studentGuardianOnly && (
              <select
                value={statsRoleFilter}
                onChange={(e) => setStatsRoleFilter(e.target.value as 'all' | PortalRole)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700"
              >
                <option value="all">সব রোল</option>
                <option value="student">শিক্ষার্থী ও অভিভাবক</option>
                <option value="employee">এমপ্লয়ী ও শিক্ষক</option>
                <option value="official">অফিসিয়াল</option>
              </select>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={statsSearch}
                onChange={(e) => setStatsSearch(e.target.value)}
                placeholder="নাম, আইডি বা মোবাইল..."
                className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] w-44"
              />
            </div>
          </div>
        </div>
      )}

      {/* Detailed Referral & Device Setup Table */}
      {invites.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center space-y-3">
          <div className="text-xs font-semibold text-slate-700">
            এই ডিভাইস/ব্রাউজারে এখনো রেফারেল লিংক তালিকা পাওয়া যায়নি (মোট প্রেরিত লিংক: ০)।
          </div>
          <p className="text-[11px] text-slate-500 max-w-2xl mx-auto leading-relaxed">
            অন্য পিসি বা মোবাইল থেকে পাঠানো রেফারেল লিংকগুলো <strong>Google ক্লাউড সিঙ্ক</strong>-এর মাধ্যমে স্বয়ংক্রিয়ভাবে সব ডিভাইসে আসে। এই ফোনে বা ব্রাউজারে তথ্যগুলো আনতে নিচের <strong>Google ক্লাউড সিঙ্ক চালু করুন</strong> বাটনে ক্লিক করুন অথবা <strong>"পূর্বের লিংক রিস্টোর"</strong> ব্যবহার করুন।
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {!cloudConnected && (
              <button
                type="button"
                disabled={cloudConnecting}
                onClick={() => void onConnectCloudSync()}
                className="px-4 py-2 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{cloudConnecting ? 'যুক্ত হচ্ছে...' : 'Google ক্লাউড সিঙ্ক চালু করুন'}</span>
              </button>
            )}
            {!studentGuardianOnly && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="px-3.5 py-2 rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>পূর্বের লিংক রিস্টোর</span>
              </button>
            )}
          </div>
          {allPresence.length > 0 && (
            <div className="pt-2 border-t border-slate-200 text-left max-w-2xl mx-auto">
              <div className="text-[11px] font-bold text-indigo-900 mb-1.5">
                সরাসরি সংযুক্ত/অনলাইন ডিভাইস ({toBengaliNumber(allPresence.length)}টি):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {allPresence.slice(0, 12).map((p) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700"
                  >
                    <span className="font-bold">{p.displayName || p.accountId}</span>
                    {p.portalCode ? <span className="font-mono text-slate-500">({p.portalCode})</span> : null}
                    <span className="text-emerald-700 font-semibold">
                      · {formatRelativeTimeBn(p.lastSeenAt, nowTick)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
          নির্বাচিত ফিল্টারে কোনো তথ্য পাওয়া যায়নি।
        </div>
      ) : (
        <div className="overflow-x-auto max-h-96 border border-slate-200 rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100/90 sticky top-0 z-10 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3 font-bold">নাম, রোল ও আইডি</th>
                <th className="py-2.5 px-2 font-bold">অ্যাক্টিভেশন অবস্থা</th>
                <th className="py-2.5 px-2 font-bold">মোবাইল সেটাপ চেকলিস্ট</th>
                <th className="py-2.5 px-2 font-bold">লাইভ সক্রিয়তা</th>
                <th className="py-2.5 px-3 font-bold text-right">পাঠানো ও নিয়ন্ত্রণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums bg-white">
              {filteredRows.slice(0, 100).map((row) => {
                const inv = row.invite;
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/90">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{inv.registeredNameBn}</div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#0F1E3D]">{inv.indexNo}</span>
                        <span>·</span>
                        <span>
                          {inv.role === 'official'
                            ? 'অফিসিয়াল'
                            : inv.role === 'student'
                            ? 'শিক্ষার্থী/অভিভাবক'
                            : 'এমপ্লয়ী ও শিক্ষক'}
                        </span>
                        {inv.designationBn ? <span>({inv.designationBn})</span> : null}
                      </div>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {row.isRevoked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px]">
                          বাতিলকৃত
                        </span>
                      ) : row.isActivated ? (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-[11px]">
                            <CheckCircle2 className="w-3 h-3" /> সক্রিয় (পাসওয়ার্ড সেট)
                          </span>
                          {row.activatedAtMs > 0 && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {formatRelativeTimeBn(row.activatedAtMs, nowTick)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-semibold text-[11px]">
                          <Clock className="w-3 h-3" /> লিংক খোলা বাকি
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-2">
                      {row.isRevoked ? (
                        <span className="text-[11px] text-slate-400">-</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              row.isPwaInstalled
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-slate-50 border-slate-200 text-slate-500'
                            }`}
                            title={row.isPwaInstalled ? 'মোবাইলে অ্যাপ ইনস্টল সম্পন্ন' : 'মোবাইল অ্যাপ ইনস্টল করা হয়নি'}
                          >
                            <Smartphone className="w-2.5 h-2.5" />
                            {row.isPwaInstalled ? 'অ্যাপ ✓' : 'অ্যাপ বাকি'}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              row.isCloudSynced
                                ? 'bg-sky-50 border-sky-200 text-sky-800'
                                : 'bg-slate-50 border-slate-200 text-slate-500'
                            }`}
                            title={row.isCloudSynced ? 'Google ক্লাউড সিঙ্ক যুক্ত' : 'ক্লাউড সিঙ্ক যুক্ত হয়নি'}
                          >
                            <Globe className="w-2.5 h-2.5" />
                            {row.isCloudSynced ? 'ক্লাউড ✓' : 'ক্লাউড বাকি'}
                          </span>

                          {inv.role === 'student' && (
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                row.isAudioReady
                                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-700'
                              }`}
                              title={row.isAudioReady ? 'ভয়েস অ্যালার্ম চালু আছে' : 'ভয়েস অ্যালার্ম এখনো চালু করেনি'}
                            >
                              <Volume2 className="w-2.5 h-2.5" />
                              {row.isAudioReady ? 'অডিও ✓' : 'অডিও বাকি'}
                            </span>
                          )}

                          {row.isDeviceLocked && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 border border-slate-300 text-slate-700">
                              <Lock className="w-2.5 h-2.5" /> লক ✓
                            </span>
                          )}

                          {row.devicePlatform && (
                            <span className="text-[10px] text-slate-500 font-semibold ml-0.5">
                              ({row.devicePlatform})
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {row.isRevoked ? (
                        <span className="text-[11px] text-slate-400">-</span>
                      ) : row.activityState === 'online_now' ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold text-[11px]">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          এখন অনলাইন
                        </span>
                      ) : row.activityState === 'active_today' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 font-semibold text-[11px]">
                          সক্রিয় · {formatRelativeTimeBn(row.lastSeenMs, nowTick)}
                        </span>
                      ) : row.activityState === 'inactive_old' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium text-[11px]">
                          নিষ্ক্রিয় · {formatRelativeTimeBn(row.lastSeenMs, nowTick)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">এখনো যুক্ত হয়নি</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                      {!row.isRevoked && (
                        <>
                          <button
                            type="button"
                            onClick={() => onCopyInvite(inv, false)}
                            className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> কপি
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendWhatsApp(inv)}
                            className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" /> WA
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendEmail(inv)}
                            className="px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Mail className="w-3 h-3" /> Mail
                          </button>
                          <button
                            type="button"
                            onClick={() => onShare(inv)}
                            className="px-2 py-1 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" /> শেয়ার
                          </button>
                        </>
                      )}
                      {inv.status === 'pending' && !row.isActivated && (
                        <button
                          type="button"
                          onClick={() => onRevokeInvite(inv.id)}
                          className="px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="লিংক বাতিল করুন"
                        >
                          <Ban className="w-3 h-3" /> বাতিল
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

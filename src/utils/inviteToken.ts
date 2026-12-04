import { PortalRole, SignupInvite } from '../types';
import { normalizePartnerDisplayName } from './staffDirectorySeed';

export const DEFAULT_PUBLIC_PORTAL_URL = 'https://d-resultcard-genarator.vercel.app';
export const PUBLIC_INVITE_ORIGIN_KEY = 'dlikon_public_invite_origin_v1';
const LOCAL_INVITES_STORAGE_KEY = 'dlikon_local_signup_invites_v1';
const LOCAL_USED_INVITES_KEY = 'dlikon_local_used_invites_v1';

const INVITE_SIG_SALT = 'dlikon-academy-invite-v1-2026-seal';

export interface PortableInvitePayload {
  v: 1;
  id: string;
  r: PortalRole;
  tid: string;
  n: string;
  d?: string;
  x: string;
  c: string;
  ci?: string;
  cn?: string;
  rl?: number;
  s?: string;
  iat: number;
  exp: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array | null {
  try {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export function computeInviteIntegrityTag(input: string, domain = INVITE_SIG_SALT): string {
  const full = `${domain}::${input}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < full.length; i++) {
    const ch = full.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i * 31), 0x85ebca6b) >>> 0;
    h2 ^= h2 >>> 13;
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

export function encodePortableInviteToken(params: {
  id: string;
  role: PortalRole;
  targetAccountId: string;
  registeredNameBn: string;
  designationBn?: string;
  indexNo: string;
  accountCode: string;
  classId?: string;
  classNameBn?: string;
  roll?: number;
  schoolName?: string;
  expiresInDays?: number;
}): string {
  const now = Date.now();
  const days = Math.min(90, Math.max(1, Number(params.expiresInDays) || 30));
  const payload: PortableInvitePayload = {
    v: 1,
    id: params.id,
    r: params.role,
    tid: params.targetAccountId,
    n: params.registeredNameBn,
    ...(params.designationBn ? { d: params.designationBn } : {}),
    x: params.indexNo,
    c: params.accountCode,
    ...(params.classId ? { ci: params.classId } : {}),
    ...(params.classNameBn ? { cn: params.classNameBn } : {}),
    ...(typeof params.roll === 'number' && Number.isFinite(params.roll) ? { rl: params.roll } : {}),
    ...(params.schoolName ? { s: params.schoolName } : {}),
    iat: now,
    exp: now + days * 24 * 60 * 60 * 1000,
  };
  const encodedBytes = new TextEncoder().encode(JSON.stringify(payload));
  const b64 = bytesToBase64Url(encodedBytes);
  const tag = computeInviteIntegrityTag(b64);
  return `dlv1.${b64}.${tag}`;
}

export function decodePortableInviteToken(rawToken: string): {
  valid: boolean;
  expired?: boolean;
  payload?: PortableInvitePayload;
} {
  const clean = String(rawToken || '').trim();
  if (!clean.startsWith('dlv1.')) return { valid: false };
  const parts = clean.split('.');
  if (parts.length !== 3) return { valid: false };
  const [, b64, sig] = parts;
  if (!b64 || !sig || computeInviteIntegrityTag(b64) !== sig) {
    return { valid: false };
  }
  const bytes = base64UrlToBytes(b64);
  if (!bytes) return { valid: false };
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as PortableInvitePayload;
    if (!parsed || parsed.v !== 1 || !parsed.id || !parsed.r || !parsed.n || !parsed.x) {
      return { valid: false };
    }
    parsed.n = normalizePartnerDisplayName(parsed.tid, parsed.c || parsed.x, parsed.n) || parsed.n;
    if (parsed.exp && Date.now() > parsed.exp) {
      return { valid: false, expired: true, payload: parsed };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false };
  }
}

export function resolveInviteShareOrigin(overrideOrigin?: string): string {
  if (overrideOrigin && overrideOrigin.trim()) {
    try {
      const parsed = new URL(overrideOrigin.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid override
    }
  }
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(PUBLIC_INVITE_ORIGIN_KEY);
      if (saved && saved.trim()) {
        const parsed = new URL(saved.trim());
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.origin;
        }
      }
    } catch {
      // Ignore saved URL parse error
    }
    const host = window.location.hostname.toLowerCase();
    // Private AI Studio dev/preview URLs return 403 for guardians/teachers; default to public Vercel portal
    if (
      host.endsWith('.run.app') ||
      host.includes('aistudio.google') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    ) {
      return DEFAULT_PUBLIC_PORTAL_URL;
    }
    return window.location.origin;
  }
  return DEFAULT_PUBLIC_PORTAL_URL;
}

export function saveInviteShareOrigin(originUrl: string): string {
  const clean = resolveInviteShareOrigin(originUrl);
  try {
    localStorage.setItem(PUBLIC_INVITE_ORIGIN_KEY, clean);
  } catch {
    // Ignore storage error
  }
  return clean;
}

export function normalizeSignupInviteDisplay(inv: SignupInvite): SignupInvite {
  const nextName = normalizePartnerDisplayName(
    inv.targetAccountId,
    inv.accountCode || inv.indexNo,
    inv.registeredNameBn
  );
  if (nextName && nextName !== inv.registeredNameBn) {
    return { ...inv, registeredNameBn: nextName };
  }
  return inv;
}

export function getLocalSignupInvites(): SignupInvite[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_INVITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeSignupInviteDisplay) : [];
  } catch {
    return [];
  }
}

export function saveLocalSignupInvites(list: SignupInvite[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      LOCAL_INVITES_STORAGE_KEY,
      JSON.stringify(list.map(normalizeSignupInviteDisplay).slice(0, 300))
    );
  } catch {
    // Ignore storage error
  }
}

export function upsertLocalSignupInvite(inv: SignupInvite): SignupInvite[] {
  const normalized = normalizeSignupInviteDisplay(inv);
  const existing = getLocalSignupInvites().filter(
    (i) => i.id !== normalized.id && i.token !== normalized.token
  );
  const next = [normalized, ...existing].slice(0, 300);
  saveLocalSignupInvites(next);
  return next;
}

export function revokeLocalSignupInvite(inviteId: string): SignupInvite[] {
  const next = getLocalSignupInvites().map((inv) =>
    inv.id === inviteId ? { ...inv, status: 'revoked' as const } : inv
  );
  saveLocalSignupInvites(next);
  return next;
}

export function hashLocalInvitePassword(pass: string): string {
  return computeInviteIntegrityTag(pass.trim(), 'dlikon-invite-pass-v1');
}

export function markLocalInviteUsed(token: string, rawPassword: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(LOCAL_USED_INVITES_KEY);
    const map: Record<string, { usedAt: string; passHash: string }> = raw ? JSON.parse(raw) : {};
    map[token] = {
      usedAt: new Date().toISOString(),
      passHash: hashLocalInvitePassword(rawPassword),
    };
    localStorage.setItem(LOCAL_USED_INVITES_KEY, JSON.stringify(map));

    const existingList = getLocalSignupInvites();
    if (existingList.some((i) => i.token === token)) {
      saveLocalSignupInvites(
        existingList.map((i) =>
          i.token === token ? { ...i, status: 'used' as const, usedAt: map[token].usedAt } : i
        )
      );
    }
  } catch {
    // Ignore storage error
  }
}

export function getLocalUsedInviteInfo(token: string): { usedAt: string; passHash: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_USED_INVITES_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    const entry = map?.[token];
    return entry && typeof entry.usedAt === 'string' ? entry : null;
  } catch {
    return null;
  }
}

export function mergeSignupInviteLists(...lists: SignupInvite[][]): SignupInvite[] {
  const byId = new Map<string, SignupInvite>();
  const rankStatus = (st?: string) => (st === 'revoked' ? 3 : st === 'used' ? 2 : 1);
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const rawItem of list) {
      if (!rawItem?.id) continue;
      const item = normalizeSignupInviteDisplay(rawItem);
      const prev = byId.get(item.id);
      if (!prev) {
        byId.set(item.id, item);
        continue;
      }
      const useIncomingStatus = rankStatus(item.status) >= rankStatus(prev.status);
      byId.set(item.id, normalizeSignupInviteDisplay({
        ...prev,
        ...item,
        status: useIncomingStatus ? item.status : prev.status,
        usedAt: item.usedAt || prev.usedAt,
      }));
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

export function extractInvitesFromRawText(rawText: string): SignupInvite[] {
  if (!rawText || typeof rawText !== 'string') return [];
  const matches = rawText.match(/dlv1\.[A-Za-z0-9_-]+\.[0-9a-fA-F]{16}/g) || [];
  const seenTokens = new Set<string>();
  const results: SignupInvite[] = [];

  for (const rawTok of matches) {
    const token = rawTok.trim();
    if (!token || seenTokens.has(token)) continue;
    seenTokens.add(token);

    const decoded = decodePortableInviteToken(token);
    const payload = decoded.payload;
    if (!payload) continue;

    const usedInfo = getLocalUsedInviteInfo(token);
    results.push(normalizeSignupInviteDisplay({
      id: payload.id,
      token,
      role: payload.r,
      targetAccountId: payload.tid,
      registeredNameBn: payload.n,
      ...(payload.d ? { designationBn: payload.d } : {}),
      indexNo: payload.x,
      accountCode: payload.c || payload.x,
      ...(payload.ci ? { classId: payload.ci } : {}),
      ...(payload.cn ? { classNameBn: payload.cn } : {}),
      ...(typeof payload.rl === 'number' ? { roll: payload.rl } : {}),
      status: usedInfo ? 'used' : 'pending',
      createdAt: payload.iat ? new Date(payload.iat).toISOString() : new Date().toISOString(),
      expiresAt: payload.exp
        ? new Date(payload.exp).toISOString()
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      ...(usedInfo ? { usedAt: usedInfo.usedAt } : {}),
      createdByName: 'পুনরুদ্ধারকৃত লিংক',
    }));
  }

  return results;
}

const REFERRAL_TELEMETRY_KEY = 'dlikon_referral_activation_v1';

export interface ReferralActivationTelemetry {
  inviteId: string;
  accountId: string;
  role: PortalRole;
  portalCode: string;
  registeredNameBn: string;
  activatedAt: string;
}

export function saveReferralActivationTelemetry(entry: ReferralActivationTelemetry): void {
  if (typeof window === 'undefined' || !entry?.accountId) return;
  try {
    const normalizedEntry: ReferralActivationTelemetry = {
      ...entry,
      registeredNameBn:
        normalizePartnerDisplayName(entry.accountId, entry.portalCode, entry.registeredNameBn) ||
        entry.registeredNameBn,
    };
    const raw = localStorage.getItem(REFERRAL_TELEMETRY_KEY);
    const map: Record<string, ReferralActivationTelemetry> = raw ? JSON.parse(raw) : {};
    map[normalizedEntry.accountId] = normalizedEntry;
    if (normalizedEntry.portalCode) {
      map[normalizedEntry.portalCode.toUpperCase()] = normalizedEntry;
    }
    localStorage.setItem(REFERRAL_TELEMETRY_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

export function getReferralActivationTelemetry(
  accountId?: string,
  portalCode?: string
): ReferralActivationTelemetry | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(REFERRAL_TELEMETRY_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, ReferralActivationTelemetry>;
    const found =
      (accountId && map?.[accountId]) ||
      (portalCode && map?.[portalCode.toUpperCase()]) ||
      null;
    if (!found) return null;
    return {
      ...found,
      registeredNameBn:
        normalizePartnerDisplayName(found.accountId, found.portalCode, found.registeredNameBn) ||
        found.registeredNameBn,
    };
  } catch {
    return null;
  }
}

export function detectDevicePlatform(): 'Android' | 'iOS' | 'Desktop' {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'iOS';
  if (/android/.test(ua)) return 'Android';
  return 'Desktop';
}

export function isPwaStandaloneInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      (window as unknown as { __dlikonPwaInstalled?: boolean }).__dlikonPwaInstalled ||
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

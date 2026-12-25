import { LinkedChildSummary } from '../types';

export const EXTRA_LINKED_CHILDREN_STORAGE_KEY = 'dlikon_device_extra_children_v1';

type ExtraLinkedChildrenStore = Record<string, LinkedChildSummary[]>;

function readStore(): ExtraLinkedChildrenStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(EXTRA_LINKED_CHILDREN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as ExtraLinkedChildrenStore;
  } catch {
    return {};
  }
}

function writeStore(store: ExtraLinkedChildrenStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EXTRA_LINKED_CHILDREN_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage write quota errors
  }
}

function sanitizeChildSummary(raw: Partial<LinkedChildSummary> | null | undefined): LinkedChildSummary | null {
  if (!raw || typeof raw.studentId !== 'string') return null;
  const studentId = raw.studentId.trim();
  if (!studentId) return null;
  return {
    studentId,
    nameBn: String(raw.nameBn || 'শিক্ষার্থী').trim(),
    classId: String(raw.classId || '').trim(),
    classNameBn: String(raw.classNameBn || raw.classId || '').trim(),
    roll: Number.isFinite(Number(raw.roll)) ? Number(raw.roll) : 0,
    portalCode: String(raw.portalCode || '').trim(),
  };
}

export function loadExtraLinkedChildren(primaryAccountId?: string | null): LinkedChildSummary[] {
  const key = String(primaryAccountId || '').trim();
  if (!key) return [];
  const store = readStore();
  const list = store[key];
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: LinkedChildSummary[] = [];
  for (const item of list) {
    const clean = sanitizeChildSummary(item);
    if (!clean || seen.has(clean.studentId)) continue;
    seen.add(clean.studentId);
    out.push(clean);
  }
  return out;
}

export function addExtraLinkedChild(
  primaryAccountId: string,
  child: LinkedChildSummary
): LinkedChildSummary[] {
  const key = String(primaryAccountId || '').trim();
  const clean = sanitizeChildSummary(child);
  if (!key || !clean) return [];
  const store = readStore();
  const current = loadExtraLinkedChildren(key).filter((c) => c.studentId !== clean.studentId);
  const next = [...current, clean];
  store[key] = next;
  writeStore(store);
  return next;
}

export function removeExtraLinkedChild(
  primaryAccountId: string,
  studentId: string
): LinkedChildSummary[] {
  const key = String(primaryAccountId || '').trim();
  const targetId = String(studentId || '').trim();
  if (!key || !targetId) return loadExtraLinkedChildren(key);
  const store = readStore();
  const next = loadExtraLinkedChildren(key).filter((c) => c.studentId !== targetId);
  if (next.length > 0) {
    store[key] = next;
  } else {
    delete store[key];
  }
  writeStore(store);
  return next;
}

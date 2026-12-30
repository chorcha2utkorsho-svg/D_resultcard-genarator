import { Student } from '../types';
import { idbGet, idbSet } from './indexedDbStorage';

const OUTBOX_LS_KEY = 'dlikon_student_mutation_outbox_v1';
const OUTBOX_IDB_KEY = 'dlikon_student_mutation_outbox_idb_v1';
const TOMBSTONE_LS_KEY = 'dlikon_student_tombstones_v1';

export interface StudentOutboxEntry {
  student: Student;
  updatedAt: string;
  updatedAtMs: number;
  isNew?: boolean;
  cloudConfirmed: boolean;
  serverConfirmed: boolean;
  explicitPhotoClear?: Record<string, boolean>;
  explicitDreamGalleryClear?: boolean;
}

export interface StudentTombstoneEntry {
  id: string;
  deletedAt: string;
  deletedAtMs: number;
  cloudConfirmed: boolean;
  serverConfirmed: boolean;
}

type OutboxMap = Record<string, StudentOutboxEntry>;
type TombstoneMap = Record<string, StudentTombstoneEntry>;

let cachedOutbox: OutboxMap | null = null;
let cachedTombstones: TombstoneMap | null = null;
let outboxIdbHydrated = false;

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeStudentMutationStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function stripHeavyPhotosForLs(student: Student): Student {
  const cap = 4000;
  return {
    ...student,
    ...(typeof student.avatarUrl === 'string' && student.avatarUrl.length > cap ? { avatarUrl: '' } : {}),
    ...(typeof student.fatherAvatarUrl === 'string' && student.fatherAvatarUrl.length > cap
      ? { fatherAvatarUrl: '' }
      : {}),
    ...(typeof student.motherAvatarUrl === 'string' && student.motherAvatarUrl.length > cap
      ? { motherAvatarUrl: '' }
      : {}),
    ...(typeof student.parentsCoupleAvatarUrl === 'string' && student.parentsCoupleAvatarUrl.length > cap
      ? { parentsCoupleAvatarUrl: '' }
      : {}),
    ...(Array.isArray(student.dreamGallery) ? { dreamGallery: undefined } : {}),
  };
}

function readOutboxSync(): OutboxMap {
  if (cachedOutbox) return cachedOutbox;
  const map: OutboxMap = {};
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(OUTBOX_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed as OutboxMap)) {
            if (v && v.student && v.student.id) {
              map[k] = v;
            }
          }
        }
      }
    } catch {
      // Fallback to empty map
    }
  }
  cachedOutbox = map;
  return map;
}

function persistOutbox(map: OutboxMap): void {
  cachedOutbox = map;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OUTBOX_LS_KEY, JSON.stringify(map));
    } catch {
      // QuotaExceededError: store lightweight metadata in localStorage while full snapshot goes to IndexedDB
      try {
        const light: OutboxMap = {};
        for (const [k, entry] of Object.entries(map)) {
          light[k] = {
            ...entry,
            student: stripHeavyPhotosForLs(entry.student),
          };
        }
        window.localStorage.setItem(OUTBOX_LS_KEY, JSON.stringify(light));
      } catch {
        // Ignore if localStorage completely unavailable
      }
    }
  }
  void idbSet(OUTBOX_IDB_KEY, map);
  notifyListeners();
}

export async function hydrateStudentOutboxFromIdb(): Promise<void> {
  if (outboxIdbHydrated) return;
  outboxIdbHydrated = true;
  try {
    const idbData = await idbGet<OutboxMap>(OUTBOX_IDB_KEY);
    if (!idbData || typeof idbData !== 'object') return;
    const current = { ...readOutboxSync() };
    let changed = false;
    for (const [id, entry] of Object.entries(idbData)) {
      if (!entry?.student?.id) continue;
      const ex = current[id];
      if (!ex || (entry.updatedAtMs || 0) > (ex.updatedAtMs || 0)) {
        current[id] = entry;
        changed = true;
      } else if (ex && entry.updatedAtMs === ex.updatedAtMs) {
        // Restore heavy photos if localStorage version had them stripped
        current[id] = {
          ...ex,
          student: {
            ...entry.student,
            ...ex.student,
            avatarUrl: ex.student.avatarUrl || entry.student.avatarUrl || '',
            fatherAvatarUrl: ex.student.fatherAvatarUrl || entry.student.fatherAvatarUrl || '',
            motherAvatarUrl: ex.student.motherAvatarUrl || entry.student.motherAvatarUrl || '',
            parentsCoupleAvatarUrl:
              ex.student.parentsCoupleAvatarUrl || entry.student.parentsCoupleAvatarUrl || '',
            dreamGallery:
              Array.isArray(ex.student.dreamGallery) && ex.student.dreamGallery.length > 0
                ? ex.student.dreamGallery
                : entry.student.dreamGallery,
          },
        };
      }
    }
    if (changed) {
      cachedOutbox = current;
      notifyListeners();
    }
  } catch {
    // Non-fatal
  }
}

function readTombstonesSync(): TombstoneMap {
  if (cachedTombstones) return cachedTombstones;
  const map: TombstoneMap = {};
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(TOMBSTONE_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const now = Date.now();
          // Keep tombstones for 180 days so deleted students never resurrect from old backups or phones
          const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
          for (const [id, entry] of Object.entries(parsed as TombstoneMap)) {
            if (entry && entry.id && now - (entry.deletedAtMs || 0) < MAX_AGE_MS) {
              map[id] = entry;
            }
          }
        }
      }
    } catch {
      // Ignore parse errors
    }
  }
  cachedTombstones = map;
  return map;
}

function persistTombstones(map: TombstoneMap): void {
  cachedTombstones = map;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TOMBSTONE_LS_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  }
  notifyListeners();
}

export function getStudentMetaTimestampMs(s: Partial<Student> | null | undefined): number {
  if (!s) return 0;
  const metaMs = s.metaUpdatedAt ? Date.parse(s.metaUpdatedAt) : 0;
  if (Number.isFinite(metaMs) && metaMs > 0) return metaMs;
  const photoMs = s.photoUpdatedAt ? Date.parse(s.photoUpdatedAt) : 0;
  if (Number.isFinite(photoMs) && photoMs > 0) return photoMs;
  return 0;
}

export function recordStudentUpsertOutbox(
  students: Student | Student[],
  options?: {
    isNew?: boolean;
    cloudConfirmed?: boolean;
    serverConfirmed?: boolean;
    explicitPhotoClear?: Record<string, boolean>;
    explicitDreamGalleryClear?: boolean;
  }
): void {
  const list = Array.isArray(students) ? students : [students];
  if (list.length === 0) return;

  const map = { ...readOutboxSync() };
  const tombstones = { ...readTombstonesSync() };
  let tombstonesChanged = false;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  for (const s of list) {
    if (!s || !s.id) continue;
    if (tombstones[s.id]) {
      delete tombstones[s.id];
      tombstonesChanged = true;
    }
    const existing = map[s.id];
    const stampedIso = s.metaUpdatedAt || nowIso;
    const stampedMs = Date.parse(stampedIso) || nowMs;
    map[s.id] = {
      student: { ...s, metaUpdatedAt: stampedIso },
      updatedAt: stampedIso,
      updatedAtMs: Math.max(stampedMs, nowMs),
      isNew: Boolean(options?.isNew || existing?.isNew),
      cloudConfirmed: Boolean(options?.cloudConfirmed),
      serverConfirmed: Boolean(options?.serverConfirmed),
      ...(options?.explicitPhotoClear
        ? { explicitPhotoClear: { ...(existing?.explicitPhotoClear || {}), ...options.explicitPhotoClear } }
        : existing?.explicitPhotoClear
        ? { explicitPhotoClear: existing.explicitPhotoClear }
        : {}),
      ...(options?.explicitDreamGalleryClear
        ? { explicitDreamGalleryClear: true }
        : existing?.explicitDreamGalleryClear
        ? { explicitDreamGalleryClear: true }
        : {}),
    };
  }

  if (tombstonesChanged) {
    persistTombstones(tombstones);
  }
  persistOutbox(map);
}

export function markStudentOutboxConfirmed(
  ids: string | string[],
  target: 'cloud' | 'server' | 'both',
  options?: { removeWhenCloudConfirmed?: boolean }
): void {
  const list = Array.isArray(ids) ? ids : [ids];
  if (list.length === 0) return;
  const map = { ...readOutboxSync() };
  let changed = false;

  for (const id of list) {
    const entry = map[id];
    if (!entry) continue;
    changed = true;
    const nextCloud = target === 'cloud' || target === 'both' ? true : entry.cloudConfirmed;
    const nextServer = target === 'server' || target === 'both' ? true : entry.serverConfirmed;

    if (nextCloud && nextServer) {
      delete map[id];
    } else if (options?.removeWhenCloudConfirmed && nextCloud) {
      // Static host (e.g., Vercel) has no Express server, so cloud confirmation is authoritative
      delete map[id];
    } else {
      map[id] = {
        ...entry,
        cloudConfirmed: nextCloud,
        serverConfirmed: nextServer,
      };
    }
  }

  if (changed) {
    persistOutbox(map);
  }
}

export function recordStudentDeleteTombstones(ids: string | string[]): void {
  const list = Array.isArray(ids) ? ids : [ids];
  if (list.length === 0) return;
  const tombstones = { ...readTombstonesSync() };
  const outbox = { ...readOutboxSync() };
  let outboxChanged = false;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  for (const id of list) {
    if (!id) continue;
    tombstones[id] = {
      id,
      deletedAt: nowIso,
      deletedAtMs: nowMs,
      cloudConfirmed: false,
      serverConfirmed: false,
    };
    if (outbox[id]) {
      delete outbox[id];
      outboxChanged = true;
    }
  }

  if (outboxChanged) persistOutbox(outbox);
  persistTombstones(tombstones);
}

export function markStudentTombstoneConfirmed(
  ids: string | string[],
  target: 'cloud' | 'server' | 'both',
  options?: { removeWhenCloudConfirmed?: boolean }
): void {
  const list = Array.isArray(ids) ? ids : [ids];
  if (list.length === 0) return;
  const map = { ...readTombstonesSync() };
  let changed = false;

  for (const id of list) {
    const entry = map[id];
    if (!entry) continue;
    changed = true;
    const nextCloud = target === 'cloud' || target === 'both' ? true : entry.cloudConfirmed;
    const nextServer = target === 'server' || target === 'both' ? true : entry.serverConfirmed;
    map[id] = {
      ...entry,
      cloudConfirmed: nextCloud,
      serverConfirmed: nextServer,
    };
    // Keep confirmed tombstones briefly for anti-resurrection; only prune after MAX_AGE_MS
    if (options?.removeWhenCloudConfirmed && nextCloud) {
      map[id].serverConfirmed = true;
    }
  }

  if (changed) persistTombstones(map);
}

export function isStudentTombstoned(id?: string): boolean {
  if (!id) return false;
  return Boolean(readTombstonesSync()[id]);
}

export function getStudentOutboxEntry(id?: string): StudentOutboxEntry | undefined {
  if (!id) return undefined;
  return readOutboxSync()[id];
}

export function getPendingStudentOutboxEntries(): StudentOutboxEntry[] {
  return Object.values(readOutboxSync()).filter((e) => e?.student?.id && (!e.cloudConfirmed || !e.serverConfirmed));
}

export function getPendingStudentTombstones(): StudentTombstoneEntry[] {
  return Object.values(readTombstonesSync()).filter((e) => e?.id && !e.cloudConfirmed);
}

export function getPendingStudentMutationCount(): number {
  const outboxCount = Object.values(readOutboxSync()).filter((e) => e?.student?.id && !e.cloudConfirmed).length;
  const tombstoneCount = Object.values(readTombstonesSync()).filter((e) => e?.id && !e.cloudConfirmed).length;
  return outboxCount + tombstoneCount;
}

export function getServerPendingStudentOutboxEntries(): StudentOutboxEntry[] {
  return Object.values(readOutboxSync()).filter((e) => e?.student?.id && !e.serverConfirmed);
}

export function getCloudPendingStudentOutboxEntries(): StudentOutboxEntry[] {
  return Object.values(readOutboxSync()).filter((e) => e?.student?.id && !e.cloudConfirmed);
}

export function isValidStudentImgRef(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('blob:')
  );
}

export const STUDENT_META_FIELDS: ReadonlyArray<keyof Student> = [
  'nameBn',
  'nameEn',
  'classId',
  'section',
  'academicYear',
  'dob',
  'birthRegNo',
  'gender',
  'bloodGroup',
  'religion',
  'fatherNameBn',
  'fatherNameEn',
  'fatherName',
  'fatherDob',
  'fatherBirthRegNo',
  'fatherNid',
  'fatherPhone',
  'fatherOccupation',
  'motherNameBn',
  'motherNameEn',
  'motherName',
  'motherDob',
  'motherBirthRegNo',
  'motherNid',
  'motherPhone',
  'motherOccupation',
  'familyNameBn',
  'houseNameBn',
  'paraNameBn',
  'villageNameBn',
  'wardNoBn',
  'unionNameBn',
  'upazilaNameBn',
  'districtNameBn',
  'guardianName',
  'guardianRelation',
  'guardianPhone',
  'guardianNid',
  'emergencyPhone',
  'guardianPin',
  'presentAddress',
  'permanentAddress',
  'portalUserId',
  'indexNo',
  'securityQrCode',
  'idCardIssuedYear',
  'idCardValidUntil',
];

/**
 * Timestamp-safe student merger that NEVER silently reverts fresh local edits back to stale remote data.
 * - If local has an unconfirmed outbox mutation newer than or equal to remote, local wins completely.
 * - Otherwise, the record with the strictly newer `metaUpdatedAt` (falling back to `photoUpdatedAt`) wins
 *   for populated metadata fields, while filling missing fields from the other side.
 */
export function mergeStudentMetadataByTimestamp(
  localStd: Student,
  remoteStd: Partial<Student>,
  options?: {
    outboxEntry?: StudentOutboxEntry;
    preferRemoteWhenTied?: boolean;
  }
): { merged: Student; changed: boolean } {
  const outboxEntry = options?.outboxEntry;
  const localMetaMs = Math.max(
    getStudentMetaTimestampMs(localStd),
    outboxEntry?.updatedAtMs || 0
  );
  const remoteMetaMs = getStudentMetaTimestampMs(remoteStd);

  const localIsDirty = Boolean(outboxEntry && (!outboxEntry.cloudConfirmed || !outboxEntry.serverConfirmed));
  const remoteIsStrictlyNewer = remoteMetaMs > localMetaMs && remoteMetaMs > 0;
  const localIsStrictlyNewer = localMetaMs > remoteMetaMs && localMetaMs > 0;

  // Determine whether remote metadata is allowed to overwrite populated local metadata
  const allowRemoteMetaOverwrite =
    remoteIsStrictlyNewer ||
    (!localIsDirty && !localIsStrictlyNewer && Boolean(options?.preferRemoteWhenTied) && remoteMetaMs === localMetaMs);

  const next: Record<string, any> = { ...localStd };
  let changed = false;

  const setIfChanged = (key: string, value: any) => {
    const prevVal = (localStd as Record<string, any>)[key];
    if (value !== prevVal) {
      next[key] = value;
      changed = true;
    }
  };

  // Roll number (numeric)
  if (typeof remoteStd.roll === 'number' && Number.isFinite(remoteStd.roll) && remoteStd.roll > 0) {
    if (!localStd.roll || allowRemoteMetaOverwrite) {
      setIfChanged('roll', remoteStd.roll);
    }
  }

  // Unlock epoch (monotonically increasing)
  if (typeof remoteStd.unlockEpoch === 'number' && remoteStd.unlockEpoch > (Number(localStd.unlockEpoch) || 0)) {
    setIfChanged('unlockEpoch', remoteStd.unlockEpoch);
  }

  // Guardian UIDs
  if (typeof remoteStd.guardianUid === 'string' && remoteStd.guardianUid.trim() && !localStd.guardianUid) {
    setIfChanged('guardianUid', remoteStd.guardianUid.trim());
  }
  if (Array.isArray(remoteStd.guardianUids) && remoteStd.guardianUids.length > 0) {
    const mergedUids = Array.from(
      new Set([...(localStd.guardianUids || []), ...remoteStd.guardianUids].filter((u) => typeof u === 'string' && u.trim()))
    ).slice(0, 10);
    if (mergedUids.length !== (localStd.guardianUids || []).length) {
      setIfChanged('guardianUids', mergedUids);
    }
  }

  // String metadata fields from attendance register
  for (const field of STUDENT_META_FIELDS) {
    const rRaw = (remoteStd as Record<string, any>)[field];
    const lRaw = (localStd as Record<string, any>)[field];
    if (typeof rRaw !== 'string') continue;
    const rTrim = rRaw.trim();
    const lTrim = typeof lRaw === 'string' ? lRaw.trim() : '';

    if (!lTrim && rTrim) {
      setIfChanged(field, rRaw);
    } else if (allowRemoteMetaOverwrite && rTrim && rRaw !== lRaw) {
      setIfChanged(field, rRaw);
    }
  }

  // Retired QR codes union
  if (Array.isArray(remoteStd.retiredSecurityQrCodes) && remoteStd.retiredSecurityQrCodes.length > 0) {
    const union = Array.from(
      new Set([...(localStd.retiredSecurityQrCodes || []), ...remoteStd.retiredSecurityQrCodes])
    );
    if (union.length !== (localStd.retiredSecurityQrCodes || []).length) {
      setIfChanged('retiredSecurityQrCodes', union);
    }
  }

  // Dream gallery (preserve non-empty unless explicitly cleared locally)
  const localClearedDream = Boolean(localIsDirty && outboxEntry?.explicitDreamGalleryClear);
  if (
    !localClearedDream &&
    Array.isArray(remoteStd.dreamGallery) &&
    remoteStd.dreamGallery.length > 0 &&
    (!Array.isArray(localStd.dreamGallery) || localStd.dreamGallery.length === 0 || remoteIsStrictlyNewer)
  ) {
    const prevSig = (localStd.dreamGallery || []).map((p) => p.id).join('|');
    const nextSig = remoteStd.dreamGallery.map((p) => p.id).join('|');
    if (prevSig !== nextSig) {
      setIfChanged('dreamGallery', remoteStd.dreamGallery);
    }
  }

  // Personal portfolio sub-objects (compare their own updatedAt and content)
  for (const objKey of ['futurePlan', 'monerBari', 'timeManagement', 'academicRoadmap'] as const) {
    const rObj = (remoteStd as Record<string, any>)[objKey];
    const lObj = (localStd as Record<string, any>)[objKey];
    if (rObj && !lObj) {
      setIfChanged(objKey, rObj);
    } else if (rObj && lObj) {
      const rMs = Date.parse(rObj.updatedAt || '') || 0;
      const lMs = Date.parse(lObj.updatedAt || '') || 0;
      if (rMs > lMs && JSON.stringify(lObj) !== JSON.stringify(rObj)) {
        setIfChanged(objKey, rObj);
      }
    }
  }
  if (
    Array.isArray(remoteStd.achievements) &&
    remoteStd.achievements.length > 0 &&
    (!Array.isArray(localStd.achievements) || remoteStd.achievements.length > localStd.achievements.length || remoteIsStrictlyNewer) &&
    JSON.stringify(localStd.achievements || []) !== JSON.stringify(remoteStd.achievements)
  ) {
    setIfChanged('achievements', remoteStd.achievements);
  }

  // Photo fields (use photoUpdatedAt independently, respecting explicit clears)
  const localPhotoMs = localStd.photoUpdatedAt ? Date.parse(localStd.photoUpdatedAt) || 0 : 0;
  const remotePhotoMs = remoteStd.photoUpdatedAt ? Date.parse(remoteStd.photoUpdatedAt) || 0 : 0;

  for (const pField of ['avatarUrl', 'fatherAvatarUrl', 'motherAvatarUrl', 'parentsCoupleAvatarUrl'] as const) {
    const lVal = isValidStudentImgRef(localStd[pField]) ? localStd[pField]!.trim() : '';
    const rVal = isValidStudentImgRef(remoteStd[pField]) ? remoteStd[pField]!.trim() : '';
    const wasExplicitClear = Boolean(outboxEntry?.explicitPhotoClear?.[pField] && localPhotoMs >= remotePhotoMs);

    if (wasExplicitClear) {
      if (localStd[pField]) setIfChanged(pField, '');
      continue;
    }
    if (!lVal && rVal) {
      setIfChanged(pField, rVal);
    } else if (rVal && remotePhotoMs > localPhotoMs && rVal !== lVal) {
      setIfChanged(pField, rVal);
    }
  }

  // Keep latest timestamps
  if (remotePhotoMs > localPhotoMs && remoteStd.photoUpdatedAt) {
    setIfChanged('photoUpdatedAt', remoteStd.photoUpdatedAt);
  }
  if (remoteMetaMs > localMetaMs && remoteStd.metaUpdatedAt) {
    setIfChanged('metaUpdatedAt', remoteStd.metaUpdatedAt);
  } else if (!localStd.metaUpdatedAt && remoteStd.metaUpdatedAt) {
    setIfChanged('metaUpdatedAt', remoteStd.metaUpdatedAt);
  }

  return { merged: changed ? (next as Student) : localStd, changed };
}

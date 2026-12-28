import { DailyAttendanceRecord, Student, StudentExamRecord, StudentFinalMeritSlip } from '../types';

export interface DedupeOptions {
  examRecords?: Record<string, StudentExamRecord>;
  finalMeritSlips?: Record<string, StudentFinalMeritSlip>;
  attendanceRecords?: Record<string, DailyAttendanceRecord>;
}

export interface DedupeResult {
  deduped: Student[];
  removedIds: string[];
  aliasMap: Record<string, string>;
}

function isValidImgRef(val?: string): boolean {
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

/**
 * Normalizes Bengali text for safe exact-identity comparison without losing
 * distinctions between different students' names.
 */
export function normalizeStudentNameKey(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u09AF\u09BC/g, '\u09DF') // য + nukta -> য়
    .replace(/\u09A1\u09BC/g, '\u09DC') // ড + nukta -> ড়
    .replace(/\u09A2\u09BC/g, '\u09DD') // ঢ + nukta -> ঢ়
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeSectionKey(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Returns a stable identity key for a student based on classId, section, roll, and name.
 * Returns empty string if required fields are missing so incomplete records are never merged.
 */
export function buildStudentIdentityKey(s: Partial<Student> | null | undefined): string {
  if (!s) return '';
  const classId = typeof s.classId === 'string' ? s.classId.trim().toLowerCase() : '';
  const roll = Number(s.roll);
  const nameKey = normalizeStudentNameKey(s.nameBn);
  if (!classId || !Number.isFinite(roll) || roll <= 0 || !nameKey) return '';
  const sectionKey = normalizeSectionKey(s.section);
  return `${classId}|${sectionKey}|${roll}|${nameKey}`;
}

/**
 * Merges missing photos and metadata from a duplicate/cloud record into the canonical student
 * without overwriting valid values already present on the canonical student (unless photo is newer).
 */
export function mergeStudentRecordsPreserveWinner(
  winner: Student,
  loser: Partial<Student>,
  options?: { preferLoserMeta?: boolean }
): Student {
  const preferLoserMeta = Boolean(options?.preferLoserMeta);
  const winnerTime = new Date(winner.photoUpdatedAt || 0).getTime() || 0;
  const loserTime = new Date(loser.photoUpdatedAt || 0).getTime() || 0;
  const winnerMetaTime = Math.max(new Date(winner.metaUpdatedAt || 0).getTime() || 0, winnerTime);
  const loserMetaTime = Math.max(new Date(loser.metaUpdatedAt || 0).getTime() || 0, loserTime);

  const pickPhoto = (wVal?: string, lVal?: string): string => {
    const wValid = isValidImgRef(wVal) ? wVal!.trim() : '';
    const lValid = isValidImgRef(lVal) ? lVal!.trim() : '';
    if (!wValid && lValid) return lValid;
    if (lValid && loserTime > winnerTime) return lValid;
    return wValid || '';
  };

  const pickStr = (wVal?: string, lVal?: string): string | undefined => {
    const wStr = typeof wVal === 'string' ? wVal.trim() : '';
    const lStr = typeof lVal === 'string' ? lVal.trim() : '';
    if (!lStr) return wVal;
    if (!wStr) return lVal;
    if (preferLoserMeta && loserMetaTime >= winnerMetaTime) return lVal;
    if (loserMetaTime > winnerMetaTime) return lVal;
    return wVal;
  };

  const nextAvatar = pickPhoto(winner.avatarUrl, loser.avatarUrl);
  const nextFather = pickPhoto(winner.fatherAvatarUrl, loser.fatherAvatarUrl);
  const nextMother = pickPhoto(winner.motherAvatarUrl, loser.motherAvatarUrl);
  const nextCouple = pickPhoto(winner.parentsCoupleAvatarUrl, loser.parentsCoupleAvatarUrl);

  const nextUnlockEpoch =
    typeof loser.unlockEpoch === 'number' && loser.unlockEpoch > (Number(winner.unlockEpoch) || 0)
      ? loser.unlockEpoch
      : winner.unlockEpoch;

  const merged: Student = {
    ...winner,
    ...(nextAvatar ? { avatarUrl: nextAvatar } : winner.avatarUrl ? { avatarUrl: winner.avatarUrl } : {}),
    ...(nextFather ? { fatherAvatarUrl: nextFather } : winner.fatherAvatarUrl ? { fatherAvatarUrl: winner.fatherAvatarUrl } : {}),
    ...(nextMother ? { motherAvatarUrl: nextMother } : winner.motherAvatarUrl ? { motherAvatarUrl: winner.motherAvatarUrl } : {}),
    ...(nextCouple
      ? { parentsCoupleAvatarUrl: nextCouple }
      : winner.parentsCoupleAvatarUrl
      ? { parentsCoupleAvatarUrl: winner.parentsCoupleAvatarUrl }
      : {}),
    ...(pickStr(winner.nameEn, loser.nameEn) !== undefined ? { nameEn: pickStr(winner.nameEn, loser.nameEn) } : {}),
    ...(pickStr(winner.dob, loser.dob) !== undefined ? { dob: pickStr(winner.dob, loser.dob) } : {}),
    ...(pickStr(winner.birthRegNo, loser.birthRegNo) !== undefined
      ? { birthRegNo: pickStr(winner.birthRegNo, loser.birthRegNo) }
      : {}),
    ...(pickStr(winner.fatherNameBn, loser.fatherNameBn) !== undefined
      ? { fatherNameBn: pickStr(winner.fatherNameBn, loser.fatherNameBn) }
      : {}),
    ...(pickStr(winner.motherNameBn, loser.motherNameBn) !== undefined
      ? { motherNameBn: pickStr(winner.motherNameBn, loser.motherNameBn) }
      : {}),
    ...(pickStr(winner.presentAddress, loser.presentAddress) !== undefined
      ? { presentAddress: pickStr(winner.presentAddress, loser.presentAddress) }
      : {}),
    ...(pickStr(winner.guardianName, loser.guardianName) !== undefined
      ? { guardianName: pickStr(winner.guardianName, loser.guardianName) }
      : {}),
    ...(pickStr(winner.guardianPhone, loser.guardianPhone) !== undefined
      ? { guardianPhone: pickStr(winner.guardianPhone, loser.guardianPhone) }
      : {}),
    ...(pickStr(winner.guardianPin, loser.guardianPin) !== undefined
      ? { guardianPin: pickStr(winner.guardianPin, loser.guardianPin) }
      : {}),
    ...(pickStr(winner.portalUserId, loser.portalUserId) !== undefined
      ? { portalUserId: pickStr(winner.portalUserId, loser.portalUserId) }
      : {}),
    ...(nextUnlockEpoch !== undefined ? { unlockEpoch: nextUnlockEpoch } : {}),
    ...(loserTime > winnerTime && loser.photoUpdatedAt
      ? { photoUpdatedAt: loser.photoUpdatedAt }
      : winner.photoUpdatedAt || loser.photoUpdatedAt
      ? { photoUpdatedAt: winner.photoUpdatedAt || loser.photoUpdatedAt }
      : {}),
  };

  return merged;
}

function countFilledMarkEntries(rec: StudentExamRecord): number {
  let count = 0;
  if (rec.marks && typeof rec.marks === 'object') {
    for (const m of Object.values(rec.marks)) {
      if (!m) continue;
      if (
        (m.examMarks !== undefined && m.examMarks !== null) ||
        (m.monthlyMarks20 !== undefined && m.monthlyMarks20 !== null) ||
        (m.totalMarks !== undefined && m.totalMarks !== null)
      ) {
        count++;
      }
    }
  }
  if (typeof rec.workingDays === 'number' && rec.workingDays > 0) count++;
  if (typeof rec.attendance === 'number' && rec.attendance > 0) count++;
  if (typeof rec.teacherRemarks === 'string' && rec.teacherRemarks.trim().length > 0) count++;
  return count;
}

/**
 * Deduplicates a student array by both exact `id` and student identity (`classId|section|roll|nameBn`),
 * always keeping the canonical record that holds the most exam marks, merit slips, attendance, and photos.
 * Missing photos and metadata from duplicate records are merged into the winning record before discarding duplicates.
 */
export function deduplicateStudentsList(
  students: Student[],
  options?: DedupeOptions
): DedupeResult {
  if (!Array.isArray(students) || students.length <= 1) {
    return { deduped: Array.isArray(students) ? students : [], removedIds: [], aliasMap: {} };
  }

  const filledMarksByStudent = new Map<string, number>();
  const examDocsByStudent = new Map<string, number>();
  if (options?.examRecords) {
    for (const rec of Object.values(options.examRecords)) {
      if (!rec || !rec.studentId) continue;
      examDocsByStudent.set(rec.studentId, (examDocsByStudent.get(rec.studentId) || 0) + 1);
      const filled = countFilledMarkEntries(rec);
      if (filled > 0) {
        filledMarksByStudent.set(rec.studentId, (filledMarksByStudent.get(rec.studentId) || 0) + filled);
      }
    }
  }

  const meritCountByStudent = new Map<string, number>();
  if (options?.finalMeritSlips) {
    for (const slip of Object.values(options.finalMeritSlips)) {
      if (!slip || !slip.studentId) continue;
      meritCountByStudent.set(slip.studentId, (meritCountByStudent.get(slip.studentId) || 0) + 1);
    }
  }

  const attCountByStudent = new Map<string, number>();
  if (options?.attendanceRecords) {
    for (const day of Object.values(options.attendanceRecords)) {
      if (!day?.records || typeof day.records !== 'object') continue;
      for (const sid of Object.keys(day.records)) {
        attCountByStudent.set(sid, (attCountByStudent.get(sid) || 0) + 1);
      }
    }
  }

  const scoreStudent = (s: Student): number => {
    let score = 0;
    score += (filledMarksByStudent.get(s.id) || 0) * 10000;
    score += (meritCountByStudent.get(s.id) || 0) * 1000;
    score += (examDocsByStudent.get(s.id) || 0) * 500;
    score += (attCountByStudent.get(s.id) || 0) * 200;
    if (isValidImgRef(s.avatarUrl)) score += 100;
    if (isValidImgRef(s.fatherAvatarUrl)) score += 20;
    if (isValidImgRef(s.motherAvatarUrl)) score += 20;
    if (isValidImgRef(s.parentsCoupleAvatarUrl)) score += 20;
    if (s.fatherNameBn?.trim()) score += 10;
    if (s.motherNameBn?.trim()) score += 10;
    if (s.guardianPhone?.trim()) score += 10;
    if (s.guardianName?.trim()) score += 10;
    if (s.presentAddress?.trim()) score += 10;
    if (s.portalUserId?.trim()) score += 10;
    if (s.guardianPin?.trim()) score += 10;
    if (s.dob?.trim()) score += 10;
    return score;
  };

  // Group indices by exact ID first, then identity key
  const groups: number[][] = [];
  const idToGroupIdx = new Map<string, number>();
  const keyToGroupIdx = new Map<string, number>();

  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    if (!s || !s.id) continue;
    const idKey = s.id;
    const identityKey = buildStudentIdentityKey(s);

    const existingById = idToGroupIdx.get(idKey);
    const existingByIdentity = identityKey ? keyToGroupIdx.get(identityKey) : undefined;

    if (existingById !== undefined) {
      groups[existingById].push(i);
      if (identityKey && existingByIdentity === undefined) {
        keyToGroupIdx.set(identityKey, existingById);
      }
    } else if (existingByIdentity !== undefined) {
      groups[existingByIdentity].push(i);
      idToGroupIdx.set(idKey, existingByIdentity);
    } else {
      const gIdx = groups.length;
      groups.push([i]);
      idToGroupIdx.set(idKey, gIdx);
      if (identityKey) keyToGroupIdx.set(identityKey, gIdx);
    }
  }

  const deduped: Student[] = [];
  const removedIds: string[] = [];
  const aliasMap: Record<string, string> = {};
  const removedIdSet = new Set<string>();

  for (const idxs of groups) {
    if (idxs.length === 1) {
      deduped.push(students[idxs[0]]);
      continue;
    }

    // Pick winner by highest score, then newest photoUpdatedAt, then earliest index
    let winnerPos = idxs[0];
    let winnerScore = scoreStudent(students[winnerPos]);
    let winnerPhotoMs = new Date(students[winnerPos].photoUpdatedAt || 0).getTime() || 0;

    for (let k = 1; k < idxs.length; k++) {
      const candPos = idxs[k];
      const cand = students[candPos];
      const candScore = scoreStudent(cand);
      const candPhotoMs = new Date(cand.photoUpdatedAt || 0).getTime() || 0;
      if (candScore > winnerScore || (candScore === winnerScore && candPhotoMs > winnerPhotoMs)) {
        winnerPos = candPos;
        winnerScore = candScore;
        winnerPhotoMs = candPhotoMs;
      }
    }

    let winner = students[winnerPos];
    for (const pos of idxs) {
      if (pos === winnerPos) continue;
      const loser = students[pos];
      winner = mergeStudentRecordsPreserveWinner(winner, loser);
      if (loser.id && loser.id !== winner.id && !removedIdSet.has(loser.id)) {
        removedIdSet.add(loser.id);
        removedIds.push(loser.id);
        aliasMap[loser.id] = winner.id;
      }
    }
    deduped.push(winner);
  }

  return { deduped, removedIds, aliasMap };
}

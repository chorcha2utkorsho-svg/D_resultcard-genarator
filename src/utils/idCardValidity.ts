import { Student } from '../types';
import { normalizeBengaliDigits, toBengaliNumber } from './bengali';

export const EXPIRED_ID_CARD_CONTACT_NOTICE_BN =
  'নতুন কার্ড নিতে এখুনি ডি-লিকন মডেল একাডেমীর অফিস কক্ষে যোগাযোগ করুন।';

export const DEFAULT_ID_CARD_VALID_UNTIL_ISO = '2027-12-31';
export const DEFAULT_ID_CARD_VALID_UNTIL_BN = '৩১ ডিসেম্বর ২০২৭';
export const DEFAULT_ID_CARD_VALID_UNTIL_COMPACT_BN = '৩১ ডিসে, ২০২৭';

const BENGALI_MONTHS_SHORT = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

const BENGALI_MONTHS_FULL = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

/**
 * Current local calendar date (YYYY-MM-DD) in Asia/Dhaka school timezone.
 */
export function getSchoolTodayIsoDate(referenceDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(referenceDate);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) {
      return `${y}-${m}-${d}`;
    }
  } catch {
    // Fallback below
  }
  const dhakaMs = referenceDate.getTime() + 6 * 60 * 60 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 10);
}

/**
 * Current school calendar year number in Asia/Dhaka (e.g. 2026).
 */
export function getSchoolCurrentYearNumber(referenceDate: Date = new Date()): number {
  const todayIso = getSchoolTodayIsoDate(referenceDate);
  const yr = parseInt(todayIso.slice(0, 4), 10);
  return Number.isFinite(yr) ? yr : new Date().getFullYear();
}

/**
 * Parses Bengali/English academic year text (e.g. '২০২৬', '2026', '২০২৬-২০২৭') -> 4-digit year.
 * For hyphenated session ranges like '2026-2027', uses the ending year (2027).
 */
export function parseAcademicYearNumber(yearText?: string | null): number | null {
  if (!yearText) return null;
  const ascii = normalizeBengaliDigits(String(yearText)).trim();
  const matches = ascii.match(/\b(20\d{2})\b/g);
  if (!matches || matches.length === 0) return null;
  const lastYear = parseInt(matches[matches.length - 1], 10);
  return Number.isFinite(lastYear) && lastYear >= 2000 && lastYear <= 2099 ? lastYear : null;
}

/**
 * Computes ISO expiry date (YYYY-12-31) for a given academic year or explicit ISO validUntil date.
 */
export function computeIdCardExpiryIso(
  academicYear?: string | null,
  explicitValidUntil?: string | null
): string {
  if (explicitValidUntil) {
    const clean = normalizeBengaliDigits(explicitValidUntil).trim();
    const match = clean.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match && match[1]) {
      return match[1];
    }
  }
  const yr = parseAcademicYearNumber(academicYear) ?? getSchoolCurrentYearNumber();
  return `${yr}-12-31`;
}

/**
 * Formats ISO date 'YYYY-MM-DD' into Bengali readable expiry string (e.g. '৩১ ডিসেম্বর, ২০২৬').
 */
export function formatIdCardExpiryDateBn(isoDate: string, compact = false): string {
  const clean = normalizeBengaliDigits(isoDate).trim();
  const parts = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!parts) return toBengaliNumber(isoDate);
  const year = parseInt(parts[1], 10);
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[2], 10) - 1));
  const day = parseInt(parts[3], 10);
  const monthName = compact ? BENGALI_MONTHS_SHORT[monthIdx] : BENGALI_MONTHS_FULL[monthIdx];
  return `${toBengaliNumber(day)} ${monthName}, ${toBengaliNumber(year)}`;
}

/**
 * Extracts explicit |EXP:YYYY-MM-DD metadata from a raw scanned QR payload (if present).
 */
export function extractQrExpiryIso(rawPayload?: string | null): string | null {
  if (!rawPayload) return null;
  const ascii = normalizeBengaliDigits(String(rawPayload)).trim();
  const match = ascii.match(/\|EXP:(\d{4}-\d{2}-\d{2})\b/i);
  if (match && match[1]) {
    return match[1];
  }
  const yearMatch = ascii.match(/\|YEAR:(\d{4})\b/i);
  if (yearMatch && yearMatch[1]) {
    return `${yearMatch[1]}-12-31`;
  }
  return null;
}

/**
 * Strips any |EXP:... metadata suffix from a QR payload to obtain the base token.
 */
export function stripQrExpirySuffix(rawPayload?: string | null): string {
  if (!rawPayload) return '';
  return String(rawPayload)
    .replace(/\|EXP:\d{4}-\d{2}-\d{2}\b/gi, '')
    .replace(/\|YEAR:\d{4}\b/gi, '')
    .trim();
}

/**
 * Returns the base security token for a student (without |EXP suffix).
 */
export function getStudentBaseSecurityToken(
  student: Pick<Student, 'id' | 'classId' | 'roll' | 'securityQrCode'>
): string {
  const cleanedStored = stripQrExpirySuffix(student.securityQrCode || '');
  if (cleanedStored) return cleanedStored;
  return `DLIKON-SEC-${(student.classId || 'CLS').toUpperCase()}-${student.roll}-${(student.id || '').slice(-4).toUpperCase()}`;
}

/**
 * Builds the scannable ID card QR payload with embedded end-of-year expiration (|EXP:YYYY-12-31).
 */
export function buildIdCardQrPayload(
  student: Pick<Student, 'id' | 'classId' | 'roll' | 'securityQrCode' | 'academicYear' | 'idCardIssuedYear' | 'idCardValidUntil'>,
  overrideAcademicYear?: string | null,
  overrideValidUntilIso?: string | null
): string {
  const baseToken = getStudentBaseSecurityToken(student);
  const hasExplicitStudentValidity = Boolean(student.idCardValidUntil || student.idCardIssuedYear);
  const expiryIso = overrideValidUntilIso
    ? computeIdCardExpiryIso(overrideAcademicYear || student.academicYear, overrideValidUntilIso)
    : hasExplicitStudentValidity
    ? computeIdCardExpiryIso(student.idCardIssuedYear || student.academicYear, student.idCardValidUntil)
    : computeIdCardExpiryIso(overrideAcademicYear || student.academicYear, undefined);
  return `${baseToken}|EXP:${expiryIso}`;
}

export interface IdCardValidityEvaluation {
  isValid: boolean;
  isExpired: boolean;
  reasonCode: 'valid' | 'date_expired' | 'qr_payload_expired' | 'retired_card_qr';
  expiryIso: string;
  expiryDateBn: string;
  expiryCompactBn: string;
  cardYearNum: number;
  cardYearBn: string;
  todayIso: string;
  messageBn: string;
  voiceMessageBn: string;
}

/**
 * Evaluates whether a student ID card (and optional scanned QR payload) is still valid today.
 * Rule: A card for year YYYY remains valid through YYYY-12-31 (inclusive), and becomes
 * invalid/expired starting YYYY+1-01-01. Also rejects retired old card tokens after renewal.
 */
export function evaluateStudentIdCardValidity(
  student: Pick<
    Student,
    | 'id'
    | 'nameBn'
    | 'classId'
    | 'roll'
    | 'academicYear'
    | 'securityQrCode'
    | 'idCardIssuedYear'
    | 'idCardValidUntil'
    | 'retiredSecurityQrCodes'
  >,
  options?: {
    rawScannedPayload?: string | null;
    isRetiredQr?: boolean;
    isExamAttendanceQr?: boolean;
    referenceDate?: Date;
    overrideCardAcademicYear?: string | null;
    overrideValidUntilIso?: string | null;
  }
): IdCardValidityEvaluation {
  const todayIso = getSchoolTodayIsoDate(options?.referenceDate);
  const payloadExpiryIso = extractQrExpiryIso(options?.rawScannedPayload);

  // Student record's active card expiry
  const studentExpiryIso = computeIdCardExpiryIso(
    options?.overrideCardAcademicYear || student.idCardIssuedYear || student.academicYear,
    options?.overrideValidUntilIso
      ? options.overrideValidUntilIso
      : options?.overrideCardAcademicYear
      ? undefined
      : student.idCardValidUntil
  );

  // If the scanned QR carries an explicit |EXP:YYYY-MM-DD, enforce that card's own expiry
  // even if the student record was promoted to a newer year in DB.
  const effectiveExpiryIso = payloadExpiryIso || studentExpiryIso;
  const cardYearNum = parseInt(effectiveExpiryIso.slice(0, 4), 10) || getSchoolCurrentYearNumber();
  const cardYearBn = toBengaliNumber(cardYearNum);
  const expiryDateBn = formatIdCardExpiryDateBn(effectiveExpiryIso, false);
  const expiryCompactBn = formatIdCardExpiryDateBn(effectiveExpiryIso, true);

  // Exam Admit Card QRs do not expire unless the payload explicitly carries an expired |EXP: date
  const bypassStudentExpiryForExam = Boolean(options?.isExamAttendanceQr && !payloadExpiryIso);

  const isRetiredMatch =
    Boolean(options?.isRetiredQr) ||
    (() => {
      if (!options?.rawScannedPayload || !Array.isArray(student.retiredSecurityQrCodes)) return false;
      const scannedClean = normalizeBengaliDigits(stripQrExpirySuffix(options.rawScannedPayload))
        .trim()
        .toUpperCase();
      return student.retiredSecurityQrCodes.some(
        (oldTok) => normalizeBengaliDigits(stripQrExpirySuffix(oldTok)).trim().toUpperCase() === scannedClean
      );
    })();

  if (isRetiredMatch) {
    const expiredYear = Math.max(2000, cardYearNum - 1);
    const oldYearBn = toBengaliNumber(expiredYear);
    return {
      isValid: false,
      isExpired: true,
      reasonCode: 'retired_card_qr',
      expiryIso: payloadExpiryIso || `${expiredYear}-12-31`,
      expiryDateBn: formatIdCardExpiryDateBn(payloadExpiryIso || `${expiredYear}-12-31`, false),
      expiryCompactBn: formatIdCardExpiryDateBn(payloadExpiryIso || `${expiredYear}-12-31`, true),
      cardYearNum: payloadExpiryIso ? cardYearNum : expiredYear,
      cardYearBn: payloadExpiryIso ? cardYearBn : oldYearBn,
      todayIso,
      messageBn: `⛔ ${student.nameBn}-এর এই পুরানো আইডি কার্ডটির মেয়াদোত্তীর্ণ হয়ে গেছে! ${EXPIRED_ID_CARD_CONTACT_NOTICE_BN}`,
      voiceMessageBn: `দুঃখিত! ${student.nameBn}-এর এই আইডি কার্ডের মেয়াদোত্তীর্ণ হয়ে গেছে। ${EXPIRED_ID_CARD_CONTACT_NOTICE_BN}`,
    };
  }

  // Strictly valid through YYYY-12-31 (inclusive); expired starting (YYYY+1)-01-01 when todayIso > effectiveExpiryIso
  if (!bypassStudentExpiryForExam && todayIso > effectiveExpiryIso) {
    return {
      isValid: false,
      isExpired: true,
      reasonCode: payloadExpiryIso && payloadExpiryIso <= studentExpiryIso ? 'qr_payload_expired' : 'date_expired',
      expiryIso: effectiveExpiryIso,
      expiryDateBn,
      expiryCompactBn,
      cardYearNum,
      cardYearBn,
      todayIso,
      messageBn: `⛔ ${student.nameBn}-এর ${cardYearBn} সালের আইডি কার্ডের মেয়াদোত্তীর্ণ হয়ে গেছে (শেষ তারিখ: ${expiryDateBn})! ${EXPIRED_ID_CARD_CONTACT_NOTICE_BN}`,
      voiceMessageBn: `দুঃখিত! ${student.nameBn}-এর ${cardYearBn} সালের আইডি কার্ডের মেয়াদোত্তীর্ণ হয়ে গেছে। ${EXPIRED_ID_CARD_CONTACT_NOTICE_BN}`,
    };
  }

  return {
    isValid: true,
    isExpired: false,
    reasonCode: 'valid',
    expiryIso: effectiveExpiryIso,
    expiryDateBn,
    expiryCompactBn,
    cardYearNum,
    cardYearBn,
    todayIso,
    messageBn: `সক্রিয় কার্ড · মেয়াদ: ${expiryDateBn} পর্যন্ত`,
    voiceMessageBn: '',
  };
}

/**
 * Generates renewed ID card metadata for a student in a target academic year (e.g. '২০২৭').
 * Retires prior QR tokens so previously printed cards can no longer be scanned.
 */
export function buildRenewedStudentIdCardFields(
  student: Student,
  targetYearText: string
): Pick<
  Student,
  'academicYear' | 'idCardIssuedYear' | 'idCardValidUntil' | 'securityQrCode' | 'retiredSecurityQrCodes'
> {
  const targetYearNum = parseAcademicYearNumber(targetYearText) ?? getSchoolCurrentYearNumber();
  const normalizedYearBn = toBengaliNumber(targetYearNum);
  const nextValidUntil = `${targetYearNum}-12-31`;

  const retiredSet = new Set<string>(
    Array.isArray(student.retiredSecurityQrCodes)
      ? student.retiredSecurityQrCodes.map((q) => stripQrExpirySuffix(q).toUpperCase()).filter(Boolean)
      : []
  );

  // Archive existing QR code and canonical tokens if they belong to an older year or already exist
  const currentBase = getStudentBaseSecurityToken(student).toUpperCase();
  if (currentBase) retiredSet.add(currentBase);
  const classUpper = (student.classId || 'CLS').toUpperCase();
  const idLast4 = (student.id || '').slice(-4).toUpperCase();
  if (idLast4) {
    retiredSet.add(`DLIKON-SEC-${classUpper}-${student.roll}-${idLast4}`);
    retiredSet.add(`DLIKON-${classUpper}-${student.roll}-${idLast4}`);
  }

  const yrSuffix = String(targetYearNum).slice(-2);
  const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  const newQr = `DLIKON-SEC-${classUpper}-${student.roll}-Y${yrSuffix}${randSuffix}`;
  retiredSet.delete(newQr.toUpperCase());

  return {
    academicYear: normalizedYearBn,
    idCardIssuedYear: normalizedYearBn,
    idCardValidUntil: nextValidUntil,
    securityQrCode: newQr,
    retiredSecurityQrCodes: Array.from(retiredSet).slice(-12),
  };
}

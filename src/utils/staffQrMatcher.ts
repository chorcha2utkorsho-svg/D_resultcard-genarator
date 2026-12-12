import { StaffAccount } from '../types';
import { normalizeBengaliDigits } from './bengali';

export interface StaffQrMatchResult {
  staff: StaffAccount | null;
  isStaffPayload: boolean;
  extractedToken: string;
  matchedBy?: 'staff_qr' | 'staff_code';
  reason?: 'pending_account' | 'not_found';
  errorMessage?: string;
}

export function buildStaffIdCardQrPayload(
  staff: Pick<StaffAccount, 'id' | 'staffCode'>
): string {
  const code = (staff.staffCode || 'STF').trim().toUpperCase();
  const suffix = (staff.id || '').slice(-4).toUpperCase();
  return `DLIKON-STAFF-${code}-${suffix}`;
}

function cleanZeroWidthAndTrim(val: string): string {
  return (val || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

export function matchStaffByQrOrCode(
  rawQuery: string,
  staffAccounts: StaffAccount[]
): StaffQrMatchResult {
  const cleaned = cleanZeroWidthAndTrim(normalizeBengaliDigits(rawQuery || ''));
  if (!cleaned || !Array.isArray(staffAccounts) || staffAccounts.length === 0) {
    return {
      staff: null,
      isStaffPayload: false,
      extractedToken: cleaned,
    };
  }

  const upper = cleaned.toUpperCase();
  const staffQrExtract = upper.match(/(DLIKON-STAFF-[A-Z0-9_-]+)/i);
  if (staffQrExtract && staffQrExtract[1]) {
    const token = staffQrExtract[1].toUpperCase();
    // 1. Exact canonical QR payload match
    const exactMatch = staffAccounts.find(
      (s) => buildStaffIdCardQrPayload(s).toUpperCase() === token
    );
    if (exactMatch) {
      if (exactMatch.status === 'pending') {
        return {
          staff: null,
          isStaffPayload: true,
          extractedToken: token,
          reason: 'pending_account',
          errorMessage: `⚠️ ${exactMatch.nameBn} (${exactMatch.designationBn})-এর শিক্ষক/স্টাফ একাউন্ট এখনও অনুমোদনের অপেক্ষায় রয়েছে।`,
        };
      }
      return {
        staff: exactMatch,
        isStaffPayload: true,
        extractedToken: token,
        matchedBy: 'staff_qr',
      };
    }

    // 2. Structural parse: DLIKON-STAFF-<STAFF_CODE>-<ID_LAST4>
    const afterPrefix = token.slice('DLIKON-STAFF-'.length);
    const lastDash = afterPrefix.lastIndexOf('-');
    if (lastDash > 0) {
      const candidateCode = afterPrefix.slice(0, lastDash);
      const candidateSuffix = afterPrefix.slice(lastDash + 1);
      const codeAndSuffixMatch = staffAccounts.find(
        (s) =>
          (s.staffCode || '').trim().toUpperCase() === candidateCode &&
          (s.id || '').slice(-4).toUpperCase() === candidateSuffix
      );
      if (codeAndSuffixMatch) {
        if (codeAndSuffixMatch.status === 'pending') {
          return {
            staff: null,
            isStaffPayload: true,
            extractedToken: token,
            reason: 'pending_account',
            errorMessage: `⚠️ ${codeAndSuffixMatch.nameBn}-এর শিক্ষক/স্টাফ একাউন্ট এখনও সক্রিয় নয়।`,
          };
        }
        return {
          staff: codeAndSuffixMatch,
          isStaffPayload: true,
          extractedToken: token,
          matchedBy: 'staff_qr',
        };
      }

      const uniqueCodeMatches = staffAccounts.filter(
        (s) => (s.staffCode || '').trim().toUpperCase() === candidateCode
      );
      if (uniqueCodeMatches.length === 1) {
        const matched = uniqueCodeMatches[0];
        if (matched.status === 'pending') {
          return {
            staff: null,
            isStaffPayload: true,
            extractedToken: token,
            reason: 'pending_account',
            errorMessage: `⚠️ ${matched.nameBn}-এর শিক্ষক/স্টাফ একাউন্ট এখনও সক্রিয় নয়।`,
          };
        }
        return {
          staff: matched,
          isStaffPayload: true,
          extractedToken: token,
          matchedBy: 'staff_qr',
        };
      }
    }

    return {
      staff: null,
      isStaffPayload: true,
      extractedToken: token,
      reason: 'not_found',
      errorMessage: `❌ "${token}" শিক্ষক/স্টাফ আইডি কার্ডের সাথে কোনো সক্রিয় প্রোফাইল পাওয়া যায়নি।`,
    };
  }

  // 3. Direct exact staffCode match (e.g. DL-TCH-01, DL-PRN-01, DL-DIR-01)
  const codeMatches = staffAccounts.filter(
    (s) => (s.staffCode || '').trim().toUpperCase() === upper
  );
  if (codeMatches.length === 1) {
    const matched = codeMatches[0];
    if (matched.status === 'pending') {
      return {
        staff: null,
        isStaffPayload: true,
        extractedToken: upper,
        reason: 'pending_account',
        errorMessage: `⚠️ ${matched.nameBn} (${matched.staffCode})-এর প্রোফাইল এখনও অনুমোদনের অপেক্ষায়।`,
      };
    }
    return {
      staff: matched,
      isStaffPayload: true,
      extractedToken: upper,
      matchedBy: 'staff_code',
    };
  }

  return {
    staff: null,
    isStaffPayload: false,
    extractedToken: cleaned,
  };
}

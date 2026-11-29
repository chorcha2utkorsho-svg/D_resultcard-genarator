import {
  ExamAttendanceRemainingPaper,
  ExamAttendanceScanDetails,
  ExamRoutine,
  ExamRoutineEntry,
  SchoolClass,
  Student,
} from '../types';
import { toBengaliNumber, toBengaliOrdinal } from './bengali';

const BENGALI_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

export function getDhakaTodayYmd(isoTimestamp?: string): string {
  const dt = isoTimestamp ? new Date(isoTimestamp) : new Date();
  const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(safeDt);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback
  }
  return safeDt.toISOString().split('T')[0];
}

export function getDhakaCurrentHm(isoTimestamp?: string): string {
  const dt = isoTimestamp ? new Date(isoTimestamp) : new Date();
  const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(safeDt);
    const h = parts.find((p) => p.type === 'hour')?.value || '09';
    const m = parts.find((p) => p.type === 'minute')?.value || '00';
    return `${h}:${m}`;
  } catch {
    return '09:00';
  }
}

export function formatTimeToBengali(hhmm: string): string {
  const clean = String(hhmm || '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return clean || 'নির্ধারিত সময়';

  const hour24 = Number(match[1]);
  const min = Number(match[2]);
  if (!Number.isFinite(hour24) || !Number.isFinite(min)) return clean;

  let period = 'সকাল';
  if (hour24 >= 12 && hour24 < 16) period = 'দুপুর';
  else if (hour24 >= 16 && hour24 < 19) period = 'বিকাল';
  else if (hour24 >= 19 || hour24 < 4) period = 'রাত';

  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const hourBn = toBengaliNumber(hour12);
  if (min === 0) {
    return `${period} ${hourBn}টায়`;
  }
  const minBn = toBengaliNumber(min);
  return `${period} ${hourBn}টা ${minBn} মিনিটে`;
}

export function formatDateToBengaliWithWeekday(ymd: string): string {
  const clean = String(ymd || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return clean;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day, 6, 0, 0));
  const weekday = BENGALI_WEEKDAYS[dt.getUTCDay()] || '';
  const ddBn = toBengaliNumber(String(day).padStart(2, '0'));
  const mmBn = toBengaliNumber(String(month).padStart(2, '0'));
  const yyyyBn = toBengaliNumber(year);
  return weekday ? `${ddBn}-${mmBn}-${yyyyBn}, ${weekday}` : `${ddBn}-${mmBn}-${yyyyBn}`;
}

export function formatShortDateBengali(ymd: string): string {
  const match = String(ymd || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return ymd;
  return `${toBengaliNumber(match[3])}-${toBengaliNumber(match[2])}-${toBengaliNumber(match[1])}`;
}

export function formatCompactTimeBn(hhmm: string): string {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return hhmm || '';
  const hour24 = Number(match[1]);
  const min = match[2];
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${toBengaliNumber(hour12)}:${toBengaliNumber(min)}`;
}

export function formatCompactTimeRangeBn(startHm: string, endHm: string): string {
  const s = formatCompactTimeBn(startHm || '10:00');
  const e = formatCompactTimeBn(endHm || '12:30');
  const hour24 = Number((String(startHm || '10:00').match(/^(\d{1,2}):/) || [])[1] ?? 10);
  const period = hour24 >= 12 ? 'দুপুর' : 'সকাল';
  return `${period} ${s} - ${e}`;
}

export function buildAdmitExamQrToken(student: Pick<Student, 'id' | 'classId' | 'roll' | 'portalUserId'>): string {
  const classCodeMap: Record<string, string> = {
    class_play: 'PL',
    class_nursery: 'NU',
    class_kg: 'KG',
    class_1: 'C1',
    class_2: 'C2',
    class_3: 'C3',
    class_4: 'C4',
    class_5: 'C5',
    class_6: 'C6',
    class_7: 'C7',
    class_8: 'C8',
    class_9: 'C9',
    class_10: 'C10',
  };
  let portal = (student.portalUserId || '').trim().toUpperCase();
  if (!portal) {
    const cls = String(student.classId || '');
    const clsCode = classCodeMap[cls] || cls.replace('class_', '').toUpperCase().slice(0, 3) || 'ST';
    portal = `DL-${clsCode}-${String(student.roll ?? 0).padStart(2, '0')}`;
  }
  return `DLIKON-EXAM|${portal}`;
}

export function isExamQrPayload(raw: string): boolean {
  return /^DLIKON-EXAM\|/i.test((raw || '').trim()) || /DLIKON-EXAM\|/i.test(raw || '');
}

export function sortRoutineEntries(entries: ExamRoutineEntry[]): ExamRoutineEntry[] {
  return [...(entries || [])]
    .filter((e) => e && e.subjectNameBn && e.date)
    .sort((a, b) => {
      const dateCmp = String(a.date || '').localeCompare(String(b.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a.startTime || '09:00').localeCompare(String(b.startTime || '09:00'));
    });
}

export function computeExamDetailsForScan(
  student: Pick<Student, 'id' | 'nameBn' | 'classId' | 'roll'>,
  examRoutines: ExamRoutine[],
  options: {
    classes?: SchoolClass[];
    classNameBn?: string;
    preferredExamName?: string;
    scanIso?: string;
  } = {}
): ExamAttendanceScanDetails | null {
  const classRoutines = (examRoutines || []).filter(
    (r) => r && r.classId === student.classId && Array.isArray(r.entries) && r.entries.length > 0
  );
  if (classRoutines.length === 0) return null;

  const todayYmd = getDhakaTodayYmd(options.scanIso);
  const currentHm = getDhakaCurrentHm(options.scanIso);
  const prefNorm = (options.preferredExamName || '').trim().toLowerCase();

  // Pick routine: 1) preferredExamName match -> 2) routine containing today's date -> 3) most recently updated
  let chosenRoutine: ExamRoutine | undefined;
  if (prefNorm) {
    chosenRoutine = classRoutines.find((r) => (r.examName || '').trim().toLowerCase() === prefNorm);
  }
  if (!chosenRoutine) {
    chosenRoutine = classRoutines.find((r) => r.entries.some((e) => e.date === todayYmd));
  }
  if (!chosenRoutine) {
    chosenRoutine = [...classRoutines].sort(
      (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
    )[0];
  }
  if (!chosenRoutine) return null;

  const sorted = sortRoutineEntries(chosenRoutine.entries);
  if (sorted.length === 0) return null;

  const classNameBn =
    options.classNameBn ||
    options.classes?.find((c) => c.id === student.classId)?.nameBn ||
    'শ্রেণি';

  // Find today's paper (prefer exact todayYmd & not-yet-ended if multiple on same date)
  let activeIdx = -1;
  let matchedExactDate = false;
  const todayIndices = sorted
    .map((e, i) => (e.date === todayYmd ? i : -1))
    .filter((i) => i >= 0);

  if (todayIndices.length > 0) {
    matchedExactDate = true;
    const stillActiveIdx = todayIndices.find((i) => {
      const endT = sorted[i].endTime || '23:59';
      return currentHm <= endT;
    });
    activeIdx = stillActiveIdx !== undefined ? stillActiveIdx : todayIndices[0];
  } else {
    const upcomingIdx = sorted.findIndex((e) => e.date > todayYmd);
    activeIdx = upcomingIdx >= 0 ? upcomingIdx : 0;
  }

  const currentPaper = sorted[activeIdx];
  const todayOrder = activeIdx + 1;
  const totalPapers = sorted.length;
  const endTimeBn = formatTimeToBengali(currentPaper.endTime || '12:00');
  const startTimeBn = formatTimeToBengali(currentPaper.startTime || '09:30');
  const examDateBn = formatDateToBengaliWithWeekday(currentPaper.date);

  const remainingSlice = sorted.slice(activeIdx + 1);
  const remainingPapers: ExamAttendanceRemainingPaper[] = remainingSlice.map((entry, idx) => ({
    order: activeIdx + 2 + idx,
    date: entry.date,
    dateBn: formatDateToBengaliWithWeekday(entry.date),
    subjectNameBn: entry.subjectNameBn,
    startTimeBn: formatTimeToBengali(entry.startTime || '09:30'),
    endTimeBn: formatTimeToBengali(entry.endTime || '12:00'),
  }));

  const remainingCount = remainingPapers.length;
  const studentName = student.nameBn || 'আপনার সন্তান';
  const examName = chosenRoutine.examName || 'পরীক্ষা';

  const remainingSummaryText =
    remainingCount > 0
      ? `আর ${toBengaliNumber(remainingCount)}টি পরীক্ষা বাকি আছে — ${remainingPapers
          .map((p) => `${p.subjectNameBn} (${formatShortDateBengali(p.date)})`)
          .join(', ')}।`
      : `আজকের পরীক্ষার মাধ্যমে ${examName}-এর সকল পরীক্ষা সম্পন্ন হচ্ছে।`;

  const guardianSummaryBn =
    `মনোযোগ দিন! আপনার সন্তান ${studentName}-এর ${examName}-এ উপস্থিতি নিশ্চিত হয়েছে। ` +
    `আজ চলমান পরীক্ষার ${toBengaliOrdinal(todayOrder)} পরীক্ষা (মোট ${toBengaliNumber(totalPapers)}টি পরীক্ষার মধ্যে)। ` +
    `আজকের বিষয়: ${currentPaper.subjectNameBn}। পরীক্ষা শেষ হবে ${endTimeBn}। ` +
    remainingSummaryText;

  return {
    examName,
    classNameBn,
    todayOrder,
    totalPapers,
    subjectNameBn: currentPaper.subjectNameBn,
    examDate: currentPaper.date,
    examDateBn,
    startTimeBn,
    endTimeBn,
    remainingCount,
    remainingPapers,
    guardianSummaryBn,
    matchedExactDate,
  };
}

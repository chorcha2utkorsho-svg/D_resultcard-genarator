export type AssemblyDayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu';

export interface AssemblyDayMeta {
  key: AssemblyDayKey;
  jsDay: number; // 0 = Sun ... 6 = Sat
  labelBn: string;
  shortBn: string;
}

export const ASSEMBLY_WEEK_DAYS: AssemblyDayMeta[] = [
  { key: 'sat', jsDay: 6, labelBn: 'শনিবার', shortBn: 'শনি' },
  { key: 'sun', jsDay: 0, labelBn: 'রবিবার', shortBn: 'রবি' },
  { key: 'mon', jsDay: 1, labelBn: 'সোমবার', shortBn: 'সোম' },
  { key: 'tue', jsDay: 2, labelBn: 'মঙ্গলবার', shortBn: 'মঙ্গল' },
  { key: 'wed', jsDay: 3, labelBn: 'বুধবার', shortBn: 'বুধ' },
  { key: 'thu', jsDay: 4, labelBn: 'বৃহস্পতিবার', shortBn: 'বৃহঃ' },
];

export interface AssemblyDayAssignment {
  teacherId?: string;
  teacherNameBn: string;
}

export interface AssemblyDutyRoster {
  weekLabelBn: string;
  noteBn?: string;
  assignments: Partial<Record<AssemblyDayKey, AssemblyDayAssignment>>;
  updatedBy?: string;
  updatedAt?: string;
}

export interface BellScheduleEntry {
  serial: number;
  time24: string; // HH:mm in 24-hour clock for live comparison
  timeLabelBn: string; // Displayed clock time in Bengali (12-hour style)
  taskBn: string;
  bellBn: string;
  category?: 'assembly' | 'class_morning' | 'break' | 'class_afternoon' | 'dismissal';
}

export interface SchoolAssemblyAndBellConfig {
  roster: AssemblyDutyRoster;
  bellSchedule: BellScheduleEntry[];
  bellNoticeNoteBn?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export const DEFAULT_BELL_SCHEDULE: BellScheduleEntry[] = [
  {
    serial: 1,
    time24: '08:45',
    timeLabelBn: '০৮:৪৫',
    taskBn: 'ওয়ার্নিং বেল',
    bellBn: 'ঝনন',
    category: 'assembly',
  },
  {
    serial: 2,
    time24: '09:00',
    timeLabelBn: '০৯:০০',
    taskBn: 'সমাবেশ আহ্বান',
    bellBn: 'ঝনন',
    category: 'assembly',
  },
  {
    serial: 3,
    time24: '09:20',
    timeLabelBn: '০৯:২০',
    taskBn: 'স্কুল শুরু',
    bellBn: 'ঝনন',
    category: 'class_morning',
  },
  {
    serial: 4,
    time24: '10:00',
    timeLabelBn: '১০:০০',
    taskBn: '১ম ঘণ্টা',
    bellBn: '১টা',
    category: 'class_morning',
  },
  {
    serial: 5,
    time24: '10:35',
    timeLabelBn: '১০:৩৫',
    taskBn: '২য় ঘণ্টা',
    bellBn: '২টা',
    category: 'class_morning',
  },
  {
    serial: 6,
    time24: '11:10',
    timeLabelBn: '১১:১০',
    taskBn: '৩য় ঘণ্টা',
    bellBn: '৩টা',
    category: 'class_morning',
  },
  {
    serial: 7,
    time24: '11:45',
    timeLabelBn: '১১:৪৫',
    taskBn: '৪র্থ ঘণ্টা',
    bellBn: '৪টা',
    category: 'class_morning',
  },
  {
    serial: 8,
    time24: '12:20',
    timeLabelBn: '১২:২০',
    taskBn: '৫ম ঘণ্টা',
    bellBn: '৫টা',
    category: 'class_morning',
  },
  {
    serial: 9,
    time24: '12:55',
    timeLabelBn: '১২:৫৫',
    taskBn: 'টিফিন বিরতি',
    bellBn: 'ঝনন',
    category: 'break',
  },
  {
    serial: 10,
    time24: '13:45',
    timeLabelBn: '০১:৪৫',
    taskBn: 'বিরতি শেষ / পুনঃশুরু (৪টা)',
    bellBn: '৪টা',
    category: 'break',
  },
  {
    serial: 11,
    time24: '14:20',
    timeLabelBn: '০২:২০',
    taskBn: '১ম ঘণ্টা (বিকেল)',
    bellBn: '১টা',
    category: 'class_afternoon',
  },
  {
    serial: 12,
    time24: '14:55',
    timeLabelBn: '০২:৫৫',
    taskBn: '২য় ঘণ্টা (বিকেল)',
    bellBn: '২টা',
    category: 'class_afternoon',
  },
  {
    serial: 13,
    time24: '15:30',
    timeLabelBn: '০৩:৩০',
    taskBn: '৩য় ঘণ্টা (বিকেল)',
    bellBn: '৩টা',
    category: 'class_afternoon',
  },
  {
    serial: 14,
    time24: '16:10',
    timeLabelBn: '০৪:১০',
    taskBn: '৪র্থ ঘণ্টা / ছুটি',
    bellBn: '৪টা',
    category: 'dismissal',
  },
];

export const DEFAULT_ASSEMBLY_BELL_CONFIG: SchoolAssemblyAndBellConfig = {
  roster: {
    weekLabelBn: 'চলতি সপ্তাহ (৬ কর্মদিবস)',
    noteBn: 'সকাল ০৯:০০টায় সমাবেশ (পিটি) শুরু হবে — নির্ধারিত শিক্ষক ০৮:৫০টার মধ্যে মাঠে উপস্থিত থেকে সমাবেশ পরিচালনা করবেন।',
    assignments: {},
  },
  bellSchedule: DEFAULT_BELL_SCHEDULE,
  bellNoticeNoteBn:
    'সংশোধিত ঘণ্টা/বেল সময়সূচী কার্যকর — টিফিন বিরতি ১২:৫৫–০১:৪৫ এবং শেষ ঘণ্টা ০৪:১০টায়। দপ্তরী ও সকল শিক্ষককে এই সময়সূচী অনুসরণের অনুরোধ করা হলো।',
};

export const ASSEMBLY_BELL_STORAGE_KEY = 'dlikon_assembly_bell_config_v1';

export function loadLocalAssemblyBellConfig(): SchoolAssemblyAndBellConfig {
  try {
    const raw = localStorage.getItem(ASSEMBLY_BELL_STORAGE_KEY);
    if (!raw) return DEFAULT_ASSEMBLY_BELL_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SchoolAssemblyAndBellConfig>;
    return normalizeAssemblyBellConfig(parsed);
  } catch {
    return DEFAULT_ASSEMBLY_BELL_CONFIG;
  }
}

export function saveLocalAssemblyBellConfig(config: SchoolAssemblyAndBellConfig): void {
  try {
    localStorage.setItem(ASSEMBLY_BELL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function normalizeAssemblyBellConfig(
  raw?: Partial<SchoolAssemblyAndBellConfig> | null
): SchoolAssemblyAndBellConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_ASSEMBLY_BELL_CONFIG;
  const bellSchedule =
    Array.isArray(raw.bellSchedule) && raw.bellSchedule.length > 0
      ? raw.bellSchedule.map((item, idx) => ({
          serial: Number(item?.serial) || idx + 1,
          time24: String(item?.time24 || DEFAULT_BELL_SCHEDULE[idx]?.time24 || '09:00'),
          timeLabelBn: String(item?.timeLabelBn || DEFAULT_BELL_SCHEDULE[idx]?.timeLabelBn || ''),
          taskBn: String(item?.taskBn || DEFAULT_BELL_SCHEDULE[idx]?.taskBn || ''),
          bellBn: String(item?.bellBn || DEFAULT_BELL_SCHEDULE[idx]?.bellBn || ''),
          category: item?.category || DEFAULT_BELL_SCHEDULE[idx]?.category,
        }))
      : DEFAULT_BELL_SCHEDULE;

  const assignments: Partial<Record<AssemblyDayKey, AssemblyDayAssignment>> = {};
  if (raw.roster?.assignments && typeof raw.roster.assignments === 'object') {
    for (const day of ASSEMBLY_WEEK_DAYS) {
      const entry = raw.roster.assignments[day.key];
      if (entry && typeof entry === 'object' && entry.teacherNameBn) {
        assignments[day.key] = {
          ...(entry.teacherId ? { teacherId: String(entry.teacherId) } : {}),
          teacherNameBn: String(entry.teacherNameBn).trim(),
        };
      }
    }
  }

  return {
    roster: {
      weekLabelBn: String(raw.roster?.weekLabelBn || DEFAULT_ASSEMBLY_BELL_CONFIG.roster.weekLabelBn),
      noteBn:
        typeof raw.roster?.noteBn === 'string'
          ? raw.roster.noteBn
          : DEFAULT_ASSEMBLY_BELL_CONFIG.roster.noteBn,
      assignments,
      ...(raw.roster?.updatedBy ? { updatedBy: String(raw.roster.updatedBy) } : {}),
      ...(raw.roster?.updatedAt ? { updatedAt: String(raw.roster.updatedAt) } : {}),
    },
    bellSchedule,
    bellNoticeNoteBn:
      typeof raw.bellNoticeNoteBn === 'string'
        ? raw.bellNoticeNoteBn
        : DEFAULT_ASSEMBLY_BELL_CONFIG.bellNoticeNoteBn,
    ...(raw.updatedBy ? { updatedBy: String(raw.updatedBy) } : {}),
    ...(raw.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
  };
}

export function getTodayAssemblyDayMeta(date = new Date()): AssemblyDayMeta | null {
  try {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      weekday: 'short',
    }).format(date);
    const map: Record<string, AssemblyDayKey> = {
      Sat: 'sat',
      Sun: 'sun',
      Mon: 'mon',
      Tue: 'tue',
      Wed: 'wed',
      Thu: 'thu',
    };
    const key = map[weekday];
    return ASSEMBLY_WEEK_DAYS.find((d) => d.key === key) || null;
  } catch {
    const jsDay = date.getDay();
    return ASSEMBLY_WEEK_DAYS.find((d) => d.jsDay === jsDay) || null;
  }
}

export function parseTime24ToMinutes(time24: string): number {
  const m = String(time24 || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function getDhakaClockMinutes(date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return h * 60 + m;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

export function getNextBellEntry(
  schedule: BellScheduleEntry[],
  nowMinutes: number
): { entry: BellScheduleEntry; minsUntil: number } | null {
  const sorted = [...schedule]
    .map((entry) => ({ entry, mins: parseTime24ToMinutes(entry.time24) }))
    .filter((x) => x.mins >= 0)
    .sort((a, b) => a.mins - b.mins);

  for (const item of sorted) {
    if (item.mins >= nowMinutes) {
      return { entry: item.entry, minsUntil: item.mins - nowMinutes };
    }
  }
  return null;
}

export function doesTeacherMatchAssemblyAssignment(
  assignment: AssemblyDayAssignment | undefined,
  teacherId?: string,
  teacherNameBn?: string
): boolean {
  if (!assignment || !assignment.teacherNameBn) return false;
  if (teacherId && assignment.teacherId && assignment.teacherId === teacherId) return true;
  const target = (teacherNameBn || '').trim().toLowerCase();
  const assigned = assignment.teacherNameBn.trim().toLowerCase();
  if (!target || !assigned) return false;
  return target === assigned || assigned.includes(target) || target.includes(assigned);
}

export interface RoutinePeriodSlot {
  periodNo: number;
  labelBn: string;
  timeBn: string;
  isBreak?: boolean;
  isAssembly?: boolean;
}

export interface RoutineCellEntry {
  subjectBn: string;
  teacherBn: string;
  noteBn?: string;
}

export interface RoutineClassRow {
  classId: string;
  classNameBn: string;
  slots: Record<number, RoutineCellEntry | undefined>;
}

export const ORIGINAL_ROUTINE_IMAGE_URL = '/assets/aistudio/image_cddabc3d.png';

export const ROUTINE_PERIODS: RoutinePeriodSlot[] = [
  { periodNo: 0, labelBn: 'সমাবেশ', timeBn: '৯:০০–৯:২০', isAssembly: true },
  { periodNo: 1, labelBn: '১ম', timeBn: '৯:২০–১০:০০' },
  { periodNo: 2, labelBn: '২য়', timeBn: '১০:০০–১০:৩৫' },
  { periodNo: 3, labelBn: '৩য়', timeBn: '১০:৩৫–১১:১০' },
  { periodNo: 4, labelBn: '৪র্থ', timeBn: '১১:১০–১১:৪৫' },
  { periodNo: 5, labelBn: '৫ম', timeBn: '১১:৪৫–১২:২০' },
  { periodNo: 6, labelBn: '৬ষ্ঠ', timeBn: '১২:২০–১২:৫৫' },
  { periodNo: -1, labelBn: 'টিফিন বিরতি', timeBn: '১২:৫৫–১:৪৫', isBreak: true },
  { periodNo: 7, labelBn: '৭ম', timeBn: '১:৪৫–২:২০' },
  { periodNo: 8, labelBn: '৮ম', timeBn: '২:২০–২:৫৫' },
  { periodNo: 9, labelBn: '৯ম', timeBn: '২:৫৫–৩:৩০' },
  { periodNo: 10, labelBn: '১০ম', timeBn: '৩:৩০–৪:১০' },
  { periodNo: 11, labelBn: '১১তম', timeBn: '৪:১০–৪:৪০' },
];

export const ROUTINE_TEACHER_ALIASES: Record<string, string[]> = {
  রুনা: ['রুনা'],
  মিতা: ['মিতা'],
  শাহনাজ: ['শাহনাজ'],
  শান্তা: ['শান্তা', 'সান্তা'],
  সালমা: ['সালমা'],
  খাদিজা: ['খাদিজা'],
  সজীব: ['সজীব'],
  মাজহারুল: ['মাজহারুল'],
  'মনির হোসেন': ['মনির', 'মনির হোসেন', 'মনির স্যার'],
  মোখলেস: ['মোখলেস', 'মোখলেছ', 'মোখলেছুর', 'মোখলেছুর রহ.'],
  প্রিন্স_আকাশমেলা: ['প্রিন্স', 'প্রিম', 'প্রিন্স_আকাশমেলা'],
  'মিতু আক্তার': ['মিতু', 'মিতু আক্তার'],
};

export function resolveRoutineTeacherCanonical(rawName: string): string {
  const clean = (rawName || '').trim().toLowerCase();
  if (!clean) return '';
  for (const [canonical, aliases] of Object.entries(ROUTINE_TEACHER_ALIASES)) {
    if (
      aliases.some((a) => clean.includes(a.toLowerCase()) || a.toLowerCase().includes(clean))
    ) {
      return canonical;
    }
  }
  return rawName.trim();
}

export function doesRoutineCellMatchTeacher(cellTeacher: string, targetName: string): boolean {
  if (!cellTeacher || !targetName) return false;
  const cCanon = resolveRoutineTeacherCanonical(cellTeacher);
  const tCanon = resolveRoutineTeacherCanonical(targetName);
  if (cCanon && tCanon && cCanon === tCanon) return true;
  return cellTeacher.trim().toLowerCase().includes(targetName.trim().toLowerCase());
}

export const MASTER_CLASS_ROUTINE: RoutineClassRow[] = [
  {
    classId: 'play',
    classNameBn: 'প্লে',
    slots: {
      1: { subjectBn: 'বাংলা', teacherBn: 'রুনা' },
      2: { subjectBn: 'ইংরেজী', teacherBn: 'মিতা' },
      3: { subjectBn: 'গণিত', teacherBn: 'শাহনাজ' },
    },
  },
  {
    classId: 'nursery',
    classNameBn: 'নার্সারী',
    slots: {
      1: { subjectBn: 'গণিত', teacherBn: 'শাহনাজ' },
      2: { subjectBn: 'বাংলা', teacherBn: 'রুনা' },
      3: { subjectBn: 'ইংরেজী', teacherBn: 'মিতা' },
    },
  },
  {
    classId: 'class_1',
    classNameBn: 'প্রথম',
    slots: {
      1: { subjectBn: 'ইংরেজী', teacherBn: 'মিতা' },
      2: { subjectBn: 'সাঃ জ্ঞান + স্পোকেন', teacherBn: 'শাহনাজ' },
      3: { subjectBn: 'গণিত', teacherBn: 'শান্তা' },
      4: { subjectBn: 'বাংলা', teacherBn: 'রুনা' },
      5: { subjectBn: 'কোচিং (গণিত/En.)', teacherBn: 'শাহনাজ' },
    },
  },
  {
    classId: 'class_2',
    classNameBn: 'দ্বিতীয়',
    slots: {
      5: { subjectBn: 'বাংলা', teacherBn: 'রুনা' },
      6: { subjectBn: 'ইংরেজী', teacherBn: 'মিতা' },
      7: { subjectBn: 'গণিত', teacherBn: 'শান্তা' },
      8: { subjectBn: 'সাঃ জ্ঞান + স্পোকেন', teacherBn: 'শাহনাজ' },
      9: { subjectBn: 'কোচিং (গণিত/En.)', teacherBn: 'সালমা' },
      10: { subjectBn: 'কোচিং (বাংলা/সাঃ জ্ঞান)', teacherBn: 'শাহনাজ' },
    },
  },
  {
    classId: 'class_3',
    classNameBn: 'তৃতীয়',
    slots: {
      4: { subjectBn: 'ইংরেজী', teacherBn: 'শান্তা' },
      5: { subjectBn: 'বাংলাদেশ ও বিশ্ব', teacherBn: 'সালমা' },
      6: { subjectBn: 'গণিত', teacherBn: 'খাদিজা' },
      7: { subjectBn: 'বিজ্ঞান', teacherBn: 'মিতা' },
      8: { subjectBn: 'বাংলা', teacherBn: 'রুনা' },
      9: { subjectBn: 'ইসলাম + En. 2nd', teacherBn: 'মোখলেছুর রহ.' },
      10: { subjectBn: 'বি. গণিত', teacherBn: 'সজীব' },
      11: { subjectBn: 'কোচিং (গণিত/En.)', teacherBn: 'মোখলেছুর রহ.' },
    },
  },
  {
    classId: 'class_4',
    classNameBn: 'চতুর্থ',
    slots: {
      4: { subjectBn: 'বাংলাদেশ ও বিশ্ব', teacherBn: 'সালমা' },
      5: { subjectBn: 'ইংরেজী', teacherBn: 'শান্তা' },
      6: { subjectBn: 'গণিত', teacherBn: 'সজীব' },
      7: { subjectBn: 'বাংলা', teacherBn: 'রুনা' },
      8: { subjectBn: 'বিজ্ঞান', teacherBn: 'মিতা' },
      9: { subjectBn: 'ইসলাম + En. 2nd', teacherBn: 'শাহনাজ' },
      10: { subjectBn: 'বি. গণিত', teacherBn: 'মাজহারুল' },
      11: { subjectBn: 'কোচিং (গণিত/En.)', teacherBn: 'মিতু' },
    },
  },
  {
    classId: 'class_5',
    classNameBn: 'পঞ্চম',
    slots: {
      1: { subjectBn: 'বাংলা', teacherBn: 'সালমা' },
      2: { subjectBn: 'ইংরেজী ১ম', teacherBn: 'মাজহারুল' },
      3: { subjectBn: 'গণিত', teacherBn: 'খাদিজা' },
      4: { subjectBn: 'En. 2nd + সাঃ জ্ঞান', teacherBn: 'সজীব' },
      5: { subjectBn: 'ইসলাম', teacherBn: 'মোখলেছুর রহ.' },
      6: { subjectBn: 'বি. গণিত', teacherBn: 'মনির স্যার' },
      7: { subjectBn: 'বাংলাদেশ ও বিশ্ব', teacherBn: 'সজীব' },
      8: { subjectBn: 'বিজ্ঞান', teacherBn: 'মিতু', noteBn: 'মূল কপি যাচাই' },
      9: { subjectBn: 'কোচিং (বাংলা/সমাজ/বি.)', teacherBn: 'রুনা' },
      10: { subjectBn: 'কোচিং (গণিত/En.)', teacherBn: 'খাদিজা' },
    },
  },
  {
    classId: 'class_6',
    classNameBn: 'ষষ্ঠ',
    slots: {
      1: { subjectBn: 'বিজ্ঞান', teacherBn: 'শান্তা' },
      2: { subjectBn: 'Com + ICT + কৃষি', teacherBn: 'প্রিন্স' },
      3: { subjectBn: 'বাংলাদেশ ও বিশ্ব পরি.', teacherBn: 'মোখলেছুর রহ.' },
      4: { subjectBn: 'En. 1st', teacherBn: 'মাজহারুল' },
      5: { subjectBn: 'গণিত', teacherBn: 'মনির' },
      6: { subjectBn: 'বাংলা', teacherBn: 'মিতু' },
      7: { subjectBn: 'গণিত / ইসলাম', teacherBn: 'প্রিন্স', noteBn: 'মূল কপি যাচাই' },
      8: { subjectBn: 'En. 2nd', teacherBn: 'মাজহারুল' },
      9: { subjectBn: 'ইসলাম', teacherBn: 'শান্তা' },
      10: { subjectBn: 'বাংলা ২য়', teacherBn: 'মিতা' },
    },
  },
  {
    classId: 'class_7',
    classNameBn: 'সপ্তম',
    slots: {
      1: { subjectBn: 'En. 2nd P', teacherBn: 'খাদিজা' },
      2: { subjectBn: 'ইসলাম', teacherBn: 'মোখলেছুর রহ.' },
      3: { subjectBn: 'বাংলাদেশ ও বিশ্ব পরি.', teacherBn: 'সালমা' },
      4: { subjectBn: 'গণিত', teacherBn: 'মনির' },
      5: { subjectBn: 'বাংলা', teacherBn: 'মিতু' },
      6: { subjectBn: 'Com + ICT + কৃষি', teacherBn: 'প্রিন্স' },
      7: { subjectBn: 'En. 1st', teacherBn: 'মাজহারুল' },
      8: { subjectBn: 'বাংলা ২য়', teacherBn: 'সজীব' },
      9: { subjectBn: 'গণিত', teacherBn: '', noteBn: 'শিক্ষক মিলিয়ে নিন' },
      10: { subjectBn: 'বিজ্ঞান', teacherBn: 'শান্তা' },
    },
  },
  {
    classId: 'class_8',
    classNameBn: 'অষ্টম',
    slots: {
      1: { subjectBn: 'En. 1st P', teacherBn: 'মাজহারুল' },
      2: { subjectBn: 'গণিত', teacherBn: 'মনির' },
      3: { subjectBn: 'বাংলা', teacherBn: 'মিতু' },
      4: { subjectBn: 'Com + ICT + কৃষি', teacherBn: 'প্রিন্স' },
      5: { subjectBn: 'বাংলাদেশ ও বিশ্ব পরি.', teacherBn: 'সজীব' },
      6: { subjectBn: 'ইসলাম', teacherBn: 'মোখলেছুর রহ.' },
      7: { subjectBn: 'বিজ্ঞান / En. 2nd', teacherBn: 'খাদিজা', noteBn: 'মূল কপি যাচাই' },
      8: { subjectBn: 'বাংলা ২য়', teacherBn: 'সালমা' },
      9: { subjectBn: 'বিজ্ঞান', teacherBn: 'মিতু' },
      10: { subjectBn: 'গণিত', teacherBn: '', noteBn: 'শিক্ষক মিলিয়ে নিন' },
    },
  },
  {
    classId: 'class_9',
    classNameBn: 'নবম',
    slots: {
      1: { subjectBn: 'গণিত', teacherBn: 'মনির' },
      2: { subjectBn: 'বাংলা ২য়', teacherBn: 'সজীব' },
      3: { subjectBn: 'Com + ICT + কৃষি', teacherBn: 'প্রিন্স' },
      4: { subjectBn: 'বাংলা / জীব বিজ্ঞান', teacherBn: 'মিতু' },
      5: { subjectBn: 'পদার্থ / রসায়ন', teacherBn: 'খাদিজা' },
      6: { subjectBn: 'En. 1st', teacherBn: 'মাজহারুল' },
      7: { subjectBn: 'ইসলাম', teacherBn: 'প্রিন্স' },
      8: { subjectBn: 'গণিত', teacherBn: '', noteBn: 'শিক্ষক মিলিয়ে নিন' },
      9: { subjectBn: 'En. 2nd / রসায়ন', teacherBn: 'খাদিজা', noteBn: 'মূল কপি যাচাই' },
      10: { subjectBn: 'বাংলা', teacherBn: 'সালমা' },
    },
  },
];

export const ALL_ROUTINE_TEACHERS: string[] = Array.from(
  new Set(
    MASTER_CLASS_ROUTINE.flatMap((row) =>
      Object.values(row.slots)
        .map((c) => (c?.teacherBn ? resolveRoutineTeacherCanonical(c.teacherBn) : ''))
        .filter(Boolean)
    )
  )
);

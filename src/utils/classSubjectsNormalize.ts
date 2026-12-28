import { SchoolClass, StudentExamRecord } from '../types';

/**
 * Normalizes known curriculum subject renames so existing localStorage / server DB
 * class configurations automatically stay synchronized with updated official subject titles:
 * - Play class (#4, sub_play_gk): "সাধারণ জ্ঞান ও মৌখিক" -> "আরবি"
 * - Class 1 (sub_1_rel): "ধর্ম ও নৈতিক শিক্ষা" -> "আরবি" (fullMarks: 50)
 * - Class 2 (sub_2_rel): "ধর্ম ও নৈতিক শিক্ষা" -> "আরবি" (fullMarks: 50)
 * - Class 2 (#5, sub_2_gk): "সাধারণ জ্ঞান ও অঙ্কন" -> "সাধারণ জ্ঞান"
 * - Class 3: ensure "ইংরেজী দ্বিতীয় পত্র" (sub_3_en3, 50) and "সাধারণ জ্ঞান" (sub_3_gk, 50)
 * - Class 5: remove sub_5_rel ("ধর্ম ও নৈতিক শিক্ষা") and order subjects as বাংলা, গণিত, ইংরেজি, বিজ্ঞান, বাংলাদেশ ও বিশ্বপরিচয়
 * - Class 6: rename sub_6_bn -> "বাংলা ১ম পত্র", sub_6_en -> "ইংরেজী ১ম পত্র",
 *   ensure "বাংলা ২য় পত্র" (sub_6_bn2, 50), "ইংরেজী ২য় পত্র" (sub_6_en2, 50), and "কৃষি শিক্ষা" (sub_6_agri, 50);
 *   rename sub_6_sci -> "বিজ্ঞান", sub_6_hist -> "বাংলাদেশ ও বিশ্ব পরিচয়", sub_6_rel -> "ইসলাম শিক্ষা",
 *   sub_6_ict -> "তথ্য ও যোগাযোগ প্রযুক্তি"; remove sub_6_health ("স্বাস্থ্য সুরক্ষা"); place কৃষি শিক্ষা above তথ্য ও যোগাযোগ প্রযুক্তি
 * - Class 7 (total 850, matching printed Annual 2026 card):
 *   1. বাংলা ১ম পত্র (sub_7_bn, 100)
 *   2. বাংলা ২য় পত্র (sub_7_bn2, 50)
 *   3. ইংরেজী ১ম পত্র (sub_7_en, 100)
 *   4. ইংরেজী ২য় পত্র (sub_7_en2, 50)
 *   5. গণিত (sub_7_math, 100)
 *   6. বিজ্ঞান (sub_7_sci, 100)
 *   7. বাংলাদেশ ও বিশ্ব পরিচয় (sub_7_bgs, 100)
 *   8. ইসলাম (sub_7_rel, 100)
 *   9. কৃষি (sub_7_hist, 100) — keeps sub_7_hist ID so existing কৃষি marks remain attached
 *   10. আইসিটি (sub_7_ict, 50)
 *   Remove sub_7_health ("স্বাস্থ্য সুরক্ষা") if present.
 */
export const DEFAULT_CLASS_9_AND_10: SchoolClass[] = [
  {
    id: 'class_9',
    nameBn: '৯ম শ্রেণি',
    nameEn: 'Class 9',
    numericOrder: 9,
    defaultSubjects: [
      { id: 'sub_9_bn', nameBn: 'বাংলা ১ম পত্র', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_bn2', nameBn: 'বাংলা ২য় পত্র', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_en', nameBn: 'ইংরেজী ১ম পত্র', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_en2', nameBn: 'ইংরেজী ২য় পত্র', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_math', nameBn: 'গণিত', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_sci', nameBn: 'বিজ্ঞান', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_bgs', nameBn: 'বাংলাদেশ ও বিশ্ব পরিচয়', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_rel', nameBn: 'ধর্ম ও নৈতিক শিক্ষা', classId: 'class_9', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_9_ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', classId: 'class_9', fullMarks: 50, hasMonthlyExam: true },
    ],
  },
  {
    id: 'class_10',
    nameBn: '১০ম শ্রেণি',
    nameEn: 'Class 10',
    numericOrder: 10,
    defaultSubjects: [
      { id: 'sub_10_bn', nameBn: 'বাংলা ১ম পত্র', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_bn2', nameBn: 'বাংলা ২য় পত্র', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_en', nameBn: 'ইংরেজী ১ম পত্র', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_en2', nameBn: 'ইংরেজী ২য় পত্র', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_math', nameBn: 'গণিত', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_sci', nameBn: 'বিজ্ঞান', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_bgs', nameBn: 'বাংলাদেশ ও বিশ্ব পরিচয়', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_rel', nameBn: 'ধর্ম ও নৈতিক শিক্ষা', classId: 'class_10', fullMarks: 100, hasMonthlyExam: true },
      { id: 'sub_10_ict', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি', classId: 'class_10', fullMarks: 50, hasMonthlyExam: true },
    ],
  },
];

export function normalizeSchoolClassesSubjects(classesList: SchoolClass[]): SchoolClass[] {
  if (!Array.isArray(classesList)) return [];
  const normalized = classesList
    .filter((cls) => {
      if (!cls) return false;
      const id = String(cls.id || '').trim().toLowerCase();
      const nameBn = String(cls.nameBn || '').trim();
      const nameEn = String(cls.nameEn || '').trim().toUpperCase();
      if (id === 'class_kg' || nameEn === 'KG' || /^কেজি(\s*শ্রেণি)?$/.test(nameBn)) {
        return false;
      }
      return true;
    })
    .map((cls) => {
      if (!Array.isArray(cls.defaultSubjects)) return cls;
      const isPlay = cls.id === 'class_play' || cls.numericOrder === 0;
      const isClass1 = cls.id === 'class_1' || cls.numericOrder === 1;
      const isClass2 = cls.id === 'class_2' || cls.numericOrder === 2;
      const isClass3 = cls.id === 'class_3' || cls.numericOrder === 3;
      const isClass5 = cls.id === 'class_5' || cls.numericOrder === 5;
      const isClass6 = cls.id === 'class_6' || cls.numericOrder === 6;
      const isClass7 = cls.id === 'class_7' || cls.numericOrder === 7;
      if (!isPlay && !isClass1 && !isClass2 && !isClass3 && !isClass5 && !isClass6 && !isClass7) {
        return cls;
      }

      const isClass3En2Variant = (name: string) =>
        name === 'ইংরেজি তৃতীয় পত্র' ||
        name === 'ইংরেজি তৃতীয় পত্র' ||
        name === 'ইংরেজী তৃতীয় পত্র' ||
        name === 'ইংরেজী তৃতীয় পত্র' ||
        name === 'ইংরেজি ৩য় পত্র' ||
        name === 'ইংরেজি ৩য় পত্র' ||
        name === 'ইংরেজী ৩য় পত্র' ||
        name === 'ইংরেজী ৩য় পত্র' ||
        name === 'ইংরেজি দ্বিতীয় পত্র' ||
        name === 'ইংরেজি দ্বিতীয় পত্র' ||
        name === 'ইংরেজী দ্বিতীয় পত্র' ||
        name === 'ইংরেজী দ্বিতীয় পত্র' ||
        name === 'ইংরেজি ২য় পত্র' ||
        name === 'ইংরেজি ২য় পত্র' ||
        name === 'ইংরেজী ২য় পত্র' ||
        name === 'ইংরেজী ২য় পত্র';

      let changed = false;
      let nextSubjects = cls.defaultSubjects.map((sub, idx) => {
        if (!sub) return sub;
        const trimmedName = String(sub.nameBn || '').trim();
        if (
          isPlay &&
          (sub.id === 'sub_play_gk' ||
            (idx === 3 &&
              (trimmedName === 'সাধারণ জ্ঞান ও মৌখিক' ||
                trimmedName === 'সাধারন জ্ঞান ও মৌখিক' ||
                trimmedName === 'সাধারন জ্ঞান ও মৌখিন')))
        ) {
          if (trimmedName !== 'আরবি') {
            changed = true;
            return { ...sub, nameBn: 'আরবি' };
          }
        }
        if (
          (isClass1 && (sub.id === 'sub_1_rel' || trimmedName === 'ধর্ম ও নৈতিক শিক্ষা')) ||
          (isClass2 && (sub.id === 'sub_2_rel' || trimmedName === 'ধর্ম ও নৈতিক শিক্ষা'))
        ) {
          if (trimmedName !== 'আরবি' || sub.fullMarks !== 50) {
            changed = true;
            return { ...sub, nameBn: 'আরবি', fullMarks: 50 };
          }
        }
        if (
          isClass2 &&
          (sub.id === 'sub_2_gk' ||
            (idx === 4 &&
              (trimmedName === 'সাধারণ জ্ঞান ও অঙ্কন' ||
                trimmedName === 'সাধারন জ্ঞান ও অঙ্কন')))
        ) {
          if (trimmedName !== 'সাধারণ জ্ঞান') {
            changed = true;
            return { ...sub, nameBn: 'সাধারণ জ্ঞান' };
          }
        }
        if (isClass3) {
          const isEn2 = sub.id === 'sub_3_en3' || isClass3En2Variant(trimmedName);
          if (isEn2 && (trimmedName !== 'ইংরেজী দ্বিতীয় পত্র' || sub.fullMarks !== 50)) {
            changed = true;
            return { ...sub, nameBn: 'ইংরেজী দ্বিতীয় পত্র', fullMarks: 50 };
          }
          const isGk = sub.id === 'sub_3_gk' || trimmedName === 'সাধারণ জ্ঞান';
          if (isGk && sub.fullMarks !== 50) {
            changed = true;
            return { ...sub, nameBn: 'সাধারণ জ্ঞান', fullMarks: 50 };
          }
        }
        if (isClass6) {
          if (
            (sub.id === 'sub_6_bn' ||
              trimmedName === 'বাংলা' ||
              trimmedName === 'বাঙলা ১ম পত্র' ||
              trimmedName === 'বাংলা প্রথম পত্র' ||
              trimmedName === 'বাংলা ১য় পত্র' ||
              trimmedName === 'বাংলা ১য় পত্র') &&
            trimmedName !== 'বাংলা ১ম পত্র'
          ) {
            changed = true;
            return { ...sub, nameBn: 'বাংলা ১ম পত্র' };
          }
          if (
            (sub.id === 'sub_6_en' ||
              trimmedName === 'ইংরেজি' ||
              trimmedName === 'ইংরেজী' ||
              trimmedName === 'ইংরেজি ১ম পত্র' ||
              trimmedName === 'ইংরেজি প্রথম পত্র' ||
              trimmedName === 'ইংরেজী প্রথম পত্র' ||
              trimmedName === 'ইংরেজি ১য় পত্র' ||
              trimmedName === 'ইংরেজী ১য় পত্র') &&
            trimmedName !== 'ইংরেজী ১ম পত্র'
          ) {
            changed = true;
            return { ...sub, nameBn: 'ইংরেজী ১ম পত্র' };
          }
          if (
            (sub.id === 'sub_6_sci' || trimmedName === 'বিজ্ঞান অনুসন্ধান ও অনুশীলন') &&
            trimmedName !== 'বিজ্ঞান'
          ) {
            changed = true;
            return { ...sub, nameBn: 'বিজ্ঞান' };
          }
          if (
            (sub.id === 'sub_6_hist' || trimmedName === 'ইতিহাস ও সামাজিক বিজ্ঞান') &&
            trimmedName !== 'বাংলাদেশ ও বিশ্ব পরিচয়'
          ) {
            changed = true;
            return { ...sub, nameBn: 'বাংলাদেশ ও বিশ্ব পরিচয়' };
          }
          if (
            (sub.id === 'sub_6_rel' || trimmedName === 'ধর্ম ও নৈতিক শিক্ষা') &&
            trimmedName !== 'ইসলাম শিক্ষা'
          ) {
            changed = true;
            return { ...sub, nameBn: 'ইসলাম শিক্ষা' };
          }
          if (
            (sub.id === 'sub_6_ict' || trimmedName === 'ডিজিটাল প্রযুক্তি') &&
            trimmedName !== 'তথ্য ও যোগাযোগ প্রযুক্তি'
          ) {
            changed = true;
            return { ...sub, nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' };
          }
        }
        if (isClass7) {
          if (
            (sub.id === 'sub_7_bn' ||
              trimmedName === 'বাংলা' ||
              trimmedName === 'বাঙলা ১ম পত্র' ||
              trimmedName === 'বাংলা প্রথম পত্র' ||
              trimmedName === 'বাংলা ১য় পত্র' ||
              trimmedName === 'বাংলা ১য় পত্র') &&
            (trimmedName !== 'বাংলা ১ম পত্র' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'বাংলা ১ম পত্র', fullMarks: 100 };
          }
          if (
            (sub.id === 'sub_7_bn2' ||
              trimmedName === 'বাংলা ২য় পত্র' ||
              trimmedName === 'বাংলা ২য় পত্র' ||
              trimmedName === 'বাংলা দ্বিতীয় পত্র' ||
              trimmedName === 'বাংলা দ্বিতীয় পত্র') &&
            (trimmedName !== 'বাংলা ২য় পত্র' || sub.fullMarks !== 50)
          ) {
            changed = true;
            return { ...sub, nameBn: 'বাংলা ২য় পত্র', fullMarks: 50 };
          }
          if (
            (sub.id === 'sub_7_en' ||
              trimmedName === 'ইংরেজি' ||
              trimmedName === 'ইংরেজী' ||
              trimmedName === 'ইংরেজি ১ম পত্র' ||
              trimmedName === 'ইংরেজি প্রথম পত্র' ||
              trimmedName === 'ইংরেজী প্রথম পত্র' ||
              trimmedName === 'ইংরেজি ১য় পত্র' ||
              trimmedName === 'ইংরেজী ১য় পত্র') &&
            (trimmedName !== 'ইংরেজী ১ম পত্র' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'ইংরেজী ১ম পত্র', fullMarks: 100 };
          }
          if (
            (sub.id === 'sub_7_en2' ||
              trimmedName === 'ইংরেজি ২য় পত্র' ||
              trimmedName === 'ইংরেজি ২য় পত্র' ||
              trimmedName === 'ইংরেজী ২য় পত্র' ||
              trimmedName === 'ইংরেজী ২য় পত্র' ||
              trimmedName === 'ইংরেজি দ্বিতীয় পত্র' ||
              trimmedName === 'ইংরেজি দ্বিতীয় পত্র' ||
              trimmedName === 'ইংরেজী দ্বিতীয় পত্র' ||
              trimmedName === 'ইংরেজী দ্বিতীয় পত্র') &&
            (trimmedName !== 'ইংরেজী ২য় পত্র' || sub.fullMarks !== 50)
          ) {
            changed = true;
            return { ...sub, nameBn: 'ইংরেজী ২য় পত্র', fullMarks: 50 };
          }
          if (
            (sub.id === 'sub_7_math' || trimmedName === 'গণিত') &&
            (trimmedName !== 'গণিত' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'গণিত', fullMarks: 100 };
          }
          if (
            (sub.id === 'sub_7_sci' || trimmedName === 'বিজ্ঞান অনুসন্ধান ও অনুশীলন') &&
            (trimmedName !== 'বিজ্ঞান' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'বিজ্ঞান', fullMarks: 100 };
          }
          if (
            (sub.id === 'sub_7_bgs' ||
              trimmedName === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
              trimmedName === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
              trimmedName === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
              trimmedName === 'বাংলাদেশ ও বিশ্ব পরিচয়') &&
            (trimmedName !== 'বাংলাদেশ ও বিশ্ব পরিচয়' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'বাংলাদেশ ও বিশ্ব পরিচয়', fullMarks: 100 };
          }
          if (
            (sub.id === 'sub_7_rel' ||
              trimmedName === 'ধর্ম ও নৈতিক শিক্ষা' ||
              trimmedName === 'ইসলাম শিক্ষা' ||
              trimmedName === 'ইসলাম ও নৈতিক শিক্ষা') &&
            (trimmedName !== 'ইসলাম' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'ইসলাম', fullMarks: 100 };
          }
          // CRITICAL: Class 7 renamed sub_7_hist ("ইতিহাস ও সামাজিক বিজ্ঞান") -> "কৃষি" in live marks.
          // Match ONLY sub_7_hist or old history title so newly added "বাংলাদেশ ও বিশ্ব পরিচয়" is untouched.
          if (
            (sub.id === 'sub_7_hist' ||
              trimmedName === 'ইতিহাস ও সামাজিক বিজ্ঞান' ||
              trimmedName === 'কৃষি শিক্ষা' ||
              trimmedName === 'কৃষিশিক্ষা' ||
              trimmedName === 'কৃষিবিজ্ঞান') &&
            (trimmedName !== 'কৃষি' || sub.fullMarks !== 100)
          ) {
            changed = true;
            return { ...sub, nameBn: 'কৃষি', fullMarks: 100 };
          }
          if (
            (sub.id === 'sub_7_ict' ||
              trimmedName === 'ডিজিটাল প্রযুক্তি' ||
              trimmedName === 'তথ্য ও যোগাযোগ প্রযুক্তি') &&
            (trimmedName !== 'আইসিটি' || sub.fullMarks !== 50)
          ) {
            changed = true;
            return { ...sub, nameBn: 'আইসিটি', fullMarks: 50 };
          }
        }
        return sub;
      });

      if (isClass5) {
        const filteredLen = nextSubjects.length;
        nextSubjects = nextSubjects.filter((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return (
            sub?.id !== 'sub_5_rel' &&
            t !== 'ধর্ম ও নৈতিক শিক্ষা' &&
            t !== 'ধর্ম ও নৈতিকশিক্ষা'
          );
        });
        if (nextSubjects.length !== filteredLen) {
          changed = true;
        }

        const class5OrderRank = (sub: (typeof nextSubjects)[number]): number => {
          const id = String(sub?.id || '').trim();
          const name = String(sub?.nameBn || '').trim();
          if (id === 'sub_5_bn' || name === 'বাংলা') return 0;
          if (id === 'sub_5_math' || name === 'প্রাথমিক গণিত' || name === 'গণিত') return 1;
          if (id === 'sub_5_en' || name === 'ইংরেজি' || name === 'ইংরেজী') return 2;
          if (id === 'sub_5_sci' || name === 'প্রাথমিক বিজ্ঞান' || name === 'বিজ্ঞান') return 3;
          if (
            id === 'sub_5_bgs' ||
            name === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্ব পরিচয়'
          ) {
            return 4;
          }
          return 100;
        };

        const sortedClass5 = nextSubjects
          .map((sub, idx) => ({ sub, idx, rank: class5OrderRank(sub) }))
          .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
          .map((x) => x.sub);

        const orderChanged = sortedClass5.some((s, i) => s?.id !== nextSubjects[i]?.id);
        if (orderChanged) {
          changed = true;
          nextSubjects = sortedClass5;
        }
      }

      if (isClass6) {
        const filteredLen = nextSubjects.length;
        nextSubjects = nextSubjects.filter((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return sub?.id !== 'sub_6_health' && t !== 'স্বাস্থ্য সুরক্ষা';
        });
        if (nextSubjects.length !== filteredLen) {
          changed = true;
        }
      }

      if (isClass3) {
        const hasEn2 = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return sub?.id === 'sub_3_en3' || isClass3En2Variant(t);
        });
        if (!hasEn2) {
          changed = true;
          const enIdx = nextSubjects.findIndex(
            (sub) => sub?.id === 'sub_3_en' || String(sub?.nameBn || '').trim().startsWith('ইংরেজি')
          );
          const en2Subject = {
            id: 'sub_3_en3',
            nameBn: 'ইংরেজী দ্বিতীয় পত্র',
            classId: cls.id || 'class_3',
            fullMarks: 50,
            hasMonthlyExam: true,
          };
          nextSubjects = [...nextSubjects];
          if (enIdx >= 0) {
            nextSubjects.splice(enIdx + 1, 0, en2Subject);
          } else {
            nextSubjects.push(en2Subject);
          }
        }

        const hasGk = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return sub?.id === 'sub_3_gk' || t === 'সাধারণ জ্ঞান';
        });
        if (!hasGk) {
          changed = true;
          nextSubjects = [
            ...nextSubjects,
            {
              id: 'sub_3_gk',
              nameBn: 'সাধারণ জ্ঞান',
              classId: cls.id || 'class_3',
              fullMarks: 50,
              hasMonthlyExam: true,
            },
          ];
        }
      }

      if (isClass6) {
        const hasBn2 = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return (
            sub?.id === 'sub_6_bn2' ||
            t === 'বাংলা ২য় পত্র' ||
            t === 'বাংলা ২য় পত্র' ||
            t === 'বাংলা দ্বিতীয় পত্র' ||
            t === 'বাংলা দ্বিতীয় পত্র'
          );
        });
        if (!hasBn2) {
          changed = true;
          const bnIdx = nextSubjects.findIndex(
            (sub) => sub?.id === 'sub_6_bn' || String(sub?.nameBn || '').trim() === 'বাংলা'
          );
          const bn2Sub = {
            id: 'sub_6_bn2',
            nameBn: 'বাংলা ২য় পত্র',
            classId: cls.id || 'class_6',
            fullMarks: 50,
            hasMonthlyExam: true,
          };
          nextSubjects = [...nextSubjects];
          if (bnIdx >= 0) {
            nextSubjects.splice(bnIdx + 1, 0, bn2Sub);
          } else {
            nextSubjects.push(bn2Sub);
          }
        }

        const hasEn2 = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return (
            sub?.id === 'sub_6_en2' ||
            t === 'ইংরেজী ২য় পত্র' ||
            t === 'ইংরেজী ২য় পত্র' ||
            t === 'ইংরেজি ২য় পত্র' ||
            t === 'ইংরেজি ২য় পত্র' ||
            t === 'ইংরেজী দ্বিতীয় পত্র' ||
            t === 'ইংরেজী দ্বিতীয় পত্র' ||
            t === 'ইংরেজি দ্বিতীয় পত্র' ||
            t === 'ইংরেজি দ্বিতীয় পত্র'
          );
        });
        if (!hasEn2) {
          changed = true;
          const enIdx = nextSubjects.findIndex(
            (sub) => sub?.id === 'sub_6_en' || String(sub?.nameBn || '').trim().startsWith('ইংরেজি')
          );
          const en2Sub = {
            id: 'sub_6_en2',
            nameBn: 'ইংরেজী ২য় পত্র',
            classId: cls.id || 'class_6',
            fullMarks: 50,
            hasMonthlyExam: true,
          };
          nextSubjects = [...nextSubjects];
          if (enIdx >= 0) {
            nextSubjects.splice(enIdx + 1, 0, en2Sub);
          } else {
            nextSubjects.push(en2Sub);
          }
        }

        const hasAgri = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return sub?.id === 'sub_6_agri' || t === 'কৃষি শিক্ষা' || t === 'কৃষিশিক্ষা' || t === 'কৃষিবিজ্ঞান';
        });
        if (!hasAgri) {
          changed = true;
          nextSubjects = [
            ...nextSubjects,
            {
              id: 'sub_6_agri',
              nameBn: 'কৃষি শিক্ষা',
              classId: cls.id || 'class_6',
              fullMarks: 50,
              hasMonthlyExam: true,
            },
          ];
        }

        const class6OrderRank = (sub: (typeof nextSubjects)[number]): number => {
          const id = String(sub?.id || '').trim();
          const name = String(sub?.nameBn || '').trim();
          if (id === 'sub_6_bn' || name === 'বাংলা ১ম পত্র' || name === 'বাংলা') return 0;
          if (
            id === 'sub_6_bn2' ||
            name === 'বাংলা ২য় পত্র' ||
            name === 'বাংলা ২য় পত্র' ||
            name === 'বাংলা দ্বিতীয় পত্র' ||
            name === 'বাংলা দ্বিতীয় পত্র'
          ) {
            return 1;
          }
          if (
            id === 'sub_6_en' ||
            name === 'ইংরেজী ১ম পত্র' ||
            name === 'ইংরেজি ১ম পত্র' ||
            name === 'ইংরেজি' ||
            name === 'ইংরেজী'
          ) {
            return 2;
          }
          if (
            id === 'sub_6_en2' ||
            name === 'ইংরেজী ২য় পত্র' ||
            name === 'ইংরেজী ২য় পত্র' ||
            name === 'ইংরেজি ২য় পত্র' ||
            name === 'ইংরেজি ২য় পত্র'
          ) {
            return 3;
          }
          if (id === 'sub_6_math' || name === 'গণিত') return 4;
          if (id === 'sub_6_sci' || name === 'বিজ্ঞান') return 5;
          if (
            id === 'sub_6_hist' ||
            name === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্বপরিচয়'
          ) {
            return 6;
          }
          if (id === 'sub_6_rel' || name === 'ইসলাম শিক্ষা') return 7;
          if (id === 'sub_6_agri' || name === 'কৃষি শিক্ষা' || name === 'কৃষিশিক্ষা' || name === 'কৃষিবিজ্ঞান') {
            return 8;
          }
          if (id === 'sub_6_ict' || name === 'তথ্য ও যোগাযোগ প্রযুক্তি') return 9;
          return 100;
        };

        const sortedClass6 = nextSubjects
          .map((sub, idx) => ({ sub, idx, rank: class6OrderRank(sub) }))
          .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
          .map((x) => x.sub);

        const class6OrderChanged = sortedClass6.some((s, i) => s?.id !== nextSubjects[i]?.id);
        if (class6OrderChanged) {
          changed = true;
          nextSubjects = sortedClass6;
        }
      }

      if (isClass7) {
        const filteredLen = nextSubjects.length;
        nextSubjects = nextSubjects.filter((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return sub?.id !== 'sub_7_health' && t !== 'স্বাস্থ্য সুরক্ষা';
        });
        if (nextSubjects.length !== filteredLen) {
          changed = true;
        }

        const hasBn2 = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return (
            sub?.id === 'sub_7_bn2' ||
            t === 'বাংলা ২য় পত্র' ||
            t === 'বাংলা ২য় পত্র' ||
            t === 'বাংলা দ্বিতীয় পত্র' ||
            t === 'বাংলা দ্বিতীয় পত্র'
          );
        });
        if (!hasBn2) {
          changed = true;
          nextSubjects = [
            ...nextSubjects,
            {
              id: 'sub_7_bn2',
              nameBn: 'বাংলা ২য় পত্র',
              classId: cls.id || 'class_7',
              fullMarks: 50,
              hasMonthlyExam: true,
            },
          ];
        }

        const hasEn2 = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return (
            sub?.id === 'sub_7_en2' ||
            t === 'ইংরেজী ২য় পত্র' ||
            t === 'ইংরেজী ২য় পত্র' ||
            t === 'ইংরেজি ২য় পত্র' ||
            t === 'ইংরেজি ২য় পত্র' ||
            t === 'ইংরেজী দ্বিতীয় পত্র' ||
            t === 'ইংরেজী দ্বিতীয় পত্র' ||
            t === 'ইংরেজি দ্বিতীয় পত্র' ||
            t === 'ইংরেজি দ্বিতীয় পত্র'
          );
        });
        if (!hasEn2) {
          changed = true;
          nextSubjects = [
            ...nextSubjects,
            {
              id: 'sub_7_en2',
              nameBn: 'ইংরেজী ২য় পত্র',
              classId: cls.id || 'class_7',
              fullMarks: 50,
              hasMonthlyExam: true,
            },
          ];
        }

        const hasBgs = nextSubjects.some((sub) => {
          const t = String(sub?.nameBn || '').trim();
          return (
            sub?.id === 'sub_7_bgs' ||
            t === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            t === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
            t === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            t === 'বাংলাদেশ ও বিশ্বপরিচয়'
          );
        });
        if (!hasBgs) {
          changed = true;
          nextSubjects = [
            ...nextSubjects,
            {
              id: 'sub_7_bgs',
              nameBn: 'বাংলাদেশ ও বিশ্ব পরিচয়',
              classId: cls.id || 'class_7',
              fullMarks: 100,
              hasMonthlyExam: true,
            },
          ];
        }

        const class7OrderRank = (sub: (typeof nextSubjects)[number]): number => {
          const id = String(sub?.id || '').trim();
          const name = String(sub?.nameBn || '').trim();
          if (id === 'sub_7_bn' || name === 'বাংলা ১ম পত্র' || name === 'বাংলা') return 0;
          if (
            id === 'sub_7_bn2' ||
            name === 'বাংলা ২য় পত্র' ||
            name === 'বাংলা ২য় পত্র' ||
            name === 'বাংলা দ্বিতীয় পত্র' ||
            name === 'বাংলা দ্বিতীয় পত্র'
          ) {
            return 1;
          }
          if (
            id === 'sub_7_en' ||
            name === 'ইংরেজী ১ম পত্র' ||
            name === 'ইংরেজি ১ম পত্র' ||
            name === 'ইংরেজি' ||
            name === 'ইংরেজী'
          ) {
            return 2;
          }
          if (
            id === 'sub_7_en2' ||
            name === 'ইংরেজী ২য় পত্র' ||
            name === 'ইংরেজী ২য় পত্র' ||
            name === 'ইংরেজি ২য় পত্র' ||
            name === 'ইংরেজি ২য় পত্র'
          ) {
            return 3;
          }
          if (id === 'sub_7_math' || name === 'গণিত') return 4;
          if (id === 'sub_7_sci' || name === 'বিজ্ঞান') return 5;
          if (
            id === 'sub_7_bgs' ||
            name === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্বপরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্ব পরিচয়' ||
            name === 'বাংলাদেশ ও বিশ্বপরিচয়'
          ) {
            return 6;
          }
          if (id === 'sub_7_rel' || name === 'ইসলাম' || name === 'ইসলাম শিক্ষা') return 7;
          if (
            id === 'sub_7_hist' ||
            name === 'কৃষি' ||
            name === 'কৃষি শিক্ষা' ||
            name === 'কৃষিশিক্ষা' ||
            name === 'কৃষিবিজ্ঞান'
          ) {
            return 8;
          }
          if (
            id === 'sub_7_ict' ||
            name === 'আইসিটি' ||
            name === 'ডিজিটাল প্রযুক্তি' ||
            name === 'তথ্য ও যোগাযোগ প্রযুক্তি'
          ) {
            return 9;
          }
          return 100;
        };

        const sortedClass7 = nextSubjects
          .map((sub, idx) => ({ sub, idx, rank: class7OrderRank(sub) }))
          .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
          .map((x) => x.sub);

        const class7OrderChanged = sortedClass7.some((s, i) => s?.id !== nextSubjects[i]?.id);
        if (class7OrderChanged) {
          changed = true;
          nextSubjects = sortedClass7;
        }
      }

      return changed ? { ...cls, defaultSubjects: nextSubjects } : cls;
    });

  if (normalized.length > 0) {
    let addedSecondary = false;
    for (const secCls of DEFAULT_CLASS_9_AND_10) {
      const exists = normalized.some(
        (c) => c.id === secCls.id || c.numericOrder === secCls.numericOrder
      );
      if (!exists) {
        normalized.push({
          ...secCls,
          defaultSubjects: secCls.defaultSubjects.map((s) => ({ ...s })),
        });
        addedSecondary = true;
      }
    }
    if (addedSecondary) {
      normalized.sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99));
    }
  }

  return normalized;
}

/**
 * Safely reconnects orphaned Class 7 custom-ID subject marks (if they still exist in live
 * examRecords after the Class 7 subject list reset) back to the active restored subject IDs
 * for বাংলা ২য় পত্র, ইংরেজী ২য় পত্র, and বাংলাদেশ ও বিশ্ব পরিচয়.
 * Strictly non-destructive: never removes original keys and never overwrites non-empty target marks.
 */
export function reconcileClass7OrphanExamMarks(
  examRecords: Record<string, StudentExamRecord>,
  classesList: SchoolClass[]
): { records: Record<string, StudentExamRecord>; changed: boolean } {
  const class7 = Array.isArray(classesList)
    ? classesList.find((c) => c?.id === 'class_7' || c?.numericOrder === 7)
    : undefined;
  if (!class7 || !Array.isArray(class7.defaultSubjects) || !examRecords) {
    return { records: examRecords, changed: false };
  }

  const activeIds = new Set(class7.defaultSubjects.map((s) => String(s?.id || '').trim()).filter(Boolean));
  const findTargetId = (preferredId: string, names: string[]): string | null => {
    const match = class7.defaultSubjects.find((s) => {
      const id = String(s?.id || '').trim();
      const name = String(s?.nameBn || '').trim();
      return id === preferredId || names.includes(name);
    });
    return match ? match.id : null;
  };

  const targetBn2 = findTargetId('sub_7_bn2', [
    'বাংলা ২য় পত্র',
    'বাংলা ২য় পত্র',
    'বাংলা দ্বিতীয় পত্র',
    'বাংলা দ্বিতীয় পত্র',
  ]);
  const targetEn2 = findTargetId('sub_7_en2', [
    'ইংরেজী ২য় পত্র',
    'ইংরেজী ২য় পত্র',
    'ইংরেজি ২য় পত্র',
    'ইংরেজি ২য় পত্র',
  ]);
  const targetBgs = findTargetId('sub_7_bgs', [
    'বাংলাদেশ ও বিশ্ব পরিচয়',
    'বাংলাদেশ ও বিশ্বপরিচয়',
    'বাংলাদেশ ও বিশ্ব পরিচয়',
    'বাংলাদেশ ও বিশ্বপরিচয়',
  ]);

  const class7Records = Object.values(examRecords).filter(
    (r) => r && r.classId === class7.id && r.marks && typeof r.marks === 'object'
  );
  if (class7Records.length === 0) {
    return { records: examRecords, changed: false };
  }

  const isEmptyMark = (m: any) =>
    !m || (m.examMarks === null && m.monthlyMarks20 === null && m.totalMarks === null);

  const orphanKeys = new Set<string>();
  for (const rec of class7Records) {
    for (const key of Object.keys(rec.marks)) {
      if (!activeIds.has(key) && !isEmptyMark(rec.marks[key])) {
        orphanKeys.add(key);
      }
    }
  }
  if (orphanKeys.size === 0) {
    return { records: examRecords, changed: false };
  }

  const approxEq = (a: unknown, b: number) =>
    typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) < 0.15;

  const keyToTarget: Record<string, string> = {};
  const annualRecords = class7Records.filter((r) => r.examId === 'term_annual');

  for (const rec of annualRecords) {
    for (const key of orphanKeys) {
      if (keyToTarget[key]) continue;
      const m = rec.marks[key];
      if (!m) continue;
      if (
        targetBn2 &&
        approxEq(m.examMarks, 47) &&
        approxEq(m.monthlyMarks20, 10) &&
        approxEq(m.totalMarks, 47.6)
      ) {
        keyToTarget[key] = targetBn2;
      } else if (
        targetEn2 &&
        approxEq(m.examMarks, 40) &&
        approxEq(m.monthlyMarks20, 9) &&
        approxEq(m.totalMarks, 41)
      ) {
        keyToTarget[key] = targetEn2;
      } else if (
        targetBgs &&
        approxEq(m.examMarks, 72) &&
        approxEq(m.monthlyMarks20, 8) &&
        approxEq(m.totalMarks, 65.6)
      ) {
        keyToTarget[key] = targetBgs;
      }
    }
  }

  const mappedKeys = Object.keys(keyToTarget);
  if (mappedKeys.length === 0) {
    return { records: examRecords, changed: false };
  }

  let changed = false;
  const nextRecords: Record<string, StudentExamRecord> = { ...examRecords };
  for (const rec of class7Records) {
    let recChanged = false;
    let nextMarks = rec.marks;
    for (const srcKey of mappedKeys) {
      const targetId = keyToTarget[srcKey];
      const srcMark = rec.marks[srcKey];
      if (!srcMark || isEmptyMark(srcMark)) continue;
      if (!isEmptyMark(nextMarks[targetId])) continue;
      if (!recChanged) {
        nextMarks = { ...rec.marks };
        recChanged = true;
      }
      nextMarks[targetId] = { ...srcMark, subjectId: targetId };
    }
    if (recChanged) {
      changed = true;
      nextRecords[rec.id] = { ...rec, marks: nextMarks };
    }
  }

  return changed ? { records: nextRecords, changed: true } : { records: examRecords, changed: false };
}

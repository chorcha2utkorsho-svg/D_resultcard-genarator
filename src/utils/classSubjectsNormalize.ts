import { SchoolClass } from '../types';

/**
 * Normalizes known curriculum subject renames so existing localStorage / server DB
 * class configurations automatically stay synchronized with updated official subject titles:
 * - Play class (#4, sub_play_gk): "সাধারণ জ্ঞান ও মৌখিক" -> "আরবি"
 * - Class 2 (#5, sub_2_gk): "সাধারণ জ্ঞান ও অঙ্কন" -> "সাধারণ জ্ঞান"
 */
export function normalizeSchoolClassesSubjects(classesList: SchoolClass[]): SchoolClass[] {
  if (!Array.isArray(classesList)) return [];
  return classesList.map((cls) => {
    if (!cls || !Array.isArray(cls.defaultSubjects)) return cls;
    const isPlay = cls.id === 'class_play' || cls.numericOrder === 0;
    const isClass2 = cls.id === 'class_2' || cls.numericOrder === 2;
    if (!isPlay && !isClass2) return cls;

    let changed = false;
    const nextSubjects = cls.defaultSubjects.map((sub, idx) => {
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
      return sub;
    });

    return changed ? { ...cls, defaultSubjects: nextSubjects } : cls;
  });
}

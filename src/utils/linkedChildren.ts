import { LinkedChildSummary, SchoolClass, StaffAccount, Student } from '../types';
import { getStudentPortalId, normalizeBengaliDigits } from './bengali';

export function normalizeGuardianPhoneTail(phone?: string | null): string {
  if (!phone) return '';
  const digits = normalizeBengaliDigits(String(phone)).replace(/\D/g, '');
  if (digits.length < 8) return '';
  return digits.slice(-8);
}

function getStudentParentPhoneTails(student: Student): string[] {
  const candidates = [
    student.guardianPhone,
    student.fatherPhone,
    student.motherPhone,
    student.emergencyPhone,
  ];
  const tails = new Set<string>();
  for (const ph of candidates) {
    const tail = normalizeGuardianPhoneTail(ph);
    if (tail) tails.add(tail);
  }
  return Array.from(tails);
}

function toLinkedChildSummary(student: Student, classes: SchoolClass[]): LinkedChildSummary {
  const cls = classes.find((c) => c.id === student.classId);
  return {
    studentId: student.id,
    nameBn: student.nameBn,
    classId: student.classId,
    classNameBn: cls?.nameBn || student.classId,
    roll: Number(student.roll) || 0,
    portalCode: getStudentPortalId(student),
  };
}

export function resolveLinkedChildrenForAccount(params: {
  students: Student[];
  classes: SchoolClass[];
  primaryStudent?: Student | null;
  staffAccount?: Partial<StaffAccount> | null;
}): LinkedChildSummary[] {
  const { students, classes, primaryStudent, staffAccount } = params;
  if (!Array.isArray(students) || students.length === 0) return [];

  const resultMap = new Map<string, LinkedChildSummary>();

  const addIfFound = (std?: Student | null) => {
    if (!std || !std.id || resultMap.has(std.id)) return;
    resultMap.set(std.id, toLinkedChildSummary(std, classes));
  };

  if (primaryStudent) {
    addIfFound(primaryStudent);
    const parentTails = new Set(getStudentParentPhoneTails(primaryStudent));
    if (parentTails.size > 0) {
      const siblings = students
        .filter((s) => {
          if (!s || !s.id || s.id === primaryStudent.id) return false;
          const stdTails = getStudentParentPhoneTails(s);
          return stdTails.some((t) => parentTails.has(t));
        })
        .sort((a, b) => a.classId.localeCompare(b.classId) || (Number(a.roll) || 0) - (Number(b.roll) || 0));
      for (const sib of siblings) {
        addIfFound(sib);
      }
    }
    return Array.from(resultMap.values());
  }

  if (staffAccount) {
    // 1) Explicit admin-linked student IDs
    const explicitIds = Array.isArray(staffAccount.linkedStudentIds)
      ? staffAccount.linkedStudentIds
      : [];
    for (const sid of explicitIds) {
      const found = students.find((s) => s.id === sid);
      addIfFound(found);
    }

    // 2) Verified >=8-digit phone match between staff phone and student parent/guardian phones
    const staffPhoneTail = normalizeGuardianPhoneTail(staffAccount.phone);
    if (staffPhoneTail) {
      const phoneMatched = students
        .filter((s) => {
          if (!s || !s.id) return false;
          const stdTails = [
            ...getStudentParentPhoneTails(s),
            normalizeGuardianPhoneTail(s.emergencyPhone),
          ].filter(Boolean);
          return stdTails.includes(staffPhoneTail);
        })
        .sort((a, b) => a.classId.localeCompare(b.classId) || (Number(a.roll) || 0) - (Number(b.roll) || 0));
      for (const m of phoneMatched) {
        addIfFound(m);
      }
    }
  }

  return Array.from(resultMap.values());
}

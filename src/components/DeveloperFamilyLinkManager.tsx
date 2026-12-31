import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { Student } from '../types';
import {
  getStudentPortalId,
  normalizeBengaliDigits,
  toBengaliNumber,
  toBengaliRoll,
} from '../utils/bengali';
import { normalizeGuardianPhoneTail } from '../utils/linkedChildren';

interface FamilyGroup {
  tailKey: string;
  displayPhone: string;
  members: Student[];
  matchedStaffNames: string[];
}

function getPreferredPhone(student: Student): string {
  return (
    student.guardianPhone?.trim() ||
    student.fatherPhone?.trim() ||
    student.motherPhone?.trim() ||
    ''
  );
}

function normalizePhoneForStorage(raw: string): string {
  const digits = normalizeBengaliDigits(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  return digits;
}

export const DeveloperFamilyLinkManager: React.FC = () => {
  const { students, classes, staffAccounts, updateStudent, selectedYear } = useSchool();

  const [primarySearch, setPrimarySearch] = useState('');
  const [siblingSearch, setSiblingSearch] = useState('');
  const [primaryStudentId, setPrimaryStudentId] = useState<string>('');
  const [selectedSiblingIds, setSelectedSiblingIds] = useState<string[]>([]);
  const [familyPhoneInput, setFamilyPhoneInput] = useState<string>('');
  const [familyListSearch, setFamilyListSearch] = useState<string>('');

  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [confirmUnlinkKey, setConfirmUnlinkKey] = useState<string | null>(null);
  const [busyUnlinkId, setBusyUnlinkId] = useState<string | null>(null);

  const classMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cls of classes) {
      map.set(cls.id, cls.nameBn);
    }
    return map;
  }, [classes]);

  const classOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const cls of classes) {
      map.set(cls.id, cls.numericOrder ?? 99);
    }
    return map;
  }, [classes]);

  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => {
      const orderDiff = (classOrderMap.get(a.classId) ?? 99) - (classOrderMap.get(b.classId) ?? 99);
      if (orderDiff !== 0) return orderDiff;
      return (Number(a.roll) || 0) - (Number(b.roll) || 0);
    });
  }, [students, classOrderMap]);

  const primaryStudent = useMemo(
    () => sortedStudents.find((s) => s.id === primaryStudentId) || null,
    [sortedStudents, primaryStudentId]
  );

  // Build live family groups using the exact same >=8-digit tail matching rule as linkedChildren.ts
  const familyGroups = useMemo<FamilyGroup[]>(() => {
    const byTail = new Map<string, { phones: string[]; studentIds: Set<string>; members: Student[] }>();

    for (const std of sortedStudents) {
      const candidatePhones = [std.guardianPhone, std.fatherPhone, std.motherPhone, std.emergencyPhone]
        .map((p) => (p || '').trim())
        .filter(Boolean);
      const seenTailsForStudent = new Set<string>();

      for (const phone of candidatePhones) {
        const tail = normalizeGuardianPhoneTail(phone);
        if (!tail || seenTailsForStudent.has(tail)) continue;
        seenTailsForStudent.add(tail);

        let entry = byTail.get(tail);
        if (!entry) {
          entry = { phones: [], studentIds: new Set(), members: [] };
          byTail.set(tail, entry);
        }
        if (!entry.phones.includes(phone)) {
          entry.phones.push(phone);
        }
        if (!entry.studentIds.has(std.id)) {
          entry.studentIds.add(std.id);
          entry.members.push(std);
        }
      }
    }

    const groups: FamilyGroup[] = [];
    for (const [tailKey, data] of byTail.entries()) {
      if (data.members.length < 2) continue;
      const matchedStaffNames = staffAccounts
        .filter((st) => normalizeGuardianPhoneTail(st.phone) === tailKey)
        .map((st) => `${st.nameBn}${st.designationBn ? ` (${st.designationBn})` : ''}`);

      groups.push({
        tailKey,
        displayPhone: data.phones[0] || tailKey,
        members: data.members,
        matchedStaffNames,
      });
    }

    return groups.sort((a, b) => b.members.length - a.members.length || a.displayPhone.localeCompare(b.displayPhone));
  }, [sortedStudents, staffAccounts]);

  const totalLinkedSiblingStudents = useMemo(() => {
    const ids = new Set<string>();
    for (const grp of familyGroups) {
      for (const m of grp.members) ids.add(m.id);
    }
    return ids.size;
  }, [familyGroups]);

  const primarySearchResults = useMemo(() => {
    const q = primarySearch.trim().toLowerCase();
    const qDigits = normalizeBengaliDigits(primarySearch).replace(/\D/g, '');
    return sortedStudents
      .filter((s) => {
        if (!q) return true;
        const clsName = (classMap.get(s.classId) || '').toLowerCase();
        const portalId = getStudentPortalId(s).toLowerCase();
        const phoneStr = `${s.guardianPhone || ''} ${s.fatherPhone || ''} ${s.motherPhone || ''}`;
        return (
          s.nameBn.toLowerCase().includes(q) ||
          (s.nameEn || '').toLowerCase().includes(q) ||
          (s.fatherNameBn || '').toLowerCase().includes(q) ||
          clsName.includes(q) ||
          portalId.includes(q) ||
          String(s.roll || '') === qDigits ||
          (qDigits.length >= 3 && normalizeBengaliDigits(phoneStr).replace(/\D/g, '').includes(qDigits))
        );
      })
      .slice(0, 12);
  }, [sortedStudents, primarySearch, classMap]);

  const siblingSearchResults = useMemo(() => {
    const q = siblingSearch.trim().toLowerCase();
    const qDigits = normalizeBengaliDigits(siblingSearch).replace(/\D/g, '');
    return sortedStudents
      .filter((s) => {
        if (s.id === primaryStudentId) return false;
        if (selectedSiblingIds.includes(s.id)) return false;
        if (!q) return true;
        const clsName = (classMap.get(s.classId) || '').toLowerCase();
        const portalId = getStudentPortalId(s).toLowerCase();
        const phoneStr = `${s.guardianPhone || ''} ${s.fatherPhone || ''} ${s.motherPhone || ''}`;
        return (
          s.nameBn.toLowerCase().includes(q) ||
          (s.nameEn || '').toLowerCase().includes(q) ||
          (s.fatherNameBn || '').toLowerCase().includes(q) ||
          clsName.includes(q) ||
          portalId.includes(q) ||
          String(s.roll || '') === qDigits ||
          (qDigits.length >= 3 && normalizeBengaliDigits(phoneStr).replace(/\D/g, '').includes(qDigits))
        );
      })
      .slice(0, 12);
  }, [sortedStudents, siblingSearch, primaryStudentId, selectedSiblingIds, classMap]);

  const filteredFamilyGroups = useMemo(() => {
    const q = familyListSearch.trim().toLowerCase();
    const qDigits = normalizeBengaliDigits(familyListSearch).replace(/\D/g, '');
    if (!q) return familyGroups;
    return familyGroups.filter((grp) => {
      if (grp.displayPhone.toLowerCase().includes(q)) return true;
      if (qDigits.length >= 3 && normalizeBengaliDigits(grp.displayPhone).replace(/\D/g, '').includes(qDigits)) {
        return true;
      }
      return grp.members.some((m) => {
        const clsName = (classMap.get(m.classId) || '').toLowerCase();
        return (
          m.nameBn.toLowerCase().includes(q) ||
          (m.fatherNameBn || '').toLowerCase().includes(q) ||
          clsName.includes(q) ||
          getStudentPortalId(m).toLowerCase().includes(q)
        );
      });
    });
  }, [familyGroups, familyListSearch, classMap]);

  const handleSelectPrimaryStudent = (std: Student) => {
    setPrimaryStudentId(std.id);
    setSelectedSiblingIds((prev) => prev.filter((id) => id !== std.id));
    const existingPhone = getPreferredPhone(std);
    if (existingPhone) {
      setFamilyPhoneInput(existingPhone);
    }
    setStatusMessage(null);
  };

  const handleToggleSibling = (std: Student) => {
    setSelectedSiblingIds((prev) => {
      if (prev.includes(std.id)) return prev.filter((id) => id !== std.id);
      return [...prev, std.id];
    });
    if (!familyPhoneInput.trim()) {
      const siblingPhone = getPreferredPhone(std);
      if (siblingPhone) setFamilyPhoneInput(siblingPhone);
    }
    setStatusMessage(null);
  };

  const handleAddAnotherToExistingFamily = (grp: FamilyGroup) => {
    const anchor = grp.members[0];
    if (!anchor) return;
    setPrimaryStudentId(anchor.id);
    setFamilyPhoneInput(grp.displayPhone);
    setSelectedSiblingIds([]);
    setSiblingSearch('');
    setStatusMessage({
      ok: true,
      text: `${grp.displayPhone} নম্বরভুক্ত পরিবারের সাথে যুক্ত করতে নিচ থেকে নতুন সন্তান নির্বাচন করুন।`,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLinkFamily = async () => {
    if (!primaryStudent) {
      setStatusMessage({ ok: false, text: 'প্রথমে প্রথম শিক্ষার্থী নির্বাচন করুন।' });
      return;
    }
    if (selectedSiblingIds.length === 0) {
      setStatusMessage({ ok: false, text: 'একই পরিবারের অন্তত আরেকজন শিক্ষার্থী নির্বাচন করুন।' });
      return;
    }
    const normalizedPhone = normalizePhoneForStorage(familyPhoneInput);
    const tail = normalizeGuardianPhoneTail(normalizedPhone);
    if (!tail || normalizedPhone.length < 10) {
      setStatusMessage({
        ok: false,
        text: 'সঠিক অভিভাবক মোবাইল নম্বর লিখুন (কমপক্ষে ১০–১১ ডিজিট, যেমন: 017XXXXXXXX)।',
      });
      return;
    }

    setIsSaving(true);
    setStatusMessage(null);
    try {
      const targets = [
        primaryStudent,
        ...selectedSiblingIds
          .map((id) => sortedStudents.find((s) => s.id === id))
          .filter((s): s is Student => Boolean(s)),
      ];

      // Include any existing family members sharing this phone tail so all siblings share guardian cloud UIDs
      const existingSameTailMembers = sortedStudents.filter((s) => {
        if (targets.some((t) => t.id === s.id)) return false;
        const phones = [s.guardianPhone, s.fatherPhone, s.motherPhone, s.emergencyPhone];
        return phones.some((ph) => normalizeGuardianPhoneTail(ph) === tail);
      });
      const sharedFamilyPool = [...targets, ...existingSameTailMembers];
      const sharedGuardianUidSet = new Set<string>();
      for (const m of sharedFamilyPool) {
        if (typeof m.guardianUid === 'string' && m.guardianUid.trim()) {
          sharedGuardianUidSet.add(m.guardianUid.trim());
        }
        if (Array.isArray(m.guardianUids)) {
          for (const u of m.guardianUids) {
            if (typeof u === 'string' && u.trim()) sharedGuardianUidSet.add(u.trim());
          }
        }
      }
      const sharedGuardianUids = Array.from(sharedGuardianUidSet).slice(0, 10);

      let updatedCount = 0;
      for (const std of targets) {
        const ok = await updateStudent({
          ...std,
          guardianPhone: normalizedPhone,
          ...(sharedGuardianUids.length > 0
            ? {
                guardianUid: std.guardianUid || sharedGuardianUids[0],
                guardianUids: sharedGuardianUids,
              }
            : {}),
        });
        if (ok) updatedCount += 1;
      }
      for (const sib of existingSameTailMembers) {
        const sibUids = Array.isArray(sib.guardianUids) ? sib.guardianUids : [];
        const needsUidSync =
          sharedGuardianUids.length > 0 &&
          (sharedGuardianUids.some((u) => !sibUids.includes(u)) || !sib.guardianUid);
        if (needsUidSync) {
          await updateStudent({
            ...sib,
            guardianUid: sib.guardianUid || sharedGuardianUids[0],
            guardianUids: sharedGuardianUids,
          });
        }
      }

      if (updatedCount === targets.length) {
        setStatusMessage({
          ok: true,
          text: `সফলভাবে ${toBengaliNumber(targets.length)} জন শিক্ষার্থীকে একই পরিবারে (${toBengaliNumber(normalizedPhone)}) যুক্ত করা হয়েছে। অভিভাবকের অ্যাপে এখন সবাইকে একসাথে দেখা যাবে।`,
        });
        setSelectedSiblingIds([]);
        setSiblingSearch('');
      } else {
        setStatusMessage({
          ok: false,
          text: `${toBengaliNumber(targets.length)} জনের মধ্যে ${toBengaliNumber(updatedCount)} জনের তথ্য সংরক্ষণ হয়েছে। অনুগ্রহ করে ইন্টারনেট/সিঙ্ক পরীক্ষা করে আবার চেষ্টা করুন।`,
        });
      }
    } catch {
      setStatusMessage({
        ok: false,
        text: 'তথ্য সংরক্ষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnlinkMember = async (student: Student, groupTail: string) => {
    setBusyUnlinkId(student.id);
    setStatusMessage(null);
    try {
      const cleanedStudent: Student = {
        ...student,
        guardianPhone:
          normalizeGuardianPhoneTail(student.guardianPhone) === groupTail
            ? ''
            : student.guardianPhone,
        fatherPhone:
          normalizeGuardianPhoneTail(student.fatherPhone) === groupTail
            ? ''
            : student.fatherPhone,
        motherPhone:
          normalizeGuardianPhoneTail(student.motherPhone) === groupTail
            ? ''
            : student.motherPhone,
      };
      const ok = await updateStudent(cleanedStudent);
      if (ok) {
        setStatusMessage({
          ok: true,
          text: `${student.nameBn}-কে এই পরিবারের কমন নম্বর থেকে বিচ্ছিন্ন করা হয়েছে।`,
        });
      } else {
        setStatusMessage({
          ok: false,
          text: `${student.nameBn}-কে বিচ্ছিন্ন করা যায়নি। আবার চেষ্টা করুন।`,
        });
      }
    } catch {
      setStatusMessage({
        ok: false,
        text: 'বিচ্ছিন্ন করার সময় সমস্যা হয়েছে।',
      });
    } finally {
      setBusyUnlinkId(null);
      setConfirmUnlinkKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Official Policy Note */}
      <div className="bg-gradient-to-br from-[#081326] via-[#0F244A] to-[#17366B] rounded-2xl p-5 sm:p-6 text-white border border-sky-400/20">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>একমাত্র ডেভেলপার নিয়ন্ত্রিত অফিসিয়াল কার্যক্রম</span>
              <span aria-hidden="true" className="text-sky-300/60">·</span>
              <span>শিক্ষাবর্ষ {toBengaliNumber(selectedYear)}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-white">
              পরিবার ও একাধিক সন্তান সংযুক্তি
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100/90 max-w-3xl leading-relaxed">
              অভিভাবকের ফোন থেকে নিজে নিজে সন্তান যুক্ত করার সুযোগ বন্ধ করা হয়েছে। এখন কেবল এখান থেকেই একই পরিবারের ভাইবোনদের একসাথে যুক্ত বা বিচ্ছিন্ন করা যাবে। একই পরিবারে একাধিক ভর্তির জন্য বিশেষ ফি ছাড়ের নীতিমালা এলে এখানেই তা যুক্ত করা হবে।
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold font-serif tabular-nums text-white">
                {toBengaliNumber(students.length)}
              </div>
              <div className="text-[11px] text-indigo-100/80 whitespace-nowrap">মোট শিক্ষার্থী</div>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold font-serif tabular-nums text-amber-300">
                {toBengaliNumber(familyGroups.length)}
              </div>
              <div className="text-[11px] text-indigo-100/80 whitespace-nowrap">সংযুক্ত পরিবার</div>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5 text-center">
              <div className="text-lg font-bold font-serif tabular-nums text-emerald-300">
                {toBengaliNumber(totalLinkedSiblingStudents)}
              </div>
              <div className="text-[11px] text-indigo-100/80 whitespace-nowrap">ভাইবোন শিক্ষার্থী</div>
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            statusMessage.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <span className="flex items-center gap-2">
            {statusMessage.ok && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
            <span>{statusMessage.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="বার্তা বন্ধ করুন"
            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Official Sibling Link Builder */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h3 className="text-base font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-indigo-700 shrink-0" />
              <span>নতুন ভাইবোন / একই পরিবারের সন্তান যুক্ত করুন</span>
            </h3>
            <p className="text-xs text-slate-600">
              একটি কমন অভিভাবক মোবাইল নম্বরে দুই বা ততোধিক শিক্ষার্থীকে যুক্ত করলে অভিভাবকের একই অ্যাপে সব সন্তানের ড্যাশবোর্ড একসাথে চালু হবে।
            </p>
          </div>
          <span className="text-xs text-slate-500">
            ফি ছাড় পলিসি: এখনো নির্ধারিত হয়নি
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Step 1: Primary student */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-800">
              ১. প্রথম শিক্ষার্থী নির্বাচন করুন
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={primarySearch}
                onChange={(e) => setPrimarySearch(e.target.value)}
                placeholder="নাম, শ্রেণি, রোল, পিতার নাম বা ফোন লিখুন..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:border-indigo-600 focus:outline-none"
              />
            </div>

            {primaryStudent && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-indigo-950 truncate">
                    {primaryStudent.nameBn}
                  </div>
                  <div className="text-indigo-800/90 truncate">
                    {classMap.get(primaryStudent.classId) || primaryStudent.classId} · রোল{' '}
                    {toBengaliRoll(primaryStudent.roll)} · আইডি {getStudentPortalId(primaryStudent)}
                  </div>
                  <div className="text-indigo-700/80 text-[11px] truncate">
                    বর্তমান ফোন: {getPreferredPhone(primaryStudent) ? toBengaliNumber(getPreferredPhone(primaryStudent)) : 'এন্ট্রি নেই'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPrimaryStudentId('')}
                  className="p-1 text-indigo-700 hover:text-indigo-950 cursor-pointer shrink-0"
                  aria-label="প্রথম শিক্ষার্থী পরিবর্তন করুন"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto bg-white">
              {primarySearchResults.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">কোনো শিক্ষার্থী পাওয়া যায়নি।</div>
              ) : (
                primarySearchResults.map((std) => {
                  const isSelected = std.id === primaryStudentId;
                  const ph = getPreferredPhone(std);
                  return (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => handleSelectPrimaryStudent(std)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                        isSelected ? 'bg-indigo-50 text-indigo-950' : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{std.nameBn}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {classMap.get(std.classId) || std.classId} · রোল {toBengaliRoll(std.roll)}
                          {std.fatherNameBn ? ` · পিতা: ${std.fatherNameBn}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 text-[11px] tabular-nums">
                        <div className={ph ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                          {ph ? toBengaliNumber(ph) : 'ফোন নেই'}
                        </div>
                        <div className="text-slate-400">{getStudentPortalId(std)}</div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Step 2: Additional siblings */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-800">
              ২. একই পরিবারের আরও সন্তান নির্বাচন করুন (একাধিক হতে পারে)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={siblingSearch}
                onChange={(e) => setSiblingSearch(e.target.value)}
                placeholder="ভাইবোনের নাম, শ্রেণি, রোল বা পিতার নাম লিখুন..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {selectedSiblingIds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedSiblingIds.map((id) => {
                  const std = sortedStudents.find((s) => s.id === id);
                  if (!std) return null;
                  return (
                    <div
                      key={id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950"
                    >
                      <span>
                        {std.nameBn} ({classMap.get(std.classId) || std.classId} · {toBengaliRoll(std.roll)})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleSibling(std)}
                        aria-label={`${std.nameBn} বাদ দিন`}
                        className="text-emerald-700 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto bg-white">
              {siblingSearchResults.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">কোনো শিক্ষার্থী পাওয়া যায়নি।</div>
              ) : (
                siblingSearchResults.map((std) => {
                  const ph = getPreferredPhone(std);
                  return (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => handleToggleSibling(std)}
                      className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-emerald-50/60 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{std.nameBn}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {classMap.get(std.classId) || std.classId} · রোল {toBengaliRoll(std.roll)}
                          {std.fatherNameBn ? ` · পিতা: ${std.fatherNameBn}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 text-[11px] tabular-nums">
                        <span className="text-emerald-700 font-bold">+ যোগ করুন</span>
                        <div className="text-slate-400">
                          {ph ? toBengaliNumber(ph) : getStudentPortalId(std)}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Step 3: Shared phone + Confirm */}
        <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 flex-1 max-w-md">
            <label htmlFor="family-common-phone" className="block text-xs font-bold text-slate-800">
              ৩. অভিভাবকের কমন মোবাইল নম্বর (সব সন্তানের সাথে সংযুক্ত হবে)
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="family-common-phone"
                type="tel"
                value={familyPhoneInput}
                onChange={(e) => setFamilyPhoneInput(e.target.value)}
                placeholder="যেমন: 017XXXXXXXX"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:border-[#0F1E3D] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving || !primaryStudent || selectedSiblingIds.length === 0}
            onClick={handleLinkFamily}
            className="px-5 py-2.5 rounded-xl bg-[#0F1E3D] hover:bg-[#193870] disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
          >
            <Link2 className="w-4 h-4 text-amber-300" />
            <span>
              {isSaving
                ? 'সংরক্ষণ হচ্ছে...'
                : `একই পরিবারে যুক্ত করুন (${toBengaliNumber((primaryStudent ? 1 : 0) + selectedSiblingIds.length)} জন)`}
            </span>
          </button>
        </div>
      </section>

      {/* Existing Linked Families Table/List */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>সংযুক্ত পরিবারসমূহ ({toBengaliNumber(familyGroups.length)}টি)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              যেসব শিক্ষার্থীর একই অভিভাবক মোবাইল নম্বর রয়েছে, তারা স্বয়ংক্রিয়ভাবে একই পরিবার হিসেবে নিচে দেখা যাচ্ছে।
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={familyListSearch}
              onChange={(e) => setFamilyListSearch(e.target.value)}
              placeholder="নাম বা মোবাইল নম্বর দিয়ে খুঁজুন..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:border-indigo-600 focus:outline-none"
            />
          </div>
        </div>

        {filteredFamilyGroups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-1">
            <p className="text-sm font-bold text-slate-700">
              {familyGroups.length === 0
                ? 'এখনো কোনো একাধিক সন্তানের পরিবার যুক্ত করা হয়নি।'
                : 'এই অনুসন্ধানে কোনো পরিবার পাওয়া যায়নি।'}
            </p>
            <p className="text-xs text-slate-500">
              উপরের ফর্ম থেকে একই পরিবারের ভাইবোনদের কমন মোবাইল নম্বরে যুক্ত করুন।
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {filteredFamilyGroups.map((grp) => (
              <div
                key={grp.tailKey}
                className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-bold text-[#0F1E3D] flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{toBengaliNumber(grp.displayPhone)}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-xs font-semibold text-emerald-800">
                        {toBengaliNumber(grp.members.length)} জন সন্তান
                      </span>
                    </div>
                    {grp.matchedStaffNames.length > 0 && (
                      <div className="text-[11px] text-indigo-700 font-medium">
                        স্টাফ সংযোগ: {grp.matchedStaffNames.join(', ')}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500">
                      বিশেষ ছাড় পলিসি: এখনো চালু হয়নি
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddAnotherToExistingFamily(grp)}
                    className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>আরও সন্তান যোগ করুন</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-200/70 bg-white rounded-lg border border-slate-200/80">
                  {grp.members.map((member) => {
                    const unlinkKey = `${grp.tailKey}:${member.id}`;
                    const isConfirming = confirmUnlinkKey === unlinkKey;
                    const isBusy = busyUnlinkId === member.id;
                    return (
                      <div
                        key={member.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{member.nameBn}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {classMap.get(member.classId) || member.classId} · রোল{' '}
                            {toBengaliRoll(member.roll)} · আইডি {getStudentPortalId(member)}
                          </div>
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUnlinkMember(member, grp.tailKey)}
                              className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isBusy ? 'হচ্ছে...' : 'নিশ্চিত'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmUnlinkKey(null)}
                              className="px-2 py-1 rounded-md bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              না
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnlinkKey(unlinkKey)}
                            className="px-2 py-1 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer shrink-0 transition"
                            title="এই পরিবার থেকে বিচ্ছিন্ন করুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>বিচ্ছিন্ন</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

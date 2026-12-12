import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Printer,
  Search,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { StaffAccount } from '../types';
import { toBengaliNumber } from '../utils/bengali';
import {
  getDesignationOrder,
  normalizeStaffDesignation,
  resolveStaffCategoryKey,
} from '../utils/staffDesignations';
import {
  compressStaffImageFile,
  getStaffProfileCompleteness,
  isValidStaffImageRef,
  resolvePrincipalDisplayName,
  resolvePrincipalSignatureUrl,
} from '../utils/staffProfile';
import { downloadIdCardsHtml } from '../utils/idCardExport';
import { StaffIDCardSlip } from './StaffIDCardSlip';
import { StaffCertificateModal } from './StaffCertificateModal';
import { StaffProfileEditorModal } from './StaffProfileEditorModal';

type ProfileGroupFilter =
  | 'all'
  | 'entrepreneur'
  | 'expat'
  | 'principal_vp'
  | 'teacher'
  | 'support_staff';

type CardPrintMode = 'duplex_pair' | 'front_only' | 'back_only';

interface StaffProfileDirectoryViewProps {
  canEditAllProfiles?: boolean;
  canIssueCertificates?: boolean;
  onNavigate?: (tab: string) => void;
}

export const StaffProfileDirectoryView: React.FC<StaffProfileDirectoryViewProps> = ({
  canEditAllProfiles = true,
  canIssueCertificates = false,
}) => {
  const { schoolInfo, staffAccounts, updateStaffProfile } = useSchool();

  const [groupFilter, setGroupFilter] = useState<ProfileGroupFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [certificateStaff, setCertificateStaff] = useState<StaffAccount | null>(null);
  const [previewCardsStaffList, setPreviewCardsStaffList] = useState<StaffAccount[] | null>(null);
  const [cardPrintMode, setCardPrintMode] = useState<CardPrintMode>('duplex_pair');
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const printSheetRef = useRef<HTMLDivElement>(null);

  const principalSigUrl = useMemo(
    () => resolvePrincipalSignatureUrl(staffAccounts, schoolInfo),
    [staffAccounts, schoolInfo]
  );
  const principalNameBn = useMemo(
    () => resolvePrincipalDisplayName(staffAccounts),
    [staffAccounts]
  );

  const sortedStaff = useMemo(() => {
    return [...staffAccounts].sort((a, b) => {
      const orderDiff = getDesignationOrder(a.designationBn) - getDesignationOrder(b.designationBn);
      if (orderDiff !== 0) return orderDiff;
      return String(a.staffCode || '').localeCompare(String(b.staffCode || ''));
    });
  }, [staffAccounts]);

  const counts = useMemo(() => {
    let withPhoto = 0;
    let fullyComplete = 0;
    let entrepreneur = 0;
    let expat = 0;
    let principalVp = 0;
    let teacher = 0;
    let support = 0;

    for (const s of sortedStaff) {
      const c = getStaffProfileCompleteness(s);
      if (c.hasPhoto) withPhoto += 1;
      if (c.percentage >= 80) fullyComplete += 1;

      const cat = resolveStaffCategoryKey(s, s.designationBn);
      if (s.isExpatInvestor) expat += 1;
      if (cat === 'education_entrepreneur') entrepreneur += 1;
      else if (cat === 'principal' || cat === 'vice_principal') principalVp += 1;
      else if (cat === 'teacher') teacher += 1;
      else support += 1;
    }

    return {
      total: sortedStaff.length,
      withPhoto,
      fullyComplete,
      entrepreneur,
      expat,
      principalVp,
      teacher,
      support,
    };
  }, [sortedStaff]);

  const filteredStaff = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedStaff.filter((s) => {
      const cat = resolveStaffCategoryKey(s, s.designationBn);
      if (groupFilter === 'entrepreneur' && cat !== 'education_entrepreneur') return false;
      if (groupFilter === 'expat' && !s.isExpatInvestor) return false;
      if (groupFilter === 'principal_vp' && cat !== 'principal' && cat !== 'vice_principal')
        return false;
      if (groupFilter === 'teacher' && cat !== 'teacher') return false;
      if (
        groupFilter === 'support_staff' &&
        cat !== 'accountant_clerk' &&
        cat !== 'office_assistant' &&
        cat !== 'ayah' &&
        cat !== 'night_guard'
      ) {
        return false;
      }

      if (!q) return true;
      return (
        String(s.nameBn || '').toLowerCase().includes(q) ||
        String(s.nameEn || '').toLowerCase().includes(q) ||
        String(s.staffCode || '').toLowerCase().includes(q) ||
        String(s.indexNo || '').toLowerCase().includes(q) ||
        String(s.designationBn || '').toLowerCase().includes(q) ||
        String(s.phone || '').toLowerCase().includes(q) ||
        String(s.nidNumber || '').toLowerCase().includes(q)
      );
    });
  }, [sortedStaff, groupFilter, searchTerm]);

  const handleQuickPhotoUpload = async (staffId: string, file: File) => {
    try {
      const compressed = await compressStaffImageFile(file, 'avatar');
      await updateStaffProfile(staffId, { avatarUrl: compressed });
      setNoticeMsg('✓ ছবি মাস্টার প্রোফাইলে সংরক্ষিত হয়েছে — আইডি কার্ড ও সনদে আপডেট হয়েছে।');
      setTimeout(() => setNoticeMsg(null), 4000);
    } catch (err: any) {
      setNoticeMsg(err?.message || 'ছবি আপলোড করতে সমস্যা হয়েছে।');
      setTimeout(() => setNoticeMsg(null), 4000);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const allFilteredSelected =
      filteredStaff.length > 0 && filteredStaff.every((s) => selectedIds.has(s.id));
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredStaff.forEach((s) => next.delete(s.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredStaff.forEach((s) => next.add(s.id));
        return next;
      });
    }
  };

  const openBatchIdCards = () => {
    const chosen =
      selectedIds.size > 0
        ? sortedStaff.filter((s) => selectedIds.has(s.id))
        : filteredStaff;
    if (chosen.length > 0) {
      setPreviewCardsStaffList(chosen);
    }
  };

  // Chunk list into A4 pages (2 cards per sheet in duplex fold mode, 4 cards per sheet in single-side grid mode)
  const chunkedCardSheets = useMemo(() => {
    if (!previewCardsStaffList) return [];
    const perPage = cardPrintMode === 'duplex_pair' ? 2 : 4;
    const sheets: StaffAccount[][] = [];
    for (let i = 0; i < previewCardsStaffList.length; i += perPage) {
      sheets.push(previewCardsStaffList.slice(i, i + perPage));
    }
    return sheets;
  }, [previewCardsStaffList, cardPrintMode]);

  const handleDownloadCardsHtml = () => {
    if (!printSheetRef.current) return;
    const modeLabel =
      cardPrintMode === 'duplex_pair'
        ? 'এপিঠ ও ওপিঠ একসাথে'
        : cardPrintMode === 'front_only'
        ? 'শুধু সামনের অংশ'
        : 'শুধু পেছনের অংশ';
    downloadIdCardsHtml(
      schoolInfo.name || 'ডি-লিকন মডেল একাডেমী',
      'স্টাফ ও উদ্যোক্তা',
      printSheetRef.current.innerHTML,
      modeLabel
    );
  };

  const handleDirectPrintCards = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="no-print bg-[#0F1E3D] text-white rounded-2xl p-5 sm:p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-amber-300">
              একক কেন্দ্রীয় প্রোফাইল ডাটাবেস · সিঙ্গেল সোর্স অব ট্রুথ
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              শিক্ষক, প্রিন্সিপাল, এমপ্লয়ী, পার্টনার ও প্রবাসী উদ্যোক্তা প্রোফাইল সিস্টেম
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 max-w-3xl leading-relaxed">
              এখানে সবার ছবিসহ সম্পূর্ণ তথ্য একবার সংরক্ষণ করলে পরবর্তীতে প্রিন্সিপাল বা শিক্ষকের আইডি কার্ড, আয়া/কর্মচারীর পরিচয়পত্র, অভিজ্ঞতা প্রত্যয়নপত্র ও সনদ স্বয়ংক্রিয়ভাবে এখান থেকেই ছবি ও তথ্য নিয়ে তৈরি হবে।
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {canEditAllProfiles && (
              <button
                type="button"
                onClick={() => {
                  setEditingStaff(null);
                  setIsCreatingNew(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ নতুন সদস্য / উদ্যোক্তা যোগ করুন</span>
              </button>
            )}
            <button
              type="button"
              onClick={openBatchIdCards}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {selectedIds.size > 0
                  ? `নির্বাচিত ${toBengaliNumber(selectedIds.size)} জনের আইডি কার্ড`
                  : `আইডি কার্ড প্রিন্ট (${toBengaliNumber(filteredStaff.length)})`}
              </span>
            </button>
          </div>
        </div>

        {/* Summary Metrics Row (Clean Typographic Metrics, Zero Pill Clutter) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/15">
          <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">মোট নিবন্ধিত সদস্য</div>
            <div className="text-xl font-bold text-white tabular-nums mt-0.5">
              {toBengaliNumber(counts.total)} জন
            </div>
          </div>
          <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">প্রোফাইল ছবি যুক্ত</div>
            <div className="text-xl font-bold text-amber-300 tabular-nums mt-0.5">
              {toBengaliNumber(counts.withPhoto)} / {toBengaliNumber(counts.total)} জন
            </div>
          </div>
          <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">সম্পূর্ণ প্রোফাইল (৮০%+)</div>
            <div className="text-xl font-bold text-emerald-300 tabular-nums mt-0.5">
              {toBengaliNumber(counts.fullyComplete)} জন
            </div>
          </div>
          <div className="bg-white/10 rounded-xl px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">উদ্যোক্তা ও প্রবাসী পার্টনার</div>
            <div className="text-xl font-bold text-sky-300 tabular-nums mt-0.5">
              {toBengaliNumber(counts.entrepreneur)} জন (প্রবাসী {toBengaliNumber(counts.expat)})
            </div>
          </div>
        </div>
      </div>

      {noticeMsg && (
        <div className="no-print rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `সকল সদস্য (${toBengaliNumber(counts.total)})` },
              { id: 'entrepreneur', label: `শিক্ষা উদ্যোক্তা (${toBengaliNumber(counts.entrepreneur)})` },
              { id: 'expat', label: `প্রবাসী উদ্যোক্তা (${toBengaliNumber(counts.expat)})` },
              { id: 'principal_vp', label: `প্রিন্সিপাল ও সহ-অধ্যক্ষ (${toBengaliNumber(counts.principalVp)})` },
              { id: 'teacher', label: `শিক্ষক মণ্ডলী (${toBengaliNumber(counts.teacher)})` },
              { id: 'support_staff', label: `অফিস, আয়া/বুয়া ও প্রহরী (${toBengaliNumber(counts.support)})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id as ProfileGroupFilter)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  groupFilter === tab.id
                    ? 'bg-[#0F1E3D] text-amber-300 border-[#0F1E3D]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="নাম, আইডি, পদবী, মোবাইল বা NID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 whitespace-nowrap cursor-pointer"
            >
              {filteredStaff.length > 0 && filteredStaff.every((s) => selectedIds.has(s.id))
                ? 'সিলেকশন বাদ'
                : 'সব নির্বাচন'}
            </button>
          </div>
        </div>
      </div>

      {/* Staff Master Profile Grid */}
      <div className="no-print grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredStaff.map((staff) => {
          const comp = getStaffProfileCompleteness(staff);
          const hasPhoto = isValidStaffImageRef(staff.avatarUrl);
          const isSelected = selectedIds.has(staff.id);
          const catKey = resolveStaffCategoryKey(staff, staff.designationBn);

          return (
            <div
              key={staff.id}
              className={`bg-white rounded-2xl border transition p-4 flex flex-col justify-between gap-3.5 shadow-2xs ${
                isSelected ? 'border-[#0F1E3D] ring-2 ring-[#0F1E3D]/15' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {/* Portrait Avatar with Quick Upload */}
                <div className="relative shrink-0">
                  <div className="w-20 h-24 rounded-xl border-2 border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                    {hasPhoto ? (
                      <img
                        src={staff.avatarUrl}
                        alt={staff.nameBn}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="text-center text-slate-400">
                        <User className="w-7 h-7 mx-auto text-slate-300" />
                        <span className="text-[9px] font-bold block mt-0.5 text-slate-500">
                          ছবি নেই
                        </span>
                      </div>
                    )}
                  </div>
                  {canEditAllProfiles && (
                    <label
                      title="দ্রুত ছবি আপলোড"
                      className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 flex items-center justify-center shadow cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleQuickPhotoUpload(staff.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                {/* Identity Metadata (Clean typography with dot separators, zero pill spam) */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {staff.nameBn}
                      </h3>
                      {staff.nameEn?.trim() && (
                        <div className="text-[11px] font-sans font-semibold text-slate-500 uppercase truncate">
                          {staff.nameEn}
                        </div>
                      )}
                    </div>
                    <input
                      type="checkbox"
                      aria-label={`${staff.nameBn} নির্বাচন`}
                      checked={isSelected}
                      onChange={() => toggleSelect(staff.id)}
                      className="w-4 h-4 rounded border-slate-300 mt-1 cursor-pointer"
                    />
                  </div>

                  <div className="text-xs font-bold text-[#0F1E3D]">
                    {staff.isExpatInvestor
                      ? 'প্রবাসী শিক্ষা উদ্যোক্তা'
                      : normalizeStaffDesignation(staff.designationBn)}
                    {catKey === 'principal' ? ' · স্বাক্ষরদাতা প্রধান' : ''}
                  </div>

                  <div className="text-[11px] text-slate-600 font-mono tabular-nums truncate">
                    {staff.staffCode}
                    {staff.indexNo ? ` · ইনডেক্স ${staff.indexNo}` : ''}
                    {' · '}
                    {toBengaliNumber(staff.phone || '-')}
                  </div>

                  <div className="text-[11px] text-slate-600 truncate">
                    {staff.bloodGroup ? `রক্ত: ${staff.bloodGroup}` : 'রক্তের গ্রুপ নেই'}
                    {' · '}
                    {staff.nidNumber
                      ? `NID: ${staff.nidNumber}`
                      : staff.passportNumber
                      ? `পাসপোর্ট: ${staff.passportNumber}`
                      : 'NID নেই'}
                  </div>

                  {staff.expatCountry?.trim() && (
                    <div className="text-[11px] font-semibold text-indigo-800 truncate">
                      অবস্থান: {staff.expatCountry}
                    </div>
                  )}
                </div>
              </div>

              {/* Completeness Bar */}
              <div className="space-y-1 pt-1 border-t border-slate-100">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 font-semibold">
                    {hasPhoto ? 'ছবি সংযুক্ত ✓' : 'ছবি প্রয়োজন'}
                    {' · '}
                    {comp.isCardReady ? 'আইডি কার্ড প্রস্তুত' : 'তথ্য অসম্পূর্ণ'}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      comp.percentage >= 80
                        ? 'text-emerald-700'
                        : comp.percentage >= 40
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {toBengaliNumber(comp.percentage)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      comp.percentage >= 80
                        ? 'bg-emerald-600'
                        : comp.percentage >= 40
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${comp.percentage}%` }}
                  />
                </div>
              </div>

              {/* Downstream Output Actions */}
              <div className="grid grid-cols-3 gap-2">
                {canEditAllProfiles ? (
                  <button
                    type="button"
                    onClick={() => setEditingStaff(staff)}
                    className="px-2.5 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                    <span>প্রোফাইল</span>
                  </button>
                ) : (
                  <div className="px-2.5 py-2 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold flex items-center justify-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>ভিউ</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewCardsStaffList([staff])}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5 shrink-0 text-[#0F1E3D]" />
                  <span>আইডি কার্ড</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCertificateStaff(staff)}
                  className="px-2.5 py-2 rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100 text-amber-950 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                  <span>প্রত্যয়ন/সনদ</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredStaff.length === 0 && (
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          <Users className="w-8 h-8 mx-auto text-slate-300 mb-2" />
          খুঁজে পাওয়া যায়নি। অন্য নাম বা ক্যাটাগরি দিয়ে অনুসন্ধান করুন।
        </div>
      )}

      {/* Master Profile Editor / New Member Entry Modal */}
      {(isCreatingNew || editingStaff) && (() => {
        const navList =
          editingStaff && filteredStaff.some((s) => s.id === editingStaff.id)
            ? filteredStaff
            : sortedStaff;
        const currentIdx = editingStaff
          ? navList.findIndex((s) => s.id === editingStaff.id)
          : -1;
        const prevStaff = currentIdx > 0 ? navList[currentIdx - 1] : null;
        const nextStaff =
          currentIdx >= 0 && currentIdx + 1 < navList.length ? navList[currentIdx + 1] : null;
        const defaultCreateMeta =
          groupFilter === 'expat'
            ? { designationBn: 'শিক্ষা উদ্যোক্তা', isExpat: true }
            : groupFilter === 'entrepreneur'
            ? { designationBn: 'শিক্ষা উদ্যোক্তা', isExpat: false }
            : groupFilter === 'principal_vp'
            ? { designationBn: 'সহ অধ্যক্ষ', isExpat: false }
            : groupFilter === 'teacher'
            ? { designationBn: 'শিক্ষক', isExpat: false }
            : groupFilter === 'support_staff'
            ? { designationBn: 'অফিস সহকারী', isExpat: false }
            : { designationBn: 'শিক্ষা উদ্যোক্তা', isExpat: false };

        return (
          <StaffProfileEditorModal
            key={isCreatingNew ? 'create-new-member' : editingStaff?.id}
            staff={isCreatingNew ? null : editingStaff}
            mode={isCreatingNew ? 'create' : 'edit'}
            defaultDesignationBn={defaultCreateMeta.designationBn}
            defaultIsExpatInvestor={defaultCreateMeta.isExpat}
            canEditOfficialMeta={canEditAllProfiles}
            positionLabel={
              !isCreatingNew && currentIdx >= 0
                ? `${toBengaliNumber(currentIdx + 1)} / ${toBengaliNumber(navList.length)}`
                : undefined
            }
            prevStaffName={prevStaff?.nameBn || null}
            nextStaffName={nextStaff?.nameBn || null}
            onSelectPrevStaff={() => {
              if (prevStaff) {
                setIsCreatingNew(false);
                setEditingStaff(prevStaff);
              }
            }}
            onSelectNextStaff={() => {
              if (nextStaff) {
                setIsCreatingNew(false);
                setEditingStaff(nextStaff);
              }
            }}
            onSwitchToCreateNew={() => {
              setEditingStaff(null);
              setIsCreatingNew(true);
            }}
            onSaveAndNext={(saved) => {
              setNoticeMsg(
                `✓ ${saved.nameBn}-এর প্রোফাইল সংরক্ষিত হয়েছে — এখন ${
                  nextStaff ? `${nextStaff.nameBn}-এর` : 'তালিকার'
                } প্রোফাইল খোলা হয়েছে।`
              );
              setTimeout(() => setNoticeMsg(null), 5000);
              if (nextStaff) {
                setIsCreatingNew(false);
                setEditingStaff(nextStaff);
              } else {
                setEditingStaff(null);
              }
            }}
            onSaveAndSwitchToNew={(saved) => {
              setEditingStaff(null);
              setIsCreatingNew(true);
              setNoticeMsg(
                `✓ ${saved.nameBn}-এর প্রোফাইল সংরক্ষিত হয়েছে — নতুন সদস্য যোগ করার খালি ফর্ম খোলা হয়েছে।`
              );
              setTimeout(() => setNoticeMsg(null), 5000);
            }}
            onClose={() => {
              setEditingStaff(null);
              setIsCreatingNew(false);
            }}
            onSaved={(saved) => {
              setNoticeMsg(
                `✓ ${saved.nameBn} (${saved.staffCode})-এর সম্পূর্ণ প্রোফাইল ও ছবি সংরক্ষণ সম্পন্ন হয়েছে।`
              );
              setTimeout(() => setNoticeMsg(null), 5000);
            }}
          />
        );
      })()}

      {/* Experience / Service / Partner Certificate Modal */}
      {certificateStaff && (
        <StaffCertificateModal
          staff={certificateStaff}
          schoolInfo={schoolInfo}
          principalSignatureUrl={principalSigUrl}
          principalNameBn={principalNameBn}
          mode={canIssueCertificates ? 'official_issuer' : 'draft_locked_preview'}
          onClose={() => setCertificateStaff(null)}
          onOpenProfileEditor={
            canEditAllProfiles
              ? (target) => {
                  setCertificateStaff(null);
                  setEditingStaff(target);
                }
              : undefined
          }
        />
      )}

      {/* CR80 Staff ID Card Batch / Single Print Modal */}
      {previewCardsStaffList && previewCardsStaffList.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
          <div className="max-w-5xl mx-auto space-y-4 print:max-w-none print:space-y-0">
            {/* Print Controls */}
            <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  স্মার্ট ডিজিটাল আইডি কার্ড ({toBengaliNumber(previewCardsStaffList.length)} জন)
                </h2>
                <p className="text-xs text-slate-600">
                  মাস্টার প্রোফাইলের ছবি, রক্তের গ্রুপ, NID ও প্রিন্সিপালের স্বাক্ষর সরাসরি কার্ডে যুক্ত হয়েছে
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={cardPrintMode}
                  onChange={(e) => setCardPrintMode(e.target.value as CardPrintMode)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white"
                >
                  <option value="duplex_pair">এপিঠ ও ওপিঠ একসাথে (২ জন/A4)</option>
                  <option value="front_only">শুধু সামনের অংশ (৪ জন/A4)</option>
                  <option value="back_only">শুধু পেছনের অংশ (৪ জন/A4)</option>
                </select>
                <button
                  type="button"
                  onClick={handleDirectPrintCards}
                  className="px-4 py-2 rounded-xl bg-[#0F1E3D] hover:bg-slate-800 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>প্রিন্ট / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCardsHtml}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>HTML ডাউনলোড</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCardsStaffList(null)}
                  aria-label="বন্ধ করুন"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* A4 Sheets */}
            <div ref={printSheetRef} className="space-y-6 print:space-y-0">
              {chunkedCardSheets.map((sheetMembers, sheetIdx) => (
                <div
                  key={`sheet-${sheetIdx}`}
                  className={`id-card-a4-sheet bg-white rounded-2xl p-6 shadow-xl mx-auto print:rounded-none print:shadow-none ${
                    cardPrintMode === 'duplex_pair'
                      ? 'fold-layout flex flex-col items-center gap-6'
                      : 'grid-layout grid grid-cols-1 sm:grid-cols-2 gap-6 justify-items-center'
                  }`}
                >
                  {sheetMembers.map((member) =>
                    cardPrintMode === 'duplex_pair' ? (
                      <div
                        key={member.id}
                        className="id-card-fold-unit relative inline-flex flex-wrap sm:flex-nowrap items-center justify-center border border-dashed border-slate-400 rounded-2xl p-2 bg-white gap-2"
                      >
                        <div className="id-card-fold-half">
                          <StaffIDCardSlip
                            staff={member}
                            schoolInfo={schoolInfo}
                            side="front"
                            principalSignatureUrl={principalSigUrl}
                            principalNameBn={principalNameBn}
                            onQuickPhotoUpload={
                              canEditAllProfiles ? handleQuickPhotoUpload : undefined
                            }
                            onOpenProfileEditor={(st) => {
                              setPreviewCardsStaffList(null);
                              setEditingStaff(st);
                            }}
                          />
                        </div>
                        <div className="id-card-fold-half">
                          <StaffIDCardSlip
                            staff={member}
                            schoolInfo={schoolInfo}
                            side="back"
                            principalSignatureUrl={principalSigUrl}
                            principalNameBn={principalNameBn}
                          />
                        </div>
                      </div>
                    ) : (
                      <div key={member.id} className="id-card-print-slot">
                        <div className="id-card-slot-wrapper">
                          <StaffIDCardSlip
                            staff={member}
                            schoolInfo={schoolInfo}
                            side={cardPrintMode === 'back_only' ? 'back' : 'front'}
                            principalSignatureUrl={principalSigUrl}
                            principalNameBn={principalNameBn}
                            onQuickPhotoUpload={
                              canEditAllProfiles ? handleQuickPhotoUpload : undefined
                            }
                            onOpenProfileEditor={(st) => {
                              setPreviewCardsStaffList(null);
                              setEditingStaff(st);
                            }}
                          />
                        </div>
                      </div>
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, CreditCard, Palette, Printer, ShieldCheck } from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { IdCardTemplateId, StaffAccount, Student } from '../types';
import { ID_CARD_TEMPLATES, getIdCardTemplate } from '../utils/idCardTemplates';
import { StudentIDCardSlip } from './StudentIDCardSlip';
import { StaffIDCardSlip } from './StaffIDCardSlip';

type GalleryPreviewMode = 'student_portrait' | 'student_landscape' | 'staff';

interface IdCardTemplateGalleryProps {
  onNavigate?: (tab: string) => void;
}

const FALLBACK_SAMPLE_STUDENT: Student = {
  id: 'sample_preview_std',
  nameBn: 'আব্দুল্লাহ আল মামুন',
  nameEn: 'Abdullah Al Mamun',
  classId: 'class_4',
  roll: 1,
  section: 'ক',
  academicYear: '২০২৬',
  bloodGroup: 'O+',
  fatherNameBn: 'মোঃ রফিকুল ইসলাম',
  motherNameBn: 'সালমা বেগম',
  guardianPhone: '01700000000',
  presentAddress: 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর',
  birthRegNo: '20161234567890123',
};

const FALLBACK_SAMPLE_STAFF: StaffAccount = {
  id: 'sample_preview_tch',
  staffCode: 'DL-TCH-01',
  nameBn: 'মাহবুব এলাহী',
  nameEn: 'Mahbub Elahi',
  designationBn: 'সহকারী শিক্ষক',
  role: 'employee',
  categoryKey: 'teacher',
  phone: '01711000000',
  email: 'teacher@dlikon.edu.bd',
  password: '',
  status: 'active',
  bloodGroup: 'B+',
  joiningDate: '২০২৩-০১-১৫',
  createdAt: '2023-01-15T00:00:00.000Z',
};

export const IdCardTemplateGallery: React.FC<IdCardTemplateGalleryProps> = ({ onNavigate }) => {
  const {
    schoolInfo,
    students,
    classes,
    staffAccounts,
    selectedYear,
    approveIdCardTemplate,
  } = useSchool();

  const [previewMode, setPreviewMode] = useState<GalleryPreviewMode>('student_portrait');
  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [approvingId, setApprovingId] = useState<IdCardTemplateId | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activeTemplateId: IdCardTemplateId = getIdCardTemplate(
    schoolInfo.approvedIdCardTemplate
  ).id;

  const sampleStudent = useMemo<Student>(() => {
    if (selectedStudentId) {
      const found = students.find((s) => s.id === selectedStudentId);
      if (found) return found;
    }
    const withPhoto = students.find((s) => Boolean(s.avatarUrl));
    return withPhoto || students[0] || FALLBACK_SAMPLE_STUDENT;
  }, [students, selectedStudentId]);

  const sampleStudentClassName = useMemo(() => {
    const cls = classes.find((c) => c.id === sampleStudent.classId);
    return cls?.nameBn || 'চতুর্থ শ্রেণি';
  }, [classes, sampleStudent.classId]);

  const sampleStaff = useMemo<StaffAccount>(() => {
    if (selectedStaffId) {
      const found = staffAccounts.find((s) => s.id === selectedStaffId);
      if (found) return found;
    }
    const teacherWithPhoto = staffAccounts.find(
      (s) => s.status === 'active' && Boolean(s.avatarUrl)
    );
    const activeTeacher = staffAccounts.find((s) => s.categoryKey === 'teacher');
    return teacherWithPhoto || activeTeacher || staffAccounts[0] || FALLBACK_SAMPLE_STAFF;
  }, [staffAccounts, selectedStaffId]);

  const handleApprove = async (templateId: IdCardTemplateId, nameBn: string) => {
    setApprovingId(templateId);
    setFeedback(null);
    try {
      const res = await approveIdCardTemplate(templateId);
      setFeedback({
        ok: res.ok,
        text: res.ok
          ? `"${nameBn}" ডিজাইনটি অনুমোদিত হয়েছে — এখন থেকে সকল শিক্ষার্থী ও শিক্ষক/স্টাফের আইডি কার্ড ও প্রিন্ট শিটে এই ডিজাইন ব্যবহৃত হবে।`
          : res.message,
      });
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <section
      data-testid="developer-id-card-template-gallery"
      className="space-y-6"
    >
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-2">
              <Palette className="w-3.5 h-3.5 text-slate-700" />
              <span>আইডি কার্ড ডিজাইন স্টুডিও</span>
              <span aria-hidden="true">·</span>
              <span>৬টি ক্যানভা-মানের প্রিন্ট রেডি টেমপ্লেট</span>
            </div>
            <h2 className="text-xl font-serif font-bold text-slate-900">
              পছন্দমতো আইডি কার্ড ডিজাইন বেছে অনুমোদন করুন
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              যেকোনো একটি ডিজাইন অনুমোদন করলেই সেটি সাথে সাথেই সকল শিক্ষার্থী (ভার্টিক্যাল ও আড়াআড়ি) এবং শিক্ষক-কর্মচারীদের আইডি কার্ড ও A4 প্রিন্ট পেজে কার্যকর হবে।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('student_id_cards')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>স্টুডেন্ট আইডি কার্ড</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('staff_profiles')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F1E3D] hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>শিক্ষক ও স্টাফ কার্ড</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Interactive Preview Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Segmented Control */}
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'student_portrait', label: 'শিক্ষার্থী (ভার্টিক্যাল)' },
                  { id: 'student_landscape', label: 'শিক্ষার্থী (আড়াআড়ি)' },
                  { id: 'staff', label: 'শিক্ষক ও স্টাফ' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreviewMode(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    previewMode === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Front / Back Segmented Control */}
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewSide('front')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  previewSide === 'front'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                এপিঠ
              </button>
              <button
                type="button"
                onClick={() => setPreviewSide('back')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  previewSide === 'back'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ওপিঠ
              </button>
            </div>
          </div>

          {/* Real Student / Staff Picker */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 whitespace-nowrap">নমুনা প্রিভিউ:</span>
            {previewMode === 'staff' ? (
              <select
                value={selectedStaffId || sampleStaff.id}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 max-w-[220px]"
              >
                {staffAccounts.length > 0 ? (
                  staffAccounts.slice(0, 40).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.nameBn} ({st.staffCode})
                    </option>
                  ))
                ) : (
                  <option value={FALLBACK_SAMPLE_STAFF.id}>
                    {FALLBACK_SAMPLE_STAFF.nameBn}
                  </option>
                )}
              </select>
            ) : (
              <select
                value={selectedStudentId || sampleStudent.id}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 max-w-[220px]"
              >
                {students.length > 0 ? (
                  students.slice(0, 50).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.nameBn} (রোল {st.roll})
                    </option>
                  ))
                ) : (
                  <option value={FALLBACK_SAMPLE_STUDENT.id}>
                    {FALLBACK_SAMPLE_STUDENT.nameBn}
                  </option>
                )}
              </select>
            )}
          </div>
        </div>

        {/* Approval Status Feedback */}
        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
              feedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                feedback.ok ? 'text-emerald-700' : 'text-rose-700'
              }`}
            />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Current Approved Summary Line */}
        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>
            বর্তমানে অনুমোদিত ডিজাইন:{' '}
            <strong className="text-slate-900">
              {getIdCardTemplate(activeTemplateId).nameBn}
            </strong>
          </span>
          {schoolInfo.approvedIdCardTemplateUpdatedBy && (
            <>
              <span aria-hidden="true">·</span>
              <span>অনুমোদনকারী: {schoolInfo.approvedIdCardTemplateUpdatedBy}</span>
            </>
          )}
        </div>
      </div>

      {/* 6 Eye-Catching Canva-Style Template Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-stretch">
        {ID_CARD_TEMPLATES.map((template, index) => {
          const isApproved = activeTemplateId === template.id;
          const isBusy = approvingId === template.id;

          return (
            <div
              key={template.id}
              data-testid={`id-card-template-${template.id}`}
              className={`bg-white rounded-2xl border flex flex-col justify-between transition overflow-hidden ${
                isApproved
                  ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* Top Meta Header */}
              <div className="p-5 pb-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                  <span>
                    ০{index + 1}. {template.englishSubtitle}
                  </span>
                  <div className="flex items-center gap-1" aria-label="রঙের প্যালেট">
                    {template.swatchColors.map((hex) => (
                      <span
                        key={hex}
                        className="w-3 h-3 rounded-full border border-slate-300/80"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
                <h3 className="text-base font-serif font-bold text-slate-900">
                  {template.nameBn}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {template.taglineBn}
                </p>
                <div className="text-[11px] text-slate-500">
                  উপযোগী: {template.bestForBn}
                </div>
              </div>

              {/* Live Card Preview Stage */}
              <div className="bg-slate-50/90 border-y border-slate-100 py-6 px-4 flex items-center justify-center overflow-hidden min-h-[340px]">
                <div
                  className="transition-transform duration-200"
                  style={{
                    transform:
                      previewMode === 'staff'
                        ? 'scale(0.88)'
                        : previewMode === 'student_landscape'
                        ? 'scale(0.95)'
                        : 'scale(1.02)',
                    transformOrigin: 'center center',
                  }}
                >
                  {previewMode === 'staff' ? (
                    <StaffIDCardSlip
                      staff={sampleStaff}
                      schoolInfo={schoolInfo}
                      side={previewSide}
                      academicYear={selectedYear || '২০২৬-২০২৭'}
                      templateOverride={template.id}
                    />
                  ) : (
                    <StudentIDCardSlip
                      student={sampleStudent}
                      classNameBn={sampleStudentClassName}
                      schoolInfo={schoolInfo}
                      side={previewSide}
                      orientation={previewMode === 'student_landscape' ? 'landscape' : 'portrait'}
                      academicYear={selectedYear || '২০২৬'}
                      templateOverride={template.id}
                    />
                  )}
                </div>
              </div>

              {/* Action Footer */}
              <div className="p-4 flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-500 truncate">
                  {isApproved ? 'বর্তমানে সক্রিয় ডিজাইন' : 'প্রিন্টের জন্য প্রস্তুত'}
                </span>
                <button
                  type="button"
                  disabled={isApproved || isBusy}
                  onClick={() => handleApprove(template.id, template.nameBn)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0 ${
                    isApproved
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                      : 'bg-[#0F1E3D] hover:bg-slate-800 text-white cursor-pointer disabled:opacity-60'
                  }`}
                >
                  {isApproved ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>অনুমোদিত</span>
                    </>
                  ) : (
                    <span>{isBusy ? 'অনুমোদন হচ্ছে...' : 'এই ডিজাইনটি অনুমোদন করুন'}</span>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

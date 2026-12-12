import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  Printer,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import {
  StaffAccount,
  StaffCertificateType,
  StaffRequisition,
} from '../types';
import { toBengaliNumber } from '../utils/bengali';
import { getDhakaTodayIso, normalizeStaffDesignation, resolveStaffCategoryKey } from '../utils/staffDesignations';
import {
  buildDefaultCertificateBodyText,
  buildDefaultCertificateRefNo,
  CERTIFICATE_TITLES,
} from '../utils/staffCertificate';

interface StaffCertificateRequestModalProps {
  staff: StaffAccount;
  onClose: () => void;
  onOpenApprovedCertificate: (req: StaffRequisition) => void;
  onOpenDraftPreview: (draftCertReq: StaffRequisition) => void;
}

export const StaffCertificateRequestModal: React.FC<StaffCertificateRequestModalProps> = ({
  staff,
  onClose,
  onOpenApprovedCertificate,
  onOpenDraftPreview,
}) => {
  const {
    schoolInfo,
    staffRequisitions,
    submitStaffRequisition,
    cancelStaffRequisition,
  } = useSchool();

  const categoryKey = resolveStaffCategoryKey(staff, staff.designationBn);
  const defaultType: StaffCertificateType =
    categoryKey === 'education_entrepreneur' || staff.isExpatInvestor
      ? 'partner_recognition'
      : 'experience';

  const [certType, setCertType] = useState<StaffCertificateType>(defaultType);
  const [purposeBn, setPurposeBn] = useState('');
  const [urgency, setUrgency] = useState<'normal' | 'urgent'>('normal');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const myCertRequisitions = useMemo(
    () =>
      staffRequisitions
        .filter((r) => r.requestedByStaffId === staff.id && r.category === 'certificate')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [staffRequisitions, staff.id]
  );

  const approvedReqs = useMemo(
    () => myCertRequisitions.filter((r) => r.status === 'approved'),
    [myCertRequisitions]
  );

  const pendingReqs = useMemo(
    () => myCertRequisitions.filter((r) => r.status === 'pending'),
    [myCertRequisitions]
  );

  const todayIso = getDhakaTodayIso();
  const schoolName = schoolInfo.name || 'ডি-লিকন মডেল একাডেমী';

  const handleOpenCurrentDraftPreview = () => {
    const draftBody = buildDefaultCertificateBodyText(staff, certType, schoolName);
    const previewReq: StaffRequisition = {
      id: `draft_${Date.now()}`,
      category: 'certificate',
      title: `${CERTIFICATE_TITLES[certType].label} — খসড়া`,
      description: purposeBn.trim() || 'দাপ্তরিক প্রয়োজনে প্রত্যয়নপত্রের আবেদন',
      urgency,
      requestedByStaffId: staff.id,
      requestedByNameBn: staff.nameBn,
      requestedByDesignationBn: normalizeStaffDesignation(staff.designationBn),
      requestedByStaffCode: staff.staffCode,
      status: 'pending',
      certificateDetails: {
        certificateType: certType,
        purposeBn: purposeBn.trim() || undefined,
        refNo: buildDefaultCertificateRefNo(staff, todayIso),
        issueDate: todayIso,
        bodyText: draftBody,
        includePhoto: true,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    onOpenDraftPreview(previewReq);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    const cleanPurpose = purposeBn.trim();
    if (!cleanPurpose) {
      setErrorMsg('কী কাজে প্রত্যয়নপত্রটি প্রয়োজন তা সংক্ষেপে লিখুন (যেমন: ব্যাংক, পাসপোর্ট বা অফিসিয়াল কাজে)।');
      return;
    }

    setIsSubmitting(true);
    try {
      const certLabel = CERTIFICATE_TITLES[certType].label;
      const defaultBody = buildDefaultCertificateBodyText(staff, certType, schoolName);
      const created = await submitStaffRequisition({
        category: 'certificate',
        title: `${certLabel} — ${staff.nameBn}`,
        description: `কারণ/উদ্দেশ্য: ${cleanPurpose}`,
        urgency,
        requestedByStaffId: staff.id,
        requestedByNameBn: staff.nameBn,
        requestedByDesignationBn: normalizeStaffDesignation(staff.designationBn),
        requestedByStaffCode: staff.staffCode,
        certificateDetails: {
          certificateType: certType,
          purposeBn: cleanPurpose,
          refNo: buildDefaultCertificateRefNo(staff, todayIso),
          issueDate: todayIso,
          bodyText: defaultBody,
          includePhoto: true,
        },
      });

      if (created) {
        setPurposeBn('');
        setUrgency('normal');
        setFeedback(
          '✓ আপনার প্রত্যয়নপত্রের রিকুইজিশনটি প্রিন্সিপালের অনুমোদনের জন্য পাঠানো হয়েছে। প্রিন্সিপাল অনুমোদন দিলে এখান থেকেই প্রিন্ট ও PDF ডাউনলোড করতে পারবেন।'
        );
      } else {
        setErrorMsg('আবেদন পাঠানো যায়নি। সেশন যাচাই করে আবার চেষ্টা করুন।');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async (reqId: string) => {
    setCancellingId(reqId);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const ok = await cancelStaffRequisition(reqId, staff.id);
      if (ok) {
        setFeedback('অপেক্ষমান প্রত্যয়নপত্রের আবেদন প্রত্যাহার করা হয়েছে।');
      } else {
        setErrorMsg('আবেদনটি প্রত্যাহার করা যায়নি।');
      }
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl my-4 overflow-hidden">
        {/* Header */}
        <div className="bg-[#0F1E3D] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold font-serif truncate">
                অফিসিয়াল প্রত্যয়নপত্র রিকুইজিশন ও প্রিন্ট পোর্টাল
              </h2>
              <p className="text-xs text-slate-300">
                {staff.nameBn} ({normalizeStaffDesignation(staff.designationBn)}) · অধ্যক্ষের অনুমোদনের পর প্রিন্টযোগ্য হবে
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Official Rule Notice */}
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>দাপ্তরিক নীতিমালা:</strong> প্রত্যয়নপত্র একটি অফিসিয়াল সনদ, যা কেবল প্রতিষ্ঠানের{' '}
              <strong>অধ্যক্ষ (প্রিন্সিপাল)</strong> অনুমোদন ও স্বাক্ষর প্রদান করতে পারেন। প্রিন্সিপাল অনুমোদন দেওয়ার পরই নিচের তালিকা থেকে{' '}
              <strong>প্রিন্ট / PDF ডাউনলোড</strong> বাটন স্বয়ংক্রিয়ভাবে আনলক হবে।
            </div>
          </div>

          {/* Highlight Latest Approved Certificate Ready to Print */}
          {approvedReqs.length > 0 && (
            <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                  <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>
                    প্রিন্সিপাল অনুমোদিত প্রত্যয়নপত্র প্রস্তুত ({toBengaliNumber(approvedReqs.length)}টি)
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                {approvedReqs.map((req) => {
                  const typeKey = req.certificateDetails?.certificateType || 'experience';
                  const typeLabel = CERTIFICATE_TITLES[typeKey]?.label || 'প্রত্যয়নপত্র';
                  return (
                    <div
                      key={req.id}
                      className="bg-white rounded-xl border border-emerald-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs sm:text-sm font-bold text-slate-900">
                          {typeLabel}
                          {req.certificateDetails?.refNo && (
                            <span className="ml-2 font-mono text-[11px] font-semibold text-emerald-800">
                              ({req.certificateDetails.refNo})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {req.certificateDetails?.purposeBn || req.description} · অনুমোদনকারী:{' '}
                          <strong className="text-emerald-800">
                            {req.certificateDetails?.approvedByPrincipalName || req.reviewedByNameBn || 'প্রিন্সিপাল'}
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenApprovedCertificate(req)}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                      >
                        <Printer className="w-4 h-4" />
                        <span>অনুমোদিত সনদ প্রিন্ট / PDF</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Submit New Certificate Request Form */}
          <form onSubmit={handleSubmitRequest} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F1E3D]">
                নতুন প্রত্যয়নপত্রের রিকুইজিশন পাঠান
              </h3>
              <button
                type="button"
                onClick={handleOpenCurrentDraftPreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-slate-600" />
                <span>খসড়া প্রিভিউ দেখুন (অপ্রিন্টযোগ্য)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  প্রত্যয়নপত্রের ধরন *
                </label>
                <select
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as StaffCertificateType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                >
                  {Object.entries(CERTIFICATE_TITLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  অগ্রাধিকার
                </label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as 'normal' | 'urgent')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="normal">স্বাভাবিক প্রক্রিয়া</option>
                  <option value="urgent">জরুরি প্রয়োজন</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                কী কাজে প্রয়োজন / আবেদনের কারণ *
              </label>
              <input
                type="text"
                value={purposeBn}
                onChange={(e) => {
                  setPurposeBn(e.target.value);
                  setErrorMsg(null);
                }}
                maxLength={250}
                required
                placeholder="যেমন: ব্যাংক একাউন্ট খোলার জন্য / পাসপোর্ট ভেরিফিকেশন / কর্মরত অভিজ্ঞতা সনদ"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                পাঠানোর সাথে সাথে অধ্যক্ষের ড্যাশবোর্ডে অনুমোদন তালিকায় চলে যাবে।
              </span>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {isSubmitting
                    ? 'অধ্যক্ষের কাছে পাঠানো হচ্ছে...'
                    : 'অধ্যক্ষের অনুমোদনের জন্য রিকুইজিশন পাঠান'}
                </span>
              </button>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                {errorMsg}
              </div>
            )}
            {feedback && (
              <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}
          </form>

          {/* Pending / Rejected Certificate Requests History */}
          {myCertRequisitions.filter((r) => r.status !== 'approved').length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-700">
                অপেক্ষমান ও পূর্ববর্তী প্রত্যয়নপত্রের আবেদন ({toBengaliNumber(pendingReqs.length)}টি অপেক্ষমান)
              </h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {myCertRequisitions
                  .filter((r) => r.status !== 'approved')
                  .map((req) => {
                    const typeKey = req.certificateDetails?.certificateType || 'experience';
                    const typeLabel = CERTIFICATE_TITLES[typeKey]?.label || req.title;
                    return (
                      <div
                        key={req.id}
                        className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900">{typeLabel}</span>
                            {req.status === 'pending' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                <Clock className="w-3 h-3" />
                                অধ্যক্ষের অনুমোদন অপেক্ষমান (প্রিন্ট লক)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                                <XCircle className="w-3 h-3" />
                                প্রত্যাখ্যাত
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {req.certificateDetails?.purposeBn || req.description}
                            {req.reviewNote ? ` · প্রিন্সিপালের মন্তব্য: ${req.reviewNote}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenDraftPreview(req)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>খসড়া দেখুন</span>
                          </button>
                          {req.status === 'pending' && (
                            <button
                              type="button"
                              disabled={cancellingId === req.id}
                              onClick={() => handleCancel(req.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {cancellingId === req.id ? '...' : 'প্রত্যাহার'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

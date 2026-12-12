import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Send,
  XCircle,
} from 'lucide-react';
import { useSchool } from '../context/SchoolContext';
import { RequisitionCategory, StaffCertificateType } from '../types';
import { toBengaliNumber } from '../utils/bengali';
import { getDhakaTodayIso, REQUISITION_CATEGORY_LABELS } from '../utils/staffDesignations';
import { CERTIFICATE_TITLES } from '../utils/staffCertificate';

interface ManagementRequisitionSectionProps {
  staffId: string;
  staffNameBn: string;
  designationBn: string;
  staffCode?: string;
  titleBn?: string;
  subtitleBn?: string;
}

export const ManagementRequisitionSection: React.FC<ManagementRequisitionSectionProps> = ({
  staffId,
  staffNameBn,
  designationBn,
  staffCode,
  titleBn = 'ব্যবস্থাপনা রিকুইজিশন ও চাহিদাপত্র (প্রিন্সিপালের অনুমোদনের জন্য)',
  subtitleBn = 'চাকরি/নিয়োগ সুপারিশ, কেনাকাটার দাবি, মেরামত বা যেকোনো প্রাতিষ্ঠানিক চাহিদা পাঠালে তাৎক্ষণিকভাবে প্রিন্সিপালের ড্যাশবোর্ডে অপেক্ষমান দেখাবে।',
}) => {
  const {
    staffRequisitions,
    submitStaffRequisition,
    cancelStaffRequisition,
  } = useSchool();

  const [category, setCategory] = useState<RequisitionCategory>('purchase');
  const [certType, setCertType] = useState<StaffCertificateType>('experience');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [urgency, setUrgency] = useState<'normal' | 'urgent'>('normal');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const myRequisitions = useMemo(
    () =>
      staffRequisitions
        .filter((r) => r.requestedByStaffId === staffId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [staffRequisitions, staffId]
  );

  const counts = useMemo(
    () => ({
      all: myRequisitions.length,
      pending: myRequisitions.filter((r) => r.status === 'pending').length,
      approved: myRequisitions.filter((r) => r.status === 'approved').length,
      rejected: myRequisitions.filter((r) => r.status === 'rejected').length,
    }),
    [myRequisitions]
  );

  const filteredList = useMemo(
    () =>
      statusFilter === 'all'
        ? myRequisitions
        : myRequisitions.filter((r) => r.status === statusFilter),
    [myRequisitions, statusFilter]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('রিকুইজিশনের সংক্ষিপ্ত শিরোনাম লিখুন।');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('চাহিদা বা প্রস্তাবের বিস্তারিত বিবরণ লিখুন।');
      return;
    }
    const parsedCost = Number(estimatedCost);
    const todayIso = getDhakaTodayIso();
    setIsSubmitting(true);
    try {
      const created = await submitStaffRequisition({
        category,
        title: title.trim(),
        description: description.trim(),
        estimatedCost:
          category !== 'certificate' && Number.isFinite(parsedCost) && parsedCost > 0
            ? parsedCost
            : undefined,
        urgency,
        requestedByStaffId: staffId,
        requestedByNameBn: staffNameBn,
        requestedByDesignationBn: designationBn,
        requestedByStaffCode: staffCode,
        ...(category === 'certificate'
          ? {
              certificateDetails: {
                certificateType: certType,
                purposeBn: description.trim(),
                issueDate: todayIso,
                includePhoto: true,
              },
            }
          : {}),
      });
      if (created) {
        setTitle('');
        setDescription('');
        setEstimatedCost('');
        setUrgency('normal');
        setStatusFilter('all');
        setFeedback('আপনার রিকুইজিশনটি প্রিন্সিপালের অপেক্ষমান অনুমোদন তালিকায় পৌঁছে গেছে।');
        setTimeout(() => setFeedback(null), 5500);
      } else {
        setErrorMsg('রিকুইজিশন পাঠানো যায়নি। আবার চেষ্টা করুন।');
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
      const ok = await cancelStaffRequisition(reqId, staffId);
      setConfirmCancelId(null);
      if (ok) {
        setFeedback('অপেক্ষমান রিকুইজিশন প্রত্যাহার করা হয়েছে।');
        setTimeout(() => setFeedback(null), 4000);
      } else {
        setErrorMsg('রিকুইজিশনটি প্রত্যাহার করা যায়নি।');
      }
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section
      id="management-requisition-module"
      className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 scroll-mt-4"
    >
      <div className="border-b border-slate-200 pb-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[#0F1E3D] font-serif flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-indigo-700 shrink-0" />
            <span>{titleBn}</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{subtitleBn}</p>
        </div>
        <div className="text-xs text-slate-600 tabular-nums whitespace-nowrap shrink-0 flex items-center gap-2">
          <span>
            অপেক্ষমান: <strong className="text-amber-700">{toBengaliNumber(counts.pending)}টি</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            অনুমোদিত: <strong className="text-emerald-700">{toBengaliNumber(counts.approved)}টি</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                রিকুইজিশনের ধরন *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RequisitionCategory)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-800"
              >
                {(Object.entries(REQUISITION_CATEGORY_LABELS) as Array<[RequisitionCategory, string]>).map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                অগ্রাধিকার
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as 'normal' | 'urgent')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-800"
              >
                <option value="normal">স্বাভাবিক প্রক্রিয়া</option>
                <option value="urgent">জরুরি প্রয়োজন</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className={category === 'certificate' ? 'sm:col-span-7' : 'sm:col-span-8'}>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                শিরোনাম *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setErrorMsg(null);
                }}
                maxLength={180}
                required
                placeholder={
                  category === 'certificate'
                    ? 'যেমন: অভিজ্ঞতা প্রত্যয়নপত্রের আবেদন'
                    : 'যেমন: নতুন গণিত শিক্ষক নিয়োগ / শ্রেণিকক্ষের ফ্যান ক্রয়'
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
              />
            </div>

            {category === 'certificate' ? (
              <div className="sm:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  সনদের ধরন *
                </label>
                <select
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as StaffCertificateType)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-800"
                >
                  {Object.entries(CERTIFICATE_TITLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  আনুমানিক ব্যয় (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="ঐচ্ছিক"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              বিস্তারিত বিবরণ ও যুক্তি *
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setErrorMsg(null);
              }}
              maxLength={800}
              required
              placeholder="কী প্রয়োজন, পরিমাণ বা প্রাসঙ্গিক তথ্য স্পষ্টভাবে লিখুন..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs resize-none focus:outline-none focus:ring-2 focus:ring-[#0F1E3D]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0F1E3D] hover:bg-[#172C57] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap transition"
          >
            <Send className="w-3.5 h-3.5 text-amber-300" />
            <span>
              {isSubmitting
                ? 'প্রিন্সিপালের নিকট পাঠানো হচ্ছে...'
                : 'প্রিন্সিপালের অনুমোদনের জন্য পাঠান'}
            </span>
          </button>

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
              {errorMsg}
            </div>
          )}

          {feedback && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-start gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{feedback}</span>
            </div>
          )}
        </form>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-800">
              আমার প্রেরিত রিকুইজিশন তালিকা ({toBengaliNumber(myRequisitions.length)}টি)
            </div>
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              {(
                [
                  { id: 'all', label: `সকল (${toBengaliNumber(counts.all)})` },
                  { id: 'pending', label: `অপেক্ষমান (${toBengaliNumber(counts.pending)})` },
                  { id: 'approved', label: `অনুমোদিত (${toBengaliNumber(counts.approved)})` },
                  { id: 'rejected', label: `প্রত্যাখ্যাত (${toBengaliNumber(counts.rejected)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-[#0F1E3D] text-white border-[#0F1E3D]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
            {filteredList.length === 0 ? (
              <p className="text-xs text-slate-500 p-5 text-center">
                {myRequisitions.length === 0
                  ? 'এখনো কোনো রিকুইজিশন পাঠানো হয়নি। বাম পাশের ফর্ম থেকে নিয়োগ, কেনাকাটা বা মেরামতের দাবি পাঠান।'
                  : 'এই ফিল্টারে কোনো রিকুইজিশন পাওয়া যায়নি।'}
              </p>
            ) : (
              filteredList.map((item) => (
                <div key={item.id} className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{item.title}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{REQUISITION_CATEGORY_LABELS[item.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.createdAt.slice(0, 10)}</span>
                        {item.urgency === 'urgent' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-rose-700">জরুরি</span>
                          </>
                        )}
                        {typeof item.estimatedCost === 'number' && item.estimatedCost > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800">
                              আনুমানিক ৳{toBengaliNumber(item.estimatedCost)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <span
                      className={`font-bold whitespace-nowrap shrink-0 ${
                        item.status === 'approved'
                          ? 'text-emerald-700'
                          : item.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {item.status === 'approved'
                        ? 'অনুমোদিত'
                        : item.status === 'rejected'
                        ? 'প্রত্যাখ্যাত'
                        : 'অপেক্ষমান'}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-700 leading-relaxed">{item.description}</p>

                  {(item.reviewedByNameBn || item.reviewNote) && (
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2">
                      {item.reviewedByNameBn && <span>সিদ্ধান্ত: {item.reviewedByNameBn}</span>}
                      {item.reviewNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800 font-medium">মন্তব্য: {item.reviewNote}</span>
                        </>
                      )}
                    </div>
                  )}

                  {item.category === 'certificate' && item.status === 'approved' && (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      ✓ অধ্যক্ষ অনুমোদিত — উপরের &quot;প্রত্যয়নপত্র&quot; বাটন থেকে প্রিন্ট ও PDF সেভ করতে পারবেন।
                    </div>
                  )}

                  {item.status === 'pending' && (
                    <div className="pt-0.5 flex items-center gap-2">
                      {confirmCancelId === item.id ? (
                        <div className="inline-flex items-center gap-1.5 text-[11px]">
                          <span className="text-rose-700 font-semibold">প্রত্যাহার করবেন?</span>
                          <button
                            type="button"
                            disabled={cancellingId === item.id}
                            onClick={() => handleCancel(item.id)}
                            className="px-2 py-0.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            {cancellingId === item.id ? '...' : 'হ্যাঁ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            না
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(item.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-800 cursor-pointer whitespace-nowrap"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>রিকুইজিশন প্রত্যাহার করুন</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

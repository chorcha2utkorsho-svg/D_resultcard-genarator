import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';

export type ResultReviewScope = 'final_merit_slip' | 'notice_board_result' | 'general_result';

export interface ResultReviewCommentItem {
  id: string;
  scope: ResultReviewScope;
  classId?: string;
  classNameBn?: string;
  academicYear?: string;
  studentId?: string;
  studentNameBn?: string;
  roll?: string;
  comment: string;
  authorNameBn: string;
  authorRole: string;
  authorDesignationBn?: string;
  status: 'open' | 'resolved';
  developerReply?: string;
  repliedAt?: string;
  createdAt: string;
}

interface ResultReviewCommentsPanelProps {
  mode: 'submit' | 'developer_inbox';
  scope?: ResultReviewScope;
  classId?: string;
  classNameBn?: string;
  academicYear?: string;
  studentId?: string;
  studentNameBn?: string;
  roll?: string;
  authorNameBn?: string;
  authorRole?: string;
  authorDesignationBn?: string;
  title?: string;
  subtitle?: string;
}

const SCOPE_LABELS_BN: Record<ResultReviewScope, string> = {
  final_merit_slip: 'চূড়ান্ত মেধাক্রম পত্র',
  notice_board_result: 'নোটিশ বোর্ড রেজাল্ট (A4)',
  general_result: 'রেজাল্ট পর্যালোচনা',
};

function formatShortTimeBn(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('bn-BD', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const ResultReviewCommentsPanel: React.FC<ResultReviewCommentsPanelProps> = ({
  mode,
  scope = 'final_merit_slip',
  classId = '',
  classNameBn = '',
  academicYear = '',
  studentId = '',
  studentNameBn = '',
  roll = '',
  authorNameBn = 'শিক্ষক',
  authorRole = 'employee',
  authorDesignationBn = 'শিক্ষক',
  title,
  subtitle,
}) => {
  const [comments, setComments] = useState<ResultReviewCommentItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const [draft, setDraft] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchComments = useCallback(async () => {
    setIsLoading(true);
    setServerError(null);
    try {
      const params = new URLSearchParams();
      if (mode === 'submit' && scope) params.set('scope', scope);
      if (mode === 'submit' && classId) params.set('classId', classId);
      const url = `/api/result-review-comments${params.toString() ? `?${params.toString()}` : ''}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data?.comments)) {
        setComments(data.comments);
      }
    } catch {
      setServerError('সার্ভারের সাথে সংযোগ পাওয়া যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setIsLoading(false);
    }
  }, [mode, scope, classId]);

  useEffect(() => {
    void fetchComments();
  }, [fetchComments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/result-review-comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope,
          classId,
          classNameBn,
          academicYear,
          studentId,
          studentNameBn,
          roll,
          comment: text,
          authorNameBn,
          authorRole,
          authorDesignationBn,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'মন্তব্য পাঠানো যায়নি।');
      }
      setDraft('');
      if (data.comment) {
        setComments((prev) => [data.comment, ...prev]);
      } else {
        await fetchComments();
      }
      setFeedback({
        ok: true,
        text: 'আপনার মন্তব্যটি সার্ভারে সংরক্ষিত হয়েছে এবং ডেভেলপার ড্যাশবোর্ডে পৌঁছে গেছে।',
      });
      setTimeout(() => setFeedback(null), 5000);
    } catch (err: any) {
      setFeedback({
        ok: false,
        text:
          err?.message ||
          'সার্ভারে মন্তব্য সংরক্ষণ করা যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateComment = async (
    id: string,
    nextStatus: 'open' | 'resolved',
    developerReply?: string
  ) => {
    setUpdatingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/result-review-comments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          ...(developerReply !== undefined ? { developerReply } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.comment) {
        throw new Error(data?.message || 'আপডেট করা যায়নি।');
      }
      setComments((prev) => prev.map((c) => (c.id === id ? data.comment : c)));
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'আপডেট করা যায়নি।' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteComment = async (id: string) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/result-review-comments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setComments((prev) => prev.filter((c) => c.id !== id));
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredComments = useMemo(() => {
    if (mode !== 'developer_inbox') return comments;
    if (statusFilter === 'all') return comments;
    return comments.filter((c) => c.status === statusFilter);
  }, [comments, mode, statusFilter]);

  const openCount = useMemo(
    () => comments.filter((c) => c.status === 'open').length,
    [comments]
  );

  const heading =
    title ||
    (mode === 'developer_inbox'
      ? 'শিক্ষকদের রেজাল্ট ও মেধাক্রম সংশোধনী মন্তব্য'
      : 'সংশোধনী মন্তব্য পাঠান (ডেভেলপারের জন্য)');

  const description =
    subtitle ||
    (mode === 'developer_inbox'
      ? 'চূড়ান্ত মেধাক্রম পত্র ও নোটিশ বোর্ড রেজাল্ট পর্যালোচনা করে শিক্ষকরা যেসব নোট পাঠিয়েছেন।'
      : 'নম্বর, রোল, নাম বা মেধাক্রমে কোনো অসঙ্গতি দেখলে এখানে লিখে পাঠান—ডেভেলপার দেখে ঠিক করে নেবেন।');

  return (
    <section className="no-print bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-sm sm:text-base font-serif font-bold text-[#0F1E3D] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{heading}</span>
          </h3>
          <p className="text-xs text-slate-500">{description}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mode === 'developer_inbox' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  { id: 'open', label: `অপেক্ষমান (${toBengaliNumber(openCount)})` },
                  { id: 'resolved', label: 'সমাধান হয়েছে' },
                  { id: 'all', label: `সব (${toBengaliNumber(comments.length)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer whitespace-nowrap tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => void fetchComments()}
            disabled={isLoading}
            title="রিফ্রেশ করুন"
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {serverError && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{serverError}</span>
        </div>
      )}

      {mode === 'submit' && (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          {(classNameBn || studentNameBn || academicYear) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span>{SCOPE_LABELS_BN[scope]}</span>
              {classNameBn && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{classNameBn}</span>
                </>
              )}
              {academicYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">শিক্ষাবর্ষ: {academicYear}</span>
                </>
              )}
              {studentNameBn && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-700 font-medium">
                    {studentNameBn}
                    {roll ? ` (রোল ${toBengaliRoll(roll)})` : ''}
                  </span>
                </>
              )}
            </div>
          )}

          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={800}
            placeholder="যেমন: রোল ০৫-এর গণিত নম্বর বা নতুন রোল যাচাই করুন..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700 resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 tabular-nums">
              {toBengaliNumber(draft.length)}/৮০০ অক্ষর
            </span>
            <button
              type="submit"
              disabled={isSubmitting || !draft.trim() || Boolean(serverError)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F4347] hover:bg-[#0B3235] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'পাঠানো হচ্ছে...' : 'ডেভেলপারকে মন্তব্য পাঠান'}</span>
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* List */}
      <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
        {isLoading ? (
          <div className="py-6 text-center text-xs text-slate-400">মন্তব্য লোড হচ্ছে...</div>
        ) : filteredComments.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            {mode === 'developer_inbox'
              ? statusFilter === 'open'
                ? 'এই মুহূর্তে কোনো অপেক্ষমান সংশোধনী মন্তব্য নেই।'
                : 'কোনো মন্তব্য পাওয়া যায়নি।'
              : 'এই শ্রেণিতে এখনো কোনো সংশোধনী মন্তব্য পাঠানো হয়নি।'}
          </div>
        ) : (
          filteredComments.map((item) => {
            const isResolved = item.status === 'resolved';
            return (
              <div key={item.id} className="py-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-500">
                      <span className="font-semibold text-slate-900">{item.authorNameBn}</span>
                      {item.authorDesignationBn && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.authorDesignationBn}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{SCOPE_LABELS_BN[item.scope] || item.scope}</span>
                      {item.classNameBn && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.classNameBn}</span>
                        </>
                      )}
                      {item.studentNameBn && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700">
                            {item.studentNameBn}
                            {item.roll ? ` (রোল ${toBengaliRoll(item.roll)})` : ''}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                      {item.comment}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isResolved ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isResolved ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{isResolved ? 'সমাধান হয়েছে' : 'অপেক্ষমান'}</span>
                    </span>
                    {item.createdAt && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-400 tabular-nums">
                          {formatShortTimeBn(item.createdAt)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {item.developerReply && (
                  <div className="pl-3 py-1.5 text-xs text-slate-700 bg-slate-50 rounded-lg border border-slate-100">
                    <span className="font-semibold text-[#0F1E3D]">ডেভেলপারের উত্তর: </span>
                    <span>{item.developerReply}</span>
                  </div>
                )}

                {mode === 'developer_inbox' && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[item.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      maxLength={400}
                      placeholder="ছোট উত্তর লিখুন (ঐচ্ছিক)..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={updatingId === item.id}
                        onClick={() =>
                          void handleUpdateComment(
                            item.id,
                            isResolved ? 'open' : 'resolved',
                            (replyDrafts[item.id] || '').trim() || undefined
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                          isResolved
                            ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        }`}
                      >
                        {isResolved ? 'পুনরায় খুলুন' : 'সমাধান চিহ্নিত করুন'}
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === item.id}
                        onClick={() => void handleDeleteComment(item.id)}
                        title="মুছে ফেলুন"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

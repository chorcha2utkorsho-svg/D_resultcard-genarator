import React from 'react';
import { ArrowRight, LucideIcon } from 'lucide-react';

export type DashboardRoleVisualKey =
  | 'developer'
  | 'principal'
  | 'entrepreneur'
  | 'expat_entrepreneur'
  | 'teacher'
  | 'employee'
  | 'student';

export interface RoleVisualTheme {
  key: DashboardRoleVisualKey;
  labelBn: string;
  roleTagBn: string;
  summaryBn: string;
  heroClass: string;
  iconBgClass: string;
  iconTextClass: string;
  activeButtonClass: string;
  hoverBorderClass: string;
  accentTextClass: string;
  subtleSurfaceClass: string;
}

export const ROLE_DASHBOARD_THEMES: Record<DashboardRoleVisualKey, RoleVisualTheme> = {
  developer: {
    key: 'developer',
    labelBn: 'নিজস্ব ডেভেলপার',
    roleTagBn: 'সিস্টেম নিয়ন্ত্রণ',
    summaryBn: 'সকল মডিউল, নিরাপত্তা ও লাইভ রোল প্রিভিউ',
    heroClass: 'bg-[#0F1E3D] border-slate-700/60',
    iconBgClass: 'bg-slate-100',
    iconTextClass: 'text-[#0F1E3D]',
    activeButtonClass: 'bg-[#0F1E3D] text-white border-[#0F1E3D]',
    hoverBorderClass: 'hover:border-[#0F1E3D]/40',
    accentTextClass: 'text-[#0F1E3D]',
    subtleSurfaceClass: 'bg-slate-50',
  },
  principal: {
    key: 'principal',
    labelBn: 'প্রিন্সিপাল',
    roleTagBn: 'প্রধান তদারকি',
    summaryBn: 'অনুমোদন কেন্দ্র, হাজিরা ও ফলাফল তদারকি',
    heroClass: 'bg-[#13294B] border-amber-400/25',
    iconBgClass: 'bg-amber-50',
    iconTextClass: 'text-amber-800',
    activeButtonClass: 'bg-[#13294B] text-white border-[#13294B]',
    hoverBorderClass: 'hover:border-amber-700/40',
    accentTextClass: 'text-amber-800',
    subtleSurfaceClass: 'bg-amber-50/40',
  },
  entrepreneur: {
    key: 'entrepreneur',
    labelBn: 'শিক্ষা উদ্যোক্তা',
    roleTagBn: 'বোর্ড ও উন্নয়ন',
    summaryBn: 'প্রতিষ্ঠানের অগ্রগতি, আয়-ব্যয় ও পরিচালনা',
    heroClass: 'bg-[#11312A] border-emerald-400/25',
    iconBgClass: 'bg-emerald-50',
    iconTextClass: 'text-emerald-800',
    activeButtonClass: 'bg-[#11312A] text-white border-[#11312A]',
    hoverBorderClass: 'hover:border-emerald-700/40',
    accentTextClass: 'text-emerald-800',
    subtleSurfaceClass: 'bg-emerald-50/40',
  },
  expat_entrepreneur: {
    key: 'expat_entrepreneur',
    labelBn: 'প্রবাসী উদ্যোক্তা',
    roleTagBn: 'দূরবর্তী পর্যবেক্ষণ',
    summaryBn: 'প্রবাসী অংশীদারিত্ব, রিপোর্ট ও লভ্যাংশ ভিউ',
    heroClass: 'bg-[#102A43] border-sky-400/25',
    iconBgClass: 'bg-sky-50',
    iconTextClass: 'text-sky-800',
    activeButtonClass: 'bg-[#102A43] text-white border-[#102A43]',
    hoverBorderClass: 'hover:border-sky-700/40',
    accentTextClass: 'text-sky-800',
    subtleSurfaceClass: 'bg-sky-50/40',
  },
  teacher: {
    key: 'teacher',
    labelBn: 'শিক্ষক ড্যাশবোর্ড',
    roleTagBn: 'শ্রেণিকক্ষ ও পাঠদান',
    summaryBn: 'হাজিরা, মার্ক এন্ট্রি ও যাদুর কাগজ মূল্যায়ন',
    heroClass: 'bg-[#0F383B] border-teal-400/25',
    iconBgClass: 'bg-teal-50',
    iconTextClass: 'text-teal-800',
    activeButtonClass: 'bg-[#0F383B] text-white border-[#0F383B]',
    hoverBorderClass: 'hover:border-teal-700/40',
    accentTextClass: 'text-teal-800',
    subtleSurfaceClass: 'bg-teal-50/40',
  },
  employee: {
    key: 'employee',
    labelBn: 'অন্যান্য এমপ্লয়ী',
    roleTagBn: 'অফিস ও হিসাব',
    summaryBn: 'ফি আদায়, বেতন, ছুটি ও গেটপাস দায়িত্ব',
    heroClass: 'bg-[#262E3D] border-slate-400/25',
    iconBgClass: 'bg-indigo-50',
    iconTextClass: 'text-indigo-800',
    activeButtonClass: 'bg-[#262E3D] text-white border-[#262E3D]',
    hoverBorderClass: 'hover:border-indigo-700/40',
    accentTextClass: 'text-indigo-800',
    subtleSurfaceClass: 'bg-indigo-50/40',
  },
  student: {
    key: 'student',
    labelBn: 'অভিভাবক / শিক্ষার্থী',
    roleTagBn: 'পরিবার পোর্টাল',
    summaryBn: 'ফলাফল, হাজিরা, ডাইরী ও গেটপাস অ্যালার্ট',
    heroClass: 'bg-[#0B3325] border-emerald-400/25',
    iconBgClass: 'bg-emerald-50',
    iconTextClass: 'text-emerald-800',
    activeButtonClass: 'bg-[#0B3325] text-white border-[#0B3325]',
    hoverBorderClass: 'hover:border-emerald-700/40',
    accentTextClass: 'text-emerald-800',
    subtleSurfaceClass: 'bg-emerald-50/40',
  },
};

interface RoleDashboardCardProps {
  roleKey: DashboardRoleVisualKey;
  title: string;
  subtitle: string;
  metaText?: string;
  actionLabel?: string;
  icon: LucideIcon;
  isActive?: boolean;
  onClick: () => void;
}

export const RoleDashboardCard: React.FC<RoleDashboardCardProps> = ({
  roleKey,
  title,
  subtitle,
  metaText,
  actionLabel = 'প্রিভিউ খুলুন',
  icon: Icon,
  isActive = false,
  onClick,
}) => {
  const theme = ROLE_DASHBOARD_THEMES[roleKey];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left h-full rounded-xl border p-5 transition-all duration-150 flex flex-col justify-between gap-4 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1E3D]/30 ${
        isActive
          ? `${theme.subtleSurfaceClass} border-[#0F1E3D]/50`
          : `bg-white border-slate-200 ${theme.hoverBorderClass} hover:bg-slate-50/60`
      }`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div
            className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${theme.iconBgClass} ${theme.iconTextClass}`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-medium text-slate-500 pt-1 text-right tabular-nums whitespace-nowrap">
            {metaText || theme.roleTagBn}
          </span>
        </div>

        <div className="space-y-1">
          <h3 className="text-[15px] font-bold text-slate-900 font-serif leading-snug">
            {title}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">{subtitle}</p>
        </div>
      </div>

      <div
        className={`flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-semibold ${theme.accentTextClass}`}
      >
        <span>{isActive ? 'বর্তমানে সক্রিয়' : actionLabel}</span>
        <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-1 shrink-0" />
      </div>
    </button>
  );
};

interface DashboardKpiCardProps {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  iconBgClass: string;
  iconTextClass: string;
  detailClassName?: string;
  onClick?: () => void;
}

export const DashboardKpiCard: React.FC<DashboardKpiCardProps> = ({
  label,
  value,
  detail,
  icon: Icon,
  iconBgClass,
  iconTextClass,
  detailClassName = 'text-slate-600',
  onClick,
}) => {
  const sharedClass =
    'w-full h-full text-left bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4 transition-colors duration-150';

  const content = (
    <>
      <div className="min-w-0 space-y-1.5">
        <p className="text-xs font-medium text-slate-500 leading-snug">{label}</p>
        <p className="text-2xl font-bold text-slate-900 tabular-nums font-serif leading-tight">
          {value}
        </p>
        <p className={`text-xs font-semibold tabular-nums leading-snug ${detailClassName}`}>
          {detail}
        </p>
      </div>
      <div
        className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${iconBgClass} ${iconTextClass}`}
      >
        <Icon className="w-5 h-5" />
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${sharedClass} hover:border-slate-300 hover:bg-slate-50/70 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1E3D]/25`}
      >
        {content}
      </button>
    );
  }

  return <div className={sharedClass}>{content}</div>;
};

interface DashboardSectionHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}

export const DashboardSectionHeader: React.FC<DashboardSectionHeaderProps> = ({
  title,
  subtitle,
  rightSlot,
}) => (
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-3 border-b border-slate-200">
    <div className="space-y-0.5 min-w-0">
      <h2 className="text-lg font-bold text-slate-900 font-serif text-balance">{title}</h2>
      {subtitle && <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{subtitle}</p>}
    </div>
    {rightSlot && <div className="shrink-0">{rightSlot}</div>}
  </div>
);

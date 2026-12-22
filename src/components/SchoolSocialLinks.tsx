import React from 'react';
import { ExternalLink, Globe } from 'lucide-react';

export interface SchoolSocialLinkItem {
  id: 'facebook' | 'youtube' | 'website';
  labelBn: string;
  shortLabelBn: string;
  url: string;
  accentDark: string;
  accentLight: string;
  iconBg: string;
}

export const SCHOOL_SOCIAL_LINKS: SchoolSocialLinkItem[] = [
  {
    id: 'facebook',
    labelBn: 'ফেসবুক পেজ',
    shortLabelBn: 'ফেসবুক',
    url: 'https://www.facebook.com/dlikonmodelacademy/',
    accentDark:
      'bg-[#1877F2]/25 hover:bg-[#1877F2]/40 border-[#1877F2]/55 text-white',
    accentLight:
      'bg-[#EFF6FF] hover:bg-[#DBEAFE] border-[#BFDBFE] text-[#1E3A8A]',
    iconBg: 'bg-[#1877F2] text-white',
  },
  {
    id: 'youtube',
    labelBn: 'ইউটিউব চ্যানেল',
    shortLabelBn: 'ইউটিউব',
    url: 'https://www.youtube.com/channel/UCvGh_JLzXRJJvu-EAikF9pA',
    accentDark:
      'bg-[#DC2626]/25 hover:bg-[#DC2626]/40 border-[#EF4444]/55 text-white',
    accentLight:
      'bg-[#FEF2F2] hover:bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]',
    iconBg: 'bg-[#DC2626] text-white',
  },
  {
    id: 'website',
    labelBn: 'ওয়েবসাইট',
    shortLabelBn: 'ওয়েবসাইট',
    url: 'https://delicon-model-academy.vercel.app/',
    accentDark:
      'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-white',
    accentLight:
      'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-950',
    iconBg: 'bg-emerald-600 text-white',
  },
];

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M13.5 21.5v-8.2h2.76l.41-3.2H13.5V8.06c0-.93.26-1.56 1.59-1.56h1.7V3.64c-.29-.04-1.3-.14-2.48-.14-2.45 0-4.13 1.5-4.13 4.24v2.36H7.4v3.2h2.78v8.2h3.32Z" />
  </svg>
);

const YouTubeIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M21.58 7.19a2.51 2.51 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.81.42a2.51 2.51 0 0 0-1.77 1.77A26.4 26.4 0 0 0 2 12a26.4 26.4 0 0 0 .42 4.81 2.51 2.51 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.81-.42a2.51 2.51 0 0 0 1.77-1.77A26.4 26.4 0 0 0 22 12a26.4 26.4 0 0 0-.42-4.81ZM10 15.1V8.9l5.2 3.1L10 15.1Z" />
  </svg>
);

interface SchoolSocialLinksProps {
  variant?: 'dark' | 'light';
  className?: string;
  showHeading?: boolean;
  compact?: boolean;
}

export const SchoolSocialLinks: React.FC<SchoolSocialLinksProps> = ({
  variant = 'dark',
  className = '',
  showHeading = true,
  compact = false,
}) => {
  const isDark = variant === 'dark';

  return (
    <div
      aria-label="প্রতিষ্ঠানের অফিসিয়াল সোশ্যাল মিডিয়া ও ওয়েবসাইট"
      className={`flex flex-wrap items-center gap-2 ${
        isDark ? 'text-white' : 'text-stone-900'
      } ${className}`}
    >
      {showHeading && (
        <span
          className={`text-[11px] sm:text-xs font-semibold tracking-wide mr-0.5 whitespace-nowrap ${
            isDark ? 'text-sky-200/90' : 'text-stone-600'
          }`}
        >
          অফিসিয়াল লিংক:
        </span>
      )}

      {SCHOOL_SOCIAL_LINKS.map((item) => (
        <a
          key={item.id}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${item.labelBn} খুলুন`}
          className={`group inline-flex items-center gap-2 rounded-xl border font-bold transition active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
          } ${isDark ? item.accentDark : item.accentLight}`}
        >
          <span
            className={`inline-flex items-center justify-center rounded-lg shrink-0 ${
              compact ? 'w-5 h-5' : 'w-6 h-6'
            } ${item.iconBg}`}
          >
            {item.id === 'facebook' ? (
              <FacebookIcon className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            ) : item.id === 'youtube' ? (
              <YouTubeIcon className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            ) : (
              <Globe className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            )}
          </span>
          <span>{item.labelBn}</span>
          <ExternalLink
            className={`w-3 h-3 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity ${
              isDark ? 'text-white/80' : 'text-stone-500'
            }`}
          />
        </a>
      ))}
    </div>
  );
};

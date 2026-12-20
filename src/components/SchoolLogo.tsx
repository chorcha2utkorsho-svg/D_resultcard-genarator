import React from 'react';

interface SchoolLogoProps {
  customLogoUrl?: string;
  className?: string;
  size?: number;
  variant?: 'default' | 'dark-header';
}

const OFFICIAL_LOGO_URL = '/assets/aistudio/sssqsqaq_9d0210ee.png';

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  customLogoUrl,
  className = '',
  size = 64,
  variant = 'default',
}) => {
  const isDark = variant === 'dark-header';
  const trimmedCustomUrl = typeof customLogoUrl === 'string' ? customLogoUrl.trim() : '';
  const activeSrc = trimmedCustomUrl || OFFICIAL_LOGO_URL;

  const containerStyle: React.CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
    minWidth: `${size}px`,
    minHeight: `${size}px`,
    maxWidth: `${size}px`,
    maxHeight: `${size}px`,
    aspectRatio: '1 / 1',
    flexShrink: 0,
  };

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={containerStyle}
    >
      <img
        src={activeSrc}
        alt="ডি-লিকন মডেল একাডেমী লোগো"
        referrerPolicy="no-referrer"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
          filter: isDark
            ? 'drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.92)) drop-shadow(0 0 6px rgba(191, 219, 254, 0.45)) drop-shadow(0 2px 6px rgba(2, 6, 23, 0.55))'
            : 'drop-shadow(0 1px 2px rgba(15, 23, 42, 0.14))',
        }}
      />
    </div>
  );
};

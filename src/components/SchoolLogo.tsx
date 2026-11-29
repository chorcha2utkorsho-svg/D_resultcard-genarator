import React, { useId } from 'react';

interface SchoolLogoProps {
  customLogoUrl?: string;
  className?: string;
  size?: number;
  variant?: 'default' | 'dark-header';
}

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  customLogoUrl,
  className = '',
  size = 64,
  variant = 'default',
}) => {
  const uid = useId().replace(/:/g, '');
  const isDark = variant === 'dark-header';
  const arcId = `topTextArc-${uid}`;
  const sunGradId = `sunGrad-${uid}`;

  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="School Logo"
        className={`object-contain ${className}`}
        style={{
          width: size,
          height: size,
          minWidth: size,
          minHeight: size,
          maxWidth: size,
          maxHeight: size,
          borderRadius: '50%',
        }}
      />
    );
  }

  // Vector emblem accurately reflecting D-Likon Model Academy's official crest
  const laurelStroke = isDark ? '#a5b4fc' : '#4f46e5';
  const laurelFill = isDark ? '#c4b5fd' : '#6366f1';
  const ribbonBackFill = isDark ? '#8b5cf6' : '#6d28d9';
  const ribbonFrontFill = isDark ? '#a78bfa' : '#7c3aed';
  const ribbonStroke = isDark ? '#4c1d95' : '#4c1d95';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
    >
      <svg
        viewBox="0 0 200 200"
        className="w-full h-full"
        style={{ filter: isDark ? 'drop-shadow(0 2px 4px rgba(0,0,0,0.45))' : 'drop-shadow(0 1px 2px rgba(0,0,0,0.12))' }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={sunGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>

        {/* Outer Laurel Wreath Ring */}
        <circle
          cx="100"
          cy="86"
          r="76"
          fill="none"
          stroke={laurelStroke}
          strokeWidth="2.8"
          strokeDasharray="5,3"
        />

        {/* Decorative Laurel Leaves around circle */}
        {Array.from({ length: 24 }).map((_, i) => {
          const angle = (i * 15 * Math.PI) / 180;
          const x = 100 + 75 * Math.cos(angle);
          const y = 86 + 75 * Math.sin(angle);
          const rot = i * 15 + 45;
          return (
            <ellipse
              key={i}
              cx={x}
              cy={y}
              rx="6.2"
              ry="3.1"
              fill={laurelFill}
              transform={`rotate(${rot} ${x} ${y})`}
              opacity={isDark ? '0.95' : '0.85'}
            />
          );
        })}

        {/* Inner White & Orange/Gold Radiance Ring */}
        <circle cx="100" cy="86" r="62" fill="#ffffff" stroke="#ea580c" strokeWidth="4" />
        <circle cx="100" cy="86" r="57.5" fill="#ffffff" stroke="#facc15" strokeWidth="2.2" strokeDasharray="3,2" />

        {/* Sun rays radiating from behind book */}
        <g stroke="#f59e0b" strokeWidth="1.6" opacity="0.72">
          <line x1="100" y1="81" x2="100" y2="41" />
          <line x1="100" y1="81" x2="80" y2="46" />
          <line x1="100" y1="81" x2="120" y2="46" />
          <line x1="100" y1="81" x2="65" y2="56" />
          <line x1="100" y1="81" x2="135" y2="56" />
        </g>

        {/* Rising Sun Arc */}
        <path d="M 80 76 A 20 20 0 0 1 120 76 Z" fill={`url(#${sunGradId})`} />

        {/* Open Book in the center */}
        <g>
          <path
            d="M 100 83 C 90 77 75 76 66 80 L 66 99 C 75 95 90 96 100 102 Z"
            fill="#eff6ff"
            stroke="#1e3a8a"
            strokeWidth="2.5"
          />
          <path
            d="M 100 83 C 110 77 125 76 134 80 L 134 99 C 125 95 110 96 100 102 Z"
            fill="#eff6ff"
            stroke="#1e3a8a"
            strokeWidth="2.5"
          />
          <line x1="100" y1="83" x2="100" y2="102" stroke="#1e3a8a" strokeWidth="2.5" />
          <line x1="72" y1="85" x2="93" y2="85" stroke="#60a5fa" strokeWidth="1.5" />
          <line x1="72" y1="90" x2="93" y2="90" stroke="#60a5fa" strokeWidth="1.5" />
          <line x1="72" y1="95" x2="90" y2="95" stroke="#60a5fa" strokeWidth="1.5" />
          <line x1="107" y1="85" x2="128" y2="85" stroke="#60a5fa" strokeWidth="1.5" />
          <line x1="107" y1="90" x2="128" y2="90" stroke="#60a5fa" strokeWidth="1.5" />
          <line x1="107" y1="95" x2="125" y2="95" stroke="#60a5fa" strokeWidth="1.5" />
        </g>

        {/* Established Text */}
        <text
          x="100"
          y="115"
          textAnchor="middle"
          fontSize="9"
          fontWeight="bold"
          fill="#dc2626"
          fontFamily="system-ui, sans-serif"
        >
          স্থাপিতঃ ২০১৮
        </text>

        {/* Curved Academy Name in Top Inner Arc */}
        <path id={arcId} d="M 52,91 A 50,50 0 1,1 148,91" fill="none" />
        <text fontSize="10.5" fontWeight="bold" fill="#b91c1c" textAnchor="middle">
          <textPath href={`#${arcId}`} startOffset="50%">
            ডি-লিকন মডেল একাডেমী
          </textPath>
        </text>

        {/* Bottom Ribbon / Banner */}
        <g transform="translate(0, 15)">
          <path
            d="M 30,145 L 50,135 L 50,150 L 30,160 Z"
            fill={ribbonBackFill}
            stroke={ribbonStroke}
            strokeWidth="1"
          />
          <path
            d="M 170,145 L 150,135 L 150,150 L 170,160 Z"
            fill={ribbonBackFill}
            stroke={ribbonStroke}
            strokeWidth="1"
          />
          <path
            d="M 45,137 C 80,146 120,146 155,137 L 150,154 C 118,162 82,162 50,154 Z"
            fill={ribbonFrontFill}
            stroke={ribbonStroke}
            strokeWidth="1.5"
          />
          <text
            x="100"
            y="148"
            textAnchor="middle"
            fontSize="8.2"
            fontWeight="bold"
            letterSpacing="0.7"
            fill="#ffffff"
            fontFamily="Arial, sans-serif"
          >
            D-Likon Model Academy
          </text>
        </g>
      </svg>
    </div>
  );
};

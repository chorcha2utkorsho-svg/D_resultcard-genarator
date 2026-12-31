import React from 'react';

export type CertificateWatermarkStyle = 'combined' | 'logo' | 'calligraphy';

const OFFICIAL_CREST_URL = '/assets/aistudio/sssqsqaq_9d0210ee.png';

/**
 * Ornate calligraphic arabesque corner flourish rendered in pure inline SVG
 * with solid hex colors so html2canvas PDF export and browser print match 1:1.
 */
export const CertificateCornerFlourish: React.FC<{
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}> = ({ position }) => {
  const svgTransform =
    position === 'top-right'
      ? 'translate(80, 0) scale(-1, 1)'
      : position === 'bottom-left'
      ? 'translate(0, 80) scale(1, -1)'
      : position === 'bottom-right'
      ? 'translate(80, 80) scale(-1, -1)'
      : undefined;

  const posStyle: React.CSSProperties = {
    position: 'absolute',
    width: '68px',
    height: '68px',
    pointerEvents: 'none',
    zIndex: 4,
    ...(position.includes('top') ? { top: '4px' } : { bottom: '4px' }),
    ...(position.includes('left') ? { left: '4px' } : { right: '4px' }),
  };

  return (
    <svg
      aria-hidden="true"
      width="68"
      height="68"
      viewBox="0 0 80 80"
      fill="none"
      style={posStyle}
    >
      <g transform={svgTransform}>
        {/* Outer double angle bracket */}
        <path d="M4 58 L4 4 L58 4" stroke="#091e42" strokeWidth="2.2" strokeLinecap="square" />
        <path d="M9 48 L9 9 L48 9" stroke="#9a6b25" strokeWidth="1.25" strokeLinecap="square" />
        {/* Calligraphic scrollwork */}
        <path
          d="M14 44 C14 26, 22 14, 44 14"
          stroke="#9a6b25"
          strokeWidth="1.15"
          fill="none"
        />
        <path
          d="M15 30 C21 30, 24 23, 22 18 C17 18, 14 23, 15 30 Z"
          fill="#b8862d"
          fillOpacity="0.32"
          stroke="#9a6b25"
          strokeWidth="0.9"
        />
        <path
          d="M30 15 C30 21, 23 24, 18 22 C18 17, 23 14, 30 15 Z"
          fill="#b8862d"
          fillOpacity="0.32"
          stroke="#9a6b25"
          strokeWidth="0.9"
        />
        {/* Inner spiral curl */}
        <path
          d="M22 22 C28 22, 34 28, 30 34 C27 38, 22 36, 23 32 C24 29, 27 29, 27 31"
          stroke="#091e42"
          strokeWidth="1.1"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M22 22 C22 28, 28 34, 34 30 C38 27, 36 22, 32 23 C29 24, 29 27, 31 27"
          stroke="#9a6b25"
          strokeWidth="1.05"
          strokeLinecap="round"
          fill="none"
        />
        {/* Corner diamond medallion */}
        <polygon points="10,4 16,10 10,16 4,10" fill="#091e42" />
        <polygon points="10,7 13,10 10,13 7,10" fill="#d4a74a" />
        {/* Side terminal finials */}
        <circle cx="58" cy="4" r="2" fill="#9a6b25" />
        <circle cx="4" cy="58" r="2" fill="#9a6b25" />
        <polygon points="48,9 51,6 54,9 51,12" fill="#9a6b25" />
        <polygon points="9,48 6,51 9,54 12,51" fill="#9a6b25" />
        {/* Delicate tapering vine along inner frame */}
        <path d="M40 14 Q52 10 64 14" stroke="#9a6b25" strokeWidth="0.85" fill="none" />
        <path d="M14 40 Q10 52 14 64" stroke="#9a6b25" strokeWidth="0.85" fill="none" />
        <circle cx="67" cy="14" r="1.4" fill="#091e42" />
        <circle cx="14" cy="67" r="1.4" fill="#091e42" />
      </g>
    </svg>
  );
};

/**
 * Symmetrical calligraphic divider ornament between letterhead and document body.
 */
export const CertificateDividerOrnament: React.FC<{ width?: number }> = ({ width = 260 }) => (
  <svg
    aria-hidden="true"
    width={width}
    height="16"
    viewBox="0 0 260 16"
    fill="none"
    style={{ display: 'block', margin: '0 auto' }}
  >
    <line x1="0" y1="8" x2="96" y2="8" stroke="#9a6b25" strokeWidth="1" strokeOpacity="0.8" />
    <line x1="164" y1="8" x2="260" y2="8" stroke="#9a6b25" strokeWidth="1" strokeOpacity="0.8" />
    <path d="M96 8 C104 2, 114 2, 120 8 C114 14, 104 14, 96 8 Z" stroke="#9a6b25" strokeWidth="1" fill="#f5ecd8" />
    <path d="M164 8 C156 2, 146 2, 140 8 C146 14, 156 14, 164 8 Z" stroke="#9a6b25" strokeWidth="1" fill="#f5ecd8" />
    <polygon points="130,1.5 137.5,8 130,14.5 122.5,8" fill="#091e42" />
    <polygon points="130,4.2 134,8 130,11.8 126,8" fill="#d4a74a" />
    <circle cx="88" cy="8" r="1.8" fill="#9a6b25" />
    <circle cx="172" cy="8" r="1.8" fill="#9a6b25" />
  </svg>
);

/**
 * Full-page layered certificate watermark:
 * 1) Subtle diagonal calligraphic micro-pattern & filigree lattice
 * 2) Grand centered calligraphic guilloche medallion wreath + official school crest logo
 */
export const CertificateWatermarkLayer: React.FC<{
  logoUrl?: string;
  schoolName?: string;
  style?: CertificateWatermarkStyle;
}> = ({ logoUrl, schoolName = 'ডি-লিকন মডেল একাডেমী', style = 'combined' }) => {
  const showLogo = style === 'combined' || style === 'logo';
  const showCalligraphy = style === 'combined' || style === 'calligraphy';
  const activeLogoSrc = (logoUrl && logoUrl.trim()) || OFFICIAL_CREST_URL;

  // Diagonal micro-calligraphy rows for authentic security-certificate texture
  const rows = Array.from({ length: 10 }, (_, idx) => idx);
  const cols = Array.from({ length: 3 }, (_, idx) => idx);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ zIndex: 0 }}
    >
      {/* Layer 1: Soft Warm Parchment Radial Vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at center, rgba(255, 253, 246, 0.96) 0%, rgba(253, 248, 234, 0.65) 70%, rgba(246, 236, 210, 0.42) 100%)',
        }}
      />

      {/* Layer 2: Subtle Geometric Diamond Guilloche Security Lattice */}
      {showCalligraphy && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(184, 134, 45, 0.055) 0px, rgba(184, 134, 45, 0.055) 1px, transparent 1px, transparent 34px), repeating-linear-gradient(-45deg, rgba(9, 30, 66, 0.032) 0px, rgba(9, 30, 66, 0.032) 1px, transparent 1px, transparent 34px)',
          }}
        />
      )}

      {/* Layer 3: Subtle Diagonal Calligraphic School Name Watermark */}
      {showCalligraphy && (
        <div
          style={{
            position: 'absolute',
            top: '-18%',
            left: '-22%',
            width: '144%',
            height: '136%',
            transform: 'rotate(-28deg)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-around',
            alignItems: 'center',
            opacity: 0.068,
            color: '#7a5418',
            fontFamily: "'Kalpurush', 'Hind Siliguri', serif",
            fontWeight: 700,
            pointerEvents: 'none',
          }}
        >
          {rows.map((r) => (
            <div
              key={r}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-around',
                width: '100%',
                whiteSpace: 'nowrap',
                fontSize: '15px',
                letterSpacing: '0.06em',
                paddingLeft: r % 2 === 0 ? '0px' : '70px',
              }}
            >
              {cols.map((c) => (
                <span key={c} style={{ margin: '0 26px' }}>
                  ❖ {schoolName} · D-Likon Model Academy ❖
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Layer 4: Center Royal Calligraphic Guilloche Rosette + Official Logo Watermark */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingTop: '48px',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: '440px',
            height: '440px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Ornamental SVG Guilloche Seal Ring */}
          {showCalligraphy && (
            <svg
              width="440"
              height="440"
              viewBox="0 0 440 440"
              fill="none"
              style={{
                position: 'absolute',
                inset: 0,
                opacity: showLogo ? 0.2 : 0.26,
              }}
            >
              {/* Outer concentric rings */}
              <circle cx="220" cy="220" r="208" stroke="#9a6b25" strokeWidth="1.5" />
              <circle
                cx="220"
                cy="220"
                r="200"
                stroke="#091e42"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <circle cx="220" cy="220" r="186" stroke="#9a6b25" strokeWidth="1.2" />

              {/* 24 Radial Calligraphic Petal Loops (Guilloche Starburst) */}
              {Array.from({ length: 24 }, (_, i) => {
                const angle = (i * 360) / 24;
                return (
                  <ellipse
                    key={i}
                    cx="220"
                    cy="220"
                    rx="192"
                    ry="56"
                    transform={`rotate(${angle} 220 220)`}
                    stroke={i % 2 === 0 ? '#9a6b25' : '#091e42'}
                    strokeWidth="0.7"
                    strokeOpacity="0.6"
                  />
                );
              })}

              {/* 12 Cardinal Diamond Finials */}
              {Array.from({ length: 12 }, (_, i) => {
                const angle = (i * 360) / 12;
                return (
                  <g key={i} transform={`rotate(${angle} 220 220)`}>
                    <polygon points="220,7 224,14 220,21 216,14" fill="#9a6b25" />
                  </g>
                );
              })}

              {/* Inner Seal Rings */}
              <circle cx="220" cy="220" r="154" fill="#fffdf6" fillOpacity="0.72" />
              <circle cx="220" cy="220" r="154" stroke="#9a6b25" strokeWidth="1.4" />
              <circle
                cx="220"
                cy="220"
                r="146"
                stroke="#091e42"
                strokeWidth="0.9"
                strokeDasharray="2 3"
              />

              {/* Pure Calligraphy Center Monogram when Logo is hidden */}
              {!showLogo && (
                <>
                  <text
                    x="220"
                    y="206"
                    textAnchor="middle"
                    fill="#091e42"
                    fontSize="44"
                    fontWeight="700"
                    fontFamily="Georgia, serif"
                    letterSpacing="4"
                  >
                    D L M A
                  </text>
                  <line x1="150" y1="222" x2="290" y2="222" stroke="#9a6b25" strokeWidth="1.5" />
                  <text
                    x="220"
                    y="252"
                    textAnchor="middle"
                    fill="#8a5a19"
                    fontSize="20"
                    fontWeight="700"
                    fontFamily="'Kalpurush', 'Hind Siliguri', serif"
                  >
                    {schoolName}
                  </text>
                  <text
                    x="220"
                    y="276"
                    textAnchor="middle"
                    fill="#091e42"
                    fontSize="13"
                    fontWeight="600"
                    fontFamily="'Kalpurush', 'Hind Siliguri', serif"
                  >
                    স্থাপিত: ২০১৮ ইং
                  </text>
                </>
              )}
            </svg>
          )}

          {/* Official School Crest Logo Watermark */}
          {showLogo && (
            <img
              src={activeLogoSrc}
              alt=""
              referrerPolicy="no-referrer"
              style={{
                position: 'relative',
                zIndex: 1,
                width: style === 'logo' ? '330px' : '268px',
                height: style === 'logo' ? '330px' : '268px',
                objectFit: 'contain',
                opacity: style === 'logo' ? 0.135 : 0.12,
                filter: 'saturate(0.85) contrast(1.05)',
                pointerEvents: 'none',
              }}
            />
          )}
        </div>
      </div>

      {/* Layer 5: Delicate Top & Bottom Inner Ornamental Security Band */}
      {showCalligraphy && (
        <>
          <div
            style={{
              position: 'absolute',
              top: '14px',
              left: '78px',
              right: '78px',
              borderTop: '1px dotted rgba(154, 107, 37, 0.55)',
              height: '0px',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: '14px',
              left: '78px',
              right: '78px',
              borderBottom: '1px dotted rgba(154, 107, 37, 0.55)',
              height: '0px',
            }}
          />
        </>
      )}
    </div>
  );
};

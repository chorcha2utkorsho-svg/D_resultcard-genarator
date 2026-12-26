import React from 'react';
import { IdCardTemplateConfig } from '../utils/idCardTemplates';

/** Decorative Canva-style translucent artwork rendered inside card headers */
export const CardHeaderSvgBackdrop: React.FC<{
  template: IdCardTemplateConfig;
  compact?: boolean;
}> = ({ template, compact = false }) => {
  const accent = template.headerAccentSoft;
  const line = template.headerAccentColor;

  if (template.headerStyle === 'diagonal') {
    return (
      <svg
        viewBox="0 0 180 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.18,
          pointerEvents: 'none',
        }}
      >
        <polygon points="105,0 180,0 180,60 72,60" fill={accent} />
        <line x1="100" y1="0" x2="66" y2="60" stroke={line} strokeWidth="2.4" />
        <line x1="112" y1="0" x2="78" y2="60" stroke={accent} strokeWidth="1" />
      </svg>
    );
  }

  if (template.headerStyle === 'facets') {
    return (
      <svg
        viewBox="0 0 180 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.22,
          pointerEvents: 'none',
        }}
      >
        <polygon points="130,0 180,0 180,48" fill={line} />
        <polygon points="148,0 180,0 180,26" fill={accent} />
        <polygon points="0,34 38,60 0,60" fill={accent} opacity="0.55" />
      </svg>
    );
  }

  if (template.headerStyle === 'arch_halo') {
    return (
      <svg
        viewBox="0 0 180 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.24,
          pointerEvents: 'none',
        }}
      >
        <circle cx="155" cy="12" r="34" fill={accent} opacity="0.45" />
        <circle cx="24" cy="54" r="24" fill="none" stroke={accent} strokeWidth="2" />
        <circle cx="155" cy="12" r="46" fill="none" stroke={line} strokeWidth="1.2" />
      </svg>
    );
  }

  if (template.headerStyle === 'editorial_frame') {
    return (
      <svg
        viewBox="0 0 180 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.55,
          pointerEvents: 'none',
        }}
      >
        <path
          d="M6,14 L6,6 L18,6 M174,14 L174,6 L162,6"
          fill="none"
          stroke={line}
          strokeWidth="1.4"
        />
        <circle cx="164" cy="22" r="28" fill="none" stroke={line} strokeWidth="0.8" opacity="0.3" />
      </svg>
    );
  }

  if (template.headerStyle === 'asymmetric_swoop') {
    return (
      <svg
        viewBox="0 0 180 60"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.24,
          pointerEvents: 'none',
        }}
      >
        <path d="M180,0 L110,0 Q135,34 180,46 Z" fill={line} />
        <path d="M180,0 L132,0 Q150,24 180,32 Z" fill={accent} />
        {!compact && <circle cx="16" cy="12" r="10" fill={accent} opacity="0.35" />}
      </svg>
    );
  }

  // Default: concentric golden crest arcs
  return (
    <svg
      viewBox="0 0 100 50"
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: 0,
        right: 0,
        width: compact ? '68px' : '82px',
        height: compact ? '34px' : '40px',
        opacity: 0.2,
        pointerEvents: 'none',
      }}
    >
      <circle cx="94" cy="4" r="38" fill="none" stroke={accent} strokeWidth="1.6" />
      <circle cx="94" cy="4" r="26" fill="none" stroke={line} strokeWidth="1.2" />
    </svg>
  );
};

/** Distinctive bottom-edge silhouette for each Canva header style */
export const CardHeaderBottomEdge: React.FC<{
  template: IdCardTemplateConfig;
}> = ({ template }) => {
  const fill = template.cardBg;
  const stroke = template.headerAccentColor;

  if (template.headerStyle === 'diagonal') {
    return (
      <svg
        viewBox="0 0 189 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: 'absolute', left: 0, bottom: '-1px', width: '100%', height: '10px', display: 'block' }}
      >
        <path d="M0,10 L189,1 L189,12 L0,12 Z" fill={fill} />
        <path d="M0,10 L189,1" fill="none" stroke={stroke} strokeWidth="2.1" />
      </svg>
    );
  }

  if (template.headerStyle === 'facets') {
    return (
      <svg
        viewBox="0 0 189 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: 'absolute', left: 0, bottom: '-1px', width: '100%', height: '10px', display: 'block' }}
      >
        <path d="M0,2 L94.5,11 L189,2 L189,12 L0,12 Z" fill={fill} />
        <path d="M0,2 L94.5,11 L189,2" fill="none" stroke={stroke} strokeWidth="1.9" />
      </svg>
    );
  }

  if (template.headerStyle === 'arch_halo') {
    return (
      <svg
        viewBox="0 0 189 12"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: 'absolute', left: 0, bottom: '-1px', width: '100%', height: '11px', display: 'block' }}
      >
        <path d="M0,11 Q94.5,-2 189,11 L189,12 L0,12 Z" fill={fill} />
        <path d="M0,11 Q94.5,-2 189,11" fill="none" stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }

  if (template.headerStyle === 'editorial_frame') {
    return (
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '3px',
          background: `linear-gradient(90deg, ${template.borderColor} 0%, ${stroke} 22%, ${template.headerAccentSoft} 50%, ${stroke} 78%, ${template.borderColor} 100%)`,
        }}
      />
    );
  }

  if (template.headerStyle === 'asymmetric_swoop') {
    return (
      <svg
        viewBox="0 0 189 14"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ position: 'absolute', left: 0, bottom: '-1px', width: '100%', height: '11px', display: 'block' }}
      >
        <path d="M0,12 C52,13 118,-2 189,6 L189,14 L0,14 Z" fill={fill} />
        <path d="M0,12 C52,13 118,-2 189,6" fill="none" stroke={stroke} strokeWidth="2.2" />
      </svg>
    );
  }

  // Default wave
  return (
    <svg
      viewBox="0 0 189 10"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ position: 'absolute', left: 0, bottom: '-1px', width: '100%', height: '9px', display: 'block' }}
    >
      <path d="M0,2 Q94.5,11 189,2 L189,10 L0,10 Z" fill={fill} />
      <path d="M0,2 Q94.5,11 189,2" fill="none" stroke={stroke} strokeWidth="1.8" />
    </svg>
  );
};

/** Subtle institutional crest SVG watermark matched to template palette */
export const CardWatermarkSvg: React.FC<{
  template: IdCardTemplateConfig;
}> = ({ template }) => (
  <svg
    viewBox="0 0 120 120"
    aria-hidden="true"
    style={{
      position: 'absolute',
      left: '50%',
      top: '56%',
      transform: 'translate(-50%, -50%)',
      width: '108px',
      height: '108px',
      opacity: 0.055,
      pointerEvents: 'none',
      zIndex: 0,
    }}
  >
    <circle cx="60" cy="60" r="54" fill="none" stroke={template.watermarkStroke} strokeWidth="2.5" strokeDasharray="4 3" />
    <circle cx="60" cy="60" r="44" fill="none" stroke={template.watermarkAccent} strokeWidth="1.5" />
    <path
      d="M60 22 L84 32 V58 C84 76 72 89 60 96 C48 89 36 76 36 58 V32 Z"
      fill="none"
      stroke={template.watermarkStroke}
      strokeWidth="2.5"
    />
    <path d="M48 56 L57 65 L74 47" fill="none" stroke={template.watermarkAccent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

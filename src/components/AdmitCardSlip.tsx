import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { SchoolInfo, Student } from '../types';
import { toBengaliRoll } from '../utils/bengali';
import { buildAdmitExamQrToken } from '../utils/examRoutine';
import { SchoolLogo } from './SchoolLogo';
import { Camera, User } from 'lucide-react';

export interface AdmitCardSlipProps {
  student: Student;
  classNameBn: string;
  examName: string;
  schoolInfo: SchoolInfo;
  side?: 'front' | 'back';
  customLogoUrl?: string;
  examControllerSignatureUrl?: string;
  examMotto?: string;
  examDateBannerBn?: string;
  roomNo?: string;
  onPhotoUpload?: (studentId: string, base64: string) => void;
}

export const AdmitCardSlip: React.FC<AdmitCardSlipProps> = ({
  student,
  classNameBn,
  examName,
  schoolInfo,
  side = 'front',
  customLogoUrl,
  examControllerSignatureUrl,
  examMotto = 'শিক্ষা • মূল্যবোধ • সাফল্য',
  examDateBannerBn,
  roomNo,
  onPhotoUpload,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [examQrDataUrl, setExamQrDataUrl] = useState<string>('');

  const activeLogo = customLogoUrl || schoolInfo.logoUrl;
  const studentIdDisplay = student.id.replace('std_', '').slice(0, 6);
  const examQrPayload = buildAdmitExamQrToken(student);

  useEffect(() => {
    if (side !== 'front') return;
    let cancelled = false;
    QRCode.toDataURL(examQrPayload, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#091e42',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setExamQrDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setExamQrDataUrl('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [side, examQrPayload]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onPhotoUpload) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        onPhotoUpload(student.id, base64);
      }
    };
    reader.readAsDataURL(file);
  };

  // 8 Standard Examination Rules (Formal, Academic Bengali)
  const instructions = [
    'পরীক্ষা শুরু হওয়ার অন্তত ১৫ মিনিট পূর্বে পরীক্ষার্থীকে নিজ নিজ নির্ধারিত আসনে উপস্থিত হতে হবে।',
    'এই প্রবেশপত্র (Admit Card) ব্যতিত কোনো শিক্ষার্থীকে পরীক্ষা কক্ষে প্রবেশ করতে দেওয়া হবে না।',
    'পরীক্ষার হলে প্রয়োজনীয় কলম, পেন্সিল, স্কেল, ইরেজার ও জ্যামিতি বক্স ব্যতীত কোনো বই বা অননুমোদিত কাগজ আনা সম্পূর্ণ নিষিদ্ধ।',
    'উত্তরপত্রের কভার পৃষ্ঠায় রোল নম্বর, শ্রেণি ও অন্যান্য তথ্য নির্ভুলভাবে লিখতে হবে। কোনো কাটাকাটি করা যাবে না।',
    'পরীক্ষা চলাকালীন যেকোনো প্রকার অসদুপায় অবলম্বন, শৃঙ্খলা ভঙ্গ বা অপরের সাথে কথা বলা কঠোরভাবে নিষিদ্ধ।',
    'পরীক্ষা শেষ না হওয়া পর্যন্ত পরিদর্শকের অনুমতি ছাড়া কোনো অবস্থাতেই পরীক্ষা কক্ষ ত্যাগ করা যাবে না।',
    'ঘণ্টা পড়ার সাথে সাথে লেখা বন্ধ করে উত্তরপত্র পরিদর্শকের নিকট জমা দিয়ে সুশৃঙ্খলভাবে কক্ষ ত্যাগ করতে হবে।',
    'প্রবেশপত্রটি যত্নসহকারে সংরক্ষণ করতে হবে; হারিয়ে গেলে অবিলম্বে পরীক্ষা নিয়ন্ত্রককে অবহিত করতে হবে।',
  ];

  // ==========================================
  // BACK SIDE (ওপিঠ) - GENERAL EXAM RULES
  // ==========================================
  if (side === 'back') {
    return (
      <div
        className="admit-card-slip admit-card-back bg-white text-black border-2 border-[#091e42] rounded-md flex flex-col justify-between select-none relative box-border overflow-hidden"
        style={{
          fontFamily: "'Kalpurush', 'Hind Siliguri', 'SolaimanLipi', sans-serif",
          height: '100%',
          width: '100%',
          maxHeight: '135mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          border: '1.5px solid #091e42',
          borderRadius: '6px',
          backgroundColor: '#ffffff',
          position: 'relative',
          boxShadow: '0 2px 8px rgba(9, 30, 66, 0.08)',
        }}
      >
        {/* Top Header */}
        <div
          style={{
            background: 'linear-gradient(180deg, #061638 0%, #0e2b64 100%)',
            color: '#ffffff',
            padding: '7px 10px 6px 10px',
            textAlign: 'center',
            borderBottom: '2px solid #d97706',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#ffffff', letterSpacing: '0.3px' }}>
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </div>
          <div
            style={{
              fontSize: '9.5px',
              fontWeight: 'bold',
              color: '#fbbf24',
              marginTop: '1px',
              letterSpacing: '0.4px',
            }}
          >
            পরীক্ষার্থীদের জন্য সাধারণ নির্দেশনাবলী (General Examination Rules)
          </div>
        </div>

        {/* Student Quick Reference Bar */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #cbd5e1',
            padding: '3.5px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '8.5px',
            color: '#334155',
          }}
        >
          <span>
            শিক্ষার্থী: <strong style={{ color: '#091e42', fontSize: '9.5px' }}>{student.nameBn}</strong>
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            শ্রেণি: <strong style={{ color: '#091e42' }}>{classNameBn}</strong> · রোল:{' '}
            <strong style={{ color: '#091e42' }}>{toBengaliRoll(student.roll)}</strong> · আইডি:{' '}
            <strong style={{ fontFamily: 'monospace', color: '#091e42' }}>{studentIdDisplay}</strong>
          </span>
        </div>

        {/* 8 Numbered Examination Rules */}
        <div
          style={{
            padding: '6px 12px',
            flex: '1 1 auto',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-around',
            gap: '2px',
          }}
        >
          {instructions.map((text, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                fontSize: '8.5px',
                lineHeight: '1.28',
                color: '#1e293b',
              }}
            >
              <span
                style={{
                  minWidth: '16px',
                  fontWeight: 'bold',
                  color: '#091e42',
                  flexShrink: 0,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {(idx + 1).toLocaleString('bn-BD')}।
              </span>
              <span>{text}</span>
            </div>
          ))}
        </div>

        {/* Authority & Hotline Strip */}
        <div
          style={{
            borderTop: '1px dashed #cbd5e1',
            padding: '4px 10px 3.5px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '7.5px',
            color: '#475569',
            backgroundColor: '#f8fafc',
          }}
        >
          <div>
            <span>
              হটলাইন: <strong style={{ color: '#0f172a' }}>{schoolInfo.phone || '01700-000000'}</strong>
            </span>
          </div>
          <div style={{ fontWeight: 'bold', color: '#091e42' }}>
            পরীক্ষা নিয়ন্ত্রক · {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </div>
        </div>

        {/* Bottom Banner */}
        <div
          style={{
            backgroundColor: '#091e42',
            color: '#ffffff',
            padding: '3.5px 6px',
            textAlign: 'center',
            fontSize: '7.5px',
            fontWeight: 600,
            letterSpacing: '0.3px',
          }}
        >
          সততা ও সুশৃঙ্খলতা সাফল্যের মূল সোপান · Discipline &amp; Honesty is the Key to Success
        </div>
      </div>
    );
  }

  // ==========================================
  // FRONT SIDE (এপিঠ) - PRESTIGIOUS STANDARD DESIGN + PHOTO + EXAM QR + SINGLE EXAM CONTROLLER SIGNATURE
  // ==========================================
  const resolvedExamName = (examName || '').trim() || 'বার্ষিক পরীক্ষা - ২০২৬';
  const resolvedDateBanner =
    (examDateBannerBn || '').trim() || 'পরীক্ষার তারিখ: রুটিন অনুযায়ী';
  const trimmedRoom = (roomNo || '').trim();

  return (
    <div
      className="admit-card-slip admit-card-front bg-white text-black rounded-md flex flex-col justify-between select-none relative box-border overflow-hidden"
      style={{
        fontFamily: "'Kalpurush', 'Hind Siliguri', 'SolaimanLipi', sans-serif",
        height: '100%',
        width: '100%',
        maxHeight: '135mm',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        border: '1.5px solid #091e42',
        borderRadius: '6px',
        backgroundColor: '#ffffff',
        position: 'relative',
        boxShadow: '0 2px 8px rgba(9, 30, 66, 0.08)',
      }}
    >
      {/* Delicate Inner Security Frame Hairline */}
      <div
        style={{
          position: 'absolute',
          inset: '3px',
          border: '0.75px solid rgba(217, 119, 6, 0.35)',
          borderRadius: '4px',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      {/* 1. TOP NAVY HEADER BANNER + DOUBLE GOLD ACCENT */}
      <div
        style={{
          background: 'linear-gradient(180deg, #061638 0%, #0d275c 100%)',
          color: '#ffffff',
          padding: '7px 11px 6px 11px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '2px solid #d97706',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        {/* Left: Circular School Crest */}
        <div
          style={{
            width: '44px',
            minWidth: '44px',
            height: '44px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {activeLogo ? (
            <img
              src={activeLogo}
              alt="School Logo"
              style={{
                width: '42px',
                height: '42px',
                objectFit: 'contain',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                border: '1.5px solid #f59e0b',
                padding: '1.5px',
                boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
              }}
            />
          ) : (
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                border: '1.5px solid #f59e0b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
              }}
            >
              <SchoolLogo size={38} />
            </div>
          )}
        </div>

        {/* Center: School Titles & Motto */}
        <div
          style={{
            flex: '1 1 auto',
            minWidth: 0,
            textAlign: 'center',
            padding: '0 6px',
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: '15px',
              fontWeight: 900,
              color: '#ffffff',
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              letterSpacing: '0.25px',
            }}
          >
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </h2>
          <div
            style={{
              fontSize: '10.5px',
              fontWeight: 700,
              color: '#fde68a',
              fontFamily: "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
              lineHeight: 1.2,
              marginTop: '1px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              letterSpacing: '0.35px',
            }}
          >
            D-Likon Model Academy
          </div>
          <div
            style={{
              fontSize: '7.5px',
              color: '#cbd5e1',
              fontWeight: 500,
              lineHeight: 1.15,
              marginTop: '1px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {examMotto}
          </div>
        </div>

        {/* Right spacer to visually center header typography */}
        <div style={{ width: '32px', minWidth: '32px', flexShrink: 0 }} />
      </div>

      {/* 2. CENTERED ADMIT CARD EMBLEM WITH EDITORIAL RULES */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '5px 12px 3px 12px',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            flex: '1 1 auto',
            height: '1px',
            background: 'linear-gradient(90deg, transparent 0%, #cbd5e1 100%)',
          }}
        />
        <div
          style={{
            backgroundColor: '#091e42',
            color: '#ffffff',
            border: '1.5px solid #d97706',
            borderRadius: '9999px',
            padding: '2.5px 20px',
            fontSize: '10px',
            fontWeight: 800,
            letterSpacing: '0.5px',
            lineHeight: 1.2,
            boxShadow: '0 2px 4px rgba(9, 30, 66, 0.2)',
            whiteSpace: 'nowrap',
          }}
        >
          প্রবেশপত্র · ADMIT CARD
        </div>
        <div
          style={{
            flex: '1 1 auto',
            height: '1px',
            background: 'linear-gradient(90deg, #cbd5e1 0%, transparent 100%)',
          }}
        />
      </div>

      {/* 3. MIDDLE SECTION: 4-ROW STUDENT MATRIX + PHOTO & EXAM QR CODE */}
      <div
        style={{
          padding: '0 10px',
          display: 'flex',
          gap: '10px',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        {/* Left Column: Crisp 4-Row Institutional Table */}
        <div
          style={{
            flex: '1 1 auto',
            minWidth: 0,
            border: '1px solid #334155',
            borderRadius: '3px',
            overflow: 'hidden',
            backgroundColor: '#ffffff',
            position: 'relative',
            boxSizing: 'border-box',
          }}
        >
          {/* Subtle Crest Watermark Behind Table */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 0.045,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          >
            {activeLogo ? (
              <img
                src={activeLogo}
                alt=""
                style={{ width: '76px', height: '76px', objectFit: 'contain' }}
              />
            ) : (
              <SchoolLogo size={76} />
            )}
          </div>

          <div style={{ position: 'relative', zIndex: 1 }}>
            {/* Row 1: Student's Name */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderBottom: '1px solid #cbd5e1',
              }}
            >
              <div
                style={{
                  width: '78px',
                  minWidth: '78px',
                  borderRight: '1px solid #cbd5e1',
                  backgroundColor: 'rgba(248, 250, 252, 0.85)',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#091e42' }}>
                  শিক্ষার্থীর নাম:
                </div>
                <div style={{ fontSize: '7px', color: '#64748b', fontFamily: 'sans-serif' }}>
                  Student&apos;s Name
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#0f172a',
                  lineHeight: 1.2,
                  wordBreak: 'break-word',
                }}
              >
                {student.nameBn}
              </div>
            </div>

            {/* Row 2: Class */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderBottom: '1px solid #cbd5e1',
              }}
            >
              <div
                style={{
                  width: '78px',
                  minWidth: '78px',
                  borderRight: '1px solid #cbd5e1',
                  backgroundColor: 'rgba(248, 250, 252, 0.85)',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#091e42' }}>
                  শ্রেণি:
                </div>
                <div style={{ fontSize: '7px', color: '#64748b', fontFamily: 'sans-serif' }}>
                  Class
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.2,
                }}
              >
                <span>{classNameBn}</span>
                {trimmedRoom && (
                  <span style={{ fontSize: '8.5px', color: '#475569', fontWeight: 600 }}>
                    কক্ষ: <strong style={{ color: '#091e42' }}>{trimmedRoom}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Row 3: Roll No. */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderBottom: '1px solid #cbd5e1',
              }}
            >
              <div
                style={{
                  width: '78px',
                  minWidth: '78px',
                  borderRight: '1px solid #cbd5e1',
                  backgroundColor: 'rgba(248, 250, 252, 0.85)',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#091e42' }}>
                  রোল নং:
                </div>
                <div style={{ fontSize: '7px', color: '#64748b', fontFamily: 'sans-serif' }}>
                  Roll No.
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#091e42',
                  lineHeight: 1.2,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span>{toBengaliRoll(student.roll)}</span>
                <span style={{ fontSize: '8px', color: '#64748b', fontFamily: 'monospace', fontWeight: 600 }}>
                  ID: {studentIdDisplay}
                </span>
              </div>
            </div>

            {/* Row 4: Exam Name */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
              }}
            >
              <div
                style={{
                  width: '78px',
                  minWidth: '78px',
                  borderRight: '1px solid #cbd5e1',
                  backgroundColor: 'rgba(248, 250, 252, 0.85)',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#091e42' }}>
                  পরীক্ষার নাম:
                </div>
                <div style={{ fontSize: '7px', color: '#64748b', fontFamily: 'sans-serif' }}>
                  Exam Name
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '9.5px',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.2,
                }}
              >
                {resolvedExamName}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Student Portrait + Special Exam Attendance QR Underneath */}
        <div
          style={{
            width: '72px',
            minWidth: '72px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
            flexShrink: 0,
            boxSizing: 'border-box',
          }}
        >
          {/* Student Portrait Frame */}
          <div
            onClick={() => fileInputRef.current?.click()}
            title="ছবি পরিবর্তন বা আপলোড করতে ক্লিক করুন"
            style={{
              width: '66px',
              height: '72px',
              border: '1.2px solid #091e42',
              borderRadius: '3px',
              backgroundColor: '#f8fafc',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              boxSizing: 'border-box',
              cursor: onPhotoUpload ? 'pointer' : 'default',
              boxShadow: '0 1px 3px rgba(9, 30, 66, 0.12)',
            }}
          >
            {student.avatarUrl ? (
              <img
                src={student.avatarUrl}
                alt={student.nameBn}
                referrerPolicy="no-referrer"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                }}
              />
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '3px',
                  color: '#64748b',
                  textAlign: 'center',
                }}
              >
                <User style={{ width: '20px', height: '20px', color: '#94a3b8' }} />
                <span style={{ fontSize: '6.5px', fontWeight: 700, color: '#64748b', marginTop: '2px' }}>
                  ছবি নেই
                </span>
              </div>
            )}

            {/* Screen-only Camera Hover Overlay */}
            {onPhotoUpload && (
              <div
                className="no-print"
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: 'rgba(9, 30, 66, 0.65)',
                  opacity: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'opacity 0.15s ease-in-out',
                  color: '#ffffff',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}
              >
                <Camera style={{ width: '14px', height: '14px', color: '#fbbf24' }} />
                <span style={{ fontSize: '6px', fontWeight: 'bold', marginTop: '1px' }}>আপলোড</span>
              </div>
            )}
          </div>

          {/* Special Exam Attendance QR Code directly underneath photo */}
          <div
            title={`পরীক্ষা উপস্থিতি বিশেষ QR: ${examQrPayload}`}
            style={{
              width: '66px',
              border: '1.2px solid #091e42',
              borderRadius: '3px',
              backgroundColor: '#ffffff',
              padding: '2px 2px 1.5px 2px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box',
            }}
          >
            {examQrDataUrl ? (
              <img
                src={examQrDataUrl}
                alt={`Exam Attendance QR ${examQrPayload}`}
                style={{
                  width: '50px',
                  height: '50px',
                  display: 'block',
                  imageRendering: 'pixelated',
                }}
              />
            ) : (
              <div
                style={{
                  width: '50px',
                  height: '50px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '6px',
                  color: '#64748b',
                }}
              >
                QR...
              </div>
            )}
            <span
              style={{
                fontSize: '5.5px',
                fontWeight: 700,
                color: '#091e42',
                lineHeight: 1.05,
                marginTop: '1px',
                whiteSpace: 'nowrap',
              }}
            >
              পরীক্ষা উপস্থিতি QR
            </span>
          </div>

          {/* Hidden File Input for Direct Photo Upload */}
          {onPhotoUpload && (
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              style={{
                display: 'none',
                visibility: 'hidden',
                position: 'absolute',
                width: 0,
                height: 0,
                opacity: 0,
                pointerEvents: 'none',
              }}
              tabIndex={-1}
              aria-hidden="true"
            />
          )}
        </div>
      </div>

      {/* 4. FULL-WIDTH CREAM / AMBER EXAM NAME & DATE BANNER */}
      <div
        style={{
          margin: '3px 10px 2px 10px',
          backgroundColor: '#fffbeb',
          border: '1px solid #d97706',
          borderRadius: '5px',
          padding: '5px 10px',
          textAlign: 'center',
          boxSizing: 'border-box',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            fontSize: '10px',
            fontWeight: 800,
            color: '#091e42',
            lineHeight: 1.25,
          }}
        >
          {resolvedExamName}
        </div>
        <div
          style={{
            fontSize: '9.5px',
            fontWeight: 700,
            color: '#1e293b',
            lineHeight: 1.25,
            marginTop: '1px',
          }}
        >
          {resolvedDateBanner}
        </div>
      </div>

      {/* 5. HORIZONTAL DASHED DIVIDER */}
      <div
        style={{
          margin: '2px 10px 0 10px',
          borderTop: '1px dashed #cbd5e1',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      />

      {/* 6. SINGLE AUTHORIZED SIGNATURE ROW — EXAM CONTROLLER ONLY (পরীক্ষা নিয়ন্ত্রক) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          padding: '2px 14px 2px 14px',
          boxSizing: 'border-box',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        {/* Left: Official Controller Seal / Attestation Mark */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            paddingBottom: '2px',
          }}
        >
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              border: '1px solid rgba(9, 30, 66, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#f8fafc',
              flexShrink: 0,
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#091e42"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <div style={{ lineHeight: 1.15 }}>
            <div style={{ fontSize: '7px', fontWeight: 700, color: '#091e42' }}>
              অনুমোদিত প্রবেশপত্র
            </div>
            <div style={{ fontSize: '6.5px', color: '#64748b' }}>
              পরীক্ষা নিয়ন্ত্রণ দপ্তর
            </div>
          </div>
        </div>

        {/* Right: Single Signature — পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '136px',
          }}
        >
          <div
            style={{
              height: '22px',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              marginBottom: '2px',
              width: '100%',
            }}
          >
            {examControllerSignatureUrl && (
              <img
                src={examControllerSignatureUrl}
                alt="পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর"
                style={{ maxHeight: '22px', maxWidth: '96px', objectFit: 'contain' }}
              />
            )}
          </div>
          <div
            style={{
              width: '100%',
              borderTop: '1px solid #091e42',
              paddingTop: '2.5px',
              textAlign: 'center',
              fontSize: '8.5px',
              fontWeight: 800,
              color: '#091e42',
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
            }}
          >
            পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর
          </div>
          <div
            style={{
              fontSize: '6.5px',
              color: '#475569',
              fontWeight: 600,
              lineHeight: 1.1,
              marginTop: '1px',
              whiteSpace: 'nowrap',
            }}
          >
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </div>
        </div>
      </div>

      {/* 7. BOTTOM SOFT ROSE WARNING STRIP */}
      <div
        style={{
          margin: '2px 10px 6px 10px',
          backgroundColor: '#fff1f2',
          border: '1px solid #fda4af',
          borderRadius: '4px',
          padding: '3.5px 8px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          boxSizing: 'border-box',
          position: 'relative',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="#facc15"
          stroke="#451a03"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ flexShrink: 0 }}
          aria-hidden="true"
        >
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        <span
          style={{
            flex: '1 1 auto',
            textAlign: 'center',
            fontSize: '7.5px',
            fontWeight: 600,
            color: '#9f1239',
            lineHeight: 1.25,
          }}
        >
          পরীক্ষার্থীকে অবশ্যই এই কার্ড সাথে আনতে হবে · Students must bring this card
        </span>
      </div>
    </div>
  );
};

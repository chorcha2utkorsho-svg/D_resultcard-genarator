import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { ExamRoutineEntry, SchoolInfo, Student } from '../types';
import { toBengaliNumber, toBengaliRoll } from '../utils/bengali';
import {
  buildAdmitExamQrToken,
  formatCompactTimeRangeBn,
  formatDateToBengaliWithWeekday,
  sortRoutineEntries,
} from '../utils/examRoutine';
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
  routineEntries?: ExamRoutineEntry[];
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
  routineEntries = [],
  roomNo,
  onPhotoUpload,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [examQrDataUrl, setExamQrDataUrl] = useState<string>('');

  const activeLogo = customLogoUrl || schoolInfo.logoUrl;
  const studentIdDisplay = student.id.replace('std_', '').slice(0, 6);
  const examQrPayload = buildAdmitExamQrToken(student);
  const resolvedExamName = (examName || '').trim() || 'বার্ষিক পরীক্ষা - ২০২৬';
  const trimmedRoom = (roomNo || '').trim();
  const sortedRoutine = useMemo(() => sortRoutineEntries(routineEntries), [routineEntries]);

  useEffect(() => {
    if (side !== 'front') return;
    let cancelled = false;
    QRCode.toDataURL(examQrPayload, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#061a4c',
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

  // Standard 8 rules (used when no routine is entered yet on back side)
  const fallbackFullRules = [
    'পরীক্ষা শুরু হওয়ার অন্তত ১৫ মিনিট পূর্বে পরীক্ষার্থীকে নিজ নিজ নির্ধারিত আসনে উপস্থিত হতে হবে।',
    'এই প্রবেশপত্র (Admit Card) ব্যতীত কোনো শিক্ষার্থীকে পরীক্ষা কক্ষে প্রবেশ করতে দেওয়া হবে না।',
    'পরীক্ষার হলে প্রয়োজনীয় কলম, পেন্সিল, স্কেল ও জ্যামিতি বক্স ব্যতীত কোনো বই বা অননুমোদিত কাগজ আনা সম্পূর্ণ নিষিদ্ধ।',
    'উত্তরপত্রের কভার পৃষ্ঠায় রোল নম্বর, শ্রেণি ও অন্যান্য তথ্য নির্ভুলভাবে লিখতে হবে।',
    'পরীক্ষা চলাকালীন যেকোনো প্রকার অসদুপায় অবলম্বন বা অপরের সাথে কথা বলা কঠোরভাবে নিষিদ্ধ।',
    'পরিদর্শকের অনুমতি ছাড়া পরীক্ষা শেষ হওয়ার পূর্বে পরীক্ষা কক্ষ ত্যাগ করা যাবে না।',
    'ঘণ্টা পড়ার সাথে সাথে লেখা বন্ধ করে উত্তরপত্র পরিদর্শকের নিকট জমা দিয়ে সুশৃঙ্খলভাবে কক্ষ ত্যাগ করতে হবে।',
    'প্রবেশপত্রটি যত্নসহকারে সংরক্ষণ করতে হবে; হারিয়ে গেলে অবিলম্বে পরীক্ষা নিয়ন্ত্রককে অবহিত করতে হবে।',
  ];

  const compactRules = [
    'পরীক্ষা শুরুর অন্তত ১৫ মিনিট পূর্বে আসন গ্রহণ করতে হবে এবং এই প্রবেশপত্র সাথে রাখা বাধ্যতামূলক।',
    'পরীক্ষার হলে অননুমোদিত কাগজ, বই বা ইলেকট্রনিক ডিভাইস আনা সম্পূর্ণ নিষিদ্ধ।',
    'উত্তরপত্রে রোল ও শ্রেণি সঠিকভাবে লিখতে হবে; পরিদর্শকের অনুমতি ছাড়া কক্ষ ত্যাগ করা যাবে না।',
  ];

  // ==========================================
  // BACK SIDE (ওপিঠ / পর পৃষ্ঠা) - EXAM ROUTINE + ESSENTIAL RULES
  // ==========================================
  if (side === 'back') {
    const hasRoutine = sortedRoutine.length > 0;
    const isDenseRoutine = sortedRoutine.length > 7;
    const isVeryDenseRoutine = sortedRoutine.length > 10;

    return (
      <div
        className="admit-card-slip admit-card-back bg-white text-black rounded-md flex flex-col justify-between select-none relative box-border overflow-hidden"
        style={{
          fontFamily: "'Kalpurush', 'Hind Siliguri', 'SolaimanLipi', sans-serif",
          height: '100%',
          width: '100%',
          maxHeight: '135mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          border: '1.5px solid #061c52',
          borderRadius: '6px',
          backgroundColor: '#ffffff',
          position: 'relative',
          boxShadow: '0 2px 8px rgba(6, 28, 82, 0.08)',
        }}
      >
        {/* Top Navy Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #041747 0%, #0b2b7a 100%)',
            color: '#ffffff',
            padding: '5px 10px 5px 10px',
            textAlign: 'center',
            borderBottom: '2px solid #d97706',
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: '12.5px', fontWeight: 900, color: '#ffffff', lineHeight: 1.15 }}>
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </div>
          <div
            style={{
              fontSize: '9px',
              fontWeight: 700,
              color: '#fde68a',
              marginTop: '1px',
              letterSpacing: '0.3px',
            }}
          >
            {resolvedExamName} · পরীক্ষার রুটিন ও নির্দেশনাবলী
          </div>
        </div>

        {/* Student Quick Info Strip */}
        <div
          style={{
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #cbd5e1',
            padding: '3px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '8.2px',
            color: '#334155',
            flexShrink: 0,
          }}
        >
          <span>
            শিক্ষার্থী: <strong style={{ color: '#061c52', fontSize: '9px' }}>{student.nameBn}</strong>
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            শ্রেণি: <strong style={{ color: '#061c52' }}>{classNameBn}</strong> · রোল:{' '}
            <strong style={{ color: '#061c52' }}>{toBengaliRoll(student.roll)}</strong>
            {trimmedRoom ? (
              <>
                {' '}
                · কক্ষ: <strong style={{ color: '#061c52' }}>{trimmedRoom}</strong>
              </>
            ) : null}
          </span>
        </div>

        {/* Body: Exam Routine Table (when available) OR Full Rules */}
        {hasRoutine ? (
          <div
            style={{
              padding: isVeryDenseRoutine ? '4px 8px 2px 8px' : '5px 9px 3px 9px',
              flex: '1 1 auto',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '4px',
              overflow: 'hidden',
            }}
          >
            {/* Routine Table */}
            <div
              style={{
                border: '1px solid #0b2b7a',
                borderRadius: '4px',
                overflow: 'hidden',
                backgroundColor: '#ffffff',
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: isVeryDenseRoutine ? '7.2px' : isDenseRoutine ? '7.7px' : '8.2px',
                  lineHeight: 1.15,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor: '#091e42',
                      color: '#ffffff',
                    }}
                  >
                    <th
                      style={{
                        padding: isVeryDenseRoutine ? '2.5px 4px' : '3.5px 4px',
                        textAlign: 'center',
                        width: '24px',
                        borderRight: '1px solid rgba(255,255,255,0.2)',
                        fontWeight: 700,
                      }}
                    >
                      ক্রম
                    </th>
                    <th
                      style={{
                        padding: isVeryDenseRoutine ? '2.5px 5px' : '3.5px 5px',
                        textAlign: 'left',
                        width: '92px',
                        borderRight: '1px solid rgba(255,255,255,0.2)',
                        fontWeight: 700,
                      }}
                    >
                      তারিখ ও বার
                    </th>
                    <th
                      style={{
                        padding: isVeryDenseRoutine ? '2.5px 5px' : '3.5px 6px',
                        textAlign: 'left',
                        borderRight: '1px solid rgba(255,255,255,0.2)',
                        fontWeight: 700,
                      }}
                    >
                      পরীক্ষার বিষয়
                    </th>
                    <th
                      style={{
                        padding: isVeryDenseRoutine ? '2.5px 5px' : '3.5px 5px',
                        textAlign: 'center',
                        width: '74px',
                        fontWeight: 700,
                      }}
                    >
                      সময়
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRoutine.slice(0, 12).map((entry, idx) => (
                    <tr
                      key={entry.id || idx}
                      style={{
                        backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                        borderTop: '1px solid #cbd5e1',
                      }}
                    >
                      <td
                        style={{
                          padding: isVeryDenseRoutine ? '2px 3px' : isDenseRoutine ? '2.5px 4px' : '3px 4px',
                          textAlign: 'center',
                          fontWeight: 700,
                          color: '#091e42',
                          borderRight: '1px solid #cbd5e1',
                        }}
                      >
                        {toBengaliNumber(idx + 1)}
                      </td>
                      <td
                        style={{
                          padding: isVeryDenseRoutine ? '2px 4px' : isDenseRoutine ? '2.5px 5px' : '3px 5px',
                          color: '#1e293b',
                          fontWeight: 600,
                          borderRight: '1px solid #cbd5e1',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatDateToBengaliWithWeekday(entry.date)}
                      </td>
                      <td
                        style={{
                          padding: isVeryDenseRoutine ? '2px 5px' : isDenseRoutine ? '2.5px 5px' : '3px 6px',
                          color: '#0f172a',
                          fontWeight: 800,
                          borderRight: '1px solid #cbd5e1',
                        }}
                      >
                        {entry.subjectNameBn}
                      </td>
                      <td
                        style={{
                          padding: isVeryDenseRoutine ? '2px 4px' : isDenseRoutine ? '2.5px 4px' : '3px 5px',
                          textAlign: 'center',
                          color: '#334155',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatCompactTimeRangeBn(entry.startTime, entry.endTime)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Compact Rules Box Below Routine */}
            <div
              style={{
                backgroundColor: '#fffbeb',
                border: '1px solid #f59e0b',
                borderRadius: '4px',
                padding: isVeryDenseRoutine ? '3px 6px' : '4px 8px',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  fontSize: '7.5px',
                  fontWeight: 800,
                  color: '#92400e',
                  marginBottom: '1.5px',
                }}
              >
                পরীক্ষার্থীদের জন্য জরুরি নির্দেশনা:
              </div>
              {compactRules.map((rule, rIdx) => (
                <div
                  key={rIdx}
                  style={{
                    fontSize: isVeryDenseRoutine ? '6.8px' : '7.2px',
                    lineHeight: 1.2,
                    color: '#1e293b',
                    display: 'flex',
                    gap: '4px',
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#091e42' }}>
                    {toBengaliNumber(rIdx + 1)}।
                  </span>
                  <span>{rule}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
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
            {fallbackFullRules.map((text, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  fontSize: '8.3px',
                  lineHeight: '1.25',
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
        )}

        {/* Authority & Hotline Strip */}
        <div
          style={{
            borderTop: '1px dashed #cbd5e1',
            padding: '3.5px 10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '7.2px',
            color: '#475569',
            backgroundColor: '#f8fafc',
            flexShrink: 0,
          }}
        >
          <span>
            হটলাইন: <strong style={{ color: '#0f172a' }}>{schoolInfo.phone || '01700-000000'}</strong>
          </span>
          <span style={{ fontWeight: 'bold', color: '#091e42' }}>
            পরীক্ষা নিয়ন্ত্রক · {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </span>
        </div>

        {/* Bottom Navy Bar */}
        <div
          style={{
            backgroundColor: '#061c52',
            color: '#ffffff',
            padding: '3px 6px',
            textAlign: 'center',
            fontSize: '7.2px',
            fontWeight: 600,
            letterSpacing: '0.25px',
            flexShrink: 0,
          }}
        >
          সততা ও সুশৃঙ্খলতা সাফল্যের মূল সোপান · Discipline &amp; Honesty is the Key to Success
        </div>
      </div>
    );
  }

  // ==========================================
  // FRONT SIDE (এপিঠ) - CURVED GOLD HEADER + CHAMFERED BADGE + PHOTO & QR + CLIPBOARD CARD + SINGLE EXAM CONTROLLER SIGNATURE
  // ==========================================
  const resolvedDateBanner =
    (examDateBannerBn || '').trim() ||
    (sortedRoutine.length > 0
      ? `পরীক্ষার তারিখ: ${formatDateToBengaliWithWeekday(sortedRoutine[0].date)} থেকে শুরু`
      : 'পরীক্ষার তারিখ: ০১-১২-২০২৬ থেকে');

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
        border: '1.5px solid #061c52',
        borderRadius: '6px',
        backgroundColor: '#ffffff',
        position: 'relative',
        boxShadow: '0 2px 8px rgba(6, 28, 82, 0.08)',
      }}
    >
      {/* 1. TOP CURVED ROYAL NAVY HEADER WITH SWEEPING GOLD WAVE */}
      <div
        style={{
          background: 'linear-gradient(135deg, #031542 0%, #0b2c7a 60%, #051c57 100%)',
          color: '#ffffff',
          padding: '8px 10px 16px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'relative',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {/* Left: Circular School Crest */}
        <div
          style={{
            width: '52px',
            minWidth: '52px',
            height: '52px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            zIndex: 2,
            flexShrink: 0,
          }}
        >
          {activeLogo ? (
            <img
              src={activeLogo}
              alt="School Logo"
              style={{
                width: '48px',
                height: '48px',
                objectFit: 'contain',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                border: '2px solid #f59e0b',
                padding: '1.5px',
                boxShadow: '0 2px 6px rgba(0, 0, 0, 0.4)',
              }}
            />
          ) : (
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                border: '2px solid #f59e0b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(0, 0, 0, 0.4)',
              }}
            >
              <SchoolLogo size={42} />
            </div>
          )}
        </div>

        {/* Center/Right: School Titles, Diamond Divider & Motto */}
        <div
          style={{
            flex: '1 1 auto',
            minWidth: 0,
            textAlign: 'center',
            padding: '0 4px 0 8px',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: '16px',
              fontWeight: 900,
              color: '#ffffff',
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              textShadow: '0 1px 2px rgba(0, 0, 0, 0.45)',
            }}
          >
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </h2>

          <div
            style={{
              fontSize: '11.5px',
              fontWeight: 800,
              color: '#facc15',
              fontFamily: "'Times New Roman', Georgia, serif",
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

          {/* Gold Line with Centered Diamond */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
              margin: '2px 14px',
            }}
          >
            <div style={{ flex: 1, height: '0.8px', backgroundColor: '#f59e0b' }} />
            <div
              style={{
                width: '4.5px',
                height: '4.5px',
                backgroundColor: '#fde047',
                transform: 'rotate(45deg)',
                flexShrink: 0,
              }}
            />
            <div style={{ flex: 1, height: '0.8px', backgroundColor: '#f59e0b' }} />
          </div>

          <div
            style={{
              fontSize: '8px',
              color: '#f8fafc',
              fontWeight: 600,
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              letterSpacing: '0.4px',
            }}
          >
            {examMotto}
          </div>
        </div>

        {/* Sweeping Golden Wave & White Transition at Header Bottom */}
        <svg
          viewBox="0 0 400 26"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            position: 'absolute',
            bottom: '-1px',
            left: 0,
            width: '100%',
            height: '15px',
            display: 'block',
            zIndex: 1,
          }}
        >
          <path
            d="M0,12 Q180,22 400,2 L400,26 L0,26 Z"
            fill="#eab308"
          />
          <path
            d="M0,16 Q185,25 400,7 L400,26 L0,26 Z"
            fill="#ffffff"
          />
        </svg>
      </div>

      {/* 2. CENTERED CHAMFERED / BEVELED ADMIT CARD RIBBON */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2px 12px 2px 12px',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            backgroundColor: '#d97706',
            padding: '1.5px',
            clipPath:
              'polygon(12px 0%, calc(100% - 12px) 0%, 100% 50%, calc(100% - 12px) 100%, 12px 100%, 0% 50%)',
            boxShadow: '0 2px 5px rgba(6, 28, 82, 0.25)',
          }}
        >
          <div
            style={{
              background: 'linear-gradient(180deg, #0b2c7a 0%, #041747 100%)',
              color: '#ffffff',
              padding: '3px 26px',
              fontSize: '10.5px',
              fontWeight: 800,
              letterSpacing: '0.5px',
              lineHeight: 1.2,
              clipPath:
                'polygon(11px 0%, calc(100% - 11px) 0%, 100% 50%, calc(100% - 11px) 100%, 11px 100%, 0% 50%)',
              whiteSpace: 'nowrap',
            }}
          >
            প্রবেশপত্র / ADMIT CARD
          </div>
        </div>
      </div>

      {/* 3. MIDDLE SECTION: 4-ROW IDENTITY TABLE + PHOTO & SPECIAL EXAM QR UNDERNEATH */}
      <div
        style={{
          padding: '0 10px',
          display: 'flex',
          gap: '10px',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          boxSizing: 'border-box',
          flexShrink: 0,
        }}
      >
        {/* Left Column: Crisp 4-Row Table */}
        <div
          style={{
            flex: '1 1 auto',
            minWidth: 0,
            border: '1px solid #0b2c7a',
            borderRadius: '4px',
            overflow: 'hidden',
            backgroundColor: '#ffffff',
            position: 'relative',
            boxSizing: 'border-box',
          }}
        >
          {/* Subtle Crest Watermark */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 0.04,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          >
            {activeLogo ? (
              <img
                src={activeLogo}
                alt=""
                style={{ width: '74px', height: '74px', objectFit: 'contain' }}
              />
            ) : (
              <SchoolLogo size={74} />
            )}
          </div>

          <div style={{ position: 'relative', zIndex: 1 }}>
            {/* Row 1: Student's Name */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderBottom: '1px solid #93c5fd',
              }}
            >
              <div
                style={{
                  width: '76px',
                  minWidth: '76px',
                  borderRight: '1px solid #93c5fd',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#041747' }}>
                  শিক্ষার্থীর নাম:
                </div>
                <div style={{ fontSize: '7px', color: '#475569', fontFamily: 'sans-serif' }}>
                  Student&apos;s Name
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 7px',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: '#0f172a',
                  lineHeight: 1.2,
                  wordBreak: 'break-word',
                }}
              >
                <span style={{ color: '#0b2c7a', marginRight: '5px', fontWeight: 700 }}>:</span>
                <span>{student.nameBn}</span>
              </div>
            </div>

            {/* Row 2: Class */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderBottom: '1px solid #93c5fd',
              }}
            >
              <div
                style={{
                  width: '76px',
                  minWidth: '76px',
                  borderRight: '1px solid #93c5fd',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#041747' }}>
                  শ্রেণি:
                </div>
                <div style={{ fontSize: '7px', color: '#475569', fontFamily: 'sans-serif' }}>
                  Class
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 7px',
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
                <span>
                  <span style={{ color: '#0b2c7a', marginRight: '5px', fontWeight: 700 }}>:</span>
                  {classNameBn}
                </span>
                {trimmedRoom && (
                  <span style={{ fontSize: '8.2px', color: '#475569', fontWeight: 600 }}>
                    কক্ষ: <strong style={{ color: '#041747' }}>{trimmedRoom}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Row 3: Roll No. */}
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderBottom: '1px solid #93c5fd',
              }}
            >
              <div
                style={{
                  width: '76px',
                  minWidth: '76px',
                  borderRight: '1px solid #93c5fd',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#041747' }}>
                  রোল নং:
                </div>
                <div style={{ fontSize: '7px', color: '#475569', fontFamily: 'sans-serif' }}>
                  Roll No.
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 7px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#041747',
                  lineHeight: 1.2,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span>
                  <span style={{ color: '#0b2c7a', marginRight: '5px', fontWeight: 700 }}>:</span>
                  {toBengaliRoll(student.roll)}
                </span>
                <span style={{ fontSize: '7.5px', color: '#64748b', fontFamily: 'monospace', fontWeight: 600 }}>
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
                  width: '76px',
                  minWidth: '76px',
                  borderRight: '1px solid #93c5fd',
                  padding: '4px 6px',
                  lineHeight: 1.15,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: '9px', fontWeight: 700, color: '#041747' }}>
                  পরীক্ষার নাম:
                </div>
                <div style={{ fontSize: '7px', color: '#475569', fontFamily: 'sans-serif' }}>
                  Exam Name
                </div>
              </div>
              <div
                style={{
                  flex: '1 1 auto',
                  minWidth: 0,
                  padding: '4px 7px',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '9.5px',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.2,
                }}
              >
                <span style={{ color: '#0b2c7a', marginRight: '5px', fontWeight: 700 }}>:</span>
                <span>{resolvedExamName}</span>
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
              border: '1.2px solid #0b2c7a',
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
              boxShadow: '0 1px 3px rgba(6, 28, 82, 0.14)',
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
                  backgroundColor: 'rgba(6, 28, 82, 0.65)',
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
              border: '1.2px solid #0b2c7a',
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
                color: '#061c52',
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

      {/* 4. FULL-WIDTH CREAM EXAM CARD WITH CLIPBOARD CHECKLIST ICON */}
      <div
        style={{
          margin: '3px 10px 1px 10px',
          background: 'linear-gradient(180deg, #fffdf4 0%, #fef3c7 100%)',
          border: '1px solid #d97706',
          borderRadius: '7px',
          padding: '5px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          boxSizing: 'border-box',
          flexShrink: 0,
        }}
      >
        {/* Clipboard Checklist Vector Icon */}
        <svg
          width="25"
          height="25"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#061c52"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ flexShrink: 0 }}
          aria-hidden="true"
        >
          <rect x="4" y="4" width="16" height="17" rx="2" fill="#ffffff" stroke="#061c52" />
          <path d="M9 2h6v3H9z" fill="#e2e8f0" stroke="#061c52" />
          <path d="M8 10l1.5 1.5L12 9" />
          <line x1="14" y1="10.5" x2="17" y2="10.5" />
          <path d="M8 15l1.5 1.5L12 14" />
          <line x1="14" y1="15.5" x2="17" y2="15.5" />
        </svg>

        <div style={{ flex: '1 1 auto', textAlign: 'center', minWidth: 0 }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 900,
              color: '#041747',
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {resolvedExamName}
          </div>
          <div
            style={{
              fontSize: '9.5px',
              fontWeight: 700,
              color: '#0f172a',
              lineHeight: 1.25,
              marginTop: '1px',
            }}
          >
            {resolvedDateBanner}
          </div>
        </div>
      </div>

      {/* 5. CENTER ACCENT DIVIDER WITH DOWNWARD NAVY TRIANGLE */}
      <div
        style={{
          margin: '2px 18px 0 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '4px',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            flex: 1,
            height: '1.5px',
            background: 'linear-gradient(90deg, transparent 0%, #1e40af 100%)',
          }}
        />
        <svg width="8" height="6" viewBox="0 0 10 7" aria-hidden="true" style={{ flexShrink: 0 }}>
          <polygon points="0,0 10,0 5,7" fill="#061c52" />
        </svg>
        <div
          style={{
            flex: 1,
            height: '1.5px',
            background: 'linear-gradient(90deg, #1e40af 0%, transparent 100%)',
          }}
        />
      </div>

      {/* 6. SINGLE AUTHORIZED SIGNATURE ROW — EXAM CONTROLLER ONLY (পরীক্ষা নিয়ন্ত্রকের স্বাক্ষর) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          padding: '1px 14px 2px 14px',
          boxSizing: 'border-box',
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
              border: '1px solid rgba(6, 28, 82, 0.35)',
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
              stroke="#061c52"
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
            <div style={{ fontSize: '7px', fontWeight: 700, color: '#061c52' }}>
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
              height: '21px',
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
                style={{ maxHeight: '21px', maxWidth: '96px', objectFit: 'contain' }}
              />
            )}
          </div>
          <div
            style={{
              width: '100%',
              borderTop: '1px solid #061c52',
              paddingTop: '2px',
              textAlign: 'center',
              fontSize: '8.5px',
              fontWeight: 800,
              color: '#061c52',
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

      {/* 7. BOTTOM SOLID NAVY WARNING BAR */}
      <div
        style={{
          margin: '2px 10px 6px 10px',
          backgroundColor: '#061c52',
          borderRadius: '5px',
          padding: '4px 10px',
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          boxSizing: 'border-box',
          flexShrink: 0,
        }}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="#facc15"
          stroke="#061c52"
          strokeWidth="1.8"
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
            fontSize: '7.6px',
            fontWeight: 700,
            color: '#fde68a',
            lineHeight: 1.25,
          }}
        >
          পরীক্ষার্থীকে অবশ্যই এই কার্ড সাথে আনতে হবে / Students must bring this card
        </span>
      </div>
    </div>
  );
};

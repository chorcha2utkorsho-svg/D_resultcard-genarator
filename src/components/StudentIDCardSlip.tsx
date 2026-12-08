import React, { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import { SchoolInfo, Student } from '../types';
import { getStudentPortalId, toBengaliRoll, toBengaliNumber } from '../utils/bengali';
import { buildIdCardQrPayload, evaluateStudentIdCardValidity } from '../utils/idCardValidity';
import { SchoolLogo } from './SchoolLogo';
import { User, ShieldCheck, Phone, Camera, Edit3, Users, MapPin } from 'lucide-react';

export type StudentIDCardPhotoRole = 'student' | 'father' | 'mother' | 'parents_couple';

export interface StudentIDCardSlipProps {
  student: Student;
  classNameBn: string;
  schoolInfo: SchoolInfo;
  side?: 'front' | 'back';
  orientation?: 'portrait' | 'landscape';
  customLogoUrl?: string;
  principalSignatureUrl?: string;
  academicYear?: string;
  onPhotoUpload?: (studentId: string, role: StudentIDCardPhotoRole, base64: string) => void;
  onEditDetails?: (student: Student) => void;
}

function resolveBackCardFamilyAddress(student: Student) {
  const father = (student.fatherNameBn || student.fatherName || '').trim();
  const mother = (student.motherNameBn || student.motherName || '').trim();
  const fallbackFamilyName =
    father && mother
      ? `${father} ও ${mother}`
      : father || mother || (student.guardianName || '').trim() || '-';

  const rawAddr = (student.presentAddress || '').replace(/[।.]+$/g, '').trim();
  const tokens = rawAddr
    ? rawAddr
        .split(/[,،]+/)
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  let fallbackVillage = '';
  let fallbackUnion = '';
  let fallbackUpazila = '';
  let fallbackDistrict = '';

  const hasAnyExplicitLocation = Boolean(
    student.houseNameBn?.trim() ||
      student.paraNameBn?.trim() ||
      student.villageNameBn?.trim() ||
      student.wardNoBn?.trim() ||
      student.unionNameBn?.trim() ||
      student.upazilaNameBn?.trim() ||
      student.districtNameBn?.trim()
  );

  if (!hasAnyExplicitLocation && tokens.length >= 2) {
    fallbackDistrict = tokens[tokens.length - 1] || '';
    fallbackUpazila = tokens[tokens.length - 2] || '';
    if (tokens.length >= 3) fallbackUnion = tokens[tokens.length - 3] || '';
    if (tokens.length >= 4) fallbackVillage = tokens[tokens.length - 4] || '';
  }

  return {
    familyName: (student.familyNameBn || '').trim() || fallbackFamilyName,
    houseName: (student.houseNameBn || '').trim() || '-',
    paraName: (student.paraNameBn || '').trim() || '-',
    villageName: (student.villageNameBn || '').trim() || fallbackVillage || '-',
    wardNo: (student.wardNoBn || '').trim() || '-',
    unionName: (student.unionNameBn || '').trim() || fallbackUnion || '-',
    upazilaName: (student.upazilaNameBn || '').trim() || fallbackUpazila || '-',
    districtName: (student.districtNameBn || '').trim() || fallbackDistrict || '-',
    emergencyPhone:
      (student.emergencyPhone || student.guardianPhone || student.fatherPhone || student.motherPhone || '').trim(),
  };
}

/** Subtle institutional crest SVG watermark for Canva-grade card depth */
const CardCrestWatermark: React.FC = () => (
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
      opacity: 0.045,
      pointerEvents: 'none',
      zIndex: 0,
    }}
  >
    <circle cx="60" cy="60" r="54" fill="none" stroke="#0B1F44" strokeWidth="2.5" strokeDasharray="4 3" />
    <circle cx="60" cy="60" r="44" fill="none" stroke="#B45309" strokeWidth="1.5" />
    <path
      d="M60 22 L84 32 V58 C84 76 72 89 60 96 C48 89 36 76 36 58 V32 Z"
      fill="none"
      stroke="#0B1F44"
      strokeWidth="2.5"
    />
    <path d="M48 56 L57 65 L74 47" fill="none" stroke="#B45309" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const StudentIDCardSlip: React.FC<StudentIDCardSlipProps> = ({
  student,
  classNameBn,
  schoolInfo,
  side = 'front',
  orientation = 'portrait',
  customLogoUrl,
  principalSignatureUrl,
  academicYear = '২০২৬',
  onPhotoUpload,
  onEditDetails,
}) => {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const studentFileRef = useRef<HTMLInputElement>(null);
  const parentsCoupleFileRef = useRef<HTMLInputElement>(null);

  const activeLogo = customLogoUrl || schoolInfo.logoUrl;
  const activePrincipalSig = principalSignatureUrl || schoolInfo.principalSignatureUrl;
  const qrPayload = buildIdCardQrPayload(student, academicYear);
  const cardValidity = evaluateStudentIdCardValidity(student, {
    overrideCardAcademicYear:
      student.idCardValidUntil || student.idCardIssuedYear ? undefined : academicYear,
  });

  useEffect(() => {
    let isMounted = true;
    QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (isMounted) setQrCodeDataUrl(url);
      })
      .catch((err) => console.warn('QR code generation failed', err));

    return () => {
      isMounted = false;
    };
  }, [qrPayload]);

  const handleFileChange = (role: StudentIDCardPhotoRole, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onPhotoUpload) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        onPhotoUpload(student.id, role, base64);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const familyInfo = resolveBackCardFamilyAddress(student);
  const hasIndividualParentFallback = Boolean(
    !student.parentsCoupleAvatarUrl && (student.fatherAvatarUrl || student.motherAvatarUrl)
  );

  // =========================================================================
  // 1. PORTRAIT ORIENTATION (ভার্টিক্যাল - ৫০ মিমি × ৮০ মিমি)
  // =========================================================================
  if (orientation === 'portrait') {
    const portraitCardStyle: React.CSSProperties = {
      fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
      width: '50mm',
      maxWidth: '50mm',
      minWidth: '50mm',
      height: '80mm',
      maxHeight: '80mm',
      minHeight: '80mm',
      boxSizing: 'border-box',
      backgroundColor: '#FDFCF9',
      border: '1.5px solid #0B1F44',
      borderRadius: '10px',
      position: 'relative',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
    };

    // -----------------------------------------------------------------------
    // PORTRAIT - BACK SIDE (ওপিঠ) - ৫০ মিমি × ৮০ মিমি
    // -----------------------------------------------------------------------
    if (side === 'back') {
      return (
        <div
          className="student-id-card id-card-portrait text-slate-900 select-none shadow-md print:shadow-none"
          style={portraitCardStyle}
        >
          <CardCrestWatermark />

          {/* Canva Curved Institutional Header */}
          <div
            style={{
              background: 'linear-gradient(135deg, #081736 0%, #0F2B61 58%, #1A438E 100%)',
              color: '#ffffff',
              padding: '5px 7px 9px',
              position: 'relative',
              textAlign: 'center',
              flexShrink: 0,
              zIndex: 2,
            }}
          >
            {/* Subtle Golden Corner Ray Accent */}
            <svg
              viewBox="0 0 100 40"
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: '72px',
                height: '32px',
                opacity: 0.16,
                pointerEvents: 'none',
              }}
            >
              <circle cx="92" cy="4" r="34" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
              <circle cx="92" cy="4" r="22" fill="none" stroke="#FDE68A" strokeWidth="1" />
            </svg>

            <div className="relative z-10 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="text-[8.2px] font-bold text-white tracking-wide truncate">
                অভিভাবক ও পারিবারিক পরিচয়
              </span>
            </div>
            <div className="relative z-10 text-[6px] text-amber-300 font-semibold tracking-wider truncate mt-[1px]">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </div>

            {onEditDetails && (
              <button
                type="button"
                onClick={() => onEditDetails(student)}
                className="no-print absolute right-1 top-1 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-1 py-[1px] rounded text-[6.2px] flex items-center gap-0.5 cursor-pointer shadow-2xs transition z-20"
                title="পরিবার ও ঠিকানার তথ্য এডিট করুন"
              >
                <Edit3 className="w-2 h-2" />
                <span>এডিট</span>
              </button>
            )}

            {/* Gold-lined Curved Wave Separator */}
            <svg
              viewBox="0 0 189 10"
              preserveAspectRatio="none"
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 0,
                bottom: '-1px',
                width: '100%',
                height: '8px',
                display: 'block',
              }}
            >
              <path d="M0,2 Q94.5,11 189,2 L189,10 L0,10 Z" fill="#FDFCF9" />
              <path d="M0,2 Q94.5,11 189,2" fill="none" stroke="#D97706" strokeWidth="1.6" />
            </svg>
          </div>

          {/* Body: Hero Joint Parents Photo Above + Structured Family & Address Below */}
          <div className="relative z-10 px-[7px] py-[4px] flex-1 flex flex-col justify-between gap-[4px] min-h-0">
            {/* Double-Mat Large Joint Parents Couple Photo Frame */}
            <div className="shrink-0">
              <div
                onClick={() => onPhotoUpload && parentsCoupleFileRef.current?.click()}
                title={onPhotoUpload ? 'বাবা-মায়ের জোড়াছবি আপলোড বা পরিবর্তন করতে ক্লিক করুন' : undefined}
                style={{
                  border: '1.5px solid #0B1F44',
                  boxShadow: '0 0 0 1px rgba(217, 119, 6, 0.55)',
                  padding: '1.5px',
                  backgroundColor: '#ffffff',
                }}
                className={`w-full h-[96px] rounded-[7px] overflow-hidden relative group ${
                  onPhotoUpload ? 'cursor-pointer' : ''
                }`}
              >
                <div className="w-full h-full rounded-[5px] overflow-hidden bg-slate-100 relative">
                  {student.parentsCoupleAvatarUrl ? (
                    <img
                      src={student.parentsCoupleAvatarUrl}
                      alt="বাবা-মায়ের জোড়াছবি"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top block"
                    />
                  ) : hasIndividualParentFallback ? (
                    <div className="grid grid-cols-2 w-full h-full divide-x divide-slate-200 bg-white">
                      <div className="w-full h-full overflow-hidden flex items-center justify-center bg-slate-50">
                        {student.fatherAvatarUrl ? (
                          <img
                            src={student.fatherAvatarUrl}
                            alt="পিতা"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top block"
                          />
                        ) : (
                          <div className="text-center text-slate-400 p-1">
                            <User className="w-5 h-5 mx-auto text-slate-300" />
                            <span className="text-[6px] font-bold block text-slate-500">পিতা</span>
                          </div>
                        )}
                      </div>
                      <div className="w-full h-full overflow-hidden flex items-center justify-center bg-slate-50">
                        {student.motherAvatarUrl ? (
                          <img
                            src={student.motherAvatarUrl}
                            alt="মাতা"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top block"
                          />
                        ) : (
                          <div className="text-center text-slate-400 p-1">
                            <User className="w-5 h-5 mx-auto text-slate-300" />
                            <span className="text-[6px] font-bold block text-slate-500">মাতা</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 bg-slate-50 p-1.5 text-center">
                      <Users className="w-7 h-7 text-indigo-300 mb-0.5" />
                      <span className="text-[7.8px] font-bold text-slate-700">বাবা-মায়ের জোড়াছবি</span>
                      {onPhotoUpload && (
                        <span className="no-print text-[6.5px] text-indigo-700 underline font-semibold">
                          ক্লিক করে ছবি যুক্ত করুন
                        </span>
                      )}
                    </div>
                  )}

                  {onPhotoUpload && (
                    <>
                      <div className="no-print absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition duration-150">
                        <Camera className="w-3.5 h-3.5 text-amber-300" />
                        <span className="text-[7px] font-bold mt-0.5">
                          {student.parentsCoupleAvatarUrl ? 'জোড়াছবি পরিবর্তন' : 'জোড়াছবি আপলোড'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          parentsCoupleFileRef.current?.click();
                        }}
                        className="no-print absolute bottom-1 right-1 bg-[#0B1F44]/90 hover:bg-[#0B1F44] text-white px-1.5 py-[1px] rounded text-[6.2px] font-bold flex items-center gap-0.5 shadow-2xs cursor-pointer"
                      >
                        <Camera className="w-2 h-2 text-amber-300" />
                        <span>জোড়াছবি</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Structured Family & Address Dossier */}
            <div
              onClick={() => onEditDetails && onEditDetails(student)}
              title={onEditDetails ? 'পরিবার ও ঠিকানার তথ্য এডিট করতে ক্লিক করুন' : undefined}
              style={{ borderTop: '1.5px solid #D97706' }}
              className={`flex-1 min-h-0 border border-slate-200 rounded-[7px] bg-white/95 px-[7px] py-[4px] flex flex-col justify-between leading-tight shadow-2xs ${
                onEditDetails ? 'cursor-pointer hover:border-indigo-400 transition' : ''
              }`}
            >
              {/* Family Name Headline */}
              <div className="pb-[3px] border-b border-slate-200/90">
                <div className="text-[5.8px] font-bold text-amber-700 flex items-center gap-0.5 uppercase tracking-wide">
                  <MapPin className="w-2 h-2 text-amber-600 shrink-0" />
                  <span>পরিবারের নাম</span>
                </div>
                <div className="font-extrabold text-[#0B1F44] text-[8.2px] leading-snug truncate">
                  {familyInfo.familyName}
                </div>
              </div>

              {/* 2-Column Structured Address Fields */}
              <div className="grid grid-cols-2 gap-x-1.5 gap-y-[2.5px] py-[2px] text-[6.6px]">
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">বাড়ি: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.houseName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">পাড়া: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.paraName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">গ্রাম: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.villageName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">ওয়ার্ড: </span>
                  <span className="text-slate-900 font-bold font-mono tabular-nums">{familyInfo.wardNo}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">ইউনিয়ন: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.unionName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">উপজেলা: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.upazilaName}</span>
                </div>
                <div className="col-span-2 truncate">
                  <span className="text-slate-500 font-semibold">জেলা: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.districtName}</span>
                </div>
              </div>

              {/* Emergency Contact Strip */}
              <div className="flex items-center justify-between pt-[2.5px] border-t border-slate-200/90 text-[6.6px] font-bold">
                <span className="flex items-center gap-0.5 truncate text-[#0B1F44]">
                  <Phone className="w-2 h-2 text-indigo-700 shrink-0" />
                  <span className="font-mono tabular-nums">
                    জরুরি: {toBengaliNumber(familyInfo.emergencyPhone || schoolInfo.phone || '')}
                  </span>
                </span>
                <span className={`shrink-0 ${cardValidity.isExpired ? 'text-rose-700' : 'text-teal-700'}`}>
                  {cardValidity.isExpired ? 'মেয়াদোত্তীর্ণ' : 'সক্রিয় গেটপাস'}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Security Footer Strip */}
          <div
            style={{
              backgroundColor: '#0B1F44',
              borderTop: '1.5px solid #D97706',
              color: '#ffffff',
              padding: '2.5px 7px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '5.8px',
              flexShrink: 0,
              zIndex: 2,
            }}
          >
            <span className="text-slate-200 truncate max-w-[115px]">
              কার্ডটি পাওয়া গেলে বিদ্যালয়ে জমা দিন
            </span>
            <span className="font-mono font-bold text-amber-300 tabular-nums">
              ID: {student.id.slice(-6).toUpperCase()}
            </span>
          </div>

          {onPhotoUpload && (
            <input
              ref={parentsCoupleFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange('parents_couple', e)}
            />
          )}
        </div>
      );
    }

    // -----------------------------------------------------------------------
    // PORTRAIT - FRONT SIDE (এপিঠ) - ৫০ মিমি × ৮০ মিমি
    // -----------------------------------------------------------------------
    return (
      <div
        className="student-id-card id-card-portrait text-slate-900 select-none shadow-md print:shadow-none"
        style={portraitCardStyle}
      >
        <CardCrestWatermark />

        {/* Canva Curved Institutional Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #081736 0%, #0F2B61 55%, #1A438E 100%)',
            color: '#ffffff',
            padding: '5px 7px 10px',
            position: 'relative',
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          {/* Decorative Canva Gold Concentric Accent */}
          <svg
            viewBox="0 0 100 50"
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: '78px',
              height: '38px',
              opacity: 0.16,
              pointerEvents: 'none',
            }}
          >
            <circle cx="94" cy="4" r="38" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
            <circle cx="94" cy="4" r="26" fill="none" stroke="#FDE68A" strokeWidth="1" />
          </svg>

          <div className="relative z-10 flex items-center gap-1.5">
            <div
              style={{ border: '1.2px solid #FBBF24' }}
              className="w-[23px] h-[23px] rounded-full bg-white p-[1.5px] flex items-center justify-center shrink-0 shadow-xs"
            >
              {activeLogo ? (
                <img src={activeLogo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
              ) : (
                <SchoolLogo size={18} />
              )}
            </div>
            <div className="text-left flex-1 min-w-0">
              <h2 className="text-[9.2px] font-black text-white truncate tracking-wide font-serif leading-tight">
                {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
              </h2>
              <div className="text-[6px] font-bold text-amber-300 font-sans tracking-wider uppercase truncate">
                D-Likon Model Academy
              </div>
              <div className="text-[5.2px] text-slate-300 truncate leading-tight">
                {schoolInfo.address || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
              </div>
            </div>
          </div>

          {/* Gold-stroked Smooth Wave Bottom Edge */}
          <svg
            viewBox="0 0 189 10"
            preserveAspectRatio="none"
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              bottom: '-1px',
              width: '100%',
              height: '9px',
              display: 'block',
            }}
          >
            <path d="M0,2 Q94.5,11 189,2 L189,10 L0,10 Z" fill="#FDFCF9" />
            <path d="M0,2 Q94.5,11 189,2" fill="none" stroke="#D97706" strokeWidth="1.7" />
          </svg>
        </div>

        {/* Center Identity Content */}
        <div className="relative z-10 px-[7px] py-[2px] flex-1 flex flex-col items-center justify-between min-h-0">
          {/* Student Portrait Frame with Double Gold-Navy Mat */}
          <div className="flex flex-col items-center shrink-0">
            <div
              onClick={() => onPhotoUpload && studentFileRef.current?.click()}
              title={onPhotoUpload ? 'শিক্ষার্থীর ছবি পরিবর্তন করতে ক্লিক করুন' : undefined}
              style={{
                border: '1.5px solid #0B1F44',
                boxShadow: '0 2px 6px rgba(11, 31, 68, 0.14), 0 0 0 1px rgba(217, 119, 6, 0.6)',
                padding: '1.5px',
                backgroundColor: '#ffffff',
              }}
              className={`w-[58px] h-[68px] rounded-[7px] overflow-hidden relative group ${
                onPhotoUpload ? 'cursor-pointer' : ''
              }`}
            >
              <div className="w-full h-full rounded-[5px] overflow-hidden bg-slate-100 flex items-center justify-center relative">
                {student.avatarUrl ? (
                  <img
                    src={student.avatarUrl}
                    alt={student.nameBn}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top block"
                  />
                ) : (
                  <div className="text-center p-1 text-slate-400 flex flex-col items-center justify-center">
                    <User className="w-6 h-6 text-slate-400" />
                    <span className="text-[6.2px] font-bold text-slate-600 block mt-0.5">ছবি নেই</span>
                    {onPhotoUpload && (
                      <span className="no-print text-[5.8px] text-indigo-700 underline font-bold">আপলোড</span>
                    )}
                  </div>
                )}

                {cardValidity.isExpired && (
                  <div className="absolute top-0.5 inset-x-0.5 bg-rose-700/95 text-white text-[5.8px] font-black text-center py-[1px] rounded shadow-2xs pointer-events-none">
                    মেয়াদোত্তীর্ণ
                  </div>
                )}

                {onPhotoUpload && (
                  <>
                    <div className="no-print absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition duration-150">
                      <Camera className="w-3.5 h-3.5 text-amber-300" />
                      <span className="text-[6px] font-bold mt-0.5">ছবি বদল</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        studentFileRef.current?.click();
                      }}
                      title="শিক্ষার্থীর ছবি আপলোড/পরিবর্তন"
                      className="no-print absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-[#0B1F44]/90 hover:bg-[#0B1F44] text-amber-300 flex items-center justify-center shadow-xs cursor-pointer"
                    >
                      <Camera className="w-2.5 h-2.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Student Name Typography + Gold Divider */}
          <div className="text-center w-full px-0.5 shrink-0">
            <h3 className="font-extrabold text-[#0B1F44] text-[10.5px] truncate leading-tight font-serif">
              {student.nameBn}
            </h3>
            <div className="text-amber-700 text-[6.4px] font-sans font-semibold tracking-wide uppercase truncate">
              {student.nameEn || 'Student'}
            </div>
            <div
              style={{
                width: '44px',
                height: '1.5px',
                background: 'linear-gradient(90deg, transparent, #D97706, transparent)',
                margin: '2px auto 0',
              }}
            />
          </div>

          {/* Editorial Academic Information Card */}
          <div
            style={{ borderTop: '1.5px solid #0B1F44' }}
            className="w-full bg-white/95 border border-slate-200 rounded-[7px] px-[7px] py-[4px] space-y-[2.5px] text-[7.1px] shadow-2xs shrink-0"
          >
            <div className="flex items-center justify-between">
              <div className="truncate">
                <span className="text-slate-500 font-semibold">শ্রেণি: </span>
                <strong className="text-[#0B1F44]">{classNameBn}</strong>
              </div>
              <div className="shrink-0">
                <span className="text-slate-500 font-semibold">শাখা: </span>
                <strong className="text-[#0B1F44]">{student.section || 'ক'}</strong>
              </div>
            </div>

            <div className="flex items-center justify-between pt-[2px] border-t border-slate-100">
              <div>
                <span className="text-slate-500 font-semibold">রোল: </span>
                <strong className="text-[#0B1F44] font-mono tabular-nums text-[7.6px]">
                  {toBengaliRoll(student.roll)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">রক্ত: </span>
                <strong className="text-rose-700 font-bold">{student.bloodGroup || 'A+'}</strong>
              </div>
            </div>

            <div className="text-[6.4px] text-slate-700 truncate pt-[2px] border-t border-slate-100">
              <span className="text-slate-500 font-semibold">নিবন্ধন: </span>
              <span className="font-mono font-bold text-[#0B1F44] tabular-nums">
                {student.birthRegNo || '১৭ ডিজিট অপেক্ষমাণ'}
              </span>
            </div>
          </div>

          {/* QR Code Pod & Principal Signature */}
          <div className="flex items-end justify-between w-full px-0.5 pb-[1px] shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="w-[48px] h-[48px] bg-white p-[2px] rounded-[5px] border-[1.5px] border-[#0B1F44] flex items-center justify-center shrink-0">
                {qrCodeDataUrl ? (
                  <img src={qrCodeDataUrl} alt="QR Code" className="w-full h-full object-contain" />
                ) : (
                  <div className="text-[6px] text-slate-400">QR</div>
                )}
              </div>
              <div className="text-left leading-tight">
                <div className="font-bold text-[#0B1F44] font-mono text-[7.6px] tabular-nums">
                  {getStudentPortalId(student)}
                </div>
                <div className="text-[5.8px] font-semibold text-teal-800 mt-[1px]">
                  ডিজিটাল গেটপাস
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center shrink-0">
              <div className="h-[16px] flex items-end justify-center">
                {activePrincipalSig ? (
                  <img
                    src={activePrincipalSig}
                    alt="Signature"
                    referrerPolicy="no-referrer"
                    className="max-h-[14px] max-w-[40px] object-contain"
                  />
                ) : (
                  <div className="w-9 border-b border-dotted border-slate-500" />
                )}
              </div>
              <span className="text-[5.8px] font-bold text-[#0B1F44] border-t border-slate-300 pt-[1px] px-0.5">
                প্রধান শিক্ষক
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Navy Gold-Ruled Footer */}
        <div
          style={{
            backgroundColor: '#0B1F44',
            borderTop: '1.5px solid #D97706',
            padding: '2.5px 7px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '5.8px',
            color: '#FDE68A',
            fontWeight: 'bold',
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          <span>শিক্ষা • মূল্যবোধ • সাফল্য</span>
          <span
            className={`font-sans tabular-nums ${
              cardValidity.isExpired ? 'text-rose-300 font-black' : 'text-white'
            }`}
          >
            {cardValidity.isExpired
              ? `মেয়াদ শেষ: ${cardValidity.expiryCompactBn}`
              : `মেয়াদ: ${cardValidity.expiryCompactBn}`}
          </span>
        </div>

        {onPhotoUpload && (
          <input
            ref={studentFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileChange('student', e)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // 2. LANDSCAPE ORIENTATION (আড়াআড়ি - ৮০ মিমি × ৫০ মিমি)
  // =========================================================================
  const landscapeCardStyle: React.CSSProperties = {
    fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
    width: '80mm',
    maxWidth: '80mm',
    minWidth: '80mm',
    height: '50mm',
    maxHeight: '50mm',
    minHeight: '50mm',
    boxSizing: 'border-box',
    backgroundColor: '#FDFCF9',
    border: '1.5px solid #0B1F44',
    borderRadius: '10px',
    position: 'relative',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  };

  // -------------------------------------------------------------------------
  // LANDSCAPE - BACK SIDE (ওপিঠ) - ৮০ মিমি × ৫০ মিমি
  // -------------------------------------------------------------------------
  if (side === 'back') {
    return (
      <div
        className="student-id-card id-card-landscape text-slate-900 select-none shadow-md print:shadow-none"
        style={landscapeCardStyle}
      >
        <CardCrestWatermark />

        {/* Canva Header Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #081736 0%, #0F2B61 58%, #1A438E 100%)',
            color: '#ffffff',
            padding: '4px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1.5px solid #D97706',
            position: 'relative',
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="text-[8.5px] font-bold text-white truncate">
              বাবা-মায়ের ছবিসহ পারিবারিক পরিচয়
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[7px] text-amber-300 font-bold truncate max-w-[105px]">
              {schoolInfo.name || 'ডি-লিকন একাডেমি'}
            </span>
            {onEditDetails && (
              <button
                type="button"
                onClick={() => onEditDetails(student)}
                className="no-print bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-1.5 py-[1px] rounded text-[6.5px] flex items-center gap-0.5 cursor-pointer shadow-2xs transition"
                title="তথ্য এডিট করুন"
              >
                <Edit3 className="w-2 h-2" />
                <span>এডিট</span>
              </button>
            )}
          </div>
        </div>

        {/* Main Content: Large Joint Parents Photo Left + Structured Address Card Right */}
        <div className="relative z-10 px-[7px] py-[5px] flex gap-[7px] flex-1 min-h-0 items-stretch">
          {/* Large Joint Parents Photo Frame */}
          <div
            onClick={() => onPhotoUpload && parentsCoupleFileRef.current?.click()}
            title={onPhotoUpload ? 'বাবা-মায়ের জোড়াছবি আপলোড করতে ক্লিক করুন' : undefined}
            style={{
              border: '1.5px solid #0B1F44',
              boxShadow: '0 0 0 1px rgba(217, 119, 6, 0.55)',
              padding: '1.5px',
              backgroundColor: '#ffffff',
            }}
            className={`w-[126px] shrink-0 rounded-[7px] overflow-hidden relative group ${
              onPhotoUpload ? 'cursor-pointer' : ''
            }`}
          >
            <div className="w-full h-full rounded-[5px] overflow-hidden bg-slate-100 relative">
              {student.parentsCoupleAvatarUrl ? (
                <img
                  src={student.parentsCoupleAvatarUrl}
                  alt="বাবা-মায়ের জোড়াছবি"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top block"
                />
              ) : hasIndividualParentFallback ? (
                <div className="grid grid-cols-2 w-full h-full divide-x divide-slate-200 bg-white">
                  <div className="w-full h-full overflow-hidden flex items-center justify-center bg-slate-50">
                    {student.fatherAvatarUrl ? (
                      <img
                        src={student.fatherAvatarUrl}
                        alt="পিতা"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top block"
                      />
                    ) : (
                      <User className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="w-full h-full overflow-hidden flex items-center justify-center bg-slate-50">
                    {student.motherAvatarUrl ? (
                      <img
                        src={student.motherAvatarUrl}
                        alt="মাতা"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top block"
                      />
                    ) : (
                      <User className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                </div>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-center p-1 bg-slate-50">
                  <Users className="w-6 h-6 text-indigo-300 mb-0.5" />
                  <span className="text-[7.2px] font-bold text-slate-700">বাবা-মায়ের জোড়াছবি</span>
                  {onPhotoUpload && (
                    <span className="no-print text-[6px] text-indigo-700 underline font-semibold">
                      আপলোড করুন
                    </span>
                  )}
                </div>
              )}

              {onPhotoUpload && (
                <>
                  <div className="no-print absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition">
                    <Camera className="w-3.5 h-3.5 text-amber-300" />
                    <span className="text-[6.5px] font-bold mt-0.5">জোড়াছবি</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      parentsCoupleFileRef.current?.click();
                    }}
                    className="no-print absolute bottom-0.5 right-0.5 bg-[#0B1F44]/90 text-white px-1 py-[1px] rounded text-[5.8px] font-bold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Camera className="w-2 h-2 text-amber-300" />
                    <span>ছবি</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Right: Structured Family & Address Dossier */}
          <div
            onClick={() => onEditDetails && onEditDetails(student)}
            style={{ borderTop: '1.5px solid #D97706' }}
            className={`flex-1 min-w-0 border border-slate-200 rounded-[7px] px-[7px] py-[4px] bg-white/95 flex flex-col justify-between text-[6.7px] leading-tight shadow-2xs ${
              onEditDetails ? 'cursor-pointer hover:border-indigo-400 transition' : ''
            }`}
          >
            <div className="border-b border-slate-200/90 pb-[2px]">
              <div className="text-[5.8px] font-bold text-amber-700 flex items-center gap-0.5">
                <MapPin className="w-2 h-2 text-amber-600 shrink-0" />
                <span>পরিবারের নাম</span>
              </div>
              <div className="font-extrabold text-[#0B1F44] text-[8px] truncate">
                {familyInfo.familyName}
              </div>
            </div>

            <div className="space-y-[2px]">
              <div className="truncate">
                <span className="text-slate-500 font-semibold">বাড়ি: </span>
                <span className="text-slate-900 font-bold">{familyInfo.houseName}</span>
              </div>
              <div className="truncate">
                <span className="text-slate-500 font-semibold">পাড়া: </span>
                <span className="text-slate-900 font-bold">{familyInfo.paraName}</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">গ্রাম: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.villageName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">ওয়ার্ড: </span>
                  <span className="text-slate-900 font-bold font-mono tabular-nums">{familyInfo.wardNo}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">ইউনিয়ন: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.unionName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">উপজেলা: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.upazilaName}</span>
                </div>
              </div>
              <div className="truncate">
                <span className="text-slate-500 font-semibold">জেলা: </span>
                <span className="text-slate-900 font-bold">{familyInfo.districtName}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Security Strip */}
        <div
          style={{
            backgroundColor: '#0B1F44',
            borderTop: '1.5px solid #D97706',
            padding: '2.5px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '6.2px',
            color: '#ffffff',
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          <span className="font-mono tabular-nums flex items-center gap-1">
            <Phone className="w-2 h-2 text-amber-300 shrink-0" />
            <span>জরুরি: {toBengaliNumber(familyInfo.emergencyPhone || schoolInfo.phone || '01313-159459')}</span>
          </span>
          <span className="font-mono font-bold text-amber-300 tabular-nums">
            ID: {student.id.slice(-6).toUpperCase()}
          </span>
        </div>

        {onPhotoUpload && (
          <input
            ref={parentsCoupleFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileChange('parents_couple', e)}
          />
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // LANDSCAPE - FRONT SIDE (এপিঠ) - ৮০ মিমি × ৫০ মিমি
  // -------------------------------------------------------------------------
  return (
    <div
      className="student-id-card id-card-landscape text-slate-900 select-none shadow-md print:shadow-none"
      style={landscapeCardStyle}
    >
      <CardCrestWatermark />

      {/* Canva Institutional Header */}
      <div
        style={{
          background: 'linear-gradient(135deg, #081736 0%, #0F2B61 55%, #1A438E 100%)',
          color: '#ffffff',
          padding: '4px 8px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          borderBottom: '1.5px solid #D97706',
          position: 'relative',
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        {/* Subtle Gold Wave Ribbon Corner */}
        <svg
          viewBox="0 0 120 36"
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: '105px',
            height: '32px',
            opacity: 0.16,
            pointerEvents: 'none',
          }}
        >
          <path d="M120,0 L40,0 Q75,26 120,34 Z" fill="#FBBF24" />
        </svg>

        <div
          style={{ border: '1.2px solid #FBBF24' }}
          className="w-[24px] h-[24px] rounded-full bg-white p-[1.5px] flex items-center justify-center shrink-0 relative z-10"
        >
          {activeLogo ? (
            <img src={activeLogo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
          ) : (
            <SchoolLogo size={18} />
          )}
        </div>
        <div className="flex-1 min-w-0 leading-tight relative z-10">
          <h2 className="text-[9.8px] font-black text-white truncate font-serif">
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </h2>
          <div className="text-[6.2px] font-bold text-amber-300 font-sans tracking-wider uppercase truncate">
            D-Likon Model Academy
          </div>
        </div>
        <div className="relative z-10 text-right shrink-0">
          <div className="text-[6px] font-bold text-amber-200 tracking-wide">শিক্ষার্থী পরিচয়পত্র</div>
          <div className="text-[5.2px] text-slate-300 truncate max-w-[92px]">
            {schoolInfo.address || 'কাপাসিয়া, গাজীপুর'}
          </div>
        </div>
      </div>

      {/* Main Horizontal Body */}
      <div className="relative z-10 px-[8px] py-[5px] flex items-center gap-[8px] flex-1 min-h-0">
        {/* Student Photo with Double Mat Frame */}
        <div className="flex flex-col items-center shrink-0">
          <div
            onClick={() => onPhotoUpload && studentFileRef.current?.click()}
            title={onPhotoUpload ? 'শিক্ষার্থীর ছবি পরিবর্তন করতে ক্লিক করুন' : undefined}
            style={{
              border: '1.5px solid #0B1F44',
              boxShadow: '0 2px 5px rgba(11, 31, 68, 0.14), 0 0 0 1px rgba(217, 119, 6, 0.55)',
              padding: '1.5px',
              backgroundColor: '#ffffff',
            }}
            className={`w-[56px] h-[70px] rounded-[7px] overflow-hidden relative group ${
              onPhotoUpload ? 'cursor-pointer' : ''
            }`}
          >
            <div className="w-full h-full rounded-[5px] overflow-hidden bg-slate-100 flex items-center justify-center relative">
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.nameBn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top block"
                />
              ) : (
                <div className="text-center p-1 text-slate-400">
                  <User className="w-5 h-5 mx-auto" />
                  <span className="text-[6px] font-bold block text-slate-500">ছবি নেই</span>
                </div>
              )}

              {cardValidity.isExpired && (
                <div className="absolute top-0.5 inset-x-0.5 bg-rose-700/95 text-white text-[5.6px] font-black text-center py-[1px] rounded pointer-events-none">
                  মেয়াদোত্তীর্ণ
                </div>
              )}

              {onPhotoUpload && (
                <>
                  <div className="no-print absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition">
                    <Camera className="w-3.5 h-3.5 text-amber-300" />
                    <span className="text-[6px] font-bold mt-0.5">ছবি বদল</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      studentFileRef.current?.click();
                    }}
                    className="no-print absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-[#0B1F44]/90 text-amber-300 flex items-center justify-center cursor-pointer"
                    title="ছবি আপলোড"
                  >
                    <Camera className="w-2.5 h-2.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Center Identity Details */}
        <div className="flex-1 min-w-0 flex flex-col justify-center space-y-[3px]">
          <div>
            <div className="font-extrabold text-[#0B1F44] text-[10.5px] leading-tight truncate font-serif">
              {student.nameBn}
            </div>
            <div className="text-amber-700 text-[6.4px] font-sans font-semibold uppercase tracking-wide truncate">
              {student.nameEn || 'Student'}
            </div>
            <div
              style={{
                height: '1.2px',
                background: 'linear-gradient(90deg, #D97706, transparent)',
                marginTop: '2px',
              }}
            />
          </div>

          <div className="bg-white/90 border border-slate-200 rounded-[6px] px-[6px] py-[4px] space-y-[2px] text-[7px]">
            <div className="grid grid-cols-2 gap-1">
              <div className="truncate">
                <span className="text-slate-500">শ্রেণি: </span>
                <strong className="text-[#0B1F44]">{classNameBn}</strong>
              </div>
              <div className="truncate">
                <span className="text-slate-500">শাখা: </span>
                <strong className="text-[#0B1F44]">{student.section || 'ক'}</strong>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1 pt-[1.5px] border-t border-slate-100">
              <div>
                <span className="text-slate-500">রোল: </span>
                <strong className="font-mono text-[#0B1F44] tabular-nums">{toBengaliRoll(student.roll)}</strong>
              </div>
              <div>
                <span className="text-slate-500">রক্ত: </span>
                <strong className="text-rose-700">{student.bloodGroup || 'A+'}</strong>
              </div>
            </div>
            <div className="text-[6.2px] text-slate-700 truncate pt-[1.5px] border-t border-slate-100">
              <span className="text-slate-500">নিবন্ধন: </span>
              <span className="font-mono font-bold text-[#0B1F44] tabular-nums">
                {student.birthRegNo || 'অপেক্ষমাণ'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: QR Pod + Principal Signature */}
        <div className="flex flex-col items-center justify-between shrink-0 self-stretch py-[1px]">
          <div className="flex flex-col items-center">
            <div className="w-[50px] h-[50px] bg-white p-[2px] rounded-[5px] border-[1.5px] border-[#0B1F44] flex items-center justify-center">
              {qrCodeDataUrl ? (
                <img src={qrCodeDataUrl} alt="QR" className="w-full h-full object-contain" />
              ) : (
                <div className="text-[6px]">QR</div>
              )}
            </div>
            <div className="text-[6.2px] font-bold font-mono text-[#0B1F44] mt-[2px] leading-none tabular-nums">
              {getStudentPortalId(student)}
            </div>
          </div>

          <div className="flex flex-col items-center mt-0.5">
            {activePrincipalSig ? (
              <img
                src={activePrincipalSig}
                alt="Signature"
                referrerPolicy="no-referrer"
                className="max-h-[11px] max-w-[38px] object-contain"
              />
            ) : (
              <div className="w-9 border-b border-dotted border-slate-500 mb-[1px]" />
            )}
            <span className="text-[5.2px] font-bold text-[#0B1F44] border-t border-slate-300 pt-[1px] leading-none">
              প্রধান শিক্ষক
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Navy Gold-Ruled Footer */}
      <div
        style={{
          backgroundColor: '#0B1F44',
          borderTop: '1.5px solid #D97706',
          padding: '2.5px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '6px',
          color: '#FDE68A',
          fontWeight: 'bold',
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        <span>শিক্ষা • মূল্যবোধ • সাফল্য</span>
        <span
          className={`tabular-nums ${
            cardValidity.isExpired ? 'text-rose-300 font-black' : 'text-white'
          }`}
        >
          {cardValidity.isExpired
            ? `মেয়াদোত্তীর্ণ (${cardValidity.expiryCompactBn})`
            : `মেয়াদ: ${cardValidity.expiryCompactBn} পর্যন্ত`}
        </span>
      </div>

      {onPhotoUpload && (
        <input
          ref={studentFileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFileChange('student', e)}
        />
      )}
    </div>
  );
};

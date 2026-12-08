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

  // Optional smart parse of trailing comma-separated tokens from presentAddress when structured fields aren't set yet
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
  // 1. PORTRAIT ORIENTATION (ভার্টিক্যাল - ৫৪ মিমি × ৮৫.৬ মিমি) - STANDARD CR80
  // =========================================================================
  if (orientation === 'portrait') {
    // -----------------------------------------------------------------------
    // PORTRAIT - BACK SIDE (ওপিঠ)
    // -----------------------------------------------------------------------
    if (side === 'back') {
      return (
        <div
          className="student-id-card id-card-portrait bg-white text-slate-900 border-2 border-[#091e42] rounded-xl flex flex-col justify-between select-none relative box-border overflow-hidden shadow-md print:shadow-none print:border-black"
          style={{
            fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
            width: '230px',
            maxWidth: '230px',
            height: '365px',
            maxHeight: '365px',
            boxSizing: 'border-box',
            backgroundColor: '#ffffff',
            position: 'relative',
          }}
        >
          {/* Header */}
          <div
            style={{
              background: 'linear-gradient(135deg, #091e42 0%, #0f2b61 100%)',
              color: '#ffffff',
              padding: '5px 8px 4px',
              textAlign: 'center',
              borderBottom: '2px solid #d97706',
              position: 'relative',
            }}
          >
            <div className="flex items-center justify-center gap-1">
              <ShieldCheck className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="text-[9.5px] font-bold text-white tracking-wide truncate">
                অভিভাবক ও পারিবারিক পরিচয়
              </span>
            </div>
            <div className="text-[7px] text-amber-300 font-bold tracking-wider truncate">
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </div>
            {onEditDetails && (
              <button
                type="button"
                onClick={() => onEditDetails(student)}
                className="no-print absolute right-1.5 top-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-1.5 py-0.5 rounded text-[7px] flex items-center gap-0.5 cursor-pointer shadow-xs transition"
                title="পরিবার ও ঠিকানার তথ্য এডিট করুন"
              >
                <Edit3 className="w-2.5 h-2.5" />
                <span>এডিট</span>
              </button>
            )}
          </div>

          {/* Body: Large Joint Parents Photo Above + Structured Family & Address Below */}
          <div className="px-2 py-1.5 flex-1 flex flex-col justify-between gap-1.5 min-h-0">
            {/* Upper Large Joint Parents Couple Photo (Larger than Passport Size for Instant Identification) */}
            <div className="shrink-0">
              <div
                onClick={() => onPhotoUpload && parentsCoupleFileRef.current?.click()}
                title={onPhotoUpload ? 'বাবা-মায়ের জোড়াছবি আপলোড বা পরিবর্তন করতে ক্লিক করুন' : undefined}
                className={`w-full h-[138px] rounded-lg border-2 border-[#091e42] bg-slate-100 overflow-hidden relative shadow-xs group ${
                  onPhotoUpload ? 'cursor-pointer' : ''
                }`}
              >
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
                          <User className="w-6 h-6 mx-auto text-slate-300" />
                          <span className="text-[7px] font-bold block text-slate-500">পিতা</span>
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
                          <User className="w-6 h-6 mx-auto text-slate-300" />
                          <span className="text-[7px] font-bold block text-slate-500">মাতা</span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 bg-slate-50 p-2 text-center">
                    <Users className="w-9 h-9 text-indigo-300 mb-1" />
                    <span className="text-[9px] font-bold text-slate-700">বাবা-মায়ের জোড়াছবি</span>
                    {onPhotoUpload && (
                      <span className="no-print text-[7.5px] text-indigo-700 underline font-semibold mt-0.5">
                        ক্লিক করে ছবি যুক্ত করুন
                      </span>
                    )}
                  </div>
                )}

                {onPhotoUpload && (
                  <>
                    <div className="no-print absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition duration-150">
                      <Camera className="w-4 h-4 text-amber-300" />
                      <span className="text-[8px] font-bold mt-0.5">
                        {student.parentsCoupleAvatarUrl ? 'জোড়াছবি পরিবর্তন' : 'জোড়াছবি আপলোড'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        parentsCoupleFileRef.current?.click();
                      }}
                      className="no-print absolute bottom-1 right-1 bg-indigo-900/85 hover:bg-indigo-800 text-white px-1.5 py-0.5 rounded text-[7px] font-bold flex items-center gap-0.5 shadow-xs cursor-pointer"
                    >
                      <Camera className="w-2.5 h-2.5 text-amber-300" />
                      <span>জোড়াছবি</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Lower Structured Family & Address Details */}
            <div
              onClick={() => onEditDetails && onEditDetails(student)}
              title={onEditDetails ? 'পরিবার ও ঠিকানার তথ্য এডিট করতে ক্লিক করুন' : undefined}
              className={`flex-1 min-h-0 border border-slate-300 rounded-lg bg-slate-50/95 px-2 py-1.5 flex flex-col justify-between text-[8px] leading-tight ${
                onEditDetails ? 'cursor-pointer hover:border-indigo-400 transition' : ''
              }`}
            >
              {/* Family Name Banner */}
              <div className="pb-1 border-b border-slate-200">
                <div className="text-[7px] font-semibold text-slate-500 flex items-center gap-1">
                  <MapPin className="w-2.5 h-2.5 text-indigo-700 shrink-0" />
                  <span>পরিবারের নাম:</span>
                </div>
                <div className="font-extrabold text-[#091e42] text-[9.5px] leading-snug truncate">
                  {familyInfo.familyName}
                </div>
              </div>

              {/* 2-Column Structured Address Fields */}
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 py-1 text-[7.8px]">
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">বাড়ির নাম: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.houseName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">পাড়ার নাম: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.paraName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">গ্রামের নাম: </span>
                  <span className="text-slate-900 font-bold">{familyInfo.villageName}</span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500 font-semibold">ওয়ার্ড নং: </span>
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

              {/* Emergency Contact Footer inside Address Card */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-[7.5px] font-bold text-indigo-950">
                <span className="flex items-center gap-1 truncate">
                  <Phone className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
                  <span className="font-mono tabular-nums">
                    জরুরি: {toBengaliNumber(familyInfo.emergencyPhone || schoolInfo.phone || '')}
                  </span>
                </span>
                <span className="text-emerald-700 shrink-0">সক্রিয় গেটপাস</span>
              </div>
            </div>
          </div>

          {/* Bottom Security Bar */}
          <div
            style={{
              backgroundColor: '#091e42',
              color: '#ffffff',
              padding: '3px 8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '7px',
            }}
          >
            <span className="text-slate-300 truncate max-w-[140px]">
              কার্ডটি পাওয়া গেলে বিদ্যালয়ে জমা দিন
            </span>
            <span className="font-mono font-bold text-amber-300">
              ID: {student.id.slice(-6).toUpperCase()}
            </span>
          </div>

          {/* Hidden input for uploading joint parents couple photo */}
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
    // PORTRAIT - FRONT SIDE (এপিঠ) - STUDENT CONFIDENT PHOTO & SMART QR
    // -----------------------------------------------------------------------
    return (
      <div
        className="student-id-card id-card-portrait bg-white text-slate-900 border-2 border-[#091e42] rounded-xl flex flex-col justify-between select-none relative box-border overflow-hidden shadow-md print:shadow-none print:border-black"
        style={{
          fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
          width: '230px',
          maxWidth: '230px',
          height: '365px',
          maxHeight: '365px',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          position: 'relative',
        }}
      >
        {/* Header Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #091e42 0%, #0f2b61 60%, #091e42 100%)',
            color: '#ffffff',
            padding: '6px 8px 5px',
            borderBottom: '2.5px solid #d97706',
            textAlign: 'center',
            position: 'relative',
          }}
        >
          <div className="flex items-center justify-center gap-2">
            <div className="w-7 h-7 rounded-full bg-white border border-amber-400 p-0.5 flex items-center justify-center shrink-0 shadow-sm">
              {activeLogo ? (
                <img src={activeLogo} alt="" className="w-full h-full object-contain" />
              ) : (
                <SchoolLogo size={24} />
              )}
            </div>
            <div className="text-left flex-1 min-w-0">
              <h2 className="text-[11px] font-black text-white truncate tracking-wide font-serif leading-tight">
                {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
              </h2>
              <div className="text-[7.5px] font-bold text-amber-300 font-sans tracking-wider uppercase truncate">
                D-Likon Model Academy
              </div>
            </div>
            <span className="bg-amber-400 text-slate-950 font-black text-[7px] px-1 py-0.2 rounded uppercase tracking-wider shrink-0">
              ID
            </span>
          </div>
          <div className="text-[6.5px] text-slate-300 truncate mt-0.5">
            {schoolInfo.address || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
          </div>
        </div>

        {/* Body Section: Photo, Identity Details, QR Code */}
        <div className="p-2 flex-1 flex flex-col items-center justify-between space-y-1">
          {/* Centered Confident Student Portrait Photo */}
          <div className="flex flex-col items-center">
            <div
              onClick={() => onPhotoUpload && studentFileRef.current?.click()}
              title="শিক্ষার্থীর ছবি পরিবর্তন করতে ক্লিক করুন"
              className="w-[74px] h-[92px] rounded-lg border-2 border-[#091e42] bg-slate-100 flex items-center justify-center overflow-hidden relative shadow-sm cursor-pointer group"
            >
              {student.avatarUrl ? (
                <img
                  src={student.avatarUrl}
                  alt={student.nameBn}
                  className="w-full h-full object-cover block"
                />
              ) : (
                <div className="text-center p-1 text-slate-400 flex flex-col items-center justify-center">
                  <User className="w-8 h-8 text-slate-400" />
                  <span className="text-[7.5px] font-bold text-slate-600 block mt-0.5">ছবি নেই</span>
                  <span className="text-[6.5px] text-indigo-700 underline font-bold mt-0.2">আপলোড</span>
                </div>
              )}

              {cardValidity.isExpired && (
                <div className="absolute top-0.5 inset-x-0.5 bg-rose-700/95 text-white text-[6.5px] font-black text-center py-0.2 rounded shadow-xs pointer-events-none">
                  মেয়াদোত্তীর্ণ
                </div>
              )}

              {onPhotoUpload && (
                <div className="no-print absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition duration-150">
                  <Camera className="w-4 h-4 text-amber-300" />
                  <span className="text-[7px] font-bold mt-0.5">ছবি পরিবর্তন</span>
                </div>
              )}
            </div>

            {/* Quick Upload Button directly below photo */}
            {onPhotoUpload && (
              <button
                type="button"
                onClick={() => studentFileRef.current?.click()}
                className="no-print mt-1 px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[8px] font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer"
                title="ছবি আপলোড করতে ক্লিক করুন"
              >
                <Camera className="w-2.5 h-2.5" />
                <span>{student.avatarUrl ? 'ছবি পরিবর্তন' : 'ছবি নির্বাচন'}</span>
              </button>
            )}
          </div>

          {/* Student Name */}
          <div className="text-center w-full px-1">
            <h3 className="font-extrabold text-[#091e42] text-[12px] truncate leading-tight font-serif">
              {student.nameBn}
            </h3>
            <div className="text-slate-500 text-[8px] font-sans font-medium truncate">
              {student.nameEn || 'Student'}
            </div>
          </div>

          {/* Academic Dossier Badges Grid */}
          <div className="w-full bg-slate-50 border border-slate-200 rounded-lg p-1.5 space-y-1 text-[8px]">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-slate-500 font-semibold">শ্রেণি:</span>{' '}
                <strong className="text-slate-900">{classNameBn}</strong>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">শাখা:</span>{' '}
                <strong className="text-slate-900">{student.section || 'ক'}</strong>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <span className="text-slate-500 font-semibold">রোল:</span>
                <span className="bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded font-bold text-slate-950 font-mono text-[8.5px]">
                  {toBengaliRoll(student.roll)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-slate-500 font-semibold">গ্রুপ:</span>
                <span className="bg-rose-50 border border-rose-300 px-1 py-0.2 rounded font-bold text-rose-700 text-[8px]">
                  {student.bloodGroup || 'A+'}
                </span>
              </div>
            </div>

            <div className="text-[7.5px] text-slate-700 truncate pt-0.5 border-t border-slate-200">
              <span className="text-slate-500 font-semibold">নিবন্ধন:</span>{' '}
              <span className="font-mono font-bold text-indigo-900">
                {student.birthRegNo || '১৭ ডিজিট অপেক্ষমাণ'}
              </span>
            </div>
          </div>

          {/* Scannable Real QR Code & Seal */}
          <div className="flex items-center justify-between w-full px-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <div className="w-[60px] h-[60px] bg-white p-0.5 rounded-md border-2 border-slate-900 flex items-center justify-center shadow-xs">
                {qrCodeDataUrl ? (
                  <img src={qrCodeDataUrl} alt="QR Code" className="w-full h-full object-contain" />
                ) : (
                  <div className="text-[6px] text-slate-400">QR</div>
                )}
              </div>
              <div className="text-left text-[7.5px] text-slate-600 leading-tight">
                <div className="font-bold text-slate-950 font-mono text-[8.5px]">
                  {getStudentPortalId(student)}
                </div>
                <div className="text-[6.5px] font-semibold text-indigo-900">ডিজিটাল গেটপাস</div>
              </div>
            </div>

            {/* Principal Signature */}
            <div className="flex flex-col items-center">
              <div className="h-4 flex items-center">
                {activePrincipalSig ? (
                  <img src={activePrincipalSig} alt="Signature" className="max-h-3.5 max-w-[48px] object-contain" />
                ) : (
                  <div className="w-11 border-b border-dotted border-slate-700" />
                )}
              </div>
              <span className="text-[6.5px] font-bold text-[#091e42]">
                প্রধান শিক্ষক
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Motto Strip */}
        <div
          style={{
            borderTop: '1px solid #cbd5e1',
            padding: '2.5px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
            fontSize: '7px',
            color: '#475569',
            fontWeight: 'bold',
          }}
        >
          <span>শিক্ষা • মূল্যবোধ • সাফল্য</span>
          <span
            className={`font-sans tabular-nums ${
              cardValidity.isExpired ? 'text-rose-700 font-black' : 'text-indigo-900'
            }`}
          >
            {cardValidity.isExpired
              ? `মেয়াদ শেষ: ${cardValidity.expiryCompactBn}`
              : `মেয়াদ: ${cardValidity.expiryCompactBn}`}
          </span>
        </div>

        {/* Hidden input for uploading student photo */}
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
  // 2. LANDSCAPE ORIENTATION (আড়াআড়ি - ৮৫.৬ মিমি × ৫৪ মিমি)
  // =========================================================================
  if (side === 'back') {
    return (
      <div
        className="student-id-card id-card-landscape bg-white text-slate-900 border-2 border-[#091e42] rounded-xl flex flex-col justify-between select-none relative box-border overflow-hidden shadow-md print:shadow-none print:border-black"
        style={{
          fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
          width: '320px',
          maxWidth: '320px',
          height: '205px',
          maxHeight: '205px',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          position: 'relative',
        }}
      >
        <div
          style={{
            background: 'linear-gradient(135deg, #091e42 0%, #0f2b61 100%)',
            color: '#ffffff',
            padding: '4px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px solid #d97706',
          }}
        >
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
            <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#ffffff' }}>
              বাবা-মায়ের ছবিসহ পারিবারিক পরিচয়
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span style={{ fontSize: '8px', color: '#fde047', fontWeight: 'bold' }}>
              {schoolInfo.name || 'ডি-লিকন একাডেমি'}
            </span>
            {onEditDetails && (
              <button
                type="button"
                onClick={() => onEditDetails(student)}
                className="no-print bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-1.5 py-0.5 rounded text-[7.5px] flex items-center gap-0.5 cursor-pointer shadow-xs transition"
                title="তথ্য এডিট করুন"
              >
                <Edit3 className="w-2.5 h-2.5" />
                <span>এডিট</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-2 flex gap-2 flex-1 min-h-0 items-stretch">
          {/* Large Joint Parents Photo (Left) */}
          <div
            onClick={() => onPhotoUpload && parentsCoupleFileRef.current?.click()}
            title={onPhotoUpload ? 'বাবা-মায়ের জোড়াছবি আপলোড করতে ক্লিক করুন' : undefined}
            className={`w-[148px] shrink-0 rounded-lg border-2 border-[#091e42] bg-slate-100 overflow-hidden relative shadow-xs group ${
              onPhotoUpload ? 'cursor-pointer' : ''
            }`}
          >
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
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-1.5 bg-slate-50">
                <Users className="w-7 h-7 text-indigo-300 mb-0.5" />
                <span className="text-[8px] font-bold text-slate-700">বাবা-মায়ের জোড়াছবি</span>
                {onPhotoUpload && (
                  <span className="no-print text-[6.8px] text-indigo-700 underline font-semibold">
                    আপলোড করুন
                  </span>
                )}
              </div>
            )}
            {onPhotoUpload && (
              <div className="no-print absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition">
                <Camera className="w-3.5 h-3.5 text-amber-300" />
                <span className="text-[7px] font-bold mt-0.5">জোড়াছবি</span>
              </div>
            )}
          </div>

          {/* Structured Family & Address Details (Right) */}
          <div
            onClick={() => onEditDetails && onEditDetails(student)}
            className={`flex-1 min-w-0 border border-slate-300 rounded-lg p-1.5 bg-slate-50/90 flex flex-col justify-between text-[7.4px] leading-tight ${
              onEditDetails ? 'cursor-pointer hover:border-indigo-400 transition' : ''
            }`}
          >
            <div className="border-b border-slate-200 pb-0.5">
              <div className="text-[6.5px] font-semibold text-slate-500">পরিবারের নাম</div>
              <div className="font-extrabold text-[#091e42] text-[8.5px] truncate">
                {familyInfo.familyName}
              </div>
            </div>

            <div className="space-y-0.5">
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
                  <span className="text-slate-900 font-bold font-mono">{familyInfo.wardNo}</span>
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

        <div className="px-2 py-0.5 text-[7px] text-slate-200 flex items-center justify-between bg-[#091e42]">
          <span className="font-mono">
            জরুরি: {toBengaliNumber(familyInfo.emergencyPhone || schoolInfo.phone || '01313-159459')}
          </span>
          <span className="font-mono font-bold text-amber-300">
            ID: {student.id.slice(-6).toUpperCase()}
          </span>
        </div>

        {/* Hidden input */}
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

  // LANDSCAPE - FRONT SIDE
  return (
    <div
      className="student-id-card id-card-landscape bg-white text-slate-900 border-2 border-[#091e42] rounded-xl flex flex-col justify-between select-none relative box-border overflow-hidden shadow-md print:shadow-none print:border-black"
      style={{
        fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
        width: '320px',
        maxWidth: '320px',
        height: '205px',
        maxHeight: '205px',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        position: 'relative',
      }}
    >
      <div
        style={{
          background: 'linear-gradient(135deg, #091e42 0%, #0d2866 50%, #091e42 100%)',
          color: '#ffffff',
          padding: '4px 8px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          borderBottom: '2px solid #d97706',
        }}
      >
        <div className="w-7 h-7 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0">
          {activeLogo ? (
            <img src={activeLogo} alt="" className="w-full h-full object-contain" />
          ) : (
            <SchoolLogo size={24} />
          )}
        </div>
        <div className="flex-1 min-w-0 leading-tight">
          <h2 className="text-[11px] font-black text-white truncate font-serif">
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </h2>
          <div className="text-[7.5px] font-bold text-amber-300 font-sans truncate">
            D-Likon Model Academy
          </div>
        </div>
        <span className="bg-amber-400 text-slate-950 font-black text-[7px] px-1 py-0.2 rounded uppercase">
          ID CARD
        </span>
      </div>

      <div className="p-2 flex items-center gap-2 flex-1">
        <div className="flex flex-col items-center shrink-0">
          <div
            onClick={() => onPhotoUpload && studentFileRef.current?.click()}
            className="w-[58px] h-[72px] rounded border-2 border-[#091e42] bg-slate-50 flex items-center justify-center overflow-hidden relative shadow-xs cursor-pointer"
          >
            {student.avatarUrl ? (
              <img src={student.avatarUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="text-center p-1 text-slate-400">
                <User className="w-6 h-6 mx-auto" />
                <span className="text-[7px] font-bold block text-slate-500">ছবি নেই</span>
              </div>
            )}
            {cardValidity.isExpired && (
              <div className="absolute top-0.5 inset-x-0.5 bg-rose-700/95 text-white text-[6.5px] font-black text-center py-0.2 rounded pointer-events-none">
                মেয়াদোত্তীর্ণ
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => studentFileRef.current?.click()}
            className="no-print mt-0.5 text-[7px] text-indigo-700 underline font-bold"
          >
            ছবি আপলোড
          </button>
        </div>

        <div className="flex-1 min-w-0 space-y-0.5 text-[8.5px]">
          <div className="font-extrabold text-[#091e42] text-[11px] truncate">
            {student.nameBn}
          </div>
          <div className="grid grid-cols-2 gap-1 text-[8px]">
            <div>শ্রেণি: <strong>{classNameBn}</strong></div>
            <div>শাখা: <strong>{student.section || 'ক'}</strong></div>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[8px]">
            <div>রোল: <strong className="font-mono bg-amber-100 px-1 rounded">{toBengaliRoll(student.roll)}</strong></div>
            <div>গ্রুপ: <strong className="text-rose-700">{student.bloodGroup || 'A+'}</strong></div>
          </div>
          <div className="text-[7.5px] text-slate-700 truncate">
            নিবন্ধন: <span className="font-mono font-bold text-indigo-900">{student.birthRegNo || '-'}</span>
          </div>
        </div>

        <div className="flex flex-col items-center shrink-0">
          <div className="w-[60px] h-[60px] bg-white p-0.5 rounded-md border-2 border-slate-900 flex items-center justify-center shadow-xs">
            {qrCodeDataUrl ? (
              <img src={qrCodeDataUrl} alt="QR" className="w-full h-full object-contain" />
            ) : (
              <div className="text-[6px]">QR</div>
            )}
          </div>
          <div className="text-[6.5px] font-bold font-mono text-slate-900 mt-0.5 leading-none">
            {getStudentPortalId(student)}
          </div>
        </div>
      </div>

      <div className="border-t border-slate-200 px-2 py-0.5 bg-slate-50 text-[7px] flex items-center justify-between text-slate-600 font-bold">
        <span>শিক্ষা • মূল্যবোধ • সাফল্য</span>
        <span className={`tabular-nums ${cardValidity.isExpired ? 'text-rose-700 font-black' : 'text-indigo-900'}`}>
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

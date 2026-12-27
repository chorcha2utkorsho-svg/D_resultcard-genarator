import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Camera, Phone, ShieldCheck, User } from 'lucide-react';
import { IdCardTemplateId, SchoolInfo, StaffAccount } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { toBengaliNumber } from '../utils/bengali';
import { normalizeStaffDesignation, resolveStaffCategoryKey } from '../utils/staffDesignations';
import { isValidStaffImageRef } from '../utils/staffProfile';
import { getIdCardTemplate, getPhotoBorderRadiusCss } from '../utils/idCardTemplates';
import { DEFAULT_ID_CARD_VALID_UNTIL_BN } from '../utils/idCardValidity';
import { CardHeaderBottomEdge, CardHeaderSvgBackdrop, CardWatermarkSvg } from './IdCardArtwork';

export interface StaffIDCardSlipProps {
  staff: StaffAccount;
  schoolInfo: SchoolInfo;
  side?: 'front' | 'back';
  principalSignatureUrl?: string;
  principalNameBn?: string;
  academicYear?: string;
  validUntilBn?: string;
  templateOverride?: IdCardTemplateId;
  onQuickPhotoUpload?: (staffId: string, file: File) => void;
  onOpenProfileEditor?: (staff: StaffAccount) => void;
}

export const StaffIDCardSlip: React.FC<StaffIDCardSlipProps> = ({
  staff,
  schoolInfo,
  side = 'front',
  principalSignatureUrl,
  principalNameBn = 'মিতু আক্তার',
  academicYear = '২০২৬-২০২৭',
  validUntilBn = DEFAULT_ID_CARD_VALID_UNTIL_BN,
  templateOverride,
  onQuickPhotoUpload,
  onOpenProfileEditor,
}) => {
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [staff.avatarUrl]);

  const categoryKey = resolveStaffCategoryKey(staff, staff.designationBn);
  const activeTemplate = getIdCardTemplate(templateOverride || schoolInfo.approvedIdCardTemplate);
  const primaryColor = activeTemplate.borderColor;
  const secondaryGradient = activeTemplate.headerGradient;
  const photoRadius = getPhotoBorderRadiusCss(activeTemplate.photoShape);

  const roleHeaderLabel = (() => {
    if (staff.isExpatInvestor) return 'প্রবাসী শিক্ষা উদ্যোক্তা কার্ড';
    if (categoryKey === 'education_entrepreneur') return 'শিক্ষা উদ্যোক্তা ও বোর্ড কার্ড';
    if (categoryKey === 'principal') return 'প্রিন্সিপাল পরিচয়পত্র';
    if (categoryKey === 'vice_principal') return 'সহ-অধ্যক্ষ পরিচয়পত্র';
    if (categoryKey === 'teacher') return 'শিক্ষক পরিচয়পত্র';
    if (categoryKey === 'accountant_clerk') return 'অফিস ও হিসাব শাখা';
    if (categoryKey === 'ayah') return 'সহায়িকা (আয়া) পরিচয়পত্র';
    if (categoryKey === 'night_guard') return 'নিরাপত্তা প্রহরী পরিচয়পত্র';
    return 'কর্মচারী পরিচয়পত্র';
  })();

  const activeSig = principalSignatureUrl || schoolInfo.principalSignatureUrl;
  const hasPhoto = isValidStaffImageRef(staff.avatarUrl) && !avatarFailed;
  const qrPayload = `DLIKON-STAFF-${(staff.staffCode || 'STF').toUpperCase()}-${staff.id.slice(-4).toUpperCase()}`;

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((url) => {
        if (mounted) setQrCodeDataUrl(url);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [qrPayload]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onQuickPhotoUpload) {
      onQuickPhotoUpload(staff.id, file);
    }
    e.target.value = '';
  };

  if (side === 'back') {
    return (
      <div
        className="student-id-card id-card-portrait text-slate-900 rounded-xl flex flex-col justify-between select-none relative box-border overflow-hidden shadow-md print:shadow-none"
        style={{
          fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
          width: '230px',
          maxWidth: '230px',
          height: '365px',
          maxHeight: '365px',
          border: `1.8px solid ${primaryColor}`,
          boxSizing: 'border-box',
          backgroundColor: activeTemplate.cardBg,
        }}
      >
        <CardWatermarkSvg template={activeTemplate} />
        {/* Back Header */}
        <div
          style={{
            background: secondaryGradient,
            color: '#ffffff',
            padding: '8px 8px 13px',
            textAlign: 'center',
            position: 'relative',
            flexShrink: 0,
            zIndex: 2,
          }}
        >
          <CardHeaderSvgBackdrop template={activeTemplate} compact />
          <div className="relative z-10 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: activeTemplate.headerAccentSoft }} />
            <span className="text-[10px] font-bold tracking-wide">
              ব্যক্তিগত ও অফিসিয়াল তথ্য
            </span>
          </div>
          <div className="relative z-10 text-[7.5px] font-bold truncate" style={{ color: activeTemplate.headerAccentSoft }}>
            {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
          </div>
          <CardHeaderBottomEdge template={activeTemplate} />
        </div>

        {/* Details Body */}
        <div className="px-2.5 py-2 flex-1 flex flex-col justify-between gap-1.5 text-[8.5px]">
          <div className="border border-slate-300 rounded-lg p-2 bg-slate-50/90 space-y-1">
            <div className="flex justify-between gap-1.5 border-b border-slate-200 pb-0.5">
              <span className="text-slate-500 font-semibold shrink-0">পিতা/স্বামী:</span>
              <span className="font-bold text-slate-900 text-right truncate">
                {staff.fatherOrHusbandName?.trim() || 'তথ্য অসম্পূর্ণ'}
              </span>
            </div>
            <div className="flex justify-between gap-1.5 border-b border-slate-200 pb-0.5">
              <span className="text-slate-500 font-semibold shrink-0">মাতার নাম:</span>
              <span className="font-bold text-slate-900 text-right truncate">
                {staff.motherName?.trim() || '-'}
              </span>
            </div>
            <div className="flex justify-between gap-1.5 border-b border-slate-200 pb-0.5">
              <span className="text-slate-500 font-semibold shrink-0">জন্ম তারিখ:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {staff.dateOfBirth ? toBengaliNumber(staff.dateOfBirth) : '-'}
              </span>
            </div>
            <div className="flex justify-between gap-1.5 border-b border-slate-200 pb-0.5">
              <span className="text-slate-500 font-semibold shrink-0">
                {staff.isExpatInvestor ? 'NID / পাসপোর্ট:' : 'NID নম্বর:'}
              </span>
              <span className="font-mono font-bold text-slate-900 truncate tabular-nums">
                {staff.nidNumber?.trim() || staff.passportNumber?.trim() || '-'}
              </span>
            </div>
            {staff.qualification?.trim() && (
              <div className="flex justify-between gap-1.5 border-b border-slate-200 pb-0.5">
                <span className="text-slate-500 font-semibold shrink-0">যোগ্যতা:</span>
                <span className="font-semibold text-slate-800 text-right truncate">
                  {staff.qualification}
                </span>
              </div>
            )}
            {staff.expatCountry?.trim() && (
              <div className="flex justify-between gap-1.5 border-b border-slate-200 pb-0.5">
                <span className="text-slate-500 font-semibold shrink-0">কর্মস্থল/দেশ:</span>
                <span className="font-bold text-indigo-900 text-right truncate">
                  {staff.expatCountry}
                </span>
              </div>
            )}
            <div className="pt-0.5">
              <span className="text-slate-500 font-semibold">ঠিকানা: </span>
              <span className="text-slate-700 leading-snug">
                {staff.presentAddress?.trim() ||
                  staff.permanentAddress?.trim() ||
                  schoolInfo.address ||
                  'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর।'}
              </span>
            </div>
          </div>

          {/* Emergency & QR Verification */}
          <div className="border border-slate-200 rounded-lg p-1.5 bg-white flex items-center gap-2">
            <div className="w-12 h-12 rounded border border-slate-300 bg-white p-0.5 shrink-0 flex items-center justify-center">
              {qrCodeDataUrl ? (
                <img src={qrCodeDataUrl} alt="Staff QR" className="w-full h-full object-contain" />
              ) : (
                <span className="text-[7px] text-slate-400">QR</span>
              )}
            </div>
            <div className="flex-1 min-w-0 text-[7.5px] space-y-0.5">
              <div className="font-bold text-slate-900 flex items-center gap-1">
                <Phone className="w-2.5 h-2.5 text-amber-700 shrink-0" />
                <span className="truncate">
                  জরুরি: {toBengaliNumber(staff.emergencyPhone || staff.phone || schoolInfo.phone || '')}
                </span>
              </div>
              {staff.emergencyContactName?.trim() && (
                <div className="text-slate-600 truncate">
                  যোগাযোগ: {staff.emergencyContactName}
                </div>
              )}
              <div className="text-slate-500 leading-tight">
                অফিস হটলাইন: {toBengaliNumber(schoolInfo.phone || '')}
              </div>
              <div className="text-[7px] font-mono font-bold text-slate-700">
                VERIFY: {staff.staffCode}
              </div>
            </div>
          </div>

          <div className="text-[7px] text-center text-slate-600 leading-tight px-1">
            এই কার্ডটি ডি-লিকন মডেল একাডেমীর সম্পত্তি। পাওয়া গেলে অনুগ্রহ করে বিদ্যালয় অফিসে জমা দিন।
          </div>
        </div>

        {/* Bottom Security Footer */}
        <div
          style={{
            backgroundColor: activeTemplate.footerBg,
            borderTop: `1.5px solid ${activeTemplate.footerBorderColor}`,
            color: '#ffffff',
            padding: '4px 8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '7.5px',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <span className="font-bold" style={{ color: activeTemplate.footerTextColor }}>
            মেয়াদ: {validUntilBn}
          </span>
          <span className="font-mono text-slate-200">{staff.staffCode}</span>
        </div>
      </div>
    );
  }

  // FRONT SIDE (এপিঠ)
  return (
    <div
      className="student-id-card id-card-portrait text-slate-900 rounded-xl flex flex-col justify-between select-none relative box-border overflow-hidden shadow-md print:shadow-none"
      style={{
        fontFamily: "'Kalpurush', 'Hind Siliguri', sans-serif",
        width: '230px',
        maxWidth: '230px',
        height: '365px',
        maxHeight: '365px',
        border: `1.8px solid ${primaryColor}`,
        boxSizing: 'border-box',
        backgroundColor: activeTemplate.cardBg,
      }}
    >
      <CardWatermarkSvg template={activeTemplate} />
      {/* Top School Header */}
      <div
        style={{
          background: secondaryGradient,
          color: '#ffffff',
          padding: '8px 8px 14px',
          position: 'relative',
          flexShrink: 0,
          zIndex: 2,
        }}
      >
        <CardHeaderSvgBackdrop template={activeTemplate} />
        <div className="relative z-10 flex items-center gap-2">
          <div
            className="bg-white rounded-full p-0.5 shrink-0 shadow-xs"
            style={{ border: `1.5px solid ${activeTemplate.headerAccentColor}` }}
          >
            <SchoolLogo customLogoUrl={schoolInfo.logoUrl} size={26} />
          </div>
          <div className="min-w-0 flex-1">
            <div
              className="text-[10.5px] font-bold leading-tight truncate font-serif"
              style={{ color: '#FFFFFF' }}
            >
              {schoolInfo.name || 'ডি-লিকন মডেল একাডেমী'}
            </div>
            <div className="text-[7px] truncate" style={{ color: activeTemplate.headerAccentSoft }}>
              {schoolInfo.address || 'দক্ষিণগাঁও, সনমানিয়া, কাপাসিয়া, গাজীপুর'}
            </div>
          </div>
        </div>
        <div
          className="relative z-10 mt-1.5 text-center text-[8px] font-bold tracking-wider uppercase rounded py-0.5"
          style={{ backgroundColor: 'rgba(255,255,255,0.16)', color: activeTemplate.headerAccentSoft }}
        >
          {roleHeaderLabel}
        </div>
        <CardHeaderBottomEdge template={activeTemplate} />
      </div>

      {/* Portrait & Identity Core */}
      <div className="relative z-10 px-3 pt-2 pb-1 flex flex-col items-center flex-1 justify-between">
        {/* Master Portrait Photo */}
        <div
          onClick={() => {
            if (onQuickPhotoUpload) fileInputRef.current?.click();
            else if (onOpenProfileEditor) onOpenProfileEditor(staff);
          }}
          title={
            onQuickPhotoUpload
              ? 'প্রোফাইল ছবি আপলোড বা পরিবর্তন করতে ক্লিক করুন'
              : staff.nameBn
          }
          className={`overflow-hidden bg-slate-100 flex items-center justify-center relative shadow-xs group ${
            activeTemplate.photoShape === 'circle' ? 'w-[90px] h-[90px]' : 'w-[84px] h-[98px]'
          } ${onQuickPhotoUpload || onOpenProfileEditor ? 'cursor-pointer' : ''}`}
          style={{
            border: `2px solid ${primaryColor}`,
            boxShadow: `0 4px 10px -2px rgba(15, 23, 42, 0.16), 0 0 0 1.5px ${activeTemplate.photoRingColor}`,
            borderRadius: photoRadius,
            padding: '2px',
            backgroundColor: '#FFFFFF',
          }}
        >
          <div
            className="w-full h-full overflow-hidden bg-slate-100 flex items-center justify-center relative"
            style={{ borderRadius: activeTemplate.photoShape === 'circle' ? '9999px' : activeTemplate.photoShape === 'arch' ? '9999px 9999px 6px 6px' : '5px' }}
          >
            {hasPhoto ? (
              <img
                src={staff.avatarUrl}
                alt={staff.nameBn}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="text-center text-slate-400 px-1">
                <User className="w-8 h-8 mx-auto text-slate-300" />
                <span className="text-[7.5px] font-bold text-slate-500 block mt-0.5">
                  প্রোফাইল ছবি নেই
                </span>
              </div>
            )}
            {onQuickPhotoUpload && (
              <div className="no-print absolute inset-x-0 bottom-0 bg-slate-900/75 text-white text-[7.5px] font-bold py-0.5 flex items-center justify-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                <Camera className="w-2.5 h-2.5" />
                <span>ছবি দিন</span>
              </div>
            )}
          </div>
        </div>

        {/* Name & Designation */}
        <div className="text-center w-full mt-1">
          <div
            className="text-[12.5px] font-bold leading-tight truncate font-serif"
            style={{ color: activeTemplate.accentColor }}
          >
            {staff.nameBn}
          </div>
          {staff.nameEn?.trim() && (
            <div className="text-[8px] font-sans font-semibold text-slate-500 uppercase tracking-wide truncate">
              {staff.nameEn}
            </div>
          )}
          <div
            className="text-[9.5px] font-bold mt-0.5 truncate"
            style={{ color: activeTemplate.accentTextColor }}
          >
            {staff.isExpatInvestor
              ? 'প্রবাসী শিক্ষা উদ্যোক্তা'
              : normalizeStaffDesignation(staff.designationBn)}
            {staff.subjectSpecialty?.trim() ? ` · ${staff.subjectSpecialty}` : ''}
          </div>
          <div
            style={{
              width: '54px',
              height: '1.5px',
              background: `linear-gradient(90deg, transparent, ${activeTemplate.headerAccentColor}, transparent)`,
              margin: '3px auto 0',
            }}
          />
        </div>

        {/* Structured Key Facts */}
        <div
          className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-[8px] space-y-0.5"
          style={{
            backgroundColor: activeTemplate.infoCardBg,
            borderTop: `2px solid ${activeTemplate.infoCardBorderTop}`,
          }}
        >
          <div className="flex justify-between gap-1">
            <span className="text-slate-500 font-semibold">আইডি কোড:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">{staff.staffCode}</span>
          </div>
          {staff.indexNo?.trim() && (
            <div className="flex justify-between gap-1">
              <span className="text-slate-500 font-semibold">ইনডেক্স নং:</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">{staff.indexNo}</span>
            </div>
          )}
          <div className="flex justify-between gap-1">
            <span className="text-slate-500 font-semibold">মোবাইল:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {toBengaliNumber(staff.phone || '-')}
            </span>
          </div>
          <div className="flex justify-between gap-1">
            <span className="text-slate-500 font-semibold">রক্তের গ্রুপ:</span>
            <span className="font-bold text-rose-700">
              {staff.bloodGroup?.trim() || 'উল্লেখ নেই'}
            </span>
          </div>
          <div className="flex justify-between gap-1">
            <span className="text-slate-500 font-semibold">যোগদান:</span>
            <span className="font-bold text-slate-800 tabular-nums">
              {staff.joiningDate ? toBengaliNumber(staff.joiningDate) : '-'}
            </span>
          </div>
        </div>

        {/* Principal Signature Footer inside Front */}
        <div className="w-full flex items-end justify-between pt-1 border-t border-slate-200">
          <div className="text-[7px] text-slate-600 leading-tight">
            <div className="text-[6.2px] text-slate-500">ইস্যু সেশন: {academicYear}</div>
            <div className="font-bold text-slate-900">মেয়াদ: {validUntilBn}</div>
            {staff.expatCountry?.trim() && (
              <div className="font-bold" style={{ color: activeTemplate.accentColor }}>
                {staff.expatCountry}
              </div>
            )}
          </div>
          <div className="text-center">
            {activeSig && isValidStaffImageRef(activeSig) ? (
              <img
                src={activeSig}
                alt="অধ্যক্ষের স্বাক্ষর"
                referrerPolicy="no-referrer"
                className="h-5 max-w-[78px] object-contain mx-auto"
              />
            ) : (
              <div className="h-4 border-b border-slate-400 w-16 mx-auto" />
            )}
            <div className="text-[7px] font-bold text-slate-800 leading-none mt-0.5">
              প্রিন্সিপাল · {principalNameBn}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Footer Strip */}
      <div
        style={{
          backgroundColor: activeTemplate.footerBg,
          borderTop: `2px solid ${activeTemplate.footerBorderColor}`,
          padding: '3.5px 8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '7px',
          color: activeTemplate.footerTextColor,
          fontWeight: 'bold',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <span>শিক্ষা • মূল্যবোধ • সাফল্য</span>
        <span className="font-mono text-white tabular-nums">{staff.staffCode}</span>
      </div>

      {onQuickPhotoUpload && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      )}
    </div>
  );
};

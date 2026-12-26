import { IdCardTemplateId } from '../types';

export type IdCardHeaderStyle =
  | 'wave'
  | 'diagonal'
  | 'facets'
  | 'arch_halo'
  | 'editorial_frame'
  | 'asymmetric_swoop';

export type IdCardPhotoShape = 'rounded' | 'circle' | 'arch';

export interface IdCardTemplateConfig {
  id: IdCardTemplateId;
  nameBn: string;
  englishSubtitle: string;
  taglineBn: string;
  bestForBn: string;
  headerGradient: string;
  headerAccentColor: string;
  headerAccentSoft: string;
  headerStyle: IdCardHeaderStyle;
  cardBg: string;
  borderColor: string;
  accentColor: string;
  accentMutedBg: string;
  accentTextColor: string;
  footerBg: string;
  footerBorderColor: string;
  footerTextColor: string;
  photoShape: IdCardPhotoShape;
  photoRingColor: string;
  infoCardBg: string;
  infoCardBorderTop: string;
  watermarkStroke: string;
  watermarkAccent: string;
  swatchColors: [string, string, string];
}

export const ID_CARD_TEMPLATES: IdCardTemplateConfig[] = [
  {
    id: 'royal_gold',
    nameBn: 'রয়্যাল নেভি ও গোল্ড',
    englishSubtitle: 'Classic Crest Edition',
    taglineBn: 'গাঢ় নেভি হেডার, সোনালী ওয়েভ বর্ডার ও ঐতিহ্যবাহী শিল্ড ওয়াটারমার্ক।',
    bestForBn: 'সকল শিক্ষার্থী ও শিক্ষক (ডিফল্ট)',
    headerGradient: 'linear-gradient(135deg, #081736 0%, #0F2B61 58%, #1A438E 100%)',
    headerAccentColor: '#D97706',
    headerAccentSoft: '#FCD34D',
    headerStyle: 'wave',
    cardBg: '#FDFCF9',
    borderColor: '#0B1F44',
    accentColor: '#0B1F44',
    accentMutedBg: 'rgba(217, 119, 6, 0.14)',
    accentTextColor: '#B45309',
    footerBg: '#0B1F44',
    footerBorderColor: '#D97706',
    footerTextColor: '#FDE68A',
    photoShape: 'rounded',
    photoRingColor: 'rgba(217, 119, 6, 0.65)',
    infoCardBg: 'rgba(255, 255, 255, 0.96)',
    infoCardBorderTop: '#0B1F44',
    watermarkStroke: '#0B1F44',
    watermarkAccent: '#B45309',
    swatchColors: ['#0B1F44', '#D97706', '#FDFCF9'],
  },
  {
    id: 'emerald_heritage',
    nameBn: 'এমেরাল্ড গ্রিন ও শ্যাম্পেন গোল্ড',
    englishSubtitle: 'Botanical Heritage',
    taglineBn: 'সতেজ গভীর সবুজ গ্রেডিয়েন্ট, তির্যক সোনালী রিবন ও স্নিগ্ধ আইভরি কার্ড বেস।',
    bestForBn: 'আধুনিক ও অভিজাত একাডেমিক লুক',
    headerGradient: 'linear-gradient(135deg, #042F2E 0%, #0F514E 55%, #0F766E 100%)',
    headerAccentColor: '#C59B27',
    headerAccentSoft: '#FDE68A',
    headerStyle: 'diagonal',
    cardBg: '#F7FBF9',
    borderColor: '#064E3B',
    accentColor: '#064E3B',
    accentMutedBg: 'rgba(197, 155, 39, 0.15)',
    accentTextColor: '#92400E',
    footerBg: '#042F2E',
    footerBorderColor: '#C59B27',
    footerTextColor: '#FDE68A',
    photoShape: 'arch',
    photoRingColor: 'rgba(197, 155, 39, 0.7)',
    infoCardBg: 'rgba(255, 255, 255, 0.96)',
    infoCardBorderTop: '#0F766E',
    watermarkStroke: '#064E3B',
    watermarkAccent: '#C59B27',
    swatchColors: ['#064E3B', '#C59B27', '#F7FBF9'],
  },
  {
    id: 'crimson_scholar',
    nameBn: 'ক্রিমসন ও অক্সফোর্ড স্লেট',
    englishSubtitle: 'Scholar Geometric',
    taglineBn: 'বার্গান্ডি-ক্রিমসন হেডারের সাথে চারকোল ফুটার ও জ্যামিতিক ফ্যাসেট কাটিং।',
    bestForBn: 'প্রধান ও সিনিয়র শ্রেণি / শিক্ষক',
    headerGradient: 'linear-gradient(135deg, #4C0519 0%, #881337 58%, #BE123C 100%)',
    headerAccentColor: '#E1B07E',
    headerAccentSoft: '#FECDD3',
    headerStyle: 'facets',
    cardBg: '#FFFBFA',
    borderColor: '#4C0519',
    accentColor: '#881337',
    accentMutedBg: 'rgba(225, 176, 126, 0.2)',
    accentTextColor: '#881337',
    footerBg: '#0F172A',
    footerBorderColor: '#E1B07E',
    footerTextColor: '#FDE68A',
    photoShape: 'rounded',
    photoRingColor: 'rgba(190, 18, 60, 0.45)',
    infoCardBg: '#FFFFFF',
    infoCardBorderTop: '#881337',
    watermarkStroke: '#881337',
    watermarkAccent: '#E1B07E',
    swatchColors: ['#881337', '#0F172A', '#E1B07E'],
  },
  {
    id: 'modern_azure',
    nameBn: 'মডার্ন আজুর ও সায়ান আর্চ',
    englishSubtitle: 'Canva Modern Studio',
    taglineBn: 'উজ্জ্বল স্কাই-ব্লু ও সায়ান গ্রেডিয়েন্ট, গোলাকার পোর্ট্রেট ফ্রেম ও পরিচ্ছন্ন সাদা ক্যানভাস।',
    bestForBn: 'স্মার্ট ডিজিটাল স্কুল ও শিক্ষার্থী',
    headerGradient: 'linear-gradient(135deg, #0C4A6E 0%, #0369A1 55%, #0891B2 100%)',
    headerAccentColor: '#38BDF8',
    headerAccentSoft: '#BAE6FD',
    headerStyle: 'arch_halo',
    cardBg: '#FFFFFF',
    borderColor: '#0369A1',
    accentColor: '#0C4A6E',
    accentMutedBg: 'rgba(8, 145, 178, 0.12)',
    accentTextColor: '#0369A1',
    footerBg: '#0C4A6E',
    footerBorderColor: '#38BDF8',
    footerTextColor: '#E0F2FE',
    photoShape: 'circle',
    photoRingColor: 'rgba(56, 189, 248, 0.75)',
    infoCardBg: '#F0F9FF',
    infoCardBorderTop: '#0284C7',
    watermarkStroke: '#0369A1',
    watermarkAccent: '#38BDF8',
    swatchColors: ['#0369A1', '#38BDF8', '#FFFFFF'],
  },
  {
    id: 'obsidian_executive',
    nameBn: 'অবসিডিয়ান ও ব্রাশড গোল্ড',
    englishSubtitle: 'Executive Prestige',
    taglineBn: 'ম্যাট ডার্ক চারকোল হেডার ও ফুটার, কর্নার গোল্ড ফ্রেমিং ও মিনিমালিস্ট এলিট স্টাইল।',
    bestForBn: 'উদ্যোক্তা, প্রিন্সিপাল ও ভিআইপি কার্ড',
    headerGradient: 'linear-gradient(135deg, #090D16 0%, #111827 55%, #1E293B 100%)',
    headerAccentColor: '#D4AF37',
    headerAccentSoft: '#FDE68A',
    headerStyle: 'editorial_frame',
    cardBg: '#FAF8F4',
    borderColor: '#1E293B',
    accentColor: '#111827',
    accentMutedBg: 'rgba(212, 175, 55, 0.16)',
    accentTextColor: '#9A7209',
    footerBg: '#0F172A',
    footerBorderColor: '#D4AF37',
    footerTextColor: '#FDE68A',
    photoShape: 'rounded',
    photoRingColor: 'rgba(212, 175, 55, 0.85)',
    infoCardBg: '#FFFFFF',
    infoCardBorderTop: '#D4AF37',
    watermarkStroke: '#1E293B',
    watermarkAccent: '#D4AF37',
    swatchColors: ['#0F172A', '#D4AF37', '#FAF8F4'],
  },
  {
    id: 'sunrise_academic',
    nameBn: 'ডিপ টিল ও অ্যাম্বার সানরাইজ',
    englishSubtitle: 'Creative Campus Wave',
    taglineBn: 'গভীর টিলের সাথে উষ্ণ অ্যাম্বার-কমলা কার্ভ — প্রাণবন্ত, উজ্জ্বল ও শিশু-বান্ধব ডিজাইন।',
    bestForBn: 'প্লে–৫ম শ্রেণি ও আকর্ষণীয় প্রিন্ট',
    headerGradient: 'linear-gradient(135deg, #0F3D40 0%, #115E59 55%, #0D9488 100%)',
    headerAccentColor: '#F59E0B',
    headerAccentSoft: '#FED7AA',
    headerStyle: 'asymmetric_swoop',
    cardBg: '#FFFDF8',
    borderColor: '#0F4C5C',
    accentColor: '#0F4C5C',
    accentMutedBg: 'rgba(245, 158, 11, 0.16)',
    accentTextColor: '#C2410C',
    footerBg: '#0F3D40',
    footerBorderColor: '#F59E0B',
    footerTextColor: '#FEF3C7',
    photoShape: 'arch',
    photoRingColor: 'rgba(245, 158, 11, 0.78)',
    infoCardBg: '#FFFFFF',
    infoCardBorderTop: '#EA580C',
    watermarkStroke: '#0F4C5C',
    watermarkAccent: '#EA580C',
    swatchColors: ['#0F4C5C', '#F59E0B', '#EA580C'],
  },
];

export const DEFAULT_ID_CARD_TEMPLATE_ID: IdCardTemplateId = 'royal_gold';

export const ID_CARD_TEMPLATE_IDS: IdCardTemplateId[] = ID_CARD_TEMPLATES.map((t) => t.id);

export function isValidIdCardTemplateId(value: unknown): value is IdCardTemplateId {
  return (
    typeof value === 'string' &&
    ID_CARD_TEMPLATE_IDS.includes(value as IdCardTemplateId)
  );
}

export function getIdCardTemplate(id?: string | null): IdCardTemplateConfig {
  if (id && isValidIdCardTemplateId(id)) {
    const match = ID_CARD_TEMPLATES.find((t) => t.id === id);
    if (match) return match;
  }
  return ID_CARD_TEMPLATES[0];
}

export function getPhotoBorderRadiusCss(shape: IdCardPhotoShape): string {
  if (shape === 'circle') return '9999px';
  if (shape === 'arch') return '9999px 9999px 8px 8px';
  return '7px';
}

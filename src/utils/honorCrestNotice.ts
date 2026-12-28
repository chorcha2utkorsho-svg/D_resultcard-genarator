import {
  CalculatedStudentResult,
  HonorCrestBasisMode,
  HonorCrestClassGroup,
  HonorCrestNoticePayload,
  HonorCrestRecipientEntry,
  HonorCrestTierKey,
  SchoolClass,
  Student,
  StudentFinalMeritSlip,
} from '../types';
import { toBengaliNumber, toBengaliOrdinal } from './bengali';
import { computeCombinedAnnualAnalyticsForClass } from './finalMeritSlip';
import { roundMarkClean } from './examRecordsMerge';

export const HONOR_CREST_BASIS_LABELS: Record<HonorCrestBasisMode, string> = {
  combined_3_terms: '৩টি পরীক্ষার সমন্বিত চূড়ান্ত মেধাক্রম (১ম + ২য় সাময়িক + বার্ষিক)',
  term_annual: 'বার্ষিক পরীক্ষার মেধাক্রম',
  term_2: '২য় সাময়িক পরীক্ষার মেধাক্রম',
  term_1: '১ম সাময়িক পরীক্ষার মেধাক্রম',
};

const PLAY_TO_5_IDS = new Set([
  'class_play',
  'class_nursery',
  'class_1',
  'class_2',
  'class_3',
  'class_4',
  'class_5',
]);

const SIX_TO_8_IDS = new Set(['class_6', 'class_7', 'class_8', 'class_9', 'class_10']);

export function resolveClassHonorCrestTier(cls: SchoolClass): {
  tier: HonorCrestTierKey;
  maxSlots: number;
} | null {
  if (PLAY_TO_5_IDS.has(cls.id)) {
    return { tier: 'play_to_5', maxSlots: 5 };
  }
  if (SIX_TO_8_IDS.has(cls.id)) {
    return { tier: 'six_to_eight', maxSlots: 3 };
  }
  const order = typeof cls.numericOrder === 'number' ? cls.numericOrder : Number.NaN;
  if (Number.isFinite(order)) {
    if (order >= 0 && order <= 5) {
      return { tier: 'play_to_5', maxSlots: 5 };
    }
    if (order >= 6 && order <= 10) {
      return { tier: 'six_to_eight', maxSlots: 3 };
    }
  }
  return null;
}

export function buildHonorCrestClassGroups(params: {
  classes: SchoolClass[];
  students: Student[];
  academicYear: string;
  basisMode: HonorCrestBasisMode;
  finalMeritSlips: Record<string, StudentFinalMeritSlip>;
  getCalculatedResultsForClass: (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ) => CalculatedStudentResult[];
}): HonorCrestClassGroup[] {
  const {
    classes,
    students,
    academicYear,
    basisMode,
    finalMeritSlips,
    getCalculatedResultsForClass,
  } = params;

  const sortedEligibleClasses = [...classes]
    .filter((cls) => resolveClassHonorCrestTier(cls) !== null)
    .sort((a, b) => (a.numericOrder ?? 99) - (b.numericOrder ?? 99));

  return sortedEligibleClasses.map((cls) => {
    const tierInfo = resolveClassHonorCrestTier(cls)!;
    let winners: HonorCrestRecipientEntry[] = [];
    let evaluatedCount = 0;
    let passedCount = 0;

    if (basisMode === 'combined_3_terms') {
      const combined = computeCombinedAnnualAnalyticsForClass({
        students,
        classId: cls.id,
        section: '',
        academicYear,
        classes,
        finalMeritSlips,
        getCalculatedResultsForClass,
      });
      evaluatedCount = combined.items.length;
      const passedItems = combined.items.filter((item) => item.isPassed);
      passedCount = passedItems.length;

      winners = passedItems.slice(0, tierInfo.maxSlots).map((item, idx) => {
        const awardRank = idx + 1;
        return {
          awardRank,
          awardRankBn: toBengaliOrdinal(awardRank),
          studentId: item.student.id,
          portalUserId: item.student.portalUserId || '',
          nameBn: item.student.nameBn,
          roll: Number(item.student.roll) || 0,
          section: item.student.section || '',
          obtainedTotal: roundMarkClean(item.grandTotalObtained),
          fullMarks: roundMarkClean(item.combinedFullMarks),
          percentage: item.percentage,
          gpa: item.gpa,
          overallGrade: item.overallGrade,
          meritPositionDisplay: item.meritPositionDisplay || toBengaliOrdinal(awardRank),
        };
      });
    } else {
      const examResults = getCalculatedResultsForClass(cls.id, '', basisMode, academicYear);
      const evaluated = examResults.filter((r) => r.hasAnyMarks);
      evaluatedCount = evaluated.length;

      const passedResults = evaluated
        .filter((r) => r.isPassed)
        .sort((a, b) => {
          const rankDiff = (a.meritPosition || 9999) - (b.meritPosition || 9999);
          if (rankDiff !== 0) return rankDiff;
          const markDiff = (b.grandTotalObtained || 0) - (a.grandTotalObtained || 0);
          if (Math.abs(markDiff) > 0.001) return markDiff;
          return (Number(a.student.roll) || 0) - (Number(b.student.roll) || 0);
        });
      passedCount = passedResults.length;

      winners = passedResults.slice(0, tierInfo.maxSlots).map((r, idx) => {
        const awardRank = idx + 1;
        const pct =
          r.totalFullMarks > 0
            ? Number(Math.min(100, Math.max(0, (r.grandTotalObtained / r.totalFullMarks) * 100)).toFixed(1))
            : 0;
        return {
          awardRank,
          awardRankBn: toBengaliOrdinal(awardRank),
          studentId: r.student.id,
          portalUserId: r.student.portalUserId || '',
          nameBn: r.student.nameBn,
          roll: Number(r.student.roll) || 0,
          section: r.student.section || '',
          obtainedTotal: roundMarkClean(r.grandTotalObtained),
          fullMarks: roundMarkClean(r.totalFullMarks),
          percentage: pct,
          gpa: r.gpa,
          overallGrade: r.overallGrade,
          meritPositionDisplay: r.meritPositionBn || toBengaliOrdinal(awardRank),
        };
      });
    }

    return {
      classId: cls.id,
      classNameBn: cls.nameBn,
      numericOrder: cls.numericOrder ?? 99,
      tier: tierInfo.tier,
      maxSlots: tierInfo.maxSlots,
      evaluatedCount,
      passedCount,
      winners,
    };
  });
}

export function buildDefaultHonorCrestNotice(params: {
  classes: SchoolClass[];
  students: Student[];
  academicYear: string;
  basisMode?: HonorCrestBasisMode;
  finalMeritSlips: Record<string, StudentFinalMeritSlip>;
  getCalculatedResultsForClass: (
    classId: string,
    section: string,
    examId: string,
    academicYear: string
  ) => CalculatedStudentResult[];
  publishedBy?: string;
}): HonorCrestNoticePayload {
  const basisMode = params.basisMode || 'combined_3_terms';
  const groups = buildHonorCrestClassGroups({
    classes: params.classes,
    students: params.students,
    academicYear: params.academicYear,
    basisMode,
    finalMeritSlips: params.finalMeritSlips,
    getCalculatedResultsForClass: params.getCalculatedResultsForClass,
  });
  const totalRecipients = groups.reduce((acc, g) => acc + g.winners.length, 0);

  return {
    id: `honor_crest_${params.academicYear || '2026'}`,
    isPublished: true,
    academicYear: params.academicYear || '২০২৬',
    basisMode,
    basisLabelBn: HONOR_CREST_BASIS_LABELS[basisMode],
    noticeTitleBn: `সম্মাননা ক্রেস্ট উপহার প্রাপক মেধাবী শিক্ষার্থীর চূড়ান্ত তালিকা — ${toBengaliNumber(params.academicYear || '২০২৬')}`,
    ceremonyDateNoteBn: 'পুরস্কার ও সম্মাননা ক্রেস্ট বিতরণ অনুষ্ঠান — বিদ্যালয় মিলনায়তন',
    noticeBodyBn:
      'বিদ্যালয়ের সম্মানিত অভিভাবক, শিক্ষক ও সকল শিক্ষার্থীর অবগতির জন্য জানানো যাচ্ছে যে, প্লে থেকে পঞ্চম শ্রেণি পর্যন্ত প্রতিটি শ্রেণিতে উত্তীর্ণ প্রথম ৫ জন এবং ষষ্ঠ থেকে দশম শ্রেণি পর্যন্ত প্রতিটি শ্রেণিতে উত্তীর্ণ প্রথম ৩ জন মেধাবী শিক্ষার্থীকে বিদ্যালয়ের পক্ষ থেকে বিশেষ “সম্মাননা ক্রেস্ট” উপহার প্রদান করা হবে।',
    totalRecipients,
    groups,
    publishedAt: new Date().toISOString(),
    publishedBy: params.publishedBy || 'প্রশাসন',
  };
}

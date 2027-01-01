import { MASTER_CLASS_ROUTINE, ROUTINE_PERIODS } from './masterClassRoutine';
import { TeacherLessonPlan } from '../types/teacherMastery';
import { getDhakaTodayIso } from '../utils/staffDesignations';

export type SubjectFamily =
  | 'bangla'
  | 'english'
  | 'math'
  | 'science'
  | 'bgs'
  | 'islam'
  | 'ict_agri'
  | 'gk_spoken'
  | 'coaching';

export type AgeTierKey = 'play_nursery' | 'grade_1_3' | 'grade_4_5' | 'grade_6_9';

export interface ReadyBookChapter {
  unitNo: number;
  titleBn: string;
  keyTopicsBn: string[];
  coreExampleBn: string;
}

export interface ReadyBookSpec {
  id: string;
  classId: string;
  classNameBn: string;
  subjectBn: string;
  bookTitleBn: string;
  subtitleBn: string;
  family: SubjectFamily;
  totalDays: number;
  chapters: ReadyBookChapter[];
}

export interface DailySprintLesson {
  dayNo: number;
  monthNo: 1 | 2 | 3;
  weekNo: number;
  dayInWeekBn: string;
  isCheckpoint: boolean;
  checkpointLabelBn?: string;
  unitNo: number;
  chapterTitleBn: string;
  lessonTopicBn: string;
  learningObjectiveBn: string;
  warmup5MinBn: string;
  core15MinBulletsBn: string[];
  boardKeyPointsBn: string;
  realLifeExampleBn: string;
  activity15MinTitleBn: string;
  activity15MinStepsBn: string[];
  clarityQuestionsBn: string[];
  assessment5MinBn: string;
  homeworkBn: string;
  materialsBn: string[];
}

export interface LifeReadinessSession {
  weekInMonth: 1 | 2 | 3 | 4;
  globalWeekNo: number;
  titleBn: string;
  core15MinBn: string;
  activity20MinBn: string;
  clarityQuestionsBn: string[];
  takeHomeChallengeBn: string;
}

export interface LifeReadinessMonthPlan {
  monthNo: number; // 4 to 12
  monthTitleBn: string;
  themeBn: string;
  focusIconName:
    | 'message'
    | 'wallet'
    | 'laptop'
    | 'heart'
    | 'users'
    | 'leaf'
    | 'shield'
    | 'sparkles'
    | 'trophy';
  accentClass: string;
  badgeClass: string;
  outcomeByTier: Record<AgeTierKey, string>;
  sessionsByTier: Record<AgeTierKey, LifeReadinessSession[]>;
}

export const CLASS_DAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার'] as const;

export const SPRINT_TOTAL_DAYS = 66;
export const SPRINT_MONTH_RANGES: Array<{ monthNo: 1 | 2 | 3; labelBn: string; startDay: number; endDay: number }> = [
  { monthNo: 1, labelBn: 'মাস ১ (দিন ১–২২)', startDay: 1, endDay: 22 },
  { monthNo: 2, labelBn: 'মাস ২ (দিন ২৩–৪৪)', startDay: 23, endDay: 44 },
  { monthNo: 3, labelBn: 'মাস ৩ (দিন ৪৫–৬৬)', startDay: 45, endDay: 66 },
];

export const AGE_TIER_META: Array<{ key: AgeTierKey; labelBn: string; classesBn: string }> = [
  { key: 'play_nursery', labelBn: 'প্লে – নার্সারী', classesBn: 'আনন্দময় অভ্যাস ও মৌলিক জীবনবোধ' },
  { key: 'grade_1_3', labelBn: '১ম – ৩য় শ্রেণি', classesBn: 'স্বনির্ভরতা, ভাষা ও নিরাপদ অভ্যাস' },
  { key: 'grade_4_5', labelBn: '৪র্থ – ৫ম শ্রেণি', classesBn: 'দলগত কাজ, সঞ্চয় ও প্রাথমিক নেতৃত্ব' },
  { key: 'grade_6_9', labelBn: '৬ষ্ঠ – ৯ম শ্রেণি', classesBn: 'ক্যারিয়ার প্রস্তুতি, ডিজিটাল দক্ষতা ও উদ্যোগ' },
];

export function resolveAgeTierForClass(classId: string): AgeTierKey {
  if (classId === 'play' || classId === 'nursery') return 'play_nursery';
  if (classId === 'class_1' || classId === 'class_2' || classId === 'class_3') return 'grade_1_3';
  if (classId === 'class_4' || classId === 'class_5') return 'grade_4_5';
  return 'grade_6_9';
}

export function normalizeRoutineSubjectKey(subjectBn: string): string {
  return (subjectBn || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[()]/g, '')
    .toLowerCase();
}

export function detectSubjectFamily(subjectBn: string): SubjectFamily {
  const s = (subjectBn || '').toLowerCase();
  if (s.includes('কোচিং')) return 'coaching';
  if (s.includes('ict') || s.includes('com') || s.includes('কৃষি') || s.includes('কম্পিউটার')) {
    return 'ict_agri';
  }
  if (s.includes('সাঃ জ্ঞান') || s.includes('স্পোকেন')) return 'gk_spoken';
  if (s.includes('বাংলাদেশ') || s.includes('বিশ্ব') || s.includes('সমাজ')) return 'bgs';
  if (s.includes('ইসলাম')) return 'islam';
  if (
    s.includes('বিজ্ঞান') ||
    s.includes('পদার্থ') ||
    s.includes('রসায়ন') ||
    s.includes('জীব')
  ) {
    return 'science';
  }
  if (s.includes('গণিত') || s.includes('বি. গণিত')) return 'math';
  if (s.includes('ইংরেজী') || s.includes('ইংরেজি') || s.includes('en.')) return 'english';
  return 'bangla';
}

function getCanonicalBookTitle(classId: string, subjectBn: string, family: SubjectFamily): string {
  const s = subjectBn.trim();
  if (classId === 'play') {
    if (family === 'bangla') return 'এসো বাংলা বর্ণ ও ছড়া শিখি (প্লে)';
    if (family === 'english') return 'My First ABC & Rhymes (Play)';
    return 'আনন্দে সংখ্যা ১–২০ ও আকার (প্লে)';
  }
  if (classId === 'nursery') {
    if (family === 'bangla') return 'বর্ণমালা, কারচিহ্ন ও সহজ শব্দ (নার্সারী)';
    if (family === 'english') return 'Phonics, Words & Rhymes (Nursery)';
    return 'মজায় গণিত ১–৫০ (নার্সারী)';
  }
  if (family === 'bangla') {
    if (s.includes('২য়')) {
      if (classId === 'class_6') return 'বাংলা ব্যাকরণ ও নির্মিতি (৬ষ্ঠ)';
      if (classId === 'class_7') return 'বাংলা ব্যাকরণ ও নির্মিতি (৭ম)';
      if (classId === 'class_8') return 'বাংলা ব্যাকরণ ও নির্মিতি (৮ম)';
      return 'বাংলা ভাষার ব্যাকরণ ও নির্মিতি (৯ম)';
    }
    if (classId === 'class_6') return 'চারুপাঠ ও আনন্দপাঠ (৬ষ্ঠ)';
    if (classId === 'class_7') return 'সপ্তবর্ণা ও আনন্দপাঠ (৭ম)';
    if (classId === 'class_8') return 'সাহিত্য কণিকা ও আনন্দপাঠ (৮ম)';
    if (classId === 'class_9') return 'বাংলা সাহিত্য ও জীববিজ্ঞান সমন্বিত গাইড (৯ম)';
    return `আমার বাংলা বই (${classId.replace('class_', '')}ম শ্রেণি)`;
  }
  if (family === 'english') {
    if (s.includes('2nd')) return `English Grammar & Composition (${classId.replace('class_', '')})`;
    return `English For Today (${classId.replace('class_', '')})`;
  }
  if (family === 'math') {
    if (s.includes('বি. গণিত')) return 'বিশেষ গণিত ও সমস্যা সমাধান';
    return 'প্রাথমিক ও সাধারণ গণিত পাঠ্যবই';
  }
  if (family === 'science') {
    if (s.includes('পদার্থ') || s.includes('রসায়ন')) return 'পদার্থবিজ্ঞান ও রসায়ন (মূল পাঠ্যবই)';
    if (s.includes('জীব')) return 'জীববিজ্ঞান (মূল পাঠ্যবই)';
    return 'বিজ্ঞান পাঠ্যবই ও ব্যবহারিক অনুশীলন';
  }
  if (family === 'bgs') return 'বাংলাদেশ ও বিশ্বপরিচয়';
  if (family === 'islam') {
    if (s.includes('En.')) return 'ইসলাম ও নৈতিক শিক্ষা + English 2nd';
    return 'ইসলাম ও নৈতিক শিক্ষা';
  }
  if (family === 'ict_agri') return 'কম্পিউটার, ICT ও কৃষি শিক্ষা সমন্বিত বই';
  if (family === 'gk_spoken') return 'সাধারণ জ্ঞান ও স্পোকেন ইংলিশ';
  return `${s} — দক্ষতা ও পুনরালোচনা গাইড`;
}

function getDefaultChaptersByFamily(
  classId: string,
  subjectBn: string,
  family: SubjectFamily
): ReadyBookChapter[] {
  const isPlayNursery = classId === 'play' || classId === 'nursery';
  const isLowerPrimary = classId === 'class_1' || classId === 'class_2' || classId === 'class_3';
  const isUpperPrimary = classId === 'class_4' || classId === 'class_5';

  if (family === 'bangla' && isPlayNursery) {
    return [
      { unitNo: 1, titleBn: 'স্বরবর্ণ পরিচিতি (অ–ঈ)', keyTopicsBn: ['অ, আ, ই, ঈ চেনা ও উচ্চারণ', 'ছবি দেখে বর্ণ মেলানো', 'বালু/বোর্ডে আঙুল দিয়ে লেখা', 'প্রিয় ছড়া আবৃত্তি'], coreExampleBn: 'অ-তে অজগর, আ-তে আম—ক্লাসের বাস্তব বস্তু দেখিয়ে চেনানো' },
      { unitNo: 2, titleBn: 'স্বরবর্ণ পরিচিতি (উ–ঔ)', keyTopicsBn: ['উ, ঊ, ঋ, এ, ঐ উচ্চারণ', 'ও, ঔ চেনা ও ছড়া', 'সঠিক স্ট্রোক অনুশীলন', 'মিলিয়ে বর্ণ বাছাই'], coreExampleBn: 'হাতের তালি ও গান দিয়ে প্রতিটি বর্ণের ধ্বনি অনুশীলন' },
      { unitNo: 3, titleBn: 'ব্যঞ্জনবর্ণ (ক–ঞ)', keyTopicsBn: ['ক–ঙ ধ্বনি ও ছবি', 'চ–ঞ উচ্চারণ ও লেখা', 'জোড়ায় বর্ণ কার্ড খেলা', 'রঙ করে বর্ণ শেখা'], coreExampleBn: 'ক-তে কলম, খ-তে খাতা—শিক্ষার্থীর ব্যাগ থেকে উদাহরণ' },
      { unitNo: 4, titleBn: 'ব্যঞ্জনবর্ণ (ট–ন)', keyTopicsBn: ['ট–ণ চেনা ও অনুশীলন', 'ত–ন ধ্বনি ও ছড়া', 'বর্ণ সাজিয়ে রেলগাড়ি তৈরি', 'সঠিক উচ্চারণ খেলা'], coreExampleBn: 'ট-তে টুপি, ত-তে তারা—চিত্রকার্ড ব্যবহার' },
      { unitNo: 5, titleBn: 'ব্যঞ্জনবর্ণ (প–শ)', keyTopicsBn: ['প–ম চেনা ও ছড়া', 'য–ল উচ্চারণ ও লেখা', 'ব, শ ছবি মিলানো', 'শ্রুতবর্ণ চেনা'], coreExampleBn: 'প-তে পাতা, ফ-তে ফুল—বিদ্যালয়ের বাগান থেকে পাতা দেখানো' },
      { unitNo: 6, titleBn: 'ব্যঞ্জনবর্ণ (ষ–ঁ) ও পুনরালোচনা', keyTopicsBn: ['ষ–ড় চেনা', 'য়–ঁ অনুশীলন', 'কারচিহ্নের মজার পরিচয়', 'ছড়া ও গল্প বলা উৎসব'], coreExampleBn: 'দুই অক্ষরের সহজ শব্দ (মা, বাবা, কল, জল) পড়া' },
    ];
  }

  if (family === 'english' && isPlayNursery) {
    return [
      { unitNo: 1, titleBn: 'Letters A–E & Phonics', keyTopicsBn: ['A, B, C sound & tracing', 'D, E sound & action words', 'Hello / Good Morning greeting', 'Rhyme: ABC Song'], coreExampleBn: 'Apple, Ball, Cat, Dog, Egg flashcard matching' },
      { unitNo: 2, titleBn: 'Letters F–J & Colors', keyTopicsBn: ['F–H sound & writing', 'I–J recognition', 'Red, Blue, Yellow colors', 'Show & Tell game'], coreExampleBn: 'Touching classroom items that match spoken colors' },
      { unitNo: 3, titleBn: 'Letters K–O & Numbers', keyTopicsBn: ['K–M sound & words', 'N–O recognition', 'Count 1–10 in English', 'Action rhyme clap'], coreExampleBn: 'Counting pencils and books aloud together' },
      { unitNo: 4, titleBn: 'Letters P–T & Body Parts', keyTopicsBn: ['P–R words & tracing', 'S–T phonics', 'Head, eyes, hands, nose', 'Simon Says game'], coreExampleBn: 'Pointing to body parts quickly on teacher cue' },
      { unitNo: 5, titleBn: 'Letters U–Z & Animals', keyTopicsBn: ['U–W recognition', 'X–Z tracing & sounds', 'Cow, Cat, Bird, Fish names', 'Sound imitation game'], coreExampleBn: 'Pairing animal pictures with letters' },
      { unitNo: 6, titleBn: 'Simple Words & Speaking', keyTopicsBn: ['3-letter CVC words (cat, bat)', 'Polite words (Please, Thank you)', 'Self-intro: My name is...', 'Mini Rhyme Festival'], coreExampleBn: 'Every child introduces themselves in 2 English sentences' },
    ];
  }

  if (family === 'math' && isPlayNursery) {
    return [
      { unitNo: 1, titleBn: 'সংখ্যা ১–৫ ও গণনা', keyTopicsBn: ['১ থেকে ৫ পর্যন্ত বস্তু গণনা', 'আঙুল দেখিয়ে সংখ্যা বলা', 'ডট মিলিয়ে লেখা', 'ছোট-বড় তুলনা'], coreExampleBn: '৫টি কাঠি বা পেনসিল টেবিলে গুনে ভাগ করা' },
      { unitNo: 2, titleBn: 'সংখ্যা ৬–১০ ও শূন্যের ধারণা', keyTopicsBn: ['৬ থেকে ১০ গণনা ও লেখা', 'শূন্য (০) মানে কিছু নেই', '১–১০ উল্টো গণনা', 'সংখ্যা ছড়া'], coreExampleBn: 'ঝুড়ি থেকে সব বল সরিয়ে ০ ধারণা দেখানো' },
      { unitNo: 3, titleBn: 'আকার ও রঙের খেলা', keyTopicsBn: ['গোল, চৌকো ও ত্রিভুজ', 'বড়-ছোট, লম্বা-খাটো', 'বেশি ও কম তুলনা', 'কাগজ কেটে আকার তৈরি'], coreExampleBn: 'শ্রেণিকক্ষে গোল ও চৌকো জিনিস খুঁজে বের করা' },
      { unitNo: 4, titleBn: 'সংখ্যা ১১–২০ ও জোড় মেলানো', keyTopicsBn: ['১১–১৫ চেনা ও লেখা', '১৬–২০ চেনা ও লেখা', 'ছবির সাথে সংখ্যা মিলানো', 'মিসিং সংখ্যা খেলা'], coreExampleBn: 'ব্লক বা বোতাম দিয়ে ২টি দল করে গণনা' },
      { unitNo: 5, titleBn: 'ছবি দেখে যোগ-বিয়োগের ধারণা', keyTopicsBn: ['আরও দিলে বাড়ে (যোগ)', 'সরিয়ে নিলে কমে (বিয়োগ)', 'এক অঙ্কের মজার গল্প', 'দলীয় গণনা খেলা'], coreExampleBn: '৩টি আমের সাথে ২টি আম দিলে কয়টি হয়' },
      { unitNo: 6, titleBn: 'সংখ্যা রিভিশন ও গণিত মেলা', keyTopicsBn: ['১–২০ (বা ১–৫০) ধারাবাহিকতা', 'দ্রুত সংখ্যা শনাক্তকরণ', 'আকার ও গণনা কুইজ', 'প্রশংসা ও স্টার উৎসব'], coreExampleBn: 'স্টিকার ও ফ্ল্যাশকার্ড দিয়ে মজার সংখ্যা দৌড়' },
    ];
  }

  switch (family) {
    case 'bangla': {
      const isSecondPaper = subjectBn.includes('২য়');
      if (isSecondPaper) {
        return [
          { unitNo: 1, titleBn: 'ভাষা, ব্যাকরণ ও ধ্বনিতত্ত্ব', keyTopicsBn: ['ভাষার রূপ ও উপাদান', 'স্বর ও ব্যঞ্জন ধ্বনি', 'উচ্চারণের নিয়ম', 'শুদ্ধ বানান অনুশীলন'], coreExampleBn: 'প্রতিদিনের কথোপকথনে চলিত ও প্রমিত ভাষার পার্থক্য' },
          { unitNo: 2, titleBn: 'শব্দ গঠন, সন্ধি ও উপসর্গ', keyTopicsBn: ['স্বর ও ব্যঞ্জন সন্ধি', 'তৎসম ও বাংলা উপসর্গ', 'সমার্থক ও বিপরীত শব্দ', 'এক কথায় প্রকাশ'], coreExampleBn: 'বিদ্যালয় = বিদ্যা + আলয়—এভাবে শব্দ ভেঙে বোঝানো' },
          { unitNo: 3, titleBn: 'পদ প্রকরণ, বচন ও ক্রিয়ার কাল', keyTopicsBn: ['বিশেষ্য, সর্বনাম ও বিশেষণ', 'অব্যয় ও ক্রিয়া পদ', 'বচন ও লিঙ্গ পরিবর্তন', 'কাল ও বাচ্য পরিচয়'], coreExampleBn: 'একটি বাক্য বোর্ডে লিখে প্রতিটি পদের নাম চিহ্নিত করা' },
          { unitNo: 4, titleBn: 'বাক্য গঠন ও বিরাম চিহ্ন', keyTopicsBn: ['সরল, জটিল ও যৌগিক বাক্য', 'দাঁড়ি, কমা ও প্রশ্নবোধক চিহ্ন', 'বাক্য শুদ্ধীকরণ', 'বাগধারা ও প্রবাদ'], coreExampleBn: 'বিরাম চিহ্ন বদলে দিলে বাক্যের অর্থ কীভাবে বদলায়' },
          { unitNo: 5, titleBn: 'পত্র, আবেদন ও অনুচ্ছেদ লিখন', keyTopicsBn: ['ব্যক্তিগত পত্রের কাঠামো', 'ছুটির আবেদনপত্র', 'সংবাদপত্র ও ভাবসম্প্রসারণ', 'নির্ধারিত অনুচ্ছেদ রচনা'], coreExampleBn: 'নিজের স্কুলে ছুটির আবেদনপত্র হাতে-কলমে লেখা' },
          { unitNo: 6, titleBn: 'সারাংশ, রচনা ও পূর্ণ রিভিশন', keyTopicsBn: ['সারাংশ ও সারমর্ম কৌশল', 'রচনা রূপরেখা তৈরি', 'বিগত প্রশ্নের সমাধান', 'ব্যাকরণ কুইজ ও সমাপ্তি'], coreExampleBn: '১ পাতার অনুচ্ছেদকে ৩টি মূল বাক্যে সংক্ষেপ করা' },
        ];
      }
      return [
        { unitNo: 1, titleBn: isLowerPrimary ? 'আমার পরিচয়, ছড়া ও শব্দার্থ' : 'প্রারম্ভিক গদ্য ও শব্দভান্ডার', keyTopicsBn: ['পাঠের মূলভাব ও সরব পঠন', 'নতুন শব্দ ও বাক্য তৈরি', 'যুক্তবর্ণ ভেঙে পড়া', 'প্রশ্নোত্তর অনুশীলন'], coreExampleBn: 'পাঠের চরিত্রের সাথে নিজের অভিজ্ঞতা মিলিয়ে বলা' },
        { unitNo: 2, titleBn: isLowerPrimary ? 'পরিবার, বন্ধুত্ব ও প্রকৃতির গল্প' : 'কবিতা ও আবৃত্তির সৌন্দর্য', keyTopicsBn: ['সঠিক ছন্দ ও সুরে পাঠ', 'কবির মূল বক্তব্য বিশ্লেষণ', 'বিপরীত ও সমার্থক শব্দ', 'সৃজনশীল প্রশ্নোত্তর'], coreExampleBn: 'বর্ষা বা শীতের সকালের একটি বাস্তব দৃশ্য বর্ণনা' },
        { unitNo: 3, titleBn: isLowerPrimary ? 'দেশপ্রেম ও মুক্তিযুদ্ধের গল্প' : 'গল্প, জীবনী ও মূল্যবোধ', keyTopicsBn: ['ঘটনার ধারাবাহিকতা', 'নৈতিক শিক্ষা চিহ্নিতকরণ', 'সংক্ষিপ্ত অনুচ্ছেদ লেখা', 'শুদ্ধ বানান চর্চা'], coreExampleBn: 'একজন আদর্শ মানুষের গল্প থেকে ৩টি ভালো গুণ লেখা' },
        { unitNo: 4, titleBn: 'ভাষা, ব্যাকরণ ও প্রমিত উচ্চারণ', keyTopicsBn: ['সঠিক যতিচিহ্ন ব্যবহার', 'পদ ও বাক্য পরিচয়', 'বিরাম চিহ্ন প্রয়োগ', 'হাতের লেখা উন্নয়ন'], coreExampleBn: 'জোড়ায় একে অপরের লেখা পড়ে বানান যাচাই' },
        { unitNo: 5, titleBn: 'সৃজনশীল লিখন ও পত্র/রচনা', keyTopicsBn: ['অনুচ্ছেদ রূপরেখা তৈরি', 'চিঠি বা অভিজ্ঞতা বর্ণনা', 'ভাবসম্প্রসারণ/গল্প তৈরি', 'উপস্থাপনা চর্চা'], coreExampleBn: '৩ মিনিটে “আমার প্রিয় দিন” নিয়ে ৫টি বাক্য বলা' },
        { unitNo: 6, titleBn: 'পুনরালোচনা, পঠন উৎসব ও বই সমাপ্তি', keyTopicsBn: ['গুরুত্বপূর্ণ গদ্য-পদ্য রিভিশন', 'বানান ও শব্দার্থ প্রতিযোগিতা', 'মডেল প্রশ্নের উত্তর লেখা', 'সম্পূর্ণ বই মূল্যায়ন'], coreExampleBn: 'শিক্ষার্থীদের দিয়ে মিনি গল্প বলার ও কুইজ উৎসব' },
      ];
    }

    case 'english': {
      const is2nd = subjectBn.toLowerCase().includes('2nd');
      if (is2nd) {
        return [
          { unitNo: 1, titleBn: 'Parts of Speech & Nouns', keyTopicsBn: ['Noun, Pronoun, Verb, Adjective', 'Countable vs Uncountable', 'Singular & Plural rules', 'Sentence identification'], coreExampleBn: 'Tagging every word in 3 classroom sentences' },
          { unitNo: 2, titleBn: 'Articles, Prepositions & Punctuation', keyTopicsBn: ['a, an, the usage', 'in, on, under, at, to', 'Capital letters & full stop', 'Gap-fill mastery'], coreExampleBn: 'Placing a pen in/on/under a book to act out prepositions' },
          { unitNo: 3, titleBn: 'Tense Foundations & Verbs', keyTopicsBn: ['Present Simple & Continuous', 'Past Simple & Future', 'Subject-Verb agreement', 'Negative & Question forms'], coreExampleBn: 'Daily routine timeline: Yesterday / Today / Tomorrow' },
          { unitNo: 4, titleBn: 'Voice, Narration & Transformation', keyTopicsBn: ['Assertive/Interrogative/Exclamatory', 'Active–Passive basics', 'Degree of Comparison', 'Right form of verbs'], coreExampleBn: 'Converting 5 daily commands into polite questions' },
          { unitNo: 5, titleBn: 'Composition: Paragraph & Email/Letter', keyTopicsBn: ['Topic sentence structure', 'Application & informal letter', 'Dialogue writing', 'Short essay outline'], coreExampleBn: 'Writing a 6-sentence paragraph using a 4-box planner' },
          { unitNo: 6, titleBn: 'Complete Grammar Review & Mock Drill', keyTopicsBn: ['Mixed error correction', 'Gap-fill & matching sprint', 'Speed writing practice', 'Full mastery check'], coreExampleBn: 'Pair quiz challenge: 10 rapid-fire grammar corrections' },
        ];
      }
      return [
        { unitNo: 1, titleBn: 'Greetings, Self & Everyday Dialogues', keyTopicsBn: ['Reading passage & key vocabulary', 'Pronunciation & stress', 'Pair greeting role-play', 'Comprehension Q&A'], coreExampleBn: 'Two students act out meeting a new friend at school' },
        { unitNo: 2, titleBn: 'Family, School & Healthy Habits', keyTopicsBn: ['Scanning main ideas', 'Action verbs & vocabulary', 'True/False & matching', 'Speaking in full sentences'], coreExampleBn: 'Sharing 3 morning healthy habits in English' },
        { unitNo: 3, titleBn: 'Nature, Travel & Bangladesh Stories', keyTopicsBn: ['Skimming for facts', 'Describing places & seasons', 'Short paragraph from text', 'Word-meaning game'], coreExampleBn: 'Describing a picture of rural Bangladesh in 4 sentences' },
        { unitNo: 4, titleBn: 'Stories, Morals & Communication', keyTopicsBn: ['Story sequence & characters', 'Inference questions', 'Dialogue completion', 'Expressive reading aloud'], coreExampleBn: 'Retelling the story ending in students’ own words' },
        { unitNo: 5, titleBn: 'Functional English & Writing Tasks', keyTopicsBn: ['Asking/giving directions', 'Writing short notes/letters', 'Describing charts or pictures', 'Peer editing checklist'], coreExampleBn: 'Guiding a classmate from the gate to the library' },
        { unitNo: 6, titleBn: 'Vocabulary Sprint & Full Book Review', keyTopicsBn: ['Key unseen reading practice', 'Top 40 vocabulary review', 'Speaking presentation day', 'Final comprehension check'], coreExampleBn: '60-second English showcase per group' },
      ];
    }

    case 'math':
      return [
        { unitNo: 1, titleBn: isLowerPrimary ? 'সংখ্যা ও স্থানীয় মান' : 'সংখ্যা পদ্ধতি ও মূল সূত্রাবলি', keyTopicsBn: ['সংখ্যার তুলনা ও ক্রম', 'স্থানীয় মান ও বিস্তার', 'মৌলিক নিয়ম ও ধারণা', 'দ্রুত হিসাবের কৌশল'], coreExampleBn: 'দোকানের বিল বা টাকা গুনে স্থানীয় মান বোঝানো' },
        { unitNo: 2, titleBn: isLowerPrimary ? 'যোগ ও বিয়োগের দক্ষতা' : 'পাটিগণিত / বীজগাণিতিক রাশি', keyTopicsBn: ['ধাপে ধাপে সমাধান কৌশল', 'হাতে রেখে হিসাব / সূত্র প্রয়োগ', 'কথার অঙ্ক বিশ্লেষণ', 'ভুল এড়ানোর চেকিং টিপস'], coreExampleBn: 'টিফিন খরচ ও বাকি টাকার বাস্তব সমস্যা সমাধান' },
        { unitNo: 3, titleBn: isLowerPrimary ? 'গুণ, নামতা ও ভাগ' : 'সমীকরণ, অনুপাত ও শতকরা', keyTopicsBn: ['গুণ/ভাগের মূল যুক্তি', 'বাস্তব সমীকরণ গঠন', 'শতকরা ও ঐকিক নিয়ম', 'গতি ও দূরত্ব ধারণা'], coreExampleBn: '৫ জন বন্ধুর মধ্যে ৬০টি কলম সমান ভাগ করার হিসাব' },
        { unitNo: 4, titleBn: 'ভগ্নাংশ, দশমিক ও পরিমাপ', keyTopicsBn: ['সমতুল ও যোগ-বিয়োগ ভগ্নাংশ', 'দৈর্ঘ্য, ওজন ও সময় পরিমাপ', 'দশমিকের গুণ-ভাগ', 'বাস্তব একক রূপান্তর'], coreExampleBn: 'কাগজ ভাঁজ করে ১/২, ১/৪ ও ৩/৪ অংশ দেখানো' },
        { unitNo: 5, titleBn: 'জ্যামিতি ও তথ্য-উপাত্ত', keyTopicsBn: ['রেখা, কোণ ও ত্রিভুজ/চতুর্ভুজ', 'পরিসীমা ও ক্ষেত্রফল', 'স্তম্ভ লেখচিত্র ও গড়', 'অঙ্কন অনুশীলন'], coreExampleBn: 'ক্লাসরুমের টেবিল বা বেঞ্চের দৈর্ঘ্য-প্রস্থ মেপে ক্ষেত্রফল' },
        { unitNo: 6, titleBn: 'কথার অঙ্ক, শর্টকাট ও পূর্ণ রিভিশন', keyTopicsBn: ['সৃজনশীল ও বহুনির্বাচনী ড্রিল', 'কঠিন অঙ্কের ধাপভিত্তিক সমাধান', 'টাইমড গণিত চ্যালেঞ্জ', 'সম্পূর্ণ বই মূল্যায়ন'], coreExampleBn: 'দলীয় গণিত রিলে: ৫টি অঙ্ক দ্রুত ও নির্ভুলভাবে সমাধান' },
      ];

    case 'science':
      return [
        { unitNo: 1, titleBn: 'জীবজগৎ, পরিবেশ ও পর্যবেক্ষণ', keyTopicsBn: ['জীব ও জড়ের বৈশিষ্ট্য', 'খাদ্যশৃঙ্খল ও পরিবেশের ভারসাম্য', 'উদ্ভিদ ও প্রাণীর অভিযোজন', 'পর্যবেক্ষণ নোট তৈরি'], coreExampleBn: 'বিদ্যালয় প্রাঙ্গণের একটি গাছের অংশ পর্যবেক্ষণ করা' },
        { unitNo: 2, titleBn: 'পদার্থ, অবস্থা ও রাসায়নিক ধারণা', keyTopicsBn: ['কঠিন, তরল ও বায়বীয় অবস্থা', 'তাপ ও অবস্থার পরিবর্তন', 'মিশ্রণ ও পৃথকীকরণ', 'পরমাণু/অণু ও প্রতীক'], coreExampleBn: 'বরফ-পানি-বাষ্পের বাস্তব উদাহরণ দিয়ে অণুর গতি বোঝানো' },
        { unitNo: 3, titleBn: 'শক্তি, গতি, বল ও বিদ্যুৎ', keyTopicsBn: ['বল, কাজ ও শক্তির রূপান্তর', 'আলো, শব্দ ও প্রতিফলন', 'সহজ বিদ্যুৎ বর্তনী ও নিরাপত্তা', 'দৈনন্দিন যন্ত্রের বিজ্ঞান'], coreExampleBn: 'একটি টর্চলাইট বা কলমের স্প্রিং দিয়ে শক্তি রূপান্তর' },
        { unitNo: 4, titleBn: 'মানবদেহ, পুষ্টি ও স্বাস্থ্যবিজ্ঞান', keyTopicsBn: ['খাদ্যের উপাদান ও সুষম খাদ্য', 'পরিপাক ও শ্বসনতন্ত্রের কাজ', 'রোগ প্রতিরোধ ও স্বাস্থ্যবিধি', 'বিশুদ্ধ পানির গুরুত্ব'], coreExampleBn: 'নিজের গতকালের খাবারের তালিকা দিয়ে সুষম খাদ্য যাচাই' },
        { unitNo: 5, titleBn: 'পৃথিবী, মহাকাশ ও প্রযুক্তি', keyTopicsBn: ['আবহাওয়া, জলবায়ু ও পানিচক্র', 'পৃথিবীর আহ্নিক ও বার্ষিক গতি', 'প্রাকৃতিক দুর্যোগ ও সতর্কতা', 'বিজ্ঞান ও প্রযুক্তির অবদান'], coreExampleBn: 'বলের ওপর আলো ফেলে দিন-রাত কীভাবে হয় তা দেখানো' },
        { unitNo: 6, titleBn: 'ব্যবহারিক প্রোজেক্ট ও পূর্ণ রিভিশন', keyTopicsBn: ['চিত্র অঙ্কন ও লেবেলিং', 'কারণ-ফলাফল বিশ্লেষণ', 'মিনি সায়েন্স ডেমো উপস্থাপনা', 'সম্পূর্ণ বই মাস্টারি চেক'], coreExampleBn: 'শিক্ষার্থীরা ১ মিনিটে একটি বৈজ্ঞানিক ঘটনার ব্যাখ্যা দেবে' },
      ];

    case 'bgs':
      return [
        { unitNo: 1, titleBn: 'আমাদের সমাজ, পরিবার ও সংস্কৃতি', keyTopicsBn: ['পরিবারের ভূমিকা ও সহযোগিতা', 'বাংলাদেশের ঐতিহ্য ও উৎসব', 'সহমর্মিতা ও সামাজিক মূল্যবোধ', 'এলাকার মানচিত্র ধারণা'], coreExampleBn: 'নিজের এলাকার ৩টি সামাজিক সম্পদ ও দায়িত্ব তালিকাভুক্ত করা' },
        { unitNo: 2, titleBn: 'বাংলাদেশের মুক্তিযুদ্ধ ও ইতিহাস', keyTopicsBn: ['ভাষা আন্দোলন ও গৌরবময় ইতিহাস', 'মুক্তিযুদ্ধের গুরুত্বপূর্ণ ধাপ', 'স্বাধীনতার নায়কদের অবদান', 'জাতীয় প্রতীক ও সম্মান'], coreExampleBn: 'টাইমলাইন কার্ড সাজিয়ে ১৯৫২ থেকে ১৯৭১ বর্ণনা' },
        { unitNo: 3, titleBn: 'ভূগোল, নদী, জলবায়ু ও জনসংখ্যা', keyTopicsBn: ['বাংলাদেশের মানচিত্র ও প্রধান নদী', 'ষড়ঋতু ও কৃষিজীবন', 'জলবায়ু পরিবর্তন ও দুর্যোগ', 'জনসংখ্যা ও মানবসম্পদ'], coreExampleBn: 'মানচিত্রে নিজের জেলা ও নিকটস্থ নদী চিহ্নিত করা' },
        { unitNo: 4, titleBn: 'রাষ্ট্র, অধিকার ও নাগরিক দায়িত্ব', keyTopicsBn: ['শিশু ও মানবাধিকার', 'আইন মান্য করা ও শৃঙ্খলা', 'স্থানীয় সরকার ও সেবা', 'সৎ ও সচেতন নাগরিকের গুণ'], coreExampleBn: 'শ্রেণিকক্ষের ৩টি ন্যায্য নিয়ম সবাই মিলে নির্ধারণ' },
        { unitNo: 5, titleBn: 'অর্থনীতি, কৃষি ও বিশ্ব সম্পর্ক', keyTopicsBn: ['কৃষি, শিল্প ও রেমিট্যান্স', 'সঞ্চয় ও অর্থনৈতিক সচেতনতা', 'বাংলাদেশ ও প্রতিবেশী দেশ', 'জাতিসংঘ ও বিশ্বশান্তি'], coreExampleBn: 'একটি দেশীয় পণ্যের কৃষক থেকে ক্রেতা পর্যন্ত যাত্রা' },
        { unitNo: 6, titleBn: 'মানচিত্র কুইজ ও পূর্ণ বই রিভিশন', keyTopicsBn: ['সৃজনশীল প্রশ্ন সমাধান', 'তথ্য-ছক ও মানচিত্র ড্রিল', 'দলীয় বিতর্ক ও মতামত', 'সম্পূর্ণ বই মূল্যায়ন'], coreExampleBn: 'কুইজ বোল: ইতিহাস, ভূগোল ও নাগরিক জ্ঞান' },
      ];

    case 'islam':
      return [
        { unitNo: 1, titleBn: 'আকাইদ ও ঈমানের মূল ভিত্তি', keyTopicsBn: ['তাওহীদ, রিসালাত ও আখিরাত', 'আসমানি কিতাব ও ফেরেশতা', 'সততা ও আমানতদারিতার শিক্ষা', 'দৈনন্দিন জীবনে ঈমানের প্রভাব'], coreExampleBn: 'ক্লাসে সত্য বলার একটি বাস্তব ঘটনা আলোচনা' },
        { unitNo: 2, titleBn: 'ইবাদত, পবিত্রতা ও নামাজ', keyTopicsBn: ['ওজু ও পবিত্রতার সঠিক নিয়ম', 'পাঁচ ওয়াক্ত সালাতের গুরুত্ব', 'রোজা, যাকাত ও হজের শিক্ষা', 'সময়ানুবর্তিতা ও শৃঙ্খলা'], coreExampleBn: 'ওজুর ফরজ ও সুন্নতগুলো ধারাবাহিকভাবে অভিনয় করে শেখানো' },
        { unitNo: 3, titleBn: 'আল-কুরআন, তাজবীদ ও নির্বাচিত সূরা', keyTopicsBn: ['বিশুদ্ধ উচ্চারণ ও মাখরাজ', 'ছোট সূরা ও অর্থসহ শিক্ষা', 'প্রয়োজনীয় দোয়া ও যিকির', 'কুরআনের নৈতিক নির্দেশনা'], coreExampleBn: 'সঠিক উচ্চারণে সূরা পড়ে অর্থটি নিজের ভাষায় বলা' },
        { unitNo: 4, titleBn: 'আখলাক ও সুন্দর চরিত্র গঠন', keyTopicsBn: ['মা-বাবা ও শিক্ষকের প্রতি সম্মান', 'সত্যবাদিতা, ক্ষমা ও ধৈর্য', 'অহংকার ও গিবত পরিহার', 'প্রতিবেশী ও সহপাঠীর হক'], coreExampleBn: 'একজন সহপাঠীকে সাহায্য করার আজকের ভালো কাজ ঠিক করা' },
        { unitNo: 5, titleBn: 'নবী-রাসূলগণের আদর্শ ও জীবনচরিত', keyTopicsBn: ['হযরত মুহাম্মদ (সা.)-এর শৈশব ও নবুওয়াত', 'ন্যায়বিচার ও দয়ার দৃষ্টান্ত', 'সাহাবিগণের ত্যাগ ও সততা', 'শিক্ষা ও কর্মে অনুপ্রেরণা'], coreExampleBn: 'হযরত (সা.)-এর একটি ঘটনা থেকে ৩টি নেতৃত্বের গুণ লেখা' },
        { unitNo: 6, titleBn: 'নৈতিক চর্চা ও পূর্ণ বই রিভিশন', keyTopicsBn: ['সূরা ও দোয়া মূল্যায়ন', 'আখলাক ভিত্তিক প্রশ্নোত্তর', 'মাসিক ভালো কাজের প্রতিফলন', 'সম্পূর্ণ বই সমাপ্তি'], coreExampleBn: '“আমার ভালো কাজের ডায়েরি” থেকে সবাই ১টি অভিজ্ঞতা বলবে' },
      ];

    case 'ict_agri':
      return [
        { unitNo: 1, titleBn: 'কম্পিউটার পরিচিতি ও ডিজিটাল যুগ', keyTopicsBn: ['ইনপুট, প্রসেস ও আউটপুট ধারণা', 'হার্ডওয়্যার ও সফটওয়্যারের পার্থক্য', 'স্মার্টফোন ও ল্যাপটপের সঠিক ব্যবহার', 'ডিজিটাল বাংলাদেশ ও ভবিষ্যৎ'], coreExampleBn: 'ক্লাসের স্মার্টফোন/বোর্ড দেখিয়ে CPU, মেমোরি ও স্ক্রিন বোঝানো' },
        { unitNo: 2, titleBn: 'টাইপিং, ওয়ার্ড প্রসেসিং ও প্রেজেন্টেশন', keyTopicsBn: ['বাংলা ও ইংরেজি কীবোর্ড কৌশল', 'ডকুমেন্ট ফরম্যাটিং ও টেবিল', 'সহজ স্লাইড ও পোস্টার ডিজাইন', 'ফাইল সেভ ও ফোল্ডার ব্যবস্থাপনা'], coreExampleBn: 'হাতে-কলমে একটি ১ পাতার নোটিশ ডিজাইন রূপরেখা তৈরি' },
        { unitNo: 3, titleBn: 'ইন্টারনেট, ইমেইল ও সাইবার নিরাপত্তা', keyTopicsBn: ['নিরাপদ সার্চ ও তথ্য যাচাই', 'শক্তিশালী পাসওয়ার্ড ও প্রাইভেসি', 'গুজব ও ফিশিং থেকে সুরক্ষা', 'ইমেইল ও অনলাইন শিষ্টাচার'], coreExampleBn: 'ভুয়া ও আসল লিঙ্ক/পাসওয়ার্ড তুলনা করে নিরাপত্তা পরীক্ষা' },
        { unitNo: 4, titleBn: 'কৃষি শিক্ষা: মাটি, বীজ ও ফসল', keyTopicsBn: ['মাটির ধরন ও উর্বরতা রক্ষা', 'উন্নত বীজ বাছাই ও বপন', 'মৌসুমি সবজি ও ছাদ/আঙ্গিনা বাগান', 'জৈব সার ও পরিবেশবান্ধব কৃষি'], coreExampleBn: 'একটি টবে বা বোতলে বীজ অঙ্কুরোদগমের প্রজেক্ট শুরু' },
        { unitNo: 5, titleBn: 'স্মার্ট কৃষি, প্রাণিসম্পদ ও সমস্যা সমাধান', keyTopicsBn: ['হাঁস-মুরগি ও মাছ চাষের প্রাথমিক ধারণা', 'রোগবালাই দমন ও পুষ্টি ব্যবস্থাপনা', 'প্রযুক্তির সাহায্যে আধুনিক কৃষি', 'প্রাথমিক কোডিং/লজিক ধাপ'], coreExampleBn: 'একটি সাধারণ কাজকে ধাপে ধাপে অ্যালগরিদম আকারে লেখা' },
        { unitNo: 6, titleBn: 'মিনি ল্যাব প্রজেক্ট ও পূর্ণ রিভিশন', keyTopicsBn: ['ডিজিটাল প্রেজেন্টেশন / পোস্টার', 'সবুজ স্কুল বাগান পরিকল্পনা', 'ICT ও কৃষি সমন্বিত কুইজ', 'সম্পূর্ণ বই মূল্যায়ন'], coreExampleBn: 'দলীয়ভাবে “আমার স্মার্ট গ্রাম” পরিকল্পনা উপস্থাপন' },
      ];

    case 'gk_spoken':
      return [
        { unitNo: 1, titleBn: 'বাংলাদেশ পরিচিতি ও স্মার্ট গ্রিটিংস', keyTopicsBn: ['জাতীয় প্রতীক, ফুল, ফল, পাখি', 'Greetings & self-introduction', 'Polite expressions daily', 'Confidence & eye contact'], coreExampleBn: 'Paired greeting circle: Good morning, how are you?' },
        { unitNo: 2, titleBn: 'পরিবার, স্কুল ও দৈনন্দিন কথা', keyTopicsBn: ['আমার জেলা, বিভাগ ও রাজধানী', 'Asking permission in class', 'Talking about family & hobby', '10 magic everyday words'], coreExampleBn: '“May I come in?” and “Please help me” mini-skit' },
        { unitNo: 3, titleBn: 'বিশ্ব পরিচিতি ও সময়/দিক বলা', keyTopicsBn: ['মহাদেশ, মহাসাগর ও প্রতিবেশী দেশ', 'Telling time & days of week', 'Colors, numbers & directions', 'Listening & response game'], coreExampleBn: 'Clock-face rapid Q&A: What time do you wake up?' },
        { unitNo: 4, titleBn: 'বিজ্ঞান, প্রযুক্তি ও বাজারে কথোপকথন', keyTopicsBn: ['দৈনন্দিন আবিষ্কার ও উদ্ভাবক', 'Shopping & restaurant role-play', 'Describing weather & seasons', 'Short storytelling'], coreExampleBn: 'Act out buying 3 items with polite pricing questions' },
        { unitNo: 5, titleBn: 'স্বাস্থ্য, পরিবেশ ও মতামত প্রকাশ', keyTopicsBn: ['ভালো অভ্যাস ও পরিচ্ছন্নতা তথ্য', 'I like / I think / Because...', 'Picture description speaking', 'Current affairs basics'], coreExampleBn: '1-minute Show & Tell with any classroom object' },
        { unitNo: 6, titleBn: 'কুইজ উৎসব ও স্পোকেন শোকেস', keyTopicsBn: ['Rapid-fire GK championship', 'Spoken role-play finals', 'Pronunciation confidence check', 'Full completion celebration'], coreExampleBn: 'Each learner speaks 5 confident English sentences aloud' },
      ];

    case 'coaching':
    default:
      return [
        { unitNo: 1, titleBn: 'ভিত্তি মজবুত ও দুর্বলতা নির্ণয়', keyTopicsBn: ['মৌলিক ধারণা যাচাই কুইজ', 'বানান, সূত্র ও নিয়ম ঝালাই', 'সাধারণ ভুল চিহ্নিতকরণ', 'দ্রুত সংশোধন কৌশল'], coreExampleBn: 'গত সপ্তাহের সবচেয়ে কঠিন ৩টি প্রশ্ন একসাথে সমাধান' },
        { unitNo: 2, titleBn: 'ধাপে ধাপে সমস্যা সমাধান ড্রিল', keyTopicsBn: ['সহজ থেকে মাঝারি অনুশীলন', 'জোড়ায় একে অপরকে শেখানো', 'সময় ধরে লেখা অনুশীলন', 'নিখুঁত উপস্থাপনা'], coreExampleBn: 'Peer teaching: একজন শিক্ষার্থী বোর্ডে সমাধান বুঝিয়ে দেবে' },
        { unitNo: 3, titleBn: 'সৃজনশীল ও যুক্তিমূলক অনুশীলন', keyTopicsBn: ['কেন এবং কীভাবে প্রশ্ন চর্চা', 'মূল পয়েন্ট ধরে উত্তর লেখা', 'বহুনির্বাচনী দ্রুত সমাধান', 'মডেল উত্তর তুলনা'], coreExampleBn: '৩টি প্রশ্নের মধ্যে মূল কীওয়ার্ড খুঁজে উত্তর কাঠামো তৈরি' },
        { unitNo: 4, titleBn: 'পিছিয়ে পড়া শিক্ষার্থীদের নিবিড় সহায়তা', keyTopicsBn: ['ব্যক্তিগত ফোকাস ক্লিনিক', 'ভিজ্যুয়াল/ছোট ধাপে পুনরাবৃত্তি', 'আত্মবিশ্বাস বৃদ্ধির সহজ চ্যালেঞ্জ', 'বাড়ির কাজের ফলোআপ'], coreExampleBn: 'ছোট গ্রুপে ২টি করে নিশ্চিত সমাধান করানো' },
        { unitNo: 5, titleBn: 'মডেল টেস্ট ও সময় ব্যবস্থাপনা', keyTopicsBn: ['২০ মিনিটের মিনি টেস্ট', 'তাৎক্ষণিক খাতা বিনিময় মূল্যায়ন', 'ভুল সংশোধন লগ তৈরি', 'পরীক্ষার ভয় দূর করা'], coreExampleBn: 'সময় ভাগ করে (ক-খ-গ অংশ) উত্তর লেখার কৌশল' },
        { unitNo: 6, titleBn: 'পূর্ণ প্রস্তুতি ও আত্মবিশ্বাস উৎসব', keyTopicsBn: ['সবচেয়ে গুরুত্বপূর্ণ টপিক রিভিশন', 'দ্রুত ফ্ল্যাশ-রিভিউ', 'অগ্রগতি পর্যালোচনা', 'সফল সমাপ্তি ও প্রশংসা'], coreExampleBn: 'প্রত্যেক শিক্ষার্থীর সবচেয়ে বড় উন্নতি উদযাপন' },
      ];
  }
}

export function getAllReadyBooksFromRoutine(): ReadyBookSpec[] {
  const books: ReadyBookSpec[] = [];
  for (const row of MASTER_CLASS_ROUTINE) {
    const seenKeys = new Set<string>();
    for (const period of ROUTINE_PERIODS) {
      if (period.isBreak || period.isAssembly) continue;
      const cell = row.slots[period.periodNo];
      if (!cell || !cell.subjectBn) continue;
      const cleanSub = cell.subjectBn.trim();
      const key = normalizeRoutineSubjectKey(cleanSub);
      if (!key || seenKeys.has(key)) continue;
      seenKeys.add(key);

      const family = detectSubjectFamily(cleanSub);
      const bookTitleBn = getCanonicalBookTitle(row.classId, cleanSub, family);
      const chapters = getDefaultChaptersByFamily(row.classId, cleanSub, family);
      books.push({
        id: `${row.classId}__${key.replace(/[^a-z0-9\u0980-\u09FF]+/g, '_')}`,
        classId: row.classId,
        classNameBn: row.classNameBn,
        subjectBn: cleanSub,
        bookTitleBn,
        subtitleBn: `${row.classNameBn} শ্রেণি · প্রথম ৩ মাসের ৬৬ দিনে সম্পূর্ণ বই সম্পন্ন করার রেডি সেশন প্ল্যান`,
        family,
        totalDays: SPRINT_TOTAL_DAYS,
        chapters,
      });
    }
  }
  return books;
}

const ALL_READY_BOOKS_CACHE: ReadyBookSpec[] = getAllReadyBooksFromRoutine();

export function getReadyBooksForClass(classId: string): ReadyBookSpec[] {
  return ALL_READY_BOOKS_CACHE.filter((b) => b.classId === classId);
}

export function findReadyBook(classId: string, subjectBn?: string): ReadyBookSpec | null {
  const classBooks = getReadyBooksForClass(classId);
  if (classBooks.length === 0) return ALL_READY_BOOKS_CACHE[0] || null;
  if (!subjectBn) return classBooks[0];
  const targetKey = normalizeRoutineSubjectKey(subjectBn);
  const exact = classBooks.find((b) => normalizeRoutineSubjectKey(b.subjectBn) === targetKey);
  if (exact) return exact;
  const fuzzy = classBooks.find(
    (b) =>
      normalizeRoutineSubjectKey(b.subjectBn).includes(targetKey) ||
      targetKey.includes(normalizeRoutineSubjectKey(b.subjectBn))
  );
  return fuzzy || classBooks[0];
}

function buildActivityForFamily(
  family: SubjectFamily,
  topicBn: string,
  dayNo: number,
  isCheckpoint: boolean
): {
  titleBn: string;
  stepsBn: string[];
  clarityQuestionsBn: string[];
  materialsBn: string[];
  assessmentBn: string;
  homeworkBn: string;
} {
  if (isCheckpoint) {
    return {
      titleBn:
        dayNo === 66
          ? 'গ্র্যান্ড মাস্টারি কুইজ ও বই সমাপ্তি উৎসব'
          : 'মাইলস্টোন রিভিশন ও দলীয় ক্লিয়ারিটি চ্যালেঞ্জ',
      stepsBn: [
        'ক্লাসকে ৩–৪টি সমান দলে ভাগ করে প্রতিটি দলকে ১টি করে রিভিউ কার্ড দিন।',
        'গত ধাপের মূল পয়েন্টগুলো নিয়ে প্রতিটি দল ২ মিনিটে বোর্ডে বা মুখে উপস্থাপন করবে।',
        'শিক্ষক যেখানে অস্পষ্টতা দেখবেন সেখানে ৩ মিনিটে দ্রুত উদাহরণ দিয়ে পরিষ্কার করে দেবেন।',
      ],
      clarityQuestionsBn: [
        'এই অংশের কোন বিষয়টি তোমার কাছে সবচেয়ে সহজ মনে হয়েছে এবং কেন?',
        'কোন জায়গাটি আরেকবার ঝালাই করলে ১০০% আত্মবিশ্বাস আসবে?',
        'একজন বন্ধুকে ১ মিনিটে এই অধ্যায়টি কীভাবে বোঝাবে?',
      ],
      materialsBn: ['পাঠ্যবই', 'কুইজ কার্ড', 'হোয়াইটবোর্ড ও মার্কার', 'স্টার স্টিকার'],
      assessmentBn: '৫টি দ্রুত প্রশ্নের মৌখিক/লিখিত এক্সিট টিকিট নিন এবং দুর্বল শিক্ষার্থীদের নাম নোট করুন।',
      homeworkBn: 'পুরো অংশের সবচেয়ে গুরুত্বপূর্ণ ৩টি পয়েন্ট নিজের ভাষায় ১ পাতায় সারাংশ লিখে আনবে।',
    };
  }

  switch (family) {
    case 'math':
      return {
        titleBn: '“দেখাও–বুঝাও–সমাধান করো” গণিত ল্যাব অ্যাক্টিভিটি',
        stepsBn: [
          `বোর্ডে “${topicBn}” এর ১টি সহজ বাস্তব সমস্যা লিখে জোড়ায় (Pair Work) সমাধান করতে দিন (৫ মি.)।`,
          '২–৩ জোড়াকে বোর্ডে এসে কেবল উত্তর নয়—কেন এই ধাপটি করেছে তা ব্যাখ্যা করতে বলুন (৬ মি.)।',
          'একটি একটু ভিন্ন চ্যালেঞ্জ অঙ্ক দিয়ে সবাইকে স্বাধীনভাবে যাচাই ও খাতা বিনিময় করতে দিন (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'অঙ্কটির কোন তথ্যটি না থাকলে উত্তর বের করা যেত না?',
          'ভুল হলে কোন ধাপে আমরা তা ধরতে পারি?',
          'একই নিয়ম দিয়ে বাজার বা বাসার একটি উদাহরণ দাও।',
        ],
        materialsBn: ['পাঠ্যবই', 'হোয়াইটবোর্ড ও মার্কার', 'গণনা কাঠি/কাগজ স্ট্রিপ', 'অনুশীলন খাতা'],
        assessmentBn: 'শেষ ৫ মিনিটে ২টি দ্রুত অঙ্ক দিয়ে হাত উঁচিয়ে বা স্লেট/খাতায় তাৎক্ষণিক উত্তর যাচাই করুন।',
        homeworkBn: `“${topicBn}” থেকে নিজ পছন্দের ৩টি অঙ্ক সমাধান করে একটি নিজস্ব কথার অঙ্ক বানিয়ে আনবে।`,
      };
    case 'english':
      return {
        titleBn: 'রোল-প্লে, পেয়ার স্পিকিং ও ভোকাবুলারি ম্যাচিং',
        stepsBn: [
          `আজকের পাঠ “${topicBn}” থেকে ৫টি মূল শব্দ কার্ড বা বোর্ডে লিখে একসাথে উচ্চারণ ও অ্যাকশন করুন (৪ মি.)।`,
          'পাশের বন্ধুর সাথে জোড়ায় (Think–Pair–Speak) ২টি সহজ প্রশ্ন–উত্তর বা সংলাপ অভিনয় করতে দিন (৭ মি.)।',
          '৩ জোড়াকে সামনে ডেকে আত্মবিশ্বাসের সাথে উপস্থাপন ও ক্লাসের করতালি দিন (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'Which 2 new words can you use at home today?',
          'বাক্যের মূল অর্থটি বাংলায় এক লাইনে কী বোঝাচ্ছে?',
          'একই বাক্যটি নিজের নাম বা বন্ধুর নাম দিয়ে কীভাবে বলবে?',
        ],
        materialsBn: ['English Book', 'Word Flashcards', 'Whiteboard & Marker'],
        assessmentBn: '৩ জন শিক্ষার্থীকে ২টি করে নতুন শব্দের অর্থ ও ১টি নিজের তৈরি বাক্য বলতে বলুন।',
        homeworkBn: `আজকের ৫টি নতুন শব্দ দিয়ে ৩টি ছোট ইংরেজি বাক্য খাতায় লিখে জোরে পড়বে।`,
      };
    case 'science':
      return {
        titleBn: 'পর্যবেক্ষণ, মিনি-ডেমো ও “কেন ঘটলো?” অনুসন্ধান',
        stepsBn: [
          `“${topicBn}” এর সাথে মিলিয়ে হাতের কাছের বাস্তব বস্তু বা ছবি দেখিয়ে শিক্ষার্থীদের অনুমান জানতে চান (৪ মি.)।`,
          'দলীয়ভাবে (৪ জন করে) একটি মিনি পর্যবেক্ষণ/চিত্র লেবেলিং ও কারণ–ফলাফল ছক তৈরি করতে দিন (৭ মি.)।',
          'প্রতিটি দল থেকে ১ জন তাদের সিদ্ধান্ত উপস্থাপন করবে ও শিক্ষক বৈজ্ঞানিক ব্যাখ্যা জুড়ে দেবেন (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'এই ঘটনাটি যদি উল্টোভাবে ঘটত তবে ফলাফল কী হতো?',
          'তোমার বাসা বা চারপাশে এই নিয়মটি কোথায় দেখতে পাও?',
          'চিত্রের কোন অংশটি সবচেয়ে গুরুত্বপূর্ণ কাজ করে?',
        ],
        materialsBn: ['বিজ্ঞান বই', 'বাস্তব নমুনা/চিত্রকার্ড', 'চার্ট পেপার ও রঙ পেনসিল'],
        assessmentBn: '১টি “কারণ লেখো” ও ২টি সংক্ষিপ্ত সত্য/মিথ্যা প্রশ্ন দিয়ে ক্লিয়ারিটি নিশ্চিত করুন।',
        homeworkBn: `বাসার চারপাশ থেকে “${topicBn}” সংক্রান্ত ২টি বাস্তব উদাহরণ খাতায় এঁকে বা লিখে আনবে।`,
      };
    case 'ict_agri':
      return {
        titleBn: 'হাতে-কলমে মিনি প্রজেক্ট ও ডিজিটাল/সবুজ চ্যালেঞ্জ',
        stepsBn: [
          `“${topicBn}” বিষয়টির প্রতিটি ধাপকে ছোট ছোট ১-২-৩ কার্ড/বক্সে সাজিয়ে দেখান (৪ মি.)।`,
          'দলীয়ভাবে একটি খসড়া ডিজাইন/পোস্টার অথবা কৃষি পরিচর্যা পরিকল্পনা তৈরি করতে দিন (৭ মি.)।',
          'অন্য দলের কাজ দেখে ১টি প্রশংসা ও ১টি উন্নয়নের পরামর্শ দিতে বলুন (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'এই কাজটি ধাপে ধাপে না করলে কী সমস্যা হতে পারে?',
          'সুরক্ষা বা পরিবেশ রক্ষার জন্য কোন সতর্কতা সবচেয়ে জরুরি?',
          'নিজের পরিবারে এই জ্ঞানটি আজ কীভাবে কাজে লাগাবে?',
        ],
        materialsBn: ['ICT/কৃষি বই', 'স্মার্টফোন/ডিভাইস ডেমো', 'খাতা ও রঙ কলম', 'বীজ/পাতা নমুনা'],
        assessmentBn: '৩-ধাপের প্র্যাকটিক্যাল চেকলিস্টে শিক্ষার্থীর বোঝার মান যাচাই করুন।',
        homeworkBn: `আজকের শেখা বিষয়টি নিয়ে একটি ছোট বাস্তব পর্যবেক্ষণ নোট বা ৫ লাইনের পরিকল্পনা আনবে।`,
      };
    case 'islam':
      return {
        titleBn: 'গল্প-শিক্ষা, শুদ্ধ উচ্চারণ ও ভালো কাজের অঙ্গীকার',
        stepsBn: [
          `“${topicBn}” বিষয়ে সমস্বরে ও এককভাবে শুদ্ধ উচ্চারণ বা মূল শিক্ষা অনুশীলন করুন (৫ মি.)।`,
          'ছোট দলে একটি বাস্তব পরিস্থিতি (“তুমি হলে কী করতে?”) দিয়ে নৈতিক সমাধান ভাবতে বলুন (৬ মি.)।',
          'প্রত্যেকে আজকের জন্য ১টি ছোট ভালো কাজের অঙ্গীকার মনে মনে বা খাতায় লিখবে (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'এই পাঠ থেকে আমরা কোন সুন্দর গুণটি অর্জন করতে পারি?',
          'বাসায় বা খেলার মাঠে এই শিক্ষাটি কীভাবে মেনে চলব?',
          'দোয়া বা শিক্ষার মূল অর্থটি নিজের ভাষায় বলো।',
        ],
        materialsBn: ['পাঠ্যবই', 'উচ্চারণ চার্ট/বোর্ড', 'ভালো কাজের চেকলিস্ট'],
        assessmentBn: '২টি নৈতিক প্রশ্ন ও ১টি উচ্চারণ/অর্থ যাচাই করে উৎসাহ দিন।',
        homeworkBn: `আজকের শেখা ভালো কাজটি বাসায় অনুশীলন করে মা-বাবাকে ১ লাইনে শোনাবে।`,
      };
    case 'bgs':
      return {
        titleBn: 'মানচিত্র/টাইমলাইন অ্যাক্টিভিটি ও নাগরিক মতামত',
        stepsBn: [
          `“${topicBn}” এর মূল ঘটনা বা স্থানটি বোর্ডের মানচিত্র/টাইমলাইনে চিহ্নিত করুন (৪ মি.)।`,
          'দলীয়ভাবে “অতীত বনাম বর্তমান” অথবা “সমস্যা ও আমাদের করণীয়” ছক পূরণ করতে দিন (৭ মি.)।',
          'প্রতিটি দল থেকে ১ জন তাদের সেরা সমাধানটি ঘোষণা করবে (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'এই ঘটনাটি আমাদের বর্তমান জীবনকে কীভাবে প্রভাবিত করেছে?',
          'একজন সচেতন শিক্ষার্থী হিসেবে এখানে আমাদের দায়িত্ব কী?',
          'মানচিত্র/ছকের কোন তথ্যটি তোমার সবচেয়ে মনে থাকবে?',
        ],
        materialsBn: ['বাংলাদেশ ও বিশ্বপরিচয় বই', 'মানচিত্র/টাইমলাইন চার্ট', 'মার্কার'],
        assessmentBn: '৩টি সংক্ষিপ্ত কুইজ প্রশ্নে শ্রেণির গড় বোঝার হার যাচাই করুন।',
        homeworkBn: `বাসায় বড়দের কাছ থেকে “${topicBn}” নিয়ে ১টি অজানা তথ্য জেনে খাতায় লিখে আনবে।`,
      };
    case 'gk_spoken':
      return {
        titleBn: 'স্পোকেন সার্কেল ও র‍্যাপিড-ফায়ার কুইজ',
        stepsBn: [
          'বৃত্তাকারে বা বেঞ্চ অনুযায়ী সবাইকে ১টি করে সহজ বাক্য মুখে বলার ওয়ার্মআপ দিন (৪ মি.)।',
          `“${topicBn}” নিয়ে জোড়ায় প্রশ্ন-উত্তর ইন্টারভিউ ও দ্রুত কুইজ খেলা করান (৮ মি.)।`,
          'সবচেয়ে আত্মবিশ্বাসী ৩ জনকে অভিনন্দন জানিয়ে সবার জন্য পজিটিভ ফিডব্যাক দিন (৩ মি.)।',
        ],
        clarityQuestionsBn: [
          'আজকের কোন প্রশ্নটি সবার আগে মাথায় থাকবে?',
          'একটি বাক্য জোরে ও স্পষ্ট করে বলতে কেমন লাগল?',
          'কাল বাসায় কাকে এই ইংরেজি বাক্যটি বলবে?',
        ],
        materialsBn: ['ফ্ল্যাশকার্ড', 'কুইজ প্রশ্ন তালিকা', 'স্টার স্টিকার'],
        assessmentBn: 'সবাইকে এক সাথে ১টি করে মূল তথ্য/বাক্য বলিয়ে সমাপ্ত করুন।',
        homeworkBn: 'বাসার একজন সদস্যের সাথে আজকের ২টি স্পোকেন বাক্য অনুশীলন করবে।',
      };
    case 'coaching':
      return {
        titleBn: 'পিয়ার-টিচিং ক্লিনিক ও টাইমড মাস্টারি ড্রিল',
        stepsBn: [
          `“${topicBn}” এর সবচেয়ে সাধারণ ভুলগুলো বোর্ডে লিখে সবাইকে চিহ্নিত করতে বলুন (৪ মি.)।`,
          'যারা ভালো বোঝে তারা দুর্বল সহপাঠীর পাশে বসে ২টি প্রশ্ন একসাথে সমাধান করবে (৭ মি.)।',
          '৪ মিনিটের একটি মিনি-চ্যালেঞ্জ নিয়ে তাৎক্ষণিক সংশোধন সম্পন্ন করুন (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'আগে কোথায় ভুল হচ্ছিল এবং এখন কীভাবে ঠিক হচ্ছে?',
          'এখন কি একা এই প্রশ্নটির উত্তর দিতে পারবে?',
          'পরীক্ষায় এই প্রশ্ন এলে কোন কীওয়ার্ডটি মনে রাখবে?',
        ],
        materialsBn: ['প্রশ্নপত্র/অনুশীলন শীট', 'লাল-নীল কলম', 'সংশোধন নোটবুক'],
        assessmentBn: 'প্রত্যেকের খাতায় তাৎক্ষণিক টিক/সংশোধন চিহ্ন দিন।',
        homeworkBn: 'যে ভুলটি আজ ঠিক হয়েছে সেটি আর না হওয়ার জন্য ২টি অনুরূপ প্রশ্ন অনুশীলন করবে।',
      };
    case 'bangla':
    default:
      return {
        titleBn: 'সরব পঠন, শব্দ-খেলা ও নিজের ভাষায় গল্প বলা',
        stepsBn: [
          `“${topicBn}” থেকে মূল অংশটি ভাব ও ছন্দসহ সরব পঠন ও যুক্তবর্ণ ভেঙে দেখান (৫ মি.)।`,
          'জোড়ায় নতুন ৩টি শব্দ দিয়ে অর্থপূর্ণ বাক্য তৈরি ও মূলভাবটি ২ লাইনে আলোচনা করতে দিন (৬ মি.)।',
          '২–৩ জনকে নিজের ভাষায় পাঠের ঘটনা বা অনুভূতি শ্রেণির সামনে বলতে দিন (৪ মি.)।',
        ],
        clarityQuestionsBn: [
          'আজকের পাঠের সবচেয়ে প্রিয় লাইন বা চরিত্রটি কোনটি এবং কেন?',
          'এই পাঠটি পড়ে আমরা কোন নতুন শিক্ষা পেলাম?',
          'একটি নতুন শব্দ দিয়ে নিজের জীবনের একটি বাক্য বানাও।',
        ],
        materialsBn: ['পাঠ্যবই', 'শব্দ কার্ড', 'হোয়াইটবোর্ড ও মার্কার'],
        assessmentBn: '২টি শব্দার্থ, ১টি যুক্তবর্ণ ও ১টি মূলভাব প্রশ্ন করে দ্রুত যাচাই করুন।',
        homeworkBn: `“${topicBn}” অংশটি সুন্দর হাতের লেখায় ১ বার অনুশীলন করে ৩টি মূল বাক্য লিখে আনবে।`,
      };
  }
}

export function generate66DaySessionPlan(book: ReadyBookSpec): DailySprintLesson[] {
  const chapters = book.chapters;
  const numUnits = Math.max(1, chapters.length);
  const daysPerUnit = SPRINT_TOTAL_DAYS / numUnits; // e.g., 66 / 6 = 11 days per unit!
  const lessons: DailySprintLesson[] = [];

  for (let dayNo = 1; dayNo <= SPRINT_TOTAL_DAYS; dayNo++) {
    const unitIdx = Math.min(numUnits - 1, Math.floor((dayNo - 1) / daysPerUnit));
    const unitStartDay = Math.floor(unitIdx * daysPerUnit) + 1;
    const unitEndDay =
      unitIdx === numUnits - 1 ? SPRINT_TOTAL_DAYS : Math.floor((unitIdx + 1) * daysPerUnit);
    const unitDayOffset = dayNo - unitStartDay;
    const unitSpan = Math.max(1, unitEndDay - unitStartDay + 1);
    const chapter = chapters[unitIdx];

    const monthNo: 1 | 2 | 3 = dayNo <= 22 ? 1 : dayNo <= 44 ? 2 : 3;
    const weekNo = Math.ceil(dayNo / 5);
    const dayInWeekBn = CLASS_DAYS_BN[(dayNo - 1) % 5];

    const isMonthCheckpoint = dayNo === 22 || dayNo === 44 || dayNo === 66;
    const isUnitEndCheckpoint = dayNo === unitEndDay;
    const isCheckpoint = isMonthCheckpoint || isUnitEndCheckpoint;

    let checkpointLabelBn: string | undefined;
    if (dayNo === 66) checkpointLabelBn = '🏆 সম্পূর্ণ বই সমাপ্তি ও চূড়ান্ত মূল্যায়ন!';
    else if (dayNo === 44) checkpointLabelBn = 'মাস ২ মাইলস্টোন ও ৬৬% বই সম্পন্ন';
    else if (dayNo === 22) checkpointLabelBn = 'মাস ১ মাইলস্টোন ও ৩৩% বই সম্পন্ন';
    else if (isUnitEndCheckpoint) checkpointLabelBn = `অধ্যায় ${chapter.unitNo} রিভিশন ও মাস্টারি চেক`;

    const topics = chapter.keyTopicsBn;
    const topicSlotIdx = Math.min(topics.length - 1, Math.floor((unitDayOffset / unitSpan) * topics.length));
    const primaryTopic = topics[topicSlotIdx];
    const phaseLabel = isCheckpoint
      ? 'পুনরালোচনা ও মাস্টারি যাচাই'
      : unitDayOffset < unitSpan * 0.45
      ? 'মূল ধারণা ও পঠন'
      : unitDayOffset < unitSpan * 0.8
      ? 'অনুশীলন ও প্রয়োগ'
      : 'দৃঢ়করণ ও কুইজ';

    const lessonTopicBn = isCheckpoint
      ? `${chapter.titleBn} — ${checkpointLabelBn}`
      : `${primaryTopic} (${phaseLabel})`;

    const activity = buildActivityForFamily(book.family, primaryTopic, dayNo, isCheckpoint);

    lessons.push({
      dayNo,
      monthNo,
      weekNo,
      dayInWeekBn,
      isCheckpoint,
      checkpointLabelBn,
      unitNo: chapter.unitNo,
      chapterTitleBn: chapter.titleBn,
      lessonTopicBn,
      learningObjectiveBn: isCheckpoint
        ? `শিক্ষার্থীরা “${chapter.titleBn}” এর সকল মূল ধারণা আত্মবিশ্বাসের সাথে ব্যাখ্যা ও প্রয়োগ করতে পারবে।`
        : `এই ক্লাস শেষে শিক্ষার্থীরা “${primaryTopic}” স্পষ্টভাবে বুঝে বাস্তব উদাহরণ ও অনুশীলনে প্রয়োগ করতে পারবে।`,
      warmup5MinBn: `অভিবাদন ও ৩-২-১ মনোযোগ সংকেত (১ মি.)। পূর্ববর্তী ক্লাসের ১টি দ্রুত স্মরণ প্রশ্ন (২ মি.)। আজকের বাস্তব জীবনের সাথে “${primaryTopic}” এর সংযোগ স্থাপন করে শিখনফল ঘোষণা (২ মি.)।`,
      core15MinBulletsBn: isCheckpoint
        ? [
            `দ্রুত রিক্যাপ (৫ মি.): ${chapter.titleBn}-এর সবচেয়ে গুরুত্বপূর্ণ ৩টি মূল সূত্র/ধারণা বোর্ডে সাজিয়ে দেখান।`,
            `সাধারণ ভুল সমাধান (৫ মি.): যে ১–২টি বিষয়ে শিক্ষার্থীরা আটকে যায় তা উদাহরণ দিয়ে পরিষ্কার করুন।`,
            `গাইডেড অনুশীলন (৫ মি.): সবার সাথে ১টি আদর্শ মডেল প্রশ্ন/সমস্যা ধাপে ধাপে সমাধান করুন।`,
          ]
        : [
            `মূল ধারণা উপস্থাপন (৬ মি.): সহজ ভাষায় “${primaryTopic}” ব্যাখ্যা করুন এবং অপ্রয়োজনীয় দীর্ঘ বক্তৃতা এড়িয়ে যান।`,
            `বাস্তব উদাহরণ ও ডেমো (৫ মি.): ${chapter.coreExampleBn} — এর মাধ্যমে শিক্ষার্থীর চোখের সামনে ধারণাটি পরিষ্কার করুন।`,
            `চেক-পয়েন্ট সারসংক্ষেপ (৪ মি.): মূল ৩টি কী-পয়েন্ট একসাথে বলিয়ে নিয়ে সবাইকে মূল খাতায় নোট করতে বলুন।`,
          ],
      boardKeyPointsBn: `${chapter.titleBn} → মূল বিষয়: ${primaryTopic} | উদাহরণ: ${chapter.coreExampleBn}`,
      realLifeExampleBn: chapter.coreExampleBn,
      activity15MinTitleBn: activity.titleBn,
      activity15MinStepsBn: activity.stepsBn,
      clarityQuestionsBn: activity.clarityQuestionsBn,
      assessment5MinBn: activity.assessmentBn,
      homeworkBn: activity.homeworkBn,
      materialsBn: activity.materialsBn,
    });
  }

  return lessons;
}

export function convert66DayLessonToTeacherPlan(params: {
  book: ReadyBookSpec;
  lesson: DailySprintLesson;
  teacherId: string;
  teacherNameBn: string;
  teacherDesignationBn?: string;
  periodNo?: number;
}): TeacherLessonPlan {
  const { book, lesson, teacherId, teacherNameBn, teacherDesignationBn, periodNo = 1 } = params;
  const nowIso = new Date().toISOString();
  return {
    id: `lp_s66_${book.classId}_${Date.now()}`,
    teacherId,
    teacherNameBn,
    teacherDesignationBn,
    date: getDhakaTodayIso(),
    classId: book.classId,
    classNameBn: `${book.classNameBn} শ্রেণি`,
    section: 'ক',
    subjectNameBn: book.subjectBn,
    periodNo,
    durationMinutes: 40,
    chapterTitleBn: `দিন ${lesson.dayNo}/৬৬ · ${lesson.chapterTitleBn}: ${lesson.lessonTopicBn}`,
    learningObjectiveBn: lesson.learningObjectiveBn,
    materials: lesson.materialsBn,
    attachedStrategyIds: ['t_321_attention', 't_think_pair_share'],
    warmupMinutes: 5,
    warmupPlanBn: lesson.warmup5MinBn,
    instructionMinutes: 15,
    instructionPlanBn: `${lesson.core15MinBulletsBn.map((b, i) => `${i + 1}. ${b}`).join('\n')}\nবোর্ড কী-পয়েন্ট: ${lesson.boardKeyPointsBn}`,
    practiceMinutes: 15,
    practicePlanBn: `অ্যাক্টিভিটি: ${lesson.activity15MinTitleBn}\n${lesson.activity15MinStepsBn.map((s, i) => `${i + 1}. ${s}`).join('\n')}\nক্লিয়ারিটি প্রশ্ন:\n${lesson.clarityQuestionsBn.map((q) => `• ${q}`).join('\n')}`,
    assessmentMinutes: 5,
    assessmentPlanBn: lesson.assessment5MinBn,
    homeworkBn: lesson.homeworkBn,
    supportNoteBn: '১৫ মিনিট মূল পড়ার পর যারা বুঝতে পিছিয়ে আছে তাদের পাশে গিয়ে অ্যাক্টিভিটির সময় ১-অন-১ সহায়তা দিন।',
    status: 'planned',
    engagementRating: 5,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function convertLifeReadinessToTeacherPlan(params: {
  month: LifeReadinessMonthPlan;
  session: LifeReadinessSession;
  classId: string;
  classNameBn: string;
  teacherId: string;
  teacherNameBn: string;
  teacherDesignationBn?: string;
}): TeacherLessonPlan {
  const { month, session, classId, classNameBn, teacherId, teacherNameBn, teacherDesignationBn } =
    params;
  const nowIso = new Date().toISOString();
  return {
    id: `lp_life_m${month.monthNo}_w${session.weekInMonth}_${Date.now()}`,
    teacherId,
    teacherNameBn,
    teacherDesignationBn,
    date: getDhakaTodayIso(),
    classId,
    classNameBn: `${classNameBn} শ্রেণি`,
    section: 'ক',
    subjectNameBn: `লাইফ রেডিনেস (মাস ${month.monthNo})`,
    periodNo: 1,
    durationMinutes: 40,
    chapterTitleBn: `${month.monthTitleBn} — সপ্তাহ ${session.globalWeekNo}: ${session.titleBn}`,
    learningObjectiveBn: `শিক্ষার্থীরা বাস্তব জীবনে “${session.titleBn}” অনুশীলন ও আত্মবিশ্বাসের সাথে প্রয়োগ করতে পারবে।`,
    materials: ['লাইফ রেডিনেস অ্যাক্টিভিটি কার্ড', 'হোয়াইটবোর্ড ও মার্কার', 'শিক্ষার্থীর ডায়েরি'],
    attachedStrategyIds: ['t_positive_praise', 't_think_pair_share'],
    warmupMinutes: 5,
    warmupPlanBn: 'আজকের জীবন-দক্ষতা থিম নিয়ে একটি বাস্তব প্রশ্ন করে সবাইকে ভাবতে দিন।',
    instructionMinutes: 15,
    instructionPlanBn: session.core15MinBn,
    practiceMinutes: 15,
    practicePlanBn: `${session.activity20MinBn}\nক্লিয়ারিটি প্রশ্ন:\n${session.clarityQuestionsBn.map((q) => `• ${q}`).join('\n')}`,
    assessmentMinutes: 5,
    assessmentPlanBn: 'প্রতিটি দল থেকে ১ জন বলবে আজকে সে কী নতুন জীবন-দক্ষতা শিখল।',
    homeworkBn: session.takeHomeChallengeBn,
    supportNoteBn: 'ভুল হলে সমালোচনা না করে চেষ্টা ও উদ্যোগকে প্রশংসা করুন।',
    status: 'planned',
    engagementRating: 5,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

// ===== TIME PARSING HELPERS FOR LIVE ROUTINE REMINDERS =====
const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function toEnDigits(str: string): string {
  return (str || '').replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch);
}

/**
 * Parses a Bengali school time range like "৯:২০–১০:০০" or "১:৪৫–২:২০"
 * into minutes since midnight (school day runs 9:00 AM – 4:30 PM).
 */
export function parseRoutineTimeRange(timeBn: string): { startMin: number; endMin: number } {
  const en = toEnDigits(timeBn || '').replace(/[—-]/g, '–');
  const [rawStart = '9:00', rawEnd = '9:40'] = en.split('–');
  const parsePart = (part: string): number => {
    const [hStr = '9', mStr = '0'] = part.trim().split(':');
    let h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
    // School afternoon hours 1:00–5:59 are PM (13:00–17:59)
    if (h >= 1 && h <= 6) h += 12;
    return h * 60 + m;
  };
  return { startMin: parsePart(rawStart), endMin: parsePart(rawEnd) };
}

export function getDhakaNowMinutes(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return h * 60 + m;
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

/**
 * Estimates which day of the 66-day sprint (or Life Readiness phase) today falls on
 * based on a configurable start date (defaults to Jan 1 of the current year, 5 days/week Sun–Thu).
 */
export function getAcademicPhaseStatus(startDateIso = '2027-01-03'): {
  phase: 'sprint_66' | 'life_readiness';
  sprintDayNo: number;
  lifeMonthNo: number;
  labelBn: string;
} {
  try {
    const todayIso = getDhakaTodayIso();
    const start = new Date(`${startDateIso}T00:00:00+06:00`);
    const today = new Date(`${todayIso}T00:00:00+06:00`);
    if (today < start) {
      return {
        phase: 'sprint_66',
        sprintDayNo: 1,
        lifeMonthNo: 4,
        labelBn: 'প্রথম ৩ মাসের ৬৬-দিন স্প্রিন্ট — দিন ১',
      };
    }
    let schoolDays = 0;
    const cursor = new Date(start);
    while (cursor <= today && schoolDays < 260) {
      const dow = cursor.getDay(); // 0 Sun..4 Thu are school days; 5 Fri, 6 Sat off
      if (dow !== 5 && dow !== 6) schoolDays += 1;
      cursor.setDate(cursor.getDate() + 1);
    }
    if (schoolDays <= SPRINT_TOTAL_DAYS) {
      const d = Math.max(1, schoolDays);
      return {
        phase: 'sprint_66',
        sprintDayNo: d,
        lifeMonthNo: 4,
        labelBn: `৬৬-দিন বই সমাপ্তি স্প্রিন্ট — দিন ${d}/৬৬`,
      };
    }
    const extraDays = schoolDays - SPRINT_TOTAL_DAYS;
    const lifeMonthNo = Math.min(12, 4 + Math.floor(extraDays / 22));
    return {
      phase: 'life_readiness',
      sprintDayNo: 66,
      lifeMonthNo,
      labelBn: `৯-মাস লাইফ রেডিনেস লার্নিং — মাস ${lifeMonthNo}/১২`,
    };
  } catch {
    return {
      phase: 'sprint_66',
      sprintDayNo: 1,
      lifeMonthNo: 4,
      labelBn: '৬৬-দিন বই সমাপ্তি স্প্রিন্ট — দিন ১/৬৬',
    };
  }
}

// ===== 9-MONTH LIFE READINESS LEARNING CURRICULUM (MONTHS 4–12, WEEKS 14–52) =====
function makeTierSessions(
  globalStartWeek: number,
  titles: [string, string, string, string],
  cores: [string, string, string, string],
  activities: [string, string, string, string],
  challenges: [string, string, string, string]
): LifeReadinessSession[] {
  return ([0, 1, 2, 3] as const).map((i) => ({
    weekInMonth: (i + 1) as 1 | 2 | 3 | 4,
    globalWeekNo: globalStartWeek + i,
    titleBn: titles[i],
    core15MinBn: cores[i],
    activity20MinBn: activities[i],
    clarityQuestionsBn: [
      'এই দক্ষতাটি তোমার প্রতিদিনের জীবনে কখন কাজে লাগবে?',
      'সবচেয়ে ভালো লেগেছে কোন অংশটি এবং পরের বার কী আরও ভালো করবে?',
    ],
    takeHomeChallengeBn: challenges[i],
  }));
}

export const LIFE_READINESS_MONTHS: LifeReadinessMonthPlan[] = [
  {
    monthNo: 4,
    monthTitleBn: 'মাস ৪: যোগাযোগ ও স্পোকেন কনফিডেন্স',
    themeBn: 'নিজের ভাব প্রকাশ, ভদ্রতা, শ্রবণ ও স্পোকেন ইংরেজি',
    focusIconName: 'message',
    accentClass: 'text-sky-700',
    badgeClass: 'bg-sky-50 border-sky-200 text-sky-900',
    outcomeByTier: {
      play_nursery: 'সালাম/শুভেচ্ছা বিনিময় ও চোখে চোখ রেখে কথা বলার অভ্যাস।',
      grade_1_3: 'পরিষ্কার বাংলায় ও সহজ ইংরেজিতে নিজের পরিচয় ও প্রয়োজন প্রকাশ।',
      grade_4_5: '২ মিনিটের গুছিয়ে উপস্থাপনা ও মন দিয়ে অন্যের কথা শোনা।',
      grade_6_9: 'পাবলিক স্পিকিং, বিতর্কের ভিত্তি ও পেশাদার ইমেইল/সংলাপ দক্ষতা।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(
        14,
        ['সালাম ও মিষ্টি অভিবাদন', 'শোনা ও অপেক্ষা করার খেলা', 'আমার প্রিয় বস্তু বলা', 'ধন্যবাদ ও দুঃখিত বলা'],
        ['চোখে চোখ রেখে হাসিমুখে সালাম ও গুড মর্নিং বলা শেখানো।', 'অন্যজন কথা শেষ না করা পর্যন্ত থেমে শোনার নিয়ম।', 'নিজের প্রিয় খেলনা/ফল নিয়ে ২টি বাক্যে বলার কৌশল।', 'কখন “ধন্যবাদ” ও “দুঃখিত” বলতে হয় তা গল্পে বোঝানো।'],
        ['বৃত্তে বসে বল পাস করে সবাইকে অভিবাদন বিনিময় করানো।', '“কানে-কানে বার্তা” খেলায় মন দিয়ে শোনার অনুশীলন।', 'শ্রেণির একটি বস্তু হাতে নিয়ে ২ বাক্যে বর্ণনা করা।', 'ছোট নাটিকায় ভুল করে ক্ষমা চাওয়া ও সাহায্য পেয়ে ধন্যবাদ বলা।'],
        ['বাসায় ঢুকে ও সকালে উঠে সবাইকে সালাম/শুভেচ্ছা জানাবে।', 'মা-বাবার কথা মাঝখানে না কেটে পুরোটা শুনবে।', 'বাসার ১টি প্রিয় জিনিসের নাম ও রঙ ইংরেজিতে বলবে।', 'সপ্তাহজুড়ে দিনে অন্তত ৩ বার “ধন্যবাদ” বলবে।']
      ),
      grade_1_3: makeTierSessions(
        14,
        ['সফল পরিচয় পর্ব (বাংলা + ইংরেজি)', 'মনের কথা স্পষ্টভাবে বলা', 'ভালো শ্রোতা হওয়ার কৌশল', 'মিনি গল্প বলা উৎসব'],
        ['নাম, শ্রেণি, প্রিয় বিষয় ও লক্ষ্য ৪ বাক্যে বলার কাঠামো।', 'কান্না বা রাগ নয়—শান্ত স্বরে প্রয়োজন প্রকাশের নিয়ম।', 'মাথা নেড়ে শোনা ও শেষ করে প্রশ্ন করার আদব।', 'শুরু–মাঝ–শেষ দিয়ে ২ মিনিটের গল্প বানানোর সূত্র।'],
        ['জোড়ায় “নতুন বন্ধু ইন্টারভিউ” রোল-প্লে।', 'কার্ডের পরিস্থিতি পড়ে শান্ত বাক্যে সমাধান বলা।', 'পাশের বন্ধুর ১ মিনিটের কথা শুনে ৩টি তথ্য পুনরায় বলা।', 'প্রতিটি বেঞ্চ থেকে ১টি করে দলীয় গল্প উপস্থাপন।'],
        ['পরিবারের একজন সদস্যের কাছে ইংরেজিতে নিজের পরিচয় দেবে।', 'চাইবার আগে “দয়া করে/Please” ব্যবহার করবে।', 'আজকে বাসার কারো ১টি পছন্দের গল্প মন দিয়ে শুনবে।', 'নিজের ভাষায় ৩ লাইনের একটি ছোট গল্প লিখে আনবে।']
      ),
      grade_4_5: makeTierSessions(
        14,
        ['২ মিনিটের আত্মবিশ্বাসী বক্তৃতা', 'স্পোকেন ইংলিশ বাস্তব সংলাপ', 'বডি ল্যাঙ্গুয়েজ ও কণ্ঠস্বর', 'সহপাঠীর সাথে গঠনমূলক মতামত'],
        ['হুক–মূল পয়েন্ট–সমাপ্তি ফরম্যাটে ছোট বক্তৃতা তৈরি।', 'দোকান, লাইব্রেরি ও পথ-নির্দেশনার বাস্তব ইংরেজি বাক্য।', 'সোজা হয়ে দাঁড়ানো, হাতের ভঙ্গি ও স্পষ্ট স্বর।', '“তুমি ভুল” না বলে “আমার মনে হয়...” বলার কৌশল।'],
        ['প্রতি দলে ১ জন করে “আমার স্বপ্নের বিদ্যালয়” ২ মিনিট বলা।', 'ক্লাসরুমে মিনি শপ সাজিয়ে ইংরেজিতে কেনাবেচা অভিনয়।', 'আয়না/জোড়ায় দাঁড়িয়ে একই বাক্য ৩ রকমের ভঙ্গিতে বলা।', 'একটি বিষয়ে পক্ষে ও বিপক্ষে ভদ্রভাবে ২টি করে যুক্তি।'],
        ['বাসায় ২ মিনিটের একটি বিষয় আয়নার সামনে প্র্যাকটিস করবে।', 'দোকানে বা বাসায় ৫টি ইংরেজি বাক্য ব্যবহার করবে।', 'পরিবারের সাথে কথা বলার সময় ফোন দূরে রেখে চোখে চোখ রাখবে।', '১ জন সহপাঠীর ভালো কাজের প্রশংসা করে জানাবে।']
      ),
      grade_6_9: makeTierSessions(
        14,
        ['পাবলিক স্পিকিং ও স্টोरीটেলিং', 'প্রফেশনাল ইংরেজি ও ইমেইল আদব', 'সক্রিয় শ্রবণ ও প্রশ্ন করার শিল্প', 'বিতর্ক ও যুক্তিপূর্ণ উপস্থাপনা'],
        ['দর্শকের মনোযোগ ধরে রাখার ৩–১–৩ কাঠামো।', 'ফরমাল ইমেইল, ফোনে কথা বলা ও ইন্টারভিউ গ্রিটিংস।', 'কীভাবে খোলা প্রশ্ন (Why/How) আলোচনাকে গভীর করে।', 'তথ্যভিত্তিক যুক্তি বনাম আবেগপ্রবণ তর্কের পার্থক্য।'],
        ['৩ মিনিটের টেড-স্টাইল স্পিচ পিয়ার স্কোরিংসহ।', 'বোর্ডে একটি বাস্তব ছুটির/তথ্য অনুরোধ ইমেইল ড্রাফট।', 'জোড়ায় ৫ মিনিটের সমস্যা-সমাধান ইন্টারভিউ।', 'মিনি পার্লামেন্টারি বিতর্ক: “প্রযুক্তি আশীর্বাদ না চ্যালেঞ্জ?”'],
        ['নিজের পছন্দের একটি বিষয় নিয়ে ৩ মিনিটের ভয়েস নোট/স্ক্রিপ্ট তৈরি।', 'একজন শিক্ষক/বড়জনকে একটি ভদ্র ফরমাল মেসেজ লিখে দেখানো।', 'সপ্তাহে ১ দিন কারো পুরো কথা শুনে সারসংক্ষেপ বলা।', 'সংবাদপত্র বা বই থেকে ২টি যুক্তিপূর্ণ তথ্য সংগ্রহ করা।']
      ),
    },
  },
  {
    monthNo: 5,
    monthTitleBn: 'মাস ৫: আর্থিক সচেতনতা ও সঞ্চয়',
    themeBn: 'টাকার মূল্য, প্রয়োজন বনাম শখ, সঞ্চয় ও বাজেট',
    focusIconName: 'wallet',
    accentClass: 'text-emerald-700',
    badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    outcomeByTier: {
      play_nursery: 'টাকা/কয়েন চেনা ও মাটির ব্যাংকে জমানোর আনন্দ শেখা।',
      grade_1_3: 'প্রয়োজন ও শখের পার্থক্য বুঝে টিফিন থেকে অল্প সঞ্চয় করা।',
      grade_4_5: 'সাপ্তাহিক পকেট বাজেট তৈরি ও হিসেব খাতা রাখা।',
      grade_6_9: 'মাসিক বাজেট, ডিজিটাল লেনদেন নিরাপত্তা ও ছোট আয়ের ধারণা।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(18, ['কয়েন ও নোটের রঙ চেনা', 'মাটির ব্যাংক ও সঞ্চয়ের গল্প', 'দরকারি জিনিস বাছাই', 'খেলনা দোকান খেলা'], ['২, ৫, ১০ টাকার নোট চেনানো।', 'অল্প অল্প জমালে বড় কিছু হয়—গল্পে বোঝানো।', 'খাবার-পেনসিল নাকি শুধু খেলনা—কোনটা বেশি দরকারি।', 'গুনে কেনাকাটা ও “ধন্যবাদ” বলা।'], ['কাগজের নোট সাজিয়ে শ্রেণিতে মজার খেলা।', 'রঙিন কাগজ দিয়ে নিজের স্বপ্ন-ব্যাংক আঁকা।', 'ছবি দেখে দরকারি জিনিসে টিক চিহ্ন দেওয়া।', 'শ্রেণিতে পেনসিল-খাতা কেনাবেচার মজার অভিনয়।'], ['বাসায় ১টি কয়েন/টাকা জমানোর বক্স শুরু করবে।', 'অপ্রয়োজনীয় কিছু না কিনে সপ্তাহে ১ বার মা-বাবাকে জানাবে।', 'খেলনা ও খাবার যত্ন করে রাখবে।', 'দোকানে গেলে বড়দের হিসাব দেখবে।']),
      grade_1_3: makeTierSessions(18, ['প্রয়োজন (Need) বনাম শখ (Want)', 'টাকা কীভাবে উপার্জন হয়', 'আমার ছোট সঞ্চয় লক্ষ্য', 'দোকানের বিল মেলানো'], ['বেঁচে থাকার প্রয়োজনীয় জিনিস ও কেবল শখের পার্থক্য।', 'মা-বাবার পরিশ্রম ও সততার সাথে আয়ের সম্মান।', 'ছোট একটি লক্ষ্য (বই/খাতা) ঠিক করে জমানো।', 'মোট দাম ও ফেরত টাকা দ্রুত হিসাব করার নিয়ম।'], ['২টি ঝুড়িতে কার্ড ভাগ করা: প্রয়োজন vs শখ।', 'পরিবারের কাজের শ্রম তালিকা তৈরি।', '৩০ দিনের সঞ্চয় চার্ট তৈরি ও স্টিকার লাগানো।', 'মিনি ক্যান্টিন খুলে দাম ও ফেরত টাকা হিসাব।'], ['এই সপ্তাহে ১টি শখ বাদ দিয়ে ৫/১০ টাকা জমাবে।', 'মা-বাবার কাছে তাঁদের পরিশ্রমের ১টি গল্প শুনবে।', 'নিজের সঞ্চয় বাক্সে প্রতি সপ্তাহের হিসাব লিখবে।', 'বাসার ১টি ছোট কেনাকাটার রসিদ পড়ে দেখবে।']),
      grade_4_5: makeTierSessions(18, ['সাপ্তাহিক পকেট বাজেট', 'আয়–ব্যয়–সঞ্চয়–দান (৪ পাত্র)', 'দাম তুলনা ও স্মার্ট কেনাকাটা', 'নষ্ট না করে মিতব্যয়িতা'], ['সীমিত টাকা পরিকল্পিতভাবে ভাগ করার সহজ সূত্র।', '৫০% প্রয়োজন, ২০% শখ, ২০% সঞ্চয়, ১০% দান ধারণা।', 'একই জিনিসের গুণমান ও দাম যাচাই করে কেনা।', 'বিদ্যুৎ, পানি ও খাতা বাঁচানো মানেই সঞ্চয়।'], ['কাল্পনিক ১০০ টাকায় ১ সপ্তাহের বাজেট তৈরি।', '৪টি খাম বানিয়ে ভাগ করে দেখানো।', '২টি পণ্যের তুলনামূলক কার্ড বিশ্লেষণ।', 'শ্রেণিকক্ষে “অপচয় রোধ” তালিকা তৈরি।'], ['১ সপ্তাহের নিজের সব খরচের তালিকা খাতায় লিখবে।', 'নিজের জমানো কিছু অংশ দিয়ে একটি ভালো/দানের কাজ ভাববে।', 'দোকানে কেনার আগে দরদাম/গুণমান দেখবে।', 'ব্যবহার না থাকলে বাসার ফ্যান ও লাইট বন্ধ রাখবে।']),
      grade_6_9: makeTierSessions(18, ['মাসিক পারিবারিক বাজেট ল্যাব', 'ব্যাংকিং, মোবাইল ব্যাংকিং ও নিরাপত্তা', 'উদ্যোক্তা ও ক্ষুদ্র আয়ের ধারণা', 'স্মার্ট লক্ষ্য ও বিনিয়োগ ভিত্তি'], ['আয়-ব্যয়ের ছক ও জরুরি তহবিলের গুরুত্ব।', 'PIN/OTP গোপন রাখা ও প্রতারণা চেনার উপায়।', 'হাতের কাজ, টিউটরিং বা ডিজিটাল সেবার মাধ্যমে সৎ আয়।', 'সময় ও অর্থের যৌগিক বৃদ্ধি (Compounding) ধারণা।'], ['দলগতভাবে একটি পরিবারের ৩০ দিনের বাজেট ডিজাইন।', 'মোবাইল ব্যাংকিং স্ক্যাম মেসেজ চেনার কুইজ।', '৳৫০০ পুঁজিতে একটি মিনি স্কুল প্রজেক্টের আইডিয়া পিচ।', '৫ বছরের ব্যক্তিগত লক্ষ্য ও সঞ্চয় রোডম্যাপ আঁকা।'], ['নিজের পরিবারের মাসিক খরচের ৩টি প্রধান খাত নিয়ে আলোচনা।', 'বাসার কারো ফোনে প্রতারণামূলক মেসেজ সম্পর্কে সতর্ক করা।', 'একটি ছোট ব্যবসায়িক সমস্যা ও সমাধান লিখে আনা।', '৩০ দিনের “নো আনপ্ল্যানড স্পেন্ডিং” চ্যালেঞ্জ।']),
    },
  },
  {
    monthNo: 6,
    monthTitleBn: 'মাস ৬: ডিজিটাল দক্ষতা ও সাইবার নিরাপত্তা',
    themeBn: 'স্মার্ট ডিভাইস শিষ্টাচার, তথ্য যাচাই ও প্রযুক্তি নিরাপত্তা',
    focusIconName: 'laptop',
    accentClass: 'text-indigo-700',
    badgeClass: 'bg-indigo-50 border-indigo-200 text-indigo-900',
    outcomeByTier: {
      play_nursery: 'স্ক্রিন-টাইমের সীমা ও চোখ রক্ষার নিয়ম জানা।',
      grade_1_3: 'কম্পিউটার/ফোনের মূল অংশ চেনা ও নিরাপদ ব্যবহার।',
      grade_4_5: 'ডকুমেন্ট/স্লাইড পরিকল্পনা, পাসওয়ার্ড ও গুজব চেনা।',
      grade_6_9: 'সাইবার নিরাপত্তা, AI/তথ্য সাক্ষরতা ও প্রোডাক্টিভ ডিজিটাল টুলস।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(22, ['ফোন ও চোখের যত্ন', 'আসল খেলা বনাম স্ক্রিন খেলা', 'ডিভাইসের ভালো কাজ', 'ঘুমের আগে স্ক্রিন ছুটি'], ['বেশি ফোন দেখলে চোখ ব্যথা করে—গল্পে বোঝানো।', 'বাইরে দৌড়ানো ও ছবি আঁকার আনন্দ।', 'পড়া শেখা ও ভিডিও কলে কথা বলার ভালো দিক।', 'রাতে ফোন ছেড়ে গল্প শুনে ঘুমানো।'], ['চোখের ২০-২০-২০ বিশ্রাম অনুশীলন।', 'পছন্দের খেলার ছবি এঁকে বলা।', 'সঠিক ও ভুল ফোন ব্যবহারের কার্ড বাছাই।', 'রাতের সুন্দর রুটিন আঁকা।'], ['খাবার সময় ফোন/টিভি বন্ধ রাখবে।', 'বিকেলে অন্তত ৩০ মিনিট বাস্তব খেলা খেলবে।', 'বড়দের অনুমতি ছাড়া ফোন ধরবে না।', 'ঘুমানোর ১ ঘণ্টা আগে স্ক্রিন বন্ধ করবে।']),
      grade_1_3: makeTierSessions(22, ['কম্পিউটার ও স্মার্টফোনের অংশ', 'নিরাপদ ইন্টারনেট ট্রাফিক লাইট', 'অপরিচিতের সাথে কথা নয়', 'ডিজিটাল সময়-ব্যবস্থাপনা'], ['কীবোর্ড, মাউস, স্ক্রিন ও স্পিকারের কাজ।', 'সবুজ (নিরাপদ), হলুদ (জিজ্ঞেস করো), লাল (বন্ধ করো)।', 'অনলাইনে নাম, ঠিকানা ও ছবি গোপন রাখার নিয়ম।', 'পড়ালেখার পর সীমিত বিনোদন।'], ['বোর্ডে অংশ মিলানোর খেলা।', '৬টি অনলাইন পরিস্থিতি লাল-হলুদ-সবুজ বোর্ডে লাগানো।', '“কাকে বলবে?” হেল্প-সার্কেল আঁকা।', 'নিজের সাপ্তাহিক স্ক্রিন-সময় চার্ট তৈরি।'], ['বাসায় ডিভাইসের ৩টি অংশের নাম বড়দের দেখাবে।', 'কোনো অদ্ভুত পপ-আপ এলে মা-বাবাকে দেখাবে।', 'কখনোই অচেনা লিংকে ক্লিক করবে না।', 'প্রতিদিন ৩০ মিনিট ডিভাইস-মুক্ত পঠন সময়।']),
      grade_4_5: makeTierSessions(22, ['শক্তিশালী পাসওয়ার্ড তৈরির শিল্প', 'গুজব ও ভুয়া খবর যাচাই', 'ডিজিটাল নোট ও প্রেজেন্টেশন কাঠামো', 'অনলাইন শালীনতা ও সাইবার বুলিং রোধ'], ['বড়/ছোট অক্ষর, সংখ্যা ও চিহ্ন দিয়ে নিরাপদ পাসওয়ার্ড।', 'শেয়ার করার আগে ৩টি যাচাই: কে, কবে, প্রমাণ কী?', 'একটি সুন্দর ১ পাতার পোস্টার/স্লাইডের ৫ নিয়ম।', 'সামনে যেভাবে কথা বলো না, অনলাইনেও বলবে না।'], ['দুর্বল ও শক্তিশালী পাসওয়ার্ড বাছাই প্রতিযোগিতা।', '৩টি শিরোনাম পড়ে আসল বনাম গুজব শনাক্তকরণ।', 'খাতায় ৩ স্লাইডের একটি মিনি প্রেজেন্টেশন ডিজাইন।', 'ভদ্র ডিজিটাল কমেন্ট লেখার অনুশীলন।'], ['বড়দের সাথে মিলে পরিবারের পাসওয়ার্ড নিরাপত্তা আলোচনা।', 'যাচাই না করে কোনো খবর ছড়াবে না।', 'স্কুলের একটি বিষয়ে ৩টি বুলেট পয়েন্ট নোট করবে।', '১ জন বন্ধুকে অনলাইনে ইতিবাচক উৎসাহ দেবে।']),
      grade_6_9: makeTierSessions(22, ['সাইবার সিকিউরিটি ও ফিশিং ডিফেন্স', 'ফ্যাক্ট-চেকিং ও AI সাক্ষরতা', 'অফিস টুলস ও স্মার্ট রিসার্চ', 'ডিজিটাল ফুটপ্রিন্ট ও ক্যারিয়ার'], ['2FA, ফিশিং লিংক ও প্রাইভেসি সেটিংস।', 'সার্চ টেকনিক ও তথ্যসূত্র যাচাইয়ের মানদণ্ড।', 'স্প্রেডশিট, ডক ও প্রেজেন্টেশন দিয়ে প্রোজেক্ট রিপোর্ট।', 'আজকের পোস্ট ভবিষ্যতের পরিচয় তৈরি করে।'], ['নকল লগইন/ফিশিং উদাহরণ বিশ্লেষণ।', 'একটি দাবির পক্ষে ২টি নির্ভরযোগ্য উৎস খোঁজার কাঠামো।', 'মিনি প্রোজেক্ট বাজেট টেবিলের খসড়া তৈরি।', 'নিজের “পজিটিভ ডিজিটাল পরিচয়” প্ল্যান লেখা।'], ['নিজের ও পরিবারের গুরুত্বপূর্ণ অ্যাকাউন্টের সুরক্ষা রিভিউ।', 'ভুয়া তথ্য চেনার একটি চেকলিস্ট বড়দের সাথে শেয়ার।', '১টি একাডেমিক টপিকের ৩-স্লাইড আউটলাইন তৈরি।', 'অনলাইন সময় ট্র্যাক করে ১ ঘণ্টা দক্ষতা উন্নয়নে ব্যয়।']),
    },
  },
  {
    monthNo: 7,
    monthTitleBn: 'মাস ৭: স্বাস্থ্য, মানসিক প্রশান্তি ও প্রাথমিক চিকিৎসা',
    themeBn: 'ব্যক্তিগত পরিচ্ছন্নতা, পুষ্টি, আবেগ নিয়ন্ত্রণ ও ফাস্ট-এইড',
    focusIconName: 'heart',
    accentClass: 'text-rose-700',
    badgeClass: 'bg-rose-50 border-rose-200 text-rose-900',
    outcomeByTier: {
      play_nursery: 'হাত ধোয়া, দাঁত ব্রাশ ও ভালো স্পর্শ–খারাপ স্পর্শের প্রাথমিক ধারণা।',
      grade_1_3: 'সুষম খাবার, বিশুদ্ধ পানি ও রাগ হলে শান্ত হওয়ার শ্বাস-ব্যায়াম।',
      grade_4_5: 'ছোটখাটো কাটা-পোড়ায় প্রাথমিক চিকিৎসা ও ঘুম-ব্যায়ামের রুটিন।',
      grade_6_9: 'মানসিক চাপ ব্যবস্থাপনা, প্রাথমিক চিকিৎসা কিট ও কৈশোর স্বাস্থ্যসচেতনতা।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(26, ['২০ সেকেন্ডে হাত ধোয়ার গান', 'সকালে-রাতে দাঁত ব্রাশ', 'রঙিন ফল ও সবজির শক্তি', 'নিরাপদ ও অনিরাপদ স্পর্শ'], ['জীবাণু তাড়াতে ৬ ধাপে হাত ধোয়া।', 'চকলেটের পর ও ঘুমানোর আগে দাঁত পরিষ্কার।', 'কোন খাবার শরীরকে শক্তিশালী করে।', 'কোনো কিছু খারাপ লাগলে মা-বাবাকে সাথে সাথে বলা।'], ['হাত ধোয়ার ৬ ধাপ অভিনয়।', 'বোর্ডে হাসিখুশি ও ব্যথা পাওয়া দাঁতের ছবি বাছাই।', 'ফলের নাম বলে লাফানোর খেলা।', 'নির্ভরযোগ্য ৩ জন মানুষের নাম চিহ্নিত করা।'], ['খাবার আগে সাবান দিয়ে হাত ধোবে।', 'আজ রাতে নিজে নিজে দাঁত ব্রাশ করবে।', 'অন্তত ১টি ফল বা সবজি খাবে।', 'ভয় পেলে সাথে সাথে মা-বাবা বা শিক্ষককে বলবে।']),
      grade_1_3: makeTierSessions(26, ['আমার সুষম টিফিন প্লেট', 'বিশুদ্ধ পানি ও পর্যাপ্ত ঘুম', 'রাগ কমাবো ৩ নিশ্বাসে', 'ছোট দুর্ঘটনায় কী করবো'], ['শর্করা, আমিষ, শাকসবজি ও ফলের সহজ ভারসাম্য।', 'দিনে পর্যাপ্ত পানি ও ৮–৯ ঘণ্টা ঘুমের উপকার।', 'বেলুন শ্বাস (৪-২-৪) দিয়ে মন শান্ত করা।', 'কেটে গেলে ধোয়া ও বড়দের খবর দেওয়া।'], ['কাগজের প্লেটে নিজের সুষম খাবার আঁকা।', 'পানির বোতল চিহ্নিত ও ঘুমের সময় সূচি।', 'সবাই চোখ বন্ধ করে ৩টি গভীর শ্বাস অনুশীলন।', 'ক্লাসে প্রাথমিক সাহায্যের অভিনয়।'], ['১টি অস্বাস্থ্যকর স্ন্যাক্সের বদলে পুষ্টিকর খাবার নেবে।', 'দিনে অন্তত ৬ গ্লাস বিশুদ্ধ পানি পান।', 'রাগ হলে কথা বলার আগে ৩ বার গভীর শ্বাস নেবে।', 'বাসার জরুরি নম্বর মুখস্থ করবে।']),
      grade_4_5: makeTierSessions(26, ['খাদ্যের লেবেল ও পুষ্টি সচেতনতা', 'সঠিক ভঙ্গি ও দৈনিক ব্যায়াম', 'মানসিক প্রশান্তি ও বন্ধুত্বের চাপ সামলানো', 'প্রাথমিক চিকিৎসা (কাটা, পোড়া, নাক দিয়ে রক্ত)'], ['চিনি ও ট্রান্স-ফ্যাট চেনার সহজ উপায়।', 'বসার সঠিক ভঙ্গি ও প্রতিদিন ৩০ মিনিট হাঁটা/খেলা।', 'ভুল হলে নিজেকে দোষ না দিয়ে শেখা।', 'পোড়ায় ঠান্ডা পানি, কাটায় পরিষ্কার কাপড় ও দ্রুত সাহায্য।'], ['২টি প্যাকেটজাত খাবারের তুলনা।', '৫ মিনিটের ডেস্ক স্ট্রেচিং ও শ্বাস-ব্যায়াম।', '“মন খারাপ হলে ৩টি ভালো কাজ” কার্ড তৈরি।', 'মিনি ফার্স্ট-এইড সিমুলেশন।'], ['এই সপ্তাহে কোমল পানীয় এড়িয়ে চলবে।', 'পড়ার সময় সোজা হয়ে বসবে ও বিরতি নেবে।', 'প্রতিদিন রাতে ঘুমানোর আগে ৩টি ভালো ঘটনা লিখবে।', 'বাসার ফার্স্ট-এইড বক্সটি বড়দের সাথে দেখবে।']),
      grade_6_9: makeTierSessions(26, ['স্ট্রেস ম্যানেজমেন্ট ও পরীক্ষার প্রশান্তি', 'পুষ্টি, ঘুম ও শারীরিক ফিটনেস প্ল্যান', 'কৈশোর নিরাপত্তা ও আত্মসম্মান', 'ব্যবহারিক ফার্স্ট-এইড ও জরুরি সাড়া'], ['পরীক্ষার ভয় কাটাতে ব্রেকডাউন ও বক্স-ব্রিথিং।', 'জাঙ্ক ফুড বর্জন ও শক্তির জন্য সঠিক খাবার।', 'স্বাস্থ্যকর সীমারেখা (Boundaries) ও সহানুভূতি।', 'জরুরি নম্বর, জ্বর/পানিশূন্যতা ও চোট সামলানো।'], ['বক্স-ব্রিথিং (৪-৪-৪-৪) প্র্যাকটিক্যাল সেশন।', 'সাপ্তাহিক ব্যক্তিগত ফিটনেস ট্র্যাকার তৈরি।', 'চাপমুক্ত সিদ্ধান্ত নেওয়ার কেস-স্টাডি আলোচনা।', 'জরুরি ফার্স্ট-এইড কিট চেকলিস্ট ও রোল-প্লে।'], ['পরীক্ষা বা কাজের চাপে ১ বার বক্স-ব্রিথিং অনুশীলন।', 'সপ্তাহে ৪ দিন কমপক্ষে ২০ মিনিট ব্যায়াম।', 'কাউকে কষ্ট না দিয়ে দৃঢ়ভাবে “না” বলার অনুশীলন।', 'পরিবারের জরুরি যোগাযোগ তালিকা হালনাগাদ।']),
    },
  },
  {
    monthNo: 8,
    monthTitleBn: 'মাস ৮: নেতৃত্ব, দলগত কাজ ও সমস্যা সমাধান',
    themeBn: 'সহযোগিতা, দায়িত্ববোধ, দ্বন্দ্ব নিরসন ও সৃজনশীল সমাধান',
    focusIconName: 'users',
    accentClass: 'text-amber-700',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-900',
    outcomeByTier: {
      play_nursery: 'ভাগাভাগি করে খেলা ও পালা অপেক্ষা করা।',
      grade_1_3: 'দলে মিলেমিশে কাজ করা ও ছোট সমস্যা নিজে সমাধান।',
      grade_4_5: 'দলীয় ভূমিকা নেওয়া, ঝগড়া মীমাংসা ও আইডিয়া তৈরি।',
      grade_6_9: 'নেতৃত্বের নীতি, প্রজেক্ট প্ল্যানিং ও রুট-কজ বিশ্লেষণ।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(30, ['ভাগাভাগি করে আনন্দ', 'একসাথে ব্লক টাওয়ার', 'লাইন ও পালা মানা', 'ক্লাসরুম গুছানোর হিরো'], ['বন্ধুকে খেলনা দিলে আনন্দ বাড়ে।', 'একা নয়, সবাই মিলে করলে বড় হয়।', 'আগে অন্যকে সুযোগ দেওয়ার সুন্দর অভ্যাস।', 'নিজের জিনিস জায়গায় রাখা।'], ['২ জনে মিলে একটি ছবি রঙ করা।', 'দলগত ব্লক/কাঠি সাজানো।', 'সমান্তরাল লাইন ধরে পানি পান অনুশীলন।', '২ মিনিটের ক্লিন-আপ মিউজিক চ্যালেঞ্জ।'], ['বাসায় ভাই-বোন বা বড়দের সাথে খাবার ভাগ করে খাবে।', 'খেলার পর খেলনা নিজেই গুছাবে।', 'অপেক্ষা করে কথা বলবে।', 'পড়ার টেবিল পরিষ্কার রাখবে।']),
      grade_1_3: makeTierSessions(30, ['টিমওয়ার্কের জাদু', 'ঝগড়া নয়, সমাধান', 'ছোট নেতার ৩টি গুণ', 'ক্লাস প্রজেক্ট ডে'], ['একজন শক্তিশালী নয়, দল শক্তিশালী।', '“আমি কষ্ট পেয়েছি, চলো ঠিক করি” বলার নিয়ম।', 'সততা, সাহায্য ও সময়ানুবর্তিতা।', 'কাজ ভাগ করে দ্রুত শেষ করা।'], ['৫ মিনিটে কাগজের সেতু বানানোর দলীয় খেলা।', 'রোল-প্লে: পেনসিল হারানো নিয়ে শান্ত মীমাংসা।', 'শ্রেণির সেরা সহায়তাকারী নির্বাচন।', 'একটি ছোট পোস্টার দলগতভাবে সম্পূর্ণ করা।'], ['বাসার ১টি কাজে দলগতভাবে সাহায্য করবে।', 'সপ্তাহে কোনো তর্কে না জড়িয়ে শান্ত কথা বলবে।', '১ জন পিছিয়ে পড়া বন্ধুকে সাহায্য করবে।', 'নিজের ব্যাগ আগের রাতেই গুছিয়ে রাখবে।']),
      grade_4_5: makeTierSessions(30, ['দলীয় ভূমিকা (লিডার–রাইটার–স্পিকার)', 'সমস্যা বিশ্লেষণ: ৫-হোয়াই (5 Why)', 'সহানুভূতি ও নিরপেক্ষ বিচার', 'বিদ্যালয় উন্নয়ন মিনি প্রস্তাব'], ['প্রত্যেকে আলাদা দায়িত্ব নিলে কাজ সহজ হয়।', 'সমস্যার ওপর নয়, মূলে পৌঁছানোর কৌশল।', 'দুই পক্ষের কথা শুনে সমাধান খোঁজা।', 'ক্লাস পরিষ্কার/লাইব্রেরি সমৃদ্ধ করার পরিকল্পনা।'], ['দলীয়ভাবে একটি স্কিট পরিকল্পনা।', '“কেন ক্লাসে দেরি হয়?” নিয়ে ৫টি কারণ খোঁজা।', 'মধ্যস্থতাকারীর ভূমিকা অভিনয়।', '১ পাতার মিনি প্রপোজাল উপস্থাপন।'], ['একটি ঘরোয়া সমস্যার ৩টি শান্ত সমাধান লিখে আনবে।', 'ক্লাসের কাজে নিজ থেকে দায়িত্ব নেবে।', 'ভুল করলে অজুহাত না দিয়ে স্বীকার করবে।', 'দলের সবার অবদান স্বীকার করে ধন্যবাদ দেবে।']),
      grade_6_9: makeTierSessions(30, ['সার্ভেন্ট লিডারশিপ ও নৈতিকতা', 'ডিজাইন থিংকিং ও প্রবলেম সলভিং', 'সময় ও প্রজেক্ট ম্যানেজমেন্ট', 'দ্বন্দ্ব নিরসন ও নেগোসিয়েশন'], ['নেতা মানে ক্ষমতা নয়, সেবা ও আস্থা।', 'বুঝুন → ভাবুন → মডেল বানান → পরীক্ষা করুন।', 'কাজের অগ্রাধিকার ম্যাট্রিক্স (জরুরি vs গুরুত্বপূর্ণ)।', 'উইন-উইন সমাধানের কৌশল।'], ['একজন প্রিয় নেতার ৩টি নৈতিক সিদ্ধান্ত বিশ্লেষণ।', 'স্কুলের একটি বাস্তব সমস্যার প্রোটোটাইপ আইডিয়া।', 'সাপ্তাহিক পড়াশোনার প্রায়োরিটি ছক তৈরি।', '২ দলের বিপরীত মত থেকে যৌথ সমাধানে পৌঁছানো।'], ['সপ্তাহজুড়ে ১টি ছোট টিম বা পরিবারের কাজের নেতৃত্ব দেওয়া।', 'নিজের এলাকার ১টি সমস্যার সমাধান-নোট তৈরি।', 'আগামী ৭ দিনের শীর্ষ ৩টি কাজ নির্ধারণ।', 'মতবিরোধ হলে শান্তভাবে মধ্যস্থতা করার চেষ্টা।']),
    },
  },
  {
    monthNo: 9,
    monthTitleBn: 'মাস ৯: কৃষি, পরিবেশ ও টেকসই জীবন',
    themeBn: 'গাছ লাগানো, প্লাস্টিক বর্জন, পানি রক্ষা ও প্রকৃতি প্রেম',
    focusIconName: 'leaf',
    accentClass: 'text-teal-700',
    badgeClass: 'bg-teal-50 border-teal-200 text-teal-900',
    outcomeByTier: {
      play_nursery: 'গাছ ও প্রাণীর যত্ন নেওয়ার মমতা।',
      grade_1_3: 'ময়লা নির্দিষ্ট ঝুড়িতে ফেলা ও বীজ লাগানো।',
      grade_4_5: 'প্লাস্টিক হ্রাস, বর্জ্য পৃথকীকরণ ও স্কুল বাগান।',
      grade_6_9: 'স্মার্ট কৃষি, জলবায়ু সচেতনতা ও সবুজ উদ্যোগ।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(34, ['গাছ আমাদের বন্ধু', 'পাখি ও প্রাণীর প্রতি দয়া', 'ময়লা ফেলবো ঝুড়িতে', 'সবুজ পাতা ও রঙ খেলা'], ['গাছ আমাদের ছায়া, ফল ও অক্সিজেন দেয়।', 'প্রাণীদের কষ্ট না দিয়ে ভালোবাসা।', 'স্কুল ও বাসা পরিষ্কার রাখা।', 'প্রকৃতির বিভিন্ন পাতা চেনা।'], ['গাছে পানি দেওয়ার আনন্দময় সেশন।', 'প্রাণীর ছবির সাথে ডাক মেলানো।', 'কাগজের টুকরো ঝুড়িতে ফেলার দৌড়।', 'পাতার ছাপ দিয়ে ছবি তৈরি।'], ['বাসার একটি গাছে প্রতিদিন পানি দেবে।', 'কোনো ফুল বা পাতা অকারণে ছিঁড়বে না।', 'চকলেটের খোসা পকেটে রেখে ঝুড়িতে ফেলবে।', 'পাখিদের জন্য ছোট পাত্রে পানি রাখবে।']),
      grade_1_3: makeTierSessions(34, ['টবে বা মাটিতে একটি বীজ বপন', 'পানি বাঁচানোর ৩টি নিয়ম', 'কাগজ ও প্লাস্টিক পুনঃব্যবহার', 'সবুজ ক্লাসরুম শপথ'], ['বীজ থেকে চারা হওয়ার মজার ধাপ।', 'কল বন্ধ রাখা ও বৃষ্টির পানির গুরুত্ব।', 'পুরোনো বোতল দিয়ে পেনসিল হোল্ডার।', 'পরিচ্ছন্নতা সবার দায়িত্ব।'], ['ক্লাসের জানালায়/টবে বীজ রোপণ ডেমো।', 'পানি অপচয় রোধের পোস্টার আঁকা।', 'পুনর্ব্যবহৃত কাগজে কার্ড তৈরি।', 'সবাই মিলে ক্লাসরুম পরিষ্কার উৎসব।'], ['বাড়ির বারান্দা/উঠোনে ১টি গাছ লাগাবে ও নাম দেবে।', 'ব্রাশ করার সময় কল বন্ধ রাখবে।', '১টি পুরোনো জিনিস নতুন কাজে লাগাবে।', 'প্লাস্টিক ব্যাগের বদলে কাপড়ের ব্যাগ মনে করিয়ে দেবে।']),
      grade_4_5: makeTierSessions(34, ['৩-আর (Reduce, Reuse, Recycle)', 'জৈব সার ও ছাদ/আঙ্গিনা কৃষি', 'স্থানীয় জীববৈচিত্র্য জরিপ', 'পরিবেশ সচেতনতা ক্যাম্পেইন'], ['বর্জ্য কমানো, পুনঃব্যবহার ও রিসাইক্লিং পার্থক্য।', 'রান্নাঘরের খোসা থেকে পুষ্টিকর কম্পোস্ট।', 'আমাদের গ্রামের পাখি, গাছ ও পোকামাকড় তালিকা।', 'স্লোগান ও প্ল্যাকার্ড দিয়ে সচেতনতা।'], ['স্কুল বর্জ্য ২টি ভাগে (পচনশীল/অপচনশীল) বাছাই।', 'জৈব সার তৈরির ধাপভিত্তিক চার্ট।', 'মাঠে ৫ মিনিটের প্রকৃতি পর্যবেক্ষণ নোট।', 'সবুজ শপথ পোস্টার ডিজাইন।'], ['বাসায় ১টি পচনশীল বর্জ্যের পাত্র শুরু করতে উৎসাহ।', 'এলাকায় ৫টি পরিচিত গাছের নাম লিখে আনা।', 'একবার ব্যবহারের প্লাস্টিক কমানো।', 'বন্ধু ও পরিবারকে গাছের উপকারিতা বলা।']),
      grade_6_9: makeTierSessions(34, ['জলবায়ু পরিবর্তন ও স্থানীয় প্রভাব', 'স্মার্ট ও জৈব কৃষি পরিকল্পনা', 'বিদ্যুৎ-পানি অডিট প্রোজেক্ট', 'কমিউনিটি গ্রিন ইনিশিয়েটিভ'], ['বাংলাদেশের কৃষি ও নদীতে জলবায়ু পরিবর্তনের ঝুঁকি।', 'কম খরচে নিরাপদ সবজি ও জৈব কীটনাশক ধারণা।', 'নিজের বাসা ও স্কুলে শক্তির অপচয় হিসাব।', 'একটি টেকসই ক্যাম্পেইন পরিচালনার নীলনকশা।'], ['দলীয়ভাবে জলবায়ু-সুরক্ষা সমাধান ম্যাপ তৈরি।', '“আমাদের স্কুল সবজি বাগান” পরিকল্পনা প্রণয়ন।', 'মিনি এনার্জি সেভিং চেকলিস্ট পূরণ।', '৫-দফা সবুজ স্কুল অঙ্গীকার উপস্থাপন।'], ['পরিবারের বিদ্যুৎ বিল কমানোর ৩টি বাস্তব উপায় বের করা।', '১টি সবজির বীজ/চারা পরিচর্যার ৩০ দিনের লগ রাখা।', 'প্লাস্টিক মুক্ত ১টি দিন পালন।', 'সামাজিকভাবে বৃক্ষরোপণের উদ্যোগে যুক্ত হওয়া।']),
    },
  },
  {
    monthNo: 10,
    monthTitleBn: 'মাস ১০: নীতি-নৈতিকতা, পরিবার ও নাগরিক বোধ',
    themeBn: 'সততা, সম্মান, দায়িত্ব ও দেশের প্রতি ভালোবাসা',
    focusIconName: 'shield',
    accentClass: 'text-violet-700',
    badgeClass: 'bg-violet-50 border-violet-200 text-violet-900',
    outcomeByTier: {
      play_nursery: 'সত্য বলা ও বড়দের সম্মান করা।',
      grade_1_3: 'আমানত রক্ষা, ট্রাফিক সিগন্যাল ও লাইন শৃঙ্খলা।',
      grade_4_5: 'নাগরিক অধিকার–দায়িত্ব ও পারিবারিক সেবা।',
      grade_6_9: 'দুর্নীতিমুক্ত মানসিকতা, আইন মানা ও সামাজিক দায়বদ্ধতা।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(38, ['সত্য বলার সাহস', 'মা-বাবা ও শিক্ষকের সম্মান', 'রাস্তায় হাত ধরে চলা', 'জাতীয় পতাকা ও সঙ্গীতের সম্মান'], ['ভুল হলে সত্য বললে সবাই আরও ভালোবাসে।', 'বড়দের কথা শোনা ও সালাম দেওয়া।', 'রাস্তা পার হতে বড়দের হাত ধরা।', 'জাতীয় সঙ্গীতের সময় সোজা হয়ে দাঁড়ানো।'], ['সত্যবাদী রাখাল গল্প অভিনয়।', 'প্রিয় শিক্ষকের জন্য ছোট কার্ড আঁকা।', 'ক্লাসে লাল-সবুজ সিগন্যাল খেলা।', 'সোজা হয়ে জাতীয় সঙ্গীত অনুশীলন।'], ['সত্য বলার ছোট পুরস্কার হিসেবে স্টার অর্জন।', 'সকালে মা-বাবার পা ছুঁয়ে বা সালাম দিয়ে বের হওয়া।', 'একা রাস্তায় দৌড়াবে না।', 'পতাকার রঙ সঠিকভাবে মনে রাখা।']),
      grade_1_3: makeTierSessions(38, ['হারানো জিনিস ফিরিয়ে দেওয়া (আমানত)', 'ট্রাফিক ও রাস্তার নিরাপত্তা', 'বড়দের কাজে সাহায্য করা', 'সবার প্রতি সমান ব্যবহার'], ['অন্যের জিনিস নেওয়ার আগে অনুমতি ও ফিরিয়ে দেওয়া।', 'জেব্রা ক্রসিং ও ফুটপাত ব্যবহারের নিয়ম।', 'বাসায় ছোট ছোট কাজে হাত লাগানো।', 'কাউকে চেহারা বা অবস্থা নিয়ে উপহাস না করা।'], ['সততা স্টোর/হারানো-পাওয়া বাক্স অভিনয়।', 'সিগন্যাল চিহ্ন চেনার কুইজ।', '“বাসার আজকের কাজ” টিক কার্ড তৈরি।', 'বন্ধুত্বের সুন্দর কথা বলার বৃত্ত।'], ['অন্যের জিনিস যত্নে রেখে ফেরত দেবে।', 'রাস্তায় ডানে-বামে দেখে পার হবে।', 'নিজের জুতা, বই ও কাপড় গুছিয়ে রাখবে।', 'নতুন বা শান্ত সহপাঠীর সাথে বন্ধুত্ব করবে।']),
      grade_4_5: makeTierSessions(38, ['আমার অধিকার ও আমার দায়িত্ব', 'ডিজিটাল ও বাস্তব সততা', 'বয়োজ্যেষ্ঠ ও বিশেষ চাহিদাসম্পন্নদের প্রতি শ্রদ্ধা', 'দেশপ্রেমের বাস্তব কাজ'], ['প্রতিটি অধিকারের সাথে একটি দায়িত্ব জড়িত।', 'নকল না করা ও পরীক্ষায় স্বচ্ছতা।', 'সবার প্রতি সহমর্মী ও সহায়ক হওয়া।', 'দেশপ্রেম শুধু কথা নয়—প্রতিদিনের ভালো কাজ।'], ['অধিকার–দায়িত্ব মিলানোর টেবিল।', 'সততার ৩টি কঠিন পরিস্থিতি আলোচনা।', 'সহায়তা করার রোল-প্লে।', '“আমি আমার দেশকে কীভাবে সুন্দর করব” ৫ লাইন।'], ['নিজের একটি ভুলের দায় স্বীকার করে সংশোধন।', 'পরিবারের একজন বয়োজ্যেষ্ঠের সাথে সময় কাটানো।', 'স্কুলের সম্পদ (বেঞ্চ, বোর্ড) নষ্ট হতে দেবে না।', 'সপ্তাহে ১টি নিঃস্বার্থ ভালো কাজ করবে।']),
      grade_6_9: makeTierSessions(38, ['সততা ও দুর্নীতিবিরোধী মানসিকতা', 'আইন মান্য করা ও নাগরিক সচেতনতা', 'পারিবারিক মূল্যবোধ ও কৃতজ্ঞতা', 'স্বেচ্ছাসেবা ও কমিউনিটি কেয়ার'], ['ছোট অসততাই বড় অনিয়মের জন্ম দেয়।', 'সড়ক আইন, ভোক্তা অধিকার ও নাগরিক সেবা।', 'মা-বাবার ত্যাগ ও শ্রমের সম্মান।', 'নিজের এলাকায় ইতিবাচক পরিবর্তন আনা।'], ['নৈতিক দ্বিধা (Ethical Dilemma) গ্রুপ ডিসকাশন।', 'সচেতন নাগরিকের ১০ দফা তৈরি।', 'মা-বাবার প্রতি কৃতজ্ঞতার ১ পৃষ্ঠার চিঠি।', 'স্কুলভিত্তিক মিনি ভলান্টিয়ার পরিকল্পনা।'], ['সপ্তাহজুড়ে ১০০% স্বচ্ছতা ও সময়ানুবর্তিতা।', 'পরিবারের একজন সদস্যকে আন্তরিক ধন্যবাদ দেওয়া।', 'স্থানীয় কোনো ভালো সামাজিক উদ্যোগের খোঁজ নেওয়া।', 'অন্যকে কষ্ট দেয় এমন গুজব/ব্যঙ্গ বন্ধ করা।']),
    },
  },
  {
    monthNo: 11,
    monthTitleBn: 'মাস ১১: সৃজনশীলতা, উপস্থাপনা ও উদ্যোক্তা মানসিকতা',
    themeBn: 'নতুন আইডিয়া তৈরি, ডিজাইন, গল্প বলা ও উদ্যোগ নেওয়া',
    focusIconName: 'sparkles',
    accentClass: 'text-fuchsia-700',
    badgeClass: 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-900',
    outcomeByTier: {
      play_nursery: 'আঁকা, ছড়া বানানো ও কল্পনার বিকাশ।',
      grade_1_3: 'ক্র্যাফট, পোস্টার ও নতুন সমাধান ভাবা।',
      grade_4_5: 'সৃজনশীল গল্প/পণ্য আইডিয়া ও দলীয় উপস্থাপনা।',
      grade_6_9: 'উদ্যোক্তা পিচ, ব্র্যান্ডিং ও সমস্যা-সমাধান প্রোটোটাইপ।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(42, ['রঙের জাদু ও আঙুল ছাপ', 'আমার কল্পনার গল্প', 'কাগজের নৌকা ও পাখি', 'গানের তালে ছন্দ'], ['নিজের ইচ্ছামতো রঙ ও আঁকার স্বাধীনতা।', 'ছবি দেখে মজার গল্প বানানো।', 'হাতের দক্ষতা বাড়াতে কাগজ ভাঁজ।', 'আনন্দের সাথে ছন্দ ও চলাফেরা।'], ['হাত ছাপিয়ে গাছ ও ফুল তৈরি।', '৩টি ছবি সাজিয়ে গল্প বলা।', 'কাগজের নৌকা বানানোর আনন্দ।', 'ছড়া-গান ও হাততালি।'], ['নিজের আঁকা ছবি বাসার দেয়ালে/ফাইলে রাখবে।', 'ঘুমানোর আগে মা-বাবাকে ১টি কাল্পনিক গল্প বলবে।', 'রঙ পেনসিল গুছিয়ে রাখবে।', 'হাসিমুখে সবাইকে নতুন ছড়া শোনাবে।']),
      grade_1_3: makeTierSessions(42, ['কাগজ ও রঙ দিয়ে নতুন সৃষ্টি', '“যদি এমন হতো?” কল্পনা খেলা', 'সুন্দর পোস্টার বানানোর কৌশল', 'মিনি প্রদর্শনী প্রস্তুতি'], ['সাধারণ জিনিসকে সৃজনশীল কাজে লাগানো।', 'নতুন প্রশ্ন করলে নতুন আবিষ্কার হয়।', 'বড় শিরোনাম, ছবি ও কম লেখা।', 'নিজের কাজ আত্মবিশ্বাসের সাথে দেখানো।'], ['বুকমার্ক বা গ্রিটিং কার্ড তৈরি।', 'দলীয়ভাবে “উড়ন্ত স্কুল ব্যাগ” কল্পনা আঁকা।', '“পরিচ্ছন্ন স্কুল” পোস্টার ডিজাইন।', 'পাশের ক্লাসের জন্য মিনি গ্যালারি সাজানো।'], ['বাসার ১টি ফেলনা কাগজ দিয়ে দরকারি জিনিস তৈরি।', 'নিজের তৈরি কার্ড মা-বাবাকে উপহার দেওয়া।', '৩টি “কেন?” প্রশ্ন খাতায় লিখে আনা।', 'সুন্দর হাতের লেখায় নিজের নাম ও শখ সাজানো।']),
      grade_4_5: makeTierSessions(42, ['উদ্ভাবনী সমাধান ভাবনা', 'একটি ছোট পণ্যের ডিজাইন ও দাম', 'গল্প বলার ভিজ্যুয়াল কৌশল', 'মিনি উদ্যোক্তা মেলা রিহার্সাল'], ['আশেপাশের সমস্যা থেকে নতুন আইডিয়া জন্ম নেয়।', 'খরচ, লাভ ও ক্রেতার উপকারের হিসাব।', 'ছবি ও কথা মিলিয়ে আকর্ষণীয় উপস্থাপনা।', 'দলীয় স্টল সাজানো ও ভদ্রভাবে কথা বলা।'], ['দলীয়ভাবে ১টি দৈনন্দিন সমস্যার ২টি সমাধান।', 'একটি হ্যান্ডমেড পণ্যের স্কেচ ও প্রাইস ট্যাগ।', '৩-ছবির কমিক স্ট্রিপ/পোস্টার তৈরি।', '৬০ সেকেন্ডের “আমাদের আইডিয়া” পিচ।'], ['নিজের এলাকায় ১টি ছোট কাজের আইডিয়া লিখে আনা।', 'পরিবারের সাথে ১টি সহজ পণ্যের খরচ হিসাব করা।', 'উপস্থাপনার শুরুটি জোরদার করার অনুশীলন।', 'সবার ভালো আইডিয়াকে প্রশংসা করা।']),
      grade_6_9: makeTierSessions(42, ['বিজনেস আইডিয়া ও ভ্যালু প্রপোজিশন', 'ব্র্যান্ডিং, পোস্টার ও ডিজিটাল মার্কেটিং', 'পিচ ডেক তৈরি ও প্রশ্নোত্তর', 'স্কুল ইনোভেশন ও উদ্যোক্তা পিচ ডে'], ['কে ক্রেতা, কী সমস্যা ও সমাধানটি কেন সেরা।', 'আকর্ষণীয় নাম, লোগো ও সৎ প্রচারণা।', '৩ মিনিটে সমস্যা–সমাধান–খরচ–প্রভাব উপস্থাপন।', 'সমালোচনাকে উন্নতির সুযোগ হিসেবে নেওয়া।'], ['দলীয়ভাবে ১টি লিন ক্যানভাস পূরণ।', 'খাতায়/ডিজিটালি লোগো ও পোস্টার লেআউট।', 'মক জাজদের সামনে ৩ মিনিট পিচ অনুশীলন।', 'চূড়ান্ত আইডিয়া ফিডব্যাক ও স্কোরিং।'], ['স্থানীয় ১ জন সফল ক্ষুদ্র উদ্যোক্তার গল্প শোনা।', 'নিজের আইডিয়ার ১টি সহজ ডেমো প্রস্তুত।', '৩টি সম্ভাব্য প্রশ্নের স্পষ্ট উত্তর তৈরি।', 'পরবর্তী মাসের বার্ষিক প্রদর্শনীর জন্য ফাইনাল প্রস্তুতি।']),
    },
  },
  {
    monthNo: 12,
    monthTitleBn: 'মাস ১২: বাস্তব জীবনের প্রোজেক্ট ও ক্যারিয়ার আবিষ্কার',
    themeBn: 'নিজের শক্তি চেনা, ভবিষ্যৎ স্বপ্ন, বার্ষিক প্রদর্শনী ও উদযাপন',
    focusIconName: 'trophy',
    accentClass: 'text-amber-800',
    badgeClass: 'bg-amber-50 border-amber-300 text-amber-950',
    outcomeByTier: {
      play_nursery: 'সারা বছরের ভালো অভ্যাস ও আত্মবিশ্বাস উদযাপন।',
      grade_1_3: '“বড় হয়ে আমি কী হতে চাই” ও বার্ষিক প্রদর্শনী।',
      grade_4_5: 'ব্যক্তিগত শক্তি চিহ্নিতকরণ ও সফল দলীয় প্রজেক্ট।',
      grade_6_9: 'ক্যারিয়ার রোডম্যাপ, পোর্টফোলিও ও গ্র্যান্ড শোকেস।',
    },
    sessionsByTier: {
      play_nursery: makeTierSessions(46, ['আমি যা যা শিখেছি', 'নানা পেশার মানুষ চেনা', 'প্রিয় বন্ধু ও শিক্ষকের দিন', 'আনন্দময় বার্ষিক উৎসব'], ['নিজের শেখা ভালো কাজগুলো মনে করা।', 'শিক্ষক, ডাক্তার, কৃষক, পাইলট সবার গুরুত্ব।', 'কৃতজ্ঞতা ও ভালোবাসা প্রকাশ।', 'আত্মবিশ্বাসের সাথে পরের শ্রেণিতে যাওয়া।'], ['সারা বছরের ছবি/কাজ সাজিয়ে দেখা।', 'পছন্দের পেশার অভিনয় খেলা।', 'কৃতজ্ঞতার ফুল আঁকা।', 'স্টার সার্টিফিকেট ও করতালি উৎসব।'], ['মা-বাবার সাথে বছরের সেরা ৩টি মুহূর্ত বলা।', 'বড় হয়ে ভালো মানুষ হওয়ার শপথ।', 'নতুন শ্রেণির বই যত্নে রাখার প্রস্তুতি।', 'সবাইকে আন্তরিক ধন্যবাদ জানানো।']),
      grade_1_3: makeTierSessions(46, ['আমার শক্তি ও পছন্দের কাজ', 'আমার স্বপ্নের পেশা ও প্রস্তুতি', 'অভিভাবকের জন্য শোকেস প্রস্তুতি', 'গ্র্যান্ড সেলিব্রেশন ও নতুন লক্ষ্য'], ['কে কী কাজ ভালো পারে তা খুঁজে বের করা।', 'প্রতিটি পেশায় সততা ও পরিশ্রম জরুরি।', 'নিজের সেরা কাজটি গুছিয়ে উপস্থাপন।', 'সফল বছর শেষে নতুন বছরের সংকল্প।'], ['“আমি পারি” তালিকা তৈরি।', 'পছন্দের পেশা নিয়ে ১ মিনিটের ড্রেস/পোস্টার বলা।', 'সেরা খাতা ও ক্র্যাফট ডিসপ্লে সাজানো।', 'বার্ষিক প্রশংসা ও অঙ্গীকার দিবস।'], ['মা-বাবার সাথে নিজের ৩টি ভালো উন্নতি শেয়ার করা।', 'আগামী বছরের জন্য ১টি ভালো অভ্যাস বেছে নেওয়া।', 'পুরোনো বই-খাতা পরিষ্কার করে গুছিয়ে রাখা।', 'ছুটির দিনে নতুন ১টি বই পড়ার পরিকল্পনা।']),
      grade_4_5: makeTierSessions(46, ['আমার শেখার পোর্টফোলিও তৈরি', 'ভবিষ্যতের দক্ষতা ও পেশা আবিষ্কার', 'কমিউনিটি/স্কুল প্রজেক্ট উপস্থাপন', 'বার্ষিক লিডারশিপ উদযাপন'], ['সারা বছরের সেরা কাজ একত্রে সংরক্ষণ।', 'ডিজিটাল, বিজ্ঞান, কৃষি ও সৃজনশীল ক্যারিয়ার।', 'দলের সবার কাজ সুন্দরভাবে তুলে ধরা।', 'আত্মমূল্যায়ন ও পরের বছরের পরিকল্পনা।'], ['ব্যক্তিগত “বছর-সমাপনী অর্জন পাতা” তৈরি।', '৫টি নতুন যুগের পেশা নিয়ে দলীয় আলোচনা।', 'বার্ষিক প্রদর্শনীর টেবিল ও স্ক্রিপ্ট চূড়ান্ত।', 'সেরা টিমওয়ার্ক ও সহায়তা স্বীকৃতি।'], ['নিজের পোর্টফোলিও ফাইল অভিভাবককে দেখানো।', 'পরের শ্রেণির জন্য ৩টি স্পষ্ট লক্ষ্য লেখা।', 'সারা বছর যাঁরা সাহায্য করেছেন তাঁদের ধন্যবাদ দেওয়া।', 'ছুটিতে ১টি নতুন বাস্তব দক্ষতা শেখা।']),
      grade_6_9: makeTierSessions(46, ['ক্যারিয়ার রোডম্যাপ ও লক্ষ্য নির্ধারণ', 'জীবন-দক্ষতা পোর্টফোলিও ও বায়োডাটা ভিত্তি', 'গ্র্যান্ড প্রজেক্ট ও ইনোভেশন শোকেস', 'সমাপনী রিফ্লেকশন ও ভবিষ্যৎ অঙ্গীকার'], ['আগ্রহ, দক্ষতা ও সমাজের প্রয়োজন মিলিয়ে পথ বাছাই।', 'অর্জন, প্রোজেক্ট ও দক্ষতা স্পষ্টভাবে উপস্থাপনের নিয়ম।', 'অভিভাবক ও শিক্ষকদের সামনে বাস্তব প্রজেক্ট প্রদর্শন।', 'আগামী ১ বছরের বৃদ্ধির লক্ষ্য চূড়ান্তকরণ।'], ['৩-বছরের ব্যক্তিগত শিক্ষা ও স্কিল রোডম্যাপ।', '১ পাতার স্টুডেন্ট প্রোফাইল/বায়ো তৈরি।', 'চূড়ান্ত প্রজেক্ট শোকেস ও ফিডব্যাক রাউন্ড।', '“নিজের ভবিষ্যৎ আমি”-কে একটি চিঠি লেখা।'], ['নিজের ক্যারিয়ার রোডম্যাপ পরিবার ও মেন্টরের সাথে আলোচনা।', 'বছরের সেরা ৩টি অর্জন ও ২টি উন্নতির ক্ষেত্র লেখা।', 'একজন জুনিয়র শিক্ষার্থীকে মেন্টর করার পরিকল্পনা।', 'নতুন শিক্ষাবর্ষের প্রথম দিন থেকেই প্রো-মাইন্ডসেট।']),
    },
  },
];

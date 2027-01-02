export interface SchoolDailySchedule {
  ptStartTimeBn: string;
  classStartTimeBn: string;
  breakTimeBn: string;
  dismissalTimeBn: string;
}

export interface ScannerVoiceSettings {
  entryMessageTemplate: string;
  exitMessageTemplate: string;
  updatedAt?: string;
}

export interface SchoolInfo {
  name: string;
  address: string;
  established: string;
  phone: string;
  email: string;
  logoUrl?: string;
  principalSignatureUrl?: string;
  sealUrl?: string;
  dailySchedule?: SchoolDailySchedule;
  scannerVoiceSettings?: ScannerVoiceSettings;
  alwaysLockDevices?: boolean;
  lockUpdatedAt?: string;
  developerDataConfirmedLocked?: boolean;
  developerDataConfirmedAt?: string;
  developerDataConfirmedBy?: string;
  guardianRoadmapResultsEnabled?: boolean;
  guardianRoadmapAllowedExamIds?: string[];
  guardianRoadmapResultsUpdatedAt?: string;
  guardianRoadmapResultsUpdatedBy?: string;
  authorizedGateScannerIds?: string[];
  gateScannerDelegationUpdatedAt?: string;
  gateScannerDelegationUpdatedBy?: string;
  gateScannerDelegationNote?: string;
  honorCrestNotice?: HonorCrestNoticePayload | null;
  activeAcademicYear?: string;
  academicSessionTransition?: AcademicSessionTransitionRecord | null;
  bookDistributionState?: Record<string, BookDistributionYearState>;
  approvedIdCardTemplate?: IdCardTemplateId;
  approvedIdCardTemplateUpdatedAt?: string;
  approvedIdCardTemplateUpdatedBy?: string;
  assemblyAndBellConfig?: import('../data/schoolBellAndAssemblySchedule').SchoolAssemblyAndBellConfig;
}

export type IdCardTemplateId =
  | 'royal_gold'
  | 'emerald_heritage'
  | 'crimson_scholar'
  | 'modern_azure'
  | 'obsidian_executive'
  | 'sunrise_academic';

export interface AcademicSessionPromotionItem {
  studentId: string;
  fromClassId: string;
  fromRoll: number;
  fromSection: string;
  toClassId: string;
  toRoll: number;
  toSection: string;
  meritPosition: number | null;
  grandTotal: number | null;
  isPassed: boolean;
  graduated?: boolean;
}

export interface AcademicSessionTransitionRecord {
  sourceYear: string;
  targetYear: string;
  promotedAt: string;
  promotedBy: string;
  totalStudents: number;
  promotedCount: number;
  graduatedCount: number;
  retainedCount: number;
  items: AcademicSessionPromotionItem[];
}

export interface BookDistributionStudentEntry {
  studentReceived?: boolean;
  guardianReceived?: boolean;
  note?: string;
  updatedAt?: string;
}

export interface BookDistributionYearState {
  targetYear: string;
  responsibleByClass: Record<string, string>;
  entries: Record<string, BookDistributionStudentEntry>;
  updatedAt?: string;
}

export interface Student {
  id: string;
  nameBn: string;
  nameEn?: string;
  roll: number;
  classId: string;
  section: string;
  academicYear: string;
  avatarUrl?: string; // ছবি
  photoUpdatedAt?: string; // ছবি আপডেটের সময় (ISO)
  metaUpdatedAt?: string; // যেকোনো শিক্ষার্থী তথ্য আপডেটের সময় (ISO) — পুরোনো ডেটা দিয়ে ওভাররাইট রোধ করতে
  dob?: string; // জন্ম তারিখ (YYYY-MM-DD)
  birthRegNo?: string; // জন্ম নিবন্ধন নম্বর (১৭ ডিজিট)
  gender?: 'ছাত্র' | 'ছাত্রী';
  bloodGroup?: string;
  religion?: string;

  // পিতা সংক্রান্ত বিস্তারিত তথ্য
  fatherNameBn?: string;
  fatherNameEn?: string;
  fatherAvatarUrl?: string; // পিতার ছবি
  fatherDob?: string;
  fatherBirthRegNo?: string;
  fatherNid?: string;
  fatherPhone?: string;
  fatherOccupation?: string;

  // মাতা সংক্রান্ত বিস্তারিত তথ্য
  motherNameBn?: string;
  motherNameEn?: string;
  motherAvatarUrl?: string; // মাতার ছবি
  motherDob?: string;
  motherBirthRegNo?: string;
  motherNid?: string;
  motherPhone?: string;
  motherOccupation?: string;

  // বাবা-মায়ের জোড়াছবি ও পারিবারিক পরিচয় (আইডি কার্ডের পেছনের অংশের জন্য)
  parentsCoupleAvatarUrl?: string; // বাবা-মায়ের জোড়াছবি
  familyNameBn?: string; // পরিবারের নাম
  houseNameBn?: string; // বাড়ির নাম
  paraNameBn?: string; // পাড়ার নাম
  villageNameBn?: string; // গ্রামের নাম
  wardNoBn?: string; // ওয়ার্ড নং
  unionNameBn?: string; // ইউনিয়ন
  upazilaNameBn?: string; // উপজেলা
  districtNameBn?: string; // জেলা

  // অভিভাবক ও যোগাযোগ
  guardianName?: string;
  guardianRelation?: 'পিতা' | 'মাতা' | 'ভাই' | 'চাচা' | 'অন্যান্য';
  guardianPhone?: string;
  guardianNid?: string;
  emergencyPhone?: string;
  guardianPin?: string; // অভিভাবকের গোপন পিন বা পাসওয়ার্ড
  guardianSignatureUrl?: string; // অভিভাবকের ডিজিটাল স্বাক্ষর (আঙুলে আঁকা বা আপলোড করা PNG)
  unlockEpoch?: number; // রিমোট আনলক ইপক (অফিস থেকে বাড়ানো হলে ডিভাইস আনলক হবে)
  guardianUid?: string; // অভিভাবকের গুগল অ্যাকাউন্ট UID (ঐচ্ছিক ক্লাউড সিঙ্ক)
  guardianUids?: string[]; // একাধিক অভিভাবক ডিভাইসের গুগল UID তালিকা

  // ঠিকানা
  presentAddress?: string; // বর্তমান ঠিকানা (বাড়ি/রাস্তা, ডাকঘর, উপজেলা, জেলা)
  permanentAddress?: string; // স্থায়ী ঠিকানা

  // Backward compatibility fields
  fatherName?: string;
  motherName?: string;

  // পোর্টালে নিজস্ব ড্যাশবোর্ড লগইন ও ব্যক্তিগত প্রগ্রেস ডেটা
  portalUserId?: string; // ইউনিক লগইন আইডি (যেমন: DL-4-01)
  indexNo?: string; // বিদ্যালয়ে রেজিস্টর্ডকৃত ইনডেক্স নম্বর (ঐচ্ছিক)
  futurePlan?: StudentFuturePlan;
  achievements?: StudentAchievement[];
  dreamGallery?: DreamGalleryPhoto[];
  monerBari?: MonerBariData;
  timeManagement?: StudentTimeManagementData;
  academicRoadmap?: StudentAcademicRoadmapData;

  // ডিজিটাল সিকিউরিটি ও স্মার্ট আইডি কিউআর কোড
  securityQrCode?: string; // সিকিউর কিউআর কোড টোকেন
  idCardIssuedYear?: string; // ইস্যুকৃত শিক্ষাবর্ষ (যেমন: '২০২৬')
  idCardValidUntil?: string; // আইডি কার্ডের মেয়াদের শেষ তারিখ (ISO: 'YYYY-MM-DD', যেমন: '2026-12-31')
  retiredSecurityQrCodes?: string[]; // নবায়নের পর বাতিল হওয়া পূর্ববর্তী বছরের QR টোকেনসমূহ
}

export interface DreamGalleryPhoto {
  id: string;
  careerTag: string;
  titleBn: string;
  captionBn?: string;
  imageUrl: string;
  isAiGenerated?: boolean;
  createdAt: string;
}

export interface MonerBariJournalEntry {
  id: string;
  date: string;
  mood: string;
  promptBn?: string;
  contentBn: string;
  createdAt: string;
}

export interface MonerBariEmotionalGoal {
  id: string;
  titleBn: string;
  achieved: boolean;
  createdAt: string;
}

export interface MonerBariMoodLog {
  id: string;
  date: string; // YYYY-MM-DD
  moodId: string;
  moodLabelBn: string;
  confidenceScore?: number; // 1 to 5
  noteBn?: string;
  createdAt: string;
}

export interface MonerBariGratitudeItem {
  id: string;
  date: string; // YYYY-MM-DD
  gratefulForBn: string;
  dailyThoughtBn?: string;
  createdAt: string;
}

export interface MonerBariData {
  moodToday?: string;
  dailyAffirmation?: string;
  favoriteQuote?: string;
  proudMoment?: string;
  gratitudeNote?: string;
  emotionalGoals?: MonerBariEmotionalGoal[];
  journalEntries?: MonerBariJournalEntry[];
  moodHistory?: MonerBariMoodLog[];
  gratitudeLogs?: MonerBariGratitudeItem[];
  updatedAt?: string;
}

export type RoutineBlockCategory =
  | 'study'
  | 'school'
  | 'spiritual'
  | 'health'
  | 'hobby'
  | 'rest';

export type RoutineDayKey =
  | 'sat'
  | 'sun'
  | 'mon'
  | 'tue'
  | 'wed'
  | 'thu'
  | 'fri';

export interface StudentRoutineBlock {
  id: string;
  startTime: string; // HH:MM (24-hour for chronological sort)
  endTime: string;   // HH:MM
  titleBn: string;
  category: RoutineBlockCategory;
  daysOfWeek?: RoutineDayKey[]; // empty or all 7 = daily; subset = weekly specific days
  noteBn?: string;
  completedDates?: string[]; // YYYY-MM-DD dates when marked completed
}

export interface StudentDailyMomentumLog {
  date: string; // YYYY-MM-DD
  completedBlockIds: string[];
  focusedMinutes: number;
  sessionsCount: number;
}

export interface StudentTimeManagementData {
  routineBlocks: StudentRoutineBlock[];
  dailyLogs?: StudentDailyMomentumLog[];
  totalFocusMinutes?: number;
  updatedAt?: string;
}

export type AcademicMilestoneStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'needs_revision';

export interface AcademicSyllabusMilestoneItem {
  status: AcademicMilestoneStatus;
  noteBn?: string;
  updatedAt: string;
}

export interface StudentAcademicRoadmapData {
  milestones: Record<string, AcademicSyllabusMilestoneItem>;
  updatedAt?: string;
}

export interface StudentMilestone {
  id: string;
  title: string;
  targetYear: string;
  category: 'academic' | 'skill' | 'character' | 'sports' | 'other';
  status: 'planned' | 'in_progress' | 'achieved';
  note?: string;
}

export interface StudentFuturePlan {
  dreamCareer: string;
  motto: string;
  focusSubjects?: string[];
  dailyStudyHoursGoal?: number;
  milestones: StudentMilestone[];
  updatedAt?: string;
}

export interface StudentAchievement {
  id: string;
  title: string;
  date: string;
  category: 'academic' | 'sports' | 'cultural' | 'character' | 'memory';
  awardedBy?: string;
  description: string;
  photoUrl?: string;
  createdAt: string;
}

export interface ExamRoutineEntry {
  id: string;
  date: string; // YYYY-MM-DD
  subjectNameBn: string;
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  roomNo?: string;
}

export interface ExamRoutine {
  id: string; // `${classId}__${normalizedExamKey}` or unique id
  classId: string;
  examName: string;
  examDateBannerBn?: string;
  entries: ExamRoutineEntry[];
  updatedAt: string;
}

export interface ExamAttendanceRemainingPaper {
  order: number;
  date: string;
  dateBn: string;
  subjectNameBn: string;
  startTimeBn: string;
  endTimeBn: string;
}

export interface ExamAttendanceScanDetails {
  examName: string;
  classNameBn: string;
  todayOrder: number;
  totalPapers: number;
  subjectNameBn: string;
  examDate: string;
  examDateBn: string;
  startTimeBn: string;
  endTimeBn: string;
  remainingCount: number;
  remainingPapers: ExamAttendanceRemainingPaper[];
  guardianSummaryBn: string;
  matchedExactDate?: boolean;
}

export type GatepassEventType = 'entry' | 'tiffin_out' | 'dismissal' | 'coaching_stay';

export type GatepassPunctualityStatus =
  | 'on_time'
  | 'assembly_window'
  | 'missed_assembly'
  | 'late_class';

export interface GatepassEventMeta {
  eventType: GatepassEventType;
  punctualityStatus?: GatepassPunctualityStatus;
  exactTimeBn?: string;
  isEarlyDismissal?: boolean;
  labelBn?: string;
  announcementBn?: string;
}

export interface SecurityGatepassLog {
  id: string;
  studentId: string;
  portalUserId?: string;
  classId?: string;
  section?: string;
  studentNameBn: string;
  studentRoll: number;
  classNameBn: string;
  action: 'entry' | 'exit';
  scanPurpose?: 'gatepass' | 'exam_attendance';
  examDetails?: ExamAttendanceScanDetails;
  gatepassMeta?: GatepassEventMeta;
  timestamp: string; // ISO string
  serverTimestamp?: number;
  guardianPhone: string;
  voiceDispatched: boolean;
  smsDispatched: boolean;
  status: 'verified' | 'flagged';
  operatorNote?: string;
  studentEtiquetteReply?: string;
  guardianAcknowledged?: boolean;
  acknowledgedAt?: string;
  guardianResponse?: string;
  acknowledgedBy?: string;
}

export type ScannerAuditSource =
  | 'camera_qr'
  | 'manual_input'
  | 'quick_button'
  | 'disambiguation_pick';

export type ScannerAuditOutcome = 'matched' | 'ambiguous' | 'rejected' | 'expired';

export interface ScannerAuditCandidateSummary {
  id: string;
  nameBn: string;
  classNameBn: string;
  roll: number;
  portalId: string;
}

export interface ScannerAuditEvent {
  id: string;
  timestamp: string; // ISO string
  serverTimestamp?: number;
  source: ScannerAuditSource;
  gateAction: 'entry' | 'exit';
  rawPayload: string;
  extractedToken: string;
  outcome: ScannerAuditOutcome;
  matchRuleOrReason: string;
  diagnosticNote: string;
  resolvedStudentId?: string;
  resolvedStudentNameBn?: string;
  resolvedPortalId?: string;
  resolvedClassNameBn?: string;
  resolvedRoll?: number;
  ambiguousCandidates?: ScannerAuditCandidateSummary[];
}

export interface Subject {
  id: string;
  nameBn: string;
  nameEn?: string;
  code?: string;
  classId: string;
  fullMarks: number; // e.g. 100 or 50
  passMarks?: number;
  hasMonthlyExam: boolean; // default true for 80% + 20%
  isOptional?: boolean;
  category?: string;
}

export interface StudentSubjectMark {
  subjectId: string;
  examMarks: number | null; // e.g. out of 100
  calcMarks80: number | null; // 80% of exam mark
  monthlyMarks20: number | null; // 20% from continuous/monthly
  totalMarks: number | null; // calcMarks80 + monthlyMarks20
  letterGrade: string; // A+, A, A-, B, C, D, F
  gradePoint: number; // 5.0, 4.0, etc.
  updatedAt?: string;
  updatedBy?: string;
}

export interface StudentExamRecord {
  id: string; // `${studentId}_${examId}_${year}`
  studentId: string;
  examId: string; // e.g. "term_2"
  academicYear: string;
  classId: string;
  section: string;
  marks: Record<string, StudentSubjectMark>; // subjectId -> mark
  workingDays?: number;
  attendance?: number;
  teacherRemarks?: string;
  updatedAt?: string;
  metaUpdatedAt?: string;
  updatedBy?: string;
}

export interface CalculatedStudentResult {
  student: Student;
  examTitle: string;
  academicYear: string;
  subjectRows: {
    subject: Subject;
    fullMarks: number;
    obtainedMarks: number | null;
    marks80: number | null;
    monthly20: number | null;
    totalObtained: number | null;
    classHighest: number | null;
    letterGrade: string;
    gradePoint: number;
  }[];
  totalFullMarks: number;
  grandTotalObtained: number;
  averageMarks: number;
  gpa: number;
  overallGrade: string;
  meritPosition: number;
  meritPositionBn: string;
  totalWorkingDays: number;
  attendanceDays: number;
  absenceDays: number;
  hasAttendanceRecorded?: boolean;
  hasAnyMarks?: boolean;
  isTotalMarksOnly?: boolean;
  sem1TotalObtained?: number | null;
  sem2TotalObtained?: number | null;
  sem3TotalObtained?: number | null;
  prepMid1?: number | null;
  prepMid2?: number | null;
  teacherRemarks: string;
  isPassed: boolean;
}

export interface SchoolClass {
  id: string;
  nameBn: string;
  nameEn: string;
  numericOrder: number;
  defaultSubjects: Subject[];
}

export interface ExamTerm {
  id: string;
  nameBn: string;
  isDefault?: boolean;
}

export interface SyllabusItem {
  id: string;
  classId: string;
  subjectId: string;
  examId: string;
  title: string;
  chapters: string[];
  description: string;
  referenceBooks?: string;
  marksDistribution?: string;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  classId: string;
  subjectId: string;
  chapter: string;
  title: string;
  content: string; // Markdown or rich text
  authorTeacher?: string;
  tags?: string[];
  createdAt: string;
}

export interface QuestionPaperQuestion {
  id: string;
  type: 'mcq' | 'creative' | 'short' | 'broad';
  questionText: string;
  marks: number;
  // For MCQ
  options?: string[]; // [ 'ক...', 'খ...', 'গ...', 'ঘ...' ]
  correctOption?: number;
  // For Creative (CQ)
  stimulus?: string; // উদ্দীপক
  subQuestions?: { label: string; text: string; marks: number }[]; // ক, খ, গ, ঘ
}

export interface QuestionPaper {
  id: string;
  title: string; // e.g. "২য় সাময়িক পরীক্ষা - ২০২৬"
  classId: string;
  subjectId: string;
  subjectName: string;
  academicYear: string;
  timeAllowed: string; // e.g. "২ ঘণ্টা ৩০ মিনিট"
  fullMarks: number; // e.g. ১০০
  generalInstructions?: string;
  sections: {
    sectionTitle: string; // e.g. "ক-বিভাগ (সৃজনশীল প্রশ্ন)"
    instructions?: string; // e.g. "যেকোনো ৫টি প্রশ্নের উত্তর দাও:"
    questions: QuestionPaperQuestion[];
  }[];
  createdAt: string;
}

export interface SMSLog {
  id: string;
  recipientPhone: string;
  recipientName: string;
  studentRoll?: number;
  className?: string;
  messageType: 'result' | 'notice' | 'attendance' | 'fees' | 'custom';
  messageText: string;
  sentAt: string;
  status: 'sent' | 'delivered' | 'failed';
  channel: 'device_sms' | 'gateway' | 'whatsapp';
}

export interface SMSGatewayConfig {
  provider: 'device_sms' | 'greenweb' | 'bulksmsbd' | 'onnorokom' | 'custom_webhook';
  apiKey?: string;
  senderId?: string; // e.g. "DLIKON_MA"
  webhookUrl?: string;
  balance?: number;
  autoLog: boolean;
}

export interface SMSNoticeTemplate {
  id: string;
  title: string;
  category: 'result' | 'meeting' | 'holiday' | 'fees' | 'exam' | 'general';
  body: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'leave';

export interface DailyAttendanceRecord {
  id: string; // `${classId}_${section || 'all'}_${date}`
  date: string; // YYYY-MM-DD
  academicYear: string;
  classId: string;
  section: string;
  records: Record<
    string,
    {
      status: AttendanceStatus;
      remarks?: string;
    }
  >; // studentId -> { status, remarks }
  updatedAt: string;
}

export interface StudentAttendanceSummary {
  studentId: string;
  student: Student;
  totalWorkingDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  leaveDays: number;
  percentage: number;
  isEligible: boolean;
}

export type CalendarEventType = 'exam' | 'holiday' | 'event' | 'meeting' | 'result' | 'admission';

export interface AcademicCalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  startDate: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD (inclusive, for multi-day events)
  description?: string;
  applicableClasses?: string[]; // classIds or empty for all
  academicYear: string; // e.g. "২০২৬"
  isSchoolClosed: boolean; // whether classes are suspended
  location?: string;
}

// ==================== FEE & BILLING MODULE TYPES ====================

export type FeeCategory =
  | 'monthly_tuition'
  | 'arrears'
  | 'coaching'
  | 'midterm'
  | 'semester'
  | 'electricity_others'
  | 'books_diary_badge'
  | 'admission'
  | 'session'
  | 'exam'
  | 'books'
  | 'ict'
  | 'sports'
  | 'other';

export interface Standard8FeeItem {
  id: string;
  serialBn: string; // '১', '২', etc.
  nameBn: string;
  amount: number;
}

export interface FeeHead {
  id: string;
  nameBn: string;
  category: FeeCategory;
  defaultAmount: number;
  isMonthly: boolean;
  applicableClassIds?: string[];
}

export interface StudentFeeBillItem {
  headId: string;
  nameBn: string;
  month?: string;
  amount: number;
  waiver?: number;
  netAmount: number;
}

export type FeeInvoiceStatus = 'paid' | 'partial' | 'unpaid';

export interface FeeInvoice {
  id: string;
  invoiceNumber: string; // e.g. "INV-2026-001"
  studentId: string;
  studentNameBn: string;
  studentRoll: number;
  classId: string;
  section: string;
  academicYear: string;
  title: string; // e.g. "অক্টোবর ২০২৬ মাসিক বেতন ও পরীক্ষা ফি"
  billMonthYear: string;
  items: StudentFeeBillItem[];
  subtotal: number;
  previousDue: number;
  waiverTotal: number;
  fineAmount: number;
  totalPayable: number;
  paidAmount: number;
  dueAmount: number; // Real-time updated after payment
  status: FeeInvoiceStatus;
  dueDate: string;
  createdAt: string;
  lastPaymentDate?: string;
}

export type PaymentMethod = 'নগদ' | 'বিকাশ' | 'নগদ/রকেট' | 'ব্যাংক' | 'অন্যান্য';

export interface PaymentRecord {
  id: string;
  receiptNumber: string; // e.g. "MR-2026-012"
  invoiceId?: string;
  studentId: string;
  studentNameBn: string;
  studentRoll: number;
  classId: string;
  section: string;
  academicYear: string;
  paidAmount: number;
  amountInWordsBn: string;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  transactionRef?: string;
  collectedBy: string;
  previousTotalDue: number; // পেমেন্ট গ্রহণের পূর্বের বকেয়া
  remainingDue: number; // পেমেন্ট গ্রহণের পর তাৎক্ষণিক অবশিষ্ট বকেয়া
  itemsBreakdown: { nameBn: string; amount: number }[];
  notes?: string;
}

export interface StudentDueSummary {
  student: Student;
  totalBilled: number;
  totalPaid: number;
  totalDue: number;
  invoices: FeeInvoice[];
  receipts: PaymentRecord[];
  status: FeeInvoiceStatus;
  lastPaymentDate?: string;
}

// ==================== 3-PORTAL AUTH & ROLE TYPES ====================

export type PortalRole = 'official' | 'student' | 'employee';

export type StaffCategoryKey =
  | 'education_entrepreneur'
  | 'principal'
  | 'vice_principal'
  | 'accountant_clerk'
  | 'teacher'
  | 'office_assistant'
  | 'ayah'
  | 'night_guard';

export interface StaffAccount {
  id: string;
  staffCode: string; // e.g. 'DL-PRN-01' or 'DL-TCH-01'
  indexNo?: string; // বিদ্যালয়ে রেজিস্টর্ডকৃত ইনডেক্স নম্বর (যেমন: IND-1042)
  role: 'official' | 'employee';
  categoryKey?: StaffCategoryKey;
  nameBn: string;
  nameEn?: string;
  designationBn: string;
  phone: string;
  email?: string;
  password: string;
  department?: 'administration' | 'academic' | 'accounts' | 'security' | 'office';
  assignedClassIds?: string[];
  baseMonthlySalary?: number;
  dailyShiftHours?: number;
  overtimeHourlyRate?: number;
  status: 'active' | 'pending';
  unlockEpoch?: number;
  avatarUrl?: string;
  signatureUrl?: string;
  fatherOrHusbandName?: string;
  motherName?: string;
  dateOfBirth?: string;
  gender?: 'পুরুষ' | 'মহিলা' | 'অন্যান্য';
  bloodGroup?: string;
  nidNumber?: string;
  passportNumber?: string;
  nationality?: string;
  expatCountry?: string;
  presentAddress?: string;
  permanentAddress?: string;
  emergencyContactName?: string;
  emergencyPhone?: string;
  qualification?: string;
  subjectSpecialty?: string;
  experienceYears?: number;
  joiningDate?: string;
  bankAccountInfo?: string;
  bioNote?: string;
  profileUpdatedAt?: string;
  isAlsoTeacher?: boolean;
  isExpatInvestor?: boolean;
  profitSharePct?: number;
  linkedStudentIds?: string[];
  createdAt: string;
}

export interface StaffAttendanceRecord {
  id: string; // `${staffId}_${date}`
  staffId: string;
  staffCode?: string;
  staffNameBn: string;
  designationBn: string;
  date: string; // YYYY-MM-DD
  checkInTime: string;
  checkInMs?: number;
  checkOutTime?: string;
  checkOutMs?: number;
  workedMinutes?: number;
  workedDurationBn?: string;
  action?: 'checkin' | 'checkout';
  status: 'present' | 'late' | 'leave';
  note?: string;
  verificationSource?: 'gate_qr_scanner' | 'official_dashboard' | 'delegated_gate_scanner';
  verifiedByAccountId?: string;
  verifiedByNameBn?: string;
  serverTimestamp?: number;
}

export type StaffLeaveType = 'casual' | 'sick' | 'earned' | 'emergency';

export interface StaffLeaveRequest {
  id: string;
  staffId: string;
  staffCode?: string;
  staffNameBn: string;
  designationBn: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysCount: number;
  leaveType: StaffLeaveType;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffActivityLog {
  id: string;
  staffId: string;
  staffNameBn: string;
  designationBn: string;
  categoryKey: StaffCategoryKey;
  date: string; // YYYY-MM-DD
  title: string;
  details?: string;
  timestamp: string;
}

export interface StaffAttendanceRealtimeEvent {
  eventId: string;
  action: 'checkin' | 'checkout';
  record: StaffAttendanceRecord;
  totalStaffCount: number;
  presentCount: number;
  pendingCount: number;
  messageBn: string;
  receivedAt: number;
}

export interface AdmissionSignupRequest {
  id: string;
  studentNameBn: string;
  classId: string;
  desiredRoll?: number;
  guardianNameBn: string;
  guardianPhone: string;
  password: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface LinkedChildSummary {
  studentId: string;
  nameBn: string;
  classId: string;
  classNameBn: string;
  roll: number;
  portalCode: string;
}

export interface EntrepreneurProfitPayout {
  id: string;
  staffId: string;
  staffNameBn: string;
  monthLabel: string;
  grossCollection: number;
  totalExpense: number;
  netProfit: number;
  sharePct: number;
  payoutAmount: number;
  paymentMethod: 'ব্যাংক ট্রান্সফার' | 'বিকাশ / নগদ' | 'নগদ ক্যাশ' | 'অন্যান্য';
  referenceNote?: string;
  paidAt: string;
  recordedBy: string;
  createdAt: string;
}

export interface PortalAuthSession {
  role: PortalRole;
  accountId: string;
  displayName: string;
  subLabel: string;
  staffCode?: string;
  indexNo?: string;
  designationBn?: string;
  categoryKey?: StaffCategoryKey;
  lockVersion?: number;
  sessionToken?: string;
  linkedChildren?: LinkedChildSummary[];
  isAlsoTeacher?: boolean;
  isExpatInvestor?: boolean;
  profitSharePct?: number;
}

export interface SignupInvite {
  id: string;
  token: string;
  role: PortalRole;
  targetAccountId: string;
  registeredNameBn: string;
  designationBn?: string;
  indexNo: string;
  accountCode: string;
  classId?: string;
  classNameBn?: string;
  roll?: number;
  recipientPhone?: string;
  recipientEmail?: string;
  status: 'pending' | 'used' | 'revoked';
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  createdByName?: string;
}

export interface DevicePresenceRecord {
  id: string;
  accountId: string;
  role: PortalRole;
  portalCode?: string;
  displayName?: string;
  deviceUid?: string;
  inviteId?: string;
  activatedViaInvite?: boolean;
  activatedAt?: string;
  pwaInstalled?: boolean;
  deviceLocked?: boolean;
  audioUnlocked?: boolean;
  cloudConnected?: boolean;
  devicePlatform?: 'Android' | 'iOS' | 'Desktop';
  lastSeenAt: number;
  updatedAtIso?: string;
}

// ==================== DIGITAL LIBRARY MODULE TYPES ====================

export type LibraryCategory =
  | 'ebook'
  | 'pdf_lecture'
  | 'notes'
  | 'question_bank'
  | 'guide';

export type LibraryFileType =
  | 'pdf'
  | 'ebook'
  | 'document'
  | 'presentation'
  | 'image'
  | 'link';

export interface LibraryMaterial {
  id: string;
  title: string;
  description?: string;
  category: LibraryCategory;
  fileType: LibraryFileType;
  classId: string; // 'all' or specific SchoolClass.id
  subjectId?: string;
  subjectNameBn?: string;
  chapter?: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileUrl: string; // '/api/library/file/<id>/<safeName>' or external HTTPS URL
  isExternalUrl?: boolean;
  uploadedBy: string;
  uploadedByRole?: 'official' | 'employee';
  downloadsCount: number;
  academicYear: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExplicitPhotoClearFlags {
  avatarUrl?: boolean;
  fatherAvatarUrl?: boolean;
  motherAvatarUrl?: boolean;
  parentsCoupleAvatarUrl?: boolean;
}

export interface StudentPhotoRegistryEntry {
  studentId: string;
  classId: string;
  roll: number;
  section?: string;
  nameBn?: string;
  avatarUrl?: string;
  fatherAvatarUrl?: string;
  motherAvatarUrl?: string;
  parentsCoupleAvatarUrl?: string;
  photoUpdatedAt?: string;
  updatedAt?: string;
}

export interface ClassPhotoIntegritySummary {
  classId: string;
  classNameBn: string;
  totalStudents: number;
  withStudentPhoto: number;
  withFatherPhoto: number;
  withMotherPhoto: number;
  repairedCount: number;
  invalidCount: number;
}

export interface PhotoIntegrityReport {
  checkedAt: string;
  totalStudents: number;
  totalWithStudentPhoto: number;
  totalRegistryEntries: number;
  repairedCount: number;
  protectedCount: number;
  class1To8TotalStudents: number;
  class1To8WithStudentPhoto: number;
  perClass: ClassPhotoIntegritySummary[];
  serverVerified: boolean;
  message: string;
}

export type HandwritingGradeStatus =
  | 'below_standard'
  | 'needs_improvement'
  | 'satisfactory'
  | 'excellent';

export interface StudentHandwritingAssessment {
  studentId: string;
  status: HandwritingGradeStatus;
  scoreOutOf10?: number;
  noteBn?: string;
  assessedBy: string;
  updatedAt: string;
}

export type StaffCertificateType =
  | 'experience'
  | 'service'
  | 'character'
  | 'partner_recognition';

export interface StaffCertificateDetails {
  certificateType: StaffCertificateType;
  purposeBn?: string;
  refNo?: string;
  issueDate?: string;
  bodyText?: string;
  includePhoto?: boolean;
  approvedAt?: string;
  approvedByPrincipalName?: string;
  approvedByStaffCode?: string;
}

export type RequisitionCategory =
  | 'recruitment'
  | 'purchase'
  | 'maintenance'
  | 'budget_other'
  | 'certificate';

export type StaffRequisitionStatus = 'pending' | 'approved' | 'rejected';

export interface StaffRequisition {
  id: string;
  category: RequisitionCategory;
  title: string;
  description: string;
  estimatedCost?: number;
  urgency: 'normal' | 'urgent';
  requestedByStaffId: string;
  requestedByNameBn: string;
  requestedByDesignationBn: string;
  requestedByStaffCode?: string;
  status: StaffRequisitionStatus;
  reviewedByNameBn?: string;
  reviewNote?: string;
  certificateDetails?: StaffCertificateDetails;
  createdAt: string;
  updatedAt: string;
}

// ==================== CLASSROOM JADUR KAGOJ, TARGETING & DEVELOPMENT SCALING ====================

export type StudentTargetAreaKey =
  | 'handwriting'
  | 'reading_letter'
  | 'lesson_gap'
  | 'homework'
  | 'jadur_kagoj'
  | 'focus';

export type StudentLessonStatus = 'passed' | 'missed';
export type StudentHomeworkStatus = 'done' | 'missed';

export interface StudentDailyTrackingEntry {
  key: string; // `${date}__${studentId}`
  date: string; // YYYY-MM-DD (Asia/Dhaka)
  studentId: string;
  classId: string;
  section?: string;
  jadurKagojBrought?: boolean;
  jadurKagojCompleted?: boolean;
  jadurKagojMissed?: boolean;
  jadurKagojDataEntered?: boolean;
  jadurKagojDataEnteredBy?: string;
  jadurKagojDataEnteredAt?: string;
  lessonStatus?: StudentLessonStatus;
  homeworkStatus?: StudentHomeworkStatus;
  handwritingStatus?: HandwritingGradeStatus;
  handwritingHomeworkSubmitted?: boolean;
  arrivedLate?: boolean;
  attendedPt?: boolean;
  positivePrep?: boolean;
  teacherId?: string;
  teacherNameBn?: string;
  subjectNameBn?: string;
  noteBn?: string;
  updatedAt: string;
}

export type StudentTrackingEventType =
  | 'jadur_kagoj_brought'
  | 'jadur_kagoj_completed'
  | 'jadur_kagoj_missed'
  | 'jadur_kagoj_returned'
  | 'lesson_passed'
  | 'lesson_missed'
  | 'homework_done'
  | 'homework_missed'
  | 'handwriting_flagged'
  | 'handwriting_improved'
  | 'reading_letter_flagged'
  | 'reading_letter_improved'
  | 'behavior_flagged'
  | 'attendance_absent'
  | 'arrived_late'
  | 'on_time'
  | 'pt_attended'
  | 'pt_missed'
  | 'positive_prep'
  | 'target_added'
  | 'target_resolved'
  | 'scale_updated';

export interface StudentTrackingEvent {
  id: string;
  date: string; // YYYY-MM-DD
  studentId: string;
  classId: string;
  section?: string;
  eventType: StudentTrackingEventType;
  summaryBn: string;
  subjectNameBn?: string;
  noteBn?: string;
  teacherId?: string;
  teacherNameBn: string;
  createdAt: string;
}

export interface StudentTargetFlag {
  area: StudentTargetAreaKey;
  active: boolean;
  flaggedByIds: string[];
  flaggedByNames: string[];
  noteBn?: string;
  flaggedAt: string;
  resolvedAt?: string;
  resolvedByNameBn?: string;
}

export interface StudentDevelopmentScales {
  lessonPrep: number; // 1-5
  handwriting: number; // 1-5
  readingLetter?: number; // 1-5 (optional for backward compatibility)
  homework: number; // 1-5
  jadurKagoj: number; // 1-5
  focusBehavior: number; // 1-5
}

export interface StudentDevelopmentProfile {
  studentId: string;
  scales: StudentDevelopmentScales;
  targets: Partial<Record<StudentTargetAreaKey, StudentTargetFlag>>;
  positiveHighlightCount: number;
  lastPositiveNoteBn?: string;
  lastPositiveBy?: string;
  lastPositiveAt?: string;
  teacherGoalNoteBn?: string;
  updatedBy?: string;
  updatedAt: string;
}

// ==================== FINAL MERIT & PROMOTION SLIP (চূড়ান্ত মেধাক্রম পত্র) ====================

export interface PrepExamMarks {
  term1Mid1?: number | null;
  term1Mid2?: number | null;
  term2Mid1?: number | null;
  term2Mid2?: number | null;
  annualMid1?: number | null;
  annualMid2?: number | null;
  updatedAt?: string;
}

export interface StudentFinalMeritSlip {
  id: string; // `${studentId}_${academicYear}`
  studentId: string;
  classId: string;
  section?: string;
  academicYear: string;
  sem1TotalOverride?: number | null;
  sem2TotalOverride?: number | null;
  sem3TotalOverride?: number | null;
  prepExams?: PrepExamMarks;
  meritPositionOverride?: string;
  nextClassNameBn?: string;
  nextRollOverride?: string;
  teacherComment?: string;
  teacherCommentUpdatedAt?: string;
  teacherCommentUpdatedBy?: string;
  guardianCommentEnabled: boolean;
  guardianCommentEnabledAt?: string;
  guardianCommentEnabledBy?: string;
  guardianComment?: string;
  guardianCommentAt?: string;
  guardianCommentBy?: string;
  guardianSignatureUrl?: string; // অভিভাবকের ডিজিটাল স্বাক্ষর (চূড়ান্ত মেধাক্রম পত্রে প্রদর্শিত)
  issueDateBn?: string;
  updatedBy?: string;
  updatedAt: string;
}

export interface FinalMeritStudentSummary {
  student: Student;
  slip: StudentFinalMeritSlip | null;
  sem1Auto: number | null;
  sem2Auto: number | null;
  sem3Auto: number | null;
  sem1Value: number | null;
  sem2Value: number | null;
  sem3Value: number | null;
  grandTotal: number | null;
  autoMeritPosition: number | null;
  autoMeritPositionBn: string;
  meritPositionDisplay: string;
  nextClassDisplay: string;
  autoNextRollBn: string;
  nextRollDisplay: string;
  teacherComment: string;
  guardianCommentEnabled: boolean;
  guardianComment: string;
}

// ==================== MARK ENTRY LIVE TRACKING & PRINCIPAL APPROVAL ====================

export type MarkEntrySubmissionStatus = 'pending_approval' | 'approved' | 'disapproved';

export interface MarkEntrySubmission {
  id: string; // `${examId}__${academicYear}__${classId}__${section || 'all'}__${subjectId}`
  examId: string;
  academicYear: string;
  classId: string;
  section: string;
  subjectId: string;
  subjectNameBn?: string;
  classNameBn?: string;
  examNameBn?: string;
  teacherStaffId: string;
  teacherStaffCode?: string;
  teacherNameBn: string;
  enteredCount: number;
  totalStudents: number;
  status: MarkEntrySubmissionStatus;
  submittedAt: string;
  updatedAt: string;
  teacherNote?: string;
  principalDecisionAt?: string;
  principalNameBn?: string;
  principalStaffCode?: string;
  principalComment?: string;
}

// ==================== DAILY CLASS DIARY (প্রতিদিনের ডাইরী) ====================

export interface DailyClassDiarySubjectEntry {
  subjectId?: string;
  subjectNameBn: string;
  classWorkBn?: string;
  homeWorkBn?: string;
  lessonNoteBn?: string;
}

export interface DailyClassDiaryEntry {
  id: string; // `${date}__${classId}__${section || 'all'}`
  date: string; // YYYY-MM-DD (Asia/Dhaka)
  academicYear: string;
  classId: string;
  section?: string;
  subjects: DailyClassDiarySubjectEntry[];
  generalNoteBn?: string;
  teacherId?: string;
  teacherNameBn: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== HONOR CREST AWARD NOTICE BOARD ====================

export type HonorCrestTierKey = 'play_to_5' | 'six_to_eight';

export type HonorCrestBasisMode = 'combined_3_terms' | 'term_annual' | 'term_2' | 'term_1';

export interface HonorCrestRecipientEntry {
  awardRank: number;
  awardRankBn: string;
  studentId: string;
  portalUserId?: string;
  nameBn: string;
  roll: number;
  section?: string;
  obtainedTotal: number;
  fullMarks: number;
  percentage: number;
  gpa: number;
  overallGrade: string;
  meritPositionDisplay: string;
}

export interface HonorCrestClassGroup {
  classId: string;
  classNameBn: string;
  numericOrder: number;
  tier: HonorCrestTierKey;
  maxSlots: number;
  evaluatedCount: number;
  passedCount: number;
  winners: HonorCrestRecipientEntry[];
}

export interface HonorCrestNoticePayload {
  id: string;
  isPublished: boolean;
  academicYear: string;
  basisMode: HonorCrestBasisMode;
  basisLabelBn: string;
  noticeTitleBn: string;
  ceremonyDateNoteBn?: string;
  noticeBodyBn: string;
  totalRecipients: number;
  groups: HonorCrestClassGroup[];
  publishedAt: string;
  publishedBy: string;
}



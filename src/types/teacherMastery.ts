export type ClassroomModuleKey =
  | 'opening_attention'
  | 'calm_discipline'
  | 'time_transitions'
  | 'active_engagement'
  | 'rescue_situations'
  | 'positive_culture';

export interface ClassroomTechnique {
  id: string;
  moduleKey: ClassroomModuleKey;
  titleBn: string;
  subtitleBn: string;
  whenToUseBn: string;
  durationBn: string;
  materialsBn: string;
  stepsBn: string[];
  readyScriptBn: string;
  avoidBn: string;
  proTipBn: string;
}

export interface ClassroomModuleMeta {
  key: ClassroomModuleKey;
  orderNo: number;
  titleBn: string;
  taglineBn: string;
  accentHex: string;
  bgClass: string;
  borderClass: string;
  badgeClass: string;
}

export interface RescueScenario {
  id: string;
  titleBn: string;
  triggerBn: string;
  calmStepsBn: string[];
  sayThisBn: string;
  neverDoBn: string;
}

export type LessonPlanStatus =
  | 'planned'
  | 'completed'
  | 'partial'
  | 'reteach';

export type LessonPlanReviewStatus =
  | 'pending'
  | 'reviewed'
  | 'exemplary'
  | 'needs_followup';

export interface TeacherLessonPlan {
  id: string;
  teacherId: string;
  teacherNameBn: string;
  teacherDesignationBn?: string;
  date: string; // YYYY-MM-DD
  classId: string;
  classNameBn: string;
  section?: string;
  subjectNameBn: string;
  periodNo: number;
  durationMinutes: number;
  chapterTitleBn: string;
  learningObjectiveBn: string;
  materials: string[];
  attachedStrategyIds: string[];
  warmupMinutes: number;
  warmupPlanBn: string;
  instructionMinutes: number;
  instructionPlanBn: string;
  practiceMinutes: number;
  practicePlanBn: string;
  assessmentMinutes: number;
  assessmentPlanBn: string;
  homeworkBn: string;
  supportNoteBn: string;
  extensionNoteBn?: string;
  status: LessonPlanStatus;
  engagementRating?: number; // 1-5
  reflectionNoteBn?: string;
  reviewStatus?: LessonPlanReviewStatus;
  mentorFeedbackBn?: string;
  reviewedByNameBn?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeacherClassroomProgress {
  teacherId: string;
  teacherNameBn?: string;
  appliedIds: string[];
  masteredIds: string[];
  bookmarkedIds: string[];
  practiceLogs: Array<{
    id: string;
    techniqueId: string;
    date: string;
    classNameBn?: string;
    noteBn: string;
    rating: number; // 1-5
  }>;
  updatedAt: string;
}

export interface LessonPlanTemplate {
  id: string;
  labelBn: string;
  descBn: string;
  durationMinutes: number;
  warmupMinutes: number;
  warmupPlanBn: string;
  instructionMinutes: number;
  instructionPlanBn: string;
  practiceMinutes: number;
  practicePlanBn: string;
  assessmentMinutes: number;
  assessmentPlanBn: string;
  materials: string[];
  attachedStrategyIds: string[];
  supportNoteBn: string;
}

export interface TeacherMasteryServerState {
  lessonPlans: TeacherLessonPlan[];
  progressByTeacher: Record<string, TeacherClassroomProgress>;
}

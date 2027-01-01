import {
  LessonPlanReviewStatus,
  TeacherClassroomProgress,
  TeacherLessonPlan,
  TeacherMasteryServerState,
} from '../types/teacherMastery';
import { getStaffOrOfficialAuthHeaders, safeFetchJson } from '../utils/portalAuthFallback';

const LOCAL_KEY_PLANS = 'dlikon_teacher_lesson_plans_v1';
const LOCAL_KEY_PROGRESS = 'dlikon_teacher_classroom_progress_v1';

function readLocalPlans(): TeacherLessonPlan[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY_PLANS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalPlans(plans: TeacherLessonPlan[]) {
  try {
    localStorage.setItem(LOCAL_KEY_PLANS, JSON.stringify(plans.slice(0, 400)));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalProgressMap(): Record<string, TeacherClassroomProgress> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY_PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalProgressMap(map: Record<string, TeacherClassroomProgress>) {
  try {
    localStorage.setItem(LOCAL_KEY_PROGRESS, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getEmptyProgress(teacherId: string, teacherNameBn?: string): TeacherClassroomProgress {
  return {
    teacherId,
    teacherNameBn,
    appliedIds: [],
    masteredIds: [],
    bookmarkedIds: [],
    practiceLogs: [],
    updatedAt: new Date().toISOString(),
  };
}

function mergePlansById(
  localPlans: TeacherLessonPlan[],
  serverPlans: TeacherLessonPlan[]
): TeacherLessonPlan[] {
  const byId = new Map<string, TeacherLessonPlan>();
  for (const p of localPlans) {
    if (p && p.id) byId.set(p.id, p);
  }
  for (const s of serverPlans) {
    if (!s || !s.id) continue;
    const prev = byId.get(s.id);
    if (!prev || (s.updatedAt || '') >= (prev.updatedAt || '')) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const dCmp = (b.date || '').localeCompare(a.date || '');
    if (dCmp !== 0) return dCmp;
    return (a.periodNo || 0) - (b.periodNo || 0);
  });
}

export async function fetchTeacherMasteryState(): Promise<{
  state: TeacherMasteryServerState;
  syncedWithServer: boolean;
}> {
  const localPlans = readLocalPlans();
  const localProgress = readLocalProgressMap();

  const res = await safeFetchJson('/api/teacher-mastery/state', {
    headers: getStaffOrOfficialAuthHeaders(),
  });

  if (res.reachable && res.ok && res.data?.success) {
    const serverPlans: TeacherLessonPlan[] = Array.isArray(res.data.lessonPlans)
      ? res.data.lessonPlans
      : [];
    const serverProgress: Record<string, TeacherClassroomProgress> =
      res.data.progressByTeacher && typeof res.data.progressByTeacher === 'object'
        ? res.data.progressByTeacher
        : {};

    const mergedPlans = mergePlansById(localPlans, serverPlans);
    const mergedProgress: Record<string, TeacherClassroomProgress> = { ...localProgress };
    for (const [tid, sp] of Object.entries(serverProgress)) {
      const lp = mergedProgress[tid];
      if (!lp || (sp.updatedAt || '') >= (lp.updatedAt || '')) {
        mergedProgress[tid] = sp;
      }
    }

    writeLocalPlans(mergedPlans);
    writeLocalProgressMap(mergedProgress);
    return {
      state: { lessonPlans: mergedPlans, progressByTeacher: mergedProgress },
      syncedWithServer: true,
    };
  }

  return {
    state: {
      lessonPlans: localPlans.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      progressByTeacher: localProgress,
    },
    syncedWithServer: false,
  };
}

export async function saveTeacherLessonPlan(
  plan: TeacherLessonPlan,
  isPreviewMode = false
): Promise<{ saved: TeacherLessonPlan; syncedWithServer: boolean }> {
  const nowIso = new Date().toISOString();
  const nextPlan: TeacherLessonPlan = { ...plan, updatedAt: nowIso };
  const localPlans = readLocalPlans();
  const updatedLocal = mergePlansById(localPlans, [nextPlan]);
  writeLocalPlans(updatedLocal);

  if (isPreviewMode) {
    return { saved: nextPlan, syncedWithServer: false };
  }

  const res = await safeFetchJson('/api/teacher-mastery/lesson-plans/save', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getStaffOrOfficialAuthHeaders(),
    },
    body: JSON.stringify({ plan: nextPlan }),
  });

  if (res.reachable && res.ok && res.data?.success && res.data.plan) {
    const serverPlan: TeacherLessonPlan = res.data.plan;
    writeLocalPlans(mergePlansById(readLocalPlans(), [serverPlan]));
    return { saved: serverPlan, syncedWithServer: true };
  }

  return { saved: nextPlan, syncedWithServer: false };
}

export async function deleteTeacherLessonPlan(
  planId: string,
  isPreviewMode = false
): Promise<{ ok: boolean; syncedWithServer: boolean }> {
  const nextLocal = readLocalPlans().filter((p) => p.id !== planId);
  writeLocalPlans(nextLocal);

  if (isPreviewMode) {
    return { ok: true, syncedWithServer: false };
  }

  const res = await safeFetchJson('/api/teacher-mastery/lesson-plans/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getStaffOrOfficialAuthHeaders(),
    },
    body: JSON.stringify({ planId }),
  });

  return { ok: true, syncedWithServer: Boolean(res.reachable && res.ok && res.data?.success) };
}

export async function reviewTeacherLessonPlan(params: {
  planId: string;
  reviewStatus: LessonPlanReviewStatus;
  mentorFeedbackBn: string;
  reviewerNameBn: string;
  isPreviewMode?: boolean;
}): Promise<{ plan: TeacherLessonPlan | null; syncedWithServer: boolean }> {
  const nowIso = new Date().toISOString();
  const localPlans = readLocalPlans();
  const target = localPlans.find((p) => p.id === params.planId) || null;
  const optimistic: TeacherLessonPlan | null = target
    ? {
        ...target,
        reviewStatus: params.reviewStatus,
        mentorFeedbackBn: params.mentorFeedbackBn.trim(),
        reviewedByNameBn: params.reviewerNameBn,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      }
    : null;

  if (optimistic) {
    writeLocalPlans(mergePlansById(localPlans, [optimistic]));
  }

  if (params.isPreviewMode) {
    return { plan: optimistic, syncedWithServer: false };
  }

  const res = await safeFetchJson('/api/teacher-mastery/lesson-plans/review', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getStaffOrOfficialAuthHeaders(),
    },
    body: JSON.stringify({
      planId: params.planId,
      reviewStatus: params.reviewStatus,
      mentorFeedbackBn: params.mentorFeedbackBn.trim(),
    }),
  });

  if (res.reachable && res.ok && res.data?.success && res.data.plan) {
    const serverPlan: TeacherLessonPlan = res.data.plan;
    writeLocalPlans(mergePlansById(readLocalPlans(), [serverPlan]));
    return { plan: serverPlan, syncedWithServer: true };
  }

  return { plan: optimistic, syncedWithServer: false };
}

export async function saveTeacherClassroomProgress(
  progress: TeacherClassroomProgress,
  isPreviewMode = false
): Promise<{ progress: TeacherClassroomProgress; syncedWithServer: boolean }> {
  const nextProgress: TeacherClassroomProgress = {
    ...progress,
    updatedAt: new Date().toISOString(),
  };
  const map = readLocalProgressMap();
  map[nextProgress.teacherId] = nextProgress;
  writeLocalProgressMap(map);

  if (isPreviewMode) {
    return { progress: nextProgress, syncedWithServer: false };
  }

  const res = await safeFetchJson('/api/teacher-mastery/classroom-progress/save', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getStaffOrOfficialAuthHeaders(),
    },
    body: JSON.stringify({ progress: nextProgress }),
  });

  if (res.reachable && res.ok && res.data?.success && res.data.progress) {
    const sp: TeacherClassroomProgress = res.data.progress;
    const latest = readLocalProgressMap();
    latest[sp.teacherId] = sp;
    writeLocalProgressMap(latest);
    return { progress: sp, syncedWithServer: true };
  }

  return { progress: nextProgress, syncedWithServer: false };
}

import React from 'react';
import { PortalAuthSession } from '../types';
import { CategoryStaffDashboardView } from './CategoryStaffDashboardView';
import { RoutineClassTarget } from './TeacherRoutineReminderCard';

interface EmployeeDashboardViewProps {
  session: PortalAuthSession;
  onNavigate: (tab: string) => void;
  onOpenClassroomTarget?: (target: RoutineClassTarget) => void;
  isDeviceLocked?: boolean;
  onLogout?: () => void;
  onRequestOfficeUnlock?: () => void;
  readOnly?: boolean;
}

export const EmployeeDashboardView: React.FC<EmployeeDashboardViewProps> = ({
  session,
  onNavigate,
  onOpenClassroomTarget,
  isDeviceLocked = false,
  onLogout,
  onRequestOfficeUnlock,
  readOnly = false,
}) => {
  return (
    <CategoryStaffDashboardView
      session={session}
      onNavigate={onNavigate}
      onOpenClassroomTarget={onOpenClassroomTarget}
      isDeviceLocked={isDeviceLocked}
      onLogout={onLogout}
      onRequestOfficeUnlock={onRequestOfficeUnlock}
      readOnly={readOnly}
    />
  );
};

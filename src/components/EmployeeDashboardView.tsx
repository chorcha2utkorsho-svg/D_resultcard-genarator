import React from 'react';
import { PortalAuthSession } from '../types';
import { CategoryStaffDashboardView } from './CategoryStaffDashboardView';

interface EmployeeDashboardViewProps {
  session: PortalAuthSession;
  onNavigate: (tab: string) => void;
  isDeviceLocked?: boolean;
  onLogout?: () => void;
  onRequestOfficeUnlock?: () => void;
  readOnly?: boolean;
}

export const EmployeeDashboardView: React.FC<EmployeeDashboardViewProps> = ({
  session,
  onNavigate,
  isDeviceLocked = false,
  onLogout,
  onRequestOfficeUnlock,
  readOnly = false,
}) => {
  return (
    <CategoryStaffDashboardView
      session={session}
      onNavigate={onNavigate}
      isDeviceLocked={isDeviceLocked}
      onLogout={onLogout}
      onRequestOfficeUnlock={onRequestOfficeUnlock}
      readOnly={readOnly}
    />
  );
};

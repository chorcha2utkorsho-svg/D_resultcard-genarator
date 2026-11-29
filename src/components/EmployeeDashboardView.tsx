import React from 'react';
import { PortalAuthSession } from '../types';
import { CategoryStaffDashboardView } from './CategoryStaffDashboardView';

interface EmployeeDashboardViewProps {
  session: PortalAuthSession;
  onNavigate: (tab: string) => void;
  isDeviceLocked?: boolean;
  onLogout?: () => void;
  onRequestOfficeUnlock?: () => void;
}

export const EmployeeDashboardView: React.FC<EmployeeDashboardViewProps> = ({
  session,
  onNavigate,
  isDeviceLocked = false,
  onLogout,
  onRequestOfficeUnlock,
}) => {
  return (
    <CategoryStaffDashboardView
      session={session}
      onNavigate={onNavigate}
      isDeviceLocked={isDeviceLocked}
      onLogout={onLogout}
      onRequestOfficeUnlock={onRequestOfficeUnlock}
    />
  );
};

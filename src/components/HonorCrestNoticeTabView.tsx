import React, { useState } from 'react';
import { HonorCrestNoticeBoardCard } from './HonorCrestNoticeBoardCard';
import { HonorCrestNoticeGenerator } from './HonorCrestNoticeGenerator';

interface HonorCrestNoticeTabViewProps {
  canManage?: boolean;
}

/**
 * Dedicated Notice Board tab view used across all signed-in workspaces.
 * Conditionally swaps between the card and generator so strictly ONE
 * `.honor-crest-print-portal` node is mounted in document.body at a time.
 */
export const HonorCrestNoticeTabView: React.FC<HonorCrestNoticeTabViewProps> = ({
  canManage = false,
}) => {
  const [showGenerator, setShowGenerator] = useState(false);

  if (canManage && showGenerator) {
    return <HonorCrestNoticeGenerator onBack={() => setShowGenerator(false)} />;
  }

  return (
    <div className="space-y-4">
      <HonorCrestNoticeBoardCard
        variant="dashboard"
        onOpenGenerator={canManage ? () => setShowGenerator(true) : undefined}
      />
    </div>
  );
};

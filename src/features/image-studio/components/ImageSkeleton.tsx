import type { PendingGeneration } from '../types';
import { LOOK } from './prism-look';

export function ImageSkeleton({ item }: { item: PendingGeneration }) {
  const aspectRatio = item.width / item.height;

  return (
    <div
      className={`relative overflow-hidden ${LOOK.pending}`}
      style={{ aspectRatio }}
    >
      {/* Centered label with pulse */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span
          className="text-[11px] text-text-secondary font-medium px-3 py-1"
          style={{ animation: 'skeleton-pulse 2s ease-in-out infinite' }}
        >
          Generating...
        </span>
      </div>
      {/* The thin spectrum line of a tile that is generating (no percent is reported, so it is not a meter) */}
      <div className={LOOK.pendingLine} />
    </div>
  );
}

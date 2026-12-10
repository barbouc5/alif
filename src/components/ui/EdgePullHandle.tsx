import React, { useRef } from 'react';
import { GripHorizontal, GripVertical } from 'lucide-react';
import { useCurriculum } from '../../curriculum/CurriculumContext';

interface EdgePullHandleProps {
  isVisible: boolean;
  onOpen: () => void;
  label: string;
  badgeGlyph?: string;
  icon?: React.ReactNode;
  side?: 'right' | 'left';
  ariaLabel?: string;
  accentColorClass?: string;
}

export const EdgePullHandle: React.FC<EdgePullHandleProps> = ({
  isVisible,
  onOpen,
  label,
  badgeGlyph,
  icon,
  side = 'right',
  ariaLabel,
  accentColorClass = 'text-[#38BDF8]',
}) => {
  const { activeLanguage } = useCurriculum();
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  if (!isVisible) return null;

  const handlePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const swipedOpen =
      (side === 'right' && dx < -28 && Math.abs(dx) > Math.abs(dy)) ||
      (side === 'left' && dx > 28 && Math.abs(dx) > Math.abs(dy)) ||
      (dy < -28 && Math.abs(dy) > Math.abs(dx));

    if (swipedOpen) {
      onOpen();
    }
  };

  const sidePosition =
    side === 'left'
      ? 'left-2 bottom-[76px] md:bottom-auto md:top-1/2 md:-translate-y-1/2'
      : 'right-2 bottom-[76px] md:bottom-auto md:top-1/2 md:-translate-y-1/2';

  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      aria-label={ariaLabel || label}
      className={`fixed ${sidePosition} z-30 min-h-[48px] px-3 py-2 rounded-2xl bg-[#0F172A]/90 hover:bg-[#0F172A] text-white shadow-lg flex items-center gap-1.5 text-xs font-bold backdrop-blur-xs touch-none transition-transform active:scale-[0.97] whitespace-nowrap`}
    >
      <GripVertical className={`w-4 h-4 ${accentColorClass} hidden md:block shrink-0`} />
      <GripHorizontal className={`w-4 h-4 ${accentColorClass} md:hidden shrink-0`} />
      {icon}
      <span>{label}</span>
      {badgeGlyph && (
        <span
          className={`${activeLanguage.typography.fontClass} text-base leading-none text-[#FDE68A]`}
          dir={activeLanguage.readingDirection}
        >
          {badgeGlyph}
        </span>
      )}
    </button>
  );
};

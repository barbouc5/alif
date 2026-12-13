import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { useModalFocus } from './useModalFocus';
import React, { useRef } from 'react';
import { X } from 'lucide-react';

export type PanelPlacement = 'right' | 'left' | 'bottom' | 'top' | 'bottom-md-right' | 'bottom-md-left';

interface SlidingPanelProps {
  id?: string;
  isOpen: boolean;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null;
  title: string;
  subtitle?: string;
  placement?: PanelPlacement;
  widthClass?: string;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}

export const SlidingPanel: React.FC<SlidingPanelProps> = ({
  id,
  isOpen,
  onClose,
  returnFocus,
  title,
  subtitle,
  placement = 'bottom-md-right',
  widthClass = 'md:w-[400px]',
  headerExtra,
  children,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const panelRef = useModalFocus<HTMLElement>(isOpen, onClose, returnFocus);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    const swipeDown = dy > 44 && Math.abs(dy) > Math.abs(dx);
    const swipeUp = dy < -44 && Math.abs(dy) > Math.abs(dx);
    const swipeRight = dx > 44 && Math.abs(dx) > Math.abs(dy);
    const swipeLeft = dx < -44 && Math.abs(dx) > Math.abs(dy);

    if (
      (placement === 'bottom' && swipeDown) ||
      (placement === 'top' && swipeUp) ||
      (placement === 'right' && swipeRight) ||
      (placement === 'left' && swipeLeft) ||
      (placement === 'bottom-md-right' && (swipeDown || swipeRight)) ||
      (placement === 'bottom-md-left' && (swipeDown || swipeLeft))
    ) {
      onClose();
    }
  };

  let positionClasses = '';
  let transformClasses = '';

  if (placement === 'right') {
    positionClasses = `inset-y-0 right-0 ${widthClass} max-w-[92vw] rounded-l-3xl border-l`;
    transformClasses = isOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none';
  } else if (placement === 'left') {
    positionClasses = `inset-y-0 left-0 ${widthClass} max-w-[92vw] rounded-r-3xl border-r`;
    transformClasses = isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none';
  } else if (placement === 'top') {
    positionClasses = 'inset-x-0 top-0 max-h-[82dvh] rounded-b-3xl border-b';
    transformClasses = isOpen ? 'translate-y-0' : '-translate-y-full pointer-events-none';
  } else if (placement === 'bottom') {
    positionClasses = 'inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl border-t';
    transformClasses = isOpen ? 'translate-y-0' : 'translate-y-full pointer-events-none';
  } else if (placement === 'bottom-md-left') {
    positionClasses = `inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl border-t md:inset-y-0 md:right-auto md:left-0 ${widthClass} md:max-w-[92vw] md:max-h-none md:rounded-t-none md:rounded-r-3xl md:border-t-0 md:border-r`;
    transformClasses = isOpen
      ? 'translate-y-0 md:translate-x-0'
      : 'translate-y-full md:translate-y-0 md:-translate-x-full pointer-events-none';
  } else {
    // bottom-md-right
    positionClasses = `inset-x-0 bottom-0 max-h-[82dvh] rounded-t-3xl border-t md:inset-y-0 md:left-auto md:right-0 ${widthClass} md:max-w-[92vw] md:max-h-none md:rounded-t-none md:rounded-l-3xl md:border-t-0 md:border-l`;
    transformClasses = isOpen
      ? 'translate-y-0 md:translate-x-0'
      : 'translate-y-full md:translate-y-0 md:translate-x-full pointer-events-none';
  }

  const isBottomCapable =
    placement === 'bottom' || placement === 'bottom-md-right' || placement === 'bottom-md-left';

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/35 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        id={id}
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal={isOpen}
        aria-label={uiLegacy(title)}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`fixed z-50 bg-white border-[#CBD5E1] shadow-2xl flex flex-col transition-transform duration-200 ease-out ${positionClasses} ${transformClasses}`}
      >
        {/* Drag / Swipe Header */}
        <div
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="shrink-0 touch-none"
        >
          {isBottomCapable && (
            <div className="md:hidden flex justify-center pt-2.5 pb-1">
              <span className="w-12 h-1.5 rounded-full bg-[#CBD5E1]" />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E2E8F0]">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0F172A] truncate">{uiLegacy(title)}</h2>
              {subtitle && (
                <p className="text-xs text-[#64748B] truncate">{uiLegacy(subtitle)}</p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerExtra}
              <button
                type="button"
                onClick={onClose}
                aria-label={uiTranslate("screens.slidingPanel.text001", { p0: title })}
                className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>{uiTranslate("actions.close")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Independently scrollable inner body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-4">
          {children}
        </div>
      </aside>
    </>
  );
};

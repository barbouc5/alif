import React, { useContext } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PedagogicalSubnav, PedagogicalSubnavContext } from './PedagogicalSubnav';

interface ActivityStageProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const ActivityStage: React.FC<ActivityStageProps> = ({
  title,
  subtitle,
  onBack,
  backLabel = 'Retour',
  actions,
  children,
  maxWidthClass = 'max-w-6xl',
}) => {
  const subnav = useContext(PedagogicalSubnavContext);
  const actionButtons = actions && (
    <div className={subnav
      ? 'flex min-w-0 max-w-[55%] shrink-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0'
      : 'flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0'}>
      {actions}
    </div>
  );
  return (
    <section
      className={`h-full w-full ${maxWidthClass} mx-auto px-2.5 sm:px-5 py-2 sm:py-3 flex flex-col min-h-0`}
    >
      <div className={subnav ? 'shrink-0 pb-1' : 'shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2'}>
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg lg:text-xl font-bold text-[#0F172A] truncate leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[11px] sm:text-xs font-medium text-[#64748B] truncate leading-tight">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {subnav ? (
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <PedagogicalSubnav {...subnav} />
            {actionButtons}
          </div>
        ) : actionButtons}
      </div>

      {/* Maximized Central Work Area */}
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </section>
  );
};

import React from 'react';
import { ArrowLeft } from 'lucide-react';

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
  return (
    <section
      className={`h-full w-full ${maxWidthClass} mx-auto px-2.5 sm:px-5 py-2 sm:py-3 flex flex-col min-h-0`}
    >
      {/* Compact Single-Row Activity Context Bar (44-48px) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2">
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

        {actions && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>

      {/* Maximized Central Work Area */}
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </section>
  );
};

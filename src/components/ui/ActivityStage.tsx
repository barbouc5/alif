import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React, { useContext } from 'react';
import { ArrowLeft } from 'lucide-react';
import { LearningInteractionContext } from '../learning/LearningInteractionHost';
import { LearningPage } from '../learning/LearningPage';
import { PedagogicalSubnav, PedagogicalSubnavContext } from './PedagogicalSubnav';

interface ActivityStageProps {
  title: string;
  titleId?: string;
  titleRef?: React.Ref<HTMLHeadingElement>;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function ActivityFooter({ children }: { children: React.ReactNode }) {
  return <footer className="flex shrink-0 flex-wrap items-center justify-center gap-1 pt-1.5">{children}</footer>;
}

export function StandaloneActivityAction({ children }: { children: React.ReactNode }) {
  return useContext(LearningInteractionContext) ? null : children;
}

export const ActivityStage: React.FC<ActivityStageProps> = ({
  title,
  titleId,
  titleRef,
  subtitle,
  onBack,
  backLabel = 'Retour',
  actions,
  footer,
  children,
  maxWidthClass = 'max-w-6xl',
}) => {
  const { legacy: uiLegacy } = useUiLocale();
  const subnav = useContext(PedagogicalSubnavContext);
  const learning = useContext(LearningInteractionContext);
  if (learning) {
    const label = uiLegacy(title);
    const context = uiLegacy(learning.context);
    return <LearningPage title={label} titleId={titleId} heading={titleRef}
      context={context === label ? undefined : context} detail={uiLegacy(subtitle)}
      headerBack={onBack ? { label: backLabel, action: onBack } : undefined}
      headerActions={actions} navigation={learning.navigation} model="workshop" embedded>
      <div className={`mx-auto flex min-h-0 w-full flex-1 flex-col px-2.5 py-1 sm:px-5 sm:py-2 ${maxWidthClass}`}>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-y-contain">{children}</div>
        {footer && <ActivityFooter>{footer}</ActivityFooter>}
      </div>
    </LearningPage>;
  }
  const actionButtons = actions && (
    <div className={subnav
      ? 'flex min-w-0 max-w-[calc(100%_-_6rem)] shrink-0 flex-wrap items-center justify-end gap-1.5'
      : 'flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0'}>
      {actions}
    </div>
  );
  return (
    <section aria-labelledby={titleId}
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
              <h1 id={titleId} ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="text-base sm:text-lg lg:text-xl font-bold text-[#0F172A] break-words leading-tight">
                {uiLegacy(title)}
              </h1>
              {subtitle && (
                <p className="text-[11px] sm:text-xs font-medium text-[#64748B] truncate leading-tight">
                  {uiLegacy(subtitle)}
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
      <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overscroll-y-contain">{children}</div>
      {footer && <ActivityFooter>{footer}</ActivityFooter>}
    </section>
  );
};

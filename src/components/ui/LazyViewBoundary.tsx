import React, { Component, Suspense, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { recordActivityLoadEnd, recordActivityLoadStart } from '../../utils/startupBoot';

export interface LazyViewDescriptor<P extends object> {
  readonly viewKey: string;
  readonly Component: React.FC<P>;
  readonly load: () => Promise<ComponentType<P>>;
  readonly resetForRetry: () => void;
}

/**
 * Wraps React.lazy with lightweight load instrumentation, in-flight deduplication,
 * and genuine retry support if a dynamic chunk fails to load once.
 */
export function createLazyView<P extends object>(
  viewKey: string,
  loader: () => Promise<ComponentType<P>>,
): LazyViewDescriptor<P> {
  let inFlight: Promise<{ default: ComponentType<P> }> | null = null;
  let resolvedDefault: ComponentType<P> | null = null;
  let lazyComponent: React.LazyExoticComponent<ComponentType<P>> | null = null;

  const loadTracked = (): Promise<{ default: ComponentType<P> }> => {
    if (resolvedDefault) {
      return Promise.resolve({ default: resolvedDefault });
    }
    if (inFlight) {
      return inFlight;
    }
    const startMs = recordActivityLoadStart(viewKey);
    inFlight = loader()
      .then((LoadedComponent) => {
        resolvedDefault = LoadedComponent;
        inFlight = null;
        recordActivityLoadEnd(viewKey, startMs, 'loaded');
        return { default: LoadedComponent };
      })
      .catch((error) => {
        inFlight = null;
        lazyComponent = null;
        recordActivityLoadEnd(viewKey, startMs, 'error');
        throw error;
      });
    return inFlight;
  };

  const getLazyComponent = (): React.LazyExoticComponent<ComponentType<P>> => {
    if (!lazyComponent) {
      lazyComponent = React.lazy(loadTracked);
    }
    return lazyComponent;
  };

  const resetForRetry = () => {
    if (!resolvedDefault) {
      inFlight = null;
      lazyComponent = null;
    }
  };

  const LazyTrackedView: React.FC<P> = (props) => {
    if (resolvedDefault) {
      const Resolved = resolvedDefault;
      return <Resolved {...props} />;
    }
    const LazyComponent = getLazyComponent();
    return <LazyComponent {...props} />;
  };

  LazyTrackedView.displayName = `LazyView(${viewKey})`;

  return {
    viewKey,
    Component: LazyTrackedView,
    load: () => loadTracked().then((mod) => mod.default),
    resetForRetry,
  };
}

function detectEnglishLocale(): boolean {
  if (typeof document !== 'undefined' && document.documentElement?.lang) {
    if (document.documentElement.lang.toLowerCase().startsWith('en')) return true;
    if (document.documentElement.lang.toLowerCase().startsWith('fr')) return false;
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('en');
  }
  return false;
}

export interface LazyViewFallbackProps {
  variant?: 'page' | 'modal' | 'inline';
  label?: string;
}

/**
 * Calm, zero-animation fallback for on-demand chunks to avoid layout shifts
 * and GPU wake-ups on low-RAM Android devices.
 */
export const LazyViewFallback: React.FC<LazyViewFallbackProps> = ({
  variant = 'page',
  label,
}) => {
  if (variant === 'modal') {
    return null;
  }

  if (variant === 'inline') {
    return (
      <span
        aria-hidden="true"
        data-alif-lazy-inline-fallback=""
        className="inline-block min-w-[44px] min-h-[44px] rounded-xl bg-[#F1F5F9]"
      />
    );
  }

  const isEn = detectEnglishLocale();
  const message = label ?? (isEn ? 'Opening activity…' : 'Ouverture de l’activité…');

  return (
    <div
      role="status"
      aria-live="polite"
      data-alif-lazy-fallback=""
      className="flex-1 min-h-0 flex items-center justify-center p-4 bg-[#F7F9FC]"
    >
      <div className="w-full max-w-xs rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 text-center shadow-xs">
        <p className="text-sm font-semibold text-[#334155]">{message}</p>
      </div>
    </div>
  );
};

interface LazyErrorBoundaryProps {
  viewKey: string;
  variant?: 'page' | 'modal' | 'inline';
  onBack?: () => void;
  onRetry?: () => void;
  children: ReactNode;
}

interface LazyErrorBoundaryState {
  hasError: boolean;
  retryNonce: number;
}

class LazyChunkErrorBoundary extends Component<LazyErrorBoundaryProps, LazyErrorBoundaryState> {
  constructor(props: LazyErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, retryNonce: 0 };
  }

  static getDerivedStateFromError(): Partial<LazyErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: LazyErrorBoundaryProps): void {
    if (prevProps.viewKey !== this.props.viewKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[AlifLazy] Failed to load "${this.props.viewKey}"`, error, info?.componentStack);
  }

  private handleRetry = (): void => {
    this.props.onRetry?.();
    this.setState((prev) => ({ hasError: false, retryNonce: prev.retryNonce + 1 }));
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return <React.Fragment key={this.state.retryNonce}>{this.props.children}</React.Fragment>;
    }

    const isEn = detectEnglishLocale();

    if (this.props.variant === 'inline') {
      return (
        <button
          type="button"
          data-alif-lazy-retry=""
          onClick={this.handleRetry}
          className="min-w-[44px] min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2 text-xs font-bold text-[#0369A1]"
        >
          {isEn ? 'Retry' : 'Réessayer'}
        </button>
      );
    }

    const card = (
      <div
        role="alert"
        data-alif-lazy-error={this.props.viewKey}
        className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-5 text-center shadow-sm space-y-3"
      >
        <h2 className="text-base font-bold text-[#0F172A]">
          {isEn ? 'Could not open this screen' : 'Impossible d’ouvrir cet écran'}
        </h2>
        <p className="text-sm text-[#475569] leading-relaxed">
          {isEn
            ? 'Your progress and stars are safely preserved. You can try again.'
            : 'Tes progrès et tes étoiles sont conservés. Tu peux réessayer.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            data-alif-lazy-retry=""
            onClick={this.handleRetry}
            className="min-h-[44px] px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold"
          >
            {isEn ? 'Try again' : 'Réessayer'}
          </button>
          {this.props.onBack && (
            <button
              type="button"
              data-alif-lazy-back=""
              onClick={this.props.onBack}
              className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-bold"
            >
              {isEn ? 'Back' : 'Retour'}
            </button>
          )}
        </div>
      </div>
    );

    if (this.props.variant === 'modal') {
      return (
        <div className="fixed inset-0 z-[90] bg-[#0F172A]/40 flex items-center justify-center p-4">
          {card}
        </div>
      );
    }

    return (
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-[#F7F9FC]">
        {card}
      </div>
    );
  }
}

export interface LazyViewBoundaryProps {
  viewKey: string;
  variant?: 'page' | 'modal' | 'inline';
  fallbackLabel?: string;
  onBack?: () => void;
  onRetry?: () => void;
  children: ReactNode;
}

export const LazyViewBoundary: React.FC<LazyViewBoundaryProps> = ({
  viewKey,
  variant = 'page',
  fallbackLabel,
  onBack,
  onRetry,
  children,
}) => (
  <LazyChunkErrorBoundary
    viewKey={viewKey}
    variant={variant}
    onBack={onBack}
    onRetry={onRetry}
  >
    <Suspense fallback={<LazyViewFallback variant={variant} label={fallbackLabel} />}>
      {children}
    </Suspense>
  </LazyChunkErrorBoundary>
);

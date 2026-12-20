import React from 'react';
import { PROGRESS_STORAGE_KEY_V2 } from '../../context/progressStorage';

export interface AppErrorBoundaryProps {
  readonly children: React.ReactNode;
  readonly locale?: 'fr' | 'en';
  readonly onReload?: () => void;
  readonly onError?: (error: Error, info: React.ErrorInfo) => void;
}

interface AppErrorBoundaryState {
  readonly hasError: boolean;
}

interface ErrorBoundaryCopy {
  readonly lang: 'fr' | 'en';
  readonly title: string;
  readonly message: string;
  readonly actionLabel: string;
}

const COPY: Record<'fr' | 'en', ErrorBoundaryCopy> = {
  fr: {
    lang: 'fr',
    title: 'Alif a rencontré un problème inattendu',
    message:
      'Pas d’inquiétude : ta progression, tes étoiles et tes réglages sont conservés.',
    actionLabel: 'Recharger Alif',
  },
  en: {
    lang: 'en',
    title: 'Alif ran into an unexpected problem',
    message:
      'Don’t worry: your progress, stars, and settings are safely preserved.',
    actionLabel: 'Reload Alif',
  },
};

/**
 * Resolves UI language safely without relying on React contexts that may have crashed.
 * Reads stored v2 preference (read-only), then <html lang>, then navigator.language.
 */
export function resolveFallbackUiLocale(explicit?: 'fr' | 'en'): 'fr' | 'en' {
  if (explicit === 'fr' || explicit === 'en') return explicit;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY_V2);
      if (raw) {
        const parsed = JSON.parse(raw) as { uiLocaleId?: unknown };
        if (typeof parsed?.uiLocaleId === 'string') {
          if (parsed.uiLocaleId.toLowerCase().startsWith('en')) return 'en';
          if (parsed.uiLocaleId.toLowerCase().startsWith('fr')) return 'fr';
        }
      }
    }
  } catch {
    // Never fail while rendering an error fallback.
  }
  try {
    if (typeof document !== 'undefined' && document.documentElement?.lang) {
      if (document.documentElement.lang.toLowerCase().startsWith('en')) return 'en';
      if (document.documentElement.lang.toLowerCase().startsWith('fr')) return 'fr';
    }
  } catch {
    // Ignore DOM access issues.
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
      if (navigator.language.toLowerCase().startsWith('en')) return 'en';
    }
  } catch {
    // Ignore navigator access issues.
  }
  return 'fr';
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AlifBoot] Uncaught React render error', error, info.componentStack);
    this.props.onError?.(error, info);
  }

  private handleReload = (): void => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    if (typeof window !== 'undefined' && window.location) {
      window.location.reload();
    }
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const locale = resolveFallbackUiLocale(this.props.locale);
    const copy = COPY[locale];

    return (
      <div
        role="alert"
        lang={copy.lang}
        data-alif-error-boundary=""
        className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex items-center justify-center p-6"
      >
        <div className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm space-y-4">
          <div
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            </svg>
          </div>
          <h1 className="font-display text-xl font-bold text-[#0F172A]">{copy.title}</h1>
          <p className="text-sm leading-relaxed text-[#475569]">{copy.message}</p>
          <button
            type="button"
            data-alif-error-reload=""
            onClick={this.handleReload}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#0284C7] px-5 py-3 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#0369A1] active:scale-[0.99]"
          >
            {copy.actionLabel}
          </button>
        </div>
      </div>
    );
  }
}

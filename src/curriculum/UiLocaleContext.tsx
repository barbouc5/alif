import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { availableUiLocales, createUiTranslator, defaultUiLocale, resolveUiLocale } from './localization';

const defaultValue = { ...createUiTranslator(defaultUiLocale), locale: defaultUiLocale,
  locales: availableUiLocales, selectLocale: (_id: string) => {} };
const UiLocaleContext = createContext(defaultValue);

export function UiLocaleProvider({ id, selectLocale, children }: {
  id?: string;
  selectLocale: (id: string) => void;
  children: ReactNode;
}) {
  const locale = resolveUiLocale(id);
  const translator = useMemo(() => createUiTranslator(locale), [locale]);
  const value = useMemo(() => ({ ...translator, locale, locales: availableUiLocales, selectLocale }),
    [translator, locale, selectLocale]);
  useLayoutEffect(() => {
    document.documentElement.lang = locale.id;
    document.documentElement.dir = locale.direction;
    document.title = translator.t('application.title', undefined, "Alif — Apprendre l'arabe en jouant");
  }, [locale, translator]);
  return <UiLocaleContext.Provider value={value}>{children}</UiLocaleContext.Provider>;
}

export function useUiLocale() {
  return useContext(UiLocaleContext);
}

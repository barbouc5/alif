import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ActivityLaunchResolution } from '../../curriculum/navigationConfig';
import type { Bookmark } from '../../curriculum/programNavigation';
import type { AnnualLocation } from '../../curriculum/annualPlan';
import { stopSpeech } from '../../utils/soundEngine';
import type { ReaderPosition } from '../AnnualProgramPage';
import { closeTopModal } from '../ui/useModalFocus';

type Page =
  | { kind: 'home' }
  | { kind: 'group'; categoryId?: string }
  | { kind: 'activity'; launch: Extract<ActivityLaunchResolution, {ok: true}> }
  | { kind: 'annual'; categoryId?: string; location: AnnualLocation; assessmentId?: string; resume?: Bookmark };

type Visit = Page & { memory: { reader?: ReaderPosition; letter?: string }; key: number; filter?: string; scroll?: number; detailsOpen?: boolean; focus?: string };
const home: Visit = { kind: 'home', key: 0, memory:{} };

export function useVisits(exit: () => void, clearPath: () => void) {
  const serial = useRef(0);
  const stack = useRef<Visit[]>([]);
  const [visit, show] = useState<Visit>(home);
  const current = useRef(visit);
  function change(next: Visit) {
    current.current = next;
    show(next);
  }
  function update(fields: Partial<Pick<Visit, 'filter'>> & { location?: AnnualLocation }) {
    if (current.current.key === visit.key) change({ ...current.current, ...fields });
  }
  function open(page: Page, replace = false) {
    if (current.current.key !== visit.key) return;
    stopSpeech();
    clearPath();
    if (page.kind === 'home') stack.current = [];
    else if (!replace) {
      const focus = document.activeElement?.closest<HTMLElement>('[data-visit]');
      stack.current.push({ ...current.current, focus: focus?.dataset.visit,
        detailsOpen: !!document.querySelector('[data-visit-details][open]'),
        scroll: document.querySelector('[data-visit-scroll]')?.scrollTop });
    }
    change({ ...page, memory:{}, key: ++serial.current });
  }
  function back() {
    if (closeTopModal() || current.current.key !== visit.key) return;
    const previous = stack.current.pop();
    if (!previous) return exit();
    clearPath();
    stopSpeech();
    change(previous);
  }

  useLayoutEffect(() => {
    const details = document.querySelector<HTMLDetailsElement>('[data-visit-details]');
    if (details && visit.detailsOpen) details.open = true;
    const scroll = document.querySelector<HTMLElement>('[data-visit-scroll]');
    if (scroll) scroll.scrollTop = visit.scroll ?? 0;
    const card = visit.focus && Array.from(document.querySelectorAll<HTMLElement>('[data-visit]'))
      .find(el => el.dataset.visit === visit.focus);
    if (card) {
      card.focus({ preventScroll: true });
      const rect = card.getBoundingClientRect();
      const bounds = scroll?.getBoundingClientRect();
      if (bounds && (rect.top < bounds.top || rect.bottom > bounds.bottom)) card.scrollIntoView({ block: 'nearest' });
    } else document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }, [visit.key]);

  const goBack = useRef(back);
  goBack.current = back;
  useEffect(() => {
    const system = () => goBack.current();
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) system();
    };
    // A single browser guard delegates to the same stack, including open panels.
    const guard = () => {
      if (!history.state?.alifGuard) history.pushState({ alifGuard: true }, '');
    };
    const pop = () => { guard(); system(); };
    guard();
    window.addEventListener('alif-back', system);
    window.addEventListener('popstate', pop);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('alif-back', system);
      window.removeEventListener('popstate', pop);
      window.removeEventListener('keydown', escape);
    };
  }, []);
  return { visit, open, update, back };
}

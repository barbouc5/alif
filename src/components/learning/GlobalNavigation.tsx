import { useRef, useState } from 'react';
import { BookOpen, CircleHelp, Puzzle, Menu, Star } from 'lucide-react';
import { useUiLocale } from '../../curriculum/UiLocaleContext';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import { getThemeIcon } from '../ui/BottomPedagogicalNav';
import { SlidingPanel } from '../ui/SlidingPanel';
import { learningControl } from './LearningPage';

export function GlobalNavigation({ categories, activeCategory, isProgram, onCategory, onHome,
  onProgram, onHelp, onProgress, onWorkshops }: {
  categories: readonly ResolvedNavThemeEntry[];
  activeCategory?: string | null;
  isProgram: boolean;
  onCategory: (id: string) => void;
  onHome: () => void;
  onProgram?: () => void;
  onHelp?: () => void;
  onProgress: () => void;
  onWorkshops?: () => void;
}) {
  const { t, legacy } = useUiLocale();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const itemClass = `${learningControl} w-full justify-start border border-slate-100 bg-white text-start aria-[current=page]:bg-sky-50`;
  const iconClass = 'h-5 w-5 shrink-0 text-sky-800';
  const HomeIcon = getThemeIcon('home');
  const title = t('navigation.global');
  function select(action: () => void) {
    close();
    action();
  }

  return <>
    <button ref={trigger} type="button" className="brand" aria-label={title}
      data-global-menu aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? 'alif-global-navigation' : undefined} onClick={() => setOpen(true)}>
      <Menu className={iconClass} aria-hidden="true" />Alif
    </button>
    {open && <SlidingPanel id="alif-global-navigation" isOpen title={title} placement="bottom-md-left"
      onClose={close} returnFocus={() => trigger.current}>
      <nav aria-label={t('navigation.pedagogical')} className="space-y-2">
        <button type="button" className={itemClass} data-global-home onClick={() => select(onHome)}>
          <HomeIcon className={iconClass} />{t('navigation.home')}
        </button>
        {onProgram && <button type="button" className={itemClass} data-global-program
          aria-current={isProgram ? 'page' : undefined} onClick={() => select(onProgram)}>
          <BookOpen className={iconClass} aria-hidden="true" />{t('navigation.annualProgram')}
        </button>}
        {onWorkshops && <button type="button" className={itemClass} data-global-workshops onClick={() => select(onWorkshops)}>
          <Puzzle className={iconClass} />Les ateliers
        </button>}
        {categories.filter(item => item.targetSection !== 'home').map(item => {
          const Icon = getThemeIcon(item.iconId);
          const label = legacy(item.label);
          return <button type="button" key={item.id} data-category-id={item.id} title={label}
            aria-current={activeCategory === item.id ? 'page' : undefined}
            className={itemClass} onClick={() => select(() => onCategory(item.id))}>
            <Icon className={iconClass} />{label}
          </button>;
        })}
        <button type="button" className={itemClass} onClick={() => select(onProgress)}>
          <Star className={iconClass} aria-hidden="true" />{t('navigation.progress')}
        </button>
        {onHelp && <button type="button" className={itemClass} onClick={() => select(onHelp)}>
          <CircleHelp className={iconClass} aria-hidden="true" />{t('screens.pedagogicalSupervisor.text003')}
        </button>}
      </nav>
    </SlidingPanel>}
  </>;
}

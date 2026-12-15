import { useRef, useState } from 'react';
import { BookOpen, ChevronDown, Home, Menu, Settings, Volume2, VolumeX, CircleHelp } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { buildSchoolLevelOptions } from '../../curriculum/curriculumRegistry';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import { AlifAbout } from '../ui/AlifAbout';
import { SlidingPanel } from '../ui/SlidingPanel';
import { learningControl } from './LearningPage';

export function GlobalNavigation({ categories, activeCategory, onCategory, onHome, onProgram, onSettings,
  onAudio, modeLabel, onSound, onHelp, onLevelChange }: {
  categories: readonly ResolvedNavThemeEntry[];
  activeCategory?: string | null;
  onCategory: (id: string) => void;
  onHome: () => void;
  onProgram: () => void;
  onSettings: () => void;
  onAudio: () => void;
  onSound: () => void;
  onHelp?: () => void;
  modeLabel: string;
  onLevelChange: () => void;
}) {
  const { availableCurricula } = useCurriculum();
  const { schoolLevelId, progress, setSchoolLevelId } = useProgress();
  const [panel, setPanel] = useState<'global' | 'levels'>();
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const levelTrigger = useRef<HTMLButtonElement>(null);
  const close = () => setPanel(undefined);
  const itemClass = `${learningControl} w-full justify-start border border-slate-100 bg-white text-left`;
  const Sound = progress.soundEnabled ? Volume2 : VolumeX;
  function select(action: () => void) {
    close();
    action();
  }
  return <header data-alif-shell="learning" className="shrink-0 border-b border-sky-100 bg-white">
    <div className="mx-auto flex min-h-[48px] max-w-6xl items-center justify-between gap-2 px-2 sm:px-4">
      <div className="flex min-w-0 items-center">
        <button ref={menuTrigger} type="button" className={learningControl} aria-label="Menu global"
          aria-haspopup="dialog" aria-expanded={panel === 'global'} onClick={() => setPanel('global')}>
          <Menu className="h-5 w-5 shrink-0 text-sky-800" aria-hidden="true" />
        </button>
        <AlifAbout wordmark />
      </div>
      <div className="flex items-center gap-1">
        <button ref={levelTrigger} type="button" className={`${learningControl} text-[#575d5a]`}
          aria-label={`Changer de niveau, ${schoolLevelId}`} aria-haspopup="dialog" aria-expanded={panel === 'levels'}
          onClick={() => setPanel('levels')}><span className="flex items-center gap-1.5 rounded-full border border-[#d7d9d6] px-3 py-1 text-sm">
            {schoolLevelId}<ChevronDown className="h-4 w-4" aria-hidden="true" />
          </span></button>
        <button type="button" className={learningControl} aria-label="Accueil" onClick={() => select(onHome)}>
          <Home className="h-5 w-5 shrink-0 text-[#181d1a]" aria-hidden="true" />
        </button>
      </div>
    </div>
    {panel === 'global' && <SlidingPanel isOpen title="Menu global" placement="bottom-md-left" onClose={close} returnFocus={() => menuTrigger.current}>
      <nav aria-label="Navigation pédagogique" className="space-y-2">
        <button type="button" className={itemClass} onClick={() => select(onProgram)}>
          <BookOpen className="h-5 w-5 text-sky-800" aria-hidden="true" />Mon programme
        </button>
        {categories.filter(item => item.targetSection !== 'home').map(item => <button type="button" key={item.id}
          data-category-id={item.id} title={item.label} aria-current={activeCategory === item.id ? 'page' : undefined}
          className={`${itemClass} aria-[current=page]:bg-sky-50`} onClick={() => select(() => onCategory(item.id))}>{item.label}</button>)}
        <div className="grid gap-1 border-t border-sky-100 pt-2">
          <button type="button" className={itemClass} onClick={onSound}><Sound className="h-5 w-5" aria-hidden="true" />
            {progress.soundEnabled ? 'Couper le son' : 'Activer le son'}</button>
          <button type="button" className={itemClass} onClick={() => select(onAudio)}>{modeLabel}</button>
          {onHelp && <button type="button" className={itemClass} onClick={() => select(onHelp)}>
            <CircleHelp className="h-5 w-5" aria-hidden="true" />Aide pédagogique</button>}
          <button type="button" className={itemClass} onClick={() => select(onSettings)}>
            <Settings className="h-5 w-5" aria-hidden="true" />Réglages et mode hors ligne</button>
        </div>
      </nav>
    </SlidingPanel>}
    {panel === 'levels' && <SlidingPanel isOpen title="Choisir un niveau" placement="bottom-md-right" onClose={close} returnFocus={() => levelTrigger.current}>
      <div role="group" aria-label="Niveaux disponibles" className="grid grid-cols-4 gap-2">
        {buildSchoolLevelOptions(availableCurricula).map(option => <button key={option.levelId} type="button"
          className={`${learningControl} border border-sky-100 aria-pressed:bg-sky-100`} aria-pressed={schoolLevelId === option.levelId}
          disabled={!option.selectable} onClick={() => {
            close();
            if (option.levelId !== schoolLevelId && setSchoolLevelId(option.levelId)) onLevelChange();
          }}><span>{option.code}</span></button>)}
      </div>
    </SlidingPanel>}
  </header>;
}

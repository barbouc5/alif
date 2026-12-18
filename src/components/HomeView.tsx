import { useUiLocale } from '../curriculum/UiLocaleContext';
import React, { useEffect, useMemo } from 'react';
import {
  ChevronRight, Play, Puzzle,
} from 'lucide-react';
import { getExplorerRank, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { buildSchoolLevelOptions } from '../curriculum/curriculumRegistry';
import { resolveAlphabetConfig } from '../curriculum/activityConfig';
import { resolveHomePresentation } from '../curriculum/navigationConfig';
import type { ActivityInstanceId, CurriculumThemeTarget, SchoolLevelId } from '../curriculum/types';
import {
  checkLiveAvailability,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { Card, FennecSlot, themeIcon, visual } from './learning/NavigationCards';
import { StoryIllustration } from './StoryIllustration';
import { resolveCurriculumNavEntries, getEnabledImplementedActivityIds } from '../curriculum/navigationConfig';
import { useSupervisor } from './ui/SupervisorContext';

export type GameId =
  | 'letter-hunt'
  | 'word-builder'
  | 'calligraphy'
  | 'memory'
  | 'alphabet-order'
  | 'draw-word'
  | 'treasure-chest';
export type AppSection = 'home' | 'games' | 'alphabet' | 'numbers' | 'draw' | 'vocal';

interface HomeViewProps {
  onNavigate: (section: AppSection) => void;
  onStartGame: (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => void;
  onStartActivity?: (
    activityId: ActivityInstanceId,
    options?: { difficultyId?: string; chapter?: number | 'all'; letterId?: string }
  ) => void;
  onOpenSettings: () => void;
  onSchoolLevelChanged?: () => void;
  resumeTitle?: string;
  onOpenAnnualProgram?: () => void;
  onContinueAnnualProgram?: () => void;
  onOpenCategory?: (categoryId: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onStartGame,
  onStartActivity,
  onSchoolLevelChanged,
  resumeTitle,
  onOpenAnnualProgram,
  onContinueAnnualProgram,
  onOpenCategory,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, heritage } = useUiLocale();
  const { progress, schoolLevelId, setSchoolLevelId } = useProgress();
  const { activeCurriculum, availableCurricula } = useCurriculum();
  const supervisorEnabled = useSupervisor()?.preferences.enabled;
  const audioConfig = useAudioConfig();
  const activeAlphabetCount = useMemo(
    () => resolveAlphabetConfig(activeCurriculum).letters.length,
    [activeCurriculum]
  );
  const homePresentation = useMemo(
    () => resolveHomePresentation(activeCurriculum),
    [activeCurriculum]
  );
  const homeText = (key: keyof typeof homePresentation, fallback: string) =>
    heritage(`curricula.${activeCurriculum.metadata.id}.homePresentation.${key}`, fallback);

  const handleTriggerTarget = (target: CurriculumThemeTarget) => {
    if (target.kind === 'category') {
      onOpenCategory?.(target.categoryId);
      return;
    }
    if (target.kind === 'activity') {
      if (onStartActivity) {
        onStartActivity(target.activityId, {
          ...(target.difficultyId !== undefined ? { difficultyId: target.difficultyId } : {}),
          ...(target.chapter !== undefined ? { chapter: target.chapter } : {}),
        });
      }
      return;
    }
    if (target.kind === 'game') {
      onStartGame(
        target.gameId,
        target.chapter !== undefined ? { chapter: target.chapter } : undefined
      );
    } else if (target.kind === 'section') {
      onNavigate(target.section);
    }
  };

  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      void checkLiveAvailability();
    }
  }, [audioConfig.mode]);

  const rank = getExplorerRank(progress.totalEarnedStars);
  const activeCompanion =
    TREASURE_STICKERS.find((s) => s.id === progress.activeCompanionId) ||
    TREASURE_STICKERS[0];
  const showSupervisorAtHome = supervisorEnabled && activeCompanion.illustrationId === 'fox';

  const themes = resolveCurriculumNavEntries(activeCurriculum, activeAlphabetCount, 'home')
    .filter(item => item.targetSection !== 'home');
  const secondary = homePresentation.secondaryCtaTarget;
  const showSecondary = homePresentation.secondaryCtaAvailable &&
    !(secondary.kind === 'category' && themes.some(item => item.id === secondary.categoryId)) &&
    !(secondary.kind === 'activity' && themes.some(item => item.activityIds.length === 1 && item.targetActivityId === secondary.activityId));
  const plan = activeCurriculum.annualPlan;
  const tools = getEnabledImplementedActivityIds(activeCurriculum);
  return <section data-visit-scroll className="alif-scroll home"><div className="alif-wrap">
    <div className="hero">
      {showSupervisorAtHome ? <FennecSlot home /> :
        <StoryIllustration id={activeCompanion.illustrationId} className="fox-slot" />}
      <div><div className="rank" data-supervisor-home-label="">
        {uiLegacy(rank.title)}
        <select data-home-level value={schoolLevelId} aria-label={uiTranslate('navigation.level')} title={uiTranslate('screens.homeView.text004',{p0:activeCurriculum.metadata.labelFr})}
          onChange={async event => {
            if (await setSchoolLevelId(event.currentTarget.value as SchoolLevelId)) onSchoolLevelChanged?.();
          }}>
          {buildSchoolLevelOptions(availableCurricula).map(option =>
            <option key={option.levelId} value={option.levelId} disabled={!option.selectable}>{option.code}</option>)}
        </select>
      </div>
      <h1 tabIndex={-1}>Bonjour !</h1><p>Qu’as-tu envie d’apprendre ?</p></div>
    </div>
    {(onContinueAnnualProgram || homePresentation.primaryCtaAvailable) &&
      <button type="button" className="resume" data-visit="resume" data-program-resume={onContinueAnnualProgram ? true : undefined}
        onClick={onContinueAnnualProgram ?? (() => handleTriggerTarget(homePresentation.primaryCtaTarget))}>
        <Play /><span>{onContinueAnnualProgram ? 'Continuer mon programme' : homeText('primaryCtaLabelFr', homePresentation.primaryCtaLabelFr)}
          {resumeTitle && <small>{resumeTitle}</small>}</span><ChevronRight />
      </button>}
    <nav className="cards" aria-label={uiTranslate('navigation.pedagogical')}>
      {plan && onOpenAnnualProgram && <Card id="program" data-annual-program-entry label="Mon programme"
        art={visual({type:'story',id:'book'})} hint={plan.units.length+' unités'} onClick={onOpenAnnualProgram} />}
      {showSecondary && <Card id="secondary" data-workshops label={homeText('secondaryCtaLabelFr', homePresentation.secondaryCtaLabelFr)}
        art={<Puzzle />} hint={secondary.kind === 'section' ? tools.size+' activités' : undefined}
        onClick={() => handleTriggerTarget(secondary)} />}
      {themes.map(entry => {
        const size = entry.annualCollection?.length ?? entry.activityIds.length;
        return <Card key={entry.id} id={entry.id} data-category-id={entry.id} title={uiLegacy(entry.label)}
          label={uiLegacy(entry.label)} art={themeIcon(entry)}
          hint={!plan && entry.targetSection === 'alphabet' ? progress.masteredLetterIds.length+' / '+activeAlphabetCount+' lettres' : size > 1 ? size + (entry.annualCollection ? ' idées' : ' activités') : 'Commencer'}
          onClick={() => onOpenCategory?.(entry.id)} />;
      })}
    </nav>
  </div></section>;
};

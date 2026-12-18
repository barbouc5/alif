import { Blocks, BookOpen, Flag, LayoutGrid, Mic, NotebookPen, Paintbrush, Puzzle, Search, Trophy } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, type AnnualLocation, type AnnualPlan } from '../../curriculum/annualPlan';
import { lessonStatus, readBookmarks, unitProgress } from '../../curriculum/programNavigation';
import { resolveActivityLaunchTarget, type ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import { AnnualCollectionContents } from '../AnnualCollectionContents';
import { Card, MenuPage, illustrate, visual } from './NavigationCards';

export function ActivityChoices({ entries, category, launch }: {
  entries: readonly string[]; category?: ResolvedNavThemeEntry; launch: (id: string) => void;
}) {
  const { activeCurriculum, getActivityConfig } = useCurriculum();
  const art: Record<string, React.ReactNode> = {
    alphabet: <BookOpen />, numbers: <Blocks />, draw: <Paintbrush />, vocal: <Mic />,
    'letter-hunt': <Search />, 'word-builder': <Puzzle />, memory: <LayoutGrid />,
    'alphabet-order': <Blocks />, 'draw-word': <NotebookPen />, calligraphy: visual({type:'pictogram', id:'pen'}),
    'treasure-chest': visual({type:'pictogram', id:'gift'}),
  };
  return <MenuPage context={activeCurriculum.metadata.code} title={category?.label ?? 'Les ateliers'} prompt="Choisis ton activité !">
    <div className="cards">
      {entries.map(id => {
        const target = resolveActivityLaunchTarget(activeCurriculum, id);
        const label = getActivityConfig(id)?.labelFr;
        return target.ok && label && <Card key={id} id={id} data-activity-id={id} label={label}
          art={illustrate(label, art[target.routeTargetId])} onClick={() => launch(id)} />;
      })}
    </div>
  </MenuPage>;
}

export function ProgramChoices({ plan, level, location, collection, filter, setFilter, open, bookmarkKey }: {
  plan: AnnualPlan; level: string; location: AnnualLocation; collection?: ResolvedNavThemeEntry;
  filter?: string; setFilter: (id?: string) => void; bookmarkKey: string;
  open: (next: AnnualLocation, assessmentId?: string) => void;
}) {
  const { activeLanguage } = useCurriculum();
  const { levelProgress, pedagogicalProgress } = useProgress();
  const passed = pedagogicalProgress.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds ?? [];
  const recent = readBookmarks(bookmarkKey);
  const unit = plan.units.find(u => u.id === location.unitId);
  const assessment = (id: string, label: string, initial = false) =>
    <Card id={id} label={label} art={initial ? <Flag /> : <Trophy />} data-program-assessment={id}
      hint={passed.includes(id) ? 'Réussi' : undefined} onClick={() => open(location,id)} />;
  if (collection?.annualCollection) return <MenuPage context={level} title={collection.label} prompt="Choisis une idée !">
    <AnnualCollectionContents collection={collection} contexts={plan.contexts ?? []} contextId={filter}
      onContext={setFilter} onOpen={(lesson, unitId, _, stepId) => open({ unitId, lessonId: lesson.id, stepId })} />
  </MenuPage>;
  if (unit) return <MenuPage context={level+' · Mon programme'} title={unit.titleFr} prompt="Choisis ta leçon !">
    <div className="cards">
      {unit.sequences.flatMap(s => s.lessons).map((lesson, i) => {
        const status = lessonStatus(lesson,levelProgress);
        const started = status.started || recent.some(item => item.lessonId === lesson.id);
        return <Card key={lesson.id} id={lesson.id} data-program-lesson={lesson.id} label={lesson.titleFr}
          badge={'Leçon '+(i+1)} hint={status.passed ? 'Bilan réussi' : status.finished ? 'Parcourue' : started ? 'Déjà ouverte' : 'À découvrir'}
          onClick={() => open({ unitId:unit.id, lessonId:lesson.id, stepId:lesson.learningSteps?.[0]?.id })} />;
      })}
      {assessment(unit.assessment.id, 'Bilan de l’unité')}
    </div>
    <details className="mt-4"><summary>Objectif de l’unité</summary>
      <p lang={activeLanguage.bcp47} dir={activeLanguage.readingDirection}>{unit.titleAr}</p><p>{unit.objectiveFr}</p>
      {unit.sequences.map(s => <p key={s.id}>{s.titleFr}</p>)}
    </details>
  </MenuPage>;
  return <MenuPage context={level} title="Mon programme" prompt="Choisis ton aventure !">
    <div className="program"><div className="cards">
      {plan.units.map(u => {
        const lessons = u.sequences.flatMap(s => s.lessons);
        return <Card key={u.id} id={u.id} data-program-unit={u.id} label={u.titleFr}
          hint={lessons.length+(lessons.length === 1 ? ' leçon' : ' leçons')}
          ratio={unitProgress(lessons,levelProgress).ratio} onClick={() => open({ unitId:u.id })} />;
      })}
    </div>
    <h2>Mes repères</h2>
    <div className="cards">
      {assessment(plan.diagnostic.id, 'Évaluation de départ', true)}
      {assessment(plan.finalAssessment.id, 'Bilan du niveau')}
    </div></div>
    <details className="mt-4"><summary>Pour l’adulte</summary>
      <p>{plan.approachFr}</p>
      <ul>{plan.prerequisitesFr.map(text => <li key={text}>{text}</li>)}</ul>
      {plan.units.map(u => {
        const lessons = u.sequences.flatMap(s => s.lessons);
        const {passed, started} = unitProgress(lessons, levelProgress, recent);
        const count = lessons.map(l => lessonStatus(l,levelProgress));
        return <p key={u.id}>{u.titleFr} · {started}/{lessons.length} commencées · {count.reduce((n,x)=>n+x.exercises,0)}/{count.reduce((n,x)=>n+x.total,0)} exercices réussis · {passed}/{lessons.length} bilans réussis</p>;
      })}
    </details>
  </MenuPage>;
}

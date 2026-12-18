import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { BookMarked, PencilLine, Gamepad2, Headphones, MapPin, MessageCircle, Newspaper, Search, Users } from 'lucide-react';
import { WordVisual } from '../WordVisual';
import { useSupervisor } from '../ui/SupervisorContext';
import type { AlifVisualKind } from '../../utils/alifWordBank';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import { getThemeIcon } from '../ui/BottomPedagogicalNav';

export function visual(visual: AlifVisualKind) {
  return <WordVisual visual={visual} className="h-full w-full object-contain" />;
}

// A suggestion for artwork only. Titles never determine routing or eligibility.
export function illustrate(title: string, fallback: ReactNode = <BookMarked />) {
  if (/biblioth|livre|lecture/i.test(title)) return visual({ type:'story', id:'book' });
  if (/écri|révis|transfor|copie|dessin/i.test(title)) return visual({ type:'pictogram', id:'pen' });
  if (/écout|voyelle|son |entend|dictée/i.test(title)) return <Headphones />;
  if (/étiquette|objet perdu/i.test(title)) return visual({ type:'pictogram', id:'gift' });
  if (/maison|quotidien/i.test(title)) return visual({ type:'story', id:'house' });
  if (/jardin|nature/i.test(title)) return visual({ type:'story', id:'tree' });
  if (/dans la classe/i.test(title)) return <img src="/visuals/shared/vis_p1_haqiba.svg" alt="" />;
  if (/classe|école/i.test(title)) return visual({ type:'pictogram', id:'chair' });
  if (/trajet|chemin/i.test(title)) return <MapPin />;
  if (/marché|vocabulaire/i.test(title)) return visual({ type:'story', id:'apple' });
  if (/repas/i.test(title)) return visual({ type:'pictogram', id:'bread' });
  if (/eau/i.test(title)) return visual({ type:'pictogram', id:'water' });
  if (/jeu|jouet/i.test(title)) return visual({ type:'pictogram', id:'ball' });
  if (/journal|publ|information/i.test(title)) return <Newspaper />;
  if (/ami|famille|entraide/i.test(title)) return <Users />;
  if (/parl|demande|oral|dialogue/i.test(title)) return <MessageCircle />;
  if (/indice|vérifi|trouv/i.test(title)) return <Search />;
  return fallback;
}

export function themeIcon(entry: ResolvedNavThemeEntry) {
  if (entry.iconId === 'pen-tool') return <PencilLine />;
  if (/mini.jeux/i.test(entry.label)) return <Gamepad2 />;
  const Icon = getThemeIcon(entry.iconId);
  return /écout|quotidien|vocabulaire/i.test(entry.label) ? illustrate(entry.label) : <Icon />;
}

export function Card({ label, art, hint, badge, ratio, id, ...button }: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string; art?: ReactNode; hint?: string; badge?: string; ratio?: number; id: string;
}) {
  return <button type="button" aria-label={hint ? label + " — " + hint : label} {...button} data-visit={id} className="card">
    {badge && <b>{badge}</b>}
    <span className="symbol" aria-hidden="true">{art ?? illustrate(label)}</span>
    <span>{label}</span>{hint && <small>{hint}</small>}
    {ratio !== undefined && <span className="progress" aria-label={ratio+' % des bilans de leçon réussis'}>
      <span><i style={{width:ratio+'%'}} /></span>{ratio}%
    </span>}
  </button>;
}

export function FennecSlot({ home = false }: { home?: boolean }) {
  return useSupervisor()?.preferences.enabled
    ? <div aria-hidden="true" className="fox-slot" data-supervisor-home-anchor={home || undefined}
        data-supervisor-learning-anchor={!home || undefined} /> : null;
}

export function MenuPage({ context, title, prompt, children }: {
  context: string; title: string; prompt: string; children: ReactNode;
}) {
  return <section data-visit-scroll className="alif-scroll"><div className="alif-wrap">
    <div className="heading"><div><small>{context}</small><h1 tabIndex={-1}>{title}</h1><p>{prompt}</p></div>
      <FennecSlot /></div>
    {children}
  </div></section>;
}

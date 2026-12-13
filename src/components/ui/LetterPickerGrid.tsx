import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React, { useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../../data/arabicCurriculum';
import { useCurriculum } from '../../curriculum/CurriculumContext';

type LetterFilter = 'all' | 'todo' | 'done';

interface LetterPickerGridProps {
  selectedId: string;
  onSelect: (letter: ArabicLetter, index: number) => void;
  completedIds?: string[];
  showFilterTabs?: boolean;
  letters?: readonly ArabicLetter[];
}

export const LetterPickerGrid: React.FC<LetterPickerGridProps> = ({
  selectedId,
  onSelect,
  completedIds = [],
  showFilterTabs = false,
  letters = ARABIC_LETTERS,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { activeLanguage } = useCurriculum();
  const [filter, setFilter] = useState<LetterFilter>('all');

  const items = useMemo(() => {
    const mapped = letters.map((letter, index) => ({ letter, index }));
    if (filter === 'todo') {
      return mapped.filter(({ letter }) => !completedIds.includes(letter.id));
    }
    if (filter === 'done') {
      return mapped.filter(({ letter }) => completedIds.includes(letter.id));
    }
    return mapped;
  }, [letters, filter, completedIds]);

  return (
    <div className="space-y-3">
      {showFilterTabs && (
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F5F9] rounded-xl">
          {(
            [
              { id: 'all', label: `Toutes (${letters.length})` },
              { id: 'todo', label: 'À découvrir' },
              { id: 'done', label: 'Acquises' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[42px] px-2 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#0369A1] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {uiLegacy(tab.label)}
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="py-8 text-center text-sm text-[#64748B]">{uiTranslate("screens.letterPickerGrid.text001")}</div>
      ) : (
        <div className="grid grid-cols-4 gap-2" dir={activeLanguage.readingDirection}>
          {items.map(({ letter, index }) => {
            const isSelected = letter.id === selectedId;
            const isCompleted = completedIds.includes(letter.id);
            return (
              <button
                key={letter.id}
                type="button"
                onClick={() => onSelect(letter, index)}
                className={`relative min-h-[60px] rounded-xl border flex flex-col items-center justify-center py-1.5 px-1 transition-colors active:scale-[0.97] ${
                  isSelected
                    ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                    : isCompleted
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
                }`}
              >
                <span className={`${activeLanguage.typography.fontClass} text-2xl font-bold leading-none mb-0.5`}>
                  {letter.letter}
                </span>
                <span className="text-[11px] font-semibold truncate max-w-full" dir="ltr">
                  {uiLegacy(letter.nameFr)}
                </span>
                {isCompleted && (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-[#059669] absolute top-1 left-1"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

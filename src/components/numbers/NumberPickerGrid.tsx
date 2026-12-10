import React from 'react';
import { ArabicNumberItem } from '../../data/arabicNumbersCurriculum';
import { useCurriculum } from '../../curriculum/CurriculumContext';

interface NumberPickerGridProps {
  numbers: readonly ArabicNumberItem[];
  selectedValue: number;
  onSelect: (item: ArabicNumberItem) => void;
}

/**
 * Compact scrollable Western-numeral selector grid inside SlidingPanel,
 * preserving full touch usability on small phones & Fire 7 Kids even in 0–20 mode.
 */
export const NumberPickerGrid: React.FC<NumberPickerGridProps> = ({
  numbers,
  selectedValue,
  onSelect,
}) => {
  const { activeLanguage } = useCurriculum();
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" dir="ltr">
      {numbers.map((item) => {
        const isSelected = item.value === selectedValue;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            aria-pressed={isSelected}
            className={`min-h-[68px] px-2 py-2 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-[0.97] ${
              isSelected
                ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1] shadow-xs'
                : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#0284C7] text-[#0F172A]'
            }`}
          >
            <span
              dir="ltr"
              className="text-2xl font-extrabold leading-none tabular-nums [unicode-bidi:isolate]"
            >
              {item.display}
            </span>
            <span
              dir={activeLanguage.readingDirection}
              className={`${activeLanguage.typography.fontClass} text-sm font-bold text-[#475569] leading-tight truncate max-w-full`}
            >
              {item.arabicName}
            </span>
          </button>
        );
      })}
    </div>
  );
};

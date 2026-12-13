import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React from 'react';

export type CountingThemeId = 'apple' | 'chick' | 'star' | 'fish' | 'butterfly' | 'flower';

export interface CountingThemeDefinition {
  id: CountingThemeId;
  labelPluralFr: string;
  questionFr: string;
  zeroQuestionFr: string;
  accentBg: string;
  accentBorder: string;
  tenGroupBg: string;
  tenGroupBorder: string;
  tenGroupLabelColor: string;
}

export const COUNTING_THEMES: readonly CountingThemeDefinition[] = [
  {
    id: 'apple',
    labelPluralFr: 'pommes',
    questionFr: 'Combien y a-t-il de pommes ?',
    zeroQuestionFr: 'Combien y a-t-il de pommes dans le panier ?',
    accentBg: 'bg-[#FEF2F2]/60',
    accentBorder: 'border-[#FECACA]',
    tenGroupBg: 'bg-[#FFF1F2]/75',
    tenGroupBorder: 'border-[#FDA4AF]',
    tenGroupLabelColor: 'text-[#BE123C]',
  },
  {
    id: 'chick',
    labelPluralFr: 'poussins',
    questionFr: 'Combien y a-t-il de poussins ?',
    zeroQuestionFr: 'Combien y a-t-il de poussins dans le panier ?',
    accentBg: 'bg-[#FFFBEB]/70',
    accentBorder: 'border-[#FDE68A]',
    tenGroupBg: 'bg-[#FEF9C3]/65',
    tenGroupBorder: 'border-[#FCD34D]',
    tenGroupLabelColor: 'text-[#B45309]',
  },
  {
    id: 'star',
    labelPluralFr: 'étoiles',
    questionFr: 'Combien y a-t-il d’étoiles ?',
    zeroQuestionFr: 'Combien y a-t-il d’étoiles dans le panier ?',
    accentBg: 'bg-[#FEFCE8]/70',
    accentBorder: 'border-[#FEF08A]',
    tenGroupBg: 'bg-[#FEF3C7]/65',
    tenGroupBorder: 'border-[#FBBF24]',
    tenGroupLabelColor: 'text-[#B45309]',
  },
  {
    id: 'fish',
    labelPluralFr: 'poissons',
    questionFr: 'Combien y a-t-il de poissons ?',
    zeroQuestionFr: 'Combien y a-t-il de poissons dans le panier ?',
    accentBg: 'bg-[#F0F9FF]/75',
    accentBorder: 'border-[#BAE6FD]',
    tenGroupBg: 'bg-[#E0F2FE]/70',
    tenGroupBorder: 'border-[#7DD3FC]',
    tenGroupLabelColor: 'text-[#0369A1]',
  },
  {
    id: 'butterfly',
    labelPluralFr: 'papillons',
    questionFr: 'Combien y a-t-il de papillons ?',
    zeroQuestionFr: 'Combien y a-t-il de papillons dans le panier ?',
    accentBg: 'bg-[#F5F3FF]/70',
    accentBorder: 'border-[#DDD6FE]',
    tenGroupBg: 'bg-[#EDE9FE]/70',
    tenGroupBorder: 'border-[#C4B5FD]',
    tenGroupLabelColor: 'text-[#6D28D9]',
  },
  {
    id: 'flower',
    labelPluralFr: 'fleurs',
    questionFr: 'Combien y a-t-il de fleurs ?',
    zeroQuestionFr: 'Combien y a-t-il de fleurs dans le panier ?',
    accentBg: 'bg-[#ECFDF5]/70',
    accentBorder: 'border-[#A7F3D0]',
    tenGroupBg: 'bg-[#D1FAE5]/65',
    tenGroupBorder: 'border-[#6EE7B7]',
    tenGroupLabelColor: 'text-[#047857]',
  },
] as const;

export function getCountingTheme(themeId: CountingThemeId): CountingThemeDefinition {
  return COUNTING_THEMES.find((t) => t.id === themeId) || COUNTING_THEMES[0];
}

export function pickRandomCountingTheme(excludeId?: CountingThemeId): CountingThemeDefinition {
  const pool = excludeId
    ? COUNTING_THEMES.filter((t) => t.id !== excludeId)
    : [...COUNTING_THEMES];
  return pool[Math.floor(Math.random() * pool.length)] || COUNTING_THEMES[0];
}

/**
 * Reusable local SVG tokens tailored for ages 5–6 (unambiguous silhouettes, crisp contrast, zero overlap).
 */
const CountingTokenSvg: React.FC<{ theme: CountingThemeId; className?: string }> = ({
  theme,
  className = 'w-9 h-9 sm:w-11 sm:h-11',
}) => {
  switch (theme) {
    case 'apple':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M32 16 C32 10 37 6 42 6" fill="none" stroke="#78350F" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M34 14 C38 8 46 8 49 14 C44 17 38 17 34 14 Z" fill="#22C55E" stroke="#15803D" strokeWidth="2" />
          <path
            d="M32 18 C22 14 10 22 12 36 C14 50 22 57 29 56 C31 55.6 32 54.5 32 54.5 C32 54.5 33 55.6 35 56 C42 57 50 50 52 36 C54 22 42 14 32 18 Z"
            fill="#EF4444"
            stroke="#B91C1C"
            strokeWidth="2.5"
          />
          <ellipse cx="22" cy="29" rx="4" ry="7" transform="rotate(-18 22 29)" fill="#FCA5A5" opacity="0.7" />
        </svg>
      );

    case 'chick':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M25 53 L23 59 M25 53 L28 58 M39 53 L36 58 M39 53 L41 59" stroke="#EA580C" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="32" cy="39" rx="18" ry="16" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
          <circle cx="32" cy="23" r="13" fill="#FDE047" stroke="#CA8A04" strokeWidth="2.5" />
          <path d="M29 10 C31 6 35 6 36 10" fill="none" stroke="#CA8A04" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="27" cy="21" r="2.3" fill="#1E293B" />
          <circle cx="37" cy="21" r="2.3" fill="#1E293B" />
          <polygon points="32,24 28,28 36,28" fill="#F97316" stroke="#C2410C" strokeWidth="1.5" strokeLinejoin="round" />
          <ellipse cx="16" cy="39" rx="5" ry="7" transform="rotate(18 16 39)" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" />
          <ellipse cx="48" cy="39" rx="5" ry="7" transform="rotate(-18 48 39)" fill="#FDE047" stroke="#CA8A04" strokeWidth="2" />
        </svg>
      );

    case 'star':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <polygon
            points="32,7 39.5,22.5 56.5,25 44,37 47,54 32,46 17,54 20,37 7.5,25 24.5,22.5"
            fill="#FBBF24"
            stroke="#D97706"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <circle cx="27" cy="30" r="2" fill="#78350F" />
          <circle cx="37" cy="30" r="2" fill="#78350F" />
          <path d="M28 36 Q32 40 36 36" fill="none" stroke="#78350F" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'fish':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <polygon points="46,32 59,20 59,44" fill="#0284C7" stroke="#0369A1" strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="29" cy="32" rx="20" ry="14" fill="#38BDF8" stroke="#0369A1" strokeWidth="2.5" />
          <path d="M25 18 C29 11 36 12 37 19" fill="#0EA5E9" stroke="#0369A1" strokeWidth="2" />
          <path d="M32 23 C28 28 28 36 32 41" fill="none" stroke="#E0F2FE" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="19" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="18.5" cy="29" r="1.6" fill="#0F172A" />
          <path d="M13 35 Q16 38 20 36" fill="none" stroke="#0369A1" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'butterfly':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="20" cy="25" rx="13" ry="11" fill="#A855F7" stroke="#6B21A8" strokeWidth="2.2" />
          <ellipse cx="44" cy="25" rx="13" ry="11" fill="#A855F7" stroke="#6B21A8" strokeWidth="2.2" />
          <ellipse cx="22" cy="41" rx="10" ry="9" fill="#F472B6" stroke="#BE185D" strokeWidth="2.2" />
          <ellipse cx="42" cy="41" rx="10" ry="9" fill="#F472B6" stroke="#BE185D" strokeWidth="2.2" />
          <circle cx="19" cy="24" r="3.5" fill="#FDE047" />
          <circle cx="45" cy="24" r="3.5" fill="#FDE047" />
          <rect x="29" y="18" width="6" height="29" rx="3" fill="#334155" />
          <path d="M30 18 Q26 11 22 12 M34 18 Q38 11 42 12" fill="none" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'flower':
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="15" r="9.5" fill="#FB7185" stroke="#BE123C" strokeWidth="2" />
          <circle cx="48" cy="27" r="9.5" fill="#FB7185" stroke="#BE123C" strokeWidth="2" />
          <circle cx="42" cy="46" r="9.5" fill="#FB7185" stroke="#BE123C" strokeWidth="2" />
          <circle cx="22" cy="46" r="9.5" fill="#FB7185" stroke="#BE123C" strokeWidth="2" />
          <circle cx="16" cy="27" r="9.5" fill="#FB7185" stroke="#BE123C" strokeWidth="2" />
          <circle cx="32" cy="32" r="10.5" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.4" />
          <circle cx="29" cy="30.5" r="1.6" fill="#78350F" />
          <circle cx="35" cy="30.5" r="1.6" fill="#78350F" />
          <path d="M29 35 Q32 37.5 35 35" fill="none" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
  }
};

const EmptyBasketSvg: React.FC<{ className?: string }> = ({ className = 'w-20 h-20 sm:w-24 sm:h-24' }) => (
  <svg viewBox="0 0 96 84" className={className} aria-hidden="true">
    {/* Handle */}
    <path
      d="M24 38 C24 14 72 14 72 38"
      fill="none"
      stroke="#B45309"
      strokeWidth="6"
      strokeLinecap="round"
    />
    {/* Rim */}
    <ellipse cx="48" cy="39" rx="34" ry="8" fill="#FDE68A" stroke="#B45309" strokeWidth="3" />
    {/* Basket body */}
    <path
      d="M15 40 L23 70 C25 75 35 78 48 78 C61 78 71 75 73 70 L81 40 Z"
      fill="#F59E0B"
      stroke="#92400E"
      strokeWidth="3"
      strokeLinejoin="round"
    />
    {/* Wicker weave lines */}
    <path d="M19 52 Q48 58 77 52" fill="none" stroke="#B45309" strokeWidth="2.5" />
    <path d="M22 64 Q48 69 74 64" fill="none" stroke="#B45309" strokeWidth="2.5" />
    <path d="M35 45 L37 76 M48 46 L48 77 M61 45 L59 76" fill="none" stroke="#B45309" strokeWidth="2" />
  </svg>
);

interface NumberQuantityVisualProps {
  quantity: number;
  theme?: CountingThemeId;
  /** Compact variant used inside feedback reveals (e.g. Listen & Choose / Recognize). */
  compact?: boolean;
  /** Whether to show explicit numeric labels like "10 + 4" or "Panier vide (0)". Disable before answering in Count mode! */
  showCountHints?: boolean;
}

/**
 * Pedagogical quantity representation:
 * - 0: empty wicker basket
 * - 1..10: clean rows of 5 items
 * - 11..20: structured 10-group (2 rows of 5) + separate remaining units (rows of 5),
 *   introducing the concept of tens and units naturally for 5–6 year olds.
 */
export const NumberQuantityVisual: React.FC<NumberQuantityVisualProps> = ({
  quantity,
  theme = 'apple',
  compact = false,
  showCountHints = true,
}) => {
  const { t: uiTranslate } = useUiLocale();
  const safeQuantity = Math.max(0, Math.min(100, Math.floor(quantity)));
  const themeDef = getCountingTheme(theme);

  const tokenSizeClass = compact
    ? safeQuantity > 10
      ? 'w-7 h-7 sm:w-8 sm:h-8'
      : 'w-8 h-8 sm:w-9 sm:h-9'
    : safeQuantity > 10
    ? 'w-8 h-8 sm:w-10 sm:h-10'
    : 'w-10 h-10 sm:w-12 sm:h-12';

  const renderRowOfFive = (count: number, keyPrefix: string) => (
    <div key={keyPrefix} className="flex items-center justify-center gap-1.5 sm:gap-2.5">
      {Array.from({ length: count }).map((_, idx) => (
        <span
          key={`${keyPrefix}_${idx}`}
          className="inline-flex items-center justify-center shrink-0"
        >
          <CountingTokenSvg theme={theme} className={tokenSizeClass} />
        </span>
      ))}
    </div>
  );

  if (safeQuantity === 0) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] ${
          compact ? 'px-4 py-2.5' : 'px-5 py-4'
        }`}
        aria-label={uiTranslate("screens.numberQuantityVisual.text003")}
      >
        <EmptyBasketSvg className={compact ? 'w-14 h-12' : 'w-20 h-18 sm:w-24 sm:h-20'} />
        {showCountHints && (
          <span className="text-xs sm:text-sm font-bold text-[#64748B]">{uiTranslate("screens.numberQuantityVisual.text001")}</span>
        )}
      </div>
    );
  }

  // Quantities 1..10: organize in rows of up to 5
  if (safeQuantity <= 10) {
    const firstRow = Math.min(5, safeQuantity);
    const secondRow = Math.max(0, safeQuantity - 5);

    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 sm:gap-2.5 rounded-2xl border ${themeDef.accentBorder} ${themeDef.accentBg} ${
          compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5 sm:px-6 sm:py-4'
        }`}
        aria-label={showCountHints ? `${safeQuantity} ${themeDef.labelPluralFr}` : uiTranslate("screens.numberQuantityVisual.text004")}
      >
        {renderRowOfFive(firstRow, 'row1')}
        {secondRow > 0 && renderRowOfFive(secondRow, 'row2')}
      </div>
    );
  }

  // Quantities 11..20: 1 clear group of 10 (5 + 5) + remaining units (1..10 in rows of 5)
  if (safeQuantity <= 20) {
    const remaining = safeQuantity - 10;
    const remRow1 = Math.min(5, remaining);
    const remRow2 = Math.max(0, remaining - 5);

    return (
      <div
        className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-4 w-full"
        aria-label={showCountHints ? `${safeQuantity} ${themeDef.labelPluralFr}` : uiTranslate("screens.numberQuantityVisual.text004")}
      >
        {/* Group of 10 (2 rows of 5) */}
        <div
          className={`flex flex-col items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border-2 ${themeDef.tenGroupBorder} ${themeDef.tenGroupBg} ${
            compact ? 'px-3 py-2' : 'px-3.5 py-3 sm:px-4 sm:py-3.5'
          }`}
        >
          {showCountHints && (
            <span
              dir="ltr"
              className={`text-[11px] font-extrabold tracking-tight ${themeDef.tenGroupLabelColor} tabular-nums`}
            >{uiTranslate("screens.numberQuantityVisual.text002")}</span>
          )}
          {renderRowOfFive(5, 'ten_r1')}
          {renderRowOfFive(5, 'ten_r2')}
        </div>

        {/* Remaining units (1..10) */}
        <div
          className={`flex flex-col items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border ${themeDef.accentBorder} ${themeDef.accentBg} ${
            compact ? 'px-3 py-2' : 'px-3.5 py-3 sm:px-4 sm:py-3.5'
          }`}
        >
          {showCountHints && (
            <span
              dir="ltr"
              className="text-[11px] font-bold text-[#475569] tabular-nums"
            >
              {remaining === 10
                ? uiTranslate("screens.numberQuantityVisual.text005")
                : `+ ${remaining} ${remaining > 1 ? uiTranslate("screens.numberQuantityVisual.text006") : uiTranslate("screens.numberQuantityVisual.text007")}`}
            </span>
          )}
          {renderRowOfFive(remRow1, 'unit_r1')}
          {remRow2 > 0 && renderRowOfFive(remRow2, 'unit_r2')}
        </div>
      </div>
    );
  }

  // Quantities 21..100: Groups of tens + remaining units
  const tensCount = Math.floor(safeQuantity / 10);
  const unitsCount = safeQuantity % 10;

  return (
    <div
      className="flex flex-col items-center justify-center gap-3 w-full"
      aria-label={showCountHints ? `${safeQuantity} ${themeDef.labelPluralFr}` : uiTranslate("screens.numberQuantityVisual.text004")}
    >
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        {Array.from({ length: tensCount }).map((_, tIdx) => (
          <div
            key={`ten_group_${tIdx}`}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 ${themeDef.tenGroupBorder} ${themeDef.tenGroupBg} ${
              compact ? 'px-2 py-1.5' : 'px-3 py-2.5'
            }`}
          >
            {showCountHints && (
              <span
                dir="ltr"
                className={`text-[10px] font-extrabold tracking-tight ${themeDef.tenGroupLabelColor} tabular-nums`}
              >
                10
              </span>
            )}
            {renderRowOfFive(5, `t${tIdx}_r1`)}
            {renderRowOfFive(5, `t${tIdx}_r2`)}
          </div>
        ))}
      </div>
      {unitsCount > 0 && (
        <div
          className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border ${themeDef.accentBorder} ${themeDef.accentBg} ${
            compact ? 'px-3 py-2' : 'px-4 py-3'
          }`}
        >
          {showCountHints && (
            <span
              dir="ltr"
              className="text-[10px] sm:text-[11px] font-bold text-[#475569] tabular-nums"
            >
              + {unitsCount} {unitsCount > 1 ? uiTranslate("screens.numberQuantityVisual.text006") : uiTranslate("screens.numberQuantityVisual.text007")}
            </span>
          )}
          {renderRowOfFive(Math.min(5, unitsCount), 'units_r1')}
          {unitsCount > 5 && renderRowOfFive(unitsCount - 5, 'units_r2')}
        </div>
      )}
    </div>
  );
};

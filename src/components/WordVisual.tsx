import React from 'react';
import { ANIMAL_SHAPES, AnimalShapeGeometry, AnimalShapeKey } from '../data/animalDrawingBank';
import { AlifVisualKind, EverydayPictogramId } from '../utils/alifWordBank';
import { resolvePublicAssetUrl } from '../utils/soundEngine';
import { StoryIllustration } from './StoryIllustration';

interface WordVisualProps {
  visual: AlifVisualKind;
  customOutline?: AnimalShapeGeometry;
  className?: string;
}

const ANIMAL_ACCENT: Partial<Record<AnimalShapeKey, { bg: string; stroke: string; fill: string }>> = {
  lion: { bg: '#FEF3C7', stroke: '#B45309', fill: '#FDE68A' },
  duck: { bg: '#FEF9C3', stroke: '#A16207', fill: '#FDE047' },
  cow: { bg: '#F1F5F9', stroke: '#334155', fill: '#FFFFFF' },
  owl: { bg: '#EDE9FE', stroke: '#5B21B6', fill: '#DDD6FE' },
  whale: { bg: '#E0F2FE', stroke: '#0369A1', fill: '#BAE6FD' },
  dolphin: { bg: '#E0F2FE', stroke: '#0284C7', fill: '#BAE6FD' },
  fish: { bg: '#E0F2FE', stroke: '#0369A1', fill: '#7DD3FC' },
  shark: { bg: '#E2E8F0', stroke: '#334155', fill: '#CBD5E1' },
  frog: { bg: '#DCFCE7', stroke: '#15803D', fill: '#86EFAC' },
  turtle: { bg: '#DCFCE7', stroke: '#15803D', fill: '#BBF7D0' },
  crocodile: { bg: '#DCFCE7', stroke: '#166534', fill: '#86EFAC' },
  bee: { bg: '#FEF9C3', stroke: '#92400E', fill: '#FDE047' },
  butterfly: { bg: '#FCE7F3', stroke: '#BE185D', fill: '#FBCFE8' },
  ladybug: { bg: '#FEE2E2', stroke: '#B91C1C', fill: '#FCA5A5' },
  elephant: { bg: '#E0F2FE', stroke: '#475569', fill: '#CBD5E1' },
  giraffe: { bg: '#FEF3C7', stroke: '#B45309', fill: '#FDE68A' },
  fox: { bg: '#FFEDD5', stroke: '#C2410C', fill: '#FDBA74' },
  tiger: { bg: '#FFEDD5', stroke: '#C2410C', fill: '#FDBA74' },
  cat: { bg: '#FEF3C7', stroke: '#92400E', fill: '#FDE68A' },
  dog: { bg: '#FEF3C7', stroke: '#92400E', fill: '#FED7AA' },
  rabbit: { bg: '#FCE7F3', stroke: '#9D174D', fill: '#FFFFFF' },
  horse: { bg: '#FEF3C7', stroke: '#78350F', fill: '#FCD34D' },
  camel: { bg: '#FEF3C7', stroke: '#B45309', fill: '#FDE68A' },
  sheep: { bg: '#F1F5F9', stroke: '#475569', fill: '#FFFFFF' },
  bear: { bg: '#FFEDD5', stroke: '#7C2D12', fill: '#FDBA74' },
  rooster: { bg: '#FEE2E2', stroke: '#B91C1C', fill: '#FECACA' },
  chicken: { bg: '#FEF3C7', stroke: '#B45309', fill: '#FDE68A' },
  peacock: { bg: '#CCFBF1', stroke: '#0F766E', fill: '#5EEAD4' },
};

const AnimalBadgeSvg: React.FC<{ id: AnimalShapeKey; className: string }> = ({ id, className }) => {
  const geom = ANIMAL_SHAPES[id];
  const theme = ANIMAL_ACCENT[id] ?? { bg: '#E0F2FE', stroke: '#0369A1', fill: '#FFFFFF' };

  return (
    <svg
      viewBox="0 0 210 297"
      className={`${className} rounded-2xl`}
      style={{ backgroundColor: theme.bg }}
      aria-hidden="true"
    >
      <g
        fill={theme.fill}
        stroke={theme.stroke}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {geom.ellipses?.map((el, i) => (
          <ellipse key={`e-${i}`} cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} />
        ))}
        {geom.paths.map((d, i) => (
          <path key={`p-${i}`} d={d} />
        ))}
        {geom.circles?.map((c, i) => (
          <circle
            key={`c-${i}`}
            cx={c.cx}
            cy={c.cy}
            r={c.r}
            fill={c.r <= 7 ? theme.stroke : theme.fill}
          />
        ))}
      </g>
    </svg>
  );
};

const EverydayPictogramSvg: React.FC<{ id: EverydayPictogramId; className: string }> = ({
  id,
  className,
}) => {
  const renderIcon = () => {
    switch (id) {
      case 'door':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <rect x="18" y="10" width="28" height="44" rx="4" fill="#B45309" stroke="#78350F" strokeWidth="2.5" />
            <rect x="23" y="16" width="18" height="14" rx="2" fill="#D97706" />
            <circle cx="40" cy="34" r="2.8" fill="#FDE047" />
          </>
        );
      case 'sea':
      case 'water':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <path d="M8 32 Q16 24 24 32 T40 32 T56 32" fill="none" stroke="#0284C7" strokeWidth="4" strokeLinecap="round" />
            <path d="M8 44 Q16 36 24 44 T40 44 T56 44" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="48" cy="18" r="7" fill="#FBBF24" />
          </>
        );
      case 'milk':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <path d="M22 18 L42 18 L40 52 L24 52 Z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="25" y="12" width="14" height="6" rx="2" fill="#38BDF8" />
            <path d="M23 30 Q32 27 41 30 L40 50 L24 50 Z" fill="#F8FAFC" />
          </>
        );
      case 'bread':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <ellipse cx="32" cy="36" rx="22" ry="14" fill="#D97706" stroke="#92400E" strokeWidth="2.5" />
            <path d="M22 29 L27 36 M32 27 L37 36 M42 29 L46 35" stroke="#FEF3C7" strokeWidth="2.5" strokeLinecap="round" />
          </>
        );
      case 'key':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <circle cx="22" cy="32" r="9" fill="none" stroke="#D97706" strokeWidth="4" />
            <path d="M31 32 L52 32 M44 32 L44 40 M50 32 L50 38" stroke="#D97706" strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case 'boat':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <path d="M32 14 L32 38 L48 38 Z" fill="#F59E0B" />
            <path d="M30 18 L30 38 L18 38 Z" fill="#0EA5E9" />
            <path d="M12 40 L52 40 L46 50 L18 50 Z" fill="#B45309" />
          </>
        );
      case 'ball':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#DCFCE7" />
            <circle cx="32" cy="32" r="20" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
            <polygon points="32,22 39,28 36,37 28,37 25,28" fill="#0F172A" />
          </>
        );
      case 'clock':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0E7FF" />
            <circle cx="32" cy="32" r="20" fill="#FFFFFF" stroke="#4F46E5" strokeWidth="3" />
            <path d="M32 20 L32 32 L41 36" stroke="#1E293B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="32" cy="32" r="2.5" fill="#4F46E5" />
          </>
        );
      case 'pen':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <path d="M16 48 L22 34 L42 14 L50 22 L30 42 Z" fill="#F59E0B" stroke="#92400E" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M16 48 L20 44 L24 46 Z" fill="#1E293B" />
          </>
        );
      case 'cloud':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <path d="M18 44 H46 A10 10 0 0 0 46 24 A13 13 0 0 0 22 22 A9 9 0 0 0 18 44 Z" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="2.5" />
          </>
        );
      case 'rain':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <path d="M18 34 H46 A8 8 0 0 0 46 18 A11 11 0 0 0 24 16 A7 7 0 0 0 18 34 Z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" />
            <path d="M22 42 L19 50 M32 42 L29 50 M42 42 L39 50" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'drum':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEE2E2" />
            <ellipse cx="32" cy="24" rx="18" ry="7" fill="#FEF3C7" stroke="#B91C1C" strokeWidth="2.5" />
            <path d="M14 24 V44 A18 7 0 0 0 50 44 V24" fill="#EF4444" stroke="#B91C1C" strokeWidth="2.5" />
            <path d="M18 29 L26 45 L34 29 L42 45 L48 29" fill="none" stroke="#FDE047" strokeWidth="2" />
          </>
        );
      case 'gift':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FCE7F3" />
            <rect x="14" y="24" width="36" height="28" rx="4" fill="#EC4899" />
            <rect x="29" y="24" width="6" height="28" fill="#FDE047" />
            <rect x="12" y="20" width="40" height="8" rx="2" fill="#DB2777" />
            <circle cx="26" cy="17" r="4" fill="none" stroke="#F59E0B" strokeWidth="3" />
            <circle cx="38" cy="17" r="4" fill="none" stroke="#F59E0B" strokeWidth="3" />
          </>
        );
      case 'glasses':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <circle cx="21" cy="34" r="10" fill="#BAE6FD" stroke="#0F172A" strokeWidth="3" />
            <circle cx="43" cy="34" r="10" fill="#BAE6FD" stroke="#0F172A" strokeWidth="3" />
            <path d="M31 34 H33" stroke="#0F172A" strokeWidth="3" />
          </>
        );
      case 'egg':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF9C3" />
            <path d="M32 12 C44 12 48 30 48 40 C48 49 41 54 32 54 C23 54 16 49 16 40 C16 30 20 12 32 12 Z" fill="#FFFFFF" stroke="#D97706" strokeWidth="2.5" />
          </>
        );
      case 'chair':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <path d="M20 14 V52 M20 34 H44 V52 M44 34 H20" stroke="#92400E" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        );
      case 'honey':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <rect x="18" y="22" width="28" height="30" rx="8" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" />
            <rect x="21" y="15" width="22" height="7" rx="3" fill="#B45309" />
            <path d="M24 34 H40" stroke="#FEF3C7" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'banana':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF9C3" />
            <path d="M16 42 C24 52 46 46 50 20 C44 32 28 38 16 42 Z" fill="#FACC15" stroke="#A16207" strokeWidth="2.5" strokeLinejoin="round" />
          </>
        );
      case 'carrot':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FFEDD5" />
            <path d="M40 16 L46 12 M42 20 L50 18 M38 16 L40 10" stroke="#16A34A" strokeWidth="3" strokeLinecap="round" />
            <path d="M38 20 L46 28 L20 52 C17 53 15 51 16 48 Z" fill="#F97316" stroke="#C2410C" strokeWidth="2.5" strokeLinejoin="round" />
          </>
        );
      case 'grape':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#F3E8FF" />
            <path d="M32 12 V20" stroke="#15803D" strokeWidth="3" strokeLinecap="round" />
            <circle cx="24" cy="26" r="6" fill="#9333EA" />
            <circle cx="32" cy="26" r="6" fill="#7E22CE" />
            <circle cx="40" cy="26" r="6" fill="#9333EA" />
            <circle cx="28" cy="36" r="6" fill="#7E22CE" />
            <circle cx="36" cy="36" r="6" fill="#9333EA" />
            <circle cx="32" cy="46" r="6" fill="#6B21A8" />
          </>
        );
      case 'snow':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <path d="M32 12 V52 M14 22 L50 42 M50 22 L14 42" stroke="#0284C7" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="32" cy="32" r="5" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" />
          </>
        );
      case 'tent':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <polygon points="32,14 54,50 10,50" fill="#EA580C" stroke="#9A3412" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="32,32 40,50 24,50" fill="#7C2D12" />
          </>
        );
      case 'soap':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <rect x="14" y="26" width="36" height="22" rx="10" fill="#F472B6" stroke="#DB2777" strokeWidth="2.5" />
            <circle cx="22" cy="18" r="4" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="2" />
            <circle cx="36" cy="14" r="5" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="2" />
          </>
        );
      case 'toy':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <rect x="14" y="34" width="16" height="16" rx="3" fill="#EF4444" />
            <rect x="34" y="34" width="16" height="16" rx="3" fill="#3B82F6" />
            <rect x="24" y="16" width="16" height="16" rx="3" fill="#10B981" />
          </>
        );
      case 'hand':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FFEDD5" />
            <path d="M22 36 V20 M28 34 V16 M35 34 V17 M42 36 V22 M22 36 C22 48 44 48 44 36" stroke="#EA580C" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          </>
        );
      case 'corn':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF9C3" />
            <ellipse cx="32" cy="28" rx="9" ry="16" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
            <path d="M20 48 Q26 32 32 48 Q38 32 44 48 Z" fill="#22C55E" />
          </>
        );
      case 'pyramid':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#FEF3C7" />
            <polygon points="32,14 54,48 10,48" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" strokeLinejoin="round" />
            <polygon points="32,14 54,48 36,48" fill="#D97706" />
          </>
        );
      case 'boy':
        return (
          <>
            <rect width="64" height="64" rx="14" fill="#E0F2FE" />
            <circle cx="32" cy="25" r="11" fill="#FDBA74" stroke="#9A3412" strokeWidth="2" />
            <path d="M18 52 C18 40 46 40 46 52" fill="#0284C7" />
            <circle cx="28" cy="24" r="1.6" fill="#0F172A" />
            <circle cx="36" cy="24" r="1.6" fill="#0F172A" />
            <path d="M28 29 Q32 32 36 29" fill="none" stroke="#9A3412" strokeWidth="2" strokeLinecap="round" />
          </>
        );
    }
  };

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {renderIcon()}
    </svg>
  );
};

const CustomOutlineThumbnailSvg: React.FC<{
  outline: AnimalShapeGeometry;
  className: string;
}> = ({ outline, className }) => (
  <svg
    viewBox="0 0 210 297"
    className={`${className} rounded-2xl bg-[#F0F9FF]`}
    aria-hidden="true"
  >
    <g
      fill="none"
      stroke="#0284C7"
      strokeWidth="6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray="6 7"
    >
      {outline.paths.map((d, i) => (
        <path key={`cp-${i}`} d={d} />
      ))}
      {outline.circles?.map((c, i) => (
        <circle key={`cc-${i}`} cx={c.cx} cy={c.cy} r={c.r} />
      ))}
      {outline.ellipses?.map((el, i) => (
        <ellipse key={`ce-${i}`} cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} />
      ))}
    </g>
  </svg>
);

export const WordVisual: React.FC<WordVisualProps> = ({
  visual,
  customOutline,
  className = 'w-12 h-12',
}) => {
  if (customOutline) {
    return <CustomOutlineThumbnailSvg outline={customOutline} className={className} />;
  }
  if (visual.type === 'story') {
    return <StoryIllustration id={visual.id} className={className} />;
  }
  if (visual.type === 'animal') {
    return <AnimalBadgeSvg id={visual.id} className={className} />;
  }
  if (visual.type === 'shared-svg') {
    return (
      <img
        src={resolvePublicAssetUrl(visual.svgPath)}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${className} object-contain select-none`}
      />
    );
  }
  return <EverydayPictogramSvg id={visual.id} className={className} />;
};

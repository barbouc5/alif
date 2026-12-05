import React from 'react';
import { IllustrationId } from '../data/arabicCurriculum';

interface StoryIllustrationProps {
  id: IllustrationId;
  className?: string;
}

export const StoryIllustration: React.FC<StoryIllustrationProps> = ({
  id,
  className = 'w-14 h-14',
}) => {
  switch (id) {
    case 'lion':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <circle cx="40" cy="42" r="26" fill="#D97706" />
          <circle cx="24" cy="22" r="7" fill="#B45309" />
          <circle cx="56" cy="22" r="7" fill="#B45309" />
          <circle cx="40" cy="43" r="18" fill="#FBBF24" />
          <circle cx="33" cy="39" r="2.8" fill="#0F172A" />
          <circle cx="47" cy="39" r="2.8" fill="#0F172A" />
          <polygon points="40,44 36,49 44,49" fill="#92400E" />
          <path d="M34 52 Q40 57 46 52" fill="none" stroke="#92400E" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'house':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <polygon points="40,12 12,38 68,38" fill="#0284C7" />
          <rect x="18" y="38" width="44" height="30" rx="3" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
          <rect x="33" y="48" width="14" height="20" rx="2" fill="#D97706" />
          <rect x="22" y="45" width="8" height="8" rx="1.5" fill="#38BDF8" />
          <rect x="50" y="45" width="8" height="8" rx="1.5" fill="#38BDF8" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <path d="M40 26 C26 24, 16 36, 20 52 C23 64, 33 68, 40 66 C47 68, 57 64, 60 52 C64 36, 54 24, 40 26 Z" fill="#DC2626" />
          <path d="M40 26 L42 15" stroke="#78350F" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M42 18 C52 12, 58 18, 50 24 C45 26, 42 22, 42 18 Z" fill="#059669" />
          <ellipse cx="29" cy="39" rx="3.5" ry="6" fill="#FCA5A5" opacity="0.6" />
        </svg>
      );
    case 'fox':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <polygon points="18,16 34,28 20,42" fill="#EA580C" />
          <polygon points="62,16 46,28 60,42" fill="#EA580C" />
          <ellipse cx="40" cy="46" rx="22" ry="18" fill="#F97316" />
          <path d="M22 48 Q40 62 58 48 Q48 64 40 64 Q32 64 22 48 Z" fill="#FFF7ED" />
          <circle cx="32" cy="42" r="2.8" fill="#0F172A" />
          <circle cx="48" cy="42" r="2.8" fill="#0F172A" />
          <circle cx="40" cy="52" r="3.5" fill="#0F172A" />
        </svg>
      );
    case 'camel':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <path d="M18 48 Q24 30 34 40 Q42 26 52 40 L60 28 Q64 24 68 28 L64 38 L60 54 L56 66 L50 66 L50 54 L32 54 L30 66 L24 66 L24 52 Z" fill="#D97706" />
          <circle cx="63" cy="29" r="1.8" fill="#0F172A" />
          <rect x="34" y="42" width="12" height="5" rx="2" fill="#0284C7" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <path d="M48 16 C31 18, 20 33, 24 50 C28 64, 44 70, 58 62 C44 62, 36 52, 36 39 C36 28, 41 20, 48 16 Z" fill="#F59E0B" />
          <polygon points="58,24 60,29 65,29 61,32 62,37 58,34 54,37 55,32 51,29 56,29" fill="#0284C7" />
        </svg>
      );
    case 'sun':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <circle cx="40" cy="40" r="17" fill="#F59E0B" />
          <g stroke="#D97706" strokeWidth="3.5" strokeLinecap="round">
            <line x1="40" y1="10" x2="40" y2="18" />
            <line x1="40" y1="62" x2="40" y2="70" />
            <line x1="10" y1="40" x2="18" y2="40" />
            <line x1="62" y1="40" x2="70" y2="40" />
            <line x1="19" y1="19" x2="25" y2="25" />
            <line x1="55" y1="55" x2="61" y2="61" />
            <line x1="61" y1="19" x2="55" y2="25" />
            <line x1="25" y1="55" x2="19" y2="61" />
          </g>
        </svg>
      );
    case 'fish':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <polygon points="56,40 70,26 70,54" fill="#0284C7" />
          <ellipse cx="36" cy="40" rx="23" ry="15" fill="#0EA5E9" />
          <circle cx="24" cy="36" r="2.8" fill="#0F172A" />
          <path d="M35 32 Q40 40 35 48" fill="none" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <polygon
            points="40,12 48,30 68,32 53,45 57,65 40,55 23,65 27,45 12,32 32,30"
            fill="#F59E0B"
            stroke="#D97706"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <path d="M14 22 Q28 18 40 24 Q52 18 66 22 L66 60 Q52 56 40 62 Q28 56 14 60 Z" fill="#0284C7" />
          <path d="M18 25 Q29 22 39 27 L39 56 Q29 52 18 55 Z" fill="#FFFFFF" />
          <path d="M62 25 Q51 22 41 27 L41 56 Q51 52 62 55 Z" fill="#F8FAFC" />
          <line x1="23" y1="34" x2="34" y2="34" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <line x1="23" y1="42" x2="34" y2="42" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <line x1="46" y1="34" x2="57" y2="34" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'rose':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <line x1="40" y1="42" x2="40" y2="68" stroke="#059669" strokeWidth="4" strokeLinecap="round" />
          <path d="M40 54 Q52 48 52 56 Q44 60 40 54 Z" fill="#10B981" />
          <circle cx="40" cy="30" r="14" fill="#E11D48" />
          <circle cx="35" cy="27" r="7" fill="#FB7185" opacity="0.6" />
          <circle cx="43" cy="32" r="5" fill="#BE123C" />
        </svg>
      );
    case 'bird':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <ellipse cx="42" cy="45" rx="18" ry="14" fill="#0284C7" />
          <circle cx="28" cy="33" r="10" fill="#38BDF8" />
          <polygon points="18,33 10,36 18,39" fill="#F59E0B" />
          <circle cx="26" cy="31" r="2.2" fill="#0F172A" />
          <path d="M38 40 Q52 34 56 46 Q46 52 38 40 Z" fill="#0369A1" />
        </svg>
      );
    case 'mountain':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <polygon points="10,62 34,20 56,62" fill="#0284C7" />
          <polygon points="36,62 54,30 72,62" fill="#0369A1" />
          <polygon points="34,20 26,34 33,31 40,35" fill="#F8FAFC" />
        </svg>
      );
    case 'tree':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <rect x="35" y="46" width="10" height="22" rx="2" fill="#92400E" />
          <circle cx="40" cy="32" r="18" fill="#059669" />
          <circle cx="30" cy="38" r="12" fill="#10B981" />
          <circle cx="50" cy="38" r="12" fill="#10B981" />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <polygon points="14,56 18,26 32,40 40,20 48,40 62,26 66,56" fill="#F59E0B" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="40" cy="20" r="3.5" fill="#0284C7" />
          <circle cx="18" cy="26" r="3" fill="#059669" />
          <circle cx="62" cy="26" r="3" fill="#059669" />
        </svg>
      );
    case 'lantern':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <path d="M40 12 L40 20" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
          <polygon points="28,22 52,22 46,16 34,16" fill="#D97706" />
          <rect x="26" y="22" width="28" height="34" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
          <circle cx="40" cy="39" r="7" fill="#F59E0B" />
          <polygon points="24,56 56,56 50,64 30,64" fill="#B45309" />
        </svg>
      );
  }
};

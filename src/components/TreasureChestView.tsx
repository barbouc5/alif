import React from 'react';
import { Award, CheckCircle2, Lock, Star } from 'lucide-react';
import { getExplorerRank, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';
import { ActivityStage } from './ui/ActivityStage';

export const TreasureChestView: React.FC = () => {
  const { progress, unlockSticker, setActiveCompanion } = useProgress();

  const rank = getExplorerRank(progress.totalEarnedStars);
  const progressPercent = rank.nextAt
    ? Math.min(100, Math.round((progress.totalEarnedStars / rank.nextAt) * 100))
    : 100;

  return (
    <ActivityStage
      title="Coffre aux Trésors"
      subtitle={`${progress.unlockedStickerIds.length} / ${TREASURE_STICKERS.length} autocollants · Rang : ${rank.title}`}
      actions={
        <div className="inline-flex items-center gap-3 text-xs sm:text-sm font-bold text-[#0F172A] tabular-nums bg-white border border-[#E2E8F0] rounded-xl px-3 min-h-[44px]">
          <span className="inline-flex items-center gap-1 text-[#D97706]">
            <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
            {progress.stars}
          </span>
          <span className="text-[#CBD5E1]">·</span>
          <span className="inline-flex items-center gap-1 text-[#0284C7]">
            <Award className="w-4 h-4" />
            {progress.masteredLetterIds.length}/28
          </span>
        </div>
      }
    >
      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 sm:space-y-4 pb-2">
        {/* Compact Banner with Rank Progress */}
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <SafeImage
            src="/src/assets/images/reward_treasure_chest_1796453063653.jpg"
            alt="Coffre aux trésors"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 bg-[#FFFBEB]"
            fallbackLabel="Trésors"
          />

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-bold text-[#0F172A]">
                Débloque un autocollant avec tes étoiles !
              </span>
              {rank.nextAt && (
                <span className="text-xs font-semibold text-[#D97706] tabular-nums">
                  {progress.totalEarnedStars} / {rank.nextAt} ★ vers le rang suivant
                </span>
              )}
            </div>
            <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#D97706] transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${progressPercent / 100})` }}
              />
            </div>
          </div>
        </div>

        {/* Sticker Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {TREASURE_STICKERS.map((sticker) => {
            const isUnlocked = progress.unlockedStickerIds.includes(sticker.id);
            const isEquipped = progress.activeCompanionId === sticker.id;
            const canAfford = progress.stars >= sticker.costStars;

            return (
              <div
                key={sticker.id}
                className={`bg-white rounded-2xl border p-3 sm:p-4 flex flex-col justify-between gap-2.5 ${
                  isEquipped
                    ? 'border-[#0284C7] ring-2 ring-[#0284C7]/20'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-[11px] text-[#64748B] mb-1">
                    <span className="truncate">{sticker.category}</span>
                    <span
                      className="font-arabic text-sm font-semibold text-[#0369A1] shrink-0"
                      dir="rtl"
                    >
                      {sticker.arabicTitle}
                    </span>
                  </div>

                  <div
                    className={`w-14 h-14 sm:w-16 sm:h-16 mx-auto my-1.5 rounded-xl flex items-center justify-center ${
                      isUnlocked ? 'bg-[#F8FAFC]' : 'bg-[#F1F5F9] opacity-65'
                    }`}
                  >
                    <StoryIllustration
                      id={sticker.illustrationId}
                      className="w-11 h-11 sm:w-12 sm:h-12"
                    />
                  </div>

                  <h3 className="text-sm font-bold text-[#0F172A] text-center truncate">
                    {sticker.title}
                  </h3>
                </div>

                {isEquipped ? (
                  <div className="w-full min-h-[44px] py-2 px-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                    <span className="truncate">Compagnon actif</span>
                  </div>
                ) : isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setActiveCompanion(sticker.id)}
                    className="w-full min-h-[44px] py-2 px-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap truncate active:scale-[0.98]"
                  >
                    Choisir
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => unlockSticker(sticker.id)}
                    disabled={!canAfford}
                    className={`w-full min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98] ${
                      canAfford
                        ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                        : 'bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed'
                    }`}
                  >
                    {canAfford ? (
                      <>
                        <Star className="w-3.5 h-3.5 fill-white shrink-0" />
                        <span>Ouvrir ({sticker.costStars} ★)</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>{sticker.costStars} ★</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </ActivityStage>
  );
};

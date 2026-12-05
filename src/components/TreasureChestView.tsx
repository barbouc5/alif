import React, { useState } from 'react';
import { Award, CheckCircle2, Lock, RotateCcw, Star } from 'lucide-react';
import { getExplorerRank, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';

export const TreasureChestView: React.FC = () => {
  const { progress, unlockSticker, setActiveCompanion, resetProgress } = useProgress();
  const [confirmReset, setConfirmReset] = useState(false);

  const rank = getExplorerRank(progress.totalEarnedStars);
  const progressPercent = rank.nextAt
    ? Math.min(100, Math.round((progress.totalEarnedStars / rank.nextAt) * 100))
    : 100;

  return (
    <section className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-6 sm:space-y-8">
      {/* Top Chest Hero */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 bg-[#FFFBEB] flex items-center justify-center p-4 sm:p-6">
          <SafeImage
            src="/src/assets/images/reward_treasure_chest_1796453063653.jpg"
            alt="Coffre aux trésors rempli d'étoiles d'or et de badges"
            className="w-full max-w-[180px] sm:max-w-[230px] aspect-square object-cover rounded-2xl"
            fallbackLabel="Coffre aux Trésors"
          />
        </div>

        <div className="lg:col-span-8 p-5 sm:p-6 lg:p-8 flex flex-col justify-between gap-4 sm:gap-5">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#D97706] mb-1">
              Récompenses & Autocollants · {progress.unlockedStickerIds.length} / {TREASURE_STICKERS.length} débloqués
            </p>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-1.5">
              Ton Coffre aux Trésors
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed mb-4">
              Chaque étoile gagnée dans les mini-jeux te permet d’ouvrir de nouveaux autocollants du désert et de choisir ton compagnon d’aventure !
            </p>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mb-4">
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3 sm:p-4">
                <span className="text-[11px] sm:text-xs text-[#92400E] block mb-0.5">Étoiles</span>
                <span className="text-lg sm:text-2xl font-bold text-[#D97706] tabular-nums inline-flex items-center gap-1">
                  <Star className="w-4 h-4 sm:w-5 sm:h-5 fill-[#F59E0B] text-[#D97706]" />
                  {progress.stars}
                </span>
              </div>

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 sm:p-4">
                <span className="text-[11px] sm:text-xs text-[#64748B] block mb-0.5">Rang</span>
                <span className="text-sm sm:text-lg font-bold text-[#0F172A] inline-flex items-center gap-1 truncate max-w-full">
                  <Award className="w-4 h-4 sm:w-5 sm:h-5 text-[#0284C7] shrink-0" />
                  <span className="truncate">{rank.title}</span>
                </span>
              </div>

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 sm:p-4">
                <span className="text-[11px] sm:text-xs text-[#64748B] block mb-0.5">Lettres</span>
                <span className="text-lg sm:text-2xl font-bold text-[#0F172A] tabular-nums">
                  {progress.masteredLetterIds.length} / 28
                </span>
              </div>
            </div>
          </div>

          {rank.nextAt && (
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[#475569] mb-1.5 tabular-nums">
                <span>Progression vers le prochain rang</span>
                <span>
                  {progress.totalEarnedStars} / {rank.nextAt} étoiles
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D97706] transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${progressPercent / 100})` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticker Gallery */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">
              Collection d’autocollants et compagnons
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Débloque un trésor avec tes étoiles ou choisis-le comme compagnon sur l’accueil.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {TREASURE_STICKERS.map((sticker) => {
            const isUnlocked = progress.unlockedStickerIds.includes(sticker.id);
            const isEquipped = progress.activeCompanionId === sticker.id;
            const canAfford = progress.stars >= sticker.costStars;

            return (
              <div
                key={sticker.id}
                className={`bg-white rounded-2xl border p-3.5 sm:p-5 flex flex-col justify-between gap-3 ${
                  isEquipped
                    ? 'border-[#0284C7] ring-2 ring-[#0284C7]/20'
                    : 'border-[#E2E8F0]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-[#64748B] mb-2">
                    <span className="truncate">{sticker.category}</span>
                    <span className="font-arabic text-sm sm:text-base font-semibold text-[#0369A1] shrink-0" dir="rtl">
                      {sticker.arabicTitle}
                    </span>
                  </div>

                  <div
                    className={`w-16 h-16 sm:w-20 sm:h-20 mx-auto my-2 rounded-2xl flex items-center justify-center ${
                      isUnlocked ? 'bg-[#F8FAFC]' : 'bg-[#F1F5F9] opacity-65'
                    }`}
                  >
                    <StoryIllustration id={sticker.illustrationId} className="w-12 h-12 sm:w-16 sm:h-16" />
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-[#0F172A] text-center mb-1">
                    {sticker.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#64748B] text-center leading-relaxed">
                    {sticker.description}
                  </p>
                </div>

                {isEquipped ? (
                  <div className="w-full min-h-[42px] py-2 px-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                    <span className="truncate">Compagnon actif</span>
                  </div>
                ) : isUnlocked ? (
                  <button
                    onClick={() => setActiveCompanion(sticker.id)}
                    className="w-full min-h-[44px] py-2 px-2.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-semibold transition-colors whitespace-nowrap truncate"
                  >
                    Choisir
                  </button>
                ) : (
                  <button
                    onClick={() => unlockSticker(sticker.id)}
                    disabled={!canAfford}
                    className={`w-full min-h-[44px] py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      canAfford
                        ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                        : 'bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed'
                    }`}
                  >
                    {canAfford ? (
                      <>
                        <Star className="w-3.5 h-3.5 fill-white shrink-0" />
                        <span>Débloquer ({sticker.costStars} ★)</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Requis : {sticker.costStars} ★</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Discreet Parent / Teacher Reset */}
      <div className="pt-5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-[#64748B]">
          Espace parents & enseignants · Sauvegarde automatique dans ce navigateur
        </span>
        {!confirmReset ? (
          <button
            onClick={() => setConfirmReset(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#DC2626] py-2 px-3 rounded-lg hover:bg-[#FEF2F2] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Réinitialiser la progression
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#DC2626] font-medium">Confirmer la remise à zéro ?</span>
            <button
              onClick={() => {
                resetProgress();
                setConfirmReset(false);
              }}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold"
            >
              Oui, réinitialiser
            </button>
            <button
              onClick={() => setConfirmReset(false)}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#EEF2F6] text-[#334155] text-xs font-semibold"
            >
              Annuler
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

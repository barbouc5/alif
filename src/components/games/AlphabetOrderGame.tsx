import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, playVoiceCue, speakArabicText } from '../../utils/soundEngine';

type BoardRange = 'all' | 'g1' | 'g2' | 'g3' | 'g4';
type BoardState = 'ORDERED' | 'SHUFFLED' | 'SOLVED';

interface AlphabetOrderGameProps {
  onBack: () => void;
}

const RANGE_OPTIONS: Array<{ id: BoardRange; label: string; start: number; end: number }> = [
  { id: 'all', label: 'Tout l’alphabet (28)', start: 1, end: 28 },
  { id: 'g1', label: '1 à 7 (أ – خ)', start: 1, end: 7 },
  { id: 'g2', label: '8 à 14 (د – ص)', start: 8, end: 14 },
  { id: 'g3', label: '15 à 21 (ض – ق)', start: 15, end: 21 },
  { id: 'g4', label: '22 à 28 (ك – ي)', start: 22, end: 28 },
];

function getSubset(range: BoardRange): ArabicLetter[] {
  const opt = RANGE_OPTIONS.find((r) => r.id === range) || RANGE_OPTIONS[0];
  return ARABIC_LETTERS.filter((l) => l.order >= opt.start && l.order <= opt.end);
}

function derangedShuffle(items: ArabicLetter[]): ArabicLetter[] {
  if (items.length <= 1) return [...items];
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  // Ensure at least a couple of tiles are out of order
  const allOrdered = copy.every((item, idx) => item.id === items[idx].id);
  if (allOrdered && copy.length >= 2) {
    [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  }
  return copy;
}

export const AlphabetOrderGame: React.FC<AlphabetOrderGameProps> = ({ onBack }) => {
  const { progress, awardStars, incrementGamesPlayed } = useProgress();
  const [range, setRange] = useState<BoardRange>('all');
  const [boardState, setBoardState] = useState<BoardState>('ORDERED');
  const [tiles, setTiles] = useState<ArabicLetter[]>(() => getSubset('all'));
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [showNames, setShowNames] = useState(true);
  const [earnedStars, setEarnedStars] = useState(0);

  const expectedOrder = useMemo(() => getSubset(range), [range]);

  const correctCount = useMemo(() => {
    return tiles.reduce(
      (acc, tile, idx) => (tile.id === expectedOrder[idx]?.id ? acc + 1 : acc),
      0
    );
  }, [tiles, expectedOrder]);

  const handleRangeChange = (nextRange: BoardRange) => {
    setRange(nextRange);
    setTiles(getSubset(nextRange));
    setBoardState('ORDERED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
    playSoundEffect('pop', progress.soundEnabled);
  };

  const handleShuffle = () => {
    const base = getSubset(range);
    setTiles(derangedShuffle(base));
    setBoardState('SHUFFLED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
    playSoundEffect('pop', progress.soundEnabled);
    playVoiceCue('cue_alphabet_order', { enabled: progress.soundEnabled });
  };

  const handleResetOrdered = () => {
    setTiles(getSubset(range));
    setBoardState('ORDERED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
    playSoundEffect('pop', progress.soundEnabled);
  };

  const applySwap = (idxA: number, idxB: number) => {
    if (idxA === idxB || boardState !== 'SHUFFLED') return;

    const next = [...tiles];
    [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
    setTiles(next);
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves((m) => m + 1);

    const isAllSolved = next.every((tile, i) => tile.id === expectedOrder[i].id);
    if (isAllSolved) {
      const reward = range === 'all' ? 12 : 5;
      setBoardState('SOLVED');
      setEarnedStars(reward);
      playSoundEffect('fanfare', progress.soundEnabled);
      playVoiceCue('enc_bravo_2', { enabled: progress.soundEnabled });
      awardStars(
        reward,
        range === 'all'
          ? 'Tout l’alphabet arabe remis dans le bon ordre !'
          : 'Tableau d’alphabet remis en ordre !'
      );
      incrementGamesPlayed();
      return;
    }

    const placedACorrectly = next[idxA].id === expectedOrder[idxA].id;
    const placedBCorrectly = next[idxB].id === expectedOrder[idxB].id;
    if (placedACorrectly || placedBCorrectly) {
      playSoundEffect('success', progress.soundEnabled);
    } else {
      playSoundEffect('pop', progress.soundEnabled);
    }
  };

  const handleTileClick = (idx: number) => {
    const clickedTile = tiles[idx];
    if (!clickedTile) return;

    // Always pronounce the clicked Arabic letter in Arabic
    speakArabicText(clickedTile.arabicName, {
      enabled: progress.soundEnabled,
      style: 'letter',
    });

    if (boardState !== 'SHUFFLED') return;

    if (selectedIdx === null) {
      setSelectedIdx(idx);
    } else if (selectedIdx === idx) {
      setSelectedIdx(null);
    } else {
      applySwap(selectedIdx, idx);
    }
  };

  const handleHint = () => {
    if (boardState !== 'SHUFFLED') return;
    // Find first slot whose tile is not in the right spot
    const wrongSlotIdx = tiles.findIndex((tile, idx) => tile.id !== expectedOrder[idx].id);
    if (wrongSlotIdx === -1) return;

    const neededLetterId = expectedOrder[wrongSlotIdx].id;
    const currentPosOfNeeded = tiles.findIndex((tile) => tile.id === neededLetterId);
    if (currentPosOfNeeded !== -1) {
      speakArabicText(expectedOrder[wrongSlotIdx].arabicName, {
        enabled: progress.soundEnabled,
        style: 'letter',
      });
      applySwap(wrongSlotIdx, currentPosOfNeeded);
    }
  };

  const progressPercent = Math.round((correctCount / Math.max(1, expectedOrder.length)) * 100);

  return (
    <section className="max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 sm:mb-4 pb-3 border-b border-[#E2E8F0]">
        <button
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux mini-jeux
        </button>

        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-medium text-[#334155] tabular-nums">
          <span>
            Bien placées : {correctCount} / {expectedOrder.length}
          </span>
          <span aria-hidden="true">·</span>
          <span>Échanges : {moves}</span>
        </div>
      </div>

      {/* Title & Range Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 mb-4">
        <div>
          <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-0.5">
            Mini-jeu 05 · Classement de l’alphabet (de droite à gauche)
          </p>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A]">
            Le Tableau de l’Alphabet
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEF2F6] rounded-xl w-fit">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleRangeChange(opt.id)}
              className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                range === opt.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Board Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-5 lg:p-6 space-y-4">
        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#E2E8F0]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleShuffle}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" />
              {boardState === 'SHUFFLED' ? 'Mélanger à nouveau' : 'Mélanger aléatoirement'}
            </button>

            {boardState === 'SHUFFLED' && (
              <>
                <button
                  onClick={handleHint}
                  className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
                >
                  <Lightbulb className="w-4 h-4 text-[#D97706]" />
                  Indice
                </button>
                <button
                  onClick={handleResetOrdered}
                  className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  Voir en ordre
                </button>
              </>
            )}
          </div>

          <button
            onClick={() => setShowNames((s) => !s)}
            className={`min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
              showNames
                ? 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1]'
                : 'bg-[#0F172A] text-white border-[#0F172A]'
            }`}
          >
            {showNames ? 'Masquer les noms' : 'Afficher les noms'}
          </button>
        </div>

        {/* Instruction / Status Banner */}
        {boardState === 'ORDERED' && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs sm:text-sm text-[#334155]">
            <span>
              Observe le tableau de droite à gauche, puis appuie sur <strong>Mélanger aléatoirement</strong> !
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0284C7]">
              <Volume2 className="w-4 h-4" />
              Clique sur une lettre pour l’entendre
            </span>
          </div>
        )}

        {boardState === 'SHUFFLED' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#475569]">
              <span>
                {selectedIdx !== null
                  ? `Lettre « ${tiles[selectedIdx]?.nameFr} » sélectionnée — touche une autre case.`
                  : 'Touche deux lettres pour les échanger jusqu’à remettre tout le tableau en ordre.'}
              </span>
              <span className="text-xs font-semibold text-[#059669] tabular-nums">
                {progressPercent}% rangé
              </span>
            </div>
            <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#059669] transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${progressPercent / 100})` }}
              />
            </div>
          </div>
        )}

        {boardState === 'SOLVED' && (
          <div className="p-4 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-[#059669] shrink-0" />
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#065F46]">
                  Bravo ! Tout l’alphabet est parfaitement rangé !
                </h2>
                <p className="text-xs sm:text-sm text-[#047857]">
                  Tu as réussi en {moves} échanges et gagné +{earnedStars} étoiles.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#A7F3D0] text-sm font-bold text-[#D97706] tabular-nums">
                <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
                +{earnedStars}
              </span>
              <button
                onClick={handleShuffle}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-4 h-4" />
                Rejouer
              </button>
            </div>
          </div>
        )}

        {/* RTL Alphabet Grid */}
        <div
          dir="rtl"
          className={`grid gap-2 ${
            expectedOrder.length <= 7
              ? 'grid-cols-4 min-[520px]:grid-cols-7'
              : 'grid-cols-4 min-[520px]:grid-cols-7'
          }`}
        >
          {tiles.map((tile, idx) => {
            const expectedLetter = expectedOrder[idx];
            const isInRightPlace = tile.id === expectedLetter?.id;
            const isSelected = selectedIdx === idx;
            const isDragging = dragIdx === idx;

            const showCorrectHighlight =
              (boardState === 'SHUFFLED' || boardState === 'SOLVED') && isInRightPlace;

            return (
              <button
                key={`${idx}_${tile.id}`}
                type="button"
                draggable={boardState === 'SHUFFLED'}
                onDragStart={() => {
                  if (boardState !== 'SHUFFLED') return;
                  setDragIdx(idx);
                }}
                onDragOver={(e) => {
                  if (boardState === 'SHUFFLED') e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) {
                    applySwap(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                onClick={() => handleTileClick(idx)}
                className={`relative min-h-[70px] sm:min-h-[80px] rounded-xl sm:rounded-2xl border-2 p-1.5 sm:p-2 flex flex-col items-center justify-between transition-transform duration-150 active:scale-95 ${
                  isSelected
                    ? 'bg-[#E0F2FE] border-[#0284C7] ring-2 ring-[#0284C7]/30 text-[#0369A1]'
                    : showCorrectHighlight
                    ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                    : isDragging
                    ? 'opacity-50 bg-[#F8FAFC] border-[#0284C7]'
                    : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                }`}
              >
                <div className="w-full flex items-center justify-between text-[10px] font-semibold tabular-nums">
                  <span className={isSelected ? 'text-[#0284C7]' : 'text-[#64748B]'}>
                    {expectedLetter?.order}
                  </span>
                  {showCorrectHighlight && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" aria-label="Bien placée" />
                  )}
                </div>

                <span className="font-arabic text-2xl sm:text-3xl leading-none my-0.5">
                  {tile.letter}
                </span>

                <span className="text-[11px] font-medium truncate max-w-full text-[#475569]">
                  {showNames ? tile.nameFr : isSelected ? 'Choisie' : '···'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
